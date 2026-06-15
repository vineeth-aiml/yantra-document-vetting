#!/usr/bin/env bash
set -euo pipefail
ROLE=${1:-all}
VERSION=${2:-v1}
IMAGE_DIR=${IMAGE_DIR:-./dist-images}
import_image() {
  local tar_file="$1"
  if command -v ctr >/dev/null 2>&1; then
    ctr -n k8s.io images import "$tar_file"
  elif command -v k3s >/dev/null 2>&1; then
    k3s ctr images import "$tar_file"
  elif command -v microk8s >/dev/null 2>&1; then
    microk8s ctr images import "$tar_file"
  else
    echo "No ctr/k3s/microk8s containerd CLI found" >&2
    exit 1
  fi
}
case "$ROLE" in
  cpu)
    import_image "$IMAGE_DIR/yantra-frontend-${VERSION}.tar"
    import_image "$IMAGE_DIR/postgres-16-alpine.tar"
    ;;
  gpu)
    import_image "$IMAGE_DIR/yantra-ocr-gpu-${VERSION}.tar"
    ;;
  all)
    import_image "$IMAGE_DIR/yantra-frontend-${VERSION}.tar"
    import_image "$IMAGE_DIR/yantra-ocr-gpu-${VERSION}.tar"
    import_image "$IMAGE_DIR/postgres-16-alpine.tar"
    ;;
  *) echo "ROLE must be cpu, gpu, or all" >&2; exit 2;;
esac
if command -v crictl >/dev/null 2>&1; then
  crictl images | grep -E 'yantra|postgres' || true
else
  ctr -n k8s.io images list | grep -E 'yantra|postgres' || true
fi
