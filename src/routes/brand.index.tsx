import { zodResolver } from "@hookform/resolvers/zod";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { DashboardShell, Panel } from "@/components/dashboard/DashboardShell";
import { DemoBadge, NotConnectedNotice } from "@/components/demo/Notices";
import { Field } from "@/components/forms/Field";
import { brandCampaignsQuery, demoBrandQuery, formatDate, formatUsd } from "@/lib/data";
import { brandProfileSchema } from "@/lib/schemas";

export const brandNav = [
  { to: "/brand", label: "Overview" },
  { to: "/brand/proposals", label: "Proposals" },
] as const;

export const Route = createFileRoute("/brand/")({
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(demoBrandQuery()), context.queryClient.ensureQueryData(brandCampaignsQuery())]),
  head: () => ({
    meta: [
      { title: "Brand dashboard — CreatorBid" },
      { name: "description", content: "Manage your company profile and influencer campaigns." },
      { property: "og:title", content: "Brand dashboard — CreatorBid" },
      { property: "og:description", content: "Your CreatorBid brand workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: BrandDashboard,
  errorComponent: () => <p className="p-10 text-center">Dashboard could not load.</p>,
  notFoundComponent: () => <p className="p-10 text-center">Brand not found.</p>,
});

function BrandDashboard() {
  const { data: b } = useSuspenseQuery(demoBrandQuery());
  const { data: campaigns } = useSuspenseQuery(brandCampaignsQuery());
  const { register, formState: { errors } } = useForm<z.infer<typeof brandProfileSchema>>({
    resolver: zodResolver(brandProfileSchema), mode: "onTouched",
    defaultValues: { companyName: b.companyName, website: b.website, industry: b.industry, description: b.description },
  });

  return (
    <DashboardShell title="Brand dashboard" items={[...brandNav]}>
      <Panel title="Your campaigns" action={<button disabled className="btn btn-primary py-2" title="Available once storage is connected">New campaign</button>}>
        <div className="divide-y">
          {campaigns.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <Link to="/campaigns/$id" params={{ id: c.id }} className="font-semibold hover:text-primary">{c.title}</Link>
                <p className="text-xs text-muted-foreground">{c.platform} · due {formatDate(c.deadline)}</p>
              </div>
              <div className="flex items-center gap-4 text-sm">
                <span>{formatUsd(c.budgetUsd)}</span>
                <span className="text-muted-foreground">{c.bidCount} bids</span>
                {c.isDemo && <DemoBadge />}
              </div>
            </div>
          ))}
        </div>
      </Panel>
      <Panel title="Company profile">
        <form className="space-y-4" onSubmit={(e) => e.preventDefault()} noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Company name" htmlFor="companyName" error={errors.companyName?.message}>
              <input id="companyName" className="field-input" {...register("companyName")} />
            </Field>
            <Field label="Website" htmlFor="website" error={errors.website?.message}>
              <input id="website" type="url" className="field-input" {...register("website")} />
            </Field>
            <Field label="Industry" htmlFor="industry" error={errors.industry?.message}>
              <input id="industry" className="field-input" {...register("industry")} />
            </Field>
          </div>
          <Field label="About the company" htmlFor="description" error={errors.description?.message}>
            <textarea id="description" rows={4} className="field-input" {...register("description")} />
          </Field>
          <NotConnectedNotice action="Saving your company profile" />
          <button type="submit" disabled className="btn btn-primary">Save profile</button>
        </form>
      </Panel>
    </DashboardShell>
  );
}
