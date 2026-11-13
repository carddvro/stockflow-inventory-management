const express = require('express');
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/supplierController');

const router = express.Router();

router.use(authenticate);

const rules = [
  body('name').trim().isLength({ min: 2, max: 150 }).withMessage('Name must be 2-150 characters'),
  body('contactPerson').optional({ values: 'falsy' }).trim().isLength({ max: 100 }),
  body('phone').optional({ values: 'falsy' }).trim().isLength({ max: 30 }),
  body('email').optional({ values: 'falsy' }).trim().isEmail().withMessage('Valid email required'),
  body('address').optional({ values: 'falsy' }).trim().isLength({ max: 1000 }),
];
const idRule = [param('id').isInt({ min: 1 }).withMessage('Invalid id')];

// Everyone who is logged in may read suppliers; only admins may change them.
router.get('/', ctrl.list);
router.get('/:id', idRule, validate, ctrl.getOne);
router.post('/', authorize('admin'), rules, validate, ctrl.create);
router.put('/:id', authorize('admin'), [...idRule, ...rules], validate, ctrl.update);
router.delete('/:id', authorize('admin'), idRule, validate, ctrl.remove);

module.exports = router;
