(async () => {
  const user = await Layout.render({ active: 'dashboard', title: 'Dashboard' });
  if (!user) return;

  const $ = (id) => document.getElementById(id);

  try {
    // All four requests run in parallel.
    const [summary, trend, byCategory, lowStock, sales] = await Promise.all([
      Api.get('/api/reports/summary'),
      Api.get('/api/reports/sales-trend?days=30'),
      Api.get('/api/reports/stock-by-category'),
      Api.get('/api/products/low-stock'),
      Api.get('/api/sales?limit=5'),
    ]);

    const s = summary.data;
    $('kpi-products').textContent = s.productCount;
    $('kpi-units').textContent = s.unitsInStock;
    $('kpi-value').textContent = UI.money(s.stockValueCost);
    $('kpi-low').textContent = s.lowStockCount;
    $('kpi-today').textContent = UI.money(s.salesToday);
    $('kpi-month').textContent = UI.money(s.salesThisMonth);

    renderTrendChart(trend.data);
    renderCategoryChart(byCategory.data);
    renderLowStock(lowStock.data.slice(0, 8));
    renderRecentSales(sales.data);
  } catch (err) {
    UI.toast(err.message, 'danger');
  }

  function renderTrendChart(points) {
    new Chart($('trend-chart'), {
      type: 'line',
      data: {
        labels: points.map((p) => p.day.slice(5)),
        datasets: [
          {
            label: 'Revenue',
            data: points.map((p) => p.revenue),
            borderColor: '#0d6efd',
            backgroundColor: 'rgba(13,110,253,0.12)',
            fill: true,
            tension: 0.3,
            pointRadius: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (c) => ` ${UI.money(c.parsed.y)}` } },
        },
        scales: { y: { beginAtZero: true, ticks: { callback: (v) => `$${v}` } } },
      },
    });
  }

  function renderCategoryChart(rows) {
    const palette = ['#0d6efd', '#20c997', '#ffc107', '#dc3545', '#6f42c1', '#fd7e14', '#0dcaf0'];
    new Chart($('category-chart'), {
      type: 'doughnut',
      data: {
        labels: rows.map((r) => r.name),
        datasets: [{ data: rows.map((r) => r.units), backgroundColor: rows.map((_, i) => palette[i % palette.length]) }],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } },
    });
  }

  function renderLowStock(rows) {
    const body = $('low-stock-body');
    if (!rows.length) {
      body.innerHTML = UI.emptyRow(5, 'All products are above their reorder level');
      return;
    }
    body.innerHTML = rows
      .map(
        (p) => `
        <tr>
          <td data-label="Product"><a href="/products.html?search=${encodeURIComponent(p.sku)}" class="text-decoration-none fw-semibold">${UI.esc(p.name)}</a><div class="small text-muted">${UI.esc(p.sku)}</div></td>
          <td data-label="Category">${UI.esc(p.categoryName)}</td>
          <td data-label="In stock" class="text-end">${p.quantity}</td>
          <td data-label="Reorder at" class="text-end">${p.reorderLevel}</td>
          <td data-label="Status">${UI.stockBadge(p)}</td>
        </tr>`,
      )
      .join('');
  }

  function renderRecentSales(rows) {
    const body = $('recent-sales-body');
    if (!rows.length) {
      body.innerHTML = UI.emptyRow(4, 'No sales yet');
      return;
    }
    body.innerHTML = rows
      .map(
        (s) => `
        <tr>
          <td data-label="#"><a href="/sales.html?open=${s.id}" class="text-decoration-none">#${s.id}</a></td>
          <td data-label="Date">${UI.date(s.createdAt)}</td>
          <td data-label="Customer">${UI.esc(s.customerName || 'Walk-in')}</td>
          <td data-label="Total" class="text-end fw-semibold">${UI.money(s.totalAmount)}</td>
        </tr>`,
      )
      .join('');
  }
})();
