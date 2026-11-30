(function () {
  const { apiRequest, requireAuth, renderAvatarHtml, showToast } = window.ConnectifyAPI;
  const { initAppShell } = window.ConnectifyNav;

  if (!requireAuth()) return;

  const form = document.getElementById('edit-profile-form');
  const alertBox = document.getElementById('edit-profile-alert');
  const avatarPreview = document.getElementById('edit-avatar-preview');
  const avatarUsername = document.getElementById('edit-avatar-username');
  const avatarInput = document.getElementById('edit-avatar-input');
  const removeAvatarBtn = document.getElementById('remove-avatar-btn');
  const fullNameInput = document.getElementById('edit-fullname');
  const usernameInput = document.getElementById('edit-username');
  const locationInput = document.getElementById('edit-location');
  const bioInput = document.getElementById('edit-bio');
  const bioCounter = document.getElementById('bio-counter');
  const saveBtn = document.getElementById('save-profile-btn');

  let removeAvatar = false;
  let loadedUser = null;

  function updateBioCounter() {
    bioCounter.textContent = `${bioInput.value.length}/300`;
  }

  bioInput.addEventListener('input', updateBioCounter);

  avatarInput.addEventListener('change', () => {
    const file = avatarInput.files[0];
    if (!file) return;
    removeAvatar = false;
    const reader = new FileReader();
    reader.onload = (ev) => {
      avatarPreview.innerHTML = `<div class="avatar avatar-lg"><img src="${ev.target.result}" alt="Preview"></div>`;
    };
    reader.readAsDataURL(file);
  });

  removeAvatarBtn.addEventListener('click', () => {
    removeAvatar = true;
    avatarInput.value = '';
    avatarPreview.innerHTML = renderAvatarHtml({ ...loadedUser, profile_picture: '' }, 'avatar-lg');
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox.className = 'form-alert hidden';

    const formData = new FormData();
    formData.append('full_name', fullNameInput.value.trim());
    formData.append('username', usernameInput.value.trim());
    formData.append('location', locationInput.value.trim());
    formData.append('bio', bioInput.value.trim());

    if (avatarInput.files[0]) {
      formData.append('profile_picture', avatarInput.files[0]);
    } else if (removeAvatar) {
      formData.append('remove_avatar', 'true');
    }

    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      const res = await apiRequest('/users/profile', {
        method: 'PUT',
        body: formData,
      });
      localStorage.setItem('connectify_user', JSON.stringify(res.user));
      showToast('Profile updated successfully!', 'success');
      setTimeout(() => {
        window.location.href = '/profile.html';
      }, 500);
    } catch (err) {
      alertBox.className = 'form-alert error';
      alertBox.textContent = err.message;
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save Changes';
    }
  });

  (async function bootstrap() {
    const me = await initAppShell();
    if (!me) return;
    loadedUser = me;
    avatarPreview.innerHTML = renderAvatarHtml(me, 'avatar-lg');
    avatarUsername.textContent = `@${me.username}`;
    fullNameInput.value = me.full_name || '';
    usernameInput.value = me.username || '';
    locationInput.value = me.location || '';
    bioInput.value = me.bio || '';
    updateBioCounter();
  })();
})();
