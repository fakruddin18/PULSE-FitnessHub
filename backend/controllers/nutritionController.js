/**
 * Pulse Fitness Hub - Nutrition & Custom Foods Controller
 */

const nutritionModel = require('../models/nutritionModel');
const userModel = require('../models/userModel');
const { isValidDateString, getTodayDateString, addDays } = require('../utils/dateUtils');
const { runIdempotent } = require('../utils/idempotency');

const VALID_MEAL_TYPES = new Set(['Breakfast', 'Lunch', 'Dinner', 'Snack']);

function parsePositiveId(raw) {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function validateMealPayload(body) {
  const name = String(body?.name || '').trim();
  const type = String(body?.type || '').trim();
  const rawDate = body?.date;
  const date = rawDate ? (isValidDateString(rawDate) ? rawDate : null) : getTodayDateString();
  const servingQty = body?.servingQty !== undefined && body?.servingQty !== '' ? Number(body.servingQty) : 1;
  const servingUnit = String(body?.servingUnit || 'serving').trim().slice(0, 20) || 'serving';
  const calories = Number(body?.calories);
  const protein = body?.protein !== undefined && body?.protein !== '' ? Number(body.protein) : 0;
  const carbs = body?.carbs !== undefined && body?.carbs !== '' ? Number(body.carbs) : 0;
  const fat = body?.fat !== undefined && body?.fat !== '' ? Number(body.fat) : 0;

  if (!name || name.length > 150) return { error: 'Food name is required (max 150 characters).' };
  if (!VALID_MEAL_TYPES.has(type)) return { error: 'Meal type must be Breakfast, Lunch, Dinner, or Snack.' };
  if (!date) return { error: 'Invalid date format (expected YYYY-MM-DD).' };
  if (!Number.isFinite(servingQty) || servingQty <= 0 || servingQty > 10000) {
    return { error: 'Serving quantity must be greater than 0.' };
  }
  if (!Number.isFinite(calories) || calories < 0 || calories > 15000) {
    return { error: 'Calories must be between 0 and 15,000.' };
  }
  if (!Number.isFinite(protein) || protein < 0 || protein > 1000 ||
      !Number.isFinite(carbs) || carbs < 0 || carbs > 2000 ||
      !Number.isFinite(fat) || fat < 0 || fat > 1000) {
    return { error: 'Macronutrient values must be valid non-negative numbers.' };
  }

  return {
    data: {
      date,
      type,
      name,
      servingQty: Math.round(servingQty * 100) / 100,
      servingUnit,
      calories: Math.round(calories),
      protein: Math.round(protein * 100) / 100,
      carbs: Math.round(carbs * 100) / 100,
      fat: Math.round(fat * 100) / 100
    }
  };
}

/**
 * GET /api/meals?date=YYYY-MM-DD
 */
async function listMeals(req, res, next) {
  try {
    const rawDate = req.query.date;
    const dateStr = rawDate ? (isValidDateString(rawDate) ? rawDate : null) : getTodayDateString();
    if (!dateStr) {
      return res.status(400).json({ success: false, error: 'Invalid date format (expected YYYY-MM-DD).' });
    }

    const [result, user] = await Promise.all([
      nutritionModel.getMealsForDate(req.session.userId, dateStr),
      userModel.findSafeUserById(req.session.userId)
    ]);

    return res.status(200).json({
      success: true,
      date: result.date,
      data: result.meals,
      totals: result.totals,
      goals: user ? user.goals : null
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/meals/history?days=7
 */
async function getMealsHistory(req, res, next) {
  try {
    const days = Math.max(1, Math.min(90, Number(req.query.days) || 7));
    const endDate = getTodayDateString();
    const startDate = addDays(endDate, -(days - 1));
    const history = await nutritionModel.getMealsHistory(req.session.userId, startDate, endDate);
    return res.status(200).json({ success: true, startDate, endDate, data: history });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/meals
 */
async function addMeal(req, res, next) {
  try {
    const { data, error } = validateMealPayload(req.body);
    if (error) return res.status(400).json({ success: false, error });

    return await runIdempotent(req, res, 'meal.add', async (conn) => {
      const created = await nutritionModel.createMeal(req.session.userId, data, conn);
      const updated = await nutritionModel.getMealsForDate(req.session.userId, data.date, conn);

      return {
        status: 201,
        entityId: created ? created.id : null,
        body: {
          success: true,
          message: 'Meal added.',
          data: created,
          totals: updated.totals
        }
      };
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/meals/:id
 */
async function editMeal(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ success: false, error: 'Invalid meal ID.' });

    const { data, error } = validateMealPayload(req.body);
    if (error) return res.status(400).json({ success: false, error });

    return await runIdempotent(req, res, 'meal.edit', async (conn) => {
      const updatedMeal = await nutritionModel.updateMeal(req.session.userId, id, data, conn);
      if (!updatedMeal) {
        return {
          status: 404,
          skipRecord: true,
          body: { success: false, error: 'Meal entry not found.' }
        };
      }

      const summary = await nutritionModel.getMealsForDate(req.session.userId, data.date, conn);
      return {
        status: 200,
        entityId: id,
        body: {
          success: true,
          message: 'Meal updated.',
          data: updatedMeal,
          totals: summary.totals
        }
      };
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/meals/:id
 */
async function removeMeal(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ success: false, error: 'Invalid meal ID.' });

    return await runIdempotent(req, res, 'meal.delete', async (conn) => {
      const deleted = await nutritionModel.deleteMeal(req.session.userId, id, conn);
      if (!deleted) {
        return {
          status: 404,
          skipRecord: true,
          body: { success: false, error: 'Meal entry not found.' }
        };
      }
      return {
        status: 200,
        entityId: id,
        body: { success: true, message: 'Meal deleted.' }
      };
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/foods/custom
 */
async function listCustomFoods(req, res, next) {
  try {
    const foods = await nutritionModel.getCustomFoods(req.session.userId);
    return res.status(200).json({ success: true, data: foods });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/foods/custom
 */
async function saveCustomFood(req, res, next) {
  try {
    const name = String(req.body?.name || '').trim();
    const baseQty = Number(req.body?.baseQty) || 100;
    const unit = String(req.body?.unit || 'g').trim().slice(0, 20) || 'g';
    const calories = Number(req.body?.calories);
    const protein = Number(req.body?.protein) || 0;
    const carbs = Number(req.body?.carbs) || 0;
    const fat = Number(req.body?.fat) || 0;

    if (!name || name.length > 150) {
      return res.status(400).json({ success: false, error: 'Food name is required (max 150 characters).' });
    }
    if (!Number.isFinite(baseQty) || baseQty <= 0 || baseQty > 10000) {
      return res.status(400).json({ success: false, error: 'Base quantity must be greater than 0.' });
    }
    if (!Number.isFinite(calories) || calories < 0 || calories > 15000) {
      return res.status(400).json({ success: false, error: 'Calories must be between 0 and 15,000.' });
    }
    if (protein < 0 || carbs < 0 || fat < 0) {
      return res.status(400).json({ success: false, error: 'Macros cannot be negative.' });
    }

    return await runIdempotent(req, res, 'customFood.save', async (conn) => {
      const saved = await nutritionModel.upsertCustomFood(req.session.userId, {
        name,
        baseQty: Math.round(baseQty * 100) / 100,
        unit,
        calories: Math.round(calories),
        protein: Math.round(protein * 100) / 100,
        carbs: Math.round(carbs * 100) / 100,
        fat: Math.round(fat * 100) / 100
      }, conn);

      return {
        status: 201,
        entityId: saved ? saved.id : null,
        body: { success: true, message: 'Custom food saved.', data: saved }
      };
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/foods/custom/:id
 */
async function removeCustomFood(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ success: false, error: 'Invalid food ID.' });

    const deleted = await nutritionModel.deleteCustomFood(req.session.userId, id);
    if (!deleted) return res.status(404).json({ success: false, error: 'Custom food not found.' });

    return res.status(200).json({ success: true, message: 'Custom food deleted.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listMeals,
  getMealsHistory,
  addMeal,
  editMeal,
  removeMeal,
  listCustomFoods,
  saveCustomFood,
  removeCustomFood
};
