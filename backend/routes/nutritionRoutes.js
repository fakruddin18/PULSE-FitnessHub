/**
 * Pulse Fitness Hub - Nutrition & Custom Foods Routes
 * Mounted at /api (protected by requireAuth on each route group)
 */

const express = require('express');
const nutritionController = require('../controllers/nutritionController');
const { requireAuth } = require('../middleware/authMiddleware');

const mealsRouter = express.Router();
mealsRouter.use(requireAuth);
mealsRouter.get('/history', nutritionController.getMealsHistory);
mealsRouter.get('/', nutritionController.listMeals);
mealsRouter.post('/', nutritionController.addMeal);
mealsRouter.put('/:id', nutritionController.editMeal);
mealsRouter.delete('/:id', nutritionController.removeMeal);

const foodsRouter = express.Router();
foodsRouter.use(requireAuth);
foodsRouter.get('/custom', nutritionController.listCustomFoods);
foodsRouter.post('/custom', nutritionController.saveCustomFood);
foodsRouter.delete('/custom/:id', nutritionController.removeCustomFood);

module.exports = {
  mealsRouter,
  foodsRouter
};
