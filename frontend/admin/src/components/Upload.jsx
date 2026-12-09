import React, { useState, useRef } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import {
  UploadCloud,
  FileCheck2,
  X,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
} from 'lucide-react';
import { getAuthHeaders } from '../utils/authHeaders';

export default function Upload({ auth }) {
  const { t } = useTranslation();
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [extracted, setExtracted] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [conflictData, setConflictData] = useState(null);
  const inputRef = useRef();

  const showNotify = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 5000);
  };

  const pick = (f) => {
    if (!f || (!f.type.includes('pdf') && !f.name.endsWith('.docx'))) {
      setError('Please upload a valid PDF or DOCX file.');
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      setError('File size exceeds the 10 MB limit. Please upload a smaller file.');
      return;
    }
    setFile(f);
    setError('');
    setExtracted(null);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    pick(e.dataTransfer.files[0]);
  };

  const handleUpload = async (force = false) => {
    if (!file) return;
    setUploading(true);
    setProgress(5);
    setError('');
    setConflictData(null);

    const fd = new FormData();
    fd.append('file', file);

    const timer = setInterval(() => setProgress((p) => (p < 88 ? p + 7 : p)), 500);

    try {
      const url = `http://localhost:8000/upload/?force=${force ? 'true' : 'false'}`;
      const res = await axios.post(url, fd, {
        headers: getAuthHeaders(auth, {
          'Content-Type': 'multipart/form-data',
        }),
      });
      clearInterval(timer);
      setProgress(100);

      if (res.data.status === 'duplicate') {
        setConflictData(res.data);
        showNotify('error', 'Duplicate event detected');
      } else if (res.data.status === 'error') {
        setError(res.data.message);
        showNotify('error', res.data.message);
      } else {
        setExtracted(res.data.event);
        setConflictData(null);
        showNotify('success', 'Event saved successfully!');
      }
    } catch {
      clearInterval(timer);
      setError('Upload failed. Please check your PDF and try again.');
      showNotify('error', 'Upload failed. Please try again.');
    } finally {
      setTimeout(() => {
        setUploading(false);
        setProgress(0);
      }, 600);
    }
  };

  const handleSaveEvent = async (eventData) => {
    if (!eventData) return;
    setUploading(true);
    setProgress(10);
    setError('');
    setConflictData(null);

    const timer = setInterval(() => setProgress((p) => (p < 90 ? p + 10 : p)), 200);

    try {
      const url = 'http://localhost:8000/events/save';
      const res = await axios.post(url, eventData, {
        headers: getAuthHeaders(auth, {
          'Content-Type': 'application/json',
        }),
      });
      clearInterval(timer);
      setProgress(100);

      if (res.data.status === 'error') {
        setError(res.data.message);
        showNotify('error', res.data.message);
      } else {
        setExtracted(res.data.event);
        setConflictData(null);
        showNotify('success', 'Event saved successfully!');
      }
    } catch (err) {
      clearInterval(timer);
      const errMsg = err.response?.data?.detail || 'Failed to save the event. Please try again.';
      setError(errMsg);
      showNotify('error', 'Save failed. Please try again.');
    } finally {
      setTimeout(() => {
        setUploading(false);
        setProgress(0);
      }, 600);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-slide-up">
      {/* Toast Notification */}
      {toast && (
        <div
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
          <div className="pr-2 flex-1">
            <p className="text-xs font-bold text-text-main">
              {toast.type === 'success' ? 'Success' : 'Error'}
            </p>
            <p className="text-xs text-muted">{toast.message}</p>
          </div>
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
      <div>
        <h1 className="text-2xl font-extrabold text-text-main tracking-tight">
          {t('upload_title')}
        </h1>
        <p className="text-sm text-muted mt-1">{t('upload_subtitle')}</p>
      </div>

      {/* Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`card relative cursor-pointer overflow-hidden transition-all duration-200 ${
          dragging
            ? 'border-2 border-dashed border-[#7138E8] bg-purple-50/70 dark:bg-purple-950/30 scale-[1.01]'
            : file
            ? 'border-2 border-dashed border-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20'
            : 'border-2 border-dashed border-main hover:border-[#7138E8] hover:bg-purple-50/30 dark:hover:bg-purple-950/20'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx"
          hidden
          onChange={(e) => pick(e.target.files[0])}
        />

        <div className="py-12 px-8 flex flex-col items-center text-center gap-4">
          <div
            className={`w-16 h-16 rounded-2xl flex items-center justify-center transition-all duration-300 ${
              file
                ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300'
                : dragging
                ? 'bg-purple-100 text-[#7138E8] scale-110'
                : 'bg-purple-100/70 dark:bg-purple-900/30 text-[#7138E8] dark:text-purple-300'
            }`}
          >
            {file ? <FileCheck2 className="w-7 h-7" /> : <UploadCloud className="w-7 h-7" />}
          </div>

          {file ? (
            <>
              <div>
                <p className="text-base font-bold text-text-main">{file.name}</p>
                <p className="text-xs text-muted mt-0.5">
                  {(file.size / 1024 / 1024).toFixed(2)} MB
                </p>
              </div>
              <span className="badge badge-green">{t('file_selected')}</span>
            </>
          ) : (
            <div>
              <p className="text-base font-semibold text-text-main">{t('drag_drop_files')}</p>
              <p className="text-xs text-muted mt-1">{t('click_to_browse')}</p>
            </div>
          )}
        </div>

        {uploading && (
          <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-main">
            <div
              className="h-full bg-gradient-to-r from-[#321078] to-[#7138E8] transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>

      {/* File actions */}
      {file && (
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => {
              setFile(null);
              setExtracted(null);
              setError('');
            }}
            className="btn-secondary flex-1"
          >
            <X className="w-4 h-4" />
            Remove
          </button>
          <button
            type="button"
            onClick={() => handleUpload()}
            disabled={uploading}
            className="btn-primary flex-1"
          >
            {uploading ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Extracting with AI... {progress}%
              </>
            ) : (
              <>
                <UploadCloud className="w-4 h-4" />
                Upload & Extract
              </>
            )}
          </button>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="flex items-center gap-3 p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-2xl animate-fade-in">
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
          <p className="text-sm text-red-700 dark:text-red-300 font-medium">{error}</p>
        </div>
      )}

      {/* Extracted preview */}
      {extracted && (
        <div className="animate-slide-up space-y-4">
          <div className="flex items-center gap-3 p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-2xl">
            <div className="w-9 h-9 bg-emerald-500 rounded-xl flex items-center justify-center shrink-0 text-white">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                {t('event_extracted_success')}
              </p>
              <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-0.5">
                {t('review_details')}
              </p>
            </div>
          </div>

          <div className="card p-6 space-y-4">
            <h3 className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('extracted_event_preview')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                ['Title', extracted.topic],
                ['Speaker', extracted.speaker],
                ['Department', extracted.department],
                ['Date', extracted.date],
                ['Time', extracted.time],
                ['Venue', extracted.venue],
              ].map(([k, v]) =>
                v ? (
                  <div key={k} className={k === 'Title' ? 'sm:col-span-2' : ''}>
                    <p className="text-[11px] font-bold text-muted uppercase tracking-wide mb-0.5">
                      {k}
                    </p>
                    <p className="text-sm font-semibold text-text-main">{v}</p>
                  </div>
                ) : null
              )}
            </div>
          </div>
        </div>
      )}

      {/* DUPLICATE WARNING MODAL */}
      {conflictData && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-[#17063E]/60 backdrop-blur-sm animate-fade-in"
            onClick={() => setConflictData(null)}
          />
          <div className="relative bg-card border border-main rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-scale-in">
            <div className="h-1.5 bg-gradient-to-r from-amber-400 to-orange-500" />
            <div className="p-7 text-center">
              <div className="w-14 h-14 bg-amber-500/10 text-amber-500 rounded-2xl flex items-center justify-center mb-5 mx-auto">
                <AlertTriangle className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold text-text-main">{t('event_already_exists')}</h3>
              <p className="text-xs text-muted mt-2 leading-relaxed">
                An event with the same topic and date was found in the database. What would you
                like to do?
              </p>

              <div className="flex flex-col gap-2.5 mt-6">
                <button
                  type="button"
                  onClick={() => handleSaveEvent(conflictData.event)}
                  className="btn-primary w-full py-3"
                >
                  Proceed Anyway
                </button>
                <button
                  type="button"
                  onClick={() => setConflictData(null)}
                  className="btn-secondary w-full py-3"
                >
                  Cancel Upload
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
