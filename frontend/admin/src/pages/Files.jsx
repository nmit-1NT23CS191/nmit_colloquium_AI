import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import {
  FileText,
  Trash2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X,
  FolderOpen,
} from 'lucide-react';
import { getAuthHeaders } from '../utils/authHeaders';
import Skeleton from '../components/Skeleton';

export default function Files({ auth }) {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4500);
  };

  const fetchFiles = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await axios.get('http://localhost:8000/files/list', {
        headers: getAuthHeaders(auth),
      });
      setFiles(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      console.error(e);
      setError('Failed to load uploaded files from the backend.');
    } finally {
      setLoading(false);
    }
  }, [auth]);

  useEffect(() => {
    fetchFiles();
  }, [fetchFiles]);

  const confirmDeleteFile = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await axios.delete(`http://localhost:8000/files/delete/${encodeURIComponent(deleteTarget)}`, {
        headers: getAuthHeaders(auth),
      });
      setFiles((prev) => prev.filter((f) => f.name !== deleteTarget));
      showToast('success', `Deleted '${deleteTarget}' successfully.`);
    } catch {
      showToast('error', `Failed to delete '${deleteTarget}'.`);
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const formatSize = (bytes) => {
    if (!bytes) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  return (
    <div className="space-y-6 animate-slide-up">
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
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-text-main tracking-tight">File Manager</h1>
          <p className="text-sm text-muted mt-1">Manage physically uploaded source files</p>
        </div>
        <button type="button" onClick={fetchFiles} className="btn-secondary text-xs py-2 px-3.5 self-start sm:self-auto">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </header>

      {error && (
        <div className="card p-4 border-red-200 bg-red-50/70 dark:bg-red-950/20 flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{error}</p>
          <button type="button" onClick={fetchFiles} className="btn-secondary text-xs py-1.5 px-3">
            Retry
          </button>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-main bg-main/40">
                <th className="table-header">Filename</th>
                <th className="table-header">Size</th>
                <th className="table-header">Upload Date</th>
                <th className="table-header text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [...Array(5)].map((_, i) => (
                  <tr key={i} className="border-b border-main">
                    <td className="px-6 py-4">
                      <Skeleton className="h-4 w-3/4" />
                    </td>
                    <td className="px-6 py-4">
                      <Skeleton className="h-4 w-16" />
                    </td>
                    <td className="px-6 py-4">
                      <Skeleton className="h-4 w-32" />
                    </td>
                    <td className="px-6 py-4">
                      <Skeleton className="h-8 w-8 ml-auto" type="rect" />
                    </td>
                  </tr>
                ))
              ) : files.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-16 text-center text-muted">
                    <div className="w-12 h-12 rounded-2xl bg-main border border-main flex items-center justify-center mx-auto mb-3 text-muted">
                      <FolderOpen className="w-6 h-6 opacity-60" />
                    </div>
                    <p className="text-sm font-semibold text-text-main">No files found</p>
                    <p className="text-xs text-muted mt-1">
                      Uploaded circulars and documents will appear here.
                    </p>
                  </td>
                </tr>
              ) : (
                files.map((file) => (
                  <tr key={file.name} className="table-row group">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-purple-100 dark:bg-purple-900/40 text-[#7138E8] dark:text-purple-300 rounded-xl group-hover:scale-105 transition-transform">
                          <FileText className="w-4 h-4" />
                        </div>
                        <span className="text-sm font-semibold text-text-main group-hover:text-[#7138E8] dark:group-hover:text-purple-300 transition-colors">
                          {file.name}
                        </span>
                      </div>
                    </td>
                    <td className="table-cell text-xs font-mono text-muted">
                      {formatSize(file.size)}
                    </td>
                    <td className="table-cell text-xs text-muted whitespace-nowrap">
                      {new Date(file.modified * 1000).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(file.name)}
                        className="btn-icon text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                        title="Delete File"
                        aria-label={`Delete ${file.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-[#17063E]/55 backdrop-blur-sm animate-fade-in"
            onClick={() => setDeleteTarget(null)}
          />
          <div className="relative bg-card border border-main rounded-2xl shadow-2xl w-full max-w-sm p-6 text-center animate-scale-in">
            <div className="w-12 h-12 bg-red-50 dark:bg-red-500/10 text-red-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-text-main">Delete File?</h3>
            <p className="text-xs text-muted mt-1.5 mb-5 break-all">
              Are you sure you want to remove <strong className="text-text-main">{deleteTarget}</strong> from the server?
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="btn-secondary flex-1"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteFile}
                disabled={deleting}
                className="btn-danger flex-1"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
