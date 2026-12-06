(async () => {
  const user = await Layout.render({ active: 'reports', title: 'Reports' });
  if (!user) return;

  const $ = (id) => document.getElementById(id);
  let topChart = null;
  let trendChart = null;

  async function loadPeriodReports() {
    const days = Number($('days').value);
    const [top, trend] = await Promise.all([
      Api.get(`/api/reports/top-products?limit=8&days=${days}`),
      Api.get(`/api/reports/sales-trend?days=${days}`),
    ]);
    renderTop(top.data);
    renderTrend(trend.data, days);
  }

  function renderTop(rows) {
    $('top-body').innerHTML = rows.length
      ? rows
          .map(
            (r) => `<tr><td>${UI.esc(r.sku)}</td><td>${UI.esc(r.name)}</td><td class="text-end">${r.unitsSold}</td><td class="text-end">${UI.money(r.revenue)}</td></tr>`,
          )
          .join('')
      : UI.emptyRow(4, 'No sales in this period');

    if (topChart) topChart.destroy();
    topChart = new Chart($('top-chart'), {
      type: 'bar',
      data: {
        labels: rows.map((r) => r.name),
        datasets: [{ label: 'Units sold', data: rows.map((r) => r.unitsSold), backgroundColor: '#0d6efd' }],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true, ticks: { precision: 0 } } },
      },
    });
  }

  function renderTrend(points, days) {
    const revenue = points.reduce((a, p) => a + p.revenue, 0);
    const count = points.reduce((a, p) => a + p.salesCount, 0);
    $('trend-summary').textContent = `${count} sale(s), ${UI.money(revenue)} revenue in the last ${days} days · average ${UI.money(count ? revenue / count : 0)} per sale`;

    if (trendChart) trendChart.destroy();
    trendChart = new Chart($('trend-chart'), {
      type: 'bar',
      data: {
        labels: points.map((p) => p.day.slice(5)),
        datasets: [{ label: 'Revenue', data: points.map((p) => p.revenue), backgroundColor: '#20c997' }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => ` ${UI.money(c.parsed.y)}` } } },
        scales: { y: { beginAtZero: true, ticks: { callback: (v) => `$${v}` } }, x: { ticks: { maxTicksLimit: 12 } } },
      },
    });
  }

  async function loadStockReports() {
    const [cats, low] = await Promise.all([Api.get('/api/reports/stock-by-category'), Api.get('/api/products/low-stock')]);
    const totalValue = cats.data.reduce((a, c) => a + c.valueCost, 0);
    $('cat-body').innerHTML =
      cats.data
        .map(
          (c) => `<tr><td>${UI.esc(c.name)}</td><td class="text-end">${c.productCount}</td><td class="text-end">${c.units}</td><td class="text-end">${UI.money(c.valueCost)}</td></tr>`,
        )
        .join('') + `<tr class="fw-bold table-light"><td colspan="3" class="text-end">Total</td><td class="text-end">${UI.money(totalValue)}</td></tr>`;

    UI.doughnutChart(
      $('cat-chart'),
      cats.data.map((c) => c.name),
      cats.data.map((c) => c.valueCost),
      UI.money,
    );

    $('reorder-body').innerHTML = low.data.length
      ? low.data
          .map(
            (p) => `<tr>
              <td>${UI.esc(p.sku)}</td><td>${UI.esc(p.name)}</td><td>${UI.esc(p.supplierName || '—')}</td>
              <td class="text-end">${p.quantity}</td><td class="text-end">${p.reorderLevel}</td>
              <td class="text-end fw-semibold">${Math.max(p.reorderLevel * 2 - p.quantity, 1)}</td></tr>`,
          )
          .join('')
      : UI.emptyRow(6, 'Nothing needs reordering');
  }

  document.querySelectorAll('[data-export]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      UI.busy(btn, true);
      try {
        const type = btn.dataset.export;
        await Api.download(`/api/reports/export.csv?type=${type}`, `stockflow-${type}.csv`);
      } catch (err) {
        UI.toast(err.message, 'danger');
      } finally {
        UI.busy(btn, false);
      }
    }),
  );

  $('days').addEventListener('change', () => loadPeriodReports().catch((e) => UI.toast(e.message, 'danger')));

  try {
    await Promise.all([loadPeriodReports(), loadStockReports()]);
  } catch (err) {
    UI.toast(err.message, 'danger');
  }
})();
