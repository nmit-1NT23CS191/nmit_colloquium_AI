# 🧠 NMIT Colloquium AI — RAG & Vector Search Architecture

This document provides a comprehensive technical overview of the **Retrieval-Augmented Generation (RAG)**, **MongoDB Vector Search**, and **Hybrid Retrieval** architecture implemented in the **NMIT Colloquium AI System**.

---

## 1. System Overview

The application processes PDF and DOCX colloquium notices, extracts structured metadata using OCR and AI refinement, generates vector embeddings, and stores documents in **MongoDB**. When students or administrators query the system, a multi-stage **RAG Pipeline** converts questions into standalone queries, searches MongoDB using a hybrid vector + keyword algorithm, enforces strict anti-hallucination relevance thresholds, and streams grounded answers from a local Ollama LLM.

```
+-----------------------------------------------------------------------------------+
|                                 DOCUMENT INGESTION                                |
| PDF / DOCX Circulars --> OCR Engine --> AI Extractor --> Event Document (MongoDB) |
|                                                                |                  |
|                                                                v                  |
|                                                     Embedding Service             |
|                                                (Ollama nomic-embed-text)          |
|                                                                |                  |
|                                                                v                  |
|                                                    MongoDB Vector Storage         |
+-----------------------------------------------------------------------------------+

+-----------------------------------------------------------------------------------+
|                                RETRIEVAL & GENERATION                             |
| User Query / History --> Context Resolver --> Hybrid Retriever ($vectorSearch)   |
|                                                                |                  |
|                                                                v                  |
|                                                   Reranking & Threshold Check     |
|                                                                |                  |
|                                                                v                  |
|                                                RAG System Prompt + Top Context    |
|                                                                |                  |
|                                                                v                  |
|                                                 Ollama LLM (qwen2.5:1.5b)        |
|                                                                |                  |
|                                                                v                  |
|                                                Streaming Response + Citations     |
+-----------------------------------------------------------------------------------+
```

---

## 2. Ingestion & Embedding Pipeline

### 2.1 Extraction & Preprocessing
1. **PDF Notice Processing**: Uses `pdf2image` and PyTesseract OCR with OpenCV image preprocessing (contrast thresholding & median blur).
2. **DOCX Notice Processing**: Uses `docx2txt` to extract text and PyTesseract on embedded flyer images.
3. **Structured AI Extraction**: `extractor.py` invokes Ollama (`/api/chat` with JSON format) to parse fields (`topic`, `speaker`, `department`, `date`, `time`, `venue`, `abstract`) and correct OCR spelling errors.

### 2.2 Canonical Text & Embedding Generation
- `embedding_service.py` constructs a normalized search string (`search_text`) for each event document.
- Invokes Ollama API (`/api/embed` or `/api/embeddings`) using model `nomic-embed-text`.
- Validates vector structure and dimension (768 dimensions).
- Stores `search_text`, `embedding`, `embedding_model`, and timestamp back into the MongoDB document.

```json
{
  "id": 16,
  "topic": "The Complexity Challenge: Navigating P, NP, and NP-Complete Problems",
  "speaker": "Dr. Alan Turing",
  "department": "Department of Computer Science and Engineering",
  "date": "2026-10-10",
  "time": "11:00 AM - 01:00 PM",
  "venue": "Sir M. Visvesvaraya Auditorium",
  "abstract": "Deep dive into computational complexity classes, P vs NP, and reduction strategies.",
  "search_text": "Topic: The Complexity Challenge... | Speaker: Dr. Alan Turing...",
  "embedding": [ -0.0124, 0.0451, ..., 0.0098 ],
  "embedding_model": "nomic-embed-text",
  "updated_at": "2026-09-28T14:06:55.123456+00:00"
}
```

---

## 3. MongoDB Vector Search & Hybrid Retrieval

### 3.1 Vector Index Configuration
MongoDB Vector Search operates on the `embedding` field inside `colloquium_events`.

**Index JSON Definition (`vector_index`):**
```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 768,
      "similarity": "cosine"
    }
  ]
}
```

### 3.2 Native MongoDB `$vectorSearch` vs Exact Cosine Scoring
- **Native `$vectorSearch`**: Executed automatically when running on MongoDB Atlas or a deployment with MongoDB Vector Search index enabled.
- **Exact Vector Scoring**: Fallback engine calculates exact vector cosine similarity across MongoDB candidate documents if native `$vectorSearch` stage is unavailable.

### 3.3 Hybrid Search & Scoring Formula
The retrieval engine (`vector_search.py`) combines:
1. **Semantic Vector Search**: Cosine distance between query vector and document embeddings.
2. **Keyword Match**: Jaccard token overlap between query terms and document `search_text`.
3. **Structured Constraints**: Extracted metadata filters (Department, Speaker, Date range [upcoming/past/today]).

**Transparent Ranking Formula:**
$$\text{Final Score} = (\text{Semantic Score} \times W_s) + (\text{Keyword Score} \times W_k) + (\text{Metadata Score} \times W_m)$$

Where default weights are:
- $W_s$ (Semantic Weight): `0.50`
- $W_k$ (Keyword Weight): `0.30`
- $W_m$ (Metadata Weight): `0.20`

---

## 4. Grounded RAG Generation & Anti-Hallucination

### 4.1 Conversational Context Resolver
When the user sends a follow-up query (e.g., *"Who is the speaker?"* after asking about AI events), `rag_pipeline.py` uses the conversation history to rewrite it into a standalone query:
> *"Who is the speaker for the upcoming AI colloquium?"*

### 4.2 Strict Relevance Thresholding
Before passing retrieved context to the LLM, the pipeline validates retrieval scores:
- **`SEMANTIC_THRESHOLD`** (default `0.65`): If the top retrieved candidate's semantic score is below `0.65` or final score is below `0.40`, the system **refuses** to invoke the LLM for general knowledge.
- Instead, it returns a grounded response:
  > *"I couldn't find any matching colloquium event records in the NMIT database for your query."*

### 4.3 Anti-Hallucination System Prompt
When relevant events pass the threshold, they are formatted into clean context blocks. The system prompt instructs Ollama (`qwen2.5:1.5b`):
1. Use **ONLY** the provided NMIT Colloquium records.
2. Do **NOT** invent speakers, dates, venues, departments, or details.
3. If information is missing from the context, state that it is unavailable.
4. Do **NOT** use pretrained general world knowledge for NMIT queries.

### 4.4 Streaming Response & Sources Citation
The response is streamed real-time chunk-by-chunk to the FastAPI endpoint. Upon completion, a clean markdown citation block is appended:

```markdown
---
**Based on NMIT Colloquium Records:**
• **Introduction to Generative AI** (October 15, 2026) — *Department of Computer Science and Engineering*
• **AI in Healthcare & Medical Imaging** (October 22, 2026) — *Department of Artificial Intelligence*
```

---

## 5. Event Lifecycle & Automatic Ingestion Sync

Embedding synchronization is fully integrated into database CRUD operations:
- **Creation (`POST /upload/`, `POST /events/save`)**: Immediately generates embedding vector and stores document in MongoDB.
- **Update (`PUT /update/{id}`)**: Regenerates vector representation using updated fields.
- **Deletion (`DELETE /delete/{id}`)**: Removes document and embedding vector from MongoDB.

---

## 6. Administration & Utilities

### 6.1 Backfill Script
Populate or rebuild embeddings for all database documents:
```bash
python scripts/rebuild_embeddings.py
# Force rebuild all vectors:
python scripts/rebuild_embeddings.py --force
```

### 6.2 Admin API Endpoints
- `GET /admin/vector-status`: Returns vector index status, total events, indexed count, and threshold settings.
- `POST /admin/rebuild-embeddings`: Triggers non-destructive vector rebuild from Admin Dashboard.

---

## 7. Testing & Empirical Verification

Run the automated test suite covering vector generation, similarity, hybrid search, follow-up contextualization, anti-hallucination refusal, and CRUD embedding sync:
```bash
python tests/test_rag_system.py
```
