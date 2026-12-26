-- Semester antara: 16 sessions in 8 weeks, two a week, only for retakes and at most 9 SKS. It does not count as a
-- semester of study, and its results do not change the next SKS limit.
-- MBKM: one semester outside the program. The dosen wali and then an admin approve which courses it replaces, and a
-- supervisor enters the grades.

-- Tables ---------------------------------------------------------------------------------------------

create table public.mbkm (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  student_id uuid not null references public.students (id) on delete cascade,
  semester_id uuid not null references public.semesters (id),
  kind text not null check (kind in (
    'exchange', 'internship', 'teaching', 'research', 'humanitarian', 'entrepreneurship', 'independent_study', 'village'
  )),
  place text not null check (btrim(place) <> '' and length(place) <= 200),
  location text not null check (btrim(location) <> '' and length(location) <= 200),
  plan text not null check (btrim(plan) <> '' and length(plan) <= 2000),
  status text not null default 'advisor' check (status in ('advisor', 'admin', 'active', 'finished', 'rejected')),
  supervisor_id uuid references public.lecturers (id),
  advisor_note text,
  -- From whoever decided last.
  note text,
  decided_at timestamptz,
  check ((supervisor_id is not null) = (status in ('active', 'finished'))),
  check (status <> 'rejected' or note is not null)
);
-- One for each student. After a rejection there can be another one.
create unique index mbkm_one_per_student on public.mbkm (student_id) where status <> 'rejected';
create index on public.mbkm (student_id);
create index on public.mbkm (semester_id);
create index on public.mbkm (supervisor_id);

-- The courses that it replaces, with the grade once the supervisor has entered it.
create table public.mbkm_courses (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  mbkm_id uuid not null references public.mbkm (id) on delete cascade,
  course_id uuid not null references public.courses (id),
  score numeric(5, 2) check (score between 0 and 100),
  letter text,
  points numeric(2, 1),
  unique (mbkm_id, course_id),
  check ((score is null) = (letter is null) and (score is null) = (points is null))
);
create index on public.mbkm_courses (course_id);

-- Nobody reads or writes these directly, only through the functions below.
do $$
declare
  t text;
begin
  foreach t in array array['mbkm', 'mbkm_courses'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format(
      'create trigger guard_demo_rows before insert or update or delete on public.%I
         for each row execute function public.guard_demo_rows()', t);
  end loop;
end;
$$;

alter table public.demo_state drop constraint demo_state_period_check;
alter table public.demo_state add constraint demo_state_period_check
  check (period in ('normal', 'krs', 'uts', 'uas', 'antara'));

-- Semester antara: the rules -------------------------------------------------------------------------

-- Internal: the active semester, or the regular one before it while a semester antara runs. Someone who takes no
-- course in between is still a student, and a thesis goes on.
create function public.standing_semester()
returns public.semesters
language sql
stable
security definer
set search_path = ''
as $$
  select se.*
  from public.semesters se
  join public.semesters active on active.is_active
  where se.starts_on <= active.starts_on and (se.id = active.id or active.term = 'antara') and se.term <> 'antara'
  order by se.starts_on desc
  limit 1;
$$;

-- Internal: whether a semester is a semester antara.
create function public.is_short_semester(p_semester_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select term = 'antara' from public.semesters where id = p_semester_id), false);
$$;

-- Results now include the courses that an MBKM replaced.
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
    and (c.grades_published_at is not null or co.kind <> 'regular')
  union all
  select co.id, se.id, se.starts_on, co.sks, i.letter, i.points
  from public.mbkm m
  join public.mbkm_courses i on i.mbkm_id = m.id
  join public.courses co on co.id = i.course_id
  join public.semesters se on se.id = m.semester_id
  where m.student_id = p_student_id and m.status = 'finished';
$$;

-- 9 SKS in a semester antara. Everywhere else its results are skipped, so the limit stays what it was.
create or replace function public.sks_limit(p_student_id uuid, p_semester_id uuid)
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
      and not public.is_short_semester(r.semester_id)
  ), latest as (
    select round(sum(sks * points) / sum(sks), 2) as ips
    from results
    where starts_on = (select max(starts_on) from results)
  )
  select case
    when public.is_short_semester(p_semester_id) then 9
    when ips is null then 20
    when ips >= 3.00 then 24
    when ips >= 2.50 then 21
    when ips >= 2.00 then 18
    when ips >= 1.50 then 15
    else 12
  end
  from latest;
$$;

-- Internal: why a student may not take a regular course at all, whatever the class. For a KRS and for an MBKM.
create function public.course_problem(p_student_id uuid, p_course_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select max(points) from public.course_results(p_student_id) where course_id = p_course_id) > 2.3 then
    return 'already_passed';
  end if;
  if exists (
    select 1
    from public.course_prerequisites p
    where p.course_id = p_course_id and not exists (
      select 1 from public.course_results(p_student_id) r where r.course_id = p.required_course_id and r.points >= 2.0
    )
  ) then
    return 'prerequisite_missing';
  end if;
  return null;
end;
$$;

-- As before, and only retakes in a semester antara.
create or replace function public.class_problem(p_student_id uuid, p_class_id uuid, p_other_ids uuid[])
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  item record;
  problem text;
begin
  select c.id, c.course_id, c.semester_id, co.kind into item
  from public.classes c
  join public.courses co on co.id = c.course_id
  where c.id = p_class_id;

  problem := public.course_problem(p_student_id, item.course_id);
  if problem is not null then
    return problem;
  end if;

  if public.is_short_semester(item.semester_id) and (
    item.kind <> 'regular'
    or not exists (select 1 from public.course_results(p_student_id) r where r.course_id = item.course_id)
  ) then
    return 'retake_only';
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

-- Two meetings a week in a semester antara, at the same time and in the same room.
drop function public.create_class(uuid, uuid, uuid, text, integer, integer, time, time, text);
create or replace function public.create_class(
  p_course_id uuid,
  p_semester_id uuid,
  p_lecturer_id uuid,
  p_section text,
  p_capacity integer,
  p_weekday integer default null,
  p_start_time time default null,
  p_end_time time default null,
  p_room text default null,
  p_second_weekday integer default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_class_id uuid;
  has_no_sessions boolean;
  is_short boolean;
  first_monday date;
  days integer[];
begin
  perform public.require_admin();
  select kind <> 'regular' into has_no_sessions from public.courses where id = p_course_id;
  select date_trunc('week', starts_on)::date, term = 'antara' into first_monday, is_short
  from public.semesters where id = p_semester_id;
  if has_no_sessions is null or is_short is null then
    raise exception 'not_found';
  end if;
  -- A thesis or an internship is never a retake of a few weeks.
  if is_short and has_no_sessions then
    raise exception 'short_semester';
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
  if is_short
    and (p_second_weekday is null or p_second_weekday not between 1 and 7 or p_second_weekday = p_weekday) then
    raise exception 'second_day_required';
  end if;
  days := case when is_short then array[least(p_weekday, p_second_weekday), greatest(p_weekday, p_second_weekday)]
    else array[p_weekday] end;
  if coalesce(btrim(p_room), '') = '' then
    raise exception 'room_required';
  end if;

  -- The same lock as reschedule_session, so a room cannot be taken twice at the same moment.
  perform pg_advisory_xact_lock(hashtextextended('reschedule:' || p_semester_id, 0));

  insert into public.class_meetings (class_id, weekday, start_time, end_time, room)
  select new_class_id, day, p_start_time, p_end_time, btrim(p_room) from unnest(days) as day;

  insert into public.class_sessions (class_id, number, type, starts_at, ends_at, room)
  select new_class_id, n,
    case n when 8 then 'uts'::public.session_type when 16 then 'uas' else 'lecture' end,
    (plan.held_on + p_start_time) at time zone 'Asia/Jakarta',
    (plan.held_on + p_end_time) at time zone 'Asia/Jakarta',
    btrim(p_room)
  from generate_series(1, 16) as n
  cross join lateral (
    select first_monday + (n - 1) / cardinality(days) * 7 + days[(n - 1) % cardinality(days) + 1] - 1 as held_on
  ) as plan;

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

-- Internal: what is left to pay before a student can register for a semester. A semester antara has no
-- registration fee.
create function public.payment_problem(p_student_id uuid, p_semester_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.bills b
    where b.student_id = p_student_id and b.semester_id <> p_semester_id and b.paid_at is null and b.due_at <= now()
  ) then
    return 'bill_overdue';
  end if;
  if not public.is_short_semester(p_semester_id) and not exists (
    select 1 from public.bills b
    where b.student_id = p_student_id and b.semester_id = p_semester_id and b.kind = 'registration'
      and (
        b.paid_at is not null
        or exists (
          select 1 from public.bill_installments i where i.bill_id = b.id and i.number = 1 and i.paid_at is not null
        )
      )
  ) then
    return 'registration_unpaid';
  end if;
  return null;
end;
$$;

-- Internal: whether a student has an MBKM in this semester that waits, runs, or is finished.
create function public.has_mbkm(p_student_id uuid, p_semester_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.mbkm m
    where m.student_id = p_student_id and m.semester_id = p_semester_id and m.status <> 'rejected'
  );
$$;

-- As before, and never beside an MBKM.
create or replace function public.require_paid_registration()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  problem text := public.payment_problem(new.student_id, new.semester_id);
begin
  if problem is not null then
    raise exception '%', problem;
  end if;
  if public.has_mbkm(new.student_id, new.semester_id) then
    raise exception 'has_mbkm';
  end if;
  return new;
end;
$$;

create or replace function public.issue_registration_bills(p_semester_id uuid, p_study_program_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  semester public.semesters;
  made integer;
begin
  perform public.require_admin();
  select * into semester from public.semesters where id = p_semester_id;
  if not found or not semester.is_active then
    raise exception 'not_found';
  end if;
  if semester.term = 'antara' then
    raise exception 'short_semester';
  end if;
  select count(*) filter (where public.issue_bill(
    s.id, semester.id, 'registration', 1, sp.registration_fee,
    -- Before the KRS closes. Whoever comes later gets a week.
    greatest(semester.krs_closes_at, now() + interval '7 days'), s.is_demo
  )) into made
  from public.students s
  join public.study_programs sp on sp.id = s.study_program_id
  where s.status = 'active' and not public.is_waiting_to_graduate(s.id)
    and (p_study_program_id is null or sp.id = p_study_program_id);
  return made;
end;
$$;

-- Nobody has to take a semester antara, so nobody becomes Non-Aktif in it. An MBKM counts like a KRS.
create or replace function public.close_krs_period(p_semester_id uuid, p_study_program_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  semester public.semesters;
  changed integer;
begin
  perform public.require_admin();
  select * into semester from public.semesters where id = p_semester_id;
  if not found or not semester.is_active then
    raise exception 'not_found';
  end if;
  if semester.term = 'antara' then
    raise exception 'short_semester';
  end if;
  if now() < semester.krs_closes_at then
    raise exception 'krs_open';
  end if;
  with left_out as (
    update public.students s
    set status = 'inactive'
    where s.status = 'active' and (p_study_program_id is null or s.study_program_id = p_study_program_id)
      and not public.is_waiting_to_graduate(s.id) and not public.has_mbkm(s.id, semester.id)
      and not exists (
        select 1 from public.krs k
        where k.student_id = s.id and k.semester_id = semester.id and k.status = 'approved'
      )
    returning s.id, s.is_demo
  )
  insert into public.student_semesters as ss (student_id, semester_id, status, is_demo)
  select id, semester.id, 'inactive', is_demo from left_out
  on conflict (student_id, semester_id) do update set status = 'inactive', reason = null;
  get diagnostics changed = row_count;
  return changed;
end;
$$;

create or replace function public.set_student_status(p_student_id uuid, p_status public.student_status, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students;
  semester public.semesters;
  my_krs public.krs_status;
begin
  perform public.require_admin();
  select * into student from public.students where id = p_student_id for update;
  -- Graduating has its own function, which checks every requirement.
  if not found or p_status is null or p_status = 'graduated' or student.status = 'graduated' then
    raise exception 'not_allowed';
  end if;
  if p_status = student.status then
    return;
  end if;
  if p_status <> 'active' and (coalesce(btrim(p_reason), '') = '' or length(p_reason) > 300) then
    raise exception 'reason_required';
  end if;
  select * into semester from public.semesters where is_active;
  if not found then
    raise exception 'no_semester';
  end if;
  if semester.term = 'antara' and p_status in ('on_leave', 'inactive') then
    raise exception 'short_semester';
  end if;
  select k.status into my_krs from public.krs k where k.student_id = p_student_id and k.semester_id = semester.id;
  -- Someone who takes classes, or waits for an advisor, cannot be on leave at the same time.
  if p_status <> 'active'
    and (my_krs = 'submitted' or (my_krs = 'approved' and p_status in ('on_leave', 'inactive'))) then
    raise exception 'has_krs';
  end if;
  if p_status in ('on_leave', 'inactive') and public.has_mbkm(p_student_id, semester.id) then
    raise exception 'has_mbkm';
  end if;

  update public.students set status = p_status where id = p_student_id;
  if p_status = 'active' and my_krs is distinct from 'approved' and not exists (
    select 1 from public.mbkm m
    where m.student_id = p_student_id and m.semester_id = semester.id and m.status in ('active', 'finished')
  ) then
    delete from public.student_semesters where student_id = p_student_id and semester_id = semester.id;
  else
    insert into public.student_semesters as ss (student_id, semester_id, status, reason, is_demo)
    values (
      p_student_id, semester.id, p_status, case when p_status <> 'active' then btrim(p_reason) end, student.is_demo
    )
    on conflict (student_id, semester_id) do update set status = excluded.status, reason = excluded.reason;
  end if;
  perform public.write_audit(
    'status_changed', 'student', p_student_id, jsonb_build_object('status', student.status),
    jsonb_build_object('status', p_status), p_reason, student.is_demo
  );
  perform public.notify_person(
    student.profile_id, student.is_demo, 'status_changed', jsonb_build_object('status', p_status), '/student/status'
  );
end;
$$;

-- Someone on leave in genap is still on leave in the semester antara after it.
create or replace function public.follow_active_semester()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.term = 'antara' then
    return null;
  end if;
  update public.students s
  set status = standing.status
  from (
    select x.id, coalesce(ss.status, 'active') as status
    from public.students x
    left join public.student_semesters ss on ss.student_id = x.id and ss.semester_id = new.id
    where x.status not in ('graduated', 'withdrawn')
  ) as standing
  where s.id = standing.id and s.status <> standing.status
    -- Reset would not bring back a real student that a visitor changed.
    and (s.is_demo or not public.is_public_demo_account());
  return null;
end;
$$;

-- A letter in a semester antara looks at the regular semester before it. Cuti is only for a regular one.
create or replace function public.request_block(p_student_id uuid, p_kind text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  student public.students;
  active_id uuid;
  standing_id uuid := (public.standing_semester()).id;
begin
  select * into student from public.students where id = p_student_id;
  select se.id into active_id from public.semesters se where se.is_active;
  if active_id is null then
    return 'no_semester';
  end if;
  if p_kind <> 'study_leave' then
    -- An approved KRS makes someone active in a semester.
    if student.status is distinct from 'active' or not exists (
      select 1 from public.student_semesters ss
      where ss.student_id = p_student_id and ss.semester_id in (active_id, standing_id) and ss.status = 'active'
    ) then
      return 'not_active';
    end if;
    return null;
  end if;
  if public.is_short_semester(active_id) then
    return 'short_semester';
  end if;
  if student.status is null or student.status not in ('active', 'inactive') then
    return 'not_studying';
  end if;
  if exists (
    select 1 from public.krs k
    where k.student_id = p_student_id and k.semester_id = active_id
      and k.status in ('submitted', 'approved')
  ) then
    return 'has_krs';
  end if;
  if public.has_mbkm(p_student_id, active_id) then
    return 'has_mbkm';
  end if;
  return null;
end;
$$;

-- As before. A semester antara is over in 8 weeks, so its bill is due sooner.
create or replace function public.after_krs_approved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  semester public.semesters;
  total integer;
  fee integer;
begin
  insert into public.student_semesters as ss (student_id, semester_id, status, is_demo)
  values (new.student_id, new.semester_id, 'active', new.is_demo)
  on conflict (student_id, semester_id) do update set status = 'active', reason = null;
  -- Approved after the period closed.
  update public.students set status = 'active' where id = new.student_id and status = 'inactive';

  select * into semester from public.semesters where id = new.semester_id;
  select sum(co.sks) into total
  from public.krs_items i
  join public.classes c on c.id = i.class_id
  join public.courses co on co.id = c.course_id
  where i.krs_id = new.id;
  select sp.fee_per_sks into fee
  from public.students s
  join public.study_programs sp on sp.id = s.study_program_id
  where s.id = new.student_id;
  if total > 0 then
    perform public.issue_bill(
      new.student_id, new.semester_id, 'sks', total, total * fee,
      -- Four weeks into the semester, or two in a semester antara, and never less than two weeks from now.
      greatest(
        (semester.starts_on + case semester.term when 'antara' then 14 else 28 end)::timestamp
          at time zone 'Asia/Jakarta',
        now() + interval '14 days'
      ),
      new.is_demo
    );
  end if;
  return null;
end;
$$;

-- A semester antara appears only for those who take a course in it. The SKS of an MBKM count as taken.
create or replace function public.status_history(p_student_id uuid)
returns table (
  semester_id uuid, academic_year text, term public.semester_term, starts_on date, is_active boolean,
  status public.student_status, reason text, sks_taken integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  student public.students;
  last_start date;
  left_on date;
begin
  if not public.can_follow_student(p_student_id) then
    raise exception 'not_allowed';
  end if;
  select * into student from public.students where id = p_student_id;
  select se.starts_on into last_start from public.semesters se where se.is_active;
  select min(se.starts_on) into left_on
  from public.student_semesters ss
  join public.semesters se on se.id = ss.semester_id
  where ss.student_id = p_student_id and ss.status in ('graduated', 'withdrawn');
  return query
    select se.id, se.academic_year, se.term, se.starts_on, se.is_active, ss.status, ss.reason, (
      select coalesce(sum(co.sks), 0)::integer
      from public.enrollments e
      join public.classes c on c.id = e.class_id
      join public.courses co on co.id = c.course_id
      where e.student_id = p_student_id and c.semester_id = se.id
    ) + (
      select coalesce(sum(co.sks), 0)::integer
      from public.mbkm m
      join public.mbkm_courses i on i.mbkm_id = m.id
      join public.courses co on co.id = i.course_id
      where m.student_id = p_student_id and m.semester_id = se.id and m.status in ('active', 'finished')
    )
    from public.semesters se
    left join public.student_semesters ss on ss.semester_id = se.id and ss.student_id = p_student_id
    where left(se.academic_year, 4)::integer >= student.entry_year and se.starts_on <= coalesce(left_on, last_start)
      and (se.term <> 'antara' or ss.id is not null)
    order by se.starts_on;
end;
$$;

-- A semester antara is not a semester of study, and a semester with an MBKM is.
create or replace function public.graduation_facts(p_student_id uuid)
returns table (
  passed_sks integer, gpa numeric, missing jsonb, thesis public.thesis_status, points integer, bills_paid boolean,
  has_thesis_file boolean, library boolean, lab boolean, semesters integer, has_failed boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with attempts as (
    select r.course_id, r.starts_on, r.sks, r.points from public.course_results(p_student_id) r
  ),
  best as (
    select distinct on (a.course_id) a.course_id, a.sks, a.points
    from attempts a
    order by a.course_id, a.points desc
  ),
  the_thesis as (
    select t.status, t.final_file_path from public.theses t
    where t.student_id = p_student_id
    order by t.status = 'finished' desc
    limit 1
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
    (select t.status from the_thesis t),
    public.activity_points(p_student_id),
    not exists (select 1 from public.bills b where b.student_id = p_student_id and b.paid_at is null),
    exists (select 1 from the_thesis t where t.status = 'finished' and t.final_file_path is not null),
    exists (
      select 1 from public.graduation_clearances c
      where c.student_id = p_student_id and c.kind = 'library' and c.is_cleared
    ),
    exists (
      select 1 from public.graduation_clearances c
      where c.student_id = p_student_id and c.kind = 'lab' and c.is_cleared
    ),
    -- From the first year to the last semester with a course. Only cuti does not count as study.
    (
      select count(*)::integer
      from public.semesters se
      join public.students s on s.id = p_student_id
      where left(se.academic_year, 4)::integer >= s.entry_year and se.term <> 'antara'
        and se.starts_on <= (
          select max(taken.starts_on)
          from public.semesters taken
          where taken.id in (
            select c.semester_id from public.enrollments e
            join public.classes c on c.id = e.class_id
            where e.student_id = p_student_id
            union all
            select m.semester_id from public.mbkm m
            where m.student_id = p_student_id and m.status in ('active', 'finished')
          )
        )
        and not exists (
          select 1 from public.student_semesters ss
          where ss.student_id = p_student_id and ss.semester_id = se.id and ss.status = 'on_leave'
        )
    ),
    exists (select 1 from attempts a where a.points < 2.0);
$$;

-- "The semester before" is the regular one, so a semester antara in between closes nothing.
create or replace function public.evaluation_is_open(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.classes c
    join public.courses co on co.id = c.course_id and co.kind = 'regular'
    join public.semesters se on se.id = c.semester_id
    join public.semesters active on active.is_active
    where c.id = p_class_id
      and se.starts_on <= active.starts_on
      and not exists (
        select 1 from public.semesters between_them
        where between_them.starts_on > se.starts_on and between_them.starts_on < active.starts_on
          and between_them.term <> 'antara'
      )
      and (
        c.grades_published_at is not null
        or (
          select max(s.ends_at) from public.class_sessions s
          where s.class_id = c.id and s.type = 'lecture' and s.status = 'scheduled'
        ) <= now()
      )
  );
$$;

-- A thesis goes on in a semester antara.
create or replace function public.thesis_is_registered(p_thesis_id uuid)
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
      and not exists (select 1 from public.standing_semester() a where a.starts_on > se.starts_on)
  );
$$;

create or replace function public.submit_thesis(p_title text, p_abstract text, p_preferred_supervisor_id uuid)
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
    and not exists (select 1 from public.standing_semester() a where a.starts_on > se.starts_on)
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

-- As before, and says which results are of a semester antara.
create or replace function public.advisee_results()
returns table (student_id uuid, results jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, coalesce((
    select jsonb_agg(jsonb_build_object(
      'courseId', r.course_id, 'sks', r.sks, 'points', r.points, 'semesterStartsOn', r.starts_on,
      'isShort', public.is_short_semester(r.semester_id)
    ))
    from public.course_results(s.id) r
  ), '[]'::jsonb)
  from public.students s
  join public.lecturers l on l.id = s.advisor_id
  where l.profile_id = public.current_profile_id();
$$;

-- MBKM -----------------------------------------------------------------------------------------------

-- Internal: why a student cannot apply for an MBKM now. Null means they can.
create function public.mbkm_block(p_student_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  student public.students;
  semester public.semesters;
begin
  select * into student from public.students where id = p_student_id;
  if exists (select 1 from public.mbkm m where m.student_id = p_student_id and m.status <> 'rejected') then
    return 'has_mbkm';
  end if;
  if student.status is distinct from 'active' then
    return 'not_active';
  end if;
  select * into semester from public.semesters where is_active;
  if semester.id is null or semester.term = 'antara' then
    return 'krs_closed';
  end if;
  if (left(semester.academic_year, 4)::integer - student.entry_year) * 2
    + (case semester.term when 'ganjil' then 1 else 2 end) < 5 then
    return 'too_early';
  end if;
  if now() < semester.krs_opens_at or now() >= semester.krs_closes_at then
    return 'krs_closed';
  end if;
  if student.advisor_id is null then
    return 'no_advisor';
  end if;
  if exists (
    select 1 from public.krs k
    where k.student_id = p_student_id and k.semester_id = semester.id and k.status in ('submitted', 'approved')
  ) then
    return 'has_krs';
  end if;
  return public.payment_problem(p_student_id, semester.id);
end;
$$;

-- For the student: why they cannot apply now, or null.
create function public.my_mbkm_block()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select public.mbkm_block(s.id) from public.students s where s.profile_id = public.current_profile_id();
$$;

-- Internal: the same rules when it is sent and when it is decided. The detail is the course in the way.
create function public.check_mbkm_courses(p_student_id uuid, p_course_ids uuid[])
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  item record;
  problem text;
begin
  if coalesce(cardinality(p_course_ids), 0) = 0 then
    raise exception 'courses_required';
  end if;
  if cardinality(p_course_ids) <> (
    select count(*)
    from public.courses co
    join public.students s on s.id = p_student_id and s.study_program_id = co.study_program_id
    where co.id = any (p_course_ids) and co.kind = 'regular'
  ) then
    raise exception 'course_not_allowed';
  end if;
  for item in select co.id from public.courses co where co.id = any (p_course_ids) order by co.code loop
    problem := public.course_problem(p_student_id, item.id);
    if problem is not null then
      raise exception '%', problem using detail = item.id;
    end if;
  end loop;
  if (select sum(co.sks) from public.courses co where co.id = any (p_course_ids)) > 20 then
    raise exception 'over_limit';
  end if;
end;
$$;

-- Internal: who hears about it, and where they find it. Never the person who did it.
create function public.notify_mbkm(p_mbkm_id uuid, p_message_key text, p_params jsonb, p_to text)
returns void
language sql
security definer
set search_path = ''
as $$
  select public.notify_person(
    person.profile_id, m.is_demo, p_message_key,
    p_params || jsonb_build_object('student', sp.full_name, 'place', m.place),
    case p_to when 'student' then '/student/internship?course=mbkm' else '/lecturer/internship?course=mbkm' end
  )
  from public.mbkm m
  join public.students s on s.id = m.student_id
  join public.profiles sp on sp.id = s.profile_id
  cross join lateral (
    select case p_to
      when 'student' then s.profile_id
      when 'advisor' then (select l.profile_id from public.lecturers l where l.id = s.advisor_id)
      when 'supervisor' then (select l.profile_id from public.lecturers l where l.id = m.supervisor_id)
    end
  ) as person (profile_id)
  where m.id = p_mbkm_id and person.profile_id is not null
    and person.profile_id is distinct from public.current_profile_id();
$$;

create function public.submit_mbkm(
  p_kind text, p_place text, p_location text, p_plan text, p_course_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students;
  chosen uuid[] := array(select distinct unnest(p_course_ids));
  block text;
  new_id uuid;
begin
  -- Locked, so a double click cannot make two.
  select * into student from public.students where profile_id = public.current_profile_id() for update;
  if not found then
    raise exception 'not_allowed';
  end if;
  block := public.mbkm_block(student.id);
  if block is not null then
    raise exception '%', block;
  end if;
  if p_kind is null or p_kind not in (
    'exchange', 'internship', 'teaching', 'research', 'humanitarian', 'entrepreneurship', 'independent_study', 'village'
  ) then
    raise exception 'kind_required';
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
  perform public.check_mbkm_courses(student.id, chosen);

  insert into public.mbkm (student_id, semester_id, kind, place, location, plan, is_demo)
  select student.id, se.id, p_kind, btrim(p_place), btrim(p_location), btrim(p_plan), student.is_demo
  from public.semesters se where se.is_active
  returning id into new_id;
  insert into public.mbkm_courses (mbkm_id, course_id, is_demo)
  select new_id, id, student.is_demo from unnest(chosen) as id;
  perform public.notify_mbkm(new_id, 'mbkm_submitted', '{}'::jsonb, 'advisor');
  return new_id;
end;
$$;

-- Until it is decided.
create function public.withdraw_mbkm(p_mbkm_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_mbkm public.mbkm;
begin
  select m.* into the_mbkm
  from public.mbkm m
  join public.students s on s.id = m.student_id
  where m.id = p_mbkm_id and s.profile_id = public.current_profile_id()
  for update of m;
  if not found then
    raise exception 'not_allowed';
  end if;
  if the_mbkm.status not in ('advisor', 'admin') then
    raise exception 'already_decided';
  end if;
  delete from public.mbkm where id = p_mbkm_id;
end;
$$;

-- The dosen wali first, then an admin, who also assigns the supervisor.
create function public.review_mbkm(
  p_mbkm_id uuid, p_is_approved boolean, p_note text, p_supervisor_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_mbkm public.mbkm;
  student public.students;
  semester public.semesters;
  is_admin boolean := coalesce(public.current_role_name() = 'admin', false);
  clean text := nullif(btrim(p_note, E' \t\r\n'), '');
  total integer;
  fee integer;
begin
  select s.* into student
  from public.students s join public.mbkm m on m.student_id = s.id
  where m.id = p_mbkm_id
  for update of s;
  select * into the_mbkm from public.mbkm where id = p_mbkm_id for update;
  if not found or p_is_approved is null or not (is_admin or public.advises(the_mbkm.student_id)) then
    raise exception 'not_allowed';
  end if;
  if the_mbkm.status not in ('advisor', 'admin') then
    raise exception 'already_decided';
  end if;
  if (the_mbkm.status = 'admin') <> is_admin then
    raise exception 'not_your_turn';
  end if;
  if length(clean) > 1000 then
    raise exception 'too_long';
  end if;

  if not p_is_approved then
    if clean is null then
      raise exception 'note_required';
    end if;
    update public.mbkm set status = 'rejected', note = clean, decided_at = now() where id = p_mbkm_id;
    perform public.notify_mbkm(p_mbkm_id, 'mbkm_rejected', jsonb_build_object('note', clean), 'student');
    return;
  end if;

  select * into semester from public.semesters where id = the_mbkm.semester_id;
  if not semester.is_active then
    raise exception 'request_outdated';
  end if;
  if student.status <> 'active' then
    raise exception 'not_active';
  end if;
  perform public.check_mbkm_courses(
    student.id, array(select i.course_id from public.mbkm_courses i where i.mbkm_id = p_mbkm_id)
  );
  if not is_admin then
    update public.mbkm set status = 'admin', advisor_note = clean where id = p_mbkm_id;
    perform public.notify_mbkm(p_mbkm_id, 'mbkm_passed_on', '{}'::jsonb, 'student');
    return;
  end if;
  if not exists (select 1 from public.lecturers l where l.id = p_supervisor_id) then
    raise exception 'supervisor_required';
  end if;

  update public.mbkm set status = 'active', supervisor_id = p_supervisor_id, note = clean, decided_at = now()
  where id = p_mbkm_id;
  insert into public.student_semesters as ss (student_id, semester_id, status, is_demo)
  values (student.id, semester.id, 'active', the_mbkm.is_demo)
  on conflict (student_id, semester_id) do update set status = 'active', reason = null;
  -- The same fee as for a KRS with these courses.
  select sum(co.sks) into total
  from public.mbkm_courses i join public.courses co on co.id = i.course_id
  where i.mbkm_id = p_mbkm_id;
  select sp.fee_per_sks into fee from public.study_programs sp where sp.id = student.study_program_id;
  perform public.issue_bill(
    student.id, semester.id, 'sks', total, total * fee,
    greatest((semester.starts_on + 28)::timestamp at time zone 'Asia/Jakarta', now() + interval '14 days'),
    the_mbkm.is_demo
  );
  perform public.notify_mbkm(p_mbkm_id, 'mbkm_approved', '{}'::jsonb, 'student');
  perform public.notify_mbkm(p_mbkm_id, 'mbkm_supervisor', '{}'::jsonb, 'supervisor');
end;
$$;

-- For the supervisor: one score for every course, all at once. Published with it.
create function public.grade_mbkm(p_mbkm_id uuid, p_scores jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_mbkm public.mbkm;
begin
  select * into the_mbkm from public.mbkm where id = p_mbkm_id for update;
  if not found or the_mbkm.supervisor_id is distinct from public.current_lecturer_id() then
    raise exception 'not_allowed';
  end if;
  if the_mbkm.status <> 'active' then
    raise exception 'wrong_step';
  end if;
  if (now() at time zone 'Asia/Jakarta')::date < (
    select se.starts_on from public.semesters se where se.id = the_mbkm.semester_id
  ) then
    raise exception 'not_started';
  end if;
  if jsonb_typeof(p_scores) is distinct from 'object' or exists (
    select 1 from public.mbkm_courses i
    where i.mbkm_id = p_mbkm_id and (
      jsonb_typeof(p_scores -> i.course_id::text) is distinct from 'number'
      or (p_scores ->> i.course_id::text)::numeric not between 0 and 100
    )
  ) then
    raise exception 'invalid_score';
  end if;

  update public.mbkm_courses i
  set score = given.score, letter = g.letter, points = g.points
  from public.mbkm_courses own
  cross join lateral (select round((p_scores ->> own.course_id::text)::numeric, 2) as score) as given
  cross join lateral public.grade_for(given.score) as g
  where own.mbkm_id = p_mbkm_id and i.id = own.id;
  update public.mbkm set status = 'finished' where id = p_mbkm_id;

  perform public.write_audit(
    'mbkm_graded', 'mbkm', p_mbkm_id, null,
    (
      select jsonb_object_agg(co.code, i.letter)
      from public.mbkm_courses i join public.courses co on co.id = i.course_id
      where i.mbkm_id = p_mbkm_id
    ),
    null, the_mbkm.is_demo
  );
  perform public.notify_mbkm(p_mbkm_id, 'mbkm_graded', '{}'::jsonb, 'student');
  perform public.notify_parents(
    the_mbkm.student_id, the_mbkm.is_demo, 'grades_published', jsonb_build_object('course', co.name), 'grades'
  )
  from public.mbkm_courses i join public.courses co on co.id = i.course_id
  where i.mbkm_id = p_mbkm_id;
end;
$$;

-- Every MBKM the caller may read: the student, their dosen wali, the supervisor, and admins. Not the parents.
create function public.mbkm_overview(p_student_id uuid default null)
returns table (
  id uuid, created_at timestamptz, student_id uuid, student_name text, nim text, program jsonb, semester_id uuid,
  academic_year text, term public.semester_term, kind text, place text, location text, plan text, status text,
  supervisor_name text, advisor_note text, note text, decided_at timestamptz, courses jsonb, sks integer,
  has_started boolean, is_advisor boolean, is_supervisor boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.created_at, s.id, p.full_name, s.nim, sp.name, se.id, se.academic_year, se.term, m.kind, m.place,
    m.location, m.plan, m.status, lp.full_name, m.advisor_note, m.note, m.decided_at, items.courses, items.sks,
    se.starts_on <= (now() at time zone 'Asia/Jakarta')::date, me.advises, me.supervises
  from public.mbkm m
  join public.students s on s.id = m.student_id
  join public.profiles p on p.id = s.profile_id
  join public.study_programs sp on sp.id = s.study_program_id
  join public.semesters se on se.id = m.semester_id
  left join public.lecturers l on l.id = m.supervisor_id
  left join public.profiles lp on lp.id = l.profile_id
  cross join lateral (
    select sum(co.sks)::integer as sks, jsonb_agg(
      jsonb_build_object(
        'id', co.id, 'code', co.code, 'name', co.name, 'sks', co.sks, 'score', i.score, 'letter', i.letter
      ) order by co.code
    ) as courses
    from public.mbkm_courses i
    join public.courses co on co.id = i.course_id
    where i.mbkm_id = m.id
  ) as items
  cross join lateral (
    select public.advises(s.id) as advises,
      coalesce(m.supervisor_id = public.current_lecturer_id(), false) as supervises
  ) as me
  where (p_student_id is null or s.id = p_student_id) and (
    s.profile_id = public.current_profile_id() or me.advises or me.supervises
    or coalesce(public.current_role_name() = 'admin', false)
  )
  order by se.starts_on desc, p.full_name;
$$;

-- As before, and the supervisor of an MBKM.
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
  select l.profile_id, 'supervisor', null
  from student me
  join public.mbkm m on m.student_id = me.id
  join public.lecturers l on l.id = m.supervisor_id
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
  join public.students s on s.id = i.student_id
  union all
  select s.profile_id, 'supervised', null
  from lecturer me
  join public.mbkm m on m.supervisor_id = me.id
  join public.students s on s.id = m.student_id;
$$;

-- As before, and the grades of an MBKM.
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
          and a.action in (
            'grade_changed', 'grades_published', 'grades_reopened', 'thesis_graded', 'internship_graded', 'mbkm_graded'
          )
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
      left join public.mbkm m on ch.entity = 'mbkm' and m.id = ch.entity_id
      left join public.classes c
        on c.id = coalesce(cs.class_id, e.class_id, ie.class_id, case when ch.entity = 'class' then ch.entity_id end)
      left join public.courses co on co.id = c.course_id
      left join public.students s on s.id = coalesce(
        ch.attendance_student_id, e.student_id, th.student_id, i.student_id, m.student_id
      )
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

-- Who may call what -----------------------------------------------------------------------------------

revoke all on function
  public.standing_semester(), public.is_short_semester(uuid), public.course_problem(uuid, uuid),
  public.create_class(uuid, uuid, uuid, text, integer, integer, time, time, text, integer),
  public.payment_problem(uuid, uuid), public.has_mbkm(uuid, uuid), public.mbkm_block(uuid), public.my_mbkm_block(),
  public.check_mbkm_courses(uuid, uuid[]), public.notify_mbkm(uuid, text, jsonb, text),
  public.submit_mbkm(text, text, text, text, uuid[]), public.withdraw_mbkm(uuid),
  public.review_mbkm(uuid, boolean, text, uuid), public.grade_mbkm(uuid, jsonb), public.mbkm_overview(uuid)
from public, anon, authenticated;

grant execute on function
  public.create_class(uuid, uuid, uuid, text, integer, integer, time, time, text, integer), public.my_mbkm_block(),
  public.submit_mbkm(text, text, text, text, uuid[]), public.withdraw_mbkm(uuid),
  public.review_mbkm(uuid, boolean, text, uuid), public.grade_mbkm(uuid, jsonb), public.mbkm_overview(uuid)
to authenticated, service_role;
