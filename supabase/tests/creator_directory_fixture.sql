alter table public.creator_profiles add column bio text, add column tiktok text, add column instagram text, add column youtube text, add column niche text, add column other_niche text, add column followers int, add column avg_views int, add column engagement_rate numeric, add column portfolio_url text, add column asking_rate_usd numeric, add column avatar_path text, add column location_city text, add column location_country text, add column location_legacy text, add column featured_videos jsonb;
alter table public.creator_profiles enable row level security;
create table public.creator_private_profiles(id uuid, gender text, age int);
insert into public.profiles values ('00000000-0000-0000-0000-00000000000b','brand'),('00000000-0000-0000-0000-00000000000c','creator');
insert into public.creator_profiles(id,display_name,bio,niche,followers,location_city,location_country) values
('00000000-0000-0000-0000-0000000000c1','100% a_b a\b','x','Beauty & Skincare',5000,'Madrid','Spain');
