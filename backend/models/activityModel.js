/**
 * Pulse Fitness Hub - Activity, Timeline & Dashboard Model (Parameterized MySQL2)
 * Every query is strictly scoped by user_id to prevent cross-user access.
 */

const { pool } = require('../config/database');
const { formatDateFromDb, formatTimeLabel, diffCalendarDays } = require('../utils/dateUtils');

/**
 * Fetch daily activity rollup for a specific user & date.
 * Returns honest zeros + isEmpty: true when no row exists yet.
 */
async function getDailyActivity(userId, dateStr) {
  const [rows] = await pool.execute(
    `SELECT activity_date, steps, calories_burned, water_ml, active_mins
       FROM daily_activity
      WHERE user_id = ? AND activity_date = ?
      LIMIT 1`,
    [userId, dateStr]
  );

  if (rows.length === 0) {
    return {
      date: dateStr,
      isEmpty: true,
      steps: 0,
      calories: 0,
      water: 0,
      activeMins: 0
    };
  }

  const row = rows[0];
  return {
    date: formatDateFromDb(row.activity_date),
    isEmpty: false,
    steps: Number(row.steps || 0),
    calories: Number(row.calories_burned || 0),
    water: Number(row.water_ml || 0),
    activeMins: Number(row.active_mins || 0)
  };
}

/**
 * Fetch all daily_activity rows for a user in [startDate, endDate] inclusive.
 */
async function getHistoryRange(userId, startDate, endDate) {
  const [rows] = await pool.execute(
    `SELECT activity_date, steps, calories_burned, water_ml, active_mins
       FROM daily_activity
      WHERE user_id = ? AND activity_date BETWEEN ? AND ?
      ORDER BY activity_date ASC`,
    [userId, startDate, endDate]
  );

  return rows.map((row) => ({
    date: formatDateFromDb(row.activity_date),
    steps: Number(row.steps || 0),
    calories: Number(row.calories_burned || 0),
    water: Number(row.water_ml || 0),
    activeMins: Number(row.active_mins || 0)
  }));
}

/**
 * Atomically log water intake in water_logs and increment daily_activity.water_ml.
 */
async function addWater(userId, dateStr, amountMl, externalConn = null) {
  const ownsConn = !externalConn;
  const connection = externalConn || await pool.getConnection();
  try {
    if (ownsConn) await connection.beginTransaction();

    const [waterInsert] = await connection.execute(
      `INSERT INTO water_logs (user_id, activity_date, amount_ml)
       VALUES (?, ?, ?)`,
      [userId, dateStr, amountMl]
    );

    await connection.execute(
      `INSERT INTO daily_activity (user_id, activity_date, water_ml)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE water_ml = water_ml + VALUES(water_ml)`,
      [userId, dateStr, amountMl]
    );

    const [rows] = await connection.execute(
      `SELECT activity_date, steps, calories_burned, water_ml, active_mins
         FROM daily_activity
        WHERE user_id = ? AND activity_date = ?
        LIMIT 1`,
      [userId, dateStr]
    );

    if (ownsConn) await connection.commit();
    const row = rows[0];
    return {
      date: formatDateFromDb(row.activity_date),
      isEmpty: false,
      steps: Number(row.steps || 0),
      calories: Number(row.calories_burned || 0),
      water: Number(row.water_ml || 0),
      activeMins: Number(row.active_mins || 0),
      waterLogId: waterInsert.insertId
    };
  } catch (err) {
    if (ownsConn) await connection.rollback();
    throw err;
  } finally {
    if (ownsConn) connection.release();
  }
}

/**
 * Atomically increment daily steps and estimated calories burned (0.04 kcal/step).
 */
async function addSteps(userId, dateStr, steps, externalConn = null) {
  const burned = Math.round(steps * 0.04);
  const ownsConn = !externalConn;
  const connection = externalConn || await pool.getConnection();
  try {
    if (ownsConn) await connection.beginTransaction();

    await connection.execute(
      `INSERT INTO daily_activity (user_id, activity_date, steps, calories_burned)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         steps = steps + VALUES(steps),
         calories_burned = calories_burned + VALUES(calories_burned)`,
      [userId, dateStr, steps, burned]
    );

    const [rows] = await connection.execute(
      `SELECT activity_date, steps, calories_burned, water_ml, active_mins
         FROM daily_activity
        WHERE user_id = ? AND activity_date = ?
        LIMIT 1`,
      [userId, dateStr]
    );

    if (ownsConn) await connection.commit();
    const row = rows[0];
    return {
      date: formatDateFromDb(row.activity_date),
      isEmpty: false,
      steps: Number(row.steps || 0),
      calories: Number(row.calories_burned || 0),
      water: Number(row.water_ml || 0),
      activeMins: Number(row.active_mins || 0),
      caloriesAdded: burned
    };
  } catch (err) {
    if (ownsConn) await connection.rollback();
    throw err;
  } finally {
    if (ownsConn) connection.release();
  }
}

/**
 * Atomically log a completed workout from the dashboard quick-log modal,
 * update daily_activity rollup, and extend/maintain the user's exercise streak.
 */
async function addQuickWorkout(userId, dateStr, { name, category, duration, calories, icon, notes }, externalConn = null) {
  const ownsConn = !externalConn;
  const connection = externalConn || await pool.getConnection();
  try {
    if (ownsConn) await connection.beginTransaction();

    const [insertRes] = await connection.execute(
      `INSERT INTO workout_sessions (user_id, activity_date, name, category, duration_mins, calories_burned, icon, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, dateStr, name, category, duration, calories, icon, notes || null]
    );

    await connection.execute(
      `INSERT INTO daily_activity (user_id, activity_date, calories_burned, active_mins)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         calories_burned = calories_burned + VALUES(calories_burned),
         active_mins = active_mins + VALUES(active_mins)`,
      [userId, dateStr, calories, duration]
    );

    // Update streak count based on calendar day difference
    const [profileRows] = await connection.execute(
      `SELECT streak_count, last_exercise_date
         FROM user_profiles
        WHERE user_id = ?
        FOR UPDATE`,
      [userId]
    );

    let streak = 1;
    let streakUpdated = false;
    let lastExerciseDate = dateStr;

    if (profileRows.length > 0) {
      const currStreak = Number(profileRows[0].streak_count || 0);
      const prevDate = formatDateFromDb(profileRows[0].last_exercise_date);

      if (!prevDate) {
        streak = 1;
        streakUpdated = true;
      } else if (prevDate === dateStr) {
        streak = Math.max(1, currStreak);
        lastExerciseDate = prevDate;
      } else {
        const diff = diffCalendarDays(dateStr, prevDate);
        if (diff === 1) {
          streak = currStreak + 1;
          streakUpdated = true;
        } else if (diff > 1) {
          streak = 1;
          streakUpdated = true;
        } else {
          // Backfilled older workout — do not rewind existing streak
          streak = currStreak;
          lastExerciseDate = prevDate;
        }
      }

      if (streakUpdated) {
        await connection.execute(
          `UPDATE user_profiles
              SET streak_count = ?, last_exercise_date = ?
            WHERE user_id = ?`,
          [streak, lastExerciseDate, userId]
        );
      }
    }

    const [actRows] = await connection.execute(
      `SELECT activity_date, steps, calories_burned, water_ml, active_mins
         FROM daily_activity
        WHERE user_id = ? AND activity_date = ?
        LIMIT 1`,
      [userId, dateStr]
    );

    if (ownsConn) await connection.commit();
    const act = actRows[0];
    return {
      workout: {
        id: insertRes.insertId,
        date: dateStr,
        name,
        category,
        duration,
        calories,
        icon,
        time: formatTimeLabel(new Date())
      },
      today: {
        date: formatDateFromDb(act.activity_date),
        isEmpty: false,
        steps: Number(act.steps || 0),
        calories: Number(act.calories_burned || 0),
        water: Number(act.water_ml || 0),
        activeMins: Number(act.active_mins || 0)
      },
      streak,
      streakUpdated,
      lastExerciseDate
    };
  } catch (err) {
    if (ownsConn) await connection.rollback();
    throw err;
  } finally {
    if (ownsConn) connection.release();
  }
}

/**
 * Build the unified Recent Activity Timeline from real MySQL events
 * (workout_sessions, water_logs, nutrition_entries) for a given date.
 */
async function getTimelineForDate(userId, dateStr, externalConn = null) {
  const db = externalConn || pool;
  const [waterRows] = await db.execute(
    `SELECT id, amount_ml, logged_at
       FROM water_logs
      WHERE user_id = ? AND activity_date = ?
      ORDER BY logged_at DESC
      LIMIT 25`,
    [userId, dateStr]
  );

  const [workoutRows] = await db.execute(
    `SELECT id, name, category, duration_mins, calories_burned, icon, logged_at
       FROM workout_sessions
      WHERE user_id = ? AND activity_date = ?
      ORDER BY logged_at DESC
      LIMIT 25`,
    [userId, dateStr]
  );

  const [mealRows] = await db.execute(
    `SELECT id, meal_type, food_name, calories, protein_g, carbs_g, logged_at
       FROM nutrition_entries
      WHERE user_id = ? AND entry_date = ?
      ORDER BY logged_at DESC
      LIMIT 25`,
    [userId, dateStr]
  );

  const events = [];

  for (const w of waterRows) {
    const ts = new Date(w.logged_at).getTime();
    events.push({
      id: `water_${w.id}`,
      type: 'water',
      title: 'Water Intake Logged',
      description: `Hydration boost of +${w.amount_ml} ml`,
      stat: `+${w.amount_ml} ml`,
      icon: '💧',
      time: formatTimeLabel(w.logged_at),
      timestamp: ts
    });
  }

  for (const wk of workoutRows) {
    const ts = new Date(wk.logged_at).getTime();
    events.push({
      id: `workout_${wk.id}`,
      type: 'workout',
      title: wk.name,
      description: `${wk.duration_mins} mins • ${wk.category}`,
      stat: `+${wk.calories_burned} kcal`,
      icon: wk.icon || '⚡',
      time: formatTimeLabel(wk.logged_at),
      timestamp: ts
    });
  }

  for (const m of mealRows) {
    const ts = new Date(m.logged_at).getTime();
    events.push({
      id: `meal_${m.id}`,
      type: 'meal',
      title: `${m.meal_type}: ${m.food_name}`,
      description: `${Math.round(Number(m.protein_g || 0))}g Protein • ${Math.round(Number(m.carbs_g || 0))}g Carbs`,
      stat: `+${m.calories} kcal`,
      icon: '🥣',
      time: formatTimeLabel(m.logged_at),
      timestamp: ts
    });
  }

  events.sort((a, b) => b.timestamp - a.timestamp);
  return events;
}

module.exports = {
  getDailyActivity,
  getHistoryRange,
  addWater,
  addSteps,
  addQuickWorkout,
  getTimelineForDate
};
