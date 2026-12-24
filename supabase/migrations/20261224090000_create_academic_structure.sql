-- Faculties, programs, semesters, courses, classes, sessions, students, lecturers, enrollments,
-- and notifications, with their access rules.

create type public.semester_term as enum ('ganjil', 'genap');
create type public.course_kind as enum ('regular', 'thesis');
create type public.session_type as enum ('lecture', 'uts', 'uas');
create type public.session_mode as enum ('onsite', 'online');
create type public.session_status as enum ('scheduled', 'cancelled');
create type public.student_status as enum ('active', 'on_leave', 'inactive', 'graduated', 'withdrawn');
create type public.calendar_kind as enum (
  'registration', 'krs', 'lectures', 'uts', 'uas', 'grades', 'thesis_defense', 'graduation', 'holiday'
);

-- A name in three languages. Indonesian is required, because it is the fallback.
create function public.is_localized(value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(value) = 'object'
    and coalesce(btrim(value ->> 'id'), '') <> ''
    and value - array['id', 'en', 'zh'] = '{}'::jsonb;
$$;

create table public.faculties (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  code text not null unique check (btrim(code) <> ''),
  name jsonb not null check (public.is_localized(name))
);

create table public.study_programs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  faculty_id uuid not null references public.faculties (id),
  code text not null unique check (btrim(code) <> ''),
  name jsonb not null check (public.is_localized(name)),
  degree text not null check (degree in ('D3', 'D4', 'S1', 'S2', 'S3')),
  registration_fee integer not null check (registration_fee >= 0),
  fee_per_sks integer not null check (fee_per_sks >= 0)
);
create index on public.study_programs (faculty_id);

create table public.lecturers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  profile_id uuid not null unique references public.profiles (id),
  nidn text not null unique check (btrim(nidn) <> ''),
  faculty_id uuid not null references public.faculties (id)
);
create index on public.lecturers (faculty_id);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  profile_id uuid not null unique references public.profiles (id),
  nim text not null unique check (btrim(nim) <> ''),
  study_program_id uuid not null references public.study_programs (id),
  advisor_id uuid references public.lecturers (id),
  entry_year integer not null check (entry_year between 1950 and 2200),
  status public.student_status not null default 'active'
);
create index on public.students (study_program_id);
create index on public.students (advisor_id);

create table public.semesters (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  academic_year text not null check (academic_year ~ '^\d{4}/\d{4}$'),
  term public.semester_term not null,
  starts_on date not null,
  ends_on date not null,
  krs_opens_at timestamptz not null,
  krs_closes_at timestamptz not null,
  is_active boolean not null default false,
  unique (academic_year, term),
  check (ends_on > starts_on),
  check (krs_closes_at > krs_opens_at)
);
create unique index semesters_one_active on public.semesters (is_active) where is_active;

create table public.calendar_items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  semester_id uuid not null references public.semesters (id),
  title jsonb not null check (public.is_localized(title)),
  kind public.calendar_kind not null,
  starts_on date not null,
  ends_on date not null,
  check (ends_on >= starts_on)
);
create index on public.calendar_items (semester_id);
create index on public.calendar_items (starts_on);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  study_program_id uuid not null references public.study_programs (id),
  code text not null unique check (btrim(code) <> ''),
  name jsonb not null check (public.is_localized(name)),
  sks integer not null check (sks between 1 and 6),
  recommended_semester integer not null check (recommended_semester between 1 and 8),
  is_required boolean not null default true,
  kind public.course_kind not null default 'regular'
);
create index on public.courses (study_program_id);

create table public.course_prerequisites (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  course_id uuid not null references public.courses (id),
  required_course_id uuid not null references public.courses (id),
  unique (course_id, required_course_id),
  check (course_id <> required_course_id)
);
create index on public.course_prerequisites (required_course_id);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  course_id uuid not null references public.courses (id),
  semester_id uuid not null references public.semesters (id),
  lecturer_id uuid not null references public.lecturers (id),
  section text not null check (btrim(section) <> ''),
  capacity integer not null check (capacity > 0),
  weight_assignment integer not null default 30 check (weight_assignment between 0 and 100),
  weight_uts integer not null default 30 check (weight_uts between 0 and 100),
  weight_uas integer not null default 40 check (weight_uas between 0 and 100),
  grades_published_at timestamptz,
  unique (course_id, semester_id, section),
  constraint classes_weights_total_100 check (weight_assignment + weight_uts + weight_uas = 100)
);
create index on public.classes (semester_id);
create index on public.classes (lecturer_id);

create table public.class_meetings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  class_id uuid not null references public.classes (id),
  weekday integer not null check (weekday between 1 and 7),
  start_time time not null,
  end_time time not null,
  room text not null check (btrim(room) <> ''),
  check (end_time > start_time)
);
create index on public.class_meetings (class_id);

create table public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  class_id uuid not null references public.classes (id),
  number integer not null check (number between 1 and 16),
  type public.session_type not null,
  topic text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  mode public.session_mode not null default 'onsite',
  room text,
  meeting_url text check (meeting_url ~ '^https://'),
  status public.session_status not null default 'scheduled',
  -- Set the first time a session moves, so the change can be shown next to the new time.
  original_starts_at timestamptz,
  change_reason text,
  unique (class_id, number),
  check (ends_at > starts_at),
  check (type = case number when 8 then 'uts'::public.session_type when 16 then 'uas' else 'lecture' end),
  check (mode = 'online' or room is not null)
);
create index on public.class_sessions (starts_at);

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  student_id uuid not null references public.students (id),
  class_id uuid not null references public.classes (id),
  unique (student_id, class_id)
);
create index on public.enrollments (class_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  profile_id uuid not null references public.profiles (id),
  message_key text not null,
  params jsonb not null default '{}',
  href text check (href ~ '^/[^/]'),
  read_at timestamptz
);
create index on public.notifications (profile_id, created_at desc);

-- Helper functions for policies ------------------------------------------------------------------

create function public.is_enrolled(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.enrollments e
    join public.students s on s.id = e.student_id
    where e.class_id = p_class_id and s.profile_id = public.current_profile_id()
  );
$$;

create function public.teaches(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.classes c
    join public.lecturers l on l.id = c.lecturer_id
    where c.id = p_class_id and l.profile_id = public.current_profile_id()
  );
$$;

create function public.advises(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.students s
    join public.lecturers l on l.id = s.advisor_id
    where s.id = p_student_id and l.profile_id = public.current_profile_id()
  );
$$;

create function public.is_public_demo_account()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select is_demo_account from public.profiles where auth_user_id = auth.uid()), false);
$$;

-- Changes by visitors ----------------------------------------------------------------------------

-- Whatever a shared demo account adds is demo data, so Reset removes it. Rows that Reset would not
-- restore are read-only for those accounts.
create function public.guard_demo_rows()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.is_public_demo_account() then
    if tg_op <> 'INSERT' and not old.is_demo then
      raise exception 'demo_row_protected';
    end if;
    if tg_op <> 'DELETE' then
      new.is_demo := true;
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- Row Level Security -----------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'faculties', 'study_programs', 'lecturers', 'students', 'semesters', 'calendar_items', 'courses',
    'course_prerequisites', 'classes', 'class_meetings', 'class_sessions', 'enrollments', 'notifications'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format(
      'create trigger guard_demo_rows before insert or update or delete on public.%I
         for each row execute function public.guard_demo_rows()', t);
  end loop;

  -- The structure of the university is open to everyone who is signed in with a profile.
  foreach t in array array[
    'faculties', 'study_programs', 'lecturers', 'semesters', 'calendar_items', 'courses',
    'course_prerequisites', 'classes', 'class_meetings'
  ] loop
    execute format(
      'create policy "Signed-in people read" on public.%I for select to authenticated
         using ((select public.current_role_name()) is not null)', t);
  end loop;

  -- Admins manage it. Column grants below keep is_demo and grades_published_at out of reach.
  foreach t in array array[
    'faculties', 'study_programs', 'semesters', 'calendar_items', 'courses', 'course_prerequisites',
    'classes', 'class_meetings', 'class_sessions', 'enrollments'
  ] loop
    execute format(
      'create policy "Admins add" on public.%I for insert to authenticated
         with check ((select public.current_role_name()) = ''admin'')', t);
    execute format(
      'create policy "Admins change" on public.%I for update to authenticated
         using ((select public.current_role_name()) = ''admin'')
         with check ((select public.current_role_name()) = ''admin'')', t);
    execute format(
      'create policy "Admins delete" on public.%I for delete to authenticated
         using ((select public.current_role_name()) = ''admin'')', t);
    execute format('grant delete on public.%I to authenticated', t);
  end loop;
end;
$$;

grant insert (code, name), update (code, name) on public.faculties to authenticated;
grant insert (faculty_id, code, name, degree, registration_fee, fee_per_sks),
  update (faculty_id, code, name, degree, registration_fee, fee_per_sks)
  on public.study_programs to authenticated;
-- is_active changes through a function, because exactly one semester may be active.
grant insert (academic_year, term, starts_on, ends_on, krs_opens_at, krs_closes_at),
  update (academic_year, term, starts_on, ends_on, krs_opens_at, krs_closes_at)
  on public.semesters to authenticated;
grant insert (semester_id, title, kind, starts_on, ends_on),
  update (semester_id, title, kind, starts_on, ends_on)
  on public.calendar_items to authenticated;
grant insert (study_program_id, code, name, sks, recommended_semester, is_required, kind),
  update (study_program_id, code, name, sks, recommended_semester, is_required, kind)
  on public.courses to authenticated;
grant insert (course_id, required_course_id) on public.course_prerequisites to authenticated;
grant insert (course_id, semester_id, lecturer_id, section, capacity, weight_assignment, weight_uts, weight_uas),
  update (lecturer_id, section, capacity, weight_assignment, weight_uts, weight_uas)
  on public.classes to authenticated;
grant insert (class_id, weekday, start_time, end_time, room),
  update (weekday, start_time, end_time, room)
  on public.class_meetings to authenticated;
grant insert (class_id, number, type, topic, starts_at, ends_at, mode, room, meeting_url),
  update (topic)
  on public.class_sessions to authenticated;
grant insert (student_id, class_id) on public.enrollments to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy "Own row, advisor, admin" on public.students for select to authenticated
  using (
    (select public.current_role_name()) = 'admin'
    or profile_id = (select public.current_profile_id())
    or public.advises(id)
  );

create policy "People in the class, admin" on public.class_sessions for select to authenticated
  using (
    (select public.current_role_name()) = 'admin'
    or public.is_enrolled(class_id)
    or public.teaches(class_id)
  );

create policy "Own, lecturer of the class, admin" on public.enrollments for select to authenticated
  using (
    (select public.current_role_name()) = 'admin'
    or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
    or public.teaches(class_id)
  );

create policy "Own" on public.notifications for select to authenticated
  using (profile_id = (select public.current_profile_id()));
create policy "Mark own as read" on public.notifications for update to authenticated
  using (profile_id = (select public.current_profile_id()))
  with check (profile_id = (select public.current_profile_id()));

-- Names without private details -------------------------------------------------------------------

-- Runs with the owner's rights on purpose: it shows lecturers' names, and nothing else from profiles.
create view public.lecturer_directory
with (security_invoker = false)
as
  select l.id, l.faculty_id, p.full_name
  from public.lecturers l
  join public.profiles p on p.id = l.profile_id
  where (select public.current_role_name()) is not null;

revoke all on public.lecturer_directory from anon, authenticated;
grant select on public.lecturer_directory to authenticated, service_role;

-- Classmates see names only. The lecturer and admins also see the NIM.
create function public.class_people(p_class_id uuid)
returns table (student_id uuid, full_name text, nim text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  sees_nim boolean := coalesce(public.current_role_name() = 'admin', false) or public.teaches(p_class_id);
begin
  if not sees_nim and not public.is_enrolled(p_class_id) then
    raise exception 'not_allowed';
  end if;
  return query
    select s.id, p.full_name, case when sees_nim then s.nim end
    from public.enrollments e
    join public.students s on s.id = e.student_id
    join public.profiles p on p.id = s.profile_id
    where e.class_id = p_class_id
    order by p.full_name;
end;
$$;

-- Moving and cancelling sessions -------------------------------------------------------------------

create function public.notify_class(p_class_id uuid, p_message_key text, p_params jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (profile_id, is_demo, message_key, params, href)
  select s.profile_id, e.is_demo, p_message_key,
    p_params || jsonb_build_object('course', co.name, 'section', c.section),
    '/student/schedule'
  from public.enrollments e
  join public.students s on s.id = e.student_id
  join public.classes c on c.id = e.class_id
  join public.courses co on co.id = c.course_id
  where e.class_id = p_class_id;
$$;

create function public.reschedule_session(
  p_session_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_mode public.session_mode,
  p_room text,
  p_meeting_url text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  session public.class_sessions;
  class public.classes;
begin
  select * into session from public.class_sessions where id = p_session_id for update;
  if not found or not (public.teaches(session.class_id) or coalesce(public.current_role_name() = 'admin', false)) then
    raise exception 'not_allowed';
  end if;
  if session.status = 'scheduled' and session.ends_at <= now() then
    raise exception 'session_over';
  end if;
  if p_starts_at <= now() or p_ends_at <= p_starts_at or p_ends_at > p_starts_at + interval '6 hours' then
    raise exception 'invalid_time';
  end if;
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'reason_required';
  end if;
  if p_mode = 'onsite' and coalesce(btrim(p_room), '') = '' then
    raise exception 'room_required';
  end if;
  if p_mode = 'online' and coalesce(p_meeting_url, '') !~ '^https://' then
    raise exception 'meeting_url_required';
  end if;

  select * into class from public.classes where id = session.class_id;
  -- One move at a time in a semester, so two moves cannot take the same room together.
  perform pg_advisory_xact_lock(hashtextextended('reschedule:' || class.semester_id, 0));

  if exists (
    select 1
    from public.class_sessions s
    join public.classes c on c.id = s.class_id
    where s.id <> p_session_id and s.status = 'scheduled' and c.lecturer_id = class.lecturer_id
      and s.starts_at < p_ends_at and s.ends_at > p_starts_at
  ) then
    raise exception 'lecturer_busy';
  end if;
  if p_mode = 'onsite' and exists (
    select 1
    from public.class_sessions s
    where s.id <> p_session_id and s.status = 'scheduled' and s.mode = 'onsite'
      and lower(btrim(s.room)) = lower(btrim(p_room))
      and s.starts_at < p_ends_at and s.ends_at > p_starts_at
  ) then
    raise exception 'room_busy';
  end if;

  update public.class_sessions
  set starts_at = p_starts_at,
    ends_at = p_ends_at,
    mode = p_mode,
    room = case when p_mode = 'onsite' then btrim(p_room) end,
    meeting_url = case when p_mode = 'online' then p_meeting_url end,
    status = 'scheduled',
    original_starts_at = coalesce(session.original_starts_at, session.starts_at),
    change_reason = btrim(p_reason)
  where id = p_session_id;

  perform public.notify_class(session.class_id, 'session_rescheduled', jsonb_build_object(
    'number', session.number, 'from', session.starts_at, 'to', p_starts_at, 'reason', btrim(p_reason)
  ));
end;
$$;

create function public.cancel_session(p_session_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  session public.class_sessions;
begin
  select * into session from public.class_sessions where id = p_session_id for update;
  if not found or not (public.teaches(session.class_id) or coalesce(public.current_role_name() = 'admin', false)) then
    raise exception 'not_allowed';
  end if;
  if session.status = 'cancelled' then
    return;
  end if;
  if session.ends_at <= now() then
    raise exception 'session_over';
  end if;
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'reason_required';
  end if;

  update public.class_sessions set status = 'cancelled', change_reason = btrim(p_reason) where id = p_session_id;

  perform public.notify_class(session.class_id, 'session_cancelled', jsonb_build_object(
    'number', session.number, 'from', session.starts_at, 'reason', btrim(p_reason)
  ));
end;
$$;

-- Who may call what ------------------------------------------------------------------------------

revoke all on function
  public.is_localized(jsonb), public.is_enrolled(uuid), public.teaches(uuid), public.advises(uuid),
  public.is_public_demo_account(), public.guard_demo_rows(), public.class_people(uuid),
  public.notify_class(uuid, text, jsonb), public.cancel_session(uuid, text),
  public.reschedule_session(uuid, timestamptz, timestamptz, public.session_mode, text, text, text)
from public, anon, authenticated;

grant execute on function
  public.is_localized(jsonb), public.is_enrolled(uuid), public.teaches(uuid), public.advises(uuid),
  public.is_public_demo_account(), public.class_people(uuid), public.cancel_session(uuid, text),
  public.reschedule_session(uuid, timestamptz, timestamptz, public.session_mode, text, text, text)
to authenticated, service_role;
