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

const ROUTINE_GUIDES = {
  "1": {
    "muscles": "Core, chest, shoulders, glutes and legs",
    "equipment": "Exercise mat (optional)",
    "steps": [
      "Warm up with marching, arm circles and bodyweight squats for 5 minutes.",
      "Do bodyweight squats for 40 seconds, keeping knees in line with toes.",
      "Do controlled push-ups for 40 seconds; use an incline or knee variation if needed.",
      "Do mountain climbers for 40 seconds while keeping hips steady.",
      "Hold a forearm plank for up to 40 seconds without letting your lower back sag.",
      "Rest for 60 seconds and repeat at a controlled pace.",
      "Finish with 3-5 minutes of easy walking and gentle stretching."
    ],
    "mistakes": [
      "Rushing repetitions and losing control.",
      "Letting hips sag during push-ups or planks.",
      "Holding your breath."
    ],
    "plan": "Begin with 2 rounds. Build up to 3 as your form improves."
  },
  "2": {
    "muscles": "Chest, shoulders, upper back and biceps",
    "equipment": "Dumbbells and a stable bench or exercise mat",
    "steps": [
      "Warm up your shoulders and upper body for 5 minutes.",
      "Dumbbell floor or bench press: 3 sets of 8-12 controlled repetitions.",
      "Shoulder press: 2-3 sets of 8-10 repetitions.",
      "One-arm dumbbell row: 3 sets of 10 repetitions per side.",
      "Dumbbell biceps curl: 2 sets of 10-12 repetitions.",
      "Rest 60-90 seconds between sets and use a weight you can control.",
      "Finish with gentle chest, shoulder and arm stretches."
    ],
    "mistakes": [
      "Swinging weights to finish a repetition.",
      "Arching the lower back during presses.",
      "Using weights that make you lose control."
    ],
    "plan": "Start with light-to-moderate weights and maintain good form."
  },
  "3": {
    "muscles": "Heart and lungs, glutes, calves and leg muscles",
    "equipment": "Running shoes and a safe, level route",
    "steps": [
      "Walk briskly or jog easily for 5 minutes.",
      "Run at a comfortably hard pace for 5 minutes; you should still be able to say a short sentence.",
      "Jog easily for 2 minutes.",
      "Repeat the 5-minute run and 2-minute easy jog two more times.",
      "Cool down with 5 minutes of easy walking.",
      "Use walk-jog intervals if you are new to running."
    ],
    "mistakes": [
      "Starting too fast.",
      "Taking very long strides.",
      "Skipping the warm-up or cool-down."
    ],
    "plan": "Keep the effort controlled rather than sprinting. Reduce intervals if 30 minutes is too much."
  },
  "4": {
    "muscles": "Hips, glutes, upper back and trunk-supporting muscles",
    "equipment": "Exercise mat (optional)",
    "steps": [
      "Cat-cow: slowly round and extend your back for 8 repetitions.",
      "Half-kneeling hip-flexor stretch: hold 20-30 seconds per side without forcing it.",
      "Side-lying thoracic rotation: do 6-8 slow repetitions per side.",
      "Glute bridges: do 10-12 repetitions, lifting only as high as feels comfortable.",
      "Rest in child's pose or another comfortable position for 20-30 seconds.",
      "Repeat once, staying within a comfortable range."
    ],
    "mistakes": [
      "Forcing a stretch or bouncing.",
      "Moving quickly instead of breathing steadily.",
      "Continuing through sharp or increasing pain."
    ],
    "plan": "Move gently and keep every repetition comfortable. Skip any uncomfortable movement."
  },
  "5": {
    "muscles": "Quadriceps, hamstrings, glutes and calves",
    "equipment": "Dumbbells (optional) and a stable exercise surface",
    "steps": [
      "Warm up for 5-8 minutes with brisk walking and easy bodyweight squats.",
      "Squats: 3 sets of 8-10 repetitions, keeping feet planted.",
      "Romanian deadlift: 3 sets of 8-10 repetitions with a light weight and neutral back.",
      "Supported split squats: 2 sets of 8 repetitions per leg.",
      "Standing calf raises: 3 sets of 12-15 repetitions.",
      "Rest 60-90 seconds between sets and reduce weight if form changes.",
      "Cool down with easy walking and gentle leg stretches."
    ],
    "mistakes": [
      "Allowing knees to collapse inward.",
      "Rounding the back during the hip hinge.",
      "Adding weight before the movement is controlled."
    ],
    "plan": "Start with bodyweight or light weights. Increase resistance gradually."
  },
  "6": {
    "muscles": "Legs, glutes and cardiovascular system",
    "equipment": "Clear, level running area and supportive shoes",
    "steps": [
      "Warm up for 8-10 minutes with brisk walking, easy jogging and dynamic leg movements.",
      "Move quickly for 20 seconds at a challenging but controlled pace.",
      "Recover by walking slowly for 10 seconds.",
      "Repeat for up to 8 rounds.",
      "Walk easily for 5 minutes to cool down.",
      "If sprinting is unfamiliar, use a fast walk or gentle jog instead."
    ],
    "mistakes": [
      "Starting at maximum speed before warming up.",
      "Sprinting on slippery or uneven ground.",
      "Continuing when running form breaks down."
    ],
    "plan": "This is advanced. Begin with fewer rounds; do not make every effort an all-out sprint."
  }
};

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

function escapeHtml(text) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  return String(text ?? '').replace(/[&<>"']/g, m => map[m]);
}

document.addEventListener('pulse:page-activated', (event) => {
  if (event.detail?.page !== 'workouts.html') return;
  setupTimer();
  setupCategoryFilters();
  setupCustomWorkouts();
  const activeFilter = document.querySelector('.filter-btn.active');
  renderRoutines(activeFilter?.dataset.cat || 'all');
  renderCustomWorkouts();
  renderWorkoutLog();
});

document.addEventListener('pulse:page-ready-workouts', () => {
  setupTimer();
  renderRoutines('all');
  setupCategoryFilters();
  setupCustomWorkouts();
  renderCustomWorkouts();
  renderWorkoutLog();

  window.addEventListener('pulse:data-updated', () => {
    renderCustomWorkouts();
    renderWorkoutLog();
  });
});

function setupTimer() {
  const toggleBtn = document.getElementById('timerToggleBtn');
  const resetBtn = document.getElementById('timerResetBtn');
  const soundToggleBtn = document.getElementById('timerSoundToggleBtn');
  const presetPills = document.querySelectorAll('.preset-pill');

  updateTimerDisplay();

  // Sound Mute Toggle
  if (soundToggleBtn && !soundToggleBtn.dataset.pulseBound) {
    soundToggleBtn.dataset.pulseBound = 'true';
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

  if (toggleBtn && !toggleBtn.dataset.pulseBound) {
    toggleBtn.dataset.pulseBound = 'true';
    toggleBtn.addEventListener('click', () => {
    initAudioContext();
    if (isRunning) {
      pauseTimer();
    } else {
      startTimer();
    }
    });
  }

  if (resetBtn && !resetBtn.dataset.pulseBound) {
    resetBtn.dataset.pulseBound = 'true';
    resetBtn.addEventListener('click', () => {
    initAudioContext();
    playGymCue('click');
    resetTimer();
    });
  }

  presetPills.forEach(pill => {
    if (pill.dataset.pulseBound) return;
    pill.dataset.pulseBound = 'true';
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

async function finishTimerSession() {
  pauseTimer();
  playGymCue('victory'); // Triumphant victory arpeggio
  const totalMins = Math.max(1, Math.round(((timerConfig.workTime + timerConfig.restTime) * timerConfig.totalSets) / 60));
  const estCalories = totalMins * 11; // ~11 kcal/min for HIIT

  try {
    await pulseStore.addWorkout({
      name: 'Completed HIIT Session',
      category: 'HIIT',
      duration: totalMins,
      calories: estCalories,
      icon: '⚡'
    });
    renderWorkoutLog();
    if (window.showToast) window.showToast(`🏆 HIIT Session Completed! +${estCalories} kcal burned 🔥`);
  } catch (err) {
    if (window.showToast) window.showToast(err.message || 'Could not save workout session.');
  }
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

function setupCategoryFilters() {
  const filterBtns = document.querySelectorAll('.filter-btn');
  filterBtns.forEach(btn => {
    if (btn.dataset.pulseBound) return;
    btn.dataset.pulseBound = 'true';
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
            <button type="button" class="routine-guide-btn" onclick="event.stopPropagation(); showRoutineGuide(${r.id});">
              <span>How to Perform</span>
            </button>
            <button class="routine-card-btn" onclick="event.stopPropagation(); logRoutine(${r.id});">
              <span>Log Completed ⚡</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `).join('');
}

window.showRoutineGuide = function(routineId) {
  const routine = ROUTINES.find(item => item.id === Number(routineId));
  const guide = ROUTINE_GUIDES[Number(routineId)];
  const dialog = document.getElementById('routineGuideDialog');
  const content = document.getElementById('routineGuideContent');
  const title = document.getElementById('routineGuideTitle');
  if (!routine || !guide || !dialog || !content) return;
  if (!dialog.dataset.pulseScrollLockBound) {
    dialog.dataset.pulseScrollLockBound = 'true';
    dialog.addEventListener('close', () => document.body.classList.remove('routine-guide-open'));
  }
  title.textContent = routine.name;
  content.innerHTML = '<p class="routine-guide-summary">' + escapeHtml(routine.desc) + '</p>' +
    '<div class="routine-guide-facts"><p><strong>Target muscles</strong><span>' + escapeHtml(guide.muscles) + '</span></p>' +
    '<p><strong>Equipment</strong><span>' + escapeHtml(guide.equipment) + '</span></p>' +
    '<p><strong>Duration</strong><span>' + Number(routine.duration) + ' minutes - ' + escapeHtml(routine.difficulty) + '</span></p></div>' +
    '<h3>Step-by-step instructions</h3><ol>' + guide.steps.map(step => '<li>' + escapeHtml(step) + '</li>').join('') + '</ol>' +
    '<h3>Common mistakes to avoid</h3><ul>' + guide.mistakes.map(item => '<li>' + escapeHtml(item) + '</li>').join('') + '</ul>' +
    '<p class="routine-guide-plan"><strong>Suggested plan:</strong> ' + escapeHtml(guide.plan) + '</p>' +
    '<p class="routine-guide-safety">Stop if you feel sharp pain, dizziness or unusual discomfort. Adjust the routine to your fitness level.</p>';
  if (!dialog.open) {
    document.body.classList.add('routine-guide-open');
    dialog.showModal();
  }
};
window.logRoutine = async function(routineId) {
  const routine = ROUTINES.find(r => r.id === routineId);
  if (!routine) return;

  try {
    await pulseStore.addWorkout({
      name: routine.name,
      category: routine.category,
      duration: routine.duration,
      calories: routine.calories,
      icon: routine.icon
    });
    renderWorkoutLog();
    showToast(`Logged "${routine.name}" (+${routine.calories} kcal)`);
  } catch (err) {
    showToast(err.message || 'Could not log routine. Please try again.');
  }
};

window.deleteWorkoutEntry = async function(id) {
  if (!confirm('Remove this workout from your log?')) return;
  try {
    await pulseStore.deleteWorkout(id);
    renderWorkoutLog();
    showToast('Workout removed.');
  } catch (err) {
    showToast(err.message || 'Could not remove workout.');
  }
};

function setupCustomWorkouts() {
  const form = document.getElementById('customWorkoutForm');
  if (!form) return;

  if (form.dataset.pulseBound) return;
  form.dataset.pulseBound = 'true';
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('customWorkoutName').value.trim();
    const category = document.getElementById('customWorkoutCategory').value;
    const duration = parseInt(document.getElementById('customWorkoutDuration').value, 10) || 20;
    const calories = parseInt(document.getElementById('customWorkoutCalories').value, 10) || 200;

    const iconMap = { HIIT: '⚡', Strength: '🏋️', Cardio: '🏃', Mobility: '🧘' };
    try {
      await pulseStore.saveCustomWorkout({
        name,
        category,
        duration,
        calories,
        icon: iconMap[category] || '⚡'
      });
      form.reset();
      document.getElementById('customWorkoutDuration').value = '20';
      document.getElementById('customWorkoutCalories').value = '200';
      renderCustomWorkouts();
      showToast(`Saved custom workout "${name}"!`);
    } catch (err) {
      showToast(err.message || 'Could not save custom workout.');
    }
  });
}

window.logCustomWorkout = async function(id) {
  const list = pulseStore.getCustomWorkouts() || [];
  const w = list.find(item => String(item.id) === String(id));
  if (!w) return;
  try {
    await pulseStore.addWorkout({
      name: w.name,
      category: w.category,
      duration: w.duration,
      calories: w.calories,
      icon: w.icon || '⚡',
      exercises: w.exercises || []
    });
    renderWorkoutLog();
    showToast(`Logged "${w.name}" (+${w.calories} kcal)`);
  } catch (err) {
    showToast(err.message || 'Could not log custom workout.');
  }
};

window.removeCustomWorkout = async function(id) {
  if (!confirm('Delete this custom workout template?')) return;
  try {
    await pulseStore.deleteCustomWorkout(id);
    renderCustomWorkouts();
    showToast('Custom workout deleted.');
  } catch (err) {
    showToast(err.message || 'Could not delete custom workout.');
  }
};

function renderCustomWorkouts() {
  const container = document.getElementById('customWorkoutsList');
  if (!container) return;

  const list = pulseStore.getCustomWorkouts() || [];
  if (list.length === 0) {
    container.innerHTML = '<p style="color: var(--text-subtle); padding: 8px 0;">No custom workouts saved yet. Create your first template above!</p>';
    return;
  }

  container.innerHTML = list.map(w => `
    <div class="activity-item">
      <div class="activity-meta">
        <div class="activity-icon" style="background: rgba(6, 182, 212, 0.15);">${escapeHtml(w.icon || '⚡')}</div>
        <div>
          <div class="activity-title">${escapeHtml(w.name)}</div>
          <div class="activity-time">${escapeHtml(w.category)} • ${Number(w.duration)} mins • ~${Number(w.calories)} kcal</div>
        </div>
      </div>
      <div style="display:flex; align-items:center; gap:8px;">
        <button type="button" class="btn btn-primary btn-sm" onclick="logCustomWorkout(${JSON.stringify(String(w.id))})">Log</button>
        <button type="button" class="btn btn-sm" style="background:rgba(244,63,94,0.15);color:#f43f5e;border:1px solid rgba(244,63,94,0.3);padding:4px 10px;" onclick="removeCustomWorkout(${JSON.stringify(String(w.id))})" title="Delete template">✕</button>
      </div>
    </div>
  `).join('');
}

function renderWorkoutLog() {
  const container = document.getElementById('fullWorkoutLog');
  if (!container) return;
  const data = pulseStore.getData();

  if (!data.workouts || data.workouts.length === 0) {
    container.innerHTML = '<p style="color: var(--text-subtle); padding: 14px 0;">No workouts logged yet. Start the timer or log a routine above!</p>';
    return;
  }

  container.innerHTML = data.workouts.map(w => {
    const dateBadge = w.date ? `${escapeHtml(w.date)} • ` : '';
    return `
      <div class="activity-item">
        <div class="activity-meta">
          <div class="activity-icon" style="background: rgba(139, 92, 246, 0.15);">${escapeHtml(w.icon || '⚡')}</div>
          <div>
            <div class="activity-title">${escapeHtml(w.name)}</div>
            <div class="activity-time">${dateBadge}${escapeHtml(w.time || '')} • ${escapeHtml(w.category)} • ${Number(w.duration)} mins</div>
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:10px;">
          <div class="activity-stat">+${Number(w.calories)} kcal</div>
          <button type="button" class="delete-meal-btn" style="background:transparent;border:none;color:#94a3b8;cursor:pointer;font-size:0.95rem;" onclick="deleteWorkoutEntry(${JSON.stringify(String(w.id))})" title="Delete workout">✕</button>
        </div>
      </div>
    `;
  }).join('');
}
