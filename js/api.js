/**
 * Pulse Fitness Hub - Backend API Client
 * Seamlessly connects frontend stores with the Node.js / Firebase API
 */
(function() {
  'use strict';

  // Base API URL (relative if served by Express, or absolute if frontend is hosted on another port)
  const API_BASE = window.location.port === '5000' ? '' : (window.location.origin.includes('5500') ? 'http://127.0.0.1:5000' : '');

  async function request(endpoint, options = {}) {
    try {
      const url = `${API_BASE}/api${endpoint}`;
      const token = window.PulseAuth ? await window.PulseAuth.getIdToken() : null;
      const headers = {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      const res = await fetch(url, {
        headers,
        ...options
      });
      if (!res.ok) {
        throw new Error(`API HTTP Error ${res.status}`);
      }
      return await res.json();
    } catch (err) {
      console.warn(`[PulseAPI] Request to ${endpoint} failed (using offline cache):`, err.message);
      return null;
    }
  }

  const PulseAPI = {
    // Health & DB status
    async checkHealth() {
      return await request('/health');
    },

    // Activity
    async getTodayActivity() {
      const res = await request('/activity/today');
      return res && res.success ? res.data : null;
    },

    async addWater(amount) {
      const res = await request('/activity/water', {
        method: 'POST',
        body: JSON.stringify({ amount })
      });
      return res && res.success ? res.water : null;
    },

    async addSteps(steps) {
      const res = await request('/activity/steps', {
        method: 'POST',
        body: JSON.stringify({ steps })
      });
      return res && res.success ? res.today : null;
    },

    async getWeeklyHistory() {
      const res = await request('/activity/weekly');
      return res && res.success ? res.data : null;
    },

    // Workouts
    async getWorkouts() {
      const res = await request('/workouts');
      return res && res.success ? res.data : null;
    },

    async addWorkout(workout) {
      const res = await request('/workouts', {
        method: 'POST',
        body: JSON.stringify(workout)
      });
      return res && res.success ? res.data : null;
    },

    async deleteWorkout(id) {
      const res = await request(`/workouts/${id}`, {
        method: 'DELETE'
      });
      return res && res.success;
    },

    // Meals
    async getMeals() {
      const res = await request('/meals');
      return res && res.success ? res.data : null;
    },

    async addMeal(meal) {
      const res = await request('/meals', {
        method: 'POST',
        body: JSON.stringify(meal)
      });
      return res && res.success ? res.data : null;
    },

    async deleteMeal(id) {
      const res = await request(`/meals/${id}`, {
        method: 'DELETE'
      });
      return res && res.success;
    },

    // Profile & Goals
    async getProfile() {
      const res = await request('/profile');
      return res && res.success ? res : null;
    },

    async updateProfile(profile) {
      const res = await request('/profile', {
        method: 'PUT',
        body: JSON.stringify(profile)
      });
      return res && res.success ? res.profile : null;
    },

    async updateGoals(goals) {
      const res = await request('/profile/goals', {
        method: 'PUT',
        body: JSON.stringify(goals)
      });
      return res && res.success ? res.goals : null;
    }
  };

  window.PulseAPI = PulseAPI;
})();
