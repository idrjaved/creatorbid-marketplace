import { useState } from "react";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { DashboardShell, Panel } from "@/components/dashboard/DashboardShell";
import { supabase } from "@/lib/supabase";
import { withCampaignBrandId } from "@/lib/campaign-brands";
import { NICHES, normalizeNiche, PLATFORMS } from "@/lib/types";

export const Route = createFileRoute("/brand/campaigns/new")({
  ssr: false,
  component: NewCampaign,
});

function NewCampaign() {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    const formData = new FormData(event.currentTarget);
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      setMessage("Please log in with your brand account.");
      setSaving(false);
      return;
    }

    const title = String(formData.get("title") || "").trim();
    const description = String(formData.get("description") || "").trim();
    const platform = String(formData.get("platform") || "TikTok");
    const niche = normalizeNiche(String(formData.get("niche") || "Lifestyle"));
    const budget = Number(formData.get("budget") || 0);
    const deadline = String(formData.get("deadline") || "") || null;

    if (
      !title ||
      !description ||
      budget <= 0 ||
      !PLATFORMS.includes(platform as (typeof PLATFORMS)[number]) ||
      !NICHES.includes(niche as (typeof NICHES)[number])
    ) {
      setMessage(
        "Enter a title, campaign brief, and positive budget, and choose an available platform and category.",
      );
      setSaving(false);
      return;
    }

    const { error } = await supabase.from("campaigns").insert(
      withCampaignBrandId(user.id, {
        title,
        description,
        platform,
        niche,
        budget_usd: budget,
        deadline,
        status: "open",
      }),
    );

    setSaving(false);

    if (error) {
      setMessage(`Could not create campaign: ${error.message}`);
      return;
    }

    setMessage("Campaign created successfully!");
    setTimeout(() => {
      navigate({ to: "/brand" });
    }, 1000);
  }

  return (
    <DashboardShell
      title="Create campaign"
      items={[
        { to: "/brand", label: "Overview" },
        { to: "/brand/proposals", label: "Proposals" },
      ]}
    >
      <Panel title="Campaign details">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="title" className="mb-1 block text-sm font-medium">
              Campaign title
            </label>
            <input
              id="title"
              name="title"
              required
              maxLength={150}
              className="field-input w-full"
            />
          </div>

          <div>
            <label htmlFor="description" className="mb-1 block text-sm font-medium">
              Campaign brief
            </label>
            <textarea
              id="description"
              name="description"
              required
              rows={5}
              className="field-input w-full"
            />
          </div>

          <div>
            <label htmlFor="platform" className="mb-1 block text-sm font-medium">
              Platform
            </label>
            <select
              id="platform"
              name="platform"
              required
              className="field-input w-full"
              defaultValue="TikTok"
            >
              {PLATFORMS.map((platform) => (
                <option key={platform} value={platform}>
                  {platform}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="niche" className="mb-1 block text-sm font-medium">
              Niche
            </label>
            <input
              id="niche"
              name="niche"
              list="campaign-niche-options"
              required
              className="field-input w-full"
              defaultValue="Lifestyle"
            />
            <datalist id="campaign-niche-options">
              {NICHES.map((niche) => (
                <option key={niche} value={niche} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="budget" className="mb-1 block text-sm font-medium">
              Budget (USD)
            </label>
            <input
              id="budget"
              name="budget"
              type="number"
              min="1"
              step="0.01"
              required
              className="field-input w-full"
            />
          </div>

          <div>
            <label htmlFor="deadline" className="mb-1 block text-sm font-medium">
              Deadline
            </label>
            <input
              id="deadline"
              name="deadline"
              type="date"
              min={new Date().toISOString().slice(0, 10)}
              className="field-input w-full"
            />
          </div>

          {message && (
            <p role="status" className="text-sm">
              {message}
            </p>
          )}

          <div className="flex gap-3">
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? "Creating..." : "Create campaign"}
            </button>

            <Link to="/brand" className="btn">
              Cancel
            </Link>
          </div>
        </form>
      </Panel>
    </DashboardShell>
  );
}
