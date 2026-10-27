create view public.campaign_brand_names
with (security_invoker = false)
as
select id, company_name
from public.brand_profiles;

revoke all on public.campaign_brand_names from anon, public;
grant select on public.campaign_brand_names to authenticated;
