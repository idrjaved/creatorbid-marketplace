-- OPTIONAL, DEMO ONLY. Inserts clearly labelled fictional creators (is_demo = true) so the Creator
-- Discovery UI can be previewed. Run manually against a preview/staging project, never production.
-- Remove with: delete from public.discovery_creators where is_demo;
insert into public.discovery_data_sources (name, kind, license_notes, allows_brand_display)
values ('CreatorBid demo data', 'demo', 'Fictional demo profiles. Not real people or real metrics.', true)
on conflict (name) do nothing;

with src as (select id from public.discovery_data_sources where name = 'CreatorBid demo data'),
demo(name, bio, cc, city, niches, platform, handle, followers, views, er) as (values
  ('Demo Amira Hassan','Fictional lifestyle creator.','AE','Dubai',array['Lifestyle','Fashion'],'Instagram','demo_amira',182000,41000,3.4),
  ('Demo Luca Romano','Fictional food creator.','IT','Milan',array['Food & Cooking'],'TikTok','demo_luca',560000,210000,6.1),
  ('Demo Priya Nair','Fictional tech reviewer.','IN','Bengaluru',array['Technology'],'YouTube','demo_priya',94000,28000,4.8),
  ('Demo Jake Miller','Fictional fitness creator.','US','Austin',array['Fitness & Wellness'],'Instagram','demo_jake',320000,56000,2.9),
  ('Demo Sofia Alvarez','Fictional travel creator.','MX','Mexico City',array['Travel','Lifestyle'],'TikTok','demo_sofia',1200000,480000,7.2),
  ('Demo Omar Khan','Fictional football creator.','PK','Lahore',array['Football','Sports'],'YouTube','demo_omar',410000,120000,5.0),
  ('Demo Emma Clarke','Fictional beauty creator.','GB','London',array['Beauty & Skincare'],'Instagram','demo_emma',76000,12000,5.6),
  ('Demo Kenji Sato','Fictional gaming creator.','JP','Osaka',array['Gaming'],'YouTube','demo_kenji',890000,300000,4.1),
  ('Demo Fatima Zahra','Fictional parenting creator.','MA','Casablanca',array['Parenting & Family'],'TikTok','demo_fatima',45000,15000,8.3),
  ('Demo Noah Bergström','Fictional finance creator.','SE','Stockholm',array['Business & Finance'],'YouTube','demo_noah',150000,39000,3.7)
),
ins as (
  insert into public.discovery_creators (display_name, bio, country_code, city, niches, is_demo, data_source_id)
  select d.name, d.bio, d.cc, d.city, d.niches, true, (select id from src) from demo d
  where not exists (select 1 from public.discovery_creators x where x.display_name = d.name and x.is_demo)
  returning id, display_name
)
insert into public.discovery_creator_accounts
  (creator_id, platform, username, followers, avg_views, engagement_rate, metrics_origin, metrics_updated_at)
select i.id, d.platform, d.handle, d.followers, d.views, d.er, 'estimated', now()
from ins i join demo d on d.name = i.display_name
on conflict do nothing;

-- Fictional history so the analytics chart has data.
insert into public.discovery_metric_snapshots (account_id, captured_at, followers, avg_views, engagement_rate, metrics_origin)
select a.id, now() - (m * interval '30 days'), round(a.followers * (1 - 0.04 * m)), round(a.avg_views * (1 - 0.03 * m)), a.engagement_rate, 'estimated'
from public.discovery_creator_accounts a
join public.discovery_creators c on c.id = a.creator_id and c.is_demo
cross join generate_series(0, 5) m
where not exists (select 1 from public.discovery_metric_snapshots s where s.account_id = a.id);
