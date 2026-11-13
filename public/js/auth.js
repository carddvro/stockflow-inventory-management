/**
 * Client-side authentication helpers.
 * The JWT lives in localStorage; the current user is fetched from
 * /api/auth/me so the UI always reflects the real role on the server.
 */
const Auth = (() => {
  let currentUser = null;

  /** Ensure the visitor is logged in; otherwise send them to the login page. */
  async function requireAuth() {
    if (!Api.getToken()) {
      window.location.href = '/login.html';
      return null;
    }
    if (currentUser) return currentUser;
    try {
      const { user } = await Api.get('/api/auth/me');
      currentUser = user;
      return user;
    } catch (err) {
      // Api already redirects on 401; anything else is shown and treated as logged out.
      Api.clearToken();
      window.location.href = '/login.html';
      return null;
    }
  }

  function requireRole(role) {
    if (!currentUser || currentUser.role !== role) {
      UI.toast('You do not have permission to open this page', 'danger');
      setTimeout(() => {
        window.location.href = '/';
      }, 800);
      return false;
    }
    return true;
  }

  const user = () => currentUser;
  const isAdmin = () => !!currentUser && currentUser.role === 'admin';

  function logout() {
    Api.clearToken();
    currentUser = null;
    window.location.href = '/login.html';
  }

  return { requireAuth, requireRole, user, isAdmin, logout };
})();
