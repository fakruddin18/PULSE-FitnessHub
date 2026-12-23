/**
 * Pulse Fitness Hub - Safe LocalStorage -> MySQL Migration Controller
 * Enforces explicit confirmation, transactional writes, and duplicate prevention.
 * Never deletes client localStorage.
 */

const { pool } = require('../config/database');
const { isValidDateString, getTodayDateString } = require('../utils/dateUtils');

const VALID_MEAL_TYPES = new Set(['Breakfast', 'Lunch', 'Dinner', 'Snack']);
const VALID_THEMES = new Set(['emerald', 'cyan', 'purple', 'rose']);

/**
 * POST /api/auth/migrate-local
 * Body: { confirmed: true, localData?: object, customFoods?: array }
 */
async function migrateLocalData(req, res, next) {
  if (!req.body || req.body.confirmed !== true) {
    return res.status(400).json({
      success: false,
      error: 'Explicit confirmation (confirmed: true) is required before importing local data.'
    });
  }

  const userId = req.session.userId;
  const localData = req.body.localData && typeof req.body.localData === 'object' ? req.body.localData : {};
  const customFoods = Array.isArray(req.body.customFoods) ? req.body.customFoods.slice(0, 200) : [];
  const todayStr = getTodayDateString();

  const imported = {
    activityDays: 0,
    workouts: 0,
    customWorkouts: 0,
    meals: 0,
    customFoods: 0,
    goalsUpdated: false
  };
  let skippedDuplicates = 0;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // 1. Optional goals & theme (only valid bounded values)
    if (localData.goals && typeof localData.goals === 'object') {
      const g = localData.goals;
      const calories = Number(g.calories);
      const water = Number(g.water);
      const steps = Number(g.steps);
      const activeMins = Number(g.activeMins);
      if (
        Number.isInteger(calories) && calories >= 500 && calories <= 10000 &&
        Number.isInteger(water) && water >= 500 && water <= 10000 &&
        Number.isInteger(steps) && steps >= 1000 && steps <= 50000 &&
        Number.isInteger(activeMins) && activeMins >= 10 && activeMins <= 300
      ) {
        await connection.execute(
          `UPDATE fitness_goals
              SET calories_burn_goal = ?, water_goal_ml = ?, steps_goal = ?, active_mins_goal = ?
            WHERE user_id = ?`,
          [calories, water, steps, activeMins, userId]
        );
        imported.goalsUpdated = true;
      }
    }

    if (localData.profile && VALID_THEMES.has(localData.profile.accent)) {
      await connection.execute(
        `UPDATE user_settings SET accent_theme = ? WHERE user_id = ?`,
        [localData.profile.accent, userId]
      );
    }

    // 2. Daily activity helper (uses GREATEST so re-imports never double-count)
    async function upsertActivity(dateStr, act) {
      if (!act || typeof act !== 'object') return;
      const steps = Math.max(0, Math.min(200000, Math.round(Number(act.steps) || 0)));
      const calories = Math.max(0, Math.min(25000, Math.round(Number(act.calories) || 0)));
      const water = Math.max(0, Math.min(20000, Math.round(Number(act.water) || 0)));
      const activeMins = Math.max(0, Math.min(1440, Math.round(Number(act.activeMins) || 0)));
      if (steps === 0 && calories === 0 && water === 0 && activeMins === 0) return;

      await connection.execute(
        `INSERT INTO daily_activity (user_id, activity_date, steps, calories_burned, water_ml, active_mins)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           steps = GREATEST(steps, VALUES(steps)),
           calories_burned = GREATEST(calories_burned, VALUES(calories_burned)),
           water_ml = GREATEST(water_ml, VALUES(water_ml)),
           active_mins = GREATEST(active_mins, VALUES(active_mins))`,
        [userId, dateStr, steps, calories, water, activeMins]
      );
      imported.activityDays++;
    }

    if (localData.today) {
      await upsertActivity(todayStr, localData.today);
    }

    // 3. Helper for deduplicated workout insertion
    async function insertWorkoutIfNew(dateStr, w) {
      if (!w || typeof w !== 'object') return;
      const name = String(w.name || '').trim().slice(0, 120);
      if (!name) return;
      const category = String(w.category || 'Fitness').trim().slice(0, 50);
      const duration = Math.max(1, Math.min(600, Math.round(Number(w.duration) || 20)));
      const calories = Math.max(0, Math.min(10000, Math.round(Number(w.calories) || 0)));
      const icon = String(w.icon || '⚡').trim().slice(0, 16);

      const [existing] = await connection.execute(
        `SELECT id FROM workout_sessions
          WHERE user_id = ? AND activity_date = ? AND name = ? AND duration_mins = ? AND calories_burned = ?
          LIMIT 1`,
        [userId, dateStr, name, duration, calories]
      );
      if (existing.length > 0) {
        skippedDuplicates++;
        return;
      }

      await connection.execute(
        `INSERT INTO workout_sessions (user_id, activity_date, name, category, duration_mins, calories_burned, icon)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [userId, dateStr, name, category, duration, calories, icon]
      );
      imported.workouts++;
    }

    // 4. Helper for deduplicated meal insertion
    async function insertMealIfNew(dateStr, m) {
      if (!m || typeof m !== 'object') return;
      const name = String(m.name || '').trim().slice(0, 150);
      const type = VALID_MEAL_TYPES.has(m.type) ? m.type : 'Snack';
      if (!name) return;
      const servingQty = Math.max(0.01, Math.min(10000, Number(m.servingQty) || 1));
      const servingUnit = String(m.servingUnit || 'serving').trim().slice(0, 20) || 'serving';
      const calories = Math.max(0, Math.min(15000, Math.round(Number(m.calories) || 0)));
      const protein = Math.max(0, Math.min(1000, Number(m.protein) || 0));
      const carbs = Math.max(0, Math.min(2000, Number(m.carbs) || 0));
      const fat = Math.max(0, Math.min(1000, Number(m.fat) || 0));

      const [existing] = await connection.execute(
        `SELECT id FROM nutrition_entries
          WHERE user_id = ? AND entry_date = ? AND meal_type = ? AND food_name = ? AND calories = ?
          LIMIT 1`,
        [userId, dateStr, type, name, calories]
      );
      if (existing.length > 0) {
        skippedDuplicates++;
        return;
      }

      await connection.execute(
        `INSERT INTO nutrition_entries (
           user_id, entry_date, meal_type, food_name, serving_qty, serving_unit,
           calories, protein_g, carbs_g, fat_g
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [userId, dateStr, type, name, servingQty, servingUnit, calories, protein, carbs, fat]
      );
      imported.meals++;
    }

    // Today's workouts & meals
    if (Array.isArray(localData.workouts)) {
      for (const w of localData.workouts.slice(0, 200)) {
        await insertWorkoutIfNew(todayStr, w);
      }
    }
    if (Array.isArray(localData.meals)) {
      for (const m of localData.meals.slice(0, 200)) {
        await insertMealIfNew(todayStr, m);
      }
    }

    // Historical days
    if (localData.dailyHistory && typeof localData.dailyHistory === 'object') {
      const entries = Object.entries(localData.dailyHistory).slice(0, 120);
      for (const [dateKey, dayObj] of entries) {
        if (!isValidDateString(dateKey) || !dayObj || typeof dayObj !== 'object') continue;
        await upsertActivity(dateKey, dayObj);
        if (Array.isArray(dayObj.workouts)) {
          for (const w of dayObj.workouts.slice(0, 30)) await insertWorkoutIfNew(dateKey, w);
        }
        if (Array.isArray(dayObj.meals)) {
          for (const m of dayObj.meals.slice(0, 30)) await insertMealIfNew(dateKey, m);
        }
      }
    }

    // 5. Custom workouts (deduplicated by name)
    if (Array.isArray(localData.customWorkouts)) {
      for (const cw of localData.customWorkouts.slice(0, 100)) {
        if (!cw || typeof cw !== 'object') continue;
        const name = String(cw.name || '').trim().slice(0, 120);
        if (!name) continue;
        const [existing] = await connection.execute(
          `SELECT id FROM custom_workouts WHERE user_id = ? AND name = ? LIMIT 1`,
          [userId, name]
        );
        if (existing.length > 0) {
          skippedDuplicates++;
          continue;
        }
        const [resCw] = await connection.execute(
          `INSERT INTO custom_workouts (user_id, name, category, difficulty, equipment, duration_mins, est_calories, icon, description)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            userId,
            name,
            String(cw.category || 'HIIT').trim().slice(0, 50),
            String(cw.difficulty || 'Intermediate').trim().slice(0, 30),
            String(cw.equipment || 'No equipment').trim().slice(0, 100),
            Math.max(1, Math.min(600, Math.round(Number(cw.duration) || 15))),
            Math.max(0, Math.min(10000, Math.round(Number(cw.calories) || 150))),
            String(cw.icon || '⚡').trim().slice(0, 16),
            cw.desc ? String(cw.desc).trim().slice(0, 500) : null
          ]
        );
        if (Array.isArray(cw.exercises)) {
          for (let i = 0; i < Math.min(50, cw.exercises.length); i++) {
            const ex = cw.exercises[i];
            if (!ex || !ex.name) continue;
            await connection.execute(
              `INSERT INTO workout_exercises (custom_workout_id, name, duration_sec, rest_sec, equipment, instructions, sort_order)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [
                resCw.insertId,
                String(ex.name).trim().slice(0, 120),
                ex.duration ? Math.max(0, Math.round(Number(ex.duration))) : null,
                ex.rest ? Math.max(0, Math.round(Number(ex.rest))) : 0,
                String(ex.equipment || 'None').trim().slice(0, 100),
                ex.instructions ? String(ex.instructions).trim().slice(0, 500) : null,
                i
              ]
            );
          }
        }
        imported.customWorkouts++;
      }
    }

    // 6. Custom foods (upsert on UNIQUE user_id + name)
    for (const food of customFoods) {
      if (!food || typeof food !== 'object') continue;
      const name = String(food.name || '').trim().slice(0, 150);
      if (!name) continue;
      await connection.execute(
        `INSERT INTO custom_foods (user_id, name, base_qty, unit, calories, protein_g, carbs_g, fat_g)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           base_qty = VALUES(base_qty),
           unit = VALUES(unit),
           calories = VALUES(calories),
           protein_g = VALUES(protein_g),
           carbs_g = VALUES(carbs_g),
           fat_g = VALUES(fat_g)`,
        [
          userId,
          name,
          Math.max(0.01, Math.min(10000, Number(food.baseQty) || 100)),
          String(food.unit || 'g').trim().slice(0, 20) || 'g',
          Math.max(0, Math.min(15000, Math.round(Number(food.calories) || 0))),
          Math.max(0, Math.min(1000, Number(food.protein) || 0)),
          Math.max(0, Math.min(2000, Number(food.carbs) || 0)),
          Math.max(0, Math.min(1000, Number(food.fat) || 0))
        ]
      );
      imported.customFoods++;
    }

    await connection.commit();
    return res.status(200).json({
      success: true,
      message: 'Local data migration complete. Your browser localStorage was preserved.',
      imported,
      skippedDuplicates
    });
  } catch (err) {
    await connection.rollback();
    return next(err);
  } finally {
    connection.release();
  }
}

module.exports = {
  migrateLocalData
};
