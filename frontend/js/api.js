/**
 * Pulse Fitness Hub - Reusable Backend API Client
 * Uses Fetch API with same-origin Express session cookies (credentials: 'include').
 */
(function() {
  'use strict';

  const API_BASE = '/api';

  /**
   * Core fetch wrapper for JSON REST requests.
   * @param {string} endpoint - Path relative to /api (e.g. '/auth/me')
   * @param {object} options - Fetch options plus { silent?: boolean, throwOnError?: boolean }
   */
  async function request(endpoint, options = {}) {
    const { silent = false, throwOnError = false, headers: customHeaders, ...fetchOptions } = options;
    const url = `${API_BASE}${endpoint}`;

    const headers = {
      Accept: 'application/json',
      ...(fetchOptions.body ? { 'Content-Type': 'application/json' } : {}),
      ...(customHeaders || {})
    };

    try {
      const res = await fetch(url, {
        credentials: 'include',
        headers,
        ...fetchOptions
      });

      const contentType = res.headers.get('content-type') || '';
      const payload = contentType.includes('application/json') ? await res.json() : null;

      if (!res.ok) {
        const message = (payload && payload.error) || `Request failed (HTTP ${res.status})`;

        // Broadcast session expiration for protected routes
        if (res.status === 401 && !endpoint.startsWith('/auth/login') && !endpoint.startsWith('/auth/register') && !endpoint.startsWith('/auth/me')) {
          window.dispatchEvent(new CustomEvent('pulse:unauthorized', { detail: { endpoint } }));
        }

        const err = new Error(message);
        err.status = res.status;
        err.payload = payload;

        if (throwOnError) throw err;
        if (!silent) {
          console.warn(`[PulseAPI] ${endpoint} returned ${res.status}: ${message}`);
        }
        return null;
      }

      return payload;
    } catch (err) {
      if (throwOnError) throw err;
      if (!silent) {
        console.warn(`[PulseAPI] Request to ${endpoint} failed:`, err.message);
      }
      return null;
    }
  }

  const PulseAPI = {
    request,

    // Health & DB status
    async checkHealth() {
      return await request('/health', { silent: true });
    },

    // Authentication (Express + MySQL Sessions)
    auth: {
      async register({ displayName, email, password }) {
        return await request('/auth/register', {
          method: 'POST',
          body: JSON.stringify({ displayName, email, password }),
          throwOnError: true
        });
      },

      async login({ email, password }) {
        return await request('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
          throwOnError: true
        });
      },

      async logout() {
        return await request('/auth/logout', {
          method: 'POST',
          throwOnError: true
        });
      },

      async me() {
        return await request('/auth/me', {
          method: 'GET',
          silent: true
        });
      },

      async migrateLocal({ confirmed, localData, customFoods }) {
        return await request('/auth/migrate-local', {
          method: 'POST',
          body: JSON.stringify({ confirmed, localData, customFoods }),
          throwOnError: true
        });
      }
    },

    // Dashboard & Daily Activity (MySQL-backed, requires session)
    async getActivity(dateStr) {
      const query = dateStr ? `?date=${encodeURIComponent(dateStr)}` : '';
      const res = await request(`/activity${query}`, { silent: true });
      return res && res.success ? res.data : null;
    },

    async getTodayActivity() {
      const res = await request('/activity/today', { silent: true });
      return res && res.success ? res.data : null;
    },

    async getTimeline(dateStr) {
      const query = dateStr ? `?date=${encodeURIComponent(dateStr)}` : '';
      const res = await request(`/activity/timeline${query}`, { silent: true });
      return res && res.success ? res.data : null;
    },

    async getComparison(period = '7d') {
      const res = await request(`/activity/comparison?period=${encodeURIComponent(period)}`, { silent: true });
      return res && res.success ? res.data : null;
    },

    async getInsights(dateStr) {
      const query = dateStr ? `?date=${encodeURIComponent(dateStr)}` : '';
      const res = await request(`/activity/insights${query}`, { silent: true });
      return res && res.success ? res.data : null;
    },

    async addWater(amount, dateStr) {
      return await request('/activity/water', {
        method: 'POST',
        body: JSON.stringify({ amount, ...(dateStr ? { date: dateStr } : {}) }),
        throwOnError: true
      });
    },

    async addSteps(steps, dateStr) {
      return await request('/activity/steps', {
        method: 'POST',
        body: JSON.stringify({ steps, ...(dateStr ? { date: dateStr } : {}) }),
        throwOnError: true
      });
    },

    async addQuickWorkout(workout) {
      return await request('/activity/quick-workout', {
        method: 'POST',
        body: JSON.stringify(workout),
        throwOnError: true
      });
    },

    // Workouts & Custom Workout Templates (MySQL-backed, requires session)
    async getWorkouts(params = {}) {
      const qs = new URLSearchParams();
      if (params.date) qs.set('date', params.date);
      if (params.from) qs.set('from', params.from);
      if (params.to) qs.set('to', params.to);
      if (params.limit) qs.set('limit', String(params.limit));
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await request(`/workouts${query}`, { silent: true });
      return res && res.success ? res.data : null;
    },

    async addWorkout(workout) {
      return await request('/workouts', {
        method: 'POST',
        body: JSON.stringify(workout),
        throwOnError: true
      });
    },

    async deleteWorkout(id) {
      return await request(`/workouts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        throwOnError: true
      });
    },

    async getCustomWorkouts() {
      const res = await request('/workouts/custom', { silent: true });
      return res && res.success ? res.data : null;
    },

    async createCustomWorkout(workout) {
      return await request('/workouts/custom', {
        method: 'POST',
        body: JSON.stringify(workout),
        throwOnError: true
      });
    },

    async updateCustomWorkout(id, workout) {
      return await request(`/workouts/custom/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(workout),
        throwOnError: true
      });
    },

    async deleteCustomWorkout(id) {
      return await request(`/workouts/custom/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        throwOnError: true
      });
    },

    // Nutrition Entries & Custom Foods (MySQL-backed, requires session)
    async getMeals(dateStr) {
      const query = dateStr ? `?date=${encodeURIComponent(dateStr)}` : '';
      const res = await request(`/meals${query}`, { silent: true });
      return res && res.success ? res : null;
    },

    async getMealsHistory(days = 7) {
      const res = await request(`/meals/history?days=${encodeURIComponent(days)}`, { silent: true });
      return res && res.success ? res.data : null;
    },

    async addMeal(meal) {
      return await request('/meals', {
        method: 'POST',
        body: JSON.stringify(meal),
        throwOnError: true
      });
    },

    async updateMeal(id, meal) {
      return await request(`/meals/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(meal),
        throwOnError: true
      });
    },

    async deleteMeal(id) {
      return await request(`/meals/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        throwOnError: true
      });
    },

    async getCustomFoods() {
      const res = await request('/foods/custom', { silent: true });
      return res && res.success ? res.data : null;
    },

    async saveCustomFood(food) {
      return await request('/foods/custom', {
        method: 'POST',
        body: JSON.stringify(food),
        throwOnError: true
      });
    },

    async deleteCustomFood(id) {
      return await request(`/foods/custom/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        throwOnError: true
      });
    },

    // Analytics & Weight History (MySQL-backed, requires session)
    async getAnalyticsSummary(period = '7d') {
      const res = await request(`/analytics/summary?period=${encodeURIComponent(period)}`, { silent: true });
      return res && res.success ? res.data : null;
    },

    async getAnalyticsTrends(metric = 'calories', period = '7d') {
      const res = await request(`/analytics/trends?metric=${encodeURIComponent(metric)}&period=${encodeURIComponent(period)}`, { silent: true });
      return res && res.success ? res : null;
    },

    async getAnalyticsHeatmap(days = 28) {
      const res = await request(`/analytics/heatmap?days=${encodeURIComponent(days)}`, { silent: true });
      return res && res.success ? res : null;
    },

    async getWeightHistory() {
      const res = await request('/analytics/weight', { silent: true });
      return res && res.success ? res : null;
    },

    async logWeight(entry) {
      return await request('/analytics/weight', {
        method: 'POST',
        body: JSON.stringify(entry),
        throwOnError: true
      });
    },

    async deleteWeight(id) {
      return await request(`/analytics/weight/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        throwOnError: true
      });
    },

    // Settings, Profile, Goals & Export (MySQL-backed, requires session)
    async getSettings() {
      const res = await request('/settings', { silent: true });
      return res && res.success ? res : null;
    },

    async updateProfile(profile) {
      return await request('/settings/profile', {
        method: 'PUT',
        body: JSON.stringify(profile),
        throwOnError: true
      });
    },

    async updateGoals(goals) {
      return await request('/settings/goals', {
        method: 'PUT',
        body: JSON.stringify(goals),
        throwOnError: true
      });
    },

    async updatePreferences(prefs) {
      return await request('/settings/preferences', {
        method: 'PUT',
        body: JSON.stringify(prefs),
        throwOnError: true
      });
    },

    async exportUserData() {
      return await request('/settings/export', {
        method: 'GET',
        throwOnError: true
      });
    },

    // Legacy compatibility helper
    async getWeeklyHistory() {
      return null;
    }
  };

  window.PulseAPI = PulseAPI;
})();
