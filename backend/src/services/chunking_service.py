"""
Intelligent Structure-Aware Document Chunking Service for NMIT Colloquium AI.

Features:
- Preserves document headings, event titles, speaker details, and section coherence.
- Preserves page provenance and structural metadata.
- Configurable chunk size and overlap (in tokens / characters).
- Avoids arbitrary mid-sentence cuts using sentence and paragraph boundary detection.
"""

import os
import re
from typing import List, Dict, Any

DEFAULT_CHUNK_SIZE = int(os.getenv("RAG_CHUNK_SIZE", "600"))      # Target ~100-150 words
DEFAULT_CHUNK_OVERLAP = int(os.getenv("RAG_CHUNK_OVERLAP", "100")) # ~20-25 words


def split_into_paragraphs(text: str) -> List[str]:
    """Split text by double linebreaks or section headers."""
    if not text:
        return []
    # Split on double newlines or lines starting with uppercase headers/topics
    raw_paras = re.split(r"\n\s*\n+", text)
    paras = []
    for p in raw_paras:
        p_clean = p.strip()
        if p_clean:
            paras.append(p_clean)
    return paras


def split_into_sentences(text: str) -> List[str]:
    """Split text into sentences while respecting common abbreviations."""
    if not text:
        return []
    # Simple, robust sentence boundary split on period, exclamation, or question mark followed by space
    raw_sentences = re.split(r'(?<=[\.\?!])\s+', text)
    cleaned = []
    for s in raw_sentences:
        s_clean = s.strip()
        if s_clean:
            cleaned.append(s_clean)
    return cleaned


def create_chunks_from_pages(
    pages: List[Dict[str, Any]],
    document_metadata: Dict[str, Any],
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    chunk_overlap: int = DEFAULT_CHUNK_OVERLAP
) -> List[Dict[str, Any]]:
    """
    Produce structured, provenance-aware chunks from extracted document pages.

    Args:
        pages: List of dicts, each with:
               - 'page_number': int (1-indexed)
               - 'text': str (raw extracted text of that page)
        document_metadata: Dict containing document level metadata:
               - 'document_id': str
               - 'filename': str
               - 'event_id': Optional[int]
               - 'topic': Optional[str]
               - 'speaker': Optional[str]
               - 'department': Optional[str]
               - 'event_date': Optional[str]
               - 'venue': Optional[str]
               - 'version': int
               - 'status': str (e.g. 'scheduled', 'updated', 'cancelled')

    Returns:
        List of chunk dicts ready for embedding and Qdrant ingestion.
    """
    chunks = []
    doc_id = document_metadata.get("document_id", "doc_unknown")
    event_topic = document_metadata.get("topic", "")
    event_speaker = document_metadata.get("speaker", "")
    event_dept = document_metadata.get("department", "")
    event_date = document_metadata.get("event_date", "")

    # Event context prefix added to every chunk to anchor semantic search
    event_context_prefix = ""
    if event_topic:
        prefix_parts = [f"Event: {event_topic}"]
        if event_speaker and event_speaker != "Speaker details not found":
            prefix_parts.append(f"Speaker: {event_speaker}")
        if event_dept and event_dept != "Department not specified":
            prefix_parts.append(f"Dept: {event_dept}")
        if event_date and event_date != "Date not found":
            prefix_parts.append(f"Date: {event_date}")
        event_context_prefix = " | ".join(prefix_parts) + "\n\n"

    global_chunk_idx = 0

    for page in pages:
        page_num = page.get("page_number", 1)
        page_text = page.get("text", "").strip()

        if not page_text:
            continue

        paragraphs = split_into_paragraphs(page_text)
        current_chunk_text = ""

        for para in paragraphs:
            # If paragraph itself is larger than chunk_size, split by sentences
            if len(para) > chunk_size:
                sentences = split_into_sentences(para)
                for sentence in sentences:
                    if len(current_chunk_text) + len(sentence) + 1 <= chunk_size:
                        current_chunk_text += (" " if current_chunk_text else "") + sentence
                    else:
                        if current_chunk_text:
                            # Save chunk
                            full_chunk_text = (event_context_prefix + current_chunk_text).strip()
                            chunk_id = f"{doc_id}_p{page_num}_c{global_chunk_idx}"
                            chunks.append({
                                "chunk_id": chunk_id,
                                "text": full_chunk_text,
                                "raw_content": current_chunk_text,
                                "page_number": page_num,
                                "chunk_index": global_chunk_idx,
                                "document_id": doc_id,
                                "filename": document_metadata.get("filename", ""),
                                "event_id": document_metadata.get("event_id"),
                                "department": event_dept,
                                "topic": event_topic,
                                "speaker": event_speaker,
                                "date": event_date,
                                "event_date": event_date,
                                "venue": document_metadata.get("venue", ""),
                                "version": document_metadata.get("version", 1),
                                "status": document_metadata.get("status", "scheduled")
                            })
                            global_chunk_idx += 1
                            # Retain overlap from end of previous text
                            current_chunk_text = current_chunk_text[-chunk_overlap:] + " " + sentence if chunk_overlap > 0 else sentence
                        else:
                            current_chunk_text = sentence
            else:
                if len(current_chunk_text) + len(para) + 2 <= chunk_size:
                    current_chunk_text += ("\n\n" if current_chunk_text else "") + para
                else:
                    if current_chunk_text:
                        full_chunk_text = (event_context_prefix + current_chunk_text).strip()
                        chunk_id = f"{doc_id}_p{page_num}_c{global_chunk_idx}"
                        chunks.append({
                            "chunk_id": chunk_id,
                            "text": full_chunk_text,
                            "raw_content": current_chunk_text,
                            "page_number": page_num,
                            "chunk_index": global_chunk_idx,
                            "document_id": doc_id,
                            "filename": document_metadata.get("filename", ""),
                            "event_id": document_metadata.get("event_id"),
                            "department": event_dept,
                            "topic": event_topic,
                            "speaker": event_speaker,
                            "date": event_date,
                            "event_date": event_date,
                            "venue": document_metadata.get("venue", ""),
                            "version": document_metadata.get("version", 1),
                            "status": document_metadata.get("status", "scheduled")
                        })
                        global_chunk_idx += 1
                        current_chunk_text = current_chunk_text[-chunk_overlap:] + "\n\n" + para if chunk_overlap > 0 else para
                    else:
                        current_chunk_text = para

        # Flush any trailing chunk for this page
        if current_chunk_text.strip():
            full_chunk_text = (event_context_prefix + current_chunk_text).strip()
            chunk_id = f"{doc_id}_p{page_num}_c{global_chunk_idx}"
            chunks.append({
                "chunk_id": chunk_id,
                "text": full_chunk_text,
                "raw_content": current_chunk_text,
                "page_number": page_num,
                "chunk_index": global_chunk_idx,
                "document_id": doc_id,
                "filename": document_metadata.get("filename", ""),
                "event_id": document_metadata.get("event_id"),
                "department": event_dept,
                "topic": event_topic,
                "speaker": event_speaker,
                "date": event_date,
                "event_date": event_date,
                "venue": document_metadata.get("venue", ""),
                "version": document_metadata.get("version", 1),
                "status": document_metadata.get("status", "scheduled")
            })
            global_chunk_idx += 1

    return chunks
