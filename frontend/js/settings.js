/**
 * Pulse Fitness Hub - Settings & Preferences Controller
 * Persists profile, fitness & macro goals, theme, units & notifications in MySQL.
 */

function escapeHtml(text) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  return String(text ?? '').replace(/[&<>"']/g, m => map[m]);
}

document.addEventListener('pulse:page-activated', (event) => {
  if (event.detail?.page !== 'settings.html') return;
  loadCurrentSettings();
});

document.addEventListener('pulse:page-ready-settings', () => {
  loadCurrentSettings();
  setupGoalsForm();
  setupThemePicker();
  setupPreferencesControls();
  setupDataManagement();
  setupAccountSection();

  window.addEventListener('pulse:data-updated', () => loadCurrentSettings());
});

function setupAccountSection() {
  if (!window.PulseAuth) return;

  window.PulseAuth.onAuthStateChanged((user) => {
    const badge = document.getElementById('accountStatusBadge');
    const container = document.getElementById('accountInfoContainer');
    if (!badge || !container) return;

    if (user) {
      badge.textContent = 'Signed In';
      badge.style.background = 'rgba(16, 185, 129, 0.15)';
      badge.style.color = '#10b981';
      badge.style.borderColor = 'rgba(16, 185, 129, 0.4)';

      const safeName = escapeHtml(user.displayName || 'Pulse Athlete');
      const safeEmail = escapeHtml(user.email || '');
      const initial = escapeHtml((user.displayName || user.email || 'U').charAt(0).toUpperCase());
      const migrationFlagKey = `pulse_local_migrated_user_${user.id}`;
      const migratedAt = localStorage.getItem(migrationFlagKey);
      const hasLocalData = Boolean(
        localStorage.getItem('pulse_fitness_data_v1') || localStorage.getItem('pulse_custom_foods_v1')
      );

      container.innerHTML = `
        <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px;background:rgba(255,255,255,0.03);padding:12px;border-radius:12px;border:1px solid rgba(255,255,255,0.06);">
          <div style="width:44px;height:44px;border-radius:50%;background:linear-gradient(135deg,#06b6d4,#3b82f6);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:1.1rem;">
            ${initial}
          </div>
          <div style="flex:1;min-width:0;">
            <div style="font-weight:700;color:#fff;font-size:0.95rem;">${safeName}</div>
            <div style="font-size:0.78rem;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;">${safeEmail}</div>
          </div>
        </div>
        ${hasLocalData ? `
          <div style="margin-bottom:12px;padding:10px 12px;border-radius:10px;background:rgba(6,182,212,0.08);border:1px solid rgba(6,182,212,0.25);font-size:0.78rem;color:#cbd5e1;">
            ${migratedAt
              ? `✅ Local browser data was imported on ${escapeHtml(new Date(migratedAt).toLocaleDateString())}. Your original localStorage copy is safely preserved.`
              : 'Existing browser localStorage fitness data detected. Import it into your MySQL account (your local copy will NOT be deleted).'}
          </div>
        ` : ''}
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          ${hasLocalData ? `
            <button type="button" id="migrateLocalDataBtn" class="btn btn-secondary btn-sm">
              ${migratedAt ? 'Re-check & Import Local Data' : '📥 Import Local Data to MySQL'}
            </button>
          ` : ''}
          <button type="button" class="btn btn-sm" style="background:rgba(244,63,94,0.15);color:#f43f5e;border:1px solid rgba(244,63,94,0.3);" onclick="window.PulseAuth.logout()">
            Sign Out
          </button>
        </div>
      `;

      const migrateBtn = document.getElementById('migrateLocalDataBtn');
      if (migrateBtn) {
        migrateBtn.addEventListener('click', () => handleLocalMigration(user, migrationFlagKey, migrateBtn));
      }
    } else {
      badge.textContent = 'Guest Mode';
      badge.style.background = 'rgba(148, 163, 184, 0.15)';
      badge.style.color = '#94a3b8';
      badge.style.borderColor = 'rgba(148, 163, 184, 0.3)';

      container.innerHTML = `
        <p style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 14px;">
          Sign in or create a Pulse account to securely store your fitness rings, workouts, nutrition logs, and preferences in MySQL.
        </p>
        <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
          <button type="button" class="btn btn-primary btn-sm" onclick="window.PulseAuth && window.PulseAuth.showModal('login')">
            🔐 Sign In / Create Account
          </button>
        </div>
      `;
    }
    loadCurrentSettings();
  });
}

async function handleLocalMigration(user, migrationFlagKey, btnEl) {
  let localData = null;
  let customFoods = [];
  try {
    const rawData = localStorage.getItem('pulse_fitness_data_v1');
    if (rawData) localData = JSON.parse(rawData);
  } catch (e) {
    showToast('Could not parse local fitness data.');
    return;
  }
  try {
    const rawFoods = localStorage.getItem('pulse_custom_foods_v1');
    if (rawFoods) customFoods = JSON.parse(rawFoods);
  } catch (e) {
    customFoods = [];
  }

  const workoutCount = (localData?.workouts?.length || 0);
  const mealCount = (localData?.meals?.length || 0);
  const customWkCount = (localData?.customWorkouts?.length || 0);
  const histDays = localData?.dailyHistory ? Object.keys(localData.dailyHistory).length : 0;
  const foodCount = Array.isArray(customFoods) ? customFoods.length : 0;

  const alreadyMigrated = Boolean(localStorage.getItem(migrationFlagKey));
  const summaryMsg =
    `${alreadyMigrated ? 'This account has already imported local data once.\n\n' : ''}` +
    `Import your browser localStorage data into "${user.email}"?\n\n` +
    `• Today's workouts: ${workoutCount}\n` +
    `• Today's meals: ${mealCount}\n` +
    `• Custom workouts: ${customWkCount}\n` +
    `• History days: ${histDays}\n` +
    `• Custom foods: ${foodCount}\n\n` +
    `Duplicates are skipped safely, and your browser localStorage will NOT be deleted.`;

  if (!confirm(summaryMsg)) return;

  btnEl.disabled = true;
  btnEl.textContent = 'Importing...';
  try {
    const res = await window.PulseAPI.auth.migrateLocal({
      confirmed: true,
      localData,
      customFoods
    });
    if (res && res.success) {
      // Mark migration complete for this user WITHOUT deleting localStorage data!
      localStorage.setItem(migrationFlagKey, new Date().toISOString());
      const imp = res.imported || {};
      showToast(
        `Imported ${imp.workouts || 0} workouts, ${imp.meals || 0} meals, ${imp.customWorkouts || 0} custom workouts, ${imp.customFoods || 0} foods (${res.skippedDuplicates || 0} duplicates skipped).`
      );
      if (window.pulseStore) await window.pulseStore.syncFromBackend();
      setupAccountSection();
    }
  } catch (err) {
    showToast(err.message || 'Migration failed. Please try again.');
    btnEl.disabled = false;
    btnEl.textContent = '📥 Import Local Data to MySQL';
  }
}

function loadCurrentSettings() {
  const data = pulseStore.getData();
  const profile = data.profile || {};
  const goals = data.goals || {};
  const remoteSettings = pulseStore.remote && pulseStore.remote.active ? pulseStore.remote.settings : null;

  document.getElementById('settingProfileName').value = profile.name || '';
  document.getElementById('settingCalGoal').value = goals.calories || 2200;
  document.getElementById('settingWaterGoal').value = goals.water || 2500;
  document.getElementById('settingStepGoal').value = goals.steps || 10000;
  document.getElementById('settingMinsGoal').value = goals.activeMins || 45;

  const ageEl = document.getElementById('settingAge');
  const heightEl = document.getElementById('settingHeight');
  const genderEl = document.getElementById('settingGender');
  const intakeEl = document.getElementById('settingIntakeGoal');
  const targetWeightEl = document.getElementById('settingTargetWeight');
  const proteinEl = document.getElementById('settingProteinGoal');
  const carbsEl = document.getElementById('settingCarbsGoal');
  const fatEl = document.getElementById('settingFatGoal');
  const unitsEl = document.getElementById('settingMeasurementSystem');
  const notifEl = document.getElementById('settingNotificationsEnabled');

  if (ageEl) ageEl.value = profile.age ?? '';
  if (heightEl) heightEl.value = profile.heightCm ?? '';
  if (genderEl) genderEl.value = profile.gender || '';
  if (intakeEl) intakeEl.value = goals.caloriesIntake || goals.calories || 2200;
  if (targetWeightEl) targetWeightEl.value = goals.targetWeightKg ?? '';
  if (proteinEl) proteinEl.value = goals.protein || 150;
  if (carbsEl) carbsEl.value = goals.carbs || 220;
  if (fatEl) fatEl.value = goals.fat || 65;

  if (unitsEl && remoteSettings) unitsEl.value = remoteSettings.measurementSystem || 'metric';
  if (notifEl && remoteSettings) notifEl.checked = Boolean(remoteSettings.notificationsEnabled);

  const currentAccent = (remoteSettings && remoteSettings.accentTheme) || profile.accent || 'emerald';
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
  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = document.getElementById('settingProfileName').value.trim();
    const ageRaw = document.getElementById('settingAge')?.value;
    const heightRaw = document.getElementById('settingHeight')?.value;
    const genderRaw = document.getElementById('settingGender')?.value;

    const calories = parseInt(document.getElementById('settingCalGoal').value, 10);
    const water = parseInt(document.getElementById('settingWaterGoal').value, 10);
    const steps = parseInt(document.getElementById('settingStepGoal').value, 10);
    const activeMins = parseInt(document.getElementById('settingMinsGoal').value, 10);
    const caloriesIntake = parseInt(document.getElementById('settingIntakeGoal')?.value || calories, 10);
    const targetWeightRaw = document.getElementById('settingTargetWeight')?.value;
    const protein = parseInt(document.getElementById('settingProteinGoal')?.value || 150, 10);
    const carbs = parseInt(document.getElementById('settingCarbsGoal')?.value || 220, 10);
    const fat = parseInt(document.getElementById('settingFatGoal')?.value || 65, 10);

    try {
      await pulseStore.updateProfile({
        name,
        displayName: name,
        age: ageRaw ? parseInt(ageRaw, 10) : null,
        heightCm: heightRaw ? parseFloat(heightRaw) : null,
        gender: genderRaw || null
      });
      await pulseStore.updateGoals({
        calories,
        caloriesIntake,
        water,
        steps,
        activeMins,
        protein,
        carbs,
        fat,
        targetWeightKg: targetWeightRaw ? parseFloat(targetWeightRaw) : null
      });

      if (window.showToast) {
        window.showToast('Goals and profile saved successfully! ✨');
      }
    } catch (err) {
      if (window.showToast) {
        window.showToast(err.message || 'Could not save settings. Please try again.');
      }
    }
  });
}

function setupThemePicker() {
  const swatches = document.querySelectorAll('.color-swatch-btn');
  swatches.forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      swatches.forEach(b => {
        b.classList.remove('active');
        b.textContent = '';
      });
      btn.classList.add('active');
      btn.textContent = '✓';

      const color = btn.dataset.color || 'emerald';
      document.documentElement.setAttribute('data-accent', color);
      if (document.body) document.body.setAttribute('data-accent', color);

      try {
        await pulseStore.updatePreferences({ accentTheme: color });
        if (window.showToast) {
          window.showToast(`Switched theme to ${btn.title || color} ✨`);
        }
      } catch (err) {
        if (window.showToast) {
          window.showToast(err.message || 'Could not save theme preference.');
        }
      }
    });
  });
}

function setupPreferencesControls() {
  const unitsEl = document.getElementById('settingMeasurementSystem');
  const notifEl = document.getElementById('settingNotificationsEnabled');

  if (unitsEl) {
    unitsEl.addEventListener('change', async (e) => {
      try {
        await pulseStore.updatePreferences({ measurementSystem: e.target.value });
        showToast(`Units updated to ${e.target.value}.`);
      } catch (err) {
        showToast(err.message || 'Could not update unit preference.');
      }
    });
  }

  if (notifEl) {
    notifEl.addEventListener('change', async (e) => {
      try {
        await pulseStore.updatePreferences({ notificationsEnabled: Boolean(e.target.checked) });
        showToast(`Reminders ${e.target.checked ? 'enabled' : 'disabled'}.`);
      } catch (err) {
        showToast(err.message || 'Could not update reminder preference.');
      }
    });
  }
}

function setupDataManagement() {
  // Export JSON backup (real MySQL data when signed in)
  document.getElementById('exportJsonBtn').addEventListener('click', async () => {
    try {
      let data = pulseStore.getData();
      if (pulseStore.isRemoteActive && pulseStore.isRemoteActive() && window.PulseAPI) {
        const res = await window.PulseAPI.exportUserData();
        if (res && res.data) data = res.data;
      }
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
    } catch (err) {
      showToast(err.message || 'Could not export backup.');
    }
  });

  // Reset local demo defaults (never wipes MySQL user records accidentally)
  document.getElementById('resetDataBtn').addEventListener('click', () => {
    if (pulseStore.isRemoteActive && pulseStore.isRemoteActive()) {
      showToast('Reset applies to local guest data only. Export your backup to manage account data.');
      return;
    }
    if (confirm('Are you sure you want to reset local guest data back to the demo defaults?')) {
      pulseStore.resetAll();
      loadCurrentSettings();
      showToast('Local guest data reset to initial demo state 🔄');
    }
  });
}
