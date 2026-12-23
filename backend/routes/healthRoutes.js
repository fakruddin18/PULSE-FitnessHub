/**
 * Pulse Fitness Hub - Health Check Routes
 * GET /api/health
 */

const express = require('express');
const { checkDatabaseHealth } = require('../config/database');

const router = express.Router();

router.get('/health', async (req, res) => {
  const dbStatus = await checkDatabaseHealth();

  res.status(dbStatus.ok ? 200 : 503).json({
    success: true,
    status: dbStatus.ok ? 'healthy' : 'degraded',
    server: 'running',
    database: dbStatus.ok ? 'connected' : 'disconnected',
    databaseError: dbStatus.ok ? null : dbStatus.code,
    timestamp: new Date().toISOString()
  });
});

module.exports = router;
