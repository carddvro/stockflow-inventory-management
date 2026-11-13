/**
 * Thin wrapper around fetch() for talking to the StockFlow REST API.
 * - attaches the JWT from localStorage as "Authorization: Bearer <token>"
 * - sends/receives JSON
 * - turns non-2xx responses into thrown errors with .status and .details
 * - redirects to the login page when the token is missing/expired (401)
 */
const Api = (() => {
  const TOKEN_KEY = 'stockflow_token';

  const getToken = () => localStorage.getItem(TOKEN_KEY);
  const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
  const clearToken = () => localStorage.removeItem(TOKEN_KEY);

  async function request(method, path, body) {
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    if (res.status === 204) return null;

    const isJson = (res.headers.get('content-type') || '').includes('application/json');
    const data = isJson ? await res.json() : await res.text();

    if (!res.ok) {
      const message = (data && data.error && data.error.message) || `Request failed (${res.status})`;
      const err = new Error(message);
      err.status = res.status;
      err.details = (data && data.error && data.error.details) || [];

      // Session expired or token invalid: go back to the login page.
      // Auth endpoints are excluded so a wrong password just shows an error.
      if (res.status === 401 && !path.startsWith('/api/auth/')) {
        clearToken();
        window.location.href = '/login.html?expired=1';
      }
      throw err;
    }
    return data;
  }

  /** Download a file that requires the bearer token (e.g. CSV export). */
  async function download(path, filename) {
    const res = await fetch(path, { headers: { Authorization: `Bearer ${getToken()}` } });
    if (!res.ok) throw new Error(`Download failed (${res.status})`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return {
    get: (path) => request('GET', path),
    post: (path, body) => request('POST', path, body),
    put: (path, body) => request('PUT', path, body),
    patch: (path, body) => request('PATCH', path, body),
    del: (path) => request('DELETE', path),
    download,
    getToken,
    setToken,
    clearToken,
  };
})();
