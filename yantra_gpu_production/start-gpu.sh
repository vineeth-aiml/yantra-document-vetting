#!/usr/bin/env bash
set -euo pipefail

cd /app

if [[ "${REQUIRE_CUDA:-false}" =~ ^(1|true|TRUE|yes|YES)$ ]]; then
  python3 - <<'PYCUDA'
import sys
import torch
if not torch.cuda.is_available():
    print("ERROR: REQUIRE_CUDA=true but torch.cuda.is_available() is false.", file=sys.stderr)
    sys.exit(12)
print("CUDA OK:", torch.cuda.get_device_name(0))
PYCUDA
fi

if [[ "${OCR_MODE:-gemma}" == "gemma" ]]; then
  python3 /app/download_model.py
fi

exec uvicorn OCR_GPU:app --host 0.0.0.0 --port 8000 --workers 1
