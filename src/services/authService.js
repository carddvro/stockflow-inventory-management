const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { query } = require('../db/pool');
const ApiError = require('../utils/ApiError');

const BCRYPT_ROUNDS = 12;

/** Public representation of a user: never includes the password hash. */
function toPublicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

function signToken(user) {
  // "sub" (subject) is the standard JWT claim for the user id.
  return jwt.sign({ sub: user.id, role: user.role }, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  });
}

async function register({ name, email, password }) {
  const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
  if (existing.rowCount > 0) {
    throw ApiError.conflict('An account with this email already exists');
  }

  // The very first account becomes the administrator so the system can be
  // bootstrapped without manual database edits. Everyone after that is staff.
  const { rows: countRows } = await query('SELECT COUNT(*)::int AS count FROM users');
  const role = countRows[0].count === 0 ? 'admin' : 'staff';

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const { rows } = await query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, role, is_active, created_at`,
    [name, email, passwordHash, role],
  );
  const user = toPublicUser(rows[0]);
  return { user, token: signToken(user) };
}

async function login({ email, password }) {
  const { rows } = await query(
    'SELECT id, name, email, role, is_active, created_at, password_hash FROM users WHERE email = $1',
    [email],
  );
  const row = rows[0];

  // Compare against a dummy hash when the user does not exist so that the
  // response time does not reveal whether the email is registered.
  const hash = row ? row.password_hash : '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva';
  const ok = await bcrypt.compare(password, hash);
  if (!row || !ok) {
    throw ApiError.unauthorized('Invalid email or password');
  }
  if (!row.is_active) {
    throw ApiError.forbidden('This account has been deactivated');
  }

  const user = toPublicUser(row);
  return { user, token: signToken(user) };
}

async function changePassword(userId, currentPassword, newPassword) {
  const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [userId]);
  if (!rows[0]) throw ApiError.notFound('User not found');

  const ok = await bcrypt.compare(currentPassword, rows[0].password_hash);
  if (!ok) throw ApiError.unauthorized('Current password is incorrect');

  const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await query('UPDATE users SET password_hash = $1 WHERE id = $2', [newHash, userId]);
}

module.exports = { register, login, changePassword, toPublicUser, signToken };
