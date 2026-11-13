(() => {
  if (Api.getToken()) {
    window.location.replace('/');
    return;
  }

  const form = document.getElementById('register-form');
  const alertBox = document.getElementById('alert');
  const submitBtn = document.getElementById('submit-btn');
  const password = document.getElementById('password');
  const confirm = document.getElementById('confirm');

  // Custom rule: confirm must equal password (checked by the constraint API)
  const syncConfirm = () => {
    confirm.setCustomValidity(confirm.value && confirm.value !== password.value ? 'mismatch' : '');
  };
  password.addEventListener('input', syncConfirm);
  confirm.addEventListener('input', syncConfirm);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox.classList.add('d-none');
    syncConfirm();
    if (!UI.validateForm(form)) return;

    UI.busy(submitBtn, true);
    try {
      const { name, email, password: pw } = UI.formData(form);
      const { token } = await Api.post('/api/auth/register', { name, email, password: pw });
      Api.setToken(token);
      window.location.href = '/';
    } catch (err) {
      const inline = UI.setFieldErrors(form, err.details);
      if (!inline) {
        alertBox.className = 'alert alert-danger';
        alertBox.textContent = err.message;
      }
      UI.busy(submitBtn, false);
    }
  });
})();
