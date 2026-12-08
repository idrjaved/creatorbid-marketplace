-- Phase 3 Task 1. Owner approval required; never applied by the application.
-- New objects only (plus one NOLOGIN helper role owning the confined import
-- function). Registered profiles, discovery RPCs and shortlist IDs are unchanged.
begin;

-- Intentionally fail on name collisions rather than adopt pre-existing objects.
create schema creator_ingestion;
revoke all on schema creator_ingestion from public, anon, authenticated;
grant usage on schema creator_ingestion to authenticated;

create table creator_ingestion.administrators (
  user_id uuid primary key references auth.users (id) on delete cascade,
  provisioned_at timestamptz not null default now()
);
alter table creator_ingestion.administrators enable row level security;
revoke all on creator_ingestion.administrators from public, anon, authenticated;
grant select on creator_ingestion.administrators to authenticated;
create policy administrators_read_self on creator_ingestion.administrators
  for select to authenticated using (user_id = (select auth.uid()));

create function public.external_creator_is_admin()
returns boolean language sql stable security invoker set search_path = ''
as $$
  select exists (
    select 1 from creator_ingestion.administrators where user_id = (select auth.uid())
  );
$$;
revoke all on function public.external_creator_is_admin() from public, anon, authenticated;
grant execute on function public.external_creator_is_admin() to authenticated;

create table public.external_creator_platforms (
  slug text primary key check (slug ~ '^[a-z][a-z0-9_]{0,39}$'),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80)
);
create table public.external_creator_platform_hosts (
  platform text not null references public.external_creator_platforms (slug),
  hostname text not null check (hostname = lower(hostname) and hostname ~ '^[a-z0-9.-]+$'),
  primary key (platform, hostname)
);
insert into public.external_creator_platforms values
  ('tiktok', 'TikTok'), ('instagram', 'Instagram'), ('youtube', 'YouTube'),
  ('facebook', 'Facebook'), ('snapchat', 'Snapchat'), ('x', 'X');
insert into public.external_creator_platform_hosts values
  ('tiktok', 'www.tiktok.com'), ('tiktok', 'tiktok.com'),
  ('instagram', 'www.instagram.com'), ('instagram', 'instagram.com'),
  ('youtube', 'www.youtube.com'), ('youtube', 'youtube.com'),
  ('facebook', 'www.facebook.com'), ('facebook', 'facebook.com'),
  ('snapchat', 'www.snapchat.com'), ('snapchat', 'snapchat.com'),
  ('x', 'x.com'), ('x', 'www.x.com'), ('x', 'twitter.com'), ('x', 'www.twitter.com');

create table public.external_creator_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 200),
  public_reference_url text check (
    public_reference_url is null or
    (char_length(public_reference_url) <= 2048 and public_reference_url ~ '^https://[a-z0-9.-]+/[^?#[:space:]]*$')
  ),
  -- Required operator attestation, not an inferred permission to reuse public data.
  processing_basis text not null check (char_length(btrim(processing_basis)) between 1 and 1000),
  enabled boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.external_creators (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.external_creator_sources (id),
  source_record_key text not null check (char_length(btrim(source_record_key)) between 1 and 200),
  creator_name text check (creator_name is null or char_length(btrim(creator_name)) between 1 and 200),
  country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  city text check (city is null or char_length(btrim(city)) between 1 and 100),
  niche text check (niche is null or char_length(btrim(niche)) between 1 and 100),
  last_verified_on date check (
    last_verified_on is null or
    (isfinite(last_verified_on) and last_verified_on >= date '0001-01-01' and last_verified_on <= current_date)
  ),
  status text not null default 'pending_review'
    check (status in ('pending_review', 'active', 'suppressed', 'archived')),
  created_at timestamptz not null default now(),
  unique (source_id, source_record_key)
);
create index external_creators_location_idx on public.external_creators (country_code, city)
  where status = 'active';
create index external_creators_niche_idx on public.external_creators (lower(niche))
  where status = 'active';
create index external_creators_review_idx on public.external_creators (status, last_verified_on, id);

create table public.external_creator_accounts (
  id uuid primary key default gen_random_uuid(),
  external_creator_id uuid not null references public.external_creators (id) on delete cascade,
  platform text not null references public.external_creator_platforms (slug),
  -- Canonical handles are platform-scoped, lower-case, without a leading @.
  handle text check (handle is null or handle ~ '^[a-z0-9._-]{1,100}$'),
  platform_account_id text check (
    platform_account_id is null or char_length(btrim(platform_account_id)) between 1 and 200
  ),
  profile_url text check (
    profile_url is null or
    (char_length(profile_url) <= 2048 and profile_url ~ '^https://[a-z0-9.-]+/[^?#[:space:]]+$')
  ),
  url_hostname text generated always as (substring(profile_url from '^https://([^/]+)/')) stored,
  followers bigint check (followers >= 0),
  average_views bigint check (average_views >= 0),
  average_likes numeric check (average_likes >= 0 and average_likes < 'Infinity'::numeric),
  average_comments numeric check (average_comments >= 0 and average_comments < 'Infinity'::numeric),
  engagement_rate_percent numeric check (engagement_rate_percent between 0 and 100),
  last_verified_on date check (
    last_verified_on is null or
    (isfinite(last_verified_on) and last_verified_on >= date '0001-01-01' and last_verified_on <= current_date)
  ),
  check (handle is not null or platform_account_id is not null or profile_url is not null),
  foreign key (platform, url_hostname) references public.external_creator_platform_hosts (platform, hostname)
);
create unique index external_creator_accounts_handle_key
  on public.external_creator_accounts (platform, handle) where handle is not null;
create unique index external_creator_accounts_platform_id_key
  on public.external_creator_accounts (platform, platform_account_id) where platform_account_id is not null;
create unique index external_creator_accounts_url_key
  on public.external_creator_accounts (platform, rtrim(profile_url, '/')) where profile_url is not null;
create index external_creator_accounts_creator_idx on public.external_creator_accounts (external_creator_id);
create index external_creator_accounts_followers_idx on public.external_creator_accounts (platform, followers desc nulls last);
create index external_creator_accounts_engagement_idx on public.external_creator_accounts (platform, engagement_rate_percent);

-- A reviewed assertion only; no account/profile is created or modified by a claim.
create table public.external_creator_claims (
  id uuid primary key default gen_random_uuid(),
  external_creator_id uuid not null references public.external_creators (id) on delete cascade,
  registered_creator_id uuid not null references public.creator_profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected', 'revoked')),
  requested_at timestamptz not null default now(),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  verification_method text check (
    verification_method is null or verification_method in ('platform_challenge', 'manual_documented_review')
  ),
  check (
    (status = 'pending' and reviewed_by is null and reviewed_at is null and verification_method is null)
    or (status <> 'pending' and reviewed_at is not null and verification_method is not null)
  )
);
create unique index external_creator_claims_verified_external_key
  on public.external_creator_claims (external_creator_id) where status = 'verified';
create unique index external_creator_claims_verified_registered_key
  on public.external_creator_claims (registered_creator_id) where status = 'verified';
create index external_creator_claims_registered_idx on public.external_creator_claims (registered_creator_id);
create index external_creator_claims_external_idx on public.external_creator_claims (external_creator_id);
create index external_creator_claims_reviewer_idx on public.external_creator_claims (reviewed_by);

create table public.external_creator_import_batches (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.external_creator_sources (id),
  imported_by uuid default auth.uid() references auth.users (id) on delete set null,
  row_count integer not null check (row_count between 1 and 500),
  created_at timestamptz not null default now()
);
create index external_creator_import_batches_source_idx
  on public.external_creator_import_batches (source_id, created_at);
create index external_creator_import_batches_actor_idx on public.external_creator_import_batches (imported_by);
create table public.external_creator_import_rows (
  batch_id uuid not null references public.external_creator_import_batches (id) on delete cascade,
  row_number integer not null check (row_number between 1 and 500),
  outcome text not null check (outcome in ('inserted', 'duplicate', 'invalid')),
  external_creator_id uuid references public.external_creators (id) on delete set null,
  error_code text,
  error_field text,
  primary key (batch_id, row_number),
  check ((outcome = 'inserted' and error_code is null and error_field is null)
    or (outcome <> 'inserted' and error_code is not null))
);
create index external_creator_import_rows_creator_idx on public.external_creator_import_rows (external_creator_id);

-- No public/brand/creator reads, including for active records. No client can provision admins.
do $$
declare t text;
begin
  foreach t in array array[
    'external_creator_platforms', 'external_creator_platform_hosts', 'external_creator_sources',
    'external_creators', 'external_creator_accounts', 'external_creator_claims',
    'external_creator_import_batches', 'external_creator_import_rows'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format(
      'create policy admin_read on public.%I for select to authenticated using ((select public.external_creator_is_admin()))', t
    );
  end loop;
  -- Direct client inserts are limited to vocabulary, sources and claims. The four
  -- import-path tables (creators, accounts, batches, rows) accept writes only via
  -- the confined SECURITY DEFINER import function, so its source validation,
  -- batch limits and audit logging cannot be bypassed even by administrators.
  foreach t in array array[
    'external_creator_platforms', 'external_creator_platform_hosts',
    'external_creator_sources', 'external_creator_claims'
  ] loop
    execute format('grant insert on public.%I to authenticated', t);
    execute format(
      'create policy admin_insert on public.%I for insert to authenticated with check ((select public.external_creator_is_admin()))', t
    );
  end loop;
end $$;

-- Maintenance is limited to explicit review/suppression and source enablement.
grant update (enabled) on public.external_creator_sources to authenticated;
grant update (status) on public.external_creators to authenticated;
grant update (status, reviewed_by, reviewed_at, verification_method) on public.external_creator_claims to authenticated;
create policy admin_update on public.external_creator_sources for update to authenticated
  using ((select public.external_creator_is_admin())) with check ((select public.external_creator_is_admin()));
create policy admin_update on public.external_creators for update to authenticated
  using ((select public.external_creator_is_admin())) with check ((select public.external_creator_is_admin()));
create policy admin_update on public.external_creator_claims for update to authenticated
  using ((select public.external_creator_is_admin()))
  with check ((select public.external_creator_is_admin()) and (status = 'pending' or reviewed_by = (select auth.uid())));
-- Restrictive policy on the one direct-writable workflow table that records a reviewer.
create policy claim_reviewer on public.external_creator_claims as restrictive for insert to authenticated
  with check (status = 'pending' or reviewed_by = (select auth.uid()));

-- Least-privilege owner for the single SECURITY DEFINER import path below.
-- NOLOGIN, no BYPASSRLS and no table ownership: RLS still applies to it, and it
-- can do nothing beyond the explicit grants and policies that follow.
create role creator_ingestion_importer nologin;
-- Lets this migration transfer function ownership when it runs as a
-- non-superuser CREATEROLE role (Supabase's postgres in the SQL Editor).
grant creator_ingestion_importer to current_user;
grant usage on schema public, creator_ingestion to creator_ingestion_importer;
grant select on creator_ingestion.administrators to creator_ingestion_importer;
grant select, update (enabled) on public.external_creator_sources to creator_ingestion_importer;
grant select, insert on public.external_creators to creator_ingestion_importer;
grant insert on public.external_creator_accounts to creator_ingestion_importer;
grant select, insert on public.external_creator_import_batches to creator_ingestion_importer;
grant insert on public.external_creator_import_rows to creator_ingestion_importer;
create policy importer_admin_check on creator_ingestion.administrators
  for select to creator_ingestion_importer using (true);
create policy importer_source_read on public.external_creator_sources
  for select to creator_ingestion_importer using (true);
-- UPDATE privilege and policy exist only for the FOR SHARE enablement lock
-- during imports; WITH CHECK (false) rejects any actual row change.
create policy importer_source_lock on public.external_creator_sources
  for update to creator_ingestion_importer using (true) with check (false);
create policy importer_creator_read on public.external_creators
  for select to creator_ingestion_importer using (true);
create policy importer_creator_insert on public.external_creators
  for insert to creator_ingestion_importer with check (status = 'pending_review');
create policy importer_account_insert on public.external_creator_accounts
  for insert to creator_ingestion_importer with check (true);
create policy importer_batch_read on public.external_creator_import_batches
  for select to creator_ingestion_importer using (true);
create policy importer_batch_insert on public.external_creator_import_batches
  for insert to creator_ingestion_importer with check (imported_by is not null);
create policy importer_row_insert on public.external_creator_import_rows
  for insert to creator_ingestion_importer with check (true);

-- CSV adapter contract: one creator per row, accounts supplied as a JSON array.
-- All validation is authoritative here/at table constraints; client validation is not authorization.
-- SECURITY DEFINER confined to this single write path: clients hold no INSERT
-- privilege on the four import tables, so source validation, batch limits and
-- audit logging cannot be bypassed. The owner role is least-privilege, the
-- search_path is empty, every reference is schema-qualified, and administrator
-- authorization is re-checked inside the definer. The actor is resolved from the
-- PostgREST-provided JWT claims (the same trust anchor auth.uid() reads, without
-- requiring auth-schema grants for the owner role) and fails closed when absent.
-- A session-settable custom GUC is deliberately NOT used as a gate: any SQL
-- caller can spoof one with SET/set_config().
create function creator_ingestion.import_external_creators(p_source_id uuid, p_rows jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid;
  v_batch uuid;
  v_row jsonb;
  v_account jsonb;
  v_creator uuid;
  v_number integer := 0;
  v_outcome text;
  v_error text;
  v_field text;
  v_key text;
begin
  v_actor := coalesce(
    ((nullif(current_setting('request.jwt.claims', true), ''))::jsonb ->> 'sub')::uuid,
    nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  );
  if v_actor is null or not exists (
    select 1 from creator_ingestion.administrators where user_id = v_actor
  ) then
    raise exception 'External creator administrator access required' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Expected an array of creator rows' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) not between 1 and 500 or octet_length(p_rows::text) > 2097152 then
    raise exception 'Import exceeds 500 rows or 2 MiB' using errcode = '22023';
  end if;
  -- Prevent disabling a source concurrently with an import.
  perform 1 from public.external_creator_sources where id = p_source_id and enabled for share;
  if not found then
    raise exception 'Source is missing or disabled' using errcode = '22023';
  end if;
  insert into public.external_creator_import_batches (source_id, imported_by, row_count)
    values (p_source_id, v_actor, jsonb_array_length(p_rows)) returning id into v_batch;

  for v_row in select value from jsonb_array_elements(p_rows) loop
    v_number := v_number + 1;
    v_creator := null;
    v_outcome := 'inserted';
    v_error := null;
    v_field := null;
    begin
      if jsonb_typeof(v_row) <> 'object' then
        raise exception 'Invalid row shape' using errcode = '22023';
      end if;
      for v_key in select jsonb_object_keys(v_row) loop
        if v_key not in ('source_record_key', 'creator_name', 'country_code', 'city', 'niche', 'last_verified_on', 'accounts') then
          raise exception 'Unsupported creator field' using errcode = '22023';
        end if;
        if v_key <> 'accounts' and jsonb_typeof(v_row->v_key) not in ('string', 'null') then
          raise exception 'Expected text or null' using errcode = '22023';
        end if;
      end loop;
      if jsonb_typeof(v_row->'accounts') is distinct from 'array' then
        raise exception 'Expected accounts array' using errcode = '22023';
      end if;
      if jsonb_array_length(v_row->'accounts') not between 1 and 20 then
        raise exception 'Expected 1 to 20 social accounts' using errcode = '22023';
      end if;
      insert into public.external_creators (
        source_id, source_record_key, creator_name, country_code, city, niche, last_verified_on
      ) values (
        p_source_id, nullif(btrim(v_row->>'source_record_key'), ''),
        nullif(btrim(v_row->>'creator_name'), ''), nullif(btrim(v_row->>'country_code'), ''),
        nullif(btrim(v_row->>'city'), ''), nullif(btrim(v_row->>'niche'), ''),
        nullif(v_row->>'last_verified_on', '')::date
      ) returning id into v_creator;
      for v_account in select value from jsonb_array_elements(v_row->'accounts') loop
        if jsonb_typeof(v_account) <> 'object' then
          raise exception 'Invalid account shape' using errcode = '22023';
        end if;
        for v_key in select jsonb_object_keys(v_account) loop
          if v_key not in ('platform', 'handle', 'platform_account_id', 'profile_url', 'followers',
            'average_views', 'average_likes', 'average_comments', 'engagement_rate_percent', 'last_verified_on') then
            raise exception 'Unsupported account field' using errcode = '22023';
          end if;
          if v_key in ('followers', 'average_views', 'average_likes', 'average_comments', 'engagement_rate_percent') then
            if jsonb_typeof(v_account->v_key) not in ('number', 'null') then
              raise exception 'Expected a number or null' using errcode = '22023';
            end if;
          elsif jsonb_typeof(v_account->v_key) not in ('string', 'null') then
            raise exception 'Expected text or null' using errcode = '22023';
          end if;
        end loop;
        -- bigint casts round decimal JSON values; explicitly reject fractional counters.
        if (v_account->>'followers')::numeric <> trunc((v_account->>'followers')::numeric)
          or (v_account->>'average_views')::numeric <> trunc((v_account->>'average_views')::numeric) then
          raise exception 'Counters must be integers' using errcode = '22023';
        end if;
        insert into public.external_creator_accounts (
          external_creator_id, platform, handle, platform_account_id, profile_url,
          followers, average_views, average_likes, average_comments, engagement_rate_percent, last_verified_on
        ) values (
          v_creator, v_account->>'platform', nullif(lower(ltrim(btrim(v_account->>'handle'), '@')), ''),
          nullif(btrim(v_account->>'platform_account_id'), ''), nullif(btrim(v_account->>'profile_url'), ''),
          (v_account->>'followers')::bigint, (v_account->>'average_views')::bigint,
          (v_account->>'average_likes')::numeric, (v_account->>'average_comments')::numeric,
          (v_account->>'engagement_rate_percent')::numeric, nullif(v_account->>'last_verified_on', '')::date
        );
      end loop;
    exception
      -- Expected data failures roll back this entire creator + all its accounts.
      -- Do not catch permissions, infrastructure errors or unexpected programming failures.
      when unique_violation or check_violation or not_null_violation or foreign_key_violation
        or invalid_parameter_value or invalid_text_representation or numeric_value_out_of_range
        or invalid_datetime_format or datetime_field_overflow then
        get stacked diagnostics v_error = returned_sqlstate, v_field = constraint_name;
        v_outcome := case when v_error = '23505' then 'duplicate' else 'invalid' end;
        v_creator := null;
        v_field := nullif(v_field, '');
    end;
    insert into public.external_creator_import_rows
      (batch_id, row_number, outcome, external_creator_id, error_code, error_field)
      values (v_batch, v_number, v_outcome, v_creator, v_error, v_field);
  end loop;
  return v_batch;
end;
$$;
revoke all on function creator_ingestion.import_external_creators(uuid, jsonb) from public, anon, authenticated;
-- Authenticated EXECUTE is required because the public wrapper is SECURITY
-- INVOKER; the definer itself re-verifies administrator membership, and the
-- creator_ingestion schema is never exposed through PostgREST.
grant execute on function creator_ingestion.import_external_creators(uuid, jsonb) to authenticated;
-- Non-superuser ownership transfer requires the new owner to hold CREATE on the
-- function's schema; grant it only for the transfer and revoke it immediately.
grant create on schema creator_ingestion to creator_ingestion_importer;
alter function creator_ingestion.import_external_creators(uuid, jsonb) owner to creator_ingestion_importer;
revoke create on schema creator_ingestion from creator_ingestion_importer;

-- Stable public RPC contract. The wrapper stays SECURITY INVOKER and holds no
-- privileges of its own; authorization and all writes happen in the definer.
create function public.import_external_creators(p_source_id uuid, p_rows jsonb)
returns uuid language sql security invoker set search_path = ''
as $$
  select creator_ingestion.import_external_creators(p_source_id, p_rows);
$$;
revoke all on function public.import_external_creators(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.import_external_creators(uuid, jsonb) to authenticated;

comment on table public.external_creators is
  'External public-professional data only. No registered identity or discovery linkage. Unknown facts stay NULL.';
comment on table public.external_creator_import_rows is
  'Admin-only validation results. No raw CSV, tokens, private contact details or database error messages.';
comment on table public.external_creator_claims is
  'Admin-reviewed future verification pathway only; never inferred from matching names or social handles.';

notify pgrst, 'reload schema';
commit;
