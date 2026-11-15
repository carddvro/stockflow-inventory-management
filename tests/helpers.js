const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/db/pool');

const ADMIN = { email: 'admin@stockflow.local', password: 'Password123!' };
const STAFF = { email: 'staff@stockflow.local', password: 'Password123!' };

async function login(credentials) {
  const res = await request(app).post('/api/auth/login').send(credentials);
  if (res.status !== 200) throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.token;
}

const adminToken = () => login(ADMIN);
const staffToken = () => login(STAFF);

/** Returns a supertest agent helper that sets the bearer token. */
const auth = (token) => ({
  get: (url) => request(app).get(url).set('Authorization', `Bearer ${token}`),
  post: (url) => request(app).post(url).set('Authorization', `Bearer ${token}`),
  put: (url) => request(app).put(url).set('Authorization', `Bearer ${token}`),
  patch: (url) => request(app).patch(url).set('Authorization', `Bearer ${token}`),
  del: (url) => request(app).delete(url).set('Authorization', `Bearer ${token}`),
});

module.exports = { request, app, pool, ADMIN, STAFF, login, adminToken, staffToken, auth };
