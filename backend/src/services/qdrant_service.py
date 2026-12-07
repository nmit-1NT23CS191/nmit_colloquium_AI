"""
Qdrant Vector Database Service for NMIT Colloquium AI.

Provides persistent vector indexing, semantic search, metadata filtering,
and payload management using the official Qdrant Python Client.

Supports:
- Local persistent storage (disk-backed at ./qdrant_storage) for zero-dependency local dev
- Remote / Docker-based Qdrant server via QDRANT_URL
- Deterministic point UUID generation for idempotent upserts
- Automatic payload indexing on frequently filtered fields
"""

import os
import uuid
import warnings
import atexit
from typing import List, Dict, Any, Optional
from dotenv import load_dotenv

# Suppress local qdrant payload index warnings in local development mode
warnings.filterwarnings("ignore", message="Payload indexes have no effect in the local Qdrant")

from qdrant_client import QdrantClient
from qdrant_client.http import models as rest

load_dotenv()

# Configuration from environment
QDRANT_URL = os.getenv("QDRANT_URL", "").strip()
QDRANT_API_KEY = os.getenv("QDRANT_API_KEY", "").strip() or None
QDRANT_COLLECTION = os.getenv("QDRANT_COLLECTION", "colloquium_chunks")
QDRANT_STORAGE_PATH = os.getenv(
    "QDRANT_STORAGE_PATH",
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "qdrant_storage"))
)
EMBEDDING_DIMENSION = int(os.getenv("EMBEDDING_DIMENSION", "768"))

# Namespace UUID for generating deterministic UUIDs from string IDs
QDRANT_NAMESPACE_UUID = uuid.UUID("a3b8c9d0-1234-5678-9abc-def012345678")


def get_deterministic_uuid(key: str) -> str:
    """Generate a reproducible UUID5 from a given string identifier."""
    return str(uuid.uuid5(QDRANT_NAMESPACE_UUID, key))


class QdrantService:
    """Singleton service to interact with Qdrant Vector Database."""

    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(QdrantService, cls).__new__(cls)
            cls._instance._initialized = False
        return cls._instance

    def __init__(self):
        if getattr(self, "_initialized", False):
            return

        self.collection_name = QDRANT_COLLECTION
        self.vector_dim = EMBEDDING_DIMENSION
        self.client: Optional[QdrantClient] = None
        self._is_connected = False
        self._init_client()
        self._initialized = True

    def _init_client(self):
        """Initialize Qdrant client with remote URL or local disk storage fallback."""
        try:
            if QDRANT_URL:
                print(f"[QdrantService] Connecting to Qdrant server at {QDRANT_URL}...")
                self.client = QdrantClient(
                    url=QDRANT_URL,
                    api_key=QDRANT_API_KEY,
                    timeout=10.0
                )
            else:
                os.makedirs(QDRANT_STORAGE_PATH, exist_ok=True)
                print(f"[QdrantService] Using local persistent on-disk storage at {QDRANT_STORAGE_PATH}")
                self.client = QdrantClient(path=QDRANT_STORAGE_PATH)

            self.ensure_collection()
            self._is_connected = True
            atexit.register(self.close)
            print(f"[QdrantService] Successfully initialized collection '{self.collection_name}'")
        except Exception as e:
            print(f"[QdrantService] Failed to initialize Qdrant client: {e}")
            if "already accessed by another instance" in str(e) or "Storage folder" in str(e):
                print("[QdrantService] Local storage locked by concurrent process (e.g. running server). Falling back to in-memory instance.")
                try:
                    self.client = QdrantClient(":memory:")
                    self.ensure_collection()
                    self._is_connected = True
                    atexit.register(self.close)
                    return
                except Exception as mem_err:
                    print(f"[QdrantService] In-memory fallback failed: {mem_err}")
            self._is_connected = False

    def close(self):
        """Cleanly close Qdrant connection before process exit."""
        if self.client:
            try:
                self.client.close()
            except Exception:
                pass
            self.client = None
            self._is_connected = False

    def is_healthy(self) -> bool:
        """Check if Qdrant client and collection are ready."""
        if not self.client or not self._is_connected:
            return False
        try:
            return self.client.collection_exists(self.collection_name)
        except Exception:
            return False

    def ensure_collection(self):
        """Ensure Qdrant collection exists with cosine distance and correct vector dimensions."""
        if not self.client:
            return

        if not self.client.collection_exists(self.collection_name):
            print(f"[QdrantService] Creating collection '{self.collection_name}' (dim={self.vector_dim}, distance=Cosine)...")
            self.client.create_collection(
                collection_name=self.collection_name,
                vectors_config=rest.VectorParams(
                    size=self.vector_dim,
                    distance=rest.Distance.COSINE
                )
            )

            # Create payload indexes on metadata fields for fast filtering
            self._create_payload_indexes()
        else:
            # Collection exists - ensure payload indexes are registered
            self._create_payload_indexes()

    def _create_payload_indexes(self):
        """Create payload indexes on frequently filtered fields."""
        fields_to_index = [
            ("document_id", rest.PayloadSchemaType.KEYWORD),
            ("event_id", rest.PayloadSchemaType.INTEGER),
            ("department", rest.PayloadSchemaType.KEYWORD),
            ("date", rest.PayloadSchemaType.KEYWORD),
            ("event_date", rest.PayloadSchemaType.KEYWORD),
            ("status", rest.PayloadSchemaType.KEYWORD),
            ("filename", rest.PayloadSchemaType.KEYWORD),
            ("version", rest.PayloadSchemaType.INTEGER),
            ("chunk_id", rest.PayloadSchemaType.KEYWORD)
        ]

        for field_name, field_type in fields_to_index:
            try:
                self.client.create_payload_index(
                    collection_name=self.collection_name,
                    field_name=field_name,
                    field_schema=field_type
                )
            except Exception:
                # Index may already exist; safe to continue
                pass

    def upsert_chunks(self, chunks: List[Dict[str, Any]]) -> int:
        """
        Upsert a batch of document chunks into Qdrant.
        Each chunk dict must contain:
        - 'chunk_id': unique string id for chunk (e.g. 'doc123_p1_c0')
        - 'embedding': list of floats (length == EMBEDDING_DIMENSION)
        - 'payload': dict containing chunk metadata and text
        """
        if not self.client or not chunks:
            return 0

        points = []
        for ch in chunks:
            embedding = ch.get("embedding")
            if not embedding or len(embedding) != self.vector_dim:
                print(f"[QdrantService] Skipping chunk {ch.get('chunk_id')}: invalid embedding dimension.")
                continue

            point_id = get_deterministic_uuid(str(ch["chunk_id"]))
            payload = ch.get("payload", {})
            payload["chunk_id"] = str(ch["chunk_id"])

            points.append(
                rest.PointStruct(
                    id=point_id,
                    vector=embedding,
                    payload=payload
                )
            )

        if not points:
            return 0

        try:
            self.client.upsert(
                collection_name=self.collection_name,
                points=points,
                wait=True
            )
            return len(points)
        except Exception as e:
            print(f"[QdrantService] Error upserting points to Qdrant: {e}")
            raise e

    def search(
        self,
        query_vector: List[float],
        top_k: int = 5,
        filters: Optional[Dict[str, Any]] = None,
        score_threshold: Optional[float] = None
    ) -> List[Dict[str, Any]]:
        """
        Search for semantically similar chunks in Qdrant with optional metadata filters.
        """
        if not self.client or not query_vector:
            return []

        qdrant_filter = None
        if filters:
            conditions = []
            for key, val in filters.items():
                if val is not None:
                    if isinstance(val, list):
                        conditions.append(
                            rest.FieldCondition(
                                key=key,
                                match=rest.MatchAny(any=val)
                            )
                        )
                    else:
                        conditions.append(
                            rest.FieldCondition(
                                key=key,
                                match=rest.MatchValue(value=val)
                            )
                        )
            if conditions:
                qdrant_filter = rest.Filter(must=conditions)

        try:
            # Compatible with qdrant-client >= 1.7
            if hasattr(self.client, "query_points"):
                response = self.client.query_points(
                    collection_name=self.collection_name,
                    query=query_vector,
                    query_filter=qdrant_filter,
                    limit=top_k,
                    score_threshold=score_threshold
                )
                search_results = response.points
            else:
                search_results = self.client.search(
                    collection_name=self.collection_name,
                    query_vector=query_vector,
                    query_filter=qdrant_filter,
                    limit=top_k,
                    score_threshold=score_threshold
                )

            formatted = []
            for pt in search_results:
                formatted.append({
                    "id": str(pt.id),
                    "score": float(pt.score),
                    "payload": pt.payload or {}
                })
            return formatted
        except Exception as e:
            print(f"[QdrantService] Search error: {e}")
            return []

    def delete_by_document_id(self, document_id: str) -> bool:
        """Delete all chunk points belonging to a specific document."""
        if not self.client:
            return False
        try:
            self.client.delete(
                collection_name=self.collection_name,
                points_selector=rest.Filter(
                    must=[
                        rest.FieldCondition(
                            key="document_id",
                            match=rest.MatchValue(value=str(document_id))
                        )
                    ]
                )
            )
            return True
        except Exception as e:
            print(f"[QdrantService] Error deleting document points for {document_id}: {e}")
            return False

    def delete_by_event_id(self, event_id: int) -> bool:
        """Delete all chunk points belonging to a specific structured event ID."""
        if not self.client:
            return False
        try:
            self.client.delete(
                collection_name=self.collection_name,
                points_selector=rest.Filter(
                    must=[
                        rest.FieldCondition(
                            key="event_id",
                            match=rest.MatchValue(value=int(event_id))
                        )
                    ]
                )
            )
            return True
        except Exception as e:
            print(f"[QdrantService] Error deleting event points for {event_id}: {e}")
            return False

    def get_status(self) -> Dict[str, Any]:
        """Return Qdrant collection status, vector count, and configuration."""
        if not self.client:
            return {
                "healthy": False,
                "error": "Client not initialized"
            }
        try:
            info = self.client.get_collection(self.collection_name)
            return {
                "healthy": True,
                "collection": self.collection_name,
                "vector_dimension": self.vector_dim,
                "points_count": getattr(info, "points_count", 0),
                "indexed_vectors_count": getattr(info, "indexed_vectors_count", 0),
                "status": getattr(info, "status", "unknown"),
                "storage_mode": "remote_server" if QDRANT_URL else "local_disk",
                "storage_path": QDRANT_STORAGE_PATH if not QDRANT_URL else None
            }
        except Exception as e:
            return {
                "healthy": False,
                "error": str(e)
            }


# Singleton accessor
qdrant_service = QdrantService()
