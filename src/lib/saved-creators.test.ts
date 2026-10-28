import { describe, expect, it, vi } from "vitest";
import {
  addToShortlist,
  describeSavedCreatorsError,
  groupShortlistMembers,
  isFeatureMissing,
  isUniqueViolation,
  loadSavedCreatorsData,
  normalizeShortlistName,
  saveCreator,
  validateShortlistName,
} from "./saved-creators";
import type { SupabaseClient } from "@supabase/supabase-js";

describe("shortlist names", () => {
  it("normalizes whitespace", () => {
    expect(normalizeShortlistName("  Summer   picks ")).toBe("Summer picks");
  });
  it("validates empty and overlong names", () => {
    expect(validateShortlistName("   ")).toMatch(/Enter/);
    expect(validateShortlistName("x".repeat(61))).toMatch(/at most 60/);
    expect(validateShortlistName("Summer")).toBeNull();
  });
});

describe("error helpers", () => {
  it("detects duplicates and missing migrations", () => {
    expect(isUniqueViolation({ code: "23505" })).toBe(true);
    expect(isFeatureMissing({ code: "42P01" })).toBe(true);
    expect(isFeatureMissing({ code: "PGRST205" })).toBe(true);
    expect(describeSavedCreatorsError({ code: "23505" }, "x")).toMatch(/already have/);
    expect(describeSavedCreatorsError({ code: "42P01" }, "x")).toMatch(/not enabled/);
    expect(describeSavedCreatorsError({ code: "other" }, "fallback")).toBe("fallback");
  });
});

describe("groupShortlistMembers", () => {
  it("groups by shortlist without duplicates", () => {
    const grouped = groupShortlistMembers([
      { shortlist_id: "a", creator_id: "1" },
      { shortlist_id: "a", creator_id: "1" },
      { shortlist_id: "a", creator_id: "2" },
      { shortlist_id: "b", creator_id: "1" },
    ]);
    expect(grouped.get("a")).toEqual(["1", "2"]);
    expect(grouped.get("b")).toEqual(["1"]);
  });
});

describe("data access", () => {
  it("saves and shortlists with duplicate-ignoring upserts", async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    const client = { from: vi.fn(() => ({ upsert })) } as unknown as SupabaseClient;
    await saveCreator(client, "brand", "creator");
    expect(upsert).toHaveBeenLastCalledWith(
      { brand_id: "brand", creator_id: "creator" },
      { onConflict: "brand_id,creator_id", ignoreDuplicates: true },
    );
    await addToShortlist(client, "brand", "list", "creator");
    expect(upsert).toHaveBeenLastCalledWith(
      { shortlist_id: "list", brand_id: "brand", creator_id: "creator" },
      { onConflict: "shortlist_id,creator_id", ignoreDuplicates: true },
    );
  });

  it("loads saved data and surfaces the first error", async () => {
    const result = (data: unknown, error: unknown = null) => ({
      select: () => {
        const value = Promise.resolve({ data, error });
        return Object.assign(value, { order: () => value });
      },
    });
    const ok = {
      from: (table: string) =>
        table === "saved_creators"
          ? result([{ creator_id: "c1" }])
          : table === "creator_shortlists"
            ? result([{ id: "l1", name: "A" }])
            : result([{ shortlist_id: "l1", creator_id: "c1" }]),
    } as unknown as SupabaseClient;
    expect((await loadSavedCreatorsData(ok)).data).toEqual({
      savedIds: ["c1"],
      shortlists: [{ id: "l1", name: "A" }],
      members: [{ shortlist_id: "l1", creator_id: "c1" }],
    });

    const failing = { from: () => result(null, { code: "42P01" }) } as unknown as SupabaseClient;
    const failed = await loadSavedCreatorsData(failing);
    expect(failed.data).toBeNull();
    expect(failed.error?.code).toBe("42P01");
  });
});
