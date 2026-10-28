alter table public.creator_profiles
  add column if not exists avatar_path text;

create table if not exists public.creator_private_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  gender text check (
    gender is null
    or gender in ('woman', 'man', 'non_binary', 'genderqueer', 'another_identity', 'prefer_not_to_say')
  ),
  age smallint check (age is null or age between 13 and 120),
  updated_at timestamptz not null default now()
);

alter table public.creator_private_profiles enable row level security;

create policy "Creators can view their private profile details"
  on public.creator_private_profiles
  for select
  to authenticated
  using (
    id = (select auth.uid())
    and exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'creator'
    )
  );

create policy "Creators can insert their private profile details"
  on public.creator_private_profiles
  for insert
  to authenticated
  with check (
    id = (select auth.uid())
    and exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'creator'
    )
  );

create policy "Creators can update their private profile details"
  on public.creator_private_profiles
  for update
  to authenticated
  using (
    id = (select auth.uid())
    and exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'creator'
    )
  )
  with check (
    id = (select auth.uid())
    and exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'creator'
    )
  );

revoke all on public.creator_private_profiles from anon, public;
grant select, insert, update on public.creator_private_profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'creator-avatars',
  'creator-avatars',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "Creators can upload their own profile avatars"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'creator-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'creator'
    )
  );

create policy "Creators can delete their own profile avatars"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'creator-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'creator'
    )
  );

notify pgrst, 'reload schema';
