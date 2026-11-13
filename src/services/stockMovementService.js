const { query, withTransaction } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const { SELECT: PRODUCT_SELECT } = require('./productService');

async function list(filters, { limit, offset }) {
  const where = [];
  const params = [];
  if (filters.productId) {
    params.push(filters.productId);
    where.push(`m.product_id = $${params.length}`);
  }
  if (filters.type) {
    params.push(filters.type);
    where.push(`m.type = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const count = await query(`SELECT COUNT(*)::int AS total FROM stock_movements m ${whereSql}`, params);
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT m.id, m.type, m.quantity, m.note, m.created_at AS "createdAt",
            m.product_id AS "productId", p.sku, p.name AS "productName",
            u.name AS "userName"
     FROM stock_movements m
     JOIN products p ON p.id = m.product_id
     LEFT JOIN users u ON u.id = m.user_id
     ${whereSql}
     ORDER BY m.created_at DESC, m.id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { rows, total: count.rows[0].total };
}

/**
 * Apply a stock movement atomically. The product row is locked
 * (SELECT ... FOR UPDATE) so two staff members changing the same product at
 * the same moment cannot produce a wrong quantity.
 */
async function create({ productId, type, quantity, note }, user) {
  const qty = Number(quantity);
  if ((type === 'IN' || type === 'OUT') && qty <= 0) {
    throw ApiError.badRequest('Quantity must be greater than 0 for IN and OUT movements', [
      { field: 'quantity', message: 'Must be greater than 0' },
    ]);
  }

  return withTransaction(async (client) => {
    const current = await client.query(
      'SELECT id, quantity FROM products WHERE id = $1 FOR UPDATE',
      [Number(productId)],
    );
    const product = current.rows[0];
    if (!product) throw ApiError.notFound('Product not found');

    let newQuantity;
    let logged; // value stored in stock_movements.quantity
    if (type === 'IN') {
      newQuantity = product.quantity + qty;
      logged = qty;
    } else if (type === 'OUT') {
      if (qty > product.quantity) {
        throw ApiError.badRequest(
          `Cannot remove ${qty}: only ${product.quantity} in stock`,
          [{ field: 'quantity', message: `Only ${product.quantity} available` }],
        );
      }
      newQuantity = product.quantity - qty;
      logged = qty;
    } else {
      // ADJUST: set the absolute quantity, log the signed difference
      newQuantity = qty;
      logged = qty - product.quantity;
    }

    await client.query('UPDATE products SET quantity = $1 WHERE id = $2', [newQuantity, product.id]);
    const inserted = await client.query(
      `INSERT INTO stock_movements (product_id, user_id, type, quantity, note)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, type, quantity, note, created_at AS "createdAt"`,
      [product.id, user.id, type, logged, note || null],
    );
    const updated = await client.query(`${PRODUCT_SELECT} WHERE p.id = $1`, [product.id]);
    return { movement: inserted.rows[0], product: updated.rows[0] };
  });
}

module.exports = { list, create };
