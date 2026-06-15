#!/usr/bin/env bash
set -euo pipefail
: "${POSTGRES_DB:=yantra_db}"
: "${POSTGRES_USER:=yantra_user}"
: "${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD}"
: "${JWT_SECRET:?Set JWT_SECRET}"
: "${HF_TOKEN:=}"
kubectl create namespace yantra --dry-run=client -o yaml | kubectl apply -f -
kubectl create secret generic yantra-secrets -n yantra \
  --from-literal=postgres-db="$POSTGRES_DB" \
  --from-literal=postgres-user="$POSTGRES_USER" \
  --from-literal=postgres-password="$POSTGRES_PASSWORD" \
  --from-literal=jwt-secret="$JWT_SECRET" \
  --from-literal=hf-token="$HF_TOKEN" \
  --from-literal=database-url="postgresql+psycopg2://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB}" \
  --dry-run=client -o yaml | kubectl apply -f -
