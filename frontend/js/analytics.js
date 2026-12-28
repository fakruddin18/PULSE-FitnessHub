/**
 * Pulse Fitness Hub - Analytics & SVG Chart Engine
 * Uses real MySQL aggregates when authenticated, with clean empty states.
 */

let activeMetric = 'calories'; // 'calories', 'steps', 'water', 'nutrition'
let activePeriod = '7d';       // '7d', '30d'

function escapeHtml(text) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  return String(text ?? '').replace(/[&<>"']/g, m => map[m]);
}

document.addEventListener('pulse:page-activated', (event) => {
  if (event.detail?.page !== 'analytics.html') return;
  refreshAllAnalytics();
});

document.addEventListener('pulse:page-ready-analytics', () => {
  setupChartToggles();
  setupWeightForm();
  refreshAllAnalytics();

  window.addEventListener('pulse:auth-changed', () => refreshAllAnalytics());
  window.addEventListener('pulse:data-updated', (e) => {
    if (!e.detail || e.detail.source === 'backend' || e.detail.source === 'logout') {
      refreshAllAnalytics();
    }
  });
});

function isAuthenticatedMode() {
  return Boolean(window.pulseStore && typeof pulseStore.isRemoteActive === 'function' && pulseStore.isRemoteActive());
}

function updateChartTitle() {
  const periodLabel = activePeriod === '30d' ? 'Monthly (30 Days)' : 'Weekly (7 Days)';
  const titleMap = {
    calories: `${periodLabel} Active Calories Burned (kcal)`,
    steps: `${periodLabel} Step Count (Steps)`,
    water: `${periodLabel} Hydration Intake (ml)`,
    nutrition: `${periodLabel} Nutrition Calories In (kcal)`
  };
  const titleEl = document.getElementById('chartTitle');
  if (titleEl) titleEl.textContent = titleMap[activeMetric] || titleMap.calories;
}

function setupChartToggles() {
  const metricBtns = document.querySelectorAll('.chart-metric-btn');
  metricBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      metricBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeMetric = btn.dataset.metric;
      updateChartTitle();
      renderChart();
      if (window.showToast) showToast(`Viewing ${btn.textContent} trend 📊`);
    });
  });

  const periodBtns = document.querySelectorAll('.chart-period-btn');
  periodBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      periodBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activePeriod = btn.dataset.period || '7d';
      updateChartTitle();
      refreshSummaryAndChart();
    });
  });
}

async function refreshAllAnalytics() {
  updateChartTitle();
  await Promise.all([
    renderSummary(),
    renderChart(),
    renderHeatmap(),
    renderWeightHistory()
  ]);
}

async function refreshSummaryAndChart() {
  await Promise.all([
    renderSummary(),
    renderChart()
  ]);
}

async function renderSummary() {
  const burnEl = document.getElementById('statAvgBurn');
  const burnSub = document.getElementById('statAvgBurnSub');
  const stepsEl = document.getElementById('statAvgSteps');
  const stepsSub = document.getElementById('statAvgStepsSub');
  const hrsEl = document.getElementById('statActiveHours');
  const hrsSub = document.getElementById('statActiveHoursSub');
  const consEl = document.getElementById('statConsistency');
  const streakSub = document.getElementById('analyticsStreakSubtext');

  if (!burnEl) return;

  if (isAuthenticatedMode() && window.PulseAPI) {
    const summary = await window.PulseAPI.getAnalyticsSummary(activePeriod);
    if (summary) {
      burnEl.textContent = summary.avgDailyBurn.toLocaleString();
      stepsEl.textContent = summary.avgDailySteps.toLocaleString();
      hrsEl.textContent = summary.totalActiveHours;
      consEl.textContent = summary.consistencyScore;
      if (burnSub) burnSub.textContent = summary.hasData ? `Across ${summary.activeDays} active day(s)` : 'No activity recorded yet';
      if (stepsSub) stepsSub.textContent = summary.hasData ? `Met target ${summary.stepGoalDays}/${summary.daysInPeriod} days` : 'Log steps to track goals';
      if (hrsSub) hrsSub.textContent = `${summary.workoutSessions} workout session(s)`;
      if (streakSub) streakSub.textContent = `Current ${summary.streak}-day streak 🔥`;
      return;
    }
  }

  // Guest mode fallback derived from local store history
  const data = pulseStore.getData();
  const hist = data.weeklyHistory || [];
  const totalBurn = hist.reduce((s, d) => s + (d.calories || 0), 0);
  const totalSteps = hist.reduce((s, d) => s + (d.steps || 0), 0);
  const totalMins = hist.reduce((s, d) => s + (d.activeMins || 0), 0);
  const stepGoal = (data.goals && data.goals.steps) || 10000;
  const metDays = hist.filter(d => (d.steps || 0) >= stepGoal).length;
  const denom = Math.max(1, hist.length);

  burnEl.textContent = Math.round(totalBurn / denom).toLocaleString();
  stepsEl.textContent = Math.round(totalSteps / denom).toLocaleString();
  hrsEl.textContent = (Math.round((totalMins / 60) * 10) / 10);
  consEl.textContent = Math.round((metDays / denom) * 100);
  if (burnSub) burnSub.textContent = 'Guest preview (sign in for MySQL)';
  if (stepsSub) stepsSub.textContent = `Met target ${metDays}/${denom} days`;
  if (hrsSub) hrsSub.textContent = `${(data.workouts || []).length} logged session(s)`;
  if (streakSub) streakSub.textContent = `Current ${(data.profile && data.profile.streak) || 0}-day streak 🔥`;
}

async function renderChart() {
  const svg = document.getElementById('weeklyChartSvg');
  const tooltip = document.getElementById('chartTooltip');
  const subtitle = document.getElementById('chartSubtitle');
  if (!svg) return;

  const data = pulseStore.getData();
  let history = [];
  let target = 2200;
  let hasData = true;

  if (isAuthenticatedMode() && window.PulseAPI) {
    const res = await window.PulseAPI.getAnalyticsTrends(activeMetric, activePeriod);
    if (res && Array.isArray(res.data)) {
      history = res.data.map(item => ({
        day: item.day,
        date: item.date,
        val: Number(item.value || 0)
      }));
      target = Number(res.target || 2200);
      hasData = Boolean(res.hasData);
    }
  } else {
    const rawHist = data.weeklyHistory || [];
    const guestMetric = activeMetric === 'nutrition' ? 'calories' : activeMetric;
    history = rawHist.map(d => ({
      day: d.day,
      date: d.day,
      val: Number(d[guestMetric] || 0)
    }));
    const goals = data.goals || {};
    target = activeMetric === 'steps' ? (goals.steps || 10000) : activeMetric === 'water' ? (goals.water || 2500) : (goals.calories || 2200);
    hasData = history.some(h => h.val > 0);
  }

  if (subtitle) {
    subtitle.textContent = hasData
      ? 'Hover on bars to inspect daily values'
      : 'No records yet for this period — log activity or meals to populate your chart.';
  }

  if (history.length === 0) {
    svg.innerHTML = `<text x="370" y="140" fill="#64748b" font-size="14" text-anchor="middle" font-family="'Plus Jakarta Sans', sans-serif">No data recorded yet</text>`;
    return;
  }

  const values = history.map(d => d.val);
  const rawMax = Math.max(...values, hasData ? 100 : target);
  const maxVal = Math.ceil(rawMax * 1.15);

  const svgWidth = 740;
  const paddingTop = 52;
  const chartHeight = 165;
  const yBase = paddingTop + chartHeight;
  const leftMargin = 55;
  const usableWidth = svgWidth - leftMargin - 20;
  const spacing = usableWidth / history.length;
  const barWidth = Math.max(10, Math.min(44, spacing * 0.68));
  const showValuePills = history.length <= 10;

  const themeMap = {
    calories: { gradId: 'barGradCalories', stop1: '#f43f5e', stop2: '#fb7185', glow: '#f43f5e', unit: 'kcal' },
    steps: { gradId: 'barGradSteps', stop1: '#f59e0b', stop2: '#fbbf24', glow: '#f59e0b', unit: 'steps' },
    water: { gradId: 'barGradWater', stop1: '#06b6d4', stop2: '#38bdf8', glow: '#06b6d4', unit: 'ml' },
    nutrition: { gradId: 'barGradNutrition', stop1: '#10b981', stop2: '#34d399', glow: '#10b981', unit: 'kcal' }
  };
  const theme = themeMap[activeMetric] || themeMap.calories;
  document.documentElement.style.setProperty('--metric-glow-color', theme.glow);

  let svgInner = `
    <defs>
      <linearGradient id="${theme.gradId}" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="${theme.stop2}"/>
        <stop offset="100%" stop-color="${theme.stop1}"/>
      </linearGradient>
      <filter id="neonBarFilter" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="0" stdDeviation="5" flood-color="${theme.glow}" flood-opacity="0.55"/>
      </filter>
    </defs>
  `;

  const gridSteps = 4;
  for (let i = 0; i <= gridSteps; i++) {
    const y = paddingTop + i * (chartHeight / gridSteps);
    const gridVal = Math.round(maxVal * (1 - i / gridSteps));
    const labelText = gridVal >= 1000 ? (gridVal / 1000).toFixed(1) + 'k' : gridVal;
    svgInner += `
      <line x1="${leftMargin}" y1="${y}" x2="${svgWidth - 20}" y2="${y}" stroke="rgba(255, 255, 255, 0.06)" stroke-dasharray="4" />
      <text x="${leftMargin - 12}" y="${y + 4}" fill="#64748b" font-size="10" font-family="'JetBrains Mono', monospace" text-anchor="end" font-weight="600">${labelText}</text>
    `;
  }

  history.forEach((d, idx) => {
    const val = d.val;
    const barH = val > 0 ? Math.max(6, (val / maxVal) * chartHeight) : 2;
    const x = leftMargin + idx * spacing + (spacing - barWidth) / 2;
    const y = yBase - barH;
    const displayVal = val >= 1000 ? (val / 1000).toFixed(1) + 'k' : val;
    const isToday = d.day.includes('Today') || idx === history.length - 1;
    const pctOfGoal = target > 0 ? Math.round((val / target) * 100) : 0;
    const shortLabel = history.length > 10 ? (idx % 5 === 0 || isToday ? d.date.slice(5) : '') : d.day.split(' ')[0];

    svgInner += `
      <g class="bar-col-group" data-day="${escapeHtml(d.day)}" data-val="${val.toLocaleString()}" data-unit="${theme.unit}" data-pct="${pctOfGoal}">
        <rect class="bar-rect-track" x="${x}" y="${paddingTop}" width="${barWidth}" height="${chartHeight}" rx="${Math.min(10, barWidth / 2)}" fill="rgba(255, 255, 255, 0.025)" />
        <rect class="bar-rect-fg"
              x="${x}" y="${y}" width="${barWidth}" height="${barH}"
              rx="${Math.min(10, barWidth / 2)}"
              fill="${val > 0 ? `url(#${theme.gradId})` : 'rgba(255,255,255,0.08)'}"
              ${val > 0 ? 'filter="url(#neonBarFilter)"' : ''}
              style="animation-delay: ${Math.min(0.6, idx * 0.03)}s;">
        </rect>
        ${showValuePills ? `
          <rect class="bar-val-badge" x="${x + (barWidth - 46) / 2}" y="${y - 24}" width="46" height="18" rx="6" fill="rgba(15, 23, 42, 0.85)" stroke="rgba(255, 255, 255, 0.1)"/>
          <text class="bar-val-text" x="${x + barWidth / 2}" y="${y - 11}" fill="#94a3b8" font-size="11" font-family="'JetBrains Mono', monospace" text-anchor="middle" font-weight="600">${displayVal}</text>
        ` : ''}
        ${shortLabel ? `
          <text class="bar-day-text" x="${x + barWidth / 2}" y="${yBase + 24}" fill="${isToday ? theme.glow : '#64748b'}" font-size="${history.length > 10 ? 10 : 12}" font-family="'Plus Jakarta Sans', sans-serif" text-anchor="middle" font-weight="${isToday ? '800' : '600'}">${escapeHtml(shortLabel)}</text>
        ` : ''}
        ${isToday ? `<circle cx="${x + barWidth / 2}" cy="${yBase + 34}" r="2.5" fill="${theme.glow}"/>` : ''}
      </g>
    `;
  });

  svg.innerHTML = svgInner;

  if (tooltip) {
    const barGroups = svg.querySelectorAll('.bar-col-group');
    const svgWrap = document.querySelector('.chart-svg-wrap');

    barGroups.forEach(group => {
      group.addEventListener('mouseenter', () => {
        tooltip.innerHTML = `
          <div class="tooltip-day">${escapeHtml(group.dataset.day)}</div>
          <div class="tooltip-value">${escapeHtml(group.dataset.val)} <span style="font-size: 0.75rem; color: #94a3b8;">${escapeHtml(group.dataset.unit)}</span></div>
          <div class="tooltip-target">${escapeHtml(group.dataset.pct)}% of daily target</div>
        `;
        barGroups.forEach(g => {
          if (g !== group) {
            g.style.opacity = '0.35';
            g.style.transition = 'opacity 0.2s';
          }
        });
        const groupRect = group.getBoundingClientRect();
        const wrapRect = svgWrap.getBoundingClientRect();
        tooltip.style.left = `${groupRect.left - wrapRect.left + groupRect.width / 2}px`;
        tooltip.style.top = `${groupRect.top - wrapRect.top}px`;
        tooltip.classList.add('show');
      });

      group.addEventListener('mouseleave', () => {
        tooltip.classList.remove('show');
        barGroups.forEach(g => { g.style.opacity = '1'; });
      });
    });
  }
}

async function renderHeatmap() {
  const grid = document.getElementById('heatmapGrid');
  const subtitle = document.getElementById('heatmapSubtitle');
  if (!grid) return;

  if (isAuthenticatedMode() && window.PulseAPI) {
    const res = await window.PulseAPI.getAnalyticsHeatmap(28);
    if (res && Array.isArray(res.data)) {
      if (subtitle) {
        subtitle.textContent = res.hasData
          ? 'Darker green indicates intense workouts exceeding daily movement goals.'
          : 'No workouts logged in the past 28 days yet — complete a workout to light up your heatmap!';
      }
      grid.innerHTML = res.data.map(cell => `
        <div class="heat-cell heat-lvl-${cell.level}"
             style="${cell.level === 0 ? 'background: rgba(255,255,255,0.04);' : ''}"
             title="${escapeHtml(cell.date)}: ${cell.activeMins} active mins • ${cell.workouts} workout(s)"></div>
      `).join('');
      return;
    }
  }

  // Guest fallback
  if (subtitle) subtitle.textContent = 'Guest preview — sign in to view your real 28-day workout heatmap.';
  const intensities = [
    2, 3, 1, 4, 3, 2, 4,
    3, 4, 2, 1, 3, 4, 2,
    4, 3, 4, 2, 3, 4, 1,
    2, 4, 3, 4, 4, 3, 4
  ];
  grid.innerHTML = intensities.map((lvl, index) => `
    <div class="heat-cell heat-lvl-${lvl}" title="Day ${index + 1}: Intensity Level ${lvl}/4"></div>
  `).join('');
}

function setupWeightForm() {
  const form = document.getElementById('weightLogForm');
  const dateInput = document.getElementById('weightDateInput');
  if (dateInput && window.pulseStore) {
    dateInput.value = pulseStore.getTodayDateString();
    dateInput.max = pulseStore.getTodayDateString();
  }
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!isAuthenticatedMode()) {
      if (window.PulseAuth) window.PulseAuth.showModal('login');
      showToast('Please sign in to save your weight history.');
      return;
    }

    const date = document.getElementById('weightDateInput').value;
    const weightKg = parseFloat(document.getElementById('weightKgInput').value);
    const notes = document.getElementById('weightNotesInput').value.trim();

    try {
      await window.PulseAPI.logWeight({ date, weightKg, notes });
      document.getElementById('weightKgInput').value = '';
      document.getElementById('weightNotesInput').value = '';
      await renderWeightHistory();
      showToast('Weight recorded! ⚖️');
    } catch (err) {
      showToast(err.message || 'Could not save weight entry.');
    }
  });
}

window.removeWeightEntry = async function(id) {
  if (!isAuthenticatedMode()) return;
  if (!confirm('Delete this weight entry?')) return;
  try {
    await window.PulseAPI.deleteWeight(id);
    await renderWeightHistory();
    showToast('Weight entry deleted.');
  } catch (err) {
    showToast(err.message || 'Could not delete weight entry.');
  }
};

async function renderWeightHistory() {
  const list = document.getElementById('weightHistoryList');
  const badge = document.getElementById('weightSummaryBadge');
  if (!list) return;

  if (!isAuthenticatedMode() || !window.PulseAPI) {
    if (badge) badge.textContent = 'Sign in required';
    list.innerHTML = '<p style="color: var(--text-subtle); padding: 8px 0;">Sign in to track your weight history in MySQL.</p>';
    return;
  }

  const res = await window.PulseAPI.getWeightHistory();
  if (!res || !res.data || res.data.length === 0) {
    if (badge) badge.textContent = 'No records yet';
    list.innerHTML = '<p style="color: var(--text-subtle); padding: 8px 0;">No weight records yet. Log your first measurement above!</p>';
    return;
  }

  const { latestKg, deltaKg } = res.summary || {};
  if (badge) {
    const sign = deltaKg > 0 ? '+' : '';
    badge.textContent = `Latest: ${latestKg} kg (${sign}${deltaKg} kg change)`;
  }

  const reversed = [...res.data].reverse();
  list.innerHTML = reversed.map(item => `
    <div class="activity-item">
      <div class="activity-meta">
        <div class="activity-icon" style="background: rgba(6, 182, 212, 0.15);">⚖️</div>
        <div>
          <div class="activity-title">${Number(item.weightKg).toFixed(1)} kg</div>
          <div class="activity-time">${escapeHtml(item.date)}${item.notes ? ` • ${escapeHtml(item.notes)}` : ''}</div>
        </div>
      </div>
      <button type="button" class="delete-meal-btn" onclick="removeWeightEntry(${JSON.stringify(String(item.id))})" title="Delete entry">✕</button>
    </div>
  `).join('');
}
