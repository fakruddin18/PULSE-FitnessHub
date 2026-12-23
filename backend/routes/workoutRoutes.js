/**
 * Pulse Fitness Hub - Workouts & Custom Templates Routes
 * Mounted at /api/workouts (all protected by requireAuth)
 */

const express = require('express');
const workoutController = require('../controllers/workoutController');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(requireAuth);

// Custom workout routes MUST come before /:id
router.get('/custom', workoutController.listCustomWorkouts);
router.post('/custom', workoutController.addCustomWorkout);
router.put('/custom/:id', workoutController.editCustomWorkout);
router.delete('/custom/:id', workoutController.removeCustomWorkout);

// Completed workout session routes
router.get('/', workoutController.listWorkouts);
router.post('/', workoutController.logWorkout);
router.delete('/:id', workoutController.removeWorkout);

module.exports = router;
