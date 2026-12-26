/**
 * Pulse Fitness Hub - Workouts & Custom Templates Controller
 */

const workoutModel = require('../models/workoutModel');
const { isValidDateString, getTodayDateString } = require('../utils/dateUtils');
const { runIdempotent } = require('../utils/idempotency');

function parsePositiveId(raw) {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function validateExercises(exercises) {
  if (exercises === undefined || exercises === null) return [];
  if (!Array.isArray(exercises)) return null;
  if (exercises.length > 50) return null;

  const cleaned = [];
  for (const ex of exercises) {
    const name = String(ex?.name || '').trim();
    if (!name || name.length > 120) return null;
    cleaned.push({
      name,
      duration: ex.duration !== undefined && ex.duration !== '' && ex.duration !== null ? Math.min(3600, Math.max(0, Number(ex.duration) || 0)) : null,
      rest: ex.rest !== undefined && ex.rest !== '' && ex.rest !== null ? Math.min(600, Math.max(0, Number(ex.rest) || 0)) : 0,
      sets: ex.sets !== undefined && ex.sets !== '' && ex.sets !== null ? Math.min(100, Math.max(0, Number(ex.sets) || 0)) : null,
      reps: ex.reps !== undefined && ex.reps !== '' && ex.reps !== null ? Math.min(1000, Math.max(0, Number(ex.reps) || 0)) : null,
      equipment: ex.equipment ? String(ex.equipment).trim().slice(0, 100) : 'None',
      instructions: ex.instructions ? String(ex.instructions).trim().slice(0, 500) : ''
    });
  }
  return cleaned;
}

function validateCustomPayload(body) {
  const name = String(body?.name || '').trim();
  const category = String(body?.category || 'HIIT').trim().slice(0, 50);
  const difficulty = String(body?.difficulty || 'Intermediate').trim().slice(0, 30);
  const equipment = String(body?.equipment || 'No equipment').trim().slice(0, 100);
  const duration = Number(body?.duration);
  const calories = Number(body?.calories);
  const icon = String(body?.icon || '⚡').trim().slice(0, 16);
  const desc = body?.desc ? String(body.desc).trim().slice(0, 500) : '';

  if (!name || name.length > 120) return { error: 'Custom workout name is required (max 120 characters).' };
  if (!Number.isInteger(duration) || duration < 1 || duration > 600) {
    return { error: 'Duration must be a whole number between 1 and 600 minutes.' };
  }
  if (!Number.isInteger(calories) || calories < 0 || calories > 10000) {
    return { error: 'Estimated calories must be a whole number between 0 and 10,000.' };
  }

  const exercises = validateExercises(body?.exercises);
  if (exercises === null) {
    return { error: 'Invalid exercises list (max 50 exercises, each with a valid name).' };
  }

  return {
    data: { name, category, difficulty, equipment, duration, calories, icon, desc, exercises }
  };
}

/**
 * GET /api/workouts?date=&from=&to=&limit=
 */
async function listWorkouts(req, res, next) {
  try {
    const { date, from, to, limit } = req.query;
    if (date && !isValidDateString(date)) {
      return res.status(400).json({ success: false, error: 'Invalid date format (expected YYYY-MM-DD).' });
    }
    if (from && !isValidDateString(from)) {
      return res.status(400).json({ success: false, error: 'Invalid from date format (expected YYYY-MM-DD).' });
    }
    if (to && !isValidDateString(to)) {
      return res.status(400).json({ success: false, error: 'Invalid to date format (expected YYYY-MM-DD).' });
    }

    const workouts = await workoutModel.getWorkouts(req.session.userId, { date, from, to, limit });
    return res.status(200).json({ success: true, data: workouts });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/workouts
 */
async function logWorkout(req, res, next) {
  try {
    const name = String(req.body?.name || '').trim();
    const category = String(req.body?.category || 'Fitness').trim().slice(0, 50);
    const duration = Number(req.body?.duration);
    const calories = Number(req.body?.calories);
    const icon = String(req.body?.icon || '🔥').trim().slice(0, 16);
    const notes = req.body?.notes ? String(req.body.notes).trim().slice(0, 500) : null;
    const rawDate = req.body?.date;
    const dateStr = rawDate ? (isValidDateString(rawDate) ? rawDate : null) : getTodayDateString();

    if (!name || name.length > 120) {
      return res.status(400).json({ success: false, error: 'Workout name is required (max 120 characters).' });
    }
    if (!Number.isInteger(duration) || duration < 1 || duration > 600) {
      return res.status(400).json({ success: false, error: 'Duration must be a whole number between 1 and 600 minutes.' });
    }
    if (!Number.isInteger(calories) || calories < 0 || calories > 10000) {
      return res.status(400).json({ success: false, error: 'Calories must be a whole number between 0 and 10,000.' });
    }
    if (!dateStr) {
      return res.status(400).json({ success: false, error: 'Invalid date format (expected YYYY-MM-DD).' });
    }

    const exercises = validateExercises(req.body?.exercises);
    if (exercises === null) {
      return res.status(400).json({ success: false, error: 'Invalid exercises list.' });
    }

    return await runIdempotent(req, res, 'workout.add', async (conn) => {
      const result = await workoutModel.createWorkout(req.session.userId, dateStr, {
        name,
        category,
        duration,
        calories,
        icon,
        notes,
        exercises
      }, conn);

      return {
        status: 201,
        entityId: result.workout ? result.workout.id : null,
        body: {
          success: true,
          message: 'Workout saved.',
          data: result.workout,
          today: result.today,
          streak: result.streak,
          streakUpdated: result.streakUpdated,
          lastExerciseDate: result.lastExerciseDate
        }
      };
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/workouts/:id
 */
async function removeWorkout(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, error: 'Invalid workout ID.' });
    }

    return await runIdempotent(req, res, 'workout.delete', async (conn) => {
      const deleted = await workoutModel.deleteWorkout(req.session.userId, id, conn);
      if (!deleted) {
        return {
          status: 404,
          skipRecord: true,
          body: { success: false, error: 'Workout not found.' }
        };
      }
      return {
        status: 200,
        entityId: id,
        body: { success: true, message: 'Workout deleted.' }
      };
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/workouts/custom
 */
async function listCustomWorkouts(req, res, next) {
  try {
    const list = await workoutModel.getCustomWorkouts(req.session.userId);
    return res.status(200).json({ success: true, data: list });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/workouts/custom
 */
async function addCustomWorkout(req, res, next) {
  try {
    const { data, error } = validateCustomPayload(req.body);
    if (error) return res.status(400).json({ success: false, error });

    return await runIdempotent(req, res, 'customWorkout.create', async (conn) => {
      const created = await workoutModel.createCustomWorkout(req.session.userId, data, conn);
      return {
        status: 201,
        entityId: created ? created.id : null,
        body: {
          success: true,
          message: 'Custom workout created.',
          data: created
        }
      };
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/workouts/custom/:id
 */
async function editCustomWorkout(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ success: false, error: 'Invalid custom workout ID.' });

    const { data, error } = validateCustomPayload(req.body);
    if (error) return res.status(400).json({ success: false, error });

    return await runIdempotent(req, res, 'customWorkout.update', async (conn) => {
      const updated = await workoutModel.updateCustomWorkout(req.session.userId, id, data, conn);
      if (!updated) {
        return {
          status: 404,
          skipRecord: true,
          body: { success: false, error: 'Custom workout not found.' }
        };
      }
      return {
        status: 200,
        entityId: id,
        body: {
          success: true,
          message: 'Custom workout updated.',
          data: updated
        }
      };
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/workouts/custom/:id
 */
async function removeCustomWorkout(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ success: false, error: 'Invalid custom workout ID.' });

    return await runIdempotent(req, res, 'customWorkout.delete', async (conn) => {
      const deleted = await workoutModel.deleteCustomWorkout(req.session.userId, id, conn);
      if (!deleted) {
        return {
          status: 404,
          skipRecord: true,
          body: { success: false, error: 'Custom workout not found.' }
        };
      }
      return {
        status: 200,
        entityId: id,
        body: { success: true, message: 'Custom workout deleted.' }
      };
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listWorkouts,
  logWorkout,
  removeWorkout,
  listCustomWorkouts,
  addCustomWorkout,
  editCustomWorkout,
  removeCustomWorkout
};
