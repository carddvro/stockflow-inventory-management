const config = require('../config');
const ApiError = require('../utils/ApiError');

/** 404 for unknown API routes (static files are handled before this). */
function notFound(req, res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

/**
 * Global error handler. Every error ends up here and is converted into a
 * consistent JSON body: { error: { status, message, details? } }.
 * Internal details and stack traces are never leaked in production.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let message = err.message || 'Internal server error';
  let details = err.details;

  // Translate common PostgreSQL errors into friendly client errors.
  if (err.code === '23505') {
    // unique_violation
    status = 409;
    message = 'A record with the same unique value already exists';
    details = err.detail ? [{ field: null, message: err.detail }] : undefined;
  } else if (err.code === '23503') {
    // foreign_key_violation
    status = 409;
    message = 'Operation not allowed because the record is referenced by other data';
  } else if (err.code === '23514') {
    // check_violation
    status = 400;
    message = 'A database constraint was violated (e.g. negative quantity or price)';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Malformed JSON body';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Request body too large';
  } else if (err.message && err.message.includes('not allowed by CORS')) {
    status = 403;
  }

  if (status >= 500) {
    console.error('[error]', err);
    if (config.isProduction) message = 'Internal server error';
  }

  res.status(status).json({
    error: {
      status,
      message,
      ...(details ? { details } : {}),
    },
  });
}

module.exports = { notFound, errorHandler };
