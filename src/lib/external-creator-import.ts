// Phase 3 Task 2: validation, canonicalization and submission helpers for the
// external creator CSV import adapter. Client-side validation here is operator
// convenience, not authorization: the confined SECURITY DEFINER RPC and table
// constraints remain authoritative. Raw uploads are never logged or persisted.
import type { SupabaseClient } from "@supabase/supabase-js";
import { ISO_COUNTRY_CODES } from "@/lib/country-options";
import type { CsvDataRow } from "@/lib/external-creator-csv";

export const RPC_MAX_ROWS = 500;
export const RPC_MAX_PAYLOAD_BYTES = 2 * 1024 * 1024;
export const MAX_ACCOUNTS_PER_CREATOR = 20;

const ACCOUNT_STRING_KEYS = [
  "platform",
  "handle",
  "platform_account_id",
  "profile_url",
  "last_verified_on",
] as const;
const ACCOUNT_METRIC_KEYS = [
  "followers",
  "average_views",
  "average_likes",
  "average_comments",
  "engagement_rate_percent",
] as const;
const ACCOUNT_KEYS: readonly string[] = [...ACCOUNT_STRING_KEYS, ...ACCOUNT_METRIC_KEYS];
const INTEGER_METRIC_KEYS: readonly string[] = ["followers", "average_views"];

/** Query parameters stripped (not rejected) after a profile URL validates. */
const TRACKING_PARAMS = new Set(["fbclid", "gclid", "igshid", "igsh", "si", "feature", "s", "t"]);
const TRACKING_PREFIXES = ["utm_", "ref"];

export type PlatformInfo = {
  slug: string;
  displayName: string;
  hosts: Set<string>;
  canonicalHost: string;
};
export type PlatformRegistry = Map<string, PlatformInfo>;

export type ImportAccount = {
  platform: string;
  handle?: string | null;
  platform_account_id?: string | null;
  profile_url?: string | null;
  followers?: number | null;
  average_views?: number | null;
  average_likes?: number | null;
  average_comments?: number | null;
  engagement_rate_percent?: number | null;
  last_verified_on?: string | null;
};

export type ImportRow = {
  source_record_key: string;
  creator_name: string | null;
  country_code: string | null;
  city: string | null;
  niche: string | null;
  last_verified_on: string | null;
  accounts: ImportAccount[];
};

export type RowIssue = {
  /** 1-based data-row ordinal (RPC row_number). */
  ordinal: number;
  /** 1-based CSV record number, header included. */
  record: number;
  field: string;
  message: string;
};

export type ValidatedImport = { rows: ImportRow[]; issues: RowIssue[] };

export function buildPlatformRegistry(
  platforms: { slug: string; display_name: string }[],
  hosts: { platform: string; hostname: string }[],
): PlatformRegistry {
  const registry: PlatformRegistry = new Map();
  for (const { slug, display_name } of platforms) {
    registry.set(slug, { slug, displayName: display_name, hosts: new Set(), canonicalHost: "" });
  }
  for (const { platform, hostname } of hosts) {
    const info = registry.get(platform);
    if (!info) continue;
    info.hosts.add(hostname);
    // Deterministic canonical host: the shortest registered hostname (ties alphabetical).
    if (
      !info.canonicalHost ||
      hostname.length < info.canonicalHost.length ||
      (hostname.length === info.canonicalHost.length && hostname < info.canonicalHost)
    ) {
      info.canonicalHost = hostname;
    }
  }
  return registry;
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function localTodayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function validateDateCell(value: string): { date: string | null; error: string | null } {
  const trimmed = value.trim();
  if (!trimmed) return { date: null, error: null };
  if (!isValidIsoDate(trimmed)) return { date: null, error: "Expected a real YYYY-MM-DD date." };
  if (trimmed > localTodayIso())
    return { date: null, error: "Verification dates cannot be in the future." };
  return { date: trimmed, error: null };
}

/**
 * Canonicalizes a profile URL against the platform registry: HTTPS only, no
 * credentials/port, registered host (aliases collapse to the canonical host),
 * tracking parameters stripped only after validation, no other query or
 * fragment, no trailing slash. URLs are never fetched.
 */
export function canonicalizeProfileUrl(
  raw: string,
  platform: PlatformInfo,
): { url: string | null; error: string | null } {
  const input = raw.trim();
  // Inspect the original authority too: URL normalizes away explicit :443.
  const authority = /^https:\/\/([^/?#]+)/i.exec(input)?.[1];
  if (authority?.includes("@")) {
    return { url: null, error: "Profile URLs must not embed credentials." };
  }
  if (authority?.includes(":")) {
    return { url: null, error: "Profile URLs must not specify a port." };
  }
  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    return { url: null, error: "Not a valid URL." };
  }
  if (parsed.protocol !== "https:") return { url: null, error: "Profile URLs must use https." };
  if (parsed.username || parsed.password) {
    return { url: null, error: "Profile URLs must not embed credentials." };
  }
  if (parsed.port) return { url: null, error: "Profile URLs must not specify a port." };
  const host = parsed.hostname.toLowerCase();
  if (!platform.hosts.has(host)) {
    return { url: null, error: `Not a registered ${platform.displayName} host.` };
  }
  if (parsed.hash || input.includes("#")) return { url: null, error: "Profile URLs must not contain a fragment." };
  for (const key of [...parsed.searchParams.keys()]) {
    const lower = key.toLowerCase();
    if (TRACKING_PARAMS.has(lower) || TRACKING_PREFIXES.some((p) => lower.startsWith(p))) {
      parsed.searchParams.delete(key);
    }
  }
  if ([...parsed.searchParams.keys()].length > 0) {
    return { url: null, error: "Profile URLs must not contain query parameters." };
  }
  const path = parsed.pathname.replace(/\/+$/, "");
  if (!path) return { url: null, error: "Profile URLs must include a path." };
  if (!platform.canonicalHost) return { url: null, error: "Platform has no registered host." };
  const canonical = `https://${platform.canonicalHost}${path}`;
  if (canonical.length > 2048) return { url: null, error: "Profile URL is too long." };
  return { url: canonical, error: null };
}

function normalizeOptionalText(
  value: string,
  max: number,
): { text: string | null; error: string | null } {
  const trimmed = value.trim();
  if (!trimmed) return { text: null, error: null };
  if (trimmed.length > max) return { text: null, error: `Must be at most ${max} characters.` };
  return { text: trimmed, error: null };
}

type AccountContext = {
  issue: (field: string, message: string) => void;
  registry: PlatformRegistry;
  seenHandles: Map<string, number>;
  seenAccountIds: Map<string, number>;
  seenUrls: Map<string, number>;
  record: number;
};

function validateAccount(value: unknown, index: number, ctx: AccountContext): ImportAccount | null {
  const label = `accounts[${index + 1}]`;
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    ctx.issue(label, "Each account must be a JSON object.");
    return null;
  }
  const entries = value as Record<string, unknown>;
  let failed = false;
  const fail = (field: string, message: string) => {
    ctx.issue(field, message);
    failed = true;
  };
  for (const key of Object.keys(entries)) {
    if (!ACCOUNT_KEYS.includes(key)) {
      fail(
        `${label}.${key}`,
        "Unsupported account field; unknown data is rejected, not discarded.",
      );
      continue;
    }
    const v = entries[key];
    if (v === null) continue;
    if ((ACCOUNT_METRIC_KEYS as readonly string[]).includes(key)) {
      if (typeof v !== "number" || !Number.isFinite(v) || v < 0) {
        fail(`${label}.${key}`, "Expected a finite nonnegative number or null.");
      } else if (INTEGER_METRIC_KEYS.includes(key) && !Number.isSafeInteger(v)) {
        fail(`${label}.${key}`, "Counters must be whole numbers.");
      } else if (key === "engagement_rate_percent" && v > 100) {
        fail(`${label}.${key}`, "Engagement must be a percentage between 0 and 100.");
      }
    } else if (typeof v !== "string") {
      fail(`${label}.${key}`, "Expected text or null.");
    }
  }
  if (failed) return null;

  const platformRaw =
    typeof entries["platform"] === "string" ? entries["platform"].trim().toLowerCase() : "";
  const platform = ctx.registry.get(platformRaw);
  if (!platform) {
    ctx.issue(`${label}.platform`, `Unknown platform "${String(entries["platform"] ?? "")}".`);
    return null;
  }

  const account: ImportAccount = { platform: platform.slug };

  if (typeof entries["handle"] === "string") {
    const handle = entries["handle"].trim().replace(/^@+/, "").toLowerCase();
    if (handle && !/^[a-z0-9._-]{1,100}$/.test(handle)) {
      fail(
        `${label}.handle`,
        "Handles may use letters, digits, dot, underscore and hyphen (max 100).",
      );
    } else {
      account.handle = handle || null;
    }
  } else if ("handle" in entries) {
    account.handle = null;
  }

  if (typeof entries["platform_account_id"] === "string") {
    const { text, error } = normalizeOptionalText(entries["platform_account_id"], 200);
    if (error) fail(`${label}.platform_account_id`, error);
    else account.platform_account_id = text;
  } else if ("platform_account_id" in entries) {
    account.platform_account_id = null;
  }

  if (typeof entries["profile_url"] === "string" && entries["profile_url"].trim()) {
    const { url, error } = canonicalizeProfileUrl(entries["profile_url"], platform);
    if (error) fail(`${label}.profile_url`, error);
    else account.profile_url = url;
  } else if ("profile_url" in entries) {
    account.profile_url = null;
  }

  if (typeof entries["last_verified_on"] === "string") {
    const { date, error } = validateDateCell(entries["last_verified_on"]);
    if (error) fail(`${label}.last_verified_on`, error);
    else account.last_verified_on = date;
  } else if ("last_verified_on" in entries) {
    account.last_verified_on = null;
  }

  for (const key of ACCOUNT_METRIC_KEYS) {
    if (key in entries) account[key] = entries[key] as number | null;
  }

  if (failed) return null;
  if (!account.handle && !account.platform_account_id && !account.profile_url) {
    ctx.issue(label, "Each account needs a handle, platform account ID or profile URL.");
    return null;
  }

  // In-file duplicate detection on the same keys the database enforces.
  const dupe = (map: Map<string, number>, key: string, field: string) => {
    const prior = map.get(key);
    if (prior !== undefined) {
      ctx.issue(`${label}.${field}`, `Duplicates CSV record ${prior} in this file.`);
      failed = true;
    } else {
      map.set(key, ctx.record);
    }
  };
  if (account.handle) dupe(ctx.seenHandles, `${platform.slug}\n${account.handle}`, "handle");
  if (account.platform_account_id)
    dupe(
      ctx.seenAccountIds,
      `${platform.slug}\n${account.platform_account_id}`,
      "platform_account_id",
    );
  if (account.profile_url)
    dupe(ctx.seenUrls, `${platform.slug}\n${account.profile_url}`, "profile_url");
  return failed ? null : account;
}

/**
 * Validates and canonicalizes parsed CSV rows against the authorized contract.
 * Returns the canonical RPC payload rows plus every issue found; submission is
 * allowed only when `issues` is empty.
 */
export function validateImportRows(
  csvRows: CsvDataRow[],
  registry: PlatformRegistry,
): ValidatedImport {
  const issues: RowIssue[] = [];
  const rows: ImportRow[] = [];
  const seenKeys = new Map<string, number>();
  const seenHandles = new Map<string, number>();
  const seenAccountIds = new Map<string, number>();
  const seenUrls = new Map<string, number>();

  for (const csvRow of csvRows) {
    const issue = (field: string, message: string) =>
      issues.push({ ordinal: csvRow.ordinal, record: csvRow.record, field, message });

    const key = csvRow.cells.source_record_key.trim();
    if (!key) issue("source_record_key", "Required.");
    else if (key.length > 200) issue("source_record_key", "Must be at most 200 characters.");
    else {
      const prior = seenKeys.get(key);
      if (prior !== undefined)
        issue("source_record_key", `Duplicates CSV record ${prior} in this file.`);
      else seenKeys.set(key, csvRow.record);
    }

    const name = normalizeOptionalText(csvRow.cells.creator_name, 200);
    if (name.error) issue("creator_name", name.error);
    const city = normalizeOptionalText(csvRow.cells.city, 100);
    if (city.error) issue("city", city.error);
    const niche = normalizeOptionalText(csvRow.cells.niche, 100);
    if (niche.error) issue("niche", niche.error);

    let country: string | null = null;
    const countryRaw = csvRow.cells.country_code.trim().toUpperCase();
    if (countryRaw) {
      if (!ISO_COUNTRY_CODES.has(countryRaw)) {
        issue("country_code", `"${countryRaw}" is not an ISO 3166-1 alpha-2 country code.`);
      } else {
        country = countryRaw;
      }
    }

    const verified = validateDateCell(csvRow.cells.last_verified_on);
    if (verified.error) issue("last_verified_on", verified.error);

    const accounts: ImportAccount[] = [];
    const accountsRaw = csvRow.cells.accounts.trim();
    if (!accountsRaw) {
      issue("accounts", "Required: a JSON array with 1 to 20 accounts.");
    } else {
      let parsed: unknown;
      try {
        parsed = JSON.parse(accountsRaw);
      } catch {
        parsed = undefined;
        issue("accounts", "Not valid JSON.");
      }
      if (parsed !== undefined) {
        if (!Array.isArray(parsed)) {
          issue("accounts", "Expected a JSON array of accounts.");
        } else if (parsed.length < 1 || parsed.length > MAX_ACCOUNTS_PER_CREATOR) {
          issue("accounts", `Expected 1 to ${MAX_ACCOUNTS_PER_CREATOR} accounts.`);
        } else {
          const ctx: AccountContext = {
            issue,
            registry,
            seenHandles,
            seenAccountIds,
            seenUrls,
            record: csvRow.record,
          };
          parsed.forEach((value, index) => {
            const account = validateAccount(value, index, ctx);
            if (account) accounts.push(account);
          });
        }
      }
    }

    rows.push({
      source_record_key: key,
      creator_name: name.text,
      country_code: country,
      city: city.text,
      niche: niche.text,
      last_verified_on: verified.date,
      accounts,
    });
  }
  return { rows, issues };
}

/** Returns an error message when the payload breaks the RPC's hard limits, else null. */
export function payloadLimitError(rows: ImportRow[]): string | null {
  if (rows.length < 1) return "Nothing to import.";
  if (rows.length > RPC_MAX_ROWS)
    return `Imports are limited to ${RPC_MAX_ROWS} creator rows per batch.`;
  const bytes = new TextEncoder().encode(JSON.stringify(rows)).length;
  if (bytes > RPC_MAX_PAYLOAD_BYTES) return "The import payload exceeds 2 MiB of JSON.";
  return null;
}

type DbError = { code?: string; message?: string } | null;

/** True when the Phase 3 migration has not been applied to this Supabase project. */
export function isIngestionMissing(error: DbError): boolean {
  return ["42P01", "PGRST205", "PGRST202", "42883"].includes(error?.code ?? "");
}

export function describeIngestionError(error: DbError, fallback: string): string {
  if (isIngestionMissing(error))
    return "External creator ingestion is not enabled in this environment yet. The database migration has not been applied.";
  if (error?.code === "42501")
    return "Your account is not provisioned as an ingestion administrator.";
  if (error?.code === "22023")
    return "The import was rejected by the database's structural checks.";
  return fallback;
}

export type ImportSource = {
  id: string;
  name: string;
  processing_basis: string;
  public_reference_url: string | null;
};

export async function fetchIngestionAdmin(
  client: SupabaseClient,
): Promise<{ isAdmin: boolean; error: DbError }> {
  const { data, error } = await client.rpc("external_creator_is_admin");
  return { isAdmin: data === true, error: error as DbError };
}

export async function fetchEnabledSources(
  client: SupabaseClient,
): Promise<{ sources: ImportSource[]; error: DbError }> {
  const { data, error } = await client
    .from("external_creator_sources")
    .select("id,name,processing_basis,public_reference_url")
    .eq("enabled", true)
    .order("name");
  return { sources: (data ?? []) as ImportSource[], error: error as DbError };
}

export async function fetchPlatformRegistry(
  client: SupabaseClient,
): Promise<{ registry: PlatformRegistry | null; error: DbError }> {
  const platforms = await client.from("external_creator_platforms").select("slug,display_name");
  if (platforms.error) return { registry: null, error: platforms.error as DbError };
  const hosts = await client.from("external_creator_platform_hosts").select("platform,hostname");
  if (hosts.error) return { registry: null, error: hosts.error as DbError };
  return {
    registry: buildPlatformRegistry(platforms.data ?? [], hosts.data ?? []),
    error: null,
  };
}

/** Submits via the authenticated session; the RPC re-verifies admin membership server-side. */
export async function submitImportBatch(
  client: SupabaseClient,
  sourceId: string,
  rows: ImportRow[],
): Promise<{ batchId: string | null; error: DbError }> {
  const { data, error } = await client.rpc("import_external_creators", {
    p_source_id: sourceId,
    p_rows: rows,
  });
  return { batchId: (data as string | null) ?? null, error: error as DbError };
}

export type ImportRowResult = {
  row_number: number;
  outcome: "inserted" | "duplicate" | "invalid";
  error_code: string | null;
  error_field: string | null;
};

/** A batch ID alone is never an all-rows-succeeded result; always read the per-row outcomes. */
export async function fetchBatchResults(
  client: SupabaseClient,
  batchId: string,
): Promise<{ results: ImportRowResult[]; error: DbError }> {
  const { data, error } = await client
    .from("external_creator_import_rows")
    .select("row_number,outcome,error_code,error_field")
    .eq("batch_id", batchId)
    .order("row_number");
  return { results: (data ?? []) as ImportRowResult[], error: error as DbError };
}
