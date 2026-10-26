import { zodResolver } from "@hookform/resolvers/zod";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { DashboardShell, Panel } from "@/components/dashboard/DashboardShell";
import { NotConnectedNotice } from "@/components/demo/Notices";
import { Field } from "@/components/forms/Field";
import { demoCreatorQuery } from "@/lib/data";
import { creatorProfileSchema } from "@/lib/schemas";
import { NICHES } from "@/lib/types";

export const Route = createFileRoute("/creator")({
  loader: ({ context }) => context.queryClient.ensureQueryData(demoCreatorQuery()),
  head: () => ({
    meta: [
      { title: "Creator dashboard — CreatorBid" },
      { name: "description", content: "Manage your creator profile, socials, metrics, portfolio and rate." },
      { property: "og:title", content: "Creator dashboard — CreatorBid" },
      { property: "og:description", content: "Your CreatorBid creator profile." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CreatorDashboard,
  errorComponent: () => <p className="p-10 text-center">Dashboard could not load.</p>,
  notFoundComponent: () => <p className="p-10 text-center">Profile not found.</p>,
});

type Input = z.input<typeof creatorProfileSchema>;

function CreatorDashboard() {
  const { data: p } = useSuspenseQuery(demoCreatorQuery());
  const { register, watch, formState: { errors } } = useForm<Input>({
    resolver: zodResolver(creatorProfileSchema),
    mode: "onTouched",
    defaultValues: {
      displayName: p.displayName, tiktok: p.socials.tiktok ?? "", instagram: p.socials.instagram ?? "", youtube: p.socials.youtube ?? "",
      niche: p.niches[0], followers: p.metrics.followers, avgViews: p.metrics.avgViews, engagementRate: p.metrics.engagementRate,
      portfolioUrl: p.portfolio[0]?.url ?? "", askingRateUsd: p.askingRateUsd,
    },
  });
  const v = watch();
  const checks = [v.displayName, v.tiktok || v.instagram || v.youtube, v.niche, Number(v.followers) > 0, v.portfolioUrl, Number(v.askingRateUsd) > 0];
  const pct = Math.round((checks.filter(Boolean).length / checks.length) * 100);

  return (
    <DashboardShell title="Creator dashboard" items={[{ to: "/creator", label: "Profile" }, { to: "/campaigns", label: "Browse campaigns" }]}>
      <Panel title="Profile completion" action={<span className="font-display text-2xl font-semibold">{pct}%</span>}>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-sm text-muted-foreground">Add a social link, niche, metrics, portfolio and rate to reach 100%.</p>
      </Panel>
      <form className="space-y-6" onSubmit={(e) => e.preventDefault()} noValidate>
        <Panel title="About you">
          <Field label="Display name" htmlFor="displayName" error={errors.displayName?.message}>
            <input id="displayName" className="field-input" {...register("displayName")} />
          </Field>
        </Panel>
        <Panel title="Social media">
          <div className="grid gap-4 sm:grid-cols-3">
            {(["tiktok", "instagram", "youtube"] as const).map((k) => (
              <Field key={k} label={{ tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" }[k]} htmlFor={k} error={errors[k]?.message}>
                <input id={k} type="url" placeholder="https://" className="field-input" {...register(k)} />
              </Field>
            ))}
          </div>
        </Panel>
        <Panel title="Niche & audience">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Main niche" htmlFor="niche">
              <select id="niche" className="field-input" {...register("niche")}>{NICHES.map((n) => <option key={n}>{n}</option>)}</select>
            </Field>
            <Field label="Followers" htmlFor="followers" error={errors.followers?.message}>
              <input id="followers" type="number" className="field-input" {...register("followers")} />
            </Field>
            <Field label="Avg. views" htmlFor="avgViews" error={errors.avgViews?.message}>
              <input id="avgViews" type="number" className="field-input" {...register("avgViews")} />
            </Field>
            <Field label="Engagement %" htmlFor="engagementRate" error={errors.engagementRate?.message}>
              <input id="engagementRate" type="number" step="0.1" className="field-input" {...register("engagementRate")} />
            </Field>
          </div>
        </Panel>
        <Panel title="Portfolio & rate">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Portfolio link" htmlFor="portfolioUrl" error={errors.portfolioUrl?.message}>
              <input id="portfolioUrl" type="url" className="field-input" {...register("portfolioUrl")} />
            </Field>
            <Field label="Asking rate (USD per post)" htmlFor="askingRateUsd" error={errors.askingRateUsd?.message}>
              <input id="askingRateUsd" type="number" className="field-input" {...register("askingRateUsd")} />
            </Field>
          </div>
        </Panel>
        <NotConnectedNotice action="Saving your profile" />
        <button type="submit" disabled className="btn btn-primary">Save profile</button>
      </form>
    </DashboardShell>
  );
}
