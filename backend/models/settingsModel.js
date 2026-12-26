/**
 * Pulse Fitness Hub - Settings, Profile, Goals & Export Model (Parameterized MySQL2)
 * Strictly scoped by user_id. Never reads or exposes password_hash.
 */

const { pool } = require('../config/database');
const userModel = require('./userModel');
const workoutModel = require('./workoutModel');
const nutritionModel = require('./nutritionModel');
const analyticsModel = require('./analyticsModel');
const { formatDateFromDb } = require('../utils/dateUtils');

async function updateProfile(userId, { displayName, heightCm, age, gender }, externalConn = null) {
  const db = externalConn || pool;
  await db.execute(
    `UPDATE user_profiles
        SET display_name = COALESCE(?, display_name),
            height_cm = ?,
            age = ?,
            gender = ?
      WHERE user_id = ?`,
    [
      displayName !== undefined ? displayName : null,
      heightCm !== undefined ? heightCm : null,
      age !== undefined ? age : null,
      gender !== undefined ? gender : null,
      userId
    ]
  );
  return await userModel.findSafeUserById(userId, externalConn);
}

async function updateGoals(userId, g, externalConn = null) {
  const db = externalConn || pool;
  await db.execute(
    `UPDATE fitness_goals
        SET calories_burn_goal = ?,
            calories_intake_goal = ?,
            water_goal_ml = ?,
            steps_goal = ?,
            active_mins_goal = ?,
            protein_goal_g = ?,
            carbs_goal_g = ?,
            fat_goal_g = ?,
            target_weight_kg = ?
      WHERE user_id = ?`,
    [
      g.calories,
      g.caloriesIntake,
      g.water,
      g.steps,
      g.activeMins,
      g.protein,
      g.carbs,
      g.fat,
      g.targetWeightKg !== undefined ? g.targetWeightKg : null,
      userId
    ]
  );
  return await userModel.findSafeUserById(userId, externalConn);
}

async function updatePreferences(userId, { accentTheme, measurementSystem, notificationsEnabled }, externalConn = null) {
  const db = externalConn || pool;
  await db.execute(
    `UPDATE user_settings
        SET accent_theme = COALESCE(?, accent_theme),
            measurement_system = COALESCE(?, measurement_system),
            notifications_enabled = COALESCE(?, notifications_enabled)
      WHERE user_id = ?`,
    [
      accentTheme !== undefined ? accentTheme : null,
      measurementSystem !== undefined ? measurementSystem : null,
      notificationsEnabled !== undefined ? (notificationsEnabled ? 1 : 0) : null,
      userId
    ]
  );
  return await userModel.findSafeUserById(userId, externalConn);
}

async function exportUserData(userId) {
  const [user, workouts, customWorkouts, customFoods, weightHistory] = await Promise.all([
    userModel.findSafeUserById(userId),
    workoutModel.getWorkouts(userId, { limit: 500 }),
    workoutModel.getCustomWorkouts(userId),
    nutritionModel.getCustomFoods(userId),
    analyticsModel.getWeightHistory(userId, 365)
  ]);

  const [activityRows] = await pool.execute(
    `SELECT activity_date, steps, calories_burned, water_ml, active_mins
       FROM daily_activity
      WHERE user_id = ?
      ORDER BY activity_date ASC`,
    [userId]
  );

  const [mealRows] = await pool.execute(
    `SELECT id, entry_date, meal_type, food_name, serving_qty, serving_unit, calories, protein_g, carbs_g, fat_g, logged_at
       FROM nutrition_entries
      WHERE user_id = ?
      ORDER BY entry_date DESC, logged_at DESC`,
    [userId]
  );

  return {
    exportedAt: new Date().toISOString(),
    app: 'Pulse Fitness Hub',
    user,
    dailyActivity: activityRows.map((r) => ({
      date: formatDateFromDb(r.activity_date),
      steps: Number(r.steps || 0),
      calories: Number(r.calories_burned || 0),
      water: Number(r.water_ml || 0),
      activeMins: Number(r.active_mins || 0)
    })),
    workouts,
    customWorkouts,
    meals: mealRows.map((r) => ({
      id: r.id,
      date: formatDateFromDb(r.entry_date),
      type: r.meal_type,
      name: r.food_name,
      servingQty: Number(r.serving_qty),
      servingUnit: r.serving_unit,
      calories: Number(r.calories || 0),
      protein: Number(r.protein_g || 0),
      carbs: Number(r.carbs_g || 0),
      fat: Number(r.fat_g || 0)
    })),
    customFoods,
    weightHistory
  };
}

module.exports = {
  updateProfile,
  updateGoals,
  updatePreferences,
  exportUserData
};
