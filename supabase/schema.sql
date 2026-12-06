-- MY LIFE OS - Supabase PostgreSQL Schema (Free Tier Compatible)
-- Run this SQL inside your Supabase project's SQL Editor to enable Cloud Sync between PC & Mobile.

create table if not exists public.habits (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.habit_logs (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id text not null,
  log_date text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_habit_logs_user_date on public.habit_logs (user_id, log_date);
create index if not exists idx_habit_logs_user_habit on public.habit_logs (user_id, habit_id);

create table if not exists public.habit_library (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.achievements (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- Enable Row Level Security (RLS) so each user accesses only their own data
alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.habit_library enable row level security;
alter table public.user_settings enable row level security;
alter table public.achievements enable row level security;

drop policy if exists "Users manage own habits" on public.habits;
create policy "Users manage own habits" on public.habits
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own habit logs" on public.habit_logs;
create policy "Users manage own habit logs" on public.habit_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own habit library" on public.habit_library;
create policy "Users manage own habit library" on public.habit_library
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own settings" on public.user_settings;
create policy "Users manage own settings" on public.user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own achievements" on public.achievements;
create policy "Users manage own achievements" on public.achievements
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Ensure authenticated and service_role users have table privileges (required alongside RLS & Edge Functions)
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on
  public.habits,
  public.habit_logs,
  public.habit_library,
  public.user_settings,
  public.achievements
to authenticated, service_role;

create table if not exists public.push_subscriptions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null,
  subscription jsonb not null,
  timezone text not null default 'Africa/Cairo',
  last_notified_map jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_user on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "Users manage own push subscriptions" on public.push_subscriptions;
create policy "Users manage own push subscriptions" on public.push_subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on public.push_subscriptions to authenticated, service_role;

-- Optional: enable instant Realtime sync across PC & Android when both tabs are open
do $$
begin
  alter publication supabase_realtime add table public.habits;
  alter publication supabase_realtime add table public.habit_logs;
  alter publication supabase_realtime add table public.habit_library;
  alter publication supabase_realtime add table public.user_settings;
exception when duplicate_object then
  null;
end $$;
