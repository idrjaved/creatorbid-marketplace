-- Run by supabase/tests/run-messaging-tests.sh on a scratch database. Any failed assertion aborts.
\set ON_ERROR_STOP on
\set BRAND '00000000-0000-0000-0000-00000000000b'
\set CREATOR '00000000-0000-0000-0000-00000000000c'
\set OTHER '00000000-0000-0000-0000-00000000000d'
\set CONV '00000000-0000-0000-0000-0000000000c1'
\set BID '00000000-0000-0000-0000-0000000000b1'

create function pg_temp.assert(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FAILED: %', label; end if;
  raise notice 'ok - %', label;
end $$;

create function pg_temp.claim_count() returns int language plpgsql as $$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', '', false);
  set local role service_role;
  select count(*) into n from public.claim_message_email_batches();
  reset role;
  return n;
end $$;

create function pg_temp.as_user(uid text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid, false)
$$;

-- Helper to insert an "old" message as the creator (sent to the brand).
create function pg_temp.send(body text, age interval) returns uuid language plpgsql as $$
declare new_id uuid;
begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
  insert into public.messages (conversation_id, body) values ('00000000-0000-0000-0000-0000000000c1', body) returning id into new_id;
  reset role;
  perform set_config('request.jwt.claim.sub', '', false);
  perform set_config('session_replication_role', 'replica', false);
  update public.messages set created_at = now() - age where id = new_id;
  perform set_config('session_replication_role', 'origin', false);
  return new_id;
end $$;

-- 0. Migration safety: messages that existed before are backfilled as notified.
select pg_temp.assert(
  (select count(*) > 0 and bool_and(email_notified_at is not null) from public.messages where body = 'legacy unread'), 'pre-existing messages are never emailed');

-- 1. Not due yet.
select pg_temp.send('fresh', interval '1 minute') as fresh \gset
select pg_temp.assert(pg_temp.claim_count() = 0, 'messages younger than the delay are not claimed');

-- 2. Grouping: an old and a fresh unread message are claimed together, with sender/campaign data.
select pg_temp.send('old', interval '6 minutes') as old \gset
set role service_role;
create temp table batch as select * from public.claim_message_email_batches();
reset role;
select pg_temp.assert((select count(*) from batch) = 2, 'multiple unread messages are claimed as one batch');
select pg_temp.assert((select count(distinct (conversation_id, recipient_id)) from batch) = 1, 'batch has one conversation/recipient');
select pg_temp.assert((select bool_and(recipient_email = 'brand@example.com' and sender_name = 'Cara' and campaign_title = 'Summer') from batch), 'batch has sender, campaign and recipient');
drop table batch;

-- 3. Already claimed rows are not claimed again; failed send is released and retried.
select pg_temp.assert(pg_temp.claim_count() = 0, 'claimed messages are not claimed twice');
set role service_role;
select public.release_message_email_claim(array[:'old'::uuid, :'fresh'::uuid]);
reset role;
select pg_temp.assert(pg_temp.claim_count() = 2, 'released messages are retried');

-- 4. Stale claims (crashed run) become claimable again after the timeout.
set session_replication_role = replica;
update public.messages set email_claimed_at = now() - interval '20 minutes' where id in (:'old', :'fresh');
set session_replication_role = origin;
select pg_temp.assert(pg_temp.claim_count() = 2, 'expired claims are retried');

-- 5. Retries stop after max attempts.
set role service_role;
select public.release_message_email_claim(array[:'old'::uuid, :'fresh'::uuid]) from generate_series(1, 3);
reset role;
select pg_temp.assert(pg_temp.claim_count() = 2, 'fifth attempt is still allowed');
set role service_role;
select public.release_message_email_claim(array[:'old'::uuid, :'fresh'::uuid]);
reset role;
select pg_temp.assert(pg_temp.claim_count() = 0, 'messages stop being retried after max attempts');

-- 6. Completed batches are never emailed again.
set role service_role;
select public.complete_message_email_batch(array[:'old'::uuid, :'fresh'::uuid]);
reset role;
select pg_temp.assert(pg_temp.claim_count() = 0, 'emailed messages are not emailed again');

-- 7. Read messages are never emailed.
select pg_temp.send('will be read', interval '10 minutes') as read_me \gset
select pg_temp.as_user(:'BRAND');
set role authenticated;
update public.messages set read_at = now() where id = :'read_me';
reset role;
select pg_temp.assert(pg_temp.claim_count() = 0, 'read messages are not emailed');

-- 9. Preferences: disabled -> nothing; re-enabled -> only messages sent afterwards.
select pg_temp.as_user(:'BRAND');
set role authenticated;
insert into public.message_notification_preferences (email_enabled) values (false);
reset role;
select pg_temp.send('while disabled', interval '10 minutes') as disabled_msg \gset
select pg_temp.assert(pg_temp.claim_count() = 0, 'disabled recipients are not emailed');

select pg_temp.as_user(:'BRAND');
set role authenticated;
update public.message_notification_preferences set email_enabled = true;
reset role;
select pg_temp.assert(pg_temp.claim_count() = 0, 'messages sent while disabled are not emailed after re-enabling');

-- A message sent after re-enabling is eligible (the timestamps are ordered by the trigger, so age it
-- relative to the re-enable moment instead of the wall clock).
set session_replication_role = replica;
update public.message_notification_preferences set email_enabled_since = now() - interval '8 minutes';
set session_replication_role = origin;
select pg_temp.send('after re-enable', interval '6 minutes') as after_msg \gset
select pg_temp.assert(pg_temp.claim_count() = 1, 'new unread messages are eligible after re-enabling');
set role service_role;
select public.complete_message_email_batch(array[:'after_msg'::uuid]);
reset role;

-- Toggling "enabled" -> "enabled" must not suppress pending messages.
select pg_temp.send('pending during no-op update', interval '6 minutes') as noop_msg \gset
select pg_temp.as_user(:'BRAND');
set role authenticated;
update public.message_notification_preferences set email_enabled = true;
reset role;
select pg_temp.assert(pg_temp.claim_count() = 1, 'saving an unchanged preference keeps pending messages eligible');
set role service_role;
select public.complete_message_email_batch(array[:'noop_msg'::uuid]);
reset role;

-- 10. Bids that are no longer accepted are skipped.
select pg_temp.send('after revoke', interval '6 minutes') as revoked_msg \gset
update public.bids set status = 'rejected';
select pg_temp.assert(pg_temp.claim_count() = 0, 'rejected bids are not emailed');
update public.bids set status = 'accepted';
select pg_temp.assert(pg_temp.claim_count() = 1, 'accepted bids are emailed');
set role service_role;
select public.complete_message_email_batch(array[:'revoked_msg'::uuid]);
reset role;

-- 11. Recipients without an email address are skipped, not stuck in a claimed state.
update auth.users set email = null where id = :'BRAND';
select pg_temp.send('no email', interval '6 minutes') as noemail_msg \gset
select pg_temp.assert(pg_temp.claim_count() = 0, 'recipients without email are not claimed');
select pg_temp.assert((select email_claimed_at is null from public.messages where id = :'noemail_msg'), 'unemailable messages stay unclaimed');
update auth.users set email = 'brand@example.com' where id = :'BRAND';

-- 12. Security: clients cannot call the email functions or touch bookkeeping columns.
set role authenticated;
select pg_temp.as_user(:'BRAND');
do $$ begin perform public.claim_message_email_batches(); raise exception 'FAILED: authenticated can claim'; exception when insufficient_privilege then null; end $$;
do $$ begin perform public.complete_message_email_batch(array[]::uuid[]); raise exception 'FAILED: authenticated can complete'; exception when insufficient_privilege then null; end $$;
do $$ begin update public.messages set email_notified_at = now(); raise exception 'FAILED: authenticated can set email_notified_at'; exception when insufficient_privilege then null; end $$;
do $$ begin insert into public.messages (conversation_id, body, email_notified_at) values ('00000000-0000-0000-0000-0000000000c1', 'x', now()); raise exception 'FAILED: insert with email_notified_at'; exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.assert(true, 'clients cannot call email functions or set bookkeeping columns');

-- 13. Existing messaging policies: outsiders see nothing; participants can read; senders cannot self-read.
select pg_temp.as_user(:'OTHER');
set role authenticated;
select pg_temp.assert((select count(*) from public.messages) = 0, 'unrelated users cannot read messages');
select pg_temp.assert(not public.can_access_message_attachment(:'CONV' || '/00000000-0000-0000-0000-0000000000f1.pdf'), 'unrelated users cannot access attachments');
reset role;
select pg_temp.as_user(:'CREATOR');
set role authenticated;
select pg_temp.assert((select count(*) from public.messages) > 0, 'participants can read messages');
update public.messages set read_at = now() where sender_id = :'CREATOR';
reset role;
select pg_temp.assert(not exists (select 1 from public.messages where sender_id = :'CREATOR' and read_at is not null and id <> :'read_me'), 'senders cannot mark their own messages read');

\echo ALL TESTS PASSED
