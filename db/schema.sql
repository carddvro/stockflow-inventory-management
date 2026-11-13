-- =====================================================================
--  StockFlow - Inventory Management System
--  Database schema (PostgreSQL 14+)
--
--  Seven related tables in third normal form:
--    users            people who log in (admin / staff)
--    categories       product grouping
--    suppliers        companies products are bought from
--    products         the stock items themselves
--    stock_movements  audit log of every quantity change (IN / OUT / ADJUST)
--    sales            a sale transaction (header)
--    sale_items       the lines of a sale (which product, how many, price)
--
--  This file is idempotent: it drops and recreates everything.
-- =====================================================================

DROP TABLE IF EXISTS sale_items CASCADE;
DROP TABLE IF EXISTS sales CASCADE;
DROP TABLE IF EXISTS stock_movements CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS suppliers CASCADE;
DROP TABLE IF EXISTS categories CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- ---------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------
CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100)  NOT NULL,
  email         VARCHAR(255)  NOT NULL UNIQUE,
  password_hash VARCHAR(255)  NOT NULL,                 -- bcrypt hash, never the plain password
  role          VARCHAR(20)   NOT NULL DEFAULT 'staff'
                CHECK (role IN ('admin', 'staff')),
  is_active     BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- categories
-- ---------------------------------------------------------------------
CREATE TABLE categories (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(100) NOT NULL UNIQUE,
  description TEXT,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- suppliers
-- ---------------------------------------------------------------------
CREATE TABLE suppliers (
  id             SERIAL PRIMARY KEY,
  name           VARCHAR(150) NOT NULL UNIQUE,
  contact_person VARCHAR(100),
  phone          VARCHAR(30),
  email          VARCHAR(255),
  address        TEXT,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- products
-- ---------------------------------------------------------------------
CREATE TABLE products (
  id            SERIAL PRIMARY KEY,
  sku           VARCHAR(50)    NOT NULL UNIQUE,         -- stock keeping unit, human readable code
  name          VARCHAR(150)   NOT NULL,
  description   TEXT,
  image_url     VARCHAR(500),
  category_id   INTEGER        NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  supplier_id   INTEGER                 REFERENCES suppliers(id)  ON DELETE SET NULL,
  cost_price    NUMERIC(12,2)  NOT NULL CHECK (cost_price  >= 0),
  sale_price    NUMERIC(12,2)  NOT NULL CHECK (sale_price  >= 0),
  quantity      INTEGER        NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  reorder_level INTEGER        NOT NULL DEFAULT 5 CHECK (reorder_level >= 0),
  created_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_products_category ON products(category_id);
CREATE INDEX idx_products_supplier ON products(supplier_id);
CREATE INDEX idx_products_name     ON products(LOWER(name));

-- ---------------------------------------------------------------------
-- stock_movements  (append-only history of quantity changes)
-- ---------------------------------------------------------------------
CREATE TABLE stock_movements (
  id          SERIAL PRIMARY KEY,
  product_id  INTEGER     NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id     INTEGER              REFERENCES users(id)    ON DELETE SET NULL,
  type        VARCHAR(10) NOT NULL CHECK (type IN ('IN', 'OUT', 'ADJUST')),
  quantity    INTEGER     NOT NULL,                      -- positive for IN/OUT, signed delta for ADJUST
  note        VARCHAR(255),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_movements_product ON stock_movements(product_id);
CREATE INDEX idx_movements_created ON stock_movements(created_at DESC);

-- ---------------------------------------------------------------------
-- sales  (header)  +  sale_items  (lines)
-- ---------------------------------------------------------------------
CREATE TABLE sales (
  id            SERIAL PRIMARY KEY,
  user_id       INTEGER       REFERENCES users(id) ON DELETE SET NULL,
  customer_name VARCHAR(150),
  total_amount  NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sales_created ON sales(created_at DESC);

CREATE TABLE sale_items (
  id          SERIAL PRIMARY KEY,
  sale_id     INTEGER       NOT NULL REFERENCES sales(id)    ON DELETE CASCADE,
  product_id  INTEGER       NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity    INTEGER       NOT NULL CHECK (quantity > 0),
  unit_price  NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  UNIQUE (sale_id, product_id)                            -- one line per product per sale
);

CREATE INDEX idx_sale_items_product ON sale_items(product_id);

-- ---------------------------------------------------------------------
-- updated_at trigger for users and products
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
