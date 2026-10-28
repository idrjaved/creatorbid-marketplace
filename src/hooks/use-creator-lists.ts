import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import {
  addToShortlist,
  createShortlist,
  deleteShortlist,
  describeSavedCreatorsError,
  loadSavedCreatorsData,
  removeFromShortlist,
  renameShortlist,
  saveCreator,
  unsaveCreator,
  validateShortlistName,
} from "@/lib/saved-creators";
import type { SavedCreatorsData } from "@/lib/saved-creators";
import { supabase } from "@/lib/supabase";

const EMPTY: SavedCreatorsData = { savedIds: [], shortlists: [], members: [] };

/** Loads the signed-in brand's saved creators and shortlists and exposes mutations. */
export function useCreatorLists(client: SupabaseClient = supabase) {
  const [brandId, setBrandId] = useState("");
  const [data, setData] = useState<SavedCreatorsData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError || !auth.user) {
      setError("Please sign in again to use saved creators.");
      setLoading(false);
      return;
    }
    setBrandId(auth.user.id);
    const result = await loadSavedCreatorsData(client);
    if (result.error || !result.data) {
      setError(describeSavedCreatorsError(result.error, "Could not load your saved creators."));
    } else {
      setData(result.data);
    }
    setLoading(false);
  }, [client]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Runs one mutation, then refreshes the lists so the UI mirrors the database.
  async function run(key: string, task: () => Promise<{ error: unknown }>, failure: string) {
    setPending(key);
    setActionError("");
    const { error: taskError } = await task();
    if (taskError) {
      setActionError(describeSavedCreatorsError(taskError as { code?: string }, failure));
      setPending(null);
      return false;
    }
    const result = await loadSavedCreatorsData(client);
    if (result.data) setData(result.data);
    setPending(null);
    return true;
  }

  const isSaved = (creatorId: string) => data.savedIds.includes(creatorId);
  const isInShortlist = (shortlistId: string, creatorId: string) =>
    data.members.some((m) => m.shortlist_id === shortlistId && m.creator_id === creatorId);

  return {
    loading,
    error,
    actionError,
    pending,
    shortlists: data.shortlists,
    members: data.members,
    savedIds: data.savedIds,
    isSaved,
    isInShortlist,
    reload,
    toggleSave: (creatorId: string) =>
      run(
        `save:${creatorId}`,
        () =>
          isSaved(creatorId)
            ? unsaveCreator(client, brandId, creatorId)
            : saveCreator(client, brandId, creatorId),
        "Could not update saved creators. Please try again.",
      ),
    toggleShortlist: (shortlistId: string, creatorId: string) =>
      run(
        `list:${shortlistId}:${creatorId}`,
        () =>
          isInShortlist(shortlistId, creatorId)
            ? removeFromShortlist(client, shortlistId, creatorId)
            : addToShortlist(client, brandId, shortlistId, creatorId),
        "Could not update the shortlist. Please try again.",
      ),
    createList: async (name: string, creatorId?: string): Promise<string | null> => {
      const invalid = validateShortlistName(name);
      if (invalid) return invalid;
      setPending("create");
      setActionError("");
      const { data: created, error: createError } = await createShortlist(client, brandId, name);
      if (createError || !created) {
        setPending(null);
        return describeSavedCreatorsError(createError, "Could not create the shortlist.");
      }
      let addError: { code?: string } | null = null;
      if (creatorId) {
        addError = (await addToShortlist(client, brandId, created.id, creatorId)).error;
      }
      const result = await loadSavedCreatorsData(client);
      if (result.data) setData(result.data);
      setPending(null);
      return addError
        ? describeSavedCreatorsError(
            addError,
            "The shortlist was created but the creator could not be added.",
          )
        : null;
    },
    renameList: async (id: string, name: string): Promise<string | null> => {
      const invalid = validateShortlistName(name);
      if (invalid) return invalid;
      setPending(`rename:${id}`);
      const { error: renameError } = await renameShortlist(client, id, name);
      if (renameError) {
        setPending(null);
        return describeSavedCreatorsError(renameError, "Could not rename the shortlist.");
      }
      const result = await loadSavedCreatorsData(client);
      if (result.data) setData(result.data);
      setPending(null);
      return null;
    },
    deleteList: (id: string) =>
      run(`delete:${id}`, () => deleteShortlist(client, id), "Could not delete the shortlist."),
  };
}

export type CreatorLists = ReturnType<typeof useCreatorLists>;
