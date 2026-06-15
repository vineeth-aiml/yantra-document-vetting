#!/usr/bin/env bash
set -euo pipefail
CPU_NODE=${CPU_NODE:-belvm1}
GPU_NODE=${GPU_NODE:-belvm2}
kubectl label node "$CPU_NODE" yantra.nodepool=cpu --overwrite
kubectl label node "$GPU_NODE" yantra.nodepool=gpu --overwrite
kubectl get nodes --show-labels | grep -E "yantra.nodepool|NAME"
