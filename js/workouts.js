/**
 * Pulse Fitness Hub - Workouts & Interval Timer Engine
 */

// Predefined Workout Routines Library with Local Real Workout Photography
const ROUTINES = [
  { 
    id: 1, 
    name: 'Full-Body Core Shred', 
    category: 'HIIT', 
    duration: 25, 
    calories: 280, 
    difficulty: 'Intermediate', 
    icon: '⚡', 
    image: 'images/workouts/core.jpg',
    desc: 'High-intensity bodyweight intervals targeting abs, glutes, and cardiovascular endurance.' 
  },
  { 
    id: 2, 
    name: 'Upper Body Dumbbell Power', 
    category: 'Strength', 
    duration: 45, 
    calories: 360, 
    difficulty: 'Advanced', 
    icon: '🏋️', 
    image: 'images/workouts/upper.jpg',
    desc: 'Chest press, shoulder raises, dumbbell rows, and bicep burnout for hypertrophy.' 
  },
  { 
    id: 3, 
    name: '5K Tempo Pace Run', 
    category: 'Cardio', 
    duration: 30, 
    calories: 340, 
    difficulty: 'Intermediate', 
    icon: '🏃', 
    image: 'images/workouts/run.jpg',
    desc: 'Sustained aerobic intervals with negative split builds and high calorie burn.' 
  },
  { 
    id: 4, 
    name: 'Morning Spine & Hip Mobility', 
    category: 'Mobility', 
    duration: 20, 
    calories: 110, 
    difficulty: 'Beginner', 
    icon: '🧘', 
    image: 'images/workouts/mobility.jpg',
    desc: 'Gentle flow restoring hip flexor flexibility, spinal decompression, and joint longevity.' 
  },
  { 
    id: 5, 
    name: 'Leg Day Hypertrophy', 
    category: 'Strength', 
    duration: 50, 
    calories: 420, 
    difficulty: 'Advanced', 
    icon: '🔥', 
    image: 'images/workouts/legs.jpg',
    desc: 'Deep squats, Romanian deadlifts, Bulgarian split squats, and calf burnout.' 
  },
  { 
    id: 6, 
    name: 'Tabata Sprint Circuit', 
    category: 'HIIT', 
    duration: 16, 
    calories: 230, 
    difficulty: 'Expert', 
    icon: '⚡', 
    image: 'images/workouts/tabata.jpg',
    desc: 'Ultra-fast 20s all-out maximal burst followed by 10s recovery across 8 grueling rounds.' 
  }
];

// Web Audio API Synthesizer Engine for Workout Audio Cues
let audioCtx = null;
let isAudioMuted = false;

function initAudioContext() {
  try {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  } catch (err) {
    console.warn('[Pulse Audio] Audio initialization notice:', err);
  }
}

function playGymCue(cueType) {
  if (isAudioMuted) return;
  try {
    initAudioContext();
    if (!audioCtx) return;

    const t = audioCtx.currentTime;

    if (cueType === 'tick') {
      // 3, 2, 1 Countdown Beep: high, punchy 880Hz electronic pip
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, t);
      gain.gain.setValueAtTime(0.28, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.09);
    } else if (cueType === 'work') {
      // Energetic Rising Double-Chime on WORK start (660Hz -> 990Hz)
      [660, 990].forEach((freq, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'triangle';
        const start = t + idx * 0.11;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.32, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + 0.24);
      });
    } else if (cueType === 'rest') {
      // Soothing Descending Tone on REST start (780Hz -> 480Hz)
      [780, 480].forEach((freq, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        const start = t + idx * 0.12;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.24, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + 0.26);
      });
    } else if (cueType === 'victory') {
      // Triumphant 4-tone celebration arpeggio (C5 -> E5 -> G5 -> C6)
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        const start = t + idx * 0.13;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.35, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + 0.48);
      });
    } else if (cueType === 'click') {
      // Gentle subtle click on button tap
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.05);
    }
  } catch (e) {
    console.warn('[Pulse Audio] Audio cue note failed:', e);
  }
}

// Backward compatibility alias
function playBeep(freq = 660, duration = 0.15) {
  playGymCue('tick');
}

// Timer State
let timerConfig = {
  workTime: 30,
  restTime: 15,
  totalSets: 8
};

let currentSet = 1;
let currentPhase = 'WORK'; // 'WORK' or 'REST'
let secondsLeft = 30;
let timerInterval = null;
let isRunning = false;

document.addEventListener('DOMContentLoaded', () => {
  setupTimer();
  renderRoutines('all');
  setupCategoryFilters();
  renderWorkoutLog();
});

/* ==========================================================================
   Interval Timer Logic
   ========================================================================== */
function setupTimer() {
  const toggleBtn = document.getElementById('timerToggleBtn');
  const resetBtn = document.getElementById('timerResetBtn');
  const soundToggleBtn = document.getElementById('timerSoundToggleBtn');
  const presetPills = document.querySelectorAll('.preset-pill');

  updateTimerDisplay();

  // Sound Mute Toggle
  if (soundToggleBtn) {
    soundToggleBtn.addEventListener('click', () => {
      initAudioContext();
      isAudioMuted = !isAudioMuted;
      const icon = document.getElementById('timerSoundIcon');
      const label = document.getElementById('timerSoundLabel');
      if (isAudioMuted) {
        soundToggleBtn.classList.add('muted');
        soundToggleBtn.title = 'Sound is Muted (Click to Unmute)';
        if (icon) icon.textContent = '🔇';
        if (label) label.textContent = 'Muted';
        if (window.showToast) window.showToast('Workout audio cues muted 🔇');
      } else {
        soundToggleBtn.classList.remove('muted');
        soundToggleBtn.title = 'Sound is On (Click to Mute)';
        if (icon) icon.textContent = '🔊';
        if (label) label.textContent = 'Sound On';
        playGymCue('click');
        if (window.showToast) window.showToast('Workout audio cues enabled 🔊');
      }
    });
  }

  toggleBtn.addEventListener('click', () => {
    initAudioContext();
    if (isRunning) {
      pauseTimer();
    } else {
      startTimer();
    }
  });

  resetBtn.addEventListener('click', () => {
    initAudioContext();
    playGymCue('click');
    resetTimer();
  });

  presetPills.forEach(pill => {
    pill.addEventListener('click', () => {
      initAudioContext();
      playGymCue('click');
      presetPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');

      timerConfig.workTime = parseInt(pill.dataset.work, 10);
      timerConfig.restTime = parseInt(pill.dataset.rest, 10);
      timerConfig.totalSets = parseInt(pill.dataset.sets, 10);

      document.getElementById('workDurationText').textContent = `${timerConfig.workTime}s`;
      document.getElementById('restDurationText').textContent = `${timerConfig.restTime}s`;

      resetTimer();
    });
  });
}

function startTimer() {
  initAudioContext();
  isRunning = true;
  document.getElementById('timerToggleText').textContent = 'Pause';
  playGymCue('work'); // Rising start chime

  timerInterval = setInterval(() => {
    secondsLeft--;

    // Countdown 3, 2, 1 warning beeps and visual pulse
    const timerDisplayEl = document.getElementById('timerDisplay');
    if (secondsLeft <= 3 && secondsLeft > 0) {
      playGymCue('tick');
      if (timerDisplayEl) timerDisplayEl.classList.add('pulse-urgent');
    } else if (timerDisplayEl) {
      timerDisplayEl.classList.remove('pulse-urgent');
    }

    if (secondsLeft < 0) {
      if (timerDisplayEl) timerDisplayEl.classList.remove('pulse-urgent');
      // Transition Phase
      if (currentPhase === 'WORK') {
        if (currentSet >= timerConfig.totalSets) {
          finishTimerSession();
          return;
        }
        currentPhase = 'REST';
        secondsLeft = timerConfig.restTime;
        playGymCue('rest'); // Descending rest chime
      } else {
        currentSet++;
        currentPhase = 'WORK';
        secondsLeft = timerConfig.workTime;
        playGymCue('work'); // Back to work energetic tone
      }
    }
    updateTimerDisplay();
  }, 1000);
}

function pauseTimer() {
  isRunning = false;
  clearInterval(timerInterval);
  document.getElementById('timerToggleText').textContent = 'Resume';
  const timerDisplayEl = document.getElementById('timerDisplay');
  if (timerDisplayEl) timerDisplayEl.classList.remove('pulse-urgent');
}

function resetTimer() {
  pauseTimer();
  currentSet = 1;
  currentPhase = 'WORK';
  secondsLeft = timerConfig.workTime;
  document.getElementById('timerToggleText').textContent = 'Start Workout';
  const timerDisplayEl = document.getElementById('timerDisplay');
  if (timerDisplayEl) timerDisplayEl.classList.remove('pulse-urgent');
  updateTimerDisplay();
}

function finishTimerSession() {
  pauseTimer();
  playGymCue('victory'); // Triumphant victory arpeggio
  const totalMins = Math.max(1, Math.round(((timerConfig.workTime + timerConfig.restTime) * timerConfig.totalSets) / 60));
  const estCalories = totalMins * 11; // ~11 kcal/min for HIIT

  pulseStore.addWorkout({
    name: 'Completed HIIT Session',
    category: 'HIIT',
    duration: totalMins,
    calories: estCalories,
    icon: '⚡'
  });

  renderWorkoutLog();
  if (window.showToast) window.showToast(`🏆 HIIT Session Completed! +${estCalories} kcal burned 🔥`);
  resetTimer();
}

function updateTimerDisplay() {
  const m = Math.floor(secondsLeft / 60);
  const s = secondsLeft % 60;
  document.getElementById('timerDisplay').textContent = 
    `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;

  const phaseBadge = document.getElementById('timerPhase');
  phaseBadge.textContent = currentPhase;
  if (currentPhase === 'REST') {
    phaseBadge.classList.add('rest');
  } else {
    phaseBadge.classList.remove('rest');
  }

  document.getElementById('timerSetCount').textContent = `${currentSet} / ${timerConfig.totalSets}`;
}

/* ==========================================================================
   Routines Catalog & Logging
   ========================================================================== */
function setupCategoryFilters() {
  const filterBtns = document.querySelectorAll('.filter-btn');
  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderRoutines(btn.dataset.cat);
    });
  });
}

function renderRoutines(category) {
  const grid = document.getElementById('routinesGrid');
  const filtered = category === 'all' 
    ? ROUTINES 
    : ROUTINES.filter(r => r.category === category);

  grid.innerHTML = filtered.map(r => `
    <div class="routine-card" onclick="this.classList.toggle('touch-active')">
      <div class="routine-card-bg" style="background-image: url('${r.image}');"></div>
      <div class="routine-card-overlay">
        <div class="routine-card-header">
          <span class="routine-category-badge">${r.category}</span>
          <span class="routine-difficulty-badge">${r.difficulty}</span>
        </div>
        <div class="routine-card-bottom">
          <h3 class="routine-card-title">${r.name}</h3>
          <div class="routine-hover-details">
            <p class="routine-card-desc">${r.desc}</p>
            <div class="routine-card-meta-row">
              <span>⏱️ <strong>${r.duration} mins</strong></span>
              <span style="color: #f59e0b;">🔥 <strong>~${r.calories} kcal</strong></span>
            </div>
            <button class="routine-card-btn" onclick="event.stopPropagation(); logRoutine(${r.id});">
              <span>Log Completed ⚡</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `).join('');
}

window.logRoutine = function(routineId) {
  const routine = ROUTINES.find(r => r.id === routineId);
  if (!routine) return;

  pulseStore.addWorkout({
    name: routine.name,
    category: routine.category,
    duration: routine.duration,
    calories: routine.calories,
    icon: routine.icon
  });

  renderWorkoutLog();
  showToast(`Logged "${routine.name}" (+${routine.calories} kcal)`);
};

function renderWorkoutLog() {
  const container = document.getElementById('fullWorkoutLog');
  const data = pulseStore.getData();

  if (!data.workouts || data.workouts.length === 0) {
    container.innerHTML = '<p style="color: var(--text-subtle); padding: 14px 0;">No workouts in log yet.</p>';
    return;
  }

  container.innerHTML = data.workouts.map(w => `
    <div class="activity-item">
      <div class="activity-meta">
        <div class="activity-icon" style="background: rgba(139, 92, 246, 0.15);">${w.icon || '⚡'}</div>
        <div>
          <div class="activity-title">${w.name}</div>
          <div class="activity-time">${w.time} • ${w.category} • ${w.duration} mins</div>
        </div>
      </div>
      <div class="activity-stat">+${w.calories} kcal</div>
    </div>
  `).join('');
}
