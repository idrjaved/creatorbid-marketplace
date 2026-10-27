-- Data that exists before 20261027200000_messaging_enhancements.sql is applied.
\set ON_ERROR_STOP on
\set BRAND '00000000-0000-0000-0000-00000000000b'
\set CREATOR '00000000-0000-0000-0000-00000000000c'
\set OTHER '00000000-0000-0000-0000-00000000000d'
\set CONV '00000000-0000-0000-0000-0000000000c1'
\set BID '00000000-0000-0000-0000-0000000000b1'

-- Fixtures: a brand, two creators, one accepted bid and its conversation.
insert into auth.users values (:'BRAND', 'brand@example.com'), (:'CREATOR', 'creator@example.com'), (:'OTHER', 'other@example.com');
insert into public.profiles values (:'BRAND', 'brand'), (:'CREATOR', 'creator'), (:'OTHER', 'creator');
insert into public.creator_profiles values (:'CREATOR', 'Cara');
insert into public.brand_profiles values (:'BRAND', 'Acme');
insert into public.campaigns values ('00000000-0000-0000-0000-0000000000a1', :'BRAND', 'Summer');
insert into public.bids values (:'BID', '00000000-0000-0000-0000-0000000000a1', :'CREATOR', 'accepted');
insert into public.conversations (id, bid_id) values (:'CONV', :'BID');
-- A message created under the base migration, before the enhancements exist.
set session_replication_role = replica;
insert into public.messages (conversation_id, sender_id, body, created_at)
  values (:'CONV', :'CREATOR', 'legacy unread', now() - interval '1 day');
set session_replication_role = origin;

