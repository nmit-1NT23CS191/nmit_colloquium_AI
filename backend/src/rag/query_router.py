"""
Lightweight Deterministic Query Router for NMIT Colloquium AI.

Classifies incoming questions into execution paths:
1. GREETING -> Instant conversational / capability response
2. STRUCTURED_EXACT_LOOKUP -> Direct MongoDB lookup (no LLM required)
3. STRUCTURED_ANALYTICS -> Direct MongoDB analytics (departments, speakers, venues, status summary)
4. STRUCTURED_DOCUMENTS -> Direct MongoDB uploaded files / circulars lookup
5. STRUCTURED_COUNT -> Direct MongoDB filtered aggregation (no LLM required)
6. STRUCTURED_DATE_OR_FILTER -> Direct MongoDB temporal / speaker / department filter
7. OUT_OF_DOMAIN -> Immediate grounded refusal
8. FOLLOW_UP -> Contextualize with history, then execute Hybrid RAG
9. SEMANTIC_DOCUMENT_RAG -> Full Qdrant Hybrid Retrieval + Ollama Generation

Uses the configured CAMPUS_TIMEZONE (default: Asia/Kolkata) to resolve relative dates.
"""

import os
import re
import datetime
from collections import Counter
from typing import Dict, Any, Optional, Tuple, List
from urllib.parse import quote
from zoneinfo import ZoneInfo
from dotenv import load_dotenv

from src.core.database import db
from src.services.embedding_service import normalize_string
from src.rag.date_utils import DEPARTMENT_MAP, parse_date_value

load_dotenv()

CAMPUS_TIMEZONE = os.getenv("CAMPUS_TIMEZONE", "Asia/Kolkata")
BASE_URL = os.getenv("API_BASE_URL", "http://localhost:8000")

GREETINGS_MAP = {
    "hi": "Hello! 👋 How can I assist you with NMIT colloquium events today?",
    "hello": "Hello! 👋 How can I assist you with NMIT colloquium events today?",
    "hey": "Hey there! 👋 How can I assist you today?",
    "good morning": "Good morning! 👋 How can I help you with NMIT colloquium events?",
    "good afternoon": "Good afternoon! 👋 How can I help you with NMIT colloquium events?",
    "good evening": "Good evening! 👋 How can I help you with NMIT colloquium events?",
    "thanks": "You're very welcome! 😊 Let me know if you need anything else.",
    "thank you": "You're very welcome! 😊 Let me know if you need anything else.",
    "who are you": "I am the NMIT Colloquium AI Assistant. I can help you find information about colloquium talks, speakers, dates, venues, and departments at NMIT.",
    "what is your name": "I am the NMIT Colloquium AI Assistant."
}

DOMAIN_KEYWORDS = {
    "event", "events", "colloquium", "colloquiums", "talk", "talks",
    "session", "sessions", "speaker", "speakers", "schedule", "department", "departments",
    "presentation", "presenter", "topic", "topics", "venue", "venues", "nmit",
    "workshop", "seminar", "abstract", "auditorium", "lecture",
    "cse", "ece", "eee", "mech", "civil", "ise", "aiml", "aids", "ds",
    "upcoming", "past", "current", "ongoing", "live", "today", "tomorrow", "yesterday", "month", "week",
    "register", "registration", "conflict", "conflicts",
    "file", "files", "pdf", "pdfs", "docx", "document", "documents",
    "circular", "circulars", "notice", "notices", "upload", "uploaded", "uploads",
    "analytics", "stats", "statistics", "overview", "summary", "summarize",
    "count", "total", "most", "highest", "lowest", "least", "maximum", "minimum",
    "latest", "recent", "newest", "oldest", "status", "postponed", "cancelled",
    "canceled", "completed", "scheduled", "list", "show", "compare", "details"
}

DYNAMIC_STOPWORDS = {
    "the", "and", "for", "with", "from", "that", "this", "into", "about", "what",
    "when", "where", "which", "who", "how", "are", "was", "were", "has", "have",
    "had", "been", "being", "will", "would", "can", "could", "should", "may",
    "might", "not", "all", "any", "some", "there", "their", "they", "them",
    "its", "our", "your", "you", "prof", "mrs", "nitte", "meenakshi",
    "institute", "technology", "bangalore", "bengaluru", "department", "dept",
    "room", "india", "karnataka", "autonomous", "institution", "approved"
}

MONTH_NAME_TO_INT = {
    "january": 1, "jan": 1,
    "february": 2, "feb": 2,
    "march": 3, "mar": 3,
    "april": 4, "apr": 4,
    "may": 5,
    "june": 6, "jun": 6,
    "july": 7, "jul": 7,
    "august": 8, "aug": 8,
    "september": 9, "sep": 9, "sept": 9,
    "october": 10, "oct": 10,
    "november": 11, "nov": 11,
    "december": 12, "dec": 12,
}


def get_campus_now() -> datetime.datetime:
    """Return current datetime in the configured campus timezone."""
    try:
        return datetime.datetime.now(ZoneInfo(CAMPUS_TIMEZONE))
    except Exception:
        return datetime.datetime.now()


def is_simple_greeting(question: str) -> Optional[str]:
    """Return greeting response if query is a greeting, else None."""
    route_type, _, reply = route_query(question)
    return reply if route_type == "GREETING" else None


def handle_structured_count_query(db_instance, question: str) -> Optional[str]:
    """Handle count query directly using MongoDB."""
    route_type, _, reply = route_query(question)
    return reply if route_type == "STRUCTURED_COUNT" else None


def extract_department_from_query(query: str) -> Optional[str]:
    """Extract department keyword or name from query string (longest key first)."""
    q_low = query.lower()
    for dept_key in sorted(DEPARTMENT_MAP.keys(), key=len, reverse=True):
        if re.search(r"\b" + re.escape(dept_key) + r"\b", q_low):
            return dept_key
    return None


def event_matches_dept(event: dict, dept_key: Optional[str]) -> bool:
    """Check if an event dictionary belongs to the specified department."""
    if not dept_key:
        return True
    ev_dept = normalize_string(event.get("department") or "").lower()
    full_name = DEPARTMENT_MAP.get(dept_key, dept_key).lower()
    if dept_key in ev_dept or full_name in ev_dept:
        return True
    if dept_key in ("ai & ds", "ai and ds", "aids", "artificial intelligence and data science"):
        return ("ai" in ev_dept and ("ds" in ev_dept or "data science" in ev_dept))
    return False


def match_notice_filename(doc: dict) -> Optional[str]:
    """Match document filename for notice preview."""
    if doc.get("filename"):
        return doc.get("filename")
    event_id = doc.get("event_id") or doc.get("id")
    if event_id is not None:
        try:
            linked_doc = db["documents"].find_one(
                {"event_id": event_id, "is_current": True},
                {"filename": 1, "_id": 0}
            ) or db["documents"].find_one({"event_id": event_id}, {"filename": 1, "_id": 0})
            if linked_doc and linked_doc.get("filename"):
                return linked_doc["filename"]
        except Exception:
            pass
    topic_low = (doc.get("topic") or "").lower()
    if "complexity" in topic_low or "p, np" in topic_low:
        return "April_2026_Colloquium_CSE.pdf"
    if "farming" in topic_low or "agriculture" in topic_low:
        return "Sample_Colloquium.pdf"
    if "academic workflows" in topic_low:
        return "Colloquium Circular Format_Dr. Likhitha R.pdf"
    return None


def format_event_card(doc: dict, today_date: datetime.date) -> str:
    """Format single event into clean markdown card with status badge and preview link."""
    date_str = doc.get("date", "N/A")
    dt = parse_date_value(date_str)

    raw_status = (doc.get("status") or "").lower()
    if raw_status in ("completed", "finished", "concluded"):
        status_label = "Completed"
        status_icon = "⚪"
    elif dt and dt.date() < today_date:
        status_label = "Completed"
        status_icon = "⚪"
    elif raw_status in ("cancelled", "canceled"):
        status_label = "Cancelled"
        status_icon = "🔴"
    elif raw_status == "postponed":
        status_label = "Postponed"
        status_icon = "🟡"
    else:
        status_label = "Scheduled (Upcoming)"
        status_icon = "🟢"

    card = (
        f"{status_icon} **{doc.get('topic', 'Colloquium Event')}**\n"
        f"• **Speaker:** {doc.get('speaker', 'N/A')}\n"
        f"• **Department:** {doc.get('department', 'N/A')}\n"
        f"• **Date:** {date_str}\n"
        f"• **Time:** {doc.get('time', 'N/A')}\n"
        f"• **Venue:** {doc.get('venue', 'N/A')}\n"
        f"• **Status:** `{status_label}`"
    )

    abstract = (doc.get("abstract") or "").strip()
    if abstract and abstract != "Abstract not found" and len(abstract) > 5:
        if len(abstract) > 160:
            abstract = abstract[:157] + "..."
        card += f"\n• **Abstract:** *{abstract}*"

    filename = match_notice_filename(doc)
    if filename:
        card += f"\n• 📄 [**View Notice Document**]({BASE_URL}/files/preview/{quote(filename)})"

    return card


def format_event_list_response(events: list, header_title: str, today_date: datetime.date, prefix_msg: str = "") -> str:
    """Format multiple events into an organized list."""
    if not events:
        return f"There are no colloquium events found for **{header_title}** in official NMIT records."

    lines = []
    if prefix_msg:
        lines.append(prefix_msg)
        lines.append("")
    lines.append(f"### 📅 {header_title}\n")
    for idx, e in enumerate(events):
        lines.append(format_event_card(e, today_date))
        if idx < len(events) - 1:
            lines.append("\n---\n")
    return "\n".join(lines).strip()


def _deduplicate_events(all_events: List[dict]) -> List[dict]:
    """Deduplicate events with identical topic and date (keep newest id)."""
    unique_events_map = {}
    for ev in all_events:
        key = (normalize_string(ev.get("topic", "")).lower(), str(ev.get("date", "")).strip())
        if key not in unique_events_map or (ev.get("id", 0) > unique_events_map[key].get("id", 0)):
            unique_events_map[key] = ev
    return list(unique_events_map.values())


def _get_effective_status(ev: dict, today_date: datetime.date) -> str:
    """Return normalized status label: scheduled, completed, postponed, or cancelled."""
    raw = (ev.get("status") or "").strip().lower()
    if raw in ("cancelled", "canceled"):
        return "cancelled"
    if raw == "postponed":
        return "postponed"
    if raw in ("completed", "finished", "concluded"):
        return "completed"
    dt = parse_date_value(ev.get("date"))
    if dt and dt.date() < today_date:
        return "completed"
    return "scheduled"


def _match_greeting(q_lower: str, q_no_punct: str, is_admin: bool, is_super_admin: bool) -> Optional[str]:
    """Match standalone greetings, thanks, farewells, and capability queries."""
    role_title = "Super-Admin" if is_super_admin else ("Admin" if is_admin else "")
    admin_capabilities = (
        "\n\nYou can ask me things like:\n"
        "• *\"Which department has the most events?\"*\n"
        "• *\"Give me a summary of all uploaded events\"*\n"
        "• *\"List all uploaded files\"*\n"
        "• *\"Who are all the speakers?\"*\n"
        "• *\"What events are scheduled this month?\"*\n"
        "• Or any detail inside an uploaded circular (abstracts, venues, topics)"
    )

    if q_no_punct in GREETINGS_MAP:
        base = GREETINGS_MAP[q_no_punct]
        if is_admin and q_no_punct in ("hi", "hello", "hey", "good morning", "good afternoon", "good evening"):
            return f"Hello {role_title}! 👋 How can I assist you with NMIT colloquium events and analytics today?"
        if is_admin and q_no_punct in ("who are you", "what is your name"):
            return base + admin_capabilities
        return base

    if re.fullmatch(r"(h+i+|he+y+|he+l+o+|hlo+|hola|namaste|yo+|greetings|sup)(\s+(there|all|everyone|team|sir|madam|admin|super\s*admin|assistant|bot|ai))?", q_no_punct):
        if is_admin:
            return f"Hello {role_title}! 👋 How can I help you with uploaded events, department analytics, or circulars today?"
        return "Hello! 👋 How can I assist you with NMIT colloquium events today?"

    if re.fullmatch(r"(good\s+(morning|afternoon|evening|night))(\s+(there|admin|super\s*admin|assistant|bot|ai|sir|madam))?", q_no_punct):
        tod = re.search(r"(morning|afternoon|evening|night)", q_no_punct).group(1)
        if is_admin:
            return f"Good {tod}, {role_title}! 👋 Ready to help with event analytics, uploaded files, or colloquium details."
        return f"Good {tod}! 👋 How can I help you with NMIT colloquium events?"

    if re.fullmatch(r"(how are you( doing)?|how r u|how are u|what'?s up|whats up|how'?s it going)", q_no_punct):
        if is_admin:
            return f"I'm doing great and ready to help, {role_title}! 😊 Ask me anything about uploaded events, department stats, speakers, or circulars."
        return "I'm doing great, thanks for asking! 😊 How can I help you with NMIT colloquium events today?"

    if re.fullmatch(r"(thank(s| you)(\s+(so much|a lot|very much|admin|assistant|bot))?|thx|ty)", q_no_punct):
        return "You're very welcome! 😊 Let me know if you need anything else."

    if re.fullmatch(r"(bye|goodbye|see you( later)?|take care|gn|good night)", q_no_punct):
        return "Goodbye! 👋 Reach out anytime if you need help with colloquium events."

    if re.fullmatch(r"(help|what can you do|how can you help( me)?|your capabilities|what do you do)", q_no_punct):
        if is_admin:
            return f"I am the NMIT Colloquium {role_title} Assistant.{admin_capabilities}"
        return (
            "I am the NMIT Colloquium AI Assistant. You can ask me about upcoming talks, "
            "speakers, venues, department schedules, or topics from uploaded colloquium notices."
        )

    return None


def _strip_leading_greeting(q_clean: str) -> str:
    """Strip conversational greeting prefixes like 'Hi, which...' when followed by an actual question."""
    stripped = re.sub(
        r"^(?:h+i+|he+y+|he+l+o+|hlo+|good\s+(?:morning|afternoon|evening)|namaste)(?:\s+(?:there|admin|super\s*admin|assistant|bot|ai))?[,!.\s]+",
        "",
        q_clean,
        flags=re.IGNORECASE
    ).strip()
    return stripped if len(stripped) >= 3 else q_clean


def _build_dynamic_domain_tokens(events_pool: List[dict], docs_list: List[dict]) -> set:
    """Collect meaningful tokens from stored events and uploaded documents for domain detection."""
    tokens = set()
    for ev in events_pool:
        for field in ("topic", "speaker", "department", "venue", "abstract"):
            val = normalize_string(ev.get(field) or "").lower()
            for tok in re.findall(r"[a-z0-9]{3,}", val):
                if tok not in DYNAMIC_STOPWORDS:
                    tokens.add(tok)
    for d in docs_list:
        fname = normalize_string(d.get("filename") or "").lower()
        for tok in re.findall(r"[a-z0-9]{3,}", fname):
            if tok not in DYNAMIC_STOPWORDS:
                tokens.add(tok)
    return tokens


def _filter_events_by_timeframe(events_pool: List[dict], q_lower: str, today_date: datetime.date, dept_key: Optional[str]) -> Optional[Tuple[str, str, List[dict], bool]]:
    """
    If query specifies a timeframe or status filter, return (timeframe_key, title_label, matching_events, reverse_sort).
    Returns None if no timeframe/status keyword matched.
    """
    cur_year = today_date.year
    cur_month = today_date.month
    cur_month_name = today_date.strftime("%B %Y")

    if re.search(r"\b(this month|current month|during this month|in this month|this month's)\b", q_lower) or \
       re.search(r"\b(is there any|are there any|any|what)\s+(events?|colloquiums?|talks?|sessions?|speakers?)\s+(this month)\b", q_lower) or \
       re.search(r"\b(who is speaking|who's speaking)\s+(this month)\b", q_lower):
        matching = [
            e for e in events_pool
            if (dt := parse_date_value(e.get("date"))) and dt.year == cur_year and dt.month == cur_month and event_matches_dept(e, dept_key)
        ]
        return ("this_month", cur_month_name, matching, False)

    if re.search(r"\b(next month|coming month|following month)\b", q_lower):
        next_m = cur_month + 1 if cur_month < 12 else 1
        next_y = cur_year if cur_month < 12 else cur_year + 1
        next_name = datetime.date(next_y, next_m, 1).strftime("%B %Y")
        matching = [
            e for e in events_pool
            if (dt := parse_date_value(e.get("date"))) and dt.year == next_y and dt.month == next_m and event_matches_dept(e, dept_key)
        ]
        return ("next_month", next_name, matching, False)

    if re.search(r"\b(last month|previous month|past month)\b", q_lower):
        prev_m = cur_month - 1 if cur_month > 1 else 12
        prev_y = cur_year if cur_month > 1 else cur_year - 1
        prev_name = datetime.date(prev_y, prev_m, 1).strftime("%B %Y")
        matching = [
            e for e in events_pool
            if (dt := parse_date_value(e.get("date"))) and dt.year == prev_y and dt.month == prev_m and event_matches_dept(e, dept_key)
        ]
        return ("last_month", prev_name, matching, True)

    named_month_match = re.search(r"\b(january|february|march|april|may|june|july|august|september|october|november|december)\b", q_lower)
    if named_month_match:
        m_name = named_month_match.group(1)
        target_m = MONTH_NAME_TO_INT[m_name]
        year_match = re.search(r"\b(202[0-9])\b", q_lower)
        target_y = int(year_match.group(1)) if year_match else cur_year
        target_display = f"{m_name.capitalize()} {target_y}"
        matching = [
            e for e in events_pool
            if (dt := parse_date_value(e.get("date"))) and dt.month == target_m and dt.year == target_y and event_matches_dept(e, dept_key)
        ]
        return ("named_month", target_display, matching, False)

    if re.search(r"\b(this week|current week)\b", q_lower):
        start_w = today_date - datetime.timedelta(days=today_date.weekday())
        end_w = start_w + datetime.timedelta(days=6)
        week_str = f"{start_w.strftime('%b %d')} - {end_w.strftime('%b %d, %Y')}"
        matching = [
            e for e in events_pool
            if (dt := parse_date_value(e.get("date"))) and start_w <= dt.date() <= end_w and event_matches_dept(e, dept_key)
        ]
        return ("this_week", f"This Week ({week_str})", matching, False)

    if re.search(r"\b(next week|coming week)\b", q_lower):
        start_w = today_date - datetime.timedelta(days=today_date.weekday())
        start_n = start_w + datetime.timedelta(days=7)
        end_n = start_n + datetime.timedelta(days=6)
        next_week_str = f"{start_n.strftime('%b %d')} - {end_n.strftime('%b %d, %Y')}"
        matching = [
            e for e in events_pool
            if (dt := parse_date_value(e.get("date"))) and start_n <= dt.date() <= end_n and event_matches_dept(e, dept_key)
        ]
        return ("next_week", f"Next Week ({next_week_str})", matching, False)

    if re.search(r"\b(tomorrow|tomorrow's)\b", q_lower):
        target_d = today_date + datetime.timedelta(days=1)
        matching = [
            e for e in events_pool
            if (dt := parse_date_value(e.get("date"))) and dt.date() == target_d and event_matches_dept(e, dept_key)
        ]
        return ("tomorrow", target_d.strftime("%B %d, %Y"), matching, False)

    if re.search(r"\b(today|today's)\b", q_lower):
        matching = [
            e for e in events_pool
            if (dt := parse_date_value(e.get("date"))) and dt.date() == today_date and event_matches_dept(e, dept_key)
        ]
        return ("today", today_date.strftime("%B %d, %Y"), matching, False)

    if re.search(r"\b(current events?|ongoing events?|happening now|live events?|currently happening)\b", q_lower):
        matching = [
            e for e in events_pool
            if (dt := parse_date_value(e.get("date"))) and dt.date() == today_date and event_matches_dept(e, dept_key)
        ]
        return ("current", "Current / Live Colloquium Events", matching, False)

    if re.search(r"\b(upcoming|future|next event|next colloquium|coming up|what('s| is) next)\b", q_lower):
        matching = [
            e for e in events_pool
            if event_matches_dept(e, dept_key) and _get_effective_status(e, today_date) == "scheduled"
        ]
        return ("upcoming", "Upcoming Colloquium Events", matching, False)

    if re.search(r"\b(past events?|previous events?|completed events?|events? that happened|prior events?|concluded events?|completed|past)\b", q_lower):
        matching = [
            e for e in events_pool
            if event_matches_dept(e, dept_key) and _get_effective_status(e, today_date) == "completed"
        ]
        return ("past", "Past / Completed Colloquium Events", matching, True)

    if re.search(r"\b(postponed)\b", q_lower):
        matching = [
            e for e in events_pool
            if event_matches_dept(e, dept_key) and _get_effective_status(e, today_date) == "postponed"
        ]
        return ("postponed", "Postponed Colloquium Events", matching, False)

    if re.search(r"\b(cancelled|canceled)\b", q_lower):
        matching = [
            e for e in events_pool
            if event_matches_dept(e, dept_key) and _get_effective_status(e, today_date) == "cancelled"
        ]
        return ("cancelled", "Cancelled Colloquium Events", matching, False)

    return None


def route_query(question: str, history: Optional[list] = None) -> Tuple[str, Optional[Dict[str, Any]], Optional[str]]:
    """
    Route the query to the optimal execution strategy.

    Returns:
        (route_type, metadata_dict, direct_response)
        If direct_response is not None, the caller can return it immediately without LLM.
    """
    raw_q = normalize_string(question).strip()
    is_super_admin = bool(re.match(r"^\[super-admin context\]\s*", raw_q, flags=re.IGNORECASE))
    is_admin = is_super_admin or bool(re.match(r"^\[admin context\]\s*", raw_q, flags=re.IGNORECASE))

    q_clean = re.sub(r"^\[(?:super-)?admin context\]\s*", "", raw_q, flags=re.IGNORECASE).strip()
    q_lower = q_clean.lower()
    q_no_punct = re.sub(r"[!?.,]+$", "", q_lower).strip()

    # 1. Standalone Greeting & Capability Check
    greeting_reply = _match_greeting(q_lower, q_no_punct, is_admin, is_super_admin)
    if greeting_reply:
        return ("GREETING", {"is_admin": is_admin}, greeting_reply)

    # Strip leading greeting prefix if combined with a real query (e.g. "Hi, how many events?")
    q_clean = _strip_leading_greeting(q_clean)
    q_lower = q_clean.lower()

    # 2. Exact Event ID or Event Code Lookup (e.g. "event #20", "event 20", "COL-2026-15")
    id_match = re.search(r"\b(?:event\s*(?:id|#)?\s*(\d+)|col-(\d{4})-(\d+))\b", q_lower)
    if id_match:
        event_num = int(id_match.group(1) or id_match.group(3))
        doc = db["colloquium_events"].find_one({"id": event_num}, {"_id": 0, "embedding": 0})
        if doc:
            campus_now = get_campus_now()
            reply = f"### 📌 NMIT Colloquium Event #{event_num}\n\n" + format_event_card(doc, campus_now.date())
            return ("STRUCTURED_EXACT_LOOKUP", {"event_id": event_num}, reply)
        return ("STRUCTURED_EXACT_LOOKUP", {"event_id": event_num}, f"No colloquium event with ID **#{event_num}** was found in the database.")

    # Load structured pools from MongoDB
    campus_now = get_campus_now()
    today_date = campus_now.date()
    all_events = list(db["colloquium_events"].find({}, {"_id": 0, "embedding": 0}))
    events_pool = _deduplicate_events(all_events)
    docs_list = list(db["documents"].find({}, {"_id": 0}).sort("uploaded_at", -1))

    dept_key = extract_department_from_query(q_lower)
    full_dept_name = DEPARTMENT_MAP.get(dept_key, dept_key.upper()) if dept_key else None

    # 3. Department Analytics (e.g. "Which department has the most events?", "department breakdown")
    is_dept_analytics = bool(
        re.search(r"\b(which|what)\s+departments?\b.*\b(most|highest|maximum|max|top|fewest|lowest|minimum|min|least)\b", q_lower) or
        re.search(r"\b(most|highest|maximum|top|fewest|lowest|least)\b.*\bdepartments?\b", q_lower) or
        re.search(r"\bdepartment[- ]?(wise|breakdown|distribution|ranking|stats|statistics|summary|counts?)\b", q_lower) or
        re.search(r"\b(events?|colloquiums?)\s+(by|per)\s+department\b", q_lower) or
        re.search(r"\b(list|show|how many)\s+(all\s+)?departments?\b", q_lower)
    )
    if is_dept_analytics:
        if not events_pool:
            return ("STRUCTURED_ANALYTICS", {"type": "department"}, "There are currently no colloquium events recorded in the database.")
        dept_counts = Counter((e.get("department") or "Unspecified").strip() for e in events_pool)
        ranked = dept_counts.most_common()
        total_unique = len(events_pool)
        top_count = ranked[0][1]
        top_depts = [d for d, c in ranked if c == top_count]
        min_count = ranked[-1][1]
        low_depts = [d for d, c in ranked if c == min_count]

        if re.search(r"\b(fewest|lowest|minimum|min|least)\b", q_lower):
            lead = f"The department with the **fewest events** is **{', '.join(low_depts)}** with **{min_count} event(s)**."
        elif re.search(r"\b(how many)\s+(unique\s+|distinct\s+)?departments?\b", q_lower):
            lead = f"There are currently **{len(ranked)} distinct department(s)** with recorded colloquium events."
        elif len(top_depts) == 1:
            lead = f"**{top_depts[0]}** has the most colloquium events with **{top_count} event(s)** (out of {total_unique} unique events)."
        else:
            lead = f"**{', '.join(top_depts)}** tie for the most colloquium events with **{top_count} event(s)** each (out of {total_unique} unique events)."

        lines = [
            "### 📊 Department-Wise Event Breakdown",
            "",
            lead,
            "",
            "---",
            ""
        ]
        for idx, (d_name, cnt) in enumerate(ranked, 1):
            pct = (cnt / total_unique) * 100
            lines.append(f"**{idx}. {d_name}**")
            lines.append(f"• **Events:** {cnt} ({pct:.0f}%)")
            if idx < len(ranked):
                lines.append("")
        return ("STRUCTURED_ANALYTICS", {"type": "department", "total": total_unique}, "\n".join(lines))

    # 4. Uploaded Documents / Files / Circulars Queries
    is_doc_query = bool(
        re.search(r"\b(how many|count of|total|list|show|which|what)\b.*\b(files?|pdfs?|docx|documents?|circulars?|notices?|uploads?)\b", q_lower) or
        re.search(r"\b(uploaded|ingested)\s+(files?|pdfs?|docx|documents?|circulars?|notices?)\b", q_lower) or
        re.search(r"\b(files?|documents?)\s+(uploaded|list|count)\b", q_lower)
    )
    if is_doc_query:
        active_docs = [d for d in docs_list if d.get("is_current", True)]
        if not active_docs and not docs_list:
            return ("STRUCTURED_DOCUMENTS", {"count": 0}, "No uploaded documents are currently recorded in the MongoDB `documents` collection.")

        target_docs = active_docs or docs_list
        lines = [f"### 📂 Uploaded Colloquium Documents ({len(target_docs)})", ""]
        if re.search(r"\b(how many|count|total)\b", q_lower):
            lines.append(f"There are currently **{len(target_docs)} uploaded document(s)** indexed in Qdrant & MongoDB.")
            lines.append("")
            lines.append("---")
            lines.append("")

        ev_by_id = {str(e.get("id")): e for e in all_events if e.get("id") is not None}
        shown_docs = target_docs[:15]
        for idx, d in enumerate(shown_docs, 1):
            fname = d.get("filename", "Unknown file")
            eid = d.get("event_id")
            ev = ev_by_id.get(str(eid)) if eid is not None else None
            chunks = d.get("chunk_count", 0)
            ver = d.get("version", 1)

            lines.append(f"**{idx}. {fname}**")
            if ev:
                lines.append(f"• **Linked Event:** #{eid} — {ev.get('topic', 'Untitled')}")
                lines.append(f"• **Department:** {ev.get('department', 'N/A')} · **Date:** {ev.get('date', 'N/A')}")
            elif eid is not None:
                lines.append(f"• **Linked Event:** #{eid} *(Event record removed or unlinked)*")
            else:
                lines.append("• **Linked Event:** *Unlinked*")
            lines.append(f"• **Version:** `v{ver}` · **Indexed Chunks:** `{chunks}`")
            lines.append(f"• 📄 [**Preview Document**]({BASE_URL}/files/preview/{quote(fname)})")
            if idx < len(shown_docs):
                lines.append("\n---\n")

        return ("STRUCTURED_DOCUMENTS", {"count": len(target_docs)}, "\n".join(lines))

    # 5. Speaker Analytics & Speaker-Specific Lookup
    is_speaker_analytics = bool(
        re.search(r"\b(how many|list|show|who are|all)\b.*\b(speakers?|presenters?)\b", q_lower) or
        re.search(r"\b(which|what)\s+(speaker|presenter)\b.*\b(most|highest|top)\b", q_lower)
    )
    if is_speaker_analytics:
        speaker_events: Dict[str, List[dict]] = {}
        for e in events_pool:
            sp = (e.get("speaker") or "").strip()
            if sp and sp.lower() != "speaker details not found":
                speaker_events.setdefault(sp, []).append(e)
        if not speaker_events:
            return ("STRUCTURED_ANALYTICS", {"type": "speaker"}, "No speaker records were found in the database.")
        ranked_sp = sorted(speaker_events.items(), key=lambda kv: len(kv[1]), reverse=True)
        lines = [f"### 🎤 Colloquium Speakers ({len(ranked_sp)} distinct)", ""]
        for idx, (sp, evs) in enumerate(ranked_sp, 1):
            lines.append(f"**{idx}. {sp}**")
            lines.append(f"• **Talks:** {len(evs)}")
            for ev in evs:
                lines.append(f"• **Topic:** {ev.get('topic', 'Untitled')} (*{ev.get('date', 'N/A')}*)")
            if idx < len(ranked_sp):
                lines.append("\n---\n")
        return ("STRUCTURED_ANALYTICS", {"type": "speaker", "count": len(ranked_sp)}, "\n".join(lines))

    # 6. Venue Analytics & Listings
    is_venue_analytics = bool(
        re.search(r"\b(how many|list|show|which|what)\b.*\b(venues?|auditoriums?|rooms?|locations?)\b", q_lower) and
        not re.search(r"\b(what is the venue of|where is)\b", q_lower)
    )
    if is_venue_analytics:
        venue_counts = Counter((e.get("venue") or "Unspecified").strip() for e in events_pool)
        ranked_v = venue_counts.most_common()
        lines = [f"### 📍 Colloquium Venues ({len(ranked_v)} distinct)", ""]
        for idx, (v_name, cnt) in enumerate(ranked_v, 1):
            lines.append(f"**{idx}. {v_name}**")
            lines.append(f"• **Events Hosted:** {cnt}")
            if idx < len(ranked_v):
                lines.append("")
        return ("STRUCTURED_ANALYTICS", {"type": "venue", "count": len(ranked_v)}, "\n".join(lines))

    # 7. Overall Admin Analytics Summary / Overview
    is_overview_query = bool(
        re.search(r"\b(analytics|dashboard|overall|full|complete)\s*(summary|overview|report|stats|statistics|status)\b", q_lower) or
        re.search(r"\b(summary|overview|stats|statistics|breakdown)\s+of\s+(all\s+)?(the\s+)?(uploaded\s+|colloquium\s+)?events?\b", q_lower) or
        re.search(r"\bsummarize\s+(all\s+)?(the\s+)?(uploaded\s+|colloquium\s+)?events?\b", q_lower) or
        re.search(r"\bstatus\s*(breakdown|summary|counts?)\b", q_lower)
    )
    if is_overview_query:
        status_counts = Counter(_get_effective_status(e, today_date) for e in events_pool)
        dept_counts = Counter((e.get("department") or "Unspecified").strip() for e in events_pool)
        speakers = {(e.get("speaker") or "").strip() for e in events_pool if e.get("speaker")}
        top_dept = dept_counts.most_common(1)[0] if dept_counts else ("N/A", 0)
        active_docs = [d for d in docs_list if d.get("is_current", True)]

        lines = [
            "### 📈 NMIT Colloquium Analytics Summary",
            "",
            f"• **Total Unique Events:** {len(events_pool)} (DB records: {len(all_events)})",
            f"• **Uploaded Active Documents:** {len(active_docs)}",
            f"• **Distinct Speakers:** {len(speakers)}",
            f"• **Top Department:** {top_dept[0]} ({top_dept[1]} event(s))",
            f"• **Status:** `{status_counts.get('scheduled', 0)} Scheduled` · `{status_counts.get('completed', 0)} Completed` · `{status_counts.get('postponed', 0)} Postponed` · `{status_counts.get('cancelled', 0)} Cancelled`",
            "",
            "---",
            "",
            "### 📅 Recorded Events",
            ""
        ]
        sorted_evs = sorted(events_pool, key=lambda x: x.get("id", 0), reverse=True)
        for idx, e in enumerate(sorted_evs, 1):
            lines.append(f"**{idx}. #{e.get('id')} {e.get('topic')}**")
            lines.append(f"• **Speaker:** {e.get('speaker', 'N/A')} · **Date:** {e.get('date', 'N/A')}")
            lines.append(f"• **Department:** {e.get('department', 'N/A')}")
            if idx < len(sorted_evs):
                lines.append("")
        return ("STRUCTURED_ANALYTICS", {"type": "overview", "count": len(events_pool)}, "\n".join(lines))

    # 8. Latest / Most Recent / Oldest Event
    if re.search(r"\b(latest|newest|most recent|last uploaded|recently added|recently uploaded)\s+(event|colloquium|talk|session)\b", q_lower) or \
       re.search(r"\b(which|what)\s+is\s+the\s+(latest|newest|most recent|last)\s+(uploaded\s+)?(event|colloquium)\b", q_lower):
        matching = [e for e in events_pool if event_matches_dept(e, dept_key)]
        if matching:
            latest_ev = max(matching, key=lambda x: x.get("id", 0))
            reply = "### 🆕 Latest Uploaded Colloquium Event\n\n" + format_event_card(latest_ev, today_date)
            return ("STRUCTURED_DATE_OR_FILTER", {"timeframe": "latest", "event_id": latest_ev.get("id")}, reply)
        return ("STRUCTURED_DATE_OR_FILTER", {"timeframe": "latest"}, "No events found in the database.")

    if re.search(r"\b(oldest|first|earliest)\s+(uploaded\s+)?(event|colloquium|talk|session)\b", q_lower):
        matching = [e for e in events_pool if event_matches_dept(e, dept_key)]
        if matching:
            matching.sort(key=lambda x: parse_date_value(x.get("date")) or datetime.datetime.max)
            reply = "### 🕰️ Earliest Colloquium Event\n\n" + format_event_card(matching[0], today_date)
            return ("STRUCTURED_DATE_OR_FILTER", {"timeframe": "oldest", "event_id": matching[0].get("id")}, reply)
        return ("STRUCTURED_DATE_OR_FILTER", {"timeframe": "oldest"}, "No events found in the database.")

    # 9. Count / Aggregation Queries (supports department + timeframe + status filters)
    if re.search(r"\b(how many|total number|count of|number of)\b", q_lower) and re.search(r"\b(events?|colloquiums?|talks?|sessions?|records?)\b", q_lower):
        tf_res = _filter_events_by_timeframe(events_pool, q_lower, today_date, dept_key)
        if tf_res:
            tf_key, tf_label, matching, _ = tf_res
            dept_str = f" in **{full_dept_name}**" if full_dept_name else ""
            reply = f"According to official NMIT records, there are currently **{len(matching)} colloquium event(s)** for **{tf_label}**{dept_str}."
            return ("STRUCTURED_COUNT", {"count": len(matching), "timeframe": tf_key, "department": full_dept_name}, reply)
        if dept_key:
            matching = [e for e in events_pool if event_matches_dept(e, dept_key)]
            reply = f"According to official NMIT records, there are currently **{len(matching)} colloquium event(s)** recorded for the **{full_dept_name}** department."
            return ("STRUCTURED_COUNT", {"count": len(matching), "department": full_dept_name}, reply)
        total = len(events_pool)
        reply = f"There are currently **{total} colloquium event(s)** recorded in the NMIT Colloquium database."
        return ("STRUCTURED_COUNT", {"count": total}, reply)

    # 10. Temporal, Calendar & Status Event Listings
    tf_res = _filter_events_by_timeframe(events_pool, q_lower, today_date, dept_key)
    if tf_res:
        tf_key, tf_label, matching, reverse_sort = tf_res
        matching.sort(
            key=lambda x: parse_date_value(x.get("date")) or (datetime.datetime.min if reverse_sort else datetime.datetime.max),
            reverse=reverse_sort
        )
        dept_str = f" for {full_dept_name}" if full_dept_name else ""
        if tf_key in ("this_month", "next_month", "this_week", "next_week", "named_month", "upcoming", "past", "postponed", "cancelled"):
            if matching:
                prefix = f"There is **{len(matching)} colloquium event(s)** matching **{tf_label}**{dept_str}:"
                reply = format_event_list_response(matching, f"{tf_label}{dept_str}", today_date, prefix_msg=prefix)
            else:
                reply = f"No colloquium events found for **{tf_label}**{dept_str} in official NMIT records."
        else:
            if matching:
                reply = format_event_list_response(matching, f"Events Scheduled for {tf_label}{dept_str}", today_date)
            else:
                reply = f"There are no colloquium events scheduled for {tf_label} ({tf_label}){dept_str}." if tf_key not in ("today", "tomorrow") else f"There are no colloquium events scheduled for {tf_key} ({tf_label}){dept_str}."
        return ("STRUCTURED_DATE_OR_FILTER", {"timeframe": tf_key, "count": len(matching)}, reply)

    # 11. ALL EVENTS / LIST EVENTS (and simple department event listing like "CSE events" / "show AI & DS talks")
    is_list_all = bool(
        re.search(r"\b(all events?|list (all )?(uploaded )?(colloquium )?events?|show (all )?(uploaded )?(colloquium )?events?|what are (all )?the events?|what events? (are )?(uploaded|available|there|in the list))\b", q_lower)
    )
    is_dept_list_only = bool(
        dept_key and
        re.search(r"\b(events?|colloquiums?|talks?|sessions?)\b", q_lower) and
        not re.search(r"\b(abstract|explain|detail|details|about|summary|summarize|why|how|topic|content|discuss)\b", q_lower)
    )
    if is_list_all or is_dept_list_only:
        matching = [e for e in events_pool if event_matches_dept(e, dept_key)]
        matching.sort(key=lambda x: parse_date_value(x.get("date")) or datetime.datetime.min, reverse=True)
        dept_str = f" for {full_dept_name}" if full_dept_name else ""
        prefix = f"There are currently **{len(matching)} total colloquium event(s)** recorded{dept_str}:"
        reply = format_event_list_response(matching, f"All Colloquium Events{dept_str}", today_date, prefix_msg=prefix)
        return ("STRUCTURED_DATE_OR_FILTER", {"timeframe": "all", "count": len(matching)}, reply)

    # 12. Direct Speaker Name Match (e.g., "events by Dr. Vani", "Dr. Likhitha's event")
    if re.search(r"\b(events?|colloquiums?|talks?|sessions?)\s+(by|of|from)\b", q_lower):
        matching = []
        q_words = set(re.findall(r"[a-z0-9]{3,}", q_lower)) - {"events", "event", "colloquium", "colloquiums", "talks", "talk", "sessions", "session", "show", "list", "all", "from", "by", "of"}
        if q_words:
            for e in events_pool:
                sp_low = normalize_string(e.get("speaker") or "").lower()
                sp_words = set(re.findall(r"[a-z0-9]{3,}", sp_low))
                if q_words.intersection(sp_words):
                    matching.append(e)
        if matching:
            reply = format_event_list_response(matching, "Matching Speaker Events", today_date)
            return ("STRUCTURED_DATE_OR_FILTER", {"speaker_match": True, "count": len(matching)}, reply)

    # 13. Out-of-Domain Guardrail Check (static domain keywords + dynamic DB event/doc vocabulary)
    tokens = set(re.findall(r"[a-z0-9]+", q_lower))
    dynamic_tokens = _build_dynamic_domain_tokens(events_pool, docs_list)
    has_domain_token = len(tokens.intersection(DOMAIN_KEYWORDS)) > 0 or len(tokens.intersection(dynamic_tokens)) > 0
    has_department = dept_key is not None

    follow_up_triggers = ["he", "she", "they", "it", "that", "this", "speaker", "venue", "date", "time", "where", "when", "who"]
    is_follow_up = bool(history and len(history) > 0) and any(re.search(r"\b" + re.escape(tr) + r"\b", q_lower) for tr in follow_up_triggers)

    if not has_domain_token and not has_department and not is_follow_up:
        return (
            "OUT_OF_DOMAIN",
            None,
            "I couldn't find any matching colloquium event records in the NMIT database for your query. "
            "Please try asking about specific departments (e.g. CSE, AI & DS, ECE), speakers, dates, uploaded files, or topics."
        )

    if is_follow_up:
        return ("FOLLOW_UP", None, None)

    return ("SEMANTIC_DOCUMENT_RAG", None, None)
