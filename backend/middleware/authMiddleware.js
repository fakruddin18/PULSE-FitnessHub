/**
 * Pulse Fitness Hub - Authentication & Authorization Middleware
 */

function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required. Please sign in.'
    });
  }
  return next();
}

module.exports = {
  requireAuth
};
