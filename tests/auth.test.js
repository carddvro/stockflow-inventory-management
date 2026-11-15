const { request, app, pool, ADMIN, auth, adminToken } = require('./helpers');

afterAll(() => pool.end());

describe('POST /api/auth/register', () => {
  const email = `tester_${Date.now()}@example.com`;

  it('creates an account and returns a token (201)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Test User', email, password: 'Secret123' });
    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ email, role: 'staff' }); // admin already exists
    expect(res.body.user.password_hash).toBeUndefined();
  });

  it('rejects a duplicate email (409)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Dup', email, password: 'Secret123' });
    expect(res.status).toBe(409);
  });

  it('rejects invalid input with field details (400)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'not-an-email', password: 'short' });
    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  it('rejects a password without a digit (400)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'No Digit', email: `nd_${Date.now()}@example.com`, password: 'onlyletters' });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  it('returns a token for valid credentials (200)', async () => {
    const res = await request(app).post('/api/auth/login').send(ADMIN);
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('admin');
    expect(res.body.token.split('.')).toHaveLength(3); // header.payload.signature
  });

  it('rejects a wrong password with a generic message (401)', async () => {
    const res = await request(app).post('/api/auth/login').send({ ...ADMIN, password: 'Wrong123' });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid email or password');
  });

  it('rejects an unknown email with the same message (401)', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'Wrong123' });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid email or password');
  });
});

describe('GET /api/auth/me', () => {
  it('requires a bearer token (401)', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('rejects a tampered token (401)', async () => {
    const token = await adminToken();
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}x`);
    expect(res.status).toBe(401);
  });

  it('returns the current user (200)', async () => {
    const token = await adminToken();
    const res = await auth(token).get('/api/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(ADMIN.email);
  });
});

describe('PUT /api/auth/password', () => {
  it('changes the password and the new one works', async () => {
    const email = `pw_${Date.now()}@example.com`;
    const reg = await request(app).post('/api/auth/register').send({ name: 'PW User', email, password: 'First123' });
    const token = reg.body.token;

    const wrong = await auth(token).put('/api/auth/password').send({ currentPassword: 'Nope123', newPassword: 'Second123' });
    expect(wrong.status).toBe(401);

    const ok = await auth(token).put('/api/auth/password').send({ currentPassword: 'First123', newPassword: 'Second123' });
    expect(ok.status).toBe(200);

    const relogin = await request(app).post('/api/auth/login').send({ email, password: 'Second123' });
    expect(relogin.status).toBe(200);
  });
});
