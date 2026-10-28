import { normalizeCountry } from "./country-options";
import { getNicheFilterValues, NICHES, PLATFORMS } from "./types";

export const CREATOR_DISCOVERY_PAGE_SIZE = 24;
export const CREATOR_DISCOVERY_MAX_PAGE = 40;

/** Approved public columns returned by the secure database functions; never private fields. */
export const CREATOR_DISCOVERY_COLUMNS =
  "id, display_name, bio, tiktok, instagram, youtube, niche, other_niche, followers, avg_views, engagement_rate, asking_rate_usd, avatar_path, location_city, location_country, location_legacy";

/** Platforms stored as columns on creator_profiles today. */
export const CREATOR_DISCOVERY_PLATFORMS = ["Instagram", "TikTok", "YouTube"] as const;
const PLATFORM_COLUMNS = { Instagram: "instagram", TikTok: "tiktok", YouTube: "youtube" } as const;

export type CreatorDiscoverySearch = {
  q?: string;
  country?: string;
  city?: string;
  niche?: string;
  platform?: string;
  minFollowers?: number;
  maxFollowers?: number;
  minEngagement?: number;
  maxEngagement?: number;
  minRate?: number;
  maxRate?: number;
  page?: number;
};

export type CreatorDiscoveryRow = {
  total_count?: number | string;
  id: string;
  display_name: string | null;
  bio: string | null;
  tiktok: string | null;
  instagram: string | null;
  youtube: string | null;
  niche: string | null;
  other_niche: string | null;
  followers: number | null;
  avg_views: number | null;
  engagement_rate: number | null;
  asking_rate_usd: number | null;
  avatar_path: string | null;
  location_city: string | null;
  location_country: string | null;
  location_legacy: string | null;
};

function text(value: unknown, max = 100): string | undefined {
  if (typeof value !== "string") return undefined;
  return value.trim().slice(0, max) || undefined;
}

function num(value: unknown, max: number): number | undefined {
  if (value === "" || value === null || value === undefined) return undefined;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  return Math.min(parsed, max);
}

/** Sanitises untrusted URL search params. */
export function parseCreatorDiscoverySearch(
  search: Record<string, unknown>,
): CreatorDiscoverySearch {
  const result: CreatorDiscoverySearch = {};
  const q = text(search["q"]);
  if (q) result.q = q;
  const country = text(search["country"]);
  const normalized = country ? normalizeCountry(country) : null;
  if (normalized) result.country = normalized;
  const city = text(search["city"]);
  if (city) result.city = city;
  const niche = text(search["niche"]);
  if (niche && (NICHES as readonly string[]).includes(niche)) result.niche = niche;
  const platform = text(search["platform"]);
  if (
    platform &&
    (PLATFORMS as readonly string[]).includes(platform) &&
    (CREATOR_DISCOVERY_PLATFORMS as readonly string[]).includes(platform)
  )
    result.platform = platform;
  const minFollowers = num(search["minFollowers"], 1e10);
  if (minFollowers !== undefined) result.minFollowers = Math.floor(minFollowers);
  const maxFollowers = num(search["maxFollowers"], 1e10);
  if (maxFollowers !== undefined) result.maxFollowers = Math.floor(maxFollowers);
  const minEngagement = num(search["minEngagement"], 100);
  if (minEngagement !== undefined) result.minEngagement = minEngagement;
  const maxEngagement = num(search["maxEngagement"], 100);
  if (maxEngagement !== undefined) result.maxEngagement = maxEngagement;
  const minRate = num(search["minRate"], 1e7);
  if (minRate !== undefined) result.minRate = minRate;
  const maxRate = num(search["maxRate"], 1e7);
  if (maxRate !== undefined) result.maxRate = maxRate;
  const page = num(search["page"], CREATOR_DISCOVERY_MAX_PAGE);
  if (page !== undefined && Math.floor(page) > 1) result.page = Math.floor(page);
  return result;
}

/** Arguments for the server-side `search_creator_directory` function. */
export function getCreatorDirectoryArgs(search: CreatorDiscoverySearch) {
  const { from } = getCreatorDiscoveryRange(search.page);
  return {
    p_q: search.q ?? null,
    p_country: search.country ?? null,
    p_city: search.city ?? null,
    p_niche_patterns: search.niche ? getNicheFilterValues(search.niche) : null,
    p_platform: search.platform ?? null,
    p_min_followers: search.minFollowers ?? null,
    p_max_followers: search.maxFollowers ?? null,
    p_min_engagement: search.minEngagement ?? null,
    p_max_engagement: search.maxEngagement ?? null,
    p_min_rate: search.minRate ?? null,
    p_max_rate: search.maxRate ?? null,
    p_limit: CREATOR_DISCOVERY_PAGE_SIZE,
    p_offset: from,
  };
}

export function getCreatorDiscoveryRange(page = 1): { from: number; to: number } {
  const safePage = Math.min(Math.max(Math.floor(page), 1), CREATOR_DISCOVERY_MAX_PAGE);
  const from = (safePage - 1) * CREATOR_DISCOVERY_PAGE_SIZE;
  return { from, to: from + CREATOR_DISCOVERY_PAGE_SIZE - 1 };
}

export function getCreatorDiscoveryTotalPages(total: number): number {
  return Math.min(
    Math.max(Math.ceil(total / CREATOR_DISCOVERY_PAGE_SIZE), 1),
    CREATOR_DISCOVERY_MAX_PAGE,
  );
}

export function formatCompactNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return "N/A";
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(
    Number(value),
  );
}

export function formatEngagement(value: number | null | undefined): string {
  return value === null || value === undefined ? "N/A" : `${Number(value).toFixed(1)}%`;
}

export function formatRate(value: number | null | undefined): string {
  return value === null || value === undefined ? "N/A" : `$${Number(value).toLocaleString("en")}`;
}

export function getCreatorPlatforms(
  row: Pick<CreatorDiscoveryRow, "instagram" | "tiktok" | "youtube">,
): string[] {
  return [
    ["Instagram", row.instagram],
    ["TikTok", row.tiktok],
    ["YouTube", row.youtube],
  ].flatMap(([label, value]) => (value && value.trim() ? [label as string] : []));
}
