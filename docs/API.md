# REST API reference

Base URL: `http://localhost:3000/api` (local) or `https://<your-service>.onrender.com/api`.

- All requests and responses use `application/json` (except the CSV export).
- Authentication: `Authorization: Bearer <JWT>` header. Tokens are obtained from `/auth/register` or `/auth/login` and expire after `JWT_EXPIRES_IN` (default 8 h).
- Roles: `admin`, `staff`. Endpoints marked **admin** return `403` for staff.
- Lists return `{ "data": [...], "meta": { "page", "limit", "total", "totalPages" } }`.
- Single resources return `{ "data": {...} }`.

## Error format

Every error has the same shape:

```json
{ "error": { "status": 400, "message": "Validation failed",
             "details": [ { "field": "email", "message": "Valid email required" } ] } }
```

| Status | Meaning |
|--------|---------|
| 400 | validation failed, insufficient stock, malformed JSON |
| 401 | missing / invalid / expired token, wrong credentials |
| 403 | role not allowed, CORS origin rejected, deactivated account |
| 404 | resource or route not found |
| 409 | unique value already exists, record still referenced |
| 413 | body larger than 100 kB |
| 429 | rate limit (600 req / 15 min per IP on `/api`, 20 on login/register) |
| 500 | unexpected server error (details are logged, never returned in production) |

## Health

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/health` | – | `{ status: "ok", env, time }` |

## Auth

| Method | Path | Auth | Body | Success |
|--------|------|------|------|---------|
| POST | `/auth/register` | – | `{ name, email, password }` | `201 { user, token }` – first account becomes admin |
| POST | `/auth/login` | – | `{ email, password }` | `200 { user, token }` |
| GET | `/auth/me` | token | – | `200 { user }` |
| PUT | `/auth/password` | token | `{ currentPassword, newPassword }` | `200 { message }` |

Password rules: 8–72 characters, at least one letter and one digit.

### Example: login

Request

```http
POST /api/auth/login HTTP/1.1
Host: localhost:3000
Content-Type: application/json

{ "email": "admin@stockflow.local", "password": "Password123!" }
```

Response `200 OK`

```json
{
  "user": { "id": 1, "name": "Alice Admin", "email": "admin@stockflow.local", "role": "admin", "isActive": true },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...."
}
```

Failure `401 Unauthorized`

```json
{ "error": { "status": 401, "message": "Invalid email or password" } }
```

## Categories

| Method | Path | Auth | Body |
|--------|------|------|------|
| GET | `/categories` | token | – (includes `productCount`) |
| GET | `/categories/:id` | token | – |
| POST | `/categories` | token | `{ name, description? }` → 201 |
| PUT | `/categories/:id` | token | `{ name, description? }` |
| DELETE | `/categories/:id` | token | → 204, or 409 if products use it |

## Suppliers

| Method | Path | Auth | Body |
|--------|------|------|------|
| GET | `/suppliers` | token | – (includes `productCount`) |
| GET | `/suppliers/:id` | token | – |
| POST | `/suppliers` | **admin** | `{ name, contactPerson?, phone?, email?, address? }` → 201 |
| PUT | `/suppliers/:id` | **admin** | same |
| DELETE | `/suppliers/:id` | **admin** | → 204 (products keep existing with `supplierId = null`) |

## Products

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/products` | token | list; query: `search`, `categoryId`, `supplierId`, `lowStock=true`, `sort` (`name|sku|quantity|sale_price|created_at`), `order` (`asc|desc`), `page`, `limit` (≤100) |
| GET | `/products/low-stock` | token | products with `quantity <= reorderLevel` |
| GET | `/products/:id` | token | one product |
| GET | `/products/:id/movements` | token | last 200 stock movements of the product |
| POST | `/products` | token | create → 201; opening `quantity` is logged as an IN movement |
| PUT | `/products/:id` | token | update; `quantity` here is treated as a stock-take ADJUST |
| DELETE | `/products/:id` | token | → 204, or 409 if the product appears in sales |

Body for POST/PUT:

```json
{ "sku": "EL-010", "name": "HDMI cable 2m", "description": "", "imageUrl": "https://…",
  "categoryId": 1, "supplierId": 1, "costPrice": 2.5, "salePrice": 6.99,
  "quantity": 40, "reorderLevel": 10 }
```

### Example: create product

```http
POST /api/products HTTP/1.1
Authorization: Bearer <token>
Content-Type: application/json

{ "sku": "EL-010", "name": "HDMI cable 2m", "categoryId": 1, "costPrice": 2.5, "salePrice": 6.99, "quantity": 40 }
```

`201 Created`

```json
{ "data": { "id": 16, "sku": "EL-010", "name": "HDMI cable 2m", "categoryId": 1, "categoryName": "Electronics",
            "supplierId": null, "supplierName": null, "costPrice": 2.5, "salePrice": 6.99,
            "quantity": 40, "reorderLevel": 5, "isLowStock": false, "createdAt": "…", "updatedAt": "…" } }
```

`400 Bad Request` (validation)

```json
{ "error": { "status": 400, "message": "Validation failed",
  "details": [ { "field": "sku", "message": "SKU must be 2-50 characters" },
               { "field": "costPrice", "message": "Cost price must be 0 or more" } ] } }
```

`409 Conflict` (duplicate SKU)

```json
{ "error": { "status": 409, "message": "A record with the same unique value already exists",
  "details": [ { "field": null, "message": "Key (sku)=(EL-010) already exists." } ] } }
```

## Stock movements

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/stock-movements` | token | query: `productId`, `type` (`IN|OUT|ADJUST`), `page`, `limit` |
| POST | `/stock-movements` | token | `{ productId, type, quantity, note? }` → 201 `{ data: { movement, product } }` |

Semantics: `IN` adds `quantity`; `OUT` subtracts and fails with 400 if stock is insufficient; `ADJUST` sets the quantity to exactly `quantity` and logs the signed difference. The product row is locked (`FOR UPDATE`) during the transaction.

## Sales

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/sales` | token | query: `from`, `to` (YYYY-MM-DD, inclusive), `page`, `limit` |
| GET | `/sales/:id` | token | sale with `items[]` |
| POST | `/sales` | token | `{ customerName?, items: [{ productId, quantity }] }` → 201 |
| DELETE | `/sales/:id` | **admin** | cancels the sale and returns the stock → 204 |

Prices are always taken from the product on the server; a `unitPrice` sent by the client is ignored. The whole sale runs in one transaction: if any line has insufficient stock, nothing is written and 400 is returned with a detail per failing line.

## Users (admin)

| Method | Path | Body |
|--------|------|------|
| GET | `/users` | – |
| PATCH | `/users/:id` | `{ role?: "admin"|"staff", isActive?: boolean }` (not on yourself → 400) |
| DELETE | `/users/:id` | → 204 (not on yourself → 400) |

## Reports

| Method | Path | Description |
|--------|------|-------------|
| GET | `/reports/summary` | counts, stock value (cost and retail), low/out-of-stock counts, sales today and this month |
| GET | `/reports/sales-trend?days=30` | one `{ day, revenue, salesCount }` per day (gaps filled with 0) |
| GET | `/reports/top-products?limit=5&days=30` | best sellers by units |
| GET | `/reports/stock-by-category` | product count, units and cost value per category |
| GET | `/reports/export.csv?type=inventory\|sales\|movements` | `text/csv` attachment |

## Security headers (every response)

Set by helmet: `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options`/`frame-ancestors 'none'`. `X-Powered-By` is removed. Rate-limit headers follow the IETF draft (`RateLimit-*`).

## Testing the API manually

With `curl`:

```bash
TOKEN=$(curl -s -X POST localhost:3000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"admin@stockflow.local","password":"Password123!"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
curl -s localhost:3000/api/products?limit=2 -H "Authorization: Bearer $TOKEN"
```

With Postman: create an environment variable `token`, run the login request with a test script `pm.environment.set("token", pm.response.json().token)`, then use `Bearer {{token}}` on the other requests.
