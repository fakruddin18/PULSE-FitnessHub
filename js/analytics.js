/**
 * Pulse Fitness Hub - Analytics & SVG Chart Engine
 * Features: Animated Neon Bar Columns, Headroom Optimization & Interactive Glassmorphism Tooltip
 */

let activeMetric = 'calories'; // 'calories', 'steps', 'water'

document.addEventListener('DOMContentLoaded', () => {
  renderChart();
  renderHeatmap();
  setupChartToggles();
});

function setupChartToggles() {
  const toggleBtns = document.querySelectorAll('.chart-toggle-btn');
  toggleBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      toggleBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeMetric = btn.dataset.metric;

      const titleMap = {
        calories: 'Weekly Active Calories Burned (kcal)',
        steps: 'Weekly Step Count (Steps)',
        water: 'Weekly Hydration Intake (ml)'
      };
      document.getElementById('chartTitle').textContent = titleMap[activeMetric];

      renderChart();
      showToast(`Viewing ${btn.textContent} trend 📊`);
    });
  });
}

function renderChart() {
  const data = pulseStore.getData();
  const history = data.weeklyHistory || [];
  const svg = document.getElementById('weeklyChartSvg');
  const tooltip = document.getElementById('chartTooltip');

  // Find max value for scaling
  const values = history.map(d => d[activeMetric] || 0);
  const rawMax = Math.max(...values, 100);
  // Add 15% headroom above the highest bar so bars never touch top
  const maxVal = Math.ceil(rawMax * 1.15);

  // SVG Dimension Constants with generous headroom
  const svgWidth = 740;
  const svgHeight = 280;
  const paddingTop = 52;    // 52px top headroom: labels never get cut off!
  const chartHeight = 165;
  const yBase = paddingTop + chartHeight; // 217
  const leftMargin = 55;
  const usableWidth = svgWidth - leftMargin - 20;
  const spacing = usableWidth / history.length;
  const barWidth = 44;

  // Visual themes & glowing gradients per metric
  const themeMap = {
    calories: {
      gradId: 'barGradCalories',
      stop1: '#f43f5e',
      stop2: '#fb7185',
      glow: '#f43f5e',
      unit: 'kcal',
      target: data.goals ? data.goals.calories : 2200,
      label: 'Calories Burned'
    },
    steps: {
      gradId: 'barGradSteps',
      stop1: '#f59e0b',
      stop2: '#fbbf24',
      glow: '#f59e0b',
      unit: 'steps',
      target: data.goals ? data.goals.steps : 10000,
      label: 'Steps Taken'
    },
    water: {
      gradId: 'barGradWater',
      stop1: '#06b6d4',
      stop2: '#38bdf8',
      glow: '#06b6d4',
      unit: 'ml',
      target: data.goals ? data.goals.water : 2500,
      label: 'Water Intake'
    }
  };

  const theme = themeMap[activeMetric];
  document.documentElement.style.setProperty('--metric-glow-color', theme.glow);

  let svgInner = `
    <defs>
      <!-- Gradient for active bars -->
      <linearGradient id="${theme.gradId}" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="${theme.stop2}"/>
        <stop offset="100%" stop-color="${theme.stop1}"/>
      </linearGradient>

      <!-- Glow drop-shadow filter -->
      <filter id="neonBarFilter" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="0" stdDeviation="5" flood-color="${theme.glow}" flood-opacity="0.55"/>
      </filter>
    </defs>
  `;

  // Horizontal Grid Lines & Y-axis labels
  const gridSteps = 4;
  for (let i = 0; i <= gridSteps; i++) {
    const y = paddingTop + i * (chartHeight / gridSteps);
    const gridVal = Math.round(maxVal * (1 - i / gridSteps));
    const labelText = gridVal >= 1000 ? (gridVal / 1000).toFixed(1) + 'k' : gridVal;

    svgInner += `
      <!-- Grid line -->
      <line x1="${leftMargin}" y1="${y}" x2="${svgWidth - 20}" y2="${y}" stroke="rgba(255, 255, 255, 0.06)" stroke-dasharray="4" />
      <!-- Y-Axis Value Label -->
      <text x="${leftMargin - 12}" y="${y + 4}" fill="#64748b" font-size="10" font-family="'JetBrains Mono', monospace" text-anchor="end" font-weight="600">
        ${labelText}
      </text>
    `;
  }

  // Draw Bars & Interactive Elements
  history.forEach((d, idx) => {
    const val = d[activeMetric] || 0;
    const barH = Math.max(8, (val / maxVal) * chartHeight);
    const x = leftMargin + idx * spacing + (spacing - barWidth) / 2;
    const y = yBase - barH;
    const displayVal = val >= 1000 ? (val / 1000).toFixed(1) + 'k' : val;
    const isToday = d.day.includes('Today') || idx === history.length - 1;
    const pctOfGoal = Math.round((val / theme.target) * 100);

    svgInner += `
      <g class="bar-col-group" data-day="${d.day}" data-val="${val.toLocaleString()}" data-unit="${theme.unit}" data-pct="${pctOfGoal}" data-idx="${idx}">
        <!-- Semi-transparent full-height column track -->
        <rect class="bar-rect-track" x="${x}" y="${paddingTop}" width="${barWidth}" height="${chartHeight}" rx="10" fill="rgba(255, 255, 255, 0.025)" />

        <!-- Active Foreground Animated Bar -->
        <rect class="bar-rect-fg" 
              x="${x}" 
              y="${y}" 
              width="${barWidth}" 
              height="${barH}" 
              rx="10" 
              fill="url(#${theme.gradId})" 
              filter="url(#neonBarFilter)"
              style="animation-delay: ${idx * 0.06}s;">
        </rect>

        <!-- Top Number Pill Badge (Safely below top margin with ample headroom) -->
        <rect class="bar-val-badge" x="${x + (barWidth - 46) / 2}" y="${y - 24}" width="46" height="18" rx="6" fill="rgba(15, 23, 42, 0.85)" stroke="rgba(255, 255, 255, 0.1)"/>
        <text class="bar-val-text" x="${x + barWidth / 2}" y="${y - 11}" fill="#94a3b8" font-size="11" font-family="'JetBrains Mono', monospace" text-anchor="middle" font-weight="600">
          ${displayVal}
        </text>

        <!-- Day of Week Label -->
        <text class="bar-day-text" x="${x + barWidth / 2}" y="${yBase + 24}" fill="${isToday ? theme.glow : '#64748b'}" font-size="12" font-family="'Plus Jakarta Sans', sans-serif" text-anchor="middle" font-weight="${isToday ? '800' : '600'}">
          ${d.day.split(' ')[0]}
        </text>

        ${isToday ? `
          <!-- Glowing dot indicator for Today -->
          <circle cx="${x + barWidth / 2}" cy="${yBase + 34}" r="2.5" fill="${theme.glow}"/>
        ` : ''}
      </g>
    `;
  });

  svg.innerHTML = svgInner;

  // Attach Interactive Floating Tooltip Listeners
  if (tooltip) {
    const barGroups = svg.querySelectorAll('.bar-col-group');
    const svgWrap = document.querySelector('.chart-svg-wrap');

    barGroups.forEach(group => {
      group.addEventListener('mouseenter', (e) => {
        const day = group.dataset.day;
        const val = group.dataset.val;
        const unit = group.dataset.unit;
        const pct = group.dataset.pct;

        tooltip.innerHTML = `
          <div class="tooltip-day">${day}</div>
          <div class="tooltip-value">${val} <span style="font-size: 0.75rem; color: #94a3b8;">${unit}</span></div>
          <div class="tooltip-target">${pct}% of daily target</div>
        `;

        // Dim other bars to spotlight current bar
        barGroups.forEach(g => {
          if (g !== group) {
            g.style.opacity = '0.35';
            g.style.transition = 'opacity 0.2s';
          }
        });

        // Compute position inside .chart-svg-wrap
        const groupRect = group.getBoundingClientRect();
        const wrapRect = svgWrap.getBoundingClientRect();
        const xPos = groupRect.left - wrapRect.left + groupRect.width / 2;
        const yPos = groupRect.top - wrapRect.top;

        tooltip.style.left = `${xPos}px`;
        tooltip.style.top = `${yPos}px`;
        tooltip.classList.add('show');
      });

      group.addEventListener('mouseleave', () => {
        tooltip.classList.remove('show');
        barGroups.forEach(g => {
          g.style.opacity = '1';
        });
      });
    });
  }
}

function renderHeatmap() {
  const grid = document.getElementById('heatmapGrid');
  if (!grid) return;

  // Generate 28 mock days with realistic distribution
  const intensities = [
    2, 3, 1, 4, 3, 2, 4,
    3, 4, 2, 1, 3, 4, 2,
    4, 3, 4, 2, 3, 4, 1,
    2, 4, 3, 4, 4, 3, 4
  ];

  grid.innerHTML = intensities.map((lvl, index) => {
    const dayNum = index + 1;
    return `
      <div class="heat-cell heat-lvl-${lvl}" title="Day ${dayNum}: Intensity Level ${lvl}/4"></div>
    `;
  }).join('');
}
