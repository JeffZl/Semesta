-- RPS (course plans) for classes, and rubrics for assignments. The topics of an RPS are those of the sessions, and
-- the score of work with a rubric is always the sum of its points.

create table public.class_syllabi (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  class_id uuid not null unique references public.classes (id) on delete cascade,
  description text not null default '' check (length(description) <= 2000),
  outcomes text[] not null default '{}' check (cardinality(outcomes) <= 10),
  readings text[] not null default '{}' check (cardinality(readings) <= 20),
  published_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.session_plans (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  session_id uuid not null unique references public.class_sessions (id) on delete cascade,
  goal text not null default '' check (length(goal) <= 500),
  activity text not null default '' check (length(activity) <= 500)
);

create table public.rubric_criteria (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  number integer not null check (number between 1 and 8),
  title text not null check (btrim(title) <> '' and length(title) <= 100),
  description text not null default '' check (length(description) <= 500),
  points integer not null check (points between 1 and 100),
  unique (assignment_id, number)
);

create table public.rubric_scores (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  review_id uuid not null references public.submission_reviews (id) on delete cascade,
  criterion_id uuid not null references public.rubric_criteria (id) on delete cascade,
  points numeric(5, 2) not null check (points between 0 and 100),
  unique (review_id, criterion_id)
);
create index on public.rubric_scores (criterion_id);

do $$
declare
  t text;
begin
  foreach t in array array['class_syllabi', 'session_plans', 'rubric_criteria', 'rubric_scores'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format(
      'create trigger guard_demo_rows before insert or update or delete on public.%I
         for each row execute function public.guard_demo_rows()', t);
  end loop;
end;
$$;

-- Nobody writes these tables directly. The plans of the sessions are read through class_syllabus, because students
-- who only consider a class may not read its sessions.
grant select on public.class_syllabi, public.rubric_criteria, public.rubric_scores to authenticated;

create policy "Published, lecturer of the class, admin" on public.class_syllabi for select to authenticated
  using (
    (select public.current_role_name()) = 'admin'
    or (published_at is not null and (select public.current_role_name()) in ('student', 'lecturer'))
    or public.teaches(class_id)
  );
-- Row Level Security also applies inside these two, so they follow the assignment and the review.
create policy "With the assignment" on public.rubric_criteria for select to authenticated
  using (exists (select 1 from public.assignments a where a.id = assignment_id));
create policy "With the review" on public.rubric_scores for select to authenticated
  using (exists (select 1 from public.submission_reviews r where r.id = review_id));

-- RPS ------------------------------------------------------------------------------------------------

create function public.can_read_syllabus(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.class_syllabi y
    where y.class_id = p_class_id
      and (
        public.current_role_name() = 'admin'
        or public.teaches(y.class_id)
        or (y.published_at is not null and public.current_role_name() in ('student', 'lecturer'))
      )
  );
$$;

-- Nothing for a class without an RPS, and the same for one that the reader may not see.
create function public.class_syllabus(p_class_id uuid)
returns table (
  description text, outcomes text[], readings text[], is_published boolean, updated_at timestamptz, sessions jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select y.description, y.outcomes, y.readings, y.published_at is not null, y.updated_at,
    (
      select jsonb_agg(
        jsonb_build_object(
          'number', s.number, 'type', s.type, 'topic', coalesce(s.topic, ''),
          'goal', coalesce(p.goal, ''), 'activity', coalesce(p.activity, '')
        )
        order by s.number
      )
      from public.class_sessions s
      left join public.session_plans p on p.session_id = s.id
      where s.class_id = y.class_id
    )
  from public.class_syllabi y
  where y.class_id = p_class_id and public.can_read_syllabus(p_class_id);
$$;

-- The class of the lecturer who asks, locked, as long as its plan may change.
create function public.lock_for_syllabus(p_class_id uuid)
returns public.classes
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_class public.classes;
begin
  select * into the_class from public.classes where id = p_class_id for no key update;
  if not found or not public.teaches(the_class.id)
    or not exists (select 1 from public.class_sessions where class_id = the_class.id) then
    raise exception 'not_allowed';
  end if;
  if the_class.grades_published_at is not null then
    raise exception 'syllabus_final';
  end if;
  return the_class;
end;
$$;

-- Trims every line and leaves out the empty ones.
create function public.clean_lines(p_lines text[], p_limit integer)
returns text[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  kept text[];
begin
  select coalesce(array_agg(btrim(line) order by place), '{}') into kept
  from unnest(p_lines) with ordinality as item (line, place)
  where btrim(line) <> '';
  if cardinality(kept) > p_limit then
    raise exception 'too_many_lines';
  end if;
  if exists (select 1 from unnest(kept) as line where length(line) > 500) then
    raise exception 'too_long';
  end if;
  return kept;
end;
$$;

-- p_sessions holds the lectures: [{"number": 1, "topic": "...", "goal": "...", "activity": "..."}].
create function public.save_syllabus(
  p_class_id uuid, p_description text, p_outcomes text[], p_readings text[], p_sessions jsonb, p_is_published boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_class public.classes;
  old public.class_syllabi;
  new_description text := coalesce(btrim(p_description), '');
  new_outcomes text[] := public.clean_lines(p_outcomes, 10);
  new_readings text[] := public.clean_lines(p_readings, 20);
begin
  the_class := public.lock_for_syllabus(p_class_id);
  if jsonb_typeof(p_sessions) is distinct from 'array' or exists (
    select 1 from jsonb_array_elements(p_sessions) item
    where not exists (
      select 1 from public.class_sessions s
      where s.class_id = the_class.id and s.type = 'lecture' and s.number::text = item ->> 'number'
    )
  ) then
    raise exception 'not_found';
  end if;
  if length(new_description) > 2000 or exists (
    select 1 from jsonb_array_elements(p_sessions) item
    where length(item ->> 'topic') > 200 or length(item ->> 'goal') > 500 or length(item ->> 'activity') > 500
  ) then
    raise exception 'too_long';
  end if;

  update public.class_sessions s
  set topic = nullif(btrim(item ->> 'topic'), '')
  from jsonb_array_elements(p_sessions) item
  where s.class_id = the_class.id and s.number::text = item ->> 'number'
    and s.topic is distinct from nullif(btrim(item ->> 'topic'), '');
  insert into public.session_plans (session_id, goal, activity, is_demo)
  select s.id, coalesce(btrim(item ->> 'goal'), ''), coalesce(btrim(item ->> 'activity'), ''), the_class.is_demo
  from jsonb_array_elements(p_sessions) item
  join public.class_sessions s on s.class_id = the_class.id and s.number::text = item ->> 'number'
  on conflict (session_id) do update set goal = excluded.goal, activity = excluded.activity;

  if p_is_published and (
    new_description = '' or cardinality(new_outcomes) = 0 or exists (
      select 1 from public.class_sessions where class_id = the_class.id and type = 'lecture' and topic is null
    )
  ) then
    raise exception 'syllabus_incomplete';
  end if;

  select * into old from public.class_syllabi where class_id = the_class.id;
  insert into public.class_syllabi (class_id, description, outcomes, readings, published_at, is_demo)
  values (
    the_class.id, new_description, new_outcomes, new_readings, case when p_is_published then now() end,
    the_class.is_demo
  )
  on conflict (class_id) do update
  set description = excluded.description, outcomes = excluded.outcomes, readings = excluded.readings,
    published_at = case when p_is_published then coalesce(old.published_at, now()) end, updated_at = now();
  if p_is_published and old.published_at is null then
    perform public.notify_students(the_class.id, 'syllabus_published', '{}', '?tab=syllabus');
  end if;
end;
$$;

-- Starts from the RPS of another class of the same course. It stays a draft, and keeps topics that are filled in.
create function public.copy_syllabus(p_class_id uuid, p_from_class_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_class public.classes;
begin
  the_class := public.lock_for_syllabus(p_class_id);
  if not public.can_read_syllabus(p_from_class_id) or not exists (
    select 1 from public.classes where id = p_from_class_id and course_id = the_class.course_id
  ) then
    raise exception 'not_found';
  end if;
  if exists (select 1 from public.class_syllabi where class_id = the_class.id) then
    raise exception 'syllabus_exists';
  end if;
  insert into public.class_syllabi (class_id, description, outcomes, readings, is_demo)
  select the_class.id, description, outcomes, readings, the_class.is_demo
  from public.class_syllabi where class_id = p_from_class_id;
  update public.class_sessions s
  set topic = other.topic
  from public.class_sessions other
  where s.class_id = the_class.id and s.topic is null
    and other.class_id = p_from_class_id and other.number = s.number and other.topic is not null;
  insert into public.session_plans (session_id, goal, activity, is_demo)
  select s.id, p.goal, p.activity, the_class.is_demo
  from public.session_plans p
  join public.class_sessions other on other.id = p.session_id and other.class_id = p_from_class_id
  join public.class_sessions s on s.class_id = the_class.id and s.number = other.number
  on conflict (session_id) do nothing;
end;
$$;

-- Rubrics --------------------------------------------------------------------------------------------

-- Replaces the whole rubric: [{"title": "...", "description": "...", "points": 40}]. An empty list removes it.
create function public.save_rubric(p_assignment_id uuid, p_criteria jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_assignment public.assignments;
begin
  select * into the_assignment from public.assignments where id = p_assignment_id for update;
  if not found or not public.teaches(the_assignment.class_id) then
    raise exception 'not_allowed';
  end if;
  if the_assignment.scores_published_at is not null or exists (
    select 1 from public.submission_reviews r
    join public.submissions b on b.id = r.submission_id
    where b.assignment_id = the_assignment.id
  ) then
    raise exception 'rubric_in_use';
  end if;
  if jsonb_typeof(p_criteria) is distinct from 'array' or jsonb_array_length(p_criteria) = 1
    or jsonb_array_length(p_criteria) > 8 then
    raise exception 'rubric_count';
  end if;
  if exists (select 1 from jsonb_array_elements(p_criteria) item where coalesce(btrim(item ->> 'title'), '') = '') then
    raise exception 'criterion_required';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_criteria) item
    where length(item ->> 'title') > 100 or length(item ->> 'description') > 500
  ) then
    raise exception 'too_long';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_criteria) item where coalesce(item ->> 'points', '') !~ '^[1-9]\d{0,2}$'
  ) or (select sum((item ->> 'points')::integer) from jsonb_array_elements(p_criteria) item) <> 100 then
    raise exception 'rubric_total';
  end if;

  delete from public.rubric_criteria where assignment_id = the_assignment.id;
  insert into public.rubric_criteria (assignment_id, number, title, description, points, is_demo)
  select the_assignment.id, place, btrim(item ->> 'title'), coalesce(btrim(item ->> 'description'), ''),
    (item ->> 'points')::integer, the_assignment.is_demo
  from jsonb_array_elements(p_criteria) with ordinality as list (item, place);
end;
$$;

-- The sum of the points by criterion: {"<id>": 25}. Null for an assignment without a rubric.
create function public.rubric_total(p_assignment_id uuid, p_points jsonb)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.rubric_criteria where assignment_id = p_assignment_id) then
    -- The page still showed a rubric that is gone.
    if p_points is not null then
      raise exception 'not_found';
    end if;
    return null;
  end if;
  if jsonb_typeof(p_points) is distinct from 'object' or exists (
    select 1
    from (select * from public.rubric_criteria where assignment_id = p_assignment_id) c
    full join jsonb_each(p_points) item on item.key = c.id::text
    where c.id is null or item.key is null or jsonb_typeof(item.value) <> 'number'
  ) then
    raise exception 'invalid_points';
  end if;
  if exists (
    select 1 from public.rubric_criteria c
    where c.assignment_id = p_assignment_id and (p_points ->> c.id::text)::numeric not between 0 and c.points
  ) then
    raise exception 'invalid_points';
  end if;
  return (
    select sum(round((p_points ->> c.id::text)::numeric, 2))
    from public.rubric_criteria c where c.assignment_id = p_assignment_id
  );
end;
$$;

create function public.save_rubric_scores(p_review_ids uuid[], p_points jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.rubric_scores (review_id, criterion_id, points, is_demo)
  select r.id, item.key::uuid, round(item.value::numeric, 2), r.is_demo
  from public.submission_reviews r
  cross join jsonb_each_text(p_points) item
  where r.id = any (p_review_ids) and p_points is not null
  on conflict (review_id, criterion_id) do update set points = excluded.points;
$$;

-- The same as before, with points for work that has a rubric. The assignment is locked first, so its rubric cannot
-- change while the points are added up.
drop function public.review_submission(uuid, numeric, text);
create function public.review_submission(
  p_submission_id uuid, p_score numeric, p_feedback text, p_points jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_submission public.submissions;
  new_score numeric;
  saved_id uuid;
begin
  perform 1 from public.assignments
  where id = (select assignment_id from public.submissions where id = p_submission_id) for share;
  select * into the_submission from public.submissions where id = p_submission_id for update;
  if not found or not public.teaches_assignment(the_submission.assignment_id) then
    raise exception 'not_allowed';
  end if;
  new_score := coalesce(public.rubric_total(the_submission.assignment_id, p_points), p_score);
  if new_score is null or new_score not between 0 and 100 then
    raise exception 'invalid_score';
  end if;
  insert into public.submission_reviews (submission_id, score, feedback, reviewed_by, is_demo)
  values (
    the_submission.id, new_score, coalesce(btrim(p_feedback), ''),
    (select id from public.lecturers where profile_id = public.current_profile_id()), the_submission.is_demo
  )
  on conflict (submission_id) do update
  set score = excluded.score, feedback = excluded.feedback, reviewed_by = excluded.reviewed_by
  returning id into saved_id;
  perform public.save_rubric_scores(array[saved_id], p_points);
end;
$$;

-- One score and one feedback for a group. p_scores holds the exceptions, by student: {"<id>": 75}. With a rubric
-- everyone keeps the points of the group, also those with another score.
drop function public.review_group(uuid, numeric, text, jsonb);
create function public.review_group(
  p_group_id uuid, p_score numeric, p_feedback text, p_scores jsonb, p_points jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_group public.project_groups;
  new_score numeric;
  saved_ids uuid[];
begin
  perform 1 from public.assignments
  where id = (select assignment_id from public.project_groups where id = p_group_id) for share;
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
  new_score := coalesce(public.rubric_total(the_group.assignment_id, p_points), p_score);
  if new_score is null or new_score not between 0 and 100 or exists (
    select 1 from jsonb_each_text(coalesce(p_scores, '{}')) item where item.value::numeric not between 0 and 100
  ) then
    raise exception 'invalid_score';
  end if;

  with saved as (
    insert into public.submission_reviews (submission_id, score, feedback, reviewed_by, is_demo)
    select b.id, coalesce((p_scores ->> m.student_id::text)::numeric, new_score), coalesce(btrim(p_feedback), ''),
      (select id from public.lecturers where profile_id = public.current_profile_id()), b.is_demo
    from public.project_group_members m
    join public.submissions b on b.assignment_id = m.assignment_id and b.student_id = m.student_id
    where m.group_id = p_group_id
    on conflict (submission_id) do update
    set score = excluded.score, feedback = excluded.feedback, reviewed_by = excluded.reviewed_by
    returning id
  )
  select array_agg(id) into saved_ids from saved;
  perform public.save_rubric_scores(saved_ids, p_points);
end;
$$;

revoke all on function
  public.can_read_syllabus(uuid), public.class_syllabus(uuid), public.lock_for_syllabus(uuid),
  public.clean_lines(text[], integer), public.save_syllabus(uuid, text, text[], text[], jsonb, boolean),
  public.copy_syllabus(uuid, uuid), public.save_rubric(uuid, jsonb), public.rubric_total(uuid, jsonb),
  public.save_rubric_scores(uuid[], jsonb), public.review_submission(uuid, numeric, text, jsonb),
  public.review_group(uuid, numeric, text, jsonb, jsonb)
from public, anon, authenticated;

grant execute on function
  public.class_syllabus(uuid), public.save_syllabus(uuid, text, text[], text[], jsonb, boolean),
  public.copy_syllabus(uuid, uuid), public.save_rubric(uuid, jsonb),
  public.review_submission(uuid, numeric, text, jsonb), public.review_group(uuid, numeric, text, jsonb, jsonb)
to authenticated, service_role;
