import React from 'react';
import {
  formatDateBadge,
  formatEventTime,
  getCategoryVisual,
  inferEventCategory,
} from '../utils/eventUtils';

export default function EventDetailsModal({
  event,
  timing,
  documentFilename,
  onClose,
}) {
  if (!event) return null;

  const category = inferEventCategory(event);
  const visual = getCategoryVisual(category);
  const dateBadge = formatDateBadge(event.date);
  const timeText = formatEventTime(event.time);
  const rawStatus = String(event.status || '').toLowerCase();
  const isCancelled = rawStatus === 'cancelled' || rawStatus === 'canceled';
  const isPostponed = rawStatus === 'postponed';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
    >
      <div
        className="absolute inset-0 bg-slate-950/55 backdrop-blur-xs animate-fade-in"
        onClick={onClose}
      />

      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-violet-100 overflow-hidden animate-slide-up max-h-[90vh] flex flex-col">
        {/* Top Cover Header */}
        <div className={`relative bg-gradient-to-br ${visual.gradient} p-6 sm:p-7 text-white shrink-0`}>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close event details"
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>

          <div className="flex flex-wrap items-center gap-2 mb-3 pr-10">
            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${visual.badge}`}>
              {category}
            </span>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/20 text-white capitalize">
              {isCancelled ? 'Cancelled' : isPostponed ? 'Postponed' : timing === 'current' ? 'Happening Now' : timing}
            </span>
          </div>

          <h2 id="event-modal-title" className="text-xl sm:text-2xl font-extrabold leading-snug pr-8">
            {event.topic || 'Colloquium Event'}
          </h2>
          <p className="text-xs sm:text-sm text-violet-100/90 mt-1.5 font-medium">
            {event.department || 'NMIT Colloquium Series'}
          </p>
        </div>

        {/* Scrollable Details */}
        <div className="p-6 sm:p-7 overflow-y-auto custom-scrollbar space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-violet-50/70 border border-violet-100">
              <p className="text-[11px] font-bold text-violet-600 uppercase tracking-wider">Speaker</p>
              <p className="text-sm font-semibold text-slate-900 mt-0.5">{event.speaker || 'TBA'}</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-violet-50/70 border border-violet-100">
              <p className="text-[11px] font-bold text-violet-600 uppercase tracking-wider">Date & Time (IST)</p>
              <p className="text-sm font-semibold text-slate-900 mt-0.5">{dateBadge.full} · {timeText}</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-violet-50/70 border border-violet-100 sm:col-span-2">
              <p className="text-[11px] font-bold text-violet-600 uppercase tracking-wider">Venue</p>
              <p className="text-sm font-semibold text-slate-900 mt-0.5">{event.venue || 'Venue TBA'}</p>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">About This Event</h3>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {event.abstract && event.abstract !== 'No abstract available'
                ? event.abstract
                : 'Detailed abstract is available in the official campus notice circular.'}
            </p>
          </div>
        </div>

        {/* Footer Action Bar */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {documentFilename ? (
            <a
              href={`http://localhost:8000/files/preview/${encodeURIComponent(documentFilename)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-700 text-xs sm:text-sm font-semibold transition-colors"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
              View Official Circular
            </a>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={onClose}
            className="btn-primary px-5 py-2 text-xs sm:text-sm"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
