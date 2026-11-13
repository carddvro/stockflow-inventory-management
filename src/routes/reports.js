const express = require('express');
const { query } = require('express-validator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const ctrl = require('../controllers/reportController');

const router = express.Router();

router.use(authenticate);

/** GET /api/reports/summary -> dashboard KPIs */
router.get('/summary', ctrl.summary);

/** GET /api/reports/sales-trend?days=30 -> revenue per day */
router.get('/sales-trend', [query('days').optional().isInt({ min: 1, max: 365 })], validate, ctrl.salesTrend);

/** GET /api/reports/top-products?limit=5&days=30 */
router.get(
  '/top-products',
  [query('limit').optional().isInt({ min: 1, max: 50 }), query('days').optional().isInt({ min: 1, max: 365 })],
  validate,
  ctrl.topProducts,
);

/** GET /api/reports/stock-by-category -> quantity and value per category */
router.get('/stock-by-category', ctrl.stockByCategory);

/**
 * GET /api/reports/export.csv?type=inventory|sales|movements
 * Downloads a CSV file (Content-Disposition: attachment).
 */
router.get(
  '/export.csv',
  [query('type').isIn(['inventory', 'sales', 'movements']).withMessage('type must be inventory, sales or movements')],
  validate,
  ctrl.exportCsv,
);

module.exports = router;
