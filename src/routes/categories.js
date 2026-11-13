const express = require('express');
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const ctrl = require('../controllers/categoryController');

const router = express.Router();

router.use(authenticate);

const rules = [
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2-100 characters'),
  body('description').optional({ values: 'falsy' }).trim().isLength({ max: 1000 }),
];
const idRule = [param('id').isInt({ min: 1 }).withMessage('Invalid id')];

router.get('/', ctrl.list);
router.get('/:id', idRule, validate, ctrl.getOne);
router.post('/', rules, validate, ctrl.create);
router.put('/:id', [...idRule, ...rules], validate, ctrl.update);
router.delete('/:id', idRule, validate, ctrl.remove);

module.exports = router;
