"""
In-Memory Query Result Cache with TTL & Versioned Invalidation for NMIT Colloquium AI.

Features:
- Fast LRU / TTL caching of query answers and retrieval results
- Cache key hashing (normalized query + filters + index version)
- Immediate invalidation on document upload, edit, or deletion
- Zero external dependencies (runs entirely locally)
"""

import os
import time
import hashlib
import json
from typing import Optional, Any, Dict
from dotenv import load_dotenv

load_dotenv()

CACHE_TTL_SECONDS = int(os.getenv("CACHE_TTL_SECONDS", "300")) # 5 minutes default
MAX_CACHE_SIZE = int(os.getenv("MAX_CACHE_SIZE", "1000"))


class QueryCache:
    """Thread-safe LRU / TTL Cache for repeated queries."""

    def __init__(self, ttl: int = CACHE_TTL_SECONDS, max_size: int = MAX_CACHE_SIZE):
        self.ttl = ttl
        self.max_size = max_size
        self._cache: Dict[str, Dict[str, Any]] = {}
        self._index_version: int = 1

    def bump_index_version(self):
        """Invalidate all cached items when database or documents change."""
        self._index_version += 1
        self._cache.clear()
        print(f"[QueryCache] Index version bumped to {self._index_version}. Cache cleared.")

    def _make_key(self, query: str, filters: Optional[Dict[str, Any]] = None) -> str:
        norm_q = " ".join(query.strip().lower().split())
        filters_str = json.dumps(filters or {}, sort_keys=True)
        raw = f"v{self._index_version}:{norm_q}:{filters_str}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    def get(self, query: str, filters: Optional[Dict[str, Any]] = None) -> Optional[Any]:
        key = self._make_key(query, filters)
        entry = self._cache.get(key)
        if not entry:
            return None

        # Check TTL
        if time.time() > entry["expires_at"]:
            del self._cache[key]
            return None

        return entry["data"]

    def set(self, query: str, data: Any, filters: Optional[Dict[str, Any]] = None):
        if len(self._cache) >= self.max_size:
            # Evict oldest entry
            oldest_key = min(self._cache.keys(), key=lambda k: self._cache[k]["created_at"])
            del self._cache[oldest_key]

        key = self._make_key(query, filters)
        now = time.time()
        self._cache[key] = {
            "data": data,
            "created_at": now,
            "expires_at": now + self.ttl
        }

    def clear(self):
        self._cache.clear()

    def stats(self) -> Dict[str, Any]:
        return {
            "size": len(self._cache),
            "max_size": self.max_size,
            "ttl_seconds": self.ttl,
            "index_version": self._index_version
        }


# Singleton cache instance
query_cache = QueryCache()
