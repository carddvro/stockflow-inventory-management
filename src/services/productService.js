const { query, withTransaction } = require('../db/pool');
const ApiError = require('../utils/ApiError');

// Column list reused by every SELECT so responses are always the same shape.
const SELECT = `
  SELECT p.id, p.sku, p.name, p.description, p.image_url AS "imageUrl",
         p.category_id AS "categoryId", c.name AS "categoryName",
         p.supplier_id AS "supplierId", s.name AS "supplierName",
         p.cost_price::float AS "costPrice", p.sale_price::float AS "salePrice",
         p.quantity, p.reorder_level AS "reorderLevel",
         (p.quantity <= p.reorder_level) AS "isLowStock",
         p.created_at AS "createdAt", p.updated_at AS "updatedAt"
  FROM products p
  JOIN categories c ON c.id = p.category_id
  LEFT JOIN suppliers s ON s.id = p.supplier_id`;

// Whitelist of sortable columns: the sort key from the query string is
// mapped here and never concatenated into SQL directly.
const SORTABLE = {
  name: 'p.name',
  sku: 'p.sku',
  quantity: 'p.quantity',
  sale_price: 'p.sale_price',
  created_at: 'p.created_at',
};

async function list(filters, { limit, offset }) {
  const where = [];
  const params = [];

  if (filters.search) {
    params.push(`%${filters.search}%`);
    where.push(`(p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`);
  }
  if (filters.categoryId) {
    params.push(filters.categoryId);
    where.push(`p.category_id = $${params.length}`);
  }
  if (filters.supplierId) {
    params.push(filters.supplierId);
    where.push(`p.supplier_id = $${params.length}`);
  }
  if (filters.lowStock) {
    where.push('p.quantity <= p.reorder_level');
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const sortCol = SORTABLE[filters.sort] || 'p.name';
  const sortDir = filters.order === 'desc' ? 'DESC' : 'ASC';

  const countResult = await query(
    `SELECT COUNT(*)::int AS total FROM products p ${whereSql}`,
    params,
  );

  params.push(limit, offset);
  const dataResult = await query(
    `${SELECT} ${whereSql} ORDER BY ${sortCol} ${sortDir}, p.id ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  return { rows: dataResult.rows, total: countResult.rows[0].total };
}

async function lowStock() {
  const { rows } = await query(
    `${SELECT} WHERE p.quantity <= p.reorder_level ORDER BY (p.quantity - p.reorder_level) ASC, p.name`,
  );
  return rows;
}

async function getById(id) {
  const { rows } = await query(`${SELECT} WHERE p.id = $1`, [id]);
  if (!rows[0]) throw ApiError.notFound('Product not found');
  return rows[0];
}

async function movements(productId) {
  await getById(productId); // 404 if the product does not exist
  const { rows } = await query(
    `SELECT m.id, m.type, m.quantity, m.note, m.created_at AS "createdAt",
            u.name AS "userName"
     FROM stock_movements m
     LEFT JOIN users u ON u.id = m.user_id
     WHERE m.product_id = $1
     ORDER BY m.created_at DESC, m.id DESC
     LIMIT 200`,
    [productId],
  );
  return rows;
}

async function assertCategoryAndSupplier(categoryId, supplierId) {
  const cat = await query('SELECT id FROM categories WHERE id = $1', [categoryId]);
  if (!cat.rows[0]) {
    throw ApiError.badRequest('Category does not exist', [{ field: 'categoryId', message: 'Unknown category' }]);
  }
  if (supplierId) {
    const sup = await query('SELECT id FROM suppliers WHERE id = $1', [supplierId]);
    if (!sup.rows[0]) {
      throw ApiError.badRequest('Supplier does not exist', [{ field: 'supplierId', message: 'Unknown supplier' }]);
    }
  }
}

async function create(data, user) {
  const {
    sku, name, description, imageUrl, categoryId, supplierId,
    costPrice, salePrice, quantity = 0, reorderLevel = 5,
  } = data;
  await assertCategoryAndSupplier(Number(categoryId), supplierId ? Number(supplierId) : null);

  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO products
         (sku, name, description, image_url, category_id, supplier_id, cost_price, sale_price, quantity, reorder_level)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id`,
      [
        sku.toUpperCase(), name, description || null, imageUrl || null,
        Number(categoryId), supplierId ? Number(supplierId) : null,
        Number(costPrice), Number(salePrice), Number(quantity), Number(reorderLevel),
      ],
    );
    const id = rows[0].id;

    // Record the opening quantity so the stock history starts from day one.
    if (Number(quantity) > 0) {
      await client.query(
        `INSERT INTO stock_movements (product_id, user_id, type, quantity, note)
         VALUES ($1, $2, 'IN', $3, 'Opening stock')`,
        [id, user.id, Number(quantity)],
      );
    }
    const result = await client.query(`${SELECT} WHERE p.id = $1`, [id]);
    return result.rows[0];
  });
}

async function update(id, data, user) {
  const existing = await getById(id);
  const {
    sku, name, description, imageUrl, categoryId, supplierId,
    costPrice, salePrice, reorderLevel = existing.reorderLevel,
  } = data;
  await assertCategoryAndSupplier(Number(categoryId), supplierId ? Number(supplierId) : null);

  return withTransaction(async (client) => {
    await client.query(
      `UPDATE products
       SET sku = $1, name = $2, description = $3, image_url = $4, category_id = $5,
           supplier_id = $6, cost_price = $7, sale_price = $8, reorder_level = $9
       WHERE id = $10`,
      [
        sku.toUpperCase(), name, description || null, imageUrl || null, Number(categoryId),
        supplierId ? Number(supplierId) : null, Number(costPrice), Number(salePrice),
        Number(reorderLevel), id,
      ],
    );

    // Quantity is normally changed through stock movements, but an explicit
    // quantity in an update is treated as a stock-take adjustment and logged.
    if (data.quantity !== undefined && Number(data.quantity) !== existing.quantity) {
      const delta = Number(data.quantity) - existing.quantity;
      await client.query('UPDATE products SET quantity = $1 WHERE id = $2', [Number(data.quantity), id]);
      await client.query(
        `INSERT INTO stock_movements (product_id, user_id, type, quantity, note)
         VALUES ($1, $2, 'ADJUST', $3, 'Adjusted while editing product')`,
        [id, user.id, delta],
      );
    }
    const result = await client.query(`${SELECT} WHERE p.id = $1`, [id]);
    return result.rows[0];
  });
}

async function remove(id) {
  const sold = await query('SELECT COUNT(*)::int AS n FROM sale_items WHERE product_id = $1', [id]);
  if (sold.rows[0].n > 0) {
    throw ApiError.conflict('Product appears in past sales and cannot be deleted');
  }
  const result = await query('DELETE FROM products WHERE id = $1', [id]);
  if (result.rowCount === 0) throw ApiError.notFound('Product not found');
}

module.exports = { list, lowStock, getById, movements, create, update, remove, SELECT };
