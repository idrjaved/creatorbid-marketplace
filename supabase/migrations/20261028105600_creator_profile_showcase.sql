alter table public.creator_profiles
  add column if not exists location_city text,
  add column if not exists location_country text,
  add column if not exists location_legacy text,
  add column if not exists other_niche text,
  add column if not exists featured_videos jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'creator_profiles_featured_videos_array_limit'
      and conrelid = 'public.creator_profiles'::regclass
  ) then
    alter table public.creator_profiles
      add constraint creator_profiles_featured_videos_array_limit
      check (
        jsonb_typeof(featured_videos) = 'array'
        and jsonb_array_length(featured_videos) <= 3
      );
  end if;
end
$$;

update public.creator_profiles as creator
set location_legacy = nullif(trim(account.raw_user_meta_data ->> 'location'), '')
from auth.users as account
where account.id = creator.id
  and creator.location_city is null
  and creator.location_country is null
  and creator.location_legacy is null
  and nullif(trim(account.raw_user_meta_data ->> 'location'), '') is not null;

comment on column public.creator_profiles.featured_videos is
  'Ordered list of up to three validated public TikTok, Instagram, or YouTube URLs.';
comment on column public.creator_profiles.location_legacy is
  'Read-only migration copy of prior auth user metadata location; retained for backward compatibility.';

notify pgrst, 'reload schema';
