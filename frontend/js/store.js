/**
 * Pulse Fitness Hub - Unified Data Store & LocalStorage Layer
 * Shares state seamlessly across all 5 HTML pages
 */

const STORAGE_KEY = 'pulse_fitness_data_v1';

// Default initial dataset
const DEFAULT_DATA = {
  profile: {
    name: 'Munna',
    streak: 6,
    lastExerciseDate: null,
    accent: 'emerald' // emerald, cyan, purple, rose
  },
  goals: {
    calories: 2200, // kcal burn goal
    water: 2500,    // ml
    steps: 10000,
    activeMins: 45
  },
  today: {
    calories: 1480,
    water: 1750,
    steps: 7650,
    activeMins: 35
  },
  meals: [
    { id: 1, name: 'Greek Yogurt with Blueberries & Honey', type: 'Breakfast', calories: 340, protein: 22, carbs: 45, fat: 6, time: '08:15 AM' },
    { id: 2, name: 'Grilled Chicken & Quinoa Salad Bowl', type: 'Lunch', calories: 620, protein: 48, carbs: 55, fat: 18, time: '01:00 PM' },
    { id: 3, name: 'Almonds & Whey Protein Shake', type: 'Snack', calories: 280, protein: 26, carbs: 12, fat: 14, time: '04:30 PM' }
  ],
  workouts: [
    { id: 1, name: 'Morning Outdoor Run', category: 'Cardio', duration: 30, calories: 320, time: '07:00 AM', icon: '🏃' },
    { id: 2, name: 'Full-Body Dumbbell HIIT', category: 'Strength', duration: 40, calories: 410, time: '11:30 AM', icon: '⚡' }
  ],
  timeline: [
    { id: 1, time: '07:00 AM', type: 'workout', title: 'Morning Outdoor Run', description: '30 mins • Cardio', stat: '+320 kcal', icon: '🏃' },
    { id: 2, time: '08:15 AM', type: 'meal', title: 'Breakfast Logged', description: 'Greek Yogurt with Blueberries', stat: '+340 kcal', icon: '🥣' },
    { id: 3, time: '09:30 AM', type: 'water', title: 'Hydration Intake', description: 'Morning hydration boost', stat: '+500 ml', icon: '💧' },
    { id: 4, time: '11:30 AM', type: 'workout', title: 'Full-Body Dumbbell HIIT', description: '40 mins • Strength', stat: '+410 kcal', icon: '⚡' },
    { id: 5, time: '01:00 PM', type: 'meal', title: 'Lunch Logged', description: 'Grilled Chicken & Quinoa Bowl', stat: '+620 kcal', icon: '🥗' },
    { id: 6, time: '02:45 PM', type: 'water', title: 'Hydration Intake', description: 'Afternoon hydration', stat: '+500 ml', icon: '💧' },
    { id: 7, time: '04:30 PM', type: 'steps', title: 'Step Milestone', description: 'Logged afternoon walk', stat: '+2,500 steps', icon: '👟' },
    { id: 8, time: '05:15 PM', type: 'water', title: 'Hydration Intake', description: 'Post-walk refresh', stat: '+250 ml', icon: '💧' }
  ],
  customWorkouts: [
    {
      id: 901,
      name: 'Quick Morning Core Burn',
      category: 'HIIT',
      difficulty: 'Intermediate',
      equipment: 'No equipment',
      duration: 15,
      calories: 160,
      icon: '⚡',
      desc: 'Fast bodyweight core blast to energize your morning.',
      exercises: [
        { name: 'Jumping Jacks', duration: 30, rest: 15, equipment: 'None', instructions: 'High intensity arm and foot extensions.' },
        { name: 'Plank Hold', duration: 40, rest: 20, equipment: 'None', instructions: 'Tighten abs, align back and glutes.' },
        { name: 'Mountain Climbers', duration: 30, rest: 15, equipment: 'None', instructions: 'Alternate knees toward chest rapidly.' },
        { name: 'Bicycle Crunches', duration: 30, rest: 15, equipment: 'None', instructions: 'Rotate opposite elbow to knee.' }
      ]
    }
  ],
  dailyHistory: {},
  weeklyHistory: [
    { day: 'Mon', calories: 2150, steps: 10200, water: 2500, activeMins: 50 },
    { day: 'Tue', calories: 1980, steps: 8900, water: 2200, activeMins: 40 },
    { day: 'Wed', calories: 2400, steps: 11400, water: 2800, activeMins: 60 },
    { day: 'Thu', calories: 1850, steps: 7800, water: 2000, activeMins: 35 },
    { day: 'Fri', calories: 2300, steps: 10800, water: 2600, activeMins: 55 },
    { day: 'Sat', calories: 2650, steps: 13200, water: 3000, activeMins: 70 },
    { day: 'Sun (Today)', calories: 1480, steps: 7650, water: 1750, activeMins: 35 }
  ]
};

class PulseStore {
  constructor() {
    this.data = this.load();
    this.remote = {
      active: false,
      user: null,
      profile: null,
      settings: null,
      goals: null,
      activityByDate: {},
      comparisons: {},
      workouts: [],
      customWorkouts: [],
      mealsByDate: {},
      customFoods: []
    };
    this.initStreakState();
    this.applyAccent();
    this.setupAuthSync();
    this.setupStreakListeners();
  }

  isRemoteActive() {
    return Boolean(this.remote && this.remote.active);
  }

  setupAuthSync() {
    window.addEventListener('pulse:auth-changed', (e) => {
      const user = e.detail ? e.detail.user : null;
      this.handleAuthChange(user);
    });

    if (window.PulseAuth && typeof window.PulseAuth.onAuthStateChanged === 'function') {
      window.PulseAuth.onAuthStateChanged((user) => {
        this.handleAuthChange(user);
      });
    }
  }

  async handleAuthChange(user) {
    if (user && user.id) {
      const userChanged = !this.remote.user || this.remote.user.id !== user.id;
      this.remote.active = true;
      this.remote.user = user;
      this.remote.profile = user.profile ? { ...user.profile } : { name: user.displayName, streak: 0, accent: 'emerald' };
      this.remote.settings = user.settings ? { ...user.settings } : { accentTheme: 'emerald', measurementSystem: 'metric', notificationsEnabled: true };
      this.remote.goals = user.goals ? { ...user.goals } : { calories: 2200, water: 2500, steps: 10000, activeMins: 45 };
      if (userChanged) {
        this.remote.activityByDate = {};
        this.remote.comparisons = {};
        this.remote.workouts = [];
        this.remote.customWorkouts = [];
        this.remote.mealsByDate = {};
        this.remote.customFoods = [];
      }
      this.applyAccent();
      this.updateStreakUI(false);
      await this.syncFromBackend();
    } else if (this.remote.active) {
      this.remote = {
        active: false,
        user: null,
        profile: null,
        goals: null,
        activityByDate: {},
        comparisons: {},
        workouts: [],
        customWorkouts: [],
        mealsByDate: {},
        customFoods: []
      };
      this.applyAccent();
      this.updateStreakUI(false);
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'logout' } }));
    }
  }

  async syncFromBackend(dateStr) {
    if (!window.PulseAPI || !this.remote.active) return;
    const targetDate = dateStr || this.getTodayDateString();
    try {
      const [activityData, cmp7, workouts, customWorkouts, mealsRes, customFoods] = await Promise.all([
        window.PulseAPI.getActivity(targetDate),
        window.PulseAPI.getComparison('7d'),
        window.PulseAPI.getWorkouts({ limit: 100 }),
        window.PulseAPI.getCustomWorkouts(),
        window.PulseAPI.getMeals(targetDate),
        window.PulseAPI.getCustomFoods()
      ]);

      if (activityData) {
        this.remote.activityByDate[targetDate] = activityData;
        if (activityData.profile) this.remote.profile = { ...this.remote.profile, ...activityData.profile };
        if (activityData.goals) this.remote.goals = { ...this.remote.goals, ...activityData.goals };
      }
      if (cmp7) {
        this.remote.comparisons['7d'] = cmp7;
      }
      if (Array.isArray(workouts)) {
        this.remote.workouts = workouts;
      }
      if (Array.isArray(customWorkouts)) {
        this.remote.customWorkouts = customWorkouts;
      }
      if (mealsRes && Array.isArray(mealsRes.data)) {
        this.remote.mealsByDate[targetDate] = mealsRes.data;
        if (mealsRes.goals) this.remote.goals = { ...this.remote.goals, ...mealsRes.goals };
      }
      if (Array.isArray(customFoods)) {
        this.remote.customFoods = customFoods;
      }

      this.applyAccent();
      this.updateStreakUI(false);
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { date: targetDate, source: 'backend' } }));
    } catch (e) {
      console.warn('[PulseStore] Backend sync failed:', e.message);
    }
  }

  async fetchActivityForDate(dateStr) {
    if (!this.remote.active || !window.PulseAPI) return this.getActivityForDate(dateStr);
    const data = await window.PulseAPI.getActivity(dateStr);
    if (data) {
      this.remote.activityByDate[dateStr] = data;
      if (data.profile) this.remote.profile = { ...this.remote.profile, ...data.profile };
      if (data.goals) this.remote.goals = { ...this.remote.goals, ...data.goals };
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { date: dateStr, source: 'backend' } }));
      return data;
    }
    return this.getActivityForDate(dateStr);
  }

  async fetchComparison(period = '7d') {
    if (!this.remote.active || !window.PulseAPI) return this.getComparison(period);
    const data = await window.PulseAPI.getComparison(period);
    if (data) {
      this.remote.comparisons[period] = data;
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { period, source: 'comparison' } }));
      return data;
    }
    return this.getComparison(period);
  }

  load() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && parsed.profile && (parsed.profile.name === 'Alex Rivera' || !parsed.profile.name)) {
          parsed.profile.name = 'Munna';
        }
        // Ensure new Phase 2 collections exist
        if (!parsed.timeline || !Array.isArray(parsed.timeline)) {
          parsed.timeline = JSON.parse(JSON.stringify(DEFAULT_DATA.timeline));
        }
        if (!parsed.dailyHistory || typeof parsed.dailyHistory !== 'object') {
          parsed.dailyHistory = {};
        }
        if (!parsed.customWorkouts || !Array.isArray(parsed.customWorkouts)) {
          parsed.customWorkouts = JSON.parse(JSON.stringify(DEFAULT_DATA.customWorkouts));
        }
        this.seedHistoryIfEmpty(parsed);
        this.save(parsed);
        return parsed;
      }
    } catch (e) {
      console.warn('Could not read from localStorage, using default data', e);
    }
    const fresh = JSON.parse(JSON.stringify(DEFAULT_DATA));
    this.seedHistoryIfEmpty(fresh);
    this.save(fresh);
    return fresh;
  }

  // Generate realistic historical days for past 14 days if history is empty
  seedHistoryIfEmpty(data) {
    if (!data.dailyHistory) data.dailyHistory = {};
    const today = new Date();
    
    // Check if we already have historical days
    if (Object.keys(data.dailyHistory).length >= 7) return;

    // Past 14 days template
    for (let i = 1; i <= 14; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dateKey = d.toISOString().split('T')[0];
      
      if (!data.dailyHistory[dateKey]) {
        // Varying realistic baseline data based on day of week
        const isWeekend = d.getDay() === 0 || d.getDay() === 6;
        const cal = isWeekend ? 2450 - (i * 15) : 2100 - (i * 20);
        const steps = isWeekend ? 11800 - (i * 70) : 9400 - (i * 80);
        const water = isWeekend ? 2800 : 2300;
        const mins = isWeekend ? 60 : 45;

        data.dailyHistory[dateKey] = {
          date: dateKey,
          calories: Math.max(1200, cal),
          steps: Math.max(5000, steps),
          water: Math.max(1500, water),
          activeMins: Math.max(25, mins),
          workouts: [
            { id: 100 + i, name: isWeekend ? 'Long Weekend Run' : 'Strength Circuit', category: isWeekend ? 'Cardio' : 'Strength', duration: mins, calories: Math.round(cal * 0.2), time: '08:00 AM', icon: isWeekend ? '🏃' : '⚡' }
          ],
          meals: [
            { id: 200 + i, name: 'Healthy Protein Bowl', type: 'Lunch', calories: 650, time: '01:00 PM' }
          ],
          timeline: [
            { id: 300 + i, time: '08:00 AM', type: 'workout', title: isWeekend ? 'Long Weekend Run' : 'Strength Circuit', description: `${mins} mins workout`, stat: `+${Math.round(cal * 0.2)} kcal`, icon: isWeekend ? '🏃' : '⚡' },
            { id: 400 + i, time: '11:00 AM', type: 'water', title: 'Hydration Intake', description: 'Post-workout hydration', stat: '+500 ml', icon: '💧' },
            { id: 500 + i, time: '04:00 PM', type: 'steps', title: 'Daily Steps', description: 'Walking activity', stat: `+${steps.toLocaleString()} steps`, icon: '👟' }
          ]
        };
      }
    }
  }

  getTodayDateString() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  getYesterdayDateString() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  initStreakState() {
    if (!this.data.profile) {
      this.data.profile = { name: 'Munna', streak: 6, accent: 'emerald' };
    }
    if (typeof this.data.profile.streak !== 'number') {
      this.data.profile.streak = 6;
    }
    // If lastExerciseDate is not recorded yet, initialize to yesterday
    // so completing an exercise today will advance streak 6 -> 7!
    if (!this.data.profile.lastExerciseDate) {
      this.data.profile.lastExerciseDate = this.getYesterdayDateString();
      this.save();
    }
  }

  setupStreakListeners() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => this.updateStreakUI());
    } else {
      setTimeout(() => this.updateStreakUI(), 50);
    }

    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEY) {
        this.data = this.load();
        this.updateStreakUI();
      }
    });

    window.addEventListener('pulse_streak_updated', () => {
      this.updateStreakUI();
    });
  }

  recordExerciseStreak() {
    const todayStr = this.getTodayDateString();
    let updated = false;

    if (!this.data.profile) {
      this.data.profile = { name: 'Munna', streak: 6, accent: 'emerald' };
    }

    const lastDate = this.data.profile.lastExerciseDate;

    if (!lastDate) {
      this.data.profile.streak = (this.data.profile.streak || 6) + 1;
      this.data.profile.lastExerciseDate = todayStr;
      updated = true;
    } else if (lastDate !== todayStr) {
      const last = new Date(lastDate + 'T00:00:00');
      const curr = new Date(todayStr + 'T00:00:00');
      const diffTime = curr - last;
      const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays <= 1) {
        // Consecutive day (yesterday -> today): advance streak!
        this.data.profile.streak = (this.data.profile.streak || 6) + 1;
        updated = true;
      } else {
        // Gap of > 1 day: restarted
        this.data.profile.streak = 1;
        updated = true;
      }
      this.data.profile.lastExerciseDate = todayStr;
    }

    if (updated) {
      this.save();
      this.updateStreakUI(true);
      window.dispatchEvent(new CustomEvent('pulse_streak_updated', {
        detail: { streak: this.data.profile.streak, lastDate: this.data.profile.lastExerciseDate }
      }));
    } else {
      this.updateStreakUI(false);
    }

    return { updated, streak: this.data.profile.streak };
  }

  updateStreakUI(isNewStreak = false) {
    const profile = this.remote.active && this.remote.profile ? this.remote.profile : (this.data && this.data.profile);
    const streak = (profile && typeof profile.streak === 'number')
      ? profile.streak
      : (this.remote.active ? 0 : 6);

    // Update all streak count elements across the DOM
    const streakEls = document.querySelectorAll('#streakCount, #mobileStreakCount, .streak-count');
    streakEls.forEach(el => {
      el.textContent = streak;
    });

    // Update subtext on analytics if present
    const analyticsSub = document.getElementById('analyticsStreakSubtext');
    if (analyticsSub) {
      analyticsSub.textContent = `Current ${streak}-day streak 🔥`;
    }

    if (isNewStreak) {
      const pills = document.querySelectorAll('.top-streak-pill, .streak-pill-neon');
      pills.forEach(pill => {
        pill.classList.remove('streak-pop-animate');
        void pill.offsetWidth;
        pill.classList.add('streak-pop-animate');
        setTimeout(() => pill.classList.remove('streak-pop-animate'), 1200);
      });

      if (typeof showToast === 'function') {
        showToast(`🔥 Streak Extended! ${streak} Days and counting! Keep it up!`);
      }
    }
  }

  // Get activity stats for any selected date
  getActivityForDate(dateStr) {
    const todayStr = this.getTodayDateString();
    const targetDate = dateStr || todayStr;

    if (this.remote.active) {
      const cached = this.remote.activityByDate[targetDate];
      if (cached) {
        return {
          date: targetDate,
          isToday: targetDate === todayStr,
          isEmpty: Boolean(cached.isEmpty),
          calories: Number(cached.calories || 0),
          steps: Number(cached.steps || 0),
          water: Number(cached.water || 0),
          activeMins: Number(cached.activeMins || 0),
          workouts: cached.workouts || [],
          meals: cached.meals || [],
          timeline: cached.timeline || []
        };
      }
      return {
        date: targetDate,
        isToday: targetDate === todayStr,
        isEmpty: true,
        calories: 0,
        steps: 0,
        water: 0,
        activeMins: 0,
        workouts: [],
        meals: [],
        timeline: []
      };
    }

    if (!dateStr || dateStr === todayStr) {
      return {
        date: todayStr,
        isToday: true,
        calories: this.data.today.calories,
        steps: this.data.today.steps,
        water: this.data.today.water,
        activeMins: this.data.today.activeMins,
        workouts: this.data.workouts || [],
        meals: this.data.meals || [],
        timeline: this.data.timeline || []
      };
    }

    if (this.data.dailyHistory && this.data.dailyHistory[dateStr]) {
      const hist = this.data.dailyHistory[dateStr];
      return {
        date: dateStr,
        isToday: false,
        calories: hist.calories || 0,
        steps: hist.steps || 0,
        water: hist.water || 0,
        activeMins: hist.activeMins || 0,
        workouts: hist.workouts || [],
        meals: hist.meals || [],
        timeline: hist.timeline || []
      };
    }

    // Honest empty record for dates with no logged activity
    return {
      date: dateStr,
      isToday: false,
      isEmpty: true,
      calories: 0,
      steps: 0,
      water: 0,
      activeMins: 0,
      workouts: [],
      meals: [],
      timeline: []
    };
  }

  // Log an entry to the timeline
  logTimeline(entry) {
    if (!this.data.timeline) this.data.timeline = [];
    const newEntry = {
      id: Date.now(),
      time: entry.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      type: entry.type || 'activity',
      title: entry.title || 'Logged Activity',
      description: entry.description || '',
      stat: entry.stat || '',
      icon: entry.icon || '⚡',
      timestamp: Date.now()
    };
    this.data.timeline.unshift(newEntry);
    this.save();
    return newEntry;
  }

  // Weekly & Monthly comparison calculation
  getComparison(period = '7d') {
    if (this.remote.active) {
      const remoteCmp = this.remote.comparisons[period];
      if (remoteCmp) return remoteCmp;
      return {
        hasHistory: false,
        period,
        periodName: period === '30d' ? 'month' : 'week',
        message: 'Log more days of activity to unlock period-over-period comparisons.'
      };
    }

    const history = this.data.dailyHistory || {};
    const dates = Object.keys(history).sort(); // chronological
    
    // Calculate current period total & previous period total
    const daysInPeriod = period === '30d' ? 30 : 7;
    
    let currentTotal = { calories: this.data.today.calories, steps: this.data.today.steps, water: this.data.today.water, activeMins: this.data.today.activeMins, days: 1 };
    let previousTotal = { calories: 0, steps: 0, water: 0, activeMins: 0, days: 0 };

    const today = new Date();
    
    // Collect current period (past daysInPeriod days)
    for (let i = 1; i < daysInPeriod; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dKey = d.toISOString().split('T')[0];
      if (history[dKey]) {
        currentTotal.calories += history[dKey].calories || 0;
        currentTotal.steps += history[dKey].steps || 0;
        currentTotal.water += history[dKey].water || 0;
        currentTotal.activeMins += history[dKey].activeMins || 0;
        currentTotal.days++;
      }
    }

    // Collect previous equivalent period (e.g. days 8 to 14 or 31 to 60)
    for (let i = daysInPeriod; i < (daysInPeriod * 2); i++) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dKey = d.toISOString().split('T')[0];
      if (history[dKey]) {
        previousTotal.calories += history[dKey].calories || 0;
        previousTotal.steps += history[dKey].steps || 0;
        previousTotal.water += history[dKey].water || 0;
        previousTotal.activeMins += history[dKey].activeMins || 0;
        previousTotal.days++;
      }
    }

    const hasHistory = previousTotal.days >= Math.min(3, daysInPeriod);

    if (!hasHistory || previousTotal.steps === 0) {
      return {
        hasHistory: false,
        periodName: period === '30d' ? 'month' : 'week',
        message: 'Collecting more activity history for period comparison.'
      };
    }

    // Average comparison
    const currAvgSteps = Math.round(currentTotal.steps / currentTotal.days);
    const prevAvgSteps = Math.round(previousTotal.steps / previousTotal.days);
    const currAvgCal = Math.round(currentTotal.calories / currentTotal.days);
    const prevAvgCal = Math.round(previousTotal.calories / previousTotal.days);
    const currAvgWater = Math.round(currentTotal.water / currentTotal.days);
    const prevAvgWater = Math.round(previousTotal.water / previousTotal.days);

    const stepsDelta = Math.round(((currAvgSteps - prevAvgSteps) / prevAvgSteps) * 100);
    const caloriesDelta = Math.round(((currAvgCal - prevAvgCal) / prevAvgCal) * 100);
    const waterDelta = Math.round(((currAvgWater - prevAvgWater) / prevAvgWater) * 100);

    return {
      hasHistory: true,
      periodName: period === '30d' ? 'month' : 'week',
      stepsDelta,
      caloriesDelta,
      waterDelta,
      currAvgSteps,
      prevAvgSteps,
      currAvgCal,
      prevAvgCal
    };
  }

  // Daily goal completion summary
  getGoalSummary(dateStr) {
    const targetDate = dateStr || this.getTodayDateString();
    if (this.remote.active && this.remote.activityByDate[targetDate] && this.remote.activityByDate[targetDate].goalSummary) {
      return this.remote.activityByDate[targetDate].goalSummary;
    }

    const act = this.getActivityForDate(dateStr);
    const goals = this.remote.active && this.remote.goals ? this.remote.goals : this.data.goals;

    const stepsGoal = goals.steps || 10000;
    const waterGoal = goals.water || 2500;
    const calGoal = goals.calories || 2200;
    const timeGoal = goals.activeMins || 45;

    const stepsPct = Math.min(100, Math.round((act.steps / stepsGoal) * 100));
    const waterPct = Math.min(100, Math.round((act.water / waterGoal) * 100));
    const calPct = Math.min(100, Math.round((act.calories / calGoal) * 100));
    const timePct = Math.min(100, Math.round((act.activeMins / timeGoal) * 100));

    const items = [
      {
        key: 'steps',
        label: 'Daily Steps',
        current: act.steps,
        goal: stepsGoal,
        unit: 'steps',
        remaining: Math.max(0, stepsGoal - act.steps),
        percent: stepsPct,
        completed: act.steps >= stepsGoal,
        color: '#06b6d4',
        icon: '👟'
      },
      {
        key: 'water',
        label: 'Hydration',
        current: act.water,
        goal: waterGoal,
        unit: 'ml',
        remaining: Math.max(0, waterGoal - act.water),
        percent: waterPct,
        completed: act.water >= waterGoal,
        color: '#10b981',
        icon: '💧'
      },
      {
        key: 'calories',
        label: 'Active Energy',
        current: act.calories,
        goal: calGoal,
        unit: 'kcal',
        remaining: Math.max(0, calGoal - act.calories),
        percent: calPct,
        completed: act.calories >= calGoal,
        color: '#ec4899',
        icon: '⚡'
      },
      {
        key: 'time',
        label: 'Exercise Time',
        current: act.activeMins,
        goal: timeGoal,
        unit: 'mins',
        remaining: Math.max(0, timeGoal - act.activeMins),
        percent: timePct,
        completed: act.activeMins >= timeGoal,
        color: '#a855f7',
        icon: '⏱️'
      }
    ];

    const completedCount = items.filter(i => i.completed).length;

    return {
      items,
      completedCount,
      totalCount: items.length,
      overallPercent: Math.round((stepsPct + waterPct + calPct + timePct) / 4)
    };
  }

  // Rule-based Personalized Daily Fitness Insights (Actual User Data)
  getInsights(dateStr) {
    const targetDate = dateStr || this.getTodayDateString();
    if (this.remote.active) {
      const cached = this.remote.activityByDate[targetDate];
      if (cached && Array.isArray(cached.insights)) return cached.insights;
      return [];
    }

    const act = this.getActivityForDate(dateStr);
    const goals = this.data.goals;
    const insights = [];

    // 1. Step Progress Insight
    const stepPct = Math.round((act.steps / goals.steps) * 100);
    if (stepPct >= 100) {
      insights.push({
        type: 'success',
        icon: '🏆',
        title: 'Step Goal Achieved!',
        text: `Outstanding! You reached ${act.steps.toLocaleString()} steps (${stepPct}% of target). Your cardiovascular consistency is paying off.`,
        tag: 'Achievement'
      });
    } else if (stepPct >= 70) {
      const remaining = goals.steps - act.steps;
      insights.push({
        type: 'progress',
        icon: '👟',
        title: 'Step Goal in Reach',
        text: `You have completed ${stepPct}% of your daily step goal. A brisk 15-minute walk (${remaining.toLocaleString()} more steps) will hit your target!`,
        tag: 'Steps'
      });
    } else {
      insights.push({
        type: 'reminder',
        icon: '🚶',
        title: 'Step Pacing',
        text: `Currently at ${act.steps.toLocaleString()} steps (${stepPct}%). Take a walking break this afternoon to stay on pace for ${goals.steps.toLocaleString()}.`,
        tag: 'Steps'
      });
    }

    // 2. Hydration Insight
    const waterRem = goals.water - act.water;
    if (waterRem <= 0) {
      insights.push({
        type: 'success',
        icon: '💧',
        title: 'Optimal Hydration Reached',
        text: `You have hit your ${goals.water.toLocaleString()} ml hydration goal. Cellular recovery and metabolic performance are fully supported today.`,
        tag: 'Hydration'
      });
    } else {
      const glasses = Math.ceil(waterRem / 250);
      insights.push({
        type: 'hydration',
        icon: '💧',
        title: 'Hydration Target',
        text: `You need another ${waterRem.toLocaleString()} ml (~${glasses} glasses) to reach your daily hydration goal. Drink a glass now to optimize energy levels.`,
        tag: 'Hydration'
      });
    }

    // 3. Active Calorie Burn & Workout Insight
    const calPct = Math.round((act.calories / goals.calories) * 100);
    if (calPct >= 100) {
      insights.push({
        type: 'fire',
        icon: '🔥',
        title: 'High Caloric Burn Today',
        text: `You surpassed your ${goals.calories.toLocaleString()} kcal active energy goal (${calPct}%). Excellent metabolic intensity.`,
        tag: 'Energy'
      });
    } else {
      const calRem = goals.calories - act.calories;
      insights.push({
        type: 'fire',
        icon: '⚡',
        title: 'Active Energy Progress',
        text: `Burned ${act.calories.toLocaleString()} kcal so far (${calPct}%). ${calRem.toLocaleString()} kcal remaining to hit your daily active burn goal.`,
        tag: 'Energy'
      });
    }

    // 4. Trend Comparison (Yesterday vs Selected)
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yKey = yesterday.toISOString().split('T')[0];
    const yAct = this.data.dailyHistory ? this.data.dailyHistory[yKey] : null;

    if (yAct && yAct.steps > 0) {
      const diffPct = Math.round(((act.steps - yAct.steps) / yAct.steps) * 100);
      if (diffPct > 0) {
        insights.push({
          type: 'trend',
          icon: '📈',
          title: 'Higher Activity Than Yesterday',
          text: `Your step count is ${diffPct}% higher than yesterday at this time. Keep this momentum rolling through the evening.`,
          tag: 'Trend'
        });
      } else if (diffPct < -15) {
        insights.push({
          type: 'trend',
          icon: '📉',
          title: 'Activity Pace Slower Than Yesterday',
          text: `You are currently ${Math.abs(diffPct)}% below yesterday's step volume. A short workout session will balance out your daily average.`,
          tag: 'Trend'
        });
      }
    }

    return insights;
  }

  save(data = this.data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      this.data = data;
    } catch (e) {
      console.error('Failed to save to localStorage', e);
    }
  }

  getData() {
    if (this.remote.active) {
      const todayStr = this.getTodayDateString();
      const todayAct = this.remote.activityByDate[todayStr] || {
        calories: 0,
        steps: 0,
        water: 0,
        activeMins: 0,
        timeline: []
      };
      return {
        ...this.data,
        profile: this.remote.profile || this.data.profile,
        goals: this.remote.goals || this.data.goals,
        today: {
          calories: Number(todayAct.calories || 0),
          water: Number(todayAct.water || 0),
          steps: Number(todayAct.steps || 0),
          activeMins: Number(todayAct.activeMins || 0)
        },
        workouts: this.remote.workouts || [],
        customWorkouts: this.remote.customWorkouts || [],
        meals: this.remote.mealsByDate[todayStr] || [],
        customFoods: this.remote.customFoods || [],
        timeline: todayAct.timeline || []
      };
    }
    return this.data;
  }

  // Quick Water Logging
  async addWater(amountMl, dateStr) {
    if (this.remote.active && window.PulseAPI) {
      const targetDate = dateStr || this.getTodayDateString();
      await window.PulseAPI.addWater(amountMl, targetDate);
      const updated = await this.fetchActivityForDate(targetDate);
      return updated ? updated.water : 0;
    }

    this.data.today.water = Math.max(0, this.data.today.water + amountMl);
    this.logTimeline({
      type: 'water',
      title: 'Water Intake Logged',
      description: `Hydration boost of +${amountMl} ml`,
      stat: `+${amountMl} ml`,
      icon: '💧'
    });
    this.save();
    return this.data.today.water;
  }

  // Quick Steps Logging
  async addSteps(steps, dateStr) {
    if (this.remote.active && window.PulseAPI) {
      const targetDate = dateStr || this.getTodayDateString();
      await window.PulseAPI.addSteps(steps, targetDate);
      const updated = await this.fetchActivityForDate(targetDate);
      return updated;
    }

    this.data.today.steps += steps;
    // Estimate calories burned (approx 0.04 kcal per step)
    const burned = Math.round(steps * 0.04);
    this.data.today.calories += burned;
    this.logTimeline({
      type: 'steps',
      title: 'Steps Logged',
      description: `Active walking session (+${burned} kcal burned)`,
      stat: `+${steps.toLocaleString()} steps`,
      icon: '👟'
    });
    this.save();
  }

  // Add a Workout
  async addWorkout(workout, dateStr) {
    if (this.remote.active && window.PulseAPI) {
      const targetDate = dateStr || this.getTodayDateString();
      const res = await window.PulseAPI.addWorkout({
        name: workout.name || 'Custom Session',
        category: workout.category || 'Fitness',
        duration: parseInt(workout.duration, 10) || 20,
        calories: parseInt(workout.calories, 10) || 180,
        icon: workout.icon || '🔥',
        notes: workout.notes || undefined,
        exercises: workout.exercises || undefined,
        date: targetDate
      });
      if (res && res.success && res.data) {
        if (this.remote.profile && typeof res.streak === 'number') {
          this.remote.profile.streak = res.streak;
          this.remote.profile.lastExerciseDate = res.lastExerciseDate;
          this.updateStreakUI(Boolean(res.streakUpdated));
        }
        const [updatedList] = await Promise.all([
          window.PulseAPI.getWorkouts({ limit: 100 }),
          this.fetchActivityForDate(targetDate)
        ]);
        if (Array.isArray(updatedList)) this.remote.workouts = updatedList;
        window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'workout-add' } }));
        return {
          ...res.data,
          streakUpdated: res.streakUpdated,
          streak: res.streak
        };
      }
      return null;
    }

    const newEntry = {
      id: Date.now(),
      name: workout.name || 'Custom Session',
      category: workout.category || 'Fitness',
      duration: parseInt(workout.duration, 10) || 20,
      calories: parseInt(workout.calories, 10) || 180,
      time: workout.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      icon: workout.icon || '🔥'
    };

    this.data.workouts.unshift(newEntry);
    this.data.today.calories += newEntry.calories;
    this.data.today.activeMins += newEntry.duration;
    this.logTimeline({
      type: 'workout',
      title: newEntry.name,
      description: `${newEntry.duration} mins • ${newEntry.category}`,
      stat: `+${newEntry.calories} kcal`,
      icon: newEntry.icon
    });

    // Automatically update streak upon recording exercise session!
    const streakResult = this.recordExerciseStreak();

    this.save();
    return { ...newEntry, streakUpdated: streakResult.updated, streak: streakResult.streak };
  }

  // Fetch meals for a specific date (Phase 6 MySQL)
  async fetchMealsForDate(dateStr) {
    const targetDate = dateStr || this.getTodayDateString();
    if (!this.remote.active || !window.PulseAPI) {
      return this.getActivityForDate(targetDate).meals || [];
    }
    const res = await window.PulseAPI.getMeals(targetDate);
    if (res && Array.isArray(res.data)) {
      this.remote.mealsByDate[targetDate] = res.data;
      if (res.goals) this.remote.goals = { ...this.remote.goals, ...res.goals };
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { date: targetDate, source: 'meals' } }));
      return res.data;
    }
    return this.remote.mealsByDate[targetDate] || [];
  }

  getMealsForDate(dateStr) {
    const targetDate = dateStr || this.getTodayDateString();
    if (this.remote.active) {
      return this.remote.mealsByDate[targetDate] || [];
    }
    return this.getActivityForDate(targetDate).meals || [];
  }

  // Add a Meal
  async addMeal(meal) {
    if (this.remote.active && window.PulseAPI) {
      const targetDate = meal.date || this.getTodayDateString();
      const res = await window.PulseAPI.addMeal({
        name: meal.name,
        type: meal.type,
        date: targetDate,
        servingQty: meal.servingQty || 1,
        servingUnit: meal.servingUnit || 'serving',
        calories: Number(meal.calories) || 0,
        protein: Number(meal.protein) || 0,
        carbs: Number(meal.carbs) || 0,
        fat: Number(meal.fat) || 0
      });
      await Promise.all([
        this.fetchMealsForDate(targetDate),
        this.fetchActivityForDate(targetDate)
      ]);
      return res && res.data ? res.data : null;
    }

    const newEntry = {
      id: Date.now(),
      name: meal.name,
      type: meal.type,
      servingQty: Number(meal.servingQty) || 1,
      servingUnit: meal.servingUnit || 'serving',
      calories: parseInt(meal.calories, 10) || 0,
      protein: parseInt(meal.protein, 10) || 0,
      carbs: parseInt(meal.carbs, 10) || 0,
      fat: parseInt(meal.fat, 10) || 0,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    this.data.meals.unshift(newEntry);
    this.logTimeline({
      type: 'meal',
      title: `${newEntry.type}: ${newEntry.name}`,
      description: `${newEntry.protein}g Protein • ${newEntry.carbs}g Carbs`,
      stat: `+${newEntry.calories} kcal`,
      icon: '🥣'
    });
    this.save();
    return newEntry;
  }

  // Edit / Update Meal
  async updateMeal(id, meal) {
    if (this.remote.active && window.PulseAPI) {
      const targetDate = meal.date || this.getTodayDateString();
      const res = await window.PulseAPI.updateMeal(id, {
        name: meal.name,
        type: meal.type,
        date: targetDate,
        servingQty: meal.servingQty || 1,
        servingUnit: meal.servingUnit || 'serving',
        calories: Number(meal.calories) || 0,
        protein: Number(meal.protein) || 0,
        carbs: Number(meal.carbs) || 0,
        fat: Number(meal.fat) || 0
      });
      await Promise.all([
        this.fetchMealsForDate(targetDate),
        this.fetchActivityForDate(targetDate)
      ]);
      return res && res.data ? res.data : null;
    }

    const idx = this.data.meals.findIndex(m => String(m.id) === String(id));
    if (idx !== -1) {
      this.data.meals[idx] = {
        ...this.data.meals[idx],
        name: meal.name,
        type: meal.type,
        servingQty: Number(meal.servingQty) || 1,
        servingUnit: meal.servingUnit || 'serving',
        calories: parseInt(meal.calories, 10) || 0,
        protein: parseInt(meal.protein, 10) || 0,
        carbs: parseInt(meal.carbs, 10) || 0,
        fat: parseInt(meal.fat, 10) || 0
      };
      this.save();
      return this.data.meals[idx];
    }
    return null;
  }

  // Delete Meal
  async deleteMeal(id, dateStr) {
    if (this.remote.active && window.PulseAPI) {
      const targetDate = dateStr || this.getTodayDateString();
      await window.PulseAPI.deleteMeal(id);
      await Promise.all([
        this.fetchMealsForDate(targetDate),
        this.fetchActivityForDate(targetDate)
      ]);
      return true;
    }
    this.data.meals = this.data.meals.filter(m => String(m.id) !== String(id));
    this.save();
    return true;
  }

  getRemoteCustomFoods() {
    return this.remote.active ? (this.remote.customFoods || []) : null;
  }

  async saveCustomFoodRemote(food) {
    if (!this.remote.active || !window.PulseAPI) return null;
    const res = await window.PulseAPI.saveCustomFood(food);
    const updated = await window.PulseAPI.getCustomFoods();
    if (Array.isArray(updated)) this.remote.customFoods = updated;
    return res && res.data ? res.data : null;
  }

  // Update Goals
  async updateGoals(goals) {
    if (this.remote.active && window.PulseAPI) {
      const res = await window.PulseAPI.updateGoals(goals);
      if (res && res.goals) {
        this.remote.goals = { ...this.remote.goals, ...res.goals };
        window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'goals' } }));
      }
      return res;
    }
    this.data.goals = { ...this.data.goals, ...goals };
    this.save();
    return this.data.goals;
  }

  // Update Profile & Accent
  async updateProfile(profile) {
    if (this.remote.active && window.PulseAPI) {
      let result = null;
      if (profile.accent !== undefined) {
        const prefRes = await window.PulseAPI.updatePreferences({ accentTheme: profile.accent });
        if (prefRes && prefRes.settings) {
          this.remote.settings = { ...this.remote.settings, ...prefRes.settings };
          this.remote.profile = { ...(this.remote.profile || {}), accent: prefRes.settings.accentTheme };
        }
        result = prefRes;
      }
      if (profile.name !== undefined || profile.displayName !== undefined || profile.age !== undefined || profile.heightCm !== undefined || profile.gender !== undefined) {
        const profRes = await window.PulseAPI.updateProfile({
          displayName: profile.displayName ?? profile.name,
          age: profile.age,
          heightCm: profile.heightCm,
          gender: profile.gender
        });
        if (profRes && profRes.profile) {
          this.remote.profile = { ...this.remote.profile, ...profRes.profile };
        }
        result = profRes;
      }
      this.applyAccent();
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'profile' } }));
      return result;
    }
    this.data.profile = { ...this.data.profile, ...profile };
    this.save();
    this.applyAccent();
    return this.data.profile;
  }

  async updatePreferences(prefs) {
    if (this.remote.active && window.PulseAPI) {
      const res = await window.PulseAPI.updatePreferences(prefs);
      if (res && res.settings) {
        this.remote.settings = { ...this.remote.settings, ...res.settings };
        this.remote.profile = { ...(this.remote.profile || {}), accent: res.settings.accentTheme };
      }
      this.applyAccent();
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'preferences' } }));
      return res;
    }
    if (prefs.accentTheme) {
      this.data.profile.accent = prefs.accentTheme;
      this.save();
      this.applyAccent();
    }
    return prefs;
  }

  applyAccent() {
    const activeProfile = this.remote && this.remote.active && this.remote.profile
      ? this.remote.profile
      : (this.data && this.data.profile);
    const accent = (activeProfile && activeProfile.accent) ? activeProfile.accent : 'emerald';
    document.documentElement.setAttribute('data-accent', accent);
    if (document.body) {
      document.body.setAttribute('data-accent', accent);
    }
  }

  // Delete a logged workout session
  async deleteWorkout(id) {
    if (this.remote.active && window.PulseAPI) {
      await window.PulseAPI.deleteWorkout(id);
      const updatedList = await window.PulseAPI.getWorkouts({ limit: 100 });
      if (Array.isArray(updatedList)) this.remote.workouts = updatedList;
      await this.fetchActivityForDate(this.getTodayDateString());
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'workout-delete' } }));
      return true;
    }
    this.data.workouts = (this.data.workouts || []).filter(w => String(w.id) !== String(id));
    this.save();
    return true;
  }

  // Custom Workouts Management (Phase 3.8 / Phase 5 MySQL)
  getCustomWorkouts() {
    if (this.remote.active) return this.remote.customWorkouts || [];
    if (!this.data.customWorkouts) this.data.customWorkouts = [];
    return this.data.customWorkouts;
  }

  async saveCustomWorkout(workout) {
    if (this.remote.active && window.PulseAPI) {
      const payload = {
        name: workout.name,
        category: workout.category || 'HIIT',
        difficulty: workout.difficulty || 'Intermediate',
        equipment: workout.equipment || 'No equipment',
        duration: parseInt(workout.duration, 10) || 15,
        calories: parseInt(workout.calories, 10) || 150,
        icon: workout.icon || '⚡',
        desc: workout.desc || '',
        exercises: Array.isArray(workout.exercises) ? workout.exercises : []
      };
      const res = workout.id
        ? await window.PulseAPI.updateCustomWorkout(workout.id, payload)
        : await window.PulseAPI.createCustomWorkout(payload);
      const updated = await window.PulseAPI.getCustomWorkouts();
      if (Array.isArray(updated)) this.remote.customWorkouts = updated;
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'custom-workout-save' } }));
      return res && res.data ? res.data : null;
    }

    if (!this.data.customWorkouts) this.data.customWorkouts = [];
    if (workout.id) {
      const idx = this.data.customWorkouts.findIndex(w => w.id === workout.id);
      if (idx !== -1) {
        this.data.customWorkouts[idx] = workout;
      } else {
        this.data.customWorkouts.unshift(workout);
      }
    } else {
      workout.id = Date.now();
      this.data.customWorkouts.unshift(workout);
    }
    this.save();
    return workout;
  }

  async deleteCustomWorkout(id) {
    if (this.remote.active && window.PulseAPI) {
      await window.PulseAPI.deleteCustomWorkout(id);
      const updated = await window.PulseAPI.getCustomWorkouts();
      if (Array.isArray(updated)) this.remote.customWorkouts = updated;
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'custom-workout-delete' } }));
      return true;
    }

    if (!this.data.customWorkouts) return false;
    this.data.customWorkouts = this.data.customWorkouts.filter(w => String(w.id) !== String(id));
    this.save();
    return true;
  }

  // Workout History Calendar Mapping
  getWorkoutsForCalendar() {
    const calendarMap = {};
    if (this.remote.active) {
      for (const w of (this.remote.workouts || [])) {
        const dKey = w.date || this.getTodayDateString();
        if (!calendarMap[dKey]) calendarMap[dKey] = [];
        calendarMap[dKey].push(w);
      }
      return calendarMap;
    }

    const todayStr = this.getTodayDateString();
    
    // Today's workouts
    if (this.data.workouts && this.data.workouts.length) {
      calendarMap[todayStr] = [...this.data.workouts];
    }
    
    // Historical workouts from dailyHistory
    if (this.data.dailyHistory) {
      for (const [dateKey, dayData] of Object.entries(this.data.dailyHistory)) {
        if (dayData.workouts && dayData.workouts.length) {
          calendarMap[dateKey] = [...dayData.workouts];
        }
      }
    }
    return calendarMap;
  }

  // Reset to Factory Default
  resetAll() {
    this.data = JSON.parse(JSON.stringify(DEFAULT_DATA));
    this.save();
    this.applyAccent();
  }
}

// Global Store Instance
window.pulseStore = new PulseStore();

// Utility Toast Notification Function for all pages
window.showToast = function(msg) {
  let toast = document.getElementById('pulseToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'pulseToast';
    toast.className = 'toast-box';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => {
    toast.classList.remove('show');
  }, 2600);
};

// ==========================================================================
// Fluid Neon Aqua Water Scrollbar Motion Controller
// (Recent Activity Timeline, Notification Center & Universal Page Scrollbars)
// ==========================================================================
(function setupWaterScrollMotion() {
  let scrollTimer = null;
  let lastScrollY = 0;
  let waterOffset = 0;
  let ticking = false;

  function onScroll(e) {
    const target = e.target;
    const isDoc = (!target || target === document || target === window || target === document.documentElement || target === document.body);
    const scrollY = isDoc ? (window.pageYOffset || document.documentElement.scrollTop || 0) : (target.scrollTop || 0);
    const delta = scrollY - lastScrollY;
    lastScrollY = scrollY;

    if (!ticking) {
      window.requestAnimationFrame(() => {
        // Shift liquid wave crest & floating bubbles dynamically with inertia
        waterOffset = (waterOffset + delta * 0.45) % 120;
        if (waterOffset < 0) waterOffset += 120;
        document.documentElement.style.setProperty('--scroll-water-offset', `${waterOffset}px`);
        if (target && target.style && !isDoc) {
          target.style.setProperty('--scroll-water-offset', `${waterOffset}px`);
        }
        ticking = false;
      });
      ticking = true;
    }

    // Activate kinetic surging water radiance & shimmer
    document.documentElement.classList.add('is-scrolling');
    if (target && target.classList && target.classList.add) {
      target.classList.add('is-scrolling');
    }

    if (scrollTimer) clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      document.documentElement.classList.remove('is-scrolling');
      if (target && target.classList && target.classList.remove) {
        target.classList.remove('is-scrolling');
      }
    }, 380);
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('scroll', onScroll, { passive: true, capture: true });
})();

