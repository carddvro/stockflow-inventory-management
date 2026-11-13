const express = require('express');
const { body, query } = require('express-validator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const ctrl = require('../controllers/stockMovementController');

const router = express.Router();

router.use(authenticate);

/**
 * GET /api/stock-movements?productId=&type=&page=&limit=
 */
router.get(
  '/',
  [
    query('productId').optional().isInt({ min: 1 }),
    query('type').optional().isIn(['IN', 'OUT', 'ADJUST']),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
  ],
  validate,
  ctrl.list,
);

/**
 * POST /api/stock-movements
 * Body: { productId, type: 'IN'|'OUT'|'ADJUST', quantity, note? }
 *   IN      -> quantity added to stock          (quantity > 0)
 *   OUT     -> quantity removed from stock      (quantity > 0, cannot exceed stock)
 *   ADJUST  -> stock set to exactly "quantity"  (quantity >= 0, stock-take)
 * 201 -> { data: { movement, product } }
 */
router.post(
  '/',
  [
    body('productId').isInt({ min: 1 }).withMessage('Product is required'),
    body('type').isIn(['IN', 'OUT', 'ADJUST']).withMessage('Type must be IN, OUT or ADJUST'),
    body('quantity').isInt({ min: 0 }).withMessage('Quantity must be a whole number, 0 or more'),
    body('note').optional({ values: 'falsy' }).trim().isLength({ max: 255 }),
  ],
  validate,
  ctrl.create,
);

module.exports = router;
