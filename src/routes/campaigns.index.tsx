import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { DashboardShell, Panel } from "@/components/dashboard/DashboardShell";
import { filterMarketplaceCampaigns } from "@/lib/campaign-search";
import { supabase } from "@/lib/supabase";

type Campaign = {
  id: string;
  title: string;
  description: string;
  platform: string;
  niche: string | null;
  budget_usd: number;
  deadline: string | null;
};

export const Route = createFileRoute("/campaigns/")({
  ssr: false,
  component: CampaignMarketplace,
});

function CampaignMarketplace() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState("");
  const [niche, setNiche] = useState("");
  const [minBudget, setMinBudget] = useState("");
  const [maxBudget, setMaxBudget] = useState("");

  const filteredCampaigns = useMemo(
    () =>
      filterMarketplaceCampaigns(campaigns, {
        query,
        platform,
        niche,
        ...(minBudget === "" ? {} : { minBudget: Number(minBudget) }),
        ...(maxBudget === "" ? {} : { maxBudget: Number(maxBudget) }),
      }),
    [campaigns, maxBudget, minBudget, niche, platform, query],
  );
  const platforms = Array.from(new Set(campaigns.map((campaign) => campaign.platform))).sort();
  const niches = Array.from(
    new Set(campaigns.flatMap((campaign) => (campaign.niche ? [campaign.niche] : []))),
  ).sort();
  const hasFilters = Boolean(query || platform || niche || minBudget || maxBudget);

  function resetFilters() {
    setQuery("");
    setPlatform("");
    setNiche("");
    setMinBudget("");
    setMaxBudget("");
  }

  useEffect(() => {
    async function loadCampaigns() {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setMessage("Please log in to browse campaigns.");
        setLoading(false);
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) {
        setMessage(`Could not check your account: ${profileError.message}`);
        setLoading(false);
        return;
      }

      if (profile?.role !== "creator") {
        setMessage("Please log in with a creator account to browse campaigns.");
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("campaigns")
        .select("id, title, description, platform, niche, budget_usd, deadline")
        .eq("status", "open")
        .order("created_at", { ascending: false });

      if (error) {
        setMessage(`Could not load campaigns: ${error.message}`);
      } else {
        setCampaigns((data ?? []) as Campaign[]);
      }

      setLoading(false);
    }

    void loadCampaigns();
  }, []);

  return (
    <DashboardShell
      title="Campaign marketplace"
      items={[
        { to: "/campaigns/", label: "Browse campaigns" },
        { to: "/creator", label: "My creator profile" },
      ]}
    >
      <Panel title="Open campaigns">
        {loading ? (
          <p>Loading campaigns...</p>
        ) : message ? (
          <p role="status">{message}</p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2 lg:col-span-4">
                <label htmlFor="campaign-search" className="mb-1 block text-sm font-medium">
                  Search campaigns
                </label>
                <input
                  id="campaign-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search titles and campaign briefs"
                  className="field-input"
                />
              </div>
              <div>
                <label htmlFor="campaign-platform" className="mb-1 block text-sm font-medium">
                  Platform
                </label>
                <select
                  id="campaign-platform"
                  value={platform}
                  onChange={(event) => setPlatform(event.target.value)}
                  className="field-input"
                >
                  <option value="">All platforms</option>
                  {platforms.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="campaign-category" className="mb-1 block text-sm font-medium">
                  Category
                </label>
                <select
                  id="campaign-category"
                  value={niche}
                  onChange={(event) => setNiche(event.target.value)}
                  className="field-input"
                >
                  <option value="">All categories</option>
                  {niches.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
              <fieldset className="sm:col-span-2">
                <legend className="mb-1 text-sm font-medium">Budget (USD)</legend>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="campaign-min-budget" className="sr-only">
                      Minimum budget
                    </label>
                    <input
                      id="campaign-min-budget"
                      type="number"
                      min="0"
                      step="0.01"
                      value={minBudget}
                      onChange={(event) => setMinBudget(event.target.value)}
                      placeholder="Min"
                      className="field-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="campaign-max-budget" className="sr-only">
                      Maximum budget
                    </label>
                    <input
                      id="campaign-max-budget"
                      type="number"
                      min="0"
                      step="0.01"
                      value={maxBudget}
                      onChange={(event) => setMaxBudget(event.target.value)}
                      placeholder="Max"
                      className="field-input"
                    />
                  </div>
                </div>
              </fieldset>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
                {filteredCampaigns.length}{" "}
                {filteredCampaigns.length === 1 ? "campaign" : "campaigns"}
              </p>
              {hasFilters && (
                <button type="button" onClick={resetFilters} className="btn btn-outline">
                  Reset filters
                </button>
              )}
            </div>

            {campaigns.length === 0 ? (
              <p className="mt-4">No open campaigns are available right now.</p>
            ) : filteredCampaigns.length === 0 ? (
              <p className="mt-4">No campaigns match your search and filters.</p>
            ) : (
              <div className="mt-2 divide-y">
                {filteredCampaigns.map((campaign) => (
                  <div
                    key={campaign.id}
                    className="flex flex-wrap items-center justify-between gap-4 py-4"
                  >
                    <div className="min-w-0 flex-1">
                      <h2 className="font-semibold">{campaign.title}</h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {campaign.platform} · {campaign.niche || "General"}
                      </p>
                      <p className="mt-2 text-sm">{campaign.description}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Deadline: {campaign.deadline || "Not specified"}
                      </p>
                    </div>

                    <div className="font-semibold">
                      ${Number(campaign.budget_usd).toLocaleString()}
                    </div>

                    <Link
                      to="/campaigns/$id"
                      params={{ id: campaign.id }}
                      className="btn btn-primary"
                    >
                      View campaign
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </Panel>
    </DashboardShell>
  );
}
