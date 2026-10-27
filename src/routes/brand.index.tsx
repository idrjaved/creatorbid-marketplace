import { zodResolver } from "@hookform/resolvers/zod";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { DashboardShell, Panel } from "@/components/dashboard/DashboardShell";
import { DemoBadge, NotConnectedNotice } from "@/components/demo/Notices";
import { Field } from "@/components/forms/Field";
import { brandCampaignsQuery, demoBrandQuery, formatDate, formatUsd } from "@/lib/data";
import { brandProfileSchema } from "@/lib/schemas";
import { supabase } from "@/lib/supabase";
import { countApplicationsByCampaign } from "@/lib/application-tracking";



export const Route = createFileRoute("/brand/")({
  ssr: false,
loader: async () => {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

 if (error || !user) {
  throw redirect({ to: "/login" });
}
 const { data: account, error: accountError } = await supabase
   .from("profiles")
   .select("role")
   .eq("id", user.id)
   .maybeSingle();

 if (accountError) throw accountError;
 if (account?.role !== "brand") throw redirect({ to: "/login" });

 const { data: profile, error: profileError } = await supabase
   .from("brand_profiles")
   .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) throw profileError;

  const { data: campaigns, error: campaignsError } = await supabase
    .from("campaigns")
    .select("*")
    .eq("brand_id", user.id)
    .order("created_at", { ascending: false });

  if (campaignsError) throw campaignsError;

  const campaignIds = (campaigns ?? []).map((campaign) => campaign.id);
  const { data: bids, error: bidsError } = campaignIds.length
    ? await supabase.from("bids").select("campaign_id").in("campaign_id", campaignIds)
    : { data: [], error: null };

  if (bidsError) throw bidsError;

  const bidCounts = countApplicationsByCampaign(bids ?? []);

  return {
    profile,
    campaigns: (campaigns ?? []).map((campaign) => ({
      ...campaign,
      bidCount: bidCounts.get(campaign.id) ?? 0,
    })),
  };
},
  head: () => ({
  }),
  component: BrandDashboard,
  errorComponent: ({ error }) => (
  <p className="p-10 text-center">
    Dashboard error: {error.message}
  </p>
),
  notFoundComponent: () => <p className="p-10 text-center">Brand not found.</p>,
});

function BrandDashboard() {
  const { profile: b } = Route.useLoaderData();
const { campaigns } = Route.useLoaderData();
  const { register, handleSubmit, formState: { errors } } = useForm<z.infer<typeof brandProfileSchema>>({
    resolver: zodResolver(brandProfileSchema), mode: "onTouched",
    defaultValues: {
  companyName: b?.company_name ?? "",
  website: b?.website ?? "",
  industry: b?.industry ?? "",
  description: b?.description ?? "",
},
  });

  const onSubmit = async (values: z.infer<typeof brandProfileSchema>) => {
    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError || !user) {
      alert("Please log in to save your company profile.");
      return;
    }

    const { error } = await supabase.from("brand_profiles").upsert({
      id: user.id,
      company_name: values.companyName,
      website: values.website,
      industry: values.industry,
      description: values.description,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      alert(`Could not save profile: ${error.message}`);
      return;
    }

    alert("Company profile saved successfully!");
  };


  return (
    <DashboardShell title="Brand dashboard" items={[{ to: "/brand", label: "Overview" }, { to: "/brand/proposals", label: "Proposals" }]}>
      <Panel
        title="Your campaigns"
        action={
          <Link to="/brand/campaigns/new" className="btn btn-primary py-2">
            New campaign
          </Link>
        }
      >
        <div className="divide-y rounded-xl border px-4 sm:px-5">
          {campaigns.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div>
                <Link to="/campaigns/$id" params={{ id: c.id }} className="font-semibold leading-snug hover:text-primary">{c.title}</Link>
                <p className="text-xs text-muted-foreground">{c.platform} · due {formatDate(c.deadline)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-sm sm:gap-4">
                <span className="font-semibold">{formatUsd(c.budget_usd ?? c.budgetUsd ?? 0)}</span>
                <span className="text-muted-foreground">
                  {c.bidCount} {c.bidCount === 1 ? "application" : "applications"}
                </span>
                <Link
                  to="/brand/proposals"
                  search={{ campaignId: c.id }}
                  className="btn btn-outline py-2"
                >
                  View Applications
                </Link>
                {c.isDemo && <DemoBadge />}
              </div>
            </div>
          ))}
        </div>
      </Panel>
      <Panel title="Company profile">
        <form className="space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="grid gap-5 sm:grid-cols-2">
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
          <button type="submit" className="btn btn-primary">Save profile</button>
        </form>
      </Panel>
    </DashboardShell>
  );
}
