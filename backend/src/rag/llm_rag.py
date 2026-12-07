"""
RAG Module for NMIT Colloquium AI.
Integrates MongoDB Vector Search, Hybrid Retrieval, and Ollama LLM response generation.
"""
import os
from src.rag.rag_pipeline import stream_rag_response

def llm_response_stream(question: str, history: list = None):
    """
    Streaming generator for FastAPI /ask/ endpoint.
    Yields chunks of the grounded AI answer.
    """
    yield from stream_rag_response(question, history or [])

def llm_response(question: str, history: list = None) -> str:
    """
    Synchronous response helper for non-streaming callers.
    """
    return "".join(llm_response_stream(question, history or []))