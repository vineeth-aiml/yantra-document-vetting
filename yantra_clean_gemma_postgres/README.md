# Yantra Document Vetting System

A document vetting web application for Purchase Order document submission, BOM/Drawing upload, agency review, checklist validation, and OCR/AI-assisted extraction.

Current clean architecture:

```text
React Frontend  →  FastAPI Backend  →  PostgreSQL
```

The old Node/Express backend is not required for the current clean setup.

---

## 1. Tech Stack

### Frontend

```text
React
TypeScript
Vite
Tailwind CSS
Axios
React Router
```

### Backend

```text
FastAPI
Python
SQLAlchemy
PostgreSQL
JWT Authentication
bcrypt password hashing
```

### OCR / AI

```text
OCR_MODE=mock     → for laptop/testing without model
OCR_MODE=gemma    → for Gemma model inference
```

### Deployment

```text
Docker
Docker Compose
Nginx
PostgreSQL
```

---

## 2. Default Login Credentials

### Vendor Login

```text
Email: bel@bel.co.in
Password: password123
```

### Vetting Agency Login

```text
Email: cqae@gov.in
Password: password123
```

---

## 3. Run with Docker

Docker is the easiest way to run the full project.

### Step 1: Open project folder

Open terminal inside the project folder where `docker-compose.yml` is available.

Example:

```bash
cd yantra_clean_gemma_postgres_root_login_25_05
```

### Step 2: Start fresh

This command removes old containers and database volume, then rebuilds everything:

```bash
docker compose down -v
docker compose up --build
```

### Step 3: Open application

Open browser:

```text
http://localhost:3000
```

The root URL directly opens the login page. You do not need to type `/login`.

---

## 4. Docker Services

The clean Docker setup runs only these services:

```text
postgres   → PostgreSQL database
ocr        → FastAPI backend
frontend   → React frontend served by Nginx
```

### Ports

```text
Frontend:   http://localhost:3000
Backend:    http://localhost:8000
PostgreSQL: localhost:5432
```

---

## 5. Useful Docker Commands

### Stop containers

```bash
docker compose down
```

### Stop containers and delete database volume

```bash
docker compose down -v
```

Use `-v` only when you want to delete PostgreSQL data also.

### Rebuild project

```bash
docker compose up --build
```

### View backend logs

```bash
docker compose logs ocr --tail=100
```

### View running containers

```bash
docker ps
```

### Open PostgreSQL shell

```bash
docker compose exec postgres psql -U yantra_user -d yantra_db
```

Inside PostgreSQL, you can run:

```sql
\dt
SELECT id, name, email, role FROM users;
SELECT id, title, status, vendor_id FROM purchase_orders;
SELECT id, po_id, file_name, doc_type, version FROM documents;
\q
```

---

## 6. PostgreSQL Database Details

Docker database credentials:

```text
Database: yantra_db
User: yantra_user
Password: yantra_password
Host inside Docker: postgres
Host from laptop: localhost
Port: 5432
```

Docker backend database URL:

```text
postgresql+psycopg2://yantra_user:yantra_password@postgres:5432/yantra_db
```

Local backend database URL:

```text
postgresql+psycopg2://yantra_user:yantra_password@localhost:5432/yantra_db
```

---

## 7. Run Locally Without Docker

For local development, run three things separately:

```text
1. PostgreSQL
2. FastAPI backend
3. React frontend
```

---

## 8. Local Setup - PostgreSQL

Install PostgreSQL on your system.

Create database and user:

```sql
CREATE DATABASE yantra_db;
CREATE USER yantra_user WITH PASSWORD 'yantra_password';
GRANT ALL PRIVILEGES ON DATABASE yantra_db TO yantra_user;
```

If required, also run:

```sql
ALTER DATABASE yantra_db OWNER TO yantra_user;
```

---

## 9. Local Setup - FastAPI Backend

Open terminal in the project folder.

### Step 1: Create virtual environment

```bash
python -m venv venv
```

### Step 2: Activate virtual environment

Windows CMD:

```bash
venv\Scripts\activate
```

Windows PowerShell:

```powershell
.\venv\Scripts\Activate.ps1
```

Linux/Mac:

```bash
source venv/bin/activate
```

### Step 3: Install Python dependencies

```bash
pip install -r requirements.txt
```

### Step 4: Set environment variables

Windows CMD:

```bash
set DATABASE_URL=postgresql+psycopg2://yantra_user:yantra_password@localhost:5432/yantra_db
set OCR_MODE=mock
set JWT_SECRET=change-this-secret-key
```

Windows PowerShell:

```powershell
$env:DATABASE_URL="postgresql+psycopg2://yantra_user:yantra_password@localhost:5432/yantra_db"
$env:OCR_MODE="mock"
$env:JWT_SECRET="change-this-secret-key"
```

Linux/Mac:

```bash
export DATABASE_URL="postgresql+psycopg2://yantra_user:yantra_password@localhost:5432/yantra_db"
export OCR_MODE="mock"
export JWT_SECRET="change-this-secret-key"
```

### Step 5: Run FastAPI backend

```bash
uvicorn ocr:app --host 0.0.0.0 --port 8000 --reload
```

Backend will run at:

```text
http://localhost:8000
```

Health check:

```text
http://localhost:8000/health
```

---

## 10. Local Setup - React Frontend

Open another terminal in the project folder.

### Step 1: Install npm packages

```bash
npm install
```

### Step 2: Run frontend

```bash
npm run dev
```

Frontend usually runs at:

```text
http://localhost:5173
```

For Docker, frontend runs at:

```text
http://localhost:3000
```

---

## 11. OCR Modes

### Mock OCR Mode

Use this for laptop testing without any model:

```text
OCR_MODE=mock
```

This allows testing:

```text
Login
Create purchase order
Upload BOM and Drawing
Submit to agency
Agency review
Approve / Return correction
PostgreSQL database flow
```

Real OCR/AI extraction will return mock output.

### Gemma OCR Mode

Use this later when Gemma model files are available:

```text
OCR_MODE=gemma
```

Expected model folder:

```text
models/
└── gemma-model/
    ├── config.json
    ├── tokenizer files
    └── model weight files
```

For Docker, the model folder is mounted externally:

```text
./models:/app/models:ro
```

So keep model files outside the container:

```text
project-folder/
└── models/
    └── gemma-model/
```

Set Gemma model path:

```text
GEMMA_MODEL_PATH=/app/models/gemma-model
```

For local run:

```text
GEMMA_MODEL_PATH=models/gemma-model
```

---

## 12. Application Flow

### Vendor Flow

```text
1. Login as vendor
2. Create Purchase Order
3. Upload exactly two files:
   - BOM
   - Drawing
4. Submit Purchase Order to agency
5. If returned, upload corrected BOM/Drawing and resubmit
```

### Vetting Agency Flow

```text
1. Login as agency
2. View submitted Purchase Orders
3. Open Purchase Order
4. Review uploaded BOM/Drawing
5. Run OCR/checklist if model or mock mode is enabled
6. Approve or Return for Correction
```

---

## 13. Important API URLs

### Authentication

```text
POST /auth/login
GET /auth/me
```

### Purchase Orders

```text
GET  /purchase-orders/vendor
GET  /purchase-orders/agency
POST /purchase-orders
GET  /purchase-orders/{id}
POST /purchase-orders/{id}/submit
POST /purchase-orders/{id}/status
```

### Documents

```text
POST /documents/purchase-order/{po_id}
GET  /documents/purchase-order/{po_id}
```

### OCR

```text
POST /ocr/extract/{document_id}
```

### Health

```text
GET /health
```

---

## 14. Database Test Commands

Open PostgreSQL:

```bash
docker compose exec postgres psql -U yantra_user -d yantra_db
```

Check tables:

```sql
\dt
```

Check users:

```sql
SELECT id, name, email, role, created_at FROM users;
```

Check purchase orders:

```sql
SELECT id, title, vendor_name, status, vendor_id, created_at, updated_at
FROM purchase_orders;
```

Check documents:

```sql
SELECT id, po_id, file_name, doc_type, version, uploaded_at
FROM documents;
```

Check history:

```sql
SELECT * FROM history LIMIT 10;
```

Exit PostgreSQL:

```sql
\q
```

---

## 15. Reset Database

To fully reset PostgreSQL data in Docker:

```bash
docker compose down -v
docker compose up --build
```

This deletes old database data and creates a fresh database.

---

## 16. Clean Docker Old Images and Cache

Stop project:

```bash
docker compose down -v
```

Remove old Yantra containers:

```bash
docker rm -f yantra-postgres yantra-ocr yantra-frontend yantra-backend
```

Remove old Yantra images:

```bash
docker rmi -f yantra-ocr yantra-frontend yantra-backend
```

Clean Docker build cache:

```bash
docker builder prune -a
```

Full unused Docker cleanup:

```bash
docker system prune -a
```

To also remove unused volumes:

```bash
docker system prune -a --volumes
```

Be careful with `--volumes` because it can delete database data from stopped projects.

---

## 17. GitHub Push Commands

Create `.gitignore` before pushing:

```gitignore
node_modules/
dist/
.env
.env.local
__pycache__/
*.pyc
uploads/
models/
postgres_data/
*.db
*.sqlite
.DS_Store
.vscode/
```

Initialize and push:

```bash
git init
git add .
git commit -m "Initial clean FastAPI PostgreSQL Gemma project"
git branch -M main
git remote add origin https://github.com/vineeth-aiml/yantra-document-vetting.git
git push -u origin main
```

If remote already exists:

```bash
git remote set-url origin https://github.com/vineeth-aiml/yantra-document-vetting.git
git push -u origin main
```

---

## 18. Notes

- Do not push `models/` to GitHub.
- Do not push `.env` files.
- Do not push `uploads/`.
- Use `OCR_MODE=mock` for laptop testing.
- Use `OCR_MODE=gemma` only when Gemma model files are available.
- The application root URL `http://localhost:3000` opens login directly.
