-- Simulates the Supabase SQL Editor role for local testing only: a non-superuser
-- CREATEROLE database owner that can create schemas and objects but does not own
-- the auth schema. The foundation migration must succeed when run as this role.
create role supabase_postgres_sim nologin createrole;
grant create on database postgres to supabase_postgres_sim;
grant usage, create on schema public to supabase_postgres_sim with grant option;
grant usage on schema auth to supabase_postgres_sim;
grant select, references on auth.users to supabase_postgres_sim;
grant execute on function auth.uid() to supabase_postgres_sim;
grant select, references on public.creator_profiles to supabase_postgres_sim;
