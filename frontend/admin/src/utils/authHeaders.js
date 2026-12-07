/**
 * Build request headers with the logged-in user's role and JWT token.
 */
export function getAuthHeaders(auth, extraHeaders = {}) {
  let savedAuth = null;
  try {
    const raw = localStorage.getItem('nmit_admin_auth');
    savedAuth = raw ? JSON.parse(raw) : null;
  } catch {
    savedAuth = null;
  }

  const role = auth?.role || savedAuth?.role || localStorage.getItem('user_role') || 'admin';
  const token = auth?.token || savedAuth?.token || '';

  return {
    role,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extraHeaders,
  };
}
