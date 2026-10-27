-- Apply this migration manually in the Supabase SQL editor before deploying the messaging UI.
-- Conversations are tied to one bid and only its accepted-bid participants can access them.

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  bid_id uuid not null unique references public.bids(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index messages_conversation_created_at_idx
  on public.messages (conversation_id, created_at);
create index messages_unread_idx
  on public.messages (conversation_id, sender_id)
  where read_at is null;

alter table public.conversations enable row level security;
alter table public.messages enable row level security;

create policy "Participants can read accepted bid conversations"
  on public.conversations
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.bids
      join public.campaigns on campaigns.id = bids.campaign_id
      join public.profiles on profiles.id = (select auth.uid())
      where bids.id = conversations.bid_id
        and bids.status = 'accepted'
        and (
          (profiles.role = 'creator' and bids.creator_id = (select auth.uid()))
          or (profiles.role = 'brand' and campaigns.brand_id = (select auth.uid()))
        )
    )
  );

create policy "Participants can create accepted bid conversations"
  on public.conversations
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.bids
      join public.campaigns on campaigns.id = bids.campaign_id
      join public.profiles on profiles.id = (select auth.uid())
      where bids.id = conversations.bid_id
        and bids.status = 'accepted'
        and (
          (profiles.role = 'creator' and bids.creator_id = (select auth.uid()))
          or (profiles.role = 'brand' and campaigns.brand_id = (select auth.uid()))
        )
    )
  );

create policy "Participants can read accepted bid messages"
  on public.messages
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.conversations
      join public.bids on bids.id = conversations.bid_id
      join public.campaigns on campaigns.id = bids.campaign_id
      join public.profiles on profiles.id = (select auth.uid())
      where conversations.id = messages.conversation_id
        and bids.status = 'accepted'
        and (
          (profiles.role = 'creator' and bids.creator_id = (select auth.uid()))
          or (profiles.role = 'brand' and campaigns.brand_id = (select auth.uid()))
        )
    )
  );

create policy "Participants can send accepted bid messages"
  on public.messages
  for insert
  to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1
      from public.conversations
      join public.bids on bids.id = conversations.bid_id
      join public.campaigns on campaigns.id = bids.campaign_id
      join public.profiles on profiles.id = (select auth.uid())
      where conversations.id = messages.conversation_id
        and bids.status = 'accepted'
        and (
          (profiles.role = 'creator' and bids.creator_id = (select auth.uid()))
          or (profiles.role = 'brand' and campaigns.brand_id = (select auth.uid()))
        )
    )
  );

create policy "Recipients can mark accepted bid messages read"
  on public.messages
  for update
  to authenticated
  using (
    sender_id <> (select auth.uid())
    and read_at is null
    and exists (
      select 1
      from public.conversations
      join public.bids on bids.id = conversations.bid_id
      join public.campaigns on campaigns.id = bids.campaign_id
      join public.profiles on profiles.id = (select auth.uid())
      where conversations.id = messages.conversation_id
        and bids.status = 'accepted'
        and (
          (profiles.role = 'creator' and bids.creator_id = (select auth.uid()))
          or (profiles.role = 'brand' and campaigns.brand_id = (select auth.uid()))
        )
    )
  )
  with check (
    sender_id <> (select auth.uid())
    and read_at is not null
    and exists (
      select 1
      from public.conversations
      join public.bids on bids.id = conversations.bid_id
      join public.campaigns on campaigns.id = bids.campaign_id
      join public.profiles on profiles.id = (select auth.uid())
      where conversations.id = messages.conversation_id
        and bids.status = 'accepted'
        and (
          (profiles.role = 'creator' and bids.creator_id = (select auth.uid()))
          or (profiles.role = 'brand' and campaigns.brand_id = (select auth.uid()))
        )
    )
  );

create function public.validate_messaging_message()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.sender_id is distinct from (select auth.uid()) then
      raise exception 'Message sender must match the authenticated user';
    end if;
    if new.read_at is not null then
      raise exception 'New messages cannot be marked read';
    end if;
    new.created_at := now();
  elsif new.conversation_id is distinct from old.conversation_id
    or new.sender_id is distinct from old.sender_id
    or new.body is distinct from old.body
    or new.created_at is distinct from old.created_at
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

create trigger validate_messaging_message
  before insert or update on public.messages
  for each row execute function public.validate_messaging_message();

revoke all on function public.validate_messaging_message() from public, anon, authenticated;

revoke all on public.conversations, public.messages from anon, authenticated, public;
grant select, insert on public.conversations to authenticated;
grant select, insert on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;

notify pgrst, 'reload schema';
