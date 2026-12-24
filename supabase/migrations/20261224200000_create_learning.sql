-- Materials, assignments, submissions, announcements, and private files.

create type public.announcement_scope as enum ('class', 'program', 'all');

-- One row per file someone may upload. The server checks the file before it can be used, and Reset
-- uses this list to remove visitors' files.
create table public.file_uploads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  profile_id uuid not null references public.profiles (id),
  bucket text not null check (bucket in ('materials', 'submissions')),
  -- The class of a material or attachment, or the assignment of a submission.
  target_id uuid not null,
  path text not null unique,
  checked_at timestamptz,
  used_at timestamptz
);
create index on public.file_uploads (profile_id, created_at);

-- What hangs under a class goes when the class goes. A class with students cannot be deleted at all.
create table public.materials (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  session_id uuid not null references public.class_sessions (id) on delete cascade,
  title text not null check (btrim(title) <> '' and length(title) <= 200),
  file_path text,
  url text check (url ~ '^https://' and length(url) <= 500),
  is_published boolean not null default false,
  constraint materials_file_or_link check ((file_path is null) <> (url is null))
);
create index on public.materials (session_id);

create table public.material_views (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  material_id uuid not null references public.materials (id) on delete cascade,
  student_id uuid not null references public.students (id),
  first_opened_at timestamptz not null default now(),
  unique (material_id, student_id)
);
create index on public.material_views (student_id);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  class_id uuid not null references public.classes (id) on delete cascade,
  session_id uuid references public.class_sessions (id) on delete set null,
  title text not null check (btrim(title) <> '' and length(title) <= 200),
  instructions text not null default '' check (length(instructions) <= 5000),
  due_at timestamptz not null,
  allow_late boolean not null default false,
  attachment_path text,
  scores_published_at timestamptz
);
create index on public.assignments (class_id, due_at);
create index on public.assignments (session_id);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references public.students (id),
  file_path text not null,
  submitted_at timestamptz not null default now(),
  unique (assignment_id, student_id)
);
create index on public.submissions (student_id);

create table public.submission_reviews (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  submission_id uuid not null unique references public.submissions (id) on delete cascade,
  score numeric(5, 2) not null check (score between 0 and 100),
  feedback text not null default '' check (length(feedback) <= 2000),
  reviewed_by uuid references public.lecturers (id)
);
create index on public.submission_reviews (reviewed_by);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  author_id uuid not null references public.profiles (id),
  scope public.announcement_scope not null,
  class_id uuid references public.classes (id) on delete cascade,
  study_program_id uuid references public.study_programs (id),
  title text not null check (btrim(title) <> '' and length(title) <= 200),
  body text not null check (btrim(body) <> '' and length(body) <= 5000),
  constraint announcements_scope_target check (
    (scope = 'class') = (class_id is not null) and (scope = 'program') = (study_program_id is not null)
  )
);
create index on public.announcements (class_id);
create index on public.announcements (study_program_id);
create index on public.announcements (author_id);
create index on public.announcements (created_at desc);

-- Who may read --------------------------------------------------------------------------------------

create function public.can_read_material(p_session_id uuid, p_is_published boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.class_sessions s
    where s.id = p_session_id
      and (public.teaches(s.class_id) or (p_is_published and public.is_enrolled(s.class_id)))
  );
$$;

create function public.teaches_assignment(p_assignment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assignments a where a.id = p_assignment_id and public.teaches(a.class_id)
  );
$$;

create function public.can_read_review(p_submission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.submissions b
    join public.assignments a on a.id = b.assignment_id
    join public.students s on s.id = b.student_id
    where b.id = p_submission_id
      and (
        public.teaches(a.class_id)
        or (s.profile_id = public.current_profile_id() and a.scores_published_at is not null)
      )
  );
$$;

create function public.studies_in(p_study_program_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.students s
    where s.study_program_id = p_study_program_id and s.profile_id = public.current_profile_id()
  );
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'file_uploads', 'materials', 'material_views', 'assignments', 'submissions', 'submission_reviews', 'announcements'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format(
      'create trigger guard_demo_rows before insert or update or delete on public.%I
         for each row execute function public.guard_demo_rows()', t);
  end loop;
end;
$$;

-- Nobody writes these tables directly, and nobody reads file_uploads or material_views.
grant select on public.materials, public.assignments, public.submissions, public.submission_reviews,
  public.announcements to authenticated;

create policy "Enrolled when published, lecturer of the class, admin" on public.materials for select to authenticated
  using ((select public.current_role_name()) = 'admin' or public.can_read_material(session_id, is_published));

create policy "People in the class, admin" on public.assignments for select to authenticated
  using (
    (select public.current_role_name()) = 'admin' or public.is_enrolled(class_id) or public.teaches(class_id)
  );

create policy "Own, lecturer of the class, admin" on public.submissions for select to authenticated
  using (
    (select public.current_role_name()) = 'admin'
    or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
    or public.teaches_assignment(assignment_id)
  );

create policy "Own when published, lecturer of the class, admin" on public.submission_reviews
  for select to authenticated
  using ((select public.current_role_name()) = 'admin' or public.can_read_review(submission_id));

create policy "Everyone it is for, author, admin" on public.announcements for select to authenticated
  using (
    (select public.current_role_name()) = 'admin'
    or author_id = (select public.current_profile_id())
    or (scope = 'all' and (select public.current_role_name()) is not null)
    or (scope = 'class' and (public.is_enrolled(class_id) or public.teaches(class_id)))
    or (scope = 'program' and public.studies_in(study_program_id))
  );

-- Private files ---------------------------------------------------------------------------------------

-- No storage policies on purpose: only the server can reach these files, after checking who asks.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
select name, name, false, 20971520, array[
  'application/pdf', 'application/zip', 'image/png', 'image/jpeg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
]
from unnest(array['materials', 'submissions']) as name
on conflict (id) do nothing;

-- Whether the signed-in student may hand in now. Raises the reason when not.
create function public.require_can_submit(p_assignment_id uuid)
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

-- Reserves a place for one file. The server turns the path into a short upload link.
create function public.start_upload(p_bucket text, p_target_id uuid, p_extension text)
returns table (upload_id uuid, path text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.current_profile_id();
begin
  if p_extension not in ('pdf', 'docx', 'pptx', 'xlsx', 'zip', 'png', 'jpg') then
    raise exception 'file_type';
  end if;
  if p_bucket = 'materials' then
    if not public.teaches(p_target_id) then
      raise exception 'not_allowed';
    end if;
  elsif p_bucket = 'submissions' then
    perform public.require_can_submit(p_target_id);
  else
    raise exception 'not_allowed';
  end if;

  -- Many visitors share a demo account, so each one has a daily limit.
  if public.is_public_demo_account() then
    perform pg_advisory_xact_lock(hashtextextended('upload:' || me, 0));
    if (
      select count(*) from public.file_uploads u where u.profile_id = me and u.created_at > now() - interval '1 day'
    ) >= 30 then
      raise exception 'upload_limit';
    end if;
  end if;

  return query
    insert into public.file_uploads as u (profile_id, bucket, target_id, path)
    values (me, p_bucket, p_target_id, p_target_id || '/' || me || '/' || gen_random_uuid() || '.' || p_extension)
    returning u.id, u.path;
end;
$$;

-- For the server only, after it has looked at the file itself.
create function public.confirm_upload(p_upload_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.file_uploads set checked_at = now() where id = p_upload_id and used_at is null;
$$;

-- Takes a checked file of the caller, once. Internal.
create function public.use_upload(p_upload_id uuid, p_bucket text, p_target_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_path text;
begin
  update public.file_uploads
  set used_at = now()
  where id = p_upload_id and profile_id = public.current_profile_id() and bucket = p_bucket
    and target_id = p_target_id and checked_at is not null and used_at is null
  returning path into found_path;
  if found_path is null then
    raise exception 'upload_missing';
  end if;
  return found_path;
end;
$$;

-- Notifications for the students of a class, opening a page of that class.
create function public.notify_students(p_class_id uuid, p_message_key text, p_params jsonb, p_page text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (profile_id, is_demo, message_key, params, href)
  select s.profile_id, e.is_demo or p.is_demo_account, p_message_key,
    p_params || jsonb_build_object('course', co.name, 'section', c.section),
    '/student/classes/' || c.id || p_page
  from public.enrollments e
  join public.students s on s.id = e.student_id
  join public.profiles p on p.id = s.profile_id
  join public.classes c on c.id = e.class_id
  join public.courses co on co.id = c.course_id
  where e.class_id = p_class_id;
$$;

-- Materials -------------------------------------------------------------------------------------------

-- Adds a material, or changes one when p_material_id is given. Returns a file that is no longer used.
create function public.save_material(
  p_material_id uuid, p_session_id uuid, p_title text, p_url text, p_upload_id uuid, p_is_published boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_class public.classes;
  old public.materials;
  new_path text;
  new_url text := nullif(btrim(p_url), '');
begin
  select c.* into the_class
  from public.class_sessions s
  join public.classes c on c.id = s.class_id
  where s.id = p_session_id;
  if not found or not public.teaches(the_class.id) then
    raise exception 'not_allowed';
  end if;
  if coalesce(btrim(p_title), '') = '' then
    raise exception 'title_required';
  end if;
  if new_url is not null and p_upload_id is not null then
    raise exception 'file_or_link';
  end if;

  if p_material_id is not null then
    select m.* into old
    from public.materials m
    join public.class_sessions s on s.id = m.session_id
    where m.id = p_material_id and s.class_id = the_class.id
    for update of m;
    if not found then
      raise exception 'not_allowed';
    end if;
  elsif new_url is null and p_upload_id is null then
    raise exception 'file_or_link';
  end if;
  if p_upload_id is not null then
    new_path := public.use_upload(p_upload_id, 'materials', the_class.id);
  end if;

  if p_material_id is null then
    insert into public.materials (session_id, title, file_path, url, is_published, is_demo)
    values (p_session_id, btrim(p_title), new_path, new_url, p_is_published, the_class.is_demo);
  elsif new_path is null and new_url is null then
    update public.materials
    set session_id = p_session_id, title = btrim(p_title), is_published = p_is_published
    where id = old.id;
  else
    update public.materials
    set session_id = p_session_id, title = btrim(p_title), is_published = p_is_published,
      file_path = new_path, url = new_url
    where id = old.id;
  end if;

  if p_is_published and not coalesce(old.is_published, false) then
    perform public.notify_students(
      the_class.id, 'material_published', jsonb_build_object('title', btrim(p_title)), '?tab=materials'
    );
  end if;
  return case when new_path is not null or new_url is not null then old.file_path end;
end;
$$;

create function public.delete_material(p_material_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  old public.materials;
begin
  select m.* into old from public.materials m where m.id = p_material_id for update;
  if not found or not exists (
    select 1 from public.class_sessions s where s.id = old.session_id and public.teaches(s.class_id)
  ) then
    raise exception 'not_allowed';
  end if;
  delete from public.materials where id = old.id;
  return old.file_path;
end;
$$;

-- Remembers the first time a student opened a material. Does nothing for everyone else.
create function public.record_material_view(p_material_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.material_views (material_id, student_id, is_demo)
  select m.id, st.id, m.is_demo
  from public.materials m
  join public.class_sessions s on s.id = m.session_id
  join public.enrollments e on e.class_id = s.class_id
  join public.students st on st.id = e.student_id
  where m.id = p_material_id and m.is_published and st.profile_id = public.current_profile_id()
  on conflict (material_id, student_id) do nothing;
$$;

-- Assignments -----------------------------------------------------------------------------------------

-- Adds an assignment, or changes one when p_assignment_id is given.
create function public.save_assignment(
  p_assignment_id uuid, p_class_id uuid, p_session_id uuid, p_title text, p_instructions text,
  p_due_at timestamptz, p_allow_late boolean, p_upload_id uuid, p_remove_attachment boolean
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
  if p_upload_id is not null then
    new_path := public.use_upload(p_upload_id, 'materials', the_class.id);
  end if;

  if p_assignment_id is null then
    insert into public.assignments (
      class_id, session_id, title, instructions, due_at, allow_late, attachment_path, is_demo
    )
    values (
      the_class.id, p_session_id, btrim(p_title), coalesce(btrim(p_instructions), ''), p_due_at, p_allow_late,
      new_path, the_class.is_demo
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
      attachment_path = case when new_path is null and not p_remove_attachment then old.attachment_path else new_path end
    where id = old.id;
  end if;
  return query
    select saved_id, case when new_path is not null or p_remove_attachment then old.attachment_path end;
end;
$$;

-- Work that students handed in is never thrown away.
create function public.delete_assignment(p_assignment_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  old public.assignments;
begin
  select * into old from public.assignments where id = p_assignment_id for update;
  if not found or not public.teaches(old.class_id) then
    raise exception 'not_allowed';
  end if;
  if exists (select 1 from public.submissions where assignment_id = old.id) then
    raise exception 'has_submissions';
  end if;
  delete from public.assignments where id = old.id;
  return old.attachment_path;
end;
$$;

-- Hands in a file, or replaces it before the deadline. Returns a file that is no longer used.
create function public.submit_assignment(p_assignment_id uuid, p_upload_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_assignment public.assignments;
  me uuid;
  old public.submissions;
  new_path text;
begin
  the_assignment := public.require_can_submit(p_assignment_id);
  select id into me from public.students where profile_id = public.current_profile_id();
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
end;
$$;

create function public.review_submission(p_submission_id uuid, p_score numeric, p_feedback text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_submission public.submissions;
begin
  select * into the_submission from public.submissions where id = p_submission_id for update;
  if not found or not public.teaches_assignment(the_submission.assignment_id) then
    raise exception 'not_allowed';
  end if;
  if p_score is null or p_score < 0 or p_score > 100 then
    raise exception 'invalid_score';
  end if;
  insert into public.submission_reviews (submission_id, score, feedback, reviewed_by, is_demo)
  values (
    the_submission.id, p_score, coalesce(btrim(p_feedback), ''),
    (select id from public.lecturers where profile_id = public.current_profile_id()), the_submission.is_demo
  )
  on conflict (submission_id) do update
  set score = excluded.score, feedback = excluded.feedback, reviewed_by = excluded.reviewed_by;
end;
$$;

-- Shows scores and feedback to the students. Pressing it twice changes nothing.
create function public.publish_scores(p_assignment_id uuid)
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
  if the_assignment.scores_published_at is not null then
    return;
  end if;
  if now() <= the_assignment.due_at then
    raise exception 'deadline_not_passed';
  end if;
  if not exists (
    select 1
    from public.submission_reviews r
    join public.submissions b on b.id = r.submission_id
    where b.assignment_id = the_assignment.id
  ) then
    raise exception 'nothing_to_publish';
  end if;
  update public.assignments set scores_published_at = now() where id = the_assignment.id;
  perform public.notify_students(
    the_assignment.class_id, 'scores_published', jsonb_build_object('title', the_assignment.title),
    '/assignments/' || the_assignment.id
  );
end;
$$;

-- Announcements ---------------------------------------------------------------------------------------

-- Lecturers write to their own classes. Admins write to a class, a study program, or everyone.
create function public.post_announcement(
  p_scope public.announcement_scope, p_class_id uuid, p_study_program_id uuid, p_title text, p_body text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.current_profile_id();
  is_admin boolean := coalesce(public.current_role_name() = 'admin', false);
  demo boolean := public.is_public_demo_account();
  saved_id uuid;
begin
  if not is_admin and not (p_scope = 'class' and public.teaches(p_class_id)) then
    raise exception 'not_allowed';
  end if;
  if coalesce(btrim(p_title), '') = '' then
    raise exception 'title_required';
  end if;
  if coalesce(btrim(p_body), '') = '' then
    raise exception 'body_required';
  end if;
  if p_scope = 'class' then
    select c.is_demo or demo into demo from public.classes c where c.id = p_class_id;
  elsif p_scope = 'program' then
    select s.is_demo or demo into demo from public.study_programs s where s.id = p_study_program_id;
  end if;
  if demo is null then
    raise exception 'not_found';
  end if;

  insert into public.announcements (author_id, scope, class_id, study_program_id, title, body, is_demo)
  values (
    me, p_scope, case when p_scope = 'class' then p_class_id end,
    case when p_scope = 'program' then p_study_program_id end, btrim(p_title), btrim(p_body), demo
  )
  returning id into saved_id;

  if p_scope = 'class' then
    perform public.notify_students(
      p_class_id, 'announcement_class', jsonb_build_object('title', btrim(p_title)), '?tab=announcements'
    );
  else
    -- The page where each role reads its announcements is its home page.
    insert into public.notifications (profile_id, is_demo, message_key, params, href)
    select p.id, demo or p.is_demo or p.is_demo_account, 'announcement', jsonb_build_object('title', btrim(p_title)),
      '/' || p.role
    from public.profiles p
    where p.id <> me
      and (
        p_scope = 'all'
        or exists (select 1 from public.students s where s.profile_id = p.id and s.study_program_id = p_study_program_id)
      );
  end if;
  return saved_id;
end;
$$;

create function public.delete_announcement(p_announcement_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.announcements
  where id = p_announcement_id
    and (author_id = public.current_profile_id() or public.current_role_name() = 'admin');
  if not found then
    raise exception 'not_allowed';
  end if;
end;
$$;

-- Who may call what -------------------------------------------------------------------------------------

revoke all on function
  public.can_read_material(uuid, boolean), public.teaches_assignment(uuid), public.can_read_review(uuid),
  public.studies_in(uuid), public.require_can_submit(uuid), public.start_upload(text, uuid, text),
  public.confirm_upload(uuid), public.use_upload(uuid, text, uuid), public.notify_students(uuid, text, jsonb, text),
  public.save_material(uuid, uuid, text, text, uuid, boolean), public.delete_material(uuid),
  public.record_material_view(uuid),
  public.save_assignment(uuid, uuid, uuid, text, text, timestamptz, boolean, uuid, boolean),
  public.delete_assignment(uuid), public.submit_assignment(uuid, uuid),
  public.review_submission(uuid, numeric, text), public.publish_scores(uuid),
  public.post_announcement(public.announcement_scope, uuid, uuid, text, text), public.delete_announcement(uuid)
from public, anon, authenticated;

grant execute on function
  public.can_read_material(uuid, boolean), public.teaches_assignment(uuid), public.can_read_review(uuid),
  public.studies_in(uuid), public.start_upload(text, uuid, text),
  public.save_material(uuid, uuid, text, text, uuid, boolean), public.delete_material(uuid),
  public.record_material_view(uuid),
  public.save_assignment(uuid, uuid, uuid, text, text, timestamptz, boolean, uuid, boolean),
  public.delete_assignment(uuid), public.submit_assignment(uuid, uuid),
  public.review_submission(uuid, numeric, text), public.publish_scores(uuid),
  public.post_announcement(public.announcement_scope, uuid, uuid, text, text), public.delete_announcement(uuid)
to authenticated, service_role;
grant execute on function public.confirm_upload(uuid) to service_role;
