import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { DashboardShell, Panel } from "@/components/dashboard/DashboardShell";
import { DemoBadge } from "@/components/demo/Notices";
import { brandBidsQuery, brandCampaignsQuery, formatCount, formatUsd } from "@/lib/data";

export const Route = createFileRoute("/brand/proposals")({
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(brandBidsQuery()), context.queryClient.ensureQueryData(brandCampaignsQuery())]),
  head: () => ({
    meta: [
      { title: "Proposals — CreatorBid" },
      { name: "description", content: "Review and compare creator bids on your campaigns." },
      { property: "og:title", content: "Proposals — CreatorBid" },
      { property: "og:description", content: "Compare creator bids side by side." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Proposals,
  errorComponent: () => <p className="p-10 text-center">Proposals could not load.</p>,
  notFoundComponent: () => <p className="p-10 text-center">No proposals found.</p>,
});

function Proposals() {
  const { data: bids } = useSuspenseQuery(brandBidsQuery());
  const { data: campaigns } = useSuspenseQuery(brandCampaignsQuery());

  return (
    <DashboardShell title="Proposals" items={[{ to: "/brand", label: "Overview" }, { to: "/brand/proposals", label: "Proposals" }]}>
      {campaigns.map((c) => {
        const list = bids.filter((b) => b.campaignId === c.id).sort((a, b) => a.priceUsd - b.priceUsd);
        return (
          <Panel key={c.id} title={c.title} action={<span className="text-sm text-muted-foreground">Budget {formatUsd(c.budgetUsd)}</span>}>
            {list.length === 0 ? (
              <p className="text-sm text-muted-foreground">No bids yet.</p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {list.map((b) => (
                  <article key={b.id} className="space-y-3 rounded-lg border p-4">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold">{b.creatorHandle}</p>
                      <span className="flex items-center gap-2">
                        <span className="rounded bg-secondary px-2 py-0.5 text-xs capitalize">{b.status}</span>
                        {b.isDemo && <DemoBadge />}
                      </span>
                    </div>
                    <dl className="grid grid-cols-3 gap-2 text-center">
                      <Metric label="Price" value={formatUsd(b.priceUsd)} />
                      <Metric label="Followers" value={formatCount(b.followers)} />
                      <Metric label="Engagement" value={`${b.engagementRate}%`} />
                    </dl>
                    <p className="text-sm text-muted-foreground">{b.pitch}</p>
                    <div className="flex gap-2">
                      <button disabled className="btn btn-outline flex-1 py-2" title="Available once storage is connected">Shortlist</button>
                      <button disabled className="btn btn-primary flex-1 py-2" title="Available once storage is connected">Accept</button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </Panel>
        );
      })}
      <p className="text-xs text-muted-foreground">Shortlist and Accept will work once accounts and storage are connected.</p>
    </DashboardShell>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-muted p-2">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="font-display text-lg font-semibold">{value}</dd>
    </div>
  );
}
