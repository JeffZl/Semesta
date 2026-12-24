-- Reset now also replaces the demo rows of grades, krs, and krs_items. Every period has past enrollments,
-- so an empty list is always an error. Everything else is unchanged.
create or replace function public.replace_demo_data(p_payload jsonb, p_period text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Parents before children. Rows are deleted in the opposite order.
  tables constant text[] := array[
    'faculties', 'study_programs', 'profiles', 'lecturers', 'students', 'semesters', 'calendar_items',
    'courses', 'course_prerequisites', 'classes', 'class_meetings', 'class_sessions', 'enrollments',
    'grades', 'krs', 'krs_items'
  ];
  t text;
begin
  -- An incomplete set must not empty the app.
  foreach t in array tables loop
    if coalesce(jsonb_typeof(p_payload -> t), '') <> 'array' or jsonb_array_length(p_payload -> t) = 0 then
      raise exception 'incomplete_demo_data' using detail = t;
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
