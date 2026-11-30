(function () {
  const { apiRequest, escapeHtml, renderAvatarHtml, timeAgo, showToast } = window.ConnectifyAPI;

  function ensureEditPostModal() {
    if (document.getElementById('edit-post-modal')) return;

    const html = `
      <div id="edit-post-modal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="edit-post-title">
        <div class="modal-dialog">
          <div class="modal-header">
            <h3 class="modal-title" id="edit-post-title">Edit Post</h3>
            <button type="button" class="icon-btn" id="close-edit-post-modal" aria-label="Close">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
          <div class="modal-body">
            <form id="edit-post-form">
              <input type="hidden" id="edit-post-id" />
              <div id="edit-post-alert" class="form-alert error hidden"></div>
              <div class="form-group">
                <label class="form-label" for="edit-post-content">Caption</label>
                <textarea id="edit-post-content" class="form-control" rows="4" maxlength="2200"></textarea>
              </div>
              <div id="edit-image-preview" class="image-preview-wrap hidden">
                <img id="edit-image-preview-img" src="" alt="Post image" />
                <button type="button" class="remove-preview-btn" id="remove-edit-image">Remove Image</button>
              </div>
              <div class="form-group">
                <label class="form-label" for="edit-post-image">Replace Image (optional)</label>
                <input type="file" id="edit-post-image" class="form-control" accept="image/jpeg,image/png,image/gif,image/webp" />
              </div>
              <div style="display:flex;gap:10px;justify-content:flex-end;">
                <button type="button" class="btn btn-secondary" id="cancel-edit-post">Cancel</button>
                <button type="submit" class="btn btn-primary" id="save-edit-post">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', html);

    const modal = document.getElementById('edit-post-modal');
    const close = () => modal.classList.add('hidden');
    document.getElementById('close-edit-post-modal').addEventListener('click', close);
    document.getElementById('cancel-edit-post').addEventListener('click', close);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) close();
    });

    const fileInput = document.getElementById('edit-post-image');
    const previewWrap = document.getElementById('edit-image-preview');
    const previewImg = document.getElementById('edit-image-preview-img');
    const removeBtn = document.getElementById('remove-edit-image');

    removeBtn.addEventListener('click', () => {
      modal.dataset.removeImage = 'true';
      fileInput.value = '';
      previewWrap.classList.add('hidden');
      previewImg.src = '';
    });

    fileInput.addEventListener('change', () => {
      const file = fileInput.files[0];
      if (!file) return;
      modal.dataset.removeImage = 'false';
      const reader = new FileReader();
      reader.onload = (ev) => {
        previewImg.src = ev.target.result;
        previewWrap.classList.remove('hidden');
      };
      reader.readAsDataURL(file);
    });

    document.getElementById('edit-post-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const postId = Number(document.getElementById('edit-post-id').value);
      const content = document.getElementById('edit-post-content').value.trim();
      const alertBox = document.getElementById('edit-post-alert');
      const saveBtn = document.getElementById('save-edit-post');
      alertBox.classList.add('hidden');

      const formData = new FormData();
      formData.append('content', content);
      if (fileInput.files[0]) {
        formData.append('image', fileInput.files[0]);
      } else if (modal.dataset.removeImage === 'true') {
        formData.append('remove_image', 'true');
      }

      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';

      try {
        const res = await apiRequest(`/posts/${postId}`, {
          method: 'PUT',
          body: formData,
        });
        close();
        showToast('Post updated.', 'success');
        window.dispatchEvent(new CustomEvent('connectify:post-updated', { detail: res.post }));
      } catch (err) {
        alertBox.textContent = err.message;
        alertBox.classList.remove('hidden');
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Changes';
      }
    });
  }

  function openEditPostModal(post) {
    ensureEditPostModal();
    const modal = document.getElementById('edit-post-modal');
    modal.dataset.removeImage = 'false';
    document.getElementById('edit-post-alert').classList.add('hidden');
    document.getElementById('edit-post-id').value = post.id;
    document.getElementById('edit-post-content').value = post.content || '';
    document.getElementById('edit-post-image').value = '';

    const previewWrap = document.getElementById('edit-image-preview');
    const previewImg = document.getElementById('edit-image-preview-img');
    if (post.image_url) {
      previewImg.src = post.image_url;
      previewWrap.classList.remove('hidden');
    } else {
      previewImg.src = '';
      previewWrap.classList.add('hidden');
    }
    modal.classList.remove('hidden');
  }

  function renderCommentHtml(comment) {
    return `
      <div class="comment-item" data-comment-id="${comment.id}">
        <div class="comment-main">
          <a href="/profile.html?id=${comment.user_id}">
            ${renderAvatarHtml(comment, 'avatar-xs')}
          </a>
          <div class="comment-content-wrap">
            <div class="comment-text">
              <a href="/profile.html?id=${comment.user_id}" class="comment-author">${escapeHtml(comment.username)}</a>
              <span>${escapeHtml(comment.content)}</span>
            </div>
            <div class="comment-meta">${timeAgo(comment.created_at)}</div>
          </div>
        </div>
        ${
          comment.is_owner
            ? `<button type="button" class="comment-delete-btn" data-action="delete-comment" data-comment-id="${comment.id}" title="Delete comment">Delete</button>`
            : ''
        }
      </div>
    `;
  }

  function createPostCardElement(post) {
    const article = document.createElement('article');
    article.className = 'card post-card';
    article.dataset.postId = String(post.id);

    const heartOutline = `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
    const heartFilled = `<svg width="23" height="23" viewBox="0 0 24 24" fill="#ef4444" stroke="#ef4444" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
    const commentSvg = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`;

    const comments = Array.isArray(post.comments) ? post.comments : [];

    article.innerHTML = `
      <div class="post-header">
        <div class="post-author">
          <a href="/profile.html?id=${post.user_id}" class="avatar-ring">
            ${renderAvatarHtml(post, 'avatar-sm')}
          </a>
          <div class="post-author-meta">
            <a href="/profile.html?id=${post.user_id}" class="post-author-name">${escapeHtml(post.username)}</a>
            <div class="post-time">${escapeHtml(post.full_name)} · ${timeAgo(post.created_at)}</div>
          </div>
        </div>
        ${
          post.is_owner
            ? `
          <div class="post-menu">
            <button type="button" class="icon-btn" data-action="toggle-menu" aria-label="Post options">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
            </button>
            <div class="post-dropdown hidden">
              <button type="button" class="dropdown-item" data-action="edit-post">Edit post</button>
              <button type="button" class="dropdown-item danger" data-action="delete-post">Delete post</button>
            </div>
          </div>`
            : ''
        }
      </div>

      ${
        post.image_url
          ? `
        <div class="post-media" data-action="double-tap-like">
          <img src="${escapeHtml(post.image_url)}" alt="Post by ${escapeHtml(post.username)}" loading="lazy" />
          <div class="double-tap-heart">
            <svg width="78" height="78" viewBox="0 0 24 24" fill="#ffffff" stroke="none"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
          </div>
        </div>`
          : ''
      }

      <div class="post-body">
        <div class="post-actions">
          <button type="button" class="action-btn ${post.is_liked ? 'liked' : ''}" data-action="toggle-like">
            <span class="like-icon">${post.is_liked ? heartFilled : heartOutline}</span>
            <span class="like-count">${Number(post.likes_count || 0)}</span>
          </button>
          <button type="button" class="action-btn" data-action="focus-comment">
            ${commentSvg}
            <span class="comment-count">${Number(post.comments_count || comments.length)}</span>
          </button>
        </div>

        ${
          post.content
            ? `
          <div class="post-caption">
            <a href="/profile.html?id=${post.user_id}" class="post-caption-author">${escapeHtml(post.username)}</a>${escapeHtml(post.content)}
          </div>`
            : ''
        }

        <div class="comments-section">
          <div class="comments-list">
            ${comments.map(renderCommentHtml).join('')}
          </div>
          <form class="comment-form">
            <input type="text" class="comment-input" maxlength="500" placeholder="Add a comment..." />
            <button type="submit" class="comment-submit" disabled>Post</button>
          </form>
        </div>
      </div>
    `;

    // Wire interactions without reloading the page
    const likeBtn = article.querySelector('[data-action="toggle-like"]');
    const likeIcon = article.querySelector('.like-icon');
    const likeCountEl = article.querySelector('.like-count');
    const commentCountEl = article.querySelector('.comment-count');
    const commentsListEl = article.querySelector('.comments-list');
    const commentForm = article.querySelector('.comment-form');
    const commentInput = article.querySelector('.comment-input');
    const commentSubmit = article.querySelector('.comment-submit');

    let isLiked = Boolean(post.is_liked);
    let likeBusy = false;

    async function performToggleLike(forceLikeOnly = false) {
      if (likeBusy) return;
      if (forceLikeOnly && isLiked) return;
      likeBusy = true;

      try {
        const res = await apiRequest(`/posts/${post.id}/like`, {
          method: isLiked ? 'DELETE' : 'POST',
        });
        isLiked = Boolean(res.is_liked);
        post.is_liked = isLiked;
        post.likes_count = res.likes_count;
        likeBtn.classList.toggle('liked', isLiked);
        likeIcon.innerHTML = isLiked ? heartFilled : heartOutline;
        likeCountEl.textContent = String(res.likes_count);
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        likeBusy = false;
      }
    }

    likeBtn.addEventListener('click', () => performToggleLike(false));

    const mediaEl = article.querySelector('[data-action="double-tap-like"]');
    if (mediaEl) {
      const heartOverlay = mediaEl.querySelector('.double-tap-heart');
      mediaEl.addEventListener('dblclick', () => {
        heartOverlay.classList.add('animate');
        setTimeout(() => heartOverlay.classList.remove('animate'), 550);
        performToggleLike(true);
      });
    }

    article.querySelector('[data-action="focus-comment"]').addEventListener('click', () => {
      commentInput.focus();
    });

    commentInput.addEventListener('input', () => {
      commentSubmit.disabled = commentInput.value.trim().length === 0;
    });

    commentForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const content = commentInput.value.trim();
      if (!content) return;

      commentSubmit.disabled = true;
      try {
        const res = await apiRequest(`/posts/${post.id}/comments`, {
          method: 'POST',
          body: JSON.stringify({ content }),
        });
        commentsListEl.insertAdjacentHTML('beforeend', renderCommentHtml(res.comment));
        commentCountEl.textContent = String(res.comments_count);
        commentInput.value = '';
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        commentSubmit.disabled = commentInput.value.trim().length === 0;
      }
    });

    commentsListEl.addEventListener('click', async (e) => {
      const deleteBtn = e.target.closest('[data-action="delete-comment"]');
      if (!deleteBtn) return;

      const commentId = deleteBtn.dataset.commentId;
      deleteBtn.disabled = true;
      try {
        const res = await apiRequest(`/comments/${commentId}`, { method: 'DELETE' });
        const item = commentsListEl.querySelector(`[data-comment-id="${commentId}"]`);
        if (item) item.remove();
        commentCountEl.textContent = String(res.comments_count);
        showToast('Comment deleted.');
      } catch (err) {
        showToast(err.message, 'error');
        deleteBtn.disabled = false;
      }
    });

    if (post.is_owner) {
      const menuBtn = article.querySelector('[data-action="toggle-menu"]');
      const dropdown = article.querySelector('.post-dropdown');

      menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        dropdown.classList.toggle('hidden');
      });

      document.addEventListener('click', (e) => {
        if (!article.contains(e.target)) {
          dropdown.classList.add('hidden');
        }
      });

      article.querySelector('[data-action="edit-post"]').addEventListener('click', () => {
        dropdown.classList.add('hidden');
        openEditPostModal(post);
      });

      article.querySelector('[data-action="delete-post"]').addEventListener('click', async () => {
        dropdown.classList.add('hidden');
        if (!window.confirm('Delete this post permanently?')) return;
        try {
          await apiRequest(`/posts/${post.id}`, { method: 'DELETE' });
          article.remove();
          showToast('Post deleted.', 'success');
          window.dispatchEvent(new CustomEvent('connectify:post-deleted', { detail: post.id }));
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }

    return article;
  }

  window.ConnectifyPosts = {
    createPostCardElement,
    openEditPostModal,
  };
})();
