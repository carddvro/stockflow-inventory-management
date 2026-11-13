const { query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const { toPublicUser } = require('./authService');

async function list() {
  const { rows } = await query(
    'SELECT id, name, email, role, is_active, created_at FROM users ORDER BY created_at ASC',
  );
  return rows.map(toPublicUser);
}

async function update(id, { role, isActive }, actingUser) {
  if (id === actingUser.id) {
    throw ApiError.badRequest('You cannot change your own role or status');
  }
  const { rows } = await query('SELECT id FROM users WHERE id = $1', [id]);
  if (!rows[0]) throw ApiError.notFound('User not found');

  // Build the SET clause dynamically but still with placeholders only.
  const sets = [];
  const params = [];
  if (role !== undefined) {
    params.push(role);
    sets.push(`role = $${params.length}`);
  }
  if (isActive !== undefined) {
    params.push(isActive);
    sets.push(`is_active = $${params.length}`);
  }
  if (sets.length === 0) throw ApiError.badRequest('Nothing to update');

  params.push(id);
  const result = await query(
    `UPDATE users SET ${sets.join(', ')} WHERE id = $${params.length}
     RETURNING id, name, email, role, is_active, created_at`,
    params,
  );
  return toPublicUser(result.rows[0]);
}

async function remove(id, actingUser) {
  if (id === actingUser.id) throw ApiError.badRequest('You cannot delete your own account');
  const result = await query('DELETE FROM users WHERE id = $1', [id]);
  if (result.rowCount === 0) throw ApiError.notFound('User not found');
}

module.exports = { list, update, remove };
