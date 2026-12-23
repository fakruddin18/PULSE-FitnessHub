/**
 * Pulse Fitness Hub - Analytics & Weight History Routes
 * Mounted at /api/analytics (all protected by requireAuth)
 */

const express = require('express');
const analyticsController = require('../controllers/analyticsController');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(requireAuth);

router.get('/summary', analyticsController.getSummary);
router.get('/trends', analyticsController.getTrends);
router.get('/heatmap', analyticsController.getHeatmap);

router.get('/weight', analyticsController.listWeight);
router.post('/weight', analyticsController.logWeight);
router.delete('/weight/:id', analyticsController.removeWeight);

module.exports = router;
