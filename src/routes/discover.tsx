import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  BRAND_DASHBOARD_ITEMS,
  DashboardShell,
  Panel,
} from "@/components/dashboard/DashboardShell";
import { COUNTRIES, formatCreatorLocation, parseLegacyLocation } from "@/lib/country-options";
import { CREATOR_AVATAR_BUCKET } from "@/lib/creator-profile";
import {
  CREATOR_DISCOVERY_COLUMNS,
  CREATOR_DISCOVERY_PLATFORMS,
  formatCompactNumber,
  formatEngagement,
  formatRate,
  getCreatorDiscoveryFilters,
  getCreatorDiscoveryRange,
  getCreatorDiscoveryTotalPages,
  getCreatorPlatforms,
  parseCreatorDiscoverySearch,
} from "@/lib/creator-discovery";
import type { CreatorDiscoveryRow, CreatorDiscoverySearch } from "@/lib/creator-discovery";
import { supabase } from "@/lib/supabase";
import { NICHES, normalizeNiche } from "@/lib/types";

export const Route = createFileRoute("/discover")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => parseCreatorDiscoverySearch(search),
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

async function searchCreators(search: CreatorDiscoverySearch) {
  let query = supabase
    .from("creator_profiles")
    .select(CREATOR_DISCOVERY_COLUMNS, { count: "exact" });
  for (const op of getCreatorDiscoveryFilters(search)) {
    if (op.type === "gte") query = query.gte(op.column, op.value);
    else if (op.type === "lte") query = query.lte(op.column, op.value);
    else if (op.type === "eq") query = query.eq(op.column, op.value);
    else if (op.type === "ilike") query = query.ilike(op.column, op.value);
    else if (op.type === "notEmpty") query = query.not(op.column, "is", null).neq(op.column, "");
    else if (op.type === "or") query = query.or(op.expression);
  }
  const { from, to } = getCreatorDiscoveryRange(search.page);
  return query
    .order("followers", { ascending: false, nullsFirst: false })
    .order("id")
    .range(from, to);
}

function creatorLocation(creator: CreatorDiscoveryRow): string {
  const legacy = parseLegacyLocation(creator.location_legacy ?? "");
  return formatCreatorLocation(
    creator.location_city ?? legacy.city,
    creator.location_country ?? legacy.country,
  );
}

function creatorCategories(creator: CreatorDiscoveryRow): string[] {
  const categories = (creator.niche ?? "")
    .split(",")
    .map((value) => normalizeNiche(value.trim()))
    .filter(Boolean);
  if (creator.other_niche) categories.push(creator.other_niche);
  return [...new Set(categories)];
}

function DiscoverCreators() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/discover" });
  const [creators, setCreators] = useState<CreatorDiscoveryRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void searchCreators(search).then(({ data, count, error: queryError }) => {
      if (!active) return;
      if (queryError) {
        setError("Could not load creators. Please try again.");
        setCreators([]);
        setTotal(0);
      } else {
        setCreators((data ?? []) as unknown as CreatorDiscoveryRow[]);
        setTotal(count ?? 0);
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
    const raw: Record<string, unknown> = {};
    for (const name of [
      "q",
      "country",
      "city",
      "niche",
      "platform",
      "minFollowers",
      "maxFollowers",
      "minEngagement",
      "maxEngagement",
      "minRate",
      "maxRate",
    ])
      raw[name] = String(form.get(name) ?? "");
    void navigate({ search: parseCreatorDiscoverySearch(raw) });
  }

  const page = search.page ?? 1;
  const totalPages = getCreatorDiscoveryTotalPages(total);
  const field = "w-full rounded-md border bg-background px-3 py-2 text-sm";
  const numberField = (name: string, label: string, value: number | undefined, max?: number) => (
    <input
      name={name}
      type="number"
      min={0}
      {...(max ? { max, step: "0.1" } : {})}
      defaultValue={value}
      placeholder={label}
      aria-label={label}
      className={field}
    />
  );

  return (
    <DashboardShell title="Discover Creators" items={BRAND_DASHBOARD_ITEMS}>
      <p className="text-sm text-muted-foreground">
        Browse registered CreatorBid creators. Followers, views, engagement and rates are
        self-reported by each creator and have not been independently verified.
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
            {CREATOR_DISCOVERY_PLATFORMS.map((p) => (
              <option key={p}>{p}</option>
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
          <input
            name="city"
            defaultValue={search.city}
            maxLength={100}
            placeholder="City"
            aria-label="City"
            className={field}
          />
          {numberField("minFollowers", "Min followers", search.minFollowers)}
          {numberField("maxFollowers", "Max followers", search.maxFollowers)}
          {numberField("minEngagement", "Min engagement %", search.minEngagement, 100)}
          {numberField("maxEngagement", "Max engagement %", search.maxEngagement, 100)}
          {numberField("minRate", "Min rate (USD)", search.minRate)}
          {numberField("maxRate", "Max rate (USD)", search.maxRate)}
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
        ) : creators.length === 0 ? (
          <p>No creators match these filters yet. Try widening your search.</p>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {creators.map((creator) => {
              const avatarUrl = creator.avatar_path
                ? supabase.storage.from(CREATOR_AVATAR_BUCKET).getPublicUrl(creator.avatar_path)
                    .data.publicUrl
                : null;
              const name = creator.display_name?.trim() || "Creator";
              const location = creatorLocation(creator);
              const categories = creatorCategories(creator);
              return (
                <li key={creator.id} className="flex flex-col gap-3 rounded-xl border p-4">
                  <div className="flex items-center gap-3">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt="" className="size-12 rounded-xl object-cover" />
                    ) : (
                      <div className="flex size-12 items-center justify-center rounded-xl bg-accent text-lg font-semibold text-accent-foreground">
                        {name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <Link
                        to="/creators/$id"
                        params={{ id: creator.id }}
                        className="block truncate font-semibold hover:underline"
                      >
                        {name}
                      </Link>
                      <p className="truncate text-sm text-muted-foreground">
                        {location || "Location not added"}
                      </p>
                    </div>
                  </div>
                  {categories.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {categories.slice(0, 3).map((category) => (
                        <span
                          key={category}
                          className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground"
                        >
                          {category}
                        </span>
                      ))}
                    </div>
                  )}
                  <dl className="grid grid-cols-2 gap-2 text-sm">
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
                    <div>
                      <dt className="text-muted-foreground">Rate per post</dt>
                      <dd className="font-semibold">{formatRate(creator.asking_rate_usd)}</dd>
                    </div>
                  </dl>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>{getCreatorPlatforms(creator).join(" · ") || "No platforms listed"}</span>
                    <span>Self-reported</span>
                  </div>
                </li>
              );
            })}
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
