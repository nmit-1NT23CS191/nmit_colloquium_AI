"""
Document Ingestion & Processing Pipeline for NMIT Colloquium AI.

Supports:
- PDF (native text extraction with page provenance & OCR fallback)
- Scanned PDF (multi-page PyTesseract OCR with OpenCV enhancement)
- DOCX (text + embedded flyer image OCR)
- Images (PNG, JPG, JPEG with OCR)
- Plain text (TXT)

Features:
- Cryptographic SHA-256 fingerprinting to prevent redundant processing
- Document versioning & notice supersession (postponed/rescheduled/cancelled detection)
- Event metadata extraction (topic, speaker, department, date, time, venue, registration link, status)
- Structure-aware chunking preserving page numbers and event context
- Batched embedding generation via Ollama (nomic-embed-text)
- Persistent Qdrant vector indexing with metadata payload
- Dual consistency reconciliation across MongoDB and Qdrant
"""

import os
import re
import hashlib
import uuid
import datetime
from typing import Dict, Any, List, Optional, Tuple

import cv2
import numpy as np
from PIL import Image
import pytesseract
from pdf2image import convert_from_path

from src.core.database import db, get_next_sequence, insert_event, update_event_by_id, log_activity
from src.services.extractor import extract_event
from src.services.embedding_service import generate_embedding, validate_embedding, EMBEDDING_DIMENSION
from src.services.chunking_service import create_chunks_from_pages
from src.services.qdrant_service import qdrant_service
from src.services.docx_processor import extract_text_from_docx, configure_tesseract

from bson import ObjectId

# Configure Tesseract binary cross-platform (Linux/Docker PATH or Windows install)
configure_tesseract()


def sanitize_mongo_doc(doc: Any) -> Any:
    """Recursively strip or convert MongoDB ObjectId and non-serializable fields."""
    if isinstance(doc, dict):
        clean = {}
        for k, v in doc.items():
            if k == "_id":
                continue
            elif k == "embedding":
                continue
            else:
                clean[k] = sanitize_mongo_doc(v)
        return clean
    elif isinstance(doc, list):
        return [sanitize_mongo_doc(item) for item in doc]
    elif isinstance(doc, ObjectId):
        return str(doc)
    return doc


def compute_file_hash(filepath: str) -> str:
    """Calculate SHA-256 fingerprint of a file."""
    hasher = hashlib.sha256()
    with open(filepath, "rb") as f:
        while chunk := f.read(65536):
            hasher.update(chunk)
    return hasher.hexdigest()


def preprocess_cv_image(pil_image) -> np.ndarray:
    """Enhance image for OCR with grayscale conversion, contrast thresholding, and median blur."""
    img = np.array(pil_image)
    if len(img.shape) == 3 and img.shape[2] == 3:
        gray = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY)
    else:
        gray = img
    gray = cv2.threshold(gray, 150, 255, cv2.THRESH_BINARY)[1]
    gray = cv2.medianBlur(gray, 3)
    return gray


def run_ocr_on_image(pil_image) -> str:
    """Run dual-mode PSM OCR on a PIL image and return the best textual output."""
    try:
        processed = preprocess_cv_image(pil_image)
        ocr1 = pytesseract.image_to_string(processed, config="--psm 4")
        ocr2 = pytesseract.image_to_string(processed, config="--psm 6")
        return ocr1 if len(ocr1) > len(ocr2) else ocr2
    except Exception as e:
        print(f"[DocumentService] OCR error: {e}")
        return ""


def extract_pages_from_pdf(filepath: str) -> List[Dict[str, Any]]:
    """
    Extract text page-by-page from PDF.
    First attempts native PDF text extraction using pypdf/fitz if available,
    otherwise converts pages to images and runs high-accuracy PyTesseract OCR.
    """
    pages_data = []

    # 1. Try PyPDF native text extraction first for speed
    try:
        from pypdf import PdfReader
        reader = PdfReader(filepath)
        for idx, page in enumerate(reader.pages):
            page_text = page.extract_text() or ""
            # If native text is sufficient, keep it
            if len(page_text.strip()) > 60:
                pages_data.append({
                    "page_number": idx + 1,
                    "text": page_text
                })
    except Exception:
        pass

    # If native extraction didn't yield all pages or was empty (scanned PDF), use OCR
    if not pages_data:
        try:
            pil_pages = convert_from_path(filepath, dpi=300)
            for idx, pil_page in enumerate(pil_pages):
                page_text = run_ocr_on_image(pil_page)
                pages_data.append({
                    "page_number": idx + 1,
                    "text": page_text
                })
        except Exception as e:
            print(f"[DocumentService] PDF OCR conversion failed for {filepath}: {e}")

    return pages_data


def extract_pages_from_docx(filepath: str) -> List[Dict[str, Any]]:
    """Extract text and images from DOCX file using docx_processor."""
    text = extract_text_from_docx(filepath)
    return [{"page_number": 1, "text": text}]


def extract_pages_from_image(filepath: str) -> List[Dict[str, Any]]:
    """Extract text from standalone image (PNG, JPG, JPEG)."""
    try:
        pil_img = Image.open(filepath)
        text = run_ocr_on_image(pil_img)
        return [{"page_number": 1, "text": text}]
    except Exception as e:
        print(f"[DocumentService] Image OCR failed for {filepath}: {e}")
        return []


def extract_pages_from_txt(filepath: str) -> List[Dict[str, Any]]:
    """Read plain text document."""
    try:
        with open(filepath, "r", encoding="utf-8", errors="replace") as f:
            text = f.read()
        return [{"page_number": 1, "text": text}]
    except Exception as e:
        print(f"[DocumentService] TXT read failed: {e}")
        return []


def parse_document_file(filepath: str, filename: str) -> List[Dict[str, Any]]:
    """
    Parse document according to its file extension.
    Returns list of page dicts with page_number and text.
    """
    ext = filename.split(".")[-1].lower() if "." in filename else ""

    if ext == "pdf":
        return extract_pages_from_pdf(filepath)
    elif ext in ["docx", "doc"]:
        return extract_pages_from_docx(filepath)
    elif ext in ["png", "jpg", "jpeg", "webp", "tiff", "bmp"]:
        return extract_pages_from_image(filepath)
    elif ext in ["txt", "text", "md"]:
        return extract_pages_from_txt(filepath)
    else:
        raise ValueError(f"Unsupported file format: .{ext}")


def check_notice_supersession(event_data: Dict[str, Any]) -> Tuple[bool, Optional[Dict[str, Any]]]:
    """
    Check if the newly extracted event data supersedes an existing notice.
    Matches primarily by topic or speaker + department.
    """
    topic = event_data.get("topic", "").strip()
    if not topic or topic == "Colloquium Event":
        return False, None

    # Check for existing event with similar topic
    existing = db["colloquium_events"].find_one({
        "topic": {"$regex": re.escape(topic), "$options": "i"}
    })

    if existing:
        old_date = str(existing.get("date", "")).strip()
        new_date = str(event_data.get("date", "")).strip()
        old_status = str(existing.get("status", "scheduled")).lower()
        new_status = str(event_data.get("status", "scheduled")).lower()

        # If date is different or status changed (e.g. postponed or cancelled), it's a supersession
        if (new_date and new_date != "Date not found" and new_date != old_date) or (new_status != old_status):
            return True, existing

    return False, None


def ingest_document(
    filepath: str,
    filename: str,
    admin_email: str = "admin@nmit.edu",
    force: bool = False,
    admin_role: Optional[str] = None
) -> Dict[str, Any]:
    """
    Full document ingestion pipeline:
    1. Validation & Fingerprinting
    2. Page & Text Extraction with OCR fallback
    3. Event extraction & Normalization
    4. Duplicate / Supersession check
    5. Structure-aware Chunking
    6. Batched Embedding Generation
    7. Qdrant Indexing
    8. MongoDB Document & Event persistence
    """
    if not os.path.exists(filepath):
        raise FileNotFoundError(f"File not found: {filepath}")

    file_size = os.path.getsize(filepath)
    file_hash = compute_file_hash(filepath)

    # Check if exact identical file hash was already ingested
    existing_doc = db["documents"].find_one({"file_hash": file_hash})
    if existing_doc and not force:
        return sanitize_mongo_doc({
            "status": "duplicate",
            "message": f"Document '{filename}' with identical content has already been indexed.",
            "document_id": existing_doc.get("document_id"),
            "event_id": existing_doc.get("event_id"),
            "event": db["colloquium_events"].find_one({"id": existing_doc.get("event_id")}, {"_id": 0, "embedding": 0})
        })

    # Extract text by pages
    pages = parse_document_file(filepath, filename)
    full_text = "\n\n".join([p["text"] for p in pages if p["text"]])

    if not full_text.strip():
        raise ValueError("Could not extract any meaningful text or OCR content from the uploaded document.")

    # Extract structured event fields
    event = extract_event(full_text)

    # Detect event status (scheduled, postponed, cancelled)
    status = "scheduled"
    if re.search(r"\b(cancelled|canceled)\b", full_text, re.IGNORECASE):
        status = "cancelled"
    elif re.search(r"\b(postponed|rescheduled)\b", full_text, re.IGNORECASE):
        status = "postponed"
    event["status"] = status

    # Registration link extraction
    reg_match = re.search(r"(https?://[^\s]+|forms\.gle/[^\s]+|bit\.ly/[^\s]+)", full_text, re.IGNORECASE)
    event["registration_link"] = reg_match.group(1).strip() if reg_match else "Not Available"

    # Check for notice supersession
    is_superseded, prior_event = check_notice_supersession(event)
    document_id = f"doc_{uuid.uuid4().hex[:12]}"
    version = 1

    if is_superseded and prior_event:
        event_id = prior_event.get("id")
        event["id"] = event_id
        version = int(prior_event.get("version", 1)) + 1
        event["version"] = version

        print(f"[DocumentService] Superseding notice detected for Event ID {event_id}. Updating to version {version}...")

        # 1. Update structured event in MongoDB
        update_fields = {
            "date": event["date"],
            "time": event["time"],
            "venue": event["venue"],
            "status": status,
            "version": version,
            "superseded_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "registration_link": event["registration_link"]
        }
        update_event_by_id(event_id, update_fields)

        # 2. Mark previous documents as superseded in MongoDB
        db["documents"].update_many(
            {"event_id": event_id},
            {"$set": {"is_current": False, "status": "superseded"}}
        )

        # 3. Purge obsolete vector points from Qdrant so old date is never retrieved as current fact
        try:
            qdrant_service.delete_by_event_id(event_id)
            print(f"[DocumentService] Removed stale Qdrant points for superseded Event ID {event_id}")
        except Exception as e:
            print(f"[DocumentService] Warning: Failed to purge old Qdrant points: {e}")

    else:
        # Check standard duplicate check
        existing_dup = db["colloquium_events"].find_one({"topic": event["topic"], "date": event["date"]})
        if existing_dup and not force:
            return sanitize_mongo_doc({
                "status": "duplicate",
                "message": "An event with the same title and date already exists in the system.",
                "event": existing_dup
            })

        # New event insertion
        event_id = get_next_sequence("colloquium_events")
        event["id"] = event_id
        event["version"] = 1
        insert_event(event)

    # Metadata for chunking and Qdrant payloads
    doc_metadata = {
        "document_id": document_id,
        "filename": filename,
        "event_id": event_id,
        "topic": event.get("topic", ""),
        "speaker": event.get("speaker", ""),
        "department": event.get("department", ""),
        "event_date": event.get("date", ""),
        "venue": event.get("venue", ""),
        "version": version,
        "status": status
    }

    # Structure-aware chunking
    chunks = create_chunks_from_pages(pages, doc_metadata)
    print(f"[DocumentService] Generated {len(chunks)} structure-aware chunks for '{filename}'")

    # Generate embeddings in batches
    points_to_index = []
    for chunk in chunks:
        emb = generate_embedding(chunk["text"])
        if emb and validate_embedding(emb, EMBEDDING_DIMENSION):
            chunk["embedding"] = emb
            payload = {
                "document_id": document_id,
                "chunk_id": chunk["chunk_id"],
                "filename": filename,
                "event_id": event_id,
                "page_number": chunk["page_number"],
                "chunk_index": chunk["chunk_index"],
                "department": event.get("department", ""),
                "topic": event.get("topic", ""),
                "speaker": event.get("speaker", ""),
                "date": event.get("date", ""),
                "event_date": event.get("date", ""),
                "venue": event.get("venue", ""),
                "version": version,
                "status": status,
                "text": chunk["text"],
                "raw_content": chunk["raw_content"]
            }
            points_to_index.append({
                "chunk_id": chunk["chunk_id"],
                "embedding": emb,
                "payload": payload
            })
        else:
            print(f"[DocumentService] Warning: Failed embedding generation for chunk {chunk['chunk_id']}")

    # Index points into Qdrant
    if points_to_index:
        try:
            indexed_count = qdrant_service.upsert_chunks(points_to_index)
            print(f"[DocumentService] Successfully indexed {indexed_count} points in Qdrant for document {document_id}")
        except Exception as e:
            print(f"[DocumentService] Qdrant indexing error: {e}")
            raise RuntimeError(f"Qdrant vector indexing failed: {str(e)}")
    else:
        raise RuntimeError("No valid embeddings could be generated for document chunks. Indexing aborted.")

    # Record document record in MongoDB
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    doc_record = {
        "document_id": document_id,
        "filename": filename,
        "file_hash": file_hash,
        "file_size": file_size,
        "event_id": event_id,
        "uploaded_at": now_iso,
        "page_count": len(pages),
        "chunk_count": len(points_to_index),
        "version": version,
        "is_current": True,
        "status": status,
        "indexed_in_qdrant": True
    }
    db["documents"].insert_one(doc_record)

    # Track version history
    db["document_versions"].insert_one({
        "document_id": document_id,
        "filename": filename,
        "event_id": event_id,
        "version": version,
        "timestamp": now_iso,
        "status": status
    })

    log_activity(
        admin_email,
        "INGEST_DOCUMENT",
        f"File: {filename} | DocID: {document_id} | Chunks: {len(points_to_index)} | Event: {event.get('topic')}",
        actor_role=admin_role
    )

    return sanitize_mongo_doc({
        "status": "success",
        "message": f"Document '{filename}' ingested and indexed successfully into Qdrant & MongoDB.",
        "document_id": document_id,
        "event_id": event_id,
        "chunks_indexed": len(points_to_index),
        "version": version,
        "event": event
    })


def reindex_all_existing_events():
    """
    Utility function to index all existing events in MongoDB into Qdrant.
    Creates structured chunks from event records and indexes them.
    """
    events = list(db["colloquium_events"].find({}, {"_id": 0}))
    total = len(events)
    reindexed = 0

    print(f"[DocumentService] Starting full Qdrant reindexing for {total} existing events...")

    for ev in events:
        eid = ev.get("id")
        topic = ev.get("topic", "Colloquium Event")
        speaker = ev.get("speaker", "")
        dept = ev.get("department", "")
        date = ev.get("date", "")
        venue = ev.get("venue", "")
        abstract = ev.get("abstract", "")
        status = ev.get("status", "scheduled")
        version = ev.get("version", 1)

        doc_id = f"event_{eid}"

        # Construct comprehensive structured text
        text_content = (
            f"Colloquium Topic: {topic}\n"
            f"Speaker: {speaker}\n"
            f"Department: {dept}\n"
            f"Date: {date}\n"
            f"Time: {ev.get('time', '')}\n"
            f"Venue: {venue}\n"
            f"Details & Abstract: {abstract}"
        )

        pages = [{"page_number": 1, "text": text_content}]
        doc_metadata = {
            "document_id": doc_id,
            "filename": f"Event_{eid}_{topic[:30]}.pdf",
            "event_id": eid,
            "topic": topic,
            "speaker": speaker,
            "department": dept,
            "event_date": date,
            "venue": venue,
            "version": version,
            "status": status
        }

        chunks = create_chunks_from_pages(pages, doc_metadata)
        points = []
        for chunk in chunks:
            emb = generate_embedding(chunk["text"])
            if emb and validate_embedding(emb, EMBEDDING_DIMENSION):
                points.append({
                    "chunk_id": chunk["chunk_id"],
                    "embedding": emb,
                    "payload": {
                        "document_id": doc_id,
                        "chunk_id": chunk["chunk_id"],
                        "filename": doc_metadata["filename"],
                        "event_id": eid,
                        "page_number": 1,
                        "chunk_index": chunk["chunk_index"],
                        "department": dept,
                        "topic": topic,
                        "speaker": speaker,
                        "date": date,
                        "event_date": date,
                        "venue": venue,
                        "version": version,
                        "status": status,
                        "text": chunk["text"],
                        "raw_content": chunk["raw_content"]
                    }
                })

        if points:
            qdrant_service.upsert_chunks(points)
            reindexed += 1

    print(f"[DocumentService] Full reindexing completed. {reindexed}/{total} events indexed into Qdrant.")
    return {"total": total, "reindexed": reindexed}
