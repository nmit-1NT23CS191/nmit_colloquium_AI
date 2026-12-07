"""
Reranker Service for NMIT Colloquium AI.

Provides optional cross-encoder reranking to re-score candidate chunks retrieved
during initial hybrid retrieval.

Supports:
- sentence-transformers CrossEncoder (if installed and enabled via RERANKER_ENABLED=true)
- Lightweight Cross-Attention / Token-Overlap scoring fallback
- Configurable candidate threshold and top-K output
- Graceful degradation if model is not available or disabled
"""

import os
import re
from typing import List, Dict, Any, Tuple
from dotenv import load_dotenv

load_dotenv()

RERANKER_ENABLED = os.getenv("RERANKER_ENABLED", "false").lower() in ("true", "1", "yes")
RERANKER_MODEL_NAME = os.getenv("RERANKER_MODEL_NAME", "cross-encoder/ms-marco-MiniLM-L-6-v2")
RERANKER_TOP_K = int(os.getenv("RERANKER_TOP_K", "5"))


class RerankerService:
    """Service to rerank retrieved candidate passages for higher contextual precision."""

    def __init__(self):
        self.enabled = RERANKER_ENABLED
        self.model_name = RERANKER_MODEL_NAME
        self.model = None
        self._init_model()

    def _init_model(self):
        if not self.enabled:
            return

        try:
            from sentence_transformers import CrossEncoder
            print(f"[RerankerService] Loading CrossEncoder model '{self.model_name}'...")
            self.model = CrossEncoder(self.model_name, max_length=512)
            print("[RerankerService] CrossEncoder loaded successfully.")
        except Exception as e:
            print(f"[RerankerService] Warning: Could not load sentence-transformers CrossEncoder: {e}")
            print("[RerankerService] Falling back to lightweight lexical-semantic reranker.")
            self.model = None

    def rerank(
        self,
        query: str,
        candidates: List[Dict[str, Any]],
        top_k: int = RERANKER_TOP_K,
        force: bool = False
    ) -> List[Dict[str, Any]]:
        """
        Rerank candidate chunks based on joint query-passage scoring.

        Args:
            query: The user search query
            candidates: List of chunk dicts from hybrid retrieval
            top_k: Number of highest-scoring passages to return
            force: If True, execute reranker even if RERANKER_ENABLED=false

        Returns:
            Reranked list of chunk dicts with 'rerank_score' attached.
        """
        if not candidates:
            return []

        if not self.enabled and not force and self.model is None:
            # Reranking is disabled; pass through top_k from initial ranking
            for idx, c in enumerate(candidates):
                c["rerank_score"] = round(c.get("fusion_score", c.get("score", 1.0 / (idx + 1))), 4)
            return candidates[:top_k]

        # Use neural CrossEncoder if loaded
        if self.model is not None:
            try:
                pairs = [[query, c.get("text", "")] for c in candidates]
                scores = self.model.predict(pairs)
                for c, s in zip(candidates, scores):
                    c["rerank_score"] = float(s)
                candidates.sort(key=lambda x: x["rerank_score"], reverse=True)
                return candidates[:top_k]
            except Exception as e:
                print(f"[RerankerService] CrossEncoder execution error: {e}. Using fallback.")

        # Lightweight Fallback Reranking: Joint query-token coverage + exact phrase bonus
        q_tokens = set(re.findall(r"\w+", query.lower()))
        for c in candidates:
            text = c.get("text", "").lower()
            t_tokens = set(re.findall(r"\w+", text))
            if q_tokens:
                overlap = len(q_tokens.intersection(t_tokens)) / len(q_tokens)
            else:
                overlap = 0.0

            # Bonus for exact query phrase or speaker/topic match
            phrase_bonus = 0.2 if query.lower() in text else 0.0
            fusion_score = c.get("fusion_score", 0.0)

            # Combined rerank score
            combined = (0.5 * fusion_score) + (0.35 * overlap) + (0.15 * phrase_bonus)
            c["rerank_score"] = round(combined, 4)

        candidates.sort(key=lambda x: x["rerank_score"], reverse=True)
        return candidates[:top_k]


# Singleton instance
reranker_service = RerankerService()
