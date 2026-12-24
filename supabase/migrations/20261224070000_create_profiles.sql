-- Profiles, roles, and the first two RLS helper functions.

-- New tables are closed by default. Each migration grants only what is needed.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

create type public.user_role as enum ('student', 'lecturer', 'parent', 'admin');

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  is_demo boolean not null default false,
  auth_user_id uuid unique references auth.users (id) on delete set null,
  role public.user_role not null,
  full_name text not null check (length(btrim(full_name)) between 1 and 200),
  email text not null unique check (email = lower(email)),
  avatar_url text,
  is_owner boolean not null default false,
  is_demo_account boolean not null default false,
  constraint profiles_owner_is_admin check (not is_owner or role = 'admin'),
  constraint profiles_owner_is_not_public check (not (is_owner and is_demo_account)),
  constraint profiles_demo_account_is_permanent check (not (is_demo_account and is_demo))
);

comment on column public.profiles.auth_user_id is 'Null for generated people, who have no login.';
comment on column public.profiles.is_owner is 'May generate and reset demo data. Set only by pnpm db:accounts.';
comment on column public.profiles.is_demo_account is 'A login shared by all visitors. Set only by pnpm db:accounts.';

-- security definer, so a policy on profiles can read profiles without calling itself in a loop.
create function public.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.profiles where auth_user_id = auth.uid();
$$;

create function public.current_role_name()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where auth_user_id = auth.uid();
$$;

revoke all on function public.current_profile_id() from public, anon;
revoke all on function public.current_role_name() from public, anon;
grant execute on function public.current_profile_id() to authenticated, service_role;
grant execute on function public.current_role_name() to authenticated, service_role;

alter table public.profiles enable row level security;

-- Read only. No insert, update, or delete for anyone but the server.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant all on public.profiles to service_role;

create policy "Read own profile, admins read all"
  on public.profiles
  for select
  to authenticated
  using (
    auth_user_id = (select auth.uid())
    or (select public.current_role_name()) = 'admin'
  );
