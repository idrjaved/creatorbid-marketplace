import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { DemoBadge, DemoBanner } from "@/components/demo/Notices";
import { campaignQuery, formatDate, formatUsd } from "@/lib/data";

export const Route = createFileRoute("/campaigns/$id")({
  loader: async ({ context, params }) => {
    const c = await context.queryClient.ensureQueryData(campaignQuery(params.id));
    if (!c) throw notFound();
    return { title: c.title, brand: c.brandName, brief: c.brief };
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: `${loaderData.title} — ${loaderData.brand} | CreatorBid` },
          { name: "description", content: loaderData.brief },
          { property: "og:title", content: `${loaderData.title} — CreatorBid` },
          { property: "og:description", content: loaderData.brief },
          { property: "og:type", content: "article" },
          { name: "twitter:card", content: "summary" },
        ]
      : [{ title: "Campaign unavailable — CreatorBid" }, { name: "robots", content: "noindex" }],
  }),
  component: CampaignDetail,
  errorComponent: () => <p className="p-10 text-center">This campaign could not load.</p>,
  notFoundComponent: () => (
    <div className="p-16 text-center">
      <p className="text-lg font-semibold">Campaign not found</p>
      <Link to="/campaigns" className="mt-4 inline-block text-primary hover:underline">Back to marketplace</Link>
    </div>
  ),
});

function CampaignDetail() {
  const { id } = Route.useParams();
  const { data: c } = useSuspenseQuery(campaignQuery(id));
  if (!c) return null;
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-5 py-10">
      <Link to="/campaigns" className="text-sm text-muted-foreground hover:text-foreground">← All campaigns</Link>
      {c.isDemo && <DemoBanner>This is a demo campaign used to preview the page. It is not a real brief.</DemoBanner>}
      <div className="grid gap-8 md:grid-cols-[1fr_300px]">
        <div className="space-y-8">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded bg-secondary px-2 py-1 font-semibold">{c.platform}</span>
              <span className="rounded bg-accent px-2 py-1 font-semibold text-accent-foreground">{c.niche}</span>
              {c.isDemo && <DemoBadge />}
            </div>
            <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">{c.title}</h1>
            <p className="mt-1 text-muted-foreground">{c.brandName} · {c.region}</p>
          </div>
          <Section title="Brief"><p className="leading-relaxed">{c.brief}</p></Section>
          <Section title="Deliverables"><List items={c.deliverables} /></Section>
          <Section title="Requirements"><List items={c.requirements} /></Section>
        </div>
        <aside className="h-fit space-y-4 rounded-xl border bg-card p-6 shadow-card">
          <Stat label="Budget" value={formatUsd(c.budgetUsd)} />
          <Stat label="Deadline" value={formatDate(c.deadline)} />
          <Stat label="Bids so far" value={`${c.bidCount}${c.isDemo ? " (demo)" : ""}`} />
          <Link to="/campaigns/$id/bid" params={{ id: c.id }} className="btn btn-primary w-full">Submit a bid</Link>
        </aside>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section><h2 className="mb-3 text-xl font-semibold">{title}</h2>{children}</section>;
}
function List({ items }: { items: string[] }) {
  return <ul className="space-y-2">{items.map((i) => <li key={i} className="rounded-lg border bg-card px-4 py-2">{i}</li>)}</ul>;
}
function Stat({ label, value }: { label: string; value: string }) {
  return <div><p className="text-xs text-muted-foreground">{label}</p><p className="font-display text-2xl font-semibold">{value}</p></div>;
}
