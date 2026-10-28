alter table public.creator_profiles
  add column if not exists bio text;

update public.creator_profiles as creator
set bio = nullif(trim(account.raw_user_meta_data ->> 'bio'), '')
from auth.users as account
where account.id = creator.id
  and creator.bio is null
  and nullif(trim(account.raw_user_meta_data ->> 'bio'), '') is not null;

comment on column public.creator_profiles.bio is
  'Public creator biography copied from existing auth user metadata and maintained by the profile editor.';

create or replace function public.enforce_brand_campaign_update_ownership()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.role() in ('anon', 'authenticated') and (
    auth.uid() is null
    or old.brand_id is distinct from auth.uid()
    or new.brand_id is distinct from old.brand_id
    or not exists (
      select 1
      from public.profiles
      where profiles.id = auth.uid()
        and profiles.role = 'brand'
    )
  ) then
    raise exception 'Brands can update only their own campaigns'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_brand_campaign_update_ownership on public.campaigns;
create trigger enforce_brand_campaign_update_ownership
  before update on public.campaigns
  for each row execute function public.enforce_brand_campaign_update_ownership();

drop policy if exists "Brands can update their own campaigns" on public.campaigns;
create policy "Brands can update their own campaigns"
  on public.campaigns
  for update
  to authenticated
  using (
    brand_id = (select auth.uid())
    and exists (
      select 1 from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'brand'
    )
  )
  with check (
    brand_id = (select auth.uid())
    and exists (
      select 1 from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'brand'
    )
  );

drop policy if exists "Restrict campaign updates to owning brands" on public.campaigns;
create policy "Restrict campaign updates to owning brands"
  on public.campaigns
  as restrictive
  for update
  to authenticated
  using (
    brand_id = (select auth.uid())
    and exists (
      select 1 from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'brand'
    )
  )
  with check (
    brand_id = (select auth.uid())
    and exists (
      select 1 from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'brand'
    )
  );

grant update (title, description, platform, niche, budget_usd, deadline, status)
  on public.campaigns to authenticated;

create or replace function public.require_open_campaign_for_bid()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  campaign_status text;
begin
  select campaigns.status
    into campaign_status
    from public.campaigns
    where campaigns.id = new.campaign_id
    for share;

  if campaign_status is distinct from 'open' then
    raise exception 'Cannot submit a bid to a campaign that is not open'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists require_open_campaign_for_bid on public.bids;
create trigger require_open_campaign_for_bid
  before insert on public.bids
  for each row execute function public.require_open_campaign_for_bid();

notify pgrst, 'reload schema';
