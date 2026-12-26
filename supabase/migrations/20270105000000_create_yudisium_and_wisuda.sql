-- Activity points, clearance, yudisium with its predicate, wisuda with seats and check-in, and the tracer study.
-- In English: a yudisium is a graduation (period and registration), and a wisuda is a ceremony.

-- Everything a student did outside the courses, except events, which count by themselves after a check-in.
create table public.activity_claims (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  student_id uuid not null references public.students (id) on delete cascade,
  kind text not null check (kind in ('organization', 'committee', 'competition', 'training', 'volunteer')),
  title text not null check (length(title) between 1 and 200),
  held_on date not null,
  -- The points of this kind on the day it was sent, so a later change does not rewrite the past.
  points integer not null check (points > 0),
  file_path text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  note text check (length(note) <= 1000),
  decided_at timestamptz,
  check ((status = 'pending') = (decided_at is null))
);
create index on public.activity_claims (student_id);

-- What the library and the lab say. No row means that nobody has looked yet.
create table public.graduation_clearances (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  student_id uuid not null references public.students (id) on delete cascade,
  kind text not null check (kind in ('library', 'lab')),
  is_cleared boolean not null,
  note text check (length(note) <= 1000),
  decided_at timestamptz not null default now(),
  unique (student_id, kind),
  check (is_cleared or note is not null)
);

-- closes_at is the first moment that is too late.
create table public.graduation_periods (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  semester_id uuid not null unique references public.semesters (id) on delete cascade,
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  check (closes_at > opens_at)
);

-- The result is kept as it was on the day of the yudisium, because the papers must not change afterwards.
create table public.graduation_registrations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  period_id uuid not null references public.graduation_periods (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected')),
  note text check (length(note) <= 1000),
  decided_at timestamptz,
  passed_sks integer,
  gpa numeric(3, 2),
  semesters integer,
  predicate text check (predicate in ('satisfactory', 'very_satisfactory', 'honors')),
  code text unique check (code ~ '^[2-9A-HJ-NP-Z]{12}$'),
  check ((status = 'submitted') = (decided_at is null)),
  check ((status = 'approved') = (code is not null)),
  check (status <> 'approved' or (passed_sks is not null and gpa is not null and semesters is not null))
);
create index on public.graduation_registrations (period_id);
-- One that waits or is approved. Someone who was sent back can register again.
create unique index graduation_registrations_one_per_student on public.graduation_registrations (student_id)
  where status <> 'rejected';

create table public.ceremonies (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  location text not null check (length(location) between 1 and 200),
  quota integer not null check (quota between 1 and 5000),
  registration_closes_at timestamptz not null,
  check (ends_at > starts_at),
  check (registration_closes_at <= starts_at)
);

create table public.ceremony_registrations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  ceremony_id uuid not null references public.ceremonies (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  toga_size text not null check (toga_size in ('S', 'M', 'L', 'XL', 'XXL')),
  guests integer not null check (guests between 0 and 2),
  seat_number integer not null check (seat_number > 0),
  checked_in_at timestamptz,
  unique (ceremony_id, student_id),
  unique (ceremony_id, seat_number)
);
create index on public.ceremony_registrations (student_id);

-- Who has answered the tracer study, and nothing about the answers.
create table public.tracer_receipts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  student_id uuid not null unique references public.students (id) on delete cascade
);

-- The answers, and nothing about who gave them. As with evaluation_responses there is no created_at on purpose.
create table public.tracer_responses (
  id uuid primary key default gen_random_uuid(),
  is_demo boolean not null default false,
  occupation text not null check (occupation in ('working', 'business', 'studying', 'searching')),
  -- Only for people with work.
  waiting text check (waiting in ('before', 'within_3', 'within_6', 'later')),
  relevance integer check (relevance between 1 and 5),
  preparation integer not null check (preparation between 1 and 5),
  check ((occupation in ('working', 'business')) = (waiting is not null)),
  check ((waiting is null) = (relevance is null))
);

do $$
declare
  t text;
begin
  foreach t in array array[
    'activity_claims', 'graduation_clearances', 'graduation_periods', 'graduation_registrations', 'ceremonies',
    'ceremony_registrations', 'tracer_receipts', 'tracer_responses'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format(
      'create trigger guard_demo_rows before insert or update or delete on public.%I
         for each row execute function public.guard_demo_rows()', t);
  end loop;
  -- Nobody writes these directly, and nobody reads the two tracer tables at all.
  foreach t in array array[
    'activity_claims', 'graduation_clearances', 'graduation_periods', 'graduation_registrations', 'ceremonies',
    'ceremony_registrations'
  ] loop
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  foreach t in array array['activity_claims', 'graduation_clearances', 'graduation_registrations'] loop
    execute format(
      'create policy "Own, advisor, admin" on public.%I for select to authenticated
         using (
           (select public.current_role_name()) = ''admin''
           or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
           or public.advises(student_id)
         )', t);
  end loop;
  foreach t in array array['graduation_periods', 'ceremonies'] loop
    execute format(
      'create policy "Signed-in people read" on public.%I for select to authenticated
         using ((select public.current_role_name()) is not null)', t);
  end loop;
end;
$$;

create policy "Own, admin" on public.ceremony_registrations for select to authenticated
  using (
    (select public.current_role_name()) = 'admin'
    or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
  );

-- What a student has reached ---------------------------------------------------------------------------

-- The same numbers as in src/lib/academic/graduation.ts.
create function public.activity_kind_points(p_kind text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_kind
    when 'organization' then 30 when 'competition' then 25 when 'committee' then 15 when 'volunteer' then 15
    when 'training' then 10
  end;
$$;

-- 10 for every event the student checked in to, and whatever the dosen wali approved. Internal.
create function public.activity_points(p_student_id uuid)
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
    )
  )::integer;
$$;

-- Null below 2.76. The same rule as predicateOf in src/lib/academic/graduation.ts.
create function public.graduation_predicate(p_gpa numeric, p_semesters integer, p_has_failed boolean)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_gpa > 3.50 and p_semesters <= 8 and not p_has_failed then 'honors'
    when p_gpa > 3.00 then 'very_satisfactory'
    when p_gpa >= 2.76 then 'satisfactory'
  end;
$$;

-- No data is lost: these only calculate. Yudisium replaces the direct confirmation.
drop function public.confirm_graduation(uuid);
drop function public.graduation_candidates();
drop function public.graduation_progress(uuid);
drop function public.graduation_facts(uuid);

-- Internal: it does not check who is asking.
create function public.graduation_facts(p_student_id uuid)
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
      where left(se.academic_year, 4)::integer >= s.entry_year
        and se.starts_on <= (
          select max(taken.starts_on) from public.enrollments e
          join public.classes c on c.id = e.class_id
          join public.semesters taken on taken.id = c.semester_id
          where e.student_id = p_student_id
        )
        and not exists (
          select 1 from public.student_semesters ss
          where ss.student_id = p_student_id and ss.semester_id = se.id and ss.status = 'on_leave'
        )
    ),
    exists (select 1 from attempts a where a.points < 2.0);
$$;

-- Every requirement. Registering and deciding both ask this. Internal.
create function public.can_graduate(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    f.passed_sks >= 144 and f.gpa >= 2.00 and f.missing = '[]'::jsonb and f.thesis = 'finished' and f.points >= 100
      and f.bills_paid and f.has_thesis_file and f.library and f.lab,
    false
  )
  from public.graduation_facts(p_student_id) f;
$$;

-- For everyone who may follow the student, so also parents. It leaves out the notes and the proofs.
create function public.graduation_progress(p_student_id uuid)
returns table (
  status public.student_status, passed_sks integer, gpa numeric, missing jsonb, thesis public.thesis_status,
  points integer, bills_paid boolean, has_thesis_file boolean, library boolean, lab boolean, semesters integer,
  has_failed boolean, registration text, graduated_at timestamptz, predicate text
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
    select s.status, f.*, r.status, case when r.status = 'approved' then r.decided_at end, r.predicate
    from public.students s
    cross join lateral public.graduation_facts(s.id) f
    left join lateral (
      select g.status, g.decided_at, g.predicate from public.graduation_registrations g
      where g.student_id = s.id
      order by g.created_at desc
      limit 1
    ) r on true
    where s.id = p_student_id;
end;
$$;

-- For admins: everyone with a thesis, and everyone who has graduated.
create function public.graduation_candidates()
returns table (
  student_id uuid, full_name text, nim text, program jsonb, status public.student_status, passed_sks integer,
  gpa numeric, missing jsonb, thesis public.thesis_status, points integer, bills_paid boolean,
  has_thesis_file boolean, library boolean, lab boolean, semesters integer, has_failed boolean, registration text,
  graduated_at timestamptz, predicate text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  return query
    select s.id, p.full_name, s.nim, sp.name, s.status, f.*, r.status,
      case when r.status = 'approved' then r.decided_at end, r.predicate
    from public.students s
    join public.profiles p on p.id = s.profile_id
    join public.study_programs sp on sp.id = s.study_program_id
    cross join lateral public.graduation_facts(s.id) f
    left join lateral (
      select g.status, g.decided_at, g.predicate from public.graduation_registrations g
      where g.student_id = s.id
      order by g.created_at desc
      limit 1
    ) r on true
    where s.status = 'graduated' or exists (select 1 from public.theses t where t.student_id = s.id)
    order by p.full_name;
end;
$$;

-- Activity points ----------------------------------------------------------------------------------------

-- Internal: the signed-in student, when they can still collect points.
create function public.require_collecting_student()
returns public.students
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  student public.students := public.current_student();
begin
  if student.id is null or student.status in ('graduated', 'withdrawn') then
    raise exception 'not_allowed';
  end if;
  return student;
end;
$$;

create function public.submit_activity(p_kind text, p_title text, p_held_on date, p_upload_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students := public.require_collecting_student();
  clean text := btrim(p_title, E' \t\r\n');
  new_id uuid;
begin
  if public.activity_kind_points(p_kind) is null then
    raise exception 'not_allowed';
  end if;
  if coalesce(clean, '') = '' or length(clean) > 200 then
    raise exception 'title_required';
  end if;
  -- Only what happened during the study.
  if p_held_on is null or p_held_on > (now() at time zone 'Asia/Jakarta')::date
    or extract(year from p_held_on) < student.entry_year then
    raise exception 'invalid_date';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('activity:' || student.id, 0));
  if (
    select count(*) from public.activity_claims c where c.student_id = student.id and c.status = 'pending'
  ) >= 10 then
    raise exception 'too_many_waiting';
  end if;
  insert into public.activity_claims (student_id, kind, title, held_on, points, file_path, is_demo)
  values (
    student.id, p_kind, clean, p_held_on, public.activity_kind_points(p_kind),
    public.use_upload(p_upload_id, 'activity-proofs', student.id), student.is_demo
  )
  returning id into new_id;
  -- One unread message is enough, however many proofs are sent.
  perform public.notify_once(
    l.profile_id, student.is_demo, 'activity_waiting', jsonb_build_object('student', p.full_name),
    '/lecturer/guidance/' || student.id || '/graduation?view=points'
  )
  from public.lecturers l, public.profiles p
  where l.id = student.advisor_id and p.id = student.profile_id;
  return new_id;
end;
$$;

-- Returns the path of the file that is no longer used.
create function public.withdraw_activity(p_claim_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students := public.current_student();
  claim public.activity_claims;
begin
  select * into claim from public.activity_claims where id = p_claim_id and student_id = student.id for update;
  if not found then
    raise exception 'not_allowed';
  end if;
  if claim.status <> 'pending' then
    raise exception 'already_decided';
  end if;
  delete from public.activity_claims where id = p_claim_id;
  return claim.file_path;
end;
$$;

-- The dosen wali only. A no needs a reason.
create function public.review_activity(p_claim_id uuid, p_is_approved boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  claim public.activity_claims;
  student public.students;
  given_note text := nullif(btrim(p_note, E' \t\r\n'), '');
begin
  select * into claim from public.activity_claims where id = p_claim_id for update;
  if not found or not public.advises(claim.student_id) or p_is_approved is null then
    raise exception 'not_allowed';
  end if;
  if claim.status <> 'pending' then
    raise exception 'already_decided';
  end if;
  if length(given_note) > 1000 or (not p_is_approved and given_note is null) then
    raise exception 'note_required';
  end if;
  update public.activity_claims
  set status = case when p_is_approved then 'approved' else 'rejected' end, note = given_note, decided_at = now()
  where id = p_claim_id;
  select * into student from public.students where id = claim.student_id;
  perform public.notify_person(
    student.profile_id, student.is_demo, case when p_is_approved then 'activity_approved' else 'activity_rejected' end,
    jsonb_build_object('title', claim.title, 'points', claim.points), '/student/graduation?view=points'
  );
end;
$$;

-- Bebas tanggungan ---------------------------------------------------------------------------------------

-- For the library and the lab. The bills and the thesis file are checked by the system.
create function public.set_clearance(p_student_id uuid, p_kind text, p_is_cleared boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students;
  given_note text := nullif(btrim(p_note, E' \t\r\n'), '');
begin
  perform public.require_admin();
  select * into student from public.students where id = p_student_id;
  if not found or student.status in ('graduated', 'withdrawn') or p_is_cleared is null
    or coalesce(p_kind not in ('library', 'lab'), true) then
    raise exception 'not_allowed';
  end if;
  if length(given_note) > 1000 or (not p_is_cleared and given_note is null) then
    raise exception 'note_required';
  end if;
  insert into public.graduation_clearances as c (student_id, kind, is_cleared, note, is_demo)
  values (p_student_id, p_kind, p_is_cleared, given_note, student.is_demo)
  on conflict (student_id, kind) do update
    set is_cleared = excluded.is_cleared, note = excluded.note, decided_at = now();
  perform public.notify_person(
    student.profile_id, student.is_demo, case when p_is_cleared then 'clearance_done' else 'clearance_blocked' end,
    jsonb_build_object('kind', p_kind), '/student/graduation'
  );
end;
$$;

-- Yudisium -----------------------------------------------------------------------------------------------

-- Opens the period of the active semester, or changes its dates.
create function public.save_graduation_period(p_opens_at timestamptz, p_closes_at timestamptz)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  semester public.semesters;
  saved_id uuid;
begin
  perform public.require_admin();
  select * into semester from public.semesters where is_active;
  if not found then
    raise exception 'no_semester';
  end if;
  if p_opens_at is null or p_closes_at is null or p_closes_at <= p_opens_at then
    raise exception 'invalid_dates';
  end if;
  insert into public.graduation_periods as g (semester_id, opens_at, closes_at, is_demo)
  values (semester.id, p_opens_at, p_closes_at, semester.is_demo)
  on conflict (semester_id) do update set opens_at = excluded.opens_at, closes_at = excluded.closes_at
  returning g.id into saved_id;
  return saved_id;
end;
$$;

create function public.register_graduation()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students := public.current_student();
  open_period_id uuid;
  new_id uuid;
begin
  if student.id is null or student.status <> 'active' then
    raise exception 'not_allowed';
  end if;
  select g.id into open_period_id
  from public.graduation_periods g
  join public.semesters se on se.id = g.semester_id and se.is_active
  where g.opens_at <= now() and g.closes_at > now();
  if open_period_id is null then
    raise exception 'period_closed';
  end if;
  if not public.can_graduate(student.id) then
    raise exception 'not_ready';
  end if;
  begin
    insert into public.graduation_registrations (period_id, student_id, is_demo)
    values (open_period_id, student.id, student.is_demo)
    returning id into new_id;
  exception
    when unique_violation then
      raise exception 'already_registered';
  end;
  return new_id;
end;
$$;

create function public.withdraw_graduation()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students := public.current_student();
begin
  delete from public.graduation_registrations where student_id = student.id and status = 'submitted';
  if not found then
    raise exception 'already_decided';
  end if;
end;
$$;

-- Admin only. Approval checks every requirement again, and only then is the student graduated.
create function public.decide_graduation(p_registration_id uuid, p_is_approved boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  registration public.graduation_registrations;
  student public.students;
  facts record;
  result_predicate text;
  given_note text := nullif(btrim(p_note, E' \t\r\n'), '');
begin
  perform public.require_admin();
  select * into registration from public.graduation_registrations where id = p_registration_id for update;
  if not found or p_is_approved is null then
    raise exception 'not_allowed';
  end if;
  if registration.status <> 'submitted' then
    raise exception 'already_decided';
  end if;
  select * into student from public.students where id = registration.student_id for update;

  if not p_is_approved then
    if given_note is null or length(given_note) > 1000 then
      raise exception 'note_required';
    end if;
    update public.graduation_registrations
    set status = 'rejected', note = given_note, decided_at = now()
    where id = p_registration_id;
    perform public.notify_person(
      student.profile_id, student.is_demo, 'graduation_rejected', '{}'::jsonb, '/student/graduation?view=yudisium'
    );
    return;
  end if;

  if student.status <> 'active' then
    raise exception 'not_allowed';
  end if;
  if not public.can_graduate(student.id) then
    raise exception 'not_ready';
  end if;
  select * into facts from public.graduation_facts(student.id);
  result_predicate := public.graduation_predicate(facts.gpa, facts.semesters, facts.has_failed);
  update public.graduation_registrations
  set status = 'approved', note = null, decided_at = now(), passed_sks = facts.passed_sks, gpa = facts.gpa,
    semesters = facts.semesters, predicate = result_predicate, code = public.new_certificate_code()
  where id = p_registration_id;
  update public.students set status = 'graduated' where id = student.id;
  insert into public.student_semesters as ss (student_id, semester_id, status, is_demo)
  select student.id, se.id, 'graduated', student.is_demo from public.semesters se where se.is_active
  on conflict (student_id, semester_id) do update set status = 'graduated', reason = null;
  perform public.write_audit(
    'graduated', 'student', student.id, jsonb_build_object('status', student.status),
    jsonb_build_object('status', 'graduated', 'gpa', facts.gpa, 'predicate', result_predicate), null, student.is_demo
  );
  perform public.notify_person(
    student.profile_id, student.is_demo, 'graduated', '{}'::jsonb, '/student/graduation?view=yudisium'
  );
end;
$$;

-- For the public page. The code itself is the permission, so only the server may ask.
create function public.verify_graduation(p_code text)
returns table (full_name text, program jsonb, degree text, graduated_at timestamptz, predicate text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.full_name, sp.name, sp.degree, r.decided_at, r.predicate
  from public.graduation_registrations r
  join public.students s on s.id = r.student_id
  join public.profiles p on p.id = s.profile_id
  join public.study_programs sp on sp.id = s.study_program_id
  where r.code = p_code and r.status = 'approved';
$$;

-- Wisuda -------------------------------------------------------------------------------------------------

-- Seats taken, as totals only.
create function public.ceremony_seats()
returns table (ceremony_id uuid, taken integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.ceremony_id, count(*)::integer
  from public.ceremony_registrations r
  where public.current_role_name() is not null
  group by r.ceremony_id;
$$;

-- Internal.
create function public.notify_graduates(p_ceremony_id uuid, p_message_key text, p_params jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  select public.notify_person(
    s.profile_id, r.is_demo, p_message_key, p_params, '/student/graduation?view=ceremony'
  )
  from public.ceremony_registrations r
  join public.students s on s.id = r.student_id
  where r.ceremony_id = p_ceremony_id;
$$;

create function public.save_ceremony(
  p_ceremony_id uuid, p_starts_at timestamptz, p_ends_at timestamptz, p_location text, p_quota integer,
  p_registration_closes_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  ceremony public.ceremonies;
  place text := btrim(p_location, E' \t\r\n');
  saved_id uuid;
begin
  perform public.require_admin();
  if coalesce(place, '') = '' or length(place) > 200 then
    raise exception 'location_required';
  end if;
  if p_starts_at is null or p_ends_at is null or p_registration_closes_at is null or p_ends_at <= p_starts_at
    or p_ends_at <= now() or p_registration_closes_at > p_starts_at then
    raise exception 'invalid_dates';
  end if;
  if p_quota is null or p_quota not between 1 and 5000 then
    raise exception 'invalid_quota';
  end if;
  if p_ceremony_id is null then
    insert into public.ceremonies (starts_at, ends_at, location, quota, registration_closes_at)
    values (p_starts_at, p_ends_at, place, p_quota, p_registration_closes_at)
    returning id into saved_id;
    return saved_id;
  end if;

  select * into ceremony from public.ceremonies where id = p_ceremony_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if ceremony.ends_at <= now() then
    raise exception 'ceremony_over';
  end if;
  -- Nobody loses a seat that is already on their page.
  if p_quota < (
    select coalesce(max(r.seat_number), 0) from public.ceremony_registrations r where r.ceremony_id = p_ceremony_id
  ) then
    raise exception 'quota_too_small';
  end if;
  update public.ceremonies
  set starts_at = p_starts_at, ends_at = p_ends_at, location = place, quota = p_quota,
    registration_closes_at = p_registration_closes_at
  where id = p_ceremony_id;
  if (ceremony.starts_at, ceremony.location) is distinct from (p_starts_at, place) then
    perform public.notify_graduates(
      p_ceremony_id, 'ceremony_changed', jsonb_build_object('starts_at', p_starts_at, 'location', place)
    );
  end if;
  return p_ceremony_id;
end;
$$;

-- Also calls a ceremony off. Not once people have come to it.
create function public.delete_ceremony(p_ceremony_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ceremony public.ceremonies;
begin
  perform public.require_admin();
  select * into ceremony from public.ceremonies where id = p_ceremony_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if exists (
    select 1 from public.ceremony_registrations r where r.ceremony_id = p_ceremony_id and r.checked_in_at is not null
  ) then
    raise exception 'has_visitors';
  end if;
  if ceremony.ends_at > now() then
    perform public.notify_graduates(
      p_ceremony_id, 'ceremony_cancelled', jsonb_build_object('starts_at', ceremony.starts_at)
    );
  end if;
  delete from public.ceremonies where id = p_ceremony_id;
end;
$$;

-- For graduates. Locks the ceremony, so the last seat goes to one person. Doing it again changes the toga and the
-- guests, and keeps the seat. Returns the seat number.
create function public.register_ceremony(p_ceremony_id uuid, p_toga_size text, p_guests integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students := public.current_student();
  ceremony public.ceremonies;
  seat integer;
begin
  if student.id is null or student.status <> 'graduated' then
    raise exception 'not_graduated';
  end if;
  if coalesce(p_toga_size not in ('S', 'M', 'L', 'XL', 'XXL'), true) then
    raise exception 'toga_required';
  end if;
  if coalesce(p_guests not between 0 and 2, true) then
    raise exception 'invalid_guests';
  end if;
  select * into ceremony from public.ceremonies where id = p_ceremony_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if ceremony.registration_closes_at <= now() then
    raise exception 'registration_closed';
  end if;
  update public.ceremony_registrations r set toga_size = p_toga_size, guests = p_guests
  where r.ceremony_id = p_ceremony_id and r.student_id = student.id
  returning r.seat_number into seat;
  if found then
    return seat;
  end if;
  -- One ceremony each: not another one that is still to come, and no second one after coming to the first.
  perform pg_advisory_xact_lock(hashtextextended('ceremony:' || student.id, 0));
  if exists (
    select 1 from public.ceremony_registrations r
    join public.ceremonies c on c.id = r.ceremony_id
    where r.student_id = student.id and (c.ends_at > now() or r.checked_in_at is not null)
  ) then
    raise exception 'already_registered';
  end if;
  select min(n) into seat
  from generate_series(1, ceremony.quota) as n
  where not exists (
    select 1 from public.ceremony_registrations r where r.ceremony_id = p_ceremony_id and r.seat_number = n
  );
  if seat is null then
    raise exception 'ceremony_full';
  end if;
  insert into public.ceremony_registrations (ceremony_id, student_id, toga_size, guests, seat_number, is_demo)
  values (p_ceremony_id, student.id, p_toga_size, p_guests, seat, student.is_demo);
  return seat;
end;
$$;

create function public.cancel_ceremony_registration(p_ceremony_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students := public.current_student();
begin
  if not exists (
    select 1 from public.ceremonies c where c.id = p_ceremony_id and c.registration_closes_at > now()
  ) then
    raise exception 'registration_closed';
  end if;
  delete from public.ceremony_registrations
  where ceremony_id = p_ceremony_id and student_id = student.id and checked_in_at is null;
  if not found then
    raise exception 'not_registered';
  end if;
end;
$$;

-- Called only by the server, after it checked the signature of the QR code. Repeating it changes nothing.
create function public.record_ceremony_check_in(p_ceremony_id uuid, p_profile_id uuid)
returns table (checked_in_at timestamptz, is_new boolean, seat_number integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  ceremony public.ceremonies;
  registration public.ceremony_registrations;
begin
  select * into ceremony from public.ceremonies c where c.id = p_ceremony_id for share;
  if not found then
    raise exception 'invalid_code';
  end if;
  select r.* into registration
  from public.ceremony_registrations r
  join public.students s on s.id = r.student_id
  where r.ceremony_id = p_ceremony_id and s.profile_id = p_profile_id
  for update of r;
  if not found then
    raise exception 'not_registered';
  end if;
  if registration.checked_in_at is not null then
    return query select registration.checked_in_at, false, registration.seat_number;
    return;
  end if;
  if now() < ceremony.starts_at - interval '60 minutes' or now() >= ceremony.ends_at then
    raise exception 'check_in_closed';
  end if;
  return query
    update public.ceremony_registrations r set checked_in_at = now()
    where r.id = registration.id
    returning r.checked_in_at, true, r.seat_number;
end;
$$;

-- By hand, for someone whose phone does not work, or to undo a mistake. Logged.
create function public.set_ceremony_presence(p_registration_id uuid, p_is_present boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  registration public.ceremony_registrations;
begin
  perform public.require_admin();
  select * into registration from public.ceremony_registrations where id = p_registration_id for update;
  if not found or p_is_present is null then
    raise exception 'not_found';
  end if;
  if now() < (select c.starts_at from public.ceremonies c where c.id = registration.ceremony_id)
    - interval '60 minutes' then
    raise exception 'check_in_closed';
  end if;
  if p_is_present = (registration.checked_in_at is not null) then
    return;
  end if;
  update public.ceremony_registrations set checked_in_at = case when p_is_present then now() end
  where id = p_registration_id;
  perform public.write_audit(
    'ceremony_presence', 'ceremony_registration', p_registration_id,
    jsonb_build_object('is_present', not p_is_present), jsonb_build_object('is_present', p_is_present), null,
    registration.is_demo
  );
end;
$$;

-- Tracer study --------------------------------------------------------------------------------------------

-- Whether the signed-in graduate has answered.
create function public.has_answered_tracer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tracer_receipts r
    join public.students s on s.id = r.student_id
    where s.profile_id = public.current_profile_id()
  );
$$;

create function public.submit_tracer(p_occupation text, p_waiting text, p_relevance integer, p_preparation integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students := public.current_student();
  has_work boolean := coalesce(p_occupation in ('working', 'business'), false);
begin
  if student.id is null or student.status <> 'graduated' then
    raise exception 'not_graduated';
  end if;
  if coalesce(p_occupation not in ('working', 'business', 'studying', 'searching'), true)
    or coalesce(p_preparation not between 1 and 5, true)
    or (has_work and (
      coalesce(p_waiting not in ('before', 'within_3', 'within_6', 'later'), true)
      or coalesce(p_relevance not between 1 and 5, true)
    )) then
    raise exception 'tracer_incomplete';
  end if;
  -- The unique key also stops two requests that arrive together.
  insert into public.tracer_receipts (student_id, is_demo) values (student.id, student.is_demo)
  on conflict (student_id) do nothing;
  if not found then
    raise exception 'tracer_answered';
  end if;
  insert into public.tracer_responses (is_demo, occupation, waiting, relevance, preparation)
  values (
    student.is_demo, p_occupation, case when has_work then p_waiting end, case when has_work then p_relevance end,
    p_preparation
  );
end;
$$;

-- Totals for admins, empty below 5 answers. How many answered is always shown.
create function public.tracer_results()
returns table (
  graduates integer, responses integer, occupations jsonb, waits jsonb, relevance numeric, preparation numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  answers integer;
begin
  perform public.require_admin();
  select count(*)::integer into answers from public.tracer_responses;
  return query
    select (select count(*)::integer from public.students s where s.status = 'graduated'), answers,
      case when answers >= 5 then (
        select jsonb_object_agg(x.occupation, x.number)
        from (select r.occupation, count(*) as number from public.tracer_responses r group by r.occupation) x
      ) end,
      case when answers >= 5 then (
        select coalesce(jsonb_object_agg(x.waiting, x.number), '{}'::jsonb)
        from (
          select r.waiting, count(*) as number from public.tracer_responses r
          where r.waiting is not null group by r.waiting
        ) x
      ) end,
      case when answers >= 5 then (select round(avg(r.relevance), 1) from public.tracer_responses r) end,
      case when answers >= 5 then (select round(avg(r.preparation), 1) from public.tracer_responses r) end;
end;
$$;

-- Proofs --------------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('activity-proofs', 'activity-proofs', false, 20971520, array['application/pdf', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

alter table public.file_uploads drop constraint file_uploads_bucket_check;
alter table public.file_uploads add constraint file_uploads_bucket_check
  check (bucket in (
    'materials', 'submissions', 'leave-letters', 'theses', 'event-posters', 'internships', 'activity-proofs'
  ));

-- Now also for proofs of activities. Everything else is unchanged.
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

-- Who may call what ---------------------------------------------------------------------------------------

revoke all on function
  public.activity_kind_points(text), public.activity_points(uuid),
  public.graduation_predicate(numeric, integer, boolean), public.graduation_facts(uuid), public.can_graduate(uuid),
  public.graduation_progress(uuid), public.graduation_candidates(), public.require_collecting_student(),
  public.submit_activity(text, text, date, uuid), public.withdraw_activity(uuid),
  public.review_activity(uuid, boolean, text), public.set_clearance(uuid, text, boolean, text),
  public.save_graduation_period(timestamptz, timestamptz), public.register_graduation(), public.withdraw_graduation(),
  public.decide_graduation(uuid, boolean, text), public.verify_graduation(text), public.ceremony_seats(),
  public.notify_graduates(uuid, text, jsonb),
  public.save_ceremony(uuid, timestamptz, timestamptz, text, integer, timestamptz), public.delete_ceremony(uuid),
  public.register_ceremony(uuid, text, integer), public.cancel_ceremony_registration(uuid),
  public.record_ceremony_check_in(uuid, uuid), public.set_ceremony_presence(uuid, boolean),
  public.has_answered_tracer(), public.submit_tracer(text, text, integer, integer), public.tracer_results()
from public, anon, authenticated;

grant execute on function
  public.graduation_progress(uuid), public.graduation_candidates(),
  public.submit_activity(text, text, date, uuid), public.withdraw_activity(uuid),
  public.review_activity(uuid, boolean, text), public.set_clearance(uuid, text, boolean, text),
  public.save_graduation_period(timestamptz, timestamptz), public.register_graduation(), public.withdraw_graduation(),
  public.decide_graduation(uuid, boolean, text), public.ceremony_seats(),
  public.save_ceremony(uuid, timestamptz, timestamptz, text, integer, timestamptz), public.delete_ceremony(uuid),
  public.register_ceremony(uuid, text, integer), public.cancel_ceremony_registration(uuid),
  public.set_ceremony_presence(uuid, boolean), public.has_answered_tracer(),
  public.submit_tracer(text, text, integer, integer), public.tracer_results()
to authenticated, service_role;

grant execute on function
  public.activity_kind_points(text), public.activity_points(uuid),
  public.graduation_predicate(numeric, integer, boolean), public.verify_graduation(text),
  public.record_ceremony_check_in(uuid, uuid)
to service_role;
