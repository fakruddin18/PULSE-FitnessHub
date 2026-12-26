/**
 * Pulse Fitness Hub - User Model (Parameterized MySQL2 Queries)
 */

const { pool } = require('../config/database');

/**
 * Find a user by email including password_hash (for login verification only).
 */
async function findByEmail(email) {
  const [rows] = await pool.execute(
    `SELECT id, email, password_hash, is_active, created_at
       FROM users
      WHERE email = ?
      LIMIT 1`,
    [email]
  );
  return rows[0] || null;
}

/**
 * Fetch safe authenticated user object with profile, settings, and goals.
 * Never returns password_hash.
 */
async function findSafeUserById(userId, externalConn = null) {
  const db = externalConn || pool;
  const [rows] = await db.execute(
    `SELECT
       u.id,
       u.email,
       u.is_active,
       u.created_at,
       p.display_name,
       p.streak_count,
       p.last_exercise_date,
       p.height_cm,
       p.age,
       p.gender,
       s.accent_theme,
       s.measurement_system,
       s.notifications_enabled,
       g.calories_burn_goal,
       g.calories_intake_goal,
       g.water_goal_ml,
       g.steps_goal,
       g.active_mins_goal,
       g.protein_goal_g,
       g.carbs_goal_g,
       g.fat_goal_g,
       g.target_weight_kg
     FROM users u
     LEFT JOIN user_profiles p ON p.user_id = u.id
     LEFT JOIN user_settings s ON s.user_id = u.id
     LEFT JOIN fitness_goals g ON g.user_id = u.id
     WHERE u.id = ?
     LIMIT 1`,
    [userId]
  );

  const row = rows[0];
  if (!row) return null;

  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name || row.email.split('@')[0],
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    profile: {
      name: row.display_name || row.email.split('@')[0],
      streak: Number(row.streak_count || 0),
      lastExerciseDate: row.last_exercise_date,
      heightCm: row.height_cm !== null ? Number(row.height_cm) : null,
      age: row.age !== null ? Number(row.age) : null,
      gender: row.gender,
      accent: row.accent_theme || 'emerald'
    },
    settings: {
      accentTheme: row.accent_theme || 'emerald',
      measurementSystem: row.measurement_system || 'metric',
      notificationsEnabled: Boolean(row.notifications_enabled ?? 1)
    },
    goals: {
      calories: Number(row.calories_burn_goal || 2200),
      caloriesIntake: Number(row.calories_intake_goal || 2200),
      water: Number(row.water_goal_ml || 2500),
      steps: Number(row.steps_goal || 10000),
      activeMins: Number(row.active_mins_goal || 45),
      protein: Number(row.protein_goal_g || 150),
      carbs: Number(row.carbs_goal_g || 220),
      fat: Number(row.fat_goal_g || 65),
      targetWeightKg: row.target_weight_kg !== null ? Number(row.target_weight_kg) : null
    }
  };
}

/**
 * Create a new user alongside default profile, settings, and fitness goals atomically.
 */
async function createUserWithDefaults({ email, passwordHash, displayName }) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [userResult] = await connection.execute(
      `INSERT INTO users (email, password_hash) VALUES (?, ?)`,
      [email, passwordHash]
    );
    const userId = userResult.insertId;

    await connection.execute(
      `INSERT INTO user_profiles (user_id, display_name, streak_count) VALUES (?, ?, 0)`,
      [userId, displayName]
    );

    await connection.execute(
      `INSERT INTO user_settings (user_id, accent_theme, measurement_system, notifications_enabled)
       VALUES (?, 'emerald', 'metric', 1)`,
      [userId]
    );

    await connection.execute(
      `INSERT INTO fitness_goals (
         user_id, calories_burn_goal, calories_intake_goal,
         water_goal_ml, steps_goal, active_mins_goal,
         protein_goal_g, carbs_goal_g, fat_goal_g
       ) VALUES (?, 2200, 2200, 2500, 10000, 45, 150, 220, 65)`,
      [userId]
    );

    await connection.commit();
    return userId;
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

module.exports = {
  findByEmail,
  findSafeUserById,
  createUserWithDefaults
};
