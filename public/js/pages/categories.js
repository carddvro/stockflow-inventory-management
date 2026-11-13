(async () => {
  const user = await Layout.render({ active: 'categories', title: 'Categories' });
  if (!user) return;

  const $ = (id) => document.getElementById(id);
  const rows = $('rows');
  const modal = new bootstrap.Modal($('modal'));
  const form = $('form');
  let editingId = null;

  async function load() {
    rows.innerHTML = UI.loadingRow(5);
    try {
      const { data } = await Api.get('/api/categories');
      if (!data.length) {
        rows.innerHTML = UI.emptyRow(5, 'No categories yet');
        return;
      }
      rows.innerHTML = data
        .map(
          (c) => `
          <tr data-id="${c.id}" data-name="${UI.esc(c.name)}" data-description="${UI.esc(c.description || '')}">
            <td data-label="Name" class="fw-semibold">${UI.esc(c.name)}</td>
            <td data-label="Description" class="text-muted">${UI.esc(c.description || '—')}</td>
            <td data-label="Products" class="text-end"><a href="/products.html?categoryId=${c.id}" class="badge text-bg-light text-decoration-none">${c.productCount}</a></td>
            <td data-label="Created">${UI.date(c.createdAt, false)}</td>
            <td class="text-end td-actions text-nowrap">
              <button class="btn btn-sm btn-outline-primary" data-action="edit" aria-label="Edit"><i class="bi bi-pencil"></i></button>
              <button class="btn btn-sm btn-outline-danger" data-action="delete" aria-label="Delete" ${c.productCount ? 'disabled title="Category has products"' : ''}><i class="bi bi-trash"></i></button>
            </td>
          </tr>`,
        )
        .join('');
    } catch (err) {
      rows.innerHTML = UI.emptyRow(5, err.message);
    }
  }

  function openForm(data = null) {
    UI.clearFieldErrors(form);
    form.reset();
    $('form-alert').classList.add('d-none');
    editingId = data ? data.id : null;
    $('modal-title').textContent = data ? 'Edit category' : 'Add category';
    if (data) {
      $('f-name').value = data.name;
      $('f-description').value = data.description;
    }
    modal.show();
  }

  $('add-btn').addEventListener('click', () => openForm());

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!UI.validateForm(form)) return;
    UI.busy($('save-btn'), true);
    try {
      const data = UI.formData(form);
      if (editingId) await Api.put(`/api/categories/${editingId}`, data);
      else await Api.post('/api/categories', data);
      UI.toast(editingId ? 'Category updated' : 'Category created');
      modal.hide();
      load();
    } catch (err) {
      if (!UI.setFieldErrors(form, err.details)) {
        $('form-alert').textContent = err.message;
        $('form-alert').classList.remove('d-none');
      }
    } finally {
      UI.busy($('save-btn'), false);
    }
  });

  rows.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const tr = btn.closest('tr');
    const id = Number(tr.dataset.id);
    if (btn.dataset.action === 'edit') {
      openForm({ id, name: tr.dataset.name, description: tr.dataset.description });
    } else if (btn.dataset.action === 'delete') {
      if (!(await UI.confirm(`Delete category "${tr.dataset.name}"?`))) return;
      try {
        await Api.del(`/api/categories/${id}`);
        UI.toast('Category deleted');
        load();
      } catch (err) {
        UI.toast(err.message, 'danger');
      }
    }
  });

  load();
})();
