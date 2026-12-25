-- Berita Acara Perkuliahan: what was taught in each lecture. And two more letters, which introduce a student to a
-- place for an internship or for research.

-- Class journal --------------------------------------------------------------------------------------

create table public.session_journals (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  session_id uuid not null unique references public.class_sessions (id) on delete cascade,
  taught text not null check (btrim(taught) <> '' and length(taught) <= 2000),
  -- What got in the way, or what still has to be done. Often empty.
  note text check (btrim(note) <> '' and length(note) <= 1000),
  updated_at timestamptz not null default now()
);

alter table public.session_journals enable row level security;
revoke all on public.session_journals from anon, authenticated;
grant all on public.session_journals to service_role;
create trigger guard_demo_rows before insert or update or delete on public.session_journals
  for each row execute function public.guard_demo_rows();

-- Students and parents never see it, and nobody writes it directly.
grant select on public.session_journals to authenticated;
create policy "Lecturer of the class, admin" on public.session_journals for select to authenticated
  using ((select public.current_role_name()) = 'admin' or public.teaches_session(session_id));

-- The lecturer of the class, for a lecture that has started, until the final grades are published.
create function public.save_journal(p_session_id uuid, p_taught text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_session public.class_sessions;
  the_class public.classes;
  clean text := nullif(btrim(p_taught, E' \t\r\n'), '');
  clean_note text := nullif(btrim(p_note, E' \t\r\n'), '');
begin
  select * into the_session from public.class_sessions where id = p_session_id for key share;
  if not found or not public.teaches(the_session.class_id) or the_session.type <> 'lecture'
    or the_session.status = 'cancelled' then
    raise exception 'not_allowed';
  end if;
  select * into the_class from public.classes where id = the_session.class_id for key share;
  if the_class.grades_published_at is not null then
    raise exception 'journal_final';
  end if;
  if the_session.starts_at > now() then
    raise exception 'journal_too_early';
  end if;
  if clean is null then
    raise exception 'body_required';
  end if;
  if length(clean) > 2000 or length(clean_note) > 1000 then
    raise exception 'too_long';
  end if;
  insert into public.session_journals (session_id, taught, note, is_demo)
  values (the_session.id, clean, clean_note, the_class.is_demo)
  on conflict (session_id) do update
  set taught = excluded.taught, note = excluded.note, updated_at = now();
end;
$$;

revoke all on function public.save_journal(uuid, text, text) from public, anon, authenticated;
grant execute on function public.save_journal(uuid, text, text) to authenticated, service_role;

-- Letters --------------------------------------------------------------------------------------------

alter table public.service_requests
  add column recipient text check (btrim(recipient) <> '' and length(recipient) <= 200),
  add column recipient_city text check (btrim(recipient_city) <> '' and length(recipient_city) <= 200);

-- The old checks only knew one kind of letter. They get new names here, whatever they were called.
do $$
declare
  old_check record;
begin
  for old_check in
    select conname from pg_constraint
    where conrelid = 'public.service_requests'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%active_letter%'
  loop
    execute format('alter table public.service_requests drop constraint %I', old_check.conname);
  end loop;
end;
$$;
alter table public.service_requests
  add constraint service_requests_kind check (
    kind in ('active_letter', 'internship_letter', 'research_letter', 'study_leave')
  ),
  add constraint service_requests_code check (code is null or (kind <> 'study_leave' and status = 'approved')),
  -- A letter that introduces someone is addressed to a place.
  add constraint service_requests_recipient check (
    (recipient is not null) = (kind in ('internship_letter', 'research_letter'))
    and (recipient_city is not null) = (kind in ('internship_letter', 'research_letter'))
  );

-- Every letter is only for someone who is active this semester.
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
      where ss.student_id = p_student_id and ss.semester_id = active_id and ss.status = 'active'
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
    where k.student_id = p_student_id and k.semester_id = active_id
      and k.status in ('submitted', 'approved')
  ) then
    return 'has_krs';
  end if;
  return null;
end;
$$;

create or replace function public.my_request_options()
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
  cross join (values ('active_letter'), ('internship_letter'), ('research_letter'), ('study_leave')) as k (kind)
  where s.profile_id = public.current_profile_id();
$$;

-- These get more columns or arguments, which needs a new function.
drop function public.request_service(text, text);
drop function public.request_list();
drop function public.verify_letter(text);

create function public.request_service(
  p_kind text, p_reason text, p_recipient text default null, p_recipient_city text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students := public.current_student();
  clean text := btrim(p_reason, E' \t\r\n');
  recipient text := nullif(btrim(p_recipient, E' \t\r\n'), '');
  city text := nullif(btrim(p_recipient_city, E' \t\r\n'), '');
  is_introduction boolean := coalesce(p_kind in ('internship_letter', 'research_letter'), false);
  block text;
  new_id uuid;
begin
  if student.id is null or p_kind is null
    or p_kind not in ('active_letter', 'internship_letter', 'research_letter', 'study_leave') then
    raise exception 'not_allowed';
  end if;
  if coalesce(clean, '') = '' then
    raise exception 'reason_required';
  end if;
  if is_introduction and (recipient is null or city is null) then
    raise exception 'recipient_required';
  end if;
  if length(clean) > 1000 or (is_introduction and (length(recipient) > 200 or length(city) > 200)) then
    raise exception 'too_long';
  end if;
  block := public.request_block(student.id, p_kind);
  if block is not null then
    raise exception '%', block;
  end if;

  insert into public.service_requests (
    student_id, semester_id, kind, reason, recipient, recipient_city, status, is_demo
  )
  select student.id, se.id, p_kind, clean, case when is_introduction then recipient end,
    case when is_introduction then city end,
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

create or replace function public.review_request(p_request_id uuid, p_is_approved boolean, p_note text)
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
    code = case when kind <> 'study_leave' then public.new_certificate_code() end
  where id = p_request_id;
  if request.kind <> 'study_leave' then
    perform public.notify_person(
      student.profile_id, request.is_demo, 'letter_ready', jsonb_build_object('kind', request.kind),
      '/student/services'
    );
  end if;
end;
$$;

create function public.request_list()
returns table (
  request_id uuid, student_id uuid, student_name text, nim text, program jsonb, kind text, reason text, status text,
  sent_at timestamptz, advisor_note text, note text, decided_at timestamptz, code text, academic_year text,
  term public.semester_term, recipient text, recipient_city text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.student_id, p.full_name, s.nim, sp.name, r.kind, r.reason, r.status, r.created_at, r.advisor_note,
    r.note, r.decided_at,
    -- Only for the student and admins, who can open the letter.
    r.code, se.academic_year, se.term, r.recipient, r.recipient_city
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

create function public.verify_letter(p_code text)
returns table (
  full_name text, program jsonb, academic_year text, term public.semester_term, issued_at timestamptz, kind text,
  recipient text
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.full_name, sp.name, se.academic_year, se.term, r.decided_at, r.kind, r.recipient
  from public.service_requests r
  join public.students s on s.id = r.student_id
  join public.profiles p on p.id = s.profile_id
  join public.study_programs sp on sp.id = s.study_program_id
  join public.semesters se on se.id = r.semester_id
  where r.code = p_code;
$$;

revoke all on function
  public.request_service(text, text, text, text), public.request_list(), public.verify_letter(text)
from public, anon, authenticated;
grant execute on function public.request_service(text, text, text, text), public.request_list()
to authenticated, service_role;
grant execute on function public.verify_letter(text) to service_role;
