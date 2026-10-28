import { useEffect, useState } from "react";
import { DISCOVERY_NOT_INSTALLED_MESSAGE, isDiscoveryNotInstalled } from "@/lib/discovery";
import { supabase } from "@/lib/supabase";

type Shortlist = { id: string; name: string };

export function ShortlistPicker({ creatorId }: { creatorId: string }) {
  const [shortlists, setShortlists] = useState<Shortlist[]>([]);
  const [selected, setSelected] = useState("");
  const [newName, setNewName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void supabase
      .from("brand_shortlists")
      .select("id, name")
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setMessage(
            isDiscoveryNotInstalled(error)
              ? DISCOVERY_NOT_INSTALLED_MESSAGE
              : "Could not load your shortlists.",
          );
          return;
        }
        const rows = (data ?? []) as Shortlist[];
        setShortlists(rows);
        setSelected((current) => current || rows[0]?.id || "");
      });
    return () => {
      active = false;
    };
  }, []);

  async function save() {
    setBusy(true);
    setMessage("");
    let shortlistId = selected;
    const name = newName.trim();
    if (name) {
      const { data, error } = await supabase
        .from("brand_shortlists")
        .insert({ name })
        .select("id, name")
        .single();
      if (error || !data) {
        setMessage(
          error?.code === "23505"
            ? "You already have a shortlist with that name."
            : "Could not create the shortlist.",
        );
        setBusy(false);
        return;
      }
      shortlistId = data.id;
      setShortlists((current) => [data as Shortlist, ...current]);
      setSelected(data.id);
      setNewName("");
    }
    if (!shortlistId) {
      setMessage("Choose a shortlist or enter a new name.");
      setBusy(false);
      return;
    }
    const { error } = await supabase
      .from("brand_shortlist_items")
      .insert({ shortlist_id: shortlistId, creator_id: creatorId });
    setMessage(
      !error
        ? "Saved to shortlist."
        : error.code === "23505"
          ? "Already in that shortlist."
          : "Could not save this creator.",
    );
    setBusy(false);
  }

  return (
    <div className="grid gap-2 text-sm">
      <div className="flex flex-wrap gap-2">
        {shortlists.length > 0 && (
          <select
            aria-label="Shortlist"
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
            className="rounded-md border bg-background px-2 py-1.5"
          >
            {shortlists.map((list) => (
              <option key={list.id} value={list.id}>
                {list.name}
              </option>
            ))}
          </select>
        )}
        <input
          aria-label="New shortlist name"
          value={newName}
          maxLength={80}
          onChange={(event) => setNewName(event.target.value)}
          placeholder="New shortlist name"
          className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5"
        />
        <button
          type="button"
          className="btn btn-outline py-1.5"
          disabled={busy}
          onClick={() => void save()}
        >
          Save
        </button>
      </div>
      {message && (
        <p role="status" className="text-muted-foreground">
          {message}
        </p>
      )}
    </div>
  );
}
