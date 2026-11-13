const asyncHandler = require('../utils/asyncHandler');
const userService = require('../services/userService');

const list = asyncHandler(async (req, res) => {
  const users = await userService.list();
  res.json({ data: users });
});

const update = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const user = await userService.update(id, req.body, req.user);
  res.json({ data: user });
});

const remove = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  await userService.remove(id, req.user);
  res.status(204).end();
});

module.exports = { list, update, remove };
