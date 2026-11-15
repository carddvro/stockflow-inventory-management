# Database design

PostgreSQL schema in [`db/schema.sql`](../db/schema.sql); demo data in [`db/seed.sql`](../db/seed.sql).

## ER diagram

```mermaid
erDiagram
    USERS ||--o{ STOCK_MOVEMENTS : records
    USERS ||--o{ SALES : makes
    CATEGORIES ||--o{ PRODUCTS : groups
    SUPPLIERS o|--o{ PRODUCTS : supplies
    PRODUCTS ||--o{ STOCK_MOVEMENTS : has
    PRODUCTS ||--o{ SALE_ITEMS : "sold as"
    SALES ||--|{ SALE_ITEMS : contains

    USERS {
        serial id PK
        varchar name
        varchar email UK
        varchar password_hash
        varchar role "admin | staff"
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    CATEGORIES {
        serial id PK
        varchar name UK
        text description
        timestamptz created_at
    }
    SUPPLIERS {
        serial id PK
        varchar name UK
        varchar contact_person
        varchar phone
        varchar email
        text address
        timestamptz created_at
    }
    PRODUCTS {
        serial id PK
        varchar sku UK
        varchar name
        text description
        varchar image_url
        int category_id FK
        int supplier_id FK "nullable"
        numeric cost_price "CHECK >= 0"
        numeric sale_price "CHECK >= 0"
        int quantity "CHECK >= 0"
        int reorder_level "CHECK >= 0"
        timestamptz created_at
        timestamptz updated_at
    }
    STOCK_MOVEMENTS {
        serial id PK
        int product_id FK
        int user_id FK "nullable"
        varchar type "IN | OUT | ADJUST"
        int quantity "signed for ADJUST"
        varchar note
        timestamptz created_at
    }
    SALES {
        serial id PK
        int user_id FK "nullable"
        varchar customer_name
        numeric total_amount "CHECK >= 0"
        timestamptz created_at
    }
    SALE_ITEMS {
        serial id PK
        int sale_id FK
        int product_id FK
        int quantity "CHECK > 0"
        numeric unit_price "CHECK >= 0"
    }
```

(GitHub renders Mermaid automatically. For the report, paste the block into https://mermaid.live and export PNG, or redraw in draw.io.)

## Tables and relationships

| Table | Purpose | Key relationships |
|-------|---------|-------------------|
| `users` | accounts that log in | referenced by `stock_movements.user_id`, `sales.user_id` (ON DELETE SET NULL so history survives account deletion) |
| `categories` | product grouping | `products.category_id` ON DELETE RESTRICT – a category with products cannot be deleted |
| `suppliers` | vendors | `products.supplier_id` ON DELETE SET NULL – deleting a supplier detaches its products |
| `products` | stock items with current `quantity` | parent of movements and sale lines |
| `stock_movements` | append-only audit log of every quantity change | `product_id` ON DELETE CASCADE |
| `sales` | sale header (who, when, customer, total) | parent of `sale_items` |
| `sale_items` | sale lines | `sale_id` ON DELETE CASCADE, `product_id` ON DELETE RESTRICT (a sold product cannot be deleted), `UNIQUE(sale_id, product_id)` |

## Normalisation

- **1NF** – every column holds an atomic value; repeating groups (sale lines) live in their own table `sale_items`.
- **2NF** – all non-key columns depend on the whole primary key (all keys are single surrogate ids; `sale_items` has a composite unique key but its attributes depend on the row id).
- **3NF** – no transitive dependencies: category and supplier names are stored once and referenced by id; a product's category name is never duplicated in `products`.
- One deliberate denormalisation: `sales.total_amount` stores the sum of its lines, and `sale_items.unit_price` copies the product price at the time of sale. Both are historical facts (price changes must not rewrite old receipts) and are written inside the same transaction, so they cannot drift.
- `products.quantity` is the current balance; `stock_movements` is the ledger. The balance is updated in the same transaction as the ledger row (with `SELECT … FOR UPDATE` on the product) so the two always agree.

## Constraints and integrity

- `CHECK` constraints prevent negative stock, negative prices and invalid roles/types.
- `UNIQUE` on `users.email`, `categories.name`, `suppliers.name`, `products.sku`.
- Triggers keep `updated_at` current on `users` and `products`.
- Indexes on foreign keys, `LOWER(products.name)` (search), `created_at DESC` (recent lists).

## How CRUD is implemented

All data access goes through `src/services/*.js` using `pool.query(text, params)` from `src/db/pool.js`. Example from `productService.js`:

```js
await query(
  `UPDATE products SET name = $1, sale_price = $2 WHERE id = $3`,
  [name, salePrice, id],
);
```

Values are passed as parameters (`$1`, `$2`…) and never concatenated into SQL, so user input is always treated as data. Sortable columns are mapped through a whitelist object before they reach `ORDER BY`. Multi-step operations (create product with opening stock, sale, stock movement, cancel sale) run inside `withTransaction()` which issues `BEGIN` / `COMMIT` / `ROLLBACK`.

## Demo data

- 2 users (admin + staff, password `Password123!`), 5 categories, 4 suppliers, 15 products (several at or below reorder level, one out of stock).
- Opening-stock movements for every product, 4 historical sales spread over the last month with matching OUT movements, so the dashboard and reports are populated immediately.
