(async () => {
  const user = await Layout.render({ active: 'sales', title: 'Sales' });
  if (!user) return;

  const $ = (id) => document.getElementById(id);
  const rows = $('rows');
  const detailModal = new bootstrap.Modal($('detail-modal'));
  const state = { page: 1, limit: 10 };
  let products = [];
  const cart = new Map(); // productId -> quantity

  // ---------- Products for the picker ----------
  async function loadProducts() {
    const { data } = await Api.get('/api/products?limit=100&sort=name');
    products = data;
    $('i-product').insertAdjacentHTML(
      'beforeend',
      data
        .map((p) => `<option value="${p.id}" ${p.quantity === 0 ? 'disabled' : ''}>${UI.esc(p.sku)} · ${UI.esc(p.name)} (${p.quantity} left)</option>`)
        .join(''),
    );
  }

  $('i-product').addEventListener('change', () => {
    const p = products.find((x) => x.id === Number($('i-product').value));
    $('i-stock').textContent = p ? `${UI.money(p.salePrice)} each · ${p.quantity} in stock` : '';
  });

  // ---------- Cart ----------
  $('add-item-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.target;
    if (!UI.validateForm(form)) return;
    const pid = Number($('i-product').value);
    const qty = Number($('i-qty').value);
    const p = products.find((x) => x.id === pid);
    const already = cart.get(pid) || 0;
    if (already + qty > p.quantity) {
      UI.toast(`Only ${p.quantity} × ${p.name} in stock`, 'warning');
      return;
    }
    cart.set(pid, already + qty);
    form.classList.remove('was-validated');
    $('i-qty').value = 1;
    renderCart();
  });

  function renderCart() {
    const body = $('cart-body');
    let total = 0;
    if (cart.size === 0) {
      body.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-3">Cart is empty</td></tr>';
    } else {
      body.innerHTML = [...cart.entries()]
        .map(([pid, qty]) => {
          const p = products.find((x) => x.id === pid);
          const line = p.salePrice * qty;
          total += line;
          return `
            <tr data-id="${pid}">
              <td>${UI.esc(p.name)}<div class="small text-muted">${UI.esc(p.sku)}</div></td>
              <td class="text-end">${qty}</td>
              <td class="text-end">${UI.money(p.salePrice)}</td>
              <td class="text-end">${UI.money(line)}</td>
              <td class="text-end"><button class="btn btn-sm btn-link text-danger p-0" data-remove aria-label="Remove"><i class="bi bi-x-circle"></i></button></td>
            </tr>`;
        })
        .join('');
    }
    $('cart-total').textContent = UI.money(total);
    $('checkout-btn').disabled = cart.size === 0;
  }

  $('cart-body').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove]');
    if (!btn) return;
    cart.delete(Number(btn.closest('tr').dataset.id));
    renderCart();
  });

  // ---------- Checkout ----------
  $('sale-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (cart.size === 0) return;
    $('sale-alert').classList.add('d-none');
    UI.busy($('checkout-btn'), true);
    try {
      const payload = {
        customerName: $('customerName').value.trim(),
        items: [...cart.entries()].map(([productId, quantity]) => ({ productId, quantity })),
      };
      const { data } = await Api.post('/api/sales', payload);
      UI.toast(`Sale #${data.id} completed: ${UI.money(data.totalAmount)}`);
      cart.clear();
      renderCart();
      $('customerName').value = '';
      // Refresh stock levels in the picker and the list
      $('i-product').innerHTML = '<option value="">Choose…</option>';
      await loadProducts();
      $('i-stock').textContent = '';
      state.page = 1;
      load();
      showDetail(data.id);
    } catch (err) {
      const msg = err.details && err.details.length ? err.details.map((d) => d.message).join('; ') : err.message;
      $('sale-alert').textContent = msg;
      $('sale-alert').classList.remove('d-none');
    } finally {
      UI.busy($('checkout-btn'), false);
      $('checkout-btn').disabled = cart.size === 0;
    }
  });

  // ---------- List ----------
  async function load() {
    rows.innerHTML = UI.loadingRow(7);
    const query = UI.qs({ from: $('from').value, to: $('to').value, page: state.page, limit: state.limit });
    try {
      const { data, meta } = await Api.get(`/api/sales${query}`);
      rows.innerHTML = data.length
        ? data
            .map(
              (s) => `
              <tr data-id="${s.id}">
                <td data-label="#"><a href="#" class="text-decoration-none fw-semibold" data-action="view">#${s.id}</a></td>
                <td data-label="Date">${UI.date(s.createdAt)}</td>
                <td data-label="Customer">${UI.esc(s.customerName || 'Walk-in')}</td>
                <td data-label="Sold by">${UI.esc(s.userName || '—')}</td>
                <td data-label="Items" class="text-end">${s.itemCount}</td>
                <td data-label="Total" class="text-end fw-semibold">${UI.money(s.totalAmount)}</td>
                <td class="text-end td-actions text-nowrap">
                  <button class="btn btn-sm btn-outline-secondary" data-action="view" aria-label="View"><i class="bi bi-eye"></i></button>
                  ${Auth.isAdmin() ? '<button class="btn btn-sm btn-outline-danger" data-action="delete" aria-label="Cancel sale" title="Cancel sale and restore stock"><i class="bi bi-arrow-counterclockwise"></i></button>' : ''}
                </td>
              </tr>`,
            )
            .join('')
        : UI.emptyRow(7, 'No sales in this period');
      $('result-info').textContent = `${meta.total} sale(s)`;
      UI.pagination($('pagination'), meta, (p) => {
        state.page = p;
        load();
      });
    } catch (err) {
      rows.innerHTML = UI.emptyRow(7, err.message);
    }
  }

  ['from', 'to'].forEach((id) =>
    $(id).addEventListener('change', () => {
      state.page = 1;
      load();
    }),
  );
  $('clear-dates').addEventListener('click', () => {
    $('from').value = '';
    $('to').value = '';
    state.page = 1;
    load();
  });

  rows.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    e.preventDefault();
    const id = Number(el.closest('tr').dataset.id);
    if (el.dataset.action === 'view') showDetail(id);
    else if (el.dataset.action === 'delete') {
      if (!(await UI.confirm(`Cancel sale #${id}? The sold quantities will be returned to stock.`, { okText: 'Cancel sale' }))) return;
      try {
        await Api.del(`/api/sales/${id}`);
        UI.toast('Sale cancelled, stock restored');
        $('i-product').innerHTML = '<option value="">Choose…</option>';
        await loadProducts();
        load();
      } catch (err) {
        UI.toast(err.message, 'danger');
      }
    }
  });

  async function showDetail(id) {
    try {
      const { data: s } = await Api.get(`/api/sales/${id}`);
      $('detail-title').textContent = `Sale #${s.id}`;
      $('detail-meta').innerHTML = `
        <dt class="col-sm-3">Date</dt><dd class="col-sm-9">${UI.date(s.createdAt)}</dd>
        <dt class="col-sm-3">Customer</dt><dd class="col-sm-9">${UI.esc(s.customerName || 'Walk-in customer')}</dd>
        <dt class="col-sm-3">Sold by</dt><dd class="col-sm-9">${UI.esc(s.userName || '—')}</dd>`;
      $('detail-items').innerHTML = s.items
        .map(
          (i) => `<tr><td>${UI.esc(i.sku)}</td><td>${UI.esc(i.productName)}</td><td class="text-end">${i.quantity}</td><td class="text-end">${UI.money(i.unitPrice)}</td><td class="text-end">${UI.money(i.lineTotal)}</td></tr>`,
        )
        .join('');
      $('detail-total').textContent = UI.money(s.totalAmount);
      detailModal.show();
    } catch (err) {
      UI.toast(err.message, 'danger');
    }
  }

  $('print-btn').addEventListener('click', () => window.print());

  try {
    await loadProducts();
    await load();
    const open = new URLSearchParams(window.location.search).get('open');
    if (open) showDetail(Number(open));
  } catch (err) {
    UI.toast(err.message, 'danger');
  }
})();
