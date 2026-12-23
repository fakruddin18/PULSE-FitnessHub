/**
 * Pulse Fitness Hub - Authentication Routes
 * Mounted at /api/auth
 */

const express = require('express');
const rateLimit = require('express-rate-limit');
const authController = require('../controllers/authController');
const migrationController = require('../controllers/migrationController');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

// Stricter rate limit for credential endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many authentication attempts. Please wait a few minutes and try again.'
  }
});

router.post('/register', authLimiter, authController.register);
router.post('/login', authLimiter, authController.login);
router.post('/logout', authController.logout);
router.get('/me', requireAuth, authController.me);
router.post('/migrate-local', requireAuth, migrationController.migrateLocalData);

module.exports = router;
