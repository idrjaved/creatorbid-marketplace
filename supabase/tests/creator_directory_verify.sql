-- Scratch-database test for 20261028190000_creator_directory_rpc.sql. Never run against production.
-- Usage: psql -v ON_ERROR_STOP=1 -f stub_supabase.sql -f creator_directory_fixture.sql -f migration -f this file
-- Requires the stub schema plus creator_profiles columns and creator_private_profiles (see fixture block).
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);

do $$
declare n int;
begin
  -- literal wildcard handling in keyword search
  select count(*) into n from public.search_creator_directory(p_q => '%'); assert n = 1, 'percent must be literal';
  select count(*) into n from public.search_creator_directory(p_q => '_'); assert n = 1, 'underscore must be literal';
  select count(*) into n from public.search_creator_directory(p_q => 'a\b'); assert n = 1, 'backslash must be literal';
  select count(*) into n from public.search_creator_directory(p_q => '\'); assert n = 1, 'lone backslash must be literal';
  select count(*) into n from public.search_creator_directory(p_q => 'zzz'); assert n = 0, 'no match';
  -- city and niche escaping
  select count(*) into n from public.search_creator_directory(p_city => '%'); assert n = 0, 'city percent must be literal';
  select count(*) into n from public.search_creator_directory(p_city => 'Mad_id'); assert n = 0, 'city underscore must be literal';
  select count(*) into n from public.search_creator_directory(p_city => 'madrid'); assert n = 1, 'city ilike';
  select count(*) into n from public.search_creator_directory(p_niche_patterns => array['%']); assert n = 0, 'niche percent literal';
  select count(*) into n from public.search_creator_directory(p_niche_patterns => array['Beauty & Skincare']); assert n = 1, 'niche match';
  -- limits are clamped
  select count(*) into n from public.search_creator_directory(p_limit => 100000, p_offset => -5); assert n <= 48, 'limit clamp';
  -- no direct table access, private data unreachable
  begin
    perform 1 from public.creator_profiles; assert false, 'direct select must be denied';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from public.creator_private_profiles; assert false, 'private select must be denied';
  exception when insufficient_privilege then null; end;
end $$;

-- non-brand rejected
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
do $$ begin
  begin perform * from public.search_creator_directory(); assert false, 'creator must be rejected';
  exception when insufficient_privilege then null; end;
  begin perform * from public.get_creator_directory_profile('00000000-0000-0000-0000-0000000000c1'); assert false, 'creator must be rejected';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- anon cannot execute; safety properties of the definer functions
do $$
declare bad int;
begin
  assert not has_function_privilege('anon', 'public.get_creator_directory_profile(uuid)', 'execute'), 'anon execute';
  assert not has_function_privilege('public', 'public.get_creator_directory_profile(uuid)', 'execute'), 'public execute';
  assert has_function_privilege('authenticated', 'public.get_creator_directory_profile(uuid)', 'execute'), 'authenticated execute';
  select count(*) into bad from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('creator_directory_is_brand','search_creator_directory','get_creator_directory_profile')
     and (not p.prosecdef or p.proconfig is null or not ('search_path=""' = any (p.proconfig)));
  assert bad = 0, 'definer functions must pin an empty search_path';
end $$;
rollback;
select 'creator directory tests passed' as result;
