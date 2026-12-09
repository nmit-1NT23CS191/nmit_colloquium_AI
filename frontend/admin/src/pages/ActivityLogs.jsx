import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { RefreshCw, History, AlertCircle } from 'lucide-react';
import { getAuthHeaders } from '../utils/authHeaders';
import Skeleton from '../components/Skeleton';

export default function ActivityLogs({ auth }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await axios.get('http://localhost:8000/logs', {
        headers: getAuthHeaders(auth),
      });
      setLogs(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      console.error(e);
      setError('Failed to load activity logs from the backend.');
    } finally {
      setLoading(false);
    }
  }, [auth]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const getActionBadge = (action) => {
    const act = String(action || '').toUpperCase();
    if (act.includes('INGEST') || act.includes('UPLOAD') || act.includes('SAVE') || act.includes('CREATE')) {
      return <span className="badge badge-green">{action}</span>;
    }
    if (act.includes('DELETE')) {
      return <span className="badge badge-red">{action}</span>;
    }
    if (act.includes('UPDATE') || act.includes('REBUILD')) {
      return <span className="badge badge-indigo">{action}</span>;
    }
    return <span className="badge badge-gray">{action}</span>;
  };

  return (
    <div className="space-y-6 animate-slide-up">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-text-main tracking-tight">Activity Logs</h1>
          <p className="text-sm text-muted mt-1">Audit trail of all administrative actions</p>
        </div>
        <button type="button" onClick={fetchLogs} className="btn-secondary text-xs py-2 px-3.5 self-start sm:self-auto">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </header>

      {error && (
        <div className="card p-4 border-red-200 bg-red-50/70 dark:bg-red-950/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-red-700 dark:text-red-300 text-sm font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={fetchLogs} className="btn-secondary text-xs py-1.5 px-3">
            Retry
          </button>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-main bg-main/40">
                <th className="table-header">Timestamp</th>
                <th className="table-header">Admin</th>
                <th className="table-header">Action</th>
                <th className="table-header">Target</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [...Array(6)].map((_, i) => (
                  <tr key={i} className="border-b border-main">
                    <td className="px-6 py-4">
                      <Skeleton className="h-4 w-32" />
                    </td>
                    <td className="px-6 py-4">
                      <Skeleton className="h-4 w-28" />
                    </td>
                    <td className="px-6 py-4">
                      <Skeleton className="h-6 w-20 rounded-full" />
                    </td>
                    <td className="px-6 py-4">
                      <Skeleton className="h-4 w-1/2" />
                    </td>
                  </tr>
                ))
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-16 text-center text-muted">
                    <div className="w-12 h-12 rounded-2xl bg-main border border-main flex items-center justify-center mx-auto mb-3 text-muted">
                      <History className="w-6 h-6 opacity-60" />
                    </div>
                    <p className="text-sm font-semibold text-text-main">No activity logs found</p>
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="table-row group">
                    <td className="table-cell text-xs font-mono text-muted whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="table-cell font-semibold text-text-main group-hover:text-[#7138E8] dark:group-hover:text-purple-300 transition-colors">
                      {log.admin_email}
                    </td>
                    <td className="px-6 py-4">{getActionBadge(log.action)}</td>
                    <td className="table-cell text-xs text-muted">{log.target}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
