(function () {
  const { apiRequest, requireAuth, renderAvatarHtml, escapeHtml, showToast } = window.ConnectifyAPI;
  const { initAppShell, openCreatePostModal } = window.ConnectifyNav;
  const { createPostCardElement } = window.ConnectifyPosts;

  if (!requireAuth()) return;

  let currentFilter = 'latest';
  let currentUser = null;

  const feedContainer = document.getElementById('feed-posts');
  const suggestionsEl = document.getElementById('suggestions-list');
  const currentUserCard = document.getElementById('current-user-card');
  const composerAvatar = document.getElementById('composer-avatar');

  function renderCurrentUserRail(user) {
    if (!user) return;
    composerAvatar.innerHTML = renderAvatarHtml(user, 'avatar-sm');
    currentUserCard.innerHTML = `
      <div class="user-row" style="padding:0;">
        <a href="/profile.html" class="user-row-info">
          <span class="avatar-ring">${renderAvatarHtml(user, 'avatar-md')}</span>
          <div class="user-row-text">
            <span class="user-row-username">@${escapeHtml(user.username)}</span>
            <span class="user-row-sub">${escapeHtml(user.full_name)}</span>
          </div>
        </a>
        <a href="/profile.html" class="btn btn-secondary btn-sm">Profile</a>
      </div>
    `;
  }

  async function loadFeed(filter = currentFilter) {
    currentFilter = filter;
    feedContainer.innerHTML = '<div class="spinner"></div>';

    try {
      const res = await apiRequest(`/posts/feed?filter=${encodeURIComponent(filter)}&limit=30`);
      const posts = res.posts || [];

      if (posts.length === 0) {
        feedContainer.innerHTML = `
          <div class="card empty-state">
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" style="margin:0 auto;color:var(--text-muted);"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>
            <h3>${filter === 'following' ? 'Your following feed is quiet' : 'No posts yet'}</h3>
            <p>${
              filter === 'following'
                ? 'Follow people from Search or Suggested users to see their latest posts here.'
                : 'Be the first to share a photo or update with LinkUp!'
            }</p>
            <div style="margin-top:16px;display:flex;gap:10px;justify-content:center;">
              <button type="button" class="btn btn-primary btn-sm" id="empty-create-btn">Create Post</button>
              ${filter === 'following' ? '<a href="/search.html" class="btn btn-outline btn-sm">Find People</a>' : ''}
            </div>
          </div>
        `;
        const emptyBtn = document.getElementById('empty-create-btn');
        if (emptyBtn) emptyBtn.addEventListener('click', openCreatePostModal);
        return;
      }

      feedContainer.innerHTML = '';
      posts.forEach((post) => {
        feedContainer.appendChild(createPostCardElement(post));
      });
    } catch (err) {
      feedContainer.innerHTML = `
        <div class="card empty-state">
          <h3>Could not load feed</h3>
          <p>${escapeHtml(err.message)}</p>
        </div>
      `;
    }
  }

  async function loadSuggestions() {
    try {
      const res = await apiRequest('/users/suggestions');
      const users = res.users || [];

      if (users.length === 0) {
        suggestionsEl.innerHTML = `<p style="font-size:0.84rem;color:var(--text-secondary);">You're connected with everyone here!</p>`;
        return;
      }

      suggestionsEl.innerHTML = users
        .map(
          (u) => `
        <div class="user-row" data-suggest-id="${u.id}">
          <a href="/profile.html?id=${u.id}" class="user-row-info">
            ${renderAvatarHtml(u, 'avatar-sm')}
            <div class="user-row-text">
              <span class="user-row-username">${escapeHtml(u.username)}</span>
              <span class="user-row-sub">${escapeHtml(u.full_name)}</span>
            </div>
          </a>
          <button type="button" class="btn btn-primary btn-sm" data-follow-id="${u.id}">Follow</button>
        </div>`
        )
        .join('');
    } catch {
      suggestionsEl.innerHTML = `<p style="font-size:0.84rem;color:var(--text-secondary);">Unable to load suggestions.</p>`;
    }
  }

  suggestionsEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-follow-id]');
    if (!btn) return;
    const userId = btn.dataset.followId;
    const isFollowing = btn.dataset.following === 'true';
    btn.disabled = true;

    try {
      await apiRequest(`/users/${userId}/follow`, {
        method: isFollowing ? 'DELETE' : 'POST',
      });
      const nextFollowing = !isFollowing;
      btn.dataset.following = String(nextFollowing);
      btn.textContent = nextFollowing ? 'Following' : 'Follow';
      btn.className = nextFollowing ? 'btn btn-secondary btn-sm' : 'btn btn-primary btn-sm';
      if (currentFilter === 'following') {
        loadFeed('following');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  document.querySelectorAll('[data-feed-filter]').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('[data-feed-filter]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      loadFeed(tab.dataset.feedFilter);
    });
  });

  document.getElementById('feed-new-post-btn').addEventListener('click', openCreatePostModal);
  document.getElementById('quick-composer-trigger').addEventListener('click', openCreatePostModal);

  window.addEventListener('connectify:post-created', (e) => {
    const post = e.detail;
    if (!post) return;
    const emptyState = feedContainer.querySelector('.empty-state');
    if (emptyState) feedContainer.innerHTML = '';
    if (currentFilter === 'latest') {
      feedContainer.prepend(createPostCardElement(post));
    }
  });

  window.addEventListener('connectify:post-updated', (e) => {
    const updated = e.detail;
    if (!updated) return;
    const existing = feedContainer.querySelector(`[data-post-id="${updated.id}"]`);
    if (existing) {
      existing.replaceWith(createPostCardElement(updated));
    }
  });

  window.addEventListener('connectify:post-deleted', () => {
    if (feedContainer.children.length === 0) {
      loadFeed(currentFilter);
    }
  });

  (async function bootstrap() {
    currentUser = await initAppShell();
    renderCurrentUserRail(currentUser);
    await Promise.all([loadFeed('latest'), loadSuggestions()]);
  })();
})();
