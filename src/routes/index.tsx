import { createFileRoute, Link } from "@tanstack/react-router";
import { CampaignCard } from "@/components/campaign/CampaignCard";
import { demoCampaigns } from "@/lib/demo-data";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CreatorBid — Global influencer marketplace" },
      { name: "description", content: "Brands publish TikTok, Instagram and YouTube campaigns. Creators bid. Brands compare and hire." },
      { property: "og:title", content: "CreatorBid — Global influencer marketplace" },
      { property: "og:description", content: "Brands publish campaigns, creators bid, brands compare and hire." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const btn = "inline-flex items-center justify-center rounded-lg px-6 py-3 text-sm font-semibold transition-colors";

function SignupButtons() {
  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <Link to="/signup/brand" className="btn btn-primary">I'm a Brand</Link>
      <Link to="/signup/creator" className="btn btn-outline">I'm a Creator</Link>
    </div>
  );
}

const steps = {
  brands: [
    ["Publish a campaign", "Set your budget, platforms, deliverables and deadline."],
    ["Receive bids", "Vetted creators worldwide send proposals with their price."],
    ["Compare & choose", "Review reach, engagement and price side by side."],
  ],
  creators: [
    ["Build your profile", "Link TikTok, Instagram and YouTube and show your best work."],
    ["Browse campaigns", "Filter by niche, platform, budget and region."],
    ["Submit your bid", "Pitch your idea and name your price. No middlemen."],
  ],
};

function Index() {
  return (
    <div>

      <section className="mx-auto grid max-w-6xl gap-12 px-5 pb-20 pt-12 md:grid-cols-2 md:pt-20">
        <div>
          <p className="mb-4 inline-block rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">TikTok · Instagram · YouTube</p>
          <h1 className="text-4xl font-semibold leading-tight sm:text-5xl md:text-6xl">
            The fair marketplace for <em className="text-primary">creator</em> campaigns.
          </h1>
          <p className="mt-5 max-w-md text-lg text-muted-foreground">
            Brands post briefs with clear budgets. Creators everywhere bid. Everyone sees the deal up front.
          </p>
          <div className="mt-8"><SignupButtons /></div>
        </div>
        <div className="relative hidden md:block">
          <div className="rounded-2xl bg-ink p-6 text-ink-foreground shadow-card">
            <p className="text-xs uppercase tracking-widest opacity-60">Bids received · demo</p>
            {[["@maya.moves", "TikTok · 410K", "$1,200"], ["@chefandre", "YouTube · 220K", "$1,850"], ["@lena.daily", "Instagram · 95K", "$680"]].map(([h, p, $]) => (
              <div key={h} className="mt-4 flex items-center justify-between rounded-lg bg-ink-foreground/10 px-4 py-3">
                <div><p className="font-semibold">{h}</p><p className="text-xs opacity-60">{p}</p></div>
                <span className="font-display text-lg text-highlight">{$}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="how" className="border-y bg-card py-20">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-3xl font-semibold sm:text-4xl">How it works</h2>
          <div className="mt-10 grid gap-12 md:grid-cols-2">
            {(["brands", "creators"] as const).map((k) => (
              <div key={k}>
                <h3 className="mb-6 text-xl font-semibold">For {k}</h3>
                <ol className="space-y-6">
                  {steps[k].map(([t, d], i) => (
                    <li key={t} className="flex gap-4">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent font-semibold text-accent-foreground">{i + 1}</span>
                      <div><p className="font-semibold">{t}</p><p className="text-sm text-muted-foreground">{d}</p></div>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="campaigns" className="mx-auto max-w-6xl px-5 py-20">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-3xl font-semibold sm:text-4xl">Sample campaigns</h2>
          <Link to="/campaigns" className="text-sm font-semibold text-primary hover:underline">Browse marketplace →</Link>
          <span className="rounded-full border border-highlight px-3 py-1 text-xs font-semibold text-foreground">Demo data — not real campaigns</span>
        </div>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {demoCampaigns.slice(0, 3).map((c) => <CampaignCard key={c.id} c={c} />)}
        </div>
      </section>

      <section className="bg-ink py-20 text-ink-foreground">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-5 md:flex-row md:items-center md:justify-between">
          <h2 className="text-3xl font-semibold sm:text-4xl">Ready to start?</h2>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link to="/signup/brand" className={`${btn} bg-highlight text-ink hover:opacity-90`}>I'm a Brand</Link>
            <Link to="/signup/creator" className={`${btn} border border-ink-foreground/30 hover:bg-ink-foreground/10`}>I'm a Creator</Link>
          </div>
        </div>
      </section>

    </div>
  );
}
