(async () => {
  const user = await Layout.render({ active: 'profile', title: 'My profile' });
  if (!user) return;

  const $ = (id) => document.getElementById(id);
  $('p-name').textContent = user.name;
  $('p-email').textContent = user.email;
  $('p-role').innerHTML = `<span class="badge ${user.role === 'admin' ? 'text-bg-primary' : 'text-bg-secondary'}">${UI.esc(user.role)}</span>`;

  const form = $('form');
  const newPw = $('newPassword');
  const confirm = $('confirm');
  const syncConfirm = () => confirm.setCustomValidity(confirm.value && confirm.value !== newPw.value ? 'mismatch' : '');
  newPw.addEventListener('input', syncConfirm);
  confirm.addEventListener('input', syncConfirm);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    $('form-alert').classList.add('d-none');
    syncConfirm();
    if (!UI.validateForm(form)) return;
    UI.busy($('save-btn'), true);
    try {
      const { currentPassword, newPassword } = UI.formData(form);
      await Api.put('/api/auth/password', { currentPassword, newPassword });
      UI.toast('Password updated');
      form.reset();
      form.classList.remove('was-validated');
    } catch (err) {
      if (!UI.setFieldErrors(form, err.details)) {
        $('form-alert').textContent = err.message;
        $('form-alert').classList.remove('d-none');
      }
    } finally {
      UI.busy($('save-btn'), false);
    }
  });
})();
