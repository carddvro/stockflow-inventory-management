/**
 * Wraps an async route handler so that any rejected promise is passed to
 * Express' next(err) and reaches the global error handler, instead of
 * producing an unhandled promise rejection.
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = asyncHandler;
