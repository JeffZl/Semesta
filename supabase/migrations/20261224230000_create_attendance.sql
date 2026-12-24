-- QR attendance, corrections with a log, and leave requests.

create type public.attendance_status as enum ('present', 'late', 'excused', 'absent');
-- "closing" is an absence written when the lecturer closed attendance.
create type public.attendance_method as enum ('qr', 'manual', 'leave', 'closing');
create type public.leave_status as enum ('pending', 'approved', 'rejected');

-- What hangs under a session goes when the session goes. A class with students cannot be deleted at all.
create table public.attendance_windows (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  session_id uuid not null unique references public.class_sessions (id) on delete cascade,
  opened_at timestamptz not null default now(),
  late_after timestamptz not null,
  closed_at timestamptz,
  check (closed_at >= opened_at)
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  session_id uuid not null references public.class_sessions (id) on delete cascade,
  student_id uuid not null references public.students (id),
  status public.attendance_status not null,
  checked_in_at timestamptz,
  method public.attendance_method not null,
  unique (session_id, student_id),
  check (method <> 'qr' or checked_in_at is not null)
);
create index on public.attendance (student_id);

create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  session_id uuid not null references public.class_sessions (id) on delete cascade,
  student_id uuid not null references public.students (id),
  reason text not null check (btrim(reason) <> '' and length(reason) <= 1000),
  file_path text not null,
  status public.leave_status not null default 'pending',
  reviewed_by uuid references public.lecturers (id),
  reviewed_at timestamptz,
  note text check (length(note) <= 1000)
);
-- After a rejection the student may ask again.
create unique index leave_requests_one_open on public.leave_requests (session_id, student_id) where status <> 'rejected';
create index on public.leave_requests (student_id);
create index on public.leave_requests (reviewed_by);

-- Who changed what, and why. No foreign key to the row itself, so the log survives it.
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  actor_id uuid not null references public.profiles (id),
  action text not null,
  entity text not null,
  entity_id uuid not null,
  before jsonb,
  after jsonb,
  reason text
);
create index on public.audit_logs (actor_id);
create index on public.audit_logs (entity, entity_id);

-- Who may read --------------------------------------------------------------------------------------

create function public.teaches_session(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.class_sessions s where s.id = p_session_id and public.teaches(s.class_id));
$$;

create function public.attends_session(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.class_sessions s where s.id = p_session_id and public.is_enrolled(s.class_id));
$$;

do $$
declare
  t text;
begin
  foreach t in array array['attendance_windows', 'attendance', 'leave_requests', 'audit_logs'] loop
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

create policy "People in the class, admin" on public.attendance_windows for select to authenticated
  using (
    (select public.current_role_name()) = 'admin'
    or public.teaches_session(session_id) or public.attends_session(session_id)
  );

create policy "Own, lecturer of the class, admin" on public.attendance for select to authenticated
  using (
    (select public.current_role_name()) = 'admin'
    or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
    or public.teaches_session(session_id)
  );

create policy "Own, lecturer of the class, admin" on public.leave_requests for select to authenticated
  using (
    (select public.current_role_name()) = 'admin'
    or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
    or public.teaches_session(session_id)
  );

create policy "Admins read" on public.audit_logs for select to authenticated
  using ((select public.current_role_name()) = 'admin');

-- Taking attendance ----------------------------------------------------------------------------------

-- Locks a session that the caller teaches, which also waits for check-ins being written. Internal.
create function public.lock_own_session(p_session_id uuid)
returns public.class_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  session public.class_sessions;
begin
  select * into session from public.class_sessions where id = p_session_id for update;
  if not found or not public.teaches(session.class_id) then
    raise exception 'not_allowed';
  end if;
  if session.status = 'cancelled' then
    raise exception 'session_cancelled';
  end if;
  return session;
end;
$$;

-- From 15 minutes before the start until the end. Opening again after closing by mistake takes back
-- the absences that closing wrote, and keeps everything else.
create function public.open_attendance(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  session public.class_sessions := public.lock_own_session(p_session_id);
begin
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

-- Everyone without a status becomes absent. Also works for a lecturer who forgot to open attendance
-- and filled in the list by hand.
create function public.close_attendance(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  session public.class_sessions := public.lock_own_session(p_session_id);
begin
  if now() < session.starts_at then
    raise exception 'too_early';
  end if;
  insert into public.attendance_windows (session_id, opened_at, late_after, closed_at, is_demo)
  values (p_session_id, now(), now(), now(), session.is_demo)
  on conflict (session_id) do update
    set closed_at = coalesce(public.attendance_windows.closed_at, now());

  insert into public.attendance (session_id, student_id, status, method, is_demo)
  select p_session_id, e.student_id, 'absent', 'closing', session.is_demo or e.is_demo
  from public.enrollments e
  where e.class_id = session.class_id
  on conflict (session_id, student_id) do nothing;
end;
$$;

-- For the server only, after it has verified the signed code. Repeating it changes nothing.
create function public.record_check_in(p_session_id uuid, p_profile_id uuid)
returns table (status public.attendance_status, checked_in_at timestamptz, is_new boolean)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  session public.class_sessions;
  attendance_window public.attendance_windows;
  the_student_id uuid;
  demo boolean;
begin
  select * into session from public.class_sessions s where s.id = p_session_id for share;
  if not found then
    raise exception 'invalid_code';
  end if;
  select st.id, session.is_demo or e.is_demo or p.is_demo_account into the_student_id, demo
  from public.students st
  join public.enrollments e on e.student_id = st.id
  join public.profiles p on p.id = st.profile_id
  where st.profile_id = p_profile_id and e.class_id = session.class_id;
  if the_student_id is null then
    raise exception 'not_enrolled';
  end if;

  select * into attendance_window from public.attendance_windows w where w.session_id = p_session_id for share;
  if not found then
    raise exception 'not_open';
  end if;
  if attendance_window.closed_at is not null or session.status = 'cancelled' or now() >= session.ends_at then
    raise exception 'closed';
  end if;

  return query
    insert into public.attendance as a (session_id, student_id, status, checked_in_at, method, is_demo)
    values (
      p_session_id, the_student_id,
      case when now() > attendance_window.late_after then 'late'::public.attendance_status else 'present' end,
      now(), 'qr', demo
    )
    -- Someone with approved leave who comes anyway was there. Nothing else is ever overwritten.
    on conflict (session_id, student_id) do update
      set status = excluded.status, checked_in_at = excluded.checked_in_at, method = excluded.method
      where a.method = 'leave'
    returning a.status, a.checked_in_at, true;
  if not found then
    return query
      select a.status, a.checked_in_at, false
      from public.attendance a
      where a.session_id = p_session_id and a.student_id = the_student_id;
  end if;
end;
$$;

create function public.write_audit(
  p_action text, p_entity text, p_entity_id uuid, p_before jsonb, p_after jsonb, p_reason text, p_is_demo boolean
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_logs (actor_id, action, entity, entity_id, before, after, reason, is_demo)
  values (
    public.current_profile_id(), p_action, p_entity, p_entity_id, p_before, p_after, nullif(btrim(p_reason), ''),
    p_is_demo
  );
$$;

-- By the lecturer of the class until grades are published, or by an admin with a reason. Always logged.
create function public.correct_attendance(
  p_session_id uuid, p_student_id uuid, p_status public.attendance_status, p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  session public.class_sessions;
  old public.attendance;
  saved_id uuid;
  is_admin boolean := coalesce(public.current_role_name() = 'admin', false);
begin
  select * into session from public.class_sessions where id = p_session_id for update;
  if not found or p_status is null or not (is_admin or public.teaches(session.class_id)) or not exists (
    select 1 from public.enrollments e where e.class_id = session.class_id and e.student_id = p_student_id
  ) then
    raise exception 'not_allowed';
  end if;
  if session.status = 'cancelled' then
    raise exception 'session_cancelled';
  end if;
  if now() < session.starts_at - interval '15 minutes' then
    raise exception 'too_early';
  end if;
  if is_admin then
    if coalesce(btrim(p_reason), '') = '' then
      raise exception 'reason_required';
    end if;
  elsif exists (
    select 1 from public.classes c where c.id = session.class_id and c.grades_published_at is not null
  ) then
    raise exception 'grades_published';
  end if;

  select * into old from public.attendance
  where session_id = p_session_id and student_id = p_student_id for update;
  if old.status = p_status then
    return;
  end if;
  insert into public.attendance (session_id, student_id, status, method, is_demo)
  values (p_session_id, p_student_id, p_status, 'manual', session.is_demo)
  on conflict (session_id, student_id) do update set status = excluded.status, method = excluded.method
  returning id into saved_id;

  perform public.write_audit(
    'attendance_corrected', 'attendance', saved_id,
    case when old.id is not null then jsonb_build_object('status', old.status, 'method', old.method) end,
    jsonb_build_object('status', p_status, 'session_id', p_session_id, 'student_id', p_student_id),
    p_reason, session.is_demo
  );
end;
$$;

-- A session with attendance has started, so it can no longer move or be cancelled.
create function public.keep_session_with_attendance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.attendance_windows w where w.session_id = new.id) then
    raise exception 'attendance_started';
  end if;
  return new;
end;
$$;
create trigger keep_session_with_attendance before update on public.class_sessions
  for each row
  when (old.starts_at is distinct from new.starts_at or old.status is distinct from new.status)
  execute function public.keep_session_with_attendance();

-- Leave requests -------------------------------------------------------------------------------------

-- No storage policies on purpose: only the server can reach these files, after checking who asks.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('leave-letters', 'leave-letters', false, 20971520, array['application/pdf', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

alter table public.file_uploads drop constraint file_uploads_bucket_check;
alter table public.file_uploads add constraint file_uploads_bucket_check
  check (bucket in ('materials', 'submissions', 'leave-letters'));

-- Whether the signed-in student may ask for leave. For a lecture to come, or up to 7 days afterwards.
create function public.require_can_request_leave(p_session_id uuid)
returns public.class_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  session public.class_sessions;
begin
  select * into session from public.class_sessions where id = p_session_id for share;
  if not found or not public.is_enrolled(session.class_id) or session.type <> 'lecture' then
    raise exception 'not_allowed';
  end if;
  if session.status = 'cancelled' then
    raise exception 'session_cancelled';
  end if;
  if now() > session.ends_at + interval '7 days' then
    raise exception 'leave_too_late';
  end if;
  if exists (
    select 1 from public.attendance a join public.students s on s.id = a.student_id
    where a.session_id = p_session_id and a.status in ('present', 'late')
      and s.profile_id = public.current_profile_id()
  ) then
    raise exception 'already_present';
  end if;
  if exists (
    select 1 from public.leave_requests r join public.students s on s.id = r.student_id
    where r.session_id = p_session_id and r.status <> 'rejected' and s.profile_id = public.current_profile_id()
  ) then
    raise exception 'leave_exists';
  end if;
  return session;
end;
$$;

-- Same as before, and now also for leave letters.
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

create function public.request_leave(p_session_id uuid, p_reason text, p_upload_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  session public.class_sessions := public.require_can_request_leave(p_session_id);
  student public.students;
  saved_id uuid;
begin
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'reason_required';
  end if;
  select * into student from public.students where profile_id = public.current_profile_id();
  begin
    insert into public.leave_requests (session_id, student_id, reason, file_path, is_demo)
    values (
      p_session_id, student.id, btrim(p_reason), public.use_upload(p_upload_id, 'leave-letters', p_session_id),
      session.is_demo
    )
    returning id into saved_id;
  exception
    -- Sent twice at the same moment.
    when unique_violation then
      raise exception 'leave_exists';
  end;

  perform public.notify_person(l.profile_id, session.is_demo or p.is_demo_account, 'leave_requested',
    jsonb_build_object('student', p.full_name, 'course', co.name, 'section', c.section, 'number', session.number),
    '/lecturer/leave')
  from public.classes c
  join public.courses co on co.id = c.course_id
  join public.lecturers l on l.id = c.lecturer_id
  join public.profiles p on p.id = student.profile_id
  where c.id = session.class_id;
  return saved_id;
end;
$$;

create function public.review_leave(p_request_id uuid, p_decision public.leave_status, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  request public.leave_requests;
  session public.class_sessions;
begin
  select * into request from public.leave_requests where id = p_request_id for update;
  if not found or not public.teaches_session(request.session_id) or coalesce(p_decision, 'pending') = 'pending' then
    raise exception 'not_allowed';
  end if;
  if request.status <> 'pending' then
    raise exception 'already_reviewed';
  end if;
  if p_decision = 'rejected' and coalesce(btrim(p_note), '') = '' then
    raise exception 'note_required';
  end if;
  select * into session from public.class_sessions where id = request.session_id for share;

  if p_decision = 'approved' then
    insert into public.attendance (session_id, student_id, status, method, is_demo)
    values (request.session_id, request.student_id, 'excused', 'leave', request.is_demo)
    on conflict (session_id, student_id) do update set status = excluded.status, method = excluded.method
      where public.attendance.status not in ('present', 'late');
    if not found then
      raise exception 'already_present';
    end if;
  end if;

  update public.leave_requests
  set status = p_decision, reviewed_at = now(), note = nullif(btrim(p_note), ''),
    reviewed_by = (select l.id from public.lecturers l where l.profile_id = public.current_profile_id())
  where id = p_request_id;

  perform public.notify_person(s.profile_id, request.is_demo, 'leave_' || p_decision,
    jsonb_build_object(
      'course', co.name, 'section', c.section, 'number', session.number, 'note', coalesce(btrim(p_note), '')
    ),
    '/student/classes/' || c.id || '?tab=attendance')
  from public.students s, public.classes c
  join public.courses co on co.id = c.course_id
  where s.id = request.student_id and c.id = session.class_id;
end;
$$;

-- Who may call what ------------------------------------------------------------------------------------

revoke all on function
  public.teaches_session(uuid), public.attends_session(uuid), public.lock_own_session(uuid),
  public.open_attendance(uuid), public.close_attendance(uuid), public.record_check_in(uuid, uuid),
  public.write_audit(text, text, uuid, jsonb, jsonb, text, boolean),
  public.correct_attendance(uuid, uuid, public.attendance_status, text), public.keep_session_with_attendance(),
  public.require_can_request_leave(uuid), public.request_leave(uuid, text, uuid),
  public.review_leave(uuid, public.leave_status, text)
from public, anon, authenticated;

grant execute on function
  public.teaches_session(uuid), public.attends_session(uuid), public.open_attendance(uuid),
  public.close_attendance(uuid), public.correct_attendance(uuid, uuid, public.attendance_status, text),
  public.request_leave(uuid, text, uuid), public.review_leave(uuid, public.leave_status, text)
to authenticated, service_role;
grant execute on function public.record_check_in(uuid, uuid) to service_role;
