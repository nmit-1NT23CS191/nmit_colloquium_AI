/**
 * Shared date parsing and formatting helpers for NMIT Colloquium Admin.
 */

export function parseEventDate(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;

  // DD-MM-YYYY or DD/MM/YYYY
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    const dt = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  // YYYY-MM-DD or YYYY/MM/DD (construct as local date to avoid UTC day shift)
  const ymd = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (ymd) {
    const dt = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function isUpcomingEvent(dateStr, referenceDate = new Date()) {
  const dt = parseEventDate(dateStr);
  if (!dt) return false;
  const today = new Date(referenceDate);
  today.setHours(0, 0, 0, 0);
  return dt >= today;
}

export function isThisWeekEvent(dateStr, referenceDate = new Date()) {
  const dt = parseEventDate(dateStr);
  if (!dt) return false;
  const today = new Date(referenceDate);
  today.setHours(0, 0, 0, 0);
  const weekEnd = new Date(today);
  weekEnd.setDate(today.getDate() + 7);
  return dt >= today && dt <= weekEnd;
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '';
  const diffMs = Date.now() - dt.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return dt.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}
