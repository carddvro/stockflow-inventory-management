const { request, app, pool, auth, adminToken, staffToken } = require('./helpers');

let admin;
let staff;
beforeAll(async () => {
  admin = auth(await adminToken());
  staff = auth(await staffToken());
});
afterAll(() => pool.end());

describe('GET /api/products', () => {
  it('requires authentication (401)', async () => {
    const res = await request(app).get('/api/products');
    expect(res.status).toBe(401);
  });

  it('returns a paginated list with meta', async () => {
    const res = await admin.get('/api/products?limit=5&page=1');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(5);
    expect(res.body.meta).toMatchObject({ page: 1, limit: 5 });
    expect(res.body.meta.total).toBeGreaterThanOrEqual(15);
  });

  it('searches by name or SKU', async () => {
    const res = await admin.get('/api/products?search=EL-00');
    expect(res.status).toBe(200);
    expect(res.body.data.every((p) => p.sku.startsWith('EL-00'))).toBe(true);
  });

  it('filters low stock items', async () => {
    const res = await admin.get('/api/products?lowStock=true&limit=100');
    expect(res.status).toBe(200);
    expect(res.body.data.every((p) => p.quantity <= p.reorderLevel)).toBe(true);
  });

  it('rejects an invalid sort key (400)', async () => {
    const res = await admin.get('/api/products?sort=password_hash');
    expect(res.status).toBe(400);
  });
});

describe('product CRUD', () => {
  let created;
  const payload = {
    sku: `TST-${Date.now().toString().slice(-6)}`,
    name: 'Test Widget',
    categoryId: 1,
    supplierId: 1,
    costPrice: 1.5,
    salePrice: 3,
    quantity: 10,
    reorderLevel: 2,
  };

  it('creates a product with opening stock (201)', async () => {
    const res = await staff.post('/api/products').send(payload);
    expect(res.status).toBe(201);
    created = res.body.data;
    expect(created).toMatchObject({ sku: payload.sku, name: 'Test Widget', quantity: 10, categoryName: 'Electronics' });

    const history = await staff.get(`/api/products/${created.id}/movements`);
    expect(history.body.data[0]).toMatchObject({ type: 'IN', quantity: 10 });
  });

  it('rejects a duplicate SKU (409)', async () => {
    const res = await staff.post('/api/products').send(payload);
    expect(res.status).toBe(409);
  });

  it('rejects negative prices and unknown categories (400)', async () => {
    const bad = await staff.post('/api/products').send({ ...payload, sku: 'TST-BAD', costPrice: -1 });
    expect(bad.status).toBe(400);
    const unknownCat = await staff.post('/api/products').send({ ...payload, sku: 'TST-BAD2', categoryId: 9999 });
    expect(unknownCat.status).toBe(400);
  });

  it('reads a single product (200) and 404 for a missing one', async () => {
    const ok = await staff.get(`/api/products/${created.id}`);
    expect(ok.status).toBe(200);
    expect(ok.body.data.id).toBe(created.id);
    const missing = await staff.get('/api/products/999999');
    expect(missing.status).toBe(404);
  });

  it('updates a product (200)', async () => {
    const res = await staff.put(`/api/products/${created.id}`).send({ ...payload, name: 'Renamed Widget', salePrice: 4.25 });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: 'Renamed Widget', salePrice: 4.25 });
  });

  it('deletes a product (204) and then returns 404', async () => {
    const del = await staff.del(`/api/products/${created.id}`);
    expect(del.status).toBe(204);
    const after = await staff.get(`/api/products/${created.id}`);
    expect(after.status).toBe(404);
  });
});

describe('categories and suppliers', () => {
  it('refuses to delete a category that still has products (409)', async () => {
    const res = await admin.del('/api/categories/1');
    expect(res.status).toBe(409);
  });

  it('creates, updates and deletes a category', async () => {
    const name = `Temp ${Date.now()}`;
    const c = await staff.post('/api/categories').send({ name });
    expect(c.status).toBe(201);
    const u = await staff.put(`/api/categories/${c.body.data.id}`).send({ name: `${name} 2`, description: 'x' });
    expect(u.status).toBe(200);
    expect(u.body.data.name).toBe(`${name} 2`);
    const d = await staff.del(`/api/categories/${c.body.data.id}`);
    expect(d.status).toBe(204);
  });

  it('allows staff to read suppliers but not to create them (403)', async () => {
    const list = await staff.get('/api/suppliers');
    expect(list.status).toBe(200);
    const create = await staff.post('/api/suppliers').send({ name: 'Staff Supplier' });
    expect(create.status).toBe(403);
  });

  it('lets admins create suppliers (201)', async () => {
    const res = await admin.post('/api/suppliers').send({ name: `Admin Supplier ${Date.now()}`, email: 'sup@example.com' });
    expect(res.status).toBe(201);
    expect(res.body.data.email).toBe('sup@example.com');
  });
});

describe('user administration', () => {
  it('is admin only (403 for staff)', async () => {
    const res = await staff.get('/api/users');
    expect(res.status).toBe(403);
  });

  it('lists users without password hashes', async () => {
    const res = await admin.get('/api/users');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(2);
    expect(res.body.data[0].password_hash).toBeUndefined();
  });

  it('prevents an admin from changing their own role (400)', async () => {
    const me = await admin.get('/api/auth/me');
    const res = await admin.patch(`/api/users/${me.body.user.id}`).send({ role: 'staff' });
    expect(res.status).toBe(400);
  });
});
