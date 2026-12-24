-- Final grades with weights, exam seats, and class analytics.

-- Exam seats -----------------------------------------------------------------------------------------

create table public.exam_seats (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  session_id uuid not null references public.class_sessions (id) on delete cascade,
  student_id uuid not null references public.students (id),
  seat_number integer not null check (seat_number > 0),
  unique (session_id, student_id),
  unique (session_id, seat_number)
);
create index on public.exam_seats (student_id);

alter table public.exam_seats enable row level security;
revoke all on public.exam_seats from anon, authenticated;
grant select on public.exam_seats to authenticated;
grant all on public.exam_seats to service_role;
create trigger guard_demo_rows before insert or update or delete on public.exam_seats
  for each row execute function public.guard_demo_rows();

create policy "Own, lecturer of the class, admin" on public.exam_seats for select to authenticated
  using (
    (select public.current_role_name()) = 'admin'
    or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
    or public.teaches_session(session_id)
  );

-- Gives everyone without a seat the next free one, in a random order. Seats that exist never change.
create function public.assign_exam_seats(p_semester_id uuid, p_type public.session_type)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  given uuid[];
begin
  perform public.require_admin();
  if p_type is null or p_type = 'lecture' then
    raise exception 'not_allowed';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('exam_seats', 0));

  with used as (
    select x.session_id, max(x.seat_number) as highest from public.exam_seats x group by x.session_id
  ), waiting as (
    select s.id as session_id, e.student_id, s.is_demo or e.is_demo as is_demo,
      row_number() over (partition by s.id order by random()) as place
    from public.class_sessions s
    join public.classes c on c.id = s.class_id
    join public.enrollments e on e.class_id = c.id
    where c.semester_id = p_semester_id and s.type = p_type and s.status = 'scheduled' and s.ends_at > now()
      and not exists (
        select 1 from public.exam_seats x where x.session_id = s.id and x.student_id = e.student_id
      )
  ), added as (
    insert into public.exam_seats (session_id, student_id, seat_number, is_demo)
    select w.session_id, w.student_id, coalesce(u.highest, 0) + w.place, w.is_demo
    from waiting w
    left join used u on u.session_id = w.session_id
    returning student_id
  )
  select array_agg(student_id) into given from added;

  -- One notification for each student, however many exams they have.
  perform public.notify_person(
    s.profile_id, s.is_demo or p.is_demo_account, 'exam_seats', jsonb_build_object('type', p_type), '/student/exams'
  )
  from public.students s
  join public.profiles p on p.id = s.profile_id
  where s.id = any (given);
  return coalesce(cardinality(given), 0);
end;
$$;

-- Grades ---------------------------------------------------------------------------------------------

-- The same scale as src/lib/academic/grades.ts. A test compares them.
create function public.grade_for(p_score numeric)
returns table (letter text, points numeric)
language sql
immutable
set search_path = ''
as $$
  select g.letter, g.points
  from (values
    ('A', 85, 4.0), ('A-', 80, 3.7), ('B+', 75, 3.3), ('B', 70, 3.0), ('B-', 65, 2.7),
    ('C+', 60, 2.3), ('C', 55, 2.0), ('D', 40, 1.0), ('E', 0, 0.0)
  ) as g (letter, lowest, points)
  where p_score >= g.lowest
  order by g.lowest desc
  limit 1;
$$;

-- Absences in lectures only. Approved leave is not an absence.
create function public.lecture_absences(p_class_id uuid, p_student_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.attendance a
  join public.class_sessions s on s.id = a.session_id
  where s.class_id = p_class_id and s.type = 'lecture' and a.student_id = p_student_id and a.status = 'absent';
$$;

-- Internal: the class, locked, if the caller teaches it and its grades are still open.
create function public.lock_gradable_class(p_class_id uuid)
returns public.classes
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_class public.classes;
begin
  select c.* into the_class
  from public.classes c
  join public.courses co on co.id = c.course_id
  where c.id = p_class_id and co.kind = 'regular'
  for update of c;
  if not found or not public.teaches(p_class_id) then
    raise exception 'not_allowed';
  end if;
  if the_class.grades_published_at is not null then
    raise exception 'grades_published';
  end if;
  return the_class;
end;
$$;

create function public.set_class_weights(p_class_id uuid, p_assignment integer, p_uts integer, p_uas integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_gradable_class(p_class_id);
  if p_assignment is null or p_uts is null or p_uas is null or least(p_assignment, p_uts, p_uas) < 0
    or p_assignment + p_uts + p_uas <> 100 then
    raise exception 'weights_not_100';
  end if;
  update public.classes
  set weight_assignment = p_assignment, weight_uts = p_uts, weight_uas = p_uas
  where id = p_class_id;
end;
$$;

-- Admins may change classes directly, but a published grade must keep the weights it was made with.
create function public.keep_published_weights()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'grades_published';
end;
$$;
create trigger keep_published_weights before update on public.classes
  for each row
  when (
    old.grades_published_at is not null and new.grades_published_at is not null
    and (old.weight_assignment, old.weight_uts, old.weight_uas)
      is distinct from (new.weight_assignment, new.weight_uts, new.weight_uas)
  )
  execute function public.keep_published_weights();

-- p_scores: [{"student_id", "assignment", "uts", "uas"}]. A part that is null is not entered yet.
create function public.save_grades(p_class_id uuid, p_scores jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item record;
  enrollment public.enrollments;
  old public.grades;
  saved public.grades;
begin
  perform public.lock_gradable_class(p_class_id);
  if jsonb_typeof(p_scores) is distinct from 'array' then
    raise exception 'invalid_score';
  end if;
  for item in
    select * from jsonb_to_recordset(p_scores) as x (student_id uuid, assignment numeric, uts numeric, uas numeric)
  loop
    if not (
      coalesce(item.assignment, 0) between 0 and 100
      and coalesce(item.uts, 0) between 0 and 100
      and coalesce(item.uas, 0) between 0 and 100
    ) then
      raise exception 'invalid_score';
    end if;
    select * into enrollment from public.enrollments e
    where e.class_id = p_class_id and e.student_id = item.student_id;
    if not found then
      raise exception 'not_allowed';
    end if;

    select * into old from public.grades g where g.enrollment_id = enrollment.id;
    insert into public.grades as g (enrollment_id, assignment_score, uts_score, uas_score, is_demo)
    values (enrollment.id, item.assignment, item.uts, item.uas, enrollment.is_demo)
    on conflict (enrollment_id) do update
      set assignment_score = excluded.assignment_score, uts_score = excluded.uts_score, uas_score = excluded.uas_score
    returning g.* into saved;

    -- A final score means the grade was published before, and an admin reopened it.
    if old.final_score is not null
      and (old.assignment_score, old.uts_score, old.uas_score)
        is distinct from (saved.assignment_score, saved.uts_score, saved.uas_score) then
      perform public.write_audit(
        'grade_changed', 'grade', saved.id,
        jsonb_build_object('assignment', old.assignment_score, 'uts', old.uts_score, 'uas', old.uas_score),
        jsonb_build_object('assignment', saved.assignment_score, 'uts', saved.uts_score, 'uas', saved.uas_score),
        null, saved.is_demo
      );
    end if;
  end loop;
end;
$$;

-- Calculates every final grade, locks them, and tells the students.
create function public.publish_grades(p_class_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_class public.classes := public.lock_gradable_class(p_class_id);
begin
  if not exists (select 1 from public.enrollments e where e.class_id = p_class_id) then
    raise exception 'nothing_to_publish';
  end if;

  -- More than 3 absences: the student could not sit the UAS. The other scores still count.
  insert into public.grades as g (enrollment_id, uas_score, is_demo)
  select e.id, 0, e.is_demo
  from public.enrollments e
  where e.class_id = p_class_id and public.lecture_absences(p_class_id, e.student_id) > 3
  on conflict (enrollment_id) do update set uas_score = 0;

  if exists (
    select 1
    from public.enrollments e
    left join public.grades g on g.enrollment_id = e.id
    where e.class_id = p_class_id
      and (g.assignment_score is null or g.uts_score is null or g.uas_score is null)
  ) then
    raise exception 'grades_incomplete';
  end if;

  update public.grades g
  set final_score = result.score, letter = scale.letter, points = scale.points
  from (
    select x.id, round((
      x.assignment_score * the_class.weight_assignment + x.uts_score * the_class.weight_uts
      + x.uas_score * the_class.weight_uas
    ) / 100, 2) as score
    from public.grades x
    join public.enrollments e on e.id = x.enrollment_id
    where e.class_id = p_class_id
  ) as result
  cross join lateral public.grade_for(result.score) as scale
  where g.id = result.id;

  update public.classes set grades_published_at = now() where id = p_class_id;
  perform public.write_audit(
    'grades_published', 'class', p_class_id, null, null, null, the_class.is_demo
  );
  perform public.notify_students(p_class_id, 'grades_published', '{}'::jsonb, '?tab=grades');
end;
$$;

create function public.reopen_grades(p_class_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_class public.classes;
begin
  perform public.require_admin();
  select * into the_class from public.classes where id = p_class_id for update;
  if not found then
    raise exception 'not_allowed';
  end if;
  if coalesce(btrim(p_reason), '') = '' or length(p_reason) > 300 then
    raise exception 'reason_required';
  end if;
  if the_class.grades_published_at is null then
    return;
  end if;
  update public.classes set grades_published_at = null where id = p_class_id;
  perform public.write_audit(
    'grades_reopened', 'class', p_class_id,
    jsonb_build_object('grades_published_at', the_class.grades_published_at), null, p_reason, the_class.is_demo
  );
  perform public.notify_person(
    l.profile_id, the_class.is_demo, 'grades_reopened',
    jsonb_build_object('course', co.name, 'section', the_class.section, 'reason', btrim(p_reason)),
    '/lecturer/classes/' || p_class_id || '?tab=grades'
  )
  from public.lecturers l, public.courses co
  where l.id = the_class.lecturer_id and co.id = the_class.course_id;
end;
$$;

-- With more than 3 absences, a student cannot check in for the UAS either. Everything else is unchanged.
create or replace function public.record_check_in(p_session_id uuid, p_profile_id uuid)
returns table (status public.attendance_status, checked_in_at timestamptz, is_new boolean)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  session public.class_sessions;
  attendance_window public.attendance_windows;
  the_student_id uuid;
  demo boolean;
begin
  select * into session from public.class_sessions s where s.id = p_session_id for share;
  if not found then
    raise exception 'invalid_code';
  end if;
  select st.id, session.is_demo or e.is_demo or p.is_demo_account into the_student_id, demo
  from public.students st
  join public.enrollments e on e.student_id = st.id
  join public.profiles p on p.id = st.profile_id
  where st.profile_id = p_profile_id and e.class_id = session.class_id;
  if the_student_id is null then
    raise exception 'not_enrolled';
  end if;

  select * into attendance_window from public.attendance_windows w where w.session_id = p_session_id for share;
  if not found then
    raise exception 'not_open';
  end if;
  if attendance_window.closed_at is not null or session.status = 'cancelled' or now() >= session.ends_at then
    raise exception 'closed';
  end if;
  if session.type = 'uas' and public.lecture_absences(session.class_id, the_student_id) > 3 then
    raise exception 'uas_blocked';
  end if;

  return query
    insert into public.attendance as a (session_id, student_id, status, checked_in_at, method, is_demo)
    values (
      p_session_id, the_student_id,
      case when now() > attendance_window.late_after then 'late'::public.attendance_status else 'present' end,
      now(), 'qr', demo
    )
    -- Someone with approved leave who comes anyway was there. Nothing else is ever overwritten.
    on conflict (session_id, student_id) do update
      set status = excluded.status, checked_in_at = excluded.checked_in_at, method = excluded.method
      where a.method = 'leave'
    returning a.status, a.checked_in_at, true;
  if not found then
    return query
      select a.status, a.checked_in_at, false
      from public.attendance a
      where a.session_id = p_session_id and a.student_id = the_student_id;
  end if;
end;
$$;

-- KHS and transcript ---------------------------------------------------------------------------------

-- Who the paper is about. For the same people as student_record.
create function public.student_identity(p_student_id uuid)
returns table (
  full_name text, nim text, entry_year integer, program jsonb, faculty jsonb, degree text, advisor text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (
    coalesce(public.current_role_name() = 'admin', false)
    or public.advises(p_student_id)
    or exists (select 1 from public.students s where s.id = p_student_id and s.profile_id = public.current_profile_id())
  ) then
    raise exception 'not_allowed';
  end if;
  return query
    select p.full_name, s.nim, s.entry_year, sp.name, f.name, sp.degree, ap.full_name
    from public.students s
    join public.profiles p on p.id = s.profile_id
    join public.study_programs sp on sp.id = s.study_program_id
    join public.faculties f on f.id = sp.faculty_id
    left join public.lecturers a on a.id = s.advisor_id
    left join public.profiles ap on ap.id = a.profile_id
    where s.id = p_student_id;
end;
$$;

-- Published results of every student the caller advises, one row each, for the warning about a low IPS.
create function public.advisee_results()
returns table (student_id uuid, results jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, coalesce((
    select jsonb_agg(jsonb_build_object(
      'courseId', r.course_id, 'sks', r.sks, 'points', r.points, 'semesterStartsOn', r.starts_on
    ))
    from public.course_results(s.id) r
  ), '[]'::jsonb)
  from public.students s
  join public.lecturers l on l.id = s.advisor_id
  where l.profile_id = public.current_profile_id();
$$;

-- Class analytics ------------------------------------------------------------------------------------

-- Internal: the numbers of one class. Late counts as attended, and approved leave is left out.
create function public.class_totals(p_class_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with size as (
    select count(*) as students from public.enrollments e where e.class_id = p_class_id
  ), due as (
    select a.id, a.due_at from public.assignments a where a.class_id = p_class_id and a.due_at < now()
  ), present as (
    select count(*) filter (where a.status in ('present', 'late')) as attended,
      count(*) filter (where a.status <> 'excused') as expected
    from public.attendance a
    join public.class_sessions s on s.id = a.session_id
    join public.enrollments e on e.class_id = s.class_id and e.student_id = a.student_id
    join public.attendance_windows w on w.session_id = s.id and w.closed_at is not null
    where s.class_id = p_class_id and s.type = 'lecture'
  ), handed_in as (
    select count(*) as on_time
    from public.submissions b
    join due on due.id = b.assignment_id
    join public.enrollments e on e.class_id = p_class_id and e.student_id = b.student_id
    where b.submitted_at <= due.due_at
  ), scores as (
    select round(avg(r.score), 1) as average, count(*) as total
    from public.submission_reviews r
    join public.submissions b on b.id = r.submission_id
    join public.assignments a on a.id = b.assignment_id
    where a.class_id = p_class_id and a.scores_published_at is not null
  )
  select jsonb_build_object(
    'students', size.students, 'attended', present.attended, 'expected', present.expected,
    'onTime', handed_in.on_time, 'toHandIn', size.students * (select count(*) from due),
    'averageScore', scores.average, 'scoreCount', scores.total
  )
  from size, present, handed_in, scores;
$$;

-- Facts about one class. Which facts need attention is decided in src/lib/academic/analytics.ts, once.
create function public.class_analytics(p_class_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  the_class public.classes;
begin
  select * into the_class from public.classes where id = p_class_id;
  if not found or not (public.teaches(p_class_id) or coalesce(public.current_role_name() = 'admin', false)) then
    raise exception 'not_allowed';
  end if;

  return jsonb_build_object(
    'totals', public.class_totals(p_class_id),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', p.full_name, 'nim', s.nim,
        'absences', public.lecture_absences(p_class_id, s.id),
        'attended', marks.attended, 'expected', marks.expected,
        'missing', work.missing, 'averageScore', scores.average, 'scoreCount', scores.total,
        'finalScore', case when the_class.grades_published_at is not null then g.final_score end,
        'letter', case when the_class.grades_published_at is not null then g.letter end
      ) order by p.full_name)
      from public.enrollments e
      join public.students s on s.id = e.student_id
      join public.profiles p on p.id = s.profile_id
      left join public.grades g on g.enrollment_id = e.id
      cross join lateral (
        select count(*) filter (where a.status in ('present', 'late')) as attended,
          count(*) filter (where a.status <> 'excused') as expected
        from public.attendance a
        join public.class_sessions cs on cs.id = a.session_id
        where cs.class_id = p_class_id and cs.type = 'lecture' and a.student_id = s.id
      ) as marks
      cross join lateral (
        select count(*) as missing
        from public.assignments a
        where a.class_id = p_class_id and a.due_at < now() and not exists (
          select 1 from public.submissions b where b.assignment_id = a.id and b.student_id = s.id
        )
      ) as work
      cross join lateral (
        select round(avg(r.score), 1) as average, count(*) as total
        from public.submission_reviews r
        join public.submissions b on b.id = r.submission_id
        join public.assignments a on a.id = b.assignment_id
        where a.class_id = p_class_id and a.scores_published_at is not null and b.student_id = s.id
      ) as scores
      where e.class_id = p_class_id
    ), '[]'::jsonb),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'number', cs.number, 'type', cs.type,
        'present', marks.present, 'late', marks.late, 'excused', marks.excused, 'absent', marks.absent
      ) order by cs.number)
      from public.class_sessions cs
      join public.attendance_windows w on w.session_id = cs.id and w.closed_at is not null
      cross join lateral (
        select count(*) filter (where a.status = 'present') as present,
          count(*) filter (where a.status = 'late') as late,
          count(*) filter (where a.status = 'excused') as excused,
          count(*) filter (where a.status = 'absent') as absent
        from public.attendance a where a.session_id = cs.id
      ) as marks
      where cs.class_id = p_class_id
    ), '[]'::jsonb),
    'assignments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'title', a.title, 'count', scores.total, 'average', scores.average, 'lowest', scores.lowest,
        'highest', scores.highest
      ) order by a.due_at, a.title)
      from public.assignments a
      cross join lateral (
        select count(*) as total, round(avg(r.score), 1) as average, min(r.score) as lowest, max(r.score) as highest
        from public.submission_reviews r
        join public.submissions b on b.id = r.submission_id
        where b.assignment_id = a.id
      ) as scores
      where a.class_id = p_class_id and scores.total > 0
    ), '[]'::jsonb),
    'exams', (
      select jsonb_build_object(
        'uts', jsonb_build_object(
          'count', count(g.uts_score), 'average', round(avg(g.uts_score), 1), 'lowest', min(g.uts_score),
          'highest', max(g.uts_score)
        ),
        'uas', jsonb_build_object(
          'count', count(g.uas_score), 'average', round(avg(g.uas_score), 1), 'lowest', min(g.uas_score),
          'highest', max(g.uas_score)
        )
      )
      from public.enrollments e
      join public.grades g on g.enrollment_id = e.id
      where e.class_id = p_class_id
    ),
    -- Counts only. Who did not open something is never returned.
    'materials', coalesce((
      select jsonb_agg(jsonb_build_object('title', m.title, 'number', cs.number, 'opened', (
        select count(*)
        from public.material_views v
        join public.enrollments e on e.student_id = v.student_id and e.class_id = p_class_id
        where v.material_id = m.id
      )) order by cs.number, m.title)
      from public.materials m
      join public.class_sessions cs on cs.id = m.session_id
      where cs.class_id = p_class_id and m.is_published
    ), '[]'::jsonb),
    'sections', coalesce((
      select jsonb_agg(jsonb_build_object('section', c.section, 'totals', public.class_totals(c.id)) order by c.section)
      from public.classes c
      where c.course_id = the_class.course_id and c.semester_id = the_class.semester_id
        and c.lecturer_id = the_class.lecturer_id and c.id <> p_class_id
    ), '[]'::jsonb)
  );
end;
$$;

-- A message from the lecturer to one student, at most once a day for each class.
create function public.remind_student(p_class_id uuid, p_student_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  person record;
  href constant text := '/student/classes/' || p_class_id || '?tab=attendance';
begin
  if not public.teaches(p_class_id) then
    raise exception 'not_allowed';
  end if;
  select s.profile_id, e.is_demo or p.is_demo_account as is_demo, co.name as course, c.section into person
  from public.enrollments e
  join public.students s on s.id = e.student_id
  join public.profiles p on p.id = s.profile_id
  join public.classes c on c.id = e.class_id
  join public.courses co on co.id = c.course_id
  where e.class_id = p_class_id and e.student_id = p_student_id
  for update of e;
  if not found then
    raise exception 'not_allowed';
  end if;
  if coalesce(btrim(p_note), '') = '' or length(p_note) > 300 then
    raise exception 'note_required';
  end if;
  if exists (
    select 1 from public.notifications n
    where n.profile_id = person.profile_id and n.message_key = 'lecturer_message'
      and n.params ->> 'class_id' = p_class_id::text and n.created_at > now() - interval '1 day'
  ) then
    raise exception 'already_sent';
  end if;
  perform public.notify_person(
    person.profile_id, person.is_demo, 'lecturer_message',
    jsonb_build_object(
      'course', person.course, 'section', person.section, 'note', btrim(p_note), 'class_id', p_class_id
    ),
    href
  );
end;
$$;

-- Who may call what ----------------------------------------------------------------------------------

revoke all on function
  public.assign_exam_seats(uuid, public.session_type), public.grade_for(numeric),
  public.lecture_absences(uuid, uuid), public.lock_gradable_class(uuid),
  public.set_class_weights(uuid, integer, integer, integer), public.keep_published_weights(),
  public.save_grades(uuid, jsonb), public.publish_grades(uuid), public.reopen_grades(uuid, text),
  public.record_check_in(uuid, uuid), public.student_identity(uuid), public.advisee_results(),
  public.class_totals(uuid), public.class_analytics(uuid), public.remind_student(uuid, uuid, text)
from public, anon, authenticated;

grant execute on function
  public.assign_exam_seats(uuid, public.session_type), public.set_class_weights(uuid, integer, integer, integer),
  public.save_grades(uuid, jsonb), public.publish_grades(uuid), public.reopen_grades(uuid, text),
  public.student_identity(uuid), public.advisee_results(), public.class_analytics(uuid),
  public.remind_student(uuid, uuid, text)
to authenticated, service_role;
grant execute on function public.record_check_in(uuid, uuid), public.grade_for(numeric) to service_role;
