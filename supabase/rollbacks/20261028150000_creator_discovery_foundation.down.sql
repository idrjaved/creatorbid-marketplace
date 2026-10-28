-- Manual rollback for 20261028150000_creator_discovery_foundation.sql. Not run automatically.
-- Drops only objects created by that migration; existing marketplace tables are untouched.
drop function if exists public.get_discovery_creator(uuid);
drop function if exists public.search_discovery_creators(text, text, text, text, bigint, bigint, numeric, numeric, integer, integer);
drop table if exists public.brand_shortlist_items;
drop table if exists public.brand_shortlists;
drop table if exists public.discovery_metric_snapshots;
drop table if exists public.discovery_creator_accounts;
drop table if exists public.discovery_creators;
drop table if exists public.discovery_data_sources;
drop function if exists public.is_listed_discovery_creator(uuid);
drop function if exists public.is_brand_user();
notify pgrst, 'reload schema';
