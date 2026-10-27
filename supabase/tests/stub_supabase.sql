-- Minimal stand-ins for the Supabase objects the messaging migrations depend on.
-- For local testing against a plain PostgreSQL database only; never run this on Supabase.
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
create schema auth;
create schema storage;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid default gen_random_uuid() primary key, bucket_id text, name text, owner_id text, metadata jsonb);
alter table storage.objects enable row level security;
grant usage on schema auth, storage, public to authenticated, service_role;
grant execute on function auth.uid() to authenticated, service_role;
grant select, insert on storage.objects to authenticated;
create table public.profiles (id uuid primary key, role text);
create table public.creator_profiles (id uuid primary key, display_name text);
create table public.brand_profiles (id uuid primary key, company_name text);
create table public.campaigns (id uuid primary key default gen_random_uuid(), brand_id uuid, title text);
create table public.bids (id uuid primary key default gen_random_uuid(), campaign_id uuid, creator_id uuid, status text);
grant select on public.profiles, public.campaigns, public.bids to authenticated;
