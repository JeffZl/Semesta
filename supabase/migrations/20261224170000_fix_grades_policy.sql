-- The first version joined students, whom a class's lecturer may not read, so lecturers saw no grades.
-- A security definer function decides instead.
create function public.can_read_grade(p_enrollment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.enrollments e
    join public.classes c on c.id = e.class_id
    join public.students s on s.id = e.student_id
    join public.lecturers l on l.id = c.lecturer_id
    where e.id = p_enrollment_id
      and (
        l.profile_id = public.current_profile_id()
        or (s.profile_id = public.current_profile_id() and c.grades_published_at is not null)
      )
  );
$$;
revoke all on function public.can_read_grade(uuid) from public, anon, authenticated;
grant execute on function public.can_read_grade(uuid) to authenticated, service_role;

alter policy "Own when published, lecturer of the class, admin" on public.grades
  using ((select public.current_role_name()) = 'admin' or public.can_read_grade(enrollment_id));
