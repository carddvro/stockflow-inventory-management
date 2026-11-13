(async () => {
  const user = await Layout.render({ active: 'products', title: 'Products' });
  if (!user) return;

  const $ = (id) => document.getElementById(id);
  const filtersForm = $('filters');
  const body = $('products-body');
  const modalEl = $('product-modal');
  const modal = new bootstrap.Modal(modalEl);
  const form = $('product-form');
  const historyModal = new bootstrap.Modal($('history-modal'));

  const state = { page: 1, limit: 10, editingId: null };
  let categories = [];
  let suppliers = [];

  // ---------- Initial data: categories + suppliers for the selects ----------
  async function loadLookups() {
    const [c, s] = await Promise.all([Api.get('/api/categories'), Api.get('/api/suppliers')]);
    categories = c.data;
    suppliers = s.data;
    const catOptions = categories.map((x) => `<option value="${x.id}">${UI.esc(x.name)}</option>`).join('');
    const supOptions = suppliers.map((x) => `<option value="${x.id}">${UI.esc(x.name)}</option>`).join('');
    $('categoryId').insertAdjacentHTML('beforeend', catOptions);
    $('supplierId').insertAdjacentHTML('beforeend', supOptions);
    $('f-category').insertAdjacentHTML('beforeend', catOptions);
    $('f-supplier').insertAdjacentHTML('beforeend', supOptions);
  }

  // Pre-fill filters from the URL (e.g. /products.html?lowStock=true&search=EL-001)
  function applyUrlParams() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('search')) $('search').value = params.get('search');
    if (params.get('lowStock') === 'true') $('lowStock').checked = true;
    if (params.get('categoryId')) $('categoryId').value = params.get('categoryId');
  }

  // ---------- Listing ----------
  async function load() {
    body.innerHTML = UI.loadingRow(8);
    const [sort, order] = $('sort').value.split(':');
    const query = UI.qs({
      search: $('search').value.trim(),
      categoryId: $('categoryId').value,
      supplierId: $('supplierId').value,
      lowStock: $('lowStock').checked,
      sort,
      order,
      page: state.page,
      limit: state.limit,
    });
    try {
      const { data, meta } = await Api.get(`/api/products${query}`);
      render(data);
      $('result-info').textContent = meta.total
        ? `Showing ${(meta.page - 1) * meta.limit + 1}–${Math.min(meta.page * meta.limit, meta.total)} of ${meta.total} products`
        : 'No products match the filters';
      UI.pagination($('pagination'), meta, (p) => {
        state.page = p;
        load();
      });
    } catch (err) {
      body.innerHTML = UI.emptyRow(8, err.message);
    }
  }

  function render(products) {
    if (!products.length) {
      body.innerHTML = UI.emptyRow(8, 'No products found');
      return;
    }
    body.innerHTML = products
      .map(
        (p) => `
        <tr data-id="${p.id}">
          <td data-label="Product">
            <div class="d-flex align-items-center gap-2">
              ${p.imageUrl ? `<img src="${UI.esc(p.imageUrl)}" alt="" class="product-thumb" loading="lazy">` : '<span class="product-thumb d-inline-flex align-items-center justify-content-center text-muted"><i class="bi bi-image"></i></span>'}
              <div><div class="fw-semibold">${UI.esc(p.name)}</div><div class="small text-muted">${UI.esc(p.sku)}</div></div>
            </div>
          </td>
          <td data-label="Category">${UI.esc(p.categoryName)}</td>
          <td data-label="Supplier">${UI.esc(p.supplierName || '—')}</td>
          <td data-label="Cost" class="text-end">${UI.money(p.costPrice)}</td>
          <td data-label="Price" class="text-end">${UI.money(p.salePrice)}</td>
          <td data-label="Stock" class="text-end">${p.quantity} <span class="text-muted small">/ ${p.reorderLevel}</span></td>
          <td data-label="Status">${UI.stockBadge(p)}</td>
          <td class="text-end td-actions text-nowrap">
            <button class="btn btn-sm btn-outline-secondary" data-action="history" title="Stock history" aria-label="Stock history"><i class="bi bi-clock-history"></i></button>
            <button class="btn btn-sm btn-outline-primary" data-action="edit" title="Edit" aria-label="Edit"><i class="bi bi-pencil"></i></button>
            <button class="btn btn-sm btn-outline-danger" data-action="delete" title="Delete" aria-label="Delete"><i class="bi bi-trash"></i></button>
          </td>
        </tr>`,
      )
      .join('');
  }

  // ---------- Filters ----------
  const reload = () => {
    state.page = 1;
    load();
  };
  $('search').addEventListener('input', UI.debounce(reload, 350));
  ['categoryId', 'supplierId', 'sort', 'lowStock'].forEach((id) => $(id).addEventListener('change', reload));
  filtersForm.addEventListener('submit', (e) => e.preventDefault());

  // ---------- Add / edit ----------
  $('add-btn').addEventListener('click', () => openForm());

  function openForm(product = null) {
    UI.clearFieldErrors(form);
    form.reset();
    $('form-alert').classList.add('d-none');
    state.editingId = product ? product.id : null;
    $('product-modal-title').textContent = product ? `Edit ${product.sku}` : 'Add product';
    // Quantity is managed through stock movements once a product exists.
    $('f-quantity').closest('.col-6').classList.toggle('d-none', !!product);
    if (product) {
      $('f-sku').value = product.sku;
      $('f-name').value = product.name;
      $('f-category').value = product.categoryId;
      $('f-supplier').value = product.supplierId || '';
      $('f-cost').value = product.costPrice;
      $('f-price').value = product.salePrice;
      $('f-reorder').value = product.reorderLevel;
      $('f-image').value = product.imageUrl || '';
      $('f-description').value = product.description || '';
    }
    modal.show();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    $('form-alert').classList.add('d-none');
    if (!UI.validateForm(form)) return;

    const data = UI.formData(form);
    if (state.editingId) delete data.quantity;
    if (!data.supplierId) data.supplierId = null;

    UI.busy($('save-btn'), true);
    try {
      if (state.editingId) {
        await Api.put(`/api/products/${state.editingId}`, data);
        UI.toast('Product updated');
      } else {
        await Api.post('/api/products', data);
        UI.toast('Product created');
      }
      modal.hide();
      load();
    } catch (err) {
      const inline = UI.setFieldErrors(form, err.details);
      if (!inline) {
        $('form-alert').textContent = err.message;
        $('form-alert').classList.remove('d-none');
      }
    } finally {
      UI.busy($('save-btn'), false);
    }
  });

  // Broken image URLs: hide the <img> (error events do not bubble, so capture).
  body.addEventListener(
    'error',
    (e) => {
      if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden';
    },
    true,
  );

  // ---------- Row actions (event delegation) ----------
  body.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = Number(btn.closest('tr').dataset.id);
    const action = btn.dataset.action;

    if (action === 'edit') {
      const { data } = await Api.get(`/api/products/${id}`);
      openForm(data);
    } else if (action === 'delete') {
      const name = btn.closest('tr').querySelector('.fw-semibold').textContent;
      const ok = await UI.confirm(`Delete "${name}"? This cannot be undone.`);
      if (!ok) return;
      try {
        await Api.del(`/api/products/${id}`);
        UI.toast('Product deleted');
        load();
      } catch (err) {
        UI.toast(err.message, 'danger');
      }
    } else if (action === 'history') {
      showHistory(id);
    }
  });

  async function showHistory(id) {
    const historyBody = $('history-body');
    historyBody.innerHTML = UI.loadingRow(5);
    historyModal.show();
    try {
      const [{ data: product }, { data: rows }] = await Promise.all([
        Api.get(`/api/products/${id}`),
        Api.get(`/api/products/${id}/movements`),
      ]);
      $('history-title').textContent = `Stock history · ${product.name}`;
      if (!rows.length) {
        historyBody.innerHTML = UI.emptyRow(5, 'No movements yet');
        return;
      }
      const typeBadge = { IN: 'text-bg-success', OUT: 'text-bg-danger', ADJUST: 'text-bg-secondary' };
      historyBody.innerHTML = rows
        .map(
          (m) => `
          <tr>
            <td>${UI.date(m.createdAt)}</td>
            <td><span class="badge ${typeBadge[m.type]}">${m.type}</span></td>
            <td class="text-end">${m.type === 'OUT' ? '-' : m.type === 'IN' ? '+' : ''}${m.quantity}</td>
            <td>${UI.esc(m.note || '')}</td>
            <td>${UI.esc(m.userName || '—')}</td>
          </tr>`,
        )
        .join('');
    } catch (err) {
      historyBody.innerHTML = UI.emptyRow(5, err.message);
    }
  }

  // ---------- Go ----------
  try {
    await loadLookups();
    applyUrlParams();
    await load();
  } catch (err) {
    UI.toast(err.message, 'danger');
  }
})();
