import { useCallback, useEffect, useState } from "react";
import { UNREAD_MESSAGES_CHANGED_EVENT } from "@/lib/messaging";
import { supabase } from "@/lib/supabase";

const POLL_INTERVAL_MS = 30000;

// Counts unread messages received by the signed-in user. Row Level Security limits the rows to
// accepted-bid conversations the user participates in; the user's own messages are never counted.
export function useUnreadMessageCount(): number {
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setCount(0);
      return;
    }
    const { count: unread, error } = await supabase
      .from("messages")
      .select("id", { count: "exact", head: true })
      .neq("sender_id", user.id)
      .is("read_at", null);
    if (!error) setCount(unread ?? 0);
  }, []);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => void refresh(), POLL_INTERVAL_MS);
    const onChange = () => void refresh();
    window.addEventListener(UNREAD_MESSAGES_CHANGED_EVENT, onChange);
    const channel = supabase
      .channel(`unread-messages-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, onChange)
      .subscribe();

    return () => {
      window.clearInterval(interval);
      window.removeEventListener(UNREAD_MESSAGES_CHANGED_EVENT, onChange);
      void supabase.removeChannel(channel);
    };
  }, [refresh]);

  return count;
}
