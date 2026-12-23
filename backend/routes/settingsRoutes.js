/**
 * Pulse Fitness Hub - Settings & Preferences Routes
 * Mounted at /api/settings (all protected by requireAuth)
 */

const express = require('express');
const settingsController = require('../controllers/settingsController');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(requireAuth);

router.get('/', settingsController.getSettings);
router.put('/profile', settingsController.saveProfile);
router.put('/goals', settingsController.saveGoals);
router.put('/preferences', settingsController.savePreferences);
router.get('/export', settingsController.exportData);

module.exports = router;
