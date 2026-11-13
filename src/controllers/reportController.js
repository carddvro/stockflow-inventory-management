const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/reportService');

const summary = asyncHandler(async (req, res) => {
  res.json({ data: await service.summary() });
});

const salesTrend = asyncHandler(async (req, res) => {
  const days = Number(req.query.days) || 30;
  res.json({ data: await service.salesTrend(days) });
});

const topProducts = asyncHandler(async (req, res) => {
  const limit = Number(req.query.limit) || 5;
  const days = Number(req.query.days) || 30;
  res.json({ data: await service.topProducts(limit, days) });
});

const stockByCategory = asyncHandler(async (req, res) => {
  res.json({ data: await service.stockByCategory() });
});

const exportCsv = asyncHandler(async (req, res) => {
  const { type } = req.query;
  const csv = await service.exportCsv(type);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="stockflow-${type}-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(csv);
});

module.exports = { summary, salesTrend, topProducts, stockByCategory, exportCsv };
