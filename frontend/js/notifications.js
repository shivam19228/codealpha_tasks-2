(function () {
  const { apiRequest, requireAuth, renderAvatarHtml, escapeHtml, timeAgo, showToast } = window.ConnectifyAPI;
  const { initAppShell, updateUnreadBadge } = window.ConnectifyNav;

  if (!requireAuth()) return;

  const listEl = document.getElementById('notifications-list');
  const markAllBtn = document.getElementById('mark-all-read-btn');

  function formatNotificationText(item) {
    if (item.type === 'follow') {
      return 'started following you.';
    }
    if (item.type === 'like') {
      return 'liked your post.';
    }
    if (item.type === 'comment') {
      const snippet = item.comment_content ? `: "${escapeHtml(item.comment_content)}"` : '.';
      return `commented on your post${snippet}`;
    }
    return 'interacted with you.';
  }

  async function loadNotifications() {
    listEl.innerHTML = '<div class="spinner"></div>';
    try {
      const res = await apiRequest('/notifications');
      const items = res.notifications || [];
      updateUnreadBadge(res.unread_count || 0);

      if (items.length === 0) {
        listEl.innerHTML = `
          <div class="empty-state">
            <h3>No notifications yet</h3>
            <p>When someone follows you, likes your post, or leaves a comment, you'll see it here.</p>
          </div>
        `;
        return;
      }

      listEl.innerHTML = items
        .map((n) => {
          const thumbHtml = n.post_image_url
            ? `<img src="${escapeHtml(n.post_image_url)}" alt="Post" class="notification-thumb" />`
            : n.post_content
            ? `<span style="font-size:0.78rem;color:var(--text-secondary);max-width:110px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">"${escapeHtml(n.post_content)}"</span>`
            : '';

          return `
            <div class="notification-item ${n.is_read ? '' : 'unread'}" data-notif-id="${n.id}" data-actor-id="${n.actor_id}">
              <div class="notification-left">
                ${n.is_read ? '' : '<span class="notification-dot" aria-label="Unread"></span>'}
                <a href="/profile.html?id=${n.actor_id}" onclick="event.stopPropagation()">
                  ${renderAvatarHtml(n, 'avatar-sm')}
                </a>
                <div style="min-width:0;">
                  <div style="font-size:0.9rem;">
                    <a href="/profile.html?id=${n.actor_id}" style="font-weight:700;" onclick="event.stopPropagation()">@${escapeHtml(n.actor_username)}</a>
                    <span>${formatNotificationText(n)}</span>
                  </div>
                  <div style="font-size:0.76rem;color:var(--text-muted);margin-top:2px;">${timeAgo(n.created_at)}</div>
                </div>
              </div>
              ${thumbHtml}
            </div>
          `;
        })
        .join('');
    } catch (err) {
      listEl.innerHTML = `
        <div class="empty-state">
          <h3>Failed to load notifications</h3>
          <p>${escapeHtml(err.message)}</p>
        </div>
      `;
    }
  }

  listEl.addEventListener('click', async (e) => {
    const item = e.target.closest('.notification-item');
    if (!item) return;

    const notifId = item.dataset.notifId;
    if (item.classList.contains('unread')) {
      try {
        const res = await apiRequest(`/notifications/${notifId}/read`, { method: 'PATCH' });
        item.classList.remove('unread');
        const dot = item.querySelector('.notification-dot');
        if (dot) dot.remove();
        updateUnreadBadge(res.unread_count || 0);
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  });

  markAllBtn.addEventListener('click', async () => {
    markAllBtn.disabled = true;
    try {
      await apiRequest('/notifications/read-all', { method: 'PATCH' });
      document.querySelectorAll('.notification-item.unread').forEach((el) => {
        el.classList.remove('unread');
        const dot = el.querySelector('.notification-dot');
        if (dot) dot.remove();
      });
      updateUnreadBadge(0);
      showToast('All notifications marked as read.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      markAllBtn.disabled = false;
    }
  });

  (async function bootstrap() {
    await initAppShell();
    await loadNotifications();
  })();
})();
