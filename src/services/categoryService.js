const { query } = require('../db/pool');
const ApiError = require('../utils/ApiError');

async function list() {
  // Include how many products each category has: useful in the UI and for
  // explaining why a category cannot be deleted.
  const { rows } = await query(
    `SELECT c.id, c.name, c.description, c.created_at AS "createdAt",
            COUNT(p.id)::int AS "productCount"
     FROM categories c
     LEFT JOIN products p ON p.category_id = c.id
     GROUP BY c.id
     ORDER BY c.name`,
  );
  return rows;
}

async function getById(id) {
  const { rows } = await query(
    'SELECT id, name, description, created_at AS "createdAt" FROM categories WHERE id = $1',
    [id],
  );
  if (!rows[0]) throw ApiError.notFound('Category not found');
  return rows[0];
}

async function create({ name, description }) {
  const { rows } = await query(
    `INSERT INTO categories (name, description) VALUES ($1, $2)
     RETURNING id, name, description, created_at AS "createdAt"`,
    [name, description || null],
  );
  return rows[0];
}

async function update(id, { name, description }) {
  const { rows } = await query(
    `UPDATE categories SET name = $1, description = $2 WHERE id = $3
     RETURNING id, name, description, created_at AS "createdAt"`,
    [name, description || null, id],
  );
  if (!rows[0]) throw ApiError.notFound('Category not found');
  return rows[0];
}

async function remove(id) {
  const used = await query('SELECT COUNT(*)::int AS n FROM products WHERE category_id = $1', [id]);
  if (used.rows[0].n > 0) {
    throw ApiError.conflict(`Category is used by ${used.rows[0].n} product(s) and cannot be deleted`);
  }
  const result = await query('DELETE FROM categories WHERE id = $1', [id]);
  if (result.rowCount === 0) throw ApiError.notFound('Category not found');
}

module.exports = { list, getById, create, update, remove };
