/**
 * Event parsing, Asia/Kolkata timezone classification (Upcoming / Current / Past),
 * category inference, and formatting helpers for NMIT Colloquium AI User Portal.
 */

export const CAMPUS_TIMEZONE = 'Asia/Kolkata';

export const EVENT_CATEGORIES = [
  'All Categories',
  'Technical',
  'Workshop',
  'Seminar',
  'Hackathon',
  'Cultural',
  'Other',
];

const MONTHS_MAP = {
  january: 1, jan: 1,
  february: 2, feb: 2,
  march: 3, mar: 3,
  april: 4, apr: 4,
  may: 5,
  june: 6, jun: 6,
  july: 7, jul: 7,
  august: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  october: 10, oct: 10,
  november: 11, nov: 11,
  december: 12, dec: 12,
};

const MONTH_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/**
 * Return current date/time components in Asia/Kolkata timezone
 * so all users see consistent campus event timing regardless of browser timezone.
 */
export function getCampusNowIST() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CAMPUS_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const map = {};
  parts.forEach((p) => {
    if (p.type !== 'literal') map[p.type] = p.value;
  });

  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hour = Number(map.hour === '24' ? '0' : map.hour);
  const minute = Number(map.minute);

  return {
    year,
    month,
    day,
    hour,
    minute,
    ms: Date.UTC(year, month - 1, day, hour, minute, 0),
  };
}

/**
 * Parse event date strings like "2026-04-08", "08-04-2026", "19/02/2026",
 * "April 8, 2026", or "8 April 2026" into { year, month, day }.
 */
export function parseEventDateParts(rawDate) {
  if (!rawDate) return null;
  const s = String(rawDate).trim();
  if (!s || /not found|n\/a/i.test(s)) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = s.match(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  // DD-MM-YYYY or DD/MM/YYYY
  m = s.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b/);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = Number(m[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  // Month DD, YYYY
  m = s.match(/\b([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})\b/);
  if (m) {
    const month = MONTHS_MAP[m[1].toLowerCase()];
    const day = Number(m[2]);
    const year = Number(m[3]);
    if (month && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  // DD Month YYYY
  m = s.match(/\b(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})\b/);
  if (m) {
    const day = Number(m[1]);
    const month = MONTHS_MAP[m[2].toLowerCase()];
    const year = Number(m[3]);
    if (month && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  return null;
}

function to24Hour(hour, minute, meridiem) {
  let h = Number(hour);
  const m = Number(minute || 0);
  if (meridiem) {
    const mer = meridiem.toUpperCase();
    if (mer === 'PM' && h < 12) h += 12;
    if (mer === 'AM' && h === 12) h = 0;
  }
  return { hour: Math.min(23, Math.max(0, h)), minute: Math.min(59, Math.max(0, m)) };
}

/**
 * Parse event time ranges like:
 * - "03:00 PM to 04:00 PM"
 * - "3:00-4:00 PM"
 * - "9:30 AM - 4:00 PM"
 * - "10:00 AM"
 */
export function parseTimeRangeMinutes(rawTime) {
  const defaultRange = { startHour: 0, startMin: 0, endHour: 23, endMin: 59, hasExplicitTime: false };
  if (!rawTime) return defaultRange;
  const s = String(rawTime).trim();
  if (!s || /not mentioned|not available|n\/a/i.test(s)) return defaultRange;

  // Range: H[:MM] [AM/PM] (to|-|–) H[:MM] [AM/PM]
  const rangeRegex = /(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?\s*(?:to|[-–—])\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i;
  const rm = s.match(rangeRegex);
  if (rm) {
    const endMer = rm[6] || rm[3] || null;
    let startMer = rm[3] || null;

    // Infer start AM/PM if omitted (e.g., "3:00-4:00 PM" or "9:30 - 4:00 PM")
    if (!startMer && endMer) {
      const sh = Number(rm[1]);
      const eh = Number(rm[4]);
      if (endMer.toUpperCase() === 'PM' && sh > eh && sh !== 12) {
        startMer = 'AM';
      } else {
        startMer = endMer;
      }
    }

    const start = to24Hour(rm[1], rm[2], startMer);
    const end = to24Hour(rm[4], rm[5], endMer);
    return {
      startHour: start.hour,
      startMin: start.minute,
      endHour: end.hour,
      endMin: end.minute,
      hasExplicitTime: true,
    };
  }

  // Single time: H[:MM] [AM/PM] -> assume 1 hour duration
  const singleMatch = s.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i);
  if (singleMatch) {
    const start = to24Hour(singleMatch[1], singleMatch[2], singleMatch[3]);
    const endTotal = Math.min(23 * 60 + 59, start.hour * 60 + start.minute + 60);
    return {
      startHour: start.hour,
      startMin: start.minute,
      endHour: Math.floor(endTotal / 60),
      endMin: endTotal % 60,
      hasExplicitTime: true,
    };
  }

  return defaultRange;
}

/**
 * Classify an event into 'upcoming' | 'current' | 'past' using Asia/Kolkata campus time.
 */
export function classifyEventTiming(event, nowIST = getCampusNowIST()) {
  const rawStatus = String(event?.status || '').trim().toLowerCase();
  if (rawStatus === 'completed' || rawStatus === 'finished' || rawStatus === 'concluded') {
    return 'past';
  }

  const dateParts = parseEventDateParts(event?.date);
  if (!dateParts) {
    return rawStatus === 'current' || rawStatus === 'live' ? 'current' : 'upcoming';
  }

  const timeRange = parseTimeRangeMinutes(event?.time);
  const startMs = Date.UTC(dateParts.year, dateParts.month - 1, dateParts.day, timeRange.startHour, timeRange.startMin, 0);
  const endMs = Date.UTC(dateParts.year, dateParts.month - 1, dateParts.day, timeRange.endHour, timeRange.endMin, 59);

  if (nowIST.ms < startMs) return 'upcoming';
  if (nowIST.ms >= startMs && nowIST.ms <= endMs) return 'current';
  return 'past';
}

/**
 * Infer a clean category for existing backend events that may only store department/topic/abstract.
 */
export function inferEventCategory(event) {
  if (event?.category && EVENT_CATEGORIES.includes(event.category)) {
    return event.category;
  }
  const text = `${event?.topic || ''} ${event?.abstract || ''} ${event?.department || ''}`.toLowerCase();
  if (/\b(hackathon|codeathon|coding challenge|ideathon|buildathon)\b/.test(text)) return 'Hackathon';
  if (/\b(workshop|hands-on|bootcamp|lab session|partial delivery)\b/.test(text)) return 'Workshop';
  if (/\b(cultural|fest|music|dance|drama|arts|literary)\b/.test(text)) return 'Cultural';
  if (/\b(seminar|colloquium|keynote|guest lecture|talk|symposium|webinar)\b/.test(text)) return 'Seminar';
  if (/\b(ai|ml|quantum|cloud|data science|robotics|computing|operating system|concurrency|algorithms|cse|ise|ece|eee|mechanical)\b/.test(text)) {
    return 'Technical';
  }
  return 'Other';
}

/**
 * Format date badge for cards (e.g. { monthShort: 'DEC', day: '10', full: 'Dec 10, 2026' }).
 */
export function formatDateBadge(rawDate) {
  const parts = parseEventDateParts(rawDate);
  if (!parts) {
    return { monthShort: 'TBA', day: '--', full: rawDate || 'Date TBA' };
  }
  const mIdx = parts.month - 1;
  const monthShort = MONTH_SHORT[mIdx] || 'EVT';
  const dayStr = String(parts.day).padStart(2, '0');
  const fullMonth = monthShort.charAt(0) + monthShort.slice(1).toLowerCase();
  return {
    monthShort,
    day: dayStr,
    full: `${fullMonth} ${parts.day}, ${parts.year}`,
  };
}

/**
 * Split or normalize time range string for clean display.
 */
export function formatEventTime(rawTime) {
  if (!rawTime || /not mentioned|not available/i.test(rawTime)) {
    return 'Time TBA';
  }
  return String(rawTime).trim();
}

/**
 * Visual theme tokens per category for modern SaaS event cards.
 */
export function getCategoryVisual(category) {
  const themes = {
    Technical: {
      gradient: 'from-slate-900 via-indigo-950 to-violet-900',
      badge: 'bg-violet-100 text-violet-700 border-violet-200',
      accentText: 'text-cyan-300',
      tag: 'AI & TECH',
    },
    Workshop: {
      gradient: 'from-indigo-950 via-violet-900 to-purple-800',
      badge: 'bg-indigo-100 text-indigo-700 border-indigo-200',
      accentText: 'text-indigo-200',
      tag: 'HANDS-ON',
    },
    Seminar: {
      gradient: 'from-purple-950 via-fuchsia-900 to-indigo-900',
      badge: 'bg-purple-100 text-purple-700 border-purple-200',
      accentText: 'text-amber-300',
      tag: 'COLLOQUIUM',
    },
    Hackathon: {
      gradient: 'from-slate-950 via-blue-950 to-violet-900',
      badge: 'bg-sky-100 text-sky-700 border-sky-200',
      accentText: 'text-emerald-300',
      tag: '</> BUILD',
    },
    Cultural: {
      gradient: 'from-rose-950 via-purple-900 to-indigo-900',
      badge: 'bg-pink-100 text-pink-700 border-pink-200',
      accentText: 'text-pink-200',
      tag: 'CAMPUS LIFE',
    },
    Other: {
      gradient: 'from-slate-900 via-slate-800 to-indigo-950',
      badge: 'bg-slate-100 text-slate-700 border-slate-200',
      accentText: 'text-violet-200',
      tag: 'EVENT',
    },
  };
  return themes[category] || themes.Other;
}
