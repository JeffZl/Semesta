-- Admin changes that touch several rows at once. Each function is one transaction and checks the caller.

create function public.require_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.current_role_name() is distinct from 'admin' then
    raise exception 'not_allowed';
  end if;
end;
$$;

-- Exactly one semester is active, so switching turns the old one off in the same transaction.
create function public.activate_semester(p_semester_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  perform pg_advisory_xact_lock(hashtextextended('active_semester', 0));
  if not exists (select 1 from public.semesters where id = p_semester_id) then
    raise exception 'not_found';
  end if;
  update public.semesters set is_active = false where is_active and id <> p_semester_id;
  update public.semesters set is_active = true where id = p_semester_id and not is_active;
end;
$$;

-- A regular class comes with its weekly time and 16 sessions. A thesis class has neither.
create function public.create_class(
  p_course_id uuid,
  p_semester_id uuid,
  p_lecturer_id uuid,
  p_section text,
  p_capacity integer,
  p_weekday integer default null,
  p_start_time time default null,
  p_end_time time default null,
  p_room text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_class_id uuid;
  is_thesis boolean;
  first_day date;
begin
  perform public.require_admin();
  select kind = 'thesis' into is_thesis from public.courses where id = p_course_id;
  select date_trunc('week', starts_on)::date + p_weekday - 1 into first_day
  from public.semesters where id = p_semester_id;
  if is_thesis is null or not exists (select 1 from public.semesters where id = p_semester_id) then
    raise exception 'not_found';
  end if;

  insert into public.classes (course_id, semester_id, lecturer_id, section, capacity)
  values (p_course_id, p_semester_id, p_lecturer_id, btrim(p_section), p_capacity)
  returning id into new_class_id;
  if is_thesis then
    return new_class_id;
  end if;

  if p_weekday is null or p_weekday not between 1 and 7 or p_start_time is null or p_end_time is null
    or p_end_time <= p_start_time then
    raise exception 'invalid_time';
  end if;
  if coalesce(btrim(p_room), '') = '' then
    raise exception 'room_required';
  end if;

  -- The same lock as reschedule_session, so a room cannot be taken twice at the same moment.
  perform pg_advisory_xact_lock(hashtextextended('reschedule:' || p_semester_id, 0));

  insert into public.class_meetings (class_id, weekday, start_time, end_time, room)
  values (new_class_id, p_weekday, p_start_time, p_end_time, btrim(p_room));

  insert into public.class_sessions (class_id, number, type, starts_at, ends_at, room)
  select new_class_id, n,
    case n when 8 then 'uts'::public.session_type when 16 then 'uas' else 'lecture' end,
    (first_day + (n - 1) * 7 + p_start_time) at time zone 'Asia/Jakarta',
    (first_day + (n - 1) * 7 + p_end_time) at time zone 'Asia/Jakarta',
    btrim(p_room)
  from generate_series(1, 16) as n;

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

create function public.update_class(p_class_id uuid, p_lecturer_id uuid, p_section text, p_capacity integer)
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
  if p_capacity < (select count(*) from public.enrollments where class_id = p_class_id) then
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

-- Only a class without students can go. Its weekly time and sessions go with it.
create function public.delete_class(p_class_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  perform 1 from public.classes where id = p_class_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if exists (select 1 from public.enrollments where class_id = p_class_id) then
    raise exception 'in_use';
  end if;
  delete from public.class_sessions where class_id = p_class_id;
  delete from public.class_meetings where class_id = p_class_id;
  delete from public.classes where id = p_class_id;
end;
$$;

-- Adds or changes a student or lecturer. People added here have no login.
create function public.save_person(
  p_role public.user_role,
  p_full_name text,
  p_number text,
  p_profile_id uuid default null,
  p_faculty_id uuid default null,
  p_study_program_id uuid default null,
  p_entry_year integer default null,
  p_advisor_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  person public.profiles;
  number text := btrim(p_number);
begin
  perform public.require_admin();
  if p_role not in ('student', 'lecturer') then
    raise exception 'not_allowed';
  end if;

  if p_profile_id is null then
    insert into public.profiles (role, full_name, email, is_demo)
    values (p_role, btrim(p_full_name), lower(number) || '@example.com', public.is_public_demo_account())
    returning * into person;
  else
    select * into person from public.profiles where id = p_profile_id and role = p_role for update;
    if not found then
      raise exception 'not_found';
    end if;
    if person.full_name <> btrim(p_full_name) then
      -- Reset does not restore the names of real people or of the shared logins.
      if public.is_public_demo_account() and not person.is_demo then
        raise exception 'demo_row_protected';
      end if;
      update public.profiles set full_name = btrim(p_full_name) where id = person.id;
    end if;
    if person.auth_user_id is null then
      update public.profiles set email = lower(number) || '@example.com' where id = person.id;
    end if;
  end if;

  if p_role = 'student' then
    if p_profile_id is null then
      insert into public.students (profile_id, nim, study_program_id, entry_year, advisor_id)
      values (person.id, number, p_study_program_id, p_entry_year, p_advisor_id);
    else
      update public.students
      set nim = number, study_program_id = p_study_program_id, entry_year = p_entry_year, advisor_id = p_advisor_id
      where profile_id = person.id;
    end if;
  elsif p_profile_id is null then
    insert into public.lecturers (profile_id, nidn, faculty_id) values (person.id, number, p_faculty_id);
  else
    update public.lecturers set nidn = number, faculty_id = p_faculty_id where profile_id = person.id;
  end if;
  return person.id;
end;
$$;

-- Only people without a login and without classes, advisees, or messages can go.
create function public.delete_person(p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  person public.profiles;
begin
  perform public.require_admin();
  select * into person from public.profiles where id = p_profile_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if person.auth_user_id is not null or person.role not in ('student', 'lecturer') then
    raise exception 'in_use';
  end if;
  if public.is_public_demo_account() and not person.is_demo then
    raise exception 'demo_row_protected';
  end if;
  delete from public.students where profile_id = p_profile_id;
  delete from public.lecturers where profile_id = p_profile_id;
  delete from public.profiles where id = p_profile_id;
exception
  when foreign_key_violation then
    raise exception 'in_use';
end;
$$;

revoke all on function
  public.require_admin(), public.activate_semester(uuid),
  public.create_class(uuid, uuid, uuid, text, integer, integer, time, time, text),
  public.update_class(uuid, uuid, text, integer), public.delete_class(uuid),
  public.save_person(public.user_role, text, text, uuid, uuid, uuid, integer, uuid), public.delete_person(uuid)
from public, anon, authenticated;

grant execute on function
  public.activate_semester(uuid),
  public.create_class(uuid, uuid, uuid, text, integer, integer, time, time, text),
  public.update_class(uuid, uuid, text, integer), public.delete_class(uuid),
  public.save_person(public.user_role, text, text, uuid, uuid, uuid, integer, uuid), public.delete_person(uuid)
to authenticated, service_role;
