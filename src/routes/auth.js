const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const ctrl = require('../controllers/authController');

const router = express.Router();

const passwordRule = (field = 'password') =>
  body(field)
    .isString()
    .isLength({ min: 8, max: 72 })
    .withMessage('Password must be 8-72 characters')
    .matches(/[A-Za-z]/)
    .withMessage('Password must contain a letter')
    .matches(/\d/)
    .withMessage('Password must contain a digit');

/**
 * POST /api/auth/register
 * Body: { name, email, password }
 * 201 -> { user, token }     400 validation     409 email taken
 */
router.post(
  '/register',
  [
    body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2-100 characters'),
    body('email').trim().isEmail().withMessage('Valid email required').normalizeEmail(),
    passwordRule(),
  ],
  validate,
  ctrl.register,
);

/**
 * POST /api/auth/login
 * Body: { email, password }
 * 200 -> { user, token }     400 validation     401 wrong credentials
 */
router.post(
  '/login',
  [
    body('email').trim().isEmail().withMessage('Valid email required').normalizeEmail(),
    body('password').isString().notEmpty().withMessage('Password required'),
  ],
  validate,
  ctrl.login,
);

/** GET /api/auth/me -> current user from the bearer token */
router.get('/me', authenticate, ctrl.me);

/**
 * PUT /api/auth/password
 * Body: { currentPassword, newPassword }
 */
router.put(
  '/password',
  authenticate,
  [body('currentPassword').isString().notEmpty().withMessage('Current password required'), passwordRule('newPassword')],
  validate,
  ctrl.changePassword,
);

module.exports = router;
