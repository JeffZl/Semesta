-- The same two functions with other names for their variables. A variable cannot be written as function.variable, so
-- asking for a letter or cuti and opening consultation slots always failed. The rules are unchanged.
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
  if p_kind = 'active_letter' then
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

create or replace function public.open_consultation_slots(
  p_starts_at timestamptz, p_minutes integer, p_count integer, p_mode public.session_mode, p_room text,
  p_meeting_url text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.lecturers;
  last_end timestamptz;
  place text := nullif(btrim(p_room), '');
  link text := nullif(btrim(p_meeting_url), '');
  is_shared boolean := public.is_public_demo_account();
begin
  select * into me from public.lecturers where profile_id = public.current_profile_id();
  if not found or p_mode is null then
    raise exception 'not_allowed';
  end if;
  if p_minutes is null or p_minutes not in (15, 20, 30, 45, 60) or p_count is null or p_count not between 1 and 8 then
    raise exception 'invalid_slots';
  end if;
  last_end := p_starts_at + make_interval(mins => p_minutes * p_count);
  if p_starts_at is null or p_starts_at <= now() or p_starts_at > now() + interval '90 days'
    or (p_starts_at at time zone 'Asia/Jakarta')::date
      <> ((last_end - interval '1 second') at time zone 'Asia/Jakarta')::date then
    raise exception 'invalid_time';
  end if;
  if p_mode = 'onsite' and (place is null or length(place) > 100) then
    raise exception 'room_required';
  end if;
  if p_mode = 'online' and (link is null or link !~ '^https://' or length(link) > 500) then
    raise exception 'meeting_url_required';
  end if;

  perform public.lock_lecturer_time(me.id);
  if public.lecturer_is_busy(me.id, p_starts_at, last_end) or exists (
    select 1 from public.consultation_slots s
    where s.lecturer_id = me.id and s.cancelled_at is null
      and s.starts_at < last_end and s.ends_at > p_starts_at
  ) then
    raise exception 'lecturer_busy';
  end if;
  if (
    select count(*) from public.consultation_slots s where s.lecturer_id = me.id and s.starts_at > now()
  ) + p_count > 100 then
    raise exception 'too_many_slots';
  end if;

  insert into public.consultation_slots (lecturer_id, starts_at, ends_at, mode, room, meeting_url, is_demo)
  select me.id, p_starts_at + make_interval(mins => p_minutes * n), p_starts_at + make_interval(mins => p_minutes * (n + 1)),
    p_mode, case when p_mode = 'onsite' then place end, case when p_mode = 'online' then link end,
    me.is_demo or is_shared
  from generate_series(0, p_count - 1) as n;
  -- At most one unread message for each advisee, however often slots are opened.
  perform public.notify_once(
    s.profile_id, me.is_demo, 'consultation_open', jsonb_build_object('name', p.full_name), '/student/consultations'
  )
  from public.students s, public.profiles p
  where s.advisor_id = me.id and s.status not in ('graduated', 'withdrawn') and p.id = me.profile_id;
  return p_count;
end;
$$;
