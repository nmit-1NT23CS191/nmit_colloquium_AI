"""
Performance Instrumentation & Metrics Collector for NMIT Colloquium AI.

Measures:
- Routing time (ms)
- Embedding time (ms)
- MongoDB query time (ms)
- Qdrant search time (ms)
- Keyword search time (ms)
- Fusion & rerank time (ms)
- Ollama generation time (ms)
- Total end-to-end latency (ms)
- Cache hit rate and retrieval statistics
"""

import time
import collections
from typing import Dict, Any, List


class RequestMetrics:
    """Tracks latency metrics for a single request lifecycle."""

    def __init__(self, query: str):
        self.query = query
        self.start_time = time.perf_counter()
        self.routing_ms = 0.0
        self.embedding_ms = 0.0
        self.mongodb_ms = 0.0
        self.qdrant_ms = 0.0
        self.keyword_ms = 0.0
        self.fusion_rerank_ms = 0.0
        self.generation_ms = 0.0
        self.total_ms = 0.0
        self.cache_hit = False
        self.retrieval_count = 0
        self.is_no_evidence = False
        self.route = "unknown"

    def finish(self) -> "RequestMetrics":
        self.total_ms = round((time.perf_counter() - self.start_time) * 1000, 2)
        return self

    def to_dict(self) -> Dict[str, Any]:
        return {
            "query": self.query[:60],
            "route": self.route,
            "cache_hit": self.cache_hit,
            "retrieval_count": self.retrieval_count,
            "routing_ms": round(self.routing_ms, 2),
            "embedding_ms": round(self.embedding_ms, 2),
            "mongodb_ms": round(self.mongodb_ms, 2),
            "qdrant_ms": round(self.qdrant_ms, 2),
            "keyword_ms": round(self.keyword_ms, 2),
            "fusion_rerank_ms": round(self.fusion_rerank_ms, 2),
            "generation_ms": round(self.generation_ms, 2),
            "total_ms": self.total_ms,
            "is_no_evidence": self.is_no_evidence
        }


class MetricsCollector:
    """Global metrics tracker maintaining aggregate statistics and rolling history."""

    def __init__(self, max_history: int = 100):
        self.max_history = max_history
        self.history: collections.deque = collections.deque(maxlen=max_history)
        self.total_requests = 0
        self.cache_hits = 0
        self.no_evidence_count = 0
        self.indexing_failures = 0

    def record_request(self, metrics: RequestMetrics):
        self.total_requests += 1
        if metrics.cache_hit:
            self.cache_hits += 1
        if metrics.is_no_evidence:
            self.no_evidence_count += 1
        self.history.append(metrics.to_dict())

    def record_indexing_failure(self):
        self.indexing_failures += 1

    def get_summary(self) -> Dict[str, Any]:
        req_list = list(self.history)
        if not req_list:
            return {
                "total_requests": self.total_requests,
                "cache_hit_rate": 0.0,
                "no_evidence_rate": 0.0,
                "avg_total_latency_ms": 0.0,
                "avg_generation_latency_ms": 0.0,
                "avg_retrieval_latency_ms": 0.0,
                "indexing_failures": self.indexing_failures,
                "recent_requests": []
            }

        avg_total = sum(r["total_ms"] for r in req_list) / len(req_list)
        avg_gen = sum(r["generation_ms"] for r in req_list) / len(req_list)
        avg_qdrant = sum(r["qdrant_ms"] for r in req_list) / len(req_list)

        cache_rate = (self.cache_hits / self.total_requests) if self.total_requests > 0 else 0.0
        no_evidence_rate = (self.no_evidence_count / self.total_requests) if self.total_requests > 0 else 0.0

        return {
            "total_requests": self.total_requests,
            "cache_hit_rate": round(cache_rate * 100, 2),
            "no_evidence_rate": round(no_evidence_rate * 100, 2),
            "avg_total_latency_ms": round(avg_total, 2),
            "avg_generation_latency_ms": round(avg_gen, 2),
            "avg_qdrant_search_ms": round(avg_qdrant, 2),
            "indexing_failures": self.indexing_failures,
            "recent_requests": req_list[-15:]
        }


# Global metrics instance
metrics_collector = MetricsCollector()
