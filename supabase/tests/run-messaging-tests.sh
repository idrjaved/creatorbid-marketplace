#!/usr/bin/env bash
# Runs the messaging SQL tests against a scratch PostgreSQL 15+ server (never a real Supabase project).
# Usage: PGHOST=... PGPORT=... PGUSER=... ./supabase/tests/run-messaging-tests.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB="messaging_test_$$"
export PGOPTIONS="${PGOPTIONS:-} -c client_min_messages=warning"
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/stub_supabase.sql
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f migrations/20261027190000_accepted_bid_messaging.sql
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/seed_legacy.sql
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f migrations/20261027200000_messaging_enhancements.sql
psql -X -v ON_ERROR_STOP=1 -d "$DB" -f tests/messaging_email_notifications.sql 2>&1 | grep -E "^(psql:|ERROR|ALL TESTS|.*ok - )" || true
psql -X -tA -v ON_ERROR_STOP=1 -d "$DB" -c "select 1" >/dev/null

# Concurrency: two overlapping claim runs must never return the same message.
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" <<'SQL'
insert into auth.users values ('00000000-0000-0000-0000-0000000000e1','a@example.com'),('00000000-0000-0000-0000-0000000000e2','b@example.com');
insert into public.profiles values ('00000000-0000-0000-0000-0000000000e1','brand'),('00000000-0000-0000-0000-0000000000e2','creator');
insert into public.campaigns values ('00000000-0000-0000-0000-0000000000e3','00000000-0000-0000-0000-0000000000e1','Race');
insert into public.bids values ('00000000-0000-0000-0000-0000000000e4','00000000-0000-0000-0000-0000000000e3','00000000-0000-0000-0000-0000000000e2','accepted');
insert into public.conversations (id, bid_id) values ('00000000-0000-0000-0000-0000000000e5','00000000-0000-0000-0000-0000000000e4');
set session_replication_role = replica;
insert into public.messages (conversation_id, sender_id, body, created_at)
  select '00000000-0000-0000-0000-0000000000e5','00000000-0000-0000-0000-0000000000e2','m'||g, now() - interval '10 minutes' from generate_series(1,200) g;
SQL
# The first runner holds its transaction open so the others start while its claims are uncommitted.
claim_sql="select message_id from public.claim_message_email_batches() where conversation_id = '00000000-0000-0000-0000-0000000000e5'"
psql -X -tA -d "$DB" > "/tmp/claim_$$_1.txt" <<SQL &
begin; set local role service_role; $claim_sql; select pg_sleep(1.5); commit;
SQL
sleep 0.5
for n in 2 3 4; do
  psql -X -tA -d "$DB" -c "set role service_role; $claim_sql" > "/tmp/claim_$$_$n.txt" &
done
wait
total=$(cat /tmp/claim_$$_*.txt | grep -Ec '^[0-9a-f-]{36}$' || true)
distinct=$(cat /tmp/claim_$$_*.txt | grep -E '^[0-9a-f-]{36}$' | sort -u | wc -l)
rm -f /tmp/claim_$$_*.txt
echo "concurrent claims: total=$total distinct=$distinct"
[ "$total" = 200 ] && [ "$distinct" = 200 ] || { echo "FAILED: concurrent claims overlapped"; exit 1; }
echo "CONCURRENCY OK"
