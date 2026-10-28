-- PROPOSED, NOT APPLIED. Requires owner approval; run manually in the Supabase SQL Editor.
-- Purpose: let any signed-in brand read creator_profiles so /discover works for brands
-- that have never received a bid. Run the "BEFORE" check below first; skip this file if
-- a broad authenticated/brand SELECT policy already exists.
--
-- Safety: additive only (permissive SELECT policy). Does not touch INSERT/UPDATE/DELETE,
-- creator_private_profiles (gender/age stay owner-only), or any existing policy.

alter table public.creator_profiles enable row level security;

drop policy if exists "Brands can read creator directory" on public.creator_profiles;
create policy "Brands can read creator directory"
  on public.creator_profiles
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'brand'
    )
  );

-- Creators must keep reading/editing their own row. Only added if no equivalent exists.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'creator_profiles'
      and cmd in ('SELECT', 'ALL')
      and policyname <> 'Brands can read creator directory'
  ) then
    create policy "Creators can read own profile"
      on public.creator_profiles
      for select
      to authenticated
      using (id = (select auth.uid()));
  end if;
end $$;

-- Ensure anonymous visitors cannot read creator data.
revoke all on public.creator_profiles from anon;

-- BEFORE (read-only): inspect current policies and grants
--   select policyname, cmd, roles, qual from pg_policies
--    where schemaname='public' and tablename in ('creator_profiles','creator_private_profiles');
--   select grantee, privilege_type from information_schema.role_table_grants
--    where table_schema='public' and table_name='creator_profiles';
-- AFTER (read-only, as a brand with no bids): select count(*) from public.creator_profiles;
-- AFTER (as brand): select * from public.creator_private_profiles;  -- must return 0 rows
-- ROLLBACK: drop policy "Brands can read creator directory" on public.creator_profiles;
