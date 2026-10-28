import { COUNTRIES, normalizeCountry } from "./country-options";
import { PLATFORMS } from "./types";

export const DISCOVERY_PAGE_SIZE = 24;
export const DISCOVERY_MAX_OFFSET = 960;
export const DISCOVERY_PLATFORMS = ["Instagram", "TikTok", "YouTube"] as const;
export const STALE_AFTER_DAYS = 90;

export type MetricsOrigin = "self_reported" | "estimated" | "independently_verified";

export const METRICS_ORIGIN_LABELS: Record<MetricsOrigin, string> = {
  self_reported: "Self-reported",
  estimated: "Estimated",
  independently_verified: "Independently verified",
};

export type DiscoverySearch = {
  q?: string;
  country?: string;
  niche?: string;
  platform?: string;
  minFollowers?: number;
  maxFollowers?: number;
  minEngagement?: number;
  maxEngagement?: number;
  page?: number;
};

export type DiscoveryResult = {
  id: string;
  display_name: string;
  country_code: string | null;
  city: string | null;
  niches: string[];
  source_type: "discovered" | "registered";
  claim_status: "unclaimed" | "pending" | "claimed";
  is_demo: boolean;
  platform: string;
  username: string;
  followers: number | null;
  avg_views: number | null;
  engagement_rate: number | null;
  metrics_origin: MetricsOrigin | null;
  metrics_updated_at: string | null;
  total_count: number;
};

function text(value: unknown, max = 100): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().slice(0, max);
  return trimmed || undefined;
}

function num(value: unknown, max: number): number | undefined {
  const parsed =
    typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (value === "" || !Number.isFinite(parsed) || parsed < 0) return undefined;
  return Math.min(parsed, max);
}

/** Sanitises untrusted URL search params into a safe DiscoverySearch. */
export function parseDiscoverySearch(search: Record<string, unknown>): DiscoverySearch {
  const result: DiscoverySearch = {};
  const q = text(search["q"]);
  if (q) result.q = q;
  const country = text(search["country"]);
  const normalizedCountry = country ? normalizeCountry(country) : null;
  if (normalizedCountry) result.country = normalizedCountry;
  const niche = text(search["niche"]);
  if (niche) result.niche = niche;
  const platform = text(search["platform"]);
  if (platform && (PLATFORMS as readonly string[]).includes(platform)) result.platform = platform;
  const minFollowers = num(search["minFollowers"], 1e10);
  if (minFollowers !== undefined) result.minFollowers = Math.floor(minFollowers);
  const maxFollowers = num(search["maxFollowers"], 1e10);
  if (maxFollowers !== undefined) result.maxFollowers = Math.floor(maxFollowers);
  const minEngagement = num(search["minEngagement"], 100);
  if (minEngagement !== undefined) result.minEngagement = minEngagement;
  const maxEngagement = num(search["maxEngagement"], 100);
  if (maxEngagement !== undefined) result.maxEngagement = maxEngagement;
  const page = num(search["page"], 1000);
  if (page !== undefined && Math.floor(page) > 1) result.page = Math.floor(page);
  return result;
}

function countryCodeFromName(name: string): string | undefined {
  const display = new Intl.DisplayNames(["en"], { type: "region" });
  for (let a = 65; a <= 90; a++) {
    for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      if (display.of(code) === name) return code;
    }
  }
  return undefined;
}

const countryCodeByName = new Map<string, string>(
  COUNTRIES.flatMap((name) => {
    const code = countryCodeFromName(name);
    return code ? [[name, code] as [string, string]] : [];
  }),
);

export function countryCodeFor(name: string): string | undefined {
  return countryCodeByName.get(name);
}

export function countryNameFor(code: string | null): string {
  if (!code) return "";
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

export function getDiscoveryRpcParams(search: DiscoverySearch) {
  const page = Math.max(search.page ?? 1, 1);
  return {
    p_query: search.q ?? null,
    p_country_code: search.country ? (countryCodeFor(search.country) ?? null) : null,
    p_niche: search.niche ?? null,
    p_platform: search.platform ?? null,
    p_min_followers: search.minFollowers ?? null,
    p_max_followers: search.maxFollowers ?? null,
    p_min_engagement: search.minEngagement ?? null,
    p_max_engagement: search.maxEngagement ?? null,
    p_limit: DISCOVERY_PAGE_SIZE,
    p_offset: Math.min((page - 1) * DISCOVERY_PAGE_SIZE, DISCOVERY_MAX_OFFSET),
  };
}

export function getTotalPages(total: number): number {
  const reachable = Math.min(total, DISCOVERY_MAX_OFFSET + DISCOVERY_PAGE_SIZE);
  return Math.max(Math.ceil(reachable / DISCOVERY_PAGE_SIZE), 1);
}

export function formatCompactNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return "N/A";
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(
    value,
  );
}

export function formatEngagement(value: number | null | undefined): string {
  return value === null || value === undefined ? "N/A" : `${Number(value).toFixed(1)}%`;
}

export function getFreshness(updatedAt: string | null, now = new Date()) {
  if (!updatedAt) return { label: "Update date unknown", stale: true };
  const updated = new Date(updatedAt);
  if (Number.isNaN(updated.getTime())) return { label: "Update date unknown", stale: true };
  const days = Math.floor((now.getTime() - updated.getTime()) / 86_400_000);
  return { label: `Updated ${updated.toISOString().slice(0, 10)}`, stale: days > STALE_AFTER_DAYS };
}

export function getProfileKind(creator: {
  is_demo: boolean;
  source_type: string;
  claim_status: string;
}): { label: string; tone: "demo" | "registered" | "discovered" } {
  if (creator.is_demo) return { label: "Demo data", tone: "demo" };
  if (creator.source_type === "registered" || creator.claim_status === "claimed")
    return { label: "Registered on CreatorBid", tone: "registered" };
  return { label: "Discovered profile (not on CreatorBid)", tone: "discovered" };
}

/** PostgREST/Postgres codes meaning the discovery database objects are not installed yet. */
export function isDiscoveryNotInstalled(error: { code?: string | undefined } | null): boolean {
  return ["PGRST202", "PGRST205", "42883", "42P01"].includes(error?.code ?? "");
}

export const DISCOVERY_NOT_INSTALLED_MESSAGE =
  "Creator discovery is not enabled in this environment yet. An administrator needs to apply the Creator Discovery database migration to this project's Supabase database.";
