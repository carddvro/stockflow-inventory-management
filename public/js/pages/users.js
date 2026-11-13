(async () => {
  const user = await Layout.render({ active: 'users', title: 'Users' });
  if (!user || !Auth.requireRole('admin')) return;

  const rows = document.getElementById('rows');

  async function load() {
    rows.innerHTML = UI.loadingRow(6);
    try {
      const { data } = await Api.get('/api/users');
      rows.innerHTML = data
        .map((u) => {
          const self = u.id === user.id;
          return `
          <tr data-id="${u.id}" data-name="${UI.esc(u.name)}">
            <td data-label="Name" class="fw-semibold">${UI.esc(u.name)} ${self ? '<span class="badge text-bg-light">you</span>' : ''}</td>
            <td data-label="Email">${UI.esc(u.email)}</td>
            <td data-label="Role">
              <select class="form-select form-select-sm w-auto" data-role aria-label="Role" ${self ? 'disabled' : ''}>
                <option value="staff" ${u.role === 'staff' ? 'selected' : ''}>staff</option>
                <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>admin</option>
              </select>
            </td>
            <td data-label="Status">
              <div class="form-check form-switch">
                <input class="form-check-input" type="checkbox" role="switch" data-active ${u.isActive ? 'checked' : ''} ${self ? 'disabled' : ''} aria-label="Active">
                <label class="form-check-label small">${u.isActive ? 'Active' : 'Deactivated'}</label>
              </div>
            </td>
            <td data-label="Joined">${UI.date(u.createdAt, false)}</td>
            <td class="text-end td-actions">
              <button class="btn btn-sm btn-outline-danger" data-action="delete" aria-label="Delete" ${self ? 'disabled' : ''}><i class="bi bi-trash"></i></button>
            </td>
          </tr>`;
        })
        .join('');
    } catch (err) {
      rows.innerHTML = UI.emptyRow(6, err.message);
    }
  }

  rows.addEventListener('change', async (e) => {
    const tr = e.target.closest('tr');
    const id = Number(tr.dataset.id);
    try {
      if (e.target.matches('[data-role]')) {
        await Api.patch(`/api/users/${id}`, { role: e.target.value });
        UI.toast(`${tr.dataset.name} is now ${e.target.value}`);
      } else if (e.target.matches('[data-active]')) {
        await Api.patch(`/api/users/${id}`, { isActive: e.target.checked });
        UI.toast(`${tr.dataset.name} ${e.target.checked ? 'activated' : 'deactivated'}`);
        load();
      }
    } catch (err) {
      UI.toast(err.message, 'danger');
      load();
    }
  });

  rows.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action="delete"]');
    if (!btn) return;
    const tr = btn.closest('tr');
    if (!(await UI.confirm(`Delete account "${tr.dataset.name}"? Their sales and movements are kept without an author.`))) return;
    try {
      await Api.del(`/api/users/${tr.dataset.id}`);
      UI.toast('Account deleted');
      load();
    } catch (err) {
      UI.toast(err.message, 'danger');
    }
  });

  load();
})();
