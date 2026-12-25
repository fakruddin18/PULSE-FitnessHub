/**
 * Pulse Fitness Hub - Health Check Routes
 * GET /api/health
 */

const express = require('express');
const { checkDatabaseHealth } = require('../config/database');

const router = express.Router();

router.get('/health', async (req, res) => {
  const dbStatus = await checkDatabaseHealth();
  const isProd = process.env.NODE_ENV === 'production';

  if (!dbStatus.ok) {
    console.warn(`[Health] Database check failed (${dbStatus.code}): ${dbStatus.message}`);
  }

  const response = {
    success: true,
    status: dbStatus.ok ? 'healthy' : 'degraded',
    server: 'running',
    database: dbStatus.ok ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString()
  };

  // Expose internal error code only outside production
  if (!isProd) {
    response.databaseError = dbStatus.ok ? null : dbStatus.code;
  }

  res.status(dbStatus.ok ? 200 : 503).json(response);
});

module.exports = router;
