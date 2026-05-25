# Yantra Document Vetting App

Clean PostgreSQL + FastAPI + React version.

This ZIP removes the duplicate Node/Express backend from the runtime path. The app now uses one backend only:

```text
React frontend  →  FastAPI backend (ocr.py)  →  PostgreSQL
```

## What this app does

- Vendor login and agency login
- Vendor purchase order creation
- BOM and Drawing upload
- Submit purchase order to agency
- Agency dashboard and status workflow
- Approve / return for correction
- PostgreSQL persistence
- OCR/document analysis endpoint with Gemma-compatible inference code
- Mock OCR mode for laptop testing without a model

## Default login

Vendor:

```text
Email: bel@bel.co.in
Password: password123
```

Vetting agency:

```text
Email: cqae@gov.in
Password: password123
```

## Services

```text
postgres   PostgreSQL database
ocr        FastAPI backend on port 8000
frontend   React app served by nginx on port 3000
```

There is no Node backend service in this clean version, so duplicate tables like `purchaseorders`, `checklistitems`, and `purchaseorderhistory` will not be created again.

## Run with Docker

From the project root:

```bash
docker compose up --build
```

Open:

```text
http://localhost:3000
```

Backend health check:

```text
http://localhost:8000/health
```

## Fresh database reset

Use this when you want a fully clean PostgreSQL database:

```bash
docker compose down -v
docker compose up --build
```

## PostgreSQL details

Default values from `.env.example` / `docker-compose.yml`:

```text
Database: yantra_db
User: yantra_user
Password: yantra_password
Host from laptop: localhost
Port: 5432
Host from backend container: postgres
```

Open PostgreSQL shell:

```bash
docker compose exec postgres psql -U yantra_user -d yantra_db
```

Useful checks:

```sql
\dt
SELECT id, name, email, role, created_at FROM users;
SELECT id, title, vendor_name, status, vendor_id, created_at, updated_at FROM purchase_orders;
SELECT id, po_id, file_name, doc_type, version, uploaded_at FROM documents;
SELECT * FROM checklist_items LIMIT 10;
SELECT * FROM history LIMIT 10;
```

Expected clean app tables:

```text
users
purchase_orders
documents
checklist_items
history
submissions
```

## OCR modes

### 1. Mock mode, no model required

Default mode:

```env
OCR_MODE=mock
```

Use this on your personal laptop to test the full app flow without downloading a large model.

Works for:

```text
login
create PO
upload files
submit to agency
approve / return workflow
database testing
OCR button with fake/mock output
```

### 2. Gemma mode, real model inference

Put a vision-capable Gemma model outside Docker:

```text
models/
└── gemma-model/
    ├── config.json
    ├── tokenizer files
    └── model weight files
```

Then set in `.env`:

```env
OCR_MODE=gemma
GEMMA_MODEL_PATH=/app/models/gemma-model
```

Run again:

```bash
docker compose up --build
```

The model folder is mounted into the container using:

```yaml
./models:/app/models:ro
```

So the model is not copied into the Docker image.

## Run locally without Docker

### 1. Start PostgreSQL

Create database/user matching:

```text
yantra_db
yantra_user
yantra_password
```

or set your own `DATABASE_URL`.

### 2. Python backend

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
set DATABASE_URL=postgresql+psycopg2://yantra_user:yantra_password@localhost:5432/yantra_db
set OCR_MODE=mock
uvicorn ocr:app --host 0.0.0.0 --port 8000 --reload
```

PowerShell equivalent:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:DATABASE_URL="postgresql+psycopg2://yantra_user:yantra_password@localhost:5432/yantra_db"
$env:OCR_MODE="mock"
uvicorn ocr:app --host 0.0.0.0 --port 8000 --reload
```

### 3. Frontend

Open another terminal:

```bash
npm install
npm run dev
```

Open the Vite URL shown in terminal, usually:

```text
http://localhost:5173
```

## API endpoints

Auth:

```text
POST /auth/login
GET  /auth/me
```

Purchase orders:

```text
GET  /purchase-orders/vendor
GET  /purchase-orders/agency
GET  /purchase-orders/agency/approved
GET  /purchase-orders/agency/returned
POST /purchase-orders
GET  /purchase-orders/{id}
POST /purchase-orders/{id}/submit
POST /purchase-orders/{id}/status
```

Documents:

```text
POST /documents/purchase-order/{po_id}
```

OCR:

```text
POST /ocr/extract/{document_id}
```

Checklist:

```text
POST /checklists/document/{document_id}/responses
```

Health:

```text
GET /health
```

## Notes

- The old Node/Express backend was removed from the runtime to avoid duplicate PostgreSQL tables.
- Existing databases from older ZIPs may still contain old extra tables. A fresh `docker compose down -v` reset is recommended for clean testing.
- `ocr.py` includes safe additive compatibility migrations for older tables, but it does not delete production data automatically.
- For production, change `JWT_SECRET` to a strong private value.
