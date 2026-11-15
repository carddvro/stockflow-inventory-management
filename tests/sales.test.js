const { pool, auth, adminToken, staffToken } = require('./helpers');

let admin;
let staff;
let product; // a fresh product used only by this file

beforeAll(async () => {
  admin = auth(await adminToken());
  staff = auth(await staffToken());
  const res = await admin.post('/api/products').send({
    sku: `SALE-${Date.now().toString().slice(-6)}`,
    name: 'Sale Test Item',
    categoryId: 1,
    costPrice: 2,
    salePrice: 5,
    quantity: 20,
    reorderLevel: 5,
  });
  product = res.body.data;
});
afterAll(() => pool.end());

const stockOf = async (id) => (await admin.get(`/api/products/${id}`)).body.data.quantity;

describe('stock movements', () => {
  it('IN adds to stock and is logged', async () => {
    const res = await staff.post('/api/stock-movements').send({ productId: product.id, type: 'IN', quantity: 5, note: 'delivery' });
    expect(res.status).toBe(201);
    expect(res.body.data.product.quantity).toBe(25);
    expect(res.body.data.movement).toMatchObject({ type: 'IN', quantity: 5, note: 'delivery' });
  });

  it('OUT cannot exceed the available stock (400)', async () => {
    const res = await staff.post('/api/stock-movements').send({ productId: product.id, type: 'OUT', quantity: 999 });
    expect(res.status).toBe(400);
    expect(await stockOf(product.id)).toBe(25);
  });

  it('ADJUST sets the absolute quantity and logs the signed delta', async () => {
    const res = await staff.post('/api/stock-movements').send({ productId: product.id, type: 'ADJUST', quantity: 18, note: 'stock-take' });
    expect(res.status).toBe(201);
    expect(res.body.data.product.quantity).toBe(18);
    expect(res.body.data.movement.quantity).toBe(-7);
  });

  it('rejects an invalid type (400) and an unknown product (404)', async () => {
    const bad = await staff.post('/api/stock-movements').send({ productId: product.id, type: 'LOST', quantity: 1 });
    expect(bad.status).toBe(400);
    const missing = await staff.post('/api/stock-movements').send({ productId: 999999, type: 'IN', quantity: 1 });
    expect(missing.status).toBe(404);
  });
});

describe('sales', () => {
  let sale;

  it('creates a sale, decreases stock and logs OUT movements (201)', async () => {
    const res = await staff.post('/api/sales').send({
      customerName: 'Jest Customer',
      items: [{ productId: product.id, quantity: 3 }, { productId: product.id, quantity: 1 }], // duplicates are merged
    });
    expect(res.status).toBe(201);
    sale = res.body.data;
    expect(sale.items).toHaveLength(1);
    expect(sale.items[0]).toMatchObject({ productId: product.id, quantity: 4, unitPrice: 5, lineTotal: 20 });
    expect(sale.totalAmount).toBe(20);
    expect(await stockOf(product.id)).toBe(14);

    const history = await staff.get(`/api/products/${product.id}/movements`);
    expect(history.body.data[0]).toMatchObject({ type: 'OUT', quantity: 4, note: `Sale #${sale.id}` });
  });

  it('uses the server-side price, ignoring any price sent by the client', async () => {
    const res = await staff.post('/api/sales').send({ items: [{ productId: product.id, quantity: 1, unitPrice: 0.01 }] });
    expect(res.status).toBe(201);
    expect(res.body.data.totalAmount).toBe(5);
  });

  it('rolls back completely when stock is insufficient (400)', async () => {
    const before = await stockOf(product.id);
    const res = await staff.post('/api/sales').send({ items: [{ productId: product.id, quantity: 1 }, { productId: 15, quantity: 1000 }] });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].message).toMatch(/only \d+ in stock/);
    expect(await stockOf(product.id)).toBe(before); // first line was not applied
  });

  it('validates the items array (400)', async () => {
    const empty = await staff.post('/api/sales').send({ items: [] });
    expect(empty.status).toBe(400);
    const badQty = await staff.post('/api/sales').send({ items: [{ productId: product.id, quantity: 0 }] });
    expect(badQty.status).toBe(400);
  });

  it('lists sales with pagination and date filters', async () => {
    const res = await staff.get('/api/sales?limit=2');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeLessThanOrEqual(2);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(2);
    const future = await staff.get('/api/sales?from=2999-01-01');
    expect(future.body.data).toHaveLength(0);
    const badDate = await staff.get('/api/sales?from=yesterday');
    expect(badDate.status).toBe(400);
  });

  it('staff cannot cancel a sale (403) but an admin can, which restores stock (204)', async () => {
    const forbidden = await staff.del(`/api/sales/${sale.id}`);
    expect(forbidden.status).toBe(403);

    const before = await stockOf(product.id);
    const ok = await admin.del(`/api/sales/${sale.id}`);
    expect(ok.status).toBe(204);
    expect(await stockOf(product.id)).toBe(before + 4);

    const gone = await admin.get(`/api/sales/${sale.id}`);
    expect(gone.status).toBe(404);
  });

  it('refuses to delete a product that appears in past sales (409)', async () => {
    const res = await admin.del(`/api/products/${product.id}`);
    expect(res.status).toBe(409);
  });
});

describe('reports', () => {
  it('returns dashboard summary numbers', async () => {
    const res = await staff.get('/api/reports/summary');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(
      expect.objectContaining({ productCount: expect.any(Number), stockValueCost: expect.any(Number), lowStockCount: expect.any(Number) }),
    );
  });

  it('returns one point per day for the sales trend', async () => {
    const res = await staff.get('/api/reports/sales-trend?days=7');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(7);
    expect(res.body.data[6].day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('exports CSV as an attachment', async () => {
    const res = await staff.get('/api/reports/export.csv?type=inventory');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/attachment/);
    expect(res.text).toMatch(/"sku","name","category"/);
  });

  it('rejects an unknown export type (400)', async () => {
    const res = await staff.get('/api/reports/export.csv?type=users');
    expect(res.status).toBe(400);
  });
});
