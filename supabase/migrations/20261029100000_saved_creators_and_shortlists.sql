-- CreatorBid 2.0 Phase 2: saved creators and shortlists for brands.
-- NOT applied automatically: run manually in the Supabase SQL Editor after owner approval.
-- Additive and repeatable: creates new objects only (IF NOT EXISTS / drop-and-recreate of this
-- migration's own policies and function). It does not alter any existing table, grant or policy.
--
-- Requires public.profiles (id, role) and the creator directory migration
-- (20261028190000_creator_directory_rpc.sql) for public.creator_directory_is_brand().

do $$
begin
  if to_regprocedure('public.creator_directory_is_brand()') is null then
    raise exception 'Apply 20261028190000_creator_directory_rpc.sql first.';
  end if;
end $$;

-- Saved creators: one row per (brand, creator); the primary key prevents duplicates.
create table if not exists public.saved_creators (
  brand_id uuid not null references auth.users (id) on delete cascade,
  creator_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (brand_id, creator_id)
);

-- Shortlists: names are unique per brand, case-insensitively.
create table if not exists public.creator_shortlists (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, brand_id)
);

create unique index if not exists creator_shortlists_brand_name_key
  on public.creator_shortlists (brand_id, lower(btrim(name)));

-- Shortlist members: the composite foreign key guarantees the row's brand owns the shortlist.
create table if not exists public.shortlist_creators (
  shortlist_id uuid not null,
  brand_id uuid not null,
  creator_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (shortlist_id, creator_id),
  foreign key (shortlist_id, brand_id)
    references public.creator_shortlists (id, brand_id) on delete cascade
);

create index if not exists shortlist_creators_brand_idx on public.shortlist_creators (brand_id);

alter table public.saved_creators enable row level security;
alter table public.creator_shortlists enable row level security;
alter table public.shortlist_creators enable row level security;

-- saved_creators policies
drop policy if exists "Brands can view their saved creators" on public.saved_creators;
create policy "Brands can view their saved creators" on public.saved_creators
  for select to authenticated
  using (brand_id = (select auth.uid()) and public.creator_directory_is_brand());

drop policy if exists "Brands can save creators" on public.saved_creators;
create policy "Brands can save creators" on public.saved_creators
  for insert to authenticated
  with check (brand_id = (select auth.uid()) and public.creator_directory_is_brand());

drop policy if exists "Brands can unsave creators" on public.saved_creators;
create policy "Brands can unsave creators" on public.saved_creators
  for delete to authenticated
  using (brand_id = (select auth.uid()) and public.creator_directory_is_brand());

-- creator_shortlists policies
drop policy if exists "Brands can view their shortlists" on public.creator_shortlists;
create policy "Brands can view their shortlists" on public.creator_shortlists
  for select to authenticated
  using (brand_id = (select auth.uid()) and public.creator_directory_is_brand());

drop policy if exists "Brands can create shortlists" on public.creator_shortlists;
create policy "Brands can create shortlists" on public.creator_shortlists
  for insert to authenticated
  with check (brand_id = (select auth.uid()) and public.creator_directory_is_brand());

drop policy if exists "Brands can rename their shortlists" on public.creator_shortlists;
create policy "Brands can rename their shortlists" on public.creator_shortlists
  for update to authenticated
  using (brand_id = (select auth.uid()) and public.creator_directory_is_brand())
  with check (brand_id = (select auth.uid()) and public.creator_directory_is_brand());

drop policy if exists "Brands can delete their shortlists" on public.creator_shortlists;
create policy "Brands can delete their shortlists" on public.creator_shortlists
  for delete to authenticated
  using (brand_id = (select auth.uid()) and public.creator_directory_is_brand());

-- shortlist_creators policies
drop policy if exists "Brands can view their shortlist creators" on public.shortlist_creators;
create policy "Brands can view their shortlist creators" on public.shortlist_creators
  for select to authenticated
  using (brand_id = (select auth.uid()) and public.creator_directory_is_brand());

drop policy if exists "Brands can add creators to their shortlists" on public.shortlist_creators;
create policy "Brands can add creators to their shortlists" on public.shortlist_creators
  for insert to authenticated
  with check (brand_id = (select auth.uid()) and public.creator_directory_is_brand());

drop policy if exists "Brands can remove creators from their shortlists" on public.shortlist_creators;
create policy "Brands can remove creators from their shortlists" on public.shortlist_creators
  for delete to authenticated
  using (brand_id = (select auth.uid()) and public.creator_directory_is_brand());

revoke all on public.saved_creators, public.creator_shortlists, public.shortlist_creators
  from anon, public;
grant select, insert, delete on public.saved_creators to authenticated;
grant select, insert, update, delete on public.creator_shortlists to authenticated;
grant select, insert, delete on public.shortlist_creators to authenticated;
-- Only the name may be renamed; ownership columns are immutable.
revoke update on public.creator_shortlists from authenticated;
grant update (name, updated_at) on public.creator_shortlists to authenticated;

-- Creator summaries for the caller's own saved and shortlisted creators only. Brands have no direct
-- SELECT on creator_profiles, so this SECURITY DEFINER function returns the same approved public
-- columns as the creator directory, restricted to creators the calling brand saved or shortlisted.
do $$
declare
  v_conflict text;
begin
  select p.oid::regprocedure::text into v_conflict
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and p.proname = 'list_my_saved_creators'
    and coalesce(obj_description(p.oid, 'pg_proc'), '') <> 'creatorbid:saved_creators_v1';
  if v_conflict is not null then
    raise exception 'Refusing to overwrite existing function not created by this migration: %', v_conflict;
  end if;
end $$;

create or replace function public.list_my_saved_creators()
returns table (
  id uuid,
  display_name text,
  niche text,
  other_niche text,
  followers bigint,
  engagement_rate numeric,
  asking_rate_usd numeric,
  avatar_path text,
  location_city text,
  location_country text,
  location_legacy text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.creator_directory_is_brand() then
    raise exception 'Only signed-in brand accounts can view saved creators' using errcode = '42501';
  end if;

  return query
  select
    c.id, c.display_name::text, c.niche::text, c.other_niche::text, c.followers::bigint,
    c.engagement_rate::numeric, c.asking_rate_usd::numeric, c.avatar_path::text,
    c.location_city::text, c.location_country::text, c.location_legacy::text
  from public.creator_profiles c
  where c.id in (
    select s.creator_id from public.saved_creators s where s.brand_id = (select auth.uid())
    union
    select m.creator_id from public.shortlist_creators m where m.brand_id = (select auth.uid())
  );
end;
$$;

comment on function public.list_my_saved_creators() is 'creatorbid:saved_creators_v1';
revoke all on function public.list_my_saved_creators() from public, anon;
grant execute on function public.list_my_saved_creators() to authenticated;

notify pgrst, 'reload schema';

-- Rollback (destroys saved data):
--   drop function public.list_my_saved_creators();
--   drop table public.shortlist_creators, public.creator_shortlists, public.saved_creators;
