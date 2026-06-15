# Yantra GPU Production Deployment for BEL/CDAC Kubernetes + containerd

This package is updated for the deployment style you described:

- Local build with Docker / Docker Compose GPU.
- Save images as `.tar` files.
- Copy `.tar` files to BEL VMs through VPN.
- Import images into Kubernetes containerd, not Docker Compose.
- Run pods through Kubernetes YAML.
- Frontend + PostgreSQL run on CPU node.
- OCR/Gemma backend runs on GPU node.
- PostgreSQL data, uploads, model cache and DB backups persist across pod restart and image recreation.
- Gemma/Hugging Face model downloads once into a persistent model volume when empty.

## Correct production architecture

```text
User Browser -> Ingress/NodePort -> Frontend Pod on CPU node -> /api -> OCR FastAPI + Gemma Pod on GPU node -> PostgreSQL Service -> PostgreSQL StatefulSet on CPU node + retained PV
```

Do not run `docker compose up` on BELVM2 for production Kubernetes. In Kubernetes, containerd stores images and Kubernetes starts the containers.

## Hostname/port rules

Inside Kubernetes code/YAML, do not use VM IPs for internal services. Use service names:

```text
postgres:5432        database service
yantra-ocr:8000      backend service
yantra-frontend:80   frontend service
```

The backend database URL is:

```text
postgresql+psycopg2://yantra_user:PASSWORD@postgres:5432/yantra_db
```

Frontend browser calls local Docker Compose as `http://localhost:8000`, but Kubernetes production as `/api`. NGINX Ingress rewrites `/api/auth/login` to backend `/auth/login`.

## Local GPU test

```bash
sudo mkdir -p /opt/yantra/models /opt/yantra/uploads
sudo chmod -R 777 /opt/yantra
cp .env.example .env
# edit HF_TOKEN, POSTGRES_PASSWORD, JWT_SECRET
docker compose -f docker-compose.gpu.yml up -d --build
docker exec -it yantra-ocr-gpu nvidia-smi
```

Open `http://localhost:3000`.

## Build and save images

Linux:

```bash
./scripts/01_build_save_images_linux.sh v1
```

Windows CMD:

```cmd
scripts_build_save_images_windows_cmd.bat v1
```

Created files:

```text
dist-images/yantra-frontend-v1.tar
dist-images/yantra-ocr-gpu-v1.tar
dist-images/postgres-16-alpine.tar
```

## Copy and import images

Copy CPU images to CPU worker node:

```bash
scp dist-images/yantra-frontend-v1.tar user@BELVM1:/opt/yantra/images/
scp dist-images/postgres-16-alpine.tar user@BELVM1:/opt/yantra/images/
```

Copy GPU image to GPU worker node:

```bash
scp dist-images/yantra-ocr-gpu-v1.tar user@BELVM2:/opt/yantra/images/
```

Import into containerd:

```bash
sudo IMAGE_DIR=/opt/yantra/images ./scripts/02_load_images_containerd.sh cpu v1
sudo IMAGE_DIR=/opt/yantra/images ./scripts/02_load_images_containerd.sh gpu v1
```

Kubernetes using containerd does not read Docker Compose images. The image must exist in the `k8s.io` containerd namespace on the node where the pod will run.

## Label nodes

```bash
kubectl get nodes -o wide
CPU_NODE=belvm1 GPU_NODE=belvm2 ./scripts/03_label_nodes.sh
```

Frontend and DB use `nodeSelector: yantra.nodepool: cpu`. OCR/Gemma uses `nodeSelector: yantra.nodepool: gpu` and `nvidia.com/gpu: "1"`.

## Create persistent folders

CPU DB node:

```bash
sudo mkdir -p /opt/yantra/postgres /opt/yantra/db-backups
sudo chmod -R 777 /opt/yantra
```

GPU node:

```bash
sudo mkdir -p /opt/yantra/models /opt/yantra/uploads
sudo chmod -R 777 /opt/yantra
```

These folders back retained PVs, so data is not deleted when pods restart or images are recreated.

## Create secrets

```bash
export POSTGRES_PASSWORD='CHANGE_THIS_STRONG_PASSWORD'
export JWT_SECRET='CHANGE_THIS_64_CHAR_RANDOM_SECRET'
export HF_TOKEN='hf_xxxxxxxxxxxxxxxxxxxxx'
./scripts/04_create_secret.sh
```

## Deploy

```bash
./scripts/05_deploy_k8s.sh
kubectl get pods -n yantra -o wide
kubectl logs -n yantra deployment/yantra-ocr --tail=100
./scripts/06_check_gpu_pod.sh
```

## Access

Change `yantra.company.local` in `k8s-bel-gpu/06-ingress-nginx.yaml` to your internal DNS name.

Optional NodePort test:

```bash
kubectl apply -f k8s-bel-gpu/07-nodeport-local-test.yaml
```

Then open:

```text
http://<NODE_IP>:30080
http://<NODE_IP>:30081/healthz
```

## Hugging Face download once

Startup runs `python3 /app/download_model.py`.

```text
Pod starts -> checks /app/models/gemma-model on PVC -> exists: skip -> missing: download using HF_TOKEN -> model remains on /opt/yantra/models on GPU node
```

For no-internet BEL production, pre-download manually on GPU node:

```bash
huggingface-cli download google/gemma-3-4b-it --local-dir /opt/yantra/models/gemma-model
```

Then set `MODEL_AUTO_DOWNLOAD=false` in `04-ocr-deployment-gpu.yaml`.

## Database data/schema safety

Protection included:

1. PostgreSQL uses `StatefulSet`.
2. Data is mounted to retained PV `/opt/yantra/postgres`.
3. PV uses `persistentVolumeReclaimPolicy: Retain`.
4. Daily backup CronJob writes to `/opt/yantra/db-backups`.
5. App has safe additive SQLAlchemy compatibility migrations.

Manual backup:

```bash
./scripts/07_manual_db_backup.sh
```

Restore:

```bash
./scripts/08_restore_db.sh yantra_YYYYMMDD_HHMMSS.dump
```

Safe restart:

```bash
kubectl rollout restart deployment/yantra-ocr -n yantra
kubectl rollout restart deployment/yantra-frontend -n yantra
```

Never delete these unless you intentionally want to delete data:

```bash
kubectl delete pvc postgres-data-pvc -n yantra
sudo rm -rf /opt/yantra/postgres
```

## Main changed files

- `src/services/api.ts`: removed hardcoded backend IP.
- `Dockerfile.ocr.gpu`: GPU image, no model inside image, startup script added.
- `download_model.py`: downloads Gemma once into persistent volume.
- `start-gpu.sh`: validates GPU and starts FastAPI.
- `OCR_GPU.py`: redacted DB URL logs, added `/healthz` and `/readyz`, disabled demo seed by default in production.
- `docker-compose.gpu.yml`: local GPU + persistent model/upload folders.
- `k8s-bel-gpu/*`: BEL/containerd/Kubernetes production YAML.
- `scripts/*`: build, save, load, deploy, backup and restore commands.
