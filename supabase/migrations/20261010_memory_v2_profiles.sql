begin;
alter table public.memories add column if not exists category text default 'Personal';
alter table public.memories add column if not exists importance integer default 3;
alter table public.memories add column if not exists enabled boolean default true;
alter table public.memories add column if not exists last_accessed_at timestamptz;
create index if not exists memories_user_updated_idx on public.memories(user_id, updated_at desc);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text, full_name text, display_name text, avatar_url text, provider text,
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "Profiles are user owned" on public.profiles;
create policy "Profiles are user owned" on public.profiles for all to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);
commit;
