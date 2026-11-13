(async () => {
  const user = await Layout.render({ active: 'stock', title: 'Stock movements' });
  if (!user) return;

  const $ = (id) => document.getElementById(id);
  const form = $('form');
  const rows = $('rows');
  const state = { page: 1, limit: 15 };
  let products = [];

  const HELP = {
    IN: 'Goods received from a supplier. Quantity is added to stock.',
    OUT: 'Goods removed (damaged, lost, internal use). Quantity is subtracted.',
    ADJUST: 'Stock-take: set the exact quantity currently on the shelf.',
  };

  async function loadProducts() {
    // 100 is the API maximum per page; enough for this coursework data set.
    const { data } = await Api.get('/api/products?limit=100&sort=name');
    products = data;
    const options = data.map((p) => `<option value="${p.id}">${UI.esc(p.sku)} · ${UI.esc(p.name)}</option>`).join('');
    $('f-product').insertAdjacentHTML('beforeend', options);
    $('filter-product').insertAdjacentHTML('beforeend', options);
  }

  function updateHelp() {
    const type = form.type.value;
    $('type-help').textContent = HELP[type];
    $('qty-label').textContent = type === 'ADJUST' ? 'New quantity on hand *' : 'Quantity *';
    $('f-quantity').min = type === 'ADJUST' ? 0 : 1;
  }

  function updateCurrentStock() {
    const p = products.find((x) => x.id === Number($('f-product').value));
    $('current-stock').textContent = p ? `Currently in stock: ${p.quantity} (reorder level ${p.reorderLevel})` : '';
  }

  form.querySelectorAll('input[name="type"]').forEach((r) => r.addEventListener('change', updateHelp));
  $('f-product').addEventListener('change', updateCurrentStock);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    $('form-alert').classList.add('d-none');
    if (!UI.validateForm(form)) return;
    UI.busy($('save-btn'), true);
    try {
      const { data } = await Api.post('/api/stock-movements', UI.formData(form));
      UI.toast(`Saved. ${data.product.name} now has ${data.product.quantity} in stock`);
      const idx = products.findIndex((p) => p.id === data.product.id);
      if (idx >= 0) products[idx] = data.product;
      form.reset();
      updateHelp();
      updateCurrentStock();
      state.page = 1;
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

  async function load() {
    rows.innerHTML = UI.loadingRow(6);
    const query = UI.qs({
      type: $('filter-type').value,
      productId: $('filter-product').value,
      page: state.page,
      limit: state.limit,
    });
    try {
      const { data, meta } = await Api.get(`/api/stock-movements${query}`);
      const typeBadge = { IN: 'text-bg-success', OUT: 'text-bg-danger', ADJUST: 'text-bg-secondary' };
      rows.innerHTML = data.length
        ? data
            .map(
              (m) => `
              <tr>
                <td data-label="Date">${UI.date(m.createdAt)}</td>
                <td data-label="Product"><span class="fw-semibold">${UI.esc(m.productName)}</span><div class="small text-muted">${UI.esc(m.sku)}</div></td>
                <td data-label="Type"><span class="badge ${typeBadge[m.type]}">${m.type}</span></td>
                <td data-label="Qty" class="text-end">${m.type === 'OUT' ? '-' : m.type === 'IN' ? '+' : m.quantity > 0 ? '+' : ''}${m.quantity}</td>
                <td data-label="Note" class="text-muted">${UI.esc(m.note || '—')}</td>
                <td data-label="By">${UI.esc(m.userName || '—')}</td>
              </tr>`,
            )
            .join('')
        : UI.emptyRow(6, 'No movements found');
      $('result-info').textContent = `${meta.total} movement(s)`;
      UI.pagination($('pagination'), meta, (p) => {
        state.page = p;
        load();
      });
    } catch (err) {
      rows.innerHTML = UI.emptyRow(6, err.message);
    }
  }

  ['filter-type', 'filter-product'].forEach((id) =>
    $(id).addEventListener('change', () => {
      state.page = 1;
      load();
    }),
  );

  try {
    await loadProducts();
    const preselect = new URLSearchParams(window.location.search).get('productId');
    if (preselect) {
      $('f-product').value = preselect;
      updateCurrentStock();
    }
    updateHelp();
    await load();
  } catch (err) {
    UI.toast(err.message, 'danger');
  }
})();
