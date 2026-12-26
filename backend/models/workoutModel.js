/**
 * Pulse Fitness Hub - Workouts & Custom Templates Model (Parameterized MySQL2)
 * Every query enforces user_id ownership.
 */

const { pool } = require('../config/database');
const activityModel = require('./activityModel');
const { formatDateFromDb, formatTimeLabel } = require('../utils/dateUtils');

/**
 * Fetch workout sessions for a user with optional date or range filters.
 */
async function getWorkouts(userId, { date, from, to, limit = 100 } = {}) {
  const safeLimit = Math.max(1, Math.min(500, Number(limit) || 100));
  const conditions = ['user_id = ?'];
  const params = [userId];

  if (date) {
    conditions.push('activity_date = ?');
    params.push(date);
  } else {
    if (from) {
      conditions.push('activity_date >= ?');
      params.push(from);
    }
    if (to) {
      conditions.push('activity_date <= ?');
      params.push(to);
    }
  }

  // Note: safeLimit is strictly sanitized integer
  const [rows] = await pool.execute(
    `SELECT id, activity_date, name, category, duration_mins, calories_burned, icon, notes, logged_at
       FROM workout_sessions
      WHERE ${conditions.join(' AND ')}
      ORDER BY activity_date DESC, logged_at DESC
      LIMIT ${safeLimit}`,
    params
  );

  if (rows.length === 0) return [];

  const sessionIds = rows.map((r) => r.id);
  const placeholders = sessionIds.map(() => '?').join(',');
  const [exRows] = await pool.execute(
    `SELECT id, workout_session_id, name, duration_sec, rest_sec, sets_count, reps_count, equipment, instructions, sort_order
       FROM workout_exercises
      WHERE workout_session_id IN (${placeholders})
      ORDER BY sort_order ASC, id ASC`,
    sessionIds
  );

  const exBySession = new Map();
  for (const ex of exRows) {
    const arr = exBySession.get(ex.workout_session_id) || [];
    arr.push({
      id: ex.id,
      name: ex.name,
      duration: ex.duration_sec !== null ? Number(ex.duration_sec) : null,
      rest: ex.rest_sec !== null ? Number(ex.rest_sec) : 0,
      sets: ex.sets_count !== null ? Number(ex.sets_count) : null,
      reps: ex.reps_count !== null ? Number(ex.reps_count) : null,
      equipment: ex.equipment || 'None',
      instructions: ex.instructions || ''
    });
    exBySession.set(ex.workout_session_id, arr);
  }

  return rows.map((r) => ({
    id: r.id,
    date: formatDateFromDb(r.activity_date),
    name: r.name,
    category: r.category,
    duration: Number(r.duration_mins),
    calories: Number(r.calories_burned),
    icon: r.icon || '⚡',
    notes: r.notes || '',
    time: formatTimeLabel(r.logged_at),
    exercises: exBySession.get(r.id) || []
  }));
}

/**
 * Log a completed workout session (+ optional exercises) and update daily_activity & streak.
 */
async function createWorkout(userId, dateStr, workoutData, externalConn = null) {
  const ownsConn = !externalConn;
  const conn = externalConn || await pool.getConnection();
  try {
    if (ownsConn) await conn.beginTransaction();

    const result = await activityModel.addQuickWorkout(userId, dateStr, workoutData, conn);
    const exercises = Array.isArray(workoutData.exercises) ? workoutData.exercises : [];

    if (exercises.length > 0 && result.workout && result.workout.id) {
      for (let i = 0; i < exercises.length; i++) {
        const ex = exercises[i];
        await conn.execute(
          `INSERT INTO workout_exercises (
             workout_session_id, name, duration_sec, rest_sec, sets_count, reps_count, equipment, instructions, sort_order
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            result.workout.id,
            String(ex.name).trim().slice(0, 120),
            ex.duration !== undefined && ex.duration !== null ? Math.max(0, Number(ex.duration) || 0) : null,
            ex.rest !== undefined && ex.rest !== null ? Math.max(0, Number(ex.rest) || 0) : 0,
            ex.sets !== undefined && ex.sets !== null ? Math.max(0, Number(ex.sets) || 0) : null,
            ex.reps !== undefined && ex.reps !== null ? Math.max(0, Number(ex.reps) || 0) : null,
            ex.equipment ? String(ex.equipment).trim().slice(0, 100) : 'None',
            ex.instructions ? String(ex.instructions).trim().slice(0, 500) : null,
            i
          ]
        );
      }
    }

    if (ownsConn) await conn.commit();
    return {
      ...result,
      workout: {
        ...result.workout,
        exercises
      }
    };
  } catch (err) {
    if (ownsConn) await conn.rollback();
    throw err;
  } finally {
    if (ownsConn) conn.release();
  }
}

/**
 * Delete a workout session owned by userId and reverse its rollup contribution.
 */
async function deleteWorkout(userId, workoutId, externalConn = null) {
  const ownsConn = !externalConn;
  const connection = externalConn || await pool.getConnection();
  try {
    if (ownsConn) await connection.beginTransaction();

    const [rows] = await connection.execute(
      `SELECT id, activity_date, duration_mins, calories_burned
         FROM workout_sessions
        WHERE id = ? AND user_id = ?
        LIMIT 1
        FOR UPDATE`,
      [workoutId, userId]
    );

    if (rows.length === 0) {
      if (ownsConn) await connection.rollback();
      return false;
    }

    const row = rows[0];
    const dateStr = formatDateFromDb(row.activity_date);

    await connection.execute(
      `DELETE FROM workout_sessions WHERE id = ? AND user_id = ?`,
      [workoutId, userId]
    );

    await connection.execute(
      `UPDATE daily_activity
          SET calories_burned = GREATEST(0, CAST(calories_burned AS SIGNED) - ?),
              active_mins = GREATEST(0, CAST(active_mins AS SIGNED) - ?)
        WHERE user_id = ? AND activity_date = ?`,
      [Number(row.calories_burned || 0), Number(row.duration_mins || 0), userId, dateStr]
    );

    if (ownsConn) await connection.commit();
    return true;
  } catch (err) {
    if (ownsConn) await connection.rollback();
    throw err;
  } finally {
    if (ownsConn) connection.release();
  }
}

/**
 * Fetch all custom workout templates belonging to userId, including ordered exercises.
 */
async function getCustomWorkouts(userId, externalConn = null) {
  const db = externalConn || pool;
  const [rows] = await db.execute(
    `SELECT id, name, category, difficulty, equipment, duration_mins, est_calories, icon, description, created_at, updated_at
       FROM custom_workouts
      WHERE user_id = ?
      ORDER BY updated_at DESC, id DESC`,
    [userId]
  );

  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);
  const placeholders = ids.map(() => '?').join(',');
  const [exRows] = await db.execute(
    `SELECT id, custom_workout_id, name, duration_sec, rest_sec, sets_count, reps_count, equipment, instructions, sort_order
       FROM workout_exercises
      WHERE custom_workout_id IN (${placeholders})
      ORDER BY sort_order ASC, id ASC`,
    ids
  );

  const exMap = new Map();
  for (const ex of exRows) {
    const arr = exMap.get(ex.custom_workout_id) || [];
    arr.push({
      id: ex.id,
      name: ex.name,
      duration: ex.duration_sec !== null ? Number(ex.duration_sec) : null,
      rest: ex.rest_sec !== null ? Number(ex.rest_sec) : 0,
      sets: ex.sets_count !== null ? Number(ex.sets_count) : null,
      reps: ex.reps_count !== null ? Number(ex.reps_count) : null,
      equipment: ex.equipment || 'None',
      instructions: ex.instructions || ''
    });
    exMap.set(ex.custom_workout_id, arr);
  }

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    category: r.category,
    difficulty: r.difficulty,
    equipment: r.equipment,
    duration: Number(r.duration_mins),
    calories: Number(r.est_calories),
    icon: r.icon || '⚡',
    desc: r.description || '',
    exercises: exMap.get(r.id) || []
  }));
}

async function insertExercisesForCustom(connection, customId, exercises) {
  for (let i = 0; i < exercises.length; i++) {
    const ex = exercises[i];
    await connection.execute(
      `INSERT INTO workout_exercises (
         custom_workout_id, name, duration_sec, rest_sec, sets_count, reps_count, equipment, instructions, sort_order
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        customId,
        String(ex.name).trim().slice(0, 120),
        ex.duration !== undefined && ex.duration !== null ? Math.max(0, Number(ex.duration) || 0) : null,
        ex.rest !== undefined && ex.rest !== null ? Math.max(0, Number(ex.rest) || 0) : 0,
        ex.sets !== undefined && ex.sets !== null ? Math.max(0, Number(ex.sets) || 0) : null,
        ex.reps !== undefined && ex.reps !== null ? Math.max(0, Number(ex.reps) || 0) : null,
        ex.equipment ? String(ex.equipment).trim().slice(0, 100) : 'None',
        ex.instructions ? String(ex.instructions).trim().slice(0, 500) : null,
        i
      ]
    );
  }
}

async function createCustomWorkout(userId, data, externalConn = null) {
  const ownsConn = !externalConn;
  const connection = externalConn || await pool.getConnection();
  try {
    if (ownsConn) await connection.beginTransaction();

    const [res] = await connection.execute(
      `INSERT INTO custom_workouts (
         user_id, name, category, difficulty, equipment, duration_mins, est_calories, icon, description
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        data.name,
        data.category,
        data.difficulty,
        data.equipment,
        data.duration,
        data.calories,
        data.icon,
        data.desc || null
      ]
    );

    const customId = res.insertId;
    if (Array.isArray(data.exercises) && data.exercises.length > 0) {
      await insertExercisesForCustom(connection, customId, data.exercises);
    }

    if (ownsConn) await connection.commit();
    const list = await getCustomWorkouts(userId, ownsConn ? null : connection);
    return list.find((item) => item.id === customId) || null;
  } catch (err) {
    if (ownsConn) await connection.rollback();
    throw err;
  } finally {
    if (ownsConn) connection.release();
  }
}

async function updateCustomWorkout(userId, customId, data, externalConn = null) {
  const ownsConn = !externalConn;
  const connection = externalConn || await pool.getConnection();
  try {
    if (ownsConn) await connection.beginTransaction();

    const [existing] = await connection.execute(
      `SELECT id FROM custom_workouts WHERE id = ? AND user_id = ? LIMIT 1`,
      [customId, userId]
    );
    if (existing.length === 0) {
      if (ownsConn) await connection.rollback();
      return null;
    }

    await connection.execute(
      `UPDATE custom_workouts
          SET name = ?, category = ?, difficulty = ?, equipment = ?,
              duration_mins = ?, est_calories = ?, icon = ?, description = ?
        WHERE id = ? AND user_id = ?`,
      [
        data.name,
        data.category,
        data.difficulty,
        data.equipment,
        data.duration,
        data.calories,
        data.icon,
        data.desc || null,
        customId,
        userId
      ]
    );

    if (Array.isArray(data.exercises)) {
      await connection.execute(
        `DELETE FROM workout_exercises WHERE custom_workout_id = ?`,
        [customId]
      );
      if (data.exercises.length > 0) {
        await insertExercisesForCustom(connection, customId, data.exercises);
      }
    }

    if (ownsConn) await connection.commit();
    const list = await getCustomWorkouts(userId, ownsConn ? null : connection);
    return list.find((item) => item.id === customId) || null;
  } catch (err) {
    if (ownsConn) await connection.rollback();
    throw err;
  } finally {
    if (ownsConn) connection.release();
  }
}

async function deleteCustomWorkout(userId, customId, externalConn = null) {
  const db = externalConn || pool;
  const [res] = await db.execute(
    `DELETE FROM custom_workouts WHERE id = ? AND user_id = ?`,
    [customId, userId]
  );
  return res.affectedRows > 0;
}

module.exports = {
  getWorkouts,
  createWorkout,
  deleteWorkout,
  getCustomWorkouts,
  createCustomWorkout,
  updateCustomWorkout,
  deleteCustomWorkout
};
