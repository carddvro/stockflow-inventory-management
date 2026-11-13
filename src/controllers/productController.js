const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/productService');
const { getPagination, buildMeta } = require('../utils/pagination');

const list = asyncHandler(async (req, res) => {
  const pagination = getPagination(req.query, { defaultLimit: 10 });
  const filters = {
    search: req.query.search || '',
    categoryId: req.query.categoryId ? Number(req.query.categoryId) : null,
    supplierId: req.query.supplierId ? Number(req.query.supplierId) : null,
    lowStock: req.query.lowStock === 'true',
    sort: req.query.sort || 'name',
    order: req.query.order || 'asc',
  };
  const { rows, total } = await service.list(filters, pagination);
  res.json({ data: rows, meta: buildMeta(pagination, total) });
});

const lowStock = asyncHandler(async (req, res) => {
  res.json({ data: await service.lowStock() });
});

const getOne = asyncHandler(async (req, res) => {
  res.json({ data: await service.getById(Number(req.params.id)) });
});

const movements = asyncHandler(async (req, res) => {
  res.json({ data: await service.movements(Number(req.params.id)) });
});

const create = asyncHandler(async (req, res) => {
  const product = await service.create(req.body, req.user);
  res.status(201).json({ data: product });
});

const update = asyncHandler(async (req, res) => {
  const product = await service.update(Number(req.params.id), req.body, req.user);
  res.json({ data: product });
});

const remove = asyncHandler(async (req, res) => {
  await service.remove(Number(req.params.id));
  res.status(204).end();
});

module.exports = { list, lowStock, getOne, movements, create, update, remove };
