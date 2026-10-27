# Messaging enhancements: setup and deployment

Nothing here is applied automatically. Complete these steps manually, in order, before testing.
Until steps 3–5 are done, **no emails are sent** (the in-app messaging, badges, attachments and
read receipts work without them).

## 1. Database migrations (Supabase SQL editor)

Run in order:

1. `supabase/migrations/20261027190000_accepted_bid_messaging.sql` (if not already applied)
2. `supabase/migrations/20261027200000_messaging_enhancements.sql`

The second migration is additive and keeps existing conversations/messages. It adds:

- attachment columns and email bookkeeping columns on `messages`
- `message_attachment_types` (allowed types and per-type size limits; edit rows to change limits)
- the private `message-attachments` Storage bucket and its Storage RLS policies
- `message_notification_preferences` (per-user email opt-out; no row means enabled)
- service-role-only functions used by the email job
- `messages` added to the `supabase_realtime` publication (RLS still applies)

## 2. Storage

The migration creates the private bucket `message-attachments` (not public, 50 MB bucket limit,
MIME allow-list). If you raise a per-type limit above 50 MB, also raise the bucket limit and the
project-wide Storage upload limit (Dashboard → Storage → Settings). Keep the client limits in
`src/lib/messaging.ts` (`ATTACHMENT_TYPES`) in sync with `message_attachment_types`.

Files are only reachable through short-lived signed URLs (60 s downloads, 5 min image previews).
Storage RLS requires the caller to be the brand or creator of an **accepted** bid, so access is
denied as soon as a bid stops being accepted (already-issued signed URLs expire within minutes).
Uploaded objects are immutable (no update/delete policies) to preserve history.

## 3. Email provider (Resend)

Create a [Resend](https://resend.com) account, verify the sending domain and create an API key.

## 4. Deploy the Edge Function and set secrets

```bash
supabase functions deploy send-message-notifications --no-verify-jwt
supabase secrets set \
  RESEND_API_KEY=... \
  MESSAGE_EMAIL_FROM="CreatorBid <notifications@your-domain.com>" \
  APP_BASE_URL=https://your-app-domain.com \
  CRON_SECRET=<long random string>
# optional, default 5
supabase secrets set MESSAGE_EMAIL_DELAY_MINUTES=5
```

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided to Edge Functions by Supabase. None of
these secrets are used by, or exposed to, the browser. The function returns `503` and sends
nothing until all variables are set.

## 5. Schedule the job (pg_cron + pg_net)

Enable the `pg_cron` and `pg_net` extensions (Dashboard → Database → Extensions), then run once in
the SQL editor, substituting your project ref and the same `CRON_SECRET`:

```sql
select cron.schedule(
  'send-message-notifications',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://<project-ref>.supabase.co/functions/v1/send-message-notifications',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <CRON_SECRET>'
    ),
    body := '{}'::jsonb
  );
  $$
);
```

Prefer storing the secret in Supabase Vault rather than inline. Remove the schedule with
`select cron.unschedule('send-message-notifications');`.

## How notification delivery works

- A message is only emailed if it is still unread 5 minutes after it was sent.
- When the oldest unread message in a conversation is 5 minutes old, all unread messages from that
  conversation to that recipient are grouped into a single email.
- Emails contain the sender's display name, the campaign name and a link to `/messages?bidId=…`;
  never the message text or attachment names.
- Each message is claimed atomically (`email_claimed_at`) and marked `email_notified_at` after the
  provider accepts the email, so concurrent runs do not duplicate emails. Failed sends release the
  claim and are retried on the next run; the provider call also uses an idempotency key.
- Users can switch emails off/on with the checkbox on the Messages page. Messages sent before a
  user last changed the preference are never emailed.
- Bids that are no longer `accepted` are skipped.

## Testing checklist

- Unread badge appears next to **Messages** in both dashboards, rises on new messages and falls
  when the conversation is opened; own messages are never counted.
- Sent messages show **Sent**, then **Seen** once the recipient opens the conversation.
- Upload JPG/PNG/WebP/PDF/DOCX/MP4/MOV within limits; other types and oversize files are rejected
  in the browser and by the database/Storage.
- A user who is not a participant (or whose bid is no longer accepted) cannot list, sign or
  download attachments.
- With the job configured: an unread message produces one email after ~5 minutes; reading it first
  produces none; turning the preference off produces none.
