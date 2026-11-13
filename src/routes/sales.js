const express = require('express');
const { body, param, query } = require('express-validator');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/saleController');

const router = express.Router();

router.use(authenticate);

/** GET /api/sales?from=&to=&page=&limit= */
router.get(
  '/',
  [
    query('from').optional().isISO8601().withMessage('from must be a date (YYYY-MM-DD)'),
    query('to').optional().isISO8601().withMessage('to must be a date (YYYY-MM-DD)'),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
  ],
  validate,
  ctrl.list,
);

/** GET /api/sales/:id -> sale with its items */
router.get('/:id', [param('id').isInt({ min: 1 })], validate, ctrl.getOne);

/**
 * POST /api/sales
 * Body: { customerName?, items: [{ productId, quantity }, ...] }
 * The unit price is taken from the product's current sale price on the
 * server, never from the client, so prices cannot be tampered with.
 * 201 -> { data: sale }   400 insufficient stock / validation
 */
router.post(
  '/',
  [
    body('customerName').optional({ values: 'falsy' }).trim().isLength({ max: 150 }),
    body('items').isArray({ min: 1, max: 50 }).withMessage('At least one item is required'),
    body('items.*.productId').isInt({ min: 1 }).withMessage('Invalid product'),
    body('items.*.quantity').isInt({ min: 1 }).withMessage('Quantity must be at least 1'),
  ],
  validate,
  ctrl.create,
);

/** DELETE /api/sales/:id -> admin only, restores the stock */
router.delete('/:id', authorize('admin'), [param('id').isInt({ min: 1 })], validate, ctrl.remove);

module.exports = router;
