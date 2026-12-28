/**
 * Pulse Fitness Hub - Nutrition & Macro Tracker Controller
 * Features: Smart Auto-Calculation, Food Database & Custom Food Memory
 */

// Comprehensive built-in nutrition database (macros at baseQty)
const FOOD_DATABASE = [
  // High Protein Meats & Seafood
  { name: 'Chicken Breast (Cooked)', baseQty: 100, unit: 'g', calories: 165, protein: 31, carbs: 0, fat: 3.6 },
  { name: 'Chicken Thigh (Cooked)', baseQty: 100, unit: 'g', calories: 209, protein: 26, carbs: 0, fat: 11 },
  { name: 'Eggs (Whole)', baseQty: 1, unit: 'pcs', calories: 72, protein: 6.3, carbs: 0.4, fat: 5 },
  { name: 'Egg Whites', baseQty: 1, unit: 'pcs', calories: 17, protein: 3.6, carbs: 0.2, fat: 0.1 },
  { name: 'Boiled Egg (Large)', baseQty: 1, unit: 'pcs', calories: 74, protein: 6.3, carbs: 0.5, fat: 5.3 },
  { name: 'Salmon Fillet (Cooked)', baseQty: 100, unit: 'g', calories: 206, protein: 22, carbs: 0, fat: 12 },
  { name: 'Tuna (Canned in Water)', baseQty: 100, unit: 'g', calories: 116, protein: 26, carbs: 0, fat: 1 },
  { name: 'Shrimp / Prawns (Cooked)', baseQty: 100, unit: 'g', calories: 99, protein: 24, carbs: 0.2, fat: 0.3 },
  { name: 'Lean Ground Beef (90/10)', baseQty: 100, unit: 'g', calories: 217, protein: 26, carbs: 0, fat: 12 },
  { name: 'Ground Turkey (Lean)', baseQty: 100, unit: 'g', calories: 189, protein: 27, carbs: 0, fat: 8 },

  // Dairy & Vegetarian Protein
  { name: 'Whey Protein Powder', baseQty: 1, unit: 'scoops', calories: 120, protein: 24, carbs: 3, fat: 1.5 },
  { name: 'Paneer (Cottage Cheese)', baseQty: 100, unit: 'g', calories: 296, protein: 18, carbs: 4, fat: 22 },
  { name: 'Tofu (Firm)', baseQty: 100, unit: 'g', calories: 144, protein: 17, carbs: 3, fat: 8.5 },
  { name: 'Greek Yogurt (Plain 0%)', baseQty: 100, unit: 'g', calories: 59, protein: 10, carbs: 3.6, fat: 0.4 },
  { name: 'Cottage Cheese (Low Fat)', baseQty: 100, unit: 'g', calories: 86, protein: 12, carbs: 3.4, fat: 1 },
  { name: 'Whole Milk', baseQty: 100, unit: 'ml', calories: 61, protein: 3.2, carbs: 4.8, fat: 3.3 },
  { name: 'Skimmed Milk', baseQty: 100, unit: 'ml', calories: 35, protein: 3.4, carbs: 5, fat: 0.1 },
  { name: 'Soy Chunks (Soya Vadi)', baseQty: 100, unit: 'g', calories: 345, protein: 52, carbs: 33, fat: 0.5 },
  { name: 'Cheddar Cheese', baseQty: 100, unit: 'g', calories: 403, protein: 25, carbs: 1.3, fat: 33 },

  // Legumes, Lentils & Dal
  { name: 'Boiled Dal / Yellow Lentils', baseQty: 100, unit: 'g', calories: 116, protein: 9, carbs: 20, fat: 0.4 },
  { name: 'Boiled Chickpeas (Chana)', baseQty: 100, unit: 'g', calories: 164, protein: 8.9, carbs: 27, fat: 2.6 },
  { name: 'Boiled Kidney Beans (Rajma)', baseQty: 100, unit: 'g', calories: 127, protein: 8.7, carbs: 23, fat: 0.5 },
  { name: 'Black Beans (Cooked)', baseQty: 100, unit: 'g', calories: 132, protein: 8.9, carbs: 24, fat: 0.5 },
  { name: 'Edamame (Boiled)', baseQty: 100, unit: 'g', calories: 122, protein: 11, carbs: 10, fat: 5 },

  // Grains & Carbs
  { name: 'Rolled Oats (Dry)', baseQty: 100, unit: 'g', calories: 389, protein: 16.9, carbs: 66, fat: 6.9 },
  { name: 'White Rice (Cooked)', baseQty: 100, unit: 'g', calories: 130, protein: 2.7, carbs: 28, fat: 0.3 },
  { name: 'Brown Rice (Cooked)', baseQty: 100, unit: 'g', calories: 111, protein: 2.6, carbs: 23, fat: 0.9 },
  { name: 'Roti / Chapati (Whole Wheat)', baseQty: 1, unit: 'pcs', calories: 120, protein: 3.5, carbs: 20, fat: 2.5 },
  { name: 'Whole Wheat Bread', baseQty: 1, unit: 'pcs', calories: 75, protein: 3.5, carbs: 13, fat: 1 },
  { name: 'Quinoa (Cooked)', baseQty: 100, unit: 'g', calories: 120, protein: 4.4, carbs: 21.3, fat: 1.9 },
  { name: 'Sweet Potato (Baked/Boiled)', baseQty: 100, unit: 'g', calories: 86, protein: 1.6, carbs: 20, fat: 0.1 },
  { name: 'Potato (Boiled)', baseQty: 100, unit: 'g', calories: 87, protein: 1.9, carbs: 20, fat: 0.1 },
  { name: 'Pasta (Cooked)', baseQty: 100, unit: 'g', calories: 158, protein: 5.8, carbs: 31, fat: 0.9 },

  // Nuts, Seeds & Spreads
  { name: 'Peanut Butter', baseQty: 100, unit: 'g', calories: 588, protein: 25, carbs: 20, fat: 50 },
  { name: 'Almonds (Raw)', baseQty: 100, unit: 'g', calories: 579, protein: 21, carbs: 22, fat: 49 },
  { name: 'Walnuts', baseQty: 100, unit: 'g', calories: 654, protein: 15, carbs: 14, fat: 65 },
  { name: 'Chia Seeds', baseQty: 100, unit: 'g', calories: 486, protein: 16.5, carbs: 42, fat: 31 },
  { name: 'Flax Seeds', baseQty: 100, unit: 'g', calories: 534, protein: 18, carbs: 29, fat: 42 },
  { name: 'Avocado', baseQty: 100, unit: 'g', calories: 160, protein: 2, carbs: 8.5, fat: 14.7 },

  // Fruits & Vegetables
  { name: 'Banana', baseQty: 1, unit: 'pcs', calories: 105, protein: 1.3, carbs: 27, fat: 0.4 },
  { name: 'Apple', baseQty: 1, unit: 'pcs', calories: 95, protein: 0.5, carbs: 25, fat: 0.3 },
  { name: 'Broccoli (Cooked)', baseQty: 100, unit: 'g', calories: 35, protein: 2.4, carbs: 7.2, fat: 0.4 },
  { name: 'Spinach (Cooked)', baseQty: 100, unit: 'g', calories: 23, protein: 3, carbs: 3.8, fat: 0.3 }
];

const CUSTOM_FOODS_KEY = 'pulse_custom_foods_v1';

function getCustomFoods() {
  try {
    const raw = localStorage.getItem(CUSTOM_FOODS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveCustomFood(food) {
  const list = getCustomFoods();
  const existingIdx = list.findIndex(f => f.name.toLowerCase() === food.name.toLowerCase());
  if (existingIdx >= 0) {
    list[existingIdx] = food;
  } else {
    list.unshift(food);
  }
  try {
    localStorage.setItem(CUSTOM_FOODS_KEY, JSON.stringify(list));
  } catch (e) {
    console.warn('Could not save custom food to localStorage', e);
  }
}

function getAllFoods() {
  const remoteFoods = window.pulseStore && typeof pulseStore.getRemoteCustomFoods === 'function'
    ? pulseStore.getRemoteCustomFoods()
    : null;
  if (Array.isArray(remoteFoods)) {
    return [...remoteFoods, ...FOOD_DATABASE];
  }
  return [...getCustomFoods(), ...FOOD_DATABASE];
}

// Current active food for dynamic scaling & selected diary date
let currentSelectedFood = null;
let selectedNutritionDate = '';

document.addEventListener('pulse:page-activated', (event) => {
  if (event.detail?.page !== 'nutrition.html') return;
  renderNutritionView();
});

document.addEventListener('pulse:page-ready-nutrition', () => {
  selectedNutritionDate = pulseStore.getTodayDateString();
  setupNutritionDatePicker();
  renderNutritionView();
  setupMealForm();
  setupPresetQuickFill();
  setupSmartFoodCalculator();

  window.addEventListener('pulse:data-updated', () => {
    renderNutritionView();
  });
});

function setupNutritionDatePicker() {
  const picker = document.getElementById('nutritionDatePicker');
  if (!picker) return;
  const todayStr = pulseStore.getTodayDateString();
  picker.value = selectedNutritionDate;
  picker.max = todayStr;
  picker.addEventListener('change', async (e) => {
    if (!e.target.value) return;
    selectedNutritionDate = e.target.value;
    updateDiaryHeading();
    if (pulseStore.isRemoteActive && pulseStore.isRemoteActive()) {
      await pulseStore.fetchMealsForDate(selectedNutritionDate);
    }
    renderNutritionView();
  });
}

function updateDiaryHeading() {
  const heading = document.getElementById('diaryHeadingText');
  if (!heading) return;
  const todayStr = pulseStore.getTodayDateString();
  heading.textContent = selectedNutritionDate === todayStr
    ? "Today's Food Diary"
    : `Food Diary (${selectedNutritionDate})`;
}

function renderNutritionView() {
  const data = pulseStore.getData();
  const goals = data.goals || {};
  const meals = (typeof pulseStore.getMealsForDate === 'function')
    ? pulseStore.getMealsForDate(selectedNutritionDate)
    : (data.meals || []);

  // Calculate totals strictly from saved food entries
  let totalCal = 0;
  let totalProtein = 0;
  let totalCarbs = 0;
  let totalFat = 0;

  meals.forEach(m => {
    totalCal += Number(m.calories) || 0;
    totalProtein += Number(m.protein) || 0;
    totalCarbs += Number(m.carbs) || 0;
    totalFat += Number(m.fat) || 0;
  });

  totalCal = Math.round(totalCal);
  totalProtein = Math.round(totalProtein * 10) / 10;
  totalCarbs = Math.round(totalCarbs * 10) / 10;
  totalFat = Math.round(totalFat * 10) / 10;

  // Target macros from MySQL fitness_goals (or defaults in guest mode)
  const targetCal = Number(goals.caloriesIntake || goals.calories) || 2200;
  const targetP = Number(goals.protein) || 150;
  const targetC = Number(goals.carbs) || 220;
  const targetF = Number(goals.fat) || 65;

  const targetCalEl = document.getElementById('targetCaloriesText');
  const targetPEl = document.getElementById('targetProteinText');
  const targetCEl = document.getElementById('targetCarbsText');
  const targetFEl = document.getElementById('targetFatText');
  if (targetCalEl) targetCalEl.textContent = targetCal.toLocaleString();
  if (targetPEl) targetPEl.textContent = targetP;
  if (targetCEl) targetCEl.textContent = targetC;
  if (targetFEl) targetFEl.textContent = targetF;

  document.getElementById('totalConsumedCalories').textContent = totalCal.toLocaleString();
  document.getElementById('totalProtein').textContent = totalProtein;
  document.getElementById('totalCarbs').textContent = totalCarbs;
  document.getElementById('totalFat').textContent = totalFat;

  document.getElementById('barProtein').style.width = `${Math.min(100, Math.round((totalProtein / targetP) * 100))}%`;
  document.getElementById('barCarbs').style.width = `${Math.min(100, Math.round((totalCarbs / targetC) * 100))}%`;
  document.getElementById('barFat').style.width = `${Math.min(100, Math.round((totalFat / targetF) * 100))}%`;

  updateDiaryHeading();
  renderGroupedDiary(meals);
}

function renderGroupedDiary(meals) {
  const container = document.getElementById('mealDiaryContainer');
  if (!container) return;
  if (meals.length === 0) {
    container.innerHTML = '<p style="color: var(--text-subtle); padding: 16px 0;">No meals logged yet for this date.</p>';
    return;
  }

  const categories = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
  let html = '';

  categories.forEach(cat => {
    const categoryMeals = meals.filter(m => m.type === cat);
    if (categoryMeals.length > 0) {
      const catCalories = Math.round(categoryMeals.reduce((acc, cur) => acc + (Number(cur.calories) || 0), 0));
      let catIcon = '🥐';
      if (cat === 'Lunch') catIcon = '🥗';
      if (cat === 'Dinner') catIcon = '🍲';
      if (cat === 'Snack') catIcon = '🍏';

      html += `
        <div class="meal-category-block">
          <div class="meal-category-title">
            <span>${catIcon} ${cat}</span>
            <span style="font-size: 0.78rem; color: var(--accent-orange); font-family: var(--font-mono); font-weight: 600;">
              ${catCalories} kcal
            </span>
          </div>
          <div class="activity-list">
            ${categoryMeals.map(m => {
              const servingLabel = m.servingQty ? `${m.servingQty} ${escapeHtml(m.servingUnit || 'serving')} • ` : '';
              return `
              <div class="activity-item">
                <div class="activity-meta">
                  <div>
                    <div class="activity-title">${escapeHtml(m.name)}</div>
                    <div class="activity-time">
                      ${servingLabel}${escapeHtml(m.time || '')} • P: ${Number(m.protein) || 0}g | C: ${Number(m.carbs) || 0}g | F: ${Number(m.fat) || 0}g
                    </div>
                  </div>
                </div>
                <div style="display: flex; align-items: center; gap: 10px;">
                  <span class="activity-stat" style="color: #f59e0b;">${Number(m.calories) || 0} kcal</span>
                  <button type="button" class="delete-meal-btn" style="color:#38bdf8;" onclick="startEditMealItem(${JSON.stringify(String(m.id))})" title="Edit item">✎</button>
                  <button type="button" class="delete-meal-btn" onclick="deleteMealItem(${JSON.stringify(String(m.id))})" title="Remove item">✕</button>
                </div>
              </div>
            `;
            }).join('')}
          </div>
        </div>
      `;
    }
  });

  container.innerHTML = html;
}

window.startEditMealItem = function(id) {
  const meals = pulseStore.getMealsForDate(selectedNutritionDate) || [];
  const meal = meals.find(m => String(m.id) === String(id));
  if (!meal) return;

  document.getElementById('editingMealId').value = String(meal.id);
  document.getElementById('mealNameInput').value = meal.name || '';
  document.getElementById('mealTypeSelect').value = meal.type || 'Breakfast';
  document.getElementById('mealPortionQty').value = meal.servingQty || 1;
  const unitSel = document.getElementById('mealPortionUnit');
  if ([...unitSel.options].some(o => o.value === meal.servingUnit)) {
    unitSel.value = meal.servingUnit;
  }
  document.getElementById('mealCalInput').value = meal.calories ?? 0;
  document.getElementById('mealProteinInput').value = meal.protein ?? 0;
  document.getElementById('mealCarbsInput').value = meal.carbs ?? 0;
  document.getElementById('mealFatInput').value = meal.fat ?? 0;

  const submitBtn = document.getElementById('mealSubmitBtn');
  const cancelBtn = document.getElementById('cancelEditMealBtn');
  if (submitBtn) submitBtn.textContent = 'Save Changes';
  if (cancelBtn) cancelBtn.style.display = 'inline-flex';
  currentSelectedFood = null;
  document.getElementById('mealNameInput').focus();
};

function clearMealEditMode() {
  const editInput = document.getElementById('editingMealId');
  const submitBtn = document.getElementById('mealSubmitBtn');
  const cancelBtn = document.getElementById('cancelEditMealBtn');
  if (editInput) editInput.value = '';
  if (submitBtn) submitBtn.textContent = 'Add to Daily Log';
  if (cancelBtn) cancelBtn.style.display = 'none';
}

window.deleteMealItem = async function(id) {
  try {
    await pulseStore.deleteMeal(id, selectedNutritionDate);
    if (document.getElementById('editingMealId')?.value === String(id)) {
      clearMealEditMode();
    }
    renderNutritionView();
    showToast('Meal item removed');
  } catch (err) {
    showToast(err.message || 'Could not remove meal item.');
  }
};

/* ==========================================================================
   Smart Food Database & Live Autocomplete Calculator
   ========================================================================== */
function setupSmartFoodCalculator() {
  const nameInput = document.getElementById('mealNameInput');
  const suggestionsBox = document.getElementById('foodSuggestions');
  const qtyInput = document.getElementById('mealPortionQty');
  const unitSelect = document.getElementById('mealPortionUnit');
  const autoPill = document.getElementById('autoCalcPill');

  const calInput = document.getElementById('mealCalInput');
  const proteinInput = document.getElementById('mealProteinInput');
  const carbsInput = document.getElementById('mealCarbsInput');
  const fatInput = document.getElementById('mealFatInput');

  // Live filter as user types
  nameInput.addEventListener('input', () => {
    const query = nameInput.value.trim().toLowerCase();

    // If query was cleared or doesn't match selected food, clear selection
    if (currentSelectedFood && !currentSelectedFood.name.toLowerCase().includes(query)) {
      currentSelectedFood = null;
      autoPill.style.display = 'none';
    }

    if (!query) {
      suggestionsBox.classList.remove('active');
      suggestionsBox.innerHTML = '';
      return;
    }

    const allFoods = getAllFoods();
    const matches = allFoods.filter(f => f.name.toLowerCase().includes(query)).slice(0, 7);

    renderSuggestions(matches, query);
  });

  // Close dropdown on click outside
  document.addEventListener('click', (e) => {
    if (!nameInput.contains(e.target) && !suggestionsBox.contains(e.target)) {
      suggestionsBox.classList.remove('active');
    }
  });

  // Re-open if clicking into non-empty input
  nameInput.addEventListener('focus', () => {
    const query = nameInput.value.trim().toLowerCase();
    if (query) {
      const allFoods = getAllFoods();
      const matches = allFoods.filter(f => f.name.toLowerCase().includes(query)).slice(0, 7);
      renderSuggestions(matches, query);
    }
  });

  function renderSuggestions(matches, query) {
    if (matches.length === 0) {
      suggestionsBox.innerHTML = `
        <div class="food-not-found-hint" id="unlistedFoodHint">
          "${escapeHtml(nameInput.value)}" is unlisted — enter macros manually below ✍️
        </div>
      `;
      suggestionsBox.classList.add('active');

      const hintEl = document.getElementById('unlistedFoodHint');
      if (hintEl) {
        hintEl.addEventListener('click', () => {
          suggestionsBox.classList.remove('active');
          calInput.focus();
        });
      }
      return;
    }

    suggestionsBox.innerHTML = matches.map((f, idx) => `
      <div class="food-suggestion-item" data-index="${idx}">
        <div>
          <div class="food-sug-name">${escapeHtml(f.name)}</div>
          <div class="food-sug-details">${Number(f.calories) || 0} kcal • C: ${Number(f.carbs) || 0}g • F: ${Number(f.fat) || 0}g (per ${Number(f.baseQty) || 0}${escapeHtml(f.unit)})</div>
        </div>
        <div class="food-sug-badge">${Number(f.protein) || 0}g P</div>
      </div>
    `).join('') + `
      <div class="food-not-found-hint" style="border-top: 1px solid rgba(255,255,255,0.06); font-size: 0.76rem;">
        Unlisted food? Keep typing to enter macros manually ✍️
      </div>
    `;

    suggestionsBox.classList.add('active');

    // Attach click events
    const items = suggestionsBox.querySelectorAll('.food-suggestion-item');
    items.forEach(item => {
      item.addEventListener('click', () => {
        const idx = parseInt(item.dataset.index, 10);
        selectFood(matches[idx]);
      });
    });
  }

  function selectFood(food) {
    currentSelectedFood = food;
    nameInput.value = food.name;
    qtyInput.value = food.baseQty;
    unitSelect.value = food.unit;

    calculateAndFillMacros();
    suggestionsBox.classList.remove('active');
    showToast(`Calculated macros for ${food.name} ⚡`);
  }

  function calculateAndFillMacros() {
    if (!currentSelectedFood) return;

    const qty = parseFloat(qtyInput.value) || currentSelectedFood.baseQty;
    const ratio = qty / currentSelectedFood.baseQty;

    const cal = Math.round(currentSelectedFood.calories * ratio);
    const p = Math.round(currentSelectedFood.protein * ratio);
    const c = Math.round(currentSelectedFood.carbs * ratio);
    const f = Math.round(currentSelectedFood.fat * ratio);

    calInput.value = cal;
    proteinInput.value = p;
    carbsInput.value = c;
    fatInput.value = f;

    autoPill.textContent = `⚡ Auto-calculated (${qty}${unitSelect.value})`;
    autoPill.style.display = 'inline-flex';
  }

  // Recalculate if portion changes
  qtyInput.addEventListener('input', calculateAndFillMacros);
  unitSelect.addEventListener('change', calculateAndFillMacros);

  // If user edits any macro input manually, update badge
  [calInput, proteinInput, carbsInput, fatInput].forEach(inp => {
    inp.addEventListener('input', () => {
      if (currentSelectedFood) {
        autoPill.textContent = 'Customized ✍️';
      }
    });
  });
}

function setupMealForm() {
  const form = document.getElementById('addMealForm');
  const cancelBtn = document.getElementById('cancelEditMealBtn');

  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      form.reset();
      document.getElementById('mealPortionQty').value = '100';
      document.getElementById('mealPortionUnit').value = 'g';
      document.getElementById('autoCalcPill').style.display = 'none';
      currentSelectedFood = null;
      clearMealEditMode();
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editingId = document.getElementById('editingMealId')?.value || '';
    const name = document.getElementById('mealNameInput').value.trim();
    const type = document.getElementById('mealTypeSelect').value;
    const calories = document.getElementById('mealCalInput').value;
    const protein = document.getElementById('mealProteinInput').value || 0;
    const carbs = document.getElementById('mealCarbsInput').value || 0;
    const fat = document.getElementById('mealFatInput').value || 0;

    const qty = parseFloat(document.getElementById('mealPortionQty').value) || 100;
    const unit = document.getElementById('mealPortionUnit').value || 'g';
    const rememberCheck = document.getElementById('saveCustomFoodCheck');

    try {
      // If user asked to remember unlisted food or it's a new custom food
      if (rememberCheck && rememberCheck.checked) {
        const foodPayload = {
          name,
          baseQty: qty,
          unit,
          calories: parseFloat(calories) || 0,
          protein: parseFloat(protein) || 0,
          carbs: parseFloat(carbs) || 0,
          fat: parseFloat(fat) || 0
        };
        if (pulseStore.isRemoteActive && pulseStore.isRemoteActive()) {
          await pulseStore.saveCustomFoodRemote(foodPayload);
        } else {
          saveCustomFood(foodPayload);
        }
        rememberCheck.checked = false;
        showToast(`Saved "${name}" to your custom foods! 💾`);
      }

      const payload = {
        name,
        type,
        date: selectedNutritionDate,
        servingQty: qty,
        servingUnit: unit,
        calories,
        protein,
        carbs,
        fat
      };

      if (editingId) {
        await pulseStore.updateMeal(editingId, payload);
        showToast(`Updated ${name}!`);
      } else {
        await pulseStore.addMeal(payload);
        showToast(`Added ${name} to ${type}!`);
      }

      clearMealEditMode();
      renderNutritionView();
      form.reset();

      // Reset default portion & pills
      document.getElementById('mealPortionQty').value = '100';
      document.getElementById('mealPortionUnit').value = 'g';
      document.getElementById('autoCalcPill').style.display = 'none';
      currentSelectedFood = null;
    } catch (err) {
      showToast(err.message || 'Could not save meal entry. Please try again.');
    }
  });
}

function setupPresetQuickFill() {
  document.querySelectorAll('.meal-preset-tag').forEach(tag => {
    tag.addEventListener('click', () => {
      document.getElementById('mealNameInput').value = tag.dataset.name;
      document.getElementById('mealTypeSelect').value = tag.dataset.type;
      document.getElementById('mealCalInput').value = tag.dataset.cal;
      document.getElementById('mealProteinInput').value = tag.dataset.p;
      document.getElementById('mealCarbsInput').value = tag.dataset.c;
      document.getElementById('mealFatInput').value = tag.dataset.f;

      const autoPill = document.getElementById('autoCalcPill');
      if (autoPill) {
        autoPill.textContent = '⚡ Preset filled';
        autoPill.style.display = 'inline-flex';
      }
      showToast('Form prefilled with suggestion ✨');
    });
  });
}

function escapeHtml(text) {
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return String(text).replace(/[&<>"']/g, m => map[m]);
}
