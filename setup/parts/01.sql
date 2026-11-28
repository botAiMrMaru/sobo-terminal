-- SOBO TERMINAL setup · Part 1 of 8 · Tables
-- Safe to run again. Do not edit. Run this whole part, then go to the next one.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  phone text,
  phone_verified boolean not null default false,
  display_name text,
  status text not null default 'active' check (status in ('active','suspended')),
  coins bigint not null default 2500 check (coins >= 0 and coins <= 100000000),
  xp bigint not null default 0 check (xp >= 0),
  level int not null default 1 check (level between 1 and 1000),
  coin_adjust bigint not null default 0,
  delete_requested boolean not null default false,
  accepted_terms_at timestamptz,
  created_at timestamptz not null default now(),
  last_seen timestamptz,
  last_sync timestamptz,
  constraint phone_fmt check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  constraint name_fmt check (display_name is null or (char_length(display_name) between 2 and 24 and display_name ~ '^[A-Za-z0-9 ._-]+$'))
);
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
create table if not exists public.announcements (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 2 and 80),
  body text not null check (char_length(body) between 2 and 600),
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  target uuid,
  detail jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);
create index if not exists audit_log_at on public.audit_log (at desc);
create table if not exists public.app_settings (
  id int primary key default 1 check (id = 1),
  member_feed_key text,
  free_launch boolean not null default true,
  signups_open boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (id) values (1) on conflict (id) do nothing;
create table if not exists public.setup_parts (
  part int primary key check (part between 1 and 20),
  name text not null,
  applied_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.admins enable row level security;
alter table public.announcements enable row level security;
alter table public.audit_log enable row level security;
alter table public.app_settings enable row level security;
alter table public.setup_parts enable row level security;

drop policy if exists "setup parts read" on public.setup_parts;
create policy "setup parts read" on public.setup_parts for select to anon, authenticated using (true);
grant select on public.setup_parts to anon, authenticated;
revoke insert, update, delete on public.setup_parts from anon, authenticated;

create or replace function public.setup_progress() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('applied', coalesce((select json_agg(json_build_object('part', part, 'name', name, 'applied_at', applied_at) order by part) from public.setup_parts), '[]'::json), 'count', (select count(*)::int from public.setup_parts));
$$;
grant execute on function public.setup_progress() to anon, authenticated;

insert into public.setup_parts (part, name) values (1, 'Tables') on conflict (part) do update set name = excluded.name, applied_at = now();
