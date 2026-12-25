-- Queues for full classes, and the plan of a student until graduation.
--
-- A free seat goes to the first person in the queue whose KRS is submitted and who still meets every KRS rule.
-- It is added to that KRS in the same transaction, so no seat is ever held for a draft.

create table public.class_waitlist (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  -- Not now(), which is when the transaction began. Whoever waited for the lock would jump the queue.
  joined_at timestamptz not null default clock_timestamp(),
  unique (class_id, student_id)
);
create index on public.class_waitlist (student_id);
create index on public.class_waitlist (class_id, joined_at, id);

-- What a student wants to take, and the grade they expect. Never a KRS, never a grade, and it reserves nothing.
create table public.course_plans (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  student_id uuid not null references public.students (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  -- The semester of study, counting from 1 when the student entered.
  semester integer not null check (semester between 1 and 14),
  expected_letter text check (expected_letter in ('A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D', 'E')),
  unique (student_id, course_id)
);
create index on public.course_plans (course_id);

do $$
declare
  t text;
begin
  foreach t in array array['class_waitlist', 'course_plans'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format(
      'create trigger guard_demo_rows before insert or update or delete on public.%I
         for each row execute function public.guard_demo_rows()', t);
  end loop;
end;
$$;

-- The queue is read through functions only, because it says who else is waiting.
grant select on public.course_plans to authenticated;
create policy "Own, and the dosen wali" on public.course_plans for select to authenticated
  using (
    student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
    or public.advises(student_id)
  );

-- One KRS rule for submitting, for joining a queue, and for giving a free seat -----------------------

-- Everything that changes who has a seat takes this lock first, before any row.
create function public.lock_seats(p_semester_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended('seats:' || p_semester_id, 0));
$$;

-- Why this student cannot take this class next to the others, or null. Seats and the SKS limit are not part of it.
-- The same rules as src/lib/academic/krs.ts.
create function public.class_problem(p_student_id uuid, p_class_id uuid, p_other_ids uuid[])
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  item record;
begin
  select c.id, c.course_id, co.kind into item
  from public.classes c
  join public.courses co on co.id = c.course_id
  where c.id = p_class_id;

  if (select max(points) from public.course_results(p_student_id) where course_id = item.course_id) > 2.3 then
    return 'already_passed';
  end if;

  if exists (
    select 1
    from public.course_prerequisites p
    where p.course_id = item.course_id and not exists (
      select 1 from public.course_results(p_student_id) r where r.course_id = p.required_course_id and r.points >= 2.0
    )
  ) then
    return 'prerequisite_missing';
  end if;

  if item.kind = 'thesis' and not exists (
    select 1
    from (
      select distinct on (r.course_id) r.sks, r.points
      from public.course_results(p_student_id) r
      order by r.course_id, r.points desc
    ) as best
    having coalesce(sum(sks) filter (where points >= 2.0), 0) >= 120
      and round(sum(sks * points) / nullif(sum(sks), 0), 2) >= 2.00
  ) then
    return 'thesis_requirements';
  end if;

  if item.kind in ('internship', 'community') and (
    select coalesce(sum(best.sks), 0)
    from (
      select distinct r.course_id, r.sks from public.course_results(p_student_id) r where r.points >= 2.0
    ) as best
  ) < (case item.kind when 'internship' then 80 else 100 end) then
    return 'internship_requirements';
  end if;

  if exists (select 1 from public.classes c where c.id = any (p_other_ids) and c.course_id = item.course_id) then
    return 'same_course';
  end if;

  if exists (
    select 1
    from public.class_meetings a
    join public.class_meetings b
      on b.class_id = any (p_other_ids) and b.weekday = a.weekday
      and b.start_time < a.end_time and b.end_time > a.start_time
    where a.class_id = item.id
  ) then
    return 'clash';
  end if;
  return null;
end;
$$;

create function public.classes_sks(p_class_ids uuid[])
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(co.sks), 0)::integer
  from public.classes c
  join public.courses co on co.id = c.course_id
  where c.id = any (p_class_ids);
$$;

create function public.krs_class_ids(p_krs_id uuid)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select array(select i.class_id from public.krs_items i where i.krs_id = p_krs_id);
$$;

-- Gives every free seat of a class to the queue. Internal: the caller holds lock_seats.
create function public.fill_seats(p_class_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  class public.classes;
  winner record;
begin
  select * into class from public.classes where id = p_class_id for update;
  -- Queues end with the KRS period.
  if not exists (
    select 1 from public.semesters s
    where s.id = class.semester_id and s.is_active and now() >= s.krs_opens_at and now() < s.krs_closes_at
  ) then
    return;
  end if;

  while public.seats_taken(class.id) < class.capacity loop
    select q.id, q.student_id, k.id as krs_id, k.is_demo, s.profile_id into winner
    from public.class_waitlist q
    join public.students s on s.id = q.student_id and s.status = 'active'
    join public.krs k on k.student_id = s.id and k.semester_id = class.semester_id and k.status = 'submitted'
    where q.class_id = class.id
      and public.class_problem(s.id, class.id, public.krs_class_ids(k.id)) is null
      and public.classes_sks(public.krs_class_ids(k.id) || class.id) <= public.sks_limit(s.id, class.semester_id)
    order by q.joined_at, q.id
    limit 1;
    exit when not found;

    insert into public.krs_items (krs_id, class_id, is_demo) values (winner.krs_id, class.id, winner.is_demo);
    delete from public.class_waitlist where id = winner.id;
    perform public.notify_person(
      winner.profile_id, winner.is_demo, 'waitlist_seat',
      jsonb_build_object('course', (select co.name from public.courses co where co.id = class.course_id),
        'section', class.section),
      '/student/krs'
    );
  end loop;
end;
$$;

-- The queue ------------------------------------------------------------------------------------------

create function public.join_waitlist(p_class_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students;
  semester public.semesters;
  class public.classes;
  my_krs public.krs;
  chosen uuid[];
  problem text;
begin
  select * into student from public.students where profile_id = public.current_profile_id();
  if not found or student.status <> 'active' then
    raise exception 'not_allowed';
  end if;
  select * into semester from public.semesters where is_active;
  if not found or now() < semester.krs_opens_at or now() >= semester.krs_closes_at then
    raise exception 'krs_closed';
  end if;
  perform public.lock_seats(semester.id);

  select c.* into class
  from public.classes c
  join public.courses co on co.id = c.course_id
  where c.id = p_class_id and c.semester_id = semester.id and co.study_program_id = student.study_program_id
    and (co.kind <> 'regular' or exists (select 1 from public.class_meetings m where m.class_id = c.id));
  if not found then
    raise exception 'class_not_offered';
  end if;
  if exists (select 1 from public.class_waitlist where class_id = class.id and student_id = student.id) then
    return;
  end if;

  select * into my_krs from public.krs where student_id = student.id and semester_id = semester.id;
  if my_krs.status = 'approved' then
    raise exception 'queue_over';
  end if;
  if public.seats_taken(class.id, student.id) < class.capacity then
    raise exception 'class_has_seats';
  end if;
  chosen := public.krs_class_ids(my_krs.id);
  problem := public.class_problem(student.id, class.id, chosen);
  if problem is not null then
    raise exception '%', problem;
  end if;
  if public.classes_sks(chosen || class.id) > public.sks_limit(student.id, semester.id) then
    raise exception 'over_limit';
  end if;

  insert into public.class_waitlist (class_id, student_id, is_demo) values (class.id, student.id, student.is_demo);
end;
$$;

create function public.leave_waitlist(p_class_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.class_waitlist
  where class_id = p_class_id
    and student_id = (select s.id from public.students s where s.profile_id = public.current_profile_id());
$$;

-- Where one student stands, for the student, their dosen wali, and admins. Empty once the KRS period is over.
create function public.student_waitlist(p_student_id uuid)
returns table (class_id uuid, place integer)
language sql
stable
security definer
set search_path = ''
as $$
  select mine.class_id, (
    select count(*)::integer
    from public.class_waitlist other
    where other.class_id = mine.class_id and (other.joined_at, other.id) <= (mine.joined_at, mine.id)
  )
  from public.class_waitlist mine
  join public.classes c on c.id = mine.class_id
  join public.semesters s on s.id = c.semester_id
  where mine.student_id = p_student_id
    and s.is_active and now() >= s.krs_opens_at and now() < s.krs_closes_at
    and (
      public.current_role_name() = 'admin'
      or public.advises(p_student_id)
      or exists (
        select 1 from public.students st where st.id = p_student_id and st.profile_id = public.current_profile_id()
      )
    );
$$;

-- How many people wait for each class. Totals only, and never for parents.
create function public.waitlist_totals(p_semester_id uuid)
returns table (class_id uuid, waiting integer)
language sql
stable
security definer
set search_path = ''
as $$
  select q.class_id, count(*)::integer
  from public.class_waitlist q
  join public.classes c on c.id = q.class_id
  join public.semesters s on s.id = c.semester_id
  where c.semester_id = p_semester_id and public.current_role_name() in ('student', 'lecturer', 'admin')
    and s.is_active and now() >= s.krs_opens_at and now() < s.krs_closes_at
  group by q.class_id;
$$;

-- The functions that give or free a seat ---------------------------------------------------------------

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
  chosen uuid[];
  item record;
  problem text;
  total integer;
begin
  select k.* into my_krs
  from public.krs k
  join public.students s on s.id = k.student_id
  where k.id = p_krs_id and s.profile_id = public.current_profile_id();
  if not found then
    raise exception 'not_allowed';
  end if;
  -- One after another, so the last seat goes once and the queue keeps its order.
  perform public.lock_seats(my_krs.semester_id);
  select * into my_krs from public.krs where id = p_krs_id for update;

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
  chosen := public.krs_class_ids(my_krs.id);
  if cardinality(chosen) = 0 then
    raise exception 'krs_empty';
  end if;

  -- In ID order, so this never waits for update_class while that waits for this.
  perform 1 from public.classes where id = any (chosen) order by id for update;

  for item in
    select c.id, c.capacity
    from public.classes c
    join public.courses co on co.id = c.course_id
    where c.id = any (chosen)
    order by co.code
  loop
    problem := public.class_problem(student.id, item.id, array_remove(chosen, item.id));
    if problem is null and public.seats_taken(item.id, student.id) >= item.capacity then
      problem := 'class_full';
    end if;
    if problem is not null then
      raise exception '%', problem using detail = item.id;
    end if;
  end loop;

  total := public.classes_sks(chosen);
  if total > public.sks_limit(student.id, semester.id) then
    raise exception 'over_limit';
  end if;

  update public.krs
  set status = 'submitted', submitted_at = now(), reviewed_by = null, reviewed_at = null, note = null
  where id = my_krs.id;

  -- What is in the KRS needs no queue. From now on the other queues can give this student a seat.
  delete from public.class_waitlist where student_id = student.id and class_id = any (chosen);
  for item in select class_id from public.class_waitlist where student_id = student.id order by class_id loop
    perform public.fill_seats(item.class_id);
  end loop;

  perform public.notify_person(l.profile_id, my_krs.is_demo, 'krs_submitted',
    jsonb_build_object('student', p.full_name, 'sks', public.classes_sks(public.krs_class_ids(my_krs.id))),
    '/lecturer/guidance/' || student.id)
  from public.lecturers l, public.profiles p
  where l.id = student.advisor_id and p.id = student.profile_id;
end;
$$;

create or replace function public.review_krs(p_krs_id uuid, p_decision public.krs_status, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_krs public.krs;
  freed uuid;
begin
  select * into the_krs from public.krs where id = p_krs_id;
  if not found or not public.advises(the_krs.student_id) then
    raise exception 'not_allowed';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'not_allowed';
  end if;
  perform public.lock_seats(the_krs.semester_id);
  select * into the_krs from public.krs where id = p_krs_id for update;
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
    -- An approved KRS is final, so this student waits for nothing any more.
    delete from public.class_waitlist q
    using public.classes c
    where c.id = q.class_id and q.student_id = the_krs.student_id and c.semester_id = the_krs.semester_id;
  else
    for freed in select i.class_id from public.krs_items i where i.krs_id = the_krs.id order by i.class_id loop
      perform public.fill_seats(freed);
    end loop;
  end if;

  perform public.notify_person(s.profile_id, the_krs.is_demo, 'krs_' || p_decision,
    jsonb_build_object('note', coalesce(btrim(p_note), '')), '/student/krs')
  from public.students s
  where s.id = the_krs.student_id;
end;
$$;

-- More seats go to the queue first.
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
  perform public.lock_seats(c.semester_id) from public.classes c where c.id = p_class_id;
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
  perform public.fill_seats(p_class_id);
end;
$$;

-- The plan -------------------------------------------------------------------------------------------

-- Replaces the plan of the signed-in student. Problems are shown, not refused: a plan may be unfinished.
create function public.save_course_plan(p_items jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students;
begin
  select * into student from public.students where profile_id = public.current_profile_id() for update;
  if not found or student.status in ('graduated', 'withdrawn') then
    raise exception 'not_allowed';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 80 then
    raise exception 'plan_invalid';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(p_items) as item (course_id uuid, semester integer, expected text)
    left join public.courses co on co.id = item.course_id and co.study_program_id = student.study_program_id
    where co.id is null or item.semester is null or item.semester not between 1 and 14
      or item.expected not in ('A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D', 'E')
  ) or (
    select count(*) <> count(distinct item.course_id)
    from jsonb_to_recordset(p_items) as item (course_id uuid)
  ) then
    raise exception 'plan_invalid';
  end if;

  delete from public.course_plans where student_id = student.id;
  insert into public.course_plans (student_id, course_id, semester, expected_letter, is_demo)
  select student.id, item.course_id, item.semester, item.expected, student.is_demo
  from jsonb_to_recordset(p_items) as item (course_id uuid, semester integer, expected text);
end;
$$;

-- Who may call what ----------------------------------------------------------------------------------

revoke all on function
  public.lock_seats(uuid), public.class_problem(uuid, uuid, uuid[]), public.classes_sks(uuid[]),
  public.krs_class_ids(uuid), public.fill_seats(uuid), public.join_waitlist(uuid), public.leave_waitlist(uuid),
  public.student_waitlist(uuid), public.waitlist_totals(uuid), public.save_course_plan(jsonb)
from public, anon, authenticated;

grant execute on function
  public.join_waitlist(uuid), public.leave_waitlist(uuid), public.student_waitlist(uuid),
  public.waitlist_totals(uuid), public.save_course_plan(jsonb)
to authenticated, service_role;
