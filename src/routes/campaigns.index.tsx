import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { CampaignCard } from "@/components/campaign/CampaignCard";
import { DemoBanner } from "@/components/demo/Notices";
import { campaignsQuery, type CampaignFilters } from "@/lib/data";
import { NICHES, PLATFORMS, type Platform } from "@/lib/types";

const search = z.object({
  platform: fallback(z.string(), "").default(""),
  niche: fallback(z.string(), "").default(""),
  budget: fallback(z.string(), "").default(""),
  deadline: fallback(z.string(), "").default(""),
});

const BUDGETS: Record<string, [number?, number?]> = {
  "": [], under2k: [undefined, 1999], "2to5k": [2000, 5000], over5k: [5001, undefined],
};

function toFilters(s: z.infer<typeof search>): CampaignFilters {
  const [minBudget, maxBudget] = BUDGETS[s.budget] ?? [];
  return {
    platform: (PLATFORMS as readonly string[]).includes(s.platform) ? (s.platform as Platform) : "",
    niche: (NICHES as readonly string[]).includes(s.niche) ? s.niche : "",
    minBudget, maxBudget,
    deadlineBefore: /^\d{4}-\d{2}-\d{2}$/.test(s.deadline) ? s.deadline : undefined,
  };
}

export const Route = createFileRoute("/campaigns/")({
  validateSearch: zodValidator(search),
  loaderDeps: ({ search }) => toFilters(search),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(campaignsQuery(deps)),
  head: () => ({
    meta: [
      { title: "Campaign marketplace — CreatorBid" },
      { name: "description", content: "Browse influencer campaigns by platform, niche, budget and deadline." },
      { property: "og:title", content: "Campaign marketplace — CreatorBid" },
      { property: "og:description", content: "Find TikTok, Instagram and YouTube campaigns to bid on." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Marketplace,
  errorComponent: () => <p className="p-10 text-center">Campaigns could not load.</p>,
  notFoundComponent: () => <p className="p-10 text-center">No campaigns found.</p>,
});

function Marketplace() {
  const s = Route.useSearch();
  const navigate = useNavigate({ from: "/campaigns/" });
  const { data } = useSuspenseQuery(campaignsQuery(toFilters(s)));
  const set = (k: keyof typeof s, v: string) => navigate({ search: (p) => ({ ...p, [k]: v }), replace: true });
  const sel = "field-input py-2";

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-5 py-10">
      <h1 className="text-3xl font-semibold sm:text-4xl">Campaign marketplace</h1>
      <DemoBanner />
      <div className="grid grid-cols-2 gap-3 rounded-xl border bg-card p-4 md:grid-cols-5">
        <select aria-label="Platform" className={sel} value={s.platform} onChange={(e) => set("platform", e.target.value)}>
          <option value="">All platforms</option>
          {PLATFORMS.map((p) => <option key={p}>{p}</option>)}
        </select>
        <select aria-label="Niche" className={sel} value={s.niche} onChange={(e) => set("niche", e.target.value)}>
          <option value="">All niches</option>
          {NICHES.map((n) => <option key={n}>{n}</option>)}
        </select>
        <select aria-label="Budget" className={sel} value={s.budget} onChange={(e) => set("budget", e.target.value)}>
          <option value="">Any budget</option>
          <option value="under2k">Under $2,000</option>
          <option value="2to5k">$2,000 – $5,000</option>
          <option value="over5k">Over $5,000</option>
        </select>
        <input aria-label="Deadline before" type="date" className={sel} value={s.deadline} onChange={(e) => set("deadline", e.target.value)} />
        <button className="btn btn-outline col-span-2 py-2 md:col-span-1" onClick={() => navigate({ search: { platform: "", niche: "", budget: "", deadline: "" } })}>
          Clear filters
        </button>
      </div>
      <p className="text-sm text-muted-foreground">{data.length} campaign{data.length === 1 ? "" : "s"}</p>
      {data.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((c) => <CampaignCard key={c.id} c={c} />)}
        </div>
      ) : (
        <p className="rounded-xl border bg-card p-10 text-center text-muted-foreground">No campaigns match these filters.</p>
      )}
    </div>
  );
}
