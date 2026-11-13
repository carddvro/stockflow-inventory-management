const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/categoryService');

const list = asyncHandler(async (req, res) => {
  res.json({ data: await service.list() });
});

const getOne = asyncHandler(async (req, res) => {
  res.json({ data: await service.getById(Number(req.params.id)) });
});

const create = asyncHandler(async (req, res) => {
  const category = await service.create(req.body);
  res.status(201).json({ data: category });
});

const update = asyncHandler(async (req, res) => {
  const category = await service.update(Number(req.params.id), req.body);
  res.json({ data: category });
});

const remove = asyncHandler(async (req, res) => {
  await service.remove(Number(req.params.id));
  res.status(204).end();
});

module.exports = { list, getOne, create, update, remove };
