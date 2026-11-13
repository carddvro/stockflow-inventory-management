// Single shared connection pool for the whole application.
// All SQL goes through pool.query(text, params) with $1, $2 ... placeholders,
// which is what protects the application from SQL injection: the database
// driver sends parameters separately from the query text, so user input is
// never interpreted as SQL.
const { Pool } = require('pg');
const config = require('../config');

const pool = new Pool({
  connectionString: config.db.url,
  // Managed PostgreSQL providers (Render, Railway, ...) require TLS.
  ssl: config.db.ssl ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (err) => {
  console.error('[db] unexpected error on idle client', err);
});

/**
 * Convenience wrapper: run a parameterised query and return the result rows.
 */
async function query(text, params = []) {
  const result = await pool.query(text, params);
  return result;
}

/**
 * Run several statements inside one transaction. The callback receives a
 * dedicated client; if it throws, everything is rolled back.
 *   await withTransaction(async (client) => { await client.query(...); });
 */
async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, withTransaction };
