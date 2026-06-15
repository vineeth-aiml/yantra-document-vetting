#!/usr/bin/env bash
set -euo pipefail
DUMP_FILE=${1:?Usage: ./scripts/08_restore_db.sh yantra_YYYYMMDD_HHMMSS.dump}
kubectl cp "$DUMP_FILE" yantra/postgres-0:/tmp/restore.dump
kubectl exec -n yantra statefulset/postgres -- sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists /tmp/restore.dump'
