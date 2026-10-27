-- Apply this migration manually in the Supabase SQL editor AFTER
-- 20261027190000_accepted_bid_messaging.sql. It is additive: existing conversations and
-- messages are preserved. See docs/messaging-enhancements.md for the other manual steps
-- (Edge Function deployment, secrets and the pg_cron schedule).

-- ---------------------------------------------------------------------------
-- Attachment types and per-type size limits (edit rows to change the limits).
-- ---------------------------------------------------------------------------
create table public.message_attachment_types (
  mime_type text primary key,
  extensions text[] not null,
  kind text not null check (kind in ('image', 'document', 'video')),
  max_bytes bigint not null check (max_bytes > 0)
);

insert into public.message_attachment_types (mime_type, extensions, kind, max_bytes) values
  ('image/jpeg', array['jpg', 'jpeg'], 'image', 10485760),
  ('image/png', array['png'], 'image', 10485760),
  ('image/webp', array['webp'], 'image', 10485760),
  ('application/pdf', array['pdf'], 'document', 26214400),
  ('application/vnd.openxmlformats-officedocument.wordprocessingml.document', array['docx'], 'document', 26214400),
  ('video/mp4', array['mp4'], 'video', 52428800),
  ('video/quicktime', array['mov'], 'video', 52428800);

alter table public.message_attachment_types enable row level security;
create policy "Authenticated users can read attachment types"
  on public.message_attachment_types
  for select
  to authenticated
  using (true);
revoke all on public.message_attachment_types from anon, authenticated, public;
grant select on public.message_attachment_types to authenticated;

-- ---------------------------------------------------------------------------
-- Message columns for attachments and email notification bookkeeping.
-- ---------------------------------------------------------------------------
alter table public.messages
  add column attachment_path text,
  add column attachment_name text check (length(attachment_name) between 1 and 255),
  add column attachment_type text references public.message_attachment_types(mime_type),
  add column attachment_size bigint check (attachment_size > 0),
  add column email_claimed_at timestamptz,
  add column email_notified_at timestamptz,
  add column email_attempts smallint not null default 0,
  add constraint messages_attachment_complete check (
    (attachment_path is null and attachment_name is null and attachment_type is null and attachment_size is null)
    or (attachment_path is not null and attachment_name is not null and attachment_type is not null and attachment_size is not null)
  );

alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages add constraint messages_body_check check (
  length(body) <= 5000 and (attachment_path is not null or length(btrim(body)) >= 1)
);

create unique index messages_attachment_path_idx
  on public.messages (attachment_path)
  where attachment_path is not null;
create index messages_email_pending_idx
  on public.messages (conversation_id, created_at)
  where read_at is null and email_notified_at is null;

-- ---------------------------------------------------------------------------
-- Participant checks (security definer avoids RLS recursion when used by storage policies).
-- ---------------------------------------------------------------------------
create function public.can_access_conversation(target_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conversations
    join public.bids on bids.id = conversations.bid_id
    join public.campaigns on campaigns.id = bids.campaign_id
    join public.profiles on profiles.id = (select auth.uid())
    where conversations.id = target_conversation
      and bids.status = 'accepted'
      and (
        (profiles.role = 'creator' and bids.creator_id = (select auth.uid()))
        or (profiles.role = 'brand' and campaigns.brand_id = (select auth.uid()))
      )
  );
$$;

create function public.can_access_message_attachment(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when object_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{1,5}$'
      then public.can_access_conversation(split_part(object_name, '/', 1)::uuid)
    else false
  end;
$$;

revoke all on function public.can_access_conversation(uuid) from public, anon;
revoke all on function public.can_access_message_attachment(text) from public, anon;
grant execute on function public.can_access_conversation(uuid) to authenticated;
grant execute on function public.can_access_message_attachment(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Private Storage bucket. Objects are immutable (no update/delete policies) so history is kept.
-- Object path format: <conversation_id>/<random uuid>.<extension>
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'message-attachments',
  'message-attachments',
  false,
  52428800,
  (select array_agg(mime_type order by mime_type) from public.message_attachment_types)
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "Participants can upload message attachments"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'message-attachments'
    and public.can_access_message_attachment(name)
  );

create policy "Participants can read message attachments"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'message-attachments'
    and public.can_access_message_attachment(name)
  );

-- ---------------------------------------------------------------------------
-- Message validation trigger (replaces the version from the base messaging migration).
-- ---------------------------------------------------------------------------
create or replace function public.validate_messaging_message()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  type_row public.message_attachment_types;
  stored_object record;
begin
  if tg_op = 'INSERT' then
    if new.sender_id is distinct from (select auth.uid()) then
      raise exception 'Message sender must match the authenticated user';
    end if;
    if new.read_at is not null then
      raise exception 'New messages cannot be marked read';
    end if;
    new.created_at := now();
    new.email_claimed_at := null;
    new.email_notified_at := null;
    new.email_attempts := 0;

    if new.attachment_path is not null then
      if new.attachment_path !~ ('^' || new.conversation_id::text || '/[0-9a-f-]{36}\.[a-z0-9]{1,5}$') then
        raise exception 'Attachment must be stored in this conversation folder';
      end if;

      select * into type_row
      from public.message_attachment_types
      where mime_type = new.attachment_type;
      if not found then
        raise exception 'Unsupported attachment type';
      end if;

      if lower(split_part(new.attachment_name, '.', array_length(string_to_array(new.attachment_name, '.'), 1)))
        <> all (type_row.extensions) then
        raise exception 'Attachment file extension does not match its type';
      end if;

      select
        objects.metadata ->> 'mimetype' as mime_type,
        (objects.metadata ->> 'size')::bigint as size
      into stored_object
      from storage.objects as objects
      where objects.bucket_id = 'message-attachments'
        and objects.name = new.attachment_path;
      if not found then
        raise exception 'Attachment has not been uploaded';
      end if;

      if stored_object.mime_type is distinct from new.attachment_type
        or stored_object.size is distinct from new.attachment_size then
        raise exception 'Attachment details do not match the uploaded file';
      end if;
      if stored_object.size > type_row.max_bytes then
        raise exception 'Attachment is larger than the % limit', type_row.kind;
      end if;
    end if;
  elsif new.conversation_id is distinct from old.conversation_id
    or new.sender_id is distinct from old.sender_id
    or new.body is distinct from old.body
    or new.created_at is distinct from old.created_at
    or new.attachment_path is distinct from old.attachment_path
    or new.attachment_name is distinct from old.attachment_name
    or new.attachment_type is distinct from old.attachment_type
    or new.attachment_size is distinct from old.attachment_size then
    raise exception 'Messages can only be marked read by their recipient';
  elsif (select auth.uid()) is null then
    -- Server-side maintenance (email notification bookkeeping) never changes read state.
    if new.read_at is distinct from old.read_at then
      raise exception 'Messages can only be marked read by their recipient';
    end if;
  elsif new.email_claimed_at is distinct from old.email_claimed_at
    or new.email_notified_at is distinct from old.email_notified_at
    or new.email_attempts is distinct from old.email_attempts
    or old.read_at is not null
    or new.read_at is null
    or new.sender_id = (select auth.uid()) then
    raise exception 'Messages can only be marked read by their recipient';
  else
    new.read_at := now();
  end if;

  return new;
end;
$$;

revoke all on function public.validate_messaging_message() from public, anon, authenticated;

-- Messages that already exist were sent before email notifications existed; never email them.
-- (Runs after the trigger above is replaced: the base trigger rejects updates that do not mark read.)
update public.messages set email_notified_at = now() where email_notified_at is null;

-- Clients may not set bookkeeping columns on insert.
revoke insert on public.messages from authenticated;
grant insert (conversation_id, sender_id, body, attachment_path, attachment_name, attachment_type, attachment_size)
  on public.messages to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime delivery of new messages and read receipts (RLS still applies).
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
    ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- Email notification preferences (a missing row means notifications are enabled).
-- ---------------------------------------------------------------------------
create table public.message_notification_preferences (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  email_enabled boolean not null default true,
  -- Only messages sent at or after this moment are emailed. It moves forward only when emails are
  -- switched from off to on, so messages sent while disabled are never emailed afterwards, while
  -- every message sent after (re-)enabling stays eligible.
  email_enabled_since timestamptz not null default '-infinity',
  updated_at timestamptz not null default now()
);

alter table public.message_notification_preferences enable row level security;

create policy "Users can read their message email preference"
  on public.message_notification_preferences
  for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can create their message email preference"
  on public.message_notification_preferences
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users can update their message email preference"
  on public.message_notification_preferences
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create function public.touch_message_notification_preferences()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.email_enabled_since := case when new.email_enabled then '-infinity'::timestamptz else now() end;
  elsif new.email_enabled and not old.email_enabled then
    new.email_enabled_since := now();
  else
    new.email_enabled_since := old.email_enabled_since;
  end if;
  return new;
end;
$$;

create trigger touch_message_notification_preferences
  before insert or update on public.message_notification_preferences
  for each row execute function public.touch_message_notification_preferences();

revoke all on function public.touch_message_notification_preferences() from public, anon, authenticated;
revoke all on public.message_notification_preferences from anon, authenticated, public;
grant select on public.message_notification_preferences to authenticated;
grant insert (user_id, email_enabled) on public.message_notification_preferences to authenticated;
grant update (email_enabled) on public.message_notification_preferences to authenticated;

-- ---------------------------------------------------------------------------
-- Delayed email notification functions. Only the service role (Edge Function) may call them.
-- ---------------------------------------------------------------------------
-- Claims every unread, un-notified message of a conversation/recipient once the oldest eligible
-- one is older than `delay`, so several messages are grouped into one email (one row is returned
-- per message; callers group by conversation_id + recipient_id). Rules:
--   * read messages and messages of bids that are no longer accepted are never claimed
--   * messages sent while the recipient had emails disabled are never claimed
--   * claims are serialized with an advisory lock, so concurrent runs cannot claim the same rows
--   * a claim expires after `claim_timeout` so a crashed run is retried; failed sends are retried
--     at most `max_attempts` times
create function public.claim_message_email_batches(
  delay interval default interval '5 minutes',
  claim_timeout interval default interval '15 minutes',
  max_attempts smallint default 5
)
returns table (
  message_id uuid,
  conversation_id uuid,
  bid_id uuid,
  recipient_id uuid,
  recipient_email text,
  sender_name text,
  campaign_title text
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform pg_advisory_xact_lock(hashtextextended('claim_message_email_batches', 0));

  return query
  with candidates as (
    select
      messages.id as message_id,
      messages.conversation_id,
      conversations.bid_id,
      messages.sender_id,
      messages.created_at,
      campaigns.title as campaign_title,
      (messages.sender_id = bids.creator_id) as sent_by_creator,
      case when messages.sender_id = bids.creator_id then campaigns.brand_id else bids.creator_id end
        as recipient_id
    from public.messages
    join public.conversations on conversations.id = messages.conversation_id
    join public.bids on bids.id = conversations.bid_id
    join public.campaigns on campaigns.id = bids.campaign_id
    where messages.read_at is null
      and messages.email_notified_at is null
      and messages.email_attempts < max_attempts
      and (messages.email_claimed_at is null or messages.email_claimed_at < now() - claim_timeout)
      and bids.status = 'accepted'
  ), eligible as (
    select candidates.*, users.email::text as recipient_email
    from candidates
    join auth.users users on users.id = candidates.recipient_id and users.email is not null
    where not exists (
      select 1
      from public.message_notification_preferences preferences
      where preferences.user_id = candidates.recipient_id
        and (not preferences.email_enabled or candidates.created_at < preferences.email_enabled_since)
    )
  ), due as (
    select distinct eligible.conversation_id, eligible.recipient_id
    from eligible
    where eligible.created_at <= now() - delay
  ), claimed as (
    update public.messages
    set email_claimed_at = now()
    from eligible
    join due using (conversation_id, recipient_id)
    where messages.id = eligible.message_id
      and messages.read_at is null
      and messages.email_notified_at is null
      and (messages.email_claimed_at is null or messages.email_claimed_at < now() - claim_timeout)
    returning messages.id
  )
  select
    eligible.message_id,
    eligible.conversation_id,
    eligible.bid_id,
    eligible.recipient_id,
    eligible.recipient_email,
    coalesce(
      case when eligible.sent_by_creator
        then (select creator_profiles.display_name from public.creator_profiles where creator_profiles.id = eligible.sender_id)
        else (select brand_profiles.company_name from public.brand_profiles where brand_profiles.id = eligible.sender_id)
      end,
      'A CreatorBid user'
    ),
    eligible.campaign_title
  from claimed
  join eligible on eligible.message_id = claimed.id;
end;
$$;

-- Marks a batch as emailed. Messages read in the meantime are still marked so they are not retried.
create function public.complete_message_email_batch(message_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.messages
  set email_notified_at = now()
  where id = any (message_ids) and email_notified_at is null;
$$;

-- Releases a failed batch for retry (counts an attempt).
create function public.release_message_email_claim(message_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.messages
  set email_claimed_at = null,
      email_attempts = email_attempts + 1
  where id = any (message_ids) and email_notified_at is null;
$$;

revoke all on function public.claim_message_email_batches(interval, interval, smallint) from public, anon, authenticated;
revoke all on function public.complete_message_email_batch(uuid[]) from public, anon, authenticated;
revoke all on function public.release_message_email_claim(uuid[]) from public, anon, authenticated;
grant execute on function public.claim_message_email_batches(interval, interval, smallint) to service_role;
grant execute on function public.complete_message_email_batch(uuid[]) to service_role;
grant execute on function public.release_message_email_claim(uuid[]) to service_role;

notify pgrst, 'reload schema';
