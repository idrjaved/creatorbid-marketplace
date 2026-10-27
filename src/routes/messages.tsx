import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { Paperclip } from "lucide-react";
import { DashboardShell, Panel } from "@/components/dashboard/DashboardShell";
import { createAttachmentUrl, uploadMessageAttachment } from "@/lib/message-attachments";
import {
  ATTACHMENT_ACCEPT,
  UNREAD_MESSAGES_CHANGED_EVENT,
  buildAttachmentPath,
  canMessageApplication,
  countUnreadMessages,
  formatFileSize,
  getReadReceipt,
  isPreviewableImage,
  validateAttachment,
} from "@/lib/messaging";
import { supabase } from "@/lib/supabase";

type Role = "brand" | "creator";
type Conversation = {
  id: string;
  bid_id: string;
  created_at: string;
  campaignTitle: string;
  otherParticipant: string;
  unreadCount: number;
};
type Bid = {
  id: string;
  campaign_id: string;
  creator_id: string;
  status: string;
};
type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_type: string | null;
  attachment_size: number | null;
};

export const Route = createFileRoute("/messages")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => ({
    bidId: typeof search["bidId"] === "string" ? search["bidId"] : undefined,
  }),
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
    if (profile?.role !== "brand" && profile?.role !== "creator") {
      throw redirect({ to: "/login" });
    }

    return { userId: user.id, role: profile.role as Role };
  },
  head: () => ({ meta: [{ title: "Messages — CreatorBid" }] }),
  component: MessagesPage,
});

function MessagesPage() {
  const { userId, role } = Route.useLoaderData();
  const { bidId } = Route.useSearch();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [emailEnabled, setEmailEnabled] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadConversations = useCallback(
    async (initial = false) => {
      if (initial) setLoading(true);
      setErrorMessage("");

      if (bidId) {
        const { data: bid, error: bidError } = await supabase
          .from("bids")
          .select("id, campaign_id, creator_id, status")
          .eq("id", bidId)
          .maybeSingle();

        if (bidError) {
          setErrorMessage(`Could not check this application: ${bidError.message}`);
        } else if (!bid || !canMessageApplication(bid.status)) {
          setErrorMessage("Messaging is only available for accepted applications.");
        } else {
          const { data: existing, error: existingError } = await supabase
            .from("conversations")
            .select("id")
            .eq("bid_id", bidId)
            .maybeSingle();

          if (existingError) {
            setErrorMessage(`Could not open this conversation: ${existingError.message}`);
          } else if (!existing) {
            const { error: insertError } = await supabase
              .from("conversations")
              .insert({ bid_id: bidId });

            if (insertError && insertError.code !== "23505") {
              setErrorMessage(`Could not open this conversation: ${insertError.message}`);
            }
          }
        }
      }

      const { data: conversationData, error: conversationsError } = await supabase
        .from("conversations")
        .select("id, bid_id, created_at")
        .order("created_at", { ascending: false });

      if (conversationsError) {
        setErrorMessage(`Could not load conversations: ${conversationsError.message}`);
        setLoading(false);
        return;
      }

      const conversationRows = conversationData ?? [];
      if (conversationRows.length === 0) {
        setConversations([]);
        setSelectedConversationId(null);
        setLoading(false);
        return;
      }

      const conversationIds = conversationRows.map((conversation) => conversation.id);
      const bidIds = conversationRows.map((conversation) => conversation.bid_id);
      const { data: bids, error: bidsError } = await supabase
        .from("bids")
        .select("id, campaign_id, creator_id, status")
        .in("id", bidIds)
        .eq("status", "accepted");

      if (bidsError) {
        setErrorMessage(`Could not load application details: ${bidsError.message}`);
        setLoading(false);
        return;
      }

      const visibleBids = (bids ?? []) as Bid[];
      const campaignIds = [...new Set(visibleBids.map((bid) => bid.campaign_id))];
      const { data: campaigns, error: campaignsError } = campaignIds.length
        ? await supabase.from("campaigns").select("id, title, brand_id").in("id", campaignIds)
        : { data: [], error: null };

      if (campaignsError) {
        setErrorMessage(`Could not load campaign details: ${campaignsError.message}`);
        setLoading(false);
        return;
      }

      const campaignRows = campaigns ?? [];
      const otherParticipantIds =
        role === "brand"
          ? [...new Set(visibleBids.map((bid) => bid.creator_id))]
          : [...new Set(campaignRows.map((campaign) => campaign.brand_id))];
      const { data: profiles, error: profilesError } = otherParticipantIds.length
        ? role === "brand"
          ? await supabase
              .from("creator_profiles")
              .select("id, display_name")
              .in("id", otherParticipantIds)
          : await supabase
              .from("brand_profiles")
              .select("id, company_name")
              .in("id", otherParticipantIds)
        : { data: [], error: null };

      if (profilesError) {
        setErrorMessage(`Could not load participant names: ${profilesError.message}`);
        setLoading(false);
        return;
      }

      const campaignMap = new Map(campaignRows.map((campaign) => [campaign.id, campaign]));
      const bidMap = new Map(visibleBids.map((bid) => [bid.id, bid]));
      const profileMap = new Map<string, string>();
      for (const profile of profiles ?? []) {
        if (role === "brand" && "display_name" in profile) {
          profileMap.set(profile.id, profile.display_name || "Creator");
        } else if (role === "creator" && "company_name" in profile) {
          profileMap.set(profile.id, profile.company_name || "Brand");
        }
      }
      const { data: unreadMessages, error: unreadError } = await supabase
        .from("messages")
        .select("conversation_id, sender_id, read_at")
        .in("conversation_id", conversationIds)
        .neq("sender_id", userId)
        .is("read_at", null);

      if (unreadError) {
        setErrorMessage(`Could not load unread message counts: ${unreadError.message}`);
        setLoading(false);
        return;
      }

      const unreadByConversation = new Map<
        string,
        Array<{ sender_id: string; read_at: string | null }>
      >();
      for (const message of unreadMessages ?? []) {
        const currentMessages = unreadByConversation.get(message.conversation_id) ?? [];
        currentMessages.push(message);
        unreadByConversation.set(message.conversation_id, currentMessages);
      }
      const unreadCounts = new Map(
        [...unreadByConversation].map(([conversationId, unread]) => [
          conversationId,
          countUnreadMessages(unread, userId),
        ]),
      );

      const summaries = conversationRows.flatMap((conversation) => {
        const bid = bidMap.get(conversation.bid_id);
        if (!bid) return [];
        const campaign = campaignMap.get(bid.campaign_id);
        const otherId = role === "brand" ? bid.creator_id : campaign?.brand_id;

        return [
          {
            ...conversation,
            campaignTitle: campaign?.title ?? "Campaign",
            otherParticipant: otherId
              ? (profileMap.get(otherId) ?? (role === "brand" ? "Creator" : "Brand"))
              : "Participant",
            unreadCount: unreadCounts.get(conversation.id) ?? 0,
          },
        ];
      });

      setConversations(summaries);
      setSelectedConversationId(
        (current) =>
          summaries.find((conversation) => conversation.id === current)?.id ??
          summaries.find((conversation) => conversation.bid_id === bidId)?.id ??
          summaries[0]?.id ??
          null,
      );
      setLoading(false);
    },
    [bidId, role, userId],
  );

  const loadMessages = useCallback(
    async (conversationId: string) => {
      const { data, error } = await supabase
        .from("messages")
        .select(
          "id, conversation_id, sender_id, body, created_at, read_at, attachment_path, attachment_name, attachment_type, attachment_size",
        )
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true });

      if (error) {
        setErrorMessage(`Could not load messages: ${error.message}`);
        return;
      }

      setMessages((data ?? []) as Message[]);
      if (document.visibilityState !== "visible") return;

      const { data: markedRead, error: readError } = await supabase
        .from("messages")
        .update({ read_at: new Date().toISOString() })
        .eq("conversation_id", conversationId)
        .neq("sender_id", userId)
        .is("read_at", null)
        .select("id");

      if (readError) {
        setErrorMessage(`Could not update unread messages: ${readError.message}`);
      } else if (markedRead && markedRead.length > 0) {
        window.dispatchEvent(new Event(UNREAD_MESSAGES_CHANGED_EVENT));
        void loadConversations();
      }
    },
    [loadConversations, userId],
  );

  useEffect(() => {
    void loadConversations(true);
  }, [loadConversations]);

  useEffect(() => {
    if (!selectedConversationId) {
      setMessages([]);
      return;
    }

    void loadMessages(selectedConversationId);
    const refresh = window.setInterval(() => {
      void loadConversations();
      void loadMessages(selectedConversationId);
    }, 5000);
    const channel = supabase
      .channel(`messages-page-${selectedConversationId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, () => {
        void loadConversations();
        void loadMessages(selectedConversationId);
      })
      .subscribe();
    return () => {
      window.clearInterval(refresh);
      void supabase.removeChannel(channel);
    };
  }, [loadConversations, loadMessages, selectedConversationId]);

  useEffect(() => {
    let active = true;
    void supabase
      .from("message_notification_preferences")
      .select("email_enabled")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (active && data) setEmailEnabled(data.email_enabled);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  async function toggleEmailNotifications(enabled: boolean) {
    setEmailEnabled(enabled);
    const { data, error } = await supabase
      .from("message_notification_preferences")
      .update({ email_enabled: enabled })
      .eq("user_id", userId)
      .select("user_id");
    const result =
      !error && (data ?? []).length === 0
        ? await supabase
            .from("message_notification_preferences")
            .insert({ user_id: userId, email_enabled: enabled })
        : { error };
    if (result.error) {
      setEmailEnabled(!enabled);
      setErrorMessage(`Could not save email preference: ${result.error.message}`);
    }
  }

  function chooseFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const problem = validateAttachment(file);
    setErrorMessage(problem);
    setPendingFile(problem ? null : file);
  }

  const selectedConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === selectedConversationId),
    [conversations, selectedConversationId],
  );

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!selectedConversation || (!body && !pendingFile) || body.length > 5000) return;

    setSending(true);
    setErrorMessage("");
    let attachment = {};
    if (pendingFile) {
      const problem = validateAttachment(pendingFile);
      if (problem) {
        setErrorMessage(problem);
        setSending(false);
        return;
      }
      const path = buildAttachmentPath(
        selectedConversation.id,
        pendingFile.name,
        crypto.randomUUID(),
      );
      try {
        setUploadProgress(0);
        await uploadMessageAttachment(path, pendingFile, setUploadProgress);
      } catch (uploadError) {
        setErrorMessage(uploadError instanceof Error ? uploadError.message : "Upload failed.");
        setUploadProgress(null);
        setSending(false);
        void loadConversations();
        return;
      }
      attachment = {
        attachment_path: path,
        attachment_name: pendingFile.name,
        attachment_type: pendingFile.type,
        attachment_size: pendingFile.size,
      };
    }
    const { error } = await supabase.from("messages").insert({
      conversation_id: selectedConversation.id,
      body,
      ...attachment,
    });
    setUploadProgress(null);

    if (error) {
      setErrorMessage(`Could not send message: ${error.message}`);
    } else {
      setDraft("");
      setPendingFile(null);
      await loadMessages(selectedConversation.id);
      await loadConversations();
    }
    setSending(false);
  }

  const navItems =
    role === "brand"
      ? [
          { to: "/brand" as const, label: "Overview" },
          { to: "/brand/proposals" as const, label: "Proposals" },
          { to: "/messages" as const, label: "Messages" },
        ]
      : [
          { to: "/creator" as const, label: "Profile" },
          { to: "/creator/applications" as const, label: "My Applications" },
          { to: "/campaigns" as const, label: "Browse campaigns" },
          { to: "/messages" as const, label: "Messages" },
        ];

  return (
    <DashboardShell title="Messages" items={navItems}>
      {errorMessage && (
        <p role="status" className="text-sm text-destructive">
          {errorMessage}
        </p>
      )}
      {loading ? (
        <Panel title="Messages">
          <p>Loading your conversations...</p>
        </Panel>
      ) : conversations.length === 0 ? (
        <Panel title="Messages">
          <p className="text-muted-foreground">
            No conversations yet. Messages are available after an application is accepted.
          </p>
        </Panel>
      ) : (
        <div className="grid gap-4 md:grid-cols-[minmax(220px,0.8fr)_minmax(0,1.7fr)]">
          <Panel title="Conversations">
            <div className="max-h-[60vh] space-y-2 overflow-y-auto">
              {conversations.map((conversation) => (
                <button
                  key={conversation.id}
                  type="button"
                  onClick={() => setSelectedConversationId(conversation.id)}
                  aria-pressed={selectedConversationId === conversation.id}
                  className={`w-full rounded-lg border p-3 text-left ${
                    selectedConversationId === conversation.id ? "border-primary bg-secondary" : ""
                  } ${
                    conversation.unreadCount > 0 && selectedConversationId !== conversation.id
                      ? "border-primary/60 bg-accent"
                      : ""
                  }`}
                >
                  <span className="flex items-center justify-between gap-2 font-semibold">
                    <span className="truncate">{conversation.otherParticipant}</span>
                    {conversation.unreadCount > 0 && (
                      <span
                        aria-label={`${conversation.unreadCount} unread`}
                        className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground"
                      >
                        {conversation.unreadCount}
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block truncate text-sm text-muted-foreground">
                    {conversation.campaignTitle}
                  </span>
                </button>
              ))}
            </div>
          </Panel>
          <Panel title={selectedConversation?.campaignTitle ?? "Conversation"}>
            {selectedConversation ? (
              <>
                <p className="mb-3 text-sm text-muted-foreground">
                  Conversation with {selectedConversation.otherParticipant}
                </p>
                <div
                  aria-live="polite"
                  className="mb-4 flex max-h-[50vh] min-h-48 flex-col gap-3 overflow-y-auto rounded-lg bg-muted/40 p-3"
                >
                  {messages.length === 0 ? (
                    <p className="m-auto text-sm text-muted-foreground">Start the conversation.</p>
                  ) : (
                    messages.map((message) => (
                      <article
                        key={message.id}
                        className={`max-w-[85%] rounded-lg p-3 ${
                          message.sender_id === userId
                            ? "ml-auto bg-primary text-primary-foreground"
                            : "bg-background"
                        }`}
                      >
                        {message.attachment_path && (
                          <AttachmentView message={message} own={message.sender_id === userId} />
                        )}
                        {message.body && (
                          <p className="whitespace-pre-wrap break-words text-sm">{message.body}</p>
                        )}
                        <p className="mt-1 text-right text-xs opacity-75">
                          {message.sender_id === userId
                            ? "You"
                            : selectedConversation.otherParticipant}
                          {" · "}
                          {new Date(message.created_at).toLocaleString()}
                          {getReadReceipt(message, userId) && (
                            <span> · {getReadReceipt(message, userId)}</span>
                          )}
                        </p>
                      </article>
                    ))
                  )}
                </div>
                {pendingFile && (
                  <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
                    <span className="truncate">
                      {pendingFile.name} · {formatFileSize(pendingFile.size)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingFile(null)}
                      disabled={sending}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                )}
                {uploadProgress !== null && (
                  <div className="mb-2" role="status" aria-live="polite">
                    <progress
                      value={uploadProgress}
                      max={100}
                      aria-label="Upload progress"
                      className="h-2 w-full"
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      Uploading… {uploadProgress}%
                    </p>
                  </div>
                )}
                <form onSubmit={sendMessage} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ATTACHMENT_ACCEPT}
                    onChange={chooseFile}
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={sending}
                    aria-label="Attach a file"
                    title="Attach a file (JPG, PNG, WebP, PDF, DOCX, MP4, MOV)"
                    className="btn self-end sm:self-stretch"
                  >
                    <Paperclip className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <textarea
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    aria-label="Message"
                    maxLength={5000}
                    rows={2}
                    placeholder="Write a message..."
                    className="field-input min-h-12 flex-1 resize-y"
                  />
                  <button
                    type="submit"
                    disabled={sending || (!draft.trim() && !pendingFile)}
                    className="btn btn-primary self-end sm:self-stretch"
                  >
                    {sending ? "Sending..." : "Send"}
                  </button>
                </form>
                <label className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={emailEnabled}
                    onChange={(event) => void toggleEmailNotifications(event.target.checked)}
                  />
                  Email me about new messages I haven&apos;t read
                </label>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Choose a conversation to view messages.
              </p>
            )}
          </Panel>
        </div>
      )}
    </DashboardShell>
  );
}

function AttachmentView({ message, own }: { message: Message; own: boolean }) {
  const path = message.attachment_path ?? "";
  const name = message.attachment_name ?? "Attachment";
  const previewable = isPreviewableImage(message.attachment_type);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!previewable) return;
    let active = true;
    createAttachmentUrl(path, { expiresIn: 300 })
      .then((url) => active && setPreviewUrl(url))
      .catch((previewError: Error) => active && setError(previewError.message));
    return () => {
      active = false;
    };
  }, [path, previewable]);

  async function download() {
    setError("");
    try {
      window.location.assign(await createAttachmentUrl(path, { download: name }));
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "Download failed.");
    }
  }

  return (
    <div className="mb-2 space-y-2">
      {previewable && previewUrl && (
        <img
          src={previewUrl}
          alt={name}
          className="max-h-60 rounded-md object-contain"
          loading="lazy"
        />
      )}
      <button
        type="button"
        onClick={download}
        className={`flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-sm ${
          own ? "border-primary-foreground/40" : "border-border"
        }`}
      >
        <span className="truncate font-medium">{name}</span>
        {message.attachment_size ? (
          <span className="shrink-0 text-xs opacity-75">
            {formatFileSize(message.attachment_size)}
          </span>
        ) : null}
        <span className="ml-auto shrink-0 text-xs underline">Download</span>
      </button>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
