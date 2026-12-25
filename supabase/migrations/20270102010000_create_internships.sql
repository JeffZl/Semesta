-- Kerja Praktik and Kuliah Kerja Nyata: a place, a supervisor, a logbook, a report, and a grade.

create type public.internship_status as enum ('submitted', 'returned', 'active', 'report', 'finished');

-- Tables ---------------------------------------------------------------------------------------------

create table public.internships (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  student_id uuid not null references public.students (id),
  -- The semester and the class it is graded in. The lecturer of that class is the coordinator.
  enrollment_id uuid not null unique references public.enrollments (id) on delete cascade,
  place text not null check (btrim(place) <> '' and length(place) <= 200),
  location text not null check (btrim(location) <> '' and length(location) <= 200),
  plan text not null check (btrim(plan) <> '' and length(plan) <= 2000),
  -- Someone at the place. Outsiders have no login.
  mentor_name text not null check (btrim(mentor_name) <> '' and length(mentor_name) <= 100),
  starts_on date not null,
  ends_on date not null,
  status public.internship_status not null default 'submitted',
  supervisor_id uuid references public.lecturers (id),
  -- Why the place or the report came back.
  note text,
  report_path text,
  field_score numeric(5, 2) check (field_score between 0 and 100),
  supervisor_score numeric(5, 2) check (supervisor_score between 0 and 100),
  check (ends_on > starts_on),
  check ((supervisor_id is null) = (status in ('submitted', 'returned'))),
  check (status not in ('report', 'finished') or report_path is not null),
  check ((status = 'finished') = (field_score is not null and supervisor_score is not null))
);
create index on public.internships (student_id);
create index on public.internships (supervisor_id);

create table public.internship_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  internship_id uuid not null references public.internships (id) on delete cascade,
  worked_on date not null,
  activity text not null check (btrim(activity) <> '' and length(activity) <= 2000),
  status public.guidance_status not null default 'pending',
  feedback text,
  unique (internship_id, worked_on)
);

-- Who is who -----------------------------------------------------------------------------------------

create function public.owns_internship(p_internship_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.internships i join public.students s on s.id = i.student_id
    where i.id = p_internship_id and s.profile_id = public.current_profile_id()
  );
$$;

create function public.supervises_internship(p_internship_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.internships
    where id = p_internship_id and supervisor_id = public.current_lecturer_id()
  );
$$;

create function public.coordinates_internship(p_internship_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.internships i join public.enrollments e on e.id = i.enrollment_id
    where i.id = p_internship_id and public.teaches(e.class_id)
  );
$$;

-- Not the parents and not the dosen wali.
create function public.can_read_internship(p_internship_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_role_name() = 'admin', false)
    or public.owns_internship(p_internship_id)
    or public.supervises_internship(p_internship_id)
    or public.coordinates_internship(p_internship_id);
$$;

-- Row Level Security ---------------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['internships', 'internship_logs'] loop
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

create policy "Own, supervised, coordinated, admin" on public.internships for select to authenticated
  using (public.can_read_internship(id));
create policy "With the internship" on public.internship_logs for select to authenticated
  using (public.can_read_internship(internship_id));

-- Helpers for the steps ------------------------------------------------------------------------------

-- Internal: the internship, locked, when the caller has this duty and it is at one of these steps.
create function public.lock_internship(
  p_internship_id uuid, p_duty text, p_steps public.internship_status[]
)
returns public.internships
language plpgsql
security definer
set search_path = ''
as $$
declare
  internship public.internships;
begin
  select * into internship from public.internships where id = p_internship_id for update;
  if not found or not (case p_duty
    when 'student' then public.owns_internship(p_internship_id)
    when 'supervisor' then public.supervises_internship(p_internship_id)
    when 'coordinator' then public.coordinates_internship(p_internship_id)
    else false
  end) then
    raise exception 'not_allowed';
  end if;
  if not internship.status = any (p_steps) then
    raise exception 'wrong_step';
  end if;
  return internship;
end;
$$;

-- Internal: tells the student, the supervisor, or the coordinator, but never the person who did it.
create function public.notify_internship(p_internship_id uuid, p_message_key text, p_params jsonb, p_to text)
returns void
language sql
security definer
set search_path = ''
as $$
  select public.notify_person(
    person.profile_id, i.is_demo or p.is_demo_account, p_message_key,
    p_params || jsonb_build_object('student', sp.full_name, 'course', co.name),
    case p_to when 'student' then '/student/internship?course=' || co.kind else '/lecturer/internship/' || i.id end
  )
  from public.internships i
  join public.enrollments e on e.id = i.enrollment_id
  join public.classes c on c.id = e.class_id
  join public.courses co on co.id = c.course_id
  join public.students s on s.id = i.student_id
  join public.profiles sp on sp.id = s.profile_id
  cross join lateral (
    select case p_to
      when 'student' then s.profile_id
      when 'supervisor' then (select l.profile_id from public.lecturers l where l.id = i.supervisor_id)
      when 'coordinator' then (select l.profile_id from public.lecturers l where l.id = c.lecturer_id)
    end
  ) as person (profile_id)
  join public.profiles p on p.id = person.profile_id
  where i.id = p_internship_id and person.profile_id is distinct from public.current_profile_id();
$$;

-- Taking the course again in a new KRS continues an unfinished internship, and the grade goes to the new semester.
create function public.continue_internship()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.internships i
  set enrollment_id = new.id
  from public.enrollments old
  join public.classes old_class on old_class.id = old.class_id
  join public.classes new_class on new_class.id = new.class_id and new_class.course_id = old_class.course_id
  where i.enrollment_id = old.id and i.student_id = new.student_id and i.status <> 'finished' and old.id <> new.id;
  return null;
end;
$$;
create trigger continue_internship after insert on public.enrollments
  for each row execute function public.continue_internship();

-- 1. Place -------------------------------------------------------------------------------------------

-- Proposes a place, or changes one until it is approved.
create function public.submit_internship(
  p_enrollment_id uuid, p_place text, p_location text, p_plan text, p_mentor_name text, p_starts_on date,
  p_ends_on date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students;
  internship public.internships;
begin
  -- Locked, so a double click cannot make two.
  select * into student from public.students where profile_id = public.current_profile_id() for update;
  if not found or student.status <> 'active' then
    raise exception 'not_allowed';
  end if;
  if not exists (
    select 1
    from public.enrollments e
    join public.classes c on c.id = e.class_id
    join public.courses co on co.id = c.course_id and co.kind in ('internship', 'community')
    where e.id = p_enrollment_id and e.student_id = student.id
      and not exists (select 1 from public.grades g where g.enrollment_id = e.id and g.points is not null)
  ) then
    raise exception 'not_registered';
  end if;
  select * into internship from public.internships where enrollment_id = p_enrollment_id for update;
  if internship.id is not null and internship.status not in ('submitted', 'returned') then
    raise exception 'wrong_step';
  end if;
  if coalesce(btrim(p_place), '') = '' or length(p_place) > 200 then
    raise exception 'place_required';
  end if;
  if coalesce(btrim(p_location), '') = '' or length(p_location) > 200 then
    raise exception 'location_required';
  end if;
  if coalesce(btrim(p_plan), '') = '' or length(p_plan) > 2000 then
    raise exception 'plan_required';
  end if;
  if coalesce(btrim(p_mentor_name), '') = '' or length(p_mentor_name) > 100 then
    raise exception 'mentor_required';
  end if;
  if p_starts_on is null or p_ends_on is null or p_ends_on <= p_starts_on or p_ends_on > p_starts_on + 366 then
    raise exception 'invalid_dates';
  end if;

  if internship.id is null then
    insert into public.internships (
      student_id, enrollment_id, place, location, plan, mentor_name, starts_on, ends_on, is_demo
    )
    values (
      student.id, p_enrollment_id, btrim(p_place), btrim(p_location), btrim(p_plan), btrim(p_mentor_name),
      p_starts_on, p_ends_on, student.is_demo
    )
    returning * into internship;
  else
    update public.internships
    set place = btrim(p_place), location = btrim(p_location), plan = btrim(p_plan),
      mentor_name = btrim(p_mentor_name), starts_on = p_starts_on, ends_on = p_ends_on, status = 'submitted',
      note = null
    where id = internship.id;
  end if;
  perform public.notify_internship(
    internship.id, 'internship_submitted', jsonb_build_object('title', btrim(p_place)), 'coordinator'
  );
  return internship.id;
end;
$$;

-- For the coordinator. Approval assigns the supervisor.
create function public.review_internship(
  p_internship_id uuid, p_is_approved boolean, p_supervisor_id uuid, p_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  internship public.internships := public.lock_internship(p_internship_id, 'coordinator', '{submitted}');
  place jsonb := jsonb_build_object('title', internship.place);
begin
  if not coalesce(p_is_approved, false) then
    if coalesce(btrim(p_note), '') = '' or length(p_note) > 1000 then
      raise exception 'note_required';
    end if;
    update public.internships set status = 'returned', note = btrim(p_note) where id = p_internship_id;
    perform public.notify_internship(
      p_internship_id, 'internship_returned', jsonb_build_object('note', btrim(p_note)), 'student'
    );
    return;
  end if;
  if not exists (select 1 from public.lecturers l where l.id = p_supervisor_id) then
    raise exception 'supervisor_required';
  end if;
  update public.internships set status = 'active', supervisor_id = p_supervisor_id, note = null
  where id = p_internship_id;
  perform public.notify_internship(p_internship_id, 'internship_approved', place, 'student');
  perform public.notify_internship(p_internship_id, 'internship_supervisor', place, 'supervisor');
end;
$$;

-- 2. Logbook -----------------------------------------------------------------------------------------

-- One entry for each day. It can be changed until the supervisor confirms it.
create function public.save_logbook_entry(p_internship_id uuid, p_log_id uuid, p_worked_on date, p_activity text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  internship public.internships := public.lock_internship(p_internship_id, 'student', '{active,report}');
  entry public.internship_logs;
begin
  if p_worked_on is null or p_worked_on < internship.starts_on
    or p_worked_on > least(internship.ends_on, (now() at time zone 'Asia/Jakarta')::date) then
    raise exception 'invalid_date';
  end if;
  if coalesce(btrim(p_activity), '') = '' or length(p_activity) > 2000 then
    raise exception 'activity_required';
  end if;
  if p_log_id is not null then
    select * into entry from public.internship_logs l where l.id = p_log_id and l.internship_id = p_internship_id;
    if not found then
      raise exception 'not_allowed';
    end if;
    if entry.status = 'confirmed' then
      raise exception 'already_reviewed';
    end if;
  end if;
  begin
    if entry.id is null then
      insert into public.internship_logs (internship_id, worked_on, activity, is_demo)
      values (p_internship_id, p_worked_on, btrim(p_activity), internship.is_demo);
    else
      update public.internship_logs
      set worked_on = p_worked_on, activity = btrim(p_activity), status = 'pending', feedback = null
      where id = entry.id;
    end if;
  exception
    when unique_violation then
      raise exception 'entry_exists';
  end;
  -- One unread message is enough, however many days are written down.
  perform public.notify_once(
    l.profile_id, internship.is_demo or p.is_demo_account, 'logbook_written',
    jsonb_build_object('student', p.full_name), '/lecturer/internship/' || p_internship_id
  )
  from public.lecturers l, public.students s
  join public.profiles p on p.id = s.profile_id
  where l.id = internship.supervisor_id and s.id = internship.student_id;
end;
$$;

-- For the supervisor: confirms one or more entries together, or returns one with a note.
create function public.review_logbook(
  p_internship_id uuid, p_log_ids uuid[], p_is_confirmed boolean, p_feedback text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  internship public.internships := public.lock_internship(p_internship_id, 'supervisor', '{active,report}');
  chosen uuid[] := array(select distinct unnest(p_log_ids));
  given_note text := nullif(btrim(p_feedback), '');
begin
  if cardinality(chosen) = 0 or (
    select count(*) from public.internship_logs l where l.id = any (chosen) and l.internship_id = internship.id
  ) <> cardinality(chosen) then
    raise exception 'not_allowed';
  end if;
  if exists (select 1 from public.internship_logs l where l.id = any (chosen) and l.status <> 'pending') then
    raise exception 'already_reviewed';
  end if;
  if length(given_note) > 1000 or (not coalesce(p_is_confirmed, false) and given_note is null) then
    raise exception 'note_required';
  end if;
  update public.internship_logs
  set status = case when p_is_confirmed then 'confirmed' else 'returned' end::public.guidance_status,
    feedback = given_note
  where id = any (chosen);
  if p_is_confirmed then
    perform public.notify_internship(
      p_internship_id, 'logbook_confirmed', jsonb_build_object('number', cardinality(chosen)), 'student'
    );
  else
    perform public.notify_internship(
      p_internship_id, 'logbook_returned', jsonb_build_object('note', given_note), 'student'
    );
  end if;
end;
$$;

-- 3. Report ------------------------------------------------------------------------------------------

-- Needs 8 confirmed entries, the same number as in src/lib/academic/internship.ts. It can be replaced until the
-- grade is given. Returns the path of a file that is no longer used.
create function public.submit_internship_report(p_internship_id uuid, p_upload_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  internship public.internships := public.lock_internship(p_internship_id, 'student', '{active,report}');
  new_path text;
begin
  if (
    select count(*) from public.internship_logs l
    where l.internship_id = p_internship_id and l.status = 'confirmed'
  ) < 8 then
    raise exception 'logbook_missing';
  end if;
  new_path := public.use_upload(p_upload_id, 'internships', p_internship_id);
  if new_path not like '%.pdf' then
    raise exception 'file_type';
  end if;
  update public.internships set status = 'report', report_path = new_path, note = null where id = p_internship_id;
  if internship.status = 'active' then
    perform public.notify_internship(p_internship_id, 'internship_report', '{}', 'supervisor');
  end if;
  return internship.report_path;
end;
$$;

create function public.return_internship_report(p_internship_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_internship(p_internship_id, 'supervisor', '{report}');
  if coalesce(btrim(p_note), '') = '' or length(p_note) > 1000 then
    raise exception 'note_required';
  end if;
  update public.internships set status = 'active', note = btrim(p_note) where id = p_internship_id;
  perform public.notify_internship(
    p_internship_id, 'internship_report_returned', jsonb_build_object('note', btrim(p_note)), 'student'
  );
end;
$$;

-- 4. Grade -------------------------------------------------------------------------------------------

-- The supervisor enters both scores, because the field supervisor has no login: 40% and 60%.
-- The same rule as src/lib/academic/internship.ts.
create function public.grade_internship(p_internship_id uuid, p_field_score numeric, p_supervisor_score numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  internship public.internships := public.lock_internship(p_internship_id, 'supervisor', '{report}');
  total numeric;
  scale record;
begin
  if p_field_score is null or p_supervisor_score is null
    or p_field_score not between 0 and 100 or p_supervisor_score not between 0 and 100 then
    raise exception 'invalid_score';
  end if;
  update public.internships
  set status = 'finished', field_score = p_field_score, supervisor_score = p_supervisor_score, note = null
  where id = p_internship_id
  returning * into internship;
  total := round(internship.field_score * 0.4 + internship.supervisor_score * 0.6, 2);
  select * into scale from public.grade_for(total);

  insert into public.grades (enrollment_id, final_score, letter, points, is_demo)
  values (internship.enrollment_id, total, scale.letter, scale.points, internship.is_demo);
  perform public.write_audit(
    'internship_graded', 'internship', p_internship_id, null,
    jsonb_build_object('score', total, 'letter', scale.letter), null, internship.is_demo
  );
  perform public.notify_internship(
    p_internship_id, 'internship_graded', jsonb_build_object('letter', scale.letter), 'student'
  );
end;
$$;

-- What the pages show --------------------------------------------------------------------------------

-- Every internship the caller may read, with names and the caller's own duties.
create function public.internship_overview(p_internship_id uuid default null)
returns table (
  id uuid, created_at timestamptz, student_id uuid, student_name text, nim text, program jsonb,
  enrollment_id uuid, course_id uuid, course jsonb, kind public.course_kind, academic_year text,
  term public.semester_term, place text, location text, plan text, mentor_name text, starts_on date, ends_on date,
  status public.internship_status, note text, supervisor_name text, has_report boolean, field_score numeric,
  supervisor_score numeric, confirmed_entries integer, pending_entries integer, is_coordinator boolean,
  is_supervisor boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, i.created_at, s.id, p.full_name, s.nim, sp.name, i.enrollment_id, co.id, co.name, co.kind,
    se.academic_year, se.term, i.place, i.location, i.plan, i.mentor_name, i.starts_on, i.ends_on, i.status, i.note,
    lp.full_name, i.report_path is not null, i.field_score, i.supervisor_score, logs.confirmed, logs.pending,
    public.coordinates_internship(i.id), public.supervises_internship(i.id)
  from public.internships i
  join public.students s on s.id = i.student_id
  join public.profiles p on p.id = s.profile_id
  join public.study_programs sp on sp.id = s.study_program_id
  join public.enrollments e on e.id = i.enrollment_id
  join public.classes c on c.id = e.class_id
  join public.courses co on co.id = c.course_id
  join public.semesters se on se.id = c.semester_id
  left join public.lecturers l on l.id = i.supervisor_id
  left join public.profiles lp on lp.id = l.profile_id
  cross join lateral (
    select
      (count(*) filter (where g.status = 'confirmed'))::integer as confirmed,
      (count(*) filter (where g.status = 'pending'))::integer as pending
    from public.internship_logs g
    where g.internship_id = i.id
  ) as logs
  where (p_internship_id is null or i.id = p_internship_id) and public.can_read_internship(i.id)
  order by se.starts_on desc, p.full_name;
$$;

-- Private files --------------------------------------------------------------------------------------

-- No storage policies on purpose: only the server can reach these files, after checking who asks.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
select 'internships', 'internships', false, file_size_limit, allowed_mime_types from storage.buckets
where id = 'theses'
on conflict (id) do nothing;

alter table public.file_uploads drop constraint file_uploads_bucket_check;
alter table public.file_uploads add constraint file_uploads_bucket_check
  check (bucket in ('materials', 'submissions', 'leave-letters', 'theses', 'event-posters', 'internships'));

-- Courses without sessions ----------------------------------------------------------------------------

-- An internship behaves like a thesis in these functions: no weekly time, and a grade for one student at a time.
create or replace function public.create_class(
  p_course_id uuid,
  p_semester_id uuid,
  p_lecturer_id uuid,
  p_section text,
  p_capacity integer,
  p_weekday integer default null,
  p_start_time time default null,
  p_end_time time default null,
  p_room text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_class_id uuid;
  has_no_sessions boolean;
  first_day date;
begin
  perform public.require_admin();
  select kind <> 'regular' into has_no_sessions from public.courses where id = p_course_id;
  select date_trunc('week', starts_on)::date + p_weekday - 1 into first_day
  from public.semesters where id = p_semester_id;
  if has_no_sessions is null or not exists (select 1 from public.semesters where id = p_semester_id) then
    raise exception 'not_found';
  end if;

  insert into public.classes (course_id, semester_id, lecturer_id, section, capacity)
  values (p_course_id, p_semester_id, p_lecturer_id, btrim(p_section), p_capacity)
  returning id into new_class_id;
  if has_no_sessions then
    return new_class_id;
  end if;

  if p_weekday is null or p_weekday not between 1 and 7 or p_start_time is null or p_end_time is null
    or p_end_time <= p_start_time then
    raise exception 'invalid_time';
  end if;
  if coalesce(btrim(p_room), '') = '' then
    raise exception 'room_required';
  end if;

  -- The same lock as reschedule_session, so a room cannot be taken twice at the same moment.
  perform pg_advisory_xact_lock(hashtextextended('reschedule:' || p_semester_id, 0));

  insert into public.class_meetings (class_id, weekday, start_time, end_time, room)
  values (new_class_id, p_weekday, p_start_time, p_end_time, btrim(p_room));

  insert into public.class_sessions (class_id, number, type, starts_at, ends_at, room)
  select new_class_id, n,
    case n when 8 then 'uts'::public.session_type when 16 then 'uas' else 'lecture' end,
    (first_day + (n - 1) * 7 + p_start_time) at time zone 'Asia/Jakarta',
    (first_day + (n - 1) * 7 + p_end_time) at time zone 'Asia/Jakarta',
    btrim(p_room)
  from generate_series(1, 16) as n;

  if exists (
    select 1
    from public.class_sessions mine
    join public.class_sessions other
      on other.class_id <> new_class_id and other.status = 'scheduled'
      and other.starts_at < mine.ends_at and other.ends_at > mine.starts_at
    join public.classes c on c.id = other.class_id
    where mine.class_id = new_class_id and c.lecturer_id = p_lecturer_id
  ) then
    raise exception 'lecturer_busy';
  end if;
  if exists (
    select 1
    from public.class_sessions mine
    join public.class_sessions other
      on other.class_id <> new_class_id and other.status = 'scheduled' and other.mode = 'onsite'
      and other.starts_at < mine.ends_at and other.ends_at > mine.starts_at
    where mine.class_id = new_class_id and lower(btrim(other.room)) = lower(btrim(p_room))
  ) then
    raise exception 'room_busy';
  end if;
  return new_class_id;
end;
$$;

create or replace function public.save_krs_draft(p_class_ids uuid[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students;
  semester public.semesters;
  my_krs public.krs;
  chosen uuid[] := array(select distinct unnest(p_class_ids));
begin
  select * into student from public.students where profile_id = public.current_profile_id();
  if not found or student.status <> 'active' then
    raise exception 'not_allowed';
  end if;
  select * into semester from public.semesters where is_active;
  if not found or now() < semester.krs_opens_at or now() >= semester.krs_closes_at then
    raise exception 'krs_closed';
  end if;

  insert into public.krs (student_id, semester_id, is_demo) values (student.id, semester.id, student.is_demo)
  on conflict (student_id, semester_id) do nothing;
  select * into my_krs from public.krs where student_id = student.id and semester_id = semester.id for update;
  if my_krs.status not in ('draft', 'rejected') then
    raise exception 'already_submitted';
  end if;

  -- Only classes of this semester and program, with a weekly time unless it has no sessions.
  if cardinality(chosen) > 20 or cardinality(chosen) <> (
    select count(*)
    from public.classes c
    join public.courses co on co.id = c.course_id
    where c.id = any (chosen) and c.semester_id = semester.id and co.study_program_id = student.study_program_id
      and (co.kind <> 'regular' or exists (select 1 from public.class_meetings m where m.class_id = c.id))
  ) then
    raise exception 'class_not_offered';
  end if;

  delete from public.krs_items where krs_id = my_krs.id and class_id <> all (chosen);
  insert into public.krs_items (krs_id, class_id, is_demo)
  select my_krs.id, id, my_krs.is_demo from unnest(chosen) as id
  on conflict (krs_id, class_id) do nothing;
  return my_krs.id;
end;
$$;

-- Kerja Praktik needs 80 SKS passed, and Kuliah Kerja Nyata 100. The same rule as src/lib/academic/krs.ts.
create or replace function public.submit_krs(p_krs_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  my_krs public.krs;
  student public.students;
  semester public.semesters;
  item record;
  other record;
  best_points numeric;
  total integer := 0;
begin
  select k.* into my_krs
  from public.krs k
  join public.students s on s.id = k.student_id
  where k.id = p_krs_id and s.profile_id = public.current_profile_id()
  for update of k;
  if not found then
    raise exception 'not_allowed';
  end if;
  select * into student from public.students where id = my_krs.student_id;
  select * into semester from public.semesters where id = my_krs.semester_id;
  if student.status <> 'active' then
    raise exception 'not_allowed';
  end if;
  if my_krs.status not in ('draft', 'rejected') then
    raise exception 'already_submitted';
  end if;
  if not semester.is_active or now() < semester.krs_opens_at or now() >= semester.krs_closes_at then
    raise exception 'krs_closed';
  end if;
  if student.advisor_id is null then
    raise exception 'no_advisor';
  end if;
  if not exists (select 1 from public.krs_items where krs_id = my_krs.id) then
    raise exception 'krs_empty';
  end if;

  -- In ID order, so two students can never wait for each other. Whoever comes second counts again
  -- only after the first is done, so the last seat goes once.
  perform 1
  from public.classes
  where id in (select class_id from public.krs_items where krs_id = my_krs.id)
  order by id
  for update;

  for item in
    select c.id, c.course_id, c.capacity, co.sks, co.kind
    from public.krs_items i
    join public.classes c on c.id = i.class_id
    join public.courses co on co.id = c.course_id
    where i.krs_id = my_krs.id
    order by co.code
  loop
    total := total + item.sks;

    select max(points) into best_points from public.course_results(student.id) where course_id = item.course_id;
    if best_points > 2.3 then
      raise exception 'already_passed' using detail = item.id;
    end if;

    if exists (
      select 1
      from public.course_prerequisites p
      where p.course_id = item.course_id and not exists (
        select 1 from public.course_results(student.id) r where r.course_id = p.required_course_id and r.points >= 2.0
      )
    ) then
      raise exception 'prerequisite_missing' using detail = item.id;
    end if;

    if item.kind = 'thesis' and not exists (
      select 1
      from (
        select distinct on (r.course_id) r.sks, r.points
        from public.course_results(student.id) r
        order by r.course_id, r.points desc
      ) as best
      having coalesce(sum(sks) filter (where points >= 2.0), 0) >= 120
        and round(sum(sks * points) / nullif(sum(sks), 0), 2) >= 2.00
    ) then
      raise exception 'thesis_requirements' using detail = item.id;
    end if;

    if item.kind in ('internship', 'community') and (
      select coalesce(sum(best.sks), 0)
      from (
        select distinct r.course_id, r.sks from public.course_results(student.id) r where r.points >= 2.0
      ) as best
    ) < (case item.kind when 'internship' then 80 else 100 end) then
      raise exception 'internship_requirements' using detail = item.id;
    end if;

    for other in
      select c.id, c.course_id
      from public.krs_items i
      join public.classes c on c.id = i.class_id
      where i.krs_id = my_krs.id and c.id <> item.id
    loop
      if other.course_id = item.course_id then
        raise exception 'same_course' using detail = item.id;
      end if;
      if exists (
        select 1
        from public.class_meetings a
        join public.class_meetings b
          on b.class_id = other.id and b.weekday = a.weekday and b.start_time < a.end_time and b.end_time > a.start_time
        where a.class_id = item.id
      ) then
        raise exception 'clash' using detail = item.id;
      end if;
    end loop;

    if public.seats_taken(item.id, student.id) >= item.capacity then
      raise exception 'class_full' using detail = item.id;
    end if;
  end loop;

  if total > public.sks_limit(student.id, semester.id) then
    raise exception 'over_limit';
  end if;

  update public.krs
  set status = 'submitted', submitted_at = now(), reviewed_by = null, reviewed_at = null, note = null
  where id = my_krs.id;

  perform public.notify_person(l.profile_id, my_krs.is_demo, 'krs_submitted',
    jsonb_build_object('student', p.full_name, 'sks', total), '/lecturer/guidance/' || student.id)
  from public.lecturers l, public.profiles p
  where l.id = student.advisor_id and p.id = student.profile_id;
end;
$$;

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
    and (c.grades_published_at is not null or co.kind <> 'regular');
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
          and (c.grades_published_at is not null or co.kind <> 'regular')
        )
      )
  );
$$;

-- Also internships that were not finished in their semester.
create or replace function public.thesis_in_progress(p_student_id uuid)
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
  if not public.can_follow_student(p_student_id) then
    raise exception 'not_allowed';
  end if;
  return query
    select co.id, co.code, co.name, co.sks, se.id, se.academic_year, se.term, se.starts_on
    from public.enrollments e
    join public.classes c on c.id = e.class_id
    join public.courses co on co.id = c.course_id and co.kind <> 'regular'
    join public.semesters se on se.id = c.semester_id and not se.is_active
    where e.student_id = p_student_id
      and not exists (select 1 from public.grades g where g.enrollment_id = e.id and g.points is not null)
    order by se.starts_on;
end;
$$;

create or replace function public.tell_parents_about_thesis_grade()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.notify_parents(
    e.student_id, new.is_demo, 'grades_published', jsonb_build_object('course', co.name), 'grades'
  )
  from public.enrollments e
  join public.classes c on c.id = e.class_id
  join public.courses co on co.id = c.course_id
  where e.id = new.enrollment_id and co.kind <> 'regular'
    and exists (select 1 from public.parent_links l where l.student_id = e.student_id);
  return null;
end;
$$;

-- Other places that know about internships -------------------------------------------------------------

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
    or (p_bucket = 'leave-letters' and p_extension not in ('pdf', 'png', 'jpg'))
    or (p_bucket = 'event-posters' and p_extension not in ('png', 'jpg')) then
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
  elsif p_bucket = 'internships' then
    perform public.lock_internship(p_target_id, 'student', '{active,report}');
  elsif p_bucket = 'event-posters' then
    -- A new event has no ID yet, so a poster belongs to the admin until the event is saved.
    perform public.require_admin();
    if p_target_id is distinct from me then
      raise exception 'not_allowed';
    end if;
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

-- The supervisor of an internship and the student can write to each other too.
create or replace function public.message_partners(p_profile_id uuid)
returns table (person_id uuid, relation text, class_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  with student as (
    select s.id, s.advisor_id from public.students s
    join public.profiles p on p.id = s.profile_id and p.role = 'student'
    where s.profile_id = p_profile_id
  ),
  lecturer as (
    select l.id from public.lecturers l
    join public.profiles p on p.id = l.profile_id and p.role = 'lecturer'
    where l.profile_id = p_profile_id
  ),
  current_class as (
    select c.id, c.lecturer_id from public.classes c
    join public.semesters se on se.id = c.semester_id and se.is_active
  )
  select s.profile_id, 'classmate', c.id
  from student me
  join public.enrollments mine on mine.student_id = me.id
  join current_class c on c.id = mine.class_id
  join public.enrollments theirs on theirs.class_id = c.id and theirs.student_id <> me.id
  join public.students s on s.id = theirs.student_id
  union all
  select l.profile_id, 'lecturer', c.id
  from student me
  join public.enrollments mine on mine.student_id = me.id
  join current_class c on c.id = mine.class_id
  join public.lecturers l on l.id = c.lecturer_id
  union all
  select l.profile_id, 'advisor', null
  from student me
  join public.lecturers l on l.id = me.advisor_id
  union all
  select l.profile_id, 'supervisor', null
  from student me
  join public.theses t on t.student_id = me.id
  join public.thesis_supervisors ts on ts.thesis_id = t.id
  join public.lecturers l on l.id = ts.lecturer_id
  union all
  select l.profile_id, 'supervisor', null
  from student me
  join public.internships i on i.student_id = me.id
  join public.lecturers l on l.id = i.supervisor_id
  union all
  select s.profile_id, 'student', c.id
  from lecturer me
  join current_class c on c.lecturer_id = me.id
  join public.enrollments e on e.class_id = c.id
  join public.students s on s.id = e.student_id
  union all
  select s.profile_id, 'advisee', null
  from lecturer me
  join public.students s on s.advisor_id = me.id
  union all
  select s.profile_id, 'supervised', null
  from lecturer me
  join public.thesis_supervisors ts on ts.lecturer_id = me.id
  join public.theses t on t.id = ts.thesis_id
  join public.students s on s.id = t.student_id
  union all
  select s.profile_id, 'supervised', null
  from lecturer me
  join public.internships i on i.supervisor_id = me.id
  join public.students s on s.id = i.student_id;
$$;

create or replace function public.change_history(p_kind text, p_query text, p_page integer)
returns table (
  id uuid, happened_at timestamptz, action text, actor_name text, before jsonb, after jsonb, reason text,
  student_name text, nim text, class_id uuid, course jsonb, code text, section text, session_number integer,
  total integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  wanted text := lower(btrim(coalesce(p_query, '')));
begin
  perform public.require_admin();
  return query
    with changes as (
      select a.*,
        case when a.entity = 'attendance' then (a.after ->> 'session_id')::uuid end as session_id,
        case when a.entity = 'attendance' then (a.after ->> 'student_id')::uuid end as attendance_student_id
      from public.audit_logs a
      where (
          p_kind in ('all', 'attendance') and a.action = 'attendance_corrected'
        )
        or (
          p_kind in ('all', 'grades')
          and a.action in ('grade_changed', 'grades_published', 'grades_reopened', 'thesis_graded', 'internship_graded')
        )
    ),
    named as (
      select ch.id, ch.created_at, ch.action, ap.full_name as actor, ch.before, ch.after, ch.reason,
        sp.full_name as student, s.nim, c.id as class_id, co.name as course, co.code, c.section, cs.number
      from changes ch
      join public.profiles ap on ap.id = ch.actor_id
      left join public.class_sessions cs on cs.id = ch.session_id
      left join public.grades g on ch.entity = 'grade' and g.id = ch.entity_id
      left join public.enrollments e on e.id = g.enrollment_id
      left join public.theses th on ch.entity = 'thesis' and th.id = ch.entity_id
      left join public.internships i on ch.entity = 'internship' and i.id = ch.entity_id
      left join public.enrollments ie on ie.id = i.enrollment_id
      left join public.classes c
        on c.id = coalesce(cs.class_id, e.class_id, ie.class_id, case when ch.entity = 'class' then ch.entity_id end)
      left join public.courses co on co.id = c.course_id
      left join public.students s on s.id = coalesce(ch.attendance_student_id, e.student_id, th.student_id, i.student_id)
      left join public.profiles sp on sp.id = s.profile_id
    )
    select n.id, n.created_at, n.action, n.actor, n.before, n.after, n.reason, n.student, n.nim, n.class_id, n.course,
      n.code, n.section, n.number, (count(*) over ())::integer
    from named n
    where wanted = '' or position(
      wanted in lower(concat_ws(
        ' ', n.actor, n.student, n.nim, n.code, n.course ->> 'id', n.course ->> 'en', n.course ->> 'zh'
      ))
    ) > 0
    order by n.created_at desc, n.id
    limit 20 offset 20 * (greatest(coalesce(p_page, 1), 1) - 1);
end;
$$;

-- Who may call what ----------------------------------------------------------------------------------

revoke all on function
  public.owns_internship(uuid), public.supervises_internship(uuid), public.coordinates_internship(uuid),
  public.can_read_internship(uuid), public.lock_internship(uuid, text, public.internship_status[]),
  public.notify_internship(uuid, text, jsonb, text), public.continue_internship(),
  public.submit_internship(uuid, text, text, text, text, date, date),
  public.review_internship(uuid, boolean, uuid, text), public.save_logbook_entry(uuid, uuid, date, text),
  public.review_logbook(uuid, uuid[], boolean, text), public.submit_internship_report(uuid, uuid),
  public.return_internship_report(uuid, text), public.grade_internship(uuid, numeric, numeric),
  public.internship_overview(uuid)
from public, anon, authenticated;

grant execute on function
  public.can_read_internship(uuid), public.submit_internship(uuid, text, text, text, text, date, date),
  public.review_internship(uuid, boolean, uuid, text), public.save_logbook_entry(uuid, uuid, date, text),
  public.review_logbook(uuid, uuid[], boolean, text), public.submit_internship_report(uuid, uuid),
  public.return_internship_report(uuid, text), public.grade_internship(uuid, numeric, numeric),
  public.internship_overview(uuid)
to authenticated, service_role;
