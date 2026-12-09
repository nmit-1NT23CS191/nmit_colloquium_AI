import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import {
  Search,
  Download,
  RefreshCw,
  Pencil,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  Database,
} from 'lucide-react';
import { TableSkeleton } from '../components/Skeleton';
import { getAuthHeaders } from '../utils/authHeaders';
import { isUpcomingEvent } from '../utils/dateUtils';

export default function Events({ search, setSearch, auth }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dept, setDept] = useState('All Departments');
  const [page, setPage] = useState(1);
  const [editEvent, setEditEvent] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [saving, setSaving] = useState(false);

  // Moved from Dashboard: Reindex Vectors state (calls existing /admin/rebuild-embeddings)
  const [showReindexConfirm, setShowReindexConfirm] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [toast, setToast] = useState(null); // { type: 'success' | 'error', message: string }

  const PER_PAGE = 8;

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 5000);
  }, []);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await axios.get('http://localhost:8000/events/');
      setEvents(Array.isArray(r.data) ? r.data : []);
    } catch (e) {
      console.error(e);
      setError('Failed to load colloquium events from the backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  useEffect(() => {
    setPage(1);
  }, [search]);

  const handleExport = async (type) => {
    try {
      const response = await axios.get(`http://localhost:8000/export/${type}`, {
        headers: getAuthHeaders(auth),
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `colloquium_events.${type === 'excel' ? 'xlsx' : 'csv'}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast('success', `Exported events as ${type.toUpperCase()}.`);
    } catch (e) {
      console.error(e);
      showToast('error', 'Export failed. Please try again.');
    }
  };

  const handleRebuildVectors = async () => {
    if (reindexing) return;
    setShowReindexConfirm(false);
    setReindexing(true);
    try {
      const res = await axios.post(
        'http://localhost:8000/admin/rebuild-embeddings?force=true',
        {},
        { headers: getAuthHeaders(auth) }
      );
      const summary = res.data?.result;
      const msg =
        summary && summary.reindexed !== undefined
          ? `Vector embeddings rebuilt (${summary.reindexed}/${summary.total} events indexed in Qdrant).`
          : 'Vector embeddings successfully rebuilt and synchronized!';
      showToast('success', msg);
    } catch (e) {
      console.error('Vector rebuild error:', e);
      showToast(
        'error',
        e.response?.data?.detail || 'Failed to rebuild vector embeddings. Please verify Ollama & Qdrant.'
      );
    } finally {
      setReindexing(false);
    }
  };

  const handleDelete = async () => {
    try {
      await axios.delete(`http://localhost:8000/delete/${deleteId}`, {
        headers: getAuthHeaders(auth),
      });
      setEvents((prev) => prev.filter((e) => e.id !== deleteId));
      showToast('success', 'Event deleted and vector index updated.');
    } catch (e) {
      console.error(e);
      showToast('error', 'Failed to delete event.');
    } finally {
      setDeleteId(null);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await axios.put(`http://localhost:8000/update/${editEvent.id}`, editEvent, {
        headers: getAuthHeaders(auth),
      });
      setEvents((prev) => prev.map((e) => (e.id === editEvent.id ? editEvent : e)));
      setEditEvent(null);
      showToast('success', 'Event updated successfully.');
    } catch (e) {
      console.error(e);
      showToast('error', 'Failed to update event.');
    } finally {
      setSaving(false);
    }
  };

  const dynamicDepts = [
    'All Departments',
    ...new Set(events.map((e) => e.department).filter(Boolean).sort()),
  ];

  const filtered = events.filter((e) => {
    const q = (search || '').toLowerCase();
    const matchSearch =
      (e.topic || '').toLowerCase().includes(q) ||
      (e.speaker || '').toLowerCase().includes(q) ||
      (e.venue || '').toLowerCase().includes(q);
    const matchDept = dept === 'All Departments' || e.department === dept;
    return matchSearch && matchDept;
  });

  const totalPages = Math.ceil(filtered.length / PER_PAGE);
  const paged = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  return (
    <div className="space-y-6 animate-slide-up">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed top-20 right-6 z-[105] flex items-center gap-3 px-4 py-3.5 rounded-2xl shadow-2xl border bg-card animate-slide-up max-w-sm ${
            toast.type === 'success'
              ? 'border-emerald-200 dark:border-emerald-800'
              : 'border-red-200 dark:border-red-800'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
          )}
          <p className="text-xs font-semibold text-text-main flex-1">{toast.message}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-muted hover:text-text-main"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-text-main tracking-tight">Colloquium Events</h1>
          <p className="text-sm text-muted mt-1">{events.length} total events indexed</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowReindexConfirm(true)}
            disabled={reindexing}
            className="btn-secondary px-4 py-2 text-xs border-purple-200 dark:border-purple-800 text-[#321078] dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-950/40"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#7138E8] ${reindexing ? 'animate-spin' : ''}`} />
            <span>{reindexing ? 'Reindexing Vectors...' : 'Reindex Vectors'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="btn-secondary px-4 py-2 text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => handleExport('excel')}
            className="btn-primary px-4 py-2 text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-col sm:flex-row gap-3">
        <div className="flex items-center gap-2 flex-1 bg-main border border-main rounded-xl px-3.5 py-2.5 focus-within:border-[#7138E8] focus-within:ring-2 focus-within:ring-[#7138E8]/15 transition-all">
          <Search className="w-4 h-4 text-muted shrink-0" />
          <input
            className="bg-transparent text-sm text-text-main placeholder:text-muted outline-none w-full"
            placeholder="Search by title, speaker, or venue..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <select
          aria-label="Filter by department"
          className="form-input !w-auto min-w-[220px]"
          value={dept}
          onChange={(e) => {
            setDept(e.target.value);
            setPage(1);
          }}
        >
          {dynamicDepts.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      {/* Error State */}
      {error && (
        <div className="card p-4 border-red-200 bg-red-50/70 dark:bg-red-950/20 flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{error}</p>
          <button type="button" onClick={fetchEvents} className="btn-secondary text-xs py-1.5 px-3">
            Retry
          </button>
        </div>
      )}

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-main bg-main/40">
                <th className="table-header">Title</th>
                <th className="table-header">Speaker</th>
                <th className="table-header hidden md:table-cell">Department</th>
                <th className="table-header hidden lg:table-cell">Date</th>
                <th className="table-header hidden lg:table-cell">Time</th>
                <th className="table-header hidden xl:table-cell">Venue</th>
                <th className="table-header">Status</th>
                <th className="table-header text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12">
                    <TableSkeleton rows={PER_PAGE} cols={8} />
                  </td>
                </tr>
              ) : paged.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-20 text-center text-muted">
                    No events found
                  </td>
                </tr>
              ) : (
                paged.map((e) => (
                  <tr key={e.id} className="table-row">
                    <td className="table-cell font-semibold text-text-main">
                      <p className="whitespace-normal break-words leading-snug">{e.topic}</p>
                    </td>
                    <td className="table-cell text-muted">{e.speaker || '—'}</td>
                    <td className="table-cell hidden md:table-cell">
                      <span className="badge badge-indigo">{e.department || '—'}</span>
                    </td>
                    <td className="table-cell hidden lg:table-cell text-muted whitespace-nowrap">
                      {e.date}
                    </td>
                    <td className="table-cell hidden lg:table-cell text-muted text-xs whitespace-nowrap">
                      {e.time || '—'}
                    </td>
                    <td className="table-cell hidden xl:table-cell text-muted text-xs">
                      <p className="whitespace-normal break-words leading-snug">
                        {e.venue || '—'}
                      </p>
                    </td>
                    <td className="table-cell">
                      {isUpcomingEvent(e.date) ? (
                        <span className="badge badge-green">Upcoming</span>
                      ) : (
                        <span className="badge badge-gray">Completed</span>
                      )}
                    </td>
                    <td className="table-cell text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setEditEvent({ ...e })}
                          aria-label={`Edit ${e.topic}`}
                          className="btn-icon text-[#7138E8]"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteId(e.id)}
                          aria-label={`Delete ${e.topic}`}
                          className="btn-icon text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-3 border-t border-main bg-main/30 font-medium">
            <p className="text-xs text-muted">
              Showing {(page - 1) * PER_PAGE + 1}–{Math.min(page * PER_PAGE, filtered.length)} of{' '}
              {filtered.length}
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="btn-icon disabled:opacity-30"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => i + 1).map((n) => (
                <button
                  type="button"
                  key={n}
                  onClick={() => setPage(n)}
                  className={`w-8 h-8 text-xs rounded-lg font-semibold transition-all ${
                    page === n
                      ? 'bg-[#7138E8] text-white shadow-sm'
                      : 'text-muted hover:bg-main'
                  }`}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="btn-icon disabled:opacity-30"
                aria-label="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* REINDEX CONFIRMATION MODAL */}
      {showReindexConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-[#17063E]/55 backdrop-blur-sm animate-fade-in"
            onClick={() => setShowReindexConfirm(false)}
          />
          <div className="relative bg-card border border-main rounded-2xl shadow-2xl w-full max-w-sm p-6 text-center animate-scale-in">
            <div className="w-12 h-12 bg-purple-100 dark:bg-purple-900/40 text-[#7138E8] dark:text-purple-300 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Database className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-text-main">Reindex Qdrant Vectors?</h3>
            <p className="text-xs text-muted mt-1.5 mb-5 leading-relaxed">
              This will regenerate embeddings for all existing colloquium events and synchronize them
              with the Qdrant vector database.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowReindexConfirm(false)}
                className="btn-secondary flex-1"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRebuildVectors}
                className="btn-primary flex-1"
              >
                Reindex Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {editEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-[#17063E]/55 backdrop-blur-sm animate-fade-in"
            onClick={() => setEditEvent(null)}
          />
          <div className="relative bg-card border border-main rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-scale-in">
            <div className="h-1.5 bg-gradient-to-r from-[#321078] via-[#7138E8] to-violet-400" />
            <div className="p-6">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-lg font-bold text-text-main">Edit Event</h2>
                <button
                  type="button"
                  onClick={() => setEditEvent(null)}
                  className="btn-icon"
                  aria-label="Close edit modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="form-label">Title</label>
                  <input
                    className="form-input"
                    value={editEvent.topic || ''}
                    onChange={(e) => setEditEvent((p) => ({ ...p, topic: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label">Speaker</label>
                  <input
                    className="form-input"
                    value={editEvent.speaker || ''}
                    onChange={(e) => setEditEvent((p) => ({ ...p, speaker: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label">Department</label>
                  <input
                    className="form-input"
                    value={editEvent.department || ''}
                    onChange={(e) => setEditEvent((p) => ({ ...p, department: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label">Date</label>
                  <input
                    className="form-input"
                    value={editEvent.date || ''}
                    onChange={(e) => setEditEvent((p) => ({ ...p, date: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label">Time</label>
                  <input
                    className="form-input"
                    value={editEvent.time || ''}
                    onChange={(e) => setEditEvent((p) => ({ ...p, time: e.target.value }))}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="form-label">Venue</label>
                  <input
                    className="form-input"
                    value={editEvent.venue || ''}
                    onChange={(e) => setEditEvent((p) => ({ ...p, venue: e.target.value }))}
                  />
                </div>
              </div>
              <div className="flex gap-3 mt-6 pt-5 border-t border-main">
                <button
                  type="button"
                  onClick={() => setEditEvent(null)}
                  className="btn-secondary flex-1"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="btn-primary flex-1"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DELETE MODAL */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-[#17063E]/55 backdrop-blur-sm animate-fade-in"
            onClick={() => setDeleteId(null)}
          />
          <div className="relative bg-card border border-main rounded-2xl shadow-2xl w-full max-w-sm p-6 text-center animate-scale-in">
            <div className="w-12 h-12 bg-red-50 dark:bg-red-500/10 text-red-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-text-main">Delete Event?</h3>
            <p className="text-sm text-muted mt-1.5 mb-5">This action is permanent.</p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setDeleteId(null)}
                className="btn-secondary flex-1"
              >
                Cancel
              </button>
              <button type="button" onClick={handleDelete} className="btn-danger flex-1">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
