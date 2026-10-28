import { Link, createFileRoute, notFound, redirect } from "@tanstack/react-router";
import {
  BRAND_DASHBOARD_ITEMS,
  DashboardShell,
  Panel,
} from "@/components/dashboard/DashboardShell";
import { MetricsProvenance, ProfileKindBadge } from "@/components/discovery/ProfileBadges";
import { ShortlistPicker } from "@/components/discovery/ShortlistPicker";
import { countryNameFor, formatCompactNumber, formatEngagement } from "@/lib/discovery";
import type { MetricsOrigin } from "@/lib/discovery";
import { supabase } from "@/lib/supabase";
import { safeExternalUrl } from "@/lib/utils";

type Account = {
  id: string;
  platform: string;
  username: string;
  profile_url: string | null;
  followers: number | null;
  avg_views: number | null;
  engagement_rate: number | null;
  metrics_origin: MetricsOrigin | null;
  metrics_updated_at: string | null;
  ownership_status: string;
  history: { captured_at: string; followers: number | null }[];
};

type DiscoveryCreator = {
  id: string;
  display_name: string;
  bio: string | null;
  country_code: string | null;
  city: string | null;
  niches: string[];
  source_type: "discovered" | "registered";
  claim_status: "unclaimed" | "pending" | "claimed";
  is_demo: boolean;
  accounts: Account[];
};

export const Route = createFileRoute("/discover/$id")({
  ssr: false,
  loader: async ({ params }): Promise<DiscoveryCreator> => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) throw redirect({ to: "/login" });
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (profile?.role !== "brand") throw redirect({ to: "/login" });

    if (!/^[0-9a-f-]{36}$/i.test(params.id)) throw notFound();
    const { data, error } = await supabase.rpc("get_discovery_creator", {
      p_creator_id: params.id,
    });
    if (error) throw error;
    if (!data) throw notFound();
    return data as unknown as DiscoveryCreator;
  },
  component: DiscoveryCreatorDetail,
  notFoundComponent: () => <p className="p-10 text-center">Creator not found.</p>,
});

function Growth({ history, followers }: { history: Account["history"]; followers: number | null }) {
  const points = history.filter((h) => h.followers !== null);
  if (points.length < 2 || !followers) {
    return <p className="text-sm text-muted-foreground">Not enough history to show growth yet.</p>;
  }
  const first = points[0]!.followers as number;
  const last = points[points.length - 1]!.followers as number;
  const change = first > 0 ? ((last - first) / first) * 100 : null;
  const max = Math.max(...points.map((p) => p.followers as number), 1);
  return (
    <div className="grid gap-2">
      <p className="text-sm">
        Follower change over {points.length} snapshots:{" "}
        <strong>
          {change === null ? "N/A" : `${change >= 0 ? "+" : ""}${change.toFixed(1)}%`}
        </strong>
      </p>
      <div className="flex h-20 items-end gap-1" role="img" aria-label="Follower history">
        {points.map((p) => (
          <div
            key={p.captured_at}
            title={`${p.captured_at.slice(0, 10)}: ${formatCompactNumber(p.followers)}`}
            className="flex-1 rounded-t bg-primary/60"
            style={{ height: `${Math.max(((p.followers as number) / max) * 100, 4)}%` }}
          />
        ))}
      </div>
    </div>
  );
}

function DiscoveryCreatorDetail() {
  const creator = Route.useLoaderData();
  const location = [creator.city, countryNameFor(creator.country_code)].filter(Boolean).join(", ");
  return (
    <DashboardShell title={creator.display_name} items={BRAND_DASHBOARD_ITEMS}>
      <Link to="/discover" className="text-sm text-primary hover:underline">
        ← Back to discovery
      </Link>
      <Panel title={creator.display_name} action={<ProfileKindBadge {...creator} />}>
        <div className="grid gap-2 text-sm">
          {location && <p>{location}</p>}
          {creator.niches.length > 0 && <p>{creator.niches.join(", ")}</p>}
          {creator.bio && <p>{creator.bio}</p>}
          {creator.is_demo && (
            <p role="note" className="rounded-md bg-amber-50 p-2 text-amber-900">
              This is a fictional demo profile. Its metrics are not real.
            </p>
          )}
          {!creator.is_demo && creator.source_type === "discovered" && (
            <p className="text-muted-foreground">
              This creator has not joined CreatorBid. Metrics come from the listed source.
            </p>
          )}
        </div>
        <div className="mt-4">
          <ShortlistPicker creatorId={creator.id} />
        </div>
      </Panel>

      {creator.accounts.map((account) => {
        const url = safeExternalUrl(account.profile_url);
        return (
          <Panel key={account.id} title={`${account.platform} · @${account.username}`}>
            <dl className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Followers</dt>
                <dd className="text-lg font-semibold">{formatCompactNumber(account.followers)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Avg. views</dt>
                <dd className="text-lg font-semibold">{formatCompactNumber(account.avg_views)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Engagement</dt>
                <dd className="text-lg font-semibold">
                  {formatEngagement(account.engagement_rate)}
                </dd>
              </div>
            </dl>
            <div className="mt-2">
              <MetricsProvenance
                origin={account.metrics_origin}
                updatedAt={account.metrics_updated_at}
              />
            </div>
            <div className="mt-4">
              <Growth history={account.history} followers={account.followers} />
            </div>
            {url && (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-block text-sm text-primary hover:underline"
              >
                View profile
              </a>
            )}
          </Panel>
        );
      })}
    </DashboardShell>
  );
}
