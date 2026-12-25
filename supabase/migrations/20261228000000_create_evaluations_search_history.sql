-- Anonymous course evaluation, search for classes and people, and the history of grade and attendance changes.

-- Who has answered, and nothing about the answers.
create table public.evaluation_receipts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  unique (class_id, student_id)
);
create index on public.evaluation_receipts (student_id);

-- The answers, and nothing about who gave them. There is no created_at on purpose: the moment would lead to the
-- receipt, and so to the student. Never add a student, a time, or an order to this table.
create table public.evaluation_responses (
  id uuid primary key default gen_random_uuid(),
  is_demo boolean not null default false,
  class_id uuid not null references public.classes (id) on delete cascade,
  preparation integer not null check (preparation between 1 and 5),
  clarity integer not null check (clarity between 1 and 5),
  punctuality integer not null check (punctuality between 1 and 5),
  fairness integer not null check (fairness between 1 and 5),
  support integer not null check (support between 1 and 5)
);
create index on public.evaluation_responses (class_id);

-- Nobody who signs in may read these tables, not even an admin. The functions below give out totals only.
do $$
declare
  t text;
begin
  foreach t in array array['evaluation_receipts', 'evaluation_responses'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format(
      'create trigger guard_demo_rows before insert or update or delete on public.%I
         for each row execute function public.guard_demo_rows()', t);
  end loop;
end;
$$;

-- Course evaluation ---------------------------------------------------------------------------------

-- From the end of the last lecture, or once grades are published, until the end of the next semester.
-- A thesis has no lectures to judge. Internal.
create function public.evaluation_is_open(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.classes c
    join public.courses co on co.id = c.course_id and co.kind = 'regular'
    join public.semesters se on se.id = c.semester_id
    join public.semesters active on active.is_active
    where c.id = p_class_id
      and se.starts_on <= active.starts_on
      and not exists (
        select 1 from public.semesters between_them
        where between_them.starts_on > se.starts_on and between_them.starts_on < active.starts_on
      )
      and (
        c.grades_published_at is not null
        or (
          select max(s.ends_at) from public.class_sessions s
          where s.class_id = c.id and s.type = 'lecture' and s.status = 'scheduled'
        ) <= now()
      )
  );
$$;

-- The classes that the signed-in student can still evaluate.
create function public.my_open_evaluations()
returns table (
  class_id uuid, course jsonb, code text, section text, lecturer_name text, semester_id uuid, academic_year text,
  term public.semester_term
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, co.name, co.code, c.section, lp.full_name, se.id, se.academic_year, se.term
  from public.students s
  join public.enrollments e on e.student_id = s.id
  join public.classes c on c.id = e.class_id
  join public.courses co on co.id = c.course_id
  join public.semesters se on se.id = c.semester_id
  join public.lecturers l on l.id = c.lecturer_id
  join public.profiles lp on lp.id = l.profile_id
  where s.profile_id = public.current_profile_id()
    and not exists (
      select 1 from public.evaluation_receipts r where r.class_id = c.id and r.student_id = s.id
    )
    and public.evaluation_is_open(c.id)
  order by se.starts_on, co.code;
$$;

-- Saves the answers and, apart from them, that this student has answered. Once per class.
create function public.submit_evaluation(
  p_class_id uuid, p_preparation integer, p_clarity integer, p_punctuality integer, p_fairness integer,
  p_support integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_student_id uuid;
  class_is_demo boolean;
  answer integer;
begin
  select e.student_id, c.is_demo into the_student_id, class_is_demo
  from public.enrollments e
  join public.students s on s.id = e.student_id
  join public.classes c on c.id = e.class_id
  where e.class_id = p_class_id and s.profile_id = public.current_profile_id();
  if not found then
    raise exception 'not_allowed';
  end if;
  if not public.evaluation_is_open(p_class_id) then
    raise exception 'evaluation_closed';
  end if;
  foreach answer in array array[p_preparation, p_clarity, p_punctuality, p_fairness, p_support] loop
    if answer is null or answer not between 1 and 5 then
      raise exception 'evaluation_incomplete';
    end if;
  end loop;

  -- The unique key also stops two requests that arrive together.
  insert into public.evaluation_receipts (class_id, student_id, is_demo)
  values (p_class_id, the_student_id, class_is_demo)
  on conflict (class_id, student_id) do nothing;
  if not found then
    raise exception 'evaluation_answered';
  end if;
  insert into public.evaluation_responses (
    class_id, is_demo, preparation, clarity, punctuality, fairness, support
  )
  values (p_class_id, class_is_demo, p_preparation, p_clarity, p_punctuality, p_fairness, p_support);
end;
$$;

-- Averages for the lecturer of the class and admins. They stay empty below 5 answers, and until grades are
-- published, so that no answer can change a grade. How many answered is always shown.
create function public.evaluation_results()
returns table (
  class_id uuid, course jsonb, code text, section text, lecturer_name text, semester_id uuid, academic_year text,
  term public.semester_term, starts_on date, students integer, responses integer, is_published boolean,
  preparation numeric, clarity numeric, punctuality numeric, fairness numeric, support numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  with allowed as (
    select c.id, c.course_id, c.semester_id, c.lecturer_id, c.section, c.grades_published_at is not null as published
    from public.classes c
    where coalesce(public.current_role_name() = 'admin', false) or public.teaches(c.id)
  ),
  totals as (
    select r.class_id, count(*)::integer as answers,
      avg(r.preparation) as preparation, avg(r.clarity) as clarity, avg(r.punctuality) as punctuality,
      avg(r.fairness) as fairness, avg(r.support) as support
    from public.evaluation_responses r
    group by r.class_id
  )
  select a.id, co.name, co.code, a.section, lp.full_name, se.id, se.academic_year, se.term, se.starts_on,
    (select count(*)::integer from public.enrollments e where e.class_id = a.id),
    coalesce(t.answers, 0), a.published,
    case when v.is_visible then round(t.preparation, 1) end,
    case when v.is_visible then round(t.clarity, 1) end,
    case when v.is_visible then round(t.punctuality, 1) end,
    case when v.is_visible then round(t.fairness, 1) end,
    case when v.is_visible then round(t.support, 1) end
  from allowed a
  join public.courses co on co.id = a.course_id
  join public.semesters se on se.id = a.semester_id
  join public.lecturers l on l.id = a.lecturer_id
  join public.profiles lp on lp.id = l.profile_id
  left join totals t on t.class_id = a.id
  cross join lateral (select a.published and coalesce(t.answers, 0) >= 5 as is_visible) v
  where t.answers > 0 or public.evaluation_is_open(a.id)
  order by se.starts_on desc, co.code, a.section;
$$;

-- Search --------------------------------------------------------------------------------------------

-- Classes and people that the caller has a page for. Each role finds only what it may already open, so this gives
-- away nothing new. Student numbers are for lecturers and admins. At most 6 classes and 8 people.
create function public.search_app(p_query text)
returns table (
  kind text, id uuid, name text, number text, course jsonb, code text, section text, class_id uuid,
  academic_year text, term public.semester_term
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.current_profile_id();
  my_role public.user_role := public.current_role_name();
  wanted text := lower(btrim(p_query));
begin
  if me is null or my_role is null or wanted is null or length(wanted) not between 2 and 100 then
    return;
  end if;

  return query
    select 'class'::text, c.id, lp.full_name, null::text, co.name, co.code, c.section, c.id, se.academic_year, se.term
    from public.classes c
    join public.courses co on co.id = c.course_id
    join public.semesters se on se.id = c.semester_id
    join public.lecturers l on l.id = c.lecturer_id
    join public.profiles lp on lp.id = l.profile_id
    where (
        my_role = 'admin'
        or (my_role = 'lecturer' and l.profile_id = me)
        or (my_role = 'student' and exists (
          select 1 from public.enrollments e
          join public.students s on s.id = e.student_id
          where e.class_id = c.id and s.profile_id = me
        ))
      )
      -- position() instead of like, so % and _ have no special meaning.
      and position(
        wanted in lower(concat_ws(' ', co.code, co.name ->> 'id', co.name ->> 'en', co.name ->> 'zh', lp.full_name))
      ) > 0
    order by se.is_active desc, se.starts_on desc, co.code, c.section
    limit 6;

  if my_role = 'admin' then
    return query
      select hit.* from (
        select 'student'::text, s.id, p.full_name, s.nim, null::jsonb, null::text, null::text, null::uuid,
          null::text, null::public.semester_term
        from public.students s
        join public.profiles p on p.id = s.profile_id
        where position(wanted in lower(p.full_name || ' ' || s.nim)) > 0
        union all
        select 'lecturer'::text, l.id, p.full_name, l.nidn, null::jsonb, null::text, null::text, null::uuid,
          null::text, null::public.semester_term
        from public.lecturers l
        join public.profiles p on p.id = l.profile_id
        where position(wanted in lower(p.full_name || ' ' || l.nidn)) > 0
      ) as hit (kind, id, name, number, course, code, section, class_id, academic_year, term)
      order by hit.name
      limit 8;
  elsif my_role = 'lecturer' then
    -- Their advisees, and the students of this semester's classes.
    return query
      select case when s.advisor_id = me_lecturer.id then 'advisee' else 'classmate' end, s.id, p.full_name, s.nim,
        shared.course, shared.code, shared.section, shared.class_id, null::text, null::public.semester_term
      from public.lecturers me_lecturer
      cross join public.students s
      join public.profiles p on p.id = s.profile_id
      left join lateral (
        select co.name as course, co.code, c.section, c.id as class_id
        from public.enrollments e
        join public.classes c on c.id = e.class_id and c.lecturer_id = me_lecturer.id
        join public.courses co on co.id = c.course_id
        join public.semesters se on se.id = c.semester_id and se.is_active
        where e.student_id = s.id
        order by co.code
        limit 1
      ) shared on true
      where me_lecturer.profile_id = me
        and (s.advisor_id = me_lecturer.id or shared.class_id is not null)
        and position(wanted in lower(p.full_name || ' ' || s.nim)) > 0
      order by p.full_name
      limit 8;
  elsif my_role = 'student' then
    -- Classmates of this semester, by name only.
    return query
      select 'classmate'::text, hit.student_id, hit.full_name, null::text, hit.course, hit.code, hit.section,
        hit.class_id, null::text, null::public.semester_term
      from (
        select distinct on (other.id) other.id as student_id, p.full_name, co.name as course, co.code, c.section,
          c.id as class_id
        from public.students own
        join public.enrollments mine on mine.student_id = own.id
        join public.classes c on c.id = mine.class_id
        join public.semesters se on se.id = c.semester_id and se.is_active
        join public.courses co on co.id = c.course_id
        join public.enrollments theirs on theirs.class_id = c.id and theirs.student_id <> own.id
        join public.students other on other.id = theirs.student_id
        join public.profiles p on p.id = other.profile_id
        where own.profile_id = me and position(wanted in lower(p.full_name)) > 0
        order by other.id, co.code
      ) hit
      order by hit.full_name
      limit 8;
  end if;
end;
$$;

-- Change history ------------------------------------------------------------------------------------

-- What happened to grades and attendance, newest first, 20 at a time. Admins only. The student and the class are
-- found from the row that was changed, and stay empty when that row is gone.
create function public.change_history(p_kind text, p_query text, p_page integer)
returns table (
  id uuid, happened_at timestamptz, action text, actor_name text, before jsonb, after jsonb, reason text,
  student_name text, nim text, class_id uuid, course jsonb, code text, section text, session_number integer,
  total integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  wanted text := lower(btrim(coalesce(p_query, '')));
begin
  perform public.require_admin();
  return query
    with changes as (
      select a.*,
        case when a.entity = 'attendance' then (a.after ->> 'session_id')::uuid end as session_id,
        case when a.entity = 'attendance' then (a.after ->> 'student_id')::uuid end as attendance_student_id
      from public.audit_logs a
      where (
          p_kind in ('all', 'attendance') and a.action = 'attendance_corrected'
        )
        or (
          p_kind in ('all', 'grades')
          and a.action in ('grade_changed', 'grades_published', 'grades_reopened', 'thesis_graded')
        )
    ),
    named as (
      select ch.id, ch.created_at, ch.action, ap.full_name as actor, ch.before, ch.after, ch.reason,
        sp.full_name as student, s.nim, c.id as class_id, co.name as course, co.code, c.section, cs.number
      from changes ch
      join public.profiles ap on ap.id = ch.actor_id
      left join public.class_sessions cs on cs.id = ch.session_id
      left join public.grades g on ch.entity = 'grade' and g.id = ch.entity_id
      left join public.enrollments e on e.id = g.enrollment_id
      left join public.theses th on ch.entity = 'thesis' and th.id = ch.entity_id
      left join public.classes c
        on c.id = coalesce(cs.class_id, e.class_id, case when ch.entity = 'class' then ch.entity_id end)
      left join public.courses co on co.id = c.course_id
      left join public.students s on s.id = coalesce(ch.attendance_student_id, e.student_id, th.student_id)
      left join public.profiles sp on sp.id = s.profile_id
    )
    select n.id, n.created_at, n.action, n.actor, n.before, n.after, n.reason, n.student, n.nim, n.class_id, n.course,
      n.code, n.section, n.number, (count(*) over ())::integer
    from named n
    where wanted = '' or position(
      wanted in lower(concat_ws(
        ' ', n.actor, n.student, n.nim, n.code, n.course ->> 'id', n.course ->> 'en', n.course ->> 'zh'
      ))
    ) > 0
    order by n.created_at desc, n.id
    limit 20 offset 20 * (greatest(coalesce(p_page, 1), 1) - 1);
end;
$$;
create index on public.audit_logs (created_at desc);

-- Who may call what ----------------------------------------------------------------------------------

revoke all on function
  public.evaluation_is_open(uuid), public.my_open_evaluations(),
  public.submit_evaluation(uuid, integer, integer, integer, integer, integer), public.evaluation_results(),
  public.search_app(text), public.change_history(text, text, integer)
from public, anon, authenticated;

grant execute on function
  public.my_open_evaluations(), public.submit_evaluation(uuid, integer, integer, integer, integer, integer),
  public.evaluation_results(), public.search_app(text), public.change_history(text, text, integer)
to authenticated, service_role;
