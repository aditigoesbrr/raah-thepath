-- RAAH Database Schema & Row Level Security
-- Tables: resources, sources, documents (no users table, no login)

create table if not exists public.resources (
  id text primary key,
  name text not null,
  category text not null check (category in ('medical', 'police', 'legal', 'counselling', 'ngo')),
  city text not null,
  address text not null,
  phone text not null,
  hours text not null default '24x7',
  languages text[] not null default array['Hindi', 'English'],
  verified_at date not null
);

create table if not exists public.sources (
  id text primary key,
  resource_id text not null references public.resources(id) on delete cascade,
  url text not null,
  fetched_at timestamptz not null default now()
);

create table if not exists public.documents (
  id text primary key,
  title text not null,
  url text not null,
  content text not null
);

-- Enable Row Level Security on all tables
alter table public.resources enable row level security;
alter table public.sources enable row level security;
alter table public.documents enable row level security;

-- Public (anon) can only read resources and sources
create policy "Public read resources"
  on public.resources
  for select
  to anon, authenticated
  using (true);

create policy "Public read sources"
  on public.sources
  for select
  to anon, authenticated
  using (true);

-- Note: No public SELECT policy on public.documents.
-- Only Edge Functions using SUPABASE_SERVICE_ROLE_KEY can read documents.
