const { query } = require('../db/pool');

async function summary() {
  const { rows } = await query(`
    SELECT
      (SELECT COUNT(*)::int FROM products)                                             AS "productCount",
      (SELECT COUNT(*)::int FROM categories)                                           AS "categoryCount",
      (SELECT COUNT(*)::int FROM suppliers)                                            AS "supplierCount",
      (SELECT COALESCE(SUM(quantity), 0)::int FROM products)                           AS "unitsInStock",
      (SELECT COALESCE(SUM(quantity * cost_price), 0)::float FROM products)            AS "stockValueCost",
      (SELECT COALESCE(SUM(quantity * sale_price), 0)::float FROM products)            AS "stockValueRetail",
      (SELECT COUNT(*)::int FROM products WHERE quantity <= reorder_level)             AS "lowStockCount",
      (SELECT COUNT(*)::int FROM products WHERE quantity = 0)                          AS "outOfStockCount",
      (SELECT COALESCE(SUM(total_amount), 0)::float FROM sales
         WHERE created_at >= CURRENT_DATE)                                             AS "salesToday",
      (SELECT COUNT(*)::int FROM sales WHERE created_at >= CURRENT_DATE)               AS "salesTodayCount",
      (SELECT COALESCE(SUM(total_amount), 0)::float FROM sales
         WHERE created_at >= date_trunc('month', CURRENT_DATE))                        AS "salesThisMonth",
      (SELECT COUNT(*)::int FROM sales
         WHERE created_at >= date_trunc('month', CURRENT_DATE))                        AS "salesThisMonthCount"
  `);
  return rows[0];
}

/** Revenue and number of sales per day for the last N days (gaps filled with 0). */
async function salesTrend(days) {
  const { rows } = await query(
    // The day is returned as text (YYYY-MM-DD) on purpose: a DATE column would
    // be turned into a JS Date at local midnight by node-postgres and could
    // shift by one day when converted back to a string.
    `SELECT to_char(d, 'YYYY-MM-DD') AS day,
            COALESCE(SUM(s.total_amount), 0)::float AS revenue,
            COUNT(s.id)::int AS "salesCount"
     FROM generate_series(CURRENT_DATE - ($1::int - 1), CURRENT_DATE, INTERVAL '1 day') AS d
     LEFT JOIN sales s ON s.created_at::date = d::date
     GROUP BY d
     ORDER BY d`,
    [days],
  );
  return rows;
}

async function topProducts(limit, days) {
  const { rows } = await query(
    `SELECT p.id, p.sku, p.name,
            SUM(si.quantity)::int AS "unitsSold",
            SUM(si.quantity * si.unit_price)::float AS revenue
     FROM sale_items si
     JOIN sales s ON s.id = si.sale_id
     JOIN products p ON p.id = si.product_id
     WHERE s.created_at >= CURRENT_DATE - $2::int
     GROUP BY p.id
     ORDER BY "unitsSold" DESC, revenue DESC
     LIMIT $1`,
    [limit, days],
  );
  return rows;
}

async function stockByCategory() {
  const { rows } = await query(`
    SELECT c.id, c.name,
           COUNT(p.id)::int AS "productCount",
           COALESCE(SUM(p.quantity), 0)::int AS units,
           COALESCE(SUM(p.quantity * p.cost_price), 0)::float AS "valueCost"
    FROM categories c
    LEFT JOIN products p ON p.category_id = c.id
    GROUP BY c.id
    ORDER BY units DESC, c.name`);
  return rows;
}

/** Minimal CSV encoder: quotes every field and escapes embedded quotes. */
function toCsv(headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(esc).join(',')];
  for (const r of rows) lines.push(headers.map((h) => esc(r[h])).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`; // BOM so Excel opens UTF-8 correctly
}

async function exportCsv(type) {
  if (type === 'inventory') {
    const { rows } = await query(`
      SELECT p.sku, p.name, c.name AS category, s.name AS supplier,
             p.quantity, p.reorder_level, p.cost_price, p.sale_price,
             (p.quantity * p.cost_price) AS stock_value
      FROM products p
      JOIN categories c ON c.id = p.category_id
      LEFT JOIN suppliers s ON s.id = p.supplier_id
      ORDER BY p.sku`);
    return toCsv(['sku', 'name', 'category', 'supplier', 'quantity', 'reorder_level', 'cost_price', 'sale_price', 'stock_value'], rows);
  }
  if (type === 'sales') {
    const { rows } = await query(`
      SELECT s.id AS sale_id, s.created_at, s.customer_name, u.name AS sold_by,
             p.sku, p.name AS product, si.quantity, si.unit_price,
             (si.quantity * si.unit_price) AS line_total
      FROM sales s
      JOIN sale_items si ON si.sale_id = s.id
      JOIN products p ON p.id = si.product_id
      LEFT JOIN users u ON u.id = s.user_id
      ORDER BY s.created_at DESC, s.id, si.id`);
    return toCsv(['sale_id', 'created_at', 'customer_name', 'sold_by', 'sku', 'product', 'quantity', 'unit_price', 'line_total'], rows);
  }
  const { rows } = await query(`
    SELECT m.created_at, p.sku, p.name AS product, m.type, m.quantity, m.note, u.name AS by_user
    FROM stock_movements m
    JOIN products p ON p.id = m.product_id
    LEFT JOIN users u ON u.id = m.user_id
    ORDER BY m.created_at DESC`);
  return toCsv(['created_at', 'sku', 'product', 'type', 'quantity', 'note', 'by_user'], rows);
}

module.exports = { summary, salesTrend, topProducts, stockByCategory, exportCsv };
