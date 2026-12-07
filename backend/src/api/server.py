"""
NMIT Colloquium AI — Production FastAPI Backend
Integrated with Qdrant Vector Database, MongoDB, and Ollama.
"""

import os
import shutil
import io
import datetime
from typing import Optional, List, Dict, Any

from fastapi import FastAPI, UploadFile, File, Query, HTTPException, Header, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, FileResponse
from pydantic import BaseModel
import pandas as pd

from src.core.database import (
    db, init_db, insert_event, fetch_events, log_activity,
    fetch_logs, check_event_exists, get_event_by_id,
    delete_event_by_id, update_event_by_id,
    get_user_by_email, create_user, list_users,
    delete_user_by_email, toggle_user_status, verify_password
)
from src.core.auth import create_token, decode_token
from src.rag.llm_rag import llm_response_stream, llm_response
from src.services.document_service import ingest_document, reindex_all_existing_events, sanitize_mongo_doc
from src.services.qdrant_service import qdrant_service
from src.rag.hybrid_retriever import bm25_manager
from src.services.cache_service import query_cache
from src.core.metrics import metrics_collector

app = FastAPI(
    title="NMIT Colloquium AI",
    description="Campus Event Information System with Advanced RAG (Qdrant + MongoDB + Ollama)"
)

# Enable CORS for React frontend (Admin on 5173/5174, Users on 5175/etc.)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize database connections and collections
init_db()

# Directory for uploaded documents (at repository root ./uploads)
UPLOAD_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "uploads"))
os.makedirs(UPLOAD_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------
class UpdateEventRequest(BaseModel):
    topic: str
    speaker: str
    date: str
    department: str
    time: str
    venue: str
    status: Optional[str] = "scheduled"


class SaveEventRequest(BaseModel):
    topic: str
    speaker: str
    department: str
    date: str
    time: str
    venue: str
    abstract: str
    status: Optional[str] = "scheduled"


class QuestionRequest(BaseModel):
    question: str
    history: List[Dict[str, Any]] = []


# ---------------------------------------------------------------------------
# Health & Root Endpoints
# ---------------------------------------------------------------------------
@app.get("/")
def root():
    return {
        "system": "NMIT Colloquium AI",
        "status": "online",
        "rag_engine": "Qdrant + MongoDB + Ollama",
        "docs": "/docs"
    }


@app.get("/health")
def health_check():
    qdrant_stat = qdrant_service.get_status()
    mongo_ok = True
    try:
        db.command("ping")
    except Exception:
        mongo_ok = False

    return {
        "status": "healthy" if (mongo_ok and qdrant_stat.get("healthy")) else "degraded",
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "mongodb_connected": mongo_ok,
        "qdrant": qdrant_stat
    }


# ---------------------------------------------------------------------------
# Authentication & Role-Based Access Control (RBAC)
# ---------------------------------------------------------------------------
def is_admin_or_super(role: str) -> bool:
    """Allow both 'admin' and 'super-admin'."""
    return role in ["admin", "super-admin"]

def resolve_caller_identity(role: str = None, authorization: str = None):
    """Resolve (email, role, has_token) from JWT Bearer token if present, else fall back to role header."""
    resolved_role = role
    resolved_email = None
    has_token = False

    if authorization and authorization.startswith("Bearer "):
        payload = decode_token(authorization.split(" ", 1)[1])
        if payload:
            has_token = True
            resolved_role = payload.get("role") or resolved_role
            resolved_email = payload.get("user")

    if not resolved_email:
        resolved_email = "superadmin@nmit.edu" if resolved_role == "super-admin" else "admin@nmit.edu"

    return resolved_email, resolved_role, has_token

def verify_super_admin(role: str, authorization: str = None):
    """Ensure caller has super-admin privileges."""
    resolved_email, resolved_role, _ = resolve_caller_identity(role, authorization)

    if resolved_role != "super-admin":
        raise HTTPException(
            status_code=403,
            detail="Super-Admin privileges required. Only the Super Administrator can create and manage user accounts."
        )
    return resolved_email, resolved_role

class CreateUserRequest(BaseModel):
    email: str
    password: str
    role: str = "admin"
    full_name: Optional[str] = None

@app.post("/login")
def login(data: dict):
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", "")).strip()

    if not email or not password:
        raise HTTPException(status_code=400, detail="Email and password are required")

    # 1. Check in MongoDB users collection
    try:
        user = get_user_by_email(email)
        if user:
            if user.get("status") == "disabled":
                raise HTTPException(status_code=403, detail="This account has been disabled. Please contact the Super Administrator.")

            if verify_password(password, user.get("password_hash", "")):
                token = create_token(user["email"], user["role"])
                return {
                    "token": token,
                    "role": user["role"],
                    "user": {
                        "email": user["email"],
                        "full_name": user.get("full_name", user["email"]),
                        "role": user["role"]
                    }
                }
    except HTTPException:
        raise
    except Exception as e:
        print(f"[Login] Database lookup warning: {e}")

    # 2. Resilient fallback for default credentials
    if email in ["superadmin@nmit.edu", "superadmin@nmit.ac.in"] and password == "superadmin123":
        return {
            "token": create_token(email, "super-admin"),
            "role": "super-admin",
            "user": {
                "email": email,
                "full_name": "Super Administrator",
                "role": "super-admin"
            }
        }

    if email == "admin@nmit.edu" and password == "admin123":
        return {
            "token": create_token(email, "admin"),
            "role": "admin",
            "user": {
                "email": email,
                "full_name": "Colloquium Administrator",
                "role": "admin"
            }
        }

    if email == "student@nmit.edu" and password == "student123":
        return {
            "token": create_token(email, "user"),
            "role": "user",
            "user": {
                "email": email,
                "full_name": "Student User",
                "role": "user"
            }
        }

    raise HTTPException(status_code=401, detail="Invalid email or password")


# ---------------------------------------------------------------------------
# Super-Admin User Management Endpoints
# ---------------------------------------------------------------------------
@app.get("/users")
def get_users_list(role: str = Header(None), authorization: str = Header(None)):
    """Fetch all users. Restricted strictly to Super-Admin."""
    verify_super_admin(role, authorization)
    return {"users": list_users()}


@app.post("/users")
def create_new_user(data: CreateUserRequest, role: str = Header(None), authorization: str = Header(None)):
    """Create a new user ID & password. Only Super-Admin has the right to create users."""
    caller_email, caller_role = verify_super_admin(role, authorization)

    email = data.email.strip().lower()
    password = data.password.strip()
    user_role = data.role.strip().lower()
    full_name = data.full_name.strip() if data.full_name else None

    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters long")

    if user_role not in ["admin", "user", "super-admin"]:
        raise HTTPException(status_code=400, detail="Invalid role. Must be 'admin' or 'user'")

    try:
        new_user = create_user(
            email=email,
            password=password,
            role=user_role,
            full_name=full_name,
            created_by=caller_email
        )
        log_activity(caller_email, "CREATE_USER", f"Created {user_role} account: {email}", actor_role=caller_role)
        return {"status": "success", "message": f"User {email} created successfully", "user": new_user}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to create user: {str(e)}")


@app.delete("/users/{target_email}")
def delete_user_account(target_email: str, role: str = Header(None), authorization: str = Header(None)):
    """Delete a user account. Only Super-Admin has the right to delete users."""
    caller_email, caller_role = verify_super_admin(role, authorization)
    norm_email = target_email.strip().lower()
    try:
        success = delete_user_by_email(norm_email)
        if not success:
            raise HTTPException(status_code=404, detail=f"User '{norm_email}' not found")
        log_activity(caller_email, "DELETE_USER", f"Deleted user: {norm_email}", actor_role=caller_role)
        return {"status": "success", "message": f"User {norm_email} deleted successfully"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.patch("/users/{target_email}/toggle-status")
def toggle_user_account_status(target_email: str, role: str = Header(None), authorization: str = Header(None)):
    """Toggle a user between active and disabled. Only Super-Admin has control."""
    caller_email, caller_role = verify_super_admin(role, authorization)
    norm_email = target_email.strip().lower()
    try:
        updated_user = toggle_user_status(norm_email)
        log_activity(caller_email, "TOGGLE_USER_STATUS", f"Toggled status of {norm_email} to {updated_user['status']}", actor_role=caller_role)
        return {"status": "success", "user": updated_user}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ---------------------------------------------------------------------------
# Document Ingestion (PDF, Scanned PDF, DOCX, Images, TXT)
# ---------------------------------------------------------------------------
@app.post("/upload/")
async def upload(
    file: UploadFile = File(...),
    force: str = Query("false"),
    role: str = Header(None),
    authorization: str = Header(None)
):
    """
    Ingest a colloquium notice into Qdrant & MongoDB.
    Supports PDF, DOCX, PNG, JPG, JPEG, and TXT files.
    """
    caller_email, caller_role, _ = resolve_caller_identity(role, authorization)
    if not is_admin_or_super(caller_role):
        raise HTTPException(status_code=403, detail="Admin or Super-Admin privileges required to upload documents")

    is_forced = str(force).lower() == "true"
    filename = file.filename
    target_path = os.path.join(UPLOAD_DIR, filename)

    # Save file to disk
    with open(target_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    try:
        # Run full ingestion pipeline: OCR fallback -> Fingerprint -> Chunk -> Embed -> Qdrant + Mongo
        result = ingest_document(
            filepath=target_path,
            filename=filename,
            admin_email=caller_email,
            force=is_forced,
            admin_role=caller_role
        )

        # Invalidate query cache and refresh BM25
        query_cache.bump_index_version()
        bm25_manager.refresh()

        return sanitize_mongo_doc(result)
    except Exception as e:
        print(f"[Upload] Error processing file {filename}: {e}")
        metrics_collector.record_indexing_failure()
        return {
            "status": "error",
            "message": f"Document processing failed: {str(e)}"
        }


# ---------------------------------------------------------------------------
# Direct Event Save
# ---------------------------------------------------------------------------
@app.post("/events/save")
def save_event(data: SaveEventRequest, role: str = Header(None), authorization: str = Header(None)):
    caller_email, caller_role, _ = resolve_caller_identity(role, authorization)
    if not is_admin_or_super(caller_role):
        raise HTTPException(status_code=403, detail="Admin or Super-Admin privileges required to save events")
    try:
        event_dict = {
            "topic": data.topic,
            "speaker": data.speaker,
            "department": data.department,
            "date": data.date,
            "time": data.time,
            "venue": data.venue,
            "abstract": data.abstract,
            "status": data.status or "scheduled"
        }
        insert_event(event_dict)
        log_activity(caller_email, "MANUAL_SAVE", f"Saved Event: {data.topic}", actor_role=caller_role)

        # Invalidate cache and update BM25
        query_cache.bump_index_version()
        bm25_manager.refresh()

        return sanitize_mongo_doc({
            "status": "success",
            "message": "Event saved successfully",
            "event": event_dict
        })
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")


# ---------------------------------------------------------------------------
# Question / Answering (Streaming Advanced RAG)
# ---------------------------------------------------------------------------
@app.post("/ask/")
def ask(data: QuestionRequest):
    """
    Query the NMIT Colloquium AI with natural language questions.
    Returns a streaming text response with grounded citations.
    """
    return StreamingResponse(
        llm_response_stream(data.question, data.history),
        media_type="text/plain"
    )


# ---------------------------------------------------------------------------
# Event Management (CRUD)
# ---------------------------------------------------------------------------
@app.get("/events/")
def events():
    return fetch_events()


@app.delete("/delete/{event_id}")
def delete_event(event_id: int, role: str = Header(None), authorization: str = Header(None)):
    caller_email, caller_role, _ = resolve_caller_identity(role, authorization)
    if not is_admin_or_super(caller_role):
        raise HTTPException(status_code=403, detail="Admin or Super-Admin privileges required to delete events")

    event = get_event_by_id(event_id)
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")

    # 1. Delete from MongoDB
    delete_event_by_id(event_id)

    # 2. Delete corresponding vector points from Qdrant
    qdrant_service.delete_by_event_id(event_id)

    # 3. Log activity
    log_activity(caller_email, "DELETE", f"Event ID: {event_id} (Topic: {event.topic})", actor_role=caller_role)

    # 4. Invalidate cache and refresh BM25
    query_cache.bump_index_version()
    bm25_manager.refresh()

    return {"message": "Event and associated vectors deleted successfully"}


@app.put("/update/{event_id}")
def update_event(event_id: int, data: UpdateEventRequest, role: str = Header(None), authorization: str = Header(None)):
    caller_email, caller_role, _ = resolve_caller_identity(role, authorization)
    if not is_admin_or_super(caller_role):
        raise HTTPException(status_code=403, detail="Admin or Super-Admin privileges required to update events")

    event = get_event_by_id(event_id)
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")

    update_fields = {
        "topic": data.topic,
        "speaker": data.speaker,
        "date": data.date,
        "department": data.department,
        "time": data.time,
        "venue": data.venue,
        "status": data.status or "scheduled"
    }
    update_event_by_id(event_id, update_fields)

    log_activity(caller_email, "UPDATE", f"Event ID: {event_id} (Topic: {data.topic})", actor_role=caller_role)

    # Invalidate cache and refresh BM25
    query_cache.bump_index_version()
    bm25_manager.refresh()

    return {"message": "Event updated successfully"}


@app.get("/analytics/")
def analytics():
    events_list = fetch_events()
    docs_count = db["documents"].count_documents({})
    return {
        "total_events": len(events_list),
        "total_documents": docs_count,
        "qdrant_status": qdrant_service.get_status()
    }


# ---------------------------------------------------------------------------
# Document Tracking & File Serving
# ---------------------------------------------------------------------------
@app.get("/documents/")
def list_documents(role: str = Header(None)):
    """List all ingested document versions and metadata."""
    docs = list(db["documents"].find({}, {"_id": 0}).sort("uploaded_at", -1))
    return docs


@app.get("/files/list")
def list_files(role: str = Header(None)):
    if not is_admin_or_super(role):
        raise HTTPException(status_code=403, detail="Unauthorized: Admin or Super-Admin required")
    files = []
    if os.path.exists(UPLOAD_DIR):
        for f in os.listdir(UPLOAD_DIR):
            path = os.path.join(UPLOAD_DIR, f)
            if os.path.isfile(path):
                files.append({
                    "name": f,
                    "size": os.path.getsize(path),
                    "modified": os.path.getmtime(path)
                })
    return files


@app.get("/files/preview/{filename}")
def preview_file(filename: str):
    """Serve uploaded notice file for inline browser viewing / citations."""
    path = os.path.join(UPLOAD_DIR, filename)
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail="File not found")

    ext = filename.split(".")[-1].lower()
    media_type = "application/pdf" if ext == "pdf" else "application/octet-stream"
    if ext in ["png", "jpg", "jpeg"]:
        media_type = f"image/{ext}"

    return FileResponse(path, media_type=media_type, filename=filename)


@app.delete("/files/delete/{filename}")
def delete_file(filename: str, role: str = Header(None), authorization: str = Header(None)):
    caller_email, caller_role, _ = resolve_caller_identity(role, authorization)
    if not is_admin_or_super(caller_role):
        raise HTTPException(status_code=403, detail="Unauthorized: Admin or Super-Admin required")

    path = os.path.join(UPLOAD_DIR, filename)
    if os.path.exists(path):
        os.remove(path)
        # Delete document record and Qdrant points
        db["documents"].delete_many({"filename": filename})
        log_activity(caller_email, "FILE_DELETE", f"Deleted file: {filename}", actor_role=caller_role)
        query_cache.bump_index_version()
        bm25_manager.refresh()
        return {"message": "File deleted successfully"}
    raise HTTPException(status_code=404, detail="File not found")


# ---------------------------------------------------------------------------
# Data Exports (CSV / Excel)
# ---------------------------------------------------------------------------
@app.get("/export/csv")
def export_csv(role: str = Header(None)):
    if not is_admin_or_super(role):
        raise HTTPException(status_code=403, detail="Unauthorized: Admin or Super-Admin required")
    events = fetch_events()
    event_dicts = []
    for e in events:
        d = e.__dict__.copy()
        d.pop("embedding", None)
        event_dicts.append(d)
    df = pd.DataFrame(event_dicts)

    stream = io.StringIO()
    df.to_csv(stream, index=False)
    return StreamingResponse(
        iter([stream.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=colloquium_events.csv"}
    )


@app.get("/export/excel")
def export_excel(role: str = Header(None)):
    if not is_admin_or_super(role):
        raise HTTPException(status_code=403, detail="Unauthorized: Admin or Super-Admin required")
    events = fetch_events()
    event_dicts = []
    for e in events:
        d = e.__dict__.copy()
        d.pop("embedding", None)
        event_dicts.append(d)
    df = pd.DataFrame(event_dicts)

    output = io.BytesIO()
    with pd.ExcelWriter(output, engine="openpyxl") as writer:
        df.to_excel(writer, index=False, sheet_name="Events")
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=colloquium_events.xlsx"}
    )


# ---------------------------------------------------------------------------
# Activity Logs
# ---------------------------------------------------------------------------
@app.get("/logs")
def get_logs(role: str = Header(None), authorization: str = Header(None)):
    caller_email, caller_role, has_token = resolve_caller_identity(role, authorization)
    if not is_admin_or_super(caller_role):
        raise HTTPException(status_code=403, detail="Unauthorized: Admin or Super-Admin required")
    logs = fetch_logs(
        viewer_role=caller_role,
        viewer_email=caller_email if has_token else None
    )
    return [
        {
            "id": l.id,
            "timestamp": l.timestamp.isoformat() + "Z",
            "admin_email": l.admin_email,
            "action": l.action,
            "target": l.target
        }
        for l in logs
    ]


# ---------------------------------------------------------------------------
# Vector & RAG Administration
# ---------------------------------------------------------------------------
@app.get("/admin/vector-status")
def vector_status(role: str = Header(None)):
    if not is_admin_or_super(role):
        raise HTTPException(status_code=403, detail="Admin or Super-Admin privileges required")

    total_events = db["colloquium_events"].count_documents({})
    qdrant_stat = qdrant_service.get_status()

    return {
        "total_events": total_events,
        "indexed_events": qdrant_stat.get("points_count", 0),
        "embedding_model": os.getenv("OLLAMA_EMBED_MODEL", "nomic-embed-text"),
        "embedding_dimension": qdrant_stat.get("vector_dimension", 768),
        "semantic_threshold": float(os.getenv("SEMANTIC_THRESHOLD", "0.35")),
        "qdrant": qdrant_stat,
        "bm25_indexed_chunks": len(bm25_manager.chunks),
        "cache_stats": query_cache.stats()
    }


@app.get("/admin/rag-metrics")
def rag_metrics(role: str = Header(None)):
    """Return latency breakdown, cache hit rate, and telemetry."""
    if not is_admin_or_super(role):
        raise HTTPException(status_code=403, detail="Admin or Super-Admin privileges required")
    return {
        "telemetry": metrics_collector.get_summary(),
        "cache": query_cache.stats()
    }


@app.post("/admin/rebuild-embeddings")
def trigger_rebuild_embeddings(force: bool = Query(False), role: str = Header(None), authorization: str = Header(None)):
    caller_email, caller_role, _ = resolve_caller_identity(role, authorization)
    if not is_admin_or_super(caller_role):
        raise HTTPException(status_code=403, detail="Admin or Super-Admin privileges required")

    result = reindex_all_existing_events()
    query_cache.bump_index_version()
    bm25_manager.refresh()

    log_activity(caller_email, "QDRANT_REBUILD", f"Reindexed {result.get('reindexed')} events into Qdrant", actor_role=caller_role)
    return {"status": "success", "result": result}