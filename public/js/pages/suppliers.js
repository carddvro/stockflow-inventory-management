(async () => {
  const user = await Layout.render({ active: 'suppliers', title: 'Suppliers' });
  if (!user) return;

  const $ = (id) => document.getElementById(id);
  const rows = $('rows');
  const modal = new bootstrap.Modal($('modal'));
  const form = $('form');
  const isAdmin = Auth.isAdmin();
  let editingId = null;
  let cache = [];

  if (isAdmin) $('add-btn').classList.remove('d-none');
  else document.querySelectorAll('.admin-only').forEach((el) => el.classList.add('d-none'));

  async function load() {
    rows.innerHTML = UI.loadingRow(7);
    try {
      const { data } = await Api.get('/api/suppliers');
      cache = data;
      if (!data.length) {
        rows.innerHTML = UI.emptyRow(7, 'No suppliers yet');
        return;
      }
      rows.innerHTML = data
        .map(
          (s) => `
          <tr data-id="${s.id}">
            <td data-label="Name" class="fw-semibold">${UI.esc(s.name)}</td>
            <td data-label="Contact">${UI.esc(s.contactPerson || '—')}</td>
            <td data-label="Phone">${UI.esc(s.phone || '—')}</td>
            <td data-label="Email">${s.email ? `<a href="mailto:${UI.esc(s.email)}">${UI.esc(s.email)}</a>` : '—'}</td>
            <td data-label="Address" class="text-muted">${UI.esc(s.address || '—')}</td>
            <td data-label="Products" class="text-end"><a href="/products.html?supplierId=${s.id}" class="badge text-bg-light text-decoration-none">${s.productCount}</a></td>
            ${
              isAdmin
                ? `<td class="text-end td-actions text-nowrap">
                     <button class="btn btn-sm btn-outline-primary" data-action="edit" aria-label="Edit"><i class="bi bi-pencil"></i></button>
                     <button class="btn btn-sm btn-outline-danger" data-action="delete" aria-label="Delete"><i class="bi bi-trash"></i></button>
                   </td>`
                : ''
            }
          </tr>`,
        )
        .join('');
    } catch (err) {
      rows.innerHTML = UI.emptyRow(7, err.message);
    }
  }

  function openForm(s = null) {
    UI.clearFieldErrors(form);
    form.reset();
    $('form-alert').classList.add('d-none');
    editingId = s ? s.id : null;
    $('modal-title').textContent = s ? 'Edit supplier' : 'Add supplier';
    if (s) {
      $('f-name').value = s.name;
      $('f-contact').value = s.contactPerson || '';
      $('f-phone').value = s.phone || '';
      $('f-email').value = s.email || '';
      $('f-address').value = s.address || '';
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
      if (editingId) await Api.put(`/api/suppliers/${editingId}`, data);
      else await Api.post('/api/suppliers', data);
      UI.toast(editingId ? 'Supplier updated' : 'Supplier created');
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
    const id = Number(btn.closest('tr').dataset.id);
    const supplier = cache.find((s) => s.id === id);
    if (btn.dataset.action === 'edit') openForm(supplier);
    else if (btn.dataset.action === 'delete') {
      if (!(await UI.confirm(`Delete supplier "${supplier.name}"? Its products will keep existing without a supplier.`))) return;
      try {
        await Api.del(`/api/suppliers/${id}`);
        UI.toast('Supplier deleted');
        load();
      } catch (err) {
        UI.toast(err.message, 'danger');
      }
    }
  });

  load();
})();
