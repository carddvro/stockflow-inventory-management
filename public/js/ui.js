/**
 * Small UI helpers shared by every page: escaping, formatting, toasts,
 * confirm dialogs, form validation feedback and pagination.
 */
const UI = (() => {
  /** Escape text before inserting it into innerHTML (XSS protection). */
  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const moneyFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  const money = (n) => moneyFormatter.format(Number(n) || 0);

  function date(iso, withTime = true) {
    if (!iso) return '';
    const d = new Date(iso);
    const opts = withTime
      ? { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }
      : { year: 'numeric', month: 'short', day: '2-digit' };
    return d.toLocaleString('en-GB', opts);
  }

  /** Build a query string, skipping empty values. */
  function qs(params) {
    const entries = Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined && v !== false);
    return entries.length ? `?${new URLSearchParams(entries).toString()}` : '';
  }

  // ---------- Toasts ----------
  function toast(message, type = 'success') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container position-fixed bottom-0 end-0 p-3';
      document.body.appendChild(container);
    }
    const icon = type === 'success' ? 'check-circle' : type === 'danger' ? 'exclamation-triangle' : 'info-circle';
    const el = document.createElement('div');
    el.className = `toast align-items-center text-bg-${type} border-0`;
    el.setAttribute('role', 'alert');
    el.innerHTML = `
      <div class="d-flex">
        <div class="toast-body"><i class="bi bi-${icon} me-2"></i>${esc(message)}</div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
      </div>`;
    container.appendChild(el);
    const t = new bootstrap.Toast(el, { delay: 3500 });
    el.addEventListener('hidden.bs.toast', () => el.remove());
    t.show();
  }

  // ---------- Confirm dialog (returns a Promise<boolean>) ----------
  function confirm(message, { title = 'Please confirm', okText = 'Delete', okClass = 'btn-danger' } = {}) {
    return new Promise((resolve) => {
      const wrapper = document.createElement('div');
      wrapper.innerHTML = `
        <div class="modal fade" tabindex="-1">
          <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
              <div class="modal-header">
                <h5 class="modal-title">${esc(title)}</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
              </div>
              <div class="modal-body">${esc(message)}</div>
              <div class="modal-footer">
                <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button>
                <button type="button" class="btn ${esc(okClass)}" data-ok>${esc(okText)}</button>
              </div>
            </div>
          </div>
        </div>`;
      const modalEl = wrapper.firstElementChild;
      document.body.appendChild(modalEl);
      const modal = new bootstrap.Modal(modalEl);
      let result = false;
      modalEl.querySelector('[data-ok]').addEventListener('click', () => {
        result = true;
        modal.hide();
      });
      modalEl.addEventListener('hidden.bs.modal', () => {
        modalEl.remove();
        resolve(result);
      });
      modal.show();
    });
  }

  // ---------- Forms ----------
  /** Client-side validation using the browser's constraint API + Bootstrap styles. */
  function validateForm(form) {
    clearFieldErrors(form);
    form.classList.add('was-validated');
    return form.checkValidity();
  }

  function clearFieldErrors(form) {
    form.classList.remove('was-validated');
    form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
    form.querySelectorAll('[data-server-error]').forEach((el) => {
      el.textContent = el.dataset.originalMessage || '';
      el.removeAttribute('data-server-error');
    });
  }

  /** Show server-side validation errors next to the matching inputs. */
  function setFieldErrors(form, details = []) {
    form.classList.remove('was-validated');
    let shownInline = false;
    for (const d of details) {
      const input = d.field ? form.querySelector(`[name="${d.field}"]`) : null;
      if (!input) continue;
      input.classList.add('is-invalid');
      let feedback = input.parentElement.querySelector('.invalid-feedback');
      if (!feedback) {
        feedback = document.createElement('div');
        feedback.className = 'invalid-feedback';
        input.parentElement.appendChild(feedback);
      }
      if (!feedback.dataset.originalMessage) feedback.dataset.originalMessage = feedback.textContent;
      feedback.textContent = d.message;
      feedback.setAttribute('data-server-error', '1');
      shownInline = true;
    }
    return shownInline;
  }

  /** Read all named inputs of a form into a plain object. */
  function formData(form) {
    const out = {};
    new FormData(form).forEach((value, key) => {
      out[key] = typeof value === 'string' ? value.trim() : value;
    });
    return out;
  }

  /** Disable a button and show a spinner while an async action runs. */
  function busy(button, on) {
    if (!button) return;
    if (on) {
      button.dataset.originalHtml = button.innerHTML;
      button.disabled = true;
      button.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Please wait';
    } else {
      button.disabled = false;
      if (button.dataset.originalHtml) button.innerHTML = button.dataset.originalHtml;
    }
  }

  // ---------- Pagination ----------
  function pagination(container, meta, onPage) {
    if (!meta || meta.totalPages <= 1) {
      container.innerHTML = '';
      return;
    }
    const pages = [];
    const { page, totalPages } = meta;
    const add = (p, label = p, disabled = false, active = false) =>
      pages.push(
        `<li class="page-item ${disabled ? 'disabled' : ''} ${active ? 'active' : ''}">
           <a class="page-link" href="#" data-page="${p}">${label}</a>
         </li>`,
      );
    add(page - 1, '&laquo;', page === 1);
    const start = Math.max(1, page - 2);
    const end = Math.min(totalPages, page + 2);
    if (start > 1) add(1, '1');
    if (start > 2) pages.push('<li class="page-item disabled"><span class="page-link">…</span></li>');
    for (let p = start; p <= end; p += 1) add(p, p, false, p === page);
    if (end < totalPages - 1) pages.push('<li class="page-item disabled"><span class="page-link">…</span></li>');
    if (end < totalPages) add(totalPages, totalPages);
    add(page + 1, '&raquo;', page === totalPages);

    container.innerHTML = `<ul class="pagination pagination-sm mb-0">${pages.join('')}</ul>`;
    container.querySelectorAll('a[data-page]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const p = Number(a.dataset.page);
        if (p >= 1 && p <= totalPages && p !== page) onPage(p);
      });
    });
  }

  function debounce(fn, ms = 300) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), ms);
    };
  }

  function stockBadge(product) {
    if (product.quantity === 0) return '<span class="badge text-bg-danger">Out of stock</span>';
    if (product.isLowStock) return '<span class="badge text-bg-warning">Low stock</span>';
    return '<span class="badge text-bg-success">In stock</span>';
  }

  function emptyRow(colspan, text = 'Nothing to show') {
    return `<tr><td colspan="${colspan}" class="text-center text-muted py-4">${esc(text)}</td></tr>`;
  }

  function loadingRow(colspan) {
    return `<tr><td colspan="${colspan}" class="text-center py-4"><span class="spinner-border spinner-border-sm me-2"></span>Loading…</td></tr>`;
  }

  /* ---------- Doughnut chart with percentages ---------- */
  const CHART_PALETTE = ['#0d6efd', '#20c997', '#ffc107', '#dc3545', '#6f42c1', '#fd7e14', '#0dcaf0'];

  /** Share of a slice among the slices that are currently visible (legend can hide some). */
  function slicePercent(chart, index) {
    const values = chart.data.datasets[0].data;
    const total = values.reduce((sum, v, i) => (chart.getDataVisibility(i) ? sum + Number(v) : sum), 0);
    return total ? (Number(values[index]) / total) * 100 : 0;
  }

  /** Chart.js plugin that writes "NN%" on every slice big enough to hold it. */
  const percentLabelsPlugin = {
    id: 'percentLabels',
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      ctx.save();
      ctx.font = '600 12px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      chart.getDatasetMeta(0).data.forEach((arc, i) => {
        if (!chart.getDataVisibility(i)) return;
        const pct = slicePercent(chart, i);
        if (pct < 5) return; // too thin to fit text; the legend and tooltip still show it
        const { x, y } = arc.tooltipPosition();
        ctx.fillText(`${Math.round(pct)}%`, x, y);
      });
      ctx.restore();
    },
  };

  /**
   * Draws a doughnut chart whose slices, legend and tooltips show percentages.
   * `format` turns a raw value into tooltip text (e.g. money).
   */
  function doughnutChart(canvas, labels, values, format = (v) => v) {
    return new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{ data: values, backgroundColor: labels.map((_, i) => CHART_PALETTE[i % CHART_PALETTE.length]) }],
      },
      plugins: [percentLabelsPlugin],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              generateLabels(chart) {
                const base = Chart.overrides.doughnut.plugins.legend.labels.generateLabels(chart);
                return base.map((item) => ({ ...item, text: `${item.text} (${slicePercent(chart, item.index).toFixed(1)}%)` }));
              },
            },
          },
          tooltip: {
            callbacks: {
              label: (c) => ` ${format(c.parsed)} · ${slicePercent(c.chart, c.dataIndex).toFixed(1)}%`,
            },
          },
        },
      },
    });
  }

  return {
    esc, money, date, qs, toast, confirm, validateForm, clearFieldErrors, setFieldErrors,
    formData, busy, pagination, debounce, stockBadge, emptyRow, loadingRow, doughnutChart,
  };
})();
