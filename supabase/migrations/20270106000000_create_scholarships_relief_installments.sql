-- Scholarships, relief for one bill, and paying a bill in 2 or 3 parts.

create table public.scholarships (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  title text not null check (btrim(title) <> '' and length(title) <= 150),
  description text not null default '' check (length(description) <= 1000),
  -- Of every new bill.
  percent integer not null check (percent between 1 and 100),
  quota integer not null check (quota between 1 and 1000),
  minimum_gpa numeric(3, 2) not null check (minimum_gpa between 0 and 4),
  -- The first moment that is too late.
  closes_at timestamptz not null
);

create table public.scholarship_applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  scholarship_id uuid not null references public.scholarships (id),
  student_id uuid not null references public.students (id) on delete cascade,
  reason text not null check (btrim(reason) <> '' and length(reason) <= 1000),
  -- An ended one was approved before.
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected', 'ended')),
  note text check (length(note) <= 1000),
  decided_at timestamptz,
  check ((status = 'submitted') = (decided_at is null)),
  check (status <> 'rejected' or note is not null)
);
create index on public.scholarship_applications (scholarship_id);
-- One at a time: either one that waits, or one that runs.
create unique index scholarship_applications_one_at_a_time on public.scholarship_applications (student_id)
  where status in ('submitted', 'approved');

create table public.relief_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  bill_id uuid not null references public.bills (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  reason text not null check (btrim(reason) <> '' and length(reason) <= 1000),
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected')),
  -- How much lower the bill became, in whole rupiah.
  amount integer check (amount > 0),
  note text check (length(note) <= 1000),
  decided_at timestamptz,
  check ((status = 'submitted') = (decided_at is null)),
  check ((status = 'approved') = (amount is not null)),
  check (status <> 'rejected' or note is not null)
);
create index on public.relief_requests (student_id);
create unique index relief_requests_one_per_bill on public.relief_requests (bill_id) where status <> 'rejected';

-- The parts of a bill. bills.due_at is always the date of the next unpaid part, so everything that looks at
-- due dates keeps working.
create table public.bill_installments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  bill_id uuid not null references public.bills (id) on delete cascade,
  number integer not null check (number between 1 and 3),
  amount integer not null check (amount > 0),
  due_at timestamptz not null,
  paid_at timestamptz,
  unique (bill_id, number)
);

-- Where a discount comes from. A bill has at most one discount line, so discounts never add up.
alter table public.bill_items
  add column source text check (source in ('manual', 'scholarship', 'relief')),
  add constraint bill_items_source_only_for_discounts check (source is null or kind = 'discount');

-- A number and a payment belong to the whole bill, or to one part of it.
alter table public.virtual_accounts
  add column installment_id uuid references public.bill_installments (id) on delete set null;
create index on public.virtual_accounts (installment_id);
alter table public.payments
  add column installment_id uuid unique references public.bill_installments (id) on delete cascade;
-- Replaced by two rules that are just as strict: one payment for a whole bill, or one for each part.
create unique index payments_one_for_a_whole_bill on public.payments (bill_id) where installment_id is null;
create index on public.payments (bill_id);
alter table public.payments drop constraint payments_bill_id_key;

do $$
declare
  t text;
begin
  foreach t in array array['scholarships', 'scholarship_applications', 'relief_requests', 'bill_installments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format(
      'create trigger guard_demo_rows before insert or update or delete on public.%I
         for each row execute function public.guard_demo_rows()', t);
  end loop;
  -- Not for parents: the reasons are the student's own. What it does to a bill they see on the bill.
  foreach t in array array['scholarship_applications', 'relief_requests'] loop
    execute format(
      'create policy "Own, admin" on public.%I for select to authenticated
         using (
           (select public.current_role_name()) = ''admin''
           or student_id in (select id from public.students where profile_id = (select public.current_profile_id()))
         )', t);
  end loop;
end;
$$;

create policy "Students and admins read" on public.scholarships for select to authenticated
  using ((select public.current_role_name()) in ('student', 'admin'));
create policy "With the bill" on public.bill_installments for select to authenticated
  using (exists (select 1 from public.bills b where b.id = bill_id));

-- Scholarships ----------------------------------------------------------------------------------------

-- The IPK as in graduation_facts: the best grade of each course. 0 without any grade. Internal.
create function public.current_gpa(p_student_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(round(sum(best.sks * best.points) / nullif(sum(best.sks), 0), 2), 0)
  from (
    select distinct on (r.course_id) r.sks, r.points
    from public.course_results(p_student_id) r
    order by r.course_id, r.points desc
  ) best;
$$;

-- Internal.
create function public.scholarship_taken(p_scholarship_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.scholarship_applications a
  where a.scholarship_id = p_scholarship_id and a.status = 'approved';
$$;

-- Totals only.
create function public.scholarship_places()
returns table (scholarship_id uuid, taken integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(public.current_role_name() not in ('student', 'admin'), true) then
    raise exception 'not_allowed';
  end if;
  return query select s.id, public.scholarship_taken(s.id) from public.scholarships s;
end;
$$;

create function public.save_scholarship(
  p_scholarship_id uuid, p_title text, p_description text, p_percent integer, p_quota integer,
  p_minimum_gpa numeric, p_closes_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_row public.scholarships;
  taken integer;
  saved_id uuid;
  clean_title text := btrim(p_title, E' \t\r\n');
  clean_description text := coalesce(btrim(p_description, E' \t\r\n'), '');
begin
  perform public.require_admin();
  if p_scholarship_id is not null then
    -- Approvals lock the same row, so the quota cannot drop below what is taken.
    select * into old_row from public.scholarships where id = p_scholarship_id for update;
    if not found then
      raise exception 'not_found';
    end if;
  end if;
  if coalesce(clean_title, '') = '' or length(clean_title) > 150 then
    raise exception 'title_required';
  end if;
  if length(clean_description) > 1000 then
    raise exception 'description_too_long';
  end if;
  if p_percent is null or p_percent not between 1 and 100 then
    raise exception 'invalid_percent';
  end if;
  if p_quota is null or p_quota not between 1 and 1000 then
    raise exception 'invalid_quota';
  end if;
  if p_minimum_gpa is null or p_minimum_gpa not between 0 and 4 then
    raise exception 'invalid_gpa';
  end if;
  if p_closes_at is null or (p_scholarship_id is null and p_closes_at <= now()) then
    raise exception 'invalid_date';
  end if;
  if p_scholarship_id is null then
    insert into public.scholarships (title, description, percent, quota, minimum_gpa, closes_at)
    values (clean_title, clean_description, p_percent, p_quota, p_minimum_gpa, p_closes_at)
    returning id into saved_id;
    return saved_id;
  end if;
  taken := public.scholarship_taken(p_scholarship_id);
  if p_quota < taken then
    raise exception 'quota_too_small';
  end if;
  -- Someone was promised the old one.
  if taken > 0 and p_percent <> old_row.percent then
    raise exception 'percent_locked';
  end if;
  update public.scholarships
  set title = clean_title, description = clean_description, percent = p_percent, quota = p_quota,
    minimum_gpa = p_minimum_gpa, closes_at = p_closes_at
  where id = p_scholarship_id;
  return p_scholarship_id;
end;
$$;

create function public.delete_scholarship(p_scholarship_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  perform 1 from public.scholarships where id = p_scholarship_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if exists (select 1 from public.scholarship_applications where scholarship_id = p_scholarship_id) then
    raise exception 'has_applications';
  end if;
  delete from public.scholarships where id = p_scholarship_id;
end;
$$;

create function public.apply_for_scholarship(p_scholarship_id uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students := public.current_student();
  scholarship public.scholarships;
  clean text := btrim(p_reason, E' \t\r\n');
  new_id uuid;
begin
  if student.id is null or student.status <> 'active' then
    raise exception 'not_allowed';
  end if;
  -- The same lock as a decision, so the row cannot be deleted meanwhile.
  select * into scholarship from public.scholarships where id = p_scholarship_id for share;
  if not found then
    raise exception 'not_found';
  end if;
  if scholarship.closes_at <= now() then
    raise exception 'scholarship_closed';
  end if;
  if public.scholarship_taken(scholarship.id) >= scholarship.quota then
    raise exception 'scholarship_full';
  end if;
  if public.current_gpa(student.id) < scholarship.minimum_gpa then
    raise exception 'gpa_too_low';
  end if;
  if coalesce(clean, '') = '' or length(clean) > 1000 then
    raise exception 'reason_required';
  end if;
  insert into public.scholarship_applications (scholarship_id, student_id, reason, is_demo)
  values (scholarship.id, student.id, clean, student.is_demo)
  on conflict (student_id) where status in ('submitted', 'approved') do nothing
  returning id into new_id;
  if new_id is null then
    raise exception 'already_applied';
  end if;
  return new_id;
end;
$$;

create function public.withdraw_scholarship_application(p_application_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students := public.current_student();
  application public.scholarship_applications;
begin
  select * into application from public.scholarship_applications
  where id = p_application_id and student_id = student.id for update;
  if not found then
    raise exception 'not_allowed';
  end if;
  if application.status <> 'submitted' then
    raise exception 'already_decided';
  end if;
  delete from public.scholarship_applications where id = p_application_id;
end;
$$;

-- Admin only. The scholarship row is locked first, so the last place goes to one student.
create function public.review_scholarship(p_application_id uuid, p_is_approved boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  scholarship public.scholarships;
  application public.scholarship_applications;
  student public.students;
  given_note text := nullif(btrim(p_note, E' \t\r\n'), '');
begin
  perform public.require_admin();
  select s.* into scholarship from public.scholarships s
  join public.scholarship_applications a on a.scholarship_id = s.id
  where a.id = p_application_id
  for update of s;
  select * into application from public.scholarship_applications where id = p_application_id for update;
  if not found or p_is_approved is null then
    raise exception 'not_found';
  end if;
  if application.status <> 'submitted' then
    raise exception 'already_decided';
  end if;
  if length(given_note) > 1000 or (not p_is_approved and given_note is null) then
    raise exception 'note_required';
  end if;
  select * into student from public.students where id = application.student_id;
  if p_is_approved then
    if student.status <> 'active' then
      raise exception 'student_inactive';
    end if;
    if public.scholarship_taken(scholarship.id) >= scholarship.quota then
      raise exception 'scholarship_full';
    end if;
    if public.current_gpa(student.id) < scholarship.minimum_gpa then
      raise exception 'gpa_too_low';
    end if;
  end if;
  update public.scholarship_applications
  set status = case when p_is_approved then 'approved' else 'rejected' end, note = given_note, decided_at = now()
  where id = p_application_id;
  perform public.notify_person(
    student.profile_id, application.is_demo,
    case when p_is_approved then 'scholarship_approved' else 'scholarship_rejected' end,
    jsonb_build_object('title', scholarship.title), '/student/payments?view=scholarships'
  );
  perform public.write_audit(
    'scholarship_decided', 'student', student.id, null,
    jsonb_build_object('scholarship', scholarship.title, 'approved', p_is_approved), given_note, application.is_demo
  );
end;
$$;

-- Admin only. Bills that exist already stay as they are, and the place is free again.
create function public.end_scholarship(p_application_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  application public.scholarship_applications;
  given_note text := nullif(btrim(p_note, E' \t\r\n'), '');
  name text;
begin
  perform public.require_admin();
  select * into application from public.scholarship_applications where id = p_application_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if application.status <> 'approved' then
    raise exception 'already_decided';
  end if;
  if given_note is null or length(given_note) > 1000 then
    raise exception 'note_required';
  end if;
  update public.scholarship_applications set status = 'ended', note = given_note, decided_at = now()
  where id = p_application_id;
  select title into name from public.scholarships where id = application.scholarship_id;
  perform public.notify_person(
    s.profile_id, application.is_demo, 'scholarship_ended', jsonb_build_object('title', name),
    '/student/payments?view=scholarships'
  )
  from public.students s where s.id = application.student_id;
  perform public.write_audit(
    'scholarship_ended', 'student', application.student_id, null, jsonb_build_object('scholarship', name), given_note,
    application.is_demo
  );
end;
$$;

-- For admins: every application with a name, and the IPK where a decision is waiting.
create function public.scholarship_requests()
returns table (
  application_id uuid, scholarship_id uuid, student_id uuid, full_name text, nim text, reason text, status text,
  note text, sent_at timestamptz, decided_at timestamptz, gpa numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  return query
    select a.id, a.scholarship_id, s.id, p.full_name, s.nim, a.reason, a.status, a.note, a.created_at, a.decided_at,
      case when a.status = 'submitted' then public.current_gpa(s.id) end
    from public.scholarship_applications a
    join public.students s on s.id = a.student_id
    join public.profiles p on p.id = s.profile_id
    order by a.created_at, a.id;
end;
$$;

-- Nobody keeps a place after leaving the university.
create function public.end_scholarship_with_study()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.scholarship_applications where student_id = new.id and status = 'submitted';
  update public.scholarship_applications set status = 'ended', decided_at = now()
  where student_id = new.id and status = 'approved';
  return null;
end;
$$;
create trigger end_scholarship_with_study after update of status on public.students
  for each row when (new.status in ('graduated', 'withdrawn') and old.status not in ('graduated', 'withdrawn'))
  execute function public.end_scholarship_with_study();

-- Bills -----------------------------------------------------------------------------------------------

-- As before, and a running scholarship lowers every new bill. One that costs nothing is paid at once.
create or replace function public.issue_bill(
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
  scholarship public.scholarships;
  discount integer := 0;
begin
  select s.* into scholarship from public.scholarship_applications a
  join public.scholarships s on s.id = a.scholarship_id
  where a.student_id = p_student_id and a.status = 'approved';
  if found then
    discount := round(p_amount * scholarship.percent / 100.0)::integer;
  end if;
  insert into public.bills (student_id, semester_id, kind, due_at, paid_at, is_demo)
  values (p_student_id, p_semester_id, p_kind, p_due_at, case when p_amount = discount then now() end, p_is_demo)
  on conflict (student_id, semester_id, kind) do nothing
  returning id into new_id;
  if new_id is null then
    return false;
  end if;
  insert into public.bill_items (bill_id, kind, quantity, amount, is_demo)
  values (new_id, p_kind::text, p_quantity, p_amount, p_is_demo);
  if discount > 0 then
    insert into public.bill_items (bill_id, kind, description, amount, source, is_demo)
    values (new_id, 'discount', scholarship.title, -discount, 'scholarship', p_is_demo);
  end if;
  if p_amount > discount then
    perform public.notify_family(
      p_student_id, p_is_demo, 'bill_issued', jsonb_build_object('kind', p_kind, 'due', p_due_at),
      'payments/' || new_id
    );
  end if;
  return true;
end;
$$;

-- Internal: the one place that lowers a bill. The bill is locked by the caller. It replaces an earlier discount,
-- and parts for the old amount disappear. An amount of 0 only removes the discount.
create function public.lower_bill(p_bill public.bills, p_source text, p_description text, p_amount integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  full_amount integer;
begin
  if p_bill.paid_at is not null then
    raise exception 'already_paid';
  end if;
  if exists (select 1 from public.bill_installments i where i.bill_id = p_bill.id and i.paid_at is not null) then
    raise exception 'part_paid';
  end if;
  select sum(amount) into full_amount from public.bill_items where bill_id = p_bill.id and kind <> 'discount';
  if p_amount is null or p_amount < 0 or p_amount > full_amount then
    raise exception 'invalid_amount';
  end if;
  if p_amount > 0 and (coalesce(btrim(p_description), '') = '' or length(p_description) > 200) then
    raise exception 'description_required';
  end if;

  delete from public.bill_items where bill_id = p_bill.id and kind = 'discount';
  if p_amount > 0 then
    insert into public.bill_items (bill_id, kind, description, amount, source, is_demo)
    values (p_bill.id, 'discount', btrim(p_description), -p_amount, p_source, p_bill.is_demo);
  end if;
  -- A number for the old amount stops working.
  update public.virtual_accounts set replaced_at = now() where bill_id = p_bill.id and replaced_at is null;
  delete from public.bill_installments where bill_id = p_bill.id;
  if p_amount = full_amount then
    update public.bills set paid_at = now() where id = p_bill.id;
  end if;
end;
$$;

create or replace function public.set_bill_discount(p_bill_id uuid, p_description text, p_amount integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  bill public.bills;
begin
  perform public.require_admin();
  select * into bill from public.bills where id = p_bill_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  perform public.lower_bill(bill, 'manual', p_description, p_amount);
  perform public.write_audit(
    'bill_discount', 'bill', p_bill_id, null, jsonb_build_object('amount', p_amount), p_description, bill.is_demo
  );
end;
$$;

-- Relief ----------------------------------------------------------------------------------------------

create function public.request_relief(p_bill_id uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students := public.current_student();
  bill public.bills;
  clean text := btrim(p_reason, E' \t\r\n');
  new_id uuid;
begin
  select * into bill from public.bills where id = p_bill_id and student_id = student.id for update;
  if not found then
    raise exception 'not_allowed';
  end if;
  if bill.paid_at is not null then
    raise exception 'already_paid';
  end if;
  if exists (select 1 from public.bill_installments i where i.bill_id = bill.id and i.paid_at is not null) then
    raise exception 'part_paid';
  end if;
  if exists (
    select 1 from public.scholarship_applications a where a.student_id = student.id and a.status = 'approved'
  ) then
    raise exception 'has_scholarship';
  end if;
  if exists (select 1 from public.bill_items i where i.bill_id = bill.id and i.kind = 'discount') then
    raise exception 'has_discount';
  end if;
  if coalesce(clean, '') = '' or length(clean) > 1000 then
    raise exception 'reason_required';
  end if;
  insert into public.relief_requests (bill_id, student_id, reason, is_demo)
  values (bill.id, student.id, clean, bill.is_demo)
  on conflict (bill_id) where status <> 'rejected' do nothing
  returning id into new_id;
  if new_id is null then
    raise exception 'already_applied';
  end if;
  return new_id;
end;
$$;

create function public.withdraw_relief(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  student public.students := public.current_student();
  request public.relief_requests;
begin
  select * into request from public.relief_requests
  where id = p_request_id and student_id = student.id for update;
  if not found then
    raise exception 'not_allowed';
  end if;
  if request.status <> 'submitted' then
    raise exception 'already_decided';
  end if;
  delete from public.relief_requests where id = p_request_id;
end;
$$;

-- Admin only. The admin chooses the amount. Checked again, because a scholarship or a discount may have come first.
create function public.review_relief(p_request_id uuid, p_is_approved boolean, p_amount integer, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  bill public.bills;
  request public.relief_requests;
  given_note text := nullif(btrim(p_note, E' \t\r\n'), '');
begin
  perform public.require_admin();
  -- The bill first, as in a payment.
  select b.* into bill from public.bills b
  join public.relief_requests r on r.bill_id = b.id
  where r.id = p_request_id
  for update of b;
  select * into request from public.relief_requests where id = p_request_id for update;
  if not found or p_is_approved is null then
    raise exception 'not_found';
  end if;
  if request.status <> 'submitted' then
    raise exception 'already_decided';
  end if;
  if length(given_note) > 1000 or (not p_is_approved and given_note is null) then
    raise exception 'note_required';
  end if;
  if p_is_approved then
    if exists (
      select 1 from public.scholarship_applications a
      where a.student_id = request.student_id and a.status = 'approved'
    ) then
      raise exception 'has_scholarship';
    end if;
    if exists (select 1 from public.bill_items i where i.bill_id = bill.id and i.kind = 'discount') then
      raise exception 'has_discount';
    end if;
    if p_amount is null or p_amount <= 0 then
      raise exception 'invalid_amount';
    end if;
    perform public.lower_bill(bill, 'relief', 'Keringanan', p_amount);
  end if;
  update public.relief_requests
  set status = case when p_is_approved then 'approved' else 'rejected' end,
    amount = case when p_is_approved then p_amount end, note = given_note, decided_at = now()
  where id = p_request_id;
  if p_is_approved then
    -- Parents see the bill, so they hear about the new amount. The reason stays with the student.
    perform public.notify_family(
      request.student_id, request.is_demo, 'relief_approved', jsonb_build_object('kind', bill.kind),
      'payments/' || bill.id
    );
  else
    perform public.notify_person(
      s.profile_id, request.is_demo, 'relief_rejected', jsonb_build_object('kind', bill.kind),
      '/student/payments/' || bill.id
    )
    from public.students s where s.id = request.student_id;
  end if;
  perform public.write_audit(
    'relief_decided', 'bill', bill.id, null, jsonb_build_object('approved', p_is_approved, 'amount', p_amount),
    given_note, request.is_demo
  );
end;
$$;

-- Paying in parts -------------------------------------------------------------------------------------

-- The student or a linked parent. 1 means at once, 2 or 3 is the number of parts. Until the first one is paid.
-- The same as splitBill in src/lib/academic/bills.ts: whole thousands, and the first part takes the rest.
create function public.split_bill(p_bill_id uuid, p_parts integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  bill public.bills;
  total integer;
  part integer;
begin
  select * into bill from public.bills where id = p_bill_id for update;
  if not found or not public.can_see_bills(bill.student_id)
    or public.current_role_name() not in ('student', 'parent') then
    raise exception 'not_allowed';
  end if;
  if bill.paid_at is not null then
    raise exception 'already_paid';
  end if;
  if exists (select 1 from public.bill_installments i where i.bill_id = bill.id and i.paid_at is not null) then
    raise exception 'part_paid';
  end if;
  if p_parts is null or p_parts not between 1 and 3 then
    raise exception 'invalid_parts';
  end if;
  if p_parts > 1 and bill.due_at <= now() then
    raise exception 'bill_late';
  end if;
  total := public.bill_total(bill.id);
  part := total / p_parts / 1000 * 1000;
  if p_parts > 1 and part < 100000 then
    raise exception 'too_small';
  end if;
  update public.virtual_accounts set replaced_at = now() where bill_id = bill.id and replaced_at is null;
  delete from public.bill_installments where bill_id = bill.id;
  if p_parts > 1 then
    insert into public.bill_installments (bill_id, number, amount, due_at, is_demo)
    select bill.id, n, case when n = 1 then total - part * (p_parts - 1) else part end,
      bill.due_at + (n - 1) * interval '30 days', bill.is_demo
    from generate_series(1, p_parts) n;
  end if;
end;
$$;

-- As before, for the next unpaid part when there are parts.
create or replace function public.create_virtual_account(p_bill_id uuid, p_bank_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  bill public.bills;
  part_id uuid;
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
  select i.id into part_id from public.bill_installments i
  where i.bill_id = p_bill_id and i.paid_at is null order by i.number limit 1;
  select v.id into current_id
  from public.virtual_accounts v
  where v.bill_id = p_bill_id and v.replaced_at is null and v.bank_code = p_bank_code and v.expires_at > now()
    and v.installment_id is not distinct from part_id;
  if current_id is not null then
    return current_id;
  end if;

  update public.virtual_accounts set replaced_at = now() where bill_id = p_bill_id and replaced_at is null;
  loop
    insert into public.virtual_accounts (bill_id, installment_id, bank_code, number, expires_at, is_demo)
    values (
      p_bill_id, part_id, p_bank_code, '0000' || lpad(floor(random() * 1e12)::bigint::text, 12, '0'),
      now() + interval '24 hours', bill.is_demo
    )
    on conflict (number) do nothing
    returning id into current_id;
    exit when current_id is not null;
  end loop;
  return current_id;
end;
$$;

-- As before, for the whole bill or for one part. Repeating it changes nothing.
create or replace function public.simulate_payment(p_virtual_account_id uuid, p_profile_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  account public.virtual_accounts;
  bill public.bills;
  part public.bill_installments;
  next_due timestamptz;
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
  -- This number has been paid already.
  select p.id into paid_id from public.payments p where p.virtual_account_id = p_virtual_account_id;
  if paid_id is not null then
    return paid_id;
  end if;
  if bill.paid_at is not null then
    select p.id into paid_id from public.payments p where p.bill_id = bill.id order by p.paid_at desc limit 1;
    return paid_id;
  end if;
  select * into account from public.virtual_accounts where id = p_virtual_account_id;
  if account.replaced_at is not null or account.expires_at <= now() then
    raise exception 'number_expired';
  end if;
  select * into part from public.bill_installments where id = account.installment_id;

  insert into public.payments (
    bill_id, installment_id, virtual_account_id, amount, paid_by, receipt_number, is_demo
  )
  values (
    bill.id, part.id, account.id, coalesce(part.amount, public.bill_total(bill.id)), p_profile_id,
    'KW-' || to_char(now() at time zone 'Asia/Jakarta', 'YYYYMMDD') || '-'
      || upper(left(replace(gen_random_uuid()::text, '-', ''), 8)),
    bill.is_demo
  )
  returning id into paid_id;
  -- Whoever pays accepts the amount, so a request that still waits is over.
  delete from public.relief_requests where bill_id = bill.id and status = 'submitted';

  if part.id is not null then
    update public.bill_installments set paid_at = now() where id = part.id;
    select i.due_at into next_due from public.bill_installments i
    where i.bill_id = bill.id and i.paid_at is null order by i.number limit 1;
    if next_due is not null then
      update public.virtual_accounts set replaced_at = now() where id = account.id;
      update public.bills set due_at = next_due where id = bill.id;
      return paid_id;
    end if;
  end if;
  update public.bills set paid_at = now() where id = bill.id;
  return paid_id;
end;
$$;

-- As before, and the first part of the registration fee is enough.
create or replace function public.require_paid_registration()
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
      and (
        b.paid_at is not null
        or exists (
          select 1 from public.bill_installments i where i.bill_id = b.id and i.number = 1 and i.paid_at is not null
        )
      )
  ) then
    raise exception 'registration_unpaid';
  end if;
  return new;
end;
$$;

-- Who may call what -----------------------------------------------------------------------------------

revoke all on function
  public.current_gpa(uuid), public.scholarship_taken(uuid), public.scholarship_places(),
  public.save_scholarship(uuid, text, text, integer, integer, numeric, timestamptz), public.delete_scholarship(uuid),
  public.apply_for_scholarship(uuid, text), public.withdraw_scholarship_application(uuid),
  public.review_scholarship(uuid, boolean, text), public.end_scholarship(uuid, text), public.scholarship_requests(),
  public.end_scholarship_with_study(), public.lower_bill(public.bills, text, text, integer),
  public.request_relief(uuid, text), public.withdraw_relief(uuid),
  public.review_relief(uuid, boolean, integer, text), public.split_bill(uuid, integer)
from public, anon, authenticated;

grant execute on function
  public.scholarship_places(),
  public.save_scholarship(uuid, text, text, integer, integer, numeric, timestamptz), public.delete_scholarship(uuid),
  public.apply_for_scholarship(uuid, text), public.withdraw_scholarship_application(uuid),
  public.review_scholarship(uuid, boolean, text), public.end_scholarship(uuid, text), public.scholarship_requests(),
  public.request_relief(uuid, text), public.withdraw_relief(uuid),
  public.review_relief(uuid, boolean, integer, text), public.split_bill(uuid, integer)
to authenticated, service_role;
grant execute on function public.current_gpa(uuid) to service_role;
