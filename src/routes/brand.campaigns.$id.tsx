import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { useState } from "react";
import {
  BRAND_DASHBOARD_ITEMS,
  DashboardShell,
  Panel,
} from "@/components/dashboard/DashboardShell";
import { Field } from "@/components/forms/Field";
import { LEGACY_NICHES, NICHES, PLATFORMS } from "@/lib/types";
import { supabase } from "@/lib/supabase";

type CampaignForm = {
  id: string;
  title: string;
  description: string;
  platform: string;
  niche: string;
  budget_usd: number;
  deadline: string;
  status: string;
};

export const Route = createFileRoute("/brand/campaigns/$id")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => ({
    ...(search["view"] === true || search["view"] === "true" ? { view: true } : {}),
  }),
  loader: async ({ params }) => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) throw redirect({ to: "/login" });

    const { data: account, error: accountError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (accountError) throw accountError;
    if (account?.role !== "brand") throw redirect({ to: "/login" });

    const { data, error } = await supabase
      .from("campaigns")
      .select("id, title, description, platform, niche, budget_usd, deadline, status")
      .eq("id", params.id)
      .eq("brand_id", user.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw notFound();

    return {
      ...data,
      niche: data.niche ?? "",
      deadline: data.deadline ?? "",
    } as CampaignForm;
  },
  component: EditBrandCampaign,
  notFoundComponent: () => (
    <p className="p-10 text-center">Campaign not found or you do not have permission to edit it.</p>
  ),
});

function EditBrandCampaign() {
  const campaign = Route.useLoaderData();
  const { view } = Route.useSearch();
  const [values, setValues] = useState(campaign);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  function update<K extends keyof CampaignForm>(key: K, value: CampaignForm[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const platform = values.platform;
    const niche = values.niche.trim();
    const budget = Number(values.budget_usd);
    if (
      !values.title.trim() ||
      !values.description.trim() ||
      !Number.isFinite(budget) ||
      budget <= 0 ||
      !PLATFORMS.includes(platform as (typeof PLATFORMS)[number]) ||
      (!NICHES.includes(niche as (typeof NICHES)[number]) &&
        !LEGACY_NICHES.includes(niche as (typeof LEGACY_NICHES)[number]))
    ) {
      setMessage(
        "Enter campaign details, a positive budget, and choose an available platform and category.",
      );
      return;
    }

    setSaving(true);
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      setMessage("Please log in again to edit this campaign.");
      setSaving(false);
      return;
    }

    const { data, error } = await supabase
      .from("campaigns")
      .update({
        title: values.title.trim(),
        description: values.description.trim(),
        platform,
        niche,
        budget_usd: budget,
        deadline: values.deadline || null,
      })
      .eq("id", campaign.id)
      .eq("brand_id", user.id)
      .select("id")
      .maybeSingle();
    setSaving(false);

    if (error || !data) {
      setMessage(error?.message ?? "Could not save this campaign. Confirm that you own it.");
      return;
    }
    setMessage("Campaign updated successfully.");
  }

  return (
    <DashboardShell
      title={view ? "Campaign details" : "Edit campaign"}
      items={BRAND_DASHBOARD_ITEMS}
    >
      {view ? (
        <Panel
          title={campaign.title}
          action={
            <Link
              to="/brand/campaigns/$id"
              params={{ id: campaign.id }}
              className="btn btn-primary py-2"
            >
              Edit campaign
            </Link>
          }
        >
          <div className="space-y-4">
            <p className="whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
              {campaign.description}
            </p>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="font-semibold">Platform</dt>
                <dd>{campaign.platform}</dd>
              </div>
              <div>
                <dt className="font-semibold">Niche</dt>
                <dd>{campaign.niche || "General"}</dd>
              </div>
              <div>
                <dt className="font-semibold">Budget</dt>
                <dd>${Number(campaign.budget_usd).toLocaleString()}</dd>
              </div>
              <div>
                <dt className="font-semibold">Deadline</dt>
                <dd>{campaign.deadline || "Not set"}</dd>
              </div>
              <div>
                <dt className="font-semibold">Status</dt>
                <dd>{campaign.status}</dd>
              </div>
            </dl>
            <Link to="/brand/campaigns" className="btn btn-outline">
              Back to campaigns
            </Link>
          </div>
        </Panel>
      ) : (
        <Panel title="Campaign details">
          <form className="space-y-5" onSubmit={(event) => void handleSubmit(event)}>
            <Field label="Campaign title" htmlFor="title">
              <input
                id="title"
                maxLength={150}
                required
                className="field-input"
                value={values.title}
                onChange={(event) => update("title", event.target.value)}
              />
            </Field>
            <Field label="Campaign brief" htmlFor="description">
              <textarea
                id="description"
                rows={5}
                required
                className="field-input"
                value={values.description}
                onChange={(event) => update("description", event.target.value)}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Platform" htmlFor="platform">
                <select
                  id="platform"
                  className="field-input"
                  value={values.platform}
                  onChange={(event) => update("platform", event.target.value)}
                >
                  {PLATFORMS.map((platform) => (
                    <option key={platform} value={platform}>
                      {platform}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Niche" htmlFor="niche">
                <select
                  id="niche"
                  className="field-input"
                  value={values.niche}
                  onChange={(event) => update("niche", event.target.value)}
                >
                  {!NICHES.includes(values.niche as (typeof NICHES)[number]) &&
                    !LEGACY_NICHES.includes(values.niche as (typeof LEGACY_NICHES)[number]) && (
                      <option value={values.niche}>{values.niche}</option>
                    )}
                  {LEGACY_NICHES.includes(values.niche as (typeof LEGACY_NICHES)[number]) && (
                    <option value={values.niche}>{values.niche}</option>
                  )}
                  {NICHES.map((niche) => (
                    <option key={niche} value={niche}>
                      {niche}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Budget (USD)" htmlFor="budget">
                <input
                  id="budget"
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  className="field-input"
                  value={values.budget_usd}
                  onChange={(event) => update("budget_usd", Number(event.target.value))}
                />
              </Field>
              <Field label="Deadline" htmlFor="deadline">
                <input
                  id="deadline"
                  type="date"
                  className="field-input"
                  value={values.deadline}
                  onChange={(event) => update("deadline", event.target.value)}
                />
              </Field>
            </div>
            {message && (
              <p role="status" className="text-sm">
                {message}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving..." : "Save changes"}
              </button>
              <Link to="/brand/campaigns" className="btn btn-outline">
                Cancel
              </Link>
            </div>
          </form>
        </Panel>
      )}
    </DashboardShell>
  );
}
