-- The same access rules, but faster. Nobody sees more or less than before.
--
-- Until now, these rules asked "do you teach this class?" again for every row in the table, thousands of times for
-- one page. Now the caller's own classes and sessions are collected once per query, and each row is only compared.

create function public.taught_classes()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(c.id), '{}')
  from public.classes c
  join public.lecturers l on l.id = c.lecturer_id
  where l.profile_id = public.current_profile_id();
$$;

create function public.enrolled_classes()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(e.class_id), '{}')
  from public.enrollments e
  join public.students s on s.id = e.student_id
  where s.profile_id = public.current_profile_id();
$$;

create function public.taught_sessions()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(s.id), '{}') from public.class_sessions s where s.class_id = any (public.taught_classes());
$$;

create function public.enrolled_sessions()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(s.id), '{}') from public.class_sessions s where s.class_id = any (public.enrolled_classes());
$$;

create function public.taught_assignments()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(a.id), '{}') from public.assignments a where a.class_id = any (public.taught_classes());
$$;

/* The enrollments whose grade the caller may read. The same rule as can_read_grade. */
create function public.enrollments_with_readable_grade()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(e.id), '{}')
  from public.enrollments e
  join public.classes c on c.id = e.class_id
  join public.courses co on co.id = c.course_id
  join public.students s on s.id = e.student_id
  join public.lecturers l on l.id = c.lecturer_id
  where l.profile_id = public.current_profile_id()
    or (
      s.profile_id = public.current_profile_id()
      and (c.grades_published_at is not null or co.kind <> 'regular')
    );
$$;

-- They only say something about the caller, and the rules below run them as the caller.
revoke execute on function
  public.taught_classes(), public.enrolled_classes(), public.taught_sessions(), public.enrolled_sessions(),
  public.taught_assignments(), public.enrollments_with_readable_grade()
from public, anon;
grant execute on function
  public.taught_classes(), public.enrolled_classes(), public.taught_sessions(), public.enrolled_sessions(),
  public.taught_assignments(), public.enrollments_with_readable_grade()
to authenticated;

alter policy "People in the class, admin" on public.class_sessions
  using (
    (select public.current_role_name()) = 'admin'
    or class_id = any ((select public.enrolled_classes())::uuid[])
    or class_id = any ((select public.taught_classes())::uuid[])
  );

alter policy "Own, lecturer of the class, admin" on public.enrollments
  using (
    (select public.current_role_name()) = 'admin'
    or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
    or class_id = any ((select public.taught_classes())::uuid[])
  );

alter policy "Own, lecturer of the class, admin" on public.attendance
  using (
    (select public.current_role_name()) = 'admin'
    or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
    or session_id = any ((select public.taught_sessions())::uuid[])
  );

alter policy "People in the class, admin" on public.attendance_windows
  using (
    (select public.current_role_name()) = 'admin'
    or session_id = any ((select public.taught_sessions())::uuid[])
    or session_id = any ((select public.enrolled_sessions())::uuid[])
  );

alter policy "Own, lecturer of the class, admin" on public.leave_requests
  using (
    (select public.current_role_name()) = 'admin'
    or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
    or session_id = any ((select public.taught_sessions())::uuid[])
  );

alter policy "Own, lecturer of the class, admin" on public.exam_seats
  using (
    (select public.current_role_name()) = 'admin'
    or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
    or session_id = any ((select public.taught_sessions())::uuid[])
  );

alter policy "Lecturer of the class, admin" on public.session_journals
  using (
    (select public.current_role_name()) = 'admin'
    or session_id = any ((select public.taught_sessions())::uuid[])
  );

alter policy "Enrolled when published, lecturer of the class, admin" on public.materials
  using (
    (select public.current_role_name()) = 'admin'
    or session_id = any ((select public.taught_sessions())::uuid[])
    or (is_published and session_id = any ((select public.enrolled_sessions())::uuid[]))
  );

alter policy "People in the class, admin" on public.assignments
  using (
    (select public.current_role_name()) = 'admin'
    or class_id = any ((select public.enrolled_classes())::uuid[])
    or class_id = any ((select public.taught_classes())::uuid[])
  );

alter policy "Own when published, lecturer of the class, admin" on public.grades
  using (
    (select public.current_role_name()) = 'admin'
    or enrollment_id = any ((select public.enrollments_with_readable_grade())::uuid[])
  );

alter policy "Own, lecturer of the class, admin" on public.submissions
  using (
    (select public.current_role_name()) = 'admin'
    or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
    or assignment_id = any ((select public.taught_assignments())::uuid[])
  );

alter policy "Own, lecturer of the class, admin" on public.project_group_members
  using (
    (select public.current_role_name()) = 'admin'
    or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
    or assignment_id = any ((select public.taught_assignments())::uuid[])
  );
