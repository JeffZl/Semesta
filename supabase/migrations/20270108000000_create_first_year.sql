-- For first-year students: the PKKMB with its groups, check-in, and certificate, campus information, and a checklist
-- that is worked out from the real data. In English a PKKMB is an orientation, and a gugus is a group.

create table public.orientation_days (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  -- The students of this year.
  entry_year integer not null,
  title text not null check (length(title) between 1 and 200),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  location text not null check (length(location) between 1 and 200),
  bring text not null default '' check (length(bring) <= 1000),
  wear text not null default '' check (length(wear) <= 1000),
  check (ends_at > starts_at)
);
create index on public.orientation_days (entry_year);

create table public.orientation_groups (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  entry_year integer not null,
  number integer not null check (number > 0),
  -- An older student, the kakak pendamping.
  mentor_id uuid references public.students (id) on delete set null,
  unique (entry_year, number),
  unique (entry_year, mentor_id)
);
create index on public.orientation_groups (mentor_id);

create table public.orientation_members (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  group_id uuid not null references public.orientation_groups (id) on delete cascade,
  student_id uuid not null unique references public.students (id) on delete cascade
);
create index on public.orientation_members (group_id);

create table public.orientation_attendance (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  day_id uuid not null references public.orientation_days (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  checked_in_at timestamptz not null default now(),
  unique (day_id, student_id)
);
create index on public.orientation_attendance (student_id);

-- Made with the last check-in, and taken back when an admin corrects one.
create table public.orientation_certificates (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  student_id uuid not null unique references public.students (id) on delete cascade,
  code text not null unique check (code ~ '^[2-9A-HJ-NP-Z]{12}$')
);

-- When a first-year student first opened their KTM.
create table public.card_openings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  student_id uuid not null unique references public.students (id) on delete cascade
);

-- Where to go for what, and common questions. Written by admins, so not translated.
create table public.campus_notes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  kind text not null check (kind in ('place', 'question')),
  position integer not null,
  title text not null check (length(title) between 1 and 200),
  body text not null check (length(body) between 1 and 2000)
);

-- Who is a first-year student ------------------------------------------------------------------------

-- The first calendar year of the running academic year. A semester antara still belongs to the genap before it.
create function public.newest_entry_year()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select left(se.academic_year, 4)::integer from public.standing_semester() se;
$$;

create function public.is_first_year(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.students s
    where s.id = p_student_id and s.entry_year = public.newest_entry_year()
      and s.status not in ('graduated', 'withdrawn')
  );
$$;

create function public.can_see_orientation()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_role_name() = 'admin', false) or exists (
    select 1 from public.students s
    where s.profile_id = public.current_profile_id() and public.is_first_year(s.id)
  );
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'orientation_days', 'orientation_groups', 'orientation_members', 'orientation_attendance',
    'orientation_certificates', 'card_openings', 'campus_notes'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format(
      'create trigger guard_demo_rows before insert or update or delete on public.%I
         for each row execute function public.guard_demo_rows()', t);
  end loop;
  -- Nobody writes these directly. The card openings are only read through first_steps.
  foreach t in array array[
    'orientation_days', 'orientation_groups', 'orientation_members', 'orientation_attendance',
    'orientation_certificates', 'campus_notes'
  ] loop
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  foreach t in array array['orientation_days', 'campus_notes'] loop
    execute format(
      'create policy "First-year students, admin" on public.%I for select to authenticated
         using ((select public.can_see_orientation()))', t);
  end loop;
  foreach t in array array['orientation_groups', 'orientation_members'] loop
    execute format(
      'create policy "Admin" on public.%I for select to authenticated
         using ((select public.current_role_name()) = ''admin'')', t);
  end loop;
end;
$$;

create policy "Own, admin" on public.orientation_attendance for select to authenticated
  using (
    (select public.current_role_name()) = 'admin'
    or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
  );
-- The dosen wali too, because it counts in the activity points.
create policy "Own, advisor, admin" on public.orientation_certificates for select to authenticated
  using (
    (select public.current_role_name()) = 'admin'
    or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
    or public.advises(student_id)
  );

-- The checklist --------------------------------------------------------------------------------------

-- Every first-year student for an admin, and only the own row for a student. Nobody else gets anything. The fee and
-- the KRS are those of the first semester.
create function public.first_steps()
returns table (
  student_id uuid, full_name text, nim text, program jsonb, group_number integer, has_paid boolean, krs_status text,
  has_met_advisor boolean, has_card boolean, days integer, attended integer, code text
)
language sql
stable
security definer
set search_path = ''
as $$
  with people as (
    select s.*
    from public.students s
    where s.entry_year = public.newest_entry_year() and s.status not in ('graduated', 'withdrawn')
      and (public.current_role_name() = 'admin' or s.profile_id = public.current_profile_id())
  ),
  first_semester as (
    select se.id from public.semesters se
    where left(se.academic_year, 4)::integer = public.newest_entry_year() and se.term = 'ganjil'
    order by se.starts_on
    limit 1
  ),
  steps as (
    select p.id,
      -- An approved KRS sets Aktif, and older semesters keep only that.
      case
        when exists (
          select 1 from public.student_semesters ss
          where ss.student_id = p.id and ss.semester_id = (select f.id from first_semester f) and ss.status = 'active'
        ) then 'approved'
        else (
          select k.status::text from public.krs k
          where k.student_id = p.id and k.semester_id = (select f.id from first_semester f)
        )
      end as krs_status
    from people p
  )
  select p.id, pr.full_name, p.nim, sp.name,
    (
      select g.number from public.orientation_members m
      join public.orientation_groups g on g.id = m.group_id
      where m.student_id = p.id
    ),
    -- Nobody has an approved KRS without paying first.
    coalesce(st.krs_status = 'approved', false) or exists (
      select 1 from public.bills b
      where b.student_id = p.id and b.semester_id = (select f.id from first_semester f) and b.kind = 'registration'
        and (
          b.paid_at is not null
          or exists (select 1 from public.bill_installments i where i.bill_id = b.id and i.paid_at is not null)
        )
    ),
    st.krs_status,
    -- A consultation that was not cancelled, or a message from the student.
    exists (
      select 1 from public.consultation_slots c
      where c.student_id = p.id and c.lecturer_id = p.advisor_id and c.cancelled_at is null
    ) or exists (
      select 1 from public.messages m
      join public.conversations co on co.id = m.conversation_id
      join public.lecturers l on l.id = p.advisor_id
      where m.sender_id = p.profile_id and l.profile_id in (co.first_id, co.second_id)
    ),
    exists (select 1 from public.card_openings o where o.student_id = p.id),
    (select count(*)::integer from public.orientation_days d where d.entry_year = p.entry_year),
    (
      select count(*)::integer from public.orientation_attendance a
      join public.orientation_days d on d.id = a.day_id
      where a.student_id = p.id and d.entry_year = p.entry_year
    ),
    (select c.code from public.orientation_certificates c where c.student_id = p.id)
  from people p
  join steps st on st.id = p.id
  join public.profiles pr on pr.id = p.profile_id
  join public.study_programs sp on sp.id = p.study_program_id
  order by p.nim;
$$;

-- The own group with the names in it, for a first-year student.
create function public.my_orientation_group()
returns table (number integer, mentor_name text, mentor_program jsonb, members jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select g.number, mp.full_name, msp.name,
    (
      select jsonb_agg(jsonb_build_object('name', p.full_name, 'program', sp.name) order by p.full_name)
      from public.orientation_members m
      join public.students s on s.id = m.student_id
      join public.profiles p on p.id = s.profile_id
      join public.study_programs sp on sp.id = s.study_program_id
      where m.group_id = g.id
    )
  from public.students me
  join public.orientation_members own on own.student_id = me.id
  join public.orientation_groups g on g.id = own.group_id
  left join public.students ms on ms.id = g.mentor_id
  left join public.profiles mp on mp.id = ms.profile_id
  left join public.study_programs msp on msp.id = ms.study_program_id
  where me.profile_id = public.current_profile_id() and public.is_first_year(me.id);
$$;

-- Called when the KTM loads its code. Only the first time counts.
create function public.record_card_opening()
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.card_openings (student_id, is_demo)
  select s.id, s.is_demo from public.students s
  where s.profile_id = public.current_profile_id() and public.is_first_year(s.id)
  on conflict (student_id) do nothing;
$$;

-- The PKKMB ------------------------------------------------------------------------------------------

create function public.notify_first_years(p_message_key text, p_params jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  select public.notify_person(s.profile_id, s.is_demo, p_message_key, p_params, '/student/first-year?view=orientation')
  from public.students s
  where s.entry_year = public.newest_entry_year() and s.status not in ('graduated', 'withdrawn');
$$;

-- Gives the certificate to someone who came every day, and takes it back from someone who did not.
create function public.refresh_orientation_certificate(p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students;
begin
  select * into student from public.students where id = p_student_id;
  if exists (select 1 from public.orientation_days d where d.entry_year = student.entry_year)
    and not exists (
      select 1 from public.orientation_days d
      where d.entry_year = student.entry_year and not exists (
        select 1 from public.orientation_attendance a where a.day_id = d.id and a.student_id = student.id
      )
    ) then
    insert into public.orientation_certificates (student_id, code, is_demo)
    values (student.id, public.new_certificate_code(), student.is_demo)
    on conflict (student_id) do nothing;
    if found then
      perform public.notify_person(
        student.profile_id, student.is_demo, 'orientation_certificate', '{}'::jsonb,
        '/student/first-year?view=orientation'
      );
    end if;
  else
    delete from public.orientation_certificates where student_id = student.id;
  end if;
end;
$$;

create function public.save_orientation_day(
  p_day_id uuid, p_title text, p_starts_at timestamptz, p_ends_at timestamptz, p_location text, p_bring text,
  p_wear text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  day public.orientation_days;
  the_title text := btrim(p_title, E' \t\r\n');
  place text := btrim(p_location, E' \t\r\n');
  to_bring text := coalesce(btrim(p_bring, E' \t\r\n'), '');
  to_wear text := coalesce(btrim(p_wear, E' \t\r\n'), '');
  the_year integer := public.newest_entry_year();
  saved_id uuid;
begin
  perform public.require_admin();
  if the_year is null then
    raise exception 'no_semester';
  end if;
  if coalesce(the_title, '') = '' or length(the_title) > 200 then
    raise exception 'title_required';
  end if;
  if coalesce(place, '') = '' or length(place) > 200 then
    raise exception 'location_required';
  end if;
  if length(to_bring) > 1000 or length(to_wear) > 1000 then
    raise exception 'too_long';
  end if;
  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at or p_ends_at <= now() then
    raise exception 'invalid_dates';
  end if;
  -- Nobody can check in while the days change.
  perform pg_advisory_xact_lock(hashtextextended('orientation', 0));
  if p_day_id is null then
    -- Someone who already has the certificate would have missed this day.
    if exists (
      select 1 from public.orientation_certificates c
      join public.students s on s.id = c.student_id
      where s.entry_year = the_year
    ) then
      raise exception 'certificates_issued';
    end if;
    insert into public.orientation_days (entry_year, title, starts_at, ends_at, location, bring, wear)
    values (the_year, the_title, p_starts_at, p_ends_at, place, to_bring, to_wear)
    returning id into saved_id;
    return saved_id;
  end if;

  select * into day from public.orientation_days d where d.id = p_day_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if day.ends_at <= now() then
    raise exception 'day_over';
  end if;
  update public.orientation_days
  set title = the_title, starts_at = p_starts_at, ends_at = p_ends_at, location = place, bring = to_bring,
    wear = to_wear
  where id = p_day_id;
  if (day.starts_at, day.location) is distinct from (p_starts_at, place) then
    perform public.notify_first_years(
      'orientation_changed', jsonb_build_object('title', the_title, 'starts_at', p_starts_at, 'location', place)
    );
  end if;
  return p_day_id;
end;
$$;

create function public.delete_orientation_day(p_day_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  day public.orientation_days;
begin
  perform public.require_admin();
  perform pg_advisory_xact_lock(hashtextextended('orientation', 0));
  select * into day from public.orientation_days d where d.id = p_day_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if exists (select 1 from public.orientation_attendance a where a.day_id = p_day_id) then
    raise exception 'has_visitors';
  end if;
  delete from public.orientation_days where id = p_day_id;
  -- Without this day, some people may have come every day.
  perform public.refresh_orientation_certificate(people.student_id)
  from (
    select distinct a.student_id from public.orientation_attendance a
    join public.orientation_days d on d.id = a.day_id
    where d.entry_year = day.entry_year
  ) as people;
end;
$$;

create function public.record_orientation_check_in(p_day_id uuid, p_profile_id uuid)
returns table (checked_in_at timestamptz, is_new boolean, has_certificate boolean)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  day public.orientation_days;
  student public.students;
  arrived timestamptz;
  is_first boolean := false;
begin
  perform pg_advisory_xact_lock_shared(hashtextextended('orientation', 0));
  select * into day from public.orientation_days d where d.id = p_day_id;
  if not found then
    raise exception 'invalid_code';
  end if;
  -- One at a time for each student, so a code that is sent twice counts once.
  select * into student from public.students s where s.profile_id = p_profile_id for update;
  if not found or student.entry_year <> day.entry_year or not public.is_first_year(student.id) then
    raise exception 'first_years_only';
  end if;
  select a.checked_in_at into arrived from public.orientation_attendance a
  where a.day_id = p_day_id and a.student_id = student.id;
  if not found then
    if now() < day.starts_at - interval '60 minutes' or now() >= day.ends_at then
      raise exception 'check_in_closed';
    end if;
    insert into public.orientation_attendance (day_id, student_id, is_demo)
    values (p_day_id, student.id, student.is_demo)
    returning orientation_attendance.checked_in_at into arrived;
    is_first := true;
    perform public.refresh_orientation_certificate(student.id);
  end if;
  return query select arrived, is_first,
    exists (select 1 from public.orientation_certificates c where c.student_id = student.id);
end;
$$;

create function public.set_orientation_presence(p_day_id uuid, p_student_id uuid, p_is_present boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  day public.orientation_days;
  student public.students;
begin
  perform public.require_admin();
  perform pg_advisory_xact_lock_shared(hashtextextended('orientation', 0));
  select * into day from public.orientation_days d where d.id = p_day_id;
  if not found or p_is_present is null then
    raise exception 'not_found';
  end if;
  select * into student from public.students s where s.id = p_student_id for update;
  if not found or student.entry_year <> day.entry_year then
    raise exception 'first_years_only';
  end if;
  if now() < day.starts_at - interval '60 minutes' then
    raise exception 'check_in_closed';
  end if;
  if p_is_present = exists (
    select 1 from public.orientation_attendance a where a.day_id = p_day_id and a.student_id = p_student_id
  ) then
    return;
  end if;
  if p_is_present then
    insert into public.orientation_attendance (day_id, student_id, is_demo)
    values (p_day_id, p_student_id, student.is_demo);
  else
    delete from public.orientation_attendance where day_id = p_day_id and student_id = p_student_id;
  end if;
  perform public.refresh_orientation_certificate(p_student_id);
  perform public.write_audit(
    'orientation_presence', 'orientation_day', p_day_id,
    jsonb_build_object('student_id', p_student_id, 'is_present', not p_is_present),
    jsonb_build_object('student_id', p_student_id, 'is_present', p_is_present), null, day.is_demo
  );
end;
$$;

-- The groups -----------------------------------------------------------------------------------------

-- A new group when there is no ID. The mentor is an older student, with one group each.
create function public.save_orientation_group(p_group_id uuid, p_mentor_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_year integer := public.newest_entry_year();
  mentor public.students;
  the_group public.orientation_groups;
begin
  perform public.require_admin();
  if the_year is null then
    raise exception 'no_semester';
  end if;
  select * into mentor from public.students s where s.id = p_mentor_id;
  if not found then
    raise exception 'mentor_required';
  end if;
  if mentor.entry_year >= the_year or mentor.status <> 'active' then
    raise exception 'mentor_not_allowed';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('orientation_groups', 0));
  if exists (
    select 1 from public.orientation_groups g
    where g.entry_year = the_year and g.mentor_id = p_mentor_id and g.id is distinct from p_group_id
  ) then
    raise exception 'mentor_taken';
  end if;
  if p_group_id is null then
    insert into public.orientation_groups (entry_year, number, mentor_id)
    values (
      the_year,
      (select coalesce(max(g.number), 0) + 1 from public.orientation_groups g where g.entry_year = the_year),
      p_mentor_id
    )
    returning * into the_group;
  else
    select * into the_group from public.orientation_groups g where g.id = p_group_id for update;
    if not found then
      raise exception 'not_found';
    end if;
    if the_group.mentor_id = p_mentor_id then
      return the_group.id;
    end if;
    update public.orientation_groups set mentor_id = p_mentor_id where id = p_group_id;
  end if;
  perform public.notify_person(
    mentor.profile_id, mentor.is_demo, 'orientation_mentor',
    jsonb_build_object('number', the_group.number, 'year', the_year), '/student/notifications'
  );
  return the_group.id;
end;
$$;

create function public.delete_orientation_group(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  perform pg_advisory_xact_lock(hashtextextended('orientation_groups', 0));
  if exists (select 1 from public.orientation_members m where m.group_id = p_group_id) then
    raise exception 'group_not_empty';
  end if;
  delete from public.orientation_groups where id = p_group_id;
  if not found then
    raise exception 'not_found';
  end if;
end;
$$;

-- Puts one student in a group, or moves them to another one.
create function public.place_first_year(p_student_id uuid, p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_group public.orientation_groups;
  student public.students;
begin
  perform public.require_admin();
  perform pg_advisory_xact_lock(hashtextextended('orientation_groups', 0));
  select * into the_group from public.orientation_groups g where g.id = p_group_id;
  if not found then
    raise exception 'group_required';
  end if;
  select * into student from public.students s where s.id = p_student_id;
  if not found or student.entry_year <> the_group.entry_year or not public.is_first_year(p_student_id) then
    raise exception 'first_years_only';
  end if;
  if exists (
    select 1 from public.orientation_members m where m.student_id = p_student_id and m.group_id = p_group_id
  ) then
    return;
  end if;
  insert into public.orientation_members as m (group_id, student_id, is_demo)
  values (p_group_id, p_student_id, student.is_demo)
  on conflict (student_id) do update set group_id = excluded.group_id;
  perform public.notify_person(
    student.profile_id, student.is_demo, 'orientation_group', jsonb_build_object('number', the_group.number),
    '/student/first-year?view=orientation'
  );
end;
$$;

-- Places everyone who has no group yet, each time in the smallest one. Says how many it were.
create function public.fill_orientation_groups()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_year integer := public.newest_entry_year();
  student record;
  chosen uuid;
  placed integer := 0;
begin
  perform public.require_admin();
  perform pg_advisory_xact_lock(hashtextextended('orientation_groups', 0));
  if not exists (select 1 from public.orientation_groups g where g.entry_year = the_year) then
    raise exception 'no_groups';
  end if;
  for student in
    select s.id from public.students s
    where s.entry_year = the_year and s.status not in ('graduated', 'withdrawn')
      and not exists (select 1 from public.orientation_members m where m.student_id = s.id)
    order by s.nim
  loop
    select g.id into chosen
    from public.orientation_groups g
    left join public.orientation_members m on m.group_id = g.id
    where g.entry_year = the_year
    group by g.id, g.number
    order by count(m.id), g.number
    limit 1;
    perform public.place_first_year(student.id, chosen);
    placed := placed + 1;
  end loop;
  return placed;
end;
$$;

-- Campus information ---------------------------------------------------------------------------------

create function public.save_campus_note(p_note_id uuid, p_kind text, p_title text, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_title text := btrim(p_title, E' \t\r\n');
  the_body text := btrim(p_body, E' \t\r\n');
  saved_id uuid;
begin
  perform public.require_admin();
  if p_kind is null or p_kind not in ('place', 'question') then
    raise exception 'not_allowed';
  end if;
  if coalesce(the_title, '') = '' or length(the_title) > 200 then
    raise exception 'title_required';
  end if;
  if coalesce(the_body, '') = '' or length(the_body) > 2000 then
    raise exception 'body_required';
  end if;
  if p_note_id is null then
    insert into public.campus_notes (kind, position, title, body)
    values (
      p_kind, (select coalesce(max(n.position), 0) + 1 from public.campus_notes n where n.kind = p_kind), the_title,
      the_body
    )
    returning id into saved_id;
    return saved_id;
  end if;
  update public.campus_notes set title = the_title, body = the_body where id = p_note_id returning id into saved_id;
  if saved_id is null then
    raise exception 'not_found';
  end if;
  return saved_id;
end;
$$;

create function public.delete_campus_note(p_note_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  delete from public.campus_notes where id = p_note_id;
  if not found then
    raise exception 'not_found';
  end if;
end;
$$;

-- For the public page, and the activity points -------------------------------------------------------

create function public.verify_orientation(p_code text)
returns table (full_name text, program jsonb, degree text, entry_year integer, issued_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.full_name, sp.name, sp.degree, s.entry_year, c.created_at
  from public.orientation_certificates c
  join public.students s on s.id = c.student_id
  join public.profiles p on p.id = s.profile_id
  join public.study_programs sp on sp.id = s.study_program_id
  where c.code = p_code;
$$;

-- As before, and 15 for a PKKMB certificate.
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
    )
  )::integer;
$$;

-- Who may call what ----------------------------------------------------------------------------------

revoke all on function
  public.newest_entry_year(), public.is_first_year(uuid), public.can_see_orientation(), public.first_steps(),
  public.my_orientation_group(), public.record_card_opening(), public.notify_first_years(text, jsonb),
  public.refresh_orientation_certificate(uuid),
  public.save_orientation_day(uuid, text, timestamptz, timestamptz, text, text, text),
  public.delete_orientation_day(uuid), public.record_orientation_check_in(uuid, uuid),
  public.set_orientation_presence(uuid, uuid, boolean), public.save_orientation_group(uuid, uuid),
  public.delete_orientation_group(uuid), public.place_first_year(uuid, uuid), public.fill_orientation_groups(),
  public.save_campus_note(uuid, text, text, text), public.delete_campus_note(uuid), public.verify_orientation(text)
from public, anon, authenticated;

grant execute on function
  public.can_see_orientation(), public.first_steps(), public.my_orientation_group(), public.record_card_opening(),
  public.save_orientation_day(uuid, text, timestamptz, timestamptz, text, text, text),
  public.delete_orientation_day(uuid), public.set_orientation_presence(uuid, uuid, boolean),
  public.save_orientation_group(uuid, uuid), public.delete_orientation_group(uuid),
  public.place_first_year(uuid, uuid), public.fill_orientation_groups(),
  public.save_campus_note(uuid, text, text, text), public.delete_campus_note(uuid)
to authenticated, service_role;

grant execute on function public.record_orientation_check_in(uuid, uuid), public.verify_orientation(text)
to service_role;
