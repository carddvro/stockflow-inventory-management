// Application entry point: optionally prepares the database, then starts
// listening. Binding to 0.0.0.0 is required inside Docker and on Render.
const config = require('./config');
const app = require('./app');
const { pool } = require('./db/pool');
const { ensureSchema } = require('../db/setup');

async function start() {
  try {
    // Verify the database is reachable before accepting traffic.
    await pool.query('SELECT 1');
    console.log('[db] connected');

    if (config.db.autoMigrate) {
      await ensureSchema();
    }

    const server = app.listen(config.port, '0.0.0.0', () => {
      console.log(`[server] StockFlow listening on port ${config.port} (${config.env})`);
    });

    // Graceful shutdown: stop accepting connections, then close the pool.
    const shutdown = (signal) => {
      console.log(`[server] ${signal} received, shutting down`);
      server.close(async () => {
        await pool.end();
        process.exit(0);
      });
    };
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('[server] failed to start:', err.message);
    process.exit(1);
  }
}

start();
