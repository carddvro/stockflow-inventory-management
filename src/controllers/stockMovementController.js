const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/stockMovementService');
const { getPagination, buildMeta } = require('../utils/pagination');

const list = asyncHandler(async (req, res) => {
  const pagination = getPagination(req.query, { defaultLimit: 20 });
  const filters = {
    productId: req.query.productId ? Number(req.query.productId) : null,
    type: req.query.type || null,
  };
  const { rows, total } = await service.list(filters, pagination);
  res.json({ data: rows, meta: buildMeta(pagination, total) });
});

const create = asyncHandler(async (req, res) => {
  const result = await service.create(req.body, req.user);
  res.status(201).json({ data: result });
});

module.exports = { list, create };
