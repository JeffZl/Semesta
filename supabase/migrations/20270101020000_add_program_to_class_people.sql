-- The study program in class lists. Classmates see names and programs. The lecturer and admins also see the NIM.
-- A function cannot get another column in place, so it is made again. No data changes.
drop function public.class_people(uuid);

create function public.class_people(p_class_id uuid)
returns table (student_id uuid, full_name text, nim text, program jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  sees_nim boolean := coalesce(public.current_role_name() = 'admin', false) or public.teaches(p_class_id);
begin
  if not sees_nim and not public.is_enrolled(p_class_id) then
    raise exception 'not_allowed';
  end if;
  return query
    select s.id, p.full_name, case when sees_nim then s.nim end, sp.name
    from public.enrollments e
    join public.students s on s.id = e.student_id
    join public.profiles p on p.id = s.profile_id
    join public.study_programs sp on sp.id = s.study_program_id
    where e.class_id = p_class_id
    order by p.full_name;
end;
$$;

revoke execute on function public.class_people(uuid) from public, anon;
grant execute on function public.class_people(uuid) to authenticated, service_role;
