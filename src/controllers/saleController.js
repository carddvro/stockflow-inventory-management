const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/saleService');
const { getPagination, buildMeta } = require('../utils/pagination');

const list = asyncHandler(async (req, res) => {
  const pagination = getPagination(req.query, { defaultLimit: 10 });
  const filters = { from: req.query.from || null, to: req.query.to || null };
  const { rows, total } = await service.list(filters, pagination);
  res.json({ data: rows, meta: buildMeta(pagination, total) });
});

const getOne = asyncHandler(async (req, res) => {
  res.json({ data: await service.getById(Number(req.params.id)) });
});

const create = asyncHandler(async (req, res) => {
  const sale = await service.create(req.body, req.user);
  res.status(201).json({ data: sale });
});

const remove = asyncHandler(async (req, res) => {
  await service.remove(Number(req.params.id), req.user);
  res.status(204).end();
});

module.exports = { list, getOne, create, remove };
