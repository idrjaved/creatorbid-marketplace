-- Synthetic fixtures only, in the disposable container created by the runner.
create function public.test_assert(ok boolean, label text)
returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'FAILED: %', label; end if;
end $$;
grant execute on function public.test_assert(boolean, text) to authenticated, anon;
grant usage on schema public to anon;

insert into auth.users (id) values
  ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'),
  ('00000000-0000-0000-0000-0000000000c1');
insert into creator_ingestion.administrators (user_id)
  values ('00000000-0000-0000-0000-000000000001');
insert into public.external_creator_sources (id, name, processing_basis, enabled)
  values ('10000000-0000-0000-0000-000000000001', 'Synthetic local fixture', 'Test only', true);

-- Catalog-wide privilege assertions, rather than a proxy check on just one table.
select public.test_assert(
  (select bool_and(c.relrowsecurity)
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where ((n.nspname = 'public' and c.relname like 'external_creator%')
      or (n.nspname = 'creator_ingestion' and c.relname = 'administrators'))
   and c.relkind = 'r'), 'RLS on every new table');
select public.test_assert(
  not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace
    and proname in ('external_creator_is_admin', 'import_external_creators') and prosecdef),
  'Public API functions stay security invoker');
select public.test_assert(
  (select count(*) = 1 from pg_proc p
   where p.prosecdef and p.pronamespace = 'creator_ingestion'::regnamespace),
  'Exactly one ingestion definer function: the confined import write path');
select public.test_assert(
  (select p.proname = 'import_external_creators'
     and p.proowner = (select oid from pg_roles where rolname = 'creator_ingestion_importer')
     and (p.proconfig @> array['search_path=""'] or p.proconfig @> array['search_path='])
     and not has_function_privilege('anon', p.oid, 'execute')
   from pg_proc p
   where p.prosecdef and p.pronamespace = 'creator_ingestion'::regnamespace),
  'Definer import is least-privilege owned with empty search_path and no anon execute');
select public.test_assert(
  (select not rolcanlogin and not rolsuper and not rolbypassrls and not rolcreaterole
   from pg_roles where rolname = 'creator_ingestion_importer'),
  'Importer role cannot log in, escalate or bypass RLS');
select public.test_assert(
  not has_schema_privilege('creator_ingestion_importer', 'creator_ingestion', 'create')
  and not has_schema_privilege('creator_ingestion_importer', 'public', 'create'),
  'Ownership-transfer CREATE privilege was revoked, not retained');
select public.test_assert(
  not pg_has_role('authenticated', 'creator_ingestion_importer', 'member')
  and not pg_has_role('anon', 'creator_ingestion_importer', 'member'),
  'Clients cannot assume the importer role');
select public.test_assert(
  not has_table_privilege('authenticated', 'public.external_creators', 'insert')
  and not has_table_privilege('authenticated', 'public.external_creator_accounts', 'insert')
  and not has_table_privilege('authenticated', 'public.external_creator_import_batches', 'insert')
  and not has_table_privilege('authenticated', 'public.external_creator_import_rows', 'insert'),
  'No direct insert grants on the four import-path tables');
select public.test_assert(
  not has_function_privilege('anon', 'public.import_external_creators(uuid,jsonb)', 'execute'),
  'Anonymous cannot execute import');
select public.test_assert(
  not has_table_privilege('authenticated', 'creator_ingestion.administrators', 'insert,update,delete'),
  'Clients cannot provision administrators');
select public.test_assert(
  not has_column_privilege('authenticated', 'public.external_creators', 'source_record_key', 'update'),
  'Provenance is not client mutable');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select public.test_assert(not public.external_creator_is_admin(), 'Brand is not an ingestion administrator');
do $$
begin
  begin
    perform public.import_external_creators('10000000-0000-0000-0000-000000000001', '[]');
    raise exception 'Unauthorized import succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform creator_ingestion.import_external_creators('10000000-0000-0000-0000-000000000001', '[]');
    raise exception 'Unauthorized direct definer call succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into creator_ingestion.administrators values (auth.uid(), now());
    raise exception 'Self provisioning succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.external_creators (source_id, source_record_key)
      values ('10000000-0000-0000-0000-000000000001', 'unauthorized');
    raise exception 'Unauthorized direct insert succeeded';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
select public.test_assert(public.external_creator_is_admin(), 'Owner-provisioned administrator recognized');
select public.test_assert((select count(*) = 1 from creator_ingestion.administrators), 'Admin reads only own membership');

do $$
declare v_batch uuid;
begin
  v_batch := public.import_external_creators('10000000-0000-0000-0000-000000000001', '[
    {"source_record_key":"1","accounts":[{"platform":"tiktok","handle":" @ALPHA ","followers":0}]},
    {"source_record_key":"2","accounts":[{"platform":"instagram","handle":"beta","engagement_rate_percent":0}]},
    {"source_record_key":"3","accounts":[{"platform":"youtube","platform_account_id":"UC-Test","profile_url":"https://www.youtube.com/channel/UC-Test","followers":9000000000}]},
    {"source_record_key":"4","accounts":[{"platform":"facebook","handle":"delta"}]},
    {"source_record_key":"5","accounts":[{"platform":"snapchat","handle":"epsilon"}]},
    {"source_record_key":"6","accounts":[{"platform":"x","handle":"zeta"}]},
    {"source_record_key":"1","creator_name":"Do not overwrite","accounts":[{"platform":"x","handle":"other"}]},
    {"source_record_key":"8","accounts":[{"platform":"tiktok","handle":"alpha"}]},
    {"source_record_key":"9","accounts":[{"platform":"x","handle":"negative","followers":-1}]},
    {"source_record_key":"10","accounts":[{"platform":"x","handle":"rate","engagement_rate_percent":101}]},
    {"source_record_key":"11","accounts":[{"platform":"instagram","profile_url":"https://evil.example/beta"}]},
    {"source_record_key":"12","last_verified_on":"9999-01-01","accounts":[{"platform":"x","handle":"future"}]},
    {"source_record_key":"13","accounts":[{"platform":"x","handle":"fraction","followers":1.5}]},
    {"source_record_key":"14","email":"never persisted","accounts":[{"platform":"x","handle":"private"}]},
    {"source_record_key":"15","accounts":{}},
    {"source_record_key":"16","accounts":[{"platform":"x","handle":"rollback"},{"platform":"x","handle":"bad","followers":-2}]},
    {"source_record_key":"17","accounts":[{"platform":"unsupported","handle":"unknown"}]},
    {"source_record_key":"18","accounts":[{"platform":"x","handle":"overflow","followers":9223372036854775808}]},
    {"source_record_key":"19","accounts":[{"platform":"x","handle":"string","followers":"NaN"}]},
    {"source_record_key":"20","accounts":[]},
    false,
    {"source_record_key":"22","creator_name":"Test créateur","country_code":"FR","city":"Paris","niche":"Art","last_verified_on":"2020-01-01",
      "accounts":[{"platform":"x","handle":"known","average_views":12,"average_likes":2.5,"average_comments":1,"engagement_rate_percent":4.2,"last_verified_on":"2020-01-01"}]},
    {"source_record_key":"23","accounts":[{"platform":"youtube","profile_url":"https://www.youtube.com/channel/UC-Test/"}]},
    {"source_record_key":null,"accounts":[{"platform":"x","handle":"missing"}]},
    {"source_record_key":"25","last_verified_on":"-infinity","accounts":[{"platform":"x","handle":"infinite"}]},
    {"source_record_key":"26","accounts":[{"platform":"x","handle":"invalid-date","last_verified_on":"not-a-date"}]},
    {"source_record_key":"27","accounts":[{"platform":"x","handle":"query","profile_url":"https://x.com/query?token=private"}]}
  ]');
  perform public.test_assert((select row_count = 27 and imported_by = auth.uid()
    from public.external_creator_import_batches where id = v_batch), 'Batch attributed and bounded');
  perform public.test_assert((select count(*) = 27 from public.external_creator_import_rows where batch_id = v_batch), 'Every input row has a report');
  perform public.test_assert((select count(*) = 7 from public.external_creator_import_rows where batch_id = v_batch and outcome = 'inserted'), 'Six platforms and optional data supported');
  perform public.test_assert((select count(*) = 3 from public.external_creator_import_rows where batch_id = v_batch and outcome = 'duplicate'), 'Provenance, handles and URLs deduplicated');
  perform public.test_assert((select count(*) = 17 from public.external_creator_import_rows where batch_id = v_batch and outcome = 'invalid'), 'Invalid rows isolated and reported');
  perform public.test_assert((select bool_and(error_code is not null) from public.external_creator_import_rows where batch_id = v_batch and outcome <> 'inserted'), 'Errors explicitly reported');
end $$;
select public.test_assert((select count(*) = 7 from public.external_creators), 'No partial creator records');
select public.test_assert((select count(*) = 7 from public.external_creator_accounts), 'No partial social accounts');
select public.test_assert(not exists (select 1 from public.external_creator_accounts where handle = 'rollback'), 'Entire failed row rolls back');
select public.test_assert((select creator_name is null and country_code is null and city is null and niche is null
  and last_verified_on is null and status = 'pending_review' from public.external_creators where source_record_key = '1'), 'Unknown facts remain NULL, import is not publication');
select public.test_assert((select followers = 0 and average_views is null and engagement_rate_percent is null
  and last_verified_on is null from public.external_creator_accounts where handle = 'alpha'), 'Known zero distinct from unknown');
select public.test_assert((select followers = 9000000000 from public.external_creator_accounts where platform = 'youtube'), 'Bigint follower counts');
select public.test_assert(not exists (select 1 from public.external_creator_claims), 'Import never links registered identities');

-- Even provisioned administrators cannot bypass the import function's source
-- validation, limits and audit logging with direct table writes.
do $$
declare v_batch uuid;
begin
  select id into v_batch from public.external_creator_import_batches limit 1;
  begin
    insert into public.external_creators (source_id, source_record_key, status)
      values ('10000000-0000-0000-0000-000000000001', 'bypass', 'active');
    raise exception 'Admin direct creator insert succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.external_creator_accounts (external_creator_id, platform, handle)
      select id, 'x', 'bypasshandle' from public.external_creators limit 1;
    raise exception 'Admin direct account insert succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.external_creator_import_batches (source_id, row_count)
      values ('10000000-0000-0000-0000-000000000001', 1);
    raise exception 'Fabricated audit batch accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.external_creator_import_rows (batch_id, row_number, outcome)
      values (v_batch, 499, 'inserted');
    raise exception 'Fabricated audit row accepted';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Retry never overwrites a record, including one suppressed for privacy reasons.
update public.external_creators set status = 'suppressed' where source_record_key = '1';
select public.import_external_creators('10000000-0000-0000-0000-000000000001',
  '[{"source_record_key":"1","creator_name":"Replacement","accounts":[{"platform":"x","handle":"replacement"}]}]');
select public.test_assert((select status = 'suppressed' and creator_name is null
  from public.external_creators where source_record_key = '1'), 'Retries never revive suppressed creators');

-- A new platform requires lookup data, not a schema change or import-function edit.
insert into public.external_creator_platforms values ('test_network', 'Test network');
insert into public.external_creator_platform_hosts values ('test_network', 'test.example');
select public.import_external_creators('10000000-0000-0000-0000-000000000001',
  '[{"source_record_key":"extension","accounts":[{"platform":"test_network","profile_url":"https://test.example/profile/test"}]}]');
select public.test_assert((select count(*) = 1 from public.external_creator_accounts where platform = 'test_network'), 'Platform registry is extensible');

do $$
declare v_batches bigint;
begin
  select count(*) into v_batches from public.external_creator_import_batches;
  begin
    perform public.import_external_creators('10000000-0000-0000-0000-000000000001', '{}');
    raise exception 'Invalid batch accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.import_external_creators('10000000-0000-0000-0000-000000000001', '[]');
    raise exception 'Empty batch accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.import_external_creators('10000000-0000-0000-0000-000000000001',
      (select jsonb_agg('{}'::jsonb) from generate_series(1,501)));
    raise exception 'Oversized batch accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.import_external_creators('10000000-0000-0000-0000-000000000001',
      jsonb_build_array(jsonb_build_object('creator_name', repeat('a',2097152))));
    raise exception 'Oversized payload accepted';
  exception when invalid_parameter_value then null;
  end;
  perform public.test_assert((select count(*) = v_batches from public.external_creator_import_batches), 'Invalid batches leave no audit artifacts');
end $$;
update public.external_creator_sources set enabled = false where id = '10000000-0000-0000-0000-000000000001';
do $$
begin
  begin
    perform public.import_external_creators('10000000-0000-0000-0000-000000000001', '[{}]');
    raise exception 'Disabled source accepted';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- Manual verification requires an actual registered profile and an accountable review.
insert into public.external_creator_claims (external_creator_id, registered_creator_id)
  select id, '00000000-0000-0000-0000-0000000000c1' from public.external_creators where source_record_key = '1';
do $$
begin
  begin
    update public.external_creator_claims set status = 'verified';
    raise exception 'Unreviewed claim verified';
  exception when check_violation or insufficient_privilege then null;
  end;
end $$;
update public.external_creator_claims set status = 'verified', reviewed_by = auth.uid(),
  reviewed_at = now(), verification_method = 'platform_challenge';
do $$
begin
  begin
    insert into public.external_creator_claims
      (external_creator_id, registered_creator_id, status, reviewed_by, reviewed_at, verification_method)
      select id, '00000000-0000-0000-0000-0000000000c1', 'verified', auth.uid(), now(), 'platform_challenge'
      from public.external_creators where source_record_key = '2';
    raise exception 'Multiple verified links accepted';
  exception when unique_violation then null;
  end;
  begin
    insert into public.external_creator_claims (external_creator_id, registered_creator_id)
      select id, '99999999-0000-0000-0000-000000000000' from public.external_creators limit 1;
    raise exception 'Nonregistered claim accepted';
  exception when foreign_key_violation then null;
  end;
end $$;

-- Both brands and creators must see no ingestion data, not even approved/active records.
update public.external_creators set status = 'active' where source_record_key = '2';
do $$
declare u text; t text; n bigint;
begin
  foreach u in array array['00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000c', ''] loop
    perform set_config('request.jwt.claim.sub', u, false);
    foreach t in array array[
      'external_creator_platforms','external_creator_platform_hosts','external_creator_sources',
      'external_creators','external_creator_accounts','external_creator_claims',
      'external_creator_import_batches','external_creator_import_rows'
    ] loop
      execute format('select count(*) from public.%I', t) into n;
      perform public.test_assert(n = 0, 'Non-admin reads blocked: ' || t);
    end loop;
    perform public.test_assert(not public.external_creator_is_admin(), 'No implicit admin privileges');
  end loop;
end $$;
reset role;
set role anon;
do $$
begin
  begin
    perform 1 from public.external_creators;
    raise exception 'Anonymous table access succeeded';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Phase 1/2 regression: the external tables never enter registered discovery or saved lists.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select public.test_assert((select count(*) = 1 from public.search_creator_directory()), 'Registered discovery unchanged');
select public.test_assert((select display_name = '100% a_b a\b'
  from public.get_creator_directory_profile('00000000-0000-0000-0000-0000000000c1')), 'Registered profile unchanged');
insert into public.saved_creators (brand_id, creator_id)
  values (auth.uid(), '00000000-0000-0000-0000-0000000000c1');
insert into public.creator_shortlists (id, brand_id, name)
  values ('20000000-0000-0000-0000-000000000001', auth.uid(), 'Regression');
insert into public.shortlist_creators (shortlist_id, brand_id, creator_id)
  values ('20000000-0000-0000-0000-000000000001', auth.uid(), '00000000-0000-0000-0000-0000000000c1');
select public.test_assert((select count(*) = 1 from public.list_my_saved_creators()), 'Saved and shortlisted registered creators unchanged');
reset role;

delete from creator_ingestion.administrators where user_id = '00000000-0000-0000-0000-000000000001';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
select public.test_assert(not public.external_creator_is_admin(), 'Revocation takes effect without a new JWT');
select public.test_assert((select count(*) = 0 from public.external_creators), 'Revoked administrator loses access');
reset role;
