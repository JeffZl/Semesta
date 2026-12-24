-- Status Kuliah, simulated payments, and parents who follow their children.

create type public.bill_kind as enum ('registration', 'sks');

create table public.parent_links (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  parent_profile_id uuid not null references public.profiles (id),
  student_id uuid not null references public.students (id),
  relationship text not null check (relationship in ('father', 'mother', 'guardian')),
  unique (parent_profile_id, student_id)
);
create index on public.parent_links (student_id);

-- One row per semester. No row means that nothing is decided yet.
create table public.student_semesters (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  student_id uuid not null references public.students (id),
  semester_id uuid not null references public.semesters (id),
  status public.student_status not null,
  -- Only when an admin set the status.
  reason text check (length(reason) <= 300),
  unique (student_id, semester_id)
);
create index on public.student_semesters (semester_id);

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  student_id uuid not null references public.students (id),
  semester_id uuid not null references public.semesters (id),
  kind public.bill_kind not null,
  -- The first moment that is too late.
  due_at timestamptz not null,
  paid_at timestamptz,
  unique (student_id, semester_id, kind)
);
create index on public.bills (semester_id);

create table public.bill_items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  bill_id uuid not null references public.bills (id) on delete cascade,
  kind text not null check (kind in ('registration', 'sks', 'discount')),
  -- The number of SKS. The page writes the line in the reader's language.
  quantity integer not null default 1 check (quantity > 0),
  -- Only for a discount, in the words of the admin.
  description text check (length(description) <= 200),
  -- Whole rupiah for the whole line.
  amount integer not null,
  unique (bill_id, kind),
  check (case kind when 'discount' then amount < 0 and btrim(description) <> '' else amount >= 0 end)
);

-- Dummy numbers. They always start with 0000, so none can belong to a real bank.
create table public.virtual_accounts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  bill_id uuid not null references public.bills (id) on delete cascade,
  bank_code text not null check (bank_code in ('A', 'B')),
  number text not null unique check (number ~ '^0000[0-9]{12}$'),
  expires_at timestamptz not null,
  replaced_at timestamptz
);
create unique index virtual_accounts_one_current on public.virtual_accounts (bill_id) where replaced_at is null;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  bill_id uuid not null unique references public.bills (id) on delete cascade,
  virtual_account_id uuid not null unique references public.virtual_accounts (id) on delete cascade,
  amount integer not null check (amount > 0),
  paid_by uuid not null references public.profiles (id),
  paid_at timestamptz not null default now(),
  receipt_number text not null unique
);
create index on public.payments (paid_by);

-- Who may see what ----------------------------------------------------------------------------------

create function public.is_parent_of(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.parent_links l
    where l.student_id = p_student_id and l.parent_profile_id = public.current_profile_id()
  );
$$;

-- The student, their parents, and admins.
create function public.can_see_bills(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_role_name() = 'admin', false)
    or public.is_parent_of(p_student_id)
    or exists (
      select 1 from public.students s where s.id = p_student_id and s.profile_id = public.current_profile_id()
    );
$$;

-- The same people and the advisor.
create function public.can_follow_student(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_see_bills(p_student_id) or public.advises(p_student_id);
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'parent_links', 'student_semesters', 'bills', 'bill_items', 'virtual_accounts', 'payments'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format(
      'create trigger guard_demo_rows before insert or update or delete on public.%I
         for each row execute function public.guard_demo_rows()', t);
  end loop;
  foreach t in array array['bill_items', 'virtual_accounts', 'payments'] loop
    execute format(
      'create policy "With the bill" on public.%I for select to authenticated
         using (exists (select 1 from public.bills b where b.id = bill_id))', t);
  end loop;
end;
$$;

-- Nobody writes these tables directly. The functions below do, after checking.
create policy "Own children, own parents, admin" on public.parent_links for select to authenticated
  using (public.can_see_bills(student_id) and (
    parent_profile_id = (select public.current_profile_id())
    or (select public.current_role_name()) in ('student', 'admin')
  ));
create policy "Own, parents, advisor, admin" on public.student_semesters for select to authenticated
  using (public.can_follow_student(student_id));
create policy "Own, parents, admin" on public.bills for select to authenticated
  using (public.can_see_bills(student_id));

-- Telling the family ---------------------------------------------------------------------------------

-- The parents of a student. The key gets "child_" in front and the name of the student. The same
-- message is not sent twice, for example when attendance is closed again.
create function public.notify_parents(
  p_student_id uuid, p_is_demo boolean, p_message_key text, p_params jsonb, p_page text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (profile_id, is_demo, message_key, params, href)
  select l.parent_profile_id, p_is_demo, 'child_' || p_message_key, message.params,
    '/parent/' || p_page || '?child=' || p_student_id
  from public.parent_links l
  join public.students s on s.id = l.student_id
  join public.profiles p on p.id = s.profile_id
  cross join lateral (select p_params || jsonb_build_object('student', p.full_name) as params) as message
  where l.student_id = p_student_id and not exists (
    select 1 from public.notifications n
    where n.profile_id = l.parent_profile_id and n.message_key = 'child_' || p_message_key
      and n.params = message.params and n.created_at > now() - interval '1 day'
  );
$$;

create function public.notify_family(
  p_student_id uuid, p_is_demo boolean, p_message_key text, p_params jsonb, p_page text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.notify_person(s.profile_id, p_is_demo, p_message_key, p_params, '/student/' || p_page)
  from public.students s
  where s.id = p_student_id;
  perform public.notify_parents(p_student_id, p_is_demo, p_message_key, p_params, p_page);
end;
$$;

create function public.tell_parents_about_grades()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.notify_parents(
    e.student_id, new.is_demo, 'grades_published', jsonb_build_object('course', co.name), 'grades'
  )
  from public.enrollments e, public.courses co
  where e.class_id = new.id and co.id = new.course_id;
  return null;
end;
$$;
create trigger tell_parents_about_grades after update of grades_published_at on public.classes
  for each row when (old.grades_published_at is null and new.grades_published_at is not null)
  execute function public.tell_parents_about_grades();

-- A thesis has its own grade, while its class is never published.
create function public.tell_parents_about_thesis_grade()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.notify_parents(
    e.student_id, new.is_demo, 'grades_published', jsonb_build_object('course', co.name), 'grades'
  )
  from public.enrollments e
  join public.classes c on c.id = e.class_id
  join public.courses co on co.id = c.course_id
  where e.id = new.enrollment_id and co.kind = 'thesis'
    and exists (select 1 from public.parent_links l where l.student_id = e.student_id);
  return null;
end;
$$;
create trigger tell_parents_about_thesis_grade after insert on public.grades
  for each row when (new.points is not null and new.uas_score is null)
  execute function public.tell_parents_about_thesis_grade();

-- From the second absence, because the fourth one closes the UAS.
create function public.tell_parents_about_absences()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  the_class uuid;
  absences integer;
begin
  if not exists (select 1 from public.parent_links l where l.student_id = new.student_id) then
    return null;
  end if;
  select s.class_id into the_class from public.class_sessions s where s.id = new.session_id and s.type = 'lecture';
  absences := public.lecture_absences(the_class, new.student_id);
  if absences >= 2 then
    perform public.notify_parents(
      new.student_id, new.is_demo, 'absences', jsonb_build_object('course', co.name, 'number', absences), 'attendance'
    )
    from public.classes c
    join public.courses co on co.id = c.course_id
    where c.id = the_class;
  end if;
  return null;
end;
$$;
create trigger tell_parents_about_absences after insert or update of status on public.attendance
  for each row when (new.status = 'absent')
  execute function public.tell_parents_about_absences();

-- Bills ----------------------------------------------------------------------------------------------

create function public.bill_total(p_bill_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(amount), 0)::integer from public.bill_items where bill_id = p_bill_id;
$$;

-- Internal. Does nothing when the student already has this bill.
create function public.issue_bill(
  p_student_id uuid, p_semester_id uuid, p_kind public.bill_kind, p_quantity integer, p_amount integer,
  p_due_at timestamptz, p_is_demo boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  insert into public.bills (student_id, semester_id, kind, due_at, paid_at, is_demo)
  values (p_student_id, p_semester_id, p_kind, p_due_at, case when p_amount = 0 then now() end, p_is_demo)
  on conflict (student_id, semester_id, kind) do nothing
  returning id into new_id;
  if new_id is null then
    return false;
  end if;
  insert into public.bill_items (bill_id, kind, quantity, amount, is_demo)
  values (new_id, p_kind::text, p_quantity, p_amount, p_is_demo);
  if p_amount > 0 then
    perform public.notify_family(
      p_student_id, p_is_demo, 'bill_issued', jsonb_build_object('kind', p_kind, 'due', p_due_at),
      'payments/' || new_id
    );
  end if;
  return true;
end;
$$;

-- With a finished thesis there is nothing left to take, so no KRS, no bill, and no Non-Aktif.
create function public.is_waiting_to_graduate(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.theses t where t.student_id = p_student_id and t.status = 'finished');
$$;

-- For every active student who has none yet. Returns how many were made.
create function public.issue_registration_bills(p_semester_id uuid, p_study_program_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  semester public.semesters;
  made integer;
begin
  perform public.require_admin();
  select * into semester from public.semesters where id = p_semester_id;
  if not found or not semester.is_active then
    raise exception 'not_found';
  end if;
  select count(*) filter (where public.issue_bill(
    s.id, semester.id, 'registration', 1, sp.registration_fee,
    -- Before the KRS closes. Whoever comes later gets a week.
    greatest(semester.krs_closes_at, now() + interval '7 days'), s.is_demo
  )) into made
  from public.students s
  join public.study_programs sp on sp.id = s.study_program_id
  where s.status = 'active' and not public.is_waiting_to_graduate(s.id)
    and (p_study_program_id is null or sp.id = p_study_program_id);
  return made;
end;
$$;

-- One discount per bill, such as a scholarship. An amount of 0 removes it.
create function public.set_bill_discount(p_bill_id uuid, p_description text, p_amount integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  bill public.bills;
  full_amount integer;
begin
  perform public.require_admin();
  select * into bill from public.bills where id = p_bill_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if bill.paid_at is not null then
    raise exception 'already_paid';
  end if;
  select sum(amount) into full_amount from public.bill_items where bill_id = p_bill_id and kind <> 'discount';
  if p_amount is null or p_amount < 0 or p_amount > full_amount then
    raise exception 'invalid_amount';
  end if;
  if p_amount > 0 and (coalesce(btrim(p_description), '') = '' or length(p_description) > 200) then
    raise exception 'description_required';
  end if;

  delete from public.bill_items where bill_id = p_bill_id and kind = 'discount';
  if p_amount > 0 then
    insert into public.bill_items (bill_id, kind, description, amount, is_demo)
    values (p_bill_id, 'discount', btrim(p_description), -p_amount, bill.is_demo);
  end if;
  -- A number for the old amount stops working.
  update public.virtual_accounts set replaced_at = now() where bill_id = p_bill_id and replaced_at is null;
  if p_amount = full_amount then
    update public.bills set paid_at = now() where id = p_bill_id;
  end if;
  perform public.write_audit(
    'bill_discount', 'bill', p_bill_id, null, jsonb_build_object('amount', p_amount), p_description, bill.is_demo
  );
end;
$$;

-- Reminds everyone whose bill is overdue or due within a week, at most once a day. Returns how many bills.
create function public.remind_unpaid_bills(p_study_program_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  bill record;
  reminded integer := 0;
begin
  perform public.require_admin();
  perform pg_advisory_xact_lock(hashtextextended('remind_unpaid_bills', 0));
  for bill in
    select b.id, b.student_id, b.kind, b.due_at, b.is_demo
    from public.bills b
    join public.students s on s.id = b.student_id
    where b.paid_at is null and b.due_at < now() + interval '7 days'
      and (p_study_program_id is null or s.study_program_id = p_study_program_id)
      and not exists (
        select 1 from public.notifications n
        where n.profile_id = s.profile_id and n.message_key = 'bill_due' and n.href = '/student/payments/' || b.id
          and n.created_at > now() - interval '1 day'
      )
  loop
    perform public.notify_family(
      bill.student_id, bill.is_demo, 'bill_due', jsonb_build_object('kind', bill.kind, 'due', bill.due_at),
      'payments/' || bill.id
    );
    reminded := reminded + 1;
  end loop;
  return reminded;
end;
$$;

-- The student or a linked parent. The same bank keeps its number until it expires.
create function public.create_virtual_account(p_bill_id uuid, p_bank_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  bill public.bills;
  current_id uuid;
begin
  select * into bill from public.bills where id = p_bill_id for update;
  if not found or not public.can_see_bills(bill.student_id)
    or public.current_role_name() not in ('student', 'parent') then
    raise exception 'not_allowed';
  end if;
  if bill.paid_at is not null then
    raise exception 'already_paid';
  end if;
  if p_bank_code is null or p_bank_code not in ('A', 'B') then
    raise exception 'bank_required';
  end if;
  select v.id into current_id
  from public.virtual_accounts v
  where v.bill_id = p_bill_id and v.replaced_at is null and v.bank_code = p_bank_code and v.expires_at > now();
  if current_id is not null then
    return current_id;
  end if;

  update public.virtual_accounts set replaced_at = now() where bill_id = p_bill_id and replaced_at is null;
  loop
    insert into public.virtual_accounts (bill_id, bank_code, number, expires_at, is_demo)
    values (
      p_bill_id, p_bank_code, '0000' || lpad(floor(random() * 1e12)::bigint::text, 12, '0'),
      now() + interval '24 hours', bill.is_demo
    )
    on conflict (number) do nothing
    returning id into current_id;
    exit when current_id is not null;
  end loop;
  return current_id;
end;
$$;

-- Only the server calls this, and only in demo mode. No money moves. Repeating it changes nothing.
create function public.simulate_payment(p_virtual_account_id uuid, p_profile_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  account public.virtual_accounts;
  bill public.bills;
  paid_id uuid;
begin
  -- The bill is locked first, as in create_virtual_account, so two payments wait for each other.
  select b.* into bill
  from public.bills b
  join public.virtual_accounts v on v.bill_id = b.id
  where v.id = p_virtual_account_id
  for update of b;
  if not found or not (
    exists (select 1 from public.students s where s.id = bill.student_id and s.profile_id = p_profile_id)
    or exists (
      select 1 from public.parent_links l
      where l.student_id = bill.student_id and l.parent_profile_id = p_profile_id
    )
  ) then
    raise exception 'not_allowed';
  end if;
  if bill.paid_at is not null then
    select p.id into paid_id from public.payments p where p.bill_id = bill.id;
    return paid_id;
  end if;
  select * into account from public.virtual_accounts where id = p_virtual_account_id;
  if account.replaced_at is not null or account.expires_at <= now() then
    raise exception 'number_expired';
  end if;

  insert into public.payments (bill_id, virtual_account_id, amount, paid_by, receipt_number, is_demo)
  values (
    bill.id, account.id, public.bill_total(bill.id), p_profile_id,
    'KW-' || to_char(now() at time zone 'Asia/Jakarta', 'YYYYMMDD') || '-'
      || upper(left(replace(gen_random_uuid()::text, '-', ''), 8)),
    bill.is_demo
  )
  returning id into paid_id;
  update public.bills set paid_at = now() where id = bill.id;
  return paid_id;
end;
$$;

-- KRS and status -------------------------------------------------------------------------------------

-- The registration fee comes before the KRS. An overdue bill blocks the next KRS, and nothing else.
create function public.require_paid_registration()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.bills b
    where b.student_id = new.student_id and b.semester_id <> new.semester_id and b.paid_at is null and b.due_at <= now()
  ) then
    raise exception 'bill_overdue';
  end if;
  if not exists (
    select 1 from public.bills b
    where b.student_id = new.student_id and b.semester_id = new.semester_id and b.kind = 'registration'
      and b.paid_at is not null
  ) then
    raise exception 'registration_unpaid';
  end if;
  return new;
end;
$$;
create trigger require_paid_registration before update of status on public.krs
  for each row when (new.status = 'submitted' and old.status <> 'submitted')
  execute function public.require_paid_registration();

-- An approved KRS sets Aktif and makes the bill for its SKS.
create function public.after_krs_approved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  semester public.semesters;
  total integer;
  fee integer;
begin
  insert into public.student_semesters as ss (student_id, semester_id, status, is_demo)
  values (new.student_id, new.semester_id, 'active', new.is_demo)
  on conflict (student_id, semester_id) do update set status = 'active', reason = null;
  -- Approved after the period closed.
  update public.students set status = 'active' where id = new.student_id and status = 'inactive';

  select * into semester from public.semesters where id = new.semester_id;
  select sum(co.sks) into total
  from public.krs_items i
  join public.classes c on c.id = i.class_id
  join public.courses co on co.id = c.course_id
  where i.krs_id = new.id;
  select sp.fee_per_sks into fee
  from public.students s
  join public.study_programs sp on sp.id = s.study_program_id
  where s.id = new.student_id;
  if total > 0 then
    perform public.issue_bill(
      new.student_id, new.semester_id, 'sks', total, total * fee,
      -- Four weeks into the semester, and never less than two weeks from now.
      greatest((semester.starts_on + 28)::timestamp at time zone 'Asia/Jakarta', now() + interval '14 days'),
      new.is_demo
    );
  end if;
  return null;
end;
$$;
create trigger after_krs_approved after update of status on public.krs
  for each row when (new.status = 'approved' and old.status <> 'approved')
  execute function public.after_krs_approved();

-- Once KRS is closed, whoever has no approved KRS becomes Non-Aktif. Returns how many.
create function public.close_krs_period(p_semester_id uuid, p_study_program_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  semester public.semesters;
  changed integer;
begin
  perform public.require_admin();
  select * into semester from public.semesters where id = p_semester_id;
  if not found or not semester.is_active then
    raise exception 'not_found';
  end if;
  if now() < semester.krs_closes_at then
    raise exception 'krs_open';
  end if;
  with left_out as (
    update public.students s
    set status = 'inactive'
    where s.status = 'active' and (p_study_program_id is null or s.study_program_id = p_study_program_id)
      and not public.is_waiting_to_graduate(s.id)
      and not exists (
        select 1 from public.krs k
        where k.student_id = s.id and k.semester_id = semester.id and k.status = 'approved'
      )
    returning s.id, s.is_demo
  )
  insert into public.student_semesters as ss (student_id, semester_id, status, is_demo)
  select id, semester.id, 'inactive', is_demo from left_out
  on conflict (student_id, semester_id) do update set status = 'inactive', reason = null;
  get diagnostics changed = row_count;
  return changed;
end;
$$;

-- Cuti, Non-Aktif, and Mengundurkan Diri need a reason. Aktif takes them back.
create function public.set_student_status(p_student_id uuid, p_status public.student_status, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students;
  semester public.semesters;
  my_krs public.krs_status;
begin
  perform public.require_admin();
  select * into student from public.students where id = p_student_id for update;
  -- Graduating has its own function, which checks every requirement.
  if not found or p_status is null or p_status = 'graduated' or student.status = 'graduated' then
    raise exception 'not_allowed';
  end if;
  if p_status = student.status then
    return;
  end if;
  if p_status <> 'active' and (coalesce(btrim(p_reason), '') = '' or length(p_reason) > 300) then
    raise exception 'reason_required';
  end if;
  select * into semester from public.semesters where is_active;
  if not found then
    raise exception 'no_semester';
  end if;
  select k.status into my_krs from public.krs k where k.student_id = p_student_id and k.semester_id = semester.id;
  -- Someone who takes classes, or waits for an advisor, cannot be on leave at the same time.
  if p_status <> 'active'
    and (my_krs = 'submitted' or (my_krs = 'approved' and p_status in ('on_leave', 'inactive'))) then
    raise exception 'has_krs';
  end if;

  update public.students set status = p_status where id = p_student_id;
  if p_status = 'active' and my_krs is distinct from 'approved' then
    delete from public.student_semesters where student_id = p_student_id and semester_id = semester.id;
  else
    insert into public.student_semesters as ss (student_id, semester_id, status, reason, is_demo)
    values (
      p_student_id, semester.id, p_status, case when p_status <> 'active' then btrim(p_reason) end, student.is_demo
    )
    on conflict (student_id, semester_id) do update set status = excluded.status, reason = excluded.reason;
  end if;
  perform public.write_audit(
    'status_changed', 'student', p_student_id, jsonb_build_object('status', student.status),
    jsonb_build_object('status', p_status), p_reason, student.is_demo
  );
  perform public.notify_person(
    student.profile_id, student.is_demo, 'status_changed', jsonb_build_object('status', p_status), '/student/status'
  );
end;
$$;

-- Cuti and Non-Aktif are for one semester. In the next one everybody may fill in a KRS again.
create function public.follow_active_semester()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.students s
  set status = standing.status
  from (
    select x.id, coalesce(ss.status, 'active') as status
    from public.students x
    left join public.student_semesters ss on ss.student_id = x.id and ss.semester_id = new.id
    where x.status not in ('graduated', 'withdrawn')
  ) as standing
  where s.id = standing.id and s.status <> standing.status
    -- Reset would not bring back a real student that a visitor changed.
    and (s.is_demo or not public.is_public_demo_account());
  return null;
end;
$$;
create trigger follow_active_semester after update of is_active on public.semesters
  for each row when (new.is_active and not old.is_active)
  execute function public.follow_active_semester();

-- As before, and now the semester shows Lulus too.
create or replace function public.confirm_graduation(p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students;
  facts record;
begin
  perform public.require_admin();
  select * into student from public.students where id = p_student_id for update;
  if not found or student.status <> 'active' then
    raise exception 'not_allowed';
  end if;
  select * into facts from public.graduation_facts(p_student_id);
  if facts.passed_sks < 144 or coalesce(facts.gpa, 0) < 2.00 or facts.missing <> '[]'::jsonb
    or facts.thesis is distinct from 'finished' then
    raise exception 'not_ready';
  end if;
  update public.students set status = 'graduated' where id = p_student_id;
  insert into public.student_semesters as ss (student_id, semester_id, status, is_demo)
  select p_student_id, se.id, 'graduated', student.is_demo from public.semesters se where se.is_active
  on conflict (student_id, semester_id) do update set status = 'graduated', reason = null;
  perform public.write_audit(
    'graduated', 'student', p_student_id, jsonb_build_object('status', student.status),
    jsonb_build_object('status', 'graduated'), null, student.is_demo
  );
  perform public.notify_person(
    student.profile_id, student.is_demo, 'graduated', '{}'::jsonb, '/student/grades?view=graduation'
  );
end;
$$;

-- Every semester since the student entered, until they left. The status is empty while nothing is decided.
create function public.status_history(p_student_id uuid)
returns table (
  semester_id uuid, academic_year text, term public.semester_term, starts_on date, is_active boolean,
  status public.student_status, reason text, sks_taken integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  student public.students;
  last_start date;
  left_on date;
begin
  if not public.can_follow_student(p_student_id) then
    raise exception 'not_allowed';
  end if;
  select * into student from public.students where id = p_student_id;
  select se.starts_on into last_start from public.semesters se where se.is_active;
  select min(se.starts_on) into left_on
  from public.student_semesters ss
  join public.semesters se on se.id = ss.semester_id
  where ss.student_id = p_student_id and ss.status in ('graduated', 'withdrawn');
  return query
    select se.id, se.academic_year, se.term, se.starts_on, se.is_active, ss.status, ss.reason, (
      select coalesce(sum(co.sks), 0)::integer
      from public.enrollments e
      join public.classes c on c.id = e.class_id
      join public.courses co on co.id = c.course_id
      where e.student_id = p_student_id and c.semester_id = se.id
    )
    from public.semesters se
    left join public.student_semesters ss on ss.semester_id = se.id and ss.student_id = p_student_id
    where left(se.academic_year, 4)::integer >= student.entry_year and se.starts_on <= coalesce(left_on, last_start)
    order by se.starts_on;
end;
$$;

-- Results, now also for parents ---------------------------------------------------------------------

create or replace function public.student_record(p_student_id uuid)
returns table (
  course_id uuid, code text, name jsonb, sks integer, semester_id uuid, academic_year text,
  term public.semester_term, starts_on date, letter text, points numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_follow_student(p_student_id) then
    raise exception 'not_allowed';
  end if;
  return query
    select co.id, co.code, co.name, r.sks, se.id, se.academic_year, se.term, se.starts_on, r.letter, r.points
    from public.course_results(p_student_id) r
    join public.courses co on co.id = r.course_id
    join public.semesters se on se.id = r.semester_id
    order by se.starts_on, co.code;
end;
$$;

create or replace function public.student_identity(p_student_id uuid)
returns table (
  full_name text, nim text, entry_year integer, program jsonb, faculty jsonb, degree text, advisor text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_follow_student(p_student_id) then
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

create or replace function public.thesis_in_progress(p_student_id uuid)
returns table (
  course_id uuid, code text, name jsonb, sks integer, semester_id uuid, academic_year text,
  term public.semester_term, starts_on date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_follow_student(p_student_id) then
    raise exception 'not_allowed';
  end if;
  return query
    select co.id, co.code, co.name, co.sks, se.id, se.academic_year, se.term, se.starts_on
    from public.enrollments e
    join public.classes c on c.id = e.class_id
    join public.courses co on co.id = c.course_id and co.kind = 'thesis'
    join public.semesters se on se.id = c.semester_id and not se.is_active
    where e.student_id = p_student_id
      and not exists (select 1 from public.grades g where g.enrollment_id = e.id and g.points is not null)
    order by se.starts_on;
end;
$$;

create or replace function public.graduation_progress(p_student_id uuid)
returns table (
  status public.student_status, passed_sks integer, gpa numeric, missing jsonb, thesis public.thesis_status
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_follow_student(p_student_id) then
    raise exception 'not_allowed';
  end if;
  return query
    select s.status, f.passed_sks, f.gpa, f.missing, f.thesis
    from public.students s cross join lateral public.graduation_facts(s.id) f
    where s.id = p_student_id;
end;
$$;

-- What parents see -----------------------------------------------------------------------------------

create function public.my_children()
returns table (
  student_id uuid, full_name text, nim text, program jsonb, status public.student_status, relationship text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, p.full_name, s.nim, sp.name, s.status, l.relationship
  from public.parent_links l
  join public.students s on s.id = l.student_id
  join public.profiles p on p.id = s.profile_id
  join public.study_programs sp on sp.id = s.study_program_id
  where l.parent_profile_id = public.current_profile_id()
  order by s.entry_year, p.full_name;
$$;

-- For the student: who follows them.
create function public.my_parents()
returns table (full_name text, relationship text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.full_name, l.relationship
  from public.parent_links l
  join public.students s on s.id = l.student_id
  join public.profiles p on p.id = l.parent_profile_id
  where s.profile_id = public.current_profile_id()
  order by p.full_name;
$$;

-- Schedule and attendance of a child. Meeting links, materials, scores, and leave requests are left out
-- on purpose. Without a period it returns every session of the active semester.
create function public.child_sessions(
  p_student_id uuid, p_from timestamptz default null, p_to timestamptz default null
)
returns table (
  id uuid, class_id uuid, course jsonb, course_code text, section text, lecturer_name text, number integer,
  type public.session_type, topic text, starts_at timestamptz, ends_at timestamptz, mode public.session_mode,
  room text, status public.session_status, original_starts_at timestamptz, change_reason text,
  is_open boolean, is_closed boolean, own_status public.attendance_status
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_parent_of(p_student_id) then
    raise exception 'not_allowed';
  end if;
  return query
    select s.id, c.id, co.name, co.code, c.section, lp.full_name, s.number, s.type, s.topic, s.starts_at, s.ends_at,
      s.mode, s.room, s.status, s.original_starts_at, s.change_reason,
      w.id is not null and w.closed_at is null, w.closed_at is not null, a.status
    from public.enrollments e
    join public.classes c on c.id = e.class_id
    join public.courses co on co.id = c.course_id
    join public.semesters se on se.id = c.semester_id
    join public.lecturers l on l.id = c.lecturer_id
    join public.profiles lp on lp.id = l.profile_id
    join public.class_sessions s on s.class_id = c.id
    left join public.attendance_windows w on w.session_id = s.id
    left join public.attendance a on a.session_id = s.id and a.student_id = p_student_id
    where e.student_id = p_student_id
      and case
        when p_from is null then se.is_active
        -- A moved session also belongs to the day it was moved away from.
        else (s.starts_at >= p_from and s.starts_at < p_to)
          or (s.original_starts_at >= p_from and s.original_starts_at < p_to)
      end
    order by s.starts_at, co.code;
end;
$$;

-- Links between parents and students, for admins ------------------------------------------------------

-- With an existing parent, or with a name for a new one. A new parent has no login.
create function public.link_parent(
  p_student_id uuid, p_relationship text, p_parent_profile_id uuid default null, p_full_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students;
  parent_id uuid := p_parent_profile_id;
  link_id uuid;
begin
  perform public.require_admin();
  select * into student from public.students where id = p_student_id;
  if not found then
    raise exception 'student_required';
  end if;
  if p_relationship is null or p_relationship not in ('father', 'mother', 'guardian') then
    raise exception 'relationship_required';
  end if;
  if parent_id is null then
    if coalesce(btrim(p_full_name), '') = '' or length(p_full_name) > 200 then
      raise exception 'name_required';
    end if;
    parent_id := gen_random_uuid();
    insert into public.profiles (id, role, full_name, email, is_demo)
    values (
      parent_id, 'parent', btrim(p_full_name), 'ortu-' || left(parent_id::text, 13) || '@example.com',
      student.is_demo or public.is_public_demo_account()
    );
  elsif not exists (select 1 from public.profiles where id = parent_id and role = 'parent') then
    raise exception 'parent_required';
  end if;
  insert into public.parent_links (parent_profile_id, student_id, relationship, is_demo)
  values (parent_id, p_student_id, p_relationship, student.is_demo)
  on conflict (parent_profile_id, student_id) do nothing
  returning id into link_id;
  if link_id is null then
    raise exception 'already_linked';
  end if;
  return link_id;
end;
$$;

create function public.unlink_parent(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  link public.parent_links;
begin
  perform public.require_admin();
  select * into link from public.parent_links where id = p_link_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  delete from public.parent_links where id = p_link_id;
  -- What they were told about this child goes too.
  delete from public.notifications
  where profile_id = link.parent_profile_id and href like '%?child=' || link.student_id;
end;
$$;

-- Who may call what ----------------------------------------------------------------------------------

revoke all on function
  public.is_parent_of(uuid), public.can_see_bills(uuid), public.can_follow_student(uuid),
  public.notify_parents(uuid, boolean, text, jsonb, text), public.notify_family(uuid, boolean, text, jsonb, text),
  public.tell_parents_about_grades(), public.tell_parents_about_thesis_grade(), public.tell_parents_about_absences(),
  public.bill_total(uuid), public.issue_bill(uuid, uuid, public.bill_kind, integer, integer, timestamptz, boolean),
  public.is_waiting_to_graduate(uuid), public.issue_registration_bills(uuid, uuid),
  public.set_bill_discount(uuid, text, integer),
  public.remind_unpaid_bills(uuid), public.create_virtual_account(uuid, text), public.simulate_payment(uuid, uuid),
  public.require_paid_registration(), public.after_krs_approved(), public.close_krs_period(uuid, uuid),
  public.set_student_status(uuid, public.student_status, text), public.follow_active_semester(),
  public.status_history(uuid), public.my_children(), public.my_parents(),
  public.child_sessions(uuid, timestamptz, timestamptz), public.link_parent(uuid, text, uuid, text),
  public.unlink_parent(uuid)
from public, anon, authenticated;

grant execute on function
  public.is_parent_of(uuid), public.can_see_bills(uuid), public.can_follow_student(uuid),
  public.issue_registration_bills(uuid, uuid), public.set_bill_discount(uuid, text, integer),
  public.remind_unpaid_bills(uuid), public.create_virtual_account(uuid, text), public.close_krs_period(uuid, uuid),
  public.set_student_status(uuid, public.student_status, text), public.status_history(uuid), public.my_children(),
  public.my_parents(), public.child_sessions(uuid, timestamptz, timestamptz),
  public.link_parent(uuid, text, uuid, text), public.unlink_parent(uuid)
to authenticated, service_role;
grant execute on function public.bill_total(uuid), public.simulate_payment(uuid, uuid) to service_role;
