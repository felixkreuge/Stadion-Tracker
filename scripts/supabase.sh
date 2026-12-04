#!/usr/bin/env bash
# Kleine Helfer für die Supabase Management API (ohne Supabase-CLI).
# Benötigt: SUPABASE_ACCESS_TOKEN (Umgebungsvariable) oder ein Network-Secret für api.supabase.com.
#   scripts/supabase.sh sql "select 1"
#   scripts/supabase.sh migrate supabase/migrations/0005_openligadb.sql
#   scripts/supabase.sh deploy sync-openligadb
set -euo pipefail

REF="${SUPABASE_PROJECT_REF:-gfylrkgmgsfvguymaqtu}"
API="https://api.supabase.com/v1/projects/$REF"
AUTH=()
# Ohne Variable übernimmt der Proxy das Network-Secret
if [[ -n "${SUPABASE_ACCESS_TOKEN:-}" ]]; then AUTH=(-H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN"); fi

json() { python3 -c 'import json,sys; print(json.dumps(dict(zip(sys.argv[1::2], sys.argv[2::2]))))' "$@"; }

case "${1:-}" in
  sql)
    json query "$2" | curl -sf "${AUTH[@]}" -H 'Content-Type: application/json' --data @- "$API/database/query"; echo ;;
  migrate)
    name="$(basename "$2" .sql)"
    json query "$(cat "$2")" name "$name" | curl -sf "${AUTH[@]}" -H 'Content-Type: application/json' --data @- "$API/database/migrations"
    echo "migriert: $name" ;;
  deploy)
    fn="$2"
    curl -sf "${AUTH[@]}" \
      -F "metadata={\"entrypoint_path\":\"index.ts\",\"name\":\"$fn\",\"verify_jwt\":false};type=application/json" \
      -F "file=@supabase/functions/$fn/index.ts;filename=index.ts" \
      "$API/functions/deploy?slug=$fn" >/dev/null
    echo "deployed: $fn" ;;
  *)
    sed -n '2,7p' "$0"; exit 1 ;;
esac
