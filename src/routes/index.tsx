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
    <div className="overflow-hidden">
      <section className="relative isolate bg-gradient-to-b from-secondary/70 to-background">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_75%_25%,color-mix(in_oklab,var(--primary)_9%,transparent),transparent_38%)]" />
        <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 py-16 sm:py-20 md:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:py-24">
          <div className="max-w-2xl">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-semibold text-muted-foreground shadow-sm">
            <span className="h-2 w-2 rounded-full bg-primary" />
            TikTok · Instagram · YouTube
          </p>
          <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl md:text-6xl">
            The fair marketplace for <span className="text-primary">creator campaigns.</span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
            Brands post briefs with clear budgets. Creators everywhere bid. Everyone sees the deal up front.
          </p>
          <div className="mt-8"><SignupButtons /></div>
          <p className="mt-5 text-xs text-muted-foreground">Free to join · No hidden fees · Built for direct partnerships</p>
          </div>
          <div className="relative mx-auto w-full max-w-xl">
          <div className="absolute -inset-5 -z-10 rounded-[2rem] bg-primary/5 blur-2xl" />
          <div className="rounded-2xl border bg-card p-5 shadow-card sm:p-7">
            <div className="flex items-center justify-between gap-4 border-b pb-5">
              <div>
                <p className="text-sm font-semibold">Creator proposals</p>
                <p className="mt-1 text-xs text-muted-foreground">A better way to find your next partner</p>
              </div>
              <span className="rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground">3 new</span>
            </div>
            <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recent bids · demo</p>
            {[["@maya.moves", "TikTok · 410K followers", "$1,200"], ["@chefandre", "YouTube · 220K followers", "$1,850"], ["@lena.daily", "Instagram · 95K followers", "$680"]].map(([h, p, $], index) => (
              <div key={h} className="mt-3 flex items-center justify-between gap-3 rounded-xl border bg-background p-3.5 sm:p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-foreground">{["M", "C", "L"][index]}</span>
                  <div className="min-w-0"><p className="truncate text-sm font-semibold">{h}</p><p className="truncate text-xs text-muted-foreground">{p}</p></div>
                </div>
                <span className="shrink-0 text-sm font-semibold">{ $ }</span>
              </div>
            ))}
            <div className="mt-5 flex items-center justify-between rounded-xl bg-secondary/70 px-4 py-3 text-xs text-muted-foreground">
              <span>Campaign visibility</span><span className="font-semibold text-foreground">Worldwide</span>
            </div>
          </div>
          </div>
        </div>
      </section>

      <section id="how" className="border-y bg-card py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <p className="text-sm font-semibold text-primary">Simple by design</p>
          <h2 className="mt-2 text-3xl font-semibold sm:text-4xl">A better way to work together</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
          {(["brands", "creators"] as const).map((k) => (
            <div key={k} className="rounded-2xl border bg-background p-6 sm:p-8">
              <h3 className="mb-6 text-xl font-semibold capitalize">For {k}</h3>
              <ol className="space-y-5">
                {steps[k].map(([t, d], i) => (
                  <li key={t} className="flex gap-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-sm font-semibold text-accent-foreground">{i + 1}</span>
                    <div><p className="font-semibold">{t}</p><p className="mt-1 text-sm leading-6 text-muted-foreground">{d}</p></div>
                  </li>
                ))}
                </ol>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="campaigns" className="mx-auto max-w-7xl px-5 py-16 sm:py-20 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-primary">Made for good matches</p>
            <h2 className="mt-2 text-3xl font-semibold sm:text-4xl">Explore campaigns</h2>
          </div>
          <Link to="/campaigns" className="text-sm font-semibold text-primary hover:underline">Browse marketplace →</Link>
          <span className="w-full text-xs text-muted-foreground sm:w-auto">Sample listings · Demo data</span>
        </div>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {demoCampaigns.slice(0, 3).map((c) => <CampaignCard key={c.id} c={c} />)}
        </div>
      </section>

      <section className="bg-ink py-16 text-ink-foreground sm:py-20">
        <div className="mx-auto flex max-w-7xl flex-col items-start gap-6 px-5 md:flex-row md:items-center md:justify-between lg:px-8">
          <div><p className="text-sm font-medium text-ink-foreground/70">Your next partnership starts here</p><h2 className="mt-2 text-3xl font-semibold sm:text-4xl">Ready to get started?</h2></div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link to="/signup/brand" className={`${btn} bg-primary text-primary-foreground hover:opacity-90`}>I'm a Brand</Link>
            <Link to="/signup/creator" className={`${btn} border border-ink-foreground/30 hover:bg-ink-foreground/10`}>I'm a Creator</Link>
          </div>
        </div>
      </section>

    </div>
  );
}
