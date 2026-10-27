// Supabase Edge Function (Deno): sends delayed, grouped "you have unread messages" emails.
// Invoked on a schedule (pg_cron + pg_net). See docs/messaging-enhancements.md.
// Message text is never included in the email.
import { createClient } from "npm:@supabase/supabase-js@2";

type ClaimedMessage = {
  message_id: string;
  conversation_id: string;
  bid_id: string;
  recipient_id: string;
  recipient_email: string;
  sender_name: string;
  campaign_title: string;
};

const DELAY_MINUTES = Number(Deno.env.get("MESSAGE_EMAIL_DELAY_MINUTES") ?? "5");

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function safeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

async function sendEmail(
  apiKey: string,
  from: string,
  batch: ClaimedMessage[],
  baseUrl: string,
): Promise<void> {
  const first = batch[0];
  const count = batch.length;
  const link = `${baseUrl}/messages?bidId=${encodeURIComponent(first.bid_id)}`;
  const sender = first.sender_name;
  const campaign = first.campaign_title;
  const summary = count === 1 ? "sent you a new message" : `sent you ${count} new messages`;
  const subject = `${sender} ${summary} about ${campaign}`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:480px;color:#111827">
<p><strong>${escapeHtml(sender)}</strong> ${summary} about <strong>${escapeHtml(campaign)}</strong> on CreatorBid.</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#4f46e5;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">View conversation</a></p>
<p style="font-size:12px;color:#6b7280">You can turn these emails off on the Messages page.</p>
</div>`;
  const text = `${sender} ${summary} about ${campaign} on CreatorBid.\n\nView conversation: ${link}\n\nYou can turn these emails off on the Messages page.`;

  const ids = batch.map((item) => item.message_id).sort();
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `message-email-${ids[0]}-${ids.length}`,
    },
    body: JSON.stringify({ from, to: [first.recipient_email], subject, html, text }),
  });
  if (!response.ok) throw new Error(`Email provider responded with ${response.status}`);
}

Deno.serve(async (request) => {
  const cronSecret = Deno.env.get("CRON_SECRET");
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("MESSAGE_EMAIL_FROM");
  const baseUrl = Deno.env.get("APP_BASE_URL")?.replace(/\/+$/, "");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!cronSecret || !apiKey || !from || !baseUrl || !supabaseUrl || !serviceRoleKey) {
    return json({ ok: false, error: "Email notifications are not configured." }, 503);
  }

  const authorization = request.headers.get("authorization") ?? "";
  if (!safeEqual(authorization, `Bearer ${cronSecret}`)) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.rpc("claim_message_email_batches", {
    delay: `${DELAY_MINUTES} minutes`,
  });
  if (error) return json({ ok: false, error: "Could not claim messages." }, 500);

  const groups = new Map<string, ClaimedMessage[]>();
  for (const row of (data ?? []) as ClaimedMessage[]) {
    const key = `${row.conversation_id}:${row.recipient_id}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }

  let sent = 0;
  let failed = 0;
  for (const batch of groups.values()) {
    const ids = batch.map((item) => item.message_id);
    try {
      await sendEmail(apiKey, from, batch, baseUrl);
      await supabase.rpc("complete_message_email_batch", { message_ids: ids });
      sent += 1;
    } catch (_error) {
      await supabase.rpc("release_message_email_claim", { message_ids: ids });
      failed += 1;
    }
  }

  return json({ ok: true, sent, failed });
});
