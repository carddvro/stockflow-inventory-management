const { query } = require('../db/pool');
const ApiError = require('../utils/ApiError');

const COLUMNS = `id, name, contact_person AS "contactPerson", phone, email, address, created_at AS "createdAt"`;

async function list() {
  const { rows } = await query(
    `SELECT s.id, s.name, s.contact_person AS "contactPerson", s.phone, s.email, s.address,
            s.created_at AS "createdAt", COUNT(p.id)::int AS "productCount"
     FROM suppliers s
     LEFT JOIN products p ON p.supplier_id = s.id
     GROUP BY s.id
     ORDER BY s.name`,
  );
  return rows;
}

async function getById(id) {
  const { rows } = await query(`SELECT ${COLUMNS} FROM suppliers WHERE id = $1`, [id]);
  if (!rows[0]) throw ApiError.notFound('Supplier not found');
  return rows[0];
}

async function create({ name, contactPerson, phone, email, address }) {
  const { rows } = await query(
    `INSERT INTO suppliers (name, contact_person, phone, email, address)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${COLUMNS}`,
    [name, contactPerson || null, phone || null, email || null, address || null],
  );
  return rows[0];
}

async function update(id, { name, contactPerson, phone, email, address }) {
  const { rows } = await query(
    `UPDATE suppliers
     SET name = $1, contact_person = $2, phone = $3, email = $4, address = $5
     WHERE id = $6
     RETURNING ${COLUMNS}`,
    [name, contactPerson || null, phone || null, email || null, address || null, id],
  );
  if (!rows[0]) throw ApiError.notFound('Supplier not found');
  return rows[0];
}

async function remove(id) {
  // products.supplier_id is ON DELETE SET NULL, so deleting a supplier is
  // allowed and simply detaches its products.
  const result = await query('DELETE FROM suppliers WHERE id = $1', [id]);
  if (result.rowCount === 0) throw ApiError.notFound('Supplier not found');
}

module.exports = { list, getById, create, update, remove };
