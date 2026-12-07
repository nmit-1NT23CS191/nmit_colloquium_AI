"""
Comprehensive Automated Test Suite for NMIT Colloquium AI Advanced RAG.
Covers:
- Qdrant Vector Persistence & Idempotency
- Intelligent Structure-Aware Chunking
- BM25 Keyword Search & Tokenization
- Hybrid Retrieval & Reciprocal Rank Fusion (RRF)
- Cross-Encoder / Fallback Reranking
- Deterministic Query Routing & Campus Timezone
- Notice Supersession & Versioning
- Strict Anti-Hallucination Guardrails
- Source Citation Correctness
- Query Result TTL Cache & Invalidation
- Latency Telemetry & Performance Metrics
- FastAPI API Endpoints Integration
"""

import unittest
import os
import sys
import uuid
import datetime
from zoneinfo import ZoneInfo
from fastapi.testclient import TestClient

# Ensure backend root is in sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app import app
from src.core.database import db, insert_event, delete_event_by_id, update_event_by_id
from src.services.embedding_service import generate_embedding, validate_embedding, EMBEDDING_DIMENSION
from src.services.qdrant_service import qdrant_service, get_deterministic_uuid
from src.services.chunking_service import create_chunks_from_pages, split_into_paragraphs, split_into_sentences
from src.rag.hybrid_retriever import hybrid_retriever, bm25_manager, tokenize
from src.rag.reranker_service import reranker_service
from src.rag.query_router import route_query, get_campus_now, CAMPUS_TIMEZONE, is_simple_greeting, handle_structured_count_query
from src.services.cache_service import query_cache
from src.core.metrics import RequestMetrics, metrics_collector
from src.rag.rag_pipeline import contextualize_query, stream_rag_response, build_evidence_context
from src.services.document_service import compute_file_hash, check_notice_supersession


class TestAdvancedRAGQdrant(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        """Set up test environment and seed test data."""
        cls.client = TestClient(app)
        cls.test_event_id = 8888
        cls.test_doc_id = "doc_test_8888"

        # Clean any prior test artifact
        db["colloquium_events"].delete_one({"id": cls.test_event_id})
        db["documents"].delete_many({"document_id": cls.test_doc_id})
        qdrant_service.delete_by_event_id(cls.test_event_id)

        # Seed structured test event
        cls.test_event = {
            "id": cls.test_event_id,
            "topic": "Neuromorphic Computing and Brain-Inspired AI Hardware Architectures",
            "speaker": "Prof. Geoffrey Hinton Test",
            "department": "Department of Computer Science and Engineering",
            "date": "2026-11-20",
            "time": "02:00 PM - 04:00 PM",
            "venue": "NMIT Sir M. Visvesvaraya Auditorium",
            "abstract": "Exploration of memristors, spiking neural networks (SNNs), and ultra-low-power neuromorphic chipsets.",
            "status": "scheduled",
            "version": 1
        }
        insert_event(cls.test_event)

        # Re-index BM25 to ensure test event is in corpus
        bm25_manager.refresh()

    @classmethod
    def tearDownClass(cls):
        """Clean up test artifacts."""
        db["colloquium_events"].delete_one({"id": cls.test_event_id})
        db["documents"].delete_many({"document_id": cls.test_doc_id})
        qdrant_service.delete_by_event_id(cls.test_event_id)
        bm25_manager.refresh()

    # --------------------------------------------------------------------------
    # 1. Embedding Service Tests
    # --------------------------------------------------------------------------
    def test_01_embedding_generation_and_validation(self):
        """Verify Ollama nomic-embed-text generates 768-dim valid float vectors."""
        emb = generate_embedding("Neuromorphic computing and spiking neural networks")
        self.assertIsNotNone(emb, "Embedding generation returned None. Ensure Ollama nomic-embed-text is running.")
        self.assertEqual(len(emb), EMBEDDING_DIMENSION, f"Expected {EMBEDDING_DIMENSION} dimensions, got {len(emb)}")
        self.assertTrue(validate_embedding(emb, EMBEDDING_DIMENSION))

    # --------------------------------------------------------------------------
    # 2. Qdrant Service & Deterministic ID Tests
    # --------------------------------------------------------------------------
    def test_02_qdrant_initialization_and_status(self):
        """Verify Qdrant client initializes with correct collection and vector dimension."""
        status = qdrant_service.get_status()
        self.assertTrue(status.get("healthy"), f"Qdrant status is not healthy: {status}")
        self.assertEqual(status.get("collection"), qdrant_service.collection_name)
        self.assertEqual(status.get("vector_dimension"), EMBEDDING_DIMENSION)

    def test_03_deterministic_point_id(self):
        """Verify deterministic UUID5 generation provides reproducible, idempotent keys."""
        key = "chunk_event_8888_p1_c0"
        uuid1 = get_deterministic_uuid(key)
        uuid2 = get_deterministic_uuid(key)
        self.assertEqual(uuid1, uuid2, "Deterministic UUIDs must be identical for identical keys")
        # Verify valid UUID format
        parsed = uuid.UUID(uuid1)
        self.assertEqual(str(parsed), uuid1)

    def test_04_qdrant_upsert_and_semantic_search(self):
        """Verify upserting a vector point to Qdrant and retrieving it via similarity search."""
        emb = generate_embedding(self.test_event["abstract"])
        self.assertIsNotNone(emb)

        chunk_data = [{
            "chunk_id": f"{self.test_doc_id}_c0",
            "embedding": emb,
            "payload": {
                "document_id": self.test_doc_id,
                "event_id": self.test_event_id,
                "topic": self.test_event["topic"],
                "speaker": self.test_event["speaker"],
                "department": self.test_event["department"],
                "date": self.test_event["date"],
                "event_date": self.test_event["date"],
                "status": "scheduled",
                "filename": "Neuromorphic_Notice.pdf",
                "page_number": 1,
                "text": f"Topic: {self.test_event['topic']} | Details: {self.test_event['abstract']}"
            }
        }]

        # Upsert point
        count = qdrant_service.upsert_chunks(chunk_data)
        self.assertEqual(count, 1)

        # Query point back via dense semantic search
        query_emb = generate_embedding("memristors and spiking neural networks")
        results = qdrant_service.search(query_vector=query_emb, top_k=3)
        self.assertGreater(len(results), 0, "Semantic search should return at least 1 candidate")

        top_match = results[0]
        self.assertIn("payload", top_match)
        self.assertIn("score", top_match)
        self.assertGreater(top_match["score"], 0.30)
        self.assertEqual(top_match["payload"].get("event_id"), self.test_event_id)

    def test_05_qdrant_metadata_filtering(self):
        """Verify Qdrant metadata filtering by department and status."""
        query_emb = generate_embedding("AI Hardware architectures")

        # Matching filter
        match_results = qdrant_service.search(
            query_vector=query_emb,
            top_k=5,
            filters={"department": "Department of Computer Science and Engineering"}
        )
        matched_ids = [r["payload"].get("event_id") for r in match_results]
        self.assertIn(self.test_event_id, matched_ids)

        # Non-matching filter (ECE)
        no_match_results = qdrant_service.search(
            query_vector=query_emb,
            top_k=5,
            filters={"department": "Department of Civil Engineering"}
        )
        no_matched_ids = [r["payload"].get("event_id") for r in no_match_results]
        self.assertNotIn(self.test_event_id, no_matched_ids)

    # --------------------------------------------------------------------------
    # 3. Structure-Aware Chunking Tests
    # --------------------------------------------------------------------------
    def test_06_structure_aware_chunking(self):
        """Verify structure-aware chunking preserves section coherence, metadata prefix, and page numbers."""
        pages = [
            {
                "page_number": 1,
                "text": "NMIT COLLOQUIUM SERIES\n\nSpeaker: Dr. Jane Doe\nTopic: Photonic Quantum Computing\n\nAbstract: This lecture discusses optical quantum processors, silicon photonics, and entanglement generation in photonic waveguides."
            },
            {
                "page_number": 2,
                "text": "Venue: Auditorium 2\nDate: 2026-11-25\n\nRegistration is mandatory for all students.\nLink: https://forms.gle/quantum"
            }
        ]

        doc_meta = {
            "document_id": "doc_photonic_1",
            "filename": "Photonic_Quantum.pdf",
            "event_id": 1001,
            "topic": "Photonic Quantum Computing",
            "speaker": "Dr. Jane Doe",
            "department": "Department of Physics",
            "event_date": "2026-11-25",
            "version": 1,
            "status": "scheduled"
        }

        chunks = create_chunks_from_pages(pages, doc_meta, chunk_size=300, chunk_overlap=50)
        self.assertGreaterEqual(len(chunks), 2, "Expected at least 2 chunks across 2 pages")

        for ch in chunks:
            self.assertIn("chunk_id", ch)
            self.assertIn("page_number", ch)
            self.assertIn("text", ch)
            self.assertIn("Event: Photonic Quantum Computing", ch["text"])
            self.assertIn("Speaker: Dr. Jane Doe", ch["text"])

    # --------------------------------------------------------------------------
    # 4. BM25 Keyword Search & Tokenization Tests
    # --------------------------------------------------------------------------
    def test_07_bm25_keyword_search(self):
        """Verify BM25 accurately indexes and retrieves by exact terms."""
        bm25_manager.refresh()
        results = bm25_manager.search("Neuromorphic Brain-Inspired memristors", top_k=5)
        self.assertGreater(len(results), 0)
        top_res = results[0]
        self.assertIn("Neuromorphic", top_res.get("topic", ""))
        self.assertIn("bm25_score", top_res)
        self.assertGreater(top_res["bm25_score"], 0.0)

    # --------------------------------------------------------------------------
    # 5. Hybrid Retrieval & Rank Fusion (RRF) Tests
    # --------------------------------------------------------------------------
    def test_08_hybrid_retrieval_and_rrf_fusion(self):
        """Verify concurrent dense + keyword retrieval with Reciprocal Rank Fusion."""
        candidates = hybrid_retriever.retrieve(
            query="Neuromorphic computing and spiking neural networks",
            top_k=5,
            apply_reranker=False
        )
        self.assertGreater(len(candidates), 0)
        top_cand = candidates[0]
        self.assertIn("fusion_score", top_cand)
        self.assertIn("topic", top_cand)
        self.assertEqual(top_cand.get("event_id"), self.test_event_id)

    # --------------------------------------------------------------------------
    # 6. Reranker Service Tests
    # --------------------------------------------------------------------------
    def test_09_reranker_service(self):
        """Verify reranker scores candidate passages and outputs top-K ordered results."""
        candidates = [
            {"chunk_id": "c1", "text": "Unrelated workshop on organic chemical bonding", "fusion_score": 0.01},
            {"chunk_id": "c2", "text": "Deep discussion on neuromorphic hardware architectures and brain chips", "fusion_score": 0.02}
        ]
        reranked = reranker_service.rerank("neuromorphic hardware", candidates, top_k=2, force=True)
        self.assertEqual(len(reranked), 2)
        self.assertIn("rerank_score", reranked[0])
        # Candidate 2 with higher query overlap should rank first
        self.assertEqual(reranked[0]["chunk_id"], "c2")

    # --------------------------------------------------------------------------
    # 7. Deterministic Query Routing Tests
    # --------------------------------------------------------------------------
    def test_10_query_router_exact_id_lookup(self):
        """Verify exact event ID query (e.g. 'event #8888') resolves without invoking LLM."""
        route_type, meta, direct_reply = route_query(f"What are the details of event #{self.test_event_id}?")
        self.assertEqual(route_type, "STRUCTURED_EXACT_LOOKUP")
        self.assertIsNotNone(direct_reply)
        self.assertIn("Neuromorphic Computing", direct_reply)
        self.assertIn("Prof. Geoffrey Hinton", direct_reply)

    def test_11_query_router_structured_count(self):
        """Verify count query routes to structured aggregation."""
        route_type, meta, direct_reply = route_query("How many colloquium events are recorded in CSE?")
        self.assertEqual(route_type, "STRUCTURED_COUNT")
        self.assertIsNotNone(direct_reply)
        self.assertIn("colloquium event(s)", direct_reply)

    def test_12_query_router_greetings_and_admin_prefix(self):
        """Verify greetings and [ADMIN CONTEXT] prefix stripping."""
        # Standard greeting
        self.assertIsNotNone(is_simple_greeting("hello"))
        self.assertIsNotNone(is_simple_greeting("hey"))

        # Admin prefixed greeting
        route_type, _, reply = route_query("[ADMIN CONTEXT] hi")
        self.assertEqual(route_type, "GREETING")
        self.assertIsNotNone(reply)

    def test_13_query_router_campus_timezone(self):
        """Verify campus timezone is Asia/Kolkata and relative dates resolve properly."""
        campus_now = get_campus_now()
        self.assertIsNotNone(campus_now)
        # Check relative date routes
        route_type, meta, reply = route_query("Are there any events tomorrow?")
        self.assertEqual(route_type, "STRUCTURED_DATE_OR_FILTER")
        self.assertIsNotNone(reply)

        # Check 'this month' routing resolves to current month (October 2026) and not February
        route_type_m, meta_m, reply_m = route_query("Is there any events this month??")
        self.assertEqual(route_type_m, "STRUCTURED_DATE_OR_FILTER")
        self.assertIsNotNone(reply_m)
        self.assertIn("October 2026", reply_m)
        self.assertIn("The Complexity Challenge", reply_m)
        self.assertNotIn("19/02/2026", reply_m)

        # Check 'upcoming events' query
        route_type_u, meta_u, reply_u = route_query("Are there any upcoming events?")
        self.assertEqual(route_type_u, "STRUCTURED_DATE_OR_FILTER")
        self.assertIsNotNone(reply_u)
        self.assertIn("The Complexity Challenge", reply_u)

    # --------------------------------------------------------------------------
    # 8. Query Cache TTL & Invalidation Tests
    # --------------------------------------------------------------------------
    def test_14_query_cache_ttl_and_invalidation(self):
        """Verify query cache stores responses and invalidates on index bump."""
        test_q = "What is the capital of quantum physics?"
        query_cache.set(test_q, "Cached Answer 123")
        self.assertEqual(query_cache.get(test_q), "Cached Answer 123")

        # Invalidate via index bump
        query_cache.bump_index_version()
        self.assertIsNone(query_cache.get(test_q), "Cache should be cleared after index version bump")

    # --------------------------------------------------------------------------
    # 9. Notice Supersession & Document Versioning Tests
    # --------------------------------------------------------------------------
    def test_15_notice_supersession_logic(self):
        """Verify updated notice for an event is detected as superseding."""
        updated_event_data = {
            "topic": self.test_event["topic"],
            "speaker": self.test_event["speaker"],
            "date": "2026-11-28", # Changed date
            "status": "postponed"
        }
        is_superseded, prior = check_notice_supersession(updated_event_data)
        self.assertTrue(is_superseded)
        self.assertIsNotNone(prior)
        self.assertEqual(prior["id"], self.test_event_id)

    # --------------------------------------------------------------------------
    # 10. Anti-Hallucination & Citations Tests
    # --------------------------------------------------------------------------
    def test_16_anti_hallucination_refusal(self):
        """Verify completely unrelated query triggers strict refusal without hallucinating."""
        chunks = list(stream_rag_response("What is the recipe for chocolate chip cookies?", []))
        response_text = "".join(chunks)
        self.assertIn("couldn't find any matching colloquium event records", response_text)

    def test_17_source_citations_formatting(self):
        """Verify evidence context formats verified sources and page references."""
        mock_chunks = [{
            "filename": "Quantum_Circular_2026.pdf",
            "page_number": 2,
            "topic": "Quantum Encryption Protocols",
            "speaker": "Dr. Alice Turing",
            "department": "CSE",
            "date": "2026-11-15",
            "venue": "Auditorium",
            "status": "scheduled",
            "text": "Detailed content on quantum key distribution (QKD)."
        }]
        evidence = build_evidence_context(mock_chunks)
        self.assertIn("Quantum_Circular_2026.pdf", evidence)
        self.assertIn("Page=2", evidence)
        self.assertIn("Quantum Encryption Protocols", evidence)

    # --------------------------------------------------------------------------
    # 11. Performance Metrics Telemetry Tests
    # --------------------------------------------------------------------------
    def test_18_metrics_collector(self):
        """Verify latency metrics tracking records request lifecycle."""
        req = RequestMetrics("Test Query for Telemetry")
        req.routing_ms = 1.2
        req.qdrant_ms = 4.5
        req.generation_ms = 120.0
        req.finish()
        metrics_collector.record_request(req)

        summary = metrics_collector.get_summary()
        self.assertGreater(summary["total_requests"], 0)
        self.assertIn("avg_total_latency_ms", summary)
        self.assertIn("avg_qdrant_search_ms", summary)

    # --------------------------------------------------------------------------
    # 12. FastAPI HTTP Integration Tests
    # --------------------------------------------------------------------------
    def test_19_api_health_endpoint(self):
        """Verify GET /health returns operational status and database connections."""
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertIn("status", data)
        self.assertTrue(data.get("mongodb_connected"))
        self.assertTrue(data.get("qdrant", {}).get("healthy"))

    def test_20_api_admin_vector_status_endpoint(self):
        """Verify GET /admin/vector-status provides Qdrant and BM25 index metrics."""
        res = self.client.get("/admin/vector-status", headers={"role": "admin"})
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertIn("total_events", data)
        self.assertIn("indexed_events", data)
        self.assertIn("qdrant", data)
        self.assertIn("bm25_indexed_chunks", data)
        self.assertIn("cache_stats", data)


if __name__ == "__main__":
    unittest.main()
