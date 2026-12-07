"""Shared campus department mappings and date parsing utilities."""

import calendar
import re
from datetime import datetime
from typing import Optional

DEPARTMENT_MAP = {
    "cse": "Computer Science and Engineering",
    "cs": "Computer Science and Engineering",
    "computer science": "Computer Science and Engineering",
    "ise": "Information Science and Engineering",
    "information science": "Information Science and Engineering",
    "ece": "Electronics and Communication Engineering",
    "electronics": "Electronics and Communication Engineering",
    "eee": "Electrical and Electronics Engineering",
    "electrical": "Electrical and Electronics Engineering",
    "mech": "Mechanical Engineering",
    "mechanical": "Mechanical Engineering",
    "civil": "Civil Engineering",
    "ai & ds": "Artificial Intelligence and Data Science",
    "ai and ds": "Artificial Intelligence and Data Science",
    "aids": "Artificial Intelligence and Data Science",
    "artificial intelligence and data science": "Artificial Intelligence and Data Science",
    "data science": "Data Science",
    "ai": "Artificial Intelligence and Machine Learning",
    "aiml": "Artificial Intelligence and Machine Learning",
    "artificial intelligence": "Artificial Intelligence and Machine Learning",
    "robotics": "Robotics and Automation",
}


def parse_date_value(val) -> Optional[datetime]:
    """Parse string date into datetime object."""
    if not val:
        return None
    s = str(val).strip()
    if not s:
        return None

    # YYYY-MM-DD
    m = re.search(r"\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b", s)
    if m:
        try:
            return datetime(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        except ValueError:
            pass

    # DD-MM-YYYY
    m = re.search(r"\b(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b", s)
    if m:
        try:
            return datetime(int(m.group(3)), int(m.group(2)), int(m.group(1)))
        except ValueError:
            pass

    # Month DD, YYYY or DD Month YYYY
    m = re.search(r"\b([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})\b", s)
    if not m:
        m = re.search(r"\b(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})\b", s)
        if m:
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
                return datetime(int(m_year), month_idx, int(m_day))
            except ValueError:
                pass

    return None
