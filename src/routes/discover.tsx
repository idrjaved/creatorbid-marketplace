import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  BRAND_DASHBOARD_ITEMS,
  DashboardShell,
  Panel,
} from "@/components/dashboard/DashboardShell";
import { MetricsProvenance, ProfileKindBadge } from "@/components/discovery/ProfileBadges";
import { ShortlistPicker } from "@/components/discovery/ShortlistPicker";
import { COUNTRIES } from "@/lib/country-options";
import {
  DISCOVERY_NOT_INSTALLED_MESSAGE,
  DISCOVERY_PLATFORMS,
  countryNameFor,
  formatCompactNumber,
  formatEngagement,
  getDiscoveryRpcParams,
  getTotalPages,
  isDiscoveryNotInstalled,
  parseDiscoverySearch,
} from "@/lib/discovery";
import type { DiscoveryResult } from "@/lib/discovery";
import { supabase } from "@/lib/supabase";
import { NICHES } from "@/lib/types";

export const Route = createFileRoute("/discover")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => parseDiscoverySearch(search),
  loader: async () => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) throw redirect({ to: "/login" });
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (profile?.role !== "brand") throw redirect({ to: "/login" });
  },
  component: DiscoverCreators,
});

function DiscoverCreators() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/discover" });
  const [results, setResults] = useState<DiscoveryResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openSave, setOpenSave] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void supabase
      .rpc("search_discovery_creators", getDiscoveryRpcParams(search))
      .then(({ data, error: rpcError }) => {
        if (!active) return;
        if (rpcError) {
          setError(
            isDiscoveryNotInstalled(rpcError)
              ? DISCOVERY_NOT_INSTALLED_MESSAGE
              : "Could not load creators. Please try again.",
          );
          setResults([]);
        } else {
          setResults((data ?? []) as DiscoveryResult[]);
        }
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [search]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "");
    void navigate({
      search: parseDiscoverySearch({
        q: value("q"),
        country: value("country"),
        niche: value("niche"),
        platform: value("platform"),
        minFollowers: value("minFollowers"),
        maxFollowers: value("maxFollowers"),
        minEngagement: value("minEngagement"),
        maxEngagement: value("maxEngagement"),
      }),
    });
  }

  const total = results[0]?.total_count ?? 0;
  const page = search.page ?? 1;
  const totalPages = getTotalPages(total);
  const field = "w-full rounded-md border bg-background px-3 py-2 text-sm";

  return (
    <DashboardShell title="Discover Creators" items={BRAND_DASHBOARD_ITEMS}>
      <p className="text-sm text-muted-foreground">
        Search creators worldwide. Each profile shows where its metrics come from and when they were
        last updated. Profiles labelled &quot;Demo data&quot; are fictional.
      </p>

      <Panel title="Filters">
        <form
          key={JSON.stringify(search)}
          onSubmit={applyFilters}
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <input
            name="q"
            defaultValue={search.q}
            maxLength={100}
            placeholder="Name, username or keyword"
            aria-label="Keyword"
            className={`${field} lg:col-span-2`}
          />
          <select
            name="platform"
            defaultValue={search.platform ?? ""}
            aria-label="Platform"
            className={field}
          >
            <option value="">Any platform</option>
            {DISCOVERY_PLATFORMS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <select
            name="country"
            defaultValue={search.country ?? ""}
            aria-label="Country"
            className={field}
          >
            <option value="">Any country</option>
            {COUNTRIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            name="niche"
            defaultValue={search.niche ?? ""}
            aria-label="Niche"
            className={field}
          >
            <option value="">Any niche</option>
            {NICHES.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <input
            name="minFollowers"
            type="number"
            min={0}
            defaultValue={search.minFollowers}
            placeholder="Min followers"
            aria-label="Minimum followers"
            className={field}
          />
          <input
            name="maxFollowers"
            type="number"
            min={0}
            defaultValue={search.maxFollowers}
            placeholder="Max followers"
            aria-label="Maximum followers"
            className={field}
          />
          <input
            name="minEngagement"
            type="number"
            min={0}
            max={100}
            step="0.1"
            defaultValue={search.minEngagement}
            placeholder="Min engagement %"
            aria-label="Minimum engagement rate"
            className={field}
          />
          <input
            name="maxEngagement"
            type="number"
            min={0}
            max={100}
            step="0.1"
            defaultValue={search.maxEngagement}
            placeholder="Max engagement %"
            aria-label="Maximum engagement rate"
            className={field}
          />
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <button type="submit" className="btn btn-primary py-2">
              Search
            </button>
            <button
              type="button"
              className="btn btn-outline py-2"
              onClick={() => void navigate({ search: {} })}
            >
              Clear filters
            </button>
          </div>
        </form>
      </Panel>

      <Panel title={loading ? "Searching..." : `${total.toLocaleString()} creators`}>
        {error ? (
          <p role="alert">{error}</p>
        ) : loading ? (
          <p>Loading creators...</p>
        ) : results.length === 0 ? (
          <p>No creators match these filters yet. Try widening your search.</p>
        ) : (
          <ul className="grid gap-4">
            {results.map((creator) => (
              <li key={creator.id} className="rounded-xl border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="grid gap-1">
                    <Link
                      to="/discover/$id"
                      params={{ id: creator.id }}
                      className="text-lg font-semibold hover:underline"
                    >
                      {creator.display_name}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      {creator.platform} · @{creator.username}
                      {creator.country_code
                        ? ` · ${[creator.city, countryNameFor(creator.country_code)].filter(Boolean).join(", ")}`
                        : ""}
                    </p>
                    <p className="text-sm text-muted-foreground">{creator.niches.join(", ")}</p>
                  </div>
                  <ProfileKindBadge {...creator} />
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Followers</dt>
                    <dd className="font-semibold">{formatCompactNumber(creator.followers)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Avg. views</dt>
                    <dd className="font-semibold">{formatCompactNumber(creator.avg_views)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Engagement</dt>
                    <dd className="font-semibold">{formatEngagement(creator.engagement_rate)}</dd>
                  </div>
                </dl>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <MetricsProvenance
                    origin={creator.metrics_origin}
                    updatedAt={creator.metrics_updated_at}
                  />
                  <button
                    type="button"
                    className="btn btn-outline py-1.5 text-sm"
                    onClick={() => setOpenSave(openSave === creator.id ? null : creator.id)}
                  >
                    Save to shortlist
                  </button>
                </div>
                {openSave === creator.id && (
                  <div className="mt-3">
                    <ShortlistPicker creatorId={creator.id} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {totalPages > 1 && (
          <nav aria-label="Pagination" className="mt-4 flex items-center justify-between">
            <button
              type="button"
              className="btn btn-outline py-1.5"
              disabled={page <= 1}
              onClick={() => void navigate({ search: (prev) => ({ ...prev, page: page - 1 }) })}
            >
              Previous
            </button>
            <span className="text-sm">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="btn btn-outline py-1.5"
              disabled={page >= totalPages}
              onClick={() => void navigate({ search: (prev) => ({ ...prev, page: page + 1 }) })}
            >
              Next
            </button>
          </nav>
        )}
      </Panel>
    </DashboardShell>
  );
}
