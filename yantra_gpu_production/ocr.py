from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Form, status, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.staticfiles import StaticFiles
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
from dotenv import load_dotenv

load_dotenv()

SQLALCHEMY_DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql+psycopg2://yantra_user:yantra_password@postgres:5432/yantra_db",
)

logger.info("Database configuration loaded")

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    pool_pre_ping=True
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

Base = declarative_base()


def run_compatibility_migrations() -> None:
    """
    Safe additive migrations for databases created by older ZIPs.
    Only adds columns/tables – never drops data.
    """
    try:
        inspector = inspect(engine)
        tables = set(inspector.get_table_names())
        with engine.begin() as conn:
            if "users" in tables:
                cols = {c["name"] for c in inspector.get_columns("users")}
                if "created_at" not in cols:
                    conn.execute(text(
                        "ALTER TABLE users ADD COLUMN created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP"
                    ))

            if "documents" in tables:
                cols = {c["name"] for c in inspector.get_columns("documents")}
                if "po_id" not in cols:
                    conn.execute(text("ALTER TABLE documents ADD COLUMN po_id INTEGER"))
                    if "purchase_order_id" in cols:
                        conn.execute(text(
                            "UPDATE documents SET po_id = purchase_order_id WHERE po_id IS NULL"
                        ))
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
                    conn.execute(text(
                        "ALTER TABLE purchase_orders ADD COLUMN required_version INTEGER DEFAULT 0"
                    ))

            # ── NEW: messages table with version column ──────────────────────
            if "messages" not in tables:
                conn.execute(text("""
                    CREATE TABLE IF NOT EXISTS messages (
                        id SERIAL PRIMARY KEY,
                        po_id INTEGER REFERENCES purchase_orders(id) ON DELETE CASCADE,
                        sender_id INTEGER REFERENCES users(id),
                        sender_name VARCHAR NOT NULL,
                        sender_role VARCHAR NOT NULL,
                        content TEXT NOT NULL,
                        version INTEGER DEFAULT NULL,
                        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                    )
                """))
            else:
                msg_cols = {c["name"] for c in inspector.get_columns("messages")}
                if "version" not in msg_cols:
                    conn.execute(text(
                        "ALTER TABLE messages ADD COLUMN version INTEGER DEFAULT NULL"
                    ))

            # ── checklist_items – ensure all columns exist with correct types ──
            if "checklist_items" in tables:
                ci_cols_raw  = inspector.get_columns("checklist_items")
                ci_cols      = {c["name"] for c in ci_cols_raw}
                ci_col_types = {c["name"]: str(c["type"]).upper() for c in ci_cols_raw}

                if "value" not in ci_cols:
                    conn.execute(text("ALTER TABLE checklist_items ADD COLUMN value VARCHAR"))
                if "remarks" not in ci_cols:
                    conn.execute(text("ALTER TABLE checklist_items ADD COLUMN remarks TEXT"))
                if "ai_suggested_value" not in ci_cols:
                    conn.execute(text("ALTER TABLE checklist_items ADD COLUMN ai_suggested_value VARCHAR"))

                if "agency_finalised" not in ci_cols:
                    # Does not exist yet — add as VARCHAR
                    conn.execute(text(
                        "ALTER TABLE checklist_items ADD COLUMN agency_finalised VARCHAR"
                    ))
                else:
                    # Exists — fix it if it was created as BOOLEAN by an older migration
                    col_type = ci_col_types.get("agency_finalised", "")
                    if "BOOL" in col_type or col_type == "BOOLEAN":
                        conn.execute(text(
                            "ALTER TABLE checklist_items "
                            "ALTER COLUMN agency_finalised "
                            "TYPE VARCHAR USING CASE "
                            "  WHEN agency_finalised IS NULL THEN NULL "
                            "  WHEN agency_finalised = TRUE  THEN 'Saved' "
                            "  ELSE NULL "
                            "END"
                        ))
                        logger.info(
                            "Migrated checklist_items.agency_finalised from BOOLEAN to VARCHAR"
                        )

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
    documents   = relationship("Document",   back_populates="purchase_order", cascade="all, delete-orphan")
    history     = relationship("History",    back_populates="purchase_order", cascade="all, delete-orphan")
    submissions = relationship("Submission", back_populates="purchase_order", cascade="all, delete-orphan")
    messages    = relationship("Message",    back_populates="purchase_order", cascade="all, delete-orphan")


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
    checklist_items = relationship(
        "ChecklistItem", back_populates="document", cascade="all, delete-orphan"
    )


class ChecklistItem(Base):
    __tablename__ = "checklist_items"
    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id"))
    question = Column(String)
    value = Column(String, nullable=True)
    remarks = Column(Text, nullable=True)
    ai_suggested_value = Column(String, nullable=True)
    agency_finalised = Column(String, nullable=True, default=None)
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


class Message(Base):
    __tablename__ = "messages"
    id = Column(Integer, primary_key=True, index=True)
    po_id = Column(Integer, ForeignKey("purchase_orders.id"))
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    sender_name = Column(String, nullable=False)
    sender_role = Column(String, nullable=False)
    content = Column(Text, nullable=False)
    version = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    purchase_order = relationship("PurchaseOrder", back_populates="messages")


# Run migrations then create any missing tables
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
    checklistResponses: Optional[List[dict]] = None


class DocumentRemarksPayload(BaseModel):
    vendor_remarks: Optional[str] = None
    agency_remarks: Optional[str] = None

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


class MessagePayload(BaseModel):
    content: str
    version: Optional[int] = None


class SaveAgencyChecklistPayload(BaseModel):
    version: int
    doc_type: str
    responses: List[dict]


# ==================== File Type Helpers ====================

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".bmp", ".tiff", ".tif", ".webp", ".gif"}
PDF_EXTENSIONS   = {".pdf"}
WORD_EXTENSIONS  = {".doc", ".docx"}
EXCEL_EXTENSIONS = {".xls", ".xlsx"}
PPT_EXTENSIONS   = {".ppt", ".pptx"}
TEXT_EXTENSIONS  = {".txt", ".csv", ".md", ".json", ".xml", ".html", ".htm"}

# Placeholder sentinel – files whose original name starts with this are skipped
_PLACEHOLDER_PREFIX = "_placeholder_"


def _is_placeholder(filename: str) -> bool:
    """Return True if this upload is a synthetic placeholder, not a real document."""
    return Path(filename).name.startswith(_PLACEHOLDER_PREFIX)


def _pdf_to_pil_images(pdf_path: str, dpi: int = 200) -> list:
    try:
        import fitz
    except ImportError:
        raise RuntimeError("PyMuPDF is not installed. Run: pip install PyMuPDF")
    images = []
    try:
        doc = fitz.open(pdf_path)
        zoom = dpi / 72
        mat = fitz.Matrix(zoom, zoom)
        for page_num in range(len(doc)):
            page = doc.load_page(page_num)
            pix = page.get_pixmap(matrix=mat)
            img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
            images.append(img)
        doc.close()
    except Exception as e:
        raise RuntimeError(f"Failed to convert PDF to images: {e}")
    return images


def _docx_to_text(file_path: str) -> str:
    try:
        from docx import Document as DocxDocument
        doc = DocxDocument(file_path)
        paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                for cell in row.cells:
                    if cell.text.strip():
                        paragraphs.append(cell.text.strip())
        return "\n".join(paragraphs)
    except ImportError:
        raise RuntimeError("python-docx is not installed. Run: pip install python-docx")


def _doc_to_text(file_path: str) -> str:
    try:
        import subprocess
        result = subprocess.run(
            ["antiword", file_path], capture_output=True, text=True, timeout=30
        )
        if result.returncode == 0 and result.stdout.strip():
            return result.stdout
    except (FileNotFoundError, Exception):
        pass
    try:
        import textract
        raw = textract.process(file_path)
        return raw.decode("utf-8", errors="ignore")
    except ImportError:
        pass
    return _docx_to_text(file_path)


def _xlsx_to_text(file_path: str) -> str:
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
        raise RuntimeError("openpyxl is not installed. Run: pip install openpyxl")


def _xls_to_text(file_path: str) -> str:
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
        raise RuntimeError("xlrd is not installed. Run: pip install xlrd")


def _pptx_to_text(file_path: str) -> str:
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
        raise RuntimeError("python-pptx is not installed. Run: pip install python-pptx")


def _text_file_to_text(file_path: str) -> str:
    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
        return f.read()


def _try_convert_to_pptx(ppt_path: str) -> Optional[str]:
    import subprocess, tempfile
    try:
        out_dir = tempfile.mkdtemp()
        result = subprocess.run(
            ["libreoffice", "--headless", "--convert-to", "pptx", "--outdir", out_dir, ppt_path],
            capture_output=True, timeout=60,
        )
        if result.returncode == 0:
            out_path = Path(out_dir) / (Path(ppt_path).stem + ".pptx")
            if out_path.exists():
                return str(out_path)
    except Exception:
        pass
    return None


# ==================== Gemma OCR / Document AI Service ====================

class GemmaOCRService:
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
        w, h = image.size
        return (
            "MOCK OCR MODE - no Gemma model was loaded.\n"
            f"Image processed successfully. Size: {w}x{h}.\n"
            "Use OCR_MODE=gemma and mount ./models/gemma-model for real OCR."
        )

    def _generate(
        self, prompt: str, image: Optional[Image.Image] = None, max_tokens: int = 1200
    ) -> str:
        if self.mode == "mock":
            if "answer each question" in prompt.lower():
                numbers = re.findall(r"^\s*(\d+)\.\s+", prompt, flags=re.MULTILINE)
                return "\n".join(f"{n}. NA" for n in numbers) or "1. NA"
            return "MOCK GEMMA RESPONSE - configure OCR_MODE=gemma for real model output."

        if self._model is None or self._processor is None:
            raise RuntimeError("Gemma model not loaded")

        device = next(self._model.parameters()).device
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
        ext = Path(file_path).suffix.lower()
        logger.info("Extracting text from %s", file_path)
        if ext in IMAGE_EXTENSIONS:
            return self._extract_from_image(Image.open(file_path))
        if ext in PDF_EXTENSIONS:
            images = _pdf_to_pil_images(file_path)
            if not images:
                raise ValueError("PDF appears to be empty or could not be converted.")
            page_texts = []
            max_pages = int(os.getenv("OCR_MAX_PDF_PAGES", "10"))
            for i, img in enumerate(images[:max_pages], 1):
                page_texts.append(f"--- Page {i} ---\n{self._extract_from_image(img)}")
            if len(images) > max_pages:
                page_texts.append(
                    f"--- Remaining pages skipped by OCR_MAX_PDF_PAGES={max_pages} ---"
                )
            return "\n\n".join(page_texts)
        if ext == ".docx": return _docx_to_text(file_path)
        if ext == ".doc":  return _doc_to_text(file_path)
        if ext == ".xlsx": return _xlsx_to_text(file_path)
        if ext == ".xls":  return _xls_to_text(file_path)
        if ext in {".pptx", ".ppt"}:
            if ext == ".ppt":
                converted = _try_convert_to_pptx(file_path)
                if converted:
                    return _pptx_to_text(converted)
            return _pptx_to_text(file_path)
        if ext in TEXT_EXTENSIONS:
            return _text_file_to_text(file_path)
        raise ValueError(f"Unsupported file type: '{ext}'.")

    def generate_checklist_suggestions(self, extracted_text: str, doc_type: str) -> dict:
        if doc_type == "BOM":
            questions = BOM_QUESTIONS
        else:
            questions = DRAWING_QUESTIONS

        prompt = (
            f"Based on the following extracted text from a {doc_type} document, "
            "answer each question with only 'Yes', 'No', or 'NA'. "
            "Return a numbered list only.\n\n"
            f"Extracted text:\n{extracted_text[:6000]}\n\n"
            f"Questions:\n{chr(10).join(f'{i+1}. {q}' for i, q in enumerate(questions))}\n\n"
            "Answer format:\n1. Yes\n2. No\n3. NA\n"
        )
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


# ==================== FastAPI App ====================

app = FastAPI()

# ---------------------------------------------------------------------------
# UPLOADS directory + static file serving
# ---------------------------------------------------------------------------
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "uploads"))
UPLOAD_DIR.mkdir(exist_ok=True)
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

# ---------------------------------------------------------------------------
# CORS – allow all origins for dev; tighten in production
# ---------------------------------------------------------------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

security = HTTPBearer()
JWT_SECRET = os.getenv(
    "JWT_SECRET", "change-this-dev-secret-please-use-32-plus-chars"
)
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 1440


@app.on_event("startup")
async def startup_event():
    logger.info("Preloading Gemma model...")
    gemma = GemmaOCRService()
    if gemma.mode == "gemma":
        if gemma.load():
            logger.info("Gemma model loaded successfully")
        else:
            logger.warning("Gemma model loading failed – OCR calls will error")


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
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
        )


def get_current_user(
    payload: dict = Depends(verify_token), db: Session = Depends(get_db)
):
    user = db.query(User).filter(User.id == payload["id"]).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


# ==================== Misc Helpers ====================

def _doc_url(file_path: str) -> str:
    if file_path.startswith("http://") or file_path.startswith("https://"):
        return file_path
    p = Path(file_path)
    parts = p.parts
    if parts and parts[0].lower() == "uploads":
        bare_name = str(Path(*parts[1:]))
    else:
        bare_name = str(p)
    return f"/uploads/{bare_name}"


def generate_markdown_output(text: str, suggestions: dict) -> str:
    markdown = f"# Extracted Content\n\n{text}\n\n"
    markdown += "# AI Suggestions\n\n"
    for question, suggestion in suggestions.items():
        markdown += f"- **{question}**: {suggestion}\n"
    return markdown


# ==================== Checklist Question Lists ====================

DRAWING_QUESTIONS = [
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

BOM_QUESTIONS = [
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


# ==================== Seed Database ====================

def seed_database():
    db = SessionLocal()
    try:
        if db.query(User).count() == 0:
            vendor_password = bcrypt.hashpw(b"password123", bcrypt.gensalt()).decode()
            vendor = User(
                name="Bharat Electronics Ltd.",
                email="bel@bel.co.in",
                password=vendor_password,
                role="Vendor",
            )
            db.add(vendor)

            agency_password = bcrypt.hashpw(b"password123", bcrypt.gensalt()).decode()
            agency = User(
                name="CQAE(WE)",
                email="cqae@gov.in",
                password=agency_password,
                role="VettingAgency",
            )
            db.add(agency)
            db.commit()

            sample_po = PurchaseOrder(
                title="Sample Purchase Order",
                status="Draft",
                vendor_id=vendor.id,
                vendor_name=vendor.name,
            )
            db.add(sample_po)
            db.flush()

            db.add(
                History(
                    po_id=sample_po.id,
                    action="Purchase Order Created",
                    from_status=None,
                    to_status="Draft",
                    remarks="Initial creation",
                    user_name=vendor.name,
                    created_at=datetime.utcnow(),
                )
            )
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
        if not user or not bcrypt.checkpw(
            payload.password.encode(), user.password.encode()
        ):
            raise HTTPException(status_code=401, detail="Invalid credentials")
        token = create_access_token({"id": user.id, "role": user.role})
        return {
            "token": token,
            "user": {
                "id": user.id,
                "name": user.name,
                "email": user.email,
                "role": user.role,
            },
        }
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=500, detail="Internal server error")


@app.get("/auth/me")
async def get_current_user_info(current_user: User = Depends(get_current_user)):
    return {
        "id": current_user.id,
        "name": current_user.name,
        "email": current_user.email,
        "role": current_user.role,
    }


# ==================== Purchase Order Endpoints ====================

def _po_list_item(po: PurchaseOrder) -> dict:
    return {
        "id": po.id,
        "title": po.title,
        "vendor_name": po.vendor_name or "Unknown Vendor",
        "status": po.status,
        "updated_at": po.updated_at,
        "created_at": po.created_at,
        "required_version": po.required_version or 0,
    }


@app.get("/purchase-orders/agency")
async def get_agency_purchase_orders(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "VettingAgency":
        raise HTTPException(status_code=403, detail="Agency access required.")
    pos = db.query(PurchaseOrder).order_by(PurchaseOrder.updated_at.desc()).all()
    return [_po_list_item(po) for po in pos]


@app.get("/purchase-orders/agency/pending")
async def get_pending_purchase_orders(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role not in ("VettingAgency", "Vendor"):
        raise HTTPException(status_code=403, detail="Not authorized")
    pos = (
        db.query(PurchaseOrder)
        .filter(PurchaseOrder.status == "Submitted")
        .order_by(PurchaseOrder.updated_at.desc())
        .all()
    )
    return [_po_list_item(po) for po in pos]


@app.get("/purchase-orders/agency/approved")
async def get_approved_purchase_orders(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role not in ("VettingAgency", "Vendor"):
        raise HTTPException(status_code=403, detail="Not authorized")
    pos = (
        db.query(PurchaseOrder)
        .filter(PurchaseOrder.status == "Approved")
        .order_by(PurchaseOrder.updated_at.desc())
        .all()
    )
    return [_po_list_item(po) for po in pos]


@app.get("/purchase-orders/agency/returned")
async def get_returned_purchase_orders(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role not in ("VettingAgency", "Vendor"):
        raise HTTPException(status_code=403, detail="Not authorized")
    pos = (
        db.query(PurchaseOrder)
        .filter(PurchaseOrder.status == "Returned for Correction")
        .order_by(PurchaseOrder.updated_at.desc())
        .all()
    )
    return [_po_list_item(po) for po in pos]


@app.get("/purchase-orders/agency/under-review")
async def get_under_review_purchase_orders(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "VettingAgency":
        raise HTTPException(status_code=403, detail="Not authorized")
    pos = (
        db.query(PurchaseOrder)
        .filter(PurchaseOrder.status == "Under Review")
        .order_by(PurchaseOrder.updated_at.desc())
        .all()
    )
    return [_po_list_item(po) for po in pos]


@app.get("/purchase-orders/vendor")
async def get_vendor_purchase_orders(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role == "Vendor":
        pos = (
            db.query(PurchaseOrder)
            .filter(PurchaseOrder.vendor_id == current_user.id)
            .order_by(PurchaseOrder.updated_at.desc())
            .all()
        )
    else:
        pos = db.query(PurchaseOrder).order_by(PurchaseOrder.updated_at.desc()).all()
    return [_po_list_item(po) for po in pos]


@app.get("/purchase-orders")
async def get_all_purchase_orders(
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(PurchaseOrder)
    if current_user.role == "Vendor":
        query = query.filter(PurchaseOrder.vendor_id == current_user.id)
    pos = query.offset(skip).limit(limit).order_by(PurchaseOrder.updated_at.desc()).all()
    return [_po_list_item(po) for po in pos]


@app.get("/purchase-orders/{id}")
async def get_purchase_order(
    id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    purchase_order = db.query(PurchaseOrder).filter(PurchaseOrder.id == id).first()
    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    if current_user.role == "Vendor" and purchase_order.vendor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    documents   = db.query(Document).filter(Document.po_id == id).all()
    history     = (
        db.query(History)
        .filter(History.po_id == id)
        .order_by(History.created_at.desc())
        .all()
    )
    submissions = db.query(Submission).filter(Submission.po_id == id).all()

    return {
        "id": purchase_order.id,
        "title": purchase_order.title,
        "vendor_name": purchase_order.vendor_name,
        "status": purchase_order.status,
        "required_version": purchase_order.required_version or 0,
        "documents": [
            {
                "id": doc.id,
                "file_name": doc.file_name,
                "file_path": _doc_url(doc.file_path),
                "doc_type": doc.doc_type,
                "version": doc.version,
                "uploaded_at": doc.uploaded_at,
                "vendor_remarks": doc.vendor_remarks,
                "agency_remarks": doc.agency_remarks,
                "ocrResult": (
                    {"markdown_output": doc.ocr_markdown_output}
                    if doc.ocr_markdown_output
                    else None
                ),
                "checklist": [
                    {
                        "id": item.id,
                        "question": item.question,
                        "value": item.value,
                        "remarks": item.remarks,
                        "ai_suggested_value": item.ai_suggested_value,
                        "agency_finalised": item.agency_finalised,
                    }
                    for item in doc.checklist_items
                ],
            }
            for doc in documents
        ],
        "history": [
            {
                "id": h.id,
                "action": h.action,
                "from_status": h.from_status,
                "to_status": h.to_status,
                "created_at": h.created_at,
                "remarks": h.remarks,
                "user_name": h.user_name,
            }
            for h in history
        ],
        "submissions": [
            {"agency_remarks": s.agency_remarks, "submitted_at": s.submitted_at}
            for s in submissions
        ],
    }


@app.post("/purchase-orders")
async def create_purchase_order(
    payload: CreatePurchaseOrderPayload,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "Vendor":
        raise HTTPException(status_code=403, detail="Only vendors can create purchase orders")
    po = PurchaseOrder(
        title=payload.title,
        status="Draft",
        vendor_id=current_user.id,
        vendor_name=current_user.name,
    )
    db.add(po)
    db.flush()

    db.add(
        History(
            po_id=po.id,
            action="Purchase Order Created",
            from_status=None,
            to_status="Draft",
            remarks="Vendor created purchase order",
            user_name=current_user.name,
            created_at=datetime.utcnow(),
        )
    )
    db.commit()
    db.refresh(po)
    return {"id": po.id, "title": po.title, "status": po.status}


@app.post("/purchase-orders/{id}/submit")
async def submit_purchase_order(
    id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    purchase_order = db.query(PurchaseOrder).filter(PurchaseOrder.id == id).first()
    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    if current_user.role != "Vendor" or purchase_order.vendor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    SUBMITTABLE_STATUSES = {"Draft", "Returned for Correction", "Resubmitted"}
    if purchase_order.status not in SUBMITTABLE_STATUSES:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot submit a purchase order with status '{purchase_order.status}'.",
        )

    try:
        old_status = purchase_order.status
        purchase_order.status = "Submitted"
        db.add(
            History(
                po_id=id,
                action="Submitted to Agency",
                from_status=old_status,
                to_status="Submitted",
                remarks="Vendor submitted for agency review",
                user_name=current_user.name,
                created_at=datetime.utcnow(),
            )
        )
        db.add(Submission(po_id=id, agency_remarks=None, submitted_at=datetime.utcnow()))
        db.commit()
        return {"message": "Purchase order submitted successfully", "status": "Submitted"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to submit: {str(e)}")


@app.post("/purchase-orders/{id}/status")
async def update_purchase_order_status(
    id: int,
    payload: StatusUpdatePayload,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    purchase_order = db.query(PurchaseOrder).filter(PurchaseOrder.id == id).first()
    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    if current_user.role != "VettingAgency":
        raise HTTPException(status_code=403, detail="Only vetting agency can update status")
    try:
        old_status = purchase_order.status
        purchase_order.status = payload.status
        db.add(
            History(
                po_id=id,
                action="Status Updated",
                from_status=old_status,
                to_status=payload.status,
                remarks=payload.remarks,
                user_name=current_user.name,
                created_at=datetime.utcnow(),
            )
        )

        if payload.status == "Returned for Correction":
            purchase_order.required_version = payload.version if payload.version else 1
            current_docs = db.query(Document).filter(Document.po_id == id).all()
            current_version = max((doc.version for doc in current_docs), default=0)
            for doc in db.query(Document).filter(
                Document.po_id == id, Document.version == current_version
            ).all():
                doc.agency_remarks = payload.remarks

        sub = db.query(Submission).filter(Submission.po_id == id).first()
        if sub:
            sub.agency_remarks = payload.remarks

        if payload.checklistResponses:
            current_docs = db.query(Document).filter(Document.po_id == id).all()
            current_version = max((doc.version for doc in current_docs), default=0)
            version_docs = {doc.doc_type: doc for doc in current_docs if doc.version == current_version}

            for resp in payload.checklistResponses:
                item_id = resp.get("itemId")
                value = resp.get("value", "")
                remarks_text = resp.get("remarks", "")
                doc_type = resp.get("docType", "")

                if item_id:
                    item = db.query(ChecklistItem).filter(ChecklistItem.id == item_id).first()
                    if item:
                        item.value = value
                        item.remarks = remarks_text
                        item.agency_finalised = payload.status
                else:
                    question = resp.get("question", "")
                    if doc_type and doc_type in version_docs:
                        doc = version_docs[doc_type]
                        matched = next(
                            (ci for ci in doc.checklist_items if ci.question == question), None
                        )
                        if matched:
                            matched.value = value
                            matched.remarks = remarks_text
                            matched.agency_finalised = payload.status

        db.commit()
        return {"message": f"Purchase order status updated to '{payload.status}'"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to update status: {str(e)}")


# ==================== Document Upload Endpoint ====================
# ─────────────────────────────────────────────────────────────────
# doc_mode: "BOM" | "Drawing" | "Both"  (Form field, default "Both")
#
# When doc_mode == "BOM"     → only bom is required; drawing may be absent
#                              or a synthetic _placeholder_ blob from the FE.
# When doc_mode == "Drawing" → only drawing is required; bom may be absent
#                              or a synthetic _placeholder_ blob.
# When doc_mode == "Both"    → both files are required (original behaviour).
# ─────────────────────────────────────────────────────────────────

@app.post("/documents/purchase-order/{po_id}")
async def upload_documents(
    po_id: int,
    # Both files are now Optional so FastAPI won't 422 when only one is sent
    bom: Optional[UploadFile] = File(None),
    drawing: Optional[UploadFile] = File(None),
    remarks: Optional[str] = Form(None),
    doc_mode: Optional[str] = Form("Both"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # ── Normalise doc_mode ────────────────────────────────────────────────────
    mode = (doc_mode or "Both").strip()
    if mode not in ("BOM", "Drawing", "Both"):
        mode = "Both"

    # ── Decide which uploads are "real" (not placeholders, not None) ──────────
    want_bom     = mode in ("BOM", "Both")
    want_drawing = mode in ("Drawing", "Both")

    bom_real     = bom     is not None and not _is_placeholder(bom.filename or "")
    drawing_real = drawing is not None and not _is_placeholder(drawing.filename or "")

    # ── Auth & status checks ──────────────────────────────────────────────────
    purchase_order = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    if current_user.role != "Vendor" or purchase_order.vendor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    UPLOADABLE_STATUSES = {"Draft", "Returned for Correction"}
    if purchase_order.status not in UPLOADABLE_STATUSES:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot upload documents when status is '{purchase_order.status}'.",
        )

    # ── Validate that required real files are present ─────────────────────────
    if want_bom and not bom_real:
        raise HTTPException(
            status_code=422,
            detail="A real BOM file is required for the selected document type.",
        )
    if want_drawing and not drawing_real:
        raise HTTPException(
            status_code=422,
            detail="A real Drawing file is required for the selected document type.",
        )

    # ── Compute next version ──────────────────────────────────────────────────
    existing_docs = db.query(Document).filter(Document.po_id == po_id).all()
    next_version  = max((doc.version for doc in existing_docs), default=0) + 1

    try:
        saved_docs: list = []

        # ── Save BOM ──────────────────────────────────────────────────────────
        if want_bom and bom_real:
            bom_filename  = f"po_{po_id}_v{next_version}_bom_{bom.filename}"
            bom_disk_path = UPLOAD_DIR / bom_filename
            with open(bom_disk_path, "wb") as buf:
                shutil.copyfileobj(bom.file, buf)

            bom_doc = Document(
                po_id=po_id,
                file_name=bom.filename,
                file_path=bom_filename,
                doc_type="BOM",
                version=next_version,
                vendor_remarks=remarks,
                uploaded_at=datetime.utcnow(),
            )
            db.add(bom_doc)
            db.flush()
            for question in BOM_QUESTIONS:
                db.add(ChecklistItem(
                    document_id=bom_doc.id,
                    question=question,
                    value=None,
                    remarks=None,
                    ai_suggested_value=None,
                ))
            saved_docs.append("BOM")

        # ── Save Drawing ──────────────────────────────────────────────────────
        if want_drawing and drawing_real:
            drawing_filename  = f"po_{po_id}_v{next_version}_drawing_{drawing.filename}"
            drawing_disk_path = UPLOAD_DIR / drawing_filename
            with open(drawing_disk_path, "wb") as buf:
                shutil.copyfileobj(drawing.file, buf)

            drawing_doc = Document(
                po_id=po_id,
                file_name=drawing.filename,
                file_path=drawing_filename,
                doc_type="Drawing",
                version=next_version,
                vendor_remarks=remarks,
                uploaded_at=datetime.utcnow(),
            )
            db.add(drawing_doc)
            db.flush()
            for question in DRAWING_QUESTIONS:
                db.add(ChecklistItem(
                    document_id=drawing_doc.id,
                    question=question,
                    value=None,
                    remarks=None,
                    ai_suggested_value=None,
                ))
            saved_docs.append("Drawing")

        # ── History entry ─────────────────────────────────────────────────────
        db.add(
            History(
                po_id=po_id,
                action="Documents Uploaded",
                from_status=purchase_order.status,
                to_status=purchase_order.status,
                remarks=remarks or f"Version {next_version} uploaded ({', '.join(saved_docs)})",
                user_name=current_user.name,
                created_at=datetime.utcnow(),
            )
        )

        db.commit()
        return {
            "message": "Documents uploaded successfully",
            "version": next_version,
            "uploaded": saved_docs,
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to upload documents: {str(e)}")


# ==================== Messaging Endpoints ====================

@app.get("/purchase-orders/{id}/messages")
async def get_messages(
    id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    purchase_order = db.query(PurchaseOrder).filter(PurchaseOrder.id == id).first()
    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    if current_user.role == "Vendor" and purchase_order.vendor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")
    msgs = (
        db.query(Message)
        .filter(Message.po_id == id)
        .order_by(Message.created_at.asc())
        .all()
    )
    return [
        {
            "id": m.id,
            "po_id": m.po_id,
            "sender_name": m.sender_name,
            "sender_role": m.sender_role,
            "content": m.content,
            "version": m.version,
            "created_at": m.created_at,
        }
        for m in msgs
    ]


@app.post("/purchase-orders/{id}/messages")
async def send_message(
    id: int,
    payload: MessagePayload,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    purchase_order = db.query(PurchaseOrder).filter(PurchaseOrder.id == id).first()
    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    if current_user.role == "Vendor" and purchase_order.vendor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")
    if not payload.content.strip():
        raise HTTPException(status_code=400, detail="Message content cannot be empty")

    version = payload.version
    if version is None:
        docs = db.query(Document).filter(Document.po_id == id).all()
        if docs:
            version = max(doc.version for doc in docs)

    msg = Message(
        po_id=id,
        sender_id=current_user.id,
        sender_name=current_user.name,
        sender_role=current_user.role,
        content=payload.content.strip(),
        version=version,
        created_at=datetime.utcnow(),
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return {
        "id": msg.id,
        "po_id": msg.po_id,
        "sender_name": msg.sender_name,
        "sender_role": msg.sender_role,
        "content": msg.content,
        "version": msg.version,
        "created_at": msg.created_at,
    }


# ==================== Checklist Summary Endpoint ====================

@app.get("/purchase-orders/{po_id}/checklist-summary/{version}")
async def get_checklist_summary(
    po_id: int,
    version: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    purchase_order = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    if current_user.role == "Vendor" and purchase_order.vendor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    docs = (
        db.query(Document)
        .filter(Document.po_id == po_id, Document.version == version)
        .all()
    )

    result = {}
    for doc in docs:
        result[doc.doc_type] = {
            "document_id": doc.id,
            "file_name": doc.file_name,
            "agency_remarks": doc.agency_remarks,
            "vendor_remarks": doc.vendor_remarks,
            "checklist": [
                {
                    "id": item.id,
                    "question": item.question,
                    "value": item.value,
                    "remarks": item.remarks,
                    "ai_suggested_value": item.ai_suggested_value,
                    "agency_finalised": item.agency_finalised,
                }
                for item in doc.checklist_items
            ],
        }
    return {
        "po_id": po_id,
        "po_title": purchase_order.title,
        "version": version,
        "documents": result,
    }


# ==================== Agency Save Checklist Endpoint ====================

@app.post("/purchase-orders/{po_id}/save-checklist")
async def save_agency_checklist(
    po_id: int,
    payload: SaveAgencyChecklistPayload,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "VettingAgency":
        raise HTTPException(status_code=403, detail="Only vetting agency can save checklists")

    purchase_order = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")

    doc = (
        db.query(Document)
        .filter(
            Document.po_id == po_id,
            Document.version == payload.version,
            Document.doc_type == payload.doc_type,
        )
        .first()
    )
    if not doc:
        raise HTTPException(
            status_code=404,
            detail=f"Document not found for version {payload.version} / {payload.doc_type}",
        )

    try:
        item_map_by_id: dict = {item.id: item for item in doc.checklist_items}
        item_map_by_q: dict  = {item.question: item for item in doc.checklist_items}

        for resp in payload.responses:
            item_id  = resp.get("itemId")
            question = resp.get("question", "")
            value    = resp.get("value", "")
            remarks_text = resp.get("remarks", "")

            item = item_map_by_id.get(item_id) if item_id else item_map_by_q.get(question)
            if item:
                item.value   = value
                item.remarks = remarks_text
                item.agency_finalised = "Saved"

        db.commit()
        return {
            "message": "Checklist saved successfully",
            "po_id": po_id,
            "version": payload.version,
            "doc_type": payload.doc_type,
            "saved_count": len(payload.responses),
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to save checklist: {str(e)}")


# ==================== Agency Clear Checklist Endpoint ====================

@app.delete("/purchase-orders/{po_id}/clear-checklist/{version}/{doc_type}")
async def clear_agency_checklist(
    po_id: int,
    version: int,
    doc_type: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "VettingAgency":
        raise HTTPException(status_code=403, detail="Only vetting agency can clear checklists")

    purchase_order = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not purchase_order:
        raise HTTPException(status_code=404, detail="Purchase order not found")

    doc = (
        db.query(Document)
        .filter(
            Document.po_id == po_id,
            Document.version == version,
            Document.doc_type == doc_type,
        )
        .first()
    )
    if not doc:
        raise HTTPException(
            status_code=404,
            detail=f"Document not found for version {version} / {doc_type}",
        )

    try:
        cleared_count = 0
        for item in doc.checklist_items:
            item.value          = None
            item.remarks        = None
            item.agency_finalised = None
            cleared_count += 1

        doc.ocr_markdown_output = None

        db.commit()
        return {
            "message": f"Checklist cleared successfully for version {version} / {doc_type}",
            "cleared_items": cleared_count,
            "ocr_cache_cleared": True,
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to clear checklist: {str(e)}")


# ==================== OCR / Compare-Checklist Endpoints ====================

@app.post("/ocr/compare-checklist/{document_id}")
async def compare_checklist(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    document = db.query(Document).filter(Document.id == document_id).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    if not document.ocr_markdown_output or not document.ocr_markdown_output.strip():
        raise HTTPException(
            status_code=400,
            detail="No extracted data found. Run the Analyze step first.",
        )

    markdown = document.ocr_markdown_output
    extracted_text = markdown
    if "# AI Suggestions" in markdown:
        extracted_text = markdown.split("# AI Suggestions")[0]
    if "# Extracted Content" in extracted_text:
        extracted_text = extracted_text.replace("# Extracted Content", "").strip()

    gemma = GemmaOCRService()
    if not gemma.load():
        raise HTTPException(status_code=500, detail="Could not load Gemma model for comparison.")

    try:
        suggestions = gemma.generate_checklist_suggestions(extracted_text, document.doc_type)

        # ── FIX: persist suggestions to DB so they survive a page refresh ──
        for item in document.checklist_items:
            if item.question in suggestions:
                item.ai_suggested_value = suggestions[item.question]
                # Only set remarks if not already manually edited by agency
                if not item.agency_finalised:
                    item.remarks = f"AI suggests: {suggestions[item.question]}"

        db.commit()
        # ── END FIX ──

        return {
            "message": "Checklist comparison completed successfully",
            "document_id": document_id,
            "doc_type": document.doc_type,
            "suggestions": suggestions,
        }
    except Exception as e:
        db.rollback()
        logger.error(f"Checklist comparison error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Checklist comparison failed: {str(e)}")

@app.put("/documents/{document_id}/remarks")
async def update_document_remarks(
    document_id: int,
    payload: DocumentRemarksPayload,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    document = db.query(Document).filter(Document.id == document_id).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    if current_user.role == "Vendor" and payload.agency_remarks is not None:
        raise HTTPException(status_code=403, detail="Vendor cannot edit agency remarks")
    if current_user.role == "VettingAgency" and payload.vendor_remarks is not None:
        raise HTTPException(status_code=403, detail="Agency cannot edit vendor remarks")

    po = db.query(PurchaseOrder).filter(PurchaseOrder.id == document.po_id).first()
    if current_user.role == "Vendor" and po.vendor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    if payload.vendor_remarks is not None:
        document.vendor_remarks = payload.vendor_remarks
    if payload.agency_remarks is not None:
        document.agency_remarks = payload.agency_remarks

    db.commit()
    db.refresh(document)
    return {
        "message": "Remarks updated",
        "vendor_remarks": document.vendor_remarks,
        "agency_remarks": document.agency_remarks,
    }

@app.post("/ocr/extract/{document_id}")
async def run_ocr_extraction(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    document = db.query(Document).filter(Document.id == document_id).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")

    disk_path = UPLOAD_DIR / document.file_path
    if not disk_path.exists():
        disk_path = Path(document.file_path)
    if not disk_path.exists():
        raise HTTPException(
            status_code=404,
            detail=f"Document file not found on disk: {document.file_path}",
        )

    if document.ocr_markdown_output and document.ocr_markdown_output.strip():
        suggestions = {
            item.question: item.ai_suggested_value
            for item in document.checklist_items
            if item.ai_suggested_value
        }
        return {
            "message": "Using cached OCR result",
            "cached": True,
            "file_type": disk_path.suffix.lower(),
            "suggestions": suggestions,
            "ocr_markdown_output": document.ocr_markdown_output,
        }

    gemma = GemmaOCRService()
    if not gemma.load():
        raise HTTPException(status_code=500, detail="Could not load Gemma model for OCR.")

    try:
        extracted_text  = gemma.extract_text(str(disk_path))
        ai_suggestions  = gemma.generate_checklist_suggestions(extracted_text, document.doc_type)
        markdown        = generate_markdown_output(extracted_text, ai_suggestions)
        document.ocr_markdown_output = markdown

        for item in document.checklist_items:
            if item.question in ai_suggestions:
                item.ai_suggested_value = ai_suggestions[item.question]
                item.remarks = f"AI suggests: {ai_suggestions[item.question]}"

        db.commit()
        return {
            "message": "OCR extraction completed successfully",
            "cached": False,
            "file_type": disk_path.suffix.lower(),
            "suggestions": ai_suggestions,
            "ocr_markdown_output": markdown,
            "extracted_text_preview": extracted_text[:500],
        }
    except RuntimeError as re_err:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(re_err))
    except ValueError as ve:
        db.rollback()
        raise HTTPException(status_code=422, detail=str(ve))
    except Exception as e:
        db.rollback()
        logger.error(f"OCR extraction error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"OCR extraction failed: {str(e)}")


# ==================== Checklist Endpoint ====================

@app.post("/checklists/document/{document_id}/responses")
async def save_checklist_responses(
    document_id: int,
    responses: List[ChecklistResponse],
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    document = db.query(Document).filter(Document.id == document_id).first()
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    try:
        for response in responses:
            item = (
                db.query(ChecklistItem)
                .filter(
                    ChecklistItem.id == response.itemId,
                    ChecklistItem.document_id == document_id,
                )
                .first()
            )
            if item:
                item.value   = response.value
                item.remarks = response.remarks
        db.commit()
        return {"message": "Checklist responses saved successfully"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to save responses: {str(e)}")


# ==================== Health / Test Endpoints ====================

@app.get("/health")
async def health_check(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))

        return {
            "status": "healthy",
            "database": "connected",
            "ocr_mode": os.getenv("OCR_MODE", "mock")
        }

    except Exception as e:
        return {
            "status": "unhealthy",
            "database": str(e)
        }

@app.post("/test/create-sample-po")
async def create_sample_po(db: Session = Depends(get_db)):
    vendor = db.query(User).filter(User.role == "Vendor").first()
    if not vendor:
        raise HTTPException(status_code=404, detail="No vendor found. Please seed first.")
    po = PurchaseOrder(
        title="Sample Purchase Order",
        status="Draft",
        vendor_id=vendor.id,
        vendor_name=vendor.name,
    )
    db.add(po)
    db.flush()
    db.add(
        History(
            po_id=po.id,
            action="Purchase Order Created",
            from_status=None,
            to_status="Draft",
            remarks="Test PO",
            user_name=vendor.name,
            created_at=datetime.utcnow(),
        )
    )
    db.commit()
    db.refresh(po)
    return {"id": po.id, "title": po.title, "message": "Sample PO created"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)