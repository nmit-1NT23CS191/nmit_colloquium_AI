"""
Hybrid Retrieval & Rank Fusion Engine for NMIT Colloquium AI.

Combines:
1. Dense Semantic Retrieval via Qdrant Vector Database
2. Keyword Retrieval via BM25 (rank_bm25.BM25Okapi)
3. Concurrent Parallel Retrieval via ThreadPoolExecutor
4. Reciprocal Rank Fusion (RRF)
5. Notice deduplication and diversity control
6. Optional Cross-Encoder Reranking
"""

import os
import re
from typing import List, Dict, Any, Optional
from concurrent.futures import ThreadPoolExecutor
from dotenv import load_dotenv
from rank_bm25 import BM25Okapi

from src.core.database import db
from src.services.embedding_service import generate_embedding, normalize_string
from src.services.qdrant_service import qdrant_service
from src.rag.reranker_service import reranker_service
from src.rag.date_utils import parse_date_value

load_dotenv()

DENSE_TOP_K = int(os.getenv("DENSE_TOP_K", "15"))
KEYWORD_TOP_K = int(os.getenv("KEYWORD_TOP_K", "15"))
RETRIEVAL_TOP_K = int(os.getenv("RETRIEVAL_TOP_K", "5"))
RRF_K = int(os.getenv("RRF_K", "60"))
DENSE_WEIGHT = float(os.getenv("DENSE_WEIGHT", "0.60"))
KEYWORD_WEIGHT = float(os.getenv("KEYWORD_WEIGHT", "0.40"))
SEMANTIC_THRESHOLD = float(os.getenv("SEMANTIC_THRESHOLD", "0.35"))

STOPWORDS = {
    "a", "about", "an", "and", "any", "are", "at", "be", "been", "by", "can", "could",
    "did", "do", "does", "for", "from", "give", "has", "have", "how", "in", "is", "it",
    "me", "of", "on", "or", "please", "show", "some", "tell", "that", "the", "there",
    "these", "this", "those", "to", "was", "were", "what", "when", "where", "which",
    "who", "with", "would", "you", "colloquium", "colloquiums", "event", "events"
}


def tokenize(text: str) -> List[str]:
    """Tokenize string for BM25 matching."""
    tokens = re.findall(r"[a-zA-Z0-9]+", normalize_string(text).lower())
    return [t for t in tokens if len(t) > 1 and t not in STOPWORDS]


class BM25IndexManager:
    """Manages an in-memory BM25 index over all active document chunks in Qdrant/MongoDB."""

    def __init__(self):
        self.chunks: List[Dict[str, Any]] = []
        self.tokenized_corpus: List[List[str]] = []
        self.bm25: Optional[BM25Okapi] = None
        self._last_loaded_version = 0
        self.refresh()

    def refresh(self):
        """Reload active chunks and rebuild BM25 index."""
        try:
            # Load structured events as chunks
            events = list(db["colloquium_events"].find({}, {"_id": 0}))
            loaded_chunks = []
            now_dt = None
            try:
                from src.rag.query_router import get_campus_now
                now_dt = get_campus_now()
            except Exception:
                now_dt = None

            for ev in events:
                eid = ev.get("id")
                topic = ev.get("topic", "")
                speaker = ev.get("speaker", "")
                dept = ev.get("department", "")
                date = ev.get("date", "")
                venue = ev.get("venue", "")
                abstract = ev.get("abstract", "")
                raw_status = (ev.get("status") or "scheduled").lower()
                version = ev.get("version", 1)

                dt = parse_date_value(date)
                month_year_tag = ""
                if dt:
                    m_name = dt.strftime("%B")
                    y_str = dt.strftime("%Y")
                    month_year_tag = f"Month: {m_name} {y_str} ({m_name}) | "
                    if now_dt and dt.date() < now_dt.date():
                        status = "completed"
                    else:
                        status = raw_status
                else:
                    status = raw_status

                searchable_text = (
                    f"Topic: {topic} | Speaker: {speaker} | Department: {dept} | "
                    f"Date: {date} | {month_year_tag}Status: {status} | "
                    f"Venue: {venue} | Details: {abstract}"
                )
                loaded_chunks.append({
                    "chunk_id": f"event_{eid}_c0",
                    "text": searchable_text,
                    "document_id": f"event_{eid}",
                    "filename": f"Colloquium_{eid}.pdf",
                    "event_id": eid,
                    "page_number": 1,
                    "department": dept,
                    "topic": topic,
                    "speaker": speaker,
                    "date": date,
                    "event_date": date,
                    "venue": venue,
                    "status": status,
                    "version": version
                })

            self.chunks = loaded_chunks
            self.tokenized_corpus = [tokenize(c["text"]) for c in self.chunks]
            if self.tokenized_corpus:
                self.bm25 = BM25Okapi(self.tokenized_corpus)
            else:
                self.bm25 = None
            print(f"[BM25IndexManager] Indexed {len(self.chunks)} chunks for keyword search.")
        except Exception as e:
            print(f"[BM25IndexManager] Failed to refresh BM25 index: {e}")

    def search(self, query: str, top_k: int = KEYWORD_TOP_K, filters: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
        """Run BM25 search over corpus with optional metadata filters."""
        if not self.bm25 or not self.chunks:
            return []

        q_tokens = tokenize(query)
        if not q_tokens:
            return []

        query_token_set = set(q_tokens)
        scores = self.bm25.get_scores(q_tokens)
        results = []

        for idx, score in enumerate(scores):
            if not query_token_set.intersection(self.tokenized_corpus[idx]):
                continue
            chunk = self.chunks[idx].copy()
            # Apply metadata filters if provided
            if filters:
                match = True
                for k, v in filters.items():
                    if v is not None and chunk.get(k) != v:
                        match = False
                        break
                if not match:
                    continue

            chunk["bm25_score"] = float(score)
            results.append(chunk)

        results.sort(key=lambda x: x["bm25_score"], reverse=True)
        return results[:top_k]


# Singleton BM25 Index
bm25_manager = BM25IndexManager()


class HybridRetriever:
    """Executes concurrent dense + sparse retrieval with Reciprocal Rank Fusion."""

    def __init__(self):
        self.dense_top_k = DENSE_TOP_K
        self.keyword_top_k = KEYWORD_TOP_K
        self.final_top_k = RETRIEVAL_TOP_K
        self.rrf_k = RRF_K
        self.dense_weight = DENSE_WEIGHT
        self.keyword_weight = KEYWORD_WEIGHT

    def _dense_search(self, query_vector: List[float], top_k: int, filters: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
        """Retrieve candidates from Qdrant vector database."""
        points = qdrant_service.search(
            query_vector=query_vector,
            top_k=top_k,
            filters=filters,
            score_threshold=SEMANTIC_THRESHOLD
        )
        formatted = []
        for pt in points:
            payload = pt.get("payload", {})
            payload["semantic_score"] = pt.get("score", 0.0)
            formatted.append(payload)
        return formatted

    def _keyword_search(self, query: str, top_k: int, filters: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
        """Retrieve candidates from BM25 index."""
        return bm25_manager.search(query=query, top_k=top_k, filters=filters)

    def retrieve(
        self,
        query: str,
        query_embedding: Optional[List[float]] = None,
        filters: Optional[Dict[str, Any]] = None,
        top_k: int = RETRIEVAL_TOP_K,
        apply_reranker: bool = True
    ) -> List[Dict[str, Any]]:
        """
        Execute concurrent hybrid retrieval, rank fusion, deduplication, and optional reranking.
        """
        if not query_embedding:
            query_embedding = generate_embedding(query)

        # 1. Concurrent Parallel Retrieval
        dense_results: List[Dict[str, Any]] = []
        keyword_results: List[Dict[str, Any]] = []

        with ThreadPoolExecutor(max_workers=2) as executor:
            future_dense = executor.submit(self._dense_search, query_embedding, self.dense_top_k, filters)
            future_keyword = executor.submit(self._keyword_search, query, self.keyword_top_k, filters)

            try:
                dense_results = future_dense.result(timeout=10.0) or []
            except Exception as e:
                print(f"[HybridRetriever] Dense retrieval error: {e}")

            try:
                keyword_results = future_keyword.result(timeout=5.0) or []
            except Exception as e:
                print(f"[HybridRetriever] Keyword retrieval error: {e}")

        # 2. Reciprocal Rank Fusion (RRF)
        # RRF Score(d) = sum( w / (k + rank) )
        candidate_scores: Dict[str, float] = {}
        candidate_docs: Dict[str, Dict[str, Any]] = {}

        # Process dense ranking
        for rank, doc in enumerate(dense_results, 1):
            cid = str(doc.get("chunk_id") or doc.get("event_id") or rank)
            rrf_val = self.dense_weight / (self.rrf_k + rank)
            candidate_scores[cid] = candidate_scores.get(cid, 0.0) + rrf_val
            if cid not in candidate_docs:
                candidate_docs[cid] = doc.copy()
            candidate_docs[cid]["dense_rank"] = rank
            candidate_docs[cid]["dense_score"] = doc.get("semantic_score", 0.0)

        # Process keyword ranking
        for rank, doc in enumerate(keyword_results, 1):
            cid = str(doc.get("chunk_id") or doc.get("event_id") or rank)
            rrf_val = self.keyword_weight / (self.rrf_k + rank)
            candidate_scores[cid] = candidate_scores.get(cid, 0.0) + rrf_val
            if cid not in candidate_docs:
                candidate_docs[cid] = doc.copy()
            candidate_docs[cid]["keyword_rank"] = rank
            candidate_docs[cid]["bm25_score"] = doc.get("bm25_score", 0.0)

        # Build fused list
        fused_candidates = []
        for cid, score in candidate_scores.items():
            doc = candidate_docs[cid]
            doc["fusion_score"] = round(score, 6)
            fused_candidates.append(doc)

        # Sort by fusion score descending
        fused_candidates.sort(key=lambda x: x["fusion_score"], reverse=True)

        # 3. Notice Deduplication & Diversity Filtering
        # Allow at most 2 chunks per notice/event/topic to avoid dominating context
        deduped = []
        topic_counts: Dict[str, int] = {}

        for c in fused_candidates:
            topic_str = str(c.get("topic") or c.get("event_id") or c.get("document_id") or "")
            topic_key = re.sub(r"\W+", " ", topic_str).strip().lower()
            count = topic_counts.get(topic_key, 0)
            if count < 2:
                deduped.append(c)
                topic_counts[topic_key] = count + 1

        # 4. Optional Reranking
        if apply_reranker and deduped:
            final_results = reranker_service.rerank(query, deduped[:12], top_k=top_k)
        else:
            final_results = deduped[:top_k]

        return final_results


# Singleton retriever
hybrid_retriever = HybridRetriever()
