// Runs ONCE before the whole test suite: rebuild the schema and demo data so
// every run starts from the same known state.
require('./setup-env');

module.exports = async () => {
  const { ensureSchema } = require('../db/setup');
  const { pool } = require('../src/db/pool');
  await ensureSchema({ fresh: true, seed: true });
  await pool.end();
};
