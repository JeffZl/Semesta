-- Skripsi from the title to the grade, and graduation.

create type public.thesis_status as enum (
  'submitted', 'returned', 'guidance', 'defense', 'revision', 'final', 'finished'
);
create type public.guidance_status as enum ('pending', 'confirmed', 'returned');
create type public.defense_result as enum ('failed', 'passed', 'revisions');
create type public.panel_role as enum ('supervisor', 'examiner');

-- Tables ---------------------------------------------------------------------------------------------

create table public.theses (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  student_id uuid not null references public.students (id),
  title text not null check (btrim(title) <> '' and length(title) <= 300),
  abstract text not null check (btrim(abstract) <> '' and length(abstract) <= 5000),
  preferred_supervisor_id uuid not null references public.lecturers (id),
  status public.thesis_status not null default 'submitted',
  seminar_passed_at timestamptz,
  final_file_path text,
  -- From the coordinator: why the title came back, or why the seminar must be repeated.
  note text
);
create unique index one_active_thesis on public.theses (student_id) where status <> 'finished';
create index on public.theses (student_id);
create index on public.theses (preferred_supervisor_id);

-- One row for each semester of work, so an unfinished thesis continues in the next one.
create table public.thesis_enrollments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  thesis_id uuid not null references public.theses (id) on delete cascade,
  enrollment_id uuid not null unique references public.enrollments (id) on delete cascade
);
create index on public.thesis_enrollments (thesis_id);

create table public.thesis_supervisors (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  thesis_id uuid not null references public.theses (id) on delete cascade,
  lecturer_id uuid not null references public.lecturers (id),
  defense_approved_at timestamptz,
  unique (thesis_id, lecturer_id)
);
create index on public.thesis_supervisors (lecturer_id);

create table public.thesis_guidance_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  thesis_id uuid not null references public.theses (id) on delete cascade,
  supervisor_id uuid not null references public.lecturers (id),
  met_on date not null,
  notes text not null check (btrim(notes) <> '' and length(notes) <= 2000),
  file_path text,
  status public.guidance_status not null default 'pending',
  feedback text,
  unique (thesis_id, supervisor_id, met_on)
);
create index on public.thesis_guidance_logs (supervisor_id);

create table public.thesis_defenses (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  thesis_id uuid not null references public.theses (id) on delete cascade,
  attempt integer not null check (attempt > 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  room text,
  meeting_url text,
  result public.defense_result,
  revision_notes text,
  unique (thesis_id, attempt),
  check (ends_at > starts_at),
  check ((room is null) <> (meeting_url is null)),
  check (meeting_url ~ '^https://'),
  check (result is distinct from 'revisions' or revision_notes is not null)
);
create index on public.thesis_defenses (starts_at);

-- The panel of a sidang: every supervisor and two examiners. The score is empty until they give it.
create table public.thesis_scores (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  defense_id uuid not null references public.thesis_defenses (id) on delete cascade,
  lecturer_id uuid not null references public.lecturers (id),
  role public.panel_role not null,
  score numeric(5, 2) check (score between 0 and 100),
  unique (defense_id, lecturer_id)
);
create index on public.thesis_scores (lecturer_id);

-- Who is who -----------------------------------------------------------------------------------------

create function public.current_lecturer_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.lecturers where profile_id = public.current_profile_id();
$$;

-- The thesis class of the latest semester of work. Its lecturer is the coordinator.
create function public.thesis_class(p_thesis_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select e.class_id
  from public.thesis_enrollments te
  join public.enrollments e on e.id = te.enrollment_id
  join public.classes c on c.id = e.class_id
  join public.semesters se on se.id = c.semester_id
  where te.thesis_id = p_thesis_id
  order by se.starts_on desc
  limit 1;
$$;

create function public.owns_thesis(p_thesis_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.theses t join public.students s on s.id = t.student_id
    where t.id = p_thesis_id and s.profile_id = public.current_profile_id()
  );
$$;

create function public.coordinates_thesis(p_thesis_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.teaches(public.thesis_class(p_thesis_id)), false);
$$;

create function public.supervises_thesis(p_thesis_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.thesis_supervisors
    where thesis_id = p_thesis_id and lecturer_id = public.current_lecturer_id()
  );
$$;

create function public.examines_thesis(p_thesis_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.thesis_scores sc join public.thesis_defenses d on d.id = sc.defense_id
    where d.thesis_id = p_thesis_id and sc.role = 'examiner' and sc.lecturer_id = public.current_lecturer_id()
  );
$$;

create function public.can_read_thesis(p_thesis_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_role_name() = 'admin', false)
    or public.owns_thesis(p_thesis_id)
    or public.supervises_thesis(p_thesis_id)
    or public.examines_thesis(p_thesis_id)
    or public.coordinates_thesis(p_thesis_id);
$$;

-- Scores stay hidden from the student until the grade is published.
create function public.can_read_thesis_scores(p_defense_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.thesis_defenses d join public.theses t on t.id = d.thesis_id
    where d.id = p_defense_id and public.can_read_thesis(t.id)
      and (t.status = 'finished' or not public.owns_thesis(t.id))
  );
$$;

-- Row Level Security ---------------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'theses', 'thesis_enrollments', 'thesis_supervisors', 'thesis_guidance_logs', 'thesis_defenses', 'thesis_scores'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format(
      'create trigger guard_demo_rows before insert or update or delete on public.%I
       for each row execute function public.guard_demo_rows()', t
    );
  end loop;
end;
$$;

create policy "Own, supervised, examined, coordinated, admin" on public.theses for select to authenticated
  using (public.can_read_thesis(id));
create policy "With the thesis" on public.thesis_enrollments for select to authenticated
  using (public.can_read_thesis(thesis_id));
create policy "With the thesis" on public.thesis_supervisors for select to authenticated
  using (public.can_read_thesis(thesis_id));
create policy "With the thesis" on public.thesis_guidance_logs for select to authenticated
  using (public.can_read_thesis(thesis_id));
create policy "With the thesis" on public.thesis_defenses for select to authenticated
  using (public.can_read_thesis(thesis_id));
create policy "With the thesis, own after publishing" on public.thesis_scores for select to authenticated
  using (public.can_read_thesis_scores(defense_id));

-- Results --------------------------------------------------------------------------------------------

-- A thesis is graded one student at a time, so its grade counts as soon as it exists.
create or replace function public.course_results(p_student_id uuid)
returns table (course_id uuid, semester_id uuid, starts_on date, sks integer, letter text, points numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select co.id, se.id, se.starts_on, co.sks, g.letter, g.points
  from public.enrollments e
  join public.classes c on c.id = e.class_id
  join public.courses co on co.id = c.course_id
  join public.semesters se on se.id = c.semester_id
  join public.grades g on g.enrollment_id = e.id
  where e.student_id = p_student_id and g.points is not null
    and (c.grades_published_at is not null or co.kind = 'thesis');
$$;

create or replace function public.can_read_grade(p_enrollment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.enrollments e
    join public.classes c on c.id = e.class_id
    join public.courses co on co.id = c.course_id
    join public.students s on s.id = e.student_id
    join public.lecturers l on l.id = c.lecturer_id
    where e.id = p_enrollment_id
      and (
        l.profile_id = public.current_profile_id()
        or (
          s.profile_id = public.current_profile_id()
          and (c.grades_published_at is not null or co.kind = 'thesis')
        )
      )
  );
$$;

-- Earlier semesters in which the thesis was not finished. They have no grade and stay out of the IPS and IPK.
create function public.thesis_in_progress(p_student_id uuid)
returns table (
  course_id uuid, code text, name jsonb, sks integer, semester_id uuid, academic_year text,
  term public.semester_term, starts_on date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (
    coalesce(public.current_role_name() = 'admin', false)
    or public.advises(p_student_id)
    or exists (select 1 from public.students s where s.id = p_student_id and s.profile_id = public.current_profile_id())
  ) then
    raise exception 'not_allowed';
  end if;
  return query
    select co.id, co.code, co.name, co.sks, se.id, se.academic_year, se.term, se.starts_on
    from public.enrollments e
    join public.classes c on c.id = e.class_id
    join public.courses co on co.id = c.course_id and co.kind = 'thesis'
    join public.semesters se on se.id = c.semester_id and not se.is_active
    where e.student_id = p_student_id
      and not exists (select 1 from public.grades g where g.enrollment_id = e.id and g.points is not null)
    order by se.starts_on;
end;
$$;

-- Helpers for the steps ------------------------------------------------------------------------------

-- Whether the student took the thesis in their KRS for the active semester.
create function public.thesis_is_registered(p_thesis_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.classes c
    join public.semesters se on se.id = c.semester_id
    where c.id = public.thesis_class(p_thesis_id)
      and not exists (select 1 from public.semesters a where a.is_active and a.starts_on > se.starts_on)
  );
$$;

-- Internal: the thesis, locked, when the caller has this duty and it is at one of these steps.
create function public.lock_thesis(p_thesis_id uuid, p_duty text, p_steps public.thesis_status[])
returns public.theses
language plpgsql
security definer
set search_path = ''
as $$
declare
  thesis public.theses;
begin
  select * into thesis from public.theses where id = p_thesis_id for update;
  if not found or not (case p_duty
    when 'student' then public.owns_thesis(p_thesis_id)
    when 'supervisor' then public.supervises_thesis(p_thesis_id)
    when 'coordinator' then public.coordinates_thesis(p_thesis_id)
    when 'admin' then coalesce(public.current_role_name() = 'admin', false)
    else false
  end) then
    raise exception 'not_allowed';
  end if;
  if not thesis.status = any (p_steps) then
    raise exception 'wrong_step';
  end if;
  -- After a semester ends, the student continues only once the thesis is in their new KRS.
  if p_duty = 'student' and not public.thesis_is_registered(p_thesis_id) then
    raise exception 'not_registered';
  end if;
  return thesis;
end;
$$;

-- Internal: tells everyone in p_to, except the person who did it.
create function public.notify_thesis(p_thesis_id uuid, p_message_key text, p_params jsonb, p_to text[])
returns void
language sql
security definer
set search_path = ''
as $$
  select public.notify_person(
    person.profile_id, t.is_demo or p.is_demo_account, p_message_key,
    p_params || jsonb_build_object('student', sp.full_name),
    case when person.profile_id = s.profile_id then '/student/thesis' else '/lecturer/thesis/' || t.id end
  )
  from public.theses t
  join public.students s on s.id = t.student_id
  join public.profiles sp on sp.id = s.profile_id
  cross join lateral (
    select s.profile_id where 'student' = any (p_to)
    union
    select l.profile_id
    from public.thesis_supervisors ts join public.lecturers l on l.id = ts.lecturer_id
    where ts.thesis_id = t.id and 'supervisors' = any (p_to)
    union
    select l.profile_id
    from public.classes c join public.lecturers l on l.id = c.lecturer_id
    where c.id = public.thesis_class(t.id) and 'coordinator' = any (p_to)
    union
    select l.profile_id
    from public.thesis_defenses d
    join public.thesis_scores sc on sc.defense_id = d.id and sc.role = 'examiner'
    join public.lecturers l on l.id = sc.lecturer_id
    where d.thesis_id = t.id and 'examiners' = any (p_to)
      and d.attempt = (select max(x.attempt) from public.thesis_defenses x where x.thesis_id = t.id)
  ) as person (profile_id)
  join public.profiles p on p.id = person.profile_id
  where t.id = p_thesis_id and person.profile_id is distinct from public.current_profile_id();
$$;

-- An approved KRS with the thesis in it continues the same thesis.
create function public.continue_thesis()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.thesis_enrollments (thesis_id, enrollment_id, is_demo)
  select t.id, new.id, new.is_demo
  from public.theses t, public.classes c
  join public.courses co on co.id = c.course_id and co.kind = 'thesis'
  where t.student_id = new.student_id and t.status <> 'finished' and c.id = new.class_id
  on conflict (enrollment_id) do nothing;
  return null;
end;
$$;
create trigger continue_thesis after insert on public.enrollments
  for each row execute function public.continue_thesis();

-- 1. Title -------------------------------------------------------------------------------------------

create function public.submit_thesis(p_title text, p_abstract text, p_preferred_supervisor_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students;
  thesis public.theses;
  enrolled uuid;
begin
  -- Locked, so a double click cannot make two.
  select * into student from public.students where profile_id = public.current_profile_id() for update;
  if not found or student.status <> 'active' then
    raise exception 'not_allowed';
  end if;
  select * into thesis from public.theses where student_id = student.id and status <> 'finished' for update;
  if thesis.id is not null and thesis.status not in ('submitted', 'returned') then
    raise exception 'wrong_step';
  end if;

  select e.id into enrolled
  from public.enrollments e
  join public.classes c on c.id = e.class_id
  join public.courses co on co.id = c.course_id and co.kind = 'thesis'
  join public.semesters se on se.id = c.semester_id
  where e.student_id = student.id
    and not exists (select 1 from public.grades g where g.enrollment_id = e.id and g.points is not null)
    and not exists (select 1 from public.semesters a where a.is_active and a.starts_on > se.starts_on)
  order by se.starts_on desc
  limit 1;
  if enrolled is null then
    raise exception 'not_registered';
  end if;
  if coalesce(btrim(p_title), '') = '' or length(p_title) > 300 then
    raise exception 'title_required';
  end if;
  if coalesce(btrim(p_abstract), '') = '' or length(p_abstract) > 5000 then
    raise exception 'abstract_required';
  end if;
  if not exists (select 1 from public.lecturers where id = p_preferred_supervisor_id) then
    raise exception 'supervisor_required';
  end if;

  if thesis.id is null then
    insert into public.theses (student_id, title, abstract, preferred_supervisor_id, is_demo)
    values (student.id, btrim(p_title), btrim(p_abstract), p_preferred_supervisor_id, student.is_demo)
    returning * into thesis;
    insert into public.thesis_enrollments (thesis_id, enrollment_id, is_demo)
    values (thesis.id, enrolled, thesis.is_demo);
  else
    update public.theses
    set title = btrim(p_title), abstract = btrim(p_abstract), preferred_supervisor_id = p_preferred_supervisor_id,
      status = 'submitted', note = null
    where id = thesis.id;
  end if;
  perform public.notify_thesis(
    thesis.id, 'thesis_submitted', jsonb_build_object('title', btrim(p_title)), array['coordinator']
  );
  return thesis.id;
end;
$$;

-- For the coordinator. Approval assigns one or two supervisors.
create function public.review_thesis(p_thesis_id uuid, p_is_approved boolean, p_supervisor_ids uuid[], p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  thesis public.theses := public.lock_thesis(p_thesis_id, 'coordinator', '{submitted}');
  chosen uuid[] := array(select distinct unnest(p_supervisor_ids));
begin
  if not coalesce(p_is_approved, false) then
    if coalesce(btrim(p_note), '') = '' then
      raise exception 'note_required';
    end if;
    update public.theses set status = 'returned', note = btrim(p_note) where id = p_thesis_id;
    perform public.notify_thesis(
      p_thesis_id, 'thesis_returned', jsonb_build_object('note', btrim(p_note)), array['student']
    );
    return;
  end if;

  if cardinality(chosen) not between 1 and 2 or cardinality(chosen) <> cardinality(p_supervisor_ids)
    or (select count(*) from public.lecturers where id = any (chosen)) <> cardinality(chosen) then
    raise exception 'supervisor_required';
  end if;
  insert into public.thesis_supervisors (thesis_id, lecturer_id, is_demo)
  select p_thesis_id, lecturer_id, thesis.is_demo from unnest(chosen) as lecturer_id;
  update public.theses set status = 'guidance', note = null where id = p_thesis_id;
  perform public.notify_thesis(
    p_thesis_id, 'thesis_approved', jsonb_build_object('title', thesis.title), array['student']
  );
  perform public.notify_thesis(
    p_thesis_id, 'thesis_supervisor', jsonb_build_object('title', thesis.title), array['supervisors']
  );
end;
$$;

-- 2. Guidance ----------------------------------------------------------------------------------------

-- Adds a meeting, or changes one that is not confirmed yet. Returns the path of a file that is no longer used.
create function public.save_guidance(
  p_thesis_id uuid, p_log_id uuid, p_supervisor_id uuid, p_met_on date, p_notes text, p_upload_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  thesis public.theses := public.lock_thesis(p_thesis_id, 'student', '{guidance,defense,revision}');
  log public.thesis_guidance_logs;
  new_path text;
begin
  if not exists (
    select 1 from public.thesis_supervisors where thesis_id = p_thesis_id and lecturer_id = p_supervisor_id
  ) then
    raise exception 'supervisor_required';
  end if;
  if p_met_on is null or p_met_on > (now() at time zone 'Asia/Jakarta')::date
    or p_met_on < (thesis.created_at at time zone 'Asia/Jakarta')::date then
    raise exception 'invalid_date';
  end if;
  if coalesce(btrim(p_notes), '') = '' or length(p_notes) > 2000 then
    raise exception 'notes_required';
  end if;
  if p_log_id is not null then
    select * into log from public.thesis_guidance_logs where id = p_log_id and thesis_id = p_thesis_id for update;
    if not found then
      raise exception 'not_allowed';
    end if;
    if log.status = 'confirmed' then
      raise exception 'already_reviewed';
    end if;
  end if;
  if p_upload_id is not null then
    new_path := public.use_upload(p_upload_id, 'theses', p_thesis_id);
  end if;

  begin
    if log.id is null then
      insert into public.thesis_guidance_logs (thesis_id, supervisor_id, met_on, notes, file_path, is_demo)
      values (p_thesis_id, p_supervisor_id, p_met_on, btrim(p_notes), new_path, thesis.is_demo);
    else
      update public.thesis_guidance_logs
      set supervisor_id = p_supervisor_id, met_on = p_met_on, notes = btrim(p_notes),
        file_path = coalesce(new_path, file_path), status = 'pending', feedback = null
      where id = log.id;
    end if;
  exception
    when unique_violation then
      raise exception 'meeting_exists';
  end;

  -- Only the supervisor who has to confirm it.
  perform public.notify_person(l.profile_id, thesis.is_demo or p.is_demo_account, 'guidance_logged',
    jsonb_build_object('student', p.full_name), '/lecturer/thesis/' || p_thesis_id)
  from public.lecturers l, public.students s
  join public.profiles p on p.id = s.profile_id
  where l.id = p_supervisor_id and s.id = thesis.student_id;
  return case when new_path is not null then log.file_path end;
end;
$$;

create function public.review_guidance(p_log_id uuid, p_is_confirmed boolean, p_feedback text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  log public.thesis_guidance_logs;
begin
  select * into log from public.thesis_guidance_logs where id = p_log_id for update;
  if not found or log.supervisor_id is distinct from public.current_lecturer_id() then
    raise exception 'not_allowed';
  end if;
  if log.status <> 'pending' then
    raise exception 'already_reviewed';
  end if;
  if not coalesce(p_is_confirmed, false) and coalesce(btrim(p_feedback), '') = '' then
    raise exception 'note_required';
  end if;
  update public.thesis_guidance_logs
  set status = case when p_is_confirmed then 'confirmed' else 'returned' end::public.guidance_status,
    feedback = nullif(btrim(p_feedback), '')
  where id = p_log_id;
  if p_is_confirmed then
    perform public.notify_thesis(log.thesis_id, 'guidance_confirmed', '{}', array['student']);
  else
    perform public.notify_thesis(
      log.thesis_id, 'guidance_returned', jsonb_build_object('note', btrim(p_feedback)), array['student']
    );
  end if;
end;
$$;

-- 3. Seminar -----------------------------------------------------------------------------------------

create function public.record_seminar(p_thesis_id uuid, p_is_passed boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  thesis public.theses := public.lock_thesis(p_thesis_id, 'coordinator', '{guidance}');
begin
  if thesis.seminar_passed_at is not null then
    raise exception 'already_reviewed';
  end if;
  if p_is_passed then
    update public.theses set seminar_passed_at = now(), note = null where id = p_thesis_id;
    perform public.notify_thesis(p_thesis_id, 'seminar_passed', '{}', array['student', 'supervisors']);
    return;
  end if;
  if coalesce(btrim(p_note), '') = '' then
    raise exception 'note_required';
  end if;
  update public.theses set note = btrim(p_note) where id = p_thesis_id;
  perform public.notify_thesis(
    p_thesis_id, 'seminar_repeated', jsonb_build_object('note', btrim(p_note)), array['student', 'supervisors']
  );
end;
$$;

-- 4. Signing up for the sidang -----------------------------------------------------------------------

create function public.approve_defense(p_thesis_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_thesis(p_thesis_id, 'supervisor', '{guidance}');
  update public.thesis_supervisors set defense_approved_at = now()
  where thesis_id = p_thesis_id and lecturer_id = public.current_lecturer_id() and defense_approved_at is null;
  if found then
    perform public.notify_thesis(p_thesis_id, 'defense_approved', '{}', array['student']);
  end if;
end;
$$;

create function public.register_defense(p_thesis_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  thesis public.theses := public.lock_thesis(p_thesis_id, 'student', '{guidance}');
begin
  if thesis.seminar_passed_at is null then
    raise exception 'seminar_missing';
  end if;
  if (
    select count(*) from public.thesis_guidance_logs where thesis_id = p_thesis_id and status = 'confirmed'
  ) < 8 then
    raise exception 'meetings_missing';
  end if;
  if exists (
    select 1 from public.thesis_supervisors where thesis_id = p_thesis_id and defense_approved_at is null
  ) then
    raise exception 'approval_missing';
  end if;
  update public.theses set status = 'defense', note = null where id = p_thesis_id;
end;
$$;

-- 5. Sidang ------------------------------------------------------------------------------------------

-- For admins. Plans the first sidang, another one after a failed one, or a new time before anyone has scored.
-- When a lecturer has something else then, the detail of the error is their ID.
create function public.schedule_defense(
  p_thesis_id uuid, p_starts_at timestamptz, p_ends_at timestamptz, p_room text, p_meeting_url text,
  p_examiner_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  thesis public.theses := public.lock_thesis(p_thesis_id, 'admin', '{defense}');
  defense public.thesis_defenses;
  supervisors uuid[] := array(select lecturer_id from public.thesis_supervisors where thesis_id = p_thesis_id);
  examiners uuid[] := array(select distinct unnest(p_examiner_ids));
  place text := nullif(btrim(p_room), '');
  link text := nullif(btrim(p_meeting_url), '');
  busy uuid;
begin
  if p_starts_at is null or p_ends_at is null or p_starts_at <= now() or p_ends_at <= p_starts_at
    or p_ends_at > p_starts_at + interval '6 hours' then
    raise exception 'invalid_time';
  end if;
  if link is null and place is null then
    raise exception 'room_required';
  end if;
  if link is not null and (place is not null or link !~ '^https://') then
    raise exception 'meeting_url_required';
  end if;
  if cardinality(examiners) <> 2 or cardinality(p_examiner_ids) <> 2
    or (select count(*) from public.lecturers where id = any (examiners)) <> 2 then
    raise exception 'examiners_required';
  end if;
  if examiners && supervisors then
    raise exception 'examiner_is_supervisor';
  end if;

  -- One plan at a time, so two cannot take the same lecturer or room together.
  perform pg_advisory_xact_lock(hashtextextended('schedule_defense', 0));
  select * into defense from public.thesis_defenses where thesis_id = p_thesis_id order by attempt desc limit 1;
  if defense.result is null and exists (
    select 1 from public.thesis_scores where defense_id = defense.id and score is not null
  ) then
    raise exception 'scores_exist';
  end if;

  select sc.lecturer_id into busy
  from public.thesis_defenses d
  join public.thesis_scores sc on sc.defense_id = d.id
  where d.thesis_id <> p_thesis_id and d.result is null
    and d.starts_at < p_ends_at and d.ends_at > p_starts_at and sc.lecturer_id = any (supervisors || examiners)
  limit 1;
  if busy is null then
    select c.lecturer_id into busy
    from public.class_sessions s
    join public.classes c on c.id = s.class_id
    where s.status = 'scheduled' and s.starts_at < p_ends_at and s.ends_at > p_starts_at
      and c.lecturer_id = any (supervisors || examiners)
    limit 1;
  end if;
  if busy is not null then
    raise exception 'lecturer_busy' using detail = busy;
  end if;
  if exists (
    select 1
    from public.class_sessions s
    join public.enrollments e on e.class_id = s.class_id
    where e.student_id = thesis.student_id and s.status = 'scheduled'
      and s.starts_at < p_ends_at and s.ends_at > p_starts_at
  ) then
    raise exception 'student_busy';
  end if;
  if place is not null and (
    exists (
      select 1 from public.class_sessions s
      where s.status = 'scheduled' and s.mode = 'onsite' and lower(btrim(s.room)) = lower(place)
        and s.starts_at < p_ends_at and s.ends_at > p_starts_at
    ) or exists (
      select 1 from public.thesis_defenses d
      where d.thesis_id <> p_thesis_id and d.result is null and lower(d.room) = lower(place)
        and d.starts_at < p_ends_at and d.ends_at > p_starts_at
    )
  ) then
    raise exception 'room_busy';
  end if;

  if defense.id is null or defense.result is not null then
    insert into public.thesis_defenses (thesis_id, attempt, starts_at, ends_at, room, meeting_url, is_demo)
    values (p_thesis_id, coalesce(defense.attempt, 0) + 1, p_starts_at, p_ends_at, place, link, thesis.is_demo)
    returning * into defense;
  else
    update public.thesis_defenses
    set starts_at = p_starts_at, ends_at = p_ends_at, room = place, meeting_url = link
    where id = defense.id;
    delete from public.thesis_scores where defense_id = defense.id;
  end if;
  insert into public.thesis_scores (defense_id, lecturer_id, role, is_demo)
  select defense.id, id, 'supervisor'::public.panel_role, thesis.is_demo from unnest(supervisors) as id
  union all
  select defense.id, id, 'examiner'::public.panel_role, thesis.is_demo from unnest(examiners) as id;

  perform public.notify_thesis(
    p_thesis_id, 'defense_scheduled', jsonb_build_object('to', p_starts_at),
    array['student', 'supervisors', 'examiners']
  );
  return defense.id;
end;
$$;

-- A class cannot be moved onto a sidang either.
create function public.keep_defense_free()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.thesis_defenses d
    join public.thesis_scores sc on sc.defense_id = d.id
    join public.classes c on c.id = new.class_id and c.lecturer_id = sc.lecturer_id
    where d.result is null and d.starts_at < new.ends_at and d.ends_at > new.starts_at
  ) then
    raise exception 'lecturer_busy';
  end if;
  if new.mode = 'onsite' and exists (
    select 1 from public.thesis_defenses d
    where d.result is null and lower(d.room) = lower(btrim(new.room))
      and d.starts_at < new.ends_at and d.ends_at > new.starts_at
  ) then
    raise exception 'room_busy';
  end if;
  return new;
end;
$$;
create trigger keep_defense_free before update of starts_at, ends_at, room on public.class_sessions
  for each row
  when (new.status = 'scheduled' and (old.starts_at, old.ends_at, old.room) is distinct from
    (new.starts_at, new.ends_at, new.room))
  execute function public.keep_defense_free();

-- 6. Result ------------------------------------------------------------------------------------------

-- Supervisors count 40% together, and each examiner 30%. Empty while a score is missing.
-- The same rule as src/lib/academic/thesis.ts.
create function public.defense_score(p_defense_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case when bool_and(score is not null) then round(
    avg(score) filter (where role = 'supervisor') * 0.4 + sum(score) filter (where role = 'examiner') * 0.3, 2
  ) end
  from public.thesis_scores
  where defense_id = p_defense_id;
$$;

-- Internal: the latest sidang, locked with its thesis, while it has no result.
create function public.lock_open_defense(p_defense_id uuid)
returns public.thesis_defenses
language plpgsql
security definer
set search_path = ''
as $$
declare
  defense public.thesis_defenses;
begin
  perform 1 from public.theses
  where id = (select thesis_id from public.thesis_defenses where id = p_defense_id)
  for update;
  select * into defense from public.thesis_defenses where id = p_defense_id;
  if defense.id is null or not exists (
    select 1 from public.thesis_scores
    where defense_id = p_defense_id and lecturer_id = public.current_lecturer_id()
  ) then
    raise exception 'not_allowed';
  end if;
  if defense.result is not null then
    raise exception 'already_reviewed';
  end if;
  if defense.starts_at > now() then
    raise exception 'defense_not_started';
  end if;
  return defense;
end;
$$;

-- For everyone on the panel. It can be changed until the result is decided.
create function public.record_defense_score(p_defense_id uuid, p_score numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_open_defense(p_defense_id);
  if p_score is null or p_score not between 0 and 100 then
    raise exception 'invalid_score';
  end if;
  update public.thesis_scores set score = p_score
  where defense_id = p_defense_id and lecturer_id = public.current_lecturer_id();
end;
$$;

-- A supervisor records what the panel decided. Below C it can only be another sidang.
create function public.decide_defense(p_defense_id uuid, p_result public.defense_result, p_revision_notes text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  defense public.thesis_defenses := public.lock_open_defense(p_defense_id);
  total numeric := public.defense_score(p_defense_id);
begin
  if not public.supervises_thesis(defense.thesis_id) then
    raise exception 'not_allowed';
  end if;
  if total is null then
    raise exception 'scores_missing';
  end if;
  if p_result is null or (p_result = 'failed') <> ((select points from public.grade_for(total)) < 2.0) then
    raise exception 'result_mismatch';
  end if;
  if p_result = 'revisions' and coalesce(btrim(p_revision_notes), '') = '' then
    raise exception 'note_required';
  end if;

  update public.thesis_defenses
  set result = p_result, revision_notes = case when p_result = 'revisions' then btrim(p_revision_notes) end
  where id = p_defense_id;
  if p_result = 'passed' then
    update public.theses set status = 'final' where id = defense.thesis_id;
    perform public.notify_thesis(defense.thesis_id, 'defense_passed', '{}', array['student']);
  elsif p_result = 'revisions' then
    update public.theses set status = 'revision' where id = defense.thesis_id;
    perform public.notify_thesis(defense.thesis_id, 'defense_revisions', '{}', array['student']);
  else
    perform public.notify_thesis(defense.thesis_id, 'defense_failed', '{}', array['student']);
  end if;
end;
$$;

-- 7. Revisions, final file, grade --------------------------------------------------------------------

create function public.confirm_revisions(p_thesis_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_thesis(p_thesis_id, 'supervisor', '{revision}');
  update public.theses set status = 'final' where id = p_thesis_id;
  perform public.notify_thesis(p_thesis_id, 'revisions_confirmed', '{}', array['student']);
end;
$$;

-- Returns the path of a file that is no longer used. It can be replaced until the grade is published.
create function public.submit_final_file(p_thesis_id uuid, p_upload_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  thesis public.theses := public.lock_thesis(p_thesis_id, 'student', '{final}');
  new_path text := public.use_upload(p_upload_id, 'theses', p_thesis_id);
begin
  if new_path not like '%.pdf' then
    raise exception 'file_type';
  end if;
  update public.theses set final_file_path = new_path where id = p_thesis_id;
  if thesis.final_file_path is null then
    perform public.notify_thesis(p_thesis_id, 'thesis_final', '{}', array['coordinator']);
  end if;
  return thesis.final_file_path;
end;
$$;

-- For the coordinator. The grade goes to the latest semester of work.
create function public.publish_thesis_grade(p_thesis_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  thesis public.theses := public.lock_thesis(p_thesis_id, 'coordinator', '{final}');
  total numeric;
  scale record;
begin
  if thesis.final_file_path is null then
    raise exception 'final_missing';
  end if;
  select public.defense_score(d.id) into total
  from public.thesis_defenses d
  where d.thesis_id = p_thesis_id and d.result in ('passed', 'revisions')
  order by d.attempt desc
  limit 1;
  if total is null then
    raise exception 'scores_missing';
  end if;
  select * into scale from public.grade_for(total);

  insert into public.grades (enrollment_id, final_score, letter, points, is_demo)
  select e.id, total, scale.letter, scale.points, thesis.is_demo
  from public.thesis_enrollments te
  join public.enrollments e on e.id = te.enrollment_id
  where te.thesis_id = p_thesis_id and e.class_id = public.thesis_class(p_thesis_id);

  update public.theses set status = 'finished' where id = p_thesis_id;
  perform public.write_audit(
    'thesis_graded', 'thesis', p_thesis_id, null, jsonb_build_object('score', total, 'letter', scale.letter), null,
    thesis.is_demo
  );
  perform public.notify_thesis(
    p_thesis_id, 'thesis_graded', jsonb_build_object('letter', scale.letter), array['student']
  );
end;
$$;

-- What the pages show --------------------------------------------------------------------------------

-- Every thesis the caller may read, with the names of the people in it and the caller's own duties.
create function public.thesis_overview(p_thesis_id uuid default null)
returns table (
  id uuid, student_id uuid, student_name text, nim text, program jsonb, title text, abstract text, note text,
  status public.thesis_status, preferred_supervisor text, seminar_passed_at timestamptz, has_final_file boolean,
  is_registered boolean, semesters integer, confirmed_meetings integer, pending_meetings integer,
  waiting_for_me integer, supervisors jsonb, defense jsonb,
  my_lecturer_id uuid, is_coordinator boolean, is_supervisor boolean, is_examiner boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select public.current_lecturer_id() as lecturer_id,
      coalesce(public.current_role_name() = 'admin', false) as is_admin
  )
  select t.id, s.id, p.full_name,
    case when me.is_admin or me.lecturer_id is not null or s.profile_id = public.current_profile_id() then s.nim end,
    sp.name, t.title, t.abstract, t.note, t.status, pp.full_name, t.seminar_passed_at,
    t.final_file_path is not null, public.thesis_is_registered(t.id),
    (select count(*)::integer from public.thesis_enrollments te where te.thesis_id = t.id),
    logs.confirmed, logs.pending, logs.mine,
    coalesce((
      select jsonb_agg(
        jsonb_build_object('id', ts.lecturer_id, 'name', lp.full_name, 'approvedAt', ts.defense_approved_at)
        order by lp.full_name
      )
      from public.thesis_supervisors ts
      join public.lecturers l on l.id = ts.lecturer_id
      join public.profiles lp on lp.id = l.profile_id
      where ts.thesis_id = t.id
    ), '[]'::jsonb),
    (
      select jsonb_build_object(
        'id', d.id, 'attempt', d.attempt, 'startsAt', d.starts_at, 'endsAt', d.ends_at, 'room', d.room,
        'meetingUrl', d.meeting_url, 'result', d.result, 'revisionNotes', d.revision_notes,
        'examiners', (
          select jsonb_agg(jsonb_build_object('id', sc.lecturer_id, 'name', lp.full_name) order by lp.full_name)
          from public.thesis_scores sc
          join public.lecturers l on l.id = sc.lecturer_id
          join public.profiles lp on lp.id = l.profile_id
          where sc.defense_id = d.id and sc.role = 'examiner'
        ),
        'needsMyScore', exists (
          select 1 from public.thesis_scores sc
          where sc.defense_id = d.id and sc.lecturer_id = me.lecturer_id and sc.score is null
        ),
        'missingScores', (
          select count(*) from public.thesis_scores sc where sc.defense_id = d.id and sc.score is null
        )
      )
      from public.thesis_defenses d
      where d.thesis_id = t.id
      order by d.attempt desc
      limit 1
    ),
    me.lecturer_id, public.coordinates_thesis(t.id), public.supervises_thesis(t.id), public.examines_thesis(t.id)
  from me
  cross join public.theses t
  join public.students s on s.id = t.student_id
  join public.profiles p on p.id = s.profile_id
  join public.study_programs sp on sp.id = s.study_program_id
  join public.lecturers pl on pl.id = t.preferred_supervisor_id
  join public.profiles pp on pp.id = pl.profile_id
  cross join lateral (
    select
      (count(*) filter (where g.status = 'confirmed'))::integer as confirmed,
      (count(*) filter (where g.status = 'pending'))::integer as pending,
      (count(*) filter (where g.status = 'pending' and g.supervisor_id = me.lecturer_id))::integer as mine
    from public.thesis_guidance_logs g
    where g.thesis_id = t.id
  ) as logs
  where (p_thesis_id is null or t.id = p_thesis_id) and public.can_read_thesis(t.id)
  order by t.created_at desc;
$$;

-- Graduation -----------------------------------------------------------------------------------------

-- What a student has reached. Internal: it does not check who is asking.
create function public.graduation_facts(p_student_id uuid)
returns table (passed_sks integer, gpa numeric, missing jsonb, thesis public.thesis_status)
language sql
stable
security definer
set search_path = ''
as $$
  with best as (
    select distinct on (r.course_id) r.course_id, r.sks, r.points
    from public.course_results(p_student_id) r
    order by r.course_id, r.points desc
  )
  select
    (select coalesce(sum(b.sks) filter (where b.points >= 2.0), 0)::integer from best b),
    (select round(sum(b.sks * b.points) / nullif(sum(b.sks), 0), 2) from best b),
    coalesce((
      select jsonb_agg(
        jsonb_build_object('code', co.code, 'name', co.name, 'sks', co.sks) order by co.recommended_semester, co.code
      )
      from public.courses co
      join public.students s on s.study_program_id = co.study_program_id
      where s.id = p_student_id and co.is_required
        and not exists (select 1 from best b where b.course_id = co.id and b.points >= 2.0)
    ), '[]'::jsonb),
    (
      select t.status from public.theses t
      where t.student_id = p_student_id
      order by t.status = 'finished' desc
      limit 1
    );
$$;

create function public.graduation_progress(p_student_id uuid)
returns table (
  status public.student_status, passed_sks integer, gpa numeric, missing jsonb, thesis public.thesis_status
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (
    coalesce(public.current_role_name() = 'admin', false)
    or public.advises(p_student_id)
    or exists (select 1 from public.students s where s.id = p_student_id and s.profile_id = public.current_profile_id())
  ) then
    raise exception 'not_allowed';
  end if;
  return query
    select s.status, f.passed_sks, f.gpa, f.missing, f.thesis
    from public.students s cross join lateral public.graduation_facts(s.id) f
    where s.id = p_student_id;
end;
$$;

-- For admins: everyone with a thesis, and everyone who has graduated.
create function public.graduation_candidates()
returns table (
  student_id uuid, full_name text, nim text, program jsonb, status public.student_status, passed_sks integer,
  gpa numeric, missing jsonb, thesis public.thesis_status
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  return query
    select s.id, p.full_name, s.nim, sp.name, s.status, f.passed_sks, f.gpa, f.missing, f.thesis
    from public.students s
    join public.profiles p on p.id = s.profile_id
    join public.study_programs sp on sp.id = s.study_program_id
    cross join lateral public.graduation_facts(s.id) f
    where s.status = 'graduated' or exists (select 1 from public.theses t where t.student_id = s.id)
    order by p.full_name;
end;
$$;

create function public.confirm_graduation(p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students;
  facts record;
begin
  perform public.require_admin();
  select * into student from public.students where id = p_student_id for update;
  if not found or student.status <> 'active' then
    raise exception 'not_allowed';
  end if;
  select * into facts from public.graduation_facts(p_student_id);
  if facts.passed_sks < 144 or coalesce(facts.gpa, 0) < 2.00 or facts.missing <> '[]'::jsonb
    or facts.thesis is distinct from 'finished' then
    raise exception 'not_ready';
  end if;
  update public.students set status = 'graduated' where id = p_student_id;
  perform public.write_audit(
    'graduated', 'student', p_student_id, jsonb_build_object('status', student.status),
    jsonb_build_object('status', 'graduated'), null, student.is_demo
  );
  perform public.notify_person(
    student.profile_id, student.is_demo, 'graduated', '{}'::jsonb, '/student/grades?view=graduation'
  );
end;
$$;

-- Private files --------------------------------------------------------------------------------------

-- No storage policies on purpose: only the server can reach these files, after checking who asks.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
select 'theses', 'theses', false, file_size_limit, allowed_mime_types from storage.buckets where id = 'submissions'
on conflict (id) do nothing;

alter table public.file_uploads drop constraint file_uploads_bucket_check;
alter table public.file_uploads add constraint file_uploads_bucket_check
  check (bucket in ('materials', 'submissions', 'leave-letters', 'theses'));

create or replace function public.start_upload(p_bucket text, p_target_id uuid, p_extension text)
returns table (upload_id uuid, path text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.current_profile_id();
begin
  if p_extension not in ('pdf', 'docx', 'pptx', 'xlsx', 'zip', 'png', 'jpg')
    or (p_bucket = 'leave-letters' and p_extension not in ('pdf', 'png', 'jpg')) then
    raise exception 'file_type';
  end if;
  if p_bucket = 'materials' then
    if not public.teaches(p_target_id) then
      raise exception 'not_allowed';
    end if;
  elsif p_bucket = 'submissions' then
    perform public.require_can_submit(p_target_id);
  elsif p_bucket = 'leave-letters' then
    perform public.require_can_request_leave(p_target_id);
  elsif p_bucket = 'theses' then
    perform public.lock_thesis(p_target_id, 'student', '{guidance,defense,revision,final}');
  else
    raise exception 'not_allowed';
  end if;

  -- Many visitors share a demo account, so each one has a daily limit.
  if public.is_public_demo_account() then
    perform pg_advisory_xact_lock(hashtextextended('upload:' || me, 0));
    if (
      select count(*) from public.file_uploads u where u.profile_id = me and u.created_at > now() - interval '1 day'
    ) >= 30 then
      raise exception 'upload_limit';
    end if;
  end if;

  return query
    insert into public.file_uploads as u (profile_id, bucket, target_id, path)
    values (me, p_bucket, p_target_id, p_target_id || '/' || me || '/' || gen_random_uuid() || '.' || p_extension)
    returning u.id, u.path;
end;
$$;

-- Who may call what ----------------------------------------------------------------------------------

revoke all on function
  public.current_lecturer_id(), public.thesis_class(uuid), public.owns_thesis(uuid), public.coordinates_thesis(uuid),
  public.supervises_thesis(uuid), public.examines_thesis(uuid), public.can_read_thesis(uuid),
  public.can_read_thesis_scores(uuid), public.thesis_in_progress(uuid), public.thesis_is_registered(uuid),
  public.lock_thesis(uuid, text, public.thesis_status[]), public.notify_thesis(uuid, text, jsonb, text[]),
  public.continue_thesis(), public.submit_thesis(text, text, uuid),
  public.review_thesis(uuid, boolean, uuid[], text), public.save_guidance(uuid, uuid, uuid, date, text, uuid),
  public.review_guidance(uuid, boolean, text), public.record_seminar(uuid, boolean, text),
  public.approve_defense(uuid), public.register_defense(uuid),
  public.schedule_defense(uuid, timestamptz, timestamptz, text, text, uuid[]), public.keep_defense_free(),
  public.defense_score(uuid), public.lock_open_defense(uuid), public.record_defense_score(uuid, numeric),
  public.decide_defense(uuid, public.defense_result, text), public.confirm_revisions(uuid),
  public.submit_final_file(uuid, uuid), public.publish_thesis_grade(uuid), public.thesis_overview(uuid),
  public.graduation_facts(uuid), public.graduation_progress(uuid), public.graduation_candidates(),
  public.confirm_graduation(uuid)
from public, anon, authenticated;

grant execute on function
  public.can_read_thesis(uuid), public.can_read_thesis_scores(uuid), public.thesis_in_progress(uuid),
  public.submit_thesis(text, text, uuid), public.review_thesis(uuid, boolean, uuid[], text),
  public.save_guidance(uuid, uuid, uuid, date, text, uuid), public.review_guidance(uuid, boolean, text),
  public.record_seminar(uuid, boolean, text), public.approve_defense(uuid), public.register_defense(uuid),
  public.schedule_defense(uuid, timestamptz, timestamptz, text, text, uuid[]),
  public.record_defense_score(uuid, numeric), public.decide_defense(uuid, public.defense_result, text),
  public.confirm_revisions(uuid), public.submit_final_file(uuid, uuid), public.publish_thesis_grade(uuid),
  public.thesis_overview(uuid), public.graduation_progress(uuid), public.graduation_candidates(),
  public.confirm_graduation(uuid)
to authenticated, service_role;
grant execute on function public.defense_score(uuid) to service_role;
