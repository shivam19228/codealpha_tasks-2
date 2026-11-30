(function () {
  const {
    apiRequest,
    clearSession,
    getCachedUser,
    renderAvatarHtml,
    showToast,
    escapeHtml,
  } = window.ConnectifyAPI;

  const ICONS = {
    brand: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
    home: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>`,
    search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
    create: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>`,
    notifications: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
    logout: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
  };

  function getActiveKey() {
    const path = window.location.pathname;
    if (path.endsWith('search.html')) return 'search';
    if (path.endsWith('notifications.html')) return 'notifications';
    if (path.endsWith('profile.html') || path.endsWith('edit-profile.html')) return 'profile';
    return 'home';
  }

  function ensureCreateModal() {
    if (document.getElementById('create-post-modal')) return;

    const modalHtml = `
      <div id="create-post-modal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="create-modal-title">
        <div class="modal-dialog">
          <div class="modal-header">
            <h3 class="modal-title" id="create-modal-title">Create New Post</h3>
            <button type="button" class="icon-btn" id="close-create-modal" aria-label="Close modal">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
          <div class="modal-body">
            <form id="create-post-form">
              <div id="create-post-alert" class="form-alert error hidden"></div>
              <div class="form-group">
                <label class="form-label" for="create-post-content">Caption</label>
                <textarea id="create-post-content" class="form-control" rows="4" maxlength="2200" placeholder="Share what's on your mind..."></textarea>
              </div>
              <div id="create-image-dropzone" class="image-dropzone">
                <input type="file" id="create-post-image" accept="image/jpeg,image/png,image/gif,image/webp" class="hidden" />
                <p style="font-weight: 600; font-size: 0.92rem;">Click to upload a photo</p>
                <p style="font-size: 0.8rem; color: var(--text-secondary); margin-top: 4px;">JPEG, PNG, GIF, or WebP up to 5MB</p>
              </div>
              <div id="create-image-preview" class="image-preview-wrap hidden">
                <img id="create-image-preview-img" src="" alt="Preview" />
                <button type="button" class="remove-preview-btn" id="remove-create-image">Remove</button>
              </div>
              <button type="submit" id="create-post-submit" class="btn btn-gradient btn-block">Share Post</button>
            </form>
          </div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);

    const modal = document.getElementById('create-post-modal');
    const closeBtn = document.getElementById('close-create-modal');
    const dropzone = document.getElementById('create-image-dropzone');
    const fileInput = document.getElementById('create-post-image');
    const previewWrap = document.getElementById('create-image-preview');
    const previewImg = document.getElementById('create-image-preview-img');
    const removeImgBtn = document.getElementById('remove-create-image');
    const form = document.getElementById('create-post-form');
    const alertBox = document.getElementById('create-post-alert');
    const submitBtn = document.getElementById('create-post-submit');

    function resetCreateForm() {
      form.reset();
      alertBox.classList.add('hidden');
      previewWrap.classList.add('hidden');
      dropzone.classList.remove('hidden');
      previewImg.src = '';
    }

    function closeModal() {
      modal.classList.add('hidden');
      resetCreateForm();
    }

    closeBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });

    dropzone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      const file = fileInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        previewImg.src = ev.target.result;
        previewWrap.classList.remove('hidden');
        dropzone.classList.add('hidden');
      };
      reader.readAsDataURL(file);
    });

    removeImgBtn.addEventListener('click', () => {
      fileInput.value = '';
      previewImg.src = '';
      previewWrap.classList.add('hidden');
      dropzone.classList.remove('hidden');
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      alertBox.classList.add('hidden');

      const content = document.getElementById('create-post-content').value.trim();
      const file = fileInput.files[0];

      if (!content && !file) {
        alertBox.textContent = 'Please add some text or select an image.';
        alertBox.classList.remove('hidden');
        return;
      }

      const formData = new FormData();
      formData.append('content', content);
      if (file) {
        formData.append('image', file);
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Sharing...';

      try {
        const res = await apiRequest('/posts', {
          method: 'POST',
          body: formData,
        });
        closeModal();
        showToast('Post shared!', 'success');
        window.dispatchEvent(new CustomEvent('connectify:post-created', { detail: res.post }));
        if (!window.location.pathname.endsWith('index.html') && window.location.pathname !== '/') {
          window.location.href = '/index.html';
        }
      } catch (err) {
        alertBox.textContent = err.message;
        alertBox.classList.remove('hidden');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Share Post';
      }
    });
  }

  function openCreatePostModal() {
    ensureCreateModal();
    document.getElementById('create-post-modal').classList.remove('hidden');
    document.getElementById('create-post-content').focus();
  }

  async function handleLogout() {
    try {
      await apiRequest('/auth/logout', { method: 'POST', skipAuthRedirect: true });
    } catch {
      // Clear local session regardless
    }
    clearSession();
    window.location.href = '/login.html';
  }

  function renderNavigation(user, unreadCount = 0) {
    const active = getActiveKey();
    const badgeHtml =
      unreadCount > 0 ? `<span class="nav-badge" id="nav-notif-badge">${unreadCount > 99 ? '99+' : unreadCount}</span>` : `<span class="nav-badge hidden" id="nav-notif-badge">0</span>`;

    const sidebarTarget = document.getElementById('app-sidebar-root');
    if (sidebarTarget) {
      sidebarTarget.innerHTML = `
        <header class="mobile-header">
          <a href="/index.html" class="brand-mark">
            <span class="brand-icon">${ICONS.brand}</span>
            <span class="brand-text">LinkUp</span>
          </a>
          <div style="display:flex;align-items:center;gap:8px;">
            <a href="/notifications.html" class="mobile-nav-btn" aria-label="Notifications">
              ${ICONS.notifications}
              ${unreadCount > 0 ? `<span class="nav-badge" style="position:absolute;top:4px;right:2px;min-width:16px;height:16px;font-size:0.62rem;">${unreadCount > 99 ? '99+' : unreadCount}</span>` : ''}
            </a>
            <button type="button" class="mobile-nav-btn" id="mobile-logout-btn" aria-label="Logout">${ICONS.logout}</button>
          </div>
        </header>

        <aside class="sidebar">
          <a href="/index.html" class="sidebar-brand">
            <span class="brand-icon">${ICONS.brand}</span>
            <div>
              <span class="brand-text" style="font-size:1.35rem;font-weight:800;letter-spacing:-0.03em;display:block;line-height:1.1;">LinkUp</span>
              <span class="brand-tagline">Connect. Share. Discover.</span>
            </div>
          </a>

          <nav class="sidebar-nav">
            <a href="/index.html" class="nav-item ${active === 'home' ? 'active' : ''}">
              ${ICONS.home}
              <span>Home</span>
            </a>
            <a href="/search.html" class="nav-item ${active === 'search' ? 'active' : ''}">
              ${ICONS.search}
              <span>Search</span>
            </a>
            <button type="button" class="nav-item" id="nav-create-btn">
              ${ICONS.create}
              <span>Create Post</span>
            </button>
            <a href="/notifications.html" class="nav-item ${active === 'notifications' ? 'active' : ''}">
              ${ICONS.notifications}
              <span>Notifications</span>
              ${badgeHtml}
            </a>
            <a href="/profile.html" class="nav-item ${active === 'profile' ? 'active' : ''}">
              ${renderAvatarHtml(user, 'avatar-xs')}
              <span>Profile${user?.username ? ` (@${escapeHtml(user.username)})` : ''}</span>
            </a>
          </nav>

          <div class="sidebar-footer">
            <button type="button" class="nav-item logout-btn" id="nav-logout-btn">
              ${ICONS.logout}
              <span>Logout</span>
            </button>
            <div class="brand-tagline" style="padding:8px 14px 0;font-size:0.7rem;">LinkUp &middot; Connect. Share. Discover.</div>
          </div>
        </aside>

        <nav class="mobile-bottom-nav">
          <a href="/index.html" class="mobile-nav-btn ${active === 'home' ? 'active' : ''}" aria-label="Home">${ICONS.home}</a>
          <a href="/search.html" class="mobile-nav-btn ${active === 'search' ? 'active' : ''}" aria-label="Search">${ICONS.search}</a>
          <button type="button" class="mobile-nav-btn" id="mobile-create-btn" aria-label="Create Post">${ICONS.create}</button>
          <a href="/notifications.html" class="mobile-nav-btn ${active === 'notifications' ? 'active' : ''}" aria-label="Notifications">${ICONS.notifications}</a>
          <a href="/profile.html" class="mobile-nav-btn ${active === 'profile' ? 'active' : ''}" aria-label="Profile">${renderAvatarHtml(user, 'avatar-xs')}</a>
        </nav>
      `;

      document.getElementById('nav-create-btn').addEventListener('click', openCreatePostModal);
      document.getElementById('mobile-create-btn').addEventListener('click', openCreatePostModal);
      document.getElementById('nav-logout-btn').addEventListener('click', handleLogout);
      document.getElementById('mobile-logout-btn').addEventListener('click', handleLogout);
    }
  }

  function updateUnreadBadge(count) {
    const badge = document.getElementById('nav-notif-badge');
    if (!badge) return;
    if (count > 0) {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.classList.remove('hidden');
    } else {
      badge.textContent = '0';
      badge.classList.add('hidden');
    }
  }

  async function initAppShell() {
    const cached = getCachedUser();
    renderNavigation(cached, cached?.unread_notifications_count || 0);
    ensureCreateModal();

    try {
      const meRes = await apiRequest('/auth/me');
      localStorage.setItem('connectify_user', JSON.stringify(meRes.user));
      renderNavigation(meRes.user, meRes.user.unread_notifications_count || 0);
      return meRes.user;
    } catch {
      return cached;
    }
  }

  window.ConnectifyNav = {
    initAppShell,
    openCreatePostModal,
    updateUnreadBadge,
  };
})();
