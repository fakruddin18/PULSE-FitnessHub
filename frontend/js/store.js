/**
 * Pulse Fitness Hub - Unified Data Store & LocalStorage Layer
 * Shares state seamlessly across all 5 HTML pages
 */

const STORAGE_KEY = 'pulse_fitness_data_v1';
const GUEST_DATA_RESET_KEY = 'pulse_guest_data_reset_v1';

// Default initial dataset
const DEFAULT_DATA = {
  profile: {
    name: '',
    streak: 0,
    lastExerciseDate: null,
    accent: 'emerald'
  },
  goals: {
    calories: 2200,
    water: 2500,
    steps: 10000,
    activeMins: 45
  },
  today: {
    calories: 0,
    water: 0,
    steps: 0,
    activeMins: 0
  },
  meals: [],
  workouts: [],
  timeline: [],
  customWorkouts: [],
  dailyHistory: {},
  weeklyHistory: []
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
      customFoods: [],
      offline: false
    };
    this.initStreakState();
    this.applyAccent();
    this.setupAuthSync();
    this.setupStreakListeners();
  }

  isRemoteActive() {
    return Boolean(this.remote && this.remote.active);
  }

  isOfflineAccountMode() {
    return Boolean(this.remote && this.remote.active && this.remote.offline);
  }

  getRemoteUserId() {
    return this.remote && this.remote.active && this.remote.user ? String(this.remote.user.id) : null;
  }

  canSendDirectToServer() {
    if (!this.remote.active || this.remote.offline || !window.PulseAPI) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    if (window.PulseAuth && typeof window.PulseAuth.isServerVerified === 'function') {
      return window.PulseAuth.isServerVerified();
    }
    return true;
  }

  async hasQueuedOps(userId) {
    if (!window.PulseOfflineDB || !userId) return false;
    const counts = await window.PulseOfflineDB.getQueueCounts(userId);
    return counts.total > 0;
  }

  isTransientNetworkError(err) {
    if (!err) return true;
    const status = Number(err.status || 0);
    return status === 0 || status === 408 || status === 429 || status >= 500;
  }

  ensureRemoteActivity(dateStr) {
    const targetDate = dateStr || this.getTodayDateString();
    if (!this.remote.activityByDate[targetDate]) {
      this.remote.activityByDate[targetDate] = {
        date: targetDate,
        isToday: targetDate === this.getTodayDateString(),
        isEmpty: false,
        calories: 0,
        steps: 0,
        water: 0,
        activeMins: 0,
        workouts: [],
        meals: [],
        timeline: []
      };
    }
    const act = this.remote.activityByDate[targetDate];
    if (!Array.isArray(act.timeline)) act.timeline = [];
    // Clear cached goalSummary so getGoalSummary() recomputes dynamically from updated totals
    delete act.goalSummary;
    return act;
  }

  prependRemoteTimeline(dateStr, entry) {
    const act = this.ensureRemoteActivity(dateStr);
    const newEntry = {
      id: entry.id || `local_tl_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`,
      type: entry.type || 'activity',
      title: entry.title || 'Logged Activity',
      description: entry.description || '',
      stat: entry.stat || '',
      icon: entry.icon || '⚡',
      time: entry.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      timestamp: Date.now()
    };
    act.timeline.unshift(newEntry);
    return newEntry;
  }

  updateRemoteStreakLocal(dateStr) {
    if (!this.remote.profile) {
      this.remote.profile = { name: '', streak: 0, lastExerciseDate: null, accent: 'emerald' };
    }
    const prevDate = this.remote.profile.lastExerciseDate;
    let streakUpdated = false;
    let streak = Number(this.remote.profile.streak || 0);

    if (!prevDate) {
      streak = 1;
      streakUpdated = true;
      this.remote.profile.lastExerciseDate = dateStr;
    } else if (prevDate !== dateStr) {
      const curr = new Date(dateStr + 'T00:00:00');
      const prev = new Date(prevDate + 'T00:00:00');
      const diffDays = Math.round((curr - prev) / (1000 * 60 * 60 * 24));
      if (diffDays === 1) {
        streak += 1;
        streakUpdated = true;
        this.remote.profile.lastExerciseDate = dateStr;
      } else if (diffDays > 1) {
        streak = 1;
        streakUpdated = true;
        this.remote.profile.lastExerciseDate = dateStr;
      }
    } else if (streak === 0) {
      streak = 1;
      streakUpdated = true;
    }

    this.remote.profile.streak = streak;
    this.updateStreakUI(streakUpdated);
    return { streak, streakUpdated, lastExerciseDate: this.remote.profile.lastExerciseDate };
  }

  async persistRemoteCache(keys = null) {
    const uid = this.getRemoteUserId();
    if (!uid || !window.PulseOfflineDB) return;
    try {
      const entries = [];
      const want = (k) => !keys || keys.includes(k);
      if (want('profile') && this.remote.profile) entries.push(['profile', this.remote.profile]);
      if (want('settings') && this.remote.settings) entries.push(['settings', this.remote.settings]);
      if (want('goals') && this.remote.goals) entries.push(['goals', this.remote.goals]);
      if (want('workouts')) entries.push(['workouts', this.remote.workouts || []]);
      if (want('customWorkouts')) entries.push(['customWorkouts', this.remote.customWorkouts || []]);
      if (want('customFoods')) entries.push(['customFoods', this.remote.customFoods || []]);

      if (want('activityByDate')) {
        for (const [dKey, act] of Object.entries(this.remote.activityByDate || {})) {
          entries.push([`activity:${dKey}`, act]);
        }
      }
      if (want('comparisons')) {
        for (const [pKey, cmp] of Object.entries(this.remote.comparisons || {})) {
          entries.push([`comparison:${pKey}`, cmp]);
        }
      }
      if (want('mealsByDate')) {
        for (const [dKey, meals] of Object.entries(this.remote.mealsByDate || {})) {
          entries.push([`meals:${dKey}`, meals]);
        }
      }

      if (entries.length > 0) {
        await window.PulseOfflineDB.setCacheBatch(uid, entries);
      }
    } catch (err) {
      console.warn('[PulseStore] Failed to persist offline cache:', err.message);
    }
  }

  async hydrateFromOfflineCache(userId) {
    if (!userId || !window.PulseOfflineDB) return false;
    try {
      const cache = await window.PulseOfflineDB.getAllCacheForUser(userId);
      if (!cache || Object.keys(cache).length === 0) return false;

      if (this.getRemoteUserId() !== String(userId)) return false;

      if (cache.profile) this.remote.profile = { ...this.remote.profile, ...cache.profile };
      if (cache.settings) this.remote.settings = { ...this.remote.settings, ...cache.settings };
      if (cache.goals) this.remote.goals = { ...this.remote.goals, ...cache.goals };
      if (Array.isArray(cache.workouts)) this.remote.workouts = cache.workouts;
      if (Array.isArray(cache.customWorkouts)) this.remote.customWorkouts = cache.customWorkouts;
      if (Array.isArray(cache.customFoods)) this.remote.customFoods = cache.customFoods;

      for (const [k, val] of Object.entries(cache)) {
        if (k.startsWith('activity:') && val) {
          this.remote.activityByDate[k.slice('activity:'.length)] = val;
        } else if (k.startsWith('comparison:') && val) {
          this.remote.comparisons[k.slice('comparison:'.length)] = val;
        } else if (k.startsWith('meals:') && Array.isArray(val)) {
          this.remote.mealsByDate[k.slice('meals:'.length)] = val;
        }
      }

      this.applyAccent();
      this.updateStreakUI(false);
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'offline-cache' } }));
      return true;
    } catch (err) {
      console.warn('[PulseStore] Failed to hydrate offline cache:', err.message);
      return false;
    }
  }

  replaceTempId(entityType, tempId, serverRecord) {
    if (!tempId || !serverRecord || serverRecord.id === undefined) return;
    const oldId = String(tempId);
    const newId = serverRecord.id;

    if (entityType === 'workout') {
      const idx = (this.remote.workouts || []).findIndex(w => String(w.id) === oldId);
      if (idx !== -1) this.remote.workouts[idx] = { ...this.remote.workouts[idx], ...serverRecord, id: newId };
      this.persistRemoteCache(['workouts']);
    } else if (entityType === 'customWorkout') {
      const idx = (this.remote.customWorkouts || []).findIndex(w => String(w.id) === oldId);
      if (idx !== -1) this.remote.customWorkouts[idx] = { ...this.remote.customWorkouts[idx], ...serverRecord, id: newId };
      this.persistRemoteCache(['customWorkouts']);
    } else if (entityType === 'meal') {
      for (const dateKey of Object.keys(this.remote.mealsByDate || {})) {
        const arr = this.remote.mealsByDate[dateKey];
        if (!Array.isArray(arr)) continue;
        const idx = arr.findIndex(m => String(m.id) === oldId);
        if (idx !== -1) {
          arr[idx] = { ...arr[idx], ...serverRecord, id: newId };
        }
      }
      this.persistRemoteCache(['mealsByDate']);
    }
  }

  async enqueueOfflineOp({ type, payload, tempId = null, targetTempId = null, operationId = null, lastError = null }) {
    const uid = this.getRemoteUserId();
    if (!uid) throw new Error('Cannot queue this change because the active account could not be identified.');
    if (!window.PulseOfflineDB) throw new Error('Offline storage is unavailable. This change could not be queued safely.');
    const op = await window.PulseOfflineDB.enqueueOperation({
      operationId: operationId || window.PulseOfflineDB.generateUUID(),
      userId: uid,
      type,
      payload,
      tempId,
      targetTempId,
      lastError
    });
    if (window.PulseSync) {
      await window.PulseSync.refreshStatusUI();
    }
    return op;
  }

  setupAuthSync() {
    // PulseAuth notifies subscribers from updateAuthUI(). Listening to both
    // this callback and pulse:auth-changed duplicated cache hydration and API syncs.
    if (window.PulseAuth && typeof window.PulseAuth.onAuthStateChanged === 'function') {
      window.PulseAuth.onAuthStateChanged((user) => {
        this.handleAuthChange(user);
      });
    }
  }

  async handleAuthChange(user) {
    if (user && user.id) {
      const uid = String(user.id);
      const userChanged = !this.remote.user || String(this.remote.user.id) !== uid;
      this.remote.active = true;
      this.remote.offline = Boolean(user.offline);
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

      // Hydrate account-isolated cached data immediately so offline refreshes work seamlessly
      await this.hydrateFromOfflineCache(uid);

      if (this.remote.offline) {
        if (window.PulseSync) await window.PulseSync.refreshStatusUI('offline');
        return;
      }

      // If this account has pending offline operations, do not overwrite local cache before sync finishes
      if (await this.hasQueuedOps(uid)) {
        if (window.PulseSync) {
          window.PulseSync.syncNow({ manual: false });
        }
        return;
      }

      await this.syncFromBackend();
    } else if (this.remote.active) {
      this.remote = {
        active: false,
        offline: false,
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
      this.applyAccent();
      this.updateStreakUI(false);
      if (window.PulseSync) window.PulseSync.refreshStatusUI();
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'logout' } }));
    }

    // Guest mode starts with a clean local dataset exactly once. Keep later
    // guest activity persistent, and never touch account-isolated server data.
    if (!user) this.resetGuestDataOnce();
  }

  resetGuestDataOnce() {
    try {
      if (localStorage.getItem(GUEST_DATA_RESET_KEY) === 'true') return false;
      const freshGuestData = JSON.parse(JSON.stringify(DEFAULT_DATA));
      this.save(freshGuestData);
      localStorage.setItem(GUEST_DATA_RESET_KEY, 'true');
      window.dispatchEvent(new CustomEvent('pulse:data-updated', {
        detail: { source: 'guest-data-initialized' }
      }));
      return true;
    } catch (err) {
      console.warn('[PulseStore] Could not initialize clean guest data:', err);
      return false;
    }
  }

  async syncFromBackend(dateStr) {
    if (!window.PulseAPI || !this.remote.active || this.remote.offline) return;
    const uid = this.getRemoteUserId();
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

      // Bail out cleanly if user logged out or switched accounts mid-fetch
      if (this.getRemoteUserId() !== uid) return;

      const gotAny = Boolean(activityData || cmp7 || Array.isArray(workouts) || Array.isArray(customWorkouts) || mealsRes || Array.isArray(customFoods));
      if (!gotAny) {
        if (window.PulseSync) await window.PulseSync.markOffline();
        return;
      }

      // Guard: if pending ops accumulated during fetch, do not overwrite local optimistic cache yet
      if (await this.hasQueuedOps(uid)) {
        return;
      }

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

      await this.persistRemoteCache();
      if (window.PulseOfflineDB) await window.PulseOfflineDB.touchLastSynced(uid);
      if (window.PulseSync) await window.PulseSync.markReachable();

      this.applyAccent();
      this.updateStreakUI(false);
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { date: targetDate, source: 'backend' } }));
    } catch (e) {
      console.warn('[PulseStore] Backend sync failed:', e.message);
      if (window.PulseSync) await window.PulseSync.markOffline();
    }
  }

  async fetchActivityForDate(dateStr) {
    if (!this.remote.active || this.remote.offline || !window.PulseAPI) return this.getActivityForDate(dateStr);
    const uid = this.getRemoteUserId();
    const data = await window.PulseAPI.getActivity(dateStr);
    if (data && this.getRemoteUserId() === uid) {
      this.remote.activityByDate[dateStr] = data;
      if (data.profile) this.remote.profile = { ...this.remote.profile, ...data.profile };
      if (data.goals) this.remote.goals = { ...this.remote.goals, ...data.goals };
      await this.persistRemoteCache(['activityByDate', 'profile', 'goals']);
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { date: dateStr, source: 'backend' } }));
      return data;
    }
    return this.getActivityForDate(dateStr);
  }

  async fetchComparison(period = '7d') {
    if (!this.remote.active || this.remote.offline || !window.PulseAPI) return this.getComparison(period);
    const uid = this.getRemoteUserId();
    const data = await window.PulseAPI.getComparison(period);
    if (data && this.getRemoteUserId() === uid) {
      this.remote.comparisons[period] = data;
      await this.persistRemoteCache(['comparisons']);
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { period, source: 'comparison' } }));
      return data;
    }
    return this.getComparison(period);
  }

  load() {
  try {
    // Preserve existing local data. Never clear STORAGE_KEY automatically;
    // older versions may contain real user-entered profile and activity records.

    const stored = localStorage.getItem(STORAGE_KEY);

    if (stored) {
      const parsed = JSON.parse(stored);

      if (!parsed.timeline || !Array.isArray(parsed.timeline)) {
        parsed.timeline = [];
      }

      if (!parsed.dailyHistory || typeof parsed.dailyHistory !== 'object') {
        parsed.dailyHistory = {};
      }

      if (!parsed.customWorkouts || !Array.isArray(parsed.customWorkouts)) {
        parsed.customWorkouts = [];
      }

      this.save(parsed);
      return parsed;
    }
  } catch (e) {
    console.warn('Could not read from localStorage, using default data', e);
  }

  const fresh = JSON.parse(JSON.stringify(DEFAULT_DATA));
  this.save(fresh);
  return fresh;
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
    this.data.profile = { name: '', streak: 0, lastExerciseDate: null, accent: 'emerald' };
  }

  if (typeof this.data.profile.streak !== 'number') {
    this.data.profile.streak = 0;
  }

  if (!this.data.profile.lastExerciseDate) {
    this.data.profile.lastExerciseDate = null;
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
  this.data.profile = {
    name: '',
    streak: 0,
    lastExerciseDate: null,
    accent: 'emerald'
  };
}

    const lastDate = this.data.profile.lastExerciseDate;

    if (!lastDate) {
      this.data.profile.streak = (this.data.profile.streak || 0) + 1;
      this.data.profile.lastExerciseDate = todayStr;
      updated = true;
    } else if (lastDate !== todayStr) {
      const last = new Date(lastDate + 'T00:00:00');
      const curr = new Date(todayStr + 'T00:00:00');
      const diffTime = curr - last;
      const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays <= 1) {
        // Consecutive day (yesterday -> today): advance streak!
        this.data.profile.streak = (this.data.profile.streak || 0) + 1;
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
    if (this.remote.active) {
      const targetDate = dateStr || this.getTodayDateString();
      const uid = this.getRemoteUserId();
      const operationId = window.PulseOfflineDB ? window.PulseOfflineDB.generateUUID() : null;

      if (this.canSendDirectToServer() && !(await this.hasQueuedOps(uid))) {
        try {
          await window.PulseAPI.addWater(amountMl, targetDate, operationId);
          const updated = await this.fetchActivityForDate(targetDate);
          return updated ? updated.water : 0;
        } catch (err) {
          if (err && Number(err.status) === 401) {
            await this.enqueueOfflineOp({ type: 'water.add', operationId, payload: { amount: amountMl, date: targetDate }, lastError: 'Session expired.' });
            throw err;
          }
          if (!this.isTransientNetworkError(err)) throw err;
          if (window.PulseSync) await window.PulseSync.markOffline();
        }
      }

      // Save the operation durably before applying the optimistic state change.
      await this.enqueueOfflineOp({
        type: 'water.add',
        operationId,
        payload: { amount: amountMl, date: targetDate }
      });
      const act = this.ensureRemoteActivity(targetDate);
      act.water = Math.max(0, Number(act.water || 0) + Number(amountMl));
      act.isEmpty = false;
      this.prependRemoteTimeline(targetDate, {
        type: 'water',
        title: 'Water Intake Logged',
        description: `Hydration boost of +${amountMl} ml (saved locally)`,
        stat: `+${amountMl} ml`,
        icon: '💧'
      });
      await this.persistRemoteCache(['activityByDate']);
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { date: targetDate, source: 'offline-water' } }));
      return act.water;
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
    if (this.remote.active) {
      const targetDate = dateStr || this.getTodayDateString();
      const uid = this.getRemoteUserId();
      const operationId = window.PulseOfflineDB ? window.PulseOfflineDB.generateUUID() : null;

      if (this.canSendDirectToServer() && !(await this.hasQueuedOps(uid))) {
        try {
          await window.PulseAPI.addSteps(steps, targetDate, operationId);
          const updated = await this.fetchActivityForDate(targetDate);
          return updated;
        } catch (err) {
          if (err && Number(err.status) === 401) {
            await this.enqueueOfflineOp({ type: 'steps.add', operationId, payload: { steps, date: targetDate }, lastError: 'Session expired.' });
            throw err;
          }
          if (!this.isTransientNetworkError(err)) throw err;
          if (window.PulseSync) await window.PulseSync.markOffline();
        }
      }

      const burned = Math.round(steps * 0.04);
      // Save the operation durably before applying the optimistic state change.
      await this.enqueueOfflineOp({
        type: 'steps.add',
        operationId,
        payload: { steps, date: targetDate }
      });
      const act = this.ensureRemoteActivity(targetDate);
      act.steps = Number(act.steps || 0) + Number(steps);
      act.calories = Number(act.calories || 0) + burned;
      act.isEmpty = false;
      this.prependRemoteTimeline(targetDate, {
        type: 'steps',
        title: 'Steps Logged',
        description: `Active walking session (+${burned} kcal burned, saved locally)`,
        stat: `+${Number(steps).toLocaleString()} steps`,
        icon: '👟'
      });
      await this.persistRemoteCache(['activityByDate']);
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { date: targetDate, source: 'offline-steps' } }));
      return act;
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
    if (this.remote.active) {
      const targetDate = dateStr || this.getTodayDateString();
      const uid = this.getRemoteUserId();
      const operationId = window.PulseOfflineDB ? window.PulseOfflineDB.generateUUID() : null;
      const payload = {
        name: workout.name || 'Custom Session',
        category: workout.category || 'Fitness',
        duration: parseInt(workout.duration, 10) || 20,
        calories: parseInt(workout.calories, 10) || 180,
        icon: workout.icon || '🔥',
        notes: workout.notes || undefined,
        exercises: workout.exercises || undefined,
        date: targetDate
      };

      if (this.canSendDirectToServer() && !(await this.hasQueuedOps(uid))) {
        try {
          const res = await window.PulseAPI.addWorkout(payload, operationId);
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
            await this.persistRemoteCache(['workouts', 'profile']);
            window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'workout-add' } }));
            return {
              ...res.data,
              streakUpdated: res.streakUpdated,
              streak: res.streak
            };
          }
          return null;
        } catch (err) {
          if (err && Number(err.status) === 401) {
            const tempId = window.PulseOfflineDB ? window.PulseOfflineDB.createTempId() : `local_${Date.now()}`;
            await this.enqueueOfflineOp({ type: 'workout.add', operationId, tempId, payload, lastError: 'Session expired.' });
            throw err;
          }
          if (!this.isTransientNetworkError(err)) throw err;
          if (window.PulseSync) await window.PulseSync.markOffline();
        }
      }

      const tempId = window.PulseOfflineDB ? window.PulseOfflineDB.createTempId() : `local_${Date.now()}`;
      const newEntry = {
        id: tempId,
        ...payload,
        time: workout.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        pendingSync: true
      };
      // Save the operation durably before applying the optimistic state change.
      await this.enqueueOfflineOp({
        type: 'workout.add',
        operationId,
        tempId,
        payload
      });
      if (!Array.isArray(this.remote.workouts)) this.remote.workouts = [];
      this.remote.workouts.unshift(newEntry);

      const act = this.ensureRemoteActivity(targetDate);
      act.calories = Number(act.calories || 0) + newEntry.calories;
      act.activeMins = Number(act.activeMins || 0) + newEntry.duration;
      act.isEmpty = false;
      this.prependRemoteTimeline(targetDate, {
        type: 'workout',
        title: newEntry.name,
        description: `${newEntry.duration} mins • ${newEntry.category} (saved locally)`,
        stat: `+${newEntry.calories} kcal`,
        icon: newEntry.icon
      });
      const streakRes = this.updateRemoteStreakLocal(targetDate);
      await this.persistRemoteCache(['workouts', 'activityByDate', 'profile']);
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'offline-workout-add' } }));
      return {
        ...newEntry,
        streakUpdated: streakRes.streakUpdated,
        streak: streakRes.streak
      };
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
    if (!this.remote.active || this.remote.offline || !window.PulseAPI) {
      return this.getMealsForDate(targetDate);
    }
    const uid = this.getRemoteUserId();
    const res = await window.PulseAPI.getMeals(targetDate);
    if (res && Array.isArray(res.data) && this.getRemoteUserId() === uid) {
      this.remote.mealsByDate[targetDate] = res.data;
      if (res.goals) this.remote.goals = { ...this.remote.goals, ...res.goals };
      await this.persistRemoteCache(['mealsByDate', 'goals']);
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
    if (this.remote.active) {
      const targetDate = meal.date || this.getTodayDateString();
      const uid = this.getRemoteUserId();
      const operationId = window.PulseOfflineDB ? window.PulseOfflineDB.generateUUID() : null;
      const payload = {
        name: meal.name,
        type: meal.type,
        date: targetDate,
        servingQty: meal.servingQty || 1,
        servingUnit: meal.servingUnit || 'serving',
        calories: Number(meal.calories) || 0,
        protein: Number(meal.protein) || 0,
        carbs: Number(meal.carbs) || 0,
        fat: Number(meal.fat) || 0
      };

      if (this.canSendDirectToServer() && !(await this.hasQueuedOps(uid))) {
        try {
          const res = await window.PulseAPI.addMeal(payload, operationId);
          await Promise.all([
            this.fetchMealsForDate(targetDate),
            this.fetchActivityForDate(targetDate)
          ]);
          return res && res.data ? res.data : null;
        } catch (err) {
          if (err && Number(err.status) === 401) {
            const tempId = window.PulseOfflineDB ? window.PulseOfflineDB.createTempId() : `local_${Date.now()}`;
            await this.enqueueOfflineOp({ type: 'meal.add', operationId, tempId, payload, lastError: 'Session expired.' });
            throw err;
          }
          if (!this.isTransientNetworkError(err)) throw err;
          if (window.PulseSync) await window.PulseSync.markOffline();
        }
      }

      const tempId = window.PulseOfflineDB ? window.PulseOfflineDB.createTempId() : `local_${Date.now()}`;
      const newEntry = {
        id: tempId,
        ...payload,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        pendingSync: true
      };
      // Save the operation durably before applying the optimistic state change.
      await this.enqueueOfflineOp({
        type: 'meal.add',
        operationId,
        tempId,
        payload
      });
      if (!Array.isArray(this.remote.mealsByDate[targetDate])) this.remote.mealsByDate[targetDate] = [];
      this.remote.mealsByDate[targetDate].unshift(newEntry);
      this.prependRemoteTimeline(targetDate, {
        type: 'meal',
        title: `${newEntry.type}: ${newEntry.name}`,
        description: `${Math.round(newEntry.protein)}g Protein • ${Math.round(newEntry.carbs)}g Carbs (saved locally)`,
        stat: `+${Math.round(newEntry.calories)} kcal`,
        icon: '🥣'
      });
      await this.persistRemoteCache(['mealsByDate', 'activityByDate']);
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { date: targetDate, source: 'offline-meal-add' } }));
      return newEntry;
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
    if (this.remote.active) {
      const targetDate = meal.date || this.getTodayDateString();
      const uid = this.getRemoteUserId();
      const operationId = window.PulseOfflineDB ? window.PulseOfflineDB.generateUUID() : null;
      const isTemp = window.PulseOfflineDB && window.PulseOfflineDB.isTempId(String(id));
      const payload = {
        name: meal.name,
        type: meal.type,
        date: targetDate,
        servingQty: meal.servingQty || 1,
        servingUnit: meal.servingUnit || 'serving',
        calories: Number(meal.calories) || 0,
        protein: Number(meal.protein) || 0,
        carbs: Number(meal.carbs) || 0,
        fat: Number(meal.fat) || 0
      };

      if (!isTemp && this.canSendDirectToServer() && !(await this.hasQueuedOps(uid))) {
        try {
          const res = await window.PulseAPI.updateMeal(id, payload, operationId);
          await Promise.all([
            this.fetchMealsForDate(targetDate),
            this.fetchActivityForDate(targetDate)
          ]);
          return res && res.data ? res.data : null;
        } catch (err) {
          if (err && Number(err.status) === 401) {
            await this.enqueueOfflineOp({ type: 'meal.edit', operationId, payload: { id: String(id), ...payload }, lastError: 'Session expired.' });
            throw err;
          }
          if (!this.isTransientNetworkError(err)) throw err;
          if (window.PulseSync) await window.PulseSync.markOffline();
        }
      }

      await this.enqueueOfflineOp({
        type: 'meal.edit',
        operationId,
        targetTempId: isTemp ? String(id) : null,
        payload: { id: String(id), ...payload }
      });
      if (!Array.isArray(this.remote.mealsByDate[targetDate])) this.remote.mealsByDate[targetDate] = [];
      let updatedEntry = null;
      for (const dk of Object.keys(this.remote.mealsByDate)) {
        const list = this.remote.mealsByDate[dk];
        const idx = Array.isArray(list) ? list.findIndex(m => String(m.id) === String(id)) : -1;
        if (idx !== -1) {
          updatedEntry = { ...list[idx], ...payload, id: list[idx].id, pendingSync: true };
          if (dk === targetDate) {
            list[idx] = updatedEntry;
          } else {
            list.splice(idx, 1);
            this.remote.mealsByDate[targetDate].unshift(updatedEntry);
          }
          break;
        }
      }
      if (!updatedEntry) {
        updatedEntry = { id: String(id), ...payload, pendingSync: true };
        this.remote.mealsByDate[targetDate].unshift(updatedEntry);
      }

      await this.persistRemoteCache(['mealsByDate']);
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { date: targetDate, source: 'offline-meal-edit' } }));
      return updatedEntry;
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
    if (this.remote.active) {
      const targetDate = dateStr || this.getTodayDateString();
      const uid = this.getRemoteUserId();
      const operationId = window.PulseOfflineDB ? window.PulseOfflineDB.generateUUID() : null;
      const isTemp = window.PulseOfflineDB && window.PulseOfflineDB.isTempId(String(id));

      if (!isTemp && this.canSendDirectToServer() && !(await this.hasQueuedOps(uid))) {
        try {
          await window.PulseAPI.deleteMeal(id, operationId);
          await Promise.all([
            this.fetchMealsForDate(targetDate),
            this.fetchActivityForDate(targetDate)
          ]);
          return true;
        } catch (err) {
          if (err && Number(err.status) === 401) {
            await this.enqueueOfflineOp({ type: 'meal.delete', operationId, payload: { id: String(id), date: targetDate }, lastError: 'Session expired.' });
            throw err;
          }
          if (!this.isTransientNetworkError(err)) throw err;
          if (window.PulseSync) await window.PulseSync.markOffline();
        }
      }

      await this.enqueueOfflineOp({
        type: 'meal.delete',
        operationId,
        targetTempId: isTemp ? String(id) : null,
        payload: { id: String(id), date: targetDate }
      });
      if (Array.isArray(this.remote.mealsByDate[targetDate])) {
        this.remote.mealsByDate[targetDate] = this.remote.mealsByDate[targetDate].filter(m => String(m.id) !== String(id));
      }
      await this.persistRemoteCache(['mealsByDate']);
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { date: targetDate, source: 'offline-meal-delete' } }));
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
    if (!this.remote.active) return null;
    const uid = this.getRemoteUserId();
    const operationId = window.PulseOfflineDB ? window.PulseOfflineDB.generateUUID() : null;

    if (this.canSendDirectToServer() && !(await this.hasQueuedOps(uid))) {
      try {
        const res = await window.PulseAPI.saveCustomFood(food, operationId);
        const updated = await window.PulseAPI.getCustomFoods();
        if (Array.isArray(updated)) this.remote.customFoods = updated;
        await this.persistRemoteCache(['customFoods']);
        return res && res.data ? res.data : null;
      } catch (err) {
        if (err && Number(err.status) === 401) {
          await this.enqueueOfflineOp({ type: 'customFood.save', operationId, payload: food, lastError: 'Session expired.' });
          throw err;
        }
        if (!this.isTransientNetworkError(err)) throw err;
        if (window.PulseSync) await window.PulseSync.markOffline();
      }
    }

    if (!Array.isArray(this.remote.customFoods)) this.remote.customFoods = [];
    const existingIdx = this.remote.customFoods.findIndex(f => String(f.name).toLowerCase() === String(food.name).toLowerCase());
    const localFood = {
      id: existingIdx >= 0 ? this.remote.customFoods[existingIdx].id : (window.PulseOfflineDB ? window.PulseOfflineDB.createTempId() : `local_${Date.now()}`),
      ...food,
      pendingSync: true
    };
    await this.enqueueOfflineOp({
      type: 'customFood.save',
      operationId,
      payload: food
    });
    if (existingIdx >= 0) this.remote.customFoods[existingIdx] = localFood;
    else this.remote.customFoods.unshift(localFood);
    await this.persistRemoteCache(['customFoods']);
    return localFood;
  }

  // Update Goals
  async updateGoals(goals) {
    if (this.remote.active) {
      const uid = this.getRemoteUserId();
      const operationId = window.PulseOfflineDB ? window.PulseOfflineDB.generateUUID() : null;

      if (this.canSendDirectToServer() && !(await this.hasQueuedOps(uid))) {
        try {
          const res = await window.PulseAPI.updateGoals(goals, operationId);
          if (res && res.goals) {
            this.remote.goals = { ...this.remote.goals, ...res.goals };
            await this.persistRemoteCache(['goals']);
            window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'goals' } }));
          }
          return res;
        } catch (err) {
          if (err && Number(err.status) === 401) {
            await this.enqueueOfflineOp({ type: 'goals.update', operationId, payload: goals, lastError: 'Session expired.' });
            throw err;
          }
          if (!this.isTransientNetworkError(err)) throw err;
          if (window.PulseSync) await window.PulseSync.markOffline();
        }
      }

      await this.enqueueOfflineOp({ type: 'goals.update', operationId, payload: goals });
      this.remote.goals = { ...(this.remote.goals || {}), ...goals };
      await this.persistRemoteCache(['goals']);
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'offline-goals' } }));
      return { success: true, goals: this.remote.goals, queued: true };
    }
    this.data.goals = { ...this.data.goals, ...goals };
    this.save();
    return this.data.goals;
  }

  // Update Profile & Accent
  async updateProfile(profile) {
    if (this.remote.active) {
      let result = null;
      if (profile.accent !== undefined) {
        result = await this.updatePreferences({ accentTheme: profile.accent });
      }
      if (profile.name !== undefined || profile.displayName !== undefined || profile.age !== undefined || profile.heightCm !== undefined || profile.gender !== undefined) {
        const payload = {
          displayName: profile.displayName ?? profile.name,
          age: profile.age,
          heightCm: profile.heightCm,
          gender: profile.gender
        };
        const uid = this.getRemoteUserId();
        const operationId = window.PulseOfflineDB ? window.PulseOfflineDB.generateUUID() : null;

        if (this.canSendDirectToServer() && !(await this.hasQueuedOps(uid))) {
          try {
            const profRes = await window.PulseAPI.updateProfile(payload, operationId);
            if (profRes && profRes.profile) {
              this.remote.profile = { ...this.remote.profile, ...profRes.profile };
              await this.persistRemoteCache(['profile']);
            }
            result = profRes;
          } catch (err) {
            if (err && Number(err.status) === 401) {
              await this.enqueueOfflineOp({ type: 'profile.update', operationId, payload, lastError: 'Session expired.' });
              throw err;
            }
            if (!this.isTransientNetworkError(err)) throw err;
            if (window.PulseSync) await window.PulseSync.markOffline();
            await this.enqueueOfflineOp({ type: 'profile.update', operationId, payload });
            this.remote.profile = { ...(this.remote.profile || {}), name: payload.displayName ?? this.remote.profile?.name, age: payload.age, heightCm: payload.heightCm, gender: payload.gender };
            await this.persistRemoteCache(['profile']);
            result = { success: true, profile: this.remote.profile, queued: true };
          }
        } else {
          await this.enqueueOfflineOp({ type: 'profile.update', operationId, payload });
          this.remote.profile = { ...(this.remote.profile || {}), name: payload.displayName ?? this.remote.profile?.name, age: payload.age, heightCm: payload.heightCm, gender: payload.gender };
          await this.persistRemoteCache(['profile']);
          result = { success: true, profile: this.remote.profile, queued: true };
        }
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
    if (this.remote.active) {
      const uid = this.getRemoteUserId();
      const operationId = window.PulseOfflineDB ? window.PulseOfflineDB.generateUUID() : null;

      if (this.canSendDirectToServer() && !(await this.hasQueuedOps(uid))) {
        try {
          const res = await window.PulseAPI.updatePreferences(prefs, operationId);
          if (res && res.settings) {
            this.remote.settings = { ...this.remote.settings, ...res.settings };
            this.remote.profile = { ...(this.remote.profile || {}), accent: res.settings.accentTheme };
            await this.persistRemoteCache(['settings', 'profile']);
          }
          this.applyAccent();
          window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'preferences' } }));
          return res;
        } catch (err) {
          if (err && Number(err.status) === 401) {
            await this.enqueueOfflineOp({ type: 'preferences.update', operationId, payload: prefs, lastError: 'Session expired.' });
            throw err;
          }
          if (!this.isTransientNetworkError(err)) throw err;
          if (window.PulseSync) await window.PulseSync.markOffline();
        }
      }

      await this.enqueueOfflineOp({ type: 'preferences.update', operationId, payload: prefs });
      this.remote.settings = { ...(this.remote.settings || {}), ...prefs };
      if (prefs.accentTheme) {
        this.remote.profile = { ...(this.remote.profile || {}), accent: prefs.accentTheme };
      }
      await this.persistRemoteCache(['settings', 'profile']);
      this.applyAccent();
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'offline-preferences' } }));
      return { success: true, settings: this.remote.settings, queued: true };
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
    if (this.remote.active) {
      const uid = this.getRemoteUserId();
      const operationId = window.PulseOfflineDB ? window.PulseOfflineDB.generateUUID() : null;
      const isTemp = window.PulseOfflineDB && window.PulseOfflineDB.isTempId(String(id));

      if (!isTemp && this.canSendDirectToServer() && !(await this.hasQueuedOps(uid))) {
        try {
          await window.PulseAPI.deleteWorkout(id, operationId);
          const updatedList = await window.PulseAPI.getWorkouts({ limit: 100 });
          if (Array.isArray(updatedList)) this.remote.workouts = updatedList;
          await this.fetchActivityForDate(this.getTodayDateString());
          await this.persistRemoteCache(['workouts']);
          window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'workout-delete' } }));
          return true;
        } catch (err) {
          if (err && Number(err.status) === 401) {
            await this.enqueueOfflineOp({ type: 'workout.delete', operationId, payload: { id: String(id) }, lastError: 'Session expired.' });
            throw err;
          }
          if (!this.isTransientNetworkError(err)) throw err;
          if (window.PulseSync) await window.PulseSync.markOffline();
        }
      }

      await this.enqueueOfflineOp({
        type: 'workout.delete',
        operationId,
        targetTempId: isTemp ? String(id) : null,
        payload: { id: String(id) }
      });
      const removed = (this.remote.workouts || []).find(w => String(w.id) === String(id));
      this.remote.workouts = (this.remote.workouts || []).filter(w => String(w.id) !== String(id));
      if (removed) {
        const dKey = removed.date || this.getTodayDateString();
        const act = this.remote.activityByDate[dKey];
        if (act) {
          act.calories = Math.max(0, Number(act.calories || 0) - Number(removed.calories || 0));
          act.activeMins = Math.max(0, Number(act.activeMins || 0) - Number(removed.duration || 0));
          delete act.goalSummary;
        }
      }
      await this.persistRemoteCache(['workouts', 'activityByDate']);
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'offline-workout-delete' } }));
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
    if (this.remote.active) {
      const uid = this.getRemoteUserId();
      const operationId = window.PulseOfflineDB ? window.PulseOfflineDB.generateUUID() : null;
      const isEdit = Boolean(workout.id);
      const isTemp = isEdit && window.PulseOfflineDB && window.PulseOfflineDB.isTempId(String(workout.id));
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

      if (!isTemp && this.canSendDirectToServer() && !(await this.hasQueuedOps(uid))) {
        try {
          const res = isEdit
            ? await window.PulseAPI.updateCustomWorkout(workout.id, payload, operationId)
            : await window.PulseAPI.createCustomWorkout(payload, operationId);
          const updated = await window.PulseAPI.getCustomWorkouts();
          if (Array.isArray(updated)) this.remote.customWorkouts = updated;
          await this.persistRemoteCache(['customWorkouts']);
          window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'custom-workout-save' } }));
          return res && res.data ? res.data : null;
        } catch (err) {
          if (err && Number(err.status) === 401) {
            await this.enqueueOfflineOp({
              type: isEdit ? 'customWorkout.update' : 'customWorkout.create',
              operationId,
              tempId: isEdit ? null : (window.PulseOfflineDB ? window.PulseOfflineDB.createTempId() : `local_${Date.now()}`),
              payload: isEdit ? { id: String(workout.id), ...payload } : payload,
              lastError: 'Session expired.'
            });
            throw err;
          }
          if (!this.isTransientNetworkError(err)) throw err;
          if (window.PulseSync) await window.PulseSync.markOffline();
        }
      }

      if (!Array.isArray(this.remote.customWorkouts)) this.remote.customWorkouts = [];
      if (isEdit) {
        const localObj = { id: workout.id, ...payload, pendingSync: true };
        await this.enqueueOfflineOp({
          type: 'customWorkout.update',
          operationId,
          targetTempId: isTemp ? String(workout.id) : null,
          payload: { id: String(workout.id), ...payload }
        });
        const idx = this.remote.customWorkouts.findIndex(w => String(w.id) === String(workout.id));
        if (idx !== -1) this.remote.customWorkouts[idx] = localObj;
        else this.remote.customWorkouts.unshift(localObj);
        await this.persistRemoteCache(['customWorkouts']);
        window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'offline-custom-workout-save' } }));
        return localObj;
      }

      const tempId = window.PulseOfflineDB ? window.PulseOfflineDB.createTempId() : `local_${Date.now()}`;
      const localObj = { id: tempId, ...payload, pendingSync: true };
      await this.enqueueOfflineOp({
        type: 'customWorkout.create',
        operationId,
        tempId,
        payload
      });
      this.remote.customWorkouts.unshift(localObj);
      await this.persistRemoteCache(['customWorkouts']);
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'offline-custom-workout-save' } }));
      return localObj;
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
    if (this.remote.active) {
      const uid = this.getRemoteUserId();
      const operationId = window.PulseOfflineDB ? window.PulseOfflineDB.generateUUID() : null;
      const isTemp = window.PulseOfflineDB && window.PulseOfflineDB.isTempId(String(id));

      if (!isTemp && this.canSendDirectToServer() && !(await this.hasQueuedOps(uid))) {
        try {
          await window.PulseAPI.deleteCustomWorkout(id, operationId);
          const updated = await window.PulseAPI.getCustomWorkouts();
          if (Array.isArray(updated)) this.remote.customWorkouts = updated;
          await this.persistRemoteCache(['customWorkouts']);
          window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'custom-workout-delete' } }));
          return true;
        } catch (err) {
          if (err && Number(err.status) === 401) {
            await this.enqueueOfflineOp({ type: 'customWorkout.delete', operationId, payload: { id: String(id) }, lastError: 'Session expired.' });
            throw err;
          }
          if (!this.isTransientNetworkError(err)) throw err;
          if (window.PulseSync) await window.PulseSync.markOffline();
        }
      }

      await this.enqueueOfflineOp({
        type: 'customWorkout.delete',
        operationId,
        targetTempId: isTemp ? String(id) : null,
        payload: { id: String(id) }
      });
      this.remote.customWorkouts = (this.remote.customWorkouts || []).filter(w => String(w.id) !== String(id));
      await this.persistRemoteCache(['customWorkouts']);
      window.dispatchEvent(new CustomEvent('pulse:data-updated', { detail: { source: 'offline-custom-workout-delete' } }));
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

