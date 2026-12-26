-- Reset now also replaces the vacancies, applications, and hours of assistants. Everything else is unchanged.
create or replace function public.replace_demo_data(p_payload jsonb, p_period text)
returns void
language plpgsql
security definer
set search_path = ''
set statement_timeout = '45s'
as $$
declare
  -- Parents before children. Rows are deleted in the opposite order.
  tables constant text[] := array[
    'faculties', 'study_programs', 'profiles', 'lecturers', 'students', 'semesters', 'calendar_items',
    'courses', 'course_prerequisites', 'classes', 'class_meetings', 'class_sessions', 'class_syllabi',
    'session_plans', 'session_journals', 'enrollments',
    'grades', 'krs', 'krs_items', 'materials', 'material_views', 'assignments', 'submissions', 'submission_reviews',
    'rubric_criteria', 'rubric_scores', 'project_groups', 'project_group_members', 'group_tasks',
    'discussion_posts', 'conversations', 'messages',
    'announcements', 'notifications', 'attendance_windows', 'attendance', 'leave_requests',
    'exam_seats', 'theses', 'thesis_enrollments', 'thesis_supervisors', 'thesis_guidance_logs', 'thesis_defenses',
    'thesis_scores', 'internships', 'internship_logs', 'mbkm', 'mbkm_courses', 'service_requests', 'grade_appeals',
    'consultation_slots',
    'class_waitlist', 'course_plans', 'student_semesters', 'bills', 'bill_items',
    'bill_installments', 'virtual_accounts', 'payments', 'scholarships', 'scholarship_applications', 'relief_requests',
    'events', 'event_registrations', 'evaluation_receipts', 'evaluation_responses', 'activity_claims',
    'graduation_clearances', 'graduation_periods', 'graduation_registrations', 'ceremonies', 'ceremony_registrations',
    'tracer_receipts', 'tracer_responses', 'orientation_days', 'orientation_groups', 'orientation_members',
    'orientation_attendance', 'orientation_certificates', 'card_openings', 'campus_notes',
    'assistant_vacancies', 'assistant_applications', 'assistant_hours', 'audit_logs',
    -- Last, so nobody is told about the attendance and grades that are filled in above.
    'parent_links'
  ];
  -- Nothing is taught yet in the KRS period.
  empty_before_classes constant text[] := array[
    'materials', 'material_views', 'assignments', 'submissions', 'submission_reviews', 'rubric_criteria',
    'rubric_scores', 'project_groups', 'project_group_members', 'group_tasks', 'discussion_posts',
    'attendance_windows', 'attendance', 'leave_requests', 'exam_seats', 'session_journals'
  ];
  t text;
begin
  -- An incomplete set must not empty the app.
  foreach t in array tables loop
    if coalesce(jsonb_typeof(p_payload -> t), '') <> 'array'
      or (
        jsonb_array_length(p_payload -> t) = 0
        and not (p_period = 'krs' and t = any (empty_before_classes))
        -- Queues exist only while KRS is open.
        and not (p_period <> 'krs' and t = 'class_waitlist')
        -- The PKKMB is still going on, so nobody came every day yet.
        and t <> 'orientation_certificates'
      ) then
      raise exception 'incomplete_demo_data' using detail = t;
    end if;
  end loop;

  perform pg_advisory_xact_lock(hashtextextended('demo_data', 0));

  update public.demo_state set live_class_id = null where is_only_row;
  delete from public.file_uploads where is_demo;
  delete from public.push_subscriptions where is_demo;
  delete from public.posting_log where is_demo;
  for i in reverse array_length(tables, 1)..1 loop
    execute format('delete from public.%I where is_demo', tables[i]);
  end loop;

  foreach t in array tables loop
    execute format(
      'insert into public.%1$I
       select filled.*
       from jsonb_array_elements($1) as item
       cross join lateral jsonb_populate_record(null::public.%1$I, $2 || item || $3) as filled',
      t
    )
    using p_payload -> t, jsonb_build_object('created_at', now()), jsonb_build_object('is_demo', true);
  end loop;

  update public.demo_state set period = p_period, generated_at = now() where is_only_row;
exception
  -- A real row points at a demo row, or uses the same code. Nothing has changed.
  when foreign_key_violation or unique_violation then
    raise exception 'real_rows_in_the_way' using detail = sqlerrm;
end;
$$;
