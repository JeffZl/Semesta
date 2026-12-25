-- Group projects: groups for an assignment, their to-do list, one submission for everyone, and one score.
-- Every member still has their own row in submissions, so grades, analytics, and files work as before.

-- Empty for individual work. When students choose, forming groups ends at groups_close_at.
alter table public.assignments
  add column group_mode text check (group_mode in ('students', 'lecturer')),
  add column group_min smallint,
  add column group_max smallint,
  add column groups_close_at timestamptz,
  add constraint assignments_group_size check (
    num_nonnulls(group_mode, group_min, group_max) in (0, 3)
    and (group_mode is null or (group_min >= 2 and group_max between group_min and 10))
  ),
  add constraint assignments_groups_close check (
    (groups_close_at is not null) = (group_mode is not null and group_mode = 'students')
  );

create table public.project_groups (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  number smallint not null check (number > 0),
  -- What the group handed in. Copied to the submissions of its members.
  file_path text,
  submitted_at timestamptz,
  submitted_by uuid references public.students (id),
  unique (assignment_id, number),
  unique (id, assignment_id),
  constraint project_groups_submission check (num_nonnulls(file_path, submitted_at, submitted_by) in (0, 3))
);
create index on public.project_groups (submitted_by);

create table public.project_group_members (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  group_id uuid not null,
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references public.students (id),
  unique (assignment_id, student_id),
  foreign key (group_id, assignment_id) references public.project_groups (id, assignment_id) on delete cascade
);
create index on public.project_group_members (group_id);
create index on public.project_group_members (student_id);

create table public.group_tasks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  group_id uuid not null references public.project_groups (id) on delete cascade,
  title text not null check (btrim(title) <> '' and length(title) <= 200),
  assignee_id uuid references public.students (id),
  done_at timestamptz
);
create index on public.group_tasks (group_id, created_at);
create index on public.group_tasks (assignee_id);

-- Who may read --------------------------------------------------------------------------------------

create function public.is_group_member(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_group_members m
    join public.students s on s.id = m.student_id
    where m.group_id = p_group_id and s.profile_id = public.current_profile_id()
  );
$$;

create function public.can_read_group(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_group_member(p_group_id) or exists (
    select 1 from public.project_groups g where g.id = p_group_id and public.teaches_assignment(g.assignment_id)
  );
$$;

do $$
declare
  t text;
begin
  foreach t in array array['project_groups', 'project_group_members', 'group_tasks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format(
      'create trigger guard_demo_rows before insert or update or delete on public.%I
         for each row execute function public.guard_demo_rows()', t);
  end loop;
end;
$$;

-- Nobody writes these tables directly. The groups themselves are read through project_groups_of, because
-- classmates may see who is in a group, but not its work.
grant select on public.project_group_members, public.group_tasks to authenticated;

create policy "Own, lecturer of the class, admin" on public.project_group_members for select to authenticated
  using (
    (select public.current_role_name()) = 'admin'
    or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
    or public.teaches_assignment(assignment_id)
  );

create policy "Members, lecturer of the class, admin" on public.group_tasks for select to authenticated
  using ((select public.current_role_name()) = 'admin' or public.can_read_group(group_id));

-- The groups of an assignment, with names. The submission is only for the group itself, the lecturer, and admins.
create function public.project_groups_of(p_assignment_id uuid)
returns table (
  group_id uuid, number smallint, is_mine boolean, has_submitted boolean, submitted_at timestamptz,
  submitted_by_name text, members jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  sees_all boolean := coalesce(public.current_role_name() = 'admin', false)
    or public.teaches_assignment(p_assignment_id);
begin
  if not sees_all and not exists (
    select 1 from public.assignments a where a.id = p_assignment_id and public.is_enrolled(a.class_id)
  ) then
    raise exception 'not_allowed';
  end if;
  return query
    select g.id, g.number, mine.yes, g.submitted_at is not null,
      case when sees_all or mine.yes then g.submitted_at end,
      case when sees_all or mine.yes then p.full_name end,
      coalesce((
        select jsonb_agg(jsonb_build_object('id', m.student_id, 'name', mp.full_name) order by mp.full_name, m.student_id)
        from public.project_group_members m
        join public.students ms on ms.id = m.student_id
        join public.profiles mp on mp.id = ms.profile_id
        where m.group_id = g.id
      ), '[]')
    from public.project_groups g
    cross join lateral (select public.is_group_member(g.id) as yes) mine
    left join public.students s on s.id = g.submitted_by
    left join public.profiles p on p.id = s.profile_id
    where g.assignment_id = p_assignment_id
    order by g.number;
end;
$$;

-- Assignments ----------------------------------------------------------------------------------------

-- New here: the group settings. They have defaults, so everything else works as before.
drop function public.save_assignment(uuid, uuid, uuid, text, text, timestamptz, boolean, uuid, boolean);
create function public.save_assignment(
  p_assignment_id uuid, p_class_id uuid, p_session_id uuid, p_title text, p_instructions text,
  p_due_at timestamptz, p_allow_late boolean, p_upload_id uuid, p_remove_attachment boolean,
  p_group_mode text default null, p_group_min integer default null, p_group_max integer default null,
  p_groups_close_at timestamptz default null
)
returns table (assignment_id uuid, unused_path text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_class public.classes;
  old public.assignments;
  new_path text;
  saved_id uuid;
  closes_at timestamptz := case when p_group_mode = 'students' then p_groups_close_at end;
begin
  select * into the_class from public.classes where id = p_class_id;
  if not found or not public.teaches(the_class.id) then
    raise exception 'not_allowed';
  end if;
  if coalesce(btrim(p_title), '') = '' then
    raise exception 'title_required';
  end if;
  if p_session_id is not null and not exists (
    select 1 from public.class_sessions where id = p_session_id and class_id = the_class.id
  ) then
    raise exception 'not_allowed';
  end if;
  if p_assignment_id is not null then
    select * into old from public.assignments where id = p_assignment_id and class_id = the_class.id for update;
    if not found then
      raise exception 'not_allowed';
    end if;
  end if;
  if p_due_at is null or (p_due_at <= now() and p_due_at is distinct from old.due_at) then
    raise exception 'due_in_past';
  end if;

  if p_group_mode is not null then
    if p_group_mode not in ('students', 'lecturer') then
      raise exception 'not_allowed';
    end if;
    if p_group_min is null or p_group_max is null or p_group_min < 2 or p_group_max < p_group_min
      or p_group_max > 10 then
      raise exception 'group_size_invalid';
    end if;
    if p_group_mode = 'students' then
      if closes_at is null then
        raise exception 'groups_close_required';
      end if;
      if closes_at <= now() and closes_at is distinct from old.groups_close_at then
        raise exception 'groups_close_past';
      end if;
      if closes_at > p_due_at then
        raise exception 'groups_close_late';
      end if;
    end if;
  end if;
  -- Work and groups that exist already must keep their meaning.
  if old.id is not null and (old.group_mode is null) <> (p_group_mode is null) and (
    exists (select 1 from public.submissions b where b.assignment_id = old.id)
    or exists (select 1 from public.project_groups g where g.assignment_id = old.id)
  ) then
    raise exception 'group_change_late';
  end if;
  if old.group_mode is not null and p_group_mode is not null and exists (
    select 1 from public.project_group_members m where m.assignment_id = old.id
    group by m.group_id having count(*) > p_group_max
  ) then
    raise exception 'group_size_in_use';
  end if;

  if p_upload_id is not null then
    new_path := public.use_upload(p_upload_id, 'materials', the_class.id);
  end if;

  if p_assignment_id is null then
    insert into public.assignments (
      class_id, session_id, title, instructions, due_at, allow_late, attachment_path, is_demo,
      group_mode, group_min, group_max, groups_close_at
    )
    values (
      the_class.id, p_session_id, btrim(p_title), coalesce(btrim(p_instructions), ''), p_due_at, p_allow_late,
      new_path, the_class.is_demo, p_group_mode, case when p_group_mode is not null then p_group_min end,
      case when p_group_mode is not null then p_group_max end, closes_at
    )
    returning id into saved_id;
    perform public.notify_students(
      the_class.id, 'assignment_posted', jsonb_build_object('title', btrim(p_title), 'due', p_due_at),
      '/assignments/' || saved_id
    );
  else
    saved_id := old.id;
    update public.assignments
    set session_id = p_session_id, title = btrim(p_title), instructions = coalesce(btrim(p_instructions), ''),
      due_at = p_due_at, allow_late = p_allow_late,
      attachment_path = case when new_path is null and not p_remove_attachment then old.attachment_path else new_path end,
      group_mode = p_group_mode, group_min = case when p_group_mode is not null then p_group_min end,
      group_max = case when p_group_mode is not null then p_group_max end, groups_close_at = closes_at
    where id = old.id;
  end if;
  return query
    select saved_id, case when new_path is not null or p_remove_attachment then old.attachment_path end;
end;
$$;

-- Forming groups -------------------------------------------------------------------------------------

-- Every change to the groups of an assignment locks its row first, so two students never take the same place
-- and nothing changes while a group hands in.
create function public.lock_for_group_change(p_assignment_id uuid)
returns public.assignments
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_assignment public.assignments;
begin
  select * into the_assignment from public.assignments where id = p_assignment_id for no key update;
  if not found or the_assignment.group_mode is null
    or not (public.teaches(the_assignment.class_id) or public.is_enrolled(the_assignment.class_id)) then
    raise exception 'not_allowed';
  end if;
  if the_assignment.scores_published_at is not null then
    raise exception 'already_final';
  end if;
  return the_assignment;
end;
$$;

-- The same for a student, who may only choose while groups are being formed.
create function public.lock_for_choosing(p_assignment_id uuid)
returns public.assignments
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_assignment public.assignments;
begin
  the_assignment := public.lock_for_group_change(p_assignment_id);
  if not public.is_enrolled(the_assignment.class_id) or the_assignment.group_mode <> 'students' then
    raise exception 'not_allowed';
  end if;
  if now() >= the_assignment.groups_close_at then
    raise exception 'groups_closed';
  end if;
  return the_assignment;
end;
$$;

-- The lowest number that is free. Call it with the assignment locked.
create function public.add_group(p_assignment public.assignments)
returns uuid
language sql
security definer
set search_path = ''
as $$
  insert into public.project_groups (assignment_id, number, is_demo)
  select p_assignment.id, min(n), p_assignment.is_demo
  from generate_series(1, (select count(*) + 1 from public.project_groups where assignment_id = p_assignment.id)) n
  where not exists (
    select 1 from public.project_groups g where g.assignment_id = p_assignment.id and g.number = n
  )
  returning id;
$$;

create function public.add_group_member(p_assignment public.assignments, p_group_id uuid, p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.project_group_members where group_id = p_group_id) >= p_assignment.group_max then
    raise exception 'group_full';
  end if;
  insert into public.project_group_members (group_id, assignment_id, student_id, is_demo)
  values (p_group_id, p_assignment.id, p_student_id, p_assignment.is_demo);
end;
$$;

-- Takes someone out of their group, which disappears when nobody is left.
create function public.remove_group_member(p_assignment_id uuid, p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_group public.project_groups;
begin
  select g.* into the_group
  from public.project_groups g
  join public.project_group_members m on m.group_id = g.id
  where m.assignment_id = p_assignment_id and m.student_id = p_student_id;
  if not found then
    return;
  end if;
  if the_group.submitted_at is not null then
    raise exception 'group_submitted';
  end if;
  delete from public.project_group_members where group_id = the_group.id and student_id = p_student_id;
  update public.group_tasks set assignee_id = null where group_id = the_group.id and assignee_id = p_student_id;
  if not exists (select 1 from public.project_group_members where group_id = the_group.id) then
    delete from public.project_groups where id = the_group.id;
  end if;
end;
$$;

create function public.create_group(p_assignment_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_assignment public.assignments;
  me uuid;
  new_id uuid;
begin
  the_assignment := public.lock_for_choosing(p_assignment_id);
  select id into me from public.students where profile_id = public.current_profile_id();
  if exists (select 1 from public.project_group_members where assignment_id = p_assignment_id and student_id = me) then
    raise exception 'already_in_group';
  end if;
  new_id := public.add_group(the_assignment);
  perform public.add_group_member(the_assignment, new_id, me);
  return new_id;
end;
$$;

create function public.join_group(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_assignment public.assignments;
  me uuid;
begin
  the_assignment := public.lock_for_choosing(
    (select assignment_id from public.project_groups where id = p_group_id)
  );
  select id into me from public.students where profile_id = public.current_profile_id();
  if exists (
    select 1 from public.project_group_members where assignment_id = the_assignment.id and student_id = me
  ) then
    raise exception 'already_in_group';
  end if;
  -- Read after locking: the group may have handed in, or its last member may have left.
  if not exists (select 1 from public.project_groups where id = p_group_id) then
    raise exception 'not_found';
  end if;
  if exists (select 1 from public.project_groups where id = p_group_id and submitted_at is not null) then
    raise exception 'group_submitted';
  end if;
  perform public.add_group_member(the_assignment, p_group_id, me);
end;
$$;

create function public.leave_group(p_assignment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_for_choosing(p_assignment_id);
  perform public.remove_group_member(
    p_assignment_id, (select id from public.students where profile_id = public.current_profile_id())
  );
end;
$$;

-- Tells one student which group they are in now, or that they are in none.
create function public.notify_group_change(p_assignment public.assignments, p_student_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (profile_id, is_demo, message_key, params, href)
  select s.profile_id, p_assignment.is_demo or p.is_demo_account,
    case when g.id is null then 'group_removed' else 'group_placed' end,
    jsonb_build_object('title', p_assignment.title, 'number', g.number),
    '/student/classes/' || p_assignment.class_id || '/assignments/' || p_assignment.id
  from public.students s
  join public.profiles p on p.id = s.profile_id
  left join public.project_group_members m on m.student_id = s.id and m.assignment_id = p_assignment.id
  left join public.project_groups g on g.id = m.group_id
  where s.id = p_student_id;
$$;

-- The lecturer moves one student: to a group, to a new group, or out of every group.
create function public.place_in_group(p_assignment_id uuid, p_student_id uuid, p_group_id uuid, p_is_new boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_assignment public.assignments;
  target public.project_groups;
  target_id uuid := p_group_id;
begin
  the_assignment := public.lock_for_group_change(p_assignment_id);
  if not public.teaches(the_assignment.class_id) or not exists (
    select 1 from public.enrollments where class_id = the_assignment.class_id and student_id = p_student_id
  ) then
    raise exception 'not_allowed';
  end if;
  if p_group_id is not null then
    select * into target from public.project_groups where id = p_group_id and assignment_id = the_assignment.id;
    if not found or p_is_new then
      raise exception 'not_found';
    end if;
    if exists (
      select 1 from public.project_group_members where group_id = p_group_id and student_id = p_student_id
    ) then
      return;
    end if;
  end if;

  perform public.remove_group_member(the_assignment.id, p_student_id);
  if p_is_new then
    target_id := public.add_group(the_assignment);
  end if;
  if target_id is not null then
    perform public.add_group_member(the_assignment, target_id, p_student_id);
    -- Someone who comes later shares what the group already handed in.
    if target.submitted_at is not null then
      insert into public.submissions (assignment_id, student_id, file_path, submitted_at, is_demo)
      values (the_assignment.id, p_student_id, target.file_path, target.submitted_at, the_assignment.is_demo);
    end if;
  end if;
  perform public.notify_group_change(the_assignment, p_student_id);
end;
$$;

-- Places everyone without a group, in random order. Small groups are filled first, then new ones start while
-- enough people are left, and the last few join where there is room. Returns how many were placed.
create function public.fill_groups(p_assignment_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_assignment public.assignments;
  waiting uuid[];
  person uuid;
  target uuid;
  remaining integer;
begin
  the_assignment := public.lock_for_group_change(p_assignment_id);
  if not public.teaches(the_assignment.class_id) then
    raise exception 'not_allowed';
  end if;
  select coalesce(array_agg(e.student_id order by random()), '{}') into waiting
  from public.enrollments e
  where e.class_id = the_assignment.class_id and not exists (
    select 1 from public.project_group_members m
    where m.assignment_id = the_assignment.id and m.student_id = e.student_id
  );
  remaining := cardinality(waiting);

  foreach person in array waiting loop
    select sizes.id into target
    from (
      select g.id, g.number, (select count(*) from public.project_group_members m where m.group_id = g.id) as size
      from public.project_groups g
      where g.assignment_id = the_assignment.id and g.submitted_at is null
    ) sizes
    where sizes.size < case
      when remaining >= the_assignment.group_min then the_assignment.group_min else the_assignment.group_max
    end
    order by sizes.size, sizes.number
    limit 1;
    if target is null then
      target := public.add_group(the_assignment);
    end if;
    perform public.add_group_member(the_assignment, target, person);
    perform public.notify_group_change(the_assignment, person);
    remaining := remaining - 1;
  end loop;
  return cardinality(waiting);
end;
$$;

-- To-do list -----------------------------------------------------------------------------------------

-- Locks the group, so the limit on tasks holds. Only for its members, until the scores are published.
create function public.require_group_member(p_group_id uuid)
returns public.project_groups
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_group public.project_groups;
begin
  select * into the_group from public.project_groups where id = p_group_id for no key update;
  if not found or not public.is_group_member(p_group_id) then
    raise exception 'not_allowed';
  end if;
  if exists (
    select 1 from public.assignments where id = the_group.assignment_id and scores_published_at is not null
  ) then
    raise exception 'already_final';
  end if;
  return the_group;
end;
$$;

-- Adds a task, or changes one when p_task_id is given.
create function public.save_group_task(p_group_id uuid, p_task_id uuid, p_title text, p_assignee_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_group public.project_groups;
begin
  the_group := public.require_group_member(p_group_id);
  if coalesce(btrim(p_title), '') = '' or length(btrim(p_title)) > 200 then
    raise exception 'title_required';
  end if;
  if p_assignee_id is not null and not exists (
    select 1 from public.project_group_members where group_id = p_group_id and student_id = p_assignee_id
  ) then
    raise exception 'not_found';
  end if;
  if p_task_id is not null then
    update public.group_tasks set title = btrim(p_title), assignee_id = p_assignee_id
    where id = p_task_id and group_id = p_group_id;
    if not found then
      raise exception 'not_found';
    end if;
    return;
  end if;
  if (select count(*) from public.group_tasks where group_id = p_group_id) >= 50 then
    raise exception 'task_limit';
  end if;
  insert into public.group_tasks (group_id, title, assignee_id, is_demo)
  values (p_group_id, btrim(p_title), p_assignee_id, the_group.is_demo);
end;
$$;

create function public.set_group_task_done(p_task_id uuid, p_is_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_group_member((select group_id from public.group_tasks where id = p_task_id));
  update public.group_tasks set done_at = case when p_is_done then coalesce(done_at, now()) end where id = p_task_id;
end;
$$;

create function public.delete_group_task(p_task_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_group_member((select group_id from public.group_tasks where id = p_task_id));
  delete from public.group_tasks where id = p_task_id;
end;
$$;

-- Handing in and scoring -------------------------------------------------------------------------------

-- New here: work for groups needs a group. Everything else is unchanged.
create or replace function public.require_can_submit(p_assignment_id uuid)
returns public.assignments
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_assignment public.assignments;
begin
  select * into the_assignment from public.assignments where id = p_assignment_id for share;
  if not found or not public.is_enrolled(the_assignment.class_id) then
    raise exception 'not_allowed';
  end if;
  if the_assignment.scores_published_at is not null then
    raise exception 'already_final';
  end if;
  if the_assignment.group_mode is not null and not exists (
    select 1
    from public.project_group_members m
    join public.students s on s.id = m.student_id
    where m.assignment_id = p_assignment_id and s.profile_id = public.current_profile_id()
  ) then
    raise exception 'group_required';
  end if;
  if now() > the_assignment.due_at then
    if not the_assignment.allow_late then
      raise exception 'deadline_passed';
    end if;
    -- A late file is final. Work can be replaced only until the deadline.
    if exists (
      select 1
      from public.submissions b
      join public.students s on s.id = b.student_id
      where b.assignment_id = p_assignment_id and s.profile_id = public.current_profile_id()
    ) then
      raise exception 'already_final';
    end if;
  end if;
  return the_assignment;
end;
$$;

-- New here: one member hands in for the whole group, and the others are told.
create or replace function public.submit_assignment(p_assignment_id uuid, p_upload_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_assignment public.assignments;
  me uuid;
  old public.submissions;
  the_group public.project_groups;
  new_path text;
begin
  the_assignment := public.require_can_submit(p_assignment_id);
  select id into me from public.students where profile_id = public.current_profile_id();

  if the_assignment.group_mode is null then
    new_path := public.use_upload(p_upload_id, 'submissions', the_assignment.id);
    select * into old from public.submissions where assignment_id = the_assignment.id and student_id = me for update;
    if found then
      -- A score for the old file says nothing about the new one.
      delete from public.submission_reviews where submission_id = old.id;
      update public.submissions set file_path = new_path, submitted_at = now() where id = old.id;
    else
      insert into public.submissions (assignment_id, student_id, file_path, is_demo)
      values (the_assignment.id, me, new_path, the_assignment.is_demo);
    end if;
    return old.file_path;
  end if;

  select g.* into the_group
  from public.project_groups g
  where g.id = (
    select m.group_id from public.project_group_members m
    where m.assignment_id = the_assignment.id and m.student_id = me
  )
  for update;
  -- Another member may have handed in late just before this.
  if now() > the_assignment.due_at and the_group.submitted_at is not null then
    raise exception 'already_final';
  end if;
  new_path := public.use_upload(p_upload_id, 'submissions', the_assignment.id);

  delete from public.submission_reviews r
  using public.submissions b, public.project_group_members m
  where r.submission_id = b.id and b.assignment_id = the_assignment.id
    and m.group_id = the_group.id and m.student_id = b.student_id;
  insert into public.submissions (assignment_id, student_id, file_path, submitted_at, is_demo)
  select the_assignment.id, m.student_id, new_path, now(), the_assignment.is_demo
  from public.project_group_members m
  where m.group_id = the_group.id
  on conflict (assignment_id, student_id) do update
  set file_path = excluded.file_path, submitted_at = excluded.submitted_at;
  update public.project_groups set file_path = new_path, submitted_at = now(), submitted_by = me
  where id = the_group.id;

  insert into public.notifications (profile_id, is_demo, message_key, params, href)
  select s.profile_id, the_assignment.is_demo or p.is_demo_account, 'group_submitted',
    jsonb_build_object(
      'title', the_assignment.title,
      'student', (select full_name from public.profiles where id = public.current_profile_id())
    ),
    '/student/classes/' || the_assignment.class_id || '/assignments/' || the_assignment.id
  from public.project_group_members m
  join public.students s on s.id = m.student_id
  join public.profiles p on p.id = s.profile_id
  where m.group_id = the_group.id and m.student_id <> me;
  return the_group.file_path;
end;
$$;

-- One score and one feedback for a group. p_scores holds the exceptions, by student: {"<id>": 75}.
create function public.review_group(p_group_id uuid, p_score numeric, p_feedback text, p_scores jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_group public.project_groups;
begin
  select * into the_group from public.project_groups where id = p_group_id for update;
  if not found or not public.teaches_assignment(the_group.assignment_id) then
    raise exception 'not_allowed';
  end if;
  if the_group.submitted_at is null then
    raise exception 'not_found';
  end if;
  if jsonb_typeof(coalesce(p_scores, '{}')) <> 'object' or exists (
    select 1 from jsonb_each(coalesce(p_scores, '{}')) item
    where jsonb_typeof(item.value) <> 'number' or not exists (
      select 1 from public.project_group_members m where m.group_id = p_group_id and m.student_id::text = item.key
    )
  ) then
    raise exception 'not_found';
  end if;
  if p_score is null or p_score not between 0 and 100 or exists (
    select 1 from jsonb_each_text(coalesce(p_scores, '{}')) item where item.value::numeric not between 0 and 100
  ) then
    raise exception 'invalid_score';
  end if;

  insert into public.submission_reviews (submission_id, score, feedback, reviewed_by, is_demo)
  select b.id, coalesce((p_scores ->> m.student_id::text)::numeric, p_score), coalesce(btrim(p_feedback), ''),
    (select id from public.lecturers where profile_id = public.current_profile_id()), b.is_demo
  from public.project_group_members m
  join public.submissions b on b.assignment_id = m.assignment_id and b.student_id = m.student_id
  where m.group_id = p_group_id
  on conflict (submission_id) do update
  set score = excluded.score, feedback = excluded.feedback, reviewed_by = excluded.reviewed_by;
end;
$$;

-- Who may call what ------------------------------------------------------------------------------------

revoke all on function
  public.is_group_member(uuid), public.can_read_group(uuid), public.project_groups_of(uuid),
  public.save_assignment(
    uuid, uuid, uuid, text, text, timestamptz, boolean, uuid, boolean, text, integer, integer, timestamptz
  ),
  public.lock_for_group_change(uuid), public.lock_for_choosing(uuid), public.add_group(public.assignments),
  public.add_group_member(public.assignments, uuid, uuid), public.remove_group_member(uuid, uuid),
  public.create_group(uuid), public.join_group(uuid), public.leave_group(uuid),
  public.notify_group_change(public.assignments, uuid), public.place_in_group(uuid, uuid, uuid, boolean),
  public.fill_groups(uuid), public.require_group_member(uuid), public.save_group_task(uuid, uuid, text, uuid),
  public.set_group_task_done(uuid, boolean), public.delete_group_task(uuid),
  public.review_group(uuid, numeric, text, jsonb)
from public, anon, authenticated;

grant execute on function
  public.is_group_member(uuid), public.can_read_group(uuid), public.project_groups_of(uuid),
  public.save_assignment(
    uuid, uuid, uuid, text, text, timestamptz, boolean, uuid, boolean, text, integer, integer, timestamptz
  ),
  public.create_group(uuid), public.join_group(uuid), public.leave_group(uuid),
  public.place_in_group(uuid, uuid, uuid, boolean), public.fill_groups(uuid),
  public.save_group_task(uuid, uuid, text, uuid), public.set_group_task_done(uuid, boolean),
  public.delete_group_task(uuid), public.review_group(uuid, numeric, text, jsonb)
to authenticated, service_role;
