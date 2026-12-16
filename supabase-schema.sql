-- Выполнить в Supabase Dashboard → SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 254),
  phone text not null check (char_length(phone) between 1 and 48),
  description text not null check (char_length(description) between 1 and 10000),
  status text not null default 'new' check (status in ('new', 'replied', 'saved', 'trash'))
);

create index if not exists applications_created_at_idx on public.applications (created_at desc);
create index if not exists applications_status_created_at_idx on public.applications (status, created_at desc);

-- Доступ к таблице разрешён только серверной функции через service_role.
alter table public.applications enable row level security;
revoke all on public.applications from anon, authenticated;
