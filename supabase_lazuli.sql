-- ==============================================================================
-- LAZULI Smart Tumbler Tables (Safe to run alongside IT Passport tables)
-- Creates ONLY 'lazuli_profiles' and 'lazuli_drink_records'.
-- Does NOT touch, alter, or delete any existing tables in your Supabase project.
-- ==============================================================================

-- 1. User / Tumbler Profile & Goal Settings
create table if not exists public.lazuli_profiles (
  device_id text primary key,
  bottle_name text not null default 'My Lazuli',
  bottle_capacity integer not null default 750,
  bottle_remaining integer not null default 450,
  daily_goal_ml integer not null default 2400,
  glasses integer not null default 10,
  height_cm text not null default '165',
  weight_kg text not null default '58',
  activity_level text not null default 'moderate',
  health_condition text not null default 'none',
  hydration_reminders boolean not null default true,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. Drinking Records Log
create table if not exists public.lazuli_drink_records (
  id uuid default gen_random_uuid() primary key,
  device_id text not null,
  amount_ml integer not null,
  temp_c integer not null default 24,
  temp_label text not null default 'Just Right',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_lazuli_records_device_created
  on public.lazuli_drink_records (device_id, created_at desc);

-- 3. Enable Row Level Security (RLS)
alter table public.lazuli_profiles enable row level security;
alter table public.lazuli_drink_records enable row level security;

-- 4. Policies for lazuli_profiles
create policy "Allow select lazuli_profiles"
on public.lazuli_profiles for select
to anon, authenticated, service_role
using (true);

create policy "Allow insert lazuli_profiles"
on public.lazuli_profiles for insert
to anon, authenticated, service_role
with check (true);

create policy "Allow update lazuli_profiles"
on public.lazuli_profiles for update
to anon, authenticated, service_role
using (true)
with check (true);

-- 5. Policies for lazuli_drink_records
create policy "Allow select lazuli_drink_records"
on public.lazuli_drink_records for select
to anon, authenticated, service_role
using (true);

create policy "Allow insert lazuli_drink_records"
on public.lazuli_drink_records for insert
to anon, authenticated, service_role
with check (true);

create policy "Allow delete lazuli_drink_records"
on public.lazuli_drink_records for delete
to anon, authenticated, service_role
using (true);
