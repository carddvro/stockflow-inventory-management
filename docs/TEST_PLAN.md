# Test plan and results

## Strategy

| Level | Tool | What it covers |
|-------|------|----------------|
| Automated API / integration tests | Jest + Supertest against a real PostgreSQL database | every endpoint, status codes, validation, authorisation, transactions, security controls |
| Manual functional tests | browser (desktop + mobile emulation) | UI flows, client-side validation, responsiveness |
| Security tests | curl / browser DevTools / Jest | SQL injection, XSS, JWT tampering, CORS, headers, rate limiting |
| Deployment smoke test | browser + DevTools on the live URL | HTTPS, health endpoint, real traffic capture |

Run the automated suite with `npm test`. It recreates the schema and demo data, then runs 4 suites (54 tests). Last run: **54 passed, 0 failed, ~13 s**.

## Automated test cases

### Authentication (`tests/auth.test.js`)

| ID | Test | Expected | Result |
|----|------|----------|--------|
| A1 | Register with valid data | 201, token returned, role `staff`, no password hash in response | pass |
| A2 | Register duplicate email | 409 | pass |
| A3 | Register with short name, bad email, short password | 400 with `details` for all three fields | pass |
| A4 | Register with password lacking a digit | 400 | pass |
| A5 | Login with valid credentials | 200, 3-part JWT, role `admin` | pass |
| A6 | Login with wrong password | 401, generic message | pass |
| A7 | Login with unknown email | 401, same generic message (no user enumeration) | pass |
| A8 | `/auth/me` without token | 401 | pass |
| A9 | `/auth/me` with tampered token | 401 | pass |
| A10 | `/auth/me` with valid token | 200, current user | pass |
| A11 | Change password: wrong current → 401; correct → 200; new password logs in | pass |

### Products, categories, suppliers, users (`tests/products.test.js`)

| ID | Test | Expected | Result |
|----|------|----------|--------|
| P1 | List products without token | 401 | pass |
| P2 | Paginated list `limit=5` | 5 rows, correct `meta` | pass |
| P3 | Search `EL-00` | only matching SKUs | pass |
| P4 | `lowStock=true` | all rows have `quantity <= reorderLevel` | pass |
| P5 | Invalid sort key | 400 | pass |
| P6 | Create product with opening stock | 201, IN movement logged | pass |
| P7 | Duplicate SKU | 409 | pass |
| P8 | Negative price / unknown category | 400 | pass |
| P9 | Get by id / missing id | 200 / 404 | pass |
| P10 | Update product | 200, new values | pass |
| P11 | Delete product then fetch | 204 then 404 | pass |
| C1 | Delete category in use | 409 | pass |
| C2 | Create, update, delete category | 201 / 200 / 204 | pass |
| S1 | Staff reads suppliers / staff creates supplier | 200 / 403 | pass |
| S2 | Admin creates supplier | 201 | pass |
| U1 | Staff lists users | 403 | pass |
| U2 | Admin lists users | 200, no password hashes | pass |
| U3 | Admin changes own role | 400 | pass |

### Stock, sales, reports (`tests/sales.test.js`)

| ID | Test | Expected | Result |
|----|------|----------|--------|
| M1 | IN movement | 201, stock +5, movement logged | pass |
| M2 | OUT larger than stock | 400, stock unchanged | pass |
| M3 | ADJUST to 18 | 201, stock = 18, logged delta −7 | pass |
| M4 | Invalid type / unknown product | 400 / 404 | pass |
| T1 | Sale with duplicate lines | 201, lines merged, stock −4, OUT movement with `Sale #n` | pass |
| T2 | Client sends its own price | ignored, server price used | pass |
| T3 | Sale with one insufficient line | 400 with detail, **no** partial change (rollback) | pass |
| T4 | Empty items / quantity 0 | 400 | pass |
| T5 | Sales list pagination and date filter; invalid date | 200 / 200 / 400 | pass |
| T6 | Staff cancels sale → 403; admin cancels → 204 and stock restored; sale then 404 | pass |
| T7 | Delete product that was sold | 409 | pass |
| R1 | Summary report shape | numbers present | pass |
| R2 | Sales trend `days=7` | 7 points, `YYYY-MM-DD` | pass |
| R3 | CSV export | 200, `text/csv`, attachment header, header row | pass |
| R4 | Unknown export type | 400 | pass |

### Security (`tests/security.test.js`)

| ID | Test | Expected | Result |
|----|------|----------|--------|
| X1 | Helmet headers present, `X-Powered-By` absent | pass |
| X2 | Request from unknown `Origin` | 403 | pass |
| X3 | SQL injection in `search` (`' OR 1=1 --`) | treated as text, 0 rows, tables intact | pass |
| X4 | SQL injection in JSON body (`DROP TABLE users`) | stored as text, users table intact | pass |
| X5 | XSS payload in category name | stored as data, JSON response (escaped on output by `UI.esc`) | pass |
| X6 | Malformed JSON | 400 | pass |
| X7 | Body > 100 kB | 413 | pass |
| X8 | Unknown API route | JSON 404 | pass |
| X9 | Expired JWT | 401 "expired" | pass |
| X10 | JWT signed with another secret | 401 | pass |

## Manual test cases (browser)

| ID | Steps | Expected | Result |
|----|-------|----------|--------|
| B1 | Submit login form empty | fields turn red, no request sent (client-side validation) | pass |
| B2 | Login with demo admin | redirected to dashboard, KPIs and charts render | pass |
| B3 | Products: type in search | list filters after a short delay, pagination resets | pass |
| B4 | Add product with SKU `a b` | browser blocks (pattern), message shown | pass |
| B5 | Add product with duplicate SKU | server 409 shown in the form alert | pass |
| B6 | Record OUT larger than stock | inline error under quantity | pass |
| B7 | Make a sale with two items | receipt modal, stock reduced in product list | pass |
| B8 | Staff user opens Users page | redirected with "no permission" toast; link hidden in sidebar | pass |
| B9 | Resize to 375 px | sidebar becomes off-canvas, tables become cards | pass |
| B10 | Export inventory CSV | file downloads, opens in Excel with UTF-8 | pass |
| B11 | Open `/api/products` without token in address bar | JSON 401 | pass |
| B12 | Unknown page `/nothing` | custom 404 page | pass |

## Defects found and fixed during development

| # | Defect | Cause | Fix |
|---|--------|-------|-----|
| 1 | Login from the browser failed with "Origin not allowed by CORS" although curl worked | browsers send an `Origin` header on same-origin POST; the CORS whitelist only allowed listed origins | CORS now also accepts the server's own origin (`req.protocol://host`) |
| 2 | Sales trend showed each day shifted one day back | `DATE` values were converted to JS `Date` at local midnight by node-postgres and then re-serialised | return the day as text with `to_char()` in SQL |
| 3 | `npm run db:setup` failed with "password authentication failed" | a locally installed PostgreSQL already listened on 5432, hiding the Docker container | container published on host port 5433 |
| 4 | Print button and image fallback silently did nothing | inline `onclick` / `onerror` attributes blocked by CSP `script-src-attr 'none'` | moved to `addEventListener` |

## How to reproduce the protocol evidence for the report

1. Open the deployed site, press F12 → Network, log in.
2. Select the `login` request: show method `POST`, URL, `Content-Type`, request body, status `200`, response JSON with the token.
3. Repeat with a wrong password to capture `401`.
4. Select any `/api/products` request: show the `Authorization: Bearer …` request header and the `Content-Security-Policy` / `Strict-Transport-Security` response headers.
5. Click the padlock in the address bar to show the TLS certificate issued for the `onrender.com` host.
