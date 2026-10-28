import type { SupabaseClient } from "@supabase/supabase-js";

export const SHORTLIST_NAME_MAX = 60;

export type Shortlist = { id: string; name: string };
export type ShortlistMember = { shortlist_id: string; creator_id: string };
export type SavedCreatorSummary = {
  id: string;
  display_name: string | null;
  niche: string | null;
  other_niche: string | null;
  followers: number | null;
  engagement_rate: number | null;
  asking_rate_usd: number | null;
  avatar_path: string | null;
  location_city: string | null;
  location_country: string | null;
  location_legacy: string | null;
};

type DbError = { code?: string; message?: string } | null;

export function normalizeShortlistName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/** Returns an error message, or null when the name is acceptable. */
export function validateShortlistName(value: string): string | null {
  const name = normalizeShortlistName(value);
  if (!name) return "Enter a shortlist name.";
  if (name.length > SHORTLIST_NAME_MAX)
    return `Shortlist names can be at most ${SHORTLIST_NAME_MAX} characters.`;
  return null;
}

export function isUniqueViolation(error: DbError): boolean {
  return error?.code === "23505";
}

/** True when the Phase 2 migration has not been applied to this Supabase project. */
export function isFeatureMissing(error: DbError): boolean {
  return ["42P01", "PGRST205", "PGRST202", "42883"].includes(error?.code ?? "");
}

export function describeSavedCreatorsError(error: DbError, fallback: string): string {
  if (isFeatureMissing(error))
    return "Saved creators are not enabled in this environment yet. The database migration has not been applied.";
  if (isUniqueViolation(error)) return "You already have a shortlist with that name.";
  return fallback;
}

export function groupShortlistMembers(members: ShortlistMember[]): Map<string, string[]> {
  const grouped = new Map<string, string[]>();
  for (const { shortlist_id, creator_id } of members) {
    const ids = grouped.get(shortlist_id) ?? [];
    if (!ids.includes(creator_id)) ids.push(creator_id);
    grouped.set(shortlist_id, ids);
  }
  return grouped;
}

export type SavedCreatorsData = {
  savedIds: string[];
  shortlists: Shortlist[];
  members: ShortlistMember[];
};

export async function loadSavedCreatorsData(client: SupabaseClient): Promise<{
  data: SavedCreatorsData | null;
  error: DbError;
}> {
  const [saved, lists, members] = await Promise.all([
    client.from("saved_creators").select("creator_id").order("created_at", { ascending: false }),
    client.from("creator_shortlists").select("id, name").order("created_at", { ascending: true }),
    client.from("shortlist_creators").select("shortlist_id, creator_id"),
  ]);
  const error = saved.error ?? lists.error ?? members.error;
  if (error) return { data: null, error };
  return {
    data: {
      savedIds: (saved.data ?? []).map((row: { creator_id: string }) => row.creator_id),
      shortlists: (lists.data ?? []) as Shortlist[],
      members: (members.data ?? []) as ShortlistMember[],
    },
    error: null,
  };
}

export async function saveCreator(client: SupabaseClient, brandId: string, creatorId: string) {
  // Duplicates are ignored so saving twice is harmless.
  return client
    .from("saved_creators")
    .upsert(
      { brand_id: brandId, creator_id: creatorId },
      { onConflict: "brand_id,creator_id", ignoreDuplicates: true },
    );
}

export async function unsaveCreator(client: SupabaseClient, brandId: string, creatorId: string) {
  return client.from("saved_creators").delete().eq("brand_id", brandId).eq("creator_id", creatorId);
}

export async function createShortlist(client: SupabaseClient, brandId: string, name: string) {
  return client
    .from("creator_shortlists")
    .insert({ brand_id: brandId, name: normalizeShortlistName(name) })
    .select("id, name")
    .single();
}

export async function renameShortlist(client: SupabaseClient, id: string, name: string) {
  return client
    .from("creator_shortlists")
    .update({ name: normalizeShortlistName(name), updated_at: new Date().toISOString() })
    .eq("id", id);
}

export async function deleteShortlist(client: SupabaseClient, id: string) {
  return client.from("creator_shortlists").delete().eq("id", id);
}

export async function addToShortlist(
  client: SupabaseClient,
  brandId: string,
  shortlistId: string,
  creatorId: string,
) {
  return client
    .from("shortlist_creators")
    .upsert(
      { shortlist_id: shortlistId, brand_id: brandId, creator_id: creatorId },
      { onConflict: "shortlist_id,creator_id", ignoreDuplicates: true },
    );
}

export async function removeFromShortlist(
  client: SupabaseClient,
  shortlistId: string,
  creatorId: string,
) {
  return client
    .from("shortlist_creators")
    .delete()
    .eq("shortlist_id", shortlistId)
    .eq("creator_id", creatorId);
}

export async function loadCreatorSummaries(client: SupabaseClient) {
  const { data, error } = await client.rpc("list_my_saved_creators");
  return { data: (data ?? []) as unknown as SavedCreatorSummary[], error: error as DbError };
}
