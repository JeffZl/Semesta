-- "old" is a reserved name inside a trigger, so the first version failed for every new enrollment.
create or replace function public.continue_internship()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.internships i
  set enrollment_id = new.id
  from public.enrollments earlier
  join public.classes earlier_class on earlier_class.id = earlier.class_id
  join public.classes new_class on new_class.id = new.class_id and new_class.course_id = earlier_class.course_id
  where i.enrollment_id = earlier.id and i.student_id = new.student_id and i.status <> 'finished'
    and earlier.id <> new.id;
  return null;
end;
$$;
