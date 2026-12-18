-- Dedicated CinemaFlow database only; never apply to Senlie.
create extension if not exists pgcrypto;
create table if not exists public.profiles (id uuid primary key references auth.users(id) on delete cascade, display_name text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.favorites (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, movie_external_id text not null, movie_title text not null, created_at timestamptz not null default now(), unique(user_id,movie_external_id));
create table if not exists public.booking_records (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, provider text not null, provider_reference text, status text not null check(status in ('pending_handoff','confirmed','cancelled','failed')), cinema_external_id text not null, screening_external_id text not null, movie_external_id text not null, seats text[] not null default '{}', amount_minor integer check(amount_minor is null or amount_minor>=0), currency text not null default 'DOP' check(currency='DOP'), confirmed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), constraint confirmed_requires_reference check(status<>'confirmed' or (provider_reference is not null and confirmed_at is not null)));
create table if not exists public.notification_preferences (user_id uuid primary key references auth.users(id) on delete cascade, email_enabled boolean not null default true, push_enabled boolean not null default false, promotions_enabled boolean not null default false, updated_at timestamptz not null default now());
create index if not exists favorites_user_created_idx on public.favorites(user_id,created_at desc);
create index if not exists bookings_user_created_idx on public.booking_records(user_id,created_at desc);
alter table public.profiles enable row level security;
alter table public.favorites enable row level security;
alter table public.booking_records enable row level security;
alter table public.notification_preferences enable row level security;
create policy "Users can read own profile" on public.profiles for select using(auth.uid()=id);
create policy "Users can create own profile" on public.profiles for insert with check(auth.uid()=id);
create policy "Users can update own profile" on public.profiles for update using(auth.uid()=id) with check(auth.uid()=id);
create policy "Users manage own favorites" on public.favorites for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
create policy "Users read own booking records" on public.booking_records for select using(auth.uid()=user_id);
create policy "Users read own notification preferences" on public.notification_preferences for select using(auth.uid()=user_id);
create policy "Users manage own notification preferences" on public.notification_preferences for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
-- Booking writes are server-only after a verified provider response. Never expose service-role keys in browsers.
