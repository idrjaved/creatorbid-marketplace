import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  BRAND_DASHBOARD_ITEMS,
  DashboardShell,
  Panel,
} from "@/components/dashboard/DashboardShell";
import { DISCOVERY_NOT_INSTALLED_MESSAGE, isDiscoveryNotInstalled } from "@/lib/discovery";
import { supabase } from "@/lib/supabase";

type Item = { creator_id: string; name: string | null; is_demo: boolean };
type Row = { id: string; name: string; items: Item[] };

export const Route = createFileRoute("/brand/shortlists")({
  ssr: false,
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
  component: Shortlists,
});

function Shortlists() {
  const [lists, setLists] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  async function load() {
    const { data, error } = await supabase
      .from("brand_shortlists")
      .select("id, name, brand_shortlist_items(creator_id)")
      .order("created_at", { ascending: false });
    if (error) {
      setMessage(
        isDiscoveryNotInstalled(error)
          ? DISCOVERY_NOT_INSTALLED_MESSAGE
          : "Could not load shortlists. Please try again.",
      );
      setLoading(false);
      return;
    }
    const rows = (data ?? []) as unknown as {
      id: string;
      name: string;
      brand_shortlist_items: { creator_id: string }[];
    }[];
    // Creator details come from the brand-only RPC; the discovery tables have no direct grants.
    const ids = [...new Set(rows.flatMap((r) => r.brand_shortlist_items.map((i) => i.creator_id)))];
    const details = new Map<string, { name: string; is_demo: boolean }>();
    await Promise.all(
      ids.map(async (id) => {
        const { data: creator } = await supabase.rpc("get_discovery_creator", {
          p_creator_id: id,
        });
        const c = creator as { display_name?: string; is_demo?: boolean } | null;
        if (c?.display_name) details.set(id, { name: c.display_name, is_demo: Boolean(c.is_demo) });
      }),
    );
    setLists(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        items: r.brand_shortlist_items.map((i) => ({
          creator_id: i.creator_id,
          name: details.get(i.creator_id)?.name ?? null,
          is_demo: details.get(i.creator_id)?.is_demo ?? false,
        })),
      })),
    );
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  async function removeItem(shortlistId: string, creatorId: string) {
    const { error } = await supabase
      .from("brand_shortlist_items")
      .delete()
      .eq("shortlist_id", shortlistId)
      .eq("creator_id", creatorId);
    if (error) setMessage("Could not remove this creator.");
    else await load();
  }

  async function deleteList(id: string) {
    const { error } = await supabase.from("brand_shortlists").delete().eq("id", id);
    if (error) setMessage("Could not delete this shortlist.");
    else await load();
  }

  return (
    <DashboardShell title="Shortlists" items={BRAND_DASHBOARD_ITEMS}>
      <p className="text-sm text-muted-foreground">Shortlists are private to your brand account.</p>
      {message && <p role="status">{message}</p>}
      {loading ? (
        <Panel title="Loading shortlists">
          <p>Loading...</p>
        </Panel>
      ) : lists.length === 0 ? (
        <Panel title="No shortlists yet">
          <p>
            Save creators from{" "}
            <Link to="/discover" className="text-primary hover:underline">
              Discover Creators
            </Link>{" "}
            to create one.
          </p>
        </Panel>
      ) : (
        lists.map((list) => (
          <Panel
            key={list.id}
            title={`${list.name} (${list.items.length})`}
            action={
              <button
                type="button"
                className="btn btn-outline py-1.5 text-sm"
                onClick={() => void deleteList(list.id)}
              >
                Delete list
              </button>
            }
          >
            {list.items.length === 0 ? (
              <p className="text-sm">This shortlist is empty.</p>
            ) : (
              <ul className="grid gap-2">
                {list.items.map((item) => (
                  <li
                    key={item.creator_id}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <Link
                      to="/discover/$id"
                      params={{ id: item.creator_id }}
                      className="font-medium hover:underline"
                    >
                      {item.name ?? "Creator no longer available"}
                      {item.is_demo ? " (demo)" : ""}
                    </Link>
                    <button
                      type="button"
                      className="text-muted-foreground hover:underline"
                      onClick={() => void removeItem(list.id, item.creator_id)}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        ))
      )}
    </DashboardShell>
  );
}
