# 🎓 NMIT Colloquium AI — Campus Event Portal & Production RAG System

**AI-Powered Campus Event Information & Management System with Hybrid RAG (Qdrant + MongoDB + Ollama), Role-Based Admin Portal, and a Modern Student Event Portal with Integrated Voice-Enabled AI Assistant.**

Designed for **NMIT (Nitte Meenakshi Institute of Technology)**, this system ingests colloquium circulars (PDF, scanned PDFs, DOCX, images, and TXT), extracts structured event metadata with OCR + Ollama AI refinement, stores canonical event/user/audit records in **MongoDB**, indexes dense chunk vectors in **Qdrant Vector Database**, and serves both:
- A **Student & Faculty Event Portal** (`frontend/users`) with live Upcoming/Current/Past filtering and a floating, expandable AI chatbot.
- An **Admin & Super-Admin Portal** (`frontend/admin`) with RBAC user management, document ingestion, Qdrant vector monitoring, role-scoped activity logs, and an analytics-aware Admin Assistant.

---

## 🌟 Key Capabilities

### 1. Student & Faculty Event Portal (`frontend/users`)
- **Direct Campus Home Page:** Opens straight to the portal with sidebar navigation (`Home`, `Events`, `Profile`, `Settings`), header event search, live campus notification bell, and NMIT campus welcome banner.
- **Time-Aware Event Filtering (`Asia/Kolkata`):**
  - **Upcoming Events** (default): Events whose start date/time is in the future.
  - **Current Events:** Events actively happening based on parsed start and end date/time.
  - **Past Events:** Events whose end date/time has passed or status is completed.
- **Category & Search Filtering:** Filter dynamically across `All Categories`, `Technical`, `Workshop`, `Seminar`, `Hackathon`, `Cultural`, and `Other`, combined with real-time search by title, description, category, venue, speaker, or department.
- **Event Details & Circulars:** Clicking any card opens a detail modal with full abstract, timing/venue details, and a direct link to the original circular (`/files/preview/{filename}`).
- **Integrated Floating & Expandable AI Chatbot:**
  - Floating bottom-right launcher, **Compact Window (`380px × 550px`)**, and **Full-Screen Mode (`100vw × 100vh`)**.
  - Switching between modes preserves conversation history and session ID without resetting.
  - Includes Web Speech API voice input and Text-to-Speech read-aloud.

### 2. Admin & Super-Admin Portal (`frontend/admin`)
- **Authentication & Role-Based Access Control (RBAC):** JWT-backed login (`/login`) supporting **Admin** and **Super-Admin** roles.
- **Super-Admin User Management:** Create, enable/disable, and delete Admin and Student accounts (`/users`).
- **Role-Scoped Activity Logs:** Tracks uploads, edits, deletions, Qdrant rebuilds, and user changes—Super-Admin actions are visible only to the Super-Admin, not regular admins.
- **Multi-Format Document Ingestion:** Drag-and-drop PDF, scanned PDF, DOCX, image, or TXT notices with SHA-256 duplicate detection and notice supersession (rescheduled/postponed/cancelled updates).
- **Dashboard & Qdrant Vector Controls:** Displays live KPIs, Qdrant health, indexed point counts, BM25 chunk counts, cache stats, and a one-click **Reindex Qdrant Vectors** trigger.
- **Smart Admin Assistant (`AdminChat`):** Answers greetings, department rankings (*"Which department has the most events?"*), speaker/venue breakdowns, uploaded document listings, analytics summaries, and notice content questions.
- **Data Export & File Manager:** Export events to CSV or Excel (`.xlsx`), and manage uploaded notice files.

### 3. Hybrid RAG & Vector Architecture (`backend/`)
- **Qdrant Vector Database (`colloquium_chunks`):** 768-dimensional embeddings (`nomic-embed-text`) with deterministic UUID5 point IDs, payload metadata, and zero-dependency local disk storage (`backend/qdrant_storage/`) or Docker Qdrant (`QDRANT_URL`).
- **MongoDB Database of Truth:** Stores `colloquium_events`, `documents`, `document_versions`, `activity_logs`, and `users`.
- **Hybrid Retrieval + RRF + Reranking:** Runs Qdrant dense search and in-memory `BM25Okapi` sparse search concurrently via `ThreadPoolExecutor`, merges with Reciprocal Rank Fusion ($W_{\text{dense}}=0.60, W_{\text{keyword}}=0.40$), and optionally reranks.
- **Deterministic Query Router (`query_router.py`):** Routes greetings, exact IDs, counts, calendar/relative dates (`Asia/Kolkata`), uploaded file lookups, and department/speaker/venue analytics directly to MongoDB in $< 2\text{ ms}$, while sending semantic notice questions to Qdrant + Ollama (`qwen2.5:1.5b`) with strict anti-hallucination guardrails.

---

## 🏗️ System Architecture

```text
[ Student Portal (React :5174) ]     [ Admin Portal (React :5173) ]
               │                                   │
               └─────────────────┬─────────────────┘
                                 ▼
               [ FastAPI Backend (Uvicorn :8000) ]
                                 │
       ┌─────────────────────────┴─────────────────────────┐
       ▼                                                   ▼
[ Query Router (src/rag/) ]                   [ Ingestion (src/services/) ]
  ├─ Greetings & Help                           ├─ SHA-256 Fingerprint
  ├─ Exact Event & File Lookups                 ├─ pypdf / docx2txt / Tesseract OCR
  ├─ Calendar & Analytics (MongoDB)             ├─ Regex + Ollama JSON Extraction
  ├─ Domain Guardrails                          ├─ Structure-Aware Chunking
  └─ Follow-up Contextualizer                   └─ Notice Supersession Engine
       │                                                   │
       ▼                                                   ▼
[ Hybrid Retriever ]                          [ Dual Storage Sync ]
  ├─ Dense: Qdrant Vector Search                ├─ MongoDB (Structured Truth)
  ├─ Sparse: BM25Okapi                          └─ Qdrant (768-dim Chunk Vectors)
  └─ RRF Fusion + Optional Reranker
       │
       ▼
[ Grounded LLM Stream (Ollama qwen2.5:1.5b) ]
```

---

## 🛠️ Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Backend API** | FastAPI, Uvicorn, Python 3.10+, Pydantic, `python-jose`, `bcrypt` |
| **Vector Database** | Qdrant (`qdrant-client`, local disk `backend/qdrant_storage` or Docker) |
| **Structured Database** | MongoDB (`colloquium_events`, `documents`, `document_versions`, `activity_logs`, `users`) |
| **Embedding Model** | Ollama `nomic-embed-text` (768 dimensions) |
| **LLM Generation** | Ollama `qwen2.5:1.5b` |
| **Keyword Retrieval** | `rank-bm25` (`BM25Okapi`) |
| **Reranking Engine** | Cross-Encoder (`sentence-transformers`) / Lexical-Semantic Fallback |
| **Document & OCR Processing** | `pypdf`, `pdf2image` (Poppler), `pytesseract`, `docx2txt`, `opencv-python`, `Pillow` |
| **Data Export** | `pandas`, `openpyxl` |
| **Frontend Applications** | React 19, Vite, Tailwind CSS, Axios, `i18next` / `react-i18next` (Admin) |
| **Voice Interface** | Web Speech API (`SpeechRecognition` & `speechSynthesis`) |

---

## 🚀 Local Installation & Quick Start

### 1. Prerequisites
- **MongoDB** running at `mongodb://localhost:27017` (or via Docker Compose)
- **Ollama** installed and running with models pulled:
  ```bash
  ollama pull qwen2.5:1.5b
  ollama pull nomic-embed-text
  ```
- **Tesseract OCR** (`C:\Program Files\Tesseract-OCR\tesseract.exe` on Windows, or in PATH) & **Poppler** (for scanned PDFs)

### 2. Backend Setup
```bash
cd backend
python -m venv venv
venv\Scripts\activate      # Windows (or 'source venv/bin/activate' on Linux/macOS)
pip install -r requirements.txt
```

Verify `backend/.env` (see `backend/.env.example`):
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

Start the FastAPI backend:
```bash
uvicorn app:app --reload --port 8000
```
Interactive API docs: `http://localhost:8000/docs`

### 3. Frontend Setup

**Admin Portal:**
```bash
cd frontend/admin
npm install
npm run dev
# Running on http://localhost:5173
```

**Student & Faculty Event Portal:**
```bash
cd frontend/users
npm install
npm run dev
# Running on http://localhost:5174
```

---

## 🐳 Docker Compose Setup (Optional)

```bash
docker compose up --build -d
```
- MongoDB: `localhost:27017` (`mongodb_data` volume)
- Qdrant: `localhost:6333` (`qdrant_data` volume)
- Backend API: `localhost:8000` (mounts `./uploads:/app/uploads`)

---

## 📡 Key REST API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Health check for MongoDB and Qdrant |
| `POST` | `/login` | Authenticate Admin, Super-Admin, or Student user (returns JWT) |
| `GET/POST/DELETE/PATCH` | `/users` | Super-Admin user account management |
| `POST` | `/ask/` | Streaming grounded RAG & Admin Assistant responses |
| `POST` | `/upload/` | Ingest PDF/DOCX/image/TXT notice (OCR → Chunk → Embed → Qdrant + MongoDB) |
| `POST` | `/events/save` | Direct structured event creation |
| `GET` | `/events/` | Retrieve all colloquium events |
| `PUT` | `/update/{event_id}` | Update event metadata |
| `DELETE` | `/delete/{event_id}` | Delete event from MongoDB and Qdrant |
| `GET` | `/documents/` | List ingested document metadata & versions |
| `GET` | `/files/list` | List uploaded source files (Admin/Super-Admin) |
| `GET` | `/files/preview/{filename}` | Serve uploaded notice file for inline preview & citations |
| `DELETE` | `/files/delete/{filename}` | Delete uploaded file and document records |
| `GET` | `/logs` | Fetch role-scoped administrative activity logs |
| `GET` | `/analytics/` | Basic event, document, and Qdrant counts |
| `GET` | `/admin/vector-status` | Live Qdrant status, BM25 chunk count, and cache stats |
| `GET` | `/admin/rag-metrics` | Latency telemetry and cache hit rate |
| `POST` | `/admin/rebuild-embeddings` | Reindex all MongoDB events into Qdrant |
| `GET` | `/export/csv` & `/export/excel` | Export events to CSV or Excel |

---

## 🧪 Testing & Verification

```bash
cd backend
python -m unittest tests/test_advanced_rag_qdrant.py
python scripts/evaluate_rag_benchmark.py
```

---

## 📁 Project Structure

```text
Nmit Colloquium Project/
├── backend/
│   ├── app.py                          # Thin FastAPI ASGI entrypoint (`uvicorn app:app`)
│   ├── src/
│   │   ├── api/
│   │   │   └── server.py               # FastAPI routes, RBAC, and CORS middleware
│   │   ├── core/
│   │   │   ├── auth.py                 # JWT token creation and verification
│   │   │   ├── database.py             # MongoDB connection, indexes, CRUD, users, logs
│   │   │   └── metrics.py              # Request latency and pipeline telemetry
│   │   ├── services/
│   │   │   ├── cache_service.py        # Versioned TTL query cache
│   │   │   ├── chunking_service.py     # Structure-aware document chunker
│   │   │   ├── document_service.py     # Document ingestion, OCR fallback, supersession
│   │   │   ├── docx_processor.py       # DOCX text and embedded image OCR
│   │   │   ├── embedding_service.py    # Ollama embedding generation and validation
│   │   │   ├── extractor.py            # Regex + Ollama JSON event extraction
│   │   │   └── qdrant_service.py       # Qdrant client, UUID5 IDs, vector search
│   │   └── rag/
│   │       ├── date_utils.py           # Campus department mappings and date parsing
│   │       ├── hybrid_retriever.py     # Qdrant dense + BM25Okapi sparse + RRF fusion
│   │       ├── llm_rag.py              # Streaming & synchronous RAG helpers
│   │       ├── query_router.py         # Deterministic query routing & admin analytics
│   │       ├── rag_pipeline.py         # Contextualization, evidence builder, LLM streaming
│   │       └── reranker_service.py     # Cross-encoder & lexical fallback reranker
│   ├── scripts/
│   │   └── evaluate_rag_benchmark.py
│   ├── tests/
│   │   └── test_advanced_rag_qdrant.py
│   ├── qdrant_storage/                 # Persistent local Qdrant storage
│   ├── Dockerfile
│   ├── pytest.ini
│   └── requirements.txt
├── frontend/
│   ├── admin/                          # Admin & Super-Admin Portal (React + Vite)
│   └── users/                          # Student & Faculty Event Portal (React + Vite)
├── uploads/                            # Uploaded colloquium notice files
├── docker-compose.yml
└── README.md
```
