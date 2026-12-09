"""Unit tests for deployment-safe event extraction and cross-platform OCR setup."""

import importlib
import os
import unittest
from unittest.mock import MagicMock, patch

import src.services.docx_processor as docx_processor
import src.services.extractor as extractor


class TestExtractionDeployment(unittest.TestCase):
    def test_extract_event_uses_configured_ollama_base_url(self):
        """AI refinement must call OLLAMA_BASE_URL rather than hardcoded localhost."""
        mock_response = MagicMock()
        mock_response.json.return_value = {
            "message": {
                "content": (
                    '{"topic": "Concurrency Control in Operating Systems & Industry Applications",'
                    ' "speaker": "Mr. Saurav Kumar",'
                    ' "department": "Computer Science and Engineering",'
                    ' "date": "March 7, 2026",'
                    ' "time": "9:30 AM - 4:00 PM",'
                    ' "venue": "Sir. M. V. Auditorium",'
                    ' "abstract": "Overview of concurrency control."}'
                )
            }
        }
        mock_response.raise_for_status.return_value = None

        with patch.dict(
            os.environ,
            {
                "OLLAMA_BASE_URL": "http://host.docker.internal:11434/",
                "OLLAMA_MODEL": "qwen2.5:1.5b",
            },
        ):
            importlib.reload(extractor)
            with patch.object(extractor.requests, "post", return_value=mock_response) as mock_post:
                result = extractor.extract_event("Sample colloquium notice text")

        mock_post.assert_called_once()
        called_url = mock_post.call_args.args[0]
        self.assertEqual(called_url, "http://host.docker.internal:11434/api/chat")
        self.assertEqual(mock_post.call_args.kwargs["json"]["model"], "qwen2.5:1.5b")
        self.assertEqual(result["speaker"], "Mr. Saurav Kumar")
        self.assertEqual(result["date"], "March 7, 2026")

    def test_regex_fallback_extracts_full_speaker_date_and_dept(self):
        """When Ollama is unreachable, regex fallback must not truncate speaker/date or miss Dept. of."""
        sample_poster = (
            "Department of Computer Science and Engineering invites you to a talk on "
            "March 7, 2026 from 9:30 AM - 4:00 PM @ Sir. M. V. Auditorium. "
            "Speaker: Mr. Saurav Kumar."
        )
        with patch.object(extractor.requests, "post", side_effect=ConnectionError("connection refused")):
            res = extractor.extract_event(sample_poster)

        self.assertEqual(res["speaker"], "Mr. Saurav Kumar")
        self.assertEqual(res["date"], "March 7, 2026")
        self.assertEqual(res["department"], "Department of Computer Science and Engineering")

        sample_dept_abbr = (
            "Topic: Smart Farming: Role of AI in Modern Agriculture Date: 2026-02-19 "
            "Time: 03:00 PM to 04:00 PM Venue: Room No 413, Dept. of AI & DS, NMIT "
            "Speaker: Mrs. Rajeshwari Patil"
        )
        with patch.object(extractor.requests, "post", side_effect=ConnectionError("connection refused")):
            res2 = extractor.extract_event(sample_dept_abbr)

        self.assertEqual(res2["speaker"], "Mrs. Rajeshwari Patil")
        self.assertEqual(res2["date"], "2026-02-19")
        self.assertEqual(res2["department"], "AI & DS")

    def test_configure_tesseract_uses_linux_path_when_on_path(self):
        """Non-Windows deployments must use PATH tesseract rather than C:\\Program Files."""
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop("TESSERACT_CMD", None)
            with patch.object(docx_processor.shutil, "which", return_value="/usr/bin/tesseract"), \
                 patch.object(docx_processor.os, "name", "posix"):
                docx_processor.configure_tesseract()
                self.assertEqual(docx_processor.pytesseract.pytesseract.tesseract_cmd, "/usr/bin/tesseract")

    def test_configure_tesseract_respects_env_override(self):
        """TESSERACT_CMD environment variable overrides auto-detection."""
        with patch.dict(os.environ, {"TESSERACT_CMD": "/custom/bin/tesseract"}):
            docx_processor.configure_tesseract()
            self.assertEqual(docx_processor.pytesseract.pytesseract.tesseract_cmd, "/custom/bin/tesseract")
