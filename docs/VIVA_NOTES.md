# Viva and demonstration notes

Ten to fifteen minutes. Suggested flow, then likely questions with answers grounded in this code base.

## Demonstration script

1. **Live URL over HTTPS** – open the site, click the padlock, show the certificate.
2. **Register** a new account (becomes staff), log out, **log in** as admin.
3. **CRUD** – add a product (show client-side validation first, then server 409 on duplicate SKU), edit it, view stock history, delete it.
4. **Stock movement** – try OUT larger than stock → inline error; then a valid IN.
5. **Sale** – two items, complete, show receipt and reduced stock; show staff cannot cancel, admin can.
6. **Reports** – change period, export CSV.
7. **Protocol level** – F12 → Network: show the login `POST` (method, headers, body, 200), repeat with wrong password (401), show `Authorization: Bearer` on a GET, show CSP/HSTS response headers, show a 403 CORS rejection with `curl -H "Origin: https://evil.example"`.
8. **Code walk-through** – `src/app.js` (middleware order), `src/middleware/auth.js`, `src/services/saleService.js` (transaction), `db/schema.sql`, `tests/`.
9. **GitHub** – commit history, README, docs.

## Likely questions

### Networking and protocols (LO1)

**What happens when I type the URL?** DNS resolves the hostname to Render's edge IP; the browser opens TCP 443, performs a TLS handshake (certificate check, key exchange), then sends `GET / HTTP/1.1` (or HTTP/2). The proxy forwards to my container on its internal port; Express serves `index.html`; the page's JS then calls `/api/...`.

**Why is HTTP stateless and how do you keep users logged in?** Each request is independent; the server stores nothing between them. I send a signed JWT in the `Authorization: Bearer` header on every API call. The server verifies the HMAC signature with `JWT_SECRET` and the `exp` claim, then loads the user (so deactivated accounts are rejected immediately).

**What is in the JWT?** Header (`alg: HS256`), payload (`sub` = user id, `role`, `iat`, `exp`), signature. It is base64url-encoded, **not encrypted** – anyone can read it, nobody can forge it without the secret. Never put secrets in it.

**Status codes you use and why.** 200 read/update, 201 created, 204 deleted (no body), 400 validation or business rule (insufficient stock), 401 not authenticated, 403 authenticated but not allowed, 404, 409 conflict (unique/foreign key), 413 body too large, 429 rate limit, 500 unexpected.

**What is an origin? What is CORS?** Origin = scheme + host + port. Browsers block scripts from reading cross-origin responses unless the server opts in with `Access-Control-Allow-Origin`. My API only allows its own origin and any listed in `CORS_ORIGINS`; a foreign origin gets 403. Browsers send a preflight `OPTIONS` for requests with `Authorization` or JSON bodies.

**Why do you need CORS at all if the frontend is same-origin?** Browsers still send the `Origin` header on POST; the middleware also returns the right headers if I later host the frontend elsewhere, and explicitly rejecting unknown origins is defence in depth.

**What does TLS protect against?** Eavesdropping (confidentiality), tampering (integrity), impersonation (server authentication through the certificate chain). HSTS prevents downgrade to HTTP.

**Ports?** 443 public HTTPS; container listens on `PORT` (10000 on Render, 3000 locally) bound to `0.0.0.0`; PostgreSQL 5432 inside the private network only (5433 on my host in Docker to avoid a clash).

### Server configuration and security (LO2)

**Where are secrets?** Environment variables. `.env` is git-ignored; `.env.example` documents keys without values; Render generates `JWT_SECRET` and injects `DATABASE_URL`. Config module fails fast if they are missing in production.

**What does helmet do?** Sets security headers: CSP (only my origin and jsdelivr may run scripts; no inline handlers; `frame-ancestors 'none'` against clickjacking), HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`; removes `X-Powered-By`.

**How are passwords stored?** bcrypt hash with cost 12 (salted, slow by design). Login compares with `bcrypt.compare`; a dummy compare runs for unknown emails so timing does not reveal whether the email exists.

**How do you prevent SQL injection?** Every query uses `$1, $2` placeholders through node-postgres; values are sent separately from SQL text. Dynamic parts (sort column) go through a whitelist. Test X3/X4 prove `' OR 1=1 --` and `DROP TABLE` are stored as text.

**XSS?** Output is escaped in the UI (`UI.esc`) before `innerHTML`; CSP blocks inline scripts; the API returns JSON, never HTML.

**Brute force?** Rate limit 20 login attempts / 15 min per IP; generic error message; bcrypt cost makes offline cracking slow.

**Authorisation?** `authorize('admin')` middleware per route; the UI hides admin links, but the server enforces (test S1/U1 show 403 for staff).

**Reverse proxy vs self-managed?** Render's proxy terminates TLS and routes; `trust proxy` lets Express read `X-Forwarded-For/Proto`. Self-managed would need Nginx + Certbot + firewall + PM2/systemd + updates + backups.

**Why Docker?** Reproducible environment for markers: one command, pinned Node and PostgreSQL versions, no "works on my machine".

### Database (LO4)

**Why PostgreSQL?** Relational data with integrity rules; ACID transactions; CHECK/UNIQUE/FK constraints; mature, free, supported by Render.

**Explain the sale transaction.** `BEGIN` → `SELECT … FOR UPDATE` locks the products → check stock → insert `sales` → insert `sale_items` with server price → `UPDATE products SET quantity = quantity - n` → insert OUT movements → update total → `COMMIT`; any error → `ROLLBACK`. Test T3 shows nothing is written when one line fails.

**Why both `products.quantity` and `stock_movements`?** Balance for fast reads and constraints; ledger for audit trail. Both updated in the same transaction.

**Normal form?** 3NF; `unit_price`/`total_amount` copies are intentional historical snapshots.

**ON DELETE rules?** RESTRICT where history must be protected (category with products, sold product), SET NULL for optional links (supplier, user), CASCADE for dependent rows (sale items, movements of a deleted product).

### Design choices (LO5)

**Why Express over Flask/NestJS? Why no React?** Simplicity, same language across the stack, no build step, every line explainable; a framework would be justified at larger scale.

**Why JWT over sessions? Downsides?** Stateless and scalable; downsides: revocation only via expiry/`is_active`, `localStorage` exposure to XSS (mitigated by CSP). Alternative: httpOnly cookie + CSRF token.

**What would you change?** Refresh tokens, Knex migrations, CI with GitHub Actions, image uploads, Redis-backed rate limiting, PDF reports, accessibility audit.

**Biggest bug you hit?** CORS rejecting same-origin POST because browsers send `Origin`; fixed by accepting the server's own origin. Also the date shift from node-postgres converting `DATE` to a local JS `Date`.

## Useful commands during the demo

```bash
# health
curl -i https://<app>.onrender.com/api/health
# CORS rejection
curl -i https://<app>.onrender.com/api/health -H "Origin: https://evil.example"
# unauthenticated
curl -i https://<app>.onrender.com/api/products
# login
curl -s -X POST https://<app>.onrender.com/api/auth/login -H "Content-Type: application/json" -d "{\"email\":\"admin@stockflow.local\",\"password\":\"Password123!\"}"
```
