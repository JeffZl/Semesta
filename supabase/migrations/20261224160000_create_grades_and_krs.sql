-- Grades, KRS (course registration), and the functions that check every KRS rule.

create type public.krs_status as enum ('draft', 'submitted', 'approved', 'rejected');

create table public.grades (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  enrollment_id uuid not null unique references public.enrollments (id),
  assignment_score numeric(5, 2) check (assignment_score between 0 and 100),
  uts_score numeric(5, 2) check (uts_score between 0 and 100),
  uas_score numeric(5, 2) check (uas_score between 0 and 100),
  final_score numeric(5, 2) check (final_score between 0 and 100),
  letter text,
  points numeric(2, 1),
  constraint grades_letter_matches_points check (
    (letter is null and points is null)
    or coalesce((letter, points) in (
      ('A', 4.0), ('A-', 3.7), ('B+', 3.3), ('B', 3.0), ('B-', 2.7), ('C+', 2.3), ('C', 2.0), ('D', 1.0), ('E', 0.0)
    ), false)
  )
);

create table public.krs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  student_id uuid not null references public.students (id),
  semester_id uuid not null references public.semesters (id),
  status public.krs_status not null default 'draft',
  submitted_at timestamptz,
  reviewed_by uuid references public.lecturers (id),
  reviewed_at timestamptz,
  note text,
  unique (student_id, semester_id)
);
create index on public.krs (semester_id, status);
create index on public.krs (reviewed_by);

create table public.krs_items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  krs_id uuid not null references public.krs (id),
  class_id uuid not null references public.classes (id),
  unique (krs_id, class_id)
);
create index on public.krs_items (class_id);

do $$
declare
  t text;
begin
  foreach t in array array['grades', 'krs', 'krs_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format(
      'create trigger guard_demo_rows before insert or update or delete on public.%I
         for each row execute function public.guard_demo_rows()', t);
  end loop;
end;
$$;

-- Nobody writes these tables directly. The functions below do, after checking.
create policy "Own when published, lecturer of the class, admin" on public.grades for select to authenticated
  using (
    (select public.current_role_name()) = 'admin'
    or exists (
      select 1
      from public.enrollments e
      join public.classes c on c.id = e.class_id
      join public.students s on s.id = e.student_id
      where e.id = enrollment_id
        and (
          public.teaches(c.id)
          or (s.profile_id = (select public.current_profile_id()) and c.grades_published_at is not null)
        )
    )
  );

create policy "Own, advisor, admin" on public.krs for select to authenticated
  using (
    (select public.current_role_name()) = 'admin'
    or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
    or public.advises(student_id)
  );

-- Whoever can read the KRS can read its items.
create policy "With the KRS" on public.krs_items for select to authenticated
  using (exists (select 1 from public.krs k where k.id = krs_id));

-- Results so far ---------------------------------------------------------------------------------

-- Every published result of a student. Internal: it does not check who is asking.
create function public.course_results(p_student_id uuid)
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
  where e.student_id = p_student_id and c.grades_published_at is not null and g.points is not null;
$$;

-- The same for the student, their advisor, and admins.
create function public.student_record(p_student_id uuid)
returns table (
  course_id uuid, code text, name jsonb, sks integer, semester_id uuid, academic_year text,
  term public.semester_term, starts_on date, letter text, points numeric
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
    select co.id, co.code, co.name, r.sks, se.id, se.academic_year, se.term, se.starts_on, r.letter, r.points
    from public.course_results(p_student_id) r
    join public.courses co on co.id = r.course_id
    join public.semesters se on se.id = r.semester_id
    order by se.starts_on, co.code;
end;
$$;

-- The most SKS a student may take: from the IPS of their latest semester with grades before this one.
create function public.sks_limit(p_student_id uuid, p_semester_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  with results as (
    select r.*
    from public.course_results(p_student_id) r
    where r.starts_on < (select starts_on from public.semesters where id = p_semester_id)
  ), latest as (
    select round(sum(sks * points) / sum(sks), 2) as ips
    from results
    where starts_on = (select max(starts_on) from results)
  )
  select case
    when ips is null then 20
    when ips >= 3.00 then 24
    when ips >= 2.50 then 21
    when ips >= 2.00 then 18
    when ips >= 1.50 then 15
    else 12
  end
  from latest;
$$;

-- Names of the students a lecturer advises.
create function public.my_advisees()
returns table (
  student_id uuid, full_name text, nim text, entry_year integer, study_program_id uuid, status public.student_status
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, p.full_name, s.nim, s.entry_year, s.study_program_id, s.status
  from public.students s
  join public.profiles p on p.id = s.profile_id
  join public.lecturers l on l.id = s.advisor_id
  where l.profile_id = public.current_profile_id()
  order by p.full_name;
$$;

-- Seats --------------------------------------------------------------------------------------------

-- Seats are taken by enrolled students and by every submitted KRS.
create function public.seats_taken(p_class_id uuid, p_except_student_id uuid default null)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from (
    select e.student_id from public.enrollments e where e.class_id = p_class_id
    union
    select k.student_id
    from public.krs_items i
    join public.krs k on k.id = i.krs_id
    where i.class_id = p_class_id and k.status = 'submitted'
  ) as holders
  where holders.student_id is distinct from p_except_student_id;
$$;

-- For the KRS page: totals only. A student's own seat is left out.
create function public.class_seats(p_semester_id uuid)
returns table (class_id uuid, taken integer)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, public.seats_taken(
    c.id, (select s.id from public.students s where s.profile_id = public.current_profile_id())
  )
  from public.classes c
  where c.semester_id = p_semester_id and public.current_role_name() is not null;
$$;

-- KRS ----------------------------------------------------------------------------------------------

create function public.notify_person(
  p_profile_id uuid, p_is_demo boolean, p_message_key text, p_params jsonb, p_href text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (profile_id, is_demo, message_key, params, href)
  values (p_profile_id, p_is_demo, p_message_key, p_params, p_href);
$$;

-- Replaces the choices of the signed-in student. A rejected KRS keeps its note until it is sent again.
create function public.save_krs_draft(p_class_ids uuid[])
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

  -- Only classes of this semester and program, with a weekly time or for a thesis.
  if cardinality(chosen) > 20 or cardinality(chosen) <> (
    select count(*)
    from public.classes c
    join public.courses co on co.id = c.course_id
    where c.id = any (chosen) and c.semester_id = semester.id and co.study_program_id = student.study_program_id
      and (co.kind = 'thesis' or exists (select 1 from public.class_meetings m where m.class_id = c.id))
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

-- Checks every rule again and reserves the seats. The error detail names the class.
create function public.submit_krs(p_krs_id uuid)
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

-- For the advisor only. Approval enrolls the student, and rejection frees the seats.
create function public.review_krs(p_krs_id uuid, p_decision public.krs_status, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_krs public.krs;
begin
  select * into the_krs from public.krs where id = p_krs_id for update;
  if not found or not public.advises(the_krs.student_id) then
    raise exception 'not_allowed';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'not_allowed';
  end if;
  if the_krs.status <> 'submitted' then
    raise exception 'not_submitted';
  end if;
  if p_decision = 'rejected' and coalesce(btrim(p_note), '') = '' then
    raise exception 'note_required';
  end if;

  update public.krs
  set status = p_decision, reviewed_at = now(), note = nullif(btrim(p_note), ''),
    reviewed_by = (select l.id from public.lecturers l where l.profile_id = public.current_profile_id())
  where id = the_krs.id;

  if p_decision = 'approved' then
    insert into public.enrollments (student_id, class_id, is_demo)
    select the_krs.student_id, i.class_id, the_krs.is_demo from public.krs_items i where i.krs_id = the_krs.id
    on conflict (student_id, class_id) do nothing;
  end if;

  perform public.notify_person(s.profile_id, the_krs.is_demo, 'krs_' || p_decision,
    jsonb_build_object('note', coalesce(btrim(p_note), '')), '/student/krs')
  from public.students s
  where s.id = the_krs.student_id;
end;
$$;

-- Reserved seats count too when an admin lowers the number of seats.
create or replace function public.update_class(
  p_class_id uuid, p_lecturer_id uuid, p_section text, p_capacity integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  class public.classes;
begin
  perform public.require_admin();
  select * into class from public.classes where id = p_class_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if p_capacity < public.seats_taken(p_class_id) then
    raise exception 'capacity_too_small';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('reschedule:' || class.semester_id, 0));
  if p_lecturer_id <> class.lecturer_id and exists (
    select 1
    from public.class_sessions mine
    join public.class_sessions other
      on other.class_id <> p_class_id and other.status = 'scheduled'
      and other.starts_at < mine.ends_at and other.ends_at > mine.starts_at
    join public.classes c on c.id = other.class_id
    where mine.class_id = p_class_id and mine.status = 'scheduled' and mine.ends_at > now()
      and c.lecturer_id = p_lecturer_id
  ) then
    raise exception 'lecturer_busy';
  end if;

  update public.classes
  set lecturer_id = p_lecturer_id, section = btrim(p_section), capacity = p_capacity
  where id = p_class_id;
end;
$$;

-- Who may call what ------------------------------------------------------------------------------

revoke all on function
  public.course_results(uuid), public.student_record(uuid), public.sks_limit(uuid, uuid), public.my_advisees(),
  public.seats_taken(uuid, uuid), public.class_seats(uuid),
  public.notify_person(uuid, boolean, text, jsonb, text), public.save_krs_draft(uuid[]), public.submit_krs(uuid),
  public.review_krs(uuid, public.krs_status, text)
from public, anon, authenticated;

grant execute on function
  public.student_record(uuid), public.my_advisees(), public.class_seats(uuid), public.save_krs_draft(uuid[]),
  public.submit_krs(uuid), public.review_krs(uuid, public.krs_status, text)
to authenticated, service_role;
grant execute on function public.sks_limit(uuid, uuid), public.seats_taken(uuid, uuid) to service_role;
