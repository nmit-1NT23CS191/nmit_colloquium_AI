"""
Advanced Production RAG Pipeline for NMIT Colloquium AI.

Architecture:
1. Query Router & Intent Detection
2. TTL Query Result Cache (with versioned invalidation)
3. Contextual Query Rewriting for Follow-Up Questions
4. Advanced Hybrid Retrieval (Qdrant Dense + BM25 Sparse + RRF Rank Fusion)
5. Optional Cross-Encoder Reranking
6. Strict Anti-Hallucination & Temporal Reasoning Guardrails
7. Grounded Token Streaming via Ollama LLM
8. Structured Source Citations with Provenance Verification
9. Real-Time Latency Telemetry & Performance Metrics
"""

import os
import re
import json
import time
import requests
import datetime
from typing import Generator, List, Dict, Any, Optional
from dotenv import load_dotenv

from src.core.database import db
from src.services.embedding_service import OLLAMA_BASE_URL, normalize_string
from src.rag.query_router import (
    route_query,
    get_campus_now,
    is_simple_greeting,
    handle_structured_count_query
)
from src.rag.hybrid_retriever import hybrid_retriever
from src.services.cache_service import query_cache
from src.core.metrics import RequestMetrics, metrics_collector

load_dotenv()

OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:1.5b")
RETRIEVAL_TOP_K = int(os.getenv("RETRIEVAL_TOP_K", "5"))


def contextualize_query(question: str, history: List[Dict[str, str]]) -> str:
    """
    Rewrite a conversational follow-up question into an independent standalone query
    using recent conversation history.
    """
    if not history or len(history) == 0:
        return question

    clean_q = normalize_string(question)
    last_context = []
    for msg in reversed(history[-4:]):
        role = msg.get("role", "user")
        text = msg.get("text") or msg.get("content") or ""
        if text and len(text) > 4:
            last_context.append(f"{role}: {text}")

    if not last_context:
        return question

    context_str = "\n".join(reversed(last_context))

    prompt = f"""Given the conversation history and follow-up question, rewrite the question into a single standalone search query.
Do NOT answer the question. Only return the rewritten query text.

Conversation History:
{context_str}

Follow-up Question: {question}

Standalone Query:"""

    try:
        response = requests.post(
            f"{OLLAMA_BASE_URL}/api/generate",
            json={
                "model": OLLAMA_MODEL,
                "prompt": prompt,
                "stream": False,
                "options": {"temperature": 0.0, "num_predict": 50}
            },
            timeout=15
        )
        if response.status_code == 200:
            rewritten = response.json().get("response", "").strip()
            if rewritten and len(rewritten) > 3:
                print(f"[RAGPipeline] Rewrote query: '{question}' -> '{rewritten}'")
                return rewritten
    except Exception as e:
        print(f"[RAGPipeline] Contextualization error: {e}")

    return question


def build_evidence_context(chunks: List[Dict[str, Any]]) -> str:
    """Format retrieved document chunks into clean evidence blocks with provenance."""
    if not chunks:
        return "No relevant NMIT colloquium document records found."

    blocks = []
    for idx, c in enumerate(chunks, 1):
        filename = c.get("filename", "Notice.pdf")
        page = c.get("page_number", 1)
        topic = c.get("topic", "Colloquium Event")
        speaker = c.get("speaker", "N/A")
        dept = c.get("department", "N/A")
        date = c.get("date") or c.get("event_date", "N/A")
        venue = c.get("venue", "N/A")
        status = c.get("status", "scheduled")
        text = c.get("raw_content") or c.get("text", "")

        block = (
            f"[SOURCE {idx}: Document='{filename}', Page={page}, Status={status}]\n"
            f"Event Topic: {topic}\n"
            f"Speaker: {speaker}\n"
            f"Department: {dept}\n"
            f"Date: {date}\n"
            f"Venue: {venue}\n"
            f"Content: {text}\n"
        )
        blocks.append(block)

    return "\n".join(blocks)


def _build_admin_catalog_context() -> str:
    """Build a compact structured catalog of all uploaded events and documents for admin queries."""
    try:
        events = list(db["colloquium_events"].find({}, {"_id": 0, "embedding": 0}).sort("id", -1))
        docs = list(db["documents"].find({"is_current": True}, {"_id": 0, "filename": 1, "event_id": 1, "page_count": 1, "chunk_count": 1}))
        doc_by_eid = {d.get("event_id"): d for d in docs}

        lines = [f"TOTAL EVENTS IN DB: {len(events)} | ACTIVE UPLOADED DOCUMENTS: {len(docs)}"]
        for ev in events[:30]:
            eid = ev.get("id")
            d_info = doc_by_eid.get(eid)
            file_tag = f" | File: {d_info.get('filename')}" if d_info else ""
            abstract = (ev.get("abstract") or "").strip()
            if len(abstract) > 220:
                abstract = abstract[:217] + "..."
            lines.append(
                f"- Event #{eid}: Topic='{ev.get('topic', '')}' | Speaker='{ev.get('speaker', '')}' | "
                f"Dept='{ev.get('department', '')}' | Date='{ev.get('date', '')}' | Time='{ev.get('time', '')}' | "
                f"Venue='{ev.get('venue', '')}' | Status='{ev.get('status', 'scheduled')}'{file_tag} | Abstract='{abstract}'"
            )
        return "\n".join(lines)
    except Exception as e:
        print(f"[RAGPipeline] Admin catalog build error: {e}")
        return ""


def stream_rag_response(question: str, history: Optional[List[Dict[str, str]]] = None) -> Generator[str, None, None]:
    """
    Main RAG streaming generator.
    Yields text chunks to FastAPI StreamingResponse and records performance metrics.
    """
    is_admin_context = bool(re.match(r"^\[(?:super-)?admin context\]\s*", question or "", flags=re.IGNORECASE))
    clean_question = re.sub(r"^\[(?:super-)?admin context\]\s*", "", question or "", flags=re.IGNORECASE).strip()

    req_metrics = RequestMetrics(question)
    campus_now = get_campus_now()
    today_str = campus_now.strftime("%A, %B %d, %Y")
    current_month_str = campus_now.strftime("%B %Y")
    current_month_name = campus_now.strftime("%B")
    current_year = campus_now.year

    # Step 1: Check Query Result Cache (keyed by full question so admin/student context stay distinct)
    cached_reply = query_cache.get(question)
    if cached_reply:
        req_metrics.cache_hit = True
        req_metrics.route = "CACHE_HIT"
        req_metrics.finish()
        metrics_collector.record_request(req_metrics)
        yield cached_reply
        return

    # Step 2: Query Routing & Intent Classification
    t_route_start = time.perf_counter()
    route_type, route_meta, direct_response = route_query(question, history)
    req_metrics.routing_ms = (time.perf_counter() - t_route_start) * 1000
    req_metrics.route = route_type

    if direct_response is not None:
        # Structured query handled directly without LLM
        query_cache.set(question, direct_response)
        req_metrics.finish()
        metrics_collector.record_request(req_metrics)
        yield direct_response
        return

    # Step 3: Handle Follow-up Contextualization
    standalone_query = clean_question
    if route_type == "FOLLOW_UP":
        standalone_query = contextualize_query(clean_question, history or [])

    # Step 4: Hybrid Retrieval via Qdrant + BM25 + RRF
    t_retrieval_start = time.perf_counter()
    retrieved_chunks = hybrid_retriever.retrieve(
        query=standalone_query,
        top_k=RETRIEVAL_TOP_K,
        apply_reranker=True
    )
    req_metrics.qdrant_ms = (time.perf_counter() - t_retrieval_start) * 1000
    req_metrics.retrieval_count = len(retrieved_chunks)

    admin_catalog = _build_admin_catalog_context() if is_admin_context else ""

    # Step 5: Evidence Validation (Anti-Hallucination Guardrail)
    if not retrieved_chunks and not admin_catalog:
        req_metrics.is_no_evidence = True
        refusal_msg = (
            "I couldn't find any matching colloquium event records in the verified NMIT database for your query. "
            "Please try asking with specific terms like a department (e.g., CSE, ECE), speaker name, or topic (e.g., Quantum Computing, Smart Farming)."
        )
        req_metrics.finish()
        metrics_collector.record_request(req_metrics)
        yield refusal_msg
        return

    # Step 6: Construct Grounded Evidence Context
    evidence_context = build_evidence_context(retrieved_chunks) if retrieved_chunks else "No specific document chunks matched via vector search."
    if admin_catalog:
        evidence_context = f"{evidence_context}\n\nCOMPLETE ADMIN EVENT & DOCUMENT CATALOG (MONGODB):\n{admin_catalog}"

    # Step 7: System Prompt with Strict Anti-Hallucination Rules
    system_prompt = (
        "You are the official NMIT Colloquium AI Assistant. Your task is to provide accurate, truthful answers "
        "about campus colloquium talks, speakers, dates, venues, and schedules using ONLY the provided verified evidence.\n\n"
        f"CAMPUS REFERENCE DATE (TODAY): {today_str}\n"
        f"CURRENT MONTH & YEAR: {current_month_str}\n\n"
        "STRICT GROUNDING & TEMPORAL CALENDAR RULES:\n"
        "1. Base your answer STRICTLY on the RETRIEVED NMIT EVIDENCE below. Do NOT fabricate or assume any details.\n"
        f"2. CRITICAL CALENDAR GROUNDING:\n"
        f"   - Today is {today_str}. The current month is {current_month_name} ({current_month_str}).\n"
        f"   - When the user asks about 'this month' or 'current month', ONLY refer to events occurring in {current_month_name} {current_year}.\n"
        "   - Pay close attention to date representations:\n"
        "     * '19/02/2026' is February 19, 2026 (Month 02 = February). This is in the past! It is NEVER 'this month' when current month is October.\n"
        "     * '24-04-2026' is April 24, 2026 (Month 04 = April). This is in the past!\n"
        f"     * 'October 20, 2026' is in {current_month_str} (Upcoming).\n"
        f"   - If an event occurred before {today_str}, clearly identify it as a COMPLETED / PAST event.\n"
        "3. If the retrieved evidence does not contain the answer, explicitly state that the information is not available in current colloquium records.\n"
        "4. If an event is marked as 'postponed' or 'cancelled', clearly inform the user of its status.\n"
        "5. Present your response clearly using markdown formatting with bullet points and bold text where appropriate.\n\n"
        f"RETRIEVED NMIT EVIDENCE:\n{evidence_context}"
    )

    # Step 8: Stream response from Ollama LLM
    t_gen_start = time.perf_counter()
    full_response_text = ""

    try:
        response = requests.post(
            f"{OLLAMA_BASE_URL}/api/chat",
            json={
                "model": OLLAMA_MODEL,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": clean_question}
                ],
                "stream": True,
                "options": {
                    "temperature": 0.1
                }
            },
            stream=True,
            timeout=180
        )

        has_streamed = False
        for line in response.iter_lines():
            if line:
                try:
                    data = json.loads(line.decode("utf-8"))
                    chunk = data.get("message", {}).get("content", "")
                    if chunk:
                        has_streamed = True
                        full_response_text += chunk
                        yield chunk
                except Exception:
                    pass

        req_metrics.generation_ms = (time.perf_counter() - t_gen_start) * 1000

        if not has_streamed:
            fallback = "I found relevant colloquium records, but encountered an issue generating the response. Please check the event list."
            full_response_text = fallback
            yield fallback

        # Cache complete answer
        query_cache.set(question, full_response_text)

    except Exception as e:
        print(f"[RAGPipeline] LLM generation error: {e}")
        err_msg = f"An error occurred while communicating with the local AI model: {str(e)}"
        yield err_msg

    finally:
        req_metrics.finish()
        metrics_collector.record_request(req_metrics)
