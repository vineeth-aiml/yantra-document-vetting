from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, status, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import create_engine, Column, Integer, String, DateTime, Text, ForeignKey, inspect, text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import Session, sessionmaker, relationship
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime, timedelta
import os
import shutil
from pathlib import Path
import bcrypt
import jwt

# ========== GEMMA / OCR IMPORTS ==========
import torch
from PIL import Image
import logging
import re

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
# =========================================

# ==================== Database Setup ====================
# PostgreSQL connection. For local Docker Compose, this is provided by docker-compose.yml.
# For local development without Docker, create a PostgreSQL database and set DATABASE_URL.
SQLALCHEMY_DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql+psycopg2://yantra_user:yantra_password@localhost:5432/yantra_db",
)
engine = create_engine(SQLALCHEMY_DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def run_compatibility_migrations() -> None:
    """
    Safe additive migrations for databases created by older ZIPs.

    This does not drop production data. It only adds columns required by the
    FastAPI backend when a legacy/Node-created table already exists.
    For a completely clean environment, Docker volume reset is still preferred.
    """
    try:
        inspector = inspect(engine)
        tables = set(inspector.get_table_names())
        with engine.begin() as conn:
            if "users" in tables:
                cols = {c["name"] for c in inspector.get_columns("users")}
                if "created_at" not in cols:
                    conn.execute(text("ALTER TABLE users ADD COLUMN created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP"))

            if "documents" in tables:
                cols = {c["name"] for c in inspector.get_columns("documents")}
                if "po_id" not in cols:
                    conn.execute(text("ALTER TABLE documents ADD COLUMN po_id INTEGER"))
                    if "purchase_order_id" in cols:
                        conn.execute(text("UPDATE documents SET po_id = purchase_order_id WHERE po_id IS NULL"))
                if "ocr_markdown_output" not in cols:
                    conn.execute(text("ALTER TABLE documents ADD COLUMN ocr_markdown_output TEXT"))
                if "vendor_remarks" not in cols:
                    conn.execute(text("ALTER TABLE documents ADD COLUMN vendor_remarks TEXT"))
                if "agency_remarks" not in cols:
                    conn.execute(text("ALTER TABLE documents ADD COLUMN agency_remarks TEXT"))

            if "purchase_orders" in tables:
                cols = {c["name"] for c in inspector.get_columns("purchase_orders")}
                if "vendor_name" not in cols:
                    conn.execute(text("ALTER TABLE purchase_orders ADD COLUMN vendor_name TEXT"))
                if "required_version" not in cols:
                    conn.execute(text("ALTER TABLE purchase_orders ADD COLUMN required_version INTEGER DEFAULT 0"))
    except Exception:
        logger.exception("Database compatibility migration failed")
        raise



# ==================== Database Models ====================
class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False)
    password = Column(String, nullable=False)
    role = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

class PurchaseOrder(Base):
    __tablename__ = "purchase_orders"
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    vendor_name = Column(String, nullable=True)
    vendor_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    status = Column(String, default="Draft")
    required_version = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    documents = relationship("Document", back_populates="purchase_order", cascade="all, delete-orphan")
    history = relationship("History", back_populates="purchase_order", cascade="all, delete-orphan")
    submissions = relationship("Submission", back_populates="purchase_order", cascade="all, delete-orphan")

class Document(Base):
    __tablename__ = "documents"
    id = Column(Integer, primary_key=True, index=True)
    po_id = Column(Integer, ForeignKey("purchase_orders.id"))
    file_name = Column(String)
    file_path = Column(String)
    doc_type = Column(String)
    version = Column(Integer, default=1)
    uploaded_at = Column(DateTime, default=datetime.utcnow)
    vendor_remarks = Column(Text, nullable=True)
    agency_remarks = Column(Text, nullable=True)
    ocr_markdown_output = Column(Text, nullable=True)
    purchase_order = relationship("PurchaseOrder", back_populates="documents")
    checklist_items = relationship("ChecklistItem", back_populates="document", cascade="all, delete-orphan")

class ChecklistItem(Base):
    __tablename__ = "checklist_items"
    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id"))
    question = Column(String)
    value = Column(String, nullable=True)
    remarks = Column(Text, nullable=True)
    ai_suggested_value = Column(String, nullable=True)
    document = relationship("Document", back_populates="checklist_items")

class History(Base):
    __tablename__ = "history"
    id = Column(Integer, primary_key=True, index=True)
    po_id = Column(Integer, ForeignKey("purchase_orders.id"))
    action = Column(String)
    from_status = Column(String, nullable=True)
    to_status = Column(String)
    remarks = Column(Text, nullable=True)
    user_name = Column(String, default="Vendor")
    created_at = Column(DateTime, default=datetime.utcnow)
    purchase_order = relationship("PurchaseOrder", back_populates="history")

class Submission(Base):
    __tablename__ = "submissions"
    id = Column(Integer, primary_key=True, index=True)
    po_id = Column(Integer, ForeignKey("purchase_orders.id"))
    agency_remarks = Column(Text, nullable=True)
    submitted_at = Column(DateTime, default=datetime.utcnow)
    purchase_order = relationship("PurchaseOrder", back_populates="submissions")

run_compatibility_migrations()
Base.metadata.create_all(bind=engine)

# ==================== Pydantic Models ====================
class ChecklistResponse(BaseModel):
    itemId: int
    value: str
    remarks: Optional[str] = ""

class StatusUpdatePayload(BaseModel):
    status: str
    remarks: str
    version: Optional[int] = None

class CreatePurchaseOrderPayload(BaseModel):
    title: str
    description: Optional[str] = ""

class LoginPayload(BaseModel):
    email: str
    password: str

class UserResponse(BaseModel):
    id: int
    name: str
    email: str
    role: str

class LoginResponse(BaseModel):
    token: str
    user: UserResponse

# ==================== File Type Helpers ====================

# Supported extension groups
IMAGE_EXTENSIONS  = {".png", ".jpg", ".jpeg", ".bmp", ".tiff", ".tif", ".webp", ".gif"}
PDF_EXTENSIONS    = {".pdf"}
WORD_EXTENSIONS   = {".doc", ".docx"}
EXCEL_EXTENSIONS  = {".xls", ".xlsx"}
PPT_EXTENSIONS    = {".ppt", ".pptx"}
TEXT_EXTENSIONS   = {".txt", ".csv", ".md", ".json", ".xml", ".html", ".htm"}


def _pdf_to_pil_images(pdf_path: str, dpi: int = 200) -> list:
    """
    Convert every page of a PDF to a PIL Image (RGB) using PyMuPDF.
    No external dependencies required (no Poppler / Ghostscript).
    """
    try:
        import fitz  # PyMuPDF
    except ImportError:
        raise RuntimeError(
            "PyMuPDF is not installed. Run: pip install PyMuPDF"
        )

    images = []
    try:
        doc = fitz.open(pdf_path)
        zoom = dpi / 72  # default PDF DPI is 72
        mat = fitz.Matrix(zoom, zoom)
        for page_num in range(len(doc)):
            page = doc.load_page(page_num)
            pix = page.get_pixmap(matrix=mat)
            img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
            images.append(img)
        doc.close()
    except Exception as e:
        raise RuntimeError(f"Failed to convert PDF to images with PyMuPDF: {e}")
    return images


def _docx_to_text(file_path: str) -> str:
    """Extract plain text from a .docx file using python-docx."""
    try:
        from docx import Document as DocxDocument
        doc = DocxDocument(file_path)
        paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
        # Also pull text from tables
        for table in doc.tables:
            for row in table.rows:
                for cell in row.cells:
                    if cell.text.strip():
                        paragraphs.append(cell.text.strip())
        return "\n".join(paragraphs)
    except ImportError:
        raise RuntimeError(
            "python-docx is not installed. Run: pip install python-docx"
        )


def _doc_to_text(file_path: str) -> str:
    """
    Extract text from a legacy .doc file.
    Tries antiword first, falls back to textract, then python-docx (may fail on old format).
    """
    # Option 1 – antiword (Linux/Mac; needs `brew install antiword` / `apt install antiword`)
    try:
        import subprocess
        result = subprocess.run(["antiword", file_path], capture_output=True, text=True, timeout=30)
        if result.returncode == 0 and result.stdout.strip():
            return result.stdout
    except (FileNotFoundError, Exception):
        pass

    # Option 2 – textract (pip install textract)
    try:
        import textract
        raw = textract.process(file_path)
        return raw.decode("utf-8", errors="ignore")
    except ImportError:
        pass

    # Option 3 – treat as docx (sometimes works for newer .doc files)
    return _docx_to_text(file_path)


def _xlsx_to_text(file_path: str) -> str:
    """Convert an Excel file to a readable text table."""
    try:
        import openpyxl
        wb = openpyxl.load_workbook(file_path, data_only=True)
        parts = []
        for sheet_name in wb.sheetnames:
            ws = wb[sheet_name]
            parts.append(f"=== Sheet: {sheet_name} ===")
            for row in ws.iter_rows(values_only=True):
                row_text = "\t".join(str(c) if c is not None else "" for c in row)
                if row_text.strip():
                    parts.append(row_text)
        return "\n".join(parts)
    except ImportError:
        raise RuntimeError(
            "openpyxl is not installed. Run: pip install openpyxl"
        )


def _xls_to_text(file_path: str) -> str:
    """Convert a legacy .xls file to readable text."""
    try:
        import xlrd
        wb = xlrd.open_workbook(file_path)
        parts = []
        for sheet in wb.sheets():
            parts.append(f"=== Sheet: {sheet.name} ===")
            for row_idx in range(sheet.nrows):
                row = sheet.row_values(row_idx)
                parts.append("\t".join(str(c) for c in row))
        return "\n".join(parts)
    except ImportError:
        raise RuntimeError(
            "xlrd is not installed. Run: pip install xlrd"
        )


def _pptx_to_text(file_path: str) -> str:
    """Extract text from a .pptx file."""
    try:
        from pptx import Presentation
        prs = Presentation(file_path)
        parts = []
        for i, slide in enumerate(prs.slides, 1):
            parts.append(f"=== Slide {i} ===")
            for shape in slide.shapes:
                if hasattr(shape, "text") and shape.text.strip():
                    parts.append(shape.text.strip())
        return "\n".join(parts)
    except ImportError:
        raise RuntimeError(
            "python-pptx is not installed. Run: pip install python-pptx"
        )


def _text_file_to_text(file_path: str) -> str:
    """Read plain-text files (txt, csv, md, json, xml, html, etc.)."""
    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
        return f.read()


# ==================== Gemma OCR / Document AI Service ====================
class GemmaOCRService:
    """
    Production-ready OCR/document-AI wrapper with two runtime modes:

    OCR_MODE=mock   -> no model required; useful for laptop/UI/database testing.
    OCR_MODE=gemma  -> loads a local Gemma vision-capable model from GEMMA_MODEL_PATH.

    The model is intentionally mounted from ./models instead of copied into Docker.
    Recommended folder:
      ./models/gemma-model

    For image/PDF OCR, use a vision-capable Gemma checkpoint. For Office/text files,
    the backend extracts text directly and then can ask Gemma for checklist decisions.
    """
    _instance = None
    _model = None
    _processor = None
    _model_path = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    @property
    def mode(self) -> str:
        return os.getenv("OCR_MODE", "mock").strip().lower()

    def load(self) -> bool:
        if self.mode == "mock":
            logger.info("OCR_MODE=mock. Gemma model loading skipped.")
            return True

        if self._model is not None:
            return True

        try:
            from transformers import AutoProcessor
            try:
                from transformers import AutoModelForImageTextToText as ModelClass
            except ImportError:
                from transformers import AutoModelForCausalLM as ModelClass

            model_path = Path(
                os.getenv(
                    "GEMMA_MODEL_PATH",
                    str(Path(__file__).parent / "models" / "gemma-model"),
                )
            )
            self._model_path = model_path

            if not model_path.exists():
                logger.error("Gemma model not found at %s", model_path)
                return False

            device = "cuda" if torch.cuda.is_available() else "cpu"
            dtype = torch.float32
            model_kwargs = {"trust_remote_code": True}

            if device == "cuda":
                dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
                model_kwargs.update({"torch_dtype": dtype, "device_map": "auto"})
            else:
                model_kwargs.update({"torch_dtype": dtype, "low_cpu_mem_usage": True})

            logger.info("Loading Gemma model from %s on %s", model_path, device)
            self._processor = AutoProcessor.from_pretrained(model_path, trust_remote_code=True)
            self._model = ModelClass.from_pretrained(model_path, **model_kwargs)

            if device == "cpu":
                self._model.to("cpu")

            self._model.eval()
            logger.info("Gemma model loaded successfully")
            return True
        except Exception:
            logger.exception("Failed to load Gemma model")
            return False

    def _mock_extract_from_image(self, image: Image.Image) -> str:
        width, height = image.size
        return (
            "MOCK OCR MODE - no Gemma model was loaded.\n"
            f"Image processed successfully. Size: {width}x{height}.\n"
            "Use OCR_MODE=gemma and mount ./models/gemma-model for real OCR."
        )

    def _generate(self, prompt: str, image: Optional[Image.Image] = None, max_tokens: int = 1200) -> str:
        if self.mode == "mock":
            if "answer each question" in prompt.lower():
                numbers = re.findall(r"^\s*(\d+)\.\s+", prompt, flags=re.MULTILINE)
                return "\n".join(f"{n}. NA" for n in numbers) or "1. NA"
            return "MOCK GEMMA RESPONSE - configure OCR_MODE=gemma for real model output."

        if self._model is None or self._processor is None:
            raise RuntimeError("Gemma model not loaded")

        device = next(self._model.parameters()).device

        # Prefer chat-template format used by modern Gemma vision checkpoints.
        if image is not None:
            image = image.convert("RGB")
            messages = [
                {
                    "role": "user",
                    "content": [
                        {"type": "image", "image": image},
                        {"type": "text", "text": prompt},
                    ],
                }
            ]
            try:
                text = self._processor.apply_chat_template(
                    messages, tokenize=False, add_generation_prompt=True
                )
                inputs = self._processor(
                    text=[text], images=[image], return_tensors="pt", padding=True
                )
            except Exception:
                # Fallback for processors that don't implement chat templates.
                inputs = self._processor(text=prompt, images=image, return_tensors="pt")
        else:
            try:
                text = self._processor.apply_chat_template(
                    [{"role": "user", "content": [{"type": "text", "text": prompt}]}],
                    tokenize=False,
                    add_generation_prompt=True,
                )
                inputs = self._processor(text=[text], return_tensors="pt", padding=True)
            except Exception:
                inputs = self._processor(text=prompt, return_tensors="pt")

        inputs = {k: v.to(device) for k, v in inputs.items() if hasattr(v, "to")}
        with torch.no_grad():
            generated_ids = self._model.generate(
                **inputs,
                max_new_tokens=max_tokens,
                do_sample=False,
                num_beams=1,
                use_cache=True,
            )

        input_len = inputs.get("input_ids").shape[1] if "input_ids" in inputs else 0
        if input_len:
            generated_ids = generated_ids[:, input_len:]
        return self._processor.batch_decode(generated_ids, skip_special_tokens=True)[0].strip()

    def _extract_from_image(self, image: Image.Image) -> str:
        image = image.convert("RGB")
        if self.mode == "mock":
            return self._mock_extract_from_image(image)
        prompt = (
            "Extract all visible text from this document image completely and accurately. "
            "Preserve numbers, part numbers, drawing numbers, tables, labels, and units. "
            "Return plain text only."
        )
        return self._generate(prompt, image=image, max_tokens=2000)

    def extract_text(self, file_path: str) -> str:
        """
        Extract text from supported files:
          Images/PDF: Gemma vision model or mock mode.
          DOCX/XLSX/PPTX/TXT: direct parser first, then optional Gemma checklist analysis.
        """
        ext = Path(file_path).suffix.lower()
        logger.info("Extracting text from %s", file_path)

        if ext in IMAGE_EXTENSIONS:
            image = Image.open(file_path)
            return self._extract_from_image(image)

        if ext in PDF_EXTENSIONS:
            images = _pdf_to_pil_images(file_path)
            if not images:
                raise ValueError("PDF appears to be empty or could not be converted.")
            page_texts = []
            max_pages = int(os.getenv("OCR_MAX_PDF_PAGES", "10"))
            for page_num, page_img in enumerate(images[:max_pages], 1):
                logger.info("OCR on PDF page %s/%s", page_num, min(len(images), max_pages))
                page_text = self._extract_from_image(page_img)
                page_texts.append(f"--- Page {page_num} ---\n{page_text}")
            if len(images) > max_pages:
                page_texts.append(f"--- Remaining pages skipped by OCR_MAX_PDF_PAGES={max_pages} ---")
            return "\n\n".join(page_texts)

        if ext == ".docx":
            return _docx_to_text(file_path)
        if ext == ".doc":
            return _doc_to_text(file_path)
        if ext == ".xlsx":
            return _xlsx_to_text(file_path)
        if ext == ".xls":
            return _xls_to_text(file_path)
        if ext in {".pptx", ".ppt"}:
            if ext == ".ppt":
                converted = _try_convert_to_pptx(file_path)
                if converted:
                    return _pptx_to_text(converted)
            return _pptx_to_text(file_path)
        if ext in TEXT_EXTENSIONS:
            return _text_file_to_text(file_path)

        raise ValueError(
            f"Unsupported file type: '{ext}'. Supported: images, PDF, Word, Excel, PowerPoint, and text files."
        )

    def generate_checklist_suggestions(self, extracted_text: str, doc_type: str) -> dict:
        if doc_type == "BOM":
            questions = [
                "DBOM is as per the format provided in the QAD-01 R01",
                "Main GA drawing No is present",
                "Item column is filled",
                "Drawing No. column is filled",
                "Part No. column is filled",
                "Size (Length/Breath/Height/ID/OD/Thickness/Threading) is specified",
                "Material with Grade and specification is provided",
                "Quantity is specified",
                "Source (In-House/Bought-out/COTS/Imported) is indicated",
                "Manufacturing process is mentioned",
                "Critical activities requiring inspection are listed",
                "Traceability numbering follows the format AB-000-000-000-000",
                "Requirement of NDT (UT/RT/MPT/DPT)",
                "Marking of Test Zones and Critical Test Zones for NDT",
                "Requirement of Surface finish",
                "Requirement of Eddy current / Hydro / Pneumatic Test etc.",
                "Requirement of static / dynamic balancing",
                "Requirement of functional ET / ESS / Type Tests",
                "All components used during ET are included in DBOM",
                "Linked mating component",
                "Weight",
            ]
        else:
            questions = [
                "Submitted drawing is a GA drawing as per BIS-SP46-2003",
                "Title/Equipment description matches PO",
                "Drawing Number is present",
                "Revision Number with details is present",
                "Sheet Number is present",
                "Date is present",
                "Name of Vendor is present",
                "Unit for all dimensions is specified",
                "Title of the drawing is correct",
                "All sheets of the drawing are numbered correctly",
                "Drawing is complete and covers main assembly and all sub-assemblies",
                "All critical parts are depicted and marked",
                "Design data/operating parameters provided",
                "Shock requirements specified",
                "Welding requirements specified",
                "NDT requirements specified",
                "Heat treatment requirements specified",
                "Specific test requirements (functional check, pressure/leak test etc.)",
                "Painting requirements specified",
                "Preservation requirements specified",
                "Surface treatment requirements",
                "Electrical protection requirements",
                "EMI/EMC requirements",
                "Type testing requirements",
                "Weight & CG details",
                "Tolerances & surface finish details",
                "Detailed Bill of Material (DBOM) provided",
                "DBOM specifies assemblies, sub-assemblies and components",
                "Forward and backward traceability maintained",
                "Numbering system follows format: AB-000-000-000-000",
                "Example format followed: AB-007-000-000-000 (Main GA), AB-001-000-000 (Assembly), AB-001-001-000 (Sub-assembly), AB-001-001-001-001 (Component)",
            ]

        prompt = f"""Based on the following extracted text from a {doc_type} document, answer each question with only 'Yes', 'No', or 'NA'. Return a numbered list only.

Extracted text:
{extracted_text[:6000]}

Questions:
{chr(10).join(f"{i+1}. {q}" for i, q in enumerate(questions))}

Answer format:
1. Yes
2. No
3. NA
"""
        response = self._generate(prompt, max_tokens=900)
        suggestions = {}
        lines = response.split("\n")
        for i, question in enumerate(questions, 1):
            pattern = rf"^\s*{i}\.\s*(Yes|No|NA)\b"
            match = None
            for line in lines:
                m = re.search(pattern, line.strip(), re.IGNORECASE)
                if m:
                    match = m
                    break
            suggestions[question] = match.group(1).upper() if match else "NA"
        return suggestions


# ── Helper: convert legacy .ppt → .pptx via LibreOffice (optional) ──
def _try_convert_to_pptx(ppt_path: str) -> Optional[str]:
    """Try to convert .ppt to .pptx using LibreOffice headless. Returns path or None."""
    import subprocess, tempfile
    try:
        out_dir = tempfile.mkdtemp()
        result = subprocess.run(
            ["libreoffice", "--headless", "--convert-to", "pptx", "--outdir", out_dir, ppt_path],
            capture_output=True, timeout=60
        )
        if result.returncode == 0:
            base = Path(ppt_path).stem + ".pptx"
            out_path = Path(out_dir) / base
            if out_path.exists():
                return str(out_path)
    except Exception:
        pass
    return None


# ==================== FastAPI App ====================
app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost",
        "http://127.0.0.1",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://172.16.69.162:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

security = HTTPBearer()
JWT_SECRET = os.getenv("JWT_SECRET", "change-this-dev-secret-please-use-32-plus-chars")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 1440

UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(exist_ok=True)

# ==================== Dependency ====================
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# ==================== Auth Helpers ====================
def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, JWT_SECRET, algorithm=ALGORITHM)

def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)):
    token = credentials.credentials
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[ALGORITHM])
        return payload
    except jwt.PyJWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid authentication credentials")

def get_current_user(payload: dict = Depends(verify_token), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == payload["id"]).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user

# ==================== Misc Helpers ====================
def generate_markdown_output(text: str, suggestions: dict) -> str:
    markdown = f"# Extracted Content\n\n{text}\n\n"
    markdown += "# AI Suggestions\n\n"
    for question, suggestion in suggestions.items():
        markdown += f"- **{question}**: {suggestion}\n"
    return markdown

# ==================== Seed Database ====================
def seed_database():
    db = SessionLocal()
    try:
        if db.query(User).count() == 0:
            vendor_password = bcrypt.hashpw(b"password123", bcrypt.gensalt()).decode("utf-8")
            vendor = User(name="Bharat Electronics Ltd.", email="bel@bel.co.in", password=vendor_password, role="Vendor")
            db.add(vendor)

            agency_password = bcrypt.hashpw(b"password123", bcrypt.gensalt()).decode("utf-8")
            agency = User(name="CQAE(WE)", email="cqae@gov.in", password=agency_password, role="VettingAgency")
            db.add(agency)
            db.commit()

            sample_po = PurchaseOrder(title="Sample Purchase Order", status="Draft", vendor_id=vendor.id, vendor_name=vendor.name)
            db.add(sample_po)
            db.commit()
            print(f"✅ Seeded DB. Sample PO ID: {sample_po.id}")
        else:
            print("📊 Database already has users")
    except Exception as e:
        print(f"Error seeding database: {e}")
        db.rollback()
    finally:
        db.close()

seed_database()

# ==================== Auth Endpoints ====================
@app.post("/auth/login", response_model=LoginResponse)
async def login(payload: LoginPayload, db: Session = Depends(get_db)):
    try:
        user = db.query(User).filter(User.email == payload.email).first()
        if not user or not bcrypt.checkpw(payload.password.encode("utf-8"), user.password.encode("utf-8")):
            raise HTTPException(status_code=401, detail="Invalid credentials")
        token = create_access_token({"id": user.id, "role": user.role})
        return {"token": token, "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role}}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail="Internal server error")

@app.get("/auth/me")
async def get_current_user_info(current_user: User = Depends(get_current_user)):
    return {"id": current_user.id, "name": current_user.name, "email": current_user.email, "role": current_user.role}

# ==================== Purchase Order Endpoints ====================
@app.get("/purchase-orders/agency")
async def get_agency_purchase_orders(request: Request, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role != "VettingAgency":
        raise HTTPException(status_code=403, detail="Not authorized. Agency access required.")
    purchase_orders = db.query(PurchaseOrder).order_by(PurchaseOrder.updated_at.desc()).all()
    return [{"id": po.id, "title": po.title, "vendor_name": po.vendor_name or "Unknown Vendor", "status": po.status, "updated_at": po.updated_at, "created_at": po.created_at, "required_version": po.required_version} for po in purchase_orders]

@app.get("/purchase-orders/agency/pending")
async def get_pending_purchase_orders(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role not in ("VettingAgency", "Vendor"):
        raise HTTPException(status_code=403, detail="Not authorized")
    pos = db.query(PurchaseOrder).filter(PurchaseOrder.status == "Submitted").order_by(PurchaseOrder.updated_at.desc()).all()
    return [{"id": po.id, "title": po.title, "vendor_name": po.vendor_name, "status": po.status, "updated_at": po.updated_at, "created_at": po.created_at} for po in pos]

@app.get("/purchase-orders/agency/approved")
async def get_approved_purchase_orders(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role not in ("VettingAgency", "Vendor"):
        raise HTTPException(status_code=403, detail="Not authorized")
    pos = db.query(PurchaseOrder).filter(PurchaseOrder.status == "Approved").order_by(PurchaseOrder.updated_at.desc()).all()
    return [{"id": po.id, "title": po.title, "vendor_name": po.vendor_name, "status": po.status, "updated_at": po.updated_at, "created_at": po.created_at} for po in pos]

@app.get("/purchase-orders/agency/returned")
async def get_returned_purchase_orders(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role not in ("VettingAgency", "Vendor"):
        raise HTTPException(status_code=403, detail="Not authorized")
    pos = db.query(PurchaseOrder).filter(PurchaseOrder.status == "Returned for Correction").order_by(PurchaseOrder.updated_at.desc()).all()
    return [{"id": po.id, "title": po.title, "vendor_name": po.vendor_name, "status": po.status, "updated_at": po.updated_at, "created_at": po.created_at} for po in pos]

@app.get("/purchase-orders/agency/under-review")
async def get_under_review_purchase_orders(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role != "VettingAgency":
        raise HTTPException(status_code=403, detail="Not authorized")
    pos = db.query(PurchaseOrder).filter(PurchaseOrder.status == "Under Review").order_by(PurchaseOrder.updated_at.desc()).all()
    return [{"id": po.id, "title": po.title, "vendor_name": po.vendor_name, "status": po.status, "updated_at": po.updated_at, "created_at": po.created_at} for po in pos]

@app.get("/purchase-orders/vendor")
async def get_vendor_purchase_orders(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role == "Vendor":
        pos = db.query(PurchaseOrder).filter(PurchaseOrder.vendor_id == current_user.id).order_by(PurchaseOrder.updated_at.desc()).all()
    else:
        pos = db.query(PurchaseOrder).order_by(PurchaseOrder.updated_at.desc()).all()
    return [{"id": po.id, "title": po.title, "status": po.status, "updated_at": po.updated_at, "created_at": po.created_at, "vendor_name": po.vendor_name} for po in pos]

@app.get("/purchase-orders")
async def get_all_purchase_orders(skip: int = 0, limit: int = 100, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = db.query(PurchaseOrder)
    if current_user.role == "Vendor":
        query = query.filter(PurchaseOrder.vendor_id == current_user.id)
    pos = query.offset(skip).limit(limit).order_by(PurchaseOrder.updated_at.desc()).all()
    return [{"id": po.id, "title": po.title, "status": po.status, "updated_at": po.updated_at, "created_at": po.created_at, "vendor_name": po.vendor_name} for po in pos]

@app.get("/purchase-orders/{id}")
async def get_purchase_order(id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    purchase_order = db.query(PurchaseOrder).filter(PurchaseOrder.id == id).first()
    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    if current_user.role == "Vendor" and purchase_order.vendor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")
    documents = db.query(Document).filter(Document.po_id == id).all()
    history = db.query(History).filter(History.po_id == id).order_by(History.created_at.desc()).all()
    submissions = db.query(Submission).filter(Submission.po_id == id).all()
    return {
        "id": purchase_order.id,
        "title": purchase_order.title,
        "vendor_name": purchase_order.vendor_name,
        "status": purchase_order.status,
        "required_version": purchase_order.required_version,
        "documents": [
            {
                "id": doc.id,
                "file_name": doc.file_name,
                "file_path": doc.file_path,
                "doc_type": doc.doc_type,
                "version": doc.version,
                "uploaded_at": doc.uploaded_at,
                "vendor_remarks": doc.vendor_remarks,
                "agency_remarks": doc.agency_remarks,
                "ocrResult": {"markdown_output": doc.ocr_markdown_output} if doc.ocr_markdown_output else None,
                "checklist": [
                    {"id": item.id, "question": item.question, "value": item.value, "remarks": item.remarks, "ai_suggested_value": item.ai_suggested_value}
                    for item in doc.checklist_items
                ]
            }
            for doc in documents
        ],
        "history": [
            {"id": h.id, "action": h.action, "from_status": h.from_status, "to_status": h.to_status, "created_at": h.created_at, "remarks": h.remarks, "user_name": h.user_name}
            for h in history
        ],
        "submissions": [{"agency_remarks": s.agency_remarks, "submitted_at": s.submitted_at} for s in submissions]
    }

@app.post("/purchase-orders")
async def create_purchase_order(payload: CreatePurchaseOrderPayload, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role != "Vendor":
        raise HTTPException(status_code=403, detail="Only vendors can create purchase orders")
    po = PurchaseOrder(title=payload.title, status="Draft", vendor_id=current_user.id, vendor_name=current_user.name)
    db.add(po)
    db.commit()
    db.refresh(po)
    return {"id": po.id, "title": po.title, "status": po.status}

@app.post("/purchase-orders/{id}/submit")
async def submit_purchase_order(id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    purchase_order = db.query(PurchaseOrder).filter(PurchaseOrder.id == id).first()
    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    if current_user.role != "Vendor" or purchase_order.vendor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")
    if purchase_order.status not in ["Draft", "Resubmitted"]:
        raise HTTPException(status_code=400, detail=f"Cannot submit order with status: {purchase_order.status}")
    try:
        old_status = purchase_order.status
        purchase_order.status = "Submitted"
        db.add(History(po_id=id, action="Status Changed", from_status=old_status, to_status="Submitted", remarks="Vendor submitted for agency review", user_name=current_user.name, created_at=datetime.utcnow()))
        db.add(Submission(po_id=id, agency_remarks=None, submitted_at=datetime.utcnow()))
        db.commit()
        return {"message": "Purchase order submitted successfully", "status": "Submitted"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to submit: {str(e)}")

@app.post("/purchase-orders/{id}/status")
async def update_purchase_order_status(id: int, payload: StatusUpdatePayload, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    purchase_order = db.query(PurchaseOrder).filter(PurchaseOrder.id == id).first()
    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    if current_user.role != "VettingAgency":
        raise HTTPException(status_code=403, detail="Only vetting agency can update status")
    try:
        old_status = purchase_order.status
        purchase_order.status = payload.status
        db.add(History(po_id=id, action="Status Changed", from_status=old_status, to_status=payload.status, remarks=payload.remarks, user_name=current_user.name, created_at=datetime.utcnow()))
        if payload.status == "Returned for Correction":
            purchase_order.required_version = payload.version if payload.version else 1
            current_docs = db.query(Document).filter(Document.po_id == id).all()
            current_version = max([doc.version for doc in current_docs]) if current_docs else 0
            for doc in db.query(Document).filter(Document.po_id == id, Document.version == current_version).all():
                doc.agency_remarks = payload.remarks
        sub = db.query(Submission).filter(Submission.po_id == id).first()
        if sub:
            sub.agency_remarks = payload.remarks
        db.commit()
        return {"message": f"Purchase order status updated to {payload.status}"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to update status: {str(e)}")

# ==================== Document Endpoints ====================
@app.post("/documents/purchase-order/{po_id}")
async def upload_documents(
    po_id: int,
    bom: UploadFile = File(...),
    drawing: UploadFile = File(...),
    remarks: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    purchase_order = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    if current_user.role != "Vendor" or purchase_order.vendor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    existing_docs = db.query(Document).filter(Document.po_id == po_id).all()
    next_version = max([doc.version for doc in existing_docs]) + 1 if existing_docs else 1

    try:
        bom_file_path = UPLOAD_DIR / f"po_{po_id}_v{next_version}_bom_{bom.filename}"
        with open(bom_file_path, "wb") as buffer:
            shutil.copyfileobj(bom.file, buffer)

        drawing_file_path = UPLOAD_DIR / f"po_{po_id}_v{next_version}_drawing_{drawing.filename}"
        with open(drawing_file_path, "wb") as buffer:
            shutil.copyfileobj(drawing.file, buffer)

        bom_doc = Document(po_id=po_id, file_name=bom.filename, file_path=str(bom_file_path), doc_type="BOM", version=next_version, vendor_remarks=remarks, uploaded_at=datetime.utcnow())
        drawing_doc = Document(po_id=po_id, file_name=drawing.filename, file_path=str(drawing_file_path), doc_type="Drawing", version=next_version, vendor_remarks=remarks, uploaded_at=datetime.utcnow())
        db.add(bom_doc)
        db.add(drawing_doc)
        db.flush()  # flush to get doc IDs before adding checklist items

        checklist_questions = [
            "Is the document complete?",
            "Are all required fields filled?",
            "Does it match the specifications?",
            "Is the formatting correct?",
            "Are there any errors or omissions?"
        ]
        for doc in [bom_doc, drawing_doc]:
            for question in checklist_questions:
                db.add(ChecklistItem(document_id=doc.id, question=question, value=None, remarks=None, ai_suggested_value=None))

        if purchase_order.status == "Returned for Correction":
            purchase_order.status = "Resubmitted"
            purchase_order.required_version = next_version - 1
            db.add(History(po_id=po_id, action="Resubmitted", from_status="Returned for Correction", to_status="Resubmitted", remarks=remarks or "Documents resubmitted", user_name=current_user.name))

        db.commit()
        return {"message": "Documents uploaded successfully", "version": next_version}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to upload documents: {str(e)}")

# ==================== OCR Endpoint ====================
@app.post("/ocr/extract/{document_id}")
async def run_ocr_extraction(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    document = db.query(Document).filter(Document.id == document_id).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    file_path = Path(document.file_path)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail=f"Document file not found on disk: {file_path}")

    # Load Gemma OCR service
    gemma = GemmaOCRService()
    if not gemma.load():
        raise HTTPException(status_code=500, detail="Could not load Gemma model for OCR. Set OCR_MODE=mock for UI/DB testing or mount GEMMA_MODEL_PATH for real inference.")

    try:
        # Extract text – works for images, PDFs, Word, Excel, PowerPoint, plain text
        extracted_text = gemma.extract_text(str(file_path))

        # Generate checklist suggestions
        ai_suggestions = gemma.generate_checklist_suggestions(extracted_text, document.doc_type)

        # Build markdown output
        markdown = generate_markdown_output(extracted_text, ai_suggestions)

        # Persist to DB
        document.ocr_markdown_output = markdown
        for item in document.checklist_items:
            if item.question in ai_suggestions:
                item.ai_suggested_value = ai_suggestions[item.question]
                item.remarks = f"AI suggests: {ai_suggestions[item.question]}"

        db.commit()

        return {
            "message": "OCR extraction completed successfully",
            "file_type": file_path.suffix.lower(),
            "suggestions": ai_suggestions,
            "extracted_text_preview": extracted_text[:500]
        }

    except RuntimeError as re_err:
        # Missing library (pdf2image, python-docx, etc.)
        db.rollback()
        logger.error(f"Missing dependency: {re_err}")
        raise HTTPException(status_code=500, detail=str(re_err))
    except ValueError as ve:
        # Unsupported file type or empty PDF
        db.rollback()
        raise HTTPException(status_code=422, detail=str(ve))
    except Exception as e:
        db.rollback()
        logger.error(f"OCR extraction error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"OCR extraction failed: {str(e)}")

# ==================== Checklist Endpoint ====================
@app.post("/checklists/document/{document_id}/responses")
async def save_checklist_responses(document_id: int, responses: List[ChecklistResponse], current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    document = db.query(Document).filter(Document.id == document_id).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    try:
        for response in responses:
            item = db.query(ChecklistItem).filter(ChecklistItem.id == response.itemId, ChecklistItem.document_id == document_id).first()
            if item:
                item.value = response.value
                item.remarks = response.remarks
        db.commit()
        return {"message": "Checklist responses saved successfully"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to save responses: {str(e)}")

# ==================== Health / Test Endpoints ====================
@app.get("/health")
async def health_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "healthy", "database": "connected", "ocr_mode": os.getenv("OCR_MODE", "mock"), "timestamp": datetime.utcnow()}

@app.post("/test/create-sample-po")
async def create_sample_po(db: Session = Depends(get_db)):
    vendor = db.query(User).filter(User.role == "Vendor").first()
    if not vendor:
        raise HTTPException(status_code=404, detail="No vendor found. Please seed first.")
    po = PurchaseOrder(title="Sample Purchase Order", status="Draft", vendor_id=vendor.id, vendor_name=vendor.name)
    db.add(po)
    db.commit()
    db.refresh(po)
    return {"id": po.id, "title": po.title, "message": "Sample PO created"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)