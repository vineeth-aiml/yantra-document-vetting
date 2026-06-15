#!/usr/bin/env bash
set -euo pipefail
TS=$(date +%Y%m%d_%H%M%S)
kubectl exec -n yantra statefulset/postgres -- sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "yantra_${TS}.dump"
kubectl exec -n yantra statefulset/postgres -- sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --schema-only' > "yantra_schema_${TS}.sql"
ls -lh yantra_${TS}.dump yantra_schema_${TS}.sql
