-- Create the profile table used by src/lib/auth.ts and keep ownership explicit.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  display_name text,
  avatar_url text,
  provider text,
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "profiles_user_owned" on public.profiles;
create policy "profiles_user_owned" on public.profiles
  for all to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);
grant select, insert, update, delete on public.profiles to authenticated;
revoke all on public.profiles from anon;

-- A stable per-user client ID makes retrying an offline sync idempotent.
alter table public.memories add column if not exists client_id text;
alter table public.memories add column if not exists enabled boolean not null default true;
create unique index if not exists memories_user_client_id_idx
  on public.memories(user_id, client_id);
