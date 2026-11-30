(function () {
  const { apiRequest, requireAuth, renderAvatarHtml, escapeHtml, showToast } = window.ConnectifyAPI;
  const { initAppShell, openCreatePostModal } = window.ConnectifyNav;
  const { createPostCardElement } = window.ConnectifyPosts;

  if (!requireAuth()) return;

  const headerEl = document.getElementById('profile-header-container');
  const postsEl = document.getElementById('profile-posts-container');
  const followModal = document.getElementById('follow-list-modal');
  const followModalTitle = document.getElementById('follow-list-title');
  const followModalBody = document.getElementById('follow-list-body');
  const detailModal = document.getElementById('post-detail-modal');
  const detailBody = document.getElementById('post-detail-body');

  let profileUser = null;
  let profilePosts = [];
  let viewMode = 'grid';

  function getTargetUserId(loggedInUser) {
    const params = new URLSearchParams(window.location.search);
    const idParam = params.get('id');
    return idParam ? Number(idParam) : loggedInUser.id;
  }

  function renderProfileHeader(user) {
    document.title = `${user.full_name} (@${user.username}) · LinkUp`;
    headerEl.innerHTML = `
      <span class="avatar-ring">
        ${renderAvatarHtml(user, 'avatar-xl')}
      </span>
      <div class="profile-info">
        <div class="profile-top-row">
          <h1 class="profile-username">@${escapeHtml(user.username)}</h1>
          ${
            user.is_own_profile
              ? `<a href="/edit-profile.html" class="btn btn-secondary btn-sm">Edit Profile</a>
                 <button type="button" class="btn btn-primary btn-sm" id="profile-create-btn">+ New Post</button>`
              : `<button type="button" id="profile-follow-btn" class="btn ${user.is_following ? 'btn-secondary' : 'btn-primary'} btn-sm">
                   ${user.is_following ? 'Following' : 'Follow'}
                 </button>`
          }
        </div>

        <div class="profile-stats">
          <div class="stat-item"><span class="stat-count" id="stat-posts">${Number(user.posts_count || 0)}</span> posts</div>
          <button type="button" class="stat-item clickable" id="open-followers-btn">
            <span class="stat-count" id="stat-followers">${Number(user.followers_count || 0)}</span> followers
          </button>
          <button type="button" class="stat-item clickable" id="open-following-btn">
            <span class="stat-count" id="stat-following">${Number(user.following_count || 0)}</span> following
          </button>
        </div>

        <div class="profile-fullname">${escapeHtml(user.full_name)}</div>
        ${user.bio ? `<p class="profile-bio">${escapeHtml(user.bio)}</p>` : ''}
        ${
          user.location
            ? `<div class="profile-location">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                <span>${escapeHtml(user.location)}</span>
              </div>`
            : ''
        }
      </div>
    `;

    const createBtn = document.getElementById('profile-create-btn');
    if (createBtn) createBtn.addEventListener('click', openCreatePostModal);

    const followBtn = document.getElementById('profile-follow-btn');
    if (followBtn) {
      followBtn.addEventListener('click', async () => {
        followBtn.disabled = true;
        try {
          const res = await apiRequest(`/users/${user.id}/follow`, {
            method: user.is_following ? 'DELETE' : 'POST',
          });
          user.is_following = res.is_following;
          user.followers_count = res.followers_count;
          document.getElementById('stat-followers').textContent = String(res.followers_count);
          followBtn.textContent = res.is_following ? 'Following' : 'Follow';
          followBtn.className = `btn ${res.is_following ? 'btn-secondary' : 'btn-primary'} btn-sm`;
        } catch (err) {
          showToast(err.message, 'error');
        } finally {
          followBtn.disabled = false;
        }
      });
    }

    document.getElementById('open-followers-btn').addEventListener('click', () => openFollowModal('followers'));
    document.getElementById('open-following-btn').addEventListener('click', () => openFollowModal('following'));
  }

  function renderPosts() {
    if (profilePosts.length === 0) {
      postsEl.innerHTML = `
        <div class="card empty-state">
          <h3>No posts yet</h3>
          <p>${profileUser.is_own_profile ? 'Share your first photo or story to fill your profile!' : 'This user has not posted anything yet.'}</p>
        </div>
      `;
      return;
    }

    if (viewMode === 'grid') {
      const grid = document.createElement('div');
      grid.className = 'profile-grid';

      profilePosts.forEach((post) => {
        const tile = document.createElement('div');
        tile.className = 'grid-tile';
        tile.innerHTML = `
          ${
            post.image_url
              ? `<img src="${escapeHtml(post.image_url)}" alt="Post" loading="lazy" />`
              : `<div class="grid-tile-text">${escapeHtml(post.content.slice(0, 120))}${post.content.length > 120 ? '...' : ''}</div>`
          }
          <div class="grid-tile-overlay">
            <span>♥ ${Number(post.likes_count || 0)}</span>
            <span>💬 ${Number(post.comments_count || 0)}</span>
          </div>
        `;
        tile.addEventListener('click', () => openPostDetailModal(post.id));
        grid.appendChild(tile);
      });

      postsEl.innerHTML = '';
      postsEl.appendChild(grid);
    } else {
      const stack = document.createElement('div');
      stack.className = 'posts-stack';
      stack.style.maxWidth = '620px';
      stack.style.margin = '0 auto';
      profilePosts.forEach((post) => {
        stack.appendChild(createPostCardElement(post));
      });
      postsEl.innerHTML = '';
      postsEl.appendChild(stack);
    }
  }

  async function openPostDetailModal(postId) {
    detailBody.innerHTML = '<div class="spinner"></div>';
    detailModal.classList.remove('hidden');
    try {
      const res = await apiRequest(`/posts/${postId}`);
      detailBody.innerHTML = '';
      detailBody.appendChild(createPostCardElement(res.post));
    } catch (err) {
      detailBody.innerHTML = `<p class="empty-state">${escapeHtml(err.message)}</p>`;
    }
  }

  async function openFollowModal(type) {
    followModalTitle.textContent = type === 'followers' ? 'Followers' : 'Following';
    followModalBody.innerHTML = '<div class="spinner"></div>';
    followModal.classList.remove('hidden');

    try {
      const res = await apiRequest(`/users/${profileUser.id}/${type}`);
      const users = res.users || [];

      if (users.length === 0) {
        followModalBody.innerHTML = `<div class="empty-state" style="padding:24px;"><p>No ${type} yet.</p></div>`;
        return;
      }

      followModalBody.innerHTML = users
        .map(
          (u) => `
        <div class="user-row">
          <a href="/profile.html?id=${u.id}" class="user-row-info">
            ${renderAvatarHtml(u, 'avatar-sm')}
            <div class="user-row-text">
              <span class="user-row-username">@${escapeHtml(u.username)}</span>
              <span class="user-row-sub">${escapeHtml(u.full_name)}</span>
            </div>
          </a>
          ${
            u.is_own_profile
              ? `<span style="font-size:0.78rem;color:var(--text-muted);font-weight:600;">You</span>`
              : `<button type="button" class="btn ${u.is_following ? 'btn-secondary' : 'btn-primary'} btn-sm" data-modal-follow="${u.id}" data-following="${u.is_following}">
                   ${u.is_following ? 'Following' : 'Follow'}
                 </button>`
          }
        </div>`
        )
        .join('');
    } catch (err) {
      followModalBody.innerHTML = `<div class="empty-state"><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  followModalBody.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-modal-follow]');
    if (!btn) return;
    const uid = btn.dataset.modalFollow;
    const isFollowing = btn.dataset.following === 'true';
    btn.disabled = true;

    try {
      const res = await apiRequest(`/users/${uid}/follow`, {
        method: isFollowing ? 'DELETE' : 'POST',
      });
      btn.dataset.following = String(res.is_following);
      btn.textContent = res.is_following ? 'Following' : 'Follow';
      btn.className = `btn ${res.is_following ? 'btn-secondary' : 'btn-primary'} btn-sm`;
      if (profileUser.is_own_profile) {
        loadProfile(profileUser.id);
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('close-follow-modal').addEventListener('click', () => followModal.classList.add('hidden'));
  followModal.addEventListener('click', (e) => {
    if (e.target === followModal) followModal.classList.add('hidden');
  });

  document.getElementById('close-post-detail-modal').addEventListener('click', () => detailModal.classList.add('hidden'));
  detailModal.addEventListener('click', (e) => {
    if (e.target === detailModal) detailModal.classList.add('hidden');
  });

  document.querySelectorAll('[data-profile-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-profile-view]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      viewMode = btn.dataset.profileView;
      renderPosts();
    });
  });

  async function loadProfile(targetId) {
    try {
      const [userRes, postsRes] = await Promise.all([
        apiRequest(`/users/${targetId}`),
        apiRequest(`/posts/user/${targetId}`),
      ]);
      profileUser = userRes.user;
      profilePosts = postsRes.posts || [];
      renderProfileHeader(profileUser);
      renderPosts();
    } catch (err) {
      headerEl.innerHTML = `<div class="empty-state"><h3>Profile unavailable</h3><p>${escapeHtml(err.message)}</p></div>`;
      postsEl.innerHTML = '';
    }
  }

  window.addEventListener('connectify:post-updated', (e) => {
    const updated = e.detail;
    profilePosts = profilePosts.map((p) => (p.id === updated.id ? updated : p));
    renderPosts();
  });

  window.addEventListener('connectify:post-deleted', (e) => {
    const deletedId = Number(e.detail);
    profilePosts = profilePosts.filter((p) => p.id !== deletedId);
    detailModal.classList.add('hidden');
    if (profileUser) {
      profileUser.posts_count = Math.max(0, Number(profileUser.posts_count || 1) - 1);
      const statPosts = document.getElementById('stat-posts');
      if (statPosts) statPosts.textContent = String(profileUser.posts_count);
    }
    renderPosts();
  });

  (async function bootstrap() {
    const me = await initAppShell();
    if (!me) return;
    await loadProfile(getTargetUserId(me));
  })();
})();
