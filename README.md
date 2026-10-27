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

### Enable campaign publisher names

Campaigns store the brand's auth user ID in `campaigns.brand_id`, and brand profiles use that same ID as `brand_profiles.id`. The marketplace reads the corresponding `company_name` for authenticated creators. If brand-profile row-level security prevents creators from reading these names, apply [`20261027210000_campaign_brand_attribution.sql`](./supabase/migrations/20261027210000_campaign_brand_attribution.sql) once in the Supabase SQL Editor. It creates an authenticated-only view exposing just profile IDs and company names, so the existing brand-profile policies are not broadened. It does not change the table schema or expose this lookup to anonymous users. Existing and newly published campaigns then resolve the current company name without backfilling campaign data. Apply it only if this view does not already exist.

### Configure password recovery

Password reset emails return to `/reset-password` on the same origin that requested the email. In the Supabase Dashboard, open **Authentication → URL Configuration** and add the production URL (`https://<production-domain>/reset-password`) and the exact `/reset-password` URL for each approved Vercel preview origin to **Redirect URLs**. Keep the project **Site URL** set to the production origin. No database migration or application of auth settings is performed by this repository.

## AI issue queue

To configure automatic dispatch of queued issues to Copilot coding agent, see
[the queue setup guide](./.github/AI-ISSUE-QUEUE.md).
