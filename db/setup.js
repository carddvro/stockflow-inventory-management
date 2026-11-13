/**
 * Database setup script.
 *
 *   npm run db:setup         -> creates tables + demo data ONLY if the schema does not exist yet
 *   npm run db:setup:fresh   -> drops everything and recreates tables + demo data
 *
 * The same ensureSchema() function is called by the server on start-up when
 * AUTO_MIGRATE=true (Docker Compose and Render), so a fresh deployment is
 * usable immediately without manual steps.
 */
const fs = require('fs');
const path = require('path');
const { pool } = require('../src/db/pool');

const SCHEMA_FILE = path.join(__dirname, 'schema.sql');
const SEED_FILE = path.join(__dirname, 'seed.sql');

async function schemaExists() {
  const { rows } = await pool.query(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = 'users'
     ) AS present`,
  );
  return rows[0].present;
}

async function runSqlFile(file) {
  const sql = fs.readFileSync(file, 'utf8');
  await pool.query(sql);
}

/**
 * Create schema and seed data if (and only if) the database is empty.
 * Pass { fresh: true } to wipe and rebuild.
 */
async function ensureSchema({ fresh = false, seed = true } = {}) {
  const present = await schemaExists();
  if (present && !fresh) {
    console.log('[db] schema already present, nothing to do');
    return false;
  }
  console.log(`[db] ${present ? 'recreating' : 'creating'} schema from schema.sql`);
  await runSqlFile(SCHEMA_FILE);
  if (seed) {
    console.log('[db] loading demo data from seed.sql');
    await runSqlFile(SEED_FILE);
  }
  console.log('[db] done');
  return true;
}

// Run directly from the command line
if (require.main === module) {
  const fresh = process.argv.includes('--fresh');
  const noSeed = process.argv.includes('--no-seed');
  ensureSchema({ fresh, seed: !noSeed })
    .then(() => pool.end())
    .catch((err) => {
      console.error('[db] setup failed:', err.message);
      process.exit(1);
    });
}

module.exports = { ensureSchema, schemaExists };
