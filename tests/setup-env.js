// Runs before every test file (jest "setupFiles").
// Tests use TEST_DATABASE_URL when it is set, otherwise DATABASE_URL.
// WARNING: the test run drops and recreates every table in that database.
process.env.NODE_ENV = 'test';
require('dotenv').config();
if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
