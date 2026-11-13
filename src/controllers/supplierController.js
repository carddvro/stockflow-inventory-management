const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/supplierService');

const list = asyncHandler(async (req, res) => {
  res.json({ data: await service.list() });
});

const getOne = asyncHandler(async (req, res) => {
  res.json({ data: await service.getById(Number(req.params.id)) });
});

const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.create(req.body) });
});

const update = asyncHandler(async (req, res) => {
  res.json({ data: await service.update(Number(req.params.id), req.body) });
});

const remove = asyncHandler(async (req, res) => {
  await service.remove(Number(req.params.id));
  res.status(204).end();
});

module.exports = { list, getOne, create, update, remove };
