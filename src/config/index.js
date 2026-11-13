// Central place for all configuration. Everything comes from environment
// variables (loaded from .env in development) so that no secret is hard-coded.
require('dotenv').config();

const toBool = (value, fallback = false) => {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
};

const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  isProduction: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',

  db: {
    url: process.env.DATABASE_URL,
    ssl: toBool(process.env.DB_SSL, false),
    autoMigrate: toBool(process.env.AUTO_MIGRATE, false),
  },

  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  },

  // Comma separated list of allowed origins, e.g. "https://app.example.com,http://localhost:5173"
  corsOrigins: (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
};

// Fail fast: refuse to start without the two values the app cannot work without.
if (!config.db.url) {
  throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
}
if (!config.jwt.secret || config.jwt.secret === 'change-me-to-a-long-random-secret') {
  if (config.isProduction) {
    throw new Error('JWT_SECRET must be set to a strong random value in production.');
  }
  // In development/test a weak default is tolerated but we warn loudly.
  config.jwt.secret = config.jwt.secret || 'dev-only-insecure-secret';
  if (!config.isTest) {
    console.warn('[config] WARNING: using a weak JWT_SECRET. Set a real one in .env');
  }
}

module.exports = config;
