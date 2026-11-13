const { query, withTransaction } = require('../db/pool');
const ApiError = require('../utils/ApiError');

const SALE_SELECT = `
  SELECT s.id, s.customer_name AS "customerName", s.total_amount::float AS "totalAmount",
         s.created_at AS "createdAt", s.user_id AS "userId", u.name AS "userName",
         (SELECT COUNT(*)::int FROM sale_items si WHERE si.sale_id = s.id) AS "itemCount"
  FROM sales s
  LEFT JOIN users u ON u.id = s.user_id`;

async function list(filters, { limit, offset }) {
  const where = [];
  const params = [];
  if (filters.from) {
    params.push(filters.from);
    where.push(`s.created_at >= $${params.length}::date`);
  }
  if (filters.to) {
    params.push(filters.to);
    // "to" is inclusive: everything before the start of the following day
    where.push(`s.created_at < ($${params.length}::date + INTERVAL '1 day')`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const count = await query(`SELECT COUNT(*)::int AS total FROM sales s ${whereSql}`, params);
  params.push(limit, offset);
  const { rows } = await query(
    `${SALE_SELECT} ${whereSql}
     ORDER BY s.created_at DESC, s.id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { rows, total: count.rows[0].total };
}

async function getById(id) {
  const sale = await query(`${SALE_SELECT} WHERE s.id = $1`, [id]);
  if (!sale.rows[0]) throw ApiError.notFound('Sale not found');
  const items = await query(
    `SELECT si.id, si.product_id AS "productId", p.sku, p.name AS "productName",
            si.quantity, si.unit_price::float AS "unitPrice",
            (si.quantity * si.unit_price)::float AS "lineTotal"
     FROM sale_items si
     JOIN products p ON p.id = si.product_id
     WHERE si.sale_id = $1
     ORDER BY si.id`,
    [id],
  );
  return { ...sale.rows[0], items: items.rows };
}

/**
 * Create a sale. Everything happens in ONE transaction:
 *   1. lock each product row and check there is enough stock
 *   2. insert the sale header
 *   3. insert the lines using the server-side price
 *   4. decrease product quantities
 *   5. write an OUT stock movement per line
 * If any step fails nothing is written (ROLLBACK).
 */
async function create({ customerName, items }, user) {
  // Merge duplicate product lines, e.g. the same product added twice.
  const merged = new Map();
  for (const item of items) {
    const pid = Number(item.productId);
    merged.set(pid, (merged.get(pid) || 0) + Number(item.quantity));
  }

  const saleId = await withTransaction(async (client) => {
    const productIds = [...merged.keys()];
    const { rows: products } = await client.query(
      `SELECT id, name, sale_price, quantity FROM products WHERE id = ANY($1::int[]) FOR UPDATE`,
      [productIds],
    );
    const byId = new Map(products.map((p) => [p.id, p]));

    const problems = [];
    for (const [pid, qty] of merged) {
      const p = byId.get(pid);
      if (!p) problems.push({ field: 'items', message: `Product ${pid} does not exist` });
      else if (p.quantity < qty) problems.push({ field: 'items', message: `${p.name}: only ${p.quantity} in stock, ${qty} requested` });
    }
    if (problems.length) throw ApiError.badRequest('Sale cannot be completed', problems);

    const header = await client.query(
      `INSERT INTO sales (user_id, customer_name, total_amount) VALUES ($1, $2, 0) RETURNING id`,
      [user.id, customerName || null],
    );
    const id = header.rows[0].id;

    let total = 0;
    for (const [pid, qty] of merged) {
      const p = byId.get(pid);
      const unitPrice = Number(p.sale_price);
      total += unitPrice * qty;
      await client.query(
        `INSERT INTO sale_items (sale_id, product_id, quantity, unit_price) VALUES ($1, $2, $3, $4)`,
        [id, pid, qty, unitPrice],
      );
      await client.query('UPDATE products SET quantity = quantity - $1 WHERE id = $2', [qty, pid]);
      await client.query(
        `INSERT INTO stock_movements (product_id, user_id, type, quantity, note)
         VALUES ($1, $2, 'OUT', $3, $4)`,
        [pid, user.id, qty, `Sale #${id}`],
      );
    }
    await client.query('UPDATE sales SET total_amount = $1 WHERE id = $2', [total.toFixed(2), id]);
    return id;
  });

  return getById(saleId);
}

/** Admin only: delete a sale and put the stock back. */
async function remove(id, user) {
  await withTransaction(async (client) => {
    const sale = await client.query('SELECT id FROM sales WHERE id = $1 FOR UPDATE', [id]);
    if (!sale.rows[0]) throw ApiError.notFound('Sale not found');

    const { rows: items } = await client.query(
      'SELECT product_id, quantity FROM sale_items WHERE sale_id = $1',
      [id],
    );
    for (const item of items) {
      await client.query('UPDATE products SET quantity = quantity + $1 WHERE id = $2', [item.quantity, item.product_id]);
      await client.query(
        `INSERT INTO stock_movements (product_id, user_id, type, quantity, note)
         VALUES ($1, $2, 'IN', $3, $4)`,
        [item.product_id, user.id, item.quantity, `Sale #${id} cancelled`],
      );
    }
    await client.query('DELETE FROM sales WHERE id = $1', [id]); // sale_items cascade
  });
}

module.exports = { list, getById, create, remove };
