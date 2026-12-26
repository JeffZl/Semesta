-- Assistants. An Asisten Dosen helps one class, and an Asisten Mahasiswa works for a unit of the campus. It is a duty
-- of a student for one semester, not a role. The app records hours only, never pay.

create table public.assistant_vacancies (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  semester_id uuid not null references public.semesters (id),
  -- Either a class, or a unit with a place and shifts.
  class_id uuid unique references public.classes (id) on delete cascade,
  unit text check (length(unit) between 1 and 200),
  location text check (length(location) between 1 and 200),
  shifts text check (length(shifts) between 1 and 500),
  description text not null check (length(description) between 1 and 2000),
  places integer not null check (places between 1 and 10),
  closes_at timestamptz not null,
  check ((class_id is null) = (unit is not null)),
  check ((unit is null) = (location is null) and (unit is null) = (shifts is null))
);
create index on public.assistant_vacancies (semester_id);

create table public.assistant_applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  vacancy_id uuid not null references public.assistant_vacancies (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  -- The semester of the vacancy, for the rule of one position at a time.
  semester_id uuid not null references public.semesters (id),
  reason text not null check (length(reason) between 1 and 1000),
  -- Chosen by the lecturer, and waiting for the admin. Only for a class.
  status text not null default 'submitted' check (status in ('submitted', 'chosen', 'approved', 'rejected', 'ended')),
  note text check (length(note) between 1 and 1000),
  decided_at timestamptz,
  -- For the certificate. It works once the semester is over.
  code text unique check (code ~ '^[2-9A-HJ-NP-Z]{12}$'),
  unique (vacancy_id, student_id),
  check ((status in ('approved', 'rejected', 'ended')) = (decided_at is not null)),
  check ((status = 'approved') = (code is not null)),
  check (status not in ('rejected', 'ended') or note is not null)
);
create index on public.assistant_applications (student_id);
create unique index assistant_one_position on public.assistant_applications (student_id, semester_id)
  where status = 'approved';

create table public.assistant_hours (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  application_id uuid not null references public.assistant_applications (id) on delete cascade,
  worked_on date not null,
  -- Whole or half hours.
  hours numeric(3, 1) not null check (hours between 0.5 and 12 and hours * 2 = trunc(hours * 2)),
  activity text not null check (length(activity) between 1 and 1000),
  status public.guidance_status not null default 'pending',
  feedback text check (length(feedback) between 1 and 1000),
  unique (application_id, worked_on)
);

-- What an assistant prepared, so the lecturer knows. Empty for everything the lecturer made.
alter table public.materials add column prepared_by uuid references public.students (id) on delete set null;
create index on public.materials (prepared_by);
alter table public.submission_reviews add column drafted_by uuid references public.students (id) on delete set null;
create index on public.submission_reviews (drafted_by);

-- Nobody reads or writes these three directly, only through the functions below.
do $$
declare
  t text;
begin
  foreach t in array array['assistant_vacancies', 'assistant_applications', 'assistant_hours'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format(
      'create trigger guard_demo_rows before insert or update or delete on public.%I
         for each row execute function public.guard_demo_rows()', t);
  end loop;
end;
$$;

-- What an Asisten Dosen may reach --------------------------------------------------------------------

-- The classes the signed-in student helps now. Never a class they take themselves.
create function public.assisted_classes()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(v.class_id), '{}')
  from public.assistant_applications a
  join public.assistant_vacancies v on v.id = a.vacancy_id
  join public.semesters se on se.id = v.semester_id and se.is_active
  join public.students s on s.id = a.student_id and s.status = 'active'
  where a.status = 'approved' and v.class_id is not null and s.profile_id = public.current_profile_id()
    and not exists (select 1 from public.enrollments e where e.class_id = v.class_id and e.student_id = s.id);
$$;

create function public.assists(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_class_id = any (public.assisted_classes()), false);
$$;

create function public.assists_assignment(p_assignment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.assignments a where a.id = p_assignment_id and public.assists(a.class_id));
$$;

create function public.assisted_sessions()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(s.id), '{}') from public.class_sessions s
  where s.class_id = any (public.assisted_classes());
$$;

create function public.assisted_assignments()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(a.id), '{}') from public.assignments a
  where a.class_id = any (public.assisted_classes());
$$;

create function public.assisted_submissions()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(b.id), '{}') from public.submissions b
  where b.assignment_id = any (public.assisted_assignments());
$$;

-- Whether this person is or was an assistant of the class, for the label in the discussion.
create function public.was_assistant(p_class_id uuid, p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.assistant_applications a
    join public.assistant_vacancies v on v.id = a.vacancy_id
    join public.students s on s.id = a.student_id
    where v.class_id = p_class_id and s.profile_id = p_profile_id and a.status in ('approved', 'ended')
  );
$$;

-- These add to the policies that exist. For everyone else the lists are empty, and they are worked out once a query.
-- There is none for grades, exam seats, leave requests, or the class journal.
create policy "Assistant of the class" on public.class_sessions for select to authenticated
  using (class_id = any ((select public.assisted_classes())::uuid[]));
create policy "Assistant of the class" on public.assignments for select to authenticated
  using (class_id = any ((select public.assisted_classes())::uuid[]));
create policy "Assistant of the class, when published or own" on public.materials for select to authenticated
  using (
    session_id = any ((select public.assisted_sessions())::uuid[])
    and (
      is_published
      or prepared_by in (select id from public.students where profile_id = (select public.current_profile_id()))
    )
  );
create policy "Assistant of the class" on public.attendance_windows for select to authenticated
  using (session_id = any ((select public.assisted_sessions())::uuid[]));
create policy "Assistant of the class" on public.attendance for select to authenticated
  using (session_id = any ((select public.assisted_sessions())::uuid[]));
create policy "Assistant of the class" on public.submissions for select to authenticated
  using (assignment_id = any ((select public.assisted_assignments())::uuid[]));
create policy "Assistant of the class" on public.submission_reviews for select to authenticated
  using (submission_id = any ((select public.assisted_submissions())::uuid[]));
create policy "Assistant of the class" on public.project_group_members for select to authenticated
  using (assignment_id = any ((select public.assisted_assignments())::uuid[]));

-- Vacancies ------------------------------------------------------------------------------------------

-- One decision at a time, so the last place goes to one student and nobody gets two positions.
create function public.lock_assistants()
returns void
language sql
security definer
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended('assistants', 0));
$$;

create function public.assistant_places_taken(p_vacancy_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.assistant_applications a
  where a.vacancy_id = p_vacancy_id and a.status in ('chosen', 'approved');
$$;

-- The lecturer decides about their class, and an admin about a unit.
create function public.manages_vacancy(p_vacancy_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assistant_vacancies v
    where v.id = p_vacancy_id
      and case when v.class_id is null then public.current_role_name() = 'admin' else public.teaches(v.class_id) end
  );
$$;

-- What the notifications say about a vacancy: the course and section, or the unit.
create function public.vacancy_name(p_vacancy_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when v.class_id is null then jsonb_build_object('unit', v.unit)
    else jsonb_build_object('course', co.name, 'section', c.section)
  end
  from public.assistant_vacancies v
  left join public.classes c on c.id = v.class_id
  left join public.courses co on co.id = c.course_id
  where v.id = p_vacancy_id;
$$;

create function public.notify_class_lecturer(p_class_id uuid, p_message_key text, p_params jsonb, p_href text)
returns void
language sql
security definer
set search_path = ''
as $$
  select public.notify_once(l.profile_id, c.is_demo, p_message_key, p_params, p_href)
  from public.classes c
  join public.lecturers l on l.id = c.lecturer_id
  where c.id = p_class_id;
$$;

-- For a class when there is a class, and otherwise for a unit.
create function public.save_assistant_vacancy(
  p_vacancy_id uuid, p_class_id uuid, p_unit text, p_location text, p_shifts text, p_description text,
  p_places integer, p_closes_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  old public.assistant_vacancies;
  semester public.semesters;
  the_class public.classes;
  the_unit text := nullif(btrim(p_unit, E' \t\r\n'), '');
  place text := nullif(btrim(p_location, E' \t\r\n'), '');
  the_shifts text := nullif(btrim(p_shifts, E' \t\r\n'), '');
  about text := nullif(btrim(p_description, E' \t\r\n'), '');
  saved_id uuid;
begin
  perform public.lock_assistants();
  if p_vacancy_id is not null then
    select * into old from public.assistant_vacancies v where v.id = p_vacancy_id;
    if not found or not public.manages_vacancy(p_vacancy_id) then
      raise exception 'not_allowed';
    end if;
  elsif p_class_id is null then
    perform public.require_admin();
  elsif not public.teaches(p_class_id) then
    raise exception 'not_allowed';
  end if;

  select * into semester from public.semesters se where se.is_active;
  if semester.id is null or (old.id is not null and old.semester_id <> semester.id) then
    raise exception 'semester_over';
  end if;
  if old.id is null and p_class_id is not null then
    select c.* into the_class from public.classes c
    join public.courses co on co.id = c.course_id and co.kind = 'regular'
    where c.id = p_class_id and c.semester_id = semester.id and c.grades_published_at is null;
    if not found then
      raise exception 'class_over';
    end if;
    if exists (select 1 from public.assistant_vacancies v where v.class_id = p_class_id) then
      raise exception 'vacancy_exists';
    end if;
  end if;

  if (old.id is null and p_class_id is null) or (old.id is not null and old.class_id is null) then
    if the_unit is null or length(the_unit) > 200 then
      raise exception 'unit_required';
    end if;
    if place is null or length(place) > 200 then
      raise exception 'location_required';
    end if;
    if the_shifts is null or length(the_shifts) > 500 then
      raise exception 'shifts_required';
    end if;
  else
    the_unit := null;
    place := null;
    the_shifts := null;
  end if;
  if about is null or length(about) > 2000 then
    raise exception 'description_required';
  end if;
  if p_places is null or p_places not between 1 and 10 then
    raise exception 'invalid_places';
  end if;
  if old.id is not null and p_places < public.assistant_places_taken(old.id) then
    raise exception 'places_taken';
  end if;
  -- An old deadline may stay as it is while something else changes.
  if p_closes_at is null or (p_closes_at is distinct from old.closes_at and p_closes_at <= now())
    or (p_closes_at at time zone 'Asia/Jakarta')::date > semester.ends_on then
    raise exception 'invalid_deadline';
  end if;

  if old.id is not null then
    update public.assistant_vacancies
    set unit = the_unit, location = place, shifts = the_shifts, description = about, places = p_places,
      closes_at = p_closes_at
    where id = old.id;
    return old.id;
  end if;
  insert into public.assistant_vacancies (
    semester_id, class_id, unit, location, shifts, description, places, closes_at, is_demo
  )
  values (
    semester.id, p_class_id, the_unit, place, the_shifts, about, p_places, p_closes_at,
    coalesce(the_class.is_demo, false)
  )
  returning id into saved_id;
  return saved_id;
end;
$$;

create function public.delete_assistant_vacancy(p_vacancy_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_assistants();
  if not public.manages_vacancy(p_vacancy_id) then
    raise exception 'not_allowed';
  end if;
  if exists (select 1 from public.assistant_applications a where a.vacancy_id = p_vacancy_id) then
    raise exception 'has_applications';
  end if;
  delete from public.assistant_vacancies where id = p_vacancy_id;
end;
$$;

-- Applying and deciding ------------------------------------------------------------------------------

-- Why this student cannot have this position, or nothing. The deadline and the places are checked beside it.
create function public.assistant_problem(p_student_id uuid, p_vacancy_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  vacancy public.assistant_vacancies;
  semester public.semesters;
begin
  select * into vacancy from public.assistant_vacancies v where v.id = p_vacancy_id;
  select * into semester from public.semesters se where se.id = vacancy.semester_id;
  if not coalesce(semester.is_active, false) then
    return 'semester_over';
  end if;
  if not exists (
    select 1
    from public.students s
    join public.student_semesters ss on ss.student_id = s.id and ss.status = 'active'
    where s.id = p_student_id and s.status = 'active' and ss.semester_id = (select st.id from public.standing_semester() st)
  ) then
    return 'not_active';
  end if;
  if exists (
    select 1 from public.assistant_applications a
    where a.student_id = p_student_id and a.semester_id = semester.id and a.status = 'approved'
  ) then
    return 'has_position';
  end if;
  if vacancy.class_id is null then
    return case when public.current_gpa(p_student_id) < 2.75 then 'gpa_too_low_unit' end;
  end if;

  -- Aktif means that the KRS is final, except in a semester antara, which has its own.
  if exists (
    select 1 from public.krs k
    where k.student_id = p_student_id and k.semester_id = semester.id and k.status = 'submitted'
  ) or (
    now() < semester.krs_closes_at and not exists (
      select 1 from public.krs k
      where k.student_id = p_student_id and k.semester_id = semester.id and k.status = 'approved'
    ) and semester.term = 'antara'
  ) then
    return 'krs_open';
  end if;
  if exists (
    select 1 from public.enrollments e where e.student_id = p_student_id and e.class_id = vacancy.class_id
  ) then
    return 'takes_class';
  end if;
  if coalesce((
    select max(r.points) from public.course_results(p_student_id) r
    where r.course_id = (select c.course_id from public.classes c where c.id = vacancy.class_id)
  ), 0) < 3.3 then
    return 'grade_too_low';
  end if;
  if public.current_gpa(p_student_id) < 3.00 then
    return 'gpa_too_low_class';
  end if;
  if exists (
    select 1
    from public.class_meetings own
    join public.enrollments e on e.class_id = own.class_id and e.student_id = p_student_id
    join public.classes c on c.id = own.class_id and c.semester_id = semester.id
    join public.class_meetings theirs
      on theirs.class_id = vacancy.class_id and theirs.weekday = own.weekday
      and theirs.start_time < own.end_time and theirs.end_time > own.start_time
  ) then
    return 'schedule_clash';
  end if;
  return null;
end;
$$;

create function public.apply_as_assistant(p_vacancy_id uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students := public.current_student();
  vacancy public.assistant_vacancies;
  clean text := btrim(p_reason, E' \t\r\n');
  problem text;
  new_id uuid;
begin
  if student.id is null then
    raise exception 'not_allowed';
  end if;
  perform public.lock_assistants();
  select * into vacancy from public.assistant_vacancies v where v.id = p_vacancy_id;
  if not found then
    raise exception 'not_found';
  end if;
  if exists (
    select 1 from public.assistant_applications a where a.vacancy_id = vacancy.id and a.student_id = student.id
  ) then
    raise exception 'already_applied';
  end if;
  problem := public.assistant_problem(student.id, vacancy.id);
  if problem is not null then
    raise exception using message = problem;
  end if;
  if vacancy.closes_at <= now() then
    raise exception 'vacancy_closed';
  end if;
  if public.assistant_places_taken(vacancy.id) >= vacancy.places then
    raise exception 'vacancy_full';
  end if;
  if coalesce(clean, '') = '' or length(clean) > 1000 then
    raise exception 'reason_required';
  end if;
  insert into public.assistant_applications (vacancy_id, student_id, semester_id, reason, is_demo)
  values (vacancy.id, student.id, vacancy.semester_id, clean, student.is_demo)
  returning id into new_id;
  if vacancy.class_id is not null then
    perform public.notify_class_lecturer(
      vacancy.class_id, 'assistant_applied',
      public.vacancy_name(vacancy.id) || jsonb_build_object(
        'student', (select p.full_name from public.profiles p where p.id = student.profile_id)
      ),
      '/lecturer/assistants'
    );
  end if;
  return new_id;
end;
$$;

create function public.withdraw_assistant_application(p_application_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  application public.assistant_applications;
begin
  perform public.lock_assistants();
  select a.* into application from public.assistant_applications a
  join public.current_student() s on s.id = a.student_id
  where a.id = p_application_id;
  if not found then
    raise exception 'not_allowed';
  end if;
  if application.status not in ('submitted', 'chosen') then
    raise exception 'already_decided';
  end if;
  delete from public.assistant_applications where id = application.id;
end;
$$;

-- For a class the lecturer chooses first, and then an admin confirms. For a unit an admin decides at once. Every
-- rule is checked again each time.
create function public.review_assistant(p_application_id uuid, p_is_accepted boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  application public.assistant_applications;
  vacancy public.assistant_vacancies;
  student public.students;
  given_note text := nullif(btrim(p_note, E' \t\r\n'), '');
  about jsonb;
  problem text;
  is_choice boolean;
begin
  perform public.lock_assistants();
  select * into application from public.assistant_applications a where a.id = p_application_id;
  if not found or p_is_accepted is null then
    raise exception 'not_found';
  end if;
  select * into vacancy from public.assistant_vacancies v where v.id = application.vacancy_id;
  select * into student from public.students s where s.id = application.student_id;
  is_choice := vacancy.class_id is not null and public.teaches(vacancy.class_id);
  if not is_choice and public.current_role_name() is distinct from 'admin' then
    raise exception 'not_allowed';
  end if;
  if application.status not in ('submitted', 'chosen') then
    raise exception 'already_decided';
  end if;
  if is_choice and application.status = 'chosen' then
    raise exception 'already_decided';
  end if;
  if not is_choice and vacancy.class_id is not null and application.status = 'submitted' then
    raise exception 'lecturer_first';
  end if;
  if length(given_note) > 1000 or (not p_is_accepted and given_note is null) then
    raise exception 'note_required';
  end if;
  about := public.vacancy_name(vacancy.id);

  if p_is_accepted then
    problem := public.assistant_problem(student.id, vacancy.id);
    if problem is not null then
      raise exception using message = problem;
    end if;
    -- Someone who was chosen already has one of the places.
    if application.status = 'submitted' and public.assistant_places_taken(vacancy.id) >= vacancy.places then
      raise exception 'vacancy_full';
    end if;
  end if;

  if p_is_accepted and is_choice then
    update public.assistant_applications set status = 'chosen', note = given_note where id = application.id;
    perform public.notify_person(
      student.profile_id, application.is_demo, 'assistant_chosen', about, '/student/assistants?view=applications'
    );
    return;
  end if;

  update public.assistant_applications
  set status = case when p_is_accepted then 'approved' else 'rejected' end, note = given_note, decided_at = now(),
    code = case when p_is_accepted then public.new_certificate_code() end
  where id = application.id;
  perform public.notify_person(
    student.profile_id, application.is_demo,
    case when p_is_accepted then 'assistant_approved' else 'assistant_rejected' end, about,
    case when p_is_accepted then '/student/assistants?view=hours' else '/student/assistants?view=applications' end
  );
  if p_is_accepted then
    -- One position at a time, so nobody has to look at the others any more.
    delete from public.assistant_applications a
    where a.student_id = student.id and a.semester_id = vacancy.semester_id and a.status in ('submitted', 'chosen');
    if vacancy.class_id is not null then
      perform public.notify_class_lecturer(
        vacancy.class_id, 'assistant_confirmed',
        about || jsonb_build_object(
          'student', (select p.full_name from public.profiles p where p.id = student.profile_id)
        ),
        '/lecturer/assistants'
      );
    end if;
  end if;
  if not is_choice then
    perform public.write_audit(
      'assistant_decided', 'student', student.id, null,
      about || jsonb_build_object('approved', p_is_accepted), given_note, application.is_demo
    );
  end if;
end;
$$;

-- Stops a position before the semester is over. An Asisten Dosen loses access to the class at once.
create function public.end_assistant(p_application_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  application public.assistant_applications;
  given_note text := nullif(btrim(p_note, E' \t\r\n'), '');
  about jsonb;
begin
  perform public.lock_assistants();
  select * into application from public.assistant_applications a where a.id = p_application_id;
  if not found or not (
    public.manages_vacancy(application.vacancy_id) or coalesce(public.current_role_name() = 'admin', false)
  ) then
    raise exception 'not_allowed';
  end if;
  if application.status <> 'approved'
    or not exists (select 1 from public.semesters se where se.id = application.semester_id and se.is_active) then
    raise exception 'not_running';
  end if;
  if given_note is null or length(given_note) > 1000 then
    raise exception 'note_required';
  end if;
  update public.assistant_applications
  set status = 'ended', note = given_note, decided_at = now(), code = null
  where id = application.id;
  about := public.vacancy_name(application.vacancy_id);
  perform public.notify_person(
    s.profile_id, application.is_demo, 'assistant_ended', about, '/student/assistants?view=applications'
  )
  from public.students s where s.id = application.student_id;
  perform public.write_audit(
    'assistant_ended', 'student', application.student_id, null, about, given_note, application.is_demo
  );
end;
$$;

-- The log of hours -----------------------------------------------------------------------------------

create function public.save_assistant_hours(
  p_application_id uuid, p_entry_id uuid, p_worked_on date, p_hours numeric, p_activity text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students := public.current_student();
  application public.assistant_applications;
  semester public.semesters;
  vacancy public.assistant_vacancies;
  entry public.assistant_hours;
  clean text := btrim(p_activity, E' \t\r\n');
begin
  select * into application from public.assistant_applications a
  where a.id = p_application_id and a.student_id = student.id for update;
  if not found then
    raise exception 'not_allowed';
  end if;
  select * into semester from public.semesters se where se.id = application.semester_id;
  if application.status <> 'approved' or not semester.is_active then
    raise exception 'not_running';
  end if;
  if p_worked_on is null or p_worked_on < (application.decided_at at time zone 'Asia/Jakarta')::date
    or p_worked_on > least(semester.ends_on, (now() at time zone 'Asia/Jakarta')::date) then
    raise exception 'invalid_date';
  end if;
  if p_hours is null or p_hours not between 0.5 and 12 or p_hours * 2 <> trunc(p_hours * 2) then
    raise exception 'invalid_hours';
  end if;
  if coalesce(clean, '') = '' or length(clean) > 1000 then
    raise exception 'activity_required';
  end if;
  if p_entry_id is not null then
    select * into entry from public.assistant_hours h
    where h.id = p_entry_id and h.application_id = application.id for update;
    if not found then
      raise exception 'not_allowed';
    end if;
    if entry.status = 'confirmed' then
      raise exception 'already_reviewed';
    end if;
  end if;
  begin
    if entry.id is null then
      insert into public.assistant_hours (application_id, worked_on, hours, activity, is_demo)
      values (application.id, p_worked_on, p_hours, clean, application.is_demo);
    else
      update public.assistant_hours
      set worked_on = p_worked_on, hours = p_hours, activity = clean, status = 'pending', feedback = null
      where id = entry.id;
    end if;
  exception
    when unique_violation then
      raise exception 'entry_exists';
  end;
  select * into vacancy from public.assistant_vacancies v where v.id = application.vacancy_id;
  if vacancy.class_id is not null then
    perform public.notify_class_lecturer(
      vacancy.class_id, 'assistant_hours',
      public.vacancy_name(vacancy.id) || jsonb_build_object(
        'student', (select p.full_name from public.profiles p where p.id = student.profile_id)
      ),
      '/lecturer/assistants?view=hours'
    );
  end if;
end;
$$;

create function public.delete_assistant_hours(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  entry public.assistant_hours;
begin
  select h.* into entry from public.assistant_hours h
  join public.assistant_applications a on a.id = h.application_id
  join public.current_student() s on s.id = a.student_id
  where h.id = p_entry_id
  for update of h;
  if not found then
    raise exception 'not_allowed';
  end if;
  if entry.status = 'confirmed' then
    raise exception 'already_reviewed';
  end if;
  delete from public.assistant_hours where id = entry.id;
end;
$$;

-- One or more days of one assistant.
create function public.review_assistant_hours(
  p_application_id uuid, p_entry_ids uuid[], p_is_confirmed boolean, p_feedback text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  application public.assistant_applications;
  chosen uuid[] := array(select distinct unnest(p_entry_ids));
  given_note text := nullif(btrim(p_feedback, E' \t\r\n'), '');
begin
  select * into application from public.assistant_applications a where a.id = p_application_id for update;
  if not found or not public.manages_vacancy(application.vacancy_id) then
    raise exception 'not_allowed';
  end if;
  if cardinality(chosen) = 0 or (
    select count(*) from public.assistant_hours h where h.id = any (chosen) and h.application_id = application.id
  ) <> cardinality(chosen) then
    raise exception 'not_allowed';
  end if;
  if exists (select 1 from public.assistant_hours h where h.id = any (chosen) and h.status <> 'pending') then
    raise exception 'already_reviewed';
  end if;
  if length(given_note) > 1000 or (not coalesce(p_is_confirmed, false) and given_note is null) then
    raise exception 'note_required';
  end if;
  update public.assistant_hours
  set status = case when p_is_confirmed then 'confirmed' else 'returned' end::public.guidance_status,
    feedback = given_note
  where id = any (chosen);
  perform public.notify_person(
    s.profile_id, application.is_demo,
    case when p_is_confirmed then 'assistant_hours_confirmed' else 'assistant_hours_returned' end,
    public.vacancy_name(application.vacancy_id) || jsonb_build_object('number', cardinality(chosen)),
    '/student/assistants?view=hours'
  )
  from public.students s where s.id = application.student_id;
end;
$$;

-- What people see ------------------------------------------------------------------------------------

-- Students see every vacancy of this semester and why they cannot have it, lecturers those of their own classes, and
-- admins all of them. Parents see nothing.
create function public.assistant_openings()
returns table (
  vacancy_id uuid, class_id uuid, course jsonb, section text, lecturer_name text, unit text, location text,
  shifts text, description text, places integer, taken integer, applicants integer, closes_at timestamptz,
  meetings jsonb, problem text
)
language sql
stable
security definer
set search_path = ''
as $$
  select v.id, v.class_id, co.name, c.section, lp.full_name, v.unit, v.location, v.shifts, v.description, v.places,
    public.assistant_places_taken(v.id),
    -- How many people compete is only for those who decide.
    case when me.role <> 'student' then (
      select count(*)::integer from public.assistant_applications a where a.vacancy_id = v.id
    ) end,
    v.closes_at,
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'weekday', m.weekday, 'start_time', m.start_time, 'end_time', m.end_time, 'room', m.room
        ) order by m.weekday, m.start_time
      )
      from public.class_meetings m where m.class_id = v.class_id
    ), '[]'),
    case when me.role = 'student' then public.assistant_problem(s.id, v.id) end
  from public.profiles me
  left join public.students s on s.profile_id = me.id
  join public.assistant_vacancies v on true
  join public.semesters se on se.id = v.semester_id and se.is_active
  left join public.classes c on c.id = v.class_id
  left join public.courses co on co.id = c.course_id
  left join public.lecturers l on l.id = c.lecturer_id
  left join public.profiles lp on lp.id = l.profile_id
  where me.id = public.current_profile_id()
    and (me.role = 'admin' or (me.role = 'student' and s.id is not null) or (me.role = 'lecturer' and l.profile_id = me.id))
  order by v.closes_at, v.id;
$$;

-- An approved position whose semester is over, with at least one confirmed day.
create function public.assistant_finished(p_application_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.assistant_applications a
    join public.semesters se on se.id = a.semester_id
    where a.id = p_application_id and a.status = 'approved' and se.ends_on < (now() at time zone 'Asia/Jakarta')::date
      and exists (select 1 from public.assistant_hours h where h.application_id = a.id and h.status = 'confirmed')
  );
$$;

-- Applications and positions of every semester: the own ones, those for the own classes, or all of them for an admin.
create function public.assistant_list()
returns table (
  application_id uuid, vacancy_id uuid, class_id uuid, course jsonb, section text, unit text, student_name text,
  nim text, program jsonb, reason text, status text, note text, sent_at timestamptz, decided_at timestamptz,
  gpa numeric, letter text, academic_year text, term public.semester_term, is_current boolean, ends_on date,
  confirmed_hours numeric, pending_entries integer, can_manage boolean, is_finished boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, v.id, v.class_id, co.name, c.section, v.unit, p.full_name, s.nim, sp.name, a.reason, a.status, a.note,
    a.created_at, a.decided_at,
    -- For the decision.
    case when me.role <> 'student' and a.status in ('submitted', 'chosen') then public.current_gpa(s.id) end,
    case when me.role <> 'student' and a.status in ('submitted', 'chosen') then (
      select r.letter from public.course_results(s.id) r
      where r.course_id = c.course_id order by r.points desc limit 1
    ) end,
    se.academic_year, se.term, se.is_active, se.ends_on, logs.confirmed, logs.pending,
    public.manages_vacancy(v.id), public.assistant_finished(a.id)
  from public.profiles me
  join public.assistant_applications a on true
  join public.assistant_vacancies v on v.id = a.vacancy_id
  join public.semesters se on se.id = a.semester_id
  join public.students s on s.id = a.student_id
  join public.profiles p on p.id = s.profile_id
  join public.study_programs sp on sp.id = s.study_program_id
  left join public.classes c on c.id = v.class_id
  left join public.courses co on co.id = c.course_id
  left join public.lecturers l on l.id = c.lecturer_id
  cross join lateral (
    select
      coalesce(sum(h.hours) filter (where h.status = 'confirmed'), 0) as confirmed,
      (count(*) filter (where h.status = 'pending'))::integer as pending
    from public.assistant_hours h where h.application_id = a.id
  ) as logs
  where me.id = public.current_profile_id()
    and case me.role
      when 'admin' then true
      when 'student' then s.profile_id = me.id
      when 'lecturer' then l.profile_id = me.id
      else false
    end
  order by se.starts_on desc, a.created_at, a.id;
$$;

-- Every day that was written down, for the same people.
create function public.assistant_log()
returns table (
  entry_id uuid, application_id uuid, worked_on date, hours numeric, activity text, status public.guidance_status,
  feedback text
)
language sql
stable
security definer
set search_path = ''
as $$
  select h.id, h.application_id, h.worked_on, h.hours, h.activity, h.status, h.feedback
  from public.assistant_hours h
  join public.assistant_applications a on a.id = h.application_id
  join public.students s on s.id = a.student_id
  where s.profile_id = public.current_profile_id() or public.current_role_name() = 'admin'
    or public.manages_vacancy(a.vacancy_id)
  order by h.worked_on desc, h.id;
$$;

-- Finished positions, for the activity points and the SKPI. For the student, the dosen wali, and admins.
create function public.assistant_certificates(p_student_id uuid)
returns table (application_id uuid, course jsonb, section text, unit text, hours numeric, ended_on date, code text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, co.name, c.section, v.unit,
    (select sum(h.hours) from public.assistant_hours h where h.application_id = a.id and h.status = 'confirmed'),
    se.ends_on, a.code
  from public.assistant_applications a
  join public.assistant_vacancies v on v.id = a.vacancy_id
  join public.semesters se on se.id = a.semester_id
  join public.students s on s.id = a.student_id
  left join public.classes c on c.id = v.class_id
  left join public.courses co on co.id = c.course_id
  where a.student_id = p_student_id and public.assistant_finished(a.id)
    and (
      s.profile_id = public.current_profile_id() or public.advises(p_student_id)
      or public.current_role_name() = 'admin'
    )
  order by se.ends_on;
$$;

-- For the public page, and for the PDF.
create function public.verify_assistant(p_code text)
returns table (
  full_name text, program jsonb, degree text, course jsonb, section text, unit text, hours numeric,
  academic_year text, term public.semester_term, ended_on date
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.full_name, sp.name, sp.degree, co.name, c.section, v.unit,
    (select sum(h.hours) from public.assistant_hours h where h.application_id = a.id and h.status = 'confirmed'),
    se.academic_year, se.term, se.ends_on
  from public.assistant_applications a
  join public.assistant_vacancies v on v.id = a.vacancy_id
  join public.semesters se on se.id = a.semester_id
  join public.students s on s.id = a.student_id
  join public.profiles p on p.id = s.profile_id
  join public.study_programs sp on sp.id = s.study_program_id
  left join public.classes c on c.id = v.class_id
  left join public.courses co on co.id = c.course_id
  where a.code = p_code and public.assistant_finished(a.id);
$$;

-- In the class ---------------------------------------------------------------------------------------

-- As before, and an assistant can open it as well. They cannot close it, or open it again after the lecturer closed it.
create or replace function public.open_attendance(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  session public.class_sessions;
  is_lecturer boolean;
begin
  select * into session from public.class_sessions where id = p_session_id for update;
  is_lecturer := public.teaches(session.class_id);
  if session.id is null or not (is_lecturer or public.assists(session.class_id)) then
    raise exception 'not_allowed';
  end if;
  if session.status = 'cancelled' then
    raise exception 'session_cancelled';
  end if;
  if not is_lecturer and exists (
    select 1 from public.attendance_windows w where w.session_id = p_session_id and w.closed_at is not null
  ) then
    raise exception 'closed_by_lecturer';
  end if;
  if now() < session.starts_at - interval '15 minutes' then
    raise exception 'too_early';
  end if;
  if now() >= session.ends_at then
    raise exception 'session_over';
  end if;

  insert into public.attendance_windows (session_id, late_after, is_demo)
  values (p_session_id, greatest(now(), session.starts_at) + interval '15 minutes', session.is_demo)
  on conflict (session_id) do update set closed_at = null;
  delete from public.attendance where session_id = p_session_id and method = 'closing';
end;
$$;

-- As before, and an assistant sees the names and study programs. Never the NIM.
create or replace function public.class_people(p_class_id uuid)
returns table (student_id uuid, full_name text, nim text, program jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  sees_nim boolean := coalesce(public.current_role_name() = 'admin', false) or public.teaches(p_class_id);
begin
  if not sees_nim and not public.is_enrolled(p_class_id) and not public.assists(p_class_id) then
    raise exception 'not_allowed';
  end if;
  return query
    select s.id, p.full_name, case when sees_nim then s.nim end, sp.name
    from public.enrollments e
    join public.students s on s.id = e.student_id
    join public.profiles p on p.id = s.profile_id
    join public.study_programs sp on sp.id = s.study_program_id
    where e.class_id = p_class_id
    order by p.full_name;
end;
$$;

-- As before, and an assistant can prepare drafts. Only the lecturer publishes, and a published one is the lecturer's.
create or replace function public.save_material(
  p_material_id uuid, p_session_id uuid, p_title text, p_url text, p_upload_id uuid, p_is_published boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_class public.classes;
  old public.materials;
  new_path text;
  new_url text := nullif(btrim(p_url), '');
  assistant_id uuid;
begin
  select c.* into the_class
  from public.class_sessions s
  join public.classes c on c.id = s.class_id
  where s.id = p_session_id;
  if not found or p_is_published is null then
    raise exception 'not_allowed';
  end if;
  if not public.teaches(the_class.id) then
    if p_is_published or not public.assists(the_class.id) then
      raise exception 'not_allowed';
    end if;
    assistant_id := (public.current_student()).id;
  end if;
  if coalesce(btrim(p_title), '') = '' then
    raise exception 'title_required';
  end if;
  if new_url is not null and p_upload_id is not null then
    raise exception 'file_or_link';
  end if;

  if p_material_id is not null then
    select m.* into old
    from public.materials m
    join public.class_sessions s on s.id = m.session_id
    where m.id = p_material_id and s.class_id = the_class.id
    for update of m;
    if not found or (
      assistant_id is not null and (old.is_published or old.prepared_by is distinct from assistant_id)
    ) then
      raise exception 'not_allowed';
    end if;
  elsif new_url is null and p_upload_id is null then
    raise exception 'file_or_link';
  end if;
  if p_upload_id is not null then
    new_path := public.use_upload(p_upload_id, 'materials', the_class.id);
  end if;

  if p_material_id is null then
    insert into public.materials (session_id, title, file_path, url, is_published, prepared_by, is_demo)
    values (p_session_id, btrim(p_title), new_path, new_url, p_is_published, assistant_id, the_class.is_demo);
  elsif new_path is null and new_url is null then
    update public.materials
    set session_id = p_session_id, title = btrim(p_title), is_published = p_is_published
    where id = old.id;
  else
    update public.materials
    set session_id = p_session_id, title = btrim(p_title), is_published = p_is_published,
      file_path = new_path, url = new_url
    where id = old.id;
  end if;

  if p_is_published and not coalesce(old.is_published, false) then
    perform public.notify_students(
      the_class.id, 'material_published', jsonb_build_object('title', btrim(p_title)), '?tab=materials'
    );
  end if;
  if assistant_id is not null then
    perform public.notify_class_lecturer(
      the_class.id, 'assistant_material',
      jsonb_build_object(
        'title', btrim(p_title),
        'student', (select p.full_name from public.profiles p where p.id = public.current_profile_id())
      ),
      '/lecturer/classes/' || the_class.id || '?tab=materials'
    );
  end if;
  return case when new_path is not null or new_url is not null then old.file_path end;
end;
$$;

create or replace function public.delete_material(p_material_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  old public.materials;
begin
  select m.* into old from public.materials m where m.id = p_material_id for update;
  if not found or not exists (
    select 1 from public.class_sessions s
    where s.id = old.session_id and (
      public.teaches(s.class_id) or (
        not old.is_published and old.prepared_by = (public.current_student()).id and public.assists(s.class_id)
      )
    )
  ) then
    raise exception 'not_allowed';
  end if;
  delete from public.materials where id = old.id;
  return old.file_path;
end;
$$;

create or replace function public.start_upload(p_bucket text, p_target_id uuid, p_extension text)
returns table (upload_id uuid, path text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.current_profile_id();
  student public.students;
begin
  if p_extension not in ('pdf', 'docx', 'pptx', 'xlsx', 'zip', 'png', 'jpg')
    or (p_bucket in ('leave-letters', 'activity-proofs') and p_extension not in ('pdf', 'png', 'jpg'))
    or (p_bucket = 'event-posters' and p_extension not in ('png', 'jpg')) then
    raise exception 'file_type';
  end if;
  if p_bucket = 'materials' then
    if not (public.teaches(p_target_id) or public.assists(p_target_id)) then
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
  elsif p_bucket = 'activity-proofs' then
    student := public.require_collecting_student();
    if p_target_id is distinct from student.id then
      raise exception 'not_allowed';
    end if;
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

-- As before, and an assistant can prepare a score until the lecturer gives one or publishes them.
create or replace function public.review_submission(
  p_submission_id uuid, p_score numeric, p_feedback text, p_points jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_submission public.submissions;
  new_score numeric;
  saved_id uuid;
  assistant_id uuid;
begin
  perform 1 from public.assignments
  where id = (select assignment_id from public.submissions where id = p_submission_id) for share;
  select * into the_submission from public.submissions where id = p_submission_id for update;
  if not found or not (
    public.teaches_assignment(the_submission.assignment_id) or public.assists_assignment(the_submission.assignment_id)
  ) then
    raise exception 'not_allowed';
  end if;
  if not public.teaches_assignment(the_submission.assignment_id) then
    -- An assistant only prepares scores. What the lecturer gave or published stays.
    assistant_id := (public.current_student()).id;
    if exists (
      select 1 from public.assignments a where a.id = the_submission.assignment_id and a.scores_published_at is not null
    ) or exists (
      select 1 from public.submission_reviews r where r.submission_id = the_submission.id and r.drafted_by is null
    ) then
      raise exception 'scored_by_lecturer';
    end if;
  end if;
  new_score := coalesce(public.rubric_total(the_submission.assignment_id, p_points), p_score);
  if new_score is null or new_score not between 0 and 100 then
    raise exception 'invalid_score';
  end if;
  insert into public.submission_reviews (submission_id, score, feedback, reviewed_by, drafted_by, is_demo)
  values (
    the_submission.id, new_score, coalesce(btrim(p_feedback), ''),
    (select id from public.lecturers where profile_id = public.current_profile_id()), assistant_id,
    the_submission.is_demo
  )
  on conflict (submission_id) do update
  set score = excluded.score, feedback = excluded.feedback, reviewed_by = excluded.reviewed_by,
    drafted_by = excluded.drafted_by
  returning id into saved_id;
  perform public.save_rubric_scores(array[saved_id], p_points);
  if assistant_id is not null then
    perform public.notify_class_lecturer(
      a.class_id, 'assistant_scores',
      jsonb_build_object(
        'title', a.title,
        'student', (select p.full_name from public.profiles p where p.id = public.current_profile_id())
      ),
      '/lecturer/classes/' || a.class_id || '/assignments/' || a.id
    )
    from public.assignments a where a.id = the_submission.assignment_id;
  end if;
end;
$$;

create or replace function public.review_group(
  p_group_id uuid, p_score numeric, p_feedback text, p_scores jsonb, p_points jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_group public.project_groups;
  new_score numeric;
  saved_ids uuid[];
  assistant_id uuid;
begin
  perform 1 from public.assignments
  where id = (select assignment_id from public.project_groups where id = p_group_id) for share;
  select * into the_group from public.project_groups where id = p_group_id for update;
  if not found or not (
    public.teaches_assignment(the_group.assignment_id) or public.assists_assignment(the_group.assignment_id)
  ) then
    raise exception 'not_allowed';
  end if;
  if not public.teaches_assignment(the_group.assignment_id) then
    -- An assistant only prepares scores. What the lecturer gave or published stays.
    assistant_id := (public.current_student()).id;
    if exists (
      select 1 from public.assignments a where a.id = the_group.assignment_id and a.scores_published_at is not null
    ) or exists (
      select 1
      from public.project_group_members m
      join public.submissions b on b.assignment_id = m.assignment_id and b.student_id = m.student_id
      join public.submission_reviews r on r.submission_id = b.id
      where m.group_id = the_group.id and r.drafted_by is null
    ) then
      raise exception 'scored_by_lecturer';
    end if;
  end if;
  if the_group.submitted_at is null then
    raise exception 'not_found';
  end if;
  if jsonb_typeof(coalesce(p_scores, '{}')) <> 'object' or exists (
    select 1 from jsonb_each(coalesce(p_scores, '{}')) item
    where jsonb_typeof(item.value) <> 'number' or not exists (
      select 1 from public.project_group_members m where m.group_id = p_group_id and m.student_id::text = item.key
    )
  ) then
    raise exception 'not_found';
  end if;
  new_score := coalesce(public.rubric_total(the_group.assignment_id, p_points), p_score);
  if new_score is null or new_score not between 0 and 100 or exists (
    select 1 from jsonb_each_text(coalesce(p_scores, '{}')) item where item.value::numeric not between 0 and 100
  ) then
    raise exception 'invalid_score';
  end if;

  with saved as (
    insert into public.submission_reviews (submission_id, score, feedback, reviewed_by, drafted_by, is_demo)
    select b.id, coalesce((p_scores ->> m.student_id::text)::numeric, new_score), coalesce(btrim(p_feedback), ''),
      (select id from public.lecturers where profile_id = public.current_profile_id()), assistant_id, b.is_demo
    from public.project_group_members m
    join public.submissions b on b.assignment_id = m.assignment_id and b.student_id = m.student_id
    where m.group_id = p_group_id
    on conflict (submission_id) do update
    set score = excluded.score, feedback = excluded.feedback, reviewed_by = excluded.reviewed_by,
      drafted_by = excluded.drafted_by
    returning id
  )
  select array_agg(id) into saved_ids from saved;
  perform public.save_rubric_scores(saved_ids, p_points);
  if assistant_id is not null then
    perform public.notify_class_lecturer(
      a.class_id, 'assistant_scores',
      jsonb_build_object(
        'title', a.title,
        'student', (select p.full_name from public.profiles p where p.id = public.current_profile_id())
      ),
      '/lecturer/classes/' || a.class_id || '/assignments/' || a.id
    )
    from public.assignments a where a.id = the_group.assignment_id;
  end if;
end;
$$;

-- As before, and an assistant sees every group like the lecturer.
create or replace function public.project_groups_of(p_assignment_id uuid)
returns table (
  group_id uuid, number smallint, is_mine boolean, has_submitted boolean, submitted_at timestamptz,
  submitted_by_name text, members jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  sees_all boolean := coalesce(public.current_role_name() = 'admin', false)
    or public.teaches_assignment(p_assignment_id) or public.assists_assignment(p_assignment_id);
begin
  if not sees_all and not exists (
    select 1 from public.assignments a where a.id = p_assignment_id and public.is_enrolled(a.class_id)
  ) then
    raise exception 'not_allowed';
  end if;
  return query
    select g.id, g.number, mine.yes, g.submitted_at is not null,
      case when sees_all or mine.yes then g.submitted_at end,
      case when sees_all or mine.yes then p.full_name end,
      coalesce((
        select jsonb_agg(jsonb_build_object('id', m.student_id, 'name', mp.full_name) order by mp.full_name, m.student_id)
        from public.project_group_members m
        join public.students ms on ms.id = m.student_id
        join public.profiles mp on mp.id = ms.profile_id
        where m.group_id = g.id
      ), '[]')
    from public.project_groups g
    cross join lateral (select public.is_group_member(g.id) as yes) mine
    left join public.students s on s.id = g.submitted_by
    left join public.profiles p on p.id = s.profile_id
    where g.assignment_id = p_assignment_id
    order by g.number;
end;
$$;

-- Reading and answering is also for an assistant. Asking stays with the people of the class.
create or replace function public.can_discuss(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_enrolled(p_class_id) or public.teaches(p_class_id) or public.assists(p_class_id);
$$;

create or replace function public.ask_question(p_class_id uuid, p_title text, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  the_class public.classes;
  clean text;
  new_id uuid;
begin
  if not (public.is_enrolled(p_class_id) or public.teaches(p_class_id)) then
    raise exception 'not_allowed';
  end if;
  if coalesce(btrim(p_title), '') = '' or length(btrim(p_title)) > 200 then
    raise exception 'title_required';
  end if;
  clean := public.claim_post(p_body);
  select * into me from public.profiles where id = public.current_profile_id();
  select * into the_class from public.classes where id = p_class_id;
  insert into public.discussion_posts (class_id, author_id, title, body, is_demo)
  values (the_class.id, me.id, btrim(p_title), clean, the_class.is_demo or me.is_demo or me.is_demo_account)
  returning id into new_id;

  perform public.notify_once(
    l.profile_id, the_class.is_demo, 'question_asked',
    jsonb_build_object('course', co.name, 'section', the_class.section, 'title', btrim(p_title), 'student', me.full_name),
    '/lecturer/classes/' || the_class.id || '/discussion/' || new_id
  )
  from public.lecturers l, public.courses co
  where l.id = the_class.lecturer_id and co.id = the_class.course_id and l.profile_id <> me.id;
  perform public.notify_once(
    s.profile_id, the_class.is_demo, 'question_asked',
    jsonb_build_object('course', co.name, 'section', the_class.section, 'title', btrim(p_title), 'student', me.full_name),
    '/student/assistants/' || the_class.id || '/discussion/' || new_id
  )
  from public.assistant_vacancies v
  join public.assistant_applications a on a.vacancy_id = v.id and a.status = 'approved'
  join public.students s on s.id = a.student_id
  join public.courses co on co.id = the_class.course_id
  where v.class_id = the_class.id;
  return new_id;
end;
$$;

-- As before. The page of an assistant has another address.
create or replace function public.choose_best_answer(p_question_id uuid, p_answer_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.current_profile_id();
  question public.discussion_posts;
  answer public.discussion_posts;
begin
  select * into question from public.discussion_posts where id = p_question_id and title is not null for update;
  if not found or not public.can_discuss(question.class_id)
    or not (question.author_id = me or public.teaches(question.class_id)) then
    raise exception 'not_allowed';
  end if;
  if p_answer_id is not null then
    select * into answer from public.discussion_posts where id = p_answer_id and parent_id = question.id;
    if not found then
      raise exception 'not_found';
    end if;
  end if;
  if question.best_answer_id is not distinct from p_answer_id then
    return;
  end if;
  update public.discussion_posts set best_answer_id = p_answer_id where id = question.id;

  perform public.notify_once(
    p.id, question.is_demo, 'answer_chosen', jsonb_build_object('course', co.name, 'title', question.title),
    case
      when p.role = 'student' and public.was_assistant(c.id, p.id) then '/student/assistants/'
      else '/' || p.role || '/classes/'
    end || c.id || '/discussion/' || question.id
  )
  from public.profiles p, public.classes c join public.courses co on co.id = c.course_id
  where p.id = answer.author_id and p.id <> me and c.id = question.class_id;
end;
$$;

-- Both now also say who is an assistant.
drop function public.class_questions(uuid);
drop function public.discussion_thread(uuid, uuid);

create function public.class_questions(p_class_id uuid)
returns table (
  question_id uuid, title text, body text, author_name text, author_role public.user_role, is_assistant boolean,
  asked_at timestamptz, answers integer, has_best_answer boolean, last_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_discuss(p_class_id) then
    raise exception 'not_allowed';
  end if;
  return query
    select q.id, q.title, left(q.body, 200), p.full_name, p.role, public.was_assistant(q.class_id, p.id),
      q.created_at, a.total, q.best_answer_id is not null, coalesce(a.latest, q.created_at)
    from public.discussion_posts q
    join public.profiles p on p.id = q.author_id
    cross join lateral (
      select count(*)::integer as total, max(r.created_at) as latest
      from public.discussion_posts r where r.parent_id = q.id
    ) a
    where q.class_id = p_class_id and q.parent_id is null
    order by coalesce(a.latest, q.created_at) desc, q.id
    limit 100;
end;
$$;

create function public.discussion_thread(p_class_id uuid, p_question_id uuid)
returns table (
  post_id uuid, title text, body text, author_name text, author_role public.user_role, is_assistant boolean,
  is_mine boolean, posted_at timestamptz, is_best boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_discuss(p_class_id) then
    raise exception 'not_allowed';
  end if;
  return query
    select d.id, d.title, d.body, p.full_name, p.role, public.was_assistant(q.class_id, p.id),
      d.author_id = public.current_profile_id(), d.created_at, coalesce(q.best_answer_id = d.id, false)
    from public.discussion_posts q
    join public.discussion_posts d on d.id = q.id or d.parent_id = q.id
    join public.profiles p on p.id = d.author_id
    where q.id = p_question_id and q.class_id = p_class_id and q.parent_id is null
    order by d.title is null, d.created_at, d.id
    limit 500;
end;
$$;

-- As before, and 15 for every finished position as an assistant.
create or replace function public.activity_points(p_student_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select (
    10 * (
      select count(*) from public.event_registrations r
      join public.students s on s.profile_id = r.profile_id
      where s.id = p_student_id and r.checked_in_at is not null
    ) + (
      select coalesce(sum(c.points), 0) from public.activity_claims c
      where c.student_id = p_student_id and c.status = 'approved'
    ) + 15 * (
      select count(*) from public.orientation_certificates c where c.student_id = p_student_id
    ) + 15 * (
      select count(*) from public.assistant_applications a
      where a.student_id = p_student_id and public.assistant_finished(a.id)
    )
  )::integer;
$$;

-- Who may call what ----------------------------------------------------------------------------------

revoke all on function
  public.assisted_classes(), public.assists(uuid), public.assists_assignment(uuid), public.assisted_sessions(),
  public.assisted_assignments(), public.assisted_submissions(), public.was_assistant(uuid, uuid),
  public.lock_assistants(), public.assistant_places_taken(uuid), public.manages_vacancy(uuid),
  public.vacancy_name(uuid), public.notify_class_lecturer(uuid, text, jsonb, text),
  public.save_assistant_vacancy(uuid, uuid, text, text, text, text, integer, timestamptz),
  public.delete_assistant_vacancy(uuid), public.assistant_problem(uuid, uuid), public.apply_as_assistant(uuid, text),
  public.withdraw_assistant_application(uuid), public.review_assistant(uuid, boolean, text),
  public.end_assistant(uuid, text), public.save_assistant_hours(uuid, uuid, date, numeric, text),
  public.delete_assistant_hours(uuid), public.review_assistant_hours(uuid, uuid[], boolean, text),
  public.assistant_openings(), public.assistant_finished(uuid), public.assistant_list(), public.assistant_log(),
  public.assistant_certificates(uuid), public.verify_assistant(text), public.class_questions(uuid),
  public.discussion_thread(uuid, uuid)
from public, anon, authenticated;

grant execute on function
  public.assisted_classes(), public.assisted_sessions(), public.assisted_assignments(), public.assisted_submissions(),
  public.save_assistant_vacancy(uuid, uuid, text, text, text, text, integer, timestamptz),
  public.delete_assistant_vacancy(uuid), public.apply_as_assistant(uuid, text),
  public.withdraw_assistant_application(uuid), public.review_assistant(uuid, boolean, text),
  public.end_assistant(uuid, text), public.save_assistant_hours(uuid, uuid, date, numeric, text),
  public.delete_assistant_hours(uuid), public.review_assistant_hours(uuid, uuid[], boolean, text),
  public.assistant_openings(), public.assistant_list(), public.assistant_log(), public.assistant_certificates(uuid),
  public.class_questions(uuid), public.discussion_thread(uuid, uuid)
to authenticated, service_role;

grant execute on function public.verify_assistant(text) to service_role;
