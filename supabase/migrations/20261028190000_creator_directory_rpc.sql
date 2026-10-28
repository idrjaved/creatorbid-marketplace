-- Secure creator directory for brands. NOT applied automatically: run manually in the Supabase SQL Editor
-- after owner approval. Additive and idempotent; it does not change any table, grant or RLS policy.
--
-- Brands get NO direct SELECT on public.creator_profiles. They call these SECURITY DEFINER functions,
-- which verify the caller is a signed-in brand and return only approved public columns.
-- creator_private_profiles (gender, age) is never read.
--
-- Security notes: functions run as their owner (the SQL Editor role, normally postgres, which bypasses RLS
-- on creator_profiles; this is why access is gated inside the function). search_path is empty and every
-- object is schema-qualified. EXECUTE is revoked from PUBLIC/anon and granted only to authenticated.
-- Pre-flight checks abort (before any change) if columns are missing or a same-named function that this
-- migration did not create already exists.

-- Pre-flight 1: refuse to run if the expected creator_profiles columns are missing.
do $$
declare
  v_missing text;
begin
  select string_agg(expected.column_name, ', ')
  into v_missing
  from unnest(array[
    'id', 'display_name', 'bio', 'tiktok', 'instagram', 'youtube', 'niche', 'other_niche',
    'followers', 'avg_views', 'engagement_rate', 'portfolio_url', 'asking_rate_usd', 'avatar_path',
    'location_city', 'location_country', 'location_legacy', 'featured_videos'
  ]) as expected(column_name)
  where not exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = 'creator_profiles'
      and c.column_name = expected.column_name
  );
  if v_missing is not null then
    raise exception 'public.creator_profiles is missing expected columns: %. Apply the earlier creator profile migrations first.', v_missing;
  end if;
end $$;

-- Pre-flight 2: never overwrite a same-named function that this migration did not create.
-- Functions created here carry the comment 'creatorbid:creator_directory_v1'.
do $$
declare
  v_conflict text;
begin
  select string_agg(p.oid::regprocedure::text, ', ')
  into v_conflict
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname in ('creator_directory_is_brand', 'search_creator_directory', 'get_creator_directory_profile')
    and coalesce(obj_description(p.oid, 'pg_proc'), '') <> 'creatorbid:creator_directory_v1';
  if v_conflict is not null then
    raise exception 'Refusing to overwrite existing function(s) not created by this migration: %', v_conflict;
  end if;
end $$;

create or replace function public.creator_directory_is_brand()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid()) and profiles.role = 'brand'
  );
$$;

create or replace function public.search_creator_directory(
  p_q text default null,
  p_country text default null,
  p_city text default null,
  p_niche_patterns text[] default null,
  p_platform text default null,
  p_min_followers bigint default null,
  p_max_followers bigint default null,
  p_min_engagement numeric default null,
  p_max_engagement numeric default null,
  p_min_rate numeric default null,
  p_max_rate numeric default null,
  p_limit integer default 24,
  p_offset integer default 0
)
returns table (
  id uuid,
  display_name text,
  bio text,
  tiktok text,
  instagram text,
  youtube text,
  niche text,
  other_niche text,
  followers bigint,
  avg_views bigint,
  engagement_rate numeric,
  asking_rate_usd numeric,
  avatar_path text,
  location_city text,
  location_country text,
  location_legacy text,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 48);
  v_offset integer := least(greatest(coalesce(p_offset, 0), 0), 960);
  v_q text := nullif(left(btrim(coalesce(p_q, '')), 60), '');
  v_city text := nullif(left(btrim(coalesce(p_city, '')), 100), '');
begin
  if (select auth.uid()) is null or not public.creator_directory_is_brand() then
    raise exception 'Only signed-in brand accounts can search creators' using errcode = '42501';
  end if;

  return query
  select
    c.id, c.display_name::text, c.bio::text, c.tiktok::text, c.instagram::text, c.youtube::text,
    c.niche::text, c.other_niche::text, c.followers::bigint, c.avg_views::bigint,
    c.engagement_rate::numeric, c.asking_rate_usd::numeric, c.avatar_path::text,
    c.location_city::text, c.location_country::text, c.location_legacy::text,
    count(*) over ()
  from public.creator_profiles c
  where (p_country is null or p_country = '' or c.location_country = p_country)
    and (v_city is null or c.location_city ilike '%' || replace(replace(replace(v_city, '\', '\\'), '%', '\%'), '_', '\_') || '%')
    and (p_platform is null or p_platform = ''
         or (p_platform = 'Instagram' and nullif(btrim(c.instagram), '') is not null)
         or (p_platform = 'TikTok' and nullif(btrim(c.tiktok), '') is not null)
         or (p_platform = 'YouTube' and nullif(btrim(c.youtube), '') is not null))
    and (p_niche_patterns is null or cardinality(p_niche_patterns) = 0
         or c.niche ilike any (select '%' || replace(replace(replace(left(pat, 80), '\', '\\'), '%', '\%'), '_', '\_') || '%' from unnest(p_niche_patterns) as pat))
    and (v_q is null or (
         select bool_or(field ilike '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%')
         from unnest(array[c.display_name::text, c.bio::text, c.instagram::text, c.tiktok::text, c.youtube::text]) as field))
    and (p_min_followers is null or c.followers >= p_min_followers)
    and (p_max_followers is null or c.followers <= p_max_followers)
    and (p_min_engagement is null or c.engagement_rate >= p_min_engagement)
    and (p_max_engagement is null or c.engagement_rate <= p_max_engagement)
    and (p_min_rate is null or c.asking_rate_usd >= p_min_rate)
    and (p_max_rate is null or c.asking_rate_usd <= p_max_rate)
  order by c.followers desc nulls last, c.id
  limit v_limit offset v_offset;
end;
$$;

create or replace function public.get_creator_directory_profile(p_creator_id uuid)
returns table (
  id uuid,
  display_name text,
  bio text,
  tiktok text,
  instagram text,
  youtube text,
  niche text,
  other_niche text,
  followers bigint,
  avg_views bigint,
  engagement_rate numeric,
  portfolio_url text,
  asking_rate_usd numeric,
  avatar_path text,
  location_city text,
  location_country text,
  location_legacy text,
  featured_videos jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.creator_directory_is_brand() then
    raise exception 'Only signed-in brand accounts can view creators' using errcode = '42501';
  end if;

  return query
  select
    c.id, c.display_name::text, c.bio::text, c.tiktok::text, c.instagram::text, c.youtube::text,
    c.niche::text, c.other_niche::text, c.followers::bigint, c.avg_views::bigint,
    c.engagement_rate::numeric, c.portfolio_url::text, c.asking_rate_usd::numeric, c.avatar_path::text,
    c.location_city::text, c.location_country::text, c.location_legacy::text, c.featured_videos
  from public.creator_profiles c
  where c.id = p_creator_id;
end;
$$;

comment on function public.creator_directory_is_brand() is 'creatorbid:creator_directory_v1';
comment on function public.search_creator_directory(text, text, text, text[], text, bigint, bigint, numeric, numeric, numeric, numeric, integer, integer) is 'creatorbid:creator_directory_v1';
comment on function public.get_creator_directory_profile(uuid) is 'creatorbid:creator_directory_v1';

revoke all on function public.creator_directory_is_brand() from public, anon;
revoke all on function public.search_creator_directory(text, text, text, text[], text, bigint, bigint, numeric, numeric, numeric, numeric, integer, integer) from public, anon;
revoke all on function public.get_creator_directory_profile(uuid) from public, anon;
grant execute on function public.creator_directory_is_brand() to authenticated;
grant execute on function public.search_creator_directory(text, text, text, text[], text, bigint, bigint, numeric, numeric, numeric, numeric, integer, integer) to authenticated;
grant execute on function public.get_creator_directory_profile(uuid) to authenticated;

-- Rollback:
--   drop function public.search_creator_directory(text, text, text, text[], text, bigint, bigint, numeric, numeric, numeric, numeric, integer, integer);
--   drop function public.get_creator_directory_profile(uuid);
--   drop function public.creator_directory_is_brand();
