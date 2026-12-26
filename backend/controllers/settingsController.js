/**
 * Pulse Fitness Hub - Settings, Profile, Goals & Export Controller
 */

const settingsModel = require('../models/settingsModel');
const userModel = require('../models/userModel');
const { runIdempotent } = require('../utils/idempotency');

const VALID_THEMES = new Set(['emerald', 'cyan', 'purple', 'rose']);
const VALID_SYSTEMS = new Set(['metric', 'imperial']);
const VALID_GENDERS = new Set(['male', 'female', 'other', 'prefer_not_to_say']);

/**
 * GET /api/settings
 */
async function getSettings(req, res, next) {
  try {
    const user = await userModel.findSafeUserById(req.session.userId);
    if (!user) return res.status(404).json({ success: false, error: 'User not found.' });
    return res.status(200).json({
      success: true,
      user,
      profile: user.profile,
      settings: user.settings,
      goals: user.goals
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/settings/profile
 */
async function saveProfile(req, res, next) {
  try {
    return await runIdempotent(req, res, 'profile.update', async (conn) => {
      const current = await userModel.findSafeUserById(req.session.userId, conn);
      if (!current) {
        return { status: 404, skipRecord: true, body: { success: false, error: 'User not found.' } };
      }

      const rawName = req.body?.displayName ?? req.body?.name;
      const displayName = rawName !== undefined ? String(rawName).trim() : current.profile.name;
      if (!displayName || displayName.length > 80) {
        return { status: 400, skipRecord: true, body: { success: false, error: 'Display name must be between 1 and 80 characters.' } };
      }

      let heightCm = current.profile.heightCm;
      if (req.body?.heightCm !== undefined) {
        if (req.body.heightCm === '' || req.body.heightCm === null) {
          heightCm = null;
        } else {
          const h = Number(req.body.heightCm);
          if (!Number.isFinite(h) || h < 50 || h > 280) {
            return { status: 400, skipRecord: true, body: { success: false, error: 'Height must be between 50 and 280 cm.' } };
          }
          heightCm = Math.round(h * 100) / 100;
        }
      }

      let age = current.profile.age;
      if (req.body?.age !== undefined) {
        if (req.body.age === '' || req.body.age === null) {
          age = null;
        } else {
          const a = Number(req.body.age);
          if (!Number.isInteger(a) || a < 10 || a > 120) {
            return { status: 400, skipRecord: true, body: { success: false, error: 'Age must be a whole number between 10 and 120.' } };
          }
          age = a;
        }
      }

      let gender = current.profile.gender;
      if (req.body?.gender !== undefined) {
        if (req.body.gender === '' || req.body.gender === null) {
          gender = null;
        } else if (VALID_GENDERS.has(req.body.gender)) {
          gender = req.body.gender;
        } else {
          return { status: 400, skipRecord: true, body: { success: false, error: 'Invalid gender selection.' } };
        }
      }

      const updated = await settingsModel.updateProfile(req.session.userId, {
        displayName,
        heightCm,
        age,
        gender
      }, conn);

      return {
        status: 200,
        entityId: req.session.userId,
        body: {
          success: true,
          message: 'Profile updated.',
          user: updated,
          profile: updated.profile
        }
      };
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/settings/goals
 */
async function saveGoals(req, res, next) {
  try {
    return await runIdempotent(req, res, 'goals.update', async (conn) => {
      const current = await userModel.findSafeUserById(req.session.userId, conn);
      if (!current) {
        return { status: 404, skipRecord: true, body: { success: false, error: 'User not found.' } };
      }
      const cg = current.goals;

      const calories = req.body?.calories !== undefined ? Number(req.body.calories) : cg.calories;
      const caloriesIntake = req.body?.caloriesIntake !== undefined ? Number(req.body.caloriesIntake) : cg.caloriesIntake;
      const water = req.body?.water !== undefined ? Number(req.body.water) : cg.water;
      const steps = req.body?.steps !== undefined ? Number(req.body.steps) : cg.steps;
      const activeMins = req.body?.activeMins !== undefined ? Number(req.body.activeMins) : cg.activeMins;
      const protein = req.body?.protein !== undefined ? Number(req.body.protein) : cg.protein;
      const carbs = req.body?.carbs !== undefined ? Number(req.body.carbs) : cg.carbs;
      const fat = req.body?.fat !== undefined ? Number(req.body.fat) : cg.fat;

      let targetWeightKg = cg.targetWeightKg;
      if (req.body?.targetWeightKg !== undefined) {
        if (req.body.targetWeightKg === '' || req.body.targetWeightKg === null) {
          targetWeightKg = null;
        } else {
          const tw = Number(req.body.targetWeightKg);
          if (!Number.isFinite(tw) || tw < 20 || tw > 400) {
            return { status: 400, skipRecord: true, body: { success: false, error: 'Target weight must be between 20 and 400 kg.' } };
          }
          targetWeightKg = Math.round(tw * 100) / 100;
        }
      }

      if (!Number.isInteger(calories) || calories < 500 || calories > 10000) {
        return { status: 400, skipRecord: true, body: { success: false, error: 'Daily burn goal must be between 500 and 10,000 kcal.' } };
      }
      if (!Number.isInteger(caloriesIntake) || caloriesIntake < 500 || caloriesIntake > 10000) {
        return { status: 400, skipRecord: true, body: { success: false, error: 'Daily calorie intake goal must be between 500 and 10,000 kcal.' } };
      }
      if (!Number.isInteger(water) || water < 500 || water > 10000) {
        return { status: 400, skipRecord: true, body: { success: false, error: 'Daily water goal must be between 500 and 10,000 ml.' } };
      }
      if (!Number.isInteger(steps) || steps < 1000 || steps > 50000) {
        return { status: 400, skipRecord: true, body: { success: false, error: 'Daily step goal must be between 1,000 and 50,000 steps.' } };
      }
      if (!Number.isInteger(activeMins) || activeMins < 10 || activeMins > 300) {
        return { status: 400, skipRecord: true, body: { success: false, error: 'Daily active time goal must be between 10 and 300 mins.' } };
      }
      if (!Number.isInteger(protein) || protein < 10 || protein > 600 ||
          !Number.isInteger(carbs) || carbs < 10 || carbs > 1000 ||
          !Number.isInteger(fat) || fat < 10 || fat > 400) {
        return { status: 400, skipRecord: true, body: { success: false, error: 'Macro goals must be valid whole numbers.' } };
      }

      const updated = await settingsModel.updateGoals(req.session.userId, {
        calories,
        caloriesIntake,
        water,
        steps,
        activeMins,
        protein,
        carbs,
        fat,
        targetWeightKg
      }, conn);

      return {
        status: 200,
        entityId: req.session.userId,
        body: {
          success: true,
          message: 'Fitness goals updated.',
          user: updated,
          goals: updated.goals
        }
      };
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/settings/preferences
 */
async function savePreferences(req, res, next) {
  try {
    const accentTheme = req.body?.accentTheme ?? req.body?.accent;
    const measurementSystem = req.body?.measurementSystem;
    const notificationsEnabled = req.body?.notificationsEnabled;

    if (accentTheme !== undefined && !VALID_THEMES.has(accentTheme)) {
      return res.status(400).json({ success: false, error: 'Invalid accent theme.' });
    }
    if (measurementSystem !== undefined && !VALID_SYSTEMS.has(measurementSystem)) {
      return res.status(400).json({ success: false, error: 'Measurement system must be metric or imperial.' });
    }
    if (notificationsEnabled !== undefined && typeof notificationsEnabled !== 'boolean') {
      return res.status(400).json({ success: false, error: 'notificationsEnabled must be true or false.' });
    }

    return await runIdempotent(req, res, 'preferences.update', async (conn) => {
      const updated = await settingsModel.updatePreferences(req.session.userId, {
        accentTheme,
        measurementSystem,
        notificationsEnabled
      }, conn);

      return {
        status: 200,
        entityId: req.session.userId,
        body: {
          success: true,
          message: 'Preferences updated.',
          user: updated,
          settings: updated.settings
        }
      };
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/settings/export
 */
async function exportData(req, res, next) {
  try {
    const bundle = await settingsModel.exportUserData(req.session.userId);
    res.setHeader('Content-Disposition', `attachment; filename="pulse-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    return res.status(200).json({ success: true, data: bundle });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getSettings,
  saveProfile,
  saveGoals,
  savePreferences,
  exportData
};
