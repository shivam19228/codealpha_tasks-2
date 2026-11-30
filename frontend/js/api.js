(function () {
  const API_BASE = '/api';

  function getToken() {
    return localStorage.getItem('connectify_token');
  }

  function setSession(token, user) {
    localStorage.setItem('connectify_token', token);
    if (user) {
      localStorage.setItem('connectify_user', JSON.stringify(user));
    }
  }

  function clearSession() {
    localStorage.removeItem('connectify_token');
    localStorage.removeItem('connectify_user');
  }

  function getCachedUser() {
    try {
      const raw = localStorage.getItem('connectify_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function requireAuth() {
    if (!getToken()) {
      window.location.href = '/login.html';
      return false;
    }
    return true;
  }

  function redirectIfAuthenticated() {
    if (getToken()) {
      window.location.href = '/index.html';
    }
  }

  async function apiRequest(endpoint, options = {}) {
    const token = getToken();
    const isFormData = options.body instanceof FormData;

    const headers = {
      ...(options.headers || {}),
    };

    if (!isFormData && options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
    });

    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (response.status === 401 && !options.skipAuthRedirect) {
      clearSession();
      window.location.href = '/login.html';
      throw new Error(data.message || 'Session expired. Please log in again.');
    }

    if (!response.ok) {
      throw new Error(data.message || `Request failed (${response.status})`);
    }

    return data;
  }

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getInitials(name, username) {
    const source = (name || username || 'U').trim();
    const parts = source.split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return source.slice(0, 2).toUpperCase();
  }

  function renderAvatarHtml(user, sizeClass = 'avatar-sm') {
    const pic = user?.profile_picture || user?.actor_profile_picture || '';
    const name = user?.full_name || user?.actor_full_name || '';
    const username = user?.username || user?.actor_username || 'User';
    if (pic) {
      return `<div class="avatar ${sizeClass}"><img src="${escapeHtml(pic)}" alt="${escapeHtml(username)}"></div>`;
    }
    return `<div class="avatar ${sizeClass}">${escapeHtml(getInitials(name, username))}</div>`;
  }

  function timeAgo(dateInput) {
    if (!dateInput) return '';
    const date = new Date(dateInput);
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function showToast(message, type = 'default') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 3200);
  }

  window.ConnectifyAPI = {
    getToken,
    setSession,
    clearSession,
    getCachedUser,
    requireAuth,
    redirectIfAuthenticated,
    apiRequest,
    escapeHtml,
    renderAvatarHtml,
    timeAgo,
    showToast,
  };
})();
