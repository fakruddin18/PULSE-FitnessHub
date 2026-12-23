/**
 * Pulse Fitness Hub - Analytics & Weight History Controller
 */

const analyticsModel = require('../models/analyticsModel');
const userModel = require('../models/userModel');
const { isValidDateString, getTodayDateString, addDays } = require('../utils/dateUtils');

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function parsePositiveId(raw) {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function getDayLabel(dateStr, todayStr) {
  if (dateStr === todayStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return `${DAY_NAMES[dt.getUTCDay()]} (Today)`;
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${DAY_NAMES[dt.getUTCDay()]} ${d}`;
}

/**
 * GET /api/analytics/summary?period=7d|30d
 */
async function getSummary(req, res, next) {
  try {
    const period = req.query.period === '30d' ? '30d' : '7d';
    const days = period === '30d' ? 30 : 7;
    const todayStr = getTodayDateString();
    const startDate = addDays(todayStr, -(days - 1));
    const userId = req.session.userId;

    const [actMap, nutMap, workoutSummary, user] = await Promise.all([
      analyticsModel.getDailyActivityMap(userId, startDate, todayStr),
      analyticsModel.getNutritionTotalsMap(userId, startDate, todayStr),
      analyticsModel.getWorkoutSummary(userId, startDate, todayStr),
      userModel.findSafeUserById(userId)
    ]);

    const goals = user ? user.goals : { calories: 2200, steps: 10000, water: 2500, activeMins: 45 };
    const streak = user && user.profile ? user.profile.streak : 0;

    let totalBurn = 0;
    let totalSteps = 0;
    let totalWater = 0;
    let totalActiveMins = 0;
    let activeDays = 0;
    let stepGoalDays = 0;

    for (const v of actMap.values()) {
      totalBurn += v.calories;
      totalSteps += v.steps;
      totalWater += v.water;
      totalActiveMins += v.activeMins;
      if (v.steps > 0 || v.calories > 0 || v.activeMins > 0 || v.water > 0) activeDays++;
      if (v.steps >= (goals.steps || 10000)) stepGoalDays++;
    }

    let totalCaloriesIn = 0;
    for (const n of nutMap.values()) {
      totalCaloriesIn += n.caloriesIn;
    }

    const avgDenom = activeDays > 0 ? activeDays : 0;
    const hasData = activeDays > 0 || workoutSummary.sessions > 0 || nutMap.size > 0;

    return res.status(200).json({
      success: true,
      period,
      startDate,
      endDate: todayStr,
      data: {
        hasData,
        daysInPeriod: days,
        activeDays,
        avgDailyBurn: avgDenom ? Math.round(totalBurn / avgDenom) : 0,
        avgDailySteps: avgDenom ? Math.round(totalSteps / avgDenom) : 0,
        avgDailyWater: avgDenom ? Math.round(totalWater / avgDenom) : 0,
        avgDailyCaloriesIn: nutMap.size > 0 ? Math.round(totalCaloriesIn / nutMap.size) : 0,
        totalActiveHours: Math.round((totalActiveMins / 60) * 10) / 10,
        workoutSessions: workoutSummary.sessions,
        stepGoalDays,
        consistencyScore: Math.round((activeDays / days) * 100),
        streak
      }
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/analytics/trends?metric=calories|steps|water|nutrition&period=7d|30d
 */
async function getTrends(req, res, next) {
  try {
    const allowedMetrics = new Set(['calories', 'steps', 'water', 'nutrition']);
    const metric = allowedMetrics.has(req.query.metric) ? req.query.metric : 'calories';
    const period = req.query.period === '30d' ? '30d' : '7d';
    const days = period === '30d' ? 30 : 7;
    const todayStr = getTodayDateString();
    const startDate = addDays(todayStr, -(days - 1));
    const userId = req.session.userId;

    const [actMap, nutMap, user] = await Promise.all([
      analyticsModel.getDailyActivityMap(userId, startDate, todayStr),
      analyticsModel.getNutritionTotalsMap(userId, startDate, todayStr),
      userModel.findSafeUserById(userId)
    ]);

    const goals = user ? user.goals : { calories: 2200, caloriesIntake: 2200, steps: 10000, water: 2500 };

    const series = [];
    let hasData = false;
    for (let i = 0; i < days; i++) {
      const d = addDays(startDate, i);
      const act = actMap.get(d) || { steps: 0, calories: 0, water: 0, activeMins: 0 };
      const nut = nutMap.get(d) || { caloriesIn: 0, protein: 0, carbs: 0, fat: 0 };
      const value = metric === 'nutrition' ? nut.caloriesIn : act[metric];
      if (value > 0) hasData = true;

      series.push({
        date: d,
        day: getDayLabel(d, todayStr),
        value,
        calories: act.calories,
        steps: act.steps,
        water: act.water,
        nutrition: nut.caloriesIn,
        protein: nut.protein,
        carbs: nut.carbs,
        fat: nut.fat
      });
    }

    const targetMap = {
      calories: goals.calories || 2200,
      steps: goals.steps || 10000,
      water: goals.water || 2500,
      nutrition: goals.caloriesIntake || goals.calories || 2200
    };

    return res.status(200).json({
      success: true,
      metric,
      period,
      hasData,
      target: targetMap[metric],
      data: series
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/analytics/heatmap?days=28
 */
async function getHeatmap(req, res, next) {
  try {
    const days = Math.max(7, Math.min(90, Number(req.query.days) || 28));
    const todayStr = getTodayDateString();
    const startDate = addDays(todayStr, -(days - 1));
    const userId = req.session.userId;

    const [actMap, wkMap, user] = await Promise.all([
      analyticsModel.getDailyActivityMap(userId, startDate, todayStr),
      analyticsModel.getWorkoutStatsMap(userId, startDate, todayStr),
      userModel.findSafeUserById(userId)
    ]);

    const activeGoal = (user && user.goals && user.goals.activeMins) || 45;
    const cells = [];
    let hasData = false;

    for (let i = 0; i < days; i++) {
      const d = addDays(startDate, i);
      const act = actMap.get(d) || { activeMins: 0, calories: 0, steps: 0 };
      const wk = wkMap.get(d) || { sessionCount: 0, totalMins: 0 };
      const totalMins = Math.max(act.activeMins, wk.totalMins);

      let level = 0;
      if (totalMins > 0 || wk.sessionCount > 0) {
        hasData = true;
        const ratio = totalMins / activeGoal;
        if (ratio >= 1.25 || wk.sessionCount >= 2) level = 4;
        else if (ratio >= 0.9) level = 3;
        else if (ratio >= 0.45) level = 2;
        else level = 1;
      }

      cells.push({
        date: d,
        level,
        activeMins: totalMins,
        workouts: wk.sessionCount,
        calories: act.calories
      });
    }

    return res.status(200).json({
      success: true,
      days,
      hasData,
      data: cells
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/analytics/weight
 */
async function listWeight(req, res, next) {
  try {
    const entries = await analyticsModel.getWeightHistory(req.session.userId, 60);
    const latest = entries.length > 0 ? entries[entries.length - 1] : null;
    const first = entries.length > 0 ? entries[0] : null;
    const deltaKg = latest && first && entries.length > 1
      ? Math.round((latest.weightKg - first.weightKg) * 100) / 100
      : 0;

    return res.status(200).json({
      success: true,
      data: entries,
      summary: {
        hasData: entries.length > 0,
        latestKg: latest ? latest.weightKg : null,
        deltaKg
      }
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/analytics/weight
 */
async function logWeight(req, res, next) {
  try {
    const rawDate = req.body?.date;
    const dateStr = rawDate ? (isValidDateString(rawDate) ? rawDate : null) : getTodayDateString();
    const weightKg = Number(req.body?.weightKg);
    const notes = req.body?.notes ? String(req.body.notes).trim().slice(0, 255) : null;

    if (!dateStr) return res.status(400).json({ success: false, error: 'Invalid date format (expected YYYY-MM-DD).' });
    if (!Number.isFinite(weightKg) || weightKg < 20 || weightKg > 400) {
      return res.status(400).json({ success: false, error: 'Weight must be between 20 and 400 kg.' });
    }

    const saved = await analyticsModel.upsertWeight(
      req.session.userId,
      dateStr,
      Math.round(weightKg * 100) / 100,
      notes
    );
    return res.status(201).json({ success: true, message: 'Weight recorded.', data: saved });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/analytics/weight/:id
 */
async function removeWeight(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ success: false, error: 'Invalid weight entry ID.' });

    const deleted = await analyticsModel.deleteWeight(req.session.userId, id);
    if (!deleted) return res.status(404).json({ success: false, error: 'Weight entry not found.' });

    return res.status(200).json({ success: true, message: 'Weight entry deleted.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getSummary,
  getTrends,
  getHeatmap,
  listWeight,
  logWeight,
  removeWeight
};
