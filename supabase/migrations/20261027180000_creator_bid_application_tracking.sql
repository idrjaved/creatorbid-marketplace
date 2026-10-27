alter table public.bids enable row level security;

create policy "Creators can view their own applications"
  on public.bids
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

create policy "Creators can submit their own applications"
  on public.bids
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

create policy "Brands can view applications for their campaigns"
  on public.bids
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.campaigns
      join public.profiles on profiles.id = (select auth.uid())
      where campaigns.id = bids.campaign_id
        and campaigns.brand_id = (select auth.uid())
        and profiles.role = 'brand'
    )
  );

create policy "Brands can review applications for their campaigns"
  on public.bids
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.campaigns
      join public.profiles on profiles.id = (select auth.uid())
      where campaigns.id = bids.campaign_id
        and campaigns.brand_id = (select auth.uid())
        and profiles.role = 'brand'
    )
  )
  with check (
    exists (
      select 1
      from public.campaigns
      join public.profiles on profiles.id = (select auth.uid())
      where campaigns.id = bids.campaign_id
        and campaigns.brand_id = (select auth.uid())
        and profiles.role = 'brand'
    )
  );

create policy "Restrict application reads to their owners"
  on public.bids
  as restrictive
  for select
  to public
  using (
    (
      creator_id = (select auth.uid())
      and exists (
        select 1
        from public.profiles
        where profiles.id = (select auth.uid())
          and profiles.role = 'creator'
      )
    )
    or exists (
      select 1
      from public.campaigns
      join public.profiles on profiles.id = (select auth.uid())
      where campaigns.id = bids.campaign_id
        and campaigns.brand_id = (select auth.uid())
        and profiles.role = 'brand'
    )
  );

create policy "Restrict application inserts to their creators"
  on public.bids
  as restrictive
  for insert
  to public
  with check (
    creator_id = (select auth.uid())
    and exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'creator'
    )
  );

create policy "Restrict application reviews to campaign brands"
  on public.bids
  as restrictive
  for update
  to public
  using (
    exists (
      select 1
      from public.campaigns
      join public.profiles on profiles.id = (select auth.uid())
      where campaigns.id = bids.campaign_id
        and campaigns.brand_id = (select auth.uid())
        and profiles.role = 'brand'
    )
  )
  with check (
    exists (
      select 1
      from public.campaigns
      join public.profiles on profiles.id = (select auth.uid())
      where campaigns.id = bids.campaign_id
        and campaigns.brand_id = (select auth.uid())
        and profiles.role = 'brand'
    )
  );

revoke update on public.bids from anon, authenticated, public;
grant update (status) on public.bids to authenticated;
