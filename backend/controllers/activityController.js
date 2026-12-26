/**
 * Pulse Fitness Hub - Dashboard & Daily Activity Controller
 */

const activityModel = require('../models/activityModel');
const userModel = require('../models/userModel');
const { isValidDateString, getTodayDateString, addDays } = require('../utils/dateUtils');
const { runIdempotent } = require('../utils/idempotency');

function resolveDate(rawDate) {
  if (!rawDate) return getTodayDateString();
  if (!isValidDateString(rawDate)) return null;
  return rawDate;
}

function buildGoalSummary(activity, goals) {
  const stepsGoal = goals.steps || 10000;
  const waterGoal = goals.water || 2500;
  const calGoal = goals.calories || 2200;
  const timeGoal = goals.activeMins || 45;

  const items = [
    {
      key: 'steps',
      label: 'Daily Steps',
      current: activity.steps,
      goal: stepsGoal,
      unit: 'steps',
      remaining: Math.max(0, stepsGoal - activity.steps),
      percent: Math.min(100, Math.round((activity.steps / stepsGoal) * 100)),
      completed: activity.steps >= stepsGoal,
      color: '#06b6d4',
      icon: '👟'
    },
    {
      key: 'water',
      label: 'Hydration',
      current: activity.water,
      goal: waterGoal,
      unit: 'ml',
      remaining: Math.max(0, waterGoal - activity.water),
      percent: Math.min(100, Math.round((activity.water / waterGoal) * 100)),
      completed: activity.water >= waterGoal,
      color: '#38bdf8',
      icon: '💧'
    },
    {
      key: 'calories',
      label: 'Active Energy',
      current: activity.calories,
      goal: calGoal,
      unit: 'kcal',
      remaining: Math.max(0, calGoal - activity.calories),
      percent: Math.min(100, Math.round((activity.calories / calGoal) * 100)),
      completed: activity.calories >= calGoal,
      color: '#ec4899',
      icon: '🔥'
    },
    {
      key: 'time',
      label: 'Exercise Time',
      current: activity.activeMins,
      goal: timeGoal,
      unit: 'mins',
      remaining: Math.max(0, timeGoal - activity.activeMins),
      percent: Math.min(100, Math.round((activity.activeMins / timeGoal) * 100)),
      completed: activity.activeMins >= timeGoal,
      color: '#10b981',
      icon: '⏱️'
    }
  ];

  const completedCount = items.filter((i) => i.completed).length;
  const overallPercent = Math.round(items.reduce((sum, i) => sum + i.percent, 0) / items.length);

  return {
    items,
    completedCount,
    totalCount: items.length,
    overallPercent
  };
}

function buildInsights(activity, goals, yesterdayActivity) {
  const insights = [];

  if (activity.isEmpty && activity.steps === 0 && activity.water === 0 && activity.calories === 0) {
    return insights;
  }

  // Hydration insight
  const waterGoal = goals.water || 2500;
  const waterPct = Math.round((activity.water / waterGoal) * 100);
  if (waterPct >= 100) {
    insights.push({
      type: 'hydration',
      icon: '💧',
      title: 'Hydration Target Achieved',
      text: `You reached ${activity.water.toLocaleString()} ml (${waterPct}% of your daily goal). Excellent recovery support!`,
      tag: 'Hydration'
    });
  } else if (waterPct < 60) {
    const remain = Math.max(0, waterGoal - activity.water);
    insights.push({
      type: 'hydration',
      icon: '🥤',
      title: 'Hydration Reminder',
      text: `You have ${remain.toLocaleString()} ml remaining to hit your ${waterGoal.toLocaleString()} ml target today.`,
      tag: 'Hydration'
    });
  }

  // Energy burn insight
  const calGoal = goals.calories || 2200;
  const calPct = Math.round((activity.calories / calGoal) * 100);
  if (calPct >= 100) {
    insights.push({
      type: 'energy',
      icon: '🔥',
      title: 'Daily Burn Target Crushed',
      text: `You burned ${activity.calories.toLocaleString()} kcal, surpassing your ${calGoal.toLocaleString()} kcal move goal.`,
      tag: 'Energy'
    });
  } else if (calGoal - activity.calories <= 400) {
    insights.push({
      type: 'energy',
      icon: '⚡',
      title: 'Almost at Your Burn Goal',
      text: `Only ${(calGoal - activity.calories).toLocaleString()} kcal left to close your Move ring today.`,
      tag: 'Energy'
    });
  }

  // Exercise time insight
  const timeGoal = goals.activeMins || 45;
  if (activity.activeMins >= timeGoal) {
    insights.push({
      type: 'exercise',
      icon: '🏆',
      title: 'Active Minutes Completed',
      text: `${activity.activeMins} active minutes logged — meeting your ${timeGoal}-minute daily target.`,
      tag: 'Workout'
    });
  }

  // Comparison vs previous day
  if (yesterdayActivity && yesterdayActivity.steps > 0 && activity.steps > 0) {
    const diffPct = Math.round(((activity.steps - yesterdayActivity.steps) / yesterdayActivity.steps) * 100);
    if (diffPct > 0) {
      insights.push({
        type: 'trend',
        icon: '📈',
        title: 'Higher Activity Than Yesterday',
        text: `Your step count is ${diffPct}% higher than yesterday (${activity.steps.toLocaleString()} vs ${yesterdayActivity.steps.toLocaleString()}).`,
        tag: 'Trend'
      });
    } else if (diffPct < -15) {
      insights.push({
        type: 'trend',
        icon: '📉',
        title: 'Activity Pace Slower Than Yesterday',
        text: `You are ${Math.abs(diffPct)}% below yesterday's step count. A short walk can help balance your average.`,
        tag: 'Trend'
      });
    }
  }

  return insights;
}

/**
 * GET /api/activity/today
 * GET /api/activity?date=YYYY-MM-DD
 */
async function getActivity(req, res, next) {
  try {
    const dateStr = resolveDate(req.query.date);
    if (!dateStr) {
      return res.status(400).json({
        success: false,
        error: 'Invalid date format. Expected YYYY-MM-DD.'
      });
    }

    const userId = req.session.userId;
    const todayStr = getTodayDateString();
    const yesterdayStr = addDays(dateStr, -1);

    const [activity, timeline, yesterdayActivity, user] = await Promise.all([
      activityModel.getDailyActivity(userId, dateStr),
      activityModel.getTimelineForDate(userId, dateStr),
      activityModel.getDailyActivity(userId, yesterdayStr),
      userModel.findSafeUserById(userId)
    ]);

    const goals = user ? user.goals : { calories: 2200, water: 2500, steps: 10000, activeMins: 45 };
    const goalSummary = buildGoalSummary(activity, goals);
    const insights = buildInsights(activity, goals, yesterdayActivity);

    return res.status(200).json({
      success: true,
      data: {
        ...activity,
        isToday: dateStr === todayStr,
        timeline,
        goals,
        goalSummary,
        insights,
        profile: user ? user.profile : null
      }
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/activity/timeline?date=YYYY-MM-DD
 */
async function getTimeline(req, res, next) {
  try {
    const dateStr = resolveDate(req.query.date);
    if (!dateStr) {
      return res.status(400).json({
        success: false,
        error: 'Invalid date format. Expected YYYY-MM-DD.'
      });
    }

    const timeline = await activityModel.getTimelineForDate(req.session.userId, dateStr);
    return res.status(200).json({
      success: true,
      date: dateStr,
      data: timeline
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/activity/comparison?period=7d|30d
 */
async function getComparison(req, res, next) {
  try {
    const period = req.query.period === '30d' ? '30d' : '7d';
    const days = period === '30d' ? 30 : 7;
    const todayStr = getTodayDateString();
    const currStart = addDays(todayStr, -(days - 1));
    const prevEnd = addDays(currStart, -1);
    const prevStart = addDays(prevEnd, -(days - 1));

    const userId = req.session.userId;
    const [currRows, prevRows] = await Promise.all([
      activityModel.getHistoryRange(userId, currStart, todayStr),
      activityModel.getHistoryRange(userId, prevStart, prevEnd)
    ]);

    const minPrevDays = Math.min(3, days);
    const sum = (rows) => rows.reduce(
      (acc, r) => ({
        steps: acc.steps + r.steps,
        calories: acc.calories + r.calories,
        water: acc.water + r.water,
        activeMins: acc.activeMins + r.activeMins
      }),
      { steps: 0, calories: 0, water: 0, activeMins: 0 }
    );

    const currTotals = sum(currRows);
    const prevTotals = sum(prevRows);

    if (prevRows.length < minPrevDays || currRows.length === 0 || prevTotals.steps === 0) {
      return res.status(200).json({
        success: true,
        data: {
          hasHistory: false,
          period,
          periodName: period === '30d' ? 'month' : 'week',
          message: 'Log more days of activity to unlock period-over-period comparisons.'
        }
      });
    }

    const currAvgSteps = Math.round(currTotals.steps / currRows.length);
    const prevAvgSteps = Math.round(prevTotals.steps / prevRows.length);
    const currAvgCal = Math.round(currTotals.calories / currRows.length);
    const prevAvgCal = Math.round(prevTotals.calories / prevRows.length);
    const currAvgWater = Math.round(currTotals.water / currRows.length);
    const prevAvgWater = Math.round(prevTotals.water / prevRows.length);

    const delta = (curr, prev) => (prev > 0 ? Math.round(((curr - prev) / prev) * 100) : 0);

    return res.status(200).json({
      success: true,
      data: {
        hasHistory: true,
        period,
        periodName: period === '30d' ? 'month' : 'week',
        stepsDelta: delta(currAvgSteps, prevAvgSteps),
        caloriesDelta: delta(currAvgCal, prevAvgCal),
        waterDelta: delta(currAvgWater, prevAvgWater),
        currAvgSteps,
        prevAvgSteps,
        currAvgCal,
        prevAvgCal,
        currAvgWater,
        prevAvgWater
      }
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/activity/insights?date=YYYY-MM-DD
 */
async function getInsights(req, res, next) {
  try {
    const dateStr = resolveDate(req.query.date);
    if (!dateStr) {
      return res.status(400).json({
        success: false,
        error: 'Invalid date format. Expected YYYY-MM-DD.'
      });
    }

    const userId = req.session.userId;
    const [activity, yesterday, user] = await Promise.all([
      activityModel.getDailyActivity(userId, dateStr),
      activityModel.getDailyActivity(userId, addDays(dateStr, -1)),
      userModel.findSafeUserById(userId)
    ]);

    const goals = user ? user.goals : { calories: 2200, water: 2500, steps: 10000, activeMins: 45 };
    return res.status(200).json({
      success: true,
      date: dateStr,
      data: buildInsights(activity, goals, yesterday)
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/activity/water
 */
async function logWater(req, res, next) {
  try {
    const amount = Number(req.body?.amount);
    if (!Number.isInteger(amount) || amount < 1 || amount > 5000) {
      return res.status(400).json({
        success: false,
        error: 'Water amount must be a whole number between 1 and 5000 ml.'
      });
    }

    const dateStr = resolveDate(req.body?.date);
    if (!dateStr) {
      return res.status(400).json({
        success: false,
        error: 'Invalid date format. Expected YYYY-MM-DD.'
      });
    }

    return await runIdempotent(req, res, 'water.add', async (conn) => {
      const updated = await activityModel.addWater(req.session.userId, dateStr, amount, conn);
      const timeline = await activityModel.getTimelineForDate(req.session.userId, dateStr, conn);

      return {
        status: 201,
        entityId: updated.waterLogId || null,
        body: {
          success: true,
          message: `Added ${amount} ml water.`,
          water: updated.water,
          data: { ...updated, timeline }
        }
      };
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/activity/steps
 */
async function logSteps(req, res, next) {
  try {
    const steps = Number(req.body?.steps);
    if (!Number.isInteger(steps) || steps < 1 || steps > 100000) {
      return res.status(400).json({
        success: false,
        error: 'Steps must be a whole number between 1 and 100,000.'
      });
    }

    const dateStr = resolveDate(req.body?.date);
    if (!dateStr) {
      return res.status(400).json({
        success: false,
        error: 'Invalid date format. Expected YYYY-MM-DD.'
      });
    }

    return await runIdempotent(req, res, 'steps.add', async (conn) => {
      const updated = await activityModel.addSteps(req.session.userId, dateStr, steps, conn);
      return {
        status: 201,
        entityId: dateStr,
        body: {
          success: true,
          message: `Logged ${steps.toLocaleString()} steps.`,
          today: updated,
          data: updated
        }
      };
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/activity/quick-workout
 */
async function logQuickWorkout(req, res, next) {
  try {
    const name = String(req.body?.name || '').trim();
    const category = String(req.body?.category || 'Fitness').trim().slice(0, 50);
    const duration = Number(req.body?.duration);
    const calories = Number(req.body?.calories);
    const icon = String(req.body?.icon || '🔥').trim().slice(0, 16);
    const notes = req.body?.notes ? String(req.body.notes).trim().slice(0, 500) : null;

    if (!name || name.length > 120) {
      return res.status(400).json({
        success: false,
        error: 'Workout name is required (max 120 characters).'
      });
    }
    if (!Number.isInteger(duration) || duration < 1 || duration > 600) {
      return res.status(400).json({
        success: false,
        error: 'Duration must be a whole number between 1 and 600 minutes.'
      });
    }
    if (!Number.isInteger(calories) || calories < 0 || calories > 10000) {
      return res.status(400).json({
        success: false,
        error: 'Calories must be a whole number between 0 and 10,000.'
      });
    }

    const dateStr = resolveDate(req.body?.date);
    if (!dateStr) {
      return res.status(400).json({
        success: false,
        error: 'Invalid date format. Expected YYYY-MM-DD.'
      });
    }

    return await runIdempotent(req, res, 'workout.add', async (conn) => {
      const result = await activityModel.addQuickWorkout(req.session.userId, dateStr, {
        name,
        category,
        duration,
        calories,
        icon,
        notes
      }, conn);
      const timeline = await activityModel.getTimelineForDate(req.session.userId, dateStr, conn);

      return {
        status: 201,
        entityId: result.workout ? result.workout.id : null,
        body: {
          success: true,
          message: 'Workout logged successfully.',
          data: {
            ...result,
            timeline
          }
        }
      };
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getActivity,
  getTimeline,
  getComparison,
  getInsights,
  logWater,
  logSteps,
  logQuickWorkout
};
