
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { DashboardShell, Panel } from "@/components/dashboard/DashboardShell";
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
        ) : campaigns.length === 0 ? (
          <p>No open campaigns are available right now.</p>
        ) : (
          <div className="divide-y">
            {campaigns.map((campaign) => (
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
      </Panel>
    </DashboardShell>
  );
}
