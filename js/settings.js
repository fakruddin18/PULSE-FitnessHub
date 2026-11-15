/**
 * Pulse Fitness Hub - Settings & Preferences Controller
 */

document.addEventListener('DOMContentLoaded', () => {
  loadCurrentSettings();
  setupGoalsForm();
  setupThemePicker();
  setupDataManagement();
  setupAccountSection();
});

function setupAccountSection() {
  if (!window.PulseAuth) return;

  window.PulseAuth.onAuthStateChanged((user) => {
    const badge = document.getElementById('accountStatusBadge');
    const container = document.getElementById('accountInfoContainer');
    if (!badge || !container) return;

    if (user) {
      badge.textContent = 'Cloud Connected';
      badge.style.background = 'rgba(16, 185, 129, 0.15)';
      badge.style.color = '#10b981';
      badge.style.borderColor = 'rgba(16, 185, 129, 0.4)';

      container.innerHTML = `
        <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px;background:rgba(255,255,255,0.03);padding:12px;border-radius:12px;border:1px solid rgba(255,255,255,0.06);">
          <div style="width:44px;height:44px;border-radius:50%;background:linear-gradient(135deg,#06b6d4,#3b82f6);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:1.1rem;">
            ${(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
          </div>
          <div style="flex:1;min-width:0;">
            <div style="font-weight:700;color:#fff;font-size:0.95rem;">${user.displayName || 'Pulse Athlete'}</div>
            <div style="font-size:0.78rem;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;">${user.email}</div>
          </div>
        </div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" onclick="window.pulseStore && window.pulseStore.syncFromBackend(); showToast('Syncing with Cloud Firestore... ☁️');">
            🔄 Sync Cloud Data
          </button>
          <button type="button" class="btn btn-sm" style="background:rgba(244,63,94,0.15);color:#f43f5e;border:1px solid rgba(244,63,94,0.3);" onclick="window.PulseAuth.logout()">
            Sign Out
          </button>
        </div>
      `;
    } else {
      badge.textContent = 'Guest Mode';
      badge.style.background = 'rgba(148, 163, 184, 0.15)';
      badge.style.color = '#94a3b8';
      badge.style.borderColor = 'rgba(148, 163, 184, 0.3)';

      container.innerHTML = `
        <p style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 14px;">
          Sign in with your Pulse account or Google to backup your fitness rings, workouts, and macro logs safely to Cloud Firestore.
        </p>
        <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
          <button type="button" class="btn btn-primary btn-sm" onclick="window.PulseAuth && window.PulseAuth.showModal('login')">
            🔐 Sign In / Create Account
          </button>
        </div>
      `;
    }
  });
}

function loadCurrentSettings() {
  const data = pulseStore.getData();

  document.getElementById('settingProfileName').value = data.profile.name || '';
  document.getElementById('settingCalGoal').value = data.goals.calories || 2200;
  document.getElementById('settingWaterGoal').value = data.goals.water || 2500;
  document.getElementById('settingStepGoal').value = data.goals.steps || 10000;
  document.getElementById('settingMinsGoal').value = data.goals.activeMins || 45;

  // Active theme swatch
  const currentAccent = (data.profile && data.profile.accent) || 'emerald';
  document.documentElement.setAttribute('data-accent', currentAccent);
  if (document.body) document.body.setAttribute('data-accent', currentAccent);

  document.querySelectorAll('.color-swatch-btn').forEach(btn => {
    if (btn.dataset.color === currentAccent) {
      btn.classList.add('active');
      btn.textContent = '✓';
    } else {
      btn.classList.remove('active');
      btn.textContent = '';
    }
  });
}

function setupGoalsForm() {
  const form = document.getElementById('goalsForm');
  form.addEventListener('submit', (e) => {
    e.preventDefault();

    const name = document.getElementById('settingProfileName').value.trim();
    const calories = parseInt(document.getElementById('settingCalGoal').value, 10);
    const water = parseInt(document.getElementById('settingWaterGoal').value, 10);
    const steps = parseInt(document.getElementById('settingStepGoal').value, 10);
    const activeMins = parseInt(document.getElementById('settingMinsGoal').value, 10);

    pulseStore.updateProfile({ name });
    pulseStore.updateGoals({ calories, water, steps, activeMins });

    if (window.showToast) {
      window.showToast('Goals and profile saved successfully! ✨');
    }
  });
}

function setupThemePicker() {
  const swatches = document.querySelectorAll('.color-swatch-btn');
  swatches.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      swatches.forEach(b => {
        b.classList.remove('active');
        b.textContent = '';
      });
      btn.classList.add('active');
      btn.textContent = '✓';

      const color = btn.dataset.color || 'emerald';
      pulseStore.updateProfile({ accent: color });
      document.documentElement.setAttribute('data-accent', color);
      if (document.body) document.body.setAttribute('data-accent', color);

      if (window.showToast) {
        window.showToast(`Switched theme to ${btn.title || color} ✨`);
      }
    });
  });
}

function setupDataManagement() {
  // Export JSON backup
  document.getElementById('exportJsonBtn').addEventListener('click', () => {
    const data = pulseStore.getData();
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `pulse-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast('Exported backup file (JSON) 📁');
  });

  // Reset to default data
  document.getElementById('resetDataBtn').addEventListener('click', () => {
    if (confirm('Are you sure you want to reset all data back to the demo defaults?')) {
      pulseStore.resetAll();
      loadCurrentSettings();
      showToast('All data reset to initial demo state 🔄');
    }
  });
}
