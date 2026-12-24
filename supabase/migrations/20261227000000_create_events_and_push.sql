-- Campus events with a quota, QR check-in, and certificates. Then push messages for people who want them.

create type public.event_kind as enum ('seminar', 'workshop', 'ukm');

create table public.events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  title text not null check (btrim(title) <> '' and length(title) <= 150),
  description text not null check (btrim(description) <> '' and length(description) <= 3000),
  kind public.event_kind not null,
  speaker text check (length(speaker) <= 200),
  location text not null check (btrim(location) <> '' and length(location) <= 200),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  quota integer not null check (quota between 1 and 5000),
  registration_closes_at timestamptz not null,
  poster_path text,
  check (ends_at > starts_at),
  check (registration_closes_at <= starts_at)
);
create index on public.events (starts_at);

create table public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  event_id uuid not null references public.events (id) on delete cascade,
  profile_id uuid not null references public.profiles (id),
  checked_in_at timestamptz,
  -- Made at check-in. Anyone who knows it can check the certificate, so it must be impossible to guess.
  certificate_code text unique check (certificate_code ~ '^[2-9A-HJ-NP-Z]{12}$'),
  unique (event_id, profile_id),
  check ((checked_in_at is null) = (certificate_code is null))
);
create index on public.event_registrations (profile_id);

-- One row per browser that wants push messages. Only the server reads and writes it.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  -- The language of the messages.
  locale text not null check (locale in ('id', 'en', 'zh'))
);
create index on public.push_subscriptions (profile_id);

-- Null until the message was handed to the push service, or when nobody asked for it.
alter table public.notifications add column pushed_at timestamptz;
create index notifications_not_pushed on public.notifications (created_at) where pushed_at is null;

-- Who may see what ----------------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['events', 'event_registrations', 'push_subscriptions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  foreach t in array array['events', 'event_registrations'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format(
      'create trigger guard_demo_rows before insert or update or delete on public.%I
         for each row execute function public.guard_demo_rows()', t);
  end loop;
end;
$$;

-- Nobody writes these tables directly. The functions below do, after checking.
create policy "Everyone who can join, admin" on public.events for select to authenticated
  using ((select public.current_role_name()) in ('student', 'lecturer', 'admin'));
create policy "Own, admin" on public.event_registrations for select to authenticated
  using (
    profile_id = (select public.current_profile_id())
    or (select public.current_role_name()) = 'admin'
  );

-- Totals only, so nobody learns who else is coming.
create function public.event_seats()
returns table (event_id uuid, taken integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.event_id, count(*)::integer
  from public.event_registrations r
  where public.current_role_name() in ('student', 'lecturer', 'admin')
  group by r.event_id;
$$;

-- Managing events -----------------------------------------------------------------------------------

create function public.notify_event(p_event_id uuid, p_message_key text, p_params jsonb, p_has_page boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (profile_id, is_demo, message_key, params, href)
  select p.id, r.is_demo, p_message_key, p_params,
    '/' || p.role || '/events' || case when p_has_page then '/' || p_event_id else '' end
  from public.event_registrations r
  join public.profiles p on p.id = r.profile_id
  where r.event_id = p_event_id;
$$;

-- Adds or changes an event. Returns the path of a poster that is no longer used.
create function public.save_event(
  p_event_id uuid, p_title text, p_description text, p_kind public.event_kind, p_speaker text, p_location text,
  p_starts_at timestamptz, p_ends_at timestamptz, p_quota integer, p_registration_closes_at timestamptz,
  p_upload_id uuid, p_remove_poster boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  old public.events;
  new_poster text;
begin
  perform public.require_admin();
  if p_event_id is not null then
    -- Also keeps new registrations waiting, so the quota below is right.
    select * into old from public.events where id = p_event_id for update;
    if not found then
      raise exception 'not_found';
    end if;
    if now() >= old.ends_at then
      raise exception 'event_over';
    end if;
  end if;
  if coalesce(btrim(p_title), '') = '' then
    raise exception 'title_required';
  end if;
  if coalesce(btrim(p_description), '') = '' then
    raise exception 'description_required';
  end if;
  if coalesce(btrim(p_location), '') = '' then
    raise exception 'location_required';
  end if;
  if p_ends_at <= p_starts_at or (p_starts_at <= now() and p_starts_at is distinct from old.starts_at)
    or p_ends_at <= now() then
    raise exception 'invalid_time';
  end if;
  if p_registration_closes_at > p_starts_at then
    raise exception 'invalid_deadline';
  end if;
  if coalesce(p_quota, 0) not between 1 and 5000 then
    raise exception 'invalid_quota';
  end if;
  if p_quota < (select count(*) from public.event_registrations r where r.event_id = p_event_id) then
    raise exception 'quota_too_small';
  end if;
  if p_upload_id is not null then
    new_poster := public.use_upload(p_upload_id, 'event-posters', public.current_profile_id());
  end if;

  if p_event_id is null then
    insert into public.events (
      title, description, kind, speaker, location, starts_at, ends_at, quota, registration_closes_at, poster_path
    )
    values (
      btrim(p_title), btrim(p_description), p_kind, nullif(btrim(p_speaker), ''), btrim(p_location), p_starts_at,
      p_ends_at, p_quota, p_registration_closes_at, new_poster
    );
    return null;
  end if;

  update public.events
  set title = btrim(p_title), description = btrim(p_description), kind = p_kind,
    speaker = nullif(btrim(p_speaker), ''), location = btrim(p_location), starts_at = p_starts_at,
    ends_at = p_ends_at, quota = p_quota, registration_closes_at = p_registration_closes_at,
    poster_path = case when new_poster is not null then new_poster when p_remove_poster then null else poster_path end
  where id = p_event_id;
  if (old.starts_at, old.ends_at, old.location) is distinct from (p_starts_at, p_ends_at, btrim(p_location)) then
    perform public.notify_event(
      p_event_id, 'event_changed',
      jsonb_build_object('title', btrim(p_title), 'to', p_starts_at, 'location', btrim(p_location)), true
    );
  end if;
  return case when new_poster is not null or p_remove_poster then old.poster_path end;
end;
$$;

-- Also calls off an event: everyone with a place is told. An event that people came to stays, for their certificates.
create function public.delete_event(p_event_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  old public.events;
begin
  perform public.require_admin();
  select * into old from public.events where id = p_event_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if exists (
    select 1 from public.event_registrations r where r.event_id = p_event_id and r.checked_in_at is not null
  ) then
    raise exception 'event_has_attendees';
  end if;
  if now() < old.ends_at then
    perform public.notify_event(p_event_id, 'event_cancelled', jsonb_build_object('title', old.title), false);
  end if;
  delete from public.events where id = p_event_id;
  return old.poster_path;
end;
$$;

-- Registering ---------------------------------------------------------------------------------------

-- The event row is locked, so two people never get the same last place. Repeating it is harmless.
create function public.register_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.current_profile_id();
  event public.events;
begin
  if coalesce(public.current_role_name() not in ('student', 'lecturer'), true) then
    raise exception 'not_allowed';
  end if;
  select * into event from public.events where id = p_event_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if exists (
    select 1 from public.event_registrations r where r.event_id = p_event_id and r.profile_id = me
  ) then
    return;
  end if;
  if now() >= event.registration_closes_at then
    raise exception 'registration_closed';
  end if;
  if (select count(*) from public.event_registrations r where r.event_id = p_event_id) >= event.quota then
    raise exception 'event_full';
  end if;
  insert into public.event_registrations (event_id, profile_id, is_demo) values (p_event_id, me, event.is_demo);
end;
$$;

create function public.cancel_event_registration(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  event public.events;
begin
  select * into event from public.events where id = p_event_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if now() >= event.registration_closes_at then
    raise exception 'registration_closed';
  end if;
  delete from public.event_registrations
  where event_id = p_event_id and profile_id = public.current_profile_id() and checked_in_at is null;
end;
$$;

-- Check-in ------------------------------------------------------------------------------------------

-- 60 random bits, in letters and numbers that are hard to mix up.
create function public.new_certificate_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select string_agg(substr('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', (get_byte(random.bytes, i) & 31) + 1, 1), '')
  from (select sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())) as bytes) as random
  cross join generate_series(0, 11) as i;
$$;

-- Called only by the server, after it checked the signature of the QR code. Repeating it changes nothing.
create function public.record_event_check_in(p_event_id uuid, p_profile_id uuid)
returns table (checked_in_at timestamptz, is_new boolean)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  event public.events;
  registration public.event_registrations;
begin
  select * into event from public.events e where e.id = p_event_id for share;
  if not found then
    raise exception 'invalid_code';
  end if;
  select * into registration
  from public.event_registrations r
  where r.event_id = p_event_id and r.profile_id = p_profile_id
  for update;
  if not found then
    raise exception 'not_registered';
  end if;
  if registration.checked_in_at is not null then
    return query select registration.checked_in_at, false;
    return;
  end if;
  if now() < event.starts_at - interval '60 minutes' or now() >= event.ends_at then
    raise exception 'check_in_closed';
  end if;
  return query
    update public.event_registrations r
    set checked_in_at = now(), certificate_code = public.new_certificate_code()
    where r.id = registration.id
    returning r.checked_in_at, true;
end;
$$;

-- For someone whose phone does not work, or to undo a mistake. Undoing also makes the certificate invalid.
create function public.set_event_presence(p_registration_id uuid, p_is_present boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  registration public.event_registrations;
  event public.events;
begin
  perform public.require_admin();
  select * into registration from public.event_registrations where id = p_registration_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  select * into event from public.events where id = registration.event_id;
  if now() < event.starts_at - interval '60 minutes' then
    raise exception 'too_early';
  end if;
  if (registration.checked_in_at is not null) = p_is_present then
    return;
  end if;
  update public.event_registrations
  set checked_in_at = case when p_is_present then now() end,
    certificate_code = case when p_is_present then public.new_certificate_code() end
  where id = p_registration_id;
  perform public.write_audit(
    'event_presence', 'event_registration', p_registration_id,
    jsonb_build_object('present', not p_is_present), jsonb_build_object('present', p_is_present), null,
    registration.is_demo
  );
end;
$$;

-- What the public page shows: enough to compare with the paper, and nothing else about the person.
create function public.verify_certificate(p_code text)
returns table (full_name text, title text, kind public.event_kind, starts_at timestamptz, location text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.full_name, e.title, e.kind, e.starts_at, e.location
  from public.event_registrations r
  join public.events e on e.id = r.event_id
  join public.profiles p on p.id = r.profile_id
  where r.certificate_code = p_code and now() >= e.ends_at;
$$;

-- Posters -------------------------------------------------------------------------------------------

-- Public, because a poster is made to be seen. No storage policies: only the server writes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-posters', 'event-posters', true, 5242880, array['image/png', 'image/jpeg'])
on conflict (id) do nothing;

alter table public.file_uploads drop constraint file_uploads_bucket_check;
alter table public.file_uploads add constraint file_uploads_bucket_check
  check (bucket in ('materials', 'submissions', 'leave-letters', 'theses', 'event-posters'));

-- New here: posters, by admins. Everything else is unchanged.
create or replace function public.start_upload(p_bucket text, p_target_id uuid, p_extension text)
returns table (upload_id uuid, path text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.current_profile_id();
begin
  if p_extension not in ('pdf', 'docx', 'pptx', 'xlsx', 'zip', 'png', 'jpg')
    or (p_bucket = 'leave-letters' and p_extension not in ('pdf', 'png', 'jpg'))
    or (p_bucket = 'event-posters' and p_extension not in ('png', 'jpg')) then
    raise exception 'file_type';
  end if;
  if p_bucket = 'materials' then
    if not public.teaches(p_target_id) then
      raise exception 'not_allowed';
    end if;
  elsif p_bucket = 'submissions' then
    perform public.require_can_submit(p_target_id);
  elsif p_bucket = 'leave-letters' then
    perform public.require_can_request_leave(p_target_id);
  elsif p_bucket = 'theses' then
    perform public.lock_thesis(p_target_id, 'student', '{guidance,defense,revision,final}');
  elsif p_bucket = 'event-posters' then
    -- A new event has no ID yet, so a poster belongs to the admin until the event is saved.
    perform public.require_admin();
    if p_target_id is distinct from me then
      raise exception 'not_allowed';
    end if;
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

-- Push messages -------------------------------------------------------------------------------------

-- Called only by the server, which checks that the address belongs to a real push service. A browser that
-- was used by someone else now belongs to this person. A shared demo account keeps its 20 newest browsers.
create function public.save_push_subscription(
  p_profile_id uuid, p_endpoint text, p_p256dh text, p_auth text, p_locale text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth, locale, is_demo)
  select p.id, p_endpoint, p_p256dh, p_auth, p_locale, p.is_demo_account
  from public.profiles p
  where p.id = p_profile_id
  returning id into new_id;
  delete from public.push_subscriptions
  where is_demo and id in (
    select s.id from public.push_subscriptions s
    where s.profile_id = p_profile_id
    order by s.created_at desc, s.id
    offset 20
  );
  return new_id;
end;
$$;

-- Called only by the server. Hands out every new message once, with the browsers it should go to.
-- Demo accounts are shared by strangers, so a browser hears from one for an hour at most.
create function public.take_push_messages()
returns table (
  notification_id uuid, message_key text, params jsonb, subscription_id uuid, endpoint text, p256dh text, auth text,
  locale text
)
language sql
volatile
security definer
set search_path = ''
as $$
  with waiting as (
    select n.id
    from public.notifications n
    where n.pushed_at is null and n.read_at is null and n.created_at > now() - interval '1 hour'
      and exists (select 1 from public.push_subscriptions s where s.profile_id = n.profile_id)
    order by n.created_at
    limit 200
    for update skip locked
  ),
  taken as (
    update public.notifications n
    set pushed_at = now()
    from waiting w
    where n.id = w.id
    returning n.id, n.profile_id, n.created_at, n.message_key, n.params
  )
  select t.id, t.message_key, t.params, s.id, s.endpoint, s.p256dh, s.auth, s.locale
  from taken t
  join public.push_subscriptions s on s.profile_id = t.profile_id
  where t.created_at >= s.created_at and (not s.is_demo or s.created_at > now() - interval '1 hour');
$$;

-- Who may call what ----------------------------------------------------------------------------------

revoke all on function
  public.event_seats(), public.notify_event(uuid, text, jsonb, boolean),
  public.save_event(
    uuid, text, text, public.event_kind, text, text, timestamptz, timestamptz, integer, timestamptz, uuid, boolean
  ),
  public.delete_event(uuid), public.register_event(uuid), public.cancel_event_registration(uuid),
  public.new_certificate_code(), public.record_event_check_in(uuid, uuid), public.set_event_presence(uuid, boolean),
  public.verify_certificate(text), public.save_push_subscription(uuid, text, text, text, text),
  public.take_push_messages()
from public, anon, authenticated;

grant execute on function
  public.event_seats(),
  public.save_event(
    uuid, text, text, public.event_kind, text, text, timestamptz, timestamptz, integer, timestamptz, uuid, boolean
  ),
  public.delete_event(uuid), public.register_event(uuid), public.cancel_event_registration(uuid),
  public.set_event_presence(uuid, boolean)
to authenticated, service_role;
grant execute on function
  public.record_event_check_in(uuid, uuid), public.verify_certificate(text),
  public.save_push_subscription(uuid, text, text, text, text), public.take_push_messages()
to service_role;
