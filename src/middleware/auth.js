const jwt = require('jsonwebtoken');
const config = require('../config');
const ApiError = require('../utils/ApiError');
const { query } = require('../db/pool');

/**
 * authenticate: verifies the "Authorization: Bearer <token>" header.
 * HTTP is stateless, so every request must carry proof of identity. The JWT
 * is signed by the server; we verify the signature and expiry and then load
 * the user so that deactivated accounts are rejected immediately.
 */
async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw ApiError.unauthorized('Missing or malformed Authorization header');
    }

    let payload;
    try {
      payload = jwt.verify(token, config.jwt.secret);
    } catch (err) {
      const msg = err.name === 'TokenExpiredError' ? 'Token has expired' : 'Invalid token';
      throw ApiError.unauthorized(msg);
    }

    const { rows } = await query(
      'SELECT id, name, email, role, is_active FROM users WHERE id = $1',
      [payload.sub],
    );
    const user = rows[0];
    if (!user || !user.is_active) {
      throw ApiError.unauthorized('Account not found or deactivated');
    }

    req.user = { id: user.id, name: user.name, email: user.email, role: user.role };
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * authorize('admin') / authorize('admin', 'staff'): role based access control.
 * Must run after authenticate.
 */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(ApiError.forbidden(`This action requires role: ${roles.join(' or ')}`));
    }
    return next();
  };
}

module.exports = { authenticate, authorize };
