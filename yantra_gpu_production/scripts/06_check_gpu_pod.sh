#!/usr/bin/env bash
set -euo pipefail
kubectl get pods -n yantra -o wide
POD=$(kubectl get pod -n yantra -l app=yantra-ocr -o jsonpath='{.items[0].metadata.name}')
kubectl logs -n yantra "$POD" --tail=120
kubectl exec -n yantra "$POD" -- nvidia-smi
