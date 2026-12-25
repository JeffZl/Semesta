-- Class discussions with best answers, one thread per project group, personal messages, posting limits, and the
-- owner's switch that stops all posting. Nobody reads or writes these tables directly: the functions below check
-- who is asking, and leave out everything a reader may not see. Parents and admins have no way in.

alter table public.demo_state add column is_posting_stopped boolean not null default false;

-- A question in a class has a title, and an answer has a parent. A post in a group has neither.
create table public.discussion_posts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  class_id uuid references public.classes (id) on delete cascade,
  group_id uuid references public.project_groups (id) on delete cascade,
  parent_id uuid,
  author_id uuid not null references public.profiles (id),
  title text check (btrim(title) <> '' and length(title) <= 200),
  body text not null check (btrim(body) <> '' and length(body) <= 2000),
  best_answer_id uuid references public.discussion_posts (id) on delete set null,
  unique (id, class_id),
  foreign key (parent_id, class_id) references public.discussion_posts (id, class_id) on delete cascade,
  constraint discussion_posts_place check (num_nonnulls(class_id, group_id) = 1),
  constraint discussion_posts_kind check (
    (title is not null) = (class_id is not null and parent_id is null)
    and (parent_id is null or class_id is not null)
    and (best_answer_id is null or title is not null)
  )
);
create index on public.discussion_posts (class_id, created_at);
create index on public.discussion_posts (group_id, created_at);
create index on public.discussion_posts (parent_id, created_at);
create index on public.discussion_posts (author_id);
create index on public.discussion_posts (best_answer_id);

-- Two people have one conversation. The smaller ID always comes first.
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  first_id uuid not null references public.profiles (id),
  second_id uuid not null references public.profiles (id),
  -- Everything up to this moment has been read.
  first_read_at timestamptz,
  second_read_at timestamptz,
  unique (first_id, second_id),
  constraint conversations_order check (first_id < second_id)
);
create index on public.conversations (second_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id),
  body text not null check (btrim(body) <> '' and length(body) <= 2000)
);
create index on public.messages (conversation_id, created_at);
create index on public.messages (sender_id);

-- One row for everything a shared demo account posts, so deleting a post does not give it another one.
create table public.posting_log (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  profile_id uuid not null references public.profiles (id) on delete cascade
);
create index on public.posting_log (profile_id, created_at);

do $$
declare
  t text;
begin
  foreach t in array array['discussion_posts', 'conversations', 'messages', 'posting_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format(
      'create trigger guard_demo_rows before insert or update or delete on public.%I
         for each row execute function public.guard_demo_rows()', t);
  end loop;
end;
$$;

-- Posting in general -----------------------------------------------------------------------------------

create function public.posting_is_stopped()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select is_posting_stopped from public.demo_state where is_only_row), false);
$$;

create function public.set_posting_stopped(p_is_stopped boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_is_stopped is null or not exists (
    select 1 from public.profiles where id = public.current_profile_id() and is_owner
  ) then
    raise exception 'not_allowed';
  end if;
  update public.demo_state set is_posting_stopped = p_is_stopped where is_only_row;
end;
$$;

-- Every post and message goes through here, after the check that its author may write in that place.
create function public.claim_post(p_body text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.current_profile_id();
  clean text := btrim(p_body, E' \t\r\n');
begin
  if public.posting_is_stopped() then
    raise exception 'posting_stopped';
  end if;
  if coalesce(clean, '') = '' then
    raise exception 'body_required';
  end if;
  if length(clean) > 2000 then
    raise exception 'too_long';
  end if;
  -- Many visitors share a demo account. The lock stops two requests from both taking the last place.
  if public.is_public_demo_account() then
    perform pg_advisory_xact_lock(hashtextextended('post:' || me, 0));
    if (
      select count(*) from public.posting_log l where l.profile_id = me and l.created_at > now() - interval '1 minute'
    ) >= 10 then
      raise exception 'posting_too_fast';
    end if;
    if (
      select count(*) from public.posting_log l where l.profile_id = me and l.created_at > now() - interval '1 day'
    ) >= 100 then
      raise exception 'posting_limit';
    end if;
    insert into public.posting_log (profile_id) values (me);
  end if;
  return clean;
end;
$$;

-- At most one unread notification for the same page and reason.
create function public.notify_once(
  p_profile_id uuid, p_is_demo boolean, p_message_key text, p_params jsonb, p_href text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (profile_id, is_demo, message_key, params, href)
  select p.id, p_is_demo or p.is_demo or p.is_demo_account, p_message_key, p_params, p_href
  from public.profiles p
  where p.id = p_profile_id and not exists (
    select 1 from public.notifications n
    where n.profile_id = p.id and n.message_key = p_message_key and n.href = p_href and n.read_at is null
  );
$$;

-- Class discussion ----------------------------------------------------------------------------------------

-- Only the people in the class. Admins can open a class, but not its discussion.
create function public.can_discuss(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_enrolled(p_class_id) or public.teaches(p_class_id);
$$;

create function public.class_questions(p_class_id uuid)
returns table (
  question_id uuid, title text, body text, author_name text, author_role public.user_role, asked_at timestamptz,
  answers integer, has_best_answer boolean, last_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_discuss(p_class_id) then
    raise exception 'not_allowed';
  end if;
  return query
    select q.id, q.title, left(q.body, 200), p.full_name, p.role, q.created_at, a.total,
      q.best_answer_id is not null, coalesce(a.latest, q.created_at)
    from public.discussion_posts q
    join public.profiles p on p.id = q.author_id
    cross join lateral (
      select count(*)::integer as total, max(r.created_at) as latest
      from public.discussion_posts r where r.parent_id = q.id
    ) a
    where q.class_id = p_class_id and q.parent_id is null
    order by coalesce(a.latest, q.created_at) desc, q.id
    limit 100;
end;
$$;

-- The question first, then its answers. Nothing when the question is not in this class.
create function public.discussion_thread(p_class_id uuid, p_question_id uuid)
returns table (
  post_id uuid, title text, body text, author_name text, author_role public.user_role, is_mine boolean,
  posted_at timestamptz, is_best boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_discuss(p_class_id) then
    raise exception 'not_allowed';
  end if;
  return query
    select d.id, d.title, d.body, p.full_name, p.role, d.author_id = public.current_profile_id(), d.created_at,
      coalesce(q.best_answer_id = d.id, false)
    from public.discussion_posts q
    join public.discussion_posts d on d.id = q.id or d.parent_id = q.id
    join public.profiles p on p.id = d.author_id
    where q.id = p_question_id and q.class_id = p_class_id and q.parent_id is null
    order by d.title is null, d.created_at, d.id
    limit 500;
end;
$$;

create function public.ask_question(p_class_id uuid, p_title text, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  the_class public.classes;
  clean text;
  new_id uuid;
begin
  if not public.can_discuss(p_class_id) then
    raise exception 'not_allowed';
  end if;
  if coalesce(btrim(p_title), '') = '' or length(btrim(p_title)) > 200 then
    raise exception 'title_required';
  end if;
  clean := public.claim_post(p_body);
  select * into me from public.profiles where id = public.current_profile_id();
  select * into the_class from public.classes where id = p_class_id;
  insert into public.discussion_posts (class_id, author_id, title, body, is_demo)
  values (the_class.id, me.id, btrim(p_title), clean, the_class.is_demo or me.is_demo or me.is_demo_account)
  returning id into new_id;

  perform public.notify_once(
    l.profile_id, the_class.is_demo, 'question_asked',
    jsonb_build_object('course', co.name, 'section', the_class.section, 'title', btrim(p_title), 'student', me.full_name),
    '/lecturer/classes/' || the_class.id || '/discussion/' || new_id
  )
  from public.lecturers l, public.courses co
  where l.id = the_class.lecturer_id and co.id = the_class.course_id and l.profile_id <> me.id;
  return new_id;
end;
$$;

create function public.answer_question(p_question_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  question public.discussion_posts;
  clean text;
begin
  select * into question from public.discussion_posts where id = p_question_id and title is not null;
  if not found or not public.can_discuss(question.class_id) then
    raise exception 'not_allowed';
  end if;
  clean := public.claim_post(p_body);
  select * into me from public.profiles where id = public.current_profile_id();
  insert into public.discussion_posts (class_id, parent_id, author_id, body, is_demo)
  values (question.class_id, question.id, me.id, clean, question.is_demo or me.is_demo or me.is_demo_account);

  perform public.notify_once(
    p.id, question.is_demo, 'question_answered', jsonb_build_object('course', co.name, 'title', question.title),
    '/' || p.role || '/classes/' || c.id || '/discussion/' || question.id
  )
  from public.profiles p, public.classes c join public.courses co on co.id = c.course_id
  where p.id = question.author_id and p.id <> me.id and c.id = question.class_id;
end;
$$;

-- By the person who asked, or the lecturer. Without an answer, the mark is taken away.
create function public.choose_best_answer(p_question_id uuid, p_answer_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.current_profile_id();
  question public.discussion_posts;
  answer public.discussion_posts;
begin
  select * into question from public.discussion_posts where id = p_question_id and title is not null for update;
  if not found or not public.can_discuss(question.class_id)
    or not (question.author_id = me or public.teaches(question.class_id)) then
    raise exception 'not_allowed';
  end if;
  if p_answer_id is not null then
    select * into answer from public.discussion_posts where id = p_answer_id and parent_id = question.id;
    if not found then
      raise exception 'not_found';
    end if;
  end if;
  if question.best_answer_id is not distinct from p_answer_id then
    return;
  end if;
  update public.discussion_posts set best_answer_id = p_answer_id where id = question.id;

  perform public.notify_once(
    p.id, question.is_demo, 'answer_chosen', jsonb_build_object('course', co.name, 'title', question.title),
    '/' || p.role || '/classes/' || c.id || '/discussion/' || question.id
  )
  from public.profiles p, public.classes c join public.courses co on co.id = c.course_id
  where p.id = answer.author_id and p.id <> me and c.id = question.class_id;
end;
$$;

-- Group discussion ------------------------------------------------------------------------------------------

-- Members and the lecturer of the class. The newest 200, oldest first.
create function public.group_posts(p_group_id uuid)
returns table (post_id uuid, body text, author_name text, is_mine boolean, posted_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_read_group(p_group_id) then
    raise exception 'not_allowed';
  end if;
  return query
    select d.id, d.body, p.full_name, d.author_id = public.current_profile_id(), d.created_at
    from (
      select * from public.discussion_posts g
      where g.group_id = p_group_id order by g.created_at desc, g.id desc limit 200
    ) d
    join public.profiles p on p.id = d.author_id
    order by d.created_at, d.id;
end;
$$;

-- Members only. The lecturer reads along.
create function public.post_to_group(p_group_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  the_group public.project_groups;
  clean text;
begin
  if not public.is_group_member(p_group_id) then
    raise exception 'not_allowed';
  end if;
  clean := public.claim_post(p_body);
  select * into me from public.profiles where id = public.current_profile_id();
  select * into the_group from public.project_groups where id = p_group_id;
  insert into public.discussion_posts (group_id, author_id, body, is_demo)
  values (the_group.id, me.id, clean, the_group.is_demo or me.is_demo or me.is_demo_account);

  perform public.notify_once(
    s.profile_id, the_group.is_demo, 'group_message',
    jsonb_build_object('title', a.title, 'number', the_group.number),
    '/student/classes/' || a.class_id || '/assignments/' || a.id || '/groups/' || the_group.id
  )
  from public.project_group_members m
  join public.students s on s.id = m.student_id
  join public.assignments a on a.id = m.assignment_id
  where m.group_id = the_group.id and s.profile_id <> me.id;
end;
$$;

-- Own posts, or any post for the lecturer of the class. The answers go with their question.
create function public.delete_post(p_post_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  post public.discussion_posts;
  is_lecturer boolean;
begin
  select * into post from public.discussion_posts where id = p_post_id for update;
  if not found then
    raise exception 'not_allowed';
  end if;
  is_lecturer := case
    when post.class_id is not null then public.teaches(post.class_id)
    else exists (
      select 1 from public.project_groups g where g.id = post.group_id and public.teaches_assignment(g.assignment_id)
    )
  end;
  if not is_lecturer and not (
    post.author_id = public.current_profile_id()
    and case when post.class_id is not null then public.can_discuss(post.class_id)
      else public.can_read_group(post.group_id) end
  ) then
    raise exception 'not_allowed';
  end if;
  delete from public.discussion_posts where id = post.id;
end;
$$;

-- Personal messages --------------------------------------------------------------------------------------------

-- The one rule for who may write to whom. A student: classmates and lecturers of this semester, the advisor, and
-- the thesis supervisors. A lecturer: the same students. Parents and admins: nobody. Both directions always agree.
create function public.message_partners(p_profile_id uuid)
returns table (person_id uuid, relation text, class_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  with student as (
    select s.id, s.advisor_id from public.students s
    join public.profiles p on p.id = s.profile_id and p.role = 'student'
    where s.profile_id = p_profile_id
  ),
  lecturer as (
    select l.id from public.lecturers l
    join public.profiles p on p.id = l.profile_id and p.role = 'lecturer'
    where l.profile_id = p_profile_id
  ),
  current_class as (
    select c.id, c.lecturer_id from public.classes c
    join public.semesters se on se.id = c.semester_id and se.is_active
  )
  select s.profile_id, 'classmate', c.id
  from student me
  join public.enrollments mine on mine.student_id = me.id
  join current_class c on c.id = mine.class_id
  join public.enrollments theirs on theirs.class_id = c.id and theirs.student_id <> me.id
  join public.students s on s.id = theirs.student_id
  union all
  select l.profile_id, 'lecturer', c.id
  from student me
  join public.enrollments mine on mine.student_id = me.id
  join current_class c on c.id = mine.class_id
  join public.lecturers l on l.id = c.lecturer_id
  union all
  select l.profile_id, 'advisor', null
  from student me
  join public.lecturers l on l.id = me.advisor_id
  union all
  select l.profile_id, 'supervisor', null
  from student me
  join public.theses t on t.student_id = me.id
  join public.thesis_supervisors ts on ts.thesis_id = t.id
  join public.lecturers l on l.id = ts.lecturer_id
  union all
  select s.profile_id, 'student', c.id
  from lecturer me
  join current_class c on c.lecturer_id = me.id
  join public.enrollments e on e.class_id = c.id
  join public.students s on s.id = e.student_id
  union all
  select s.profile_id, 'advisee', null
  from lecturer me
  join public.students s on s.advisor_id = me.id
  union all
  select s.profile_id, 'supervised', null
  from lecturer me
  join public.thesis_supervisors ts on ts.lecturer_id = me.id
  join public.theses t on t.id = ts.thesis_id
  join public.students s on s.id = t.student_id;
$$;

create function public.may_message(p_person_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.message_partners(public.current_profile_id()) m where m.person_id = p_person_id
  );
$$;

-- The conversation of the caller with this person, if there is one.
create function public.conversation_with(p_person_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id from public.conversations c
  where c.first_id = least(public.current_profile_id(), p_person_id)
    and c.second_id = greatest(public.current_profile_id(), p_person_id);
$$;

-- Everyone the caller may write to, once each, with the closest relation.
create function public.message_contacts()
returns table (person_id uuid, full_name text, relation text, course jsonb, section text)
language sql
stable
security definer
set search_path = ''
as $$
  select hit.* from (
    select distinct on (p.id) p.id, p.full_name, m.relation, co.name, c.section
    from public.message_partners(public.current_profile_id()) m
    join public.profiles p on p.id = m.person_id
    left join public.classes c on c.id = m.class_id
    left join public.courses co on co.id = c.course_id
    order by p.id,
      array_position(
        array['advisor', 'supervisor', 'supervised', 'advisee', 'lecturer', 'student', 'classmate'], m.relation
      ),
      co.code, c.section
  ) hit
  order by hit.full_name, hit.id;
$$;

-- Nothing for people the caller has no contact with. An old conversation stays readable, but not writable.
create function public.message_person(p_person_id uuid)
returns table (full_name text, role public.user_role, can_write boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.full_name, p.role, w.can_write
  from public.profiles p
  cross join lateral (select public.may_message(p.id) as can_write) w
  where p.id = p_person_id and (w.can_write or public.conversation_with(p.id) is not null);
$$;

create function public.my_conversations()
returns table (
  person_id uuid, full_name text, last_body text, is_last_mine boolean, last_at timestamptz, unread integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.full_name, left(last.body, 200), last.sender_id <> p.id, last.created_at, u.total
  from public.conversations c
  cross join lateral (select public.current_profile_id() as id) me
  join public.profiles p on p.id = case when c.first_id = me.id then c.second_id else c.first_id end
  cross join lateral (
    select m.body, m.sender_id, m.created_at from public.messages m
    where m.conversation_id = c.id order by m.created_at desc, m.id desc limit 1
  ) last
  cross join lateral (
    select count(*)::integer as total from public.messages m
    where m.conversation_id = c.id and m.sender_id = p.id
      and m.created_at > coalesce(case when c.first_id = me.id then c.first_read_at else c.second_read_at end, '-infinity')
  ) u
  where me.id in (c.first_id, c.second_id)
  order by last.created_at desc, p.id
  limit 200;
$$;

-- The newest 200 messages with one person, oldest first.
create function public.messages_with(p_person_id uuid)
returns table (message_id uuid, body text, is_mine boolean, sent_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  talk uuid := public.conversation_with(p_person_id);
begin
  if talk is null and not public.may_message(p_person_id) then
    raise exception 'not_allowed';
  end if;
  return query
    select m.id, m.body, m.sender_id <> p_person_id, m.created_at
    from (
      select * from public.messages x where x.conversation_id = talk order by x.created_at desc, x.id desc limit 200
    ) m
    order by m.created_at, m.id;
end;
$$;

create function public.send_message(p_person_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  person public.profiles;
  talk public.conversations;
  clean text;
  had_unread boolean;
begin
  if not public.may_message(p_person_id) then
    raise exception 'not_allowed';
  end if;
  clean := public.claim_post(p_body);
  select * into me from public.profiles where id = public.current_profile_id();
  select * into person from public.profiles where id = p_person_id;

  -- Also locks the conversation, so reading and sending never cross.
  insert into public.conversations as c (first_id, second_id, is_demo)
  values (
    least(me.id, person.id), greatest(me.id, person.id),
    me.is_demo or me.is_demo_account or person.is_demo or person.is_demo_account
  )
  on conflict (first_id, second_id) do update set is_demo = c.is_demo or excluded.is_demo
  returning * into talk;

  had_unread := exists (
    select 1 from public.messages m
    where m.conversation_id = talk.id and m.sender_id = me.id
      and m.created_at > coalesce(case when talk.first_id = person.id then talk.first_read_at else talk.second_read_at end, '-infinity')
  );
  insert into public.messages (conversation_id, sender_id, body, is_demo, created_at)
  values (talk.id, me.id, clean, talk.is_demo, clock_timestamp());

  -- One notification for an unread conversation, and never the text.
  if not had_unread then
    perform public.notify_once(
      person.id, talk.is_demo, 'message_received', jsonb_build_object('name', me.full_name),
      '/' || person.role || '/messages/' || me.id
    );
  end if;
end;
$$;

-- Up to the last message that the page has shown, so a newer one stays unread.
create function public.read_conversation(p_person_id uuid, p_until timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  talk public.conversations;
  until timestamptz := least(p_until, clock_timestamp());
begin
  select * into me from public.profiles where id = public.current_profile_id();
  update public.conversations c
  set first_read_at = case when c.first_id = me.id then greatest(c.first_read_at, until) else c.first_read_at end,
    second_read_at = case when c.second_id = me.id then greatest(c.second_read_at, until) else c.second_read_at end
  where c.id = public.conversation_with(p_person_id)
  returning * into talk;
  if not found or exists (
    select 1 from public.messages m
    where m.conversation_id = talk.id and m.sender_id = p_person_id
      and m.created_at > coalesce(case when talk.first_id = me.id then talk.first_read_at else talk.second_read_at end, '-infinity')
  ) then
    return;
  end if;
  update public.notifications n set read_at = now()
  where n.profile_id = me.id and n.message_key = 'message_received' and n.read_at is null
    and n.href = '/' || me.role || '/messages/' || p_person_id;
end;
$$;

-- An open page asks for this every few seconds, and loads again only when the answer has changed.
create function public.live_version(p_kind text, p_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.current_profile_id();
  the_class uuid;
  talk uuid;
begin
  if p_kind = 'class' and public.can_discuss(p_id) then
    return (
      select md5(coalesce(string_agg(d.id || coalesce(d.best_answer_id::text, ''), ',' order by d.id), ''))
      from public.discussion_posts d where d.class_id = p_id
    );
  elsif p_kind = 'question' then
    select d.class_id into the_class from public.discussion_posts d where d.id = p_id and d.title is not null;
    if the_class is not null and public.can_discuss(the_class) then
      return (
        select md5(string_agg(d.id || coalesce(d.best_answer_id::text, ''), ',' order by d.id))
        from public.discussion_posts d where d.id = p_id or d.parent_id = p_id
      );
    end if;
  elsif p_kind = 'group' and public.can_read_group(p_id) then
    return (
      select md5(coalesce(string_agg(d.id::text, ',' order by d.id), ''))
      from public.discussion_posts d where d.group_id = p_id
    );
  elsif p_kind = 'conversation' then
    talk := public.conversation_with(p_id);
    if talk is not null or public.may_message(p_id) then
      return (select count(*) || ' ' || coalesce(max(m.created_at)::text, '') from public.messages m where m.conversation_id = talk);
    end if;
  elsif p_kind = 'inbox' and me is not null then
    return (
      select count(*) || ' ' || coalesce(max(m.created_at)::text, '')
      from public.messages m join public.conversations c on c.id = m.conversation_id
      where me in (c.first_id, c.second_id)
    );
  end if;
  raise exception 'not_allowed';
end;
$$;

-- Who may call what ------------------------------------------------------------------------------------

revoke all on function
  public.posting_is_stopped(), public.set_posting_stopped(boolean), public.claim_post(text),
  public.notify_once(uuid, boolean, text, jsonb, text), public.can_discuss(uuid), public.class_questions(uuid),
  public.discussion_thread(uuid, uuid), public.ask_question(uuid, text, text), public.answer_question(uuid, text),
  public.choose_best_answer(uuid, uuid), public.group_posts(uuid), public.post_to_group(uuid, text),
  public.delete_post(uuid), public.message_partners(uuid), public.may_message(uuid), public.conversation_with(uuid),
  public.message_contacts(), public.message_person(uuid), public.my_conversations(), public.messages_with(uuid),
  public.send_message(uuid, text), public.read_conversation(uuid, timestamptz), public.live_version(text, uuid)
from public, anon, authenticated;

grant execute on function
  public.posting_is_stopped(), public.set_posting_stopped(boolean), public.class_questions(uuid),
  public.discussion_thread(uuid, uuid), public.ask_question(uuid, text, text), public.answer_question(uuid, text),
  public.choose_best_answer(uuid, uuid), public.group_posts(uuid), public.post_to_group(uuid, text),
  public.delete_post(uuid), public.message_contacts(), public.message_person(uuid), public.my_conversations(),
  public.messages_with(uuid), public.send_message(uuid, text), public.read_conversation(uuid, timestamptz),
  public.live_version(text, uuid)
to authenticated, service_role;
