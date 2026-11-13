const express = require('express');
const { body, param, query } = require('express-validator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const ctrl = require('../controllers/productController');

const router = express.Router();

router.use(authenticate);

const idRule = [param('id').isInt({ min: 1 }).withMessage('Invalid id')];

const rules = [
  body('sku')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('SKU must be 2-50 characters')
    .matches(/^[A-Za-z0-9-_]+$/)
    .withMessage('SKU may contain letters, digits, - and _ only'),
  body('name').trim().isLength({ min: 2, max: 150 }).withMessage('Name must be 2-150 characters'),
  body('description').optional({ values: 'falsy' }).trim().isLength({ max: 2000 }),
  body('imageUrl')
    .optional({ values: 'falsy' })
    .trim()
    .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('Image must be a valid http(s) URL'),
  body('categoryId').isInt({ min: 1 }).withMessage('Category is required'),
  body('supplierId').optional({ values: 'falsy' }).isInt({ min: 1 }).withMessage('Invalid supplier'),
  body('costPrice').isFloat({ min: 0 }).withMessage('Cost price must be 0 or more'),
  body('salePrice').isFloat({ min: 0 }).withMessage('Sale price must be 0 or more'),
  body('quantity').optional().isInt({ min: 0 }).withMessage('Quantity must be 0 or more'),
  body('reorderLevel').optional().isInt({ min: 0 }).withMessage('Reorder level must be 0 or more'),
];

const listRules = [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('search').optional().trim().isLength({ max: 100 }),
  query('categoryId').optional().isInt({ min: 1 }),
  query('supplierId').optional().isInt({ min: 1 }),
  query('lowStock').optional().isBoolean(),
  query('sort').optional().isIn(['name', 'sku', 'quantity', 'sale_price', 'created_at']),
  query('order').optional().isIn(['asc', 'desc']),
];

/**
 * GET /api/products?search=&categoryId=&supplierId=&lowStock=&sort=&order=&page=&limit=
 * 200 -> { data: [...], meta: { page, limit, total, totalPages } }
 */
router.get('/', listRules, validate, ctrl.list);

/** GET /api/products/low-stock -> products at or below their reorder level */
router.get('/low-stock', ctrl.lowStock);

router.get('/:id', idRule, validate, ctrl.getOne);
router.get('/:id/movements', idRule, validate, ctrl.movements);
router.post('/', rules, validate, ctrl.create);
router.put('/:id', [...idRule, ...rules], validate, ctrl.update);
router.delete('/:id', idRule, validate, ctrl.remove);

module.exports = router;
