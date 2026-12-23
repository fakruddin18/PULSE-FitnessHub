/**
 * Pulse Fitness Hub - Centralized API Error & 404 Middleware
 */

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: `API endpoint not found: ${req.method} ${req.originalUrl}`
  });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || err.status || 500;
  const isProd = process.env.NODE_ENV === 'production';

  console.error(`[Error] ${req.method} ${req.originalUrl}:`, err.message);

  // Friendly handling for common MySQL errors
  if (err.code === 'ECONNREFUSED' || err.code === 'PROTOCOL_CONNECTION_LOST') {
    return res.status(503).json({
      success: false,
      error: 'Database is currently unavailable. Please ensure MySQL is running and try again.'
    });
  }

  if (err.code === 'ER_BAD_DB_ERROR' || err.code === 'ER_NO_SUCH_TABLE') {
    return res.status(503).json({
      success: false,
      error: 'Database schema is not initialized. Please import database/schema.sql in MySQL Workbench.'
    });
  }

  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({
      success: false,
      error: 'A record with that value already exists.'
    });
  }

  return res.status(statusCode).json({
    success: false,
    error: isProd && statusCode >= 500 ? 'Internal server error' : (err.message || 'Internal server error')
  });
}

module.exports = {
  notFoundHandler,
  errorHandler
};
