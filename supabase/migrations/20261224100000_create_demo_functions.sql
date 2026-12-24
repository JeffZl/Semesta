-- The demo panel: remember the last period, replace all demo data at once, and start a live class.

create table public.demo_state (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false check (not is_demo),
  is_only_row boolean not null default true unique check (is_only_row),
  period text not null default 'normal' check (period in ('normal', 'krs', 'uts', 'uas')),
  generated_at timestamptz,
  live_class_id uuid references public.classes (id) on delete set null
);
insert into public.demo_state default values;

alter table public.demo_state enable row level security;
revoke all on public.demo_state from anon, authenticated;
grant select on public.demo_state to authenticated;
grant all on public.demo_state to service_role;
create policy "Admins read" on public.demo_state for select to authenticated
  using ((select public.current_role_name()) = 'admin');

-- Deletes every row marked is_demo and inserts a new set, in one transaction. Visitors never see a
-- half-empty app, and any error keeps the old data.
create function public.replace_demo_data(p_payload jsonb, p_period text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Parents before children. Rows are deleted in the opposite order.
  tables constant text[] := array[
    'faculties', 'study_programs', 'profiles', 'lecturers', 'students', 'semesters', 'calendar_items',
    'courses', 'course_prerequisites', 'classes', 'class_meetings', 'class_sessions', 'enrollments'
  ];
  t text;
begin
  -- An incomplete set must not empty the app.
  foreach t in array tables loop
    if coalesce(jsonb_typeof(p_payload -> t), '') <> 'array' or jsonb_array_length(p_payload -> t) = 0 then
      if not (t = 'enrollments' and p_period = 'krs') then
        raise exception 'incomplete_demo_data' using detail = t;
      end if;
    end if;
  end loop;

  perform pg_advisory_xact_lock(hashtextextended('demo_data', 0));

  update public.demo_state set live_class_id = null where is_only_row;
  delete from public.notifications where is_demo;
  for i in reverse array_length(tables, 1)..1 loop
    execute format('delete from public.%I where is_demo', tables[i]);
  end loop;

  foreach t in array tables loop
    execute format(
      'insert into public.%1$I
       select filled.*
       from jsonb_array_elements($1) as item
       cross join lateral jsonb_populate_record(null::public.%1$I, item || $2) as filled',
      t
    )
    using p_payload -> t, jsonb_build_object('is_demo', true, 'created_at', now());
  end loop;

  update public.demo_state set period = p_period, generated_at = now() where is_only_row;
exception
  -- A real row points at a demo row, or uses the same code. Nothing has changed.
  when foreign_key_violation or unique_violation then
    raise exception 'real_rows_in_the_way' using detail = sqlerrm;
end;
$$;

-- A class that is live right now, for the demo lecturer and student. One at a time: while it is
-- running, asking again returns the same session. Afterwards the old one is replaced.
create function public.start_live_class(p_lecturer_profile_id uuid, p_student_profile_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  class_length constant interval := interval '100 minutes';
  old_class_id uuid;
  running_id uuid;
  lecturer public.lecturers;
  student public.students;
  active_semester_id uuid;
  live_course_id uuid;
  new_class_id uuid := gen_random_uuid();
  live_session_id uuid;
  first_start timestamptz := date_trunc('minute', now());
begin
  perform pg_advisory_xact_lock(hashtextextended('demo_data', 0));

  select live_class_id into old_class_id from public.demo_state where is_only_row;
  select s.id into running_id
  from public.class_sessions s
  where s.class_id = old_class_id and s.status = 'scheduled' and now() >= s.starts_at and now() < s.ends_at;
  if running_id is not null then
    return running_id;
  end if;

  select * into lecturer from public.lecturers l where l.profile_id = p_lecturer_profile_id and l.is_demo;
  select * into student from public.students s where s.profile_id = p_student_profile_id and s.is_demo;
  select s.id into active_semester_id from public.semesters s where s.is_active and s.is_demo;
  select c.course_id into live_course_id
  from public.classes c
  join public.courses co on co.id = c.course_id
  where c.lecturer_id = lecturer.id and c.semester_id = active_semester_id and co.kind = 'regular'
    and c.id is distinct from old_class_id
  order by co.code
  limit 1;
  if lecturer.id is null or student.id is null or live_course_id is null then
    raise exception 'demo_data_missing';
  end if;

  if old_class_id is not null then
    update public.demo_state set live_class_id = null where is_only_row;
    delete from public.enrollments e where e.class_id = old_class_id and e.is_demo;
    delete from public.class_sessions s where s.class_id = old_class_id and s.is_demo;
    delete from public.classes c where c.id = old_class_id and c.is_demo;
  end if;

  insert into public.classes (id, is_demo, course_id, semester_id, lecturer_id, section, capacity)
  values (new_class_id, true, live_course_id, active_semester_id, lecturer.id, 'LIVE', 40);

  insert into public.class_sessions (is_demo, class_id, number, type, topic, starts_at, ends_at, room)
  select true, new_class_id, n,
    case n when 8 then 'uts'::public.session_type when 16 then 'uas' else 'lecture' end,
    case n when 1 then 'Kelas demo yang sedang berlangsung' end,
    first_start + (n - 1) * interval '7 days',
    first_start + (n - 1) * interval '7 days' + class_length,
    'Ruang Demo'
  from generate_series(1, 16) as n;

  insert into public.enrollments (is_demo, student_id, class_id)
  select true, s.id, new_class_id
  from public.students s
  where s.is_demo and s.status = 'active'
    and s.study_program_id = student.study_program_id and s.entry_year = student.entry_year;

  update public.demo_state set live_class_id = new_class_id where is_only_row;
  select s.id into live_session_id from public.class_sessions s where s.class_id = new_class_id and s.number = 1;
  return live_session_id;
end;
$$;

-- Only the server may call these, after it has checked who is asking.
revoke all on function public.replace_demo_data(jsonb, text), public.start_live_class(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.replace_demo_data(jsonb, text), public.start_live_class(uuid, uuid) to service_role;
