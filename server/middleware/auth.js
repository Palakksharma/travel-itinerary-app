import jwt from 'jsonwebtoken';
import User from '../models/User.js';

/**
 * @middleware protect
 * Verifies the JWT token from the Authorization header.
 * Attaches the database user document to req.user on success.
 * Usage: Add `protect` to any route that requires authentication.
 */
export const protect = async (req, res, next) => {
  let token;

  // 1. Extract token from cookies, or fallback to "Authorization: Bearer <token>" header
  if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  } else {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    }
  }

  // 2. Reject if no token found
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Access denied. No token provided.',
    });
  }

  // 3. Verify token signature and expiry, then load user
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    console.log('JWT verified successfully. Decoded payload:', decoded);

    // Fetch user from DB to verify existence and get latest roles/details
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'The user belonging to this token no longer exists.',
      });
    }

    // Attach full database user document to request for downstream handlers
    req.user = user;
    next();
  } catch (err) {
    console.error('JWT verification error:', err.message);
    // Handle specific JWT error cases with clear messages
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token has expired. Please log in again.',
      });
    }
    if (err.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token. Access denied.',
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Token verification failed.',
    });
  }
};

/**
 * @middleware authorize
 * Restricts route access to specified roles.
 * Usage: Add after `protect` middleware.
 * Example: router.post('/', protect, authorize('operator'), createSomething);
 */
export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You do not have the required role to perform this action.',
      });
    }
    next();
  };
};

export default protect;
