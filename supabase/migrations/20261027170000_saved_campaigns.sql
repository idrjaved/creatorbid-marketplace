create table public.saved_campaigns (
  creator_id uuid not null references auth.users (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (creator_id, campaign_id)
);

alter table public.saved_campaigns enable row level security;

create policy "Creators can view their saved campaigns"
  on public.saved_campaigns
  for select
  to authenticated
  using (
    creator_id = (select auth.uid())
    and exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'creator'
    )
  );

create policy "Creators can save their own campaigns"
  on public.saved_campaigns
  for insert
  to authenticated
  with check (
    creator_id = (select auth.uid())
    and exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'creator'
    )
  );

create policy "Creators can remove their own saved campaigns"
  on public.saved_campaigns
  for delete
  to authenticated
  using (
    creator_id = (select auth.uid())
    and exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'creator'
    )
  );

revoke all on public.saved_campaigns from anon, public;
grant select, insert, delete on public.saved_campaigns to authenticated;

notify pgrst, 'reload schema';
