import os
import re
import requests
import datetime
from dotenv import load_dotenv

load_dotenv()

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
OLLAMA_EMBED_MODEL = os.getenv("OLLAMA_EMBED_MODEL", "nomic-embed-text")

# Expected dimension for nomic-embed-text is 768. Can be configured via .env
try:
    EMBEDDING_DIMENSION = int(os.getenv("EMBEDDING_DIMENSION", "768"))
except ValueError:
    EMBEDDING_DIMENSION = 768


def normalize_string(text: str) -> str:
    """Normalize string by trimming, lowering, and collapsing spaces."""
    if not text:
        return ""
    s = str(text).strip()
    s = s.replace("’", "'").replace("“", '"').replace("”", '"')
    s = re.sub(r"\s+", " ", s)
    return s.strip()


import calendar

def parse_event_date(val) -> datetime.datetime:
    """Helper to parse event date string into datetime object."""
    if not val:
        return None
    s = str(val).strip()
    if not s:
        return None

    # YYYY-MM-DD
    m = re.search(r"\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b", s)
    if m:
        try:
            return datetime.datetime(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        except ValueError:
            pass

    # DD-MM-YYYY
    m = re.search(r"\b(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b", s)
    if m:
        try:
            return datetime.datetime(int(m.group(3)), int(m.group(2)), int(m.group(1)))
        except ValueError:
            pass

    # Month DD, YYYY or DD Month YYYY
    m = re.search(r"\b([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})\b", s)
    if not m:
        m = re.search(r"\b(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})\b", s)
        if m:
            # Swap groups to match (Month, DD, YYYY)
            m_month, m_day, m_year = m.group(2), m.group(1), m.group(3)
        else:
            m_month, m_day, m_year = None, None, None
    else:
        m_month, m_day, m_year = m.group(1), m.group(2), m.group(3)

    if m_month:
        month_dict = {month.lower(): i for i, month in enumerate(calendar.month_name) if month}
        month_abbr = {month.lower(): i for i, month in enumerate(calendar.month_abbr) if month}
        m_lower = m_month.lower()
        month_idx = month_dict.get(m_lower) or month_abbr.get(m_lower)
        if month_idx:
            try:
                return datetime.datetime(int(m_year), month_idx, int(m_day))
            except ValueError:
                pass

    return None

def build_event_search_text(event: dict) -> str:
    """Build canonical searchable string representation for an event."""
    raw_date = str(event.get('date', '')).strip()
    dt = parse_event_date(raw_date)
    date_display = raw_date
    if dt:
        month_name = calendar.month_name[dt.month]
        if month_name.lower() not in raw_date.lower():
            date_display = f"{raw_date} ({month_name} {dt.year})"

    parts = [
        f"Topic: {event.get('topic', '')}",
        f"Speaker: {event.get('speaker', '')}",
        f"Department: {event.get('department', '')}",
        f"Date: {date_display}",
        f"Time: {event.get('time', '')}",
        f"Venue: {event.get('venue', '')}",
        f"Abstract: {event.get('abstract', '')}"
    ]
    return normalize_string(" | ".join([p for p in parts if p]))


def generate_embedding(text: str) -> list:
    """
    Generate an embedding vector using Ollama.
    Supports both /api/embed (modern) and /api/embeddings (legacy).
    Validates vector non-emptiness and numeric structure.
    """
    if not text or not str(text).strip():
        print("[EmbeddingService] Warning: Empty text provided for embedding generation.")
        return None

    cleaned_text = str(text).strip()

    # 1. Try modern Ollama /api/embed endpoint
    try:
        response = requests.post(
            f"{OLLAMA_BASE_URL}/api/embed",
            json={
                "model": OLLAMA_EMBED_MODEL,
                "input": cleaned_text
            },
            timeout=120
        )
        if response.status_code == 200:
            data = response.json()
            embeddings = data.get("embeddings")
            if embeddings and isinstance(embeddings, list) and len(embeddings) > 0:
                vec = embeddings[0]
                if isinstance(vec, list) and len(vec) > 0:
                    return [float(x) for x in vec]
    except Exception as e:
        print(f"[EmbeddingService] /api/embed endpoint call failed: {e}")

    # 2. Fallback to /api/embeddings endpoint
    try:
        response = requests.post(
            f"{OLLAMA_BASE_URL}/api/embeddings",
            json={
                "model": OLLAMA_EMBED_MODEL,
                "prompt": cleaned_text
            },
            timeout=120
        )
        if response.status_code == 200:
            data = response.json()
            embedding = data.get("embedding")
            if embedding and isinstance(embedding, list) and len(embedding) > 0:
                return [float(x) for x in embedding]
    except Exception as e:
        print(f"[EmbeddingService] /api/embeddings endpoint call failed: {e}")

    print(f"[EmbeddingService] Error: Could not generate embedding for model '{OLLAMA_EMBED_MODEL}'. Ensure Ollama is running and model is pulled.")
    return None


def validate_embedding(embedding: list, expected_dim: int = None) -> bool:
    """Validate embedding structure and optionally check dimension."""
    if not embedding or not isinstance(embedding, list):
        return False
    if len(embedding) == 0:
        return False
    if expected_dim and len(embedding) != expected_dim:
        print(f"[EmbeddingService] Dimension mismatch: Got {len(embedding)}, expected {expected_dim}")
        return False
    return True


def ensure_event_embedding(db, event_doc: dict, force: bool = False) -> dict:
    """
    Ensures an event document in MongoDB has a valid search_text and embedding.
    Updates MongoDB if embedding is generated or updated.
    Returns updated event dict with embedding and search_text.
    """
    search_text = build_event_search_text(event_doc)
    existing_embedding = event_doc.get("embedding")
    existing_search_text = event_doc.get("search_text")

    # If embedding exists, search text hasn't changed, and force is False, keep existing
    if not force and existing_embedding and existing_search_text == search_text:
        if validate_embedding(existing_embedding):
            return event_doc

    print(f"[EmbeddingService] Generating embedding for Event ID {event_doc.get('id')} - Topic: {event_doc.get('topic')}")
    embedding = generate_embedding(search_text)

    if embedding and validate_embedding(embedding):
        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
        update_fields = {
            "search_text": search_text,
            "embedding": embedding,
            "embedding_model": OLLAMA_EMBED_MODEL,
            "updated_at": now_str
        }
        if "created_at" not in event_doc:
            update_fields["created_at"] = now_str

        event_doc.update(update_fields)

        # Update in MongoDB if ID exists
        if "id" in event_doc and event_doc["id"] is not None:
            db["colloquium_events"].update_one(
                {"id": event_doc["id"]},
                {"$set": update_fields}
            )
        return event_doc
    else:
        print(f"[EmbeddingService] Failed to generate embedding for event ID {event_doc.get('id')}")
        return event_doc
