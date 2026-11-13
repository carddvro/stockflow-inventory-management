(() => {
  // Already logged in? Go straight to the dashboard.
  if (Api.getToken()) {
    window.location.replace('/');
    return;
  }

  const form = document.getElementById('login-form');
  const alertBox = document.getElementById('alert');
  const submitBtn = document.getElementById('submit-btn');

  if (new URLSearchParams(window.location.search).get('expired')) {
    showAlert('Your session has expired. Please sign in again.', 'warning');
  }
  if (new URLSearchParams(window.location.search).get('registered')) {
    showAlert('Account created. You can sign in now.', 'success');
  }

  function showAlert(message, type = 'danger') {
    alertBox.className = `alert alert-${type}`;
    alertBox.textContent = message;
  }

  document.getElementById('toggle-pw').addEventListener('click', () => {
    const input = document.getElementById('password');
    input.type = input.type === 'password' ? 'text' : 'password';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox.classList.add('d-none');
    if (!UI.validateForm(form)) return; // client-side validation first

    UI.busy(submitBtn, true);
    try {
      const { token } = await Api.post('/api/auth/login', UI.formData(form));
      Api.setToken(token);
      window.location.href = '/';
    } catch (err) {
      showAlert(err.message);
      UI.busy(submitBtn, false);
    }
  });
})();
