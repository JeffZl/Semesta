-- Letters and requests, grade appeals, the student card, and consultations with the dosen wali.

create table public.service_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  student_id uuid not null references public.students (id),
  semester_id uuid not null references public.semesters (id),
  kind text not null check (kind in ('active_letter', 'study_leave')),
  reason text not null check (length(reason) between 1 and 1000),
  -- Who has to decide now, or how it ended.
  status text not null check (status in ('advisor', 'admin', 'approved', 'rejected')),
  advisor_note text,
  advisor_decided_at timestamptz,
  note text,
  decided_at timestamptz,
  -- On the letter, for the public page.
  code text unique,
  check (code is null or (kind = 'active_letter' and status = 'approved')),
  check ((decided_at is not null) = (status in ('approved', 'rejected')))
);
create index on public.service_requests (semester_id);
create index on public.service_requests (student_id);
-- One waiting request of each kind.
create unique index service_requests_waiting on public.service_requests (student_id, kind)
  where status in ('advisor', 'admin');

create table public.grade_appeals (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  -- Once for each class.
  enrollment_id uuid not null unique references public.enrollments (id) on delete cascade,
  reason text not null check (length(reason) between 1 and 1000),
  status text not null check (status in ('lecturer', 'admin', 'kept', 'corrected', 'refused')),
  -- {"assignment", "uts", "uas", "final", "letter"}
  before jsonb not null,
  after jsonb,
  lecturer_note text,
  lecturer_decided_at timestamptz,
  admin_note text,
  decided_at timestamptz,
  check ((decided_at is not null) = (status in ('kept', 'corrected', 'refused')))
);

create table public.consultation_slots (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  lecturer_id uuid not null references public.lecturers (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  mode public.session_mode not null,
  room text,
  meeting_url text,
  -- Empty while nobody has taken it.
  student_id uuid references public.students (id),
  topic text,
  booked_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  -- From the lecturer, for the student.
  note text,
  check ((student_id is null) = (topic is null) and (student_id is null) = (booked_at is null)),
  -- A free slot is removed instead of cancelled.
  check (cancelled_at is null or student_id is not null),
  check (case when mode = 'online' then meeting_url is not null and room is null else room is not null end)
);
create index on public.consultation_slots (lecturer_id, starts_at);
create index on public.consultation_slots (student_id, starts_at);

-- Nobody reads or writes these tables directly. The functions below leave out what someone may not see.
do $$
declare
  t text;
begin
  foreach t in array array['service_requests', 'grade_appeals', 'consultation_slots'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format(
      'create trigger guard_demo_rows before insert or update or delete on public.%I
         for each row execute function public.guard_demo_rows()', t);
  end loop;
end;
$$;

-- Internal: the student who is signed in.
create function public.current_student()
returns public.students
language sql
stable
security definer
set search_path = ''
as $$
  select s.* from public.students s where s.profile_id = public.current_profile_id();
$$;

-- Letters and cuti -----------------------------------------------------------------------------------

-- Internal: why this student cannot get this now, or null.
create function public.request_block(p_student_id uuid, p_kind text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  student public.students;
  semester_id uuid;
begin
  select * into student from public.students where id = p_student_id;
  select se.id into semester_id from public.semesters se where se.is_active;
  if semester_id is null then
    return 'no_semester';
  end if;
  if p_kind = 'active_letter' then
    -- An approved KRS makes someone active in a semester.
    if student.status is distinct from 'active' or not exists (
      select 1 from public.student_semesters ss
      where ss.student_id = p_student_id and ss.semester_id = request_block.semester_id and ss.status = 'active'
    ) then
      return 'not_active';
    end if;
    return null;
  end if;
  if student.status is null or student.status not in ('active', 'inactive') then
    return 'not_studying';
  end if;
  if exists (
    select 1 from public.krs k
    where k.student_id = p_student_id and k.semester_id = request_block.semester_id
      and k.status in ('submitted', 'approved')
  ) then
    return 'has_krs';
  end if;
  return null;
end;
$$;

-- What the signed-in student can ask for now, and why not.
create function public.my_request_options()
returns table (kind text, block text)
language sql
stable
security definer
set search_path = ''
as $$
  select k.kind, coalesce(
    public.request_block(s.id, k.kind),
    case when exists (
      select 1 from public.service_requests r
      where r.student_id = s.id and r.kind = k.kind and r.status in ('advisor', 'admin')
    ) then 'already_waiting' end
  )
  from public.students s
  cross join (values ('active_letter'), ('study_leave')) as k (kind)
  where s.profile_id = public.current_profile_id();
$$;

create function public.request_service(p_kind text, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students := public.current_student();
  clean text := btrim(p_reason, E' \t\r\n');
  block text;
  new_id uuid;
begin
  if student.id is null or p_kind is null or p_kind not in ('active_letter', 'study_leave') then
    raise exception 'not_allowed';
  end if;
  if coalesce(clean, '') = '' then
    raise exception 'reason_required';
  end if;
  if length(clean) > 1000 then
    raise exception 'too_long';
  end if;
  block := public.request_block(student.id, p_kind);
  if block is not null then
    raise exception '%', block;
  end if;

  insert into public.service_requests (student_id, semester_id, kind, reason, status, is_demo)
  select student.id, se.id, p_kind, clean,
    -- Without a dosen wali, only the admin decides.
    case when p_kind = 'study_leave' and student.advisor_id is not null then 'advisor' else 'admin' end,
    student.is_demo
  from public.semesters se
  where se.is_active
  returning id into new_id;

  if p_kind = 'study_leave' then
    perform public.notify_person(
      l.profile_id, student.is_demo, 'leave_of_absence_requested', jsonb_build_object('student', p.full_name),
      '/lecturer/services'
    )
    from public.lecturers l, public.profiles p
    where l.id = student.advisor_id and p.id = student.profile_id;
  end if;
  return new_id;
exception
  when unique_violation then
    raise exception 'already_waiting';
end;
$$;

-- Takes back a request that nobody has finished yet.
create function public.withdraw_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.service_requests;
begin
  select * into request from public.service_requests where id = p_request_id for update;
  if not found or request.student_id is distinct from (public.current_student()).id then
    raise exception 'not_allowed';
  end if;
  if request.status not in ('advisor', 'admin') then
    raise exception 'already_decided';
  end if;
  delete from public.service_requests where id = p_request_id;
end;
$$;

-- The dosen wali first for cuti, and an admin at the end. For cuti the admin's note is the reason in Status Kuliah,
-- which parents can read. What the student wrote is never copied there.
create function public.review_request(p_request_id uuid, p_is_approved boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.service_requests;
  student public.students;
  is_admin boolean := coalesce(public.current_role_name() = 'admin', false);
  clean text := nullif(btrim(p_note, E' \t\r\n'), '');
  block text;
begin
  select * into request from public.service_requests where id = p_request_id for update;
  if not found or p_is_approved is null
    or not (is_admin or (request.kind = 'study_leave' and public.advises(request.student_id))) then
    raise exception 'not_allowed';
  end if;
  if request.status in ('approved', 'rejected') then
    raise exception 'already_decided';
  end if;
  if (request.status = 'admin') <> is_admin then
    raise exception 'not_your_turn';
  end if;
  if length(clean) > 300 then
    raise exception 'too_long';
  end if;
  if clean is null and not p_is_approved then
    raise exception 'note_required';
  end if;
  select * into student from public.students where id = request.student_id;

  if not p_is_approved then
    update public.service_requests
    set status = 'rejected', decided_at = now(),
      advisor_note = case when is_admin then advisor_note else clean end,
      advisor_decided_at = case when is_admin then advisor_decided_at else now() end,
      note = case when is_admin then clean end
    where id = p_request_id;
    perform public.notify_person(
      student.profile_id, request.is_demo, 'request_rejected',
      jsonb_build_object('kind', request.kind, 'note', clean), '/student/services'
    );
    return;
  end if;

  if not is_admin then
    update public.service_requests
    set status = 'admin', advisor_note = clean, advisor_decided_at = now()
    where id = p_request_id;
    perform public.notify_person(
      student.profile_id, request.is_demo, 'request_passed_on', '{}'::jsonb, '/student/services'
    );
    return;
  end if;

  if not exists (select 1 from public.semesters where id = request.semester_id and is_active) then
    raise exception 'request_outdated';
  end if;
  block := public.request_block(request.student_id, request.kind);
  if block is not null then
    raise exception '%', block;
  end if;
  if request.kind = 'study_leave' then
    if clean is null then
      raise exception 'reason_required';
    end if;
    -- Checks the KRS again, writes the log, and tells the student.
    perform public.set_student_status(request.student_id, 'on_leave', clean);
  end if;
  update public.service_requests
  set status = 'approved', decided_at = now(), note = clean,
    code = case when kind = 'active_letter' then public.new_certificate_code() end
  where id = p_request_id;
  if request.kind = 'active_letter' then
    perform public.notify_person(
      student.profile_id, request.is_demo, 'letter_ready', '{}'::jsonb, '/student/services'
    );
  end if;
end;
$$;

-- Students get their own, a dosen wali the cuti of advisees, admins everything. Parents get nothing.
create function public.request_list()
returns table (
  request_id uuid, student_id uuid, student_name text, nim text, program jsonb, kind text, reason text, status text,
  sent_at timestamptz, advisor_note text, note text, decided_at timestamptz, code text, academic_year text,
  term public.semester_term
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.student_id, p.full_name, s.nim, sp.name, r.kind, r.reason, r.status, r.created_at, r.advisor_note,
    r.note, r.decided_at,
    -- Only for the student and admins, who can open the letter.
    r.code, se.academic_year, se.term
  from public.service_requests r
  join public.students s on s.id = r.student_id
  join public.profiles p on p.id = s.profile_id
  join public.study_programs sp on sp.id = s.study_program_id
  join public.semesters se on se.id = r.semester_id
  where s.profile_id = public.current_profile_id()
    or public.current_role_name() = 'admin'
    or (r.kind = 'study_leave' and public.advises(r.student_id))
  order by r.created_at desc
  limit 300;
$$;

-- What the public page shows: enough to compare with the paper. The code itself is the permission.
create function public.verify_letter(p_code text)
returns table (full_name text, program jsonb, academic_year text, term public.semester_term, issued_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.full_name, sp.name, se.academic_year, se.term, r.decided_at
  from public.service_requests r
  join public.students s on s.id = r.student_id
  join public.profiles p on p.id = s.profile_id
  join public.study_programs sp on sp.id = s.study_program_id
  join public.semesters se on se.id = r.semester_id
  where r.code = p_code;
$$;

-- For the public page behind the QR code of a student card, after the server checked the signature.
create function public.student_card(p_student_id uuid)
returns table (
  full_name text, nim text, program jsonb, degree text, entry_year integer, status public.student_status
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.full_name, s.nim, sp.name, sp.degree, s.entry_year, s.status
  from public.students s
  join public.profiles p on p.id = s.profile_id
  join public.study_programs sp on sp.id = s.study_program_id
  where s.id = p_student_id;
$$;

-- Grade appeals ----------------------------------------------------------------------------------------

create function public.grade_as_json(p_enrollment_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'assignment', g.assignment_score, 'uts', g.uts_score, 'uas', g.uas_score, 'final', g.final_score,
    'letter', g.letter
  )
  from public.grades g
  where g.enrollment_id = p_enrollment_id;
$$;

-- Classes of the signed-in student whose grade was published at most 7 days ago, and not appealed yet.
-- The same number of days as in src/lib/academic/appeals.ts.
create function public.appealable_classes()
returns table (class_id uuid, course jsonb, section text, letter text, closes_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, co.name, c.section, g.letter, c.grades_published_at + interval '7 days'
  from public.enrollments e
  join public.students s on s.id = e.student_id and s.profile_id = public.current_profile_id()
  join public.classes c on c.id = e.class_id
  join public.courses co on co.id = c.course_id and co.kind = 'regular'
  join public.grades g on g.enrollment_id = e.id and g.letter is not null
  where c.grades_published_at > now() - interval '7 days'
    and not exists (select 1 from public.grade_appeals a where a.enrollment_id = e.id)
  order by c.grades_published_at;
$$;

create function public.appeal_grade(p_class_id uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students := public.current_student();
  the_class public.classes;
  enrollment public.enrollments;
  parts jsonb;
  clean text := btrim(p_reason, E' \t\r\n');
  new_id uuid;
begin
  select * into enrollment from public.enrollments where class_id = p_class_id and student_id = student.id;
  -- Locked, so the class cannot be reopened at the same moment.
  select c.* into the_class
  from public.classes c
  join public.courses co on co.id = c.course_id and co.kind = 'regular'
  where c.id = enrollment.class_id
  for share of c;
  if the_class.id is null then
    raise exception 'not_allowed';
  end if;
  parts := public.grade_as_json(enrollment.id);
  if the_class.grades_published_at is null or parts ->> 'letter' is null then
    raise exception 'grades_open';
  end if;
  if exists (select 1 from public.grade_appeals where enrollment_id = enrollment.id) then
    raise exception 'already_appealed';
  end if;
  if now() >= the_class.grades_published_at + interval '7 days' then
    raise exception 'appeal_closed';
  end if;
  if coalesce(clean, '') = '' then
    raise exception 'reason_required';
  end if;
  if length(clean) > 1000 then
    raise exception 'too_long';
  end if;
  insert into public.grade_appeals (enrollment_id, reason, status, before, is_demo)
  values (enrollment.id, clean, 'lecturer', parts, enrollment.is_demo)
  returning id into new_id;
  perform public.notify_person(
    l.profile_id, enrollment.is_demo, 'appeal_submitted',
    jsonb_build_object('student', p.full_name, 'course', co.name, 'section', the_class.section), '/lecturer/services'
  )
  from public.lecturers l, public.profiles p, public.courses co
  where l.id = the_class.lecturer_id and p.id = student.profile_id and co.id = the_class.course_id;
  return new_id;
exception
  when unique_violation then
    raise exception 'already_appealed';
end;
$$;

-- Internal: the student or the lecturer hears how an appeal ended.
create function public.notify_appeal(p_appeal public.grade_appeals, p_message_key text, p_to text)
returns void
language sql
security definer
set search_path = ''
as $$
  select public.notify_person(
    case when p_to = 'student' then s.profile_id else l.profile_id end, p_appeal.is_demo, p_message_key,
    jsonb_build_object(
      'course', co.name, 'section', c.section, 'student', p.full_name, 'letter', p_appeal.after ->> 'letter'
    ),
    '/' || p_to || '/services'
  )
  from public.enrollments e
  join public.students s on s.id = e.student_id
  join public.profiles p on p.id = s.profile_id
  join public.classes c on c.id = e.class_id
  join public.courses co on co.id = c.course_id
  join public.lecturers l on l.id = c.lecturer_id
  where e.id = p_appeal.enrollment_id;
$$;

-- The lecturer keeps the grade (no scores), or proposes {"assignment", "uts", "uas"}. Nothing changes yet.
create function public.answer_appeal(p_appeal_id uuid, p_note text, p_scores jsonb default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  appeal public.grade_appeals;
  enrollment public.enrollments;
  the_class public.classes;
  current_parts jsonb;
  clean text := btrim(p_note, E' \t\r\n');
  assignment numeric;
  uts numeric;
  uas numeric;
  final numeric;
begin
  select * into appeal from public.grade_appeals where id = p_appeal_id for update;
  select * into enrollment from public.enrollments where id = appeal.enrollment_id;
  if appeal.id is null or not public.teaches(enrollment.class_id) then
    raise exception 'not_allowed';
  end if;
  if appeal.status <> 'lecturer' then
    raise exception 'already_decided';
  end if;
  if coalesce(clean, '') = '' then
    raise exception 'note_required';
  end if;
  if length(clean) > 1000 then
    raise exception 'too_long';
  end if;

  if p_scores is null or jsonb_typeof(p_scores) = 'null' then
    update public.grade_appeals
    set status = 'kept', lecturer_note = clean, lecturer_decided_at = now(), decided_at = now()
    where id = p_appeal_id
    returning * into appeal;
    perform public.notify_appeal(appeal, 'appeal_kept', 'student');
    return;
  end if;

  select * into the_class from public.classes where id = enrollment.class_id for share;
  if the_class.grades_published_at is null then
    raise exception 'grades_open';
  end if;
  if jsonb_typeof(p_scores) <> 'object'
    or jsonb_typeof(p_scores -> 'assignment') is distinct from 'number'
    or jsonb_typeof(p_scores -> 'uts') is distinct from 'number'
    or jsonb_typeof(p_scores -> 'uas') is distinct from 'number' then
    raise exception 'invalid_score';
  end if;
  assignment := round((p_scores ->> 'assignment')::numeric, 2);
  uts := round((p_scores ->> 'uts')::numeric, 2);
  uas := round((p_scores ->> 'uas')::numeric, 2);
  if not (assignment between 0 and 100 and uts between 0 and 100 and uas between 0 and 100) then
    raise exception 'invalid_score';
  end if;
  -- With more than 3 absences there was no UAS, and an appeal does not change that.
  if uas <> 0 and public.lecture_absences(the_class.id, enrollment.student_id) > 3 then
    raise exception 'uas_blocked';
  end if;
  current_parts := public.grade_as_json(enrollment.id);
  if (assignment, uts, uas) is not distinct from (
    (current_parts ->> 'assignment')::numeric, (current_parts ->> 'uts')::numeric, (current_parts ->> 'uas')::numeric
  ) then
    raise exception 'nothing_changed';
  end if;
  final := round((
    assignment * the_class.weight_assignment + uts * the_class.weight_uts + uas * the_class.weight_uas
  ) / 100, 2);
  update public.grade_appeals
  set status = 'admin', lecturer_note = clean, lecturer_decided_at = now(), before = current_parts,
    after = jsonb_build_object(
      'assignment', assignment, 'uts', uts, 'uas', uas, 'final', final,
      'letter', (select g.letter from public.grade_for(final) g)
    )
  where id = p_appeal_id;
end;
$$;

-- Only here a published grade changes without reopening the class: one row, and logged.
create function public.confirm_appeal(p_appeal_id uuid, p_is_confirmed boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  appeal public.grade_appeals;
  the_class public.classes;
  grade public.grades;
  clean text := nullif(btrim(p_note, E' \t\r\n'), '');
begin
  perform public.require_admin();
  select * into appeal from public.grade_appeals where id = p_appeal_id for update;
  if not found or p_is_confirmed is null then
    raise exception 'not_allowed';
  end if;
  if appeal.status = 'lecturer' then
    raise exception 'not_your_turn';
  end if;
  if appeal.status <> 'admin' then
    raise exception 'already_decided';
  end if;
  if length(clean) > 1000 then
    raise exception 'too_long';
  end if;
  if not p_is_confirmed then
    if clean is null then
      raise exception 'note_required';
    end if;
    update public.grade_appeals set status = 'refused', admin_note = clean, decided_at = now()
    where id = p_appeal_id
    returning * into appeal;
    perform public.notify_appeal(appeal, 'appeal_refused', 'student');
    perform public.notify_appeal(appeal, 'correction_refused', 'lecturer');
    return;
  end if;

  select c.* into the_class
  from public.classes c
  join public.enrollments e on e.class_id = c.id
  where e.id = appeal.enrollment_id
  for share of c;
  if the_class.grades_published_at is null then
    raise exception 'grades_open';
  end if;
  select * into grade from public.grades where enrollment_id = appeal.enrollment_id for update;
  -- The class was reopened in the meantime, and this grade is not the one the lecturer looked at.
  if public.grade_as_json(appeal.enrollment_id) is distinct from appeal.before then
    raise exception 'grade_moved';
  end if;
  update public.grades
  set assignment_score = (appeal.after ->> 'assignment')::numeric,
    uts_score = (appeal.after ->> 'uts')::numeric,
    uas_score = (appeal.after ->> 'uas')::numeric,
    final_score = (appeal.after ->> 'final')::numeric,
    letter = appeal.after ->> 'letter',
    points = (select g.points from public.grade_for((appeal.after ->> 'final')::numeric) g)
  where id = grade.id;
  update public.grade_appeals set status = 'corrected', admin_note = clean, decided_at = now()
  where id = p_appeal_id
  returning * into appeal;
  perform public.write_audit(
    'grade_changed', 'grade', grade.id,
    jsonb_build_object('assignment', grade.assignment_score, 'uts', grade.uts_score, 'uas', grade.uas_score),
    appeal.after - 'final' - 'letter', appeal.lecturer_note, grade.is_demo
  );
  perform public.notify_appeal(appeal, 'appeal_corrected', 'student');
  perform public.notify_appeal(appeal, 'correction_confirmed', 'lecturer');
end;
$$;

-- Students get their own, lecturers those of their classes, admins everything. A proposal and its note stay hidden
-- from the student until an admin has decided.
create function public.appeal_list()
returns table (
  appeal_id uuid, class_id uuid, course jsonb, section text, student_name text, nim text, reason text, status text,
  sent_at timestamptz, before jsonb, after jsonb, weight_assignment integer, weight_uts integer, weight_uas integer,
  is_uas_blocked boolean, lecturer_note text, admin_note text, decided_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, c.id, co.name, c.section, p.full_name, s.nim, a.reason, a.status, a.created_at, a.before,
    case when mine.is_mine and a.status <> 'corrected' then null else a.after end,
    c.weight_assignment::integer, c.weight_uts::integer, c.weight_uas::integer,
    public.lecture_absences(c.id, s.id) > 3,
    case when mine.is_mine and a.decided_at is null then null else a.lecturer_note end,
    a.admin_note, a.decided_at
  from public.grade_appeals a
  join public.enrollments e on e.id = a.enrollment_id
  join public.students s on s.id = e.student_id
  join public.profiles p on p.id = s.profile_id
  join public.classes c on c.id = e.class_id
  join public.courses co on co.id = c.course_id
  cross join lateral (select s.profile_id = public.current_profile_id() as is_mine) as mine
  where mine.is_mine or public.current_role_name() = 'admin' or public.teaches(c.id)
  order by a.created_at desc
  limit 300;
$$;

-- Consultations ---------------------------------------------------------------------------------------

-- Internal: classes and sidang. One lock for each lecturer, so a slot and a moved class cannot take the same time.
create function public.lock_lecturer_time(p_lecturer_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended('lecturer_time:' || p_lecturer_id, 0));
$$;

create function public.lecturer_is_busy(p_lecturer_id uuid, p_starts_at timestamptz, p_ends_at timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.class_sessions s
    join public.classes c on c.id = s.class_id
    where c.lecturer_id = p_lecturer_id and s.status = 'scheduled'
      and s.starts_at < p_ends_at and s.ends_at > p_starts_at
  ) or exists (
    select 1
    from public.thesis_defenses d
    join public.thesis_scores sc on sc.defense_id = d.id
    where sc.lecturer_id = p_lecturer_id and d.result is null
      and d.starts_at < p_ends_at and d.ends_at > p_starts_at
  );
$$;

create function public.student_is_busy(p_student_id uuid, p_starts_at timestamptz, p_ends_at timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.class_sessions s
    join public.enrollments e on e.class_id = s.class_id
    where e.student_id = p_student_id and s.status = 'scheduled'
      and s.starts_at < p_ends_at and s.ends_at > p_starts_at
  ) or exists (
    select 1
    from public.thesis_defenses d
    join public.theses t on t.id = d.thesis_id
    where t.student_id = p_student_id and d.result is null
      and d.starts_at < p_ends_at and d.ends_at > p_starts_at
  );
$$;

-- Several slots in a row on one day. Either all of them are made, or none.
create function public.open_consultation_slots(
  p_starts_at timestamptz, p_minutes integer, p_count integer, p_mode public.session_mode, p_room text,
  p_meeting_url text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.lecturers;
  ends_at timestamptz;
  place text := nullif(btrim(p_room), '');
  link text := nullif(btrim(p_meeting_url), '');
  is_shared boolean := public.is_public_demo_account();
begin
  select * into me from public.lecturers where profile_id = public.current_profile_id();
  if not found or p_mode is null then
    raise exception 'not_allowed';
  end if;
  if p_minutes is null or p_minutes not in (15, 20, 30, 45, 60) or p_count is null or p_count not between 1 and 8 then
    raise exception 'invalid_slots';
  end if;
  ends_at := p_starts_at + make_interval(mins => p_minutes * p_count);
  if p_starts_at is null or p_starts_at <= now() or p_starts_at > now() + interval '90 days'
    or (p_starts_at at time zone 'Asia/Jakarta')::date
      <> ((ends_at - interval '1 second') at time zone 'Asia/Jakarta')::date then
    raise exception 'invalid_time';
  end if;
  if p_mode = 'onsite' and (place is null or length(place) > 100) then
    raise exception 'room_required';
  end if;
  if p_mode = 'online' and (link is null or link !~ '^https://' or length(link) > 500) then
    raise exception 'meeting_url_required';
  end if;

  perform public.lock_lecturer_time(me.id);
  if public.lecturer_is_busy(me.id, p_starts_at, ends_at) or exists (
    select 1 from public.consultation_slots s
    where s.lecturer_id = me.id and s.cancelled_at is null
      and s.starts_at < open_consultation_slots.ends_at and s.ends_at > p_starts_at
  ) then
    raise exception 'lecturer_busy';
  end if;
  if (
    select count(*) from public.consultation_slots s where s.lecturer_id = me.id and s.starts_at > now()
  ) + p_count > 100 then
    raise exception 'too_many_slots';
  end if;

  insert into public.consultation_slots (lecturer_id, starts_at, ends_at, mode, room, meeting_url, is_demo)
  select me.id, p_starts_at + make_interval(mins => p_minutes * n), p_starts_at + make_interval(mins => p_minutes * (n + 1)),
    p_mode, case when p_mode = 'onsite' then place end, case when p_mode = 'online' then link end,
    me.is_demo or is_shared
  from generate_series(0, p_count - 1) as n;
  -- At most one unread message for each advisee, however often slots are opened.
  perform public.notify_once(
    s.profile_id, me.is_demo, 'consultation_open', jsonb_build_object('name', p.full_name), '/student/consultations'
  )
  from public.students s, public.profiles p
  where s.advisor_id = me.id and s.status not in ('graduated', 'withdrawn') and p.id = me.profile_id;
  return p_count;
end;
$$;

-- What an advisee can choose from. The meeting link comes after booking.
create function public.free_consultation_slots()
returns table (
  slot_id uuid, starts_at timestamptz, ends_at timestamptz, mode public.session_mode, room text, is_clash boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.starts_at, c.ends_at, c.mode, c.room, public.student_is_busy(s.id, c.starts_at, c.ends_at)
  from public.students s
  join public.consultation_slots c on c.lecturer_id = s.advisor_id
  where s.profile_id = public.current_profile_id() and s.status not in ('graduated', 'withdrawn')
    and c.student_id is null and c.starts_at > now()
  order by c.starts_at;
$$;

-- The bookings of a student, or every slot of a lecturer. Nobody else gets anything.
create function public.my_consultations()
returns table (
  slot_id uuid, starts_at timestamptz, ends_at timestamptz, mode public.session_mode, room text, meeting_url text,
  person_name text, is_booked boolean, topic text, cancelled_at timestamptz, cancel_reason text, note text
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.starts_at, c.ends_at, c.mode, c.room, c.meeting_url,
    case when l.profile_id = me.id then sp.full_name else lp.full_name end,
    c.student_id is not null, c.topic, c.cancelled_at, c.cancel_reason, c.note
  from (select public.current_profile_id() as id) as me
  join public.consultation_slots c on true
  join public.lecturers l on l.id = c.lecturer_id
  join public.profiles lp on lp.id = l.profile_id
  left join public.students s on s.id = c.student_id
  left join public.profiles sp on sp.id = s.profile_id
  where (l.profile_id = me.id or s.profile_id = me.id) and c.ends_at > now() - interval '1 year'
  order by c.starts_at;
$$;

create function public.book_consultation(p_slot_id uuid, p_topic text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students;
  slot public.consultation_slots;
  clean text := btrim(p_topic, E' \t\r\n');
begin
  -- The student is locked first, so two bookings at the same moment cannot both be the only one.
  select * into student from public.students where profile_id = public.current_profile_id() for update;
  if not found or student.status in ('graduated', 'withdrawn') then
    raise exception 'not_allowed';
  end if;
  select * into slot from public.consultation_slots where id = p_slot_id for update;
  if not found then
    raise exception 'slot_gone';
  end if;
  if slot.lecturer_id is distinct from student.advisor_id then
    raise exception 'not_allowed';
  end if;
  if slot.student_id is not null then
    raise exception 'slot_taken';
  end if;
  if slot.starts_at <= now() then
    raise exception 'slot_gone';
  end if;
  if coalesce(clean, '') = '' then
    raise exception 'topic_required';
  end if;
  if length(clean) > 300 then
    raise exception 'too_long';
  end if;
  if exists (
    select 1 from public.consultation_slots c
    where c.student_id = student.id and c.cancelled_at is null and c.ends_at > now()
  ) then
    raise exception 'has_booking';
  end if;
  if public.student_is_busy(student.id, slot.starts_at, slot.ends_at) then
    raise exception 'student_busy';
  end if;
  update public.consultation_slots set student_id = student.id, topic = clean, booked_at = now() where id = p_slot_id;
  perform public.notify_person(
    l.profile_id, slot.is_demo or student.is_demo, 'consultation_booked',
    jsonb_build_object('student', p.full_name, 'to', slot.starts_at), '/lecturer/consultations'
  )
  from public.lecturers l, public.profiles p
  where l.id = slot.lecturer_id and p.id = student.profile_id;
end;
$$;

-- The student gives the slot back, and someone else can take it.
create function public.give_back_consultation(p_slot_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  slot public.consultation_slots;
  student public.students := public.current_student();
begin
  select * into slot from public.consultation_slots where id = p_slot_id for update;
  if not found or student.id is null or slot.student_id is distinct from student.id
    or slot.cancelled_at is not null then
    raise exception 'not_allowed';
  end if;
  if slot.starts_at <= now() then
    raise exception 'too_late';
  end if;
  update public.consultation_slots set student_id = null, topic = null, booked_at = null where id = p_slot_id;
  perform public.notify_person(
    l.profile_id, slot.is_demo, 'consultation_given_back',
    jsonb_build_object('student', p.full_name, 'to', slot.starts_at), '/lecturer/consultations'
  )
  from public.lecturers l, public.profiles p
  where l.id = slot.lecturer_id and p.id = student.profile_id;
end;
$$;

-- A free slot disappears. A booked one stays for the student, with the reason.
create function public.cancel_consultation(p_slot_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  slot public.consultation_slots;
  me public.lecturers;
  clean text := btrim(p_reason, E' \t\r\n');
begin
  select * into slot from public.consultation_slots where id = p_slot_id for update;
  select * into me from public.lecturers where profile_id = public.current_profile_id();
  if slot.id is null or me.id is null or slot.lecturer_id <> me.id or slot.cancelled_at is not null then
    raise exception 'not_allowed';
  end if;
  if slot.starts_at <= now() then
    raise exception 'too_late';
  end if;
  if slot.student_id is null then
    delete from public.consultation_slots where id = p_slot_id;
    return;
  end if;
  if coalesce(clean, '') = '' then
    raise exception 'reason_required';
  end if;
  if length(clean) > 300 then
    raise exception 'too_long';
  end if;
  update public.consultation_slots set cancelled_at = now(), cancel_reason = clean where id = p_slot_id;
  perform public.notify_person(
    s.profile_id, slot.is_demo, 'consultation_cancelled',
    jsonb_build_object('name', p.full_name, 'to', slot.starts_at, 'reason', clean), '/student/consultations'
  )
  from public.students s, public.profiles p
  where s.id = slot.student_id and p.id = me.profile_id;
end;
$$;

-- For the student, once the meeting has started. The first one sends a notification, without the text.
create function public.save_consultation_note(p_slot_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  slot public.consultation_slots;
  me public.lecturers;
  clean text := nullif(btrim(p_note, E' \t\r\n'), '');
begin
  select * into slot from public.consultation_slots where id = p_slot_id for update;
  select * into me from public.lecturers where profile_id = public.current_profile_id();
  if slot.id is null or me.id is null or slot.lecturer_id <> me.id or slot.student_id is null
    or slot.cancelled_at is not null then
    raise exception 'not_allowed';
  end if;
  if slot.starts_at > now() then
    raise exception 'too_early';
  end if;
  if length(clean) > 2000 then
    raise exception 'too_long';
  end if;
  update public.consultation_slots set note = clean where id = p_slot_id;
  if slot.note is null and clean is not null then
    perform public.notify_person(
      s.profile_id, slot.is_demo, 'consultation_note', jsonb_build_object('name', p.full_name),
      '/student/consultations'
    )
    from public.students s, public.profiles p
    where s.id = slot.student_id and p.id = me.profile_id;
  end if;
end;
$$;

-- Internal: a class or sidang takes this time. A booked consultation stops it, and free slots make room.
create function public.clear_consultation_slots(p_lecturer_id uuid, p_starts_at timestamptz, p_ends_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_lecturer_time(p_lecturer_id);
  if exists (
    select 1 from public.consultation_slots c
    where c.lecturer_id = p_lecturer_id and c.student_id is not null and c.cancelled_at is null
      and c.starts_at < p_ends_at and c.ends_at > p_starts_at
  ) then
    raise exception 'lecturer_busy' using detail = p_lecturer_id;
  end if;
  delete from public.consultation_slots c
  where c.lecturer_id = p_lecturer_id and c.student_id is null
    and c.starts_at < p_ends_at and c.ends_at > p_starts_at;
end;
$$;

create function public.clear_slots_for_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.clear_consultation_slots(c.lecturer_id, new.starts_at, new.ends_at)
  from public.classes c
  where c.id = new.class_id;
  return null;
end;
$$;
create trigger clear_slots_for_session after update of starts_at, ends_at, status on public.class_sessions
  for each row
  when (new.status = 'scheduled' and (old.starts_at, old.ends_at, old.status) is distinct from
    (new.starts_at, new.ends_at, new.status))
  execute function public.clear_slots_for_session();

create function public.clear_slots_for_defense()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  defense public.thesis_defenses;
begin
  select * into defense from public.thesis_defenses where id = new.defense_id;
  if defense.result is not null or defense.ends_at <= now() then
    return null;
  end if;
  perform public.clear_consultation_slots(new.lecturer_id, defense.starts_at, defense.ends_at);
  if exists (
    select 1
    from public.consultation_slots c
    join public.theses t on t.student_id = c.student_id
    where t.id = defense.thesis_id and c.cancelled_at is null
      and c.starts_at < defense.ends_at and c.ends_at > defense.starts_at
  ) then
    raise exception 'student_busy';
  end if;
  return null;
end;
$$;
create trigger clear_slots_for_defense after insert on public.thesis_scores
  for each row execute function public.clear_slots_for_defense();

-- Who may call what ----------------------------------------------------------------------------------

revoke all on function
  public.current_student(), public.request_block(uuid, text), public.my_request_options(),
  public.request_service(text, text), public.withdraw_request(uuid), public.review_request(uuid, boolean, text),
  public.request_list(), public.verify_letter(text), public.student_card(uuid), public.grade_as_json(uuid),
  public.appealable_classes(), public.appeal_grade(uuid, text),
  public.notify_appeal(public.grade_appeals, text, text), public.answer_appeal(uuid, text, jsonb),
  public.confirm_appeal(uuid, boolean, text), public.appeal_list(), public.lock_lecturer_time(uuid),
  public.lecturer_is_busy(uuid, timestamptz, timestamptz), public.student_is_busy(uuid, timestamptz, timestamptz),
  public.open_consultation_slots(timestamptz, integer, integer, public.session_mode, text, text),
  public.free_consultation_slots(), public.my_consultations(), public.book_consultation(uuid, text),
  public.give_back_consultation(uuid), public.cancel_consultation(uuid, text),
  public.save_consultation_note(uuid, text), public.clear_consultation_slots(uuid, timestamptz, timestamptz),
  public.clear_slots_for_session(), public.clear_slots_for_defense()
from public, anon, authenticated;

grant execute on function
  public.my_request_options(), public.request_service(text, text), public.withdraw_request(uuid),
  public.review_request(uuid, boolean, text), public.request_list(), public.appealable_classes(),
  public.appeal_grade(uuid, text), public.answer_appeal(uuid, text, jsonb),
  public.confirm_appeal(uuid, boolean, text), public.appeal_list(),
  public.open_consultation_slots(timestamptz, integer, integer, public.session_mode, text, text),
  public.free_consultation_slots(), public.my_consultations(), public.book_consultation(uuid, text),
  public.give_back_consultation(uuid), public.cancel_consultation(uuid, text),
  public.save_consultation_note(uuid, text)
to authenticated, service_role;

-- Only after the server checked a code or a signature.
grant execute on function public.verify_letter(text), public.student_card(uuid) to service_role;
