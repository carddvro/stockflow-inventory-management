const express = require('express');
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/userController');

const router = express.Router();

// Managing accounts is an administrator-only area.
router.use(authenticate, authorize('admin'));

/** GET /api/users -> list all accounts */
router.get('/', ctrl.list);

/**
 * PATCH /api/users/:id
 * Body: { role?: 'admin'|'staff', isActive?: boolean }
 */
router.patch(
  '/:id',
  [
    param('id').isInt({ min: 1 }).withMessage('Invalid id'),
    body('role').optional().isIn(['admin', 'staff']).withMessage('Role must be admin or staff'),
    body('isActive').optional().isBoolean().withMessage('isActive must be true/false'),
  ],
  validate,
  ctrl.update,
);

/** DELETE /api/users/:id */
router.delete('/:id', [param('id').isInt({ min: 1 })], validate, ctrl.remove);

module.exports = router;
