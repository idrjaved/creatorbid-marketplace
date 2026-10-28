import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { CreatorLists } from "@/hooks/use-creator-lists";

/** Save/unsave button plus an "add to shortlist" menu for one creator. */
export function CreatorListControls({
  creatorId,
  creatorName,
  lists,
}: {
  creatorId: string;
  creatorName: string;
  lists: CreatorLists;
}) {
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [formError, setFormError] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const saved = lists.isSaved(creatorId);
  const saving = lists.pending === `save:${creatorId}`;

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    const message = await lists.createList(newName, creatorId);
    setFormError(message ?? "");
    if (!message) {
      setNewName("");
      setOpen(false);
    }
  }

  async function onToggleShortlist(shortlistId: string) {
    const ok = await lists.toggleShortlist(shortlistId, creatorId);
    if (ok) setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (lists.loading) {
    return <span className="text-xs text-muted-foreground">Loading lists...</span>;
  }
  if (lists.error) {
    return (
      <span role="alert" className="text-xs text-destructive">
        {lists.error}
      </span>
    );
  }

  return (
    <div ref={containerRef} className="relative flex flex-wrap items-center gap-2">
      <button
        type="button"
        aria-pressed={saved}
        aria-label={`${saved ? "Unsave" : "Save"} ${creatorName}`}
        disabled={saving}
        onClick={() => void lists.toggleSave(creatorId)}
        className="btn btn-outline py-1.5"
      >
        {saving ? "Saving..." : saved ? "Saved" : "Save"}
      </button>
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Shortlists for ${creatorName}`}
        onClick={() => setOpen((value) => !value)}
        className="btn btn-outline py-1.5"
      >
        Shortlist
      </button>
      {open && (
        <div className="w-full rounded-xl border bg-card p-3 text-sm shadow-card sm:absolute sm:left-0 sm:top-full sm:z-10 sm:mt-2 sm:w-72">
          {lists.shortlists.length === 0 ? (
            <p className="mb-2 text-muted-foreground">No shortlists yet. Create your first one.</p>
          ) : (
            <ul className="mb-2 max-h-48 space-y-1 overflow-y-auto">
              {lists.shortlists.map((list) => (
                <li key={list.id}>
                  <label className="flex min-h-9 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={lists.isInShortlist(list.id, creatorId)}
                      disabled={lists.pending === `list:${list.id}:${creatorId}`}
                      onChange={() => void onToggleShortlist(list.id)}
                    />
                    <span className="truncate">{list.name}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={onCreate} className="flex gap-2">
            <input
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              maxLength={60}
              placeholder="New shortlist"
              aria-label="New shortlist name"
              className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5"
            />
            <button
              type="submit"
              className="btn btn-primary py-1.5"
              disabled={lists.pending === "create"}
            >
              Create
            </button>
          </form>
          {formError && (
            <p role="alert" className="mt-2 text-xs text-destructive">
              {formError}
            </p>
          )}
        </div>
      )}
      {lists.actionError && (
        <p role="alert" className="w-full text-xs text-destructive">
          {lists.actionError}
        </p>
      )}
    </div>
  );
}
