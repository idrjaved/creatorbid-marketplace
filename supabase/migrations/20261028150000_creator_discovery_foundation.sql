-- Creator Discovery, Phase 1 foundation. Safe to re-run: every statement is idempotent. Additive only: it does not alter any existing table.
-- Apply manually in the Supabase SQL Editor (see README). Brands reach discovery data only through
-- the security-definer RPCs below; the discovery tables have no direct grants for API roles.

create table if not exists public.discovery_data_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  kind text not null check (kind in ('demo', 'registered', 'csv_import', 'licensed_api', 'manual')),
  license_notes text,
  allows_brand_display boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.discovery_creators (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (length(btrim(display_name)) between 1 and 120),
  bio text check (bio is null or length(bio) <= 1000),
  country_code char(2) check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  city text check (city is null or length(city) <= 120),
  niches text[] not null default '{}',
  source_type text not null default 'discovered' check (source_type in ('discovered', 'registered')),
  claim_status text not null default 'unclaimed' check (claim_status in ('unclaimed', 'pending', 'claimed')),
  claimed_user_id uuid unique references auth.users (id) on delete set null,
  data_source_id uuid references public.discovery_data_sources (id),
  is_demo boolean not null default false,
  is_listed boolean not null default true,
  removed_at timestamptz,
  merged_into_id uuid references public.discovery_creators (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.discovery_creator_accounts (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.discovery_creators (id) on delete cascade,
  platform text not null check (platform in ('Instagram', 'TikTok', 'YouTube', 'Facebook', 'Telegram', 'X (Twitter)', 'Snapchat')),
  username text not null check (length(btrim(username)) between 1 and 100),
  username_normalized text generated always as (lower(btrim(username))) stored,
  profile_url text,
  followers bigint check (followers is null or followers >= 0),
  avg_views bigint check (avg_views is null or avg_views >= 0),
  engagement_rate numeric(5, 2) check (engagement_rate is null or engagement_rate between 0 and 100),
  metrics_origin text check (metrics_origin in ('self_reported', 'estimated', 'independently_verified')),
  metrics_updated_at timestamptz,
  ownership_status text not null default 'unverified' check (ownership_status in ('unverified', 'claim_pending', 'verified')),
  created_at timestamptz not null default now(),
  unique (platform, username_normalized)
);

create table if not exists public.discovery_metric_snapshots (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.discovery_creator_accounts (id) on delete cascade,
  captured_at timestamptz not null default now(),
  followers bigint check (followers is null or followers >= 0),
  avg_views bigint check (avg_views is null or avg_views >= 0),
  engagement_rate numeric(5, 2) check (engagement_rate is null or engagement_rate between 0 and 100),
  metrics_origin text check (metrics_origin in ('self_reported', 'estimated', 'independently_verified')),
  data_source_id uuid references public.discovery_data_sources (id)
);

create table if not exists public.brand_shortlists (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);
create unique index if not exists brand_shortlists_brand_name_idx on public.brand_shortlists (brand_id, lower(btrim(name)));

create table if not exists public.brand_shortlist_items (
  shortlist_id uuid not null references public.brand_shortlists (id) on delete cascade,
  creator_id uuid not null references public.discovery_creators (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (shortlist_id, creator_id)
);

create extension if not exists pg_trgm with schema extensions;

create index if not exists discovery_creators_listing_idx on public.discovery_creators (country_code, id)
  where is_listed and removed_at is null and merged_into_id is null;
create index if not exists discovery_creators_niches_idx on public.discovery_creators using gin (niches);
create index if not exists discovery_creators_name_trgm_idx on public.discovery_creators
  using gin (display_name extensions.gin_trgm_ops);
create index if not exists discovery_accounts_platform_followers_idx
  on public.discovery_creator_accounts (platform, followers desc);
create index if not exists discovery_accounts_creator_idx on public.discovery_creator_accounts (creator_id);
create index if not exists discovery_accounts_username_trgm_idx on public.discovery_creator_accounts
  using gin (username_normalized extensions.gin_trgm_ops);
create index if not exists discovery_snapshots_account_idx
  on public.discovery_metric_snapshots (account_id, captured_at desc);
create index if not exists brand_shortlist_items_creator_idx on public.brand_shortlist_items (creator_id);

alter table public.discovery_data_sources enable row level security;
alter table public.discovery_creators enable row level security;
alter table public.discovery_creator_accounts enable row level security;
alter table public.discovery_metric_snapshots enable row level security;
alter table public.brand_shortlists enable row level security;
alter table public.brand_shortlist_items enable row level security;

revoke all on public.discovery_data_sources, public.discovery_creators,
  public.discovery_creator_accounts, public.discovery_metric_snapshots,
  public.brand_shortlists, public.brand_shortlist_items from anon, authenticated, public;

grant select, insert, update, delete on public.brand_shortlists to authenticated;
grant select, insert, delete on public.brand_shortlist_items to authenticated;

create or replace function public.is_brand_user()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from public.profiles
    where profiles.id = auth.uid() and profiles.role = 'brand'
  );
$$;
revoke all on function public.is_brand_user() from public, anon;
grant execute on function public.is_brand_user() to authenticated;

create or replace function public.is_listed_discovery_creator(p_creator_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from public.discovery_creators c
    where c.id = p_creator_id and c.is_listed and c.removed_at is null and c.merged_into_id is null
  );
$$;
revoke all on function public.is_listed_discovery_creator(uuid) from public, anon;
grant execute on function public.is_listed_discovery_creator(uuid) to authenticated;

drop policy if exists "Brands manage their own shortlists" on public.brand_shortlists;
create policy "Brands manage their own shortlists"
  on public.brand_shortlists
  for all
  to authenticated
  using (brand_id = (select auth.uid()) and public.is_brand_user())
  with check (brand_id = (select auth.uid()) and public.is_brand_user());

drop policy if exists "Brands manage items in their own shortlists" on public.brand_shortlist_items;
create policy "Brands manage items in their own shortlists"
  on public.brand_shortlist_items
  for all
  to authenticated
  using (
    public.is_brand_user() and exists (
      select 1 from public.brand_shortlists s
      where s.id = brand_shortlist_items.shortlist_id and s.brand_id = (select auth.uid())
    )
  )
  with check (
    public.is_brand_user() and exists (
      select 1 from public.brand_shortlists s
      where s.id = brand_shortlist_items.shortlist_id and s.brand_id = (select auth.uid())
    )
    and public.is_listed_discovery_creator(brand_shortlist_items.creator_id)
  );

-- Search: brands only, capped page size and depth, listed profiles only, no private fields.
create or replace function public.search_discovery_creators(
  p_query text default null,
  p_country_code text default null,
  p_niche text default null,
  p_platform text default null,
  p_min_followers bigint default null,
  p_max_followers bigint default null,
  p_min_engagement numeric default null,
  p_max_engagement numeric default null,
  p_limit integer default 24,
  p_offset integer default 0
)
returns table (
  id uuid,
  display_name text,
  country_code char(2),
  city text,
  niches text[],
  source_type text,
  claim_status text,
  is_demo boolean,
  platform text,
  username text,
  followers bigint,
  avg_views bigint,
  engagement_rate numeric,
  metrics_origin text,
  metrics_updated_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 48);
  v_offset integer := least(greatest(coalesce(p_offset, 0), 0), 960);
  v_query text := nullif(btrim(coalesce(p_query, '')), '');
  v_pattern text;
begin
  if auth.uid() is null or not public.is_brand_user() then
    raise exception 'Creator discovery is available to brand accounts only' using errcode = '42501';
  end if;
  if v_query is not null then
    v_query := left(v_query, 100);
    v_pattern := '%' || replace(replace(replace(v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  with matched as (
    select distinct on (c.id)
      c.id, c.display_name, c.country_code, c.city, c.niches, c.source_type, c.claim_status,
      c.is_demo, a.platform, a.username, a.followers, a.avg_views, a.engagement_rate,
      a.metrics_origin, a.metrics_updated_at
    from public.discovery_creators c
    join public.discovery_creator_accounts a on a.creator_id = c.id
    where c.is_listed and c.removed_at is null and c.merged_into_id is null
      and (p_country_code is null or c.country_code = upper(p_country_code))
      and (p_niche is null or p_niche = any (c.niches))
      and (p_platform is null or a.platform = p_platform)
      and (p_min_followers is null or a.followers >= p_min_followers)
      and (p_max_followers is null or a.followers <= p_max_followers)
      and (p_min_engagement is null or a.engagement_rate >= p_min_engagement)
      and (p_max_engagement is null or a.engagement_rate <= p_max_engagement)
      and (
        v_query is null
        or c.display_name ilike v_pattern
        or a.username_normalized like lower(v_pattern)
        or coalesce(c.bio, '') ilike v_pattern
      )
    order by c.id, a.followers desc nulls last
  )
  select m.id, m.display_name, m.country_code, m.city, m.niches, m.source_type, m.claim_status,
         m.is_demo, m.platform, m.username, m.followers, m.avg_views, m.engagement_rate,
         m.metrics_origin, m.metrics_updated_at, count(*) over ()
  from matched m
  order by m.followers desc nulls last, m.id
  limit v_limit offset v_offset;
end;
$$;

create or replace function public.get_discovery_creator(p_creator_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  result jsonb;
begin
  if auth.uid() is null or not public.is_brand_user() then
    raise exception 'Creator discovery is available to brand accounts only' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'id', c.id,
    'display_name', c.display_name,
    'bio', c.bio,
    'country_code', c.country_code,
    'city', c.city,
    'niches', c.niches,
    'source_type', c.source_type,
    'claim_status', c.claim_status,
    'is_demo', c.is_demo,
    'accounts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'platform', a.platform,
        'username', a.username,
        'profile_url', a.profile_url,
        'followers', a.followers,
        'avg_views', a.avg_views,
        'engagement_rate', a.engagement_rate,
        'metrics_origin', a.metrics_origin,
        'metrics_updated_at', a.metrics_updated_at,
        'ownership_status', a.ownership_status,
        'history', coalesce((
          select jsonb_agg(jsonb_build_object(
            'captured_at', s.captured_at, 'followers', s.followers,
            'avg_views', s.avg_views, 'engagement_rate', s.engagement_rate
          ) order by s.captured_at)
          from (
            select * from public.discovery_metric_snapshots
            where account_id = a.id order by captured_at desc limit 24
          ) s
        ), '[]'::jsonb)
      ) order by a.followers desc nulls last)
      from public.discovery_creator_accounts a where a.creator_id = c.id
    ), '[]'::jsonb)
  )
  into result
  from public.discovery_creators c
  where c.id = p_creator_id and c.is_listed and c.removed_at is null and c.merged_into_id is null;

  return result;
end;
$$;

revoke all on function public.search_discovery_creators(text, text, text, text, bigint, bigint, numeric, numeric, integer, integer) from public, anon;
revoke all on function public.get_discovery_creator(uuid) from public, anon;
grant execute on function public.search_discovery_creators(text, text, text, text, bigint, bigint, numeric, numeric, integer, integer) to authenticated;
grant execute on function public.get_discovery_creator(uuid) to authenticated;

notify pgrst, 'reload schema';
