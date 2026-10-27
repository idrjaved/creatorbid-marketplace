drop view if exists public.campaign_brand_names;

create view public.campaign_brand_names
with (security_invoker = false)
as
select id, company_name
from public.brand_profiles
where exists (
  select 1
  from public.campaigns
  where campaigns.brand_id = brand_profiles.id
);

revoke all on public.campaign_brand_names from anon, public;
grant select on public.campaign_brand_names to authenticated;

notify pgrst, 'reload schema';
