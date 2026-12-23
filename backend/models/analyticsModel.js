/**
 * Pulse Fitness Hub - Analytics & Weight History Model (Parameterized MySQL2)
 * Strictly scoped by user_id.
 */

const { pool } = require('../config/database');
const { formatDateFromDb } = require('../utils/dateUtils');

async function getDailyActivityMap(userId, startDate, endDate) {
  const [rows] = await pool.execute(
    `SELECT activity_date, steps, calories_burned, water_ml, active_mins
       FROM daily_activity
      WHERE user_id = ? AND activity_date BETWEEN ? AND ?
      ORDER BY activity_date ASC`,
    [userId, startDate, endDate]
  );

  const map = new Map();
  for (const r of rows) {
    const key = formatDateFromDb(r.activity_date);
    map.set(key, {
      steps: Number(r.steps || 0),
      calories: Number(r.calories_burned || 0),
      water: Number(r.water_ml || 0),
      activeMins: Number(r.active_mins || 0)
    });
  }
  return map;
}

async function getNutritionTotalsMap(userId, startDate, endDate) {
  const [rows] = await pool.execute(
    `SELECT entry_date,
            COALESCE(SUM(calories), 0) AS calories_in,
            COALESCE(SUM(protein_g), 0) AS protein_g,
            COALESCE(SUM(carbs_g), 0) AS carbs_g,
            COALESCE(SUM(fat_g), 0) AS fat_g
       FROM nutrition_entries
      WHERE user_id = ? AND entry_date BETWEEN ? AND ?
      GROUP BY entry_date
      ORDER BY entry_date ASC`,
    [userId, startDate, endDate]
  );

  const map = new Map();
  for (const r of rows) {
    const key = formatDateFromDb(r.entry_date);
    map.set(key, {
      caloriesIn: Math.round(Number(r.calories_in || 0)),
      protein: Math.round(Number(r.protein_g || 0) * 10) / 10,
      carbs: Math.round(Number(r.carbs_g || 0) * 10) / 10,
      fat: Math.round(Number(r.fat_g || 0) * 10) / 10
    });
  }
  return map;
}

async function getWorkoutStatsMap(userId, startDate, endDate) {
  const [rows] = await pool.execute(
    `SELECT activity_date,
            COUNT(*) AS session_count,
            COALESCE(SUM(duration_mins), 0) AS total_mins,
            COALESCE(SUM(calories_burned), 0) AS total_calories
       FROM workout_sessions
      WHERE user_id = ? AND activity_date BETWEEN ? AND ?
      GROUP BY activity_date
      ORDER BY activity_date ASC`,
    [userId, startDate, endDate]
  );

  const map = new Map();
  for (const r of rows) {
    const key = formatDateFromDb(r.activity_date);
    map.set(key, {
      sessionCount: Number(r.session_count || 0),
      totalMins: Number(r.total_mins || 0),
      totalCalories: Number(r.total_calories || 0)
    });
  }
  return map;
}

async function getWorkoutSummary(userId, startDate, endDate) {
  const [rows] = await pool.execute(
    `SELECT COUNT(*) AS sessions,
            COALESCE(SUM(duration_mins), 0) AS total_mins,
            COALESCE(SUM(calories_burned), 0) AS total_calories
       FROM workout_sessions
      WHERE user_id = ? AND activity_date BETWEEN ? AND ?`,
    [userId, startDate, endDate]
  );
  const r = rows[0] || {};
  return {
    sessions: Number(r.sessions || 0),
    totalMins: Number(r.total_mins || 0),
    totalCalories: Number(r.total_calories || 0)
  };
}

async function getWeightHistory(userId, limit = 60) {
  const safeLimit = Math.max(1, Math.min(365, Number(limit) || 60));
  const [rows] = await pool.execute(
    `SELECT id, recorded_date, weight_kg, notes, created_at
       FROM weight_history
      WHERE user_id = ?
      ORDER BY recorded_date DESC
      LIMIT ${safeLimit}`,
    [userId]
  );

  return rows
    .map((r) => ({
      id: r.id,
      date: formatDateFromDb(r.recorded_date),
      weightKg: Number(r.weight_kg),
      notes: r.notes || ''
    }))
    .reverse();
}

async function upsertWeight(userId, dateStr, weightKg, notes) {
  await pool.execute(
    `INSERT INTO weight_history (user_id, recorded_date, weight_kg, notes)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       weight_kg = VALUES(weight_kg),
       notes = VALUES(notes)`,
    [userId, dateStr, weightKg, notes || null]
  );

  const [rows] = await pool.execute(
    `SELECT id, recorded_date, weight_kg, notes
       FROM weight_history
      WHERE user_id = ? AND recorded_date = ?
      LIMIT 1`,
    [userId, dateStr]
  );

  const r = rows[0];
  return r
    ? { id: r.id, date: formatDateFromDb(r.recorded_date), weightKg: Number(r.weight_kg), notes: r.notes || '' }
    : null;
}

async function deleteWeight(userId, weightId) {
  const [res] = await pool.execute(
    `DELETE FROM weight_history WHERE id = ? AND user_id = ?`,
    [weightId, userId]
  );
  return res.affectedRows > 0;
}

module.exports = {
  getDailyActivityMap,
  getNutritionTotalsMap,
  getWorkoutStatsMap,
  getWorkoutSummary,
  getWeightHistory,
  upsertWeight,
  deleteWeight
};
