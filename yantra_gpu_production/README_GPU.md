# Yantra Document Vetting System (GPU Edition)

## Overview

Yantra Document Vetting System is an AI-powered document vetting platform that uses Google's Gemma model for OCR and document intelligence.

The platform supports:

* Purchase Order Management
* Vendor and Agency Workflow
* AI-based OCR
* Drawing Validation
* BOM Validation
* PostgreSQL Storage
* GPU Acceleration using NVIDIA CUDA
* Kubernetes Deployment
* Docker Deployment

---

## Architecture

Frontend

* React
* Vite
* Nginx

Backend

* FastAPI
* SQLAlchemy
* PostgreSQL
* Gemma OCR Engine

AI Stack

* Gemma Model
* Transformers
* Accelerate
* Xformers
* PyTorch CUDA

Infrastructure

* Docker
* Kubernetes
* GCP GPU VM
* GKE

---

## Project Structure

```text
yantra/

├── OCR_GPU.py

├── requirements.txt

├── Dockerfile.ocr.gpu

├── Dockerfile.frontend

├── docker-compose.gpu.yml

├── nginx.conf

├── package.json

├── package-lock.json

├── vite.config.ts

├── tsconfig.json

├── index.html

├── src/

├── uploads/

├── models/
│   └── gemma-model/

└── k8s/
    ├── namespace.yaml
    ├── postgres.yaml
    ├── pvc-models.yaml
    ├── pvc-uploads.yaml
    ├── ocr-deployment.yaml
    ├── ocr-service.yaml
    ├── frontend-deployment.yaml
    ├── frontend-service.yaml
    └── ingress.yaml
```

---

## Hardware Requirements

Minimum

* 16 CPU
* 64 GB RAM
* NVIDIA RTX 4090

Recommended

* NVIDIA A100 40GB
* 16 vCPU
* 64 GB RAM
* Ubuntu 22.04

Production

* GCP A100 VM
* GKE GPU Node Pool

---

## Install NVIDIA Drivers

Verify:

```bash
nvidia-smi
```

Expected:

```bash
+--------------------------------------------------+
| NVIDIA A100                                      |
+--------------------------------------------------+
```

---

## Install Docker

```bash
sudo apt update

sudo apt install docker.io -y
```

---

## Install NVIDIA Container Toolkit

```bash
curl -fsSL https://nvidia.github.io/libnvidia-container/gpgkey \
| sudo gpg --dearmor -o /usr/share/keyrings/nvidia-container-toolkit-keyring.gpg

curl -s -L https://nvidia.github.io/libnvidia-container/stable/deb/nvidia-container-toolkit.list \
| sed 's#deb https://#deb [signed-by=/usr/share/keyrings/nvidia-container-toolkit-keyring.gpg] https://#g' \
| sudo tee /etc/apt/sources.list.d/nvidia-container-toolkit.list

sudo apt update

sudo apt install -y nvidia-container-toolkit

sudo nvidia-ctk runtime configure --runtime=docker

sudo systemctl restart docker
```

---

## Model Placement

Recommended

```text
/opt/yantra/models/gemma-model
```

Uploads

```text
/opt/yantra/uploads
```

Do NOT store large Gemma models inside Docker images.

---

## Environment Variables

```env
DATABASE_URL=postgresql+psycopg2://yantra_user:yantra_password@postgres:5432/yantra_db

JWT_SECRET=change-this-secret

OCR_MODE=gemma

GEMMA_MODEL_PATH=/app/models/gemma-model

OCR_MAX_PDF_PAGES=10
```

---

## Build Docker Images

```bash
docker compose -f docker-compose.gpu.yml build
```

---

## Run Containers

```bash
docker compose -f docker-compose.gpu.yml up -d
```

---

## Verify GPU

```bash
docker exec -it yantra-ocr-gpu bash
```

```python
import torch

print(torch.cuda.is_available())

print(torch.cuda.get_device_name(0))
```

Expected:

```python
True
NVIDIA A100
```

---

## Verify OCR Service

```bash
curl http://localhost:8000/docs
```

Swagger UI should open.

---

## Docker Containers

```bash
docker ps
```

Expected

```text
yantra-postgres

yantra-ocr-gpu

yantra-frontend
```

---

## Kubernetes Deployment

Create Namespace

```bash
kubectl apply -f k8s/namespace.yaml
```

Deploy PostgreSQL

```bash
kubectl apply -f k8s/postgres.yaml
```

Deploy Storage

```bash
kubectl apply -f k8s/pvc-models.yaml

kubectl apply -f k8s/pvc-uploads.yaml
```

Deploy OCR

```bash
kubectl apply -f k8s/ocr-deployment.yaml

kubectl apply -f k8s/ocr-service.yaml
```

Deploy Frontend

```bash
kubectl apply -f k8s/frontend-deployment.yaml

kubectl apply -f k8s/frontend-service.yaml
```

Deploy Ingress

```bash
kubectl apply -f k8s/ingress.yaml
```

---

## Check Pods

```bash
kubectl get pods -n yantra
```

---

## Check Services

```bash
kubectl get svc -n yantra
```

---

## Production Recommendations

* GCP A100 GPU
* Private VPC
* Internal Load Balancer
* Persistent Volumes
* Model outside containers
* PostgreSQL backups
* Container Registry
* TLS enabled Ingress
* Horizontal Pod Autoscaler

---

## API

Swagger

```text
http://SERVER_IP:8000/docs
```

Frontend

```text
http://SERVER_IP:3000
```

---

## Default Accounts

Vendor

```text
bel@bel.co.in

password123
```

Agency

```text
cqae@gov.in

password123
```










# Cost Optimization and Shutdown Guide

## Docker Deployment

### Check Running Containers

```bash
docker ps
```

### Stop Individual Containers

```bash
docker stop yantra-ocr-gpu

docker stop yantra-frontend

docker stop yantra-postgres
```

### Start Individual Containers

```bash
docker start yantra-postgres

docker start yantra-ocr-gpu

docker start yantra-frontend
```

### Stop Entire Application

```bash
docker compose -f docker-compose.gpu.yml down
```

### Start Entire Application

```bash
docker compose -f docker-compose.gpu.yml up -d
```

### View Logs

OCR Service

```bash
docker logs -f yantra-ocr-gpu
```

Frontend

```bash
docker logs -f yantra-frontend
```

PostgreSQL

```bash
docker logs -f yantra-postgres
```

---

# Kubernetes Deployment

## Check Resources

Pods

```bash
kubectl get pods -n yantra
```

Services

```bash
kubectl get svc -n yantra
```

Deployments

```bash
kubectl get deployments -n yantra
```

---

## Stop OCR Service

```bash
kubectl scale deployment yantra-ocr \
--replicas=0 \
-n yantra
```

---

## Stop Frontend

```bash
kubectl scale deployment yantra-frontend \
--replicas=0 \
-n yantra
```

---

## Stop PostgreSQL

```bash
kubectl scale deployment postgres \
--replicas=0 \
-n yantra
```

---

## Start OCR Service

```bash
kubectl scale deployment yantra-ocr \
--replicas=1 \
-n yantra
```

---

## Start Frontend

```bash
kubectl scale deployment yantra-frontend \
--replicas=1 \
-n yantra
```

---

## Start PostgreSQL

```bash
kubectl scale deployment postgres \
--replicas=1 \
-n yantra
```

---

## Delete Complete Deployment

```bash
kubectl delete namespace yantra
```

---

# GCP VM Management

## Check VM Status

```bash
gcloud compute instances list
```

---

## Stop GPU VM

```bash
gcloud compute instances stop yantra-gpu-vm \
--zone=asia-south1-a
```

This stops:

* GPU Billing
* CPU Billing
* RAM Billing

Data remains safe in:

```text
/opt/yantra/models

/opt/yantra/uploads

PostgreSQL Volume
```

---

## Start GPU VM

```bash
gcloud compute instances start yantra-gpu-vm \
--zone=asia-south1-a
```

---

# Production Cost Saving Strategy

When actively developing:

```text
Keep VM Running
```

When not using for several hours:

```text
Stop Docker Containers
```

When not using for several days:

```text
Stop Entire VM
```

When project is archived:

```text
Backup Database

Backup Uploads

Backup Gemma Model

Delete VM
```

---

# Backup Strategy

## PostgreSQL Backup

```bash
docker exec yantra-postgres \
pg_dump \
-U yantra_user \
yantra_db \
> yantra_backup.sql
```

---

## Restore PostgreSQL Backup

```bash
docker exec -i yantra-postgres \
psql \
-U yantra_user \
yantra_db \
< yantra_backup.sql
```

---

## Backup Upload Files

```bash
tar -czvf uploads_backup.tar.gz \
/opt/yantra/uploads
```

---

## Backup Gemma Model

```bash
tar -czvf gemma_backup.tar.gz \
/opt/yantra/models/gemma-model
```

---

# Health Checks

## OCR API

```bash
curl http://localhost:8000/docs
```

---

## Frontend

```bash
curl http://localhost:3000
```

---

## GPU Check

```bash
nvidia-smi
```

---

## Docker GPU Check

```bash
docker exec -it yantra-ocr-gpu python
```

```python
import torch

print(torch.cuda.is_available())

print(torch.cuda.get_device_name(0))
```

Expected Output

```text
True
NVIDIA A100
```

or

```text
True
NVIDIA RTX 5000
```

---

# Recommended Production Architecture

```text
GCP Project
│
├── Private VPC
│
├── GPU VM
│   ├── Docker
│   ├── OCR_GPU.py
│   ├── PostgreSQL
│   └── Frontend
│
├── /opt/yantra/models/gemma-model
│
├── /opt/yantra/uploads
│
└── Optional GKE Cluster
```

For the current Yantra OCR GPU application, Docker Compose on a dedicated GPU VM is the recommended deployment model. Kubernetes should be introduced only when multiple OCR replicas, auto-scaling, or multi-node GPU clusters become necessary.
