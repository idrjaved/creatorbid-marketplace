import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { SaveCampaignButton } from "@/components/campaign/SaveCampaignButton";
import { DashboardShell, Panel } from "@/components/dashboard/DashboardShell";
import { filterMarketplaceCampaigns } from "@/lib/campaign-search";
import { attachCampaignBrandNames } from "@/lib/campaign-brands";
import { supabase } from "@/lib/supabase";
import { NICHES, PLATFORMS } from "@/lib/types";

type CampaignRecord = {
  id: string;
  brand_id: string;
  title: string;
  description: string;
  platform: string;
  niche: string | null;
  budget_usd: number;
  deadline: string | null;
  status: string;
};
type Campaign = CampaignRecord & { brandName: string };

export const Route = createFileRoute("/campaigns/")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => ({
    ...(typeof search["q"] === "string" ? { q: search["q"] } : {}),
  }),
  component: CampaignMarketplace,
});

function CampaignMarketplace() {
  const { q } = Route.useSearch();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [savedCampaigns, setSavedCampaigns] = useState<Campaign[]>([]);
  const [savedCampaignIds, setSavedCampaignIds] = useState<Set<string>>(new Set());
  const [savingCampaignIds, setSavingCampaignIds] = useState<Set<string>>(new Set());
  const [creatorId, setCreatorId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [publisherMessage, setPublisherMessage] = useState("");
  const [savedCampaignMessage, setSavedCampaignMessage] = useState("");
  const [query, setQuery] = useState(q ?? "");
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
  const hasFilters = Boolean(query || platform || niche || minBudget || maxBudget);

  useEffect(() => {
    setQuery(q ?? "");
  }, [q]);

  function resetFilters() {
    setQuery("");
    setPlatform("");
    setNiche("");
    setMinBudget("");
    setMaxBudget("");
  }

  useEffect(() => {
    async function loadCampaigns() {
      let savedCampaignRows: CampaignRecord[] = [];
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

      setCreatorId(user.id);

      const { data: savedCampaigns, error: savedCampaignsError } = await supabase
        .from("saved_campaigns")
        .select("campaign_id")
        .eq("creator_id", user.id);

      if (savedCampaignsError) {
        setSavedCampaignMessage(`Could not load saved campaigns: ${savedCampaignsError.message}`);
      } else {
        const savedIds = (savedCampaigns ?? []).map(({ campaign_id }) => campaign_id);
        setSavedCampaignIds(new Set(savedIds));

        if (savedIds.length > 0) {
          const { data: savedCampaignData, error: savedCampaignDataError } = await supabase
            .from("campaigns")
            .select(
              "id, brand_id, title, description, platform, niche, budget_usd, deadline, status",
            )
            .in("id", savedIds);

          if (savedCampaignDataError) {
            setSavedCampaignMessage(
              `Could not load saved campaigns: ${savedCampaignDataError.message}`,
            );
          } else {
            savedCampaignRows = (savedCampaignData ?? []) as CampaignRecord[];
          }
        }
      }

      const { data, error } = await supabase
        .from("campaigns")
        .select("id, brand_id, title, description, platform, niche, budget_usd, deadline, status")
        .eq("status", "open")
        .order("created_at", { ascending: false });

      if (error) {
        setMessage(`Could not load campaigns: ${error.message}`);
      }

      const campaignRows = (data ?? []) as CampaignRecord[];
      const brandIds = [
        ...new Set(
          [...campaignRows, ...savedCampaignRows].map(({ brand_id }) => brand_id).filter(Boolean),
        ),
      ];
      const { data: brandProfiles, error: brandProfilesError } = brandIds.length
        ? await supabase.from("campaign_brand_names").select("id, company_name").in("id", brandIds)
        : { data: [], error: null };
      const brandNames = new Map(
        (brandProfiles ?? []).map(({ id, company_name }) => [id, company_name]),
      );

      setCampaigns(attachCampaignBrandNames(campaignRows, brandNames));
      setSavedCampaigns(attachCampaignBrandNames(savedCampaignRows, brandNames));
      if (brandProfilesError) {
        setPublisherMessage(
          "Publisher names could not load. Confirm the campaign brand attribution migration is applied.",
        );
        setSavedCampaignMessage("Some company names could not be loaded.");
      } else if (
        [...campaignRows, ...savedCampaignRows].some(
          ({ brand_id }) => !brandNames.get(brand_id)?.trim(),
        )
      ) {
        setPublisherMessage(
          "Some campaigns have no matching brand profile or company name. Check their brand IDs in Supabase.",
        );
      }
      setLoading(false);
    }

    void loadCampaigns();
  }, []);

  async function toggleSavedCampaign(campaignId: string) {
    if (!creatorId) return;

    const isSaved = savedCampaignIds.has(campaignId);
    setSavingCampaignIds((current) => new Set(current).add(campaignId));
    setSavedCampaignMessage("");

    const { error } = isSaved
      ? await supabase
          .from("saved_campaigns")
          .delete()
          .eq("creator_id", creatorId)
          .eq("campaign_id", campaignId)
      : await supabase.from("saved_campaigns").insert({
          creator_id: creatorId,
          campaign_id: campaignId,
        });

    if (error) {
      setSavedCampaignMessage(`Could not update saved campaign: ${error.message}`);
    } else {
      setSavedCampaignIds((current) => {
        const updated = new Set(current);
        if (isSaved) {
          updated.delete(campaignId);
        } else {
          updated.add(campaignId);
        }
        return updated;
      });
      setSavedCampaigns((current) => {
        if (isSaved) return current.filter((campaign) => campaign.id !== campaignId);
        const campaign = campaigns.find((item) => item.id === campaignId);
        return campaign && !current.some((item) => item.id === campaignId)
          ? [...current, campaign]
          : current;
      });
    }

    setSavingCampaignIds((current) => {
      const updated = new Set(current);
      updated.delete(campaignId);
      return updated;
    });
  }

  return (
    <DashboardShell
      title="Campaign marketplace"
      creatorNav
      items={[
        { to: "/campaigns", label: "Browse campaigns" },
        { to: "/creator", label: "My creator profile" },
        { to: "/creator/applications", label: "My Applications" },
      ]}
    >
      <Panel
        title="Find your next partnership"
        action={
          <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
            Creator marketplace
          </span>
        }
      >
        {loading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading campaigns...</p>
        ) : message ? (
          <p role="status">{message}</p>
        ) : (
          <>
            <div className="grid gap-4 rounded-xl bg-secondary/60 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
              <div className="sm:col-span-2 lg:col-span-4">
                <label htmlFor="campaign-search" className="mb-2 block text-sm font-semibold">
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
                <label htmlFor="campaign-platform" className="mb-2 block text-sm font-semibold">
                  Platform
                </label>
                <select
                  id="campaign-platform"
                  value={platform}
                  onChange={(event) => setPlatform(event.target.value)}
                  className="field-input"
                >
                  <option value="">All platforms</option>
                  {PLATFORMS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="campaign-category" className="mb-2 block text-sm font-semibold">
                  Category
                </label>
                <input
                  id="campaign-category"
                  type="search"
                  value={niche}
                  onChange={(event) => setNiche(event.target.value)}
                  list="campaign-category-options"
                  placeholder="All categories"
                  className="field-input"
                />
                <datalist id="campaign-category-options">
                  {NICHES.map((value) => (
                    <option key={value} value={value} />
                  ))}
                </datalist>
              </div>
              <fieldset className="sm:col-span-2">
                <legend className="mb-2 text-sm font-semibold">Budget (USD)</legend>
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
              <p
                role="status"
                aria-live="polite"
                className="text-sm font-medium text-muted-foreground"
              >
                {filteredCampaigns.length}{" "}
                {filteredCampaigns.length === 1 ? "campaign" : "campaigns"}
              </p>
              {hasFilters && (
                <button type="button" onClick={resetFilters} className="btn btn-outline">
                  Reset filters
                </button>
              )}
            </div>

            {publisherMessage && (
              <p role="status" className="mt-3 text-sm text-amber-700">
                {publisherMessage}
              </p>
            )}

            {campaigns.length === 0 ? (
              <p className="mt-4">No open campaigns are available right now.</p>
            ) : filteredCampaigns.length === 0 ? (
              <p className="mt-4">No campaigns match your search and filters.</p>
            ) : (
              <div className="mt-5 divide-y rounded-xl border px-4 sm:px-5">
                {filteredCampaigns.map((campaign) => (
                  <CampaignRow
                    key={campaign.id}
                    campaign={campaign}
                    isSaved={savedCampaignIds.has(campaign.id)}
                    isSaving={savingCampaignIds.has(campaign.id)}
                    onToggle={() => void toggleSavedCampaign(campaign.id)}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </Panel>

      {!loading && !message && (
        <Panel
          title="Saved campaigns"
          action={
            <span className="text-sm text-muted-foreground">{savedCampaigns.length} saved</span>
          }
        >
          {savedCampaignMessage && <p role="status">{savedCampaignMessage}</p>}
          {!savedCampaignMessage && savedCampaigns.length === 0 ? (
            <p>You haven&apos;t saved any campaigns yet.</p>
          ) : (
            <div className="divide-y">
              {savedCampaigns.map((campaign) => (
                <CampaignRow
                  key={campaign.id}
                  campaign={campaign}
                  isSaved
                  isSaving={savingCampaignIds.has(campaign.id)}
                  onToggle={() => void toggleSavedCampaign(campaign.id)}
                />
              ))}
            </div>
          )}
        </Panel>
      )}
    </DashboardShell>
  );
}

function CampaignRow({
  campaign,
  isSaved,
  isSaving,
  onToggle,
}: {
  campaign: Campaign;
  isSaved: boolean;
  isSaving: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex flex-col items-start justify-between gap-4 py-5 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold leading-snug">{campaign.title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">Posted by: {campaign.brandName}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {campaign.platform} · {campaign.niche || "General"}
        </p>
        <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">
          {campaign.description}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Deadline: {campaign.deadline || "Not specified"}
        </p>
      </div>

      <div className="text-lg font-semibold tracking-tight">
        ${Number(campaign.budget_usd).toLocaleString()}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SaveCampaignButton
          campaignTitle={campaign.title}
          isSaved={isSaved}
          isSaving={isSaving}
          onToggle={onToggle}
        />
        {campaign.status === "open" ? (
          <Link to="/campaigns/$id" params={{ id: campaign.id }} className="btn btn-primary">
            View campaign
          </Link>
        ) : (
          <span className="rounded bg-secondary px-3 py-2 text-sm">Closed</span>
        )}
      </div>
    </div>
  );
}
