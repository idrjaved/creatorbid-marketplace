import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Panel } from "@/components/dashboard/DashboardShell";
import { useCreatorLists } from "@/hooks/use-creator-lists";
import { formatCreatorLocation, parseLegacyLocation } from "@/lib/country-options";
import { formatCompactNumber, formatEngagement, formatRate } from "@/lib/creator-discovery";
import {
  describeSavedCreatorsError,
  groupShortlistMembers,
  loadCreatorSummaries,
} from "@/lib/saved-creators";
import type { SavedCreatorSummary } from "@/lib/saved-creators";
import { supabase } from "@/lib/supabase";

function CreatorRow({
  creator,
  actionLabel,
  onAction,
  busy,
}: {
  creator: SavedCreatorSummary;
  actionLabel: string;
  onAction: () => void;
  busy: boolean;
}) {
  const legacy = parseLegacyLocation(creator.location_legacy ?? "");
  const location = formatCreatorLocation(
    creator.location_city ?? legacy.city,
    creator.location_country ?? legacy.country,
  );
  const name = creator.display_name?.trim() || "Creator";
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <Link
          to="/creators/$id"
          params={{ id: creator.id }}
          className="block truncate font-semibold hover:underline"
        >
          {name}
        </Link>
        <p className="text-xs text-muted-foreground">
          {location || "Location not added"} · {formatCompactNumber(creator.followers)} followers ·{" "}
          {formatEngagement(creator.engagement_rate)} engagement ·{" "}
          {formatRate(creator.asking_rate_usd)}
        </p>
      </div>
      <button
        type="button"
        className="btn btn-outline py-1.5"
        disabled={busy}
        aria-label={`${actionLabel} ${name}`}
        onClick={onAction}
      >
        {actionLabel}
      </button>
    </li>
  );
}

function ShortlistCard({
  name,
  creators,
  lists,
  id,
  onRemove,
}: {
  name: string;
  creators: SavedCreatorSummary[];
  lists: ReturnType<typeof useCreatorLists>;
  id: string;
  onRemove: (creatorId: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [message, setMessage] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function onRename(event: FormEvent) {
    event.preventDefault();
    const result = await lists.renameList(id, draft);
    setMessage(result ?? "");
    if (!result) setEditing(false);
  }

  return (
    <li className="rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {editing ? (
          <form onSubmit={onRename} className="flex min-w-0 flex-1 flex-wrap gap-2">
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={60}
              aria-label={`Rename ${name}`}
              className="min-w-0 flex-1 rounded-md border bg-background px-3 py-1.5 text-sm"
            />
            <button
              type="submit"
              className="btn btn-primary py-1.5"
              disabled={lists.pending === `rename:${id}`}
            >
              Save name
            </button>
            <button
              type="button"
              className="btn btn-outline py-1.5"
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>
          </form>
        ) : (
          <>
            <h3 className="min-w-0 truncate font-semibold">
              {name}{" "}
              <span className="text-xs font-normal text-muted-foreground">({creators.length})</span>
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-outline py-1.5"
                onClick={() => {
                  setDraft(name);
                  setMessage("");
                  setEditing(true);
                }}
              >
                Rename
              </button>
              {confirmDelete ? (
                <>
                  <button
                    type="button"
                    className="btn btn-primary py-1.5"
                    disabled={lists.pending === `delete:${id}`}
                    onClick={() => void lists.deleteList(id)}
                  >
                    Confirm delete
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline py-1.5"
                    onClick={() => setConfirmDelete(false)}
                  >
                    Keep
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-outline py-1.5"
                  aria-label={`Delete ${name}`}
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete
                </button>
              )}
            </div>
          </>
        )}
      </div>
      {message && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {message}
        </p>
      )}
      {creators.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          This shortlist is empty. Add creators from Discover Creators or a creator profile.
        </p>
      ) : (
        <ul className="mt-2 divide-y">
          {creators.map((creator) => (
            <CreatorRow
              key={creator.id}
              creator={creator}
              actionLabel="Remove"
              busy={lists.pending === `list:${id}:${creator.id}`}
              onAction={() => onRemove(creator.id)}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function SavedCreatorsManager() {
  const lists = useCreatorLists();
  const [summaries, setSummaries] = useState<SavedCreatorSummary[]>([]);
  const [summaryError, setSummaryError] = useState("");
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [newName, setNewName] = useState("");
  const [createError, setCreateError] = useState("");

  // Reload creator details whenever saved or shortlisted creators change.
  const key = `${lists.savedIds.join(",")}|${lists.members.map((m) => m.shortlist_id + m.creator_id).join(",")}`;
  useEffect(() => {
    if (lists.loading || lists.error) return;
    let active = true;
    setSummaryLoading(true);
    void loadCreatorSummaries(supabase).then(({ data, error }) => {
      if (!active) return;
      setSummaryError(
        error ? describeSavedCreatorsError(error, "Could not load creator details.") : "",
      );
      setSummaries(data);
      setSummaryLoading(false);
    });
    return () => {
      active = false;
    };
  }, [key, lists.loading, lists.error]);

  const byId = useMemo(() => new Map(summaries.map((c) => [c.id, c])), [summaries]);
  const grouped = useMemo(() => groupShortlistMembers(lists.members), [lists.members]);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    const message = await lists.createList(newName);
    setCreateError(message ?? "");
    if (!message) setNewName("");
  }

  if (lists.loading)
    return (
      <Panel title="Saved creators">
        <p>Loading saved creators...</p>
      </Panel>
    );
  if (lists.error)
    return (
      <Panel title="Saved creators">
        <p role="alert">{lists.error}</p>
        <button
          type="button"
          className="btn btn-outline mt-3 py-2"
          onClick={() => void lists.reload()}
        >
          Try again
        </button>
      </Panel>
    );

  return (
    <>
      {lists.actionError && <p role="alert">{lists.actionError}</p>}
      <Panel title={`Saved creators (${lists.savedIds.length})`}>
        {summaryError ? (
          <p role="alert">{summaryError}</p>
        ) : lists.savedIds.length === 0 ? (
          <p>
            You haven't saved any creators yet.{" "}
            <Link to="/discover" className="text-primary hover:underline">
              Discover creators
            </Link>{" "}
            to get started.
          </p>
        ) : summaryLoading && summaries.length === 0 ? (
          <p>Loading creators...</p>
        ) : (
          <ul className="divide-y">
            {lists.savedIds.map((id) => {
              const creator = byId.get(id);
              return creator ? (
                <CreatorRow
                  key={id}
                  creator={creator}
                  actionLabel="Unsave"
                  busy={lists.pending === `save:${id}`}
                  onAction={() => void lists.toggleSave(id)}
                />
              ) : null;
            })}
          </ul>
        )}
      </Panel>

      <Panel title="Shortlists">
        <form onSubmit={onCreate} className="mb-4 flex flex-wrap gap-2">
          <input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            maxLength={60}
            placeholder="New shortlist name"
            aria-label="New shortlist name"
            className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="btn btn-primary py-2"
            disabled={lists.pending === "create"}
          >
            Create shortlist
          </button>
        </form>
        {createError && (
          <p role="alert" className="mb-3 text-sm text-destructive">
            {createError}
          </p>
        )}
        {lists.shortlists.length === 0 ? (
          <p>No shortlists yet. Create one to organise creators for a campaign.</p>
        ) : (
          <ul className="space-y-4">
            {lists.shortlists.map((list) => (
              <ShortlistCard
                key={list.id}
                id={list.id}
                name={list.name}
                lists={lists}
                creators={(grouped.get(list.id) ?? []).flatMap((id) => {
                  const creator = byId.get(id);
                  return creator ? [creator] : [];
                })}
                onRemove={(creatorId) => void lists.toggleShortlist(list.id, creatorId)}
              />
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
