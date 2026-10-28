import { zodResolver } from "@hookform/resolvers/zod";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { BRAND_DASHBOARD_ITEMS, DashboardShell, Panel } from "@/components/dashboard/DashboardShell";
import { DemoBadge, NotConnectedNotice } from "@/components/demo/Notices";
import { Field } from "@/components/forms/Field";
import { brandCampaignsQuery, demoBrandQuery, formatDate, formatUsd } from "@/lib/data";
import { brandProfileSchema } from "@/lib/schemas";
import { supabase } from "@/lib/supabase";
import { countApplicationsByCampaign } from "@/lib/application-tracking";
import { safeExternalUrl } from "@/lib/utils";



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
    Dashboard error: {error instanceof Error ? error.message : String(error)}
  </p>
),
  notFoundComponent: () => <p className="p-10 text-center">Brand not found.</p>,
});

function BrandDashboard() {
  const { profile: b } = Route.useLoaderData();
  const { campaigns } = Route.useLoaderData();
  const [savedProfile, setSavedProfile] = useState(b);
  const [isEditing, setIsEditing] = useState(false);
  const [message, setMessage] = useState("");
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<z.infer<typeof brandProfileSchema>>({
    resolver: zodResolver(brandProfileSchema), mode: "onTouched",
    defaultValues: {
      companyName: b?.company_name ?? "",
      website: b?.website ?? "",
      industry: b?.industry ?? "",
      description: b?.description ?? "",
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setMessage("");
    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError || !user) {
      setMessage("Please log in again to save your company profile.");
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
      setMessage(`Could not save profile: ${error.message}`);
      return;
    }

    const updatedProfile = {
      ...savedProfile,
      id: user.id,
      company_name: values.companyName,
      website: values.website,
      industry: values.industry,
      description: values.description,
    };
    setSavedProfile(updatedProfile);
    reset(values);
    setIsEditing(false);
    setMessage("Company profile saved successfully.");
  });


  return (
    <DashboardShell
      title="Brand dashboard"
      items={[
        ...BRAND_DASHBOARD_ITEMS,
      ]}
    >
      <Panel
        title="Your campaigns"
        action={
          <div className="flex flex-wrap gap-2">
            <Link to="/brand/campaigns" className="btn btn-outline py-2">
              Manage campaigns
            </Link>
            <Link to="/brand/campaigns/new" className="btn btn-primary py-2">
              New campaign
            </Link>
          </div>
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
                {c.bidCount > 0 ? (
                  <Link
                    to="/brand/proposals"
                    search={{ campaignId: c.id }}
                    className="btn btn-outline py-2"
                  >
                    View Proposals
                  </Link>
                ) : (
                  <span className="text-xs text-muted-foreground">No proposals yet</span>
                )}
                {c.isDemo && <DemoBadge />}
              </div>
            </div>
          ))}
        </div>
      </Panel>
      <Panel
        title="Saved creators"
        action={
          <Link to="/brand/saved" className="btn btn-outline py-2">
            Open Saved Creators
          </Link>
        }
      >
        <p className="text-sm text-muted-foreground">
          Review creators you've saved and organise them into named shortlists.
        </p>
      </Panel>
      {message && (
        <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
      {!isEditing ? (
        <Panel
          title="Company profile"
          action={
            <button type="button" className="btn btn-outline py-2" onClick={() => setIsEditing(true)}>
              {savedProfile?.company_name && savedProfile.industry ? "Edit Profile" : "Complete Profile"}
            </button>
          }
        >
          <div className="flex items-start gap-4 border-b pb-5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-accent text-xl font-bold text-accent-foreground">
              {savedProfile?.company_name?.trim().charAt(0).toUpperCase() || "B"}
            </div>
            <div className="min-w-0">
              <h3 className="text-xl font-semibold">{savedProfile?.company_name || "Company name not set"}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{savedProfile?.industry || "Industry not added"}</p>
            </div>
          </div>
          <section className="pt-5">
            <h3 className="text-sm font-semibold">About the company</h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
              {savedProfile?.description || "Add a short description to introduce your company to creators."}
            </p>
          </section>
          <section className="mt-5 border-t pt-5">
            <h3 className="text-sm font-semibold">Website</h3>
            {safeExternalUrl(savedProfile?.website) ? (
              <a
                href={safeExternalUrl(savedProfile?.website)}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-block break-all text-sm text-primary hover:underline"
              >
                {savedProfile?.website}
              </a>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">Website not added</p>
            )}
          </section>
        </Panel>
      ) : (
        <Panel title="Edit company profile">
          <form className="space-y-5" onSubmit={onSubmit} noValidate>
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
            <div className="flex flex-wrap gap-3">
              <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                {isSubmitting ? "Saving changes..." : "Save Changes"}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                disabled={isSubmitting}
                onClick={() => {
                  reset({
                    companyName: savedProfile?.company_name ?? "",
                    website: savedProfile?.website ?? "",
                    industry: savedProfile?.industry ?? "",
                    description: savedProfile?.description ?? "",
                  });
                  setIsEditing(false);
                  setMessage("");
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </Panel>
      )}
    </DashboardShell>
  );
}
