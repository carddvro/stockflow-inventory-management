/**
 * Renders the shared application shell (sidebar + top bar) around the
 * page's <main id="page"> element, after checking the user is logged in.
 *
 *   const user = await Layout.render({ active: 'products', title: 'Products' });
 */
const Layout = (() => {
  const NAV = [
    { key: 'dashboard', href: '/', icon: 'speedometer2', label: 'Dashboard' },
    { key: 'products', href: '/products.html', icon: 'box-seam', label: 'Products' },
    { key: 'categories', href: '/categories.html', icon: 'tags', label: 'Categories' },
    { key: 'suppliers', href: '/suppliers.html', icon: 'truck', label: 'Suppliers' },
    { key: 'stock', href: '/stock.html', icon: 'arrow-left-right', label: 'Stock movements' },
    { key: 'sales', href: '/sales.html', icon: 'cart-check', label: 'Sales' },
    { key: 'reports', href: '/reports.html', icon: 'bar-chart-line', label: 'Reports' },
    { key: 'users', href: '/users.html', icon: 'people', label: 'Users', admin: true },
  ];

  async function render({ active, title }) {
    const user = await Auth.requireAuth();
    if (!user) return null;

    const page = document.getElementById('page');
    const shell = document.createElement('div');
    shell.className = 'app d-flex';

    const links = NAV.filter((n) => !n.admin || user.role === 'admin')
      .map(
        (n) => `
        <a class="nav-link ${n.key === active ? 'active' : ''}" href="${n.href}" title="${UI.esc(n.label)}">
          <i class="bi bi-${n.icon}"></i><span>${UI.esc(n.label)}</span>
        </a>`,
      )
      .join('');

    shell.innerHTML = `
      <aside class="offcanvas-lg offcanvas-start app-sidebar" tabindex="-1" id="sidebar" aria-label="Main navigation">
        <div class="offcanvas-header d-lg-none">
          <span class="brand"><i class="bi bi-boxes me-2"></i>StockFlow</span>
          <button type="button" class="btn-close" data-bs-dismiss="offcanvas" data-bs-target="#sidebar" aria-label="Close"></button>
        </div>
        <div class="offcanvas-body d-flex flex-column p-0">
          <div class="brand p-3 d-none d-lg-block"><i class="bi bi-boxes me-2"></i><span class="brand-text">StockFlow</span></div>
          <nav class="nav flex-column mt-2">${links}</nav>
          <div class="mt-auto p-3 small border-top border-secondary-subtle sidebar-user">
            <div class="fw-semibold text-white">${UI.esc(user.name)}</div>
            <div class="text-secondary">${UI.esc(user.email)}</div>
            <span class="badge ${user.role === 'admin' ? 'text-bg-primary' : 'text-bg-secondary'} mt-1">${UI.esc(user.role)}</span>
          </div>
          <button type="button" class="sidebar-toggle d-none d-lg-flex" id="sidebar-toggle"></button>
        </div>
      </aside>
      <div class="app-content flex-grow-1 d-flex flex-column min-vh-100">
        <header class="app-header navbar bg-white border-bottom px-3 sticky-top">
          <div class="d-flex align-items-center gap-2">
            <button class="btn btn-outline-secondary d-lg-none" type="button" data-bs-toggle="offcanvas" data-bs-target="#sidebar" aria-label="Open menu">
              <i class="bi bi-list"></i>
            </button>
            <h1 class="h5 mb-0">${UI.esc(title)}</h1>
          </div>
          <div class="dropdown">
            <button class="btn btn-light dropdown-toggle d-flex align-items-center gap-2" type="button" data-bs-toggle="dropdown" aria-expanded="false">
              <i class="bi bi-person-circle"></i><span class="d-none d-sm-inline">${UI.esc(user.name)}</span>
            </button>
            <ul class="dropdown-menu dropdown-menu-end">
              <li><a class="dropdown-item" href="/profile.html"><i class="bi bi-person me-2"></i>My profile</a></li>
              <li><hr class="dropdown-divider"></li>
              <li><button class="dropdown-item text-danger" type="button" id="logout-btn"><i class="bi bi-box-arrow-right me-2"></i>Log out</button></li>
            </ul>
          </div>
        </header>
        <div id="content" class="container-fluid py-4 px-3 px-md-4"></div>
      </div>`;

    document.body.prepend(shell);
    shell.querySelector('#content').appendChild(page);
    page.classList.remove('d-none');
    shell.querySelector('#logout-btn').addEventListener('click', Auth.logout);
    setupSidebarToggle(shell.querySelector('#sidebar-toggle'));
    document.title = `${title} · StockFlow`;
    return user;
  }

  /* ---------- Collapsible sidebar (desktop) ---------- */
  const COLLAPSE_KEY = 'stockflow.sidebarCollapsed';

  function setupSidebarToggle(button) {
    const root = document.documentElement;
    const apply = (collapsed) => {
      root.classList.toggle('sidebar-collapsed', collapsed);
      button.innerHTML = collapsed
        ? '<i class="bi bi-chevron-double-right"></i><span>Expand</span>'
        : '<i class="bi bi-chevron-double-left"></i><span>Collapse menu</span>';
      button.title = collapsed ? 'Expand menu' : 'Collapse menu';
      button.setAttribute('aria-expanded', String(!collapsed));
    };

    let collapsed = false;
    try {
      collapsed = localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch (_) {
      /* storage blocked: start expanded */
    }
    apply(collapsed);

    button.addEventListener('click', () => {
      collapsed = !collapsed;
      apply(collapsed);
      try {
        localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
      } catch (_) {
        /* ignore */
      }
      // Charts size themselves on window resize; tell them the content area changed.
      window.dispatchEvent(new Event('resize'));
    });
  }

  return { render };
})();
