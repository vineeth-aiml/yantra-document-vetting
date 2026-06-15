#!/usr/bin/env bash
set -euo pipefail
VERSION=${1:-v1}
mkdir -p dist-images
docker build -f Dockerfile.ocr.gpu -t yantra-ocr-gpu:${VERSION} .
docker build -f Dockerfile.frontend -t yantra-frontend:${VERSION} .
docker pull postgres:16-alpine
docker save -o dist-images/yantra-ocr-gpu-${VERSION}.tar yantra-ocr-gpu:${VERSION}
docker save -o dist-images/yantra-frontend-${VERSION}.tar yantra-frontend:${VERSION}
docker save -o dist-images/postgres-16-alpine.tar postgres:16-alpine
ls -lh dist-images
