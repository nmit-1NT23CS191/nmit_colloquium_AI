# NMIT Colloquium AI — Backend

Production FastAPI backend for **NMIT Colloquium AI**, built with **MongoDB**, **Qdrant Vector Database**, **BM25Okapi**, and **Ollama** (`qwen2.5:1.5b` + `nomic-embed-text`).

---

## 🛠️ Tech Stack
- **Web Framework:** FastAPI, Uvicorn, Pydantic
- **Auth & RBAC:** JWT (`python-jose`) + `bcrypt` password hashing (`super-admin`, `admin`, `user`)
- **Primary Database:** MongoDB (`pymongo`) — `colloquium_events`, `documents`, `document_versions`, `activity_logs`, `users`
- **Vector Database:** Qdrant (`qdrant-client`) — local disk storage (`./qdrant_storage`) or remote/Docker server via `QDRANT_URL`
- **Hybrid Retrieval:** Qdrant dense cosine search + `rank-bm25` (`BM25Okapi`) + Reciprocal Rank Fusion (RRF) + optional Cross-Encoder reranking
- **Document & OCR Ingestion:** `pypdf`, `pdf2image` (Poppler), `pytesseract` (Tesseract OCR), `docx2txt`, OpenCV, Pillow
- **LLM & Embeddings:** Local Ollama (`/api/chat`, `/api/embed`, `/api/embeddings`)
- **Exports:** `pandas`, `openpyxl`

---

## 📋 Prerequisites
1. **Python 3.10+**
2. **MongoDB** running at `mongodb://localhost:27017`
3. **Ollama** running at `http://localhost:11434` with:
   ```bash
   ollama pull qwen2.5:1.5b
   ollama pull nomic-embed-text
   ```
4. **Tesseract OCR** (`C:\Program Files\Tesseract-OCR\tesseract.exe` on Windows, or in PATH) and **Poppler** (for scanned PDF OCR)

---

## 🚀 Getting Started

### 1. Create Virtual Environment & Install Dependencies
```bash
cd backend
python -m venv venv
venv\Scripts\activate      # Windows
pip install -r requirements.txt
```

### 2. Configure Environment (`.env`)
Copy `.env.example` to `.env` and adjust if needed (leave `QDRANT_URL` empty to use local `./qdrant_storage`):
```env
MONGODB_URI=mongodb://localhost:27017
MONGODB_DATABASE=Colloquium_ai
QDRANT_URL=
QDRANT_API_KEY=
QDRANT_COLLECTION=colloquium_chunks
EMBEDDING_DIMENSION=768
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen2.5:1.5b
OLLAMA_EMBED_MODEL=nomic-embed-text
CAMPUS_TIMEZONE=Asia/Kolkata
```

### 3. Run the API Server
```bash
uvicorn app:app --reload --port 8000
```
API docs: `http://localhost:8000/docs`

---

## 📦 Package Architecture

- `app.py` — Thin ASGI entrypoint exporting `app` from `src.api.server`.
- `src/api/server.py` — FastAPI app, CORS middleware, RBAC checks, and all REST routes.
- `src/core/`
  - `auth.py` — JWT creation and decoding.
  - `database.py` — MongoDB client, collection indexes, event CRUD, user management, and role-scoped activity logs.
  - `metrics.py` — Per-request latency breakdown and telemetry collector.
- `src/services/`
  - `document_service.py` — Multi-format parsing (PDF/OCR/DOCX/Image/TXT), SHA-256 deduplication, notice supersession, Qdrant indexing, and reindexing.
  - `docx_processor.py` — DOCX text and embedded image OCR extraction.
  - `extractor.py` — Regex + Ollama JSON metadata extraction with OCR error correction.
  - `chunking_service.py` — Structure-aware text chunker with page/event provenance.
  - `embedding_service.py` — Ollama embedding client and 768-dim vector validation.
  - `qdrant_service.py` — Qdrant singleton client, deterministic UUID5 point IDs, upserts, filtering, and search.
  - `cache_service.py` — In-memory TTL query cache with versioned invalidation.
- `src/rag/`
  - `query_router.py` — Deterministic router for greetings, exact event IDs, counts, calendar/date queries (`Asia/Kolkata`), uploaded document listings, department/speaker/venue analytics, and domain guardrails.
  - `hybrid_retriever.py` — Concurrent Qdrant + BM25Okapi retrieval with RRF fusion and notice diversity control.
  - `reranker_service.py` — Cross-encoder or lexical-overlap fallback reranker.
  - `rag_pipeline.py` — Follow-up contextualization, evidence formatting, admin catalog context, and Ollama streaming.
  - `llm_rag.py` — Streaming and synchronous wrappers consumed by the API.
  - `date_utils.py` — Shared `DEPARTMENT_MAP` and `parse_date_value` helpers.

---

## 🧪 Testing & Benchmarking
```bash
cd backend
python -m unittest tests/test_advanced_rag_qdrant.py
python scripts/evaluate_rag_benchmark.py
```
