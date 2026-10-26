import { createFileRoute } from "@tanstack/react-router";
import { demoCampaigns } from "@/lib/demo-campaigns";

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
      <a href="#signup-brand" className={`${btn} bg-primary text-primary-foreground hover:bg-primary/90`}>I'm a Brand</a>
      <a href="#signup-creator" className={`${btn} border border-foreground/20 bg-card text-foreground hover:bg-secondary`}>I'm a Creator</a>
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
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <span className="font-display text-xl font-semibold">Creator<span className="text-primary">Bid</span></span>
        <nav className="hidden gap-6 text-sm text-muted-foreground sm:flex">
          <a href="#how" className="hover:text-foreground">How it works</a>
          <a href="#campaigns" className="hover:text-foreground">Campaigns</a>
        </nav>
      </header>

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
          <span className="rounded-full border border-highlight px-3 py-1 text-xs font-semibold text-foreground">Demo data — not real campaigns</span>
        </div>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {demoCampaigns.map((c) => (
            <article key={c.id} className="flex flex-col rounded-xl border bg-card p-6 shadow-card">
              <div className="flex items-center justify-between text-xs">
                <span className="rounded bg-secondary px-2 py-1 font-semibold">{c.platform}</span>
                <span className="font-semibold uppercase tracking-wide text-highlight">Demo</span>
              </div>
              <h3 className="mt-4 text-lg font-semibold">{c.title}</h3>
              <p className="text-sm text-muted-foreground">{c.brand} · {c.region}</p>
              <ul className="mt-4 flex-1 space-y-1 text-sm">
                {c.deliverables.map((d) => <li key={d}>• {d}</li>)}
              </ul>
              <div className="mt-5 flex items-end justify-between border-t pt-4">
                <div><p className="text-xs text-muted-foreground">Budget</p><p className="font-display text-xl font-semibold">{c.budget}</p></div>
                <p className="text-xs text-muted-foreground">{c.bids} bids</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-ink py-20 text-ink-foreground">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-5 md:flex-row md:items-center md:justify-between">
          <h2 className="text-3xl font-semibold sm:text-4xl">Ready to start?</h2>
          <div className="flex flex-col gap-3 sm:flex-row">
            <a id="signup-brand" href="#signup-brand" className={`${btn} bg-highlight text-ink hover:opacity-90`}>I'm a Brand</a>
            <a id="signup-creator" href="#signup-creator" className={`${btn} border border-ink-foreground/30 hover:bg-ink-foreground/10`}>I'm a Creator</a>
          </div>
        </div>
      </section>

      <footer className="mx-auto max-w-6xl px-5 py-8 text-sm text-muted-foreground">© 2026 CreatorBid</footer>
    </div>
  );
}
