(function () {
  const { apiRequest, setSession, redirectIfAuthenticated } = window.ConnectifyAPI;

  redirectIfAuthenticated();

  document.querySelectorAll('.password-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.toggleTarget);
      if (!target) return;
      const isPassword = target.type === 'password';
      target.type = isPassword ? 'text' : 'password';
      btn.textContent = isPassword ? 'Hide' : 'Show';
    });
  });

  const alertBox = document.getElementById('auth-alert');

  function showError(msg) {
    if (!alertBox) return;
    alertBox.textContent = msg;
    alertBox.classList.remove('hidden');
  }

  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      alertBox.classList.add('hidden');

      const identifier = document.getElementById('login-identifier').value.trim();
      const password = document.getElementById('login-password').value;
      const submitBtn = document.getElementById('login-submit');

      submitBtn.disabled = true;
      submitBtn.textContent = 'Logging in...';

      try {
        const res = await apiRequest('/auth/login', {
          method: 'POST',
          skipAuthRedirect: true,
          body: JSON.stringify({ identifier, password }),
        });
        setSession(res.token, res.user);
        window.location.href = '/index.html';
      } catch (err) {
        showError(err.message);
        submitBtn.disabled = false;
        submitBtn.textContent = 'Log In';
      }
    });
  }

  const registerForm = document.getElementById('register-form');
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      alertBox.classList.add('hidden');

      const full_name = document.getElementById('reg-fullname').value.trim();
      const username = document.getElementById('reg-username').value.trim();
      const email = document.getElementById('reg-email').value.trim();
      const location = document.getElementById('reg-location').value.trim();
      const password = document.getElementById('reg-password').value;
      const submitBtn = document.getElementById('register-submit');

      submitBtn.disabled = true;
      submitBtn.textContent = 'Creating account...';

      try {
        const res = await apiRequest('/auth/register', {
          method: 'POST',
          skipAuthRedirect: true,
          body: JSON.stringify({ full_name, username, email, location, password }),
        });
        setSession(res.token, res.user);
        window.location.href = '/index.html';
      } catch (err) {
        showError(err.message);
        submitBtn.disabled = false;
        submitBtn.textContent = 'Sign Up';
      }
    });
  }
})();
