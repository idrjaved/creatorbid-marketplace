# CreatorBid Marketplace

Build CreatorBid, a responsive global influencer marketplace for TikTok, Instagram, and YouTube. Brands should be able to publish influencer campaigns with budgets and deliverables. Creators should be able to create profiles, browse campaigns, and submit bids. Brands should be able to review and compare bids.

For the first version, build only a polished landing page with separate “I'm a Brand” and “I'm a Creator” signup buttons, a how-it-works section, and sample campaign cards clearly labelled as demo data. Use a professional, trustworthy design that works on desktop and mobile. Do not build payments yet. Keep the project ready for Supabase authentication and database integration.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/9e9706dd-a288-4228-91fd-f7b2d85dfc9b).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

### Enable saved campaigns

Vercel deployments do not apply Supabase migrations. Apply
[`20261027170000_saved_campaigns.sql`](./supabase/migrations/20261027170000_saved_campaigns.sql)
once to the Supabase project used by the preview or deployment:

1. In Vercel, check `VITE_SUPABASE_URL` for the preview environment to identify its Supabase project.
2. Open that project in the Supabase Dashboard and go to **SQL Editor**.
3. If `public.saved_campaigns` does not exist, create a query, paste the complete migration SQL, and run it. The migration creates the table, enables row-level security, adds creator-only policies, grants authenticated users only the required operations, and requests a PostgREST schema-cache reload.
4. In **Table Editor**, verify `saved_campaigns` exists and RLS is enabled. Its policies should allow only authenticated users whose `profiles.role` is `creator` to read, insert, or delete rows where `creator_id` equals their user ID.

Run the migration only once. If the table already exists but the application still reports that it is missing from the schema cache, do not rerun the `CREATE TABLE` migration; run `NOTIFY pgrst, 'reload schema';` in SQL Editor instead, then retry the preview.

### Enable creator application tracking

The application-tracking migration expects the existing `public.bids`, `public.campaigns`, and `public.profiles` tables and their current columns. To enable the page in a Supabase project:

1. Open that project in the Supabase Dashboard and go to **SQL Editor**.
2. Create a query, paste the complete contents of [`20261027180000_creator_bid_application_tracking.sql`](./supabase/migrations/20261027180000_creator_bid_application_tracking.sql), and run it once.
3. Verify that `bids` has RLS enabled and that creators can select only their own bids; brands should retain access only to bids for their campaigns.

This migration does not create or alter application records and is not applied automatically by the app.

### Enable creator profile pictures and private details

Apply [`20261027230000_creator_profile_enhancements.sql`](./supabase/migrations/20261027230000_creator_profile_enhancements.sql)
once in the Supabase Dashboard SQL Editor for the project used by the app. It adds the avatar path
to `creator_profiles`, creates the owner-only `creator_private_profiles` table for optional gender
and age, and configures the public `creator-avatars` bucket. Avatar uploads and removals are limited
to the authenticated creator's own user-ID folder; avatar images themselves are publicly readable
so they can be displayed in profiles. Gender and age are not stored in the publicly readable profile
table and are accessible only to their owner.

### Enable creator locations and featured work

After the creator profile enhancements migration above, apply
[`20261028105600_creator_profile_showcase.sql`](./supabase/migrations/20261028105600_creator_profile_showcase.sql)
once in the Supabase Dashboard SQL Editor. It adds structured location, custom niche, and ordered
featured-video columns to `creator_profiles`, and copies any existing auth-metadata location into a
legacy column without deleting it. It does not create tables or change RLS policies; existing
`creator_profiles` row-level access rules continue to govern these fields. The migration is safe to
rerun and requests a PostgREST schema-cache reload.

### Enable brand campaign management and public creator profiles

After the creator profile showcase migration, apply
[`20261028121000_brand_campaign_workflow.sql`](./supabase/migrations/20261028121000_brand_campaign_workflow.sql)
once in the Supabase Dashboard SQL Editor. It backfills the creator biography into the existing
public creator profile table, restricts campaign updates to the owning brand, and adds a database
trigger that rejects bid inserts unless the campaign is open. It preserves current campaigns,
bids, and conversations.

### Enable Creator Discovery

After the migrations above, apply
[`20261028190000_creator_directory_rpc.sql`](./supabase/migrations/20261028190000_creator_directory_rpc.sql)
once in the Supabase Dashboard SQL Editor. It adds `SECURITY DEFINER` functions
(`search_creator_directory`, `get_creator_directory_profile`, `creator_directory_is_brand`) that let only signed-in
brand accounts read approved public creator fields. It grants brands no direct `SELECT` on
`creator_profiles`, changes no table, grant or RLS policy, never reads `creator_private_profiles`, and is
safe to rerun. Until it is applied, `/discover` shows a "not enabled" message and creator profile pages keep
using the existing RLS-protected read.

### Enable saved creators and shortlists

After the Creator Discovery migration, apply
[`20261029100000_saved_creators_and_shortlists.sql`](./supabase/migrations/20261029100000_saved_creators_and_shortlists.sql)
once in the Supabase Dashboard SQL Editor (it is repeatable and refuses to run if
`creator_directory_is_brand()` is missing). It creates `saved_creators`, `creator_shortlists` and
`shortlist_creators` with RLS so only the owning brand account can read or change its rows, prevents
duplicate saves, duplicate shortlist entries and duplicate shortlist names per brand
(case-insensitive), and adds `list_my_saved_creators()`, a `SECURITY DEFINER` function that returns
approved public fields only for creators the calling brand saved or shortlisted. No existing table,
grant or policy is changed. To verify, check in **Table Editor** that all three tables have RLS
enabled. Until it is applied, the Saved Creators page and the Save/Shortlist buttons show a
"not enabled" message.

### Enable campaign publisher names

Campaign creation stores the authenticated brand user ID in `campaigns.brand_id`, and the brand profile upsert stores that same ID in `brand_profiles.id`. Profile names use the `company_name` column. The app reads this association from the authenticated-only `campaign_brand_names` view.

Vercel does not apply Supabase migrations. To create or repair the view, open the Supabase project used by the preview in **Dashboard → SQL Editor**, paste the complete contents of [`20261027220000_campaign_brand_attribution_diagnostics.sql`](./supabase/migrations/20261027220000_campaign_brand_attribution_diagnostics.sql), and run it. The script replaces only the view, exposes only IDs and company names for profiles referenced by campaigns, grants access to authenticated users, and reloads the PostgREST schema cache. It does not change campaign/profile data, base-table schema, or existing `brand_profiles` RLS policies.

If existing campaigns still show the fallback, first run this read-only diagnostic in SQL Editor:

```sql
select
  c.id as campaign_id,
  c.title,
  c.brand_id as campaign_brand_id,
  bp.id as matched_brand_profile_id,
  bp.company_name
from public.campaigns as c
left join public.brand_profiles as bp on bp.id = c.brand_id
where c.status = 'open'
  and (
    bp.id is null
    or nullif(btrim(bp.company_name), '') is null
  )
order by c.created_at desc;
```

Rows returned indicate either a missing profile/name or an ID mismatch; the repository contains no trustworthy alternate key to infer the correct brand for those rows. Do not bulk-update IDs based on company-name guesses. After independently confirming the correct brand account for a specific campaign, an operator can backfill that one row transactionally:

```sql
begin;

update public.campaigns
set brand_id = '<confirmed-brand-user-uuid>'
where id = '<campaign-uuid>'
  and brand_id = '<current-brand-id>'
returning id, title, brand_id;

-- Commit only after verifying the returned row; otherwise run ROLLBACK.
```

The update is not run by the app or migration. New campaigns use the authenticated user ID, so their profile association is created consistently.

### Configure password recovery

Password reset emails return to `/reset-password` on the same origin that requested the email. In the Supabase Dashboard, open **Authentication → URL Configuration** and add the production URL (`https://<production-domain>/reset-password`) and the exact `/reset-password` URL for each approved Vercel preview origin to **Redirect URLs**. Keep the project **Site URL** set to the production origin. No database migration or application of auth settings is performed by this repository.

## AI issue queue

To configure automatic dispatch of queued issues to Copilot coding agent, see
[the queue setup guide](./.github/AI-ISSUE-QUEUE.md).
