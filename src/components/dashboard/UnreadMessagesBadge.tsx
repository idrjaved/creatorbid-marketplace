import { useUnreadMessageCount } from "@/hooks/use-unread-messages";

export function UnreadMessagesBadge() {
  const count = useUnreadMessageCount();
  if (count === 0) return null;

  return (
    <span
      className="ml-2 inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold leading-5 text-primary-foreground"
      aria-label={`${count} unread ${count === 1 ? "message" : "messages"}`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
