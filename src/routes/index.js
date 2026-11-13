// Mounts every resource router under /api
const express = require('express');

const router = express.Router();

router.use('/auth', require('./auth'));
router.use('/users', require('./users'));
router.use('/categories', require('./categories'));
router.use('/suppliers', require('./suppliers'));
router.use('/products', require('./products'));
router.use('/stock-movements', require('./stockMovements'));
router.use('/sales', require('./sales'));
router.use('/reports', require('./reports'));

module.exports = router;
