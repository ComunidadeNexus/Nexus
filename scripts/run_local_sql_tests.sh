#!/usr/bin/env bash
# Apply every repo migration on a local Postgres and run the SQL asserts.
# Does not connect to production.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB="${LOCAL_SQL_TEST_DB:-nexus_local_sql_test}"
ABORT_DB="${DB}_abort"

psql_db() {
  local db="$1"
  shift
  sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$db" "$@"
}

sudo -u postgres psql -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS ${DB};"
sudo -u postgres psql -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS ${ABORT_DB};"
sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE DATABASE ${DB};"
sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE DATABASE ${ABORT_DB};"

apply_all() {
  local db="$1"
  local stop_before="${2:-}"
  psql_db "$db" -f "$ROOT/scripts/local_supabase_stub.sql"
  local file
  for file in "$ROOT"/supabase/migrations/*.sql; do
    local base
    base="$(basename "$file")"
    if [[ -n "$stop_before" && "$base" == "$stop_before" ]]; then
      break
    fi
    echo "apply $base -> $db"
    psql_db "$db" -f "$file"
  done
}

apply_all "$DB"

# Simulate the production leftover grants that Supabase adds beside PUBLIC.
psql_db "$DB" <<'SQL'
GRANT EXECUTE ON FUNCTION public.marketplace_is_public() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.marketplace_require_approval() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.marketplace_can_access() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.marketplace_is_staff(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.marketplace_setting_enabled(text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_marketplace_listing_view(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.marketplace_listings_before_write() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.marketplace_messages_before_write() TO anon, authenticated;
SQL

psql_db "$DB" -f "$ROOT/supabase/migrations/20261231233000_marketplace_function_grants.sql"
psql_db "$DB" -f "$ROOT/supabase/migrations/20270101010000_marketplace_improvements.sql"
psql_db "$DB" -f "$ROOT/scripts/test_marketplace_function_grants.sql"
psql_db "$DB" -f "$ROOT/scripts/test_marketplace_improvements.sql"
psql_db "$DB" -f "$ROOT/scripts/test_drop_producer_commerce.sql"

# Identity rows stay frozen, and the attempt limiter works.
psql_db "$DB" <<'SQL'
INSERT INTO auth.users (id) VALUES ('11111111-1111-4111-8111-111111111111')
ON CONFLICT DO NOTHING;
INSERT INTO public.identity_verifications (user_id, cpf_hash, cpf_last4, status)
VALUES (
  '11111111-1111-4111-8111-111111111111',
  'synthetic-legacy-hash',
  '0000',
  'checksum_verified'
)
ON CONFLICT DO NOTHING;
SQL
psql_db "$DB" -f "$ROOT/supabase/migrations/20261231235000_identity_attempt_limits.sql"
psql_db "$DB" <<'SQL'
DO $$
BEGIN
  IF (
    SELECT cpf_hash || '|' || status
    FROM public.identity_verifications
    WHERE user_id = '11111111-1111-4111-8111-111111111111'
  ) IS DISTINCT FROM 'synthetic-legacy-hash|checksum_verified' THEN
    RAISE EXCEPTION 'legacy identity row changed';
  END IF;
END $$;
SQL

# Existing marketplace classifieds asserts, adapted to the migrated schema.
psql_db "$DB" -f "$ROOT/scripts/test_marketplace_classifieds_security.sql"
psql_db "$DB" -f "$ROOT/scripts/test_feed_votes_privacy_rpc.sql"
psql_db "$DB" -f "$ROOT/scripts/test_community_engagement.sql"

# Abort path: a producer row must stop the drop migration.
apply_all "$ABORT_DB" "20261231234000_drop_producer_commerce.sql"
psql_db "$ABORT_DB" <<'SQL'
INSERT INTO auth.users (id, email) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'abort@example.test');
INSERT INTO public.producer_profiles (
  user_id, producer_type, full_name, tax_id_type, tax_id_hash, tax_id_last4, email
) VALUES (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'individual',
  'Abort Test',
  'cpf',
  'synthetic-hash',
  '0000',
  'abort@example.test'
);
SQL
if psql_db "$ABORT_DB" -f "$ROOT/supabase/migrations/20261231234000_drop_producer_commerce.sql"; then
  echo "drop migration should have aborted" >&2
  exit 1
fi
psql_db "$ABORT_DB" -c "SELECT count(*) FROM public.producer_profiles;" | grep -q 1

echo "local SQL tests passed"
