# Technical report – working draft and notes

> This file is a **scaffold** for the 2,000–2,500-word report required by the brief. It follows the eight numbered
> sections exactly. Each section lists what must be covered, the facts from this project to use, and where to take
> screenshots. Rewrite everything in your own words, add your screenshots, and cite sources in the required style.
> Target word counts from the brief are shown in brackets.

---

## 1. Introduction and problem definition (≈200 words)

**Problem.** Small shops and warehouses commonly track stock in spreadsheets or notebooks. Consequences: items run out unexpectedly, nobody knows who changed a quantity or why, sales are not linked to stock, and the value of goods on the shelf is unknown.

**Users.** Owner/manager (role *admin*) and shop-floor staff (role *staff*).

**Scope delivered.** Web application "StockFlow": authentication with roles, CRUD for products, categories and suppliers, an audited stock-movement ledger, a point-of-sale screen that updates stock transactionally, dashboard and reports with CSV export, user administration. Out of scope: purchase orders to suppliers, barcode scanning, multi-warehouse, payments.

---

## 2. Networking, web protocols and client–server communication [LO1] (≈400 words)

Cover each bullet of the brief:

**Client–server architecture and where each component executes.**
- Browser (client): static HTML/CSS/JS downloaded from the server, then JavaScript (`public/js/api.js`) calls the REST API with `fetch`. Rendering, client-side validation and charts run in the browser.
- Server (Render container): Node.js/Express process serves static files and the `/api/*` endpoints; business logic and all validation run here.
- Database: managed PostgreSQL on Render's private network; only the server talks to it.

**HTTP request–response cycle for two endpoints** (take DevTools screenshots on the live site):

| | `POST /api/auth/login` | `GET /api/products?lowStock=true&limit=5` |
|---|---|---|
| Method / URI | POST `/api/auth/login` | GET `/api/products?...` |
| Request headers | `Content-Type: application/json`, `Origin`, `Accept` | `Authorization: Bearer <jwt>`, `Accept: application/json` |
| Request body | `{"email":"…","password":"…"}` | none (query string) |
| Success | `200 OK`, JSON `{user, token}` | `200 OK`, JSON `{data[], meta{}}` |
| Failure | `400` validation, `401` wrong credentials, `429` too many attempts | `401` missing/expired token, `400` invalid query (e.g. `sort=x`) |
| Response headers to mention | `Content-Type: application/json; charset=utf-8`, `Content-Security-Policy`, `Strict-Transport-Security`, `RateLimit-*` | same |

Also mention: `201 Created` (POST product/sale), `204 No Content` (DELETE), `403` (role), `404`, `409` (duplicate SKU), `413` (body too large).

**Statelessness.** HTTP has no memory between requests. StockFlow uses a JSON Web Token: on login the server signs `{sub: userId, role, iat, exp}` with `JWT_SECRET` (HS256). The browser keeps it in `localStorage` and sends `Authorization: Bearer …` on every request; `authenticate` middleware verifies signature and expiry and loads the user. No server-side session store is needed, so any instance can serve any request. Trade-off vs. cookies/sessions (CSRF vs. XSS exposure, revocation) – see section 6c.

**DNS, ports, origins.** `https://<app>.onrender.com` → DNS resolves to Render's load balancer IP → TCP 443. Inside the container Express listens on `0.0.0.0:$PORT` (10000 on Render, 3000 locally); the proxy forwards to it. An *origin* is scheme + host + port; because the frontend and API share one origin, requests are same-origin. Locally: `http://localhost:3000`.

**HTTPS/TLS.** Render terminates TLS with an automatically issued Let's Encrypt certificate. TLS gives confidentiality (passwords, tokens encrypted in transit), integrity and server authentication. `Strict-Transport-Security` (set by helmet) tells browsers to use HTTPS only. Screenshot: padlock → certificate.

**CORS.** The `cors` middleware (`src/app.js`) accepts requests with no `Origin` (same-origin navigations, curl, Postman), with the server's own origin, or with an origin listed in `CORS_ORIGINS`; everything else gets `403`. Rationale: the SPA is served from the same origin, so cross-origin access is unnecessary; keeping the whitelist empty by default minimises the attack surface, while the env variable allows a separately hosted frontend later. Mention preflight `OPTIONS` for `PUT/DELETE` with `Authorization` header.

**Evidence to include.** Annotated DevTools screenshots of: login request/response (200 and 401), a bearer-authenticated GET, the response headers, the certificate dialog.

---

## 3. Web server environment, configuration and hardening [LO2] (≈450 words)

**Build/start and runtime.** `render.yaml`: `buildCommand: npm ci`, `startCommand: npm start` (`node src/server.js`), Node 20 runtime, `healthCheckPath: /api/health`. Locally the same app runs in Docker (`Dockerfile`: `node:20-alpine`, `npm ci --omit=dev`, non-root user).

**Environment variables and secrets.** All configuration in `src/config/index.js` is read from `process.env`; `.env` is git-ignored and only `.env.example` is committed. On Render, `JWT_SECRET` is generated by the platform (`generateValue: true`) and `DATABASE_URL` is injected from the database resource. The app refuses to start in production with a weak or missing secret. Screenshot: Render → Environment tab.

**Port binding and start-up.** `server.js` first runs `SELECT 1` against the database, optionally applies the schema (`AUTO_MIGRATE`), then `app.listen(PORT, '0.0.0.0')`. Graceful shutdown on `SIGTERM` closes the HTTP server and the pool. `app.set('trust proxy', 1)` so the real client IP (for rate limiting) and `https` protocol are read from `X-Forwarded-*` headers.

**TLS termination, routing, reverse proxy.** Render's edge proxy terminates TLS, routes the hostname to the service, and forwards plain HTTP to the container port. The app never handles certificates.

**Database connection and SSL.** `pg.Pool` with `connectionString` and `ssl: { rejectUnauthorized: false }` when `DB_SSL=true` (Render's managed PostgreSQL requires TLS; the internal hostname is used so traffic stays in the private network). Pool size 10, idle/connection timeouts.

**Server-level security configuration.**
- `helmet` – CSP (`default-src 'self'`, scripts/styles only from self and jsdelivr CDN, `frame-ancestors 'none'`), HSTS, `nosniff`, referrer policy, hides `X-Powered-By`.
- CORS policy as above.
- Body size limit 100 kB (`express.json({limit})`) → 413.
- `express-rate-limit`: 600 req/15 min per IP on `/api`, 20/15 min on login and register → 429.
- Input validation on every route (`express-validator`), parameterised SQL, bcrypt cost 12, JWT expiry 8 h.
- Consistent error handler that never leaks stack traces in production.

**Comparison with a self-managed server (required).** Equivalent steps on a VPS: provision Ubuntu, install Node and PostgreSQL, create a system user, run the app under a process manager (PM2 or a systemd unit with restart policy), put **Nginx** in front as reverse proxy (`proxy_pass http://127.0.0.1:3000`, `proxy_set_header X-Forwarded-Proto/For`), obtain and renew TLS certificates with **Certbot/Let's Encrypt**, configure the firewall (`ufw allow 80,443`, deny 3000 and 5432 from outside), set up log rotation, backups, OS security updates, and monitoring. Justify the PaaS choice: zero-ops TLS and deploys from git, free tier adequate for coursework, built-in health checks; costs: less control, cold starts on the free plan, vendor lock-in for the blueprint format. Include a short Nginx server-block snippet.

**Evidence.** `render.yaml`, `Dockerfile`, `docker-compose.yml`, `src/app.js` excerpts; screenshots of Render service settings, environment variables, deploy log, database SSL info.

---

## 4. Database design and implementation [LO4] (≈350 words)

Use `docs/DATABASE.md`: ER diagram (export PNG), the seven tables, relationships and `ON DELETE` rules, CHECK/UNIQUE constraints, indexes, triggers, normalisation argument (3NF; justified copies of price/total), transactions with row locking for stock and sales, and SQL-injection protection via parameterised queries plus the sort-column whitelist. Quote one real query from `productService.js` and one transaction from `saleService.js`.

---

## 5. Application design and implementation [LO3, LO5] (≈400 words)

**Backend architecture.** Layered: `routes` (URL + validation rules) → `controllers` (HTTP) → `services` (business rules + SQL) → `db/pool`. Cross-cutting middleware: `authenticate`/`authorize`, `validate`, `errorHandler`; `asyncHandler` forwards rejected promises. One `ApiError` type gives uniform JSON errors.

**Frontend architecture.** Multi-page application served as static files; shared modules `api.js` (fetch wrapper, token, error mapping, download), `ui.js` (escaping, formatting, toasts, confirm dialog, validation feedback, pagination), `auth.js`, `layout.js` (renders sidebar/header from a nav config and the user's role). One script per page. No framework: smaller learning curve, no build step, everything explainable at the viva.

**Responsive design.** Bootstrap grid and utilities; `offcanvas-lg` sidebar; KPI cards reflow 2/3/6 per row; `.table-stack` CSS turns table rows into labelled cards below 768 px; charts resize via Chart.js `maintainAspectRatio:false`.

**Client-side vs server-side responsibility.** Client: immediate feedback via HTML5 constraint validation + Bootstrap styles, cart maths, charts, escaping output (`UI.esc`) to prevent XSS. Server: the only source of truth – re-validates every field, enforces roles, computes prices and totals, guarantees stock integrity in transactions. Example: the client greys out out-of-stock items, but the server still returns 400 if a race makes stock insufficient.

**Dynamic/multimedia content.** Product images by URL (CSP allows `img-src https:`), Chart.js line/doughnut/bar charts, Bootstrap Icons, printable receipt, CSV download generated on the fly.

---

## 6. Justification and critical evaluation of technical choices [LO5] (≈500 words, evaluative)

**Criteria.** Security, maintainability/readability, learning curve and explainability at viva, performance adequate for a small business, cost (free tiers), deployment support, community maturity and documentation.

**(a) Backend: Node.js + Express vs Python/Flask (or NestJS).** Express: minimal, huge ecosystem (helmet, express-validator, pg), same language as the frontend, non-blocking I/O suits many small concurrent requests. Rejected Flask because the module teaches the Node stack and switching languages between tiers adds cognitive load; rejected NestJS as heavier (decorators, DI) than needed. Risk: Express leaves security to middleware choices – mitigated with helmet/validator. Cite Express docs, OWASP Node.js cheat sheet.

**(b) Database and data access: PostgreSQL + `pg` vs MongoDB / an ORM (Sequelize, Prisma).** Inventory data is relational and needs constraints and transactions (stock cannot go negative, a sale is atomic) – PostgreSQL enforces these in the engine. Raw parameterised SQL keeps queries transparent and explainable; an ORM would add abstraction and migration tooling but hide SQL. MongoDB rejected: multi-document transactions are possible but relational integrity would be re-implemented in code. Limitation: hand-written SQL duplicates column lists; a query builder (Knex) would be the next step.

**(c) Authentication: stateless JWT bearer tokens vs server-side sessions with cookies.** JWT: no session store, works for any client, horizontally scalable, simple to demonstrate in DevTools. Costs: cannot revoke before expiry (mitigated with 8 h expiry and the `is_active` check on every request), token in `localStorage` is readable by injected scripts (mitigated by strict CSP and output escaping). Sessions with `httpOnly` cookies would resist XSS better but need CSRF protection and a store (Redis/pg). Cite OWASP JWT and Session Management cheat sheets, RFC 7519.

**(d) Hosting: Render vs Railway / Vercel / Azure App Service / self-managed VPS.** Render: free web service + free PostgreSQL, blueprint as code, automatic TLS, deploy on push, simple logs/shell. Vercel is optimised for serverless/front-ends and long-lived `pg` pools fit poorly; Azure is more capable but more complex and not free; a VPS gives full control at the cost of all the operations in section 3. Risk: free-tier cold starts and 90-day database expiry – acceptable for coursework, not for production.

**Critical evaluation of the delivered system.** What worked: transactional stock integrity, uniform API errors that the UI maps to fields, Docker one-command setup, 54 automated tests. What did not / limitations: no refresh tokens or logout revocation; no server-side pagination for the product picker beyond 100 items; CSV only (no PDF); no image upload (URLs only); rate limiting is in-memory per instance; no CI pipeline yet; UI language English only. Risks: `localStorage` token exposure, free-tier availability. If rebuilt: add refresh-token rotation or httpOnly cookie, Knex migrations, GitHub Actions running the tests, image upload to object storage, accessibility audit, i18n.

---

## 7. Testing and results [LO5] (≈250 words)

Summarise `docs/TEST_PLAN.md`: strategy, the 54 automated tests (auth, CRUD, transactions, security), the manual browser checks, and the four defects found and how they were diagnosed and fixed (CORS same-origin `Origin` header, date shift from `DATE`→JS `Date`, local PostgreSQL port clash, CSP blocking inline handlers). Include a screenshot of the `npm test` output and one failing-then-passing example.

---

## 8. Conclusion, references and AI acknowledgement

**Conclusion.** Restate the problem, what the system delivers against it, and the main lesson (e.g. that most security work is configuration and validation discipline rather than code volume).

**References (suggested, verify and format in the required style).**
- Express.js documentation – https://expressjs.com
- node-postgres documentation – https://node-postgres.com
- PostgreSQL 16 documentation (transactions, constraints) – https://www.postgresql.org/docs/16/
- OWASP Cheat Sheet Series: Node.js Security, Session Management, JSON Web Token, Input Validation – https://cheatsheetseries.owasp.org
- OWASP Top 10 (2021) – https://owasp.org/Top10/
- RFC 7519 JSON Web Token; RFC 9110 HTTP Semantics; RFC 6454 The Web Origin Concept
- MDN Web Docs: HTTP, CORS, Content Security Policy, Fetch API
- Helmet documentation – https://helmetjs.github.io
- bcrypt: Provos & Mazières (1999) "A Future-Adaptable Password Scheme"
- Render documentation: Blueprints, PostgreSQL, TLS – https://render.com/docs
- Bootstrap 5.3 documentation – https://getbootstrap.com
- Chart.js documentation – https://www.chartjs.org
- Jest and Supertest documentation

**AI acknowledgement (Amber category).** State which AI tool(s) you used and for what: brainstorming the feature set and database design, explaining concepts (JWT, CORS, CSP, transactions), generating code scaffolding and example snippets that you then reviewed, tested and modified, debugging (e.g. the CORS and date issues), and proofreading documentation. State clearly that you reviewed, understood and tested all submitted code and that the report text is your own.
