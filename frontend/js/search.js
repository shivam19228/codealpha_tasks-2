(function () {
  const { apiRequest, requireAuth, renderAvatarHtml, escapeHtml, showToast } = window.ConnectifyAPI;
  const { initAppShell } = window.ConnectifyNav;

  if (!requireAuth()) return;

  const input = document.getElementById('search-users-input');
  const resultsEl = document.getElementById('search-results');
  let debounceTimer = null;

  async function performSearch(query = '') {
    resultsEl.innerHTML = '<div class="spinner" style="grid-column:1/-1;"></div>';
    try {
      const res = await apiRequest(`/users/search?q=${encodeURIComponent(query)}`);
      const users = res.users || [];

      if (users.length === 0) {
        resultsEl.innerHTML = `
          <div class="card empty-state" style="grid-column:1/-1;">
            <h3>No matching users found</h3>
            <p>Try searching with another username or name.</p>
          </div>
        `;
        return;
      }

      resultsEl.innerHTML = users
        .map(
          (u) => `
        <article class="card user-card">
          <a href="/profile.html?id=${u.id}" class="user-card-top">
            <span class="avatar-ring">${renderAvatarHtml(u, 'avatar-md')}</span>
            <div style="min-width:0;">
              <div style="font-weight:700;font-size:0.95rem;">@${escapeHtml(u.username)}</div>
              <div style="font-size:0.84rem;color:var(--text-secondary);">${escapeHtml(u.full_name)}</div>
            </div>
          </a>
          <p class="user-card-bio">${u.bio ? escapeHtml(u.bio) : 'No bio yet.'}</p>
          <div class="user-card-footer">
            <span style="font-size:0.8rem;color:var(--text-secondary);font-weight:600;">
              <span data-follower-count="${u.id}">${Number(u.followers_count || 0)}</span> followers · ${Number(u.posts_count || 0)} posts
            </span>
            ${
              u.is_own_profile
                ? `<a href="/profile.html" class="btn btn-outline btn-sm">Your Profile</a>`
                : `<button type="button" class="btn ${u.is_following ? 'btn-secondary' : 'btn-primary'} btn-sm" data-follow-id="${u.id}" data-following="${u.is_following}">
                     ${u.is_following ? 'Following' : 'Follow'}
                   </button>`
            }
          </div>
        </article>`
        )
        .join('');
    } catch (err) {
      resultsEl.innerHTML = `
        <div class="card empty-state" style="grid-column:1/-1;">
          <h3>Search error</h3>
          <p>${escapeHtml(err.message)}</p>
        </div>
      `;
    }
  }

  resultsEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-follow-id]');
    if (!btn) return;
    const uid = btn.dataset.followId;
    const isFollowing = btn.dataset.following === 'true';
    btn.disabled = true;

    try {
      const res = await apiRequest(`/users/${uid}/follow`, {
        method: isFollowing ? 'DELETE' : 'POST',
      });
      btn.dataset.following = String(res.is_following);
      btn.textContent = res.is_following ? 'Following' : 'Follow';
      btn.className = `btn ${res.is_following ? 'btn-secondary' : 'btn-primary'} btn-sm`;
      const countEl = resultsEl.querySelector(`[data-follower-count="${uid}"]`);
      if (countEl) countEl.textContent = String(res.followers_count);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      performSearch(input.value.trim());
    }, 250);
  });

  (async function bootstrap() {
    await initAppShell();
    await performSearch('');
  })();
})();
