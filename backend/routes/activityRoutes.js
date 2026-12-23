/**
 * Pulse Fitness Hub - Dashboard & Activity Routes
 * Mounted at /api/activity (all protected by requireAuth)
 */

const express = require('express');
const activityController = require('../controllers/activityController');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(requireAuth);

router.get('/', activityController.getActivity);
router.get('/today', activityController.getActivity);
router.get('/timeline', activityController.getTimeline);
router.get('/comparison', activityController.getComparison);
router.get('/insights', activityController.getInsights);

router.post('/water', activityController.logWater);
router.post('/steps', activityController.logSteps);
router.post('/quick-workout', activityController.logQuickWorkout);

module.exports = router;
