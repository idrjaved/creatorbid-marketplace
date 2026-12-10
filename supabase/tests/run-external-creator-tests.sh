#!/usr/bin/env bash
# Only a disposable, network-isolated PostgreSQL container. Never reads Supabase credentials.
set -euo pipefail
cd "$(dirname "$0")/../.."
docker info >/dev/null
container=$(docker run --rm -d --network none \
  -e POSTGRES_HOST_AUTH_METHOD=trust postgres:15-alpine)
trap 'docker rm -f "$container" >/dev/null' EXIT
ready=false
for _ in {1..60}; do
  if docker exec "$container" pg_isready -U postgres >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 1
done
if [ "$ready" != true ]; then
  docker logs "$container"
  exit 1
fi
docker cp supabase "$container:/tests" >/dev/null
for file in \
  tests/stub_supabase.sql \
  tests/creator_directory_fixture.sql \
  migrations/20261028190000_creator_directory_rpc.sql \
  migrations/20261029100000_saved_creators_and_shortlists.sql \
  tests/supabase_role_sim.sql; do
  docker exec "$container" psql -X -q -U postgres -v ON_ERROR_STOP=1 -f "/tests/$file"
done
# The foundation migration must not depend on superuser powers (Supabase's SQL
# Editor runs as a non-superuser CREATEROLE role), so apply it as the simulation role.
docker exec "$container" psql -X -q -U postgres -v ON_ERROR_STOP=1 \
  -c 'set role supabase_postgres_sim' \
  -f /tests/migrations/20261029110000_external_creator_foundation.sql
docker exec "$container" psql -X -q -U postgres -v ON_ERROR_STOP=1 \
  -f /tests/tests/external_creator_foundation.sql
echo "External creator foundation SQL tests passed"
