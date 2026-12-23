/**
 * Pulse Fitness Hub - Dashboard Controller
 * Upgraded for Phase 2: Date Selector, Comparisons, Goal Summaries,
 * Real Activity Timeline, Interactive Concentric Rings & Daily Fitness Insights
 */

let currentSelectedDate = '';
let currentPeriod = '7d';

function escapeHtml(text) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  return String(text ?? '').replace(/[&<>"']/g, m => map[m]);
}

function formatLocalDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

document.addEventListener('DOMContentLoaded', () => {
  currentSelectedDate = pulseStore.getTodayDateString();
  setupDateSelector();
  setupInteractiveRings();
  setupPeriodPills();
  setupQuickActions();
  setupModal();
  renderDashboard(currentSelectedDate);

  window.addEventListener('pulse:data-updated', () => {
    renderDashboard(currentSelectedDate);
    renderComparison(currentPeriod);
  });
});

// 2.1 Date Selector Implementation (Neon Animated Controller)
function setupDateSelector() {
  const dateInput = document.getElementById('dashboardDatePicker');
  const dateLabel = document.getElementById('dashboardDateLabel');
  const dateSub = document.getElementById('dashboardDateSub');
  const prevBtn = document.getElementById('prevDateBtn');
  const nextBtn = document.getElementById('nextDateBtn');
  const todayBtn = document.getElementById('todayJumpBtn');
  const bannerTodayBtn = document.getElementById('bannerReturnTodayBtn');
  const historicalBanner = document.getElementById('historicalDateBanner');
  const historicalDateName = document.getElementById('historicalDateName');
  const tabYesterday = document.getElementById('tabYesterdayBtn');
  const tabToday = document.getElementById('tabTodayBtn');

  const todayStr = pulseStore.getTodayDateString();
  if (dateInput) {
    dateInput.value = todayStr;
    dateInput.max = todayStr;
  }

  function getYesterdayStr() {
    const d = new Date(todayStr + 'T00:00:00');
    d.setDate(d.getDate() - 1);
    return formatLocalDate(d);
  }

  function updateDateUI(dateStr) {
    currentSelectedDate = dateStr;
    if (dateInput) dateInput.value = dateStr;

    const isToday = dateStr === todayStr;
    const dateObj = new Date(dateStr + 'T00:00:00');
    const todayObj = new Date(todayStr + 'T00:00:00');
    const diffDays = Math.round((todayObj - dateObj) / (1000 * 60 * 60 * 24));

    let labelText = '';
    if (isToday) {
      labelText = 'Today';
    } else if (diffDays === 1) {
      labelText = 'Yesterday';
    } else {
      labelText = dateObj.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    }

    if (dateLabel) {
      dateLabel.textContent = labelText;
    }
    if (dateSub) {
      dateSub.textContent = dateObj.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
    }

    // Quick Day Tabs active states
    if (tabToday) {
      if (isToday) tabToday.classList.add('active');
      else tabToday.classList.remove('active');
    }
    if (tabYesterday) {
      if (diffDays === 1) tabYesterday.classList.add('active');
      else tabYesterday.classList.remove('active');
    }

    // Toggle next button
    if (nextBtn) {
      nextBtn.disabled = isToday;
    }

    // Toggle today jump buttons
    if (todayBtn) {
      todayBtn.style.display = isToday ? 'none' : 'inline-flex';
    }

    // Toggle historical mode notice banner
    if (historicalBanner) {
      if (!isToday) {
        historicalBanner.style.display = 'flex';
        if (historicalDateName) {
          historicalDateName.textContent = dateObj.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
        }
      } else {
        historicalBanner.style.display = 'none';
      }
    }

    // Subtle animated transition on dashboard cards
    const matrix = document.querySelector('.pulse-cards-matrix');
    if (matrix) {
      matrix.classList.remove('date-metric-flash');
      void matrix.offsetWidth; // trigger reflow
      matrix.classList.add('date-metric-flash');
    }

    renderDashboard(dateStr);

    if (pulseStore.isRemoteActive && pulseStore.isRemoteActive()) {
      pulseStore.fetchActivityForDate(dateStr).then(() => {
        if (currentSelectedDate === dateStr) renderDashboard(dateStr);
      });
    }
  }

  // Quick Tab Clicks
  if (tabToday) {
    tabToday.addEventListener('click', () => updateDateUI(todayStr));
  }
  if (tabYesterday) {
    tabYesterday.addEventListener('click', () => updateDateUI(getYesterdayStr()));
  }

  // Previous Day click
  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      const d = new Date(currentSelectedDate + 'T00:00:00');
      d.setDate(d.getDate() - 1);
      updateDateUI(formatLocalDate(d));
    });
  }

  // Next Day click
  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      if (currentSelectedDate === todayStr) return;
      const d = new Date(currentSelectedDate + 'T00:00:00');
      d.setDate(d.getDate() + 1);
      updateDateUI(formatLocalDate(d));
    });
  }

  // Native Date Picker change
  if (dateInput) {
    dateInput.addEventListener('change', (e) => {
      if (e.target.value) {
        updateDateUI(e.target.value);
      }
    });
  }

  // Jump to today buttons
  if (todayBtn) {
    todayBtn.addEventListener('click', () => updateDateUI(todayStr));
  }
  if (bannerTodayBtn) {
    bannerTodayBtn.addEventListener('click', () => updateDateUI(todayStr));
  }
}

// Main Dashboard Rendering
function renderDashboard(dateStr = currentSelectedDate) {
  const storeData = pulseStore.getData();
  const act = pulseStore.getActivityForDate(dateStr);
  const goals = storeData.goals;
  const isToday = act.isToday;

  // Profile Welcome & Streak
  const welcomeEl = document.getElementById('welcomeUser');
  if (welcomeEl) {
    welcomeEl.innerHTML = `Welcome back, <span class="user-highlight">${escapeHtml(storeData.profile.name)}</span> 👋`;
  }
  const streakEl = document.getElementById('streakCount');
  if (streakEl) streakEl.textContent = storeData.profile.streak;

  // Metric numbers
  document.getElementById('dashCalories').textContent = act.calories.toLocaleString();
  document.getElementById('goalCaloriesText').textContent = goals.calories.toLocaleString();
  document.getElementById('dashSteps').textContent = act.steps.toLocaleString();
  document.getElementById('goalStepsText').textContent = goals.steps.toLocaleString();
  document.getElementById('dashWater').textContent = act.water.toLocaleString();
  document.getElementById('goalWaterText').textContent = goals.water.toLocaleString();
  document.getElementById('dashActiveMins').textContent = act.activeMins;
  document.getElementById('goalMinsText').textContent = goals.activeMins;

  // Progress Bars
  const pCal = Math.min(100, Math.round((act.calories / goals.calories) * 100));
  const pSteps = Math.min(100, Math.round((act.steps / goals.steps) * 100));
  const pWater = Math.min(100, Math.round((act.water / goals.water) * 100));
  const pTime = Math.min(100, Math.round((act.activeMins / goals.activeMins) * 100));

  document.getElementById('barCalories').style.width = `${pCal}%`;
  document.getElementById('barSteps').style.width = `${pSteps}%`;
  document.getElementById('barWater').style.width = `${pWater}%`;
  document.getElementById('barTime').style.width = `${pTime}%`;

  // Concentric SVG Rings (3D Tubular Neon)
  updateRing('ringCalories', 691, pCal);
  updateRing('ringCaloriesGlow', 691, pCal);
  updateRing('ringTime', 553, pTime);
  updateRing('ringTimeGlow', 553, pTime);
  updateRing('ringWater', 415, pWater);
  updateRing('ringWaterGlow', 415, pWater);

  const overall = Math.round((pCal + pTime + pWater) / 3);
  const overallEl = document.getElementById('overallScore');
  if (overallEl) overallEl.textContent = `${overall}%`;

  // Feature 2: Trigger celebration if 100% achieved today
  if (overall >= 100 && isToday) {
    const celebratedKey = `pulse_celebrated_${dateStr}`;
    if (!sessionStorage.getItem(celebratedKey)) {
      sessionStorage.setItem(celebratedKey, 'true');
      setTimeout(() => triggerRingCelebration(), 400);
    }
  }

  // Update Right-Hand Metric Stat Values
  const moveValEl = document.getElementById('ringsMoveVal');
  const moveGoalEl = document.getElementById('ringsMoveGoal');
  if (moveValEl) moveValEl.textContent = act.calories.toLocaleString();
  if (moveGoalEl) moveGoalEl.textContent = `${goals.calories.toLocaleString()} kcal`;

  const exValEl = document.getElementById('ringsExerciseVal');
  const exGoalEl = document.getElementById('ringsExerciseGoal');
  if (exValEl) exValEl.textContent = act.activeMins;
  if (exGoalEl) exGoalEl.textContent = `${goals.activeMins} min`;

  const hydValEl = document.getElementById('ringsHydrateVal');
  const hydGoalEl = document.getElementById('ringsHydrateGoal');
  if (hydValEl) hydValEl.textContent = (act.water / 1000).toFixed(1);
  if (hydGoalEl) hydGoalEl.textContent = `${(goals.water / 1000).toFixed(1)} L`;

  // Quick Action Buttons visibility (disable if historical date to avoid mixing)
  const quickActions = document.querySelectorAll('.card-quick-actions');
  quickActions.forEach(qa => {
    qa.style.opacity = isToday ? '1' : '0.4';
    qa.style.pointerEvents = isToday ? 'auto' : 'none';
  });

  // Render Sub-sections
  renderGoalSummary(dateStr);
  renderComparison(currentPeriod);
  renderTimeline(dateStr);
  renderInsights(dateStr);
}

function updateRing(elementId, circumference, percent) {
  const el = document.getElementById(elementId);
  if (!el) return;
  const offset = circumference - (percent / 100) * circumference;
  el.style.strokeDashoffset = Math.max(0, offset);
}

// 2.3 Daily Goal Completion Summary
function renderGoalSummary(dateStr) {
  const summary = pulseStore.getGoalSummary(dateStr);
  const container = document.getElementById('goalSummaryGrid');
  const badge = document.getElementById('goalOverallBadge');

  if (badge) {
    badge.textContent = `${summary.completedCount} of ${summary.totalCount} Goals Completed (${summary.overallPercent}%)`;
    if (summary.completedCount === summary.totalCount) {
      badge.style.background = 'rgba(16, 185, 129, 0.2)';
      badge.style.color = '#34d399';
    } else {
      badge.style.background = 'rgba(6, 182, 212, 0.15)';
      badge.style.color = '#38bdf8';
    }
  }

  if (!container) return;

  container.innerHTML = summary.items.map(item => `
    <div class="goal-summary-item">
      <div class="goal-item-top">
        <span class="goal-item-label">${item.icon} ${item.label}</span>
        <span class="goal-item-pct" style="color: ${item.color};">${item.percent}%</span>
      </div>

      <div class="goal-item-values">
        <span class="goal-curr-val">${item.current.toLocaleString()}</span>
        <span class="goal-target-val">/ ${item.goal.toLocaleString()} ${item.unit}</span>
      </div>

      <div class="metric-progress-track">
        <div class="metric-progress-fill" style="width: ${item.percent}%; background: ${item.color}; box-shadow: 0 0 10px ${item.color}88;"></div>
      </div>

      <div class="goal-item-remaining">
        ${item.completed 
          ? `<span style="color: #34d399; font-weight: 700;">✓ Goal Completed</span>` 
          : `<span>${item.remaining.toLocaleString()} ${item.unit} remaining</span>`}
      </div>
    </div>
  `).join('');
}

// 2.2 Weekly and Monthly Period Comparison
function renderComparison(period = '7d') {
  const cmp = pulseStore.getComparison(period);
  const titleEl = document.getElementById('comparisonPeriodTitle');
  const subtextEl = document.getElementById('comparisonSubtext');
  const stepsBadge = document.getElementById('cmpStepsBadge');
  const calBadge = document.getElementById('cmpCalBadge');
  const waterBadge = document.getElementById('cmpWaterBadge');

  if (titleEl) {
    titleEl.textContent = period === '30d' 
      ? 'Monthly Activity vs Previous 30 Days' 
      : 'Weekly Activity vs Previous 7 Days';
  }

  if (!cmp.hasHistory) {
    if (subtextEl) subtextEl.textContent = cmp.message || 'Collecting historical records for comparison.';
    if (stepsBadge) {
      stepsBadge.textContent = 'Baseline Ready';
      stepsBadge.className = 'comparison-delta-badge neutral';
    }
    if (calBadge) {
      calBadge.textContent = 'Analyzing';
      calBadge.className = 'comparison-delta-badge neutral';
    }
    if (waterBadge) {
      waterBadge.textContent = 'Analyzing';
      waterBadge.className = 'comparison-delta-badge neutral';
    }
    return;
  }

  if (subtextEl) {
    subtextEl.textContent = `Avg ${cmp.currAvgSteps.toLocaleString()} steps/day vs ${cmp.prevAvgSteps.toLocaleString()} prev`;
  }

  function applyBadge(badge, delta) {
    if (!badge) return;
    const isUp = delta >= 0;
    badge.textContent = `${isUp ? '↗ +' : '↘ '}${delta}%`;
    badge.className = `comparison-delta-badge ${isUp ? 'up' : 'down'}`;
  }

  applyBadge(stepsBadge, cmp.stepsDelta);
  applyBadge(calBadge, cmp.caloriesDelta);
  applyBadge(waterBadge, cmp.waterDelta);
}

// 2.4 Recent Activity Timeline
function renderTimeline(dateStr) {
  const act = pulseStore.getActivityForDate(dateStr);
  const container = document.getElementById('dashboardTimelineList');
  const countBadge = document.getElementById('timelineCountBadge');

  if (!container) return;

  const events = act.timeline || [];

  if (countBadge) {
    countBadge.textContent = `${events.length} ${events.length === 1 ? 'Event' : 'Events'} Logged`;
  }

  if (events.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 32px 16px; color: var(--text-subtle);">
        <div style="font-size: 2rem; margin-bottom: 8px;">📋</div>
        <div style="font-size: 0.9rem; font-weight: 600; color: var(--text-muted);">No activity recorded on this date</div>
        <div style="font-size: 0.78rem; margin-top: 4px;">Use the Quick Log button to record workouts, meals, or water.</div>
      </div>
    `;
    return;
  }

  container.innerHTML = events.slice(0, 8).map(item => `
    <div class="timeline-item">
      <div class="timeline-meta">
        <div class="timeline-icon">${escapeHtml(item.icon || '⚡')}</div>
        <div>
          <div class="timeline-title">${escapeHtml(item.title)}</div>
          <div class="timeline-subtext">${escapeHtml(item.description)} • ${escapeHtml(item.time)}</div>
        </div>
      </div>
      <div class="timeline-stat-badge">${escapeHtml(item.stat || '')}</div>
    </div>
  `).join('');
}

// 2.6 Daily Fitness Insights
function renderInsights(dateStr) {
  const insights = pulseStore.getInsights(dateStr);
  const container = document.getElementById('dashboardInsightsList');
  if (!container) return;

  if (insights.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 24px 16px; color: var(--text-subtle);">
        <p>Log today's activities to generate personalized biometric insights.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = insights.map(item => `
    <div class="insight-tile">
      <div class="insight-icon-box">${item.icon}</div>
      <div class="insight-content">
        <div class="insight-heading-row">
          <span class="insight-title">${item.title}</span>
          <span class="insight-tag">${item.tag}</span>
        </div>
        <p class="insight-text">${item.text}</p>
      </div>
    </div>
  `).join('');
}

// 2.5 Interactive Concentric Activity Rings & Drawer
function setupInteractiveRings() {
  const drawer = document.getElementById('ringDetailDrawer');
  const closeBtn = document.getElementById('drawerCloseBtn');
  const titleEl = document.getElementById('drawerTitle');
  const iconEl = document.getElementById('drawerIcon');
  const nameEl = document.getElementById('drawerName');
  const currentEl = document.getElementById('drawerCurrent');
  const targetEl = document.getElementById('drawerTarget');
  const remainingEl = document.getElementById('drawerRemaining');
  const averageEl = document.getElementById('drawerAverage');
  const progressBar = document.getElementById('drawerProgressBar');
  const adviceEl = document.getElementById('drawerStatusMessage');

  const ringsData = {
    calories: {
      name: 'Active Energy',
      icon: '⚡',
      color: '#ec4899',
      unit: 'kcal',
      barClass: 'bar-magenta',
      average: '2,110 kcal',
      advice: 'Active energy is measured from workouts, pacing, and daily exercise. Closing this ring boosts basal metabolic efficiency.'
    },
    time: {
      name: 'Exercise Time',
      icon: '⏱️',
      color: '#06b6d4',
      unit: 'mins',
      barClass: 'bar-cyan',
      average: '42 mins',
      advice: 'Target at least 30-45 minutes of brisk cardiovascular or resistance training daily to optimize cardiac endurance.'
    },
    water: {
      name: 'Hydration Intake',
      icon: '💧',
      color: '#10b981',
      unit: 'ml',
      barClass: 'bar-blue',
      average: '2,400 ml',
      advice: 'Consistent hydration throughout the day prevents muscular cramping and enhances nutrient absorption during workouts.'
    }
  };

  function openRingDrawer(ringKey) {
    const meta = ringsData[ringKey];
    if (!meta || !drawer) return;

    const act = pulseStore.getActivityForDate(currentSelectedDate);
    const goals = pulseStore.getData().goals;

    let currentVal = 0;
    let targetVal = 0;

    if (ringKey === 'calories') {
      currentVal = act.calories;
      targetVal = goals.calories;
    } else if (ringKey === 'time') {
      currentVal = act.activeMins;
      targetVal = goals.activeMins;
    } else if (ringKey === 'water') {
      currentVal = act.water;
      targetVal = goals.water;
    }

    const rem = Math.max(0, targetVal - currentVal);
    const pct = Math.min(100, Math.round((currentVal / targetVal) * 100));

    if (iconEl) iconEl.textContent = meta.icon;
    if (nameEl) nameEl.textContent = meta.name;
    if (currentEl) {
      currentEl.textContent = `${currentVal.toLocaleString()} ${meta.unit} (${pct}%)`;
      currentEl.style.color = meta.color;
    }
    if (targetEl) targetEl.textContent = `${targetVal.toLocaleString()} ${meta.unit}`;
    if (remainingEl) {
      remainingEl.textContent = rem > 0 ? `${rem.toLocaleString()} ${meta.unit}` : '✓ Ring Closed!';
      remainingEl.style.color = rem > 0 ? '#38bdf8' : '#34d399';
    }
    if (averageEl) averageEl.textContent = meta.average;

    if (progressBar) {
      progressBar.className = `metric-progress-fill ${meta.barClass}`;
      progressBar.style.width = `${pct}%`;
      progressBar.style.background = meta.color;
    }

    if (adviceEl) {
      adviceEl.textContent = rem > 0 
        ? `${meta.advice} You need ${rem.toLocaleString()} ${meta.unit} more to close this ring today.` 
        : `Outstanding job! You have fully closed the ${meta.name} ring for this date.`;
    }

    drawer.classList.add('active');
  }

  // Click on SVG concentric rings
  const ringElements = document.querySelectorAll('.ring-fg, .concentric-rings-svg circle[data-ring]');
  ringElements.forEach(r => {
    r.addEventListener('click', (e) => {
      e.stopPropagation();
      const ringKey = r.getAttribute('data-ring') || (r.id === 'ringCalories' ? 'calories' : r.id === 'ringTime' ? 'time' : 'water');
      openRingDrawer(ringKey);
    });
  });

  // Click on rings legend or metric rows
  const legendRows = document.querySelectorAll('.ring-metric-row, .rings-legend-list .legend-row');
  legendRows.forEach(row => {
    row.addEventListener('click', () => {
      const ringKey = row.getAttribute('data-ring') || (row.textContent.includes('Move') ? 'calories' : row.textContent.includes('Exercise') ? 'time' : 'water');
      openRingDrawer(ringKey);
    });
  });

  // Close drawer
  if (closeBtn) {
    closeBtn.addEventListener('click', () => drawer.classList.remove('active'));
  }

  document.addEventListener('click', (e) => {
    if (drawer && drawer.classList.contains('active') && !drawer.contains(e.target) && !e.target.closest('.ring-fg') && !e.target.closest('.legend-row')) {
      drawer.classList.remove('active');
    }
  });
}

function setupQuickActions() {
  async function handleAddWater(amount, msg, playTone = false) {
    try {
      await pulseStore.addWater(amount, currentSelectedDate);
      renderDashboard(currentSelectedDate);
      if (playTone) playWaterDropTone();
      showToast(msg);
    } catch (err) {
      showToast(err.message || 'Could not log water. Please try again.');
    }
  }

  const addW250 = document.getElementById('addWater250');
  if (addW250) {
    addW250.addEventListener('click', () => handleAddWater(250, 'Added 250ml water 💧'));
  }

  const addW500 = document.getElementById('addWater500');
  if (addW500) {
    addW500.addEventListener('click', () => handleAddWater(500, 'Added 500ml water 💧'));
  }

  const addSteps = document.getElementById('addStepsQuick');
  if (addSteps) {
    addSteps.addEventListener('click', async () => {
      try {
        await pulseStore.addSteps(1000, currentSelectedDate);
        renderDashboard(currentSelectedDate);
        showToast('Logged +1,000 steps! 👟');
      } catch (err) {
        showToast(err.message || 'Could not log steps. Please try again.');
      }
    });
  }

  // Feature 3: One-Tap Quick Hydration (+250ml 💧) on Rings Card
  const quickDrinkBtn = document.getElementById('quickDrinkBtn');
  const quickDrinkHeaderBtn = document.getElementById('quickDrinkHeaderBtn');

  function handleQuickDrink(e) {
    e.stopPropagation();
    handleAddWater(250, '+250ml Water logged (1 glass) 💧', true);
  }

  if (quickDrinkBtn) {
    quickDrinkBtn.addEventListener('click', handleQuickDrink);
  }
  if (quickDrinkHeaderBtn) {
    quickDrinkHeaderBtn.addEventListener('click', handleQuickDrink);
  }

  // Feature 2: Clicking the Center Ring Badge triggers celebration anytime
  const centerStats = document.querySelector('.rings-center-stats');
  const overallScoreEl = document.getElementById('overallScore');

  function handleCenterCelebrationClick(e) {
    e.stopPropagation();
    getCelebrationAudioContext();
    triggerRingCelebration(true);
  }

  if (centerStats) {
    centerStats.style.cursor = 'pointer';
    centerStats.addEventListener('click', handleCenterCelebrationClick);
  }
  if (overallScoreEl) {
    overallScoreEl.style.cursor = 'pointer';
    overallScoreEl.addEventListener('click', handleCenterCelebrationClick);
  }
}

// Global AudioContext for Instant Celebrations
let celebrationAudioCtx = null;
function getCelebrationAudioContext() {
  try {
    if (!celebrationAudioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) celebrationAudioCtx = new AudioCtx();
    }
    if (celebrationAudioCtx && celebrationAudioCtx.state === 'suspended') {
      celebrationAudioCtx.resume();
    }
  } catch (err) {
    console.warn('[Pulse Audio] AudioContext init notice:', err);
  }
  return celebrationAudioCtx;
}

// Sound Synthesizer: Water Drop Chime
function playWaterDropTone() {
  try {
    const ctx = getCelebrationAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(650, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1300, ctx.currentTime + 0.12);

    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.28);
  } catch (err) {
    // Audio context silently ignored if autoplay policy restricts
  }
}

// Sound Synthesizer: Victory Fanfare
function playCelebrationFanfare() {
  try {
    const ctx = getCelebrationAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    const now = ctx.currentTime;
    const notes = [
      { f: 523.25, d: 0.16, t: 0 },       // C5
      { f: 659.25, d: 0.16, t: 0.14 },    // E5
      { f: 783.99, d: 0.18, t: 0.28 },    // G5
      { f: 1046.50, d: 0.22, t: 0.44 },   // C6
      { f: 1318.51, d: 0.55, t: 0.64 }    // E6 (High Triumph Ring)
    ];

    notes.forEach(n => {
      // Primary Tone (warm trumpet-like brass)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, now + n.t);

      gain.gain.setValueAtTime(0.001, now + n.t);
      gain.gain.linearRampToValueAtTime(0.35, now + n.t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + n.t);
      osc.stop(now + n.t + n.d);

      // Shimmer Harmonic (sparkling chime overlay)
      const shimmer = ctx.createOscillator();
      const shimmerGain = ctx.createGain();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(n.f * 2, now + n.t);

      shimmerGain.gain.setValueAtTime(0.001, now + n.t);
      shimmerGain.gain.linearRampToValueAtTime(0.12, now + n.t + 0.03);
      shimmerGain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);

      shimmer.connect(shimmerGain);
      shimmerGain.connect(ctx.destination);

      shimmer.start(now + n.t);
      shimmer.stop(now + n.t + n.d);
    });
  } catch (err) {
    console.warn('[Pulse Fanfare] Audio playback notice:', err);
  }
}

// Feature 2: Ring Completion Neon Confetti Engine
let isCelebrationRunning = false;
function triggerRingCelebration(isManual = false) {
  // Always play the fanfare sound immediately on click
  playCelebrationFanfare();
  showToast(isManual ? '🎉 Daily Ring Celebration Triggered! 🔥' : '🎉 100% Achieved! Daily Targets Crushed! 🔥');

  if (isCelebrationRunning) return;
  isCelebrationRunning = true;

  const canvas = document.getElementById('celebrationCanvas');
  if (!canvas) {
    isCelebrationRunning = false;
    return;
  }

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = window.innerWidth;
  const h = window.innerHeight;

  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.display = 'block';
  ctx.scale(dpr, dpr);

  const colors = ['#00f5d4', '#ff2a85', '#00ff88', '#a855f7', '#fbbf24', '#38bdf8', '#ffffff'];
  const particles = [];
  const particleCount = 130;

  for (let i = 0; i < particleCount; i++) {
    const angle = Math.PI * (0.15 + Math.random() * 0.7); // spread upwards
    const speed = 7 + Math.random() * 11;
    particles.push({
      x: w / 2 + (Math.random() - 0.5) * (w * 0.4),
      y: h * 0.55 + (Math.random() - 0.5) * 80,
      vx: Math.cos(angle) * (Math.random() > 0.5 ? speed : -speed),
      vy: -Math.sin(angle) * speed,
      size: 4 + Math.random() * 6,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1,
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.18,
      wobble: Math.random() * 10,
      shape: Math.random() > 0.3 ? 'rect' : 'circle',
      gravity: 0.28,
      decay: 0.007 + Math.random() * 0.006
    });
  }

  let animationId;
  function animate() {
    ctx.clearRect(0, 0, w, h);
    let activeCount = 0;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.alpha <= 0.02) continue;
      activeCount++;

      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.rotation += p.vRot;
      p.alpha -= p.decay;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;

      if (p.shape === 'rect') {
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 1.6);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (activeCount > 0) {
      animationId = requestAnimationFrame(animate);
    } else {
      cancelAnimationFrame(animationId);
      ctx.clearRect(0, 0, w, h);
      canvas.style.display = 'none';
      isCelebrationRunning = false;
    }
  }

  animationId = requestAnimationFrame(animate);
}

// Global exposure for immediate inline click triggers
window.triggerPulseCelebration = triggerRingCelebration;

function setupModal() {
  const modal = document.getElementById('quickLogModal');
  const openBtn = document.getElementById('quickLogBtn');
  const closeBtn = document.getElementById('closeModalBtn');
  const form = document.getElementById('quickLogForm');

  if (openBtn && modal) {
    openBtn.addEventListener('click', () => modal.classList.add('active'));
  }
  if (closeBtn && modal) {
    closeBtn.addEventListener('click', () => modal.classList.remove('active'));
  }

  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.remove('active');
    });
  }

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('modalWorkoutName').value;
      const category = document.getElementById('modalCategory').value;
      const duration = document.getElementById('modalDuration').value;
      const calories = document.getElementById('modalCalories').value;

      let icon = '🔥';
      if (category === 'Cardio') icon = '🏃';
      if (category === 'Strength') icon = '🏋️';
      if (category === 'HIIT') icon = '⚡';
      if (category === 'Yoga') icon = '🧘';

      try {
        await pulseStore.addWorkout({ name, category, duration, calories, icon }, currentSelectedDate);
        renderDashboard(currentSelectedDate);
        if (modal) modal.classList.remove('active');
        form.reset();
        showToast('Workout successfully saved!');
      } catch (err) {
        showToast(err.message || 'Could not save workout. Please try again.');
      }
    });
  }
}

function setupPeriodPills() {
  const pills = document.querySelectorAll('.period-pill');
  pills.forEach(p => {
    p.addEventListener('click', () => {
      pills.forEach(el => el.classList.remove('active'));
      p.classList.add('active');
      currentPeriod = p.getAttribute('data-period') || '7d';
      renderComparison(currentPeriod);
      if (pulseStore.isRemoteActive && pulseStore.isRemoteActive()) {
        pulseStore.fetchComparison(currentPeriod).then(() => renderComparison(currentPeriod));
      }
      showToast(`Period comparison updated: ${p.textContent} 📊`);
    });
  });
}
