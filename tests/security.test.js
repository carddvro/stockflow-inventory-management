const { request, app, pool, auth, adminToken } = require('./helpers');

let admin;
beforeAll(async () => {
  admin = auth(await adminToken());
});
afterAll(() => pool.end());

describe('security hardening', () => {
  it('sends security headers from helmet', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toMatch(/default-src 'self'/);
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('rejects cross-origin requests from unknown origins (403)', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example.com');
    expect(res.status).toBe(403);
  });

  it('treats a SQL injection attempt in search as plain text', async () => {
    const res = await admin.get(`/api/products?search=${encodeURIComponent("' OR 1=1 --")}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(0);
    // the table is still there
    const again = await admin.get('/api/products');
    expect(again.body.meta.total).toBeGreaterThan(0);
  });

  it('treats a SQL injection attempt in a JSON body as plain text', async () => {
    const res = await admin.post('/api/categories').send({ name: "x'); DROP TABLE users; --" });
    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe("x'); DROP TABLE users; --");
    await admin.del(`/api/categories/${res.body.data.id}`);
    const me = await admin.get('/api/auth/me');
    expect(me.status).toBe(200);
  });

  it('stores XSS payloads as data (escaping happens on output)', async () => {
    const res = await admin.post('/api/categories').send({ name: '<script>alert(1)</script>' });
    expect(res.status).toBe(201);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    await admin.del(`/api/categories/${res.body.data.id}`);
  });

  it('rejects malformed JSON (400)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "broken"');
    expect(res.status).toBe(400);
  });

  it('rejects oversized bodies (413)', async () => {
    const res = await admin.post('/api/categories').send({ name: 'big', description: 'x'.repeat(200 * 1024) });
    expect(res.status).toBe(413);
  });

  it('returns a JSON 404 for unknown API routes', async () => {
    const res = await admin.get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.message).toMatch(/not found/i);
  });

  it('rejects an expired token (401)', async () => {
    const jwt = require('jsonwebtoken');
    const expired = jwt.sign({ sub: 1, role: 'admin' }, process.env.JWT_SECRET, { expiresIn: -10 });
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.error.message).toMatch(/expired/i);
  });

  it('rejects a token signed with another secret (401)', async () => {
    const jwt = require('jsonwebtoken');
    const forged = jwt.sign({ sub: 1, role: 'admin' }, 'another-secret');
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });
});
