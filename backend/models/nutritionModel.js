/**
 * Pulse Fitness Hub - Nutrition Entries & Custom Foods Model (Parameterized MySQL2)
 * Every query is strictly scoped by user_id.
 */

const { pool } = require('../config/database');
const { formatDateFromDb, formatTimeLabel } = require('../utils/dateUtils');

function mapMealRow(row) {
  return {
    id: row.id,
    date: formatDateFromDb(row.entry_date),
    type: row.meal_type,
    name: row.food_name,
    servingQty: Number(row.serving_qty),
    servingUnit: row.serving_unit,
    calories: Number(row.calories || 0),
    protein: Number(row.protein_g || 0),
    carbs: Number(row.carbs_g || 0),
    fat: Number(row.fat_g || 0),
    time: formatTimeLabel(row.logged_at)
  };
}

function calculateTotals(meals) {
  const totals = meals.reduce(
    (acc, m) => ({
      calories: acc.calories + Number(m.calories || 0),
      protein: acc.protein + Number(m.protein || 0),
      carbs: acc.carbs + Number(m.carbs || 0),
      fat: acc.fat + Number(m.fat || 0)
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  return {
    calories: Math.round(totals.calories),
    protein: Math.round(totals.protein * 10) / 10,
    carbs: Math.round(totals.carbs * 10) / 10,
    fat: Math.round(totals.fat * 10) / 10
  };
}

async function getMealsForDate(userId, dateStr, externalConn = null) {
  const db = externalConn || pool;
  const [rows] = await db.execute(
    `SELECT id, entry_date, meal_type, food_name, serving_qty, serving_unit,
            calories, protein_g, carbs_g, fat_g, logged_at
       FROM nutrition_entries
      WHERE user_id = ? AND entry_date = ?
      ORDER BY logged_at DESC, id DESC`,
    [userId, dateStr]
  );

  const meals = rows.map(mapMealRow);
  return {
    date: dateStr,
    meals,
    totals: calculateTotals(meals)
  };
}

async function getMealsHistory(userId, startDate, endDate) {
  const [rows] = await pool.execute(
    `SELECT entry_date,
            COUNT(*) AS entry_count,
            COALESCE(SUM(calories), 0) AS total_calories,
            COALESCE(SUM(protein_g), 0) AS total_protein,
            COALESCE(SUM(carbs_g), 0) AS total_carbs,
            COALESCE(SUM(fat_g), 0) AS total_fat
       FROM nutrition_entries
      WHERE user_id = ? AND entry_date BETWEEN ? AND ?
      GROUP BY entry_date
      ORDER BY entry_date ASC`,
    [userId, startDate, endDate]
  );

  return rows.map((r) => ({
    date: formatDateFromDb(r.entry_date),
    entryCount: Number(r.entry_count || 0),
    calories: Math.round(Number(r.total_calories || 0)),
    protein: Math.round(Number(r.total_protein || 0) * 10) / 10,
    carbs: Math.round(Number(r.total_carbs || 0) * 10) / 10,
    fat: Math.round(Number(r.total_fat || 0) * 10) / 10
  }));
}

async function createMeal(userId, data, externalConn = null) {
  const db = externalConn || pool;
  const [res] = await db.execute(
    `INSERT INTO nutrition_entries (
       user_id, entry_date, meal_type, food_name, serving_qty, serving_unit,
       calories, protein_g, carbs_g, fat_g
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      data.date,
      data.type,
      data.name,
      data.servingQty,
      data.servingUnit,
      data.calories,
      data.protein,
      data.carbs,
      data.fat
    ]
  );

  const [rows] = await db.execute(
    `SELECT id, entry_date, meal_type, food_name, serving_qty, serving_unit,
            calories, protein_g, carbs_g, fat_g, logged_at
       FROM nutrition_entries
      WHERE id = ? AND user_id = ?
      LIMIT 1`,
    [res.insertId, userId]
  );

  return rows[0] ? mapMealRow(rows[0]) : null;
}

async function updateMeal(userId, mealId, data, externalConn = null) {
  const db = externalConn || pool;
  const [res] = await db.execute(
    `UPDATE nutrition_entries
        SET entry_date = ?,
            meal_type = ?,
            food_name = ?,
            serving_qty = ?,
            serving_unit = ?,
            calories = ?,
            protein_g = ?,
            carbs_g = ?,
            fat_g = ?
      WHERE id = ? AND user_id = ?`,
    [
      data.date,
      data.type,
      data.name,
      data.servingQty,
      data.servingUnit,
      data.calories,
      data.protein,
      data.carbs,
      data.fat,
      mealId,
      userId
    ]
  );

  if (res.affectedRows === 0) return null;

  const [rows] = await db.execute(
    `SELECT id, entry_date, meal_type, food_name, serving_qty, serving_unit,
            calories, protein_g, carbs_g, fat_g, logged_at
       FROM nutrition_entries
      WHERE id = ? AND user_id = ?
      LIMIT 1`,
    [mealId, userId]
  );

  return rows[0] ? mapMealRow(rows[0]) : null;
}

async function deleteMeal(userId, mealId, externalConn = null) {
  const db = externalConn || pool;
  const [res] = await db.execute(
    `DELETE FROM nutrition_entries WHERE id = ? AND user_id = ?`,
    [mealId, userId]
  );
  return res.affectedRows > 0;
}

async function getCustomFoods(userId) {
  const [rows] = await pool.execute(
    `SELECT id, name, base_qty, unit, calories, protein_g, carbs_g, fat_g
       FROM custom_foods
      WHERE user_id = ?
      ORDER BY updated_at DESC, id DESC`,
    [userId]
  );

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    baseQty: Number(r.base_qty),
    unit: r.unit,
    calories: Number(r.calories || 0),
    protein: Number(r.protein_g || 0),
    carbs: Number(r.carbs_g || 0),
    fat: Number(r.fat_g || 0)
  }));
}

async function upsertCustomFood(userId, food, externalConn = null) {
  const db = externalConn || pool;
  await db.execute(
    `INSERT INTO custom_foods (user_id, name, base_qty, unit, calories, protein_g, carbs_g, fat_g)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       base_qty = VALUES(base_qty),
       unit = VALUES(unit),
       calories = VALUES(calories),
       protein_g = VALUES(protein_g),
       carbs_g = VALUES(carbs_g),
       fat_g = VALUES(fat_g)`,
    [userId, food.name, food.baseQty, food.unit, food.calories, food.protein, food.carbs, food.fat]
  );

  const [rows] = await db.execute(
    `SELECT id, name, base_qty, unit, calories, protein_g, carbs_g, fat_g
       FROM custom_foods
      WHERE user_id = ? AND name = ?
      LIMIT 1`,
    [userId, food.name]
  );

  if (!rows[0]) return null;
  const r = rows[0];
  return {
    id: r.id,
    name: r.name,
    baseQty: Number(r.base_qty),
    unit: r.unit,
    calories: Number(r.calories || 0),
    protein: Number(r.protein_g || 0),
    carbs: Number(r.carbs_g || 0),
    fat: Number(r.fat_g || 0)
  };
}

async function deleteCustomFood(userId, foodId) {
  const [res] = await pool.execute(
    `DELETE FROM custom_foods WHERE id = ? AND user_id = ?`,
    [foodId, userId]
  );
  return res.affectedRows > 0;
}

module.exports = {
  getMealsForDate,
  getMealsHistory,
  createMeal,
  updateMeal,
  deleteMeal,
  getCustomFoods,
  upsertCustomFood,
  deleteCustomFood
};
