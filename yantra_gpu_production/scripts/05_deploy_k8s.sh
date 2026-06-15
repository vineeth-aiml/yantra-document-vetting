#!/usr/bin/env bash
set -euo pipefail
kubectl apply -f k8s-bel-gpu/00-namespace.yaml
# Create real secret first: ./scripts/04_create_secret.sh
kubectl apply -f k8s-bel-gpu/02-storage-static-local-pv.yaml
kubectl apply -f k8s-bel-gpu/03-postgres-statefulset.yaml
kubectl wait --for=condition=ready pod -l app=postgres -n yantra --timeout=180s
kubectl delete job yantra-db-migration -n yantra --ignore-not-found
kubectl apply -f k8s-bel-gpu/08-migration-job.yaml
kubectl wait --for=condition=complete job/yantra-db-migration -n yantra --timeout=180s
kubectl apply -f k8s-bel-gpu/04-ocr-deployment-gpu.yaml
kubectl apply -f k8s-bel-gpu/05-frontend-deployment.yaml
kubectl apply -f k8s-bel-gpu/06-ingress-nginx.yaml
kubectl apply -f k8s-bel-gpu/09-db-backup-cronjob.yaml
kubectl get pods,svc,ingress,pvc -n yantra -o wide
