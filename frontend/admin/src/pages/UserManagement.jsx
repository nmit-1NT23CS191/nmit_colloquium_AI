import React, { useState, useEffect } from 'react';
import axios from 'axios';

export default function UserManagement({ auth }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', message: '' }

  // Form states
  const [formData, setFormData] = useState({
    email: '',
    fullName: '',
    password: '',
    confirmPassword: '',
    role: 'admin'
  });
  const [showPwd, setShowPwd] = useState(false);
  const [formError, setFormError] = useState('');
  const [createdCredentials, setCreatedCredentials] = useState(null);

  const token = auth?.token || '';
  const currentRole = auth?.role || localStorage.getItem('user_role') || 'super-admin';

  const getHeaders = () => ({
    'role': currentRole,
    'Authorization': token ? `Bearer ${token}` : undefined
  });

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await axios.get('http://localhost:8000/users', { headers: getHeaders() });
      setUsers(res.data.users || []);
    } catch (err) {
      console.error(err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.detail || 'Failed to load user records from database.'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  // Quick Password Generator
  const generateRandomPassword = () => {
    const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789!@#$%';
    let pwd = '';
    for (let i = 0; i < 10; i++) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setFormData(prev => ({ ...prev, password: pwd, confirmPassword: pwd }));
    setShowPwd(true);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formData.email.trim() || !formData.password.trim()) {
      setFormError('Email and Password are required.');
      return;
    }

    if (formData.password.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }

    setActionLoading(true);
    try {
      const res = await axios.post(
        'http://localhost:8000/users',
        {
          email: formData.email.trim(),
          password: formData.password,
          role: formData.role,
          full_name: formData.fullName.trim() || undefined
        },
        { headers: getHeaders() }
      );

      setCreatedCredentials({
        email: formData.email.trim(),
        password: formData.password,
        role: formData.role
      });

      setFormData({
        email: '',
        fullName: '',
        password: '',
        confirmPassword: '',
        role: 'admin'
      });

      fetchUsers();
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Failed to create user account.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    setActionLoading(true);
    try {
      await axios.delete(`http://localhost:8000/users/${encodeURIComponent(deleteTarget.email)}`, {
        headers: getHeaders()
      });
      setFeedback({ type: 'success', message: `User ${deleteTarget.email} deleted successfully.` });
      setDeleteTarget(null);
      fetchUsers();
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.detail || 'Failed to delete user.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleStatus = async (user) => {
    setActionLoading(true);
    try {
      await axios.patch(
        `http://localhost:8000/users/${encodeURIComponent(user.email)}/toggle-status`,
        {},
        { headers: getHeaders() }
      );
      fetchUsers();
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.detail || 'Failed to update user status.' });
    } finally {
      setActionLoading(false);
    }
  };

  // Filtered users
  const filteredUsers = users.filter(u => {
    const matchesSearch =
      (u.email || '').toLowerCase().includes(search.toLowerCase()) ||
      (u.full_name || '').toLowerCase().includes(search.toLowerCase());
    
    if (roleFilter === 'ALL') return matchesSearch;
    return matchesSearch && u.role === roleFilter;
  });

  // Stats
  const superCount = users.filter(u => u.role === 'super-admin').length;
  const adminCount = users.filter(u => u.role === 'admin').length;
  const userCount = users.filter(u => u.role === 'user').length;

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* ── Page Header ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 border border-purple-200 dark:border-purple-800/40">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              </svg>
              Super Admin Control
            </span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-extrabold text-text-main tracking-tight">
            User & Access Management
          </h1>
          <p className="text-sm text-muted mt-1">
            Create, manage, and grant administrative and user access credentials. Only the Super Administrator has rights to create users.
          </p>
        </div>

        <button
          onClick={() => {
            setCreatedCredentials(null);
            setFormError('');
            setShowCreateModal(true);
          }}
          className="btn-primary inline-flex items-center gap-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white shadow-md shadow-indigo-500/20 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          Create New User
        </button>
      </div>

      {/* ── Global Alert Banner ── */}
      {feedback && (
        <div className={`p-4 rounded-xl flex items-center justify-between border animate-slide-up ${
          feedback.type === 'success'
            ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
            : 'bg-red-50 dark:bg-red-950/20 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800'
        }`}>
          <div className="flex items-center gap-3">
            <span className={`w-2 h-2 rounded-full ${feedback.type === 'success' ? 'bg-emerald-500' : 'bg-red-500'}`} />
            <p className="text-sm font-medium">{feedback.message}</p>
          </div>
          <button onClick={() => setFeedback(null)} className="text-sm font-bold opacity-60 hover:opacity-100">✕</button>
        </div>
      )}

      {/* ── Summary KPI Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Accounts', count: users.length, color: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-50 dark:bg-indigo-950/30' },
          { label: 'Super Admins', count: superCount, color: 'text-purple-600 dark:text-purple-400', bg: 'bg-purple-50 dark:bg-purple-950/30' },
          { label: 'Event Admins', count: adminCount, color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-950/30' },
          { label: 'Student Users', count: userCount, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/30' },
        ].map((stat, i) => (
          <div key={i} className="bg-card p-5 rounded-2xl border border-border-main shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">{stat.label}</p>
              <p className={`text-2xl lg:text-3xl font-black mt-1 ${stat.color}`}>{stat.count}</p>
            </div>
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-lg ${stat.bg} ${stat.color}`}>
              {stat.count}
            </div>
          </div>
        ))}
      </div>

      {/* ── Search & Filter Controls ── */}
      <div className="bg-card p-4 rounded-2xl border border-border-main shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        {/* Search */}
        <div className="relative w-full sm:w-80">
          <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
          </svg>
          <input
            type="text"
            placeholder="Search by email or name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-main border border-border-main rounded-xl pl-10 pr-4 py-2 text-sm text-text-main outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 transition-all"
          />
        </div>

        {/* Role Filters */}
        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: 'ALL', label: 'All Roles' },
            { id: 'super-admin', label: 'Super Admins' },
            { id: 'admin', label: 'Event Admins' },
            { id: 'user', label: 'Users / Students' }
          ].map(f => (
            <button
              key={f.id}
              onClick={() => setRoleFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                roleFilter === f.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-main hover:bg-border-main text-muted hover:text-text-main border border-border-main'
              }`}
            >
              {f.label}
            </button>
          ))}

          <button
            onClick={fetchUsers}
            title="Refresh User List"
            className="p-2 rounded-xl bg-main border border-border-main text-muted hover:text-text-main transition-colors ml-1"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0 1 18.8-4.3M22 12.5a10 10 0 0 1-18.8 4.2"/>
            </svg>
          </button>
        </div>
      </div>

      {/* ── Users Data Table ── */}
      <div className="bg-card rounded-2xl border border-border-main shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center">
            <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm font-medium text-muted">Loading user accounts from MongoDB...</p>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 bg-main rounded-2xl flex items-center justify-center mx-auto mb-3 text-muted">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/><line x1="8" y1="12" x2="16" y2="12"/>
              </svg>
            </div>
            <p className="text-base font-bold text-text-main">No users found</p>
            <p className="text-xs text-muted mt-1">Try adjusting your search criteria or create a new user account.</p>
          </div>
        ) : (
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left text-sm">
              <thead className="bg-main border-b border-border-main text-xs font-semibold uppercase text-muted tracking-wider">
                <tr>
                  <th className="py-3.5 px-5">User</th>
                  <th className="py-3.5 px-4">Role</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Created By</th>
                  <th className="py-3.5 px-4">Date Added</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-main font-medium">
                {filteredUsers.map((u) => {
                  const isPrimarySuper = u.email === 'superadmin@nmit.edu';
                  const initials = (u.full_name || u.email || 'U')
                    .split(' ')
                    .map(n => n[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase();

                  return (
                    <tr key={u.email} className="hover:bg-main/60 transition-colors">
                      {/* User Info */}
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 shadow-sm ${
                            u.role === 'super-admin'
                              ? 'bg-purple-600 text-white'
                              : u.role === 'admin'
                              ? 'bg-indigo-600 text-white'
                              : 'bg-emerald-600 text-white'
                          }`}>
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-text-main leading-tight truncate">
                              {u.full_name || u.email.split('@')[0]}
                              {isPrimarySuper && (
                                <span className="ml-2 text-[10px] font-bold text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-900/30 px-1.5 py-0.5 rounded border border-purple-200 dark:border-purple-800">
                                  Primary
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-muted truncate mt-0.5">{u.email}</p>
                          </div>
                        </div>
                      </td>

                      {/* Role Badge */}
                      <td className="py-3.5 px-4">
                        {u.role === 'super-admin' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                            </svg>
                            Super Admin
                          </span>
                        ) : u.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/>
                            </svg>
                            Event Admin
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                            </svg>
                            Student User
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">
                        <button
                          disabled={isPrimarySuper || actionLoading}
                          onClick={() => handleToggleStatus(u)}
                          title={isPrimarySuper ? "Primary Super Admin cannot be disabled" : "Click to toggle account status"}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold transition-all ${
                            u.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                              : 'bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400 border border-red-200 dark:border-red-800'
                          } ${!isPrimarySuper ? 'hover:opacity-80 cursor-pointer' : 'cursor-default'}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${u.status === 'active' ? 'bg-emerald-500' : 'bg-red-500'}`} />
                          {u.status === 'active' ? 'Active' : 'Disabled'}
                        </button>
                      </td>

                      {/* Created By */}
                      <td className="py-3.5 px-4 text-xs text-muted">
                        {u.created_by || 'System'}
                      </td>

                      {/* Date */}
                      <td className="py-3.5 px-4 text-xs text-muted whitespace-nowrap">
                        {u.created_at ? new Date(u.created_at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : 'Initial'}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {isPrimarySuper ? (
                            <span className="text-[11px] text-muted italic px-2">Locked</span>
                          ) : (
                            <button
                              onClick={() => setDeleteTarget(u)}
                              className="p-1.5 text-muted hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors"
                              title="Delete User Account"
                            >
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>
                              </svg>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Modal: Create New User ── */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in">
          <div className="bg-card w-full max-w-md rounded-2xl border border-border-main shadow-2xl p-6 animate-scale-in">
            {createdCredentials ? (
              // Success Screen with Copyable Credentials
              <div className="text-center py-2 space-y-4">
                <div className="w-14 h-14 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-300 rounded-2xl flex items-center justify-center mx-auto">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                </div>
                <div>
                  <h3 className="text-xl font-bold text-text-main">User Account Created!</h3>
                  <p className="text-xs text-muted mt-1">This user can now log in using the credentials below.</p>
                </div>

                {/* Credentials Box */}
                <div className="bg-main p-4 rounded-xl border border-border-main text-left space-y-2 text-xs font-mono">
                  <div className="flex justify-between items-center pb-1 border-b border-border-main">
                    <span className="text-muted uppercase tracking-wider font-semibold">Role:</span>
                    <span className="font-bold text-indigo-600 dark:text-indigo-400 uppercase">{createdCredentials.role}</span>
                  </div>
                  <div>
                    <span className="text-muted block">Login ID / Email:</span>
                    <span className="font-bold text-text-main text-sm">{createdCredentials.email}</span>
                  </div>
                  <div>
                    <span className="text-muted block">Password:</span>
                    <span className="font-bold text-text-main text-sm">{createdCredentials.password}</span>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(`NMIT Colloquium Login Credentials:\nEmail: ${createdCredentials.email}\nPassword: ${createdCredentials.password}\nRole: ${createdCredentials.role}`);
                      setFeedback({ type: 'success', message: 'Credentials copied to clipboard!' });
                    }}
                    className="flex-1 py-2.5 rounded-xl border border-border-main text-text-main font-semibold text-xs hover:bg-main transition-colors"
                  >
                    Copy Credentials
                  </button>
                  <button
                    onClick={() => {
                      setShowCreateModal(false);
                      setCreatedCredentials(null);
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-colors"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              // Create Form
              <form onSubmit={handleCreateSubmit} className="space-y-4">
                <div className="flex items-center justify-between border-b border-border-main pb-3">
                  <div>
                    <h3 className="text-lg font-bold text-text-main">Create User Account</h3>
                    <p className="text-xs text-muted">Generate a new user ID & password</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="p-1 rounded-lg text-muted hover:text-text-main"
                  >
                    ✕
                  </button>
                </div>

                {formError && (
                  <div className="p-3 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-300 text-xs rounded-xl border border-red-200 dark:border-red-800">
                    {formError}
                  </div>
                )}

                {/* Role Selector */}
                <div>
                  <label className="block text-xs font-bold text-muted uppercase tracking-wider mb-2">
                    Account Role
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className={`p-3 rounded-xl border cursor-pointer flex flex-col gap-1 transition-all ${
                      formData.role === 'admin'
                        ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 ring-1 ring-indigo-600'
                        : 'border-border-main bg-main hover:bg-border-main/50'
                    }`}>
                      <input
                        type="radio"
                        name="role"
                        value="admin"
                        checked={formData.role === 'admin'}
                        onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                        className="sr-only"
                      />
                      <span className="text-xs font-bold text-text-main">Event Admin</span>
                      <span className="text-[11px] text-muted">Can upload PDFs, manage events & analytics</span>
                    </label>

                    <label className={`p-3 rounded-xl border cursor-pointer flex flex-col gap-1 transition-all ${
                      formData.role === 'user'
                        ? 'border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/30 ring-1 ring-emerald-600'
                        : 'border-border-main bg-main hover:bg-border-main/50'
                    }`}>
                      <input
                        type="radio"
                        name="role"
                        value="user"
                        checked={formData.role === 'user'}
                        onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                        className="sr-only"
                      />
                      <span className="text-xs font-bold text-text-main">Student / User</span>
                      <span className="text-[11px] text-muted">Can query AI assistant & view events</span>
                    </label>
                  </div>
                </div>

                {/* Email / User ID */}
                <div>
                  <label className="block text-xs font-bold text-muted uppercase tracking-wider mb-1">
                    User ID / Email Address <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="e.g., faculty.ece@nmit.edu"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full bg-main border border-border-main rounded-xl px-3.5 py-2.5 text-sm text-text-main outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10"
                  />
                </div>

                {/* Full Name */}
                <div>
                  <label className="block text-xs font-bold text-muted uppercase tracking-wider mb-1">
                    Full Name / Designation
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Dr. Priya Sharma"
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    className="w-full bg-main border border-border-main rounded-xl px-3.5 py-2.5 text-sm text-text-main outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10"
                  />
                </div>

                {/* Password with Generator */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-muted uppercase tracking-wider">
                      Password <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={generateRandomPassword}
                      className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      ⚡ Auto-Generate
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPwd ? 'text' : 'password'}
                      required
                      placeholder="Minimum 6 characters"
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      className="w-full bg-main border border-border-main rounded-xl px-3.5 py-2.5 pr-10 text-sm text-text-main outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd(!showPwd)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-text-main"
                    >
                      {showPwd ? '👁️' : '🔒'}
                    </button>
                  </div>
                </div>

                {/* Confirm Password */}
                <div>
                  <label className="block text-xs font-bold text-muted uppercase tracking-wider mb-1">
                    Confirm Password <span className="text-red-500">*</span>
                  </label>
                  <input
                    type={showPwd ? 'text' : 'password'}
                    required
                    placeholder="Re-enter password"
                    value={formData.confirmPassword}
                    onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                    className="w-full bg-main border border-border-main rounded-xl px-3.5 py-2.5 text-sm text-text-main outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 font-mono"
                  />
                </div>

                {/* Actions */}
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="flex-1 py-2.5 rounded-xl border border-border-main text-muted font-semibold text-xs hover:bg-main transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-md shadow-indigo-500/20 transition-all flex items-center justify-center gap-2"
                  >
                    {actionLoading ? 'Creating User...' : 'Create Account'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ── Modal: Delete Confirmation ── */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in">
          <div className="bg-card w-full max-w-sm rounded-2xl border border-border-main shadow-2xl p-6 animate-scale-in text-center space-y-4">
            <div className="w-12 h-12 bg-red-100 dark:bg-red-950/40 text-red-600 rounded-full flex items-center justify-center mx-auto">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
            </div>
            <div>
              <h3 className="text-lg font-bold text-text-main">Delete User Account</h3>
              <p className="text-xs text-muted mt-1">
                Are you sure you want to permanently delete <strong className="text-text-main">{deleteTarget.email}</strong>? This user will no longer be able to log in.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2.5 rounded-xl border border-border-main text-muted font-semibold text-xs hover:bg-main transition-colors"
              >
                Cancel
              </button>
              <button
                disabled={actionLoading}
                onClick={handleDeleteUser}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-xs shadow-md shadow-red-500/20 transition-all"
              >
                {actionLoading ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
