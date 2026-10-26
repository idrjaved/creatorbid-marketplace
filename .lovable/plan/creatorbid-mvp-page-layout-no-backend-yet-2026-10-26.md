# CreatorBid MVP: page layout (no backend yet)

The landing page design and branding stay the same. Every new page uses the same fonts, colors and card style. Nothing pretends to work: forms show clearly that saving is not connected yet, and sample content always carries a "Demo" label.

## Pages

```text
/                         Landing page (existing), with a shared header added
/signup/brand             Brand registration
/signup/creator           Creator registration
/login                    Log in (one page for both roles)
/campaigns                Marketplace: filters for platform, niche, budget, deadline
/campaigns/$id            Campaign details: brief, deliverables, budget, requirements, deadline
/campaigns/$id/bid        Submit a bid: proposed price + pitch
/creator                  Creator dashboard: profile completion, TikTok/Instagram/YouTube links,
                          niche, audience metrics, portfolio, asking rate
/brand                    Brand dashboard: company profile + list of the brand's campaigns
/brand/proposals          Brand proposals: bids on the brand's campaigns, side by side
```

## Shared pieces

- **Site header and footer**: logo, Campaigns, Log in, I'm a Brand / I'm a Creator. On mobile the links fold into a menu.
- **Demo badge and demo banner**: one consistent label for every sample campaign, bid and metric.
- **"Not connected yet" notice**: shown on every form. Submit buttons stay disabled, with the note "Saving will be enabled once accounts and storage are connected." Nothing is stored, no fake sign-in, and no fake success messages.
- **Campaign card** (reused from the landing page), **filter bar**, **bid comparison table/cards**, **profile completion meter**, **form field set** (labels, help text, errors).
- **Dashboard shell**: a side menu on desktop and tabs on mobile, labelled "Preview: sample data".

## Data preparation

- One shared description of the data: Campaign, Bid, CreatorProfile, BrandProfile, Platform and Niche. It matches the tables we plan to create later.
- Demo data lives in one place and is always flagged as demo.
- Pages read data through simple functions, such as listing campaigns, getting one campaign, or listing bids for a brand. Later we swap these for real database calls without redesigning any page.
- Forms check inputs right away (required fields, price above 0, valid links), so they are ready to save once storage exists.
- Marketplace filters are kept in the web address, so a filtered view can be shared.

## Not included

Payments, real accounts, real saving, messaging. The next step after this is turning on Lovable Cloud, the built-in service for accounts and data storage. That gives you real sign-up for both roles, saved profiles, published campaigns, and saved bids that only the right brand can see.

## Technical details

- Routes: `signup.brand.tsx`, `signup.creator.tsx`, `login.tsx`, `campaigns.index.tsx`, `campaigns.$id.tsx`, `campaigns.$id_.bid.tsx`, `creator.tsx`, `brand.index.tsx`, `brand.proposals.tsx`. Each one has its own head() metadata.
- `src/lib/types.ts`, `src/lib/demo-data.ts`, `src/lib/data.ts` (an async data layer used through TanStack Query, so it can later be replaced with Supabase queries).
- Validation uses zod and react-hook-form. Filters use validated search params.
- Components go in `src/components/` (layout, campaign, forms, dashboard).
- Dashboards stay as public preview routes for now. Once Cloud auth is enabled they move under `_authenticated/`.
