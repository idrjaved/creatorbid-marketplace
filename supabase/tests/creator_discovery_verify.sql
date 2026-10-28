-- READ-ONLY checks to run in the Supabase SQL Editor after applying the Creator Discovery migration.
-- Every row should show ok = true.
select 'tables exist' as check, count(*) = 6 as ok
from information_schema.tables
where table_schema = 'public'
  and table_name in ('discovery_data_sources','discovery_creators','discovery_creator_accounts',
                     'discovery_metric_snapshots','brand_shortlists','brand_shortlist_items')
union all
select 'RLS enabled on all six', count(*) = 6
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relrowsecurity
  and c.relname in ('discovery_data_sources','discovery_creators','discovery_creator_accounts',
                    'discovery_metric_snapshots','brand_shortlists','brand_shortlist_items')
union all
select 'RPCs exist', count(*) = 2
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('search_discovery_creators','get_discovery_creator')
union all
select 'anon cannot run search', not has_function_privilege('anon',
  'public.search_discovery_creators(text,text,text,text,bigint,bigint,numeric,numeric,integer,integer)','EXECUTE')
union all
select 'signed-in users can run search', has_function_privilege('authenticated',
  'public.search_discovery_creators(text,text,text,text,bigint,bigint,numeric,numeric,integer,integer)','EXECUTE')
union all
select 'no direct access to discovery_creators', not has_table_privilege('authenticated','public.discovery_creators','SELECT')
union all
select 'existing profiles table untouched', exists (select 1 from information_schema.tables where table_schema='public' and table_name='profiles');
-- Informational: how many creators are visible to brands (0 until data or the demo seed is added).
select count(*) as discovery_creators_total, count(*) filter (where is_demo) as demo_creators from public.discovery_creators;
