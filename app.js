/**
 * ChefSync — Interactive Controller, Live Visualizations & Kitchen Simulator
 * Pure client-side ES6+, zero external runtime dependencies.
 */

(() => {
  'use strict';

  // ---------------- Application State ----------------
  const state = {
    step: 1,
    maxStepReached: 1,
    chefAlias: 'Chef',
    selectedMealId: MEAL_PRESETS[0].id,
    meals: MEAL_PRESETS.map(m => cloneMeal(m)),
    caps: { ...MEAL_PRESETS[0].defaultCaps },

    // Step 4 Manual Challenge state
    playerOrder: [],
    playerSchedule: null,

    // Step 5 GA Optimizer state
    gaParams: { popSize: 40, generations: 60, mutationRate: 0.45 },
    gaRunning: false,
    gaAnimId: null,
    gaSnapshot: null,
    ganttSource: 'ga',
    activeVizTab: 'gantt',

    // Live Kitchen Simulator state
    simPlaying: false,
    simTime: 0,
    simSpeed: 1,
    simLastTs: null,
    simAnimId: null,

    // SDG calculator
    mealsPerWeek: 4
  };

  // ---------------- DOM Helpers ----------------
  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));

  function getCurrentMeal() {
    return state.meals.find(m => m.id === state.selectedMealId) || state.meals[0];
  }

  function formatMinSec(decimalMin) {
    const totalSec = Math.max(0, Math.round(decimalMin * 60));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ---------------- Navigation ----------------
  function goToStep(stepNum, opts = {}) {
    stopSimulation();
    state.step = stepNum;
    if (stepNum > state.maxStepReached) state.maxStepReached = stepNum;

    $$('.step-view').forEach(el => el.classList.remove('active'));
    const target = $(`#step-${stepNum}`);
    if (target) target.classList.add('active');

    $$('.step-pill').forEach(pill => {
      const s = Number(pill.dataset.step);
      pill.classList.toggle('active', s === stepNum);
      pill.classList.toggle('completed', s < stepNum);
    });

    updateChefNameDisplays();

    if (stepNum === 3) {
      renderMealCards();
      renderEquipmentControls();
      renderComplexitySummary();
      renderCustomTaskEditor();
    } else if (stepNum === 4) {
      renderArena();
    } else if (stepNum === 5) {
      renderStep5Static();
      if (opts.autoRun || !state.gaSnapshot) {
        startGAEvolution();
      } else {
        renderGASnapshot(state.gaSnapshot);
      }
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateChefNameDisplays() {
    const name = state.chefAlias.trim() || 'Chef';
    $$('.chef-name-display').forEach(el => {
      el.textContent = name;
    });
  }

  // ---------------- STEP 2: Interactive Sink Trap Demo ----------------
  function setIntuitionDemo(mode) {
    const btnBad = $('#demo-btn-bad');
    const btnGood = $('#demo-btn-good');
    const barThaw = $('#demo-bar-thaw');
    const barRinse = $('#demo-bar-rinse');
    const barRice = $('#demo-bar-rice');
    const callout = $('#demo-callout');

    if (mode === 'bad') {
      btnBad.classList.add('active');
      btnGood.classList.remove('active');
      // Scale = 32 min total
      barThaw.style.left = '0%';
      barThaw.style.width = '31.25%';
      barRinse.style.left = '31.25%';
      barRinse.style.width = '6.25%';
      barRice.style.left = '37.5%';
      barRice.style.width = '62.5%';
      callout.className = 'demo-callout bad';
      callout.innerHTML = `
        <span><strong>Bottleneck alert!</strong> Thawing prawns blocks the single sink for 10m, pushing the 20m rice cooker start to minute 12.</span>
        <strong style="font-family:var(--font-display);font-size:1.05rem">Rice ready at: 32 min</strong>
      `;
    } else {
      btnGood.classList.add('active');
      btnBad.classList.remove('active');
      // Scale = 32 min total (so visual savings are obvious!)
      barRinse.style.left = '0%';
      barRinse.style.width = '6.25%';
      barThaw.style.left = '6.25%';
      barThaw.style.width = '31.25%';
      barRice.style.left = '6.25%';
      barRice.style.width = '62.5%';
      callout.className = 'demo-callout good';
      callout.innerHTML = `
        <span><strong>Smart overlap!</strong> Wash rice first (2m), start the rice cooker at minute 2, then drop prawns in the sink to thaw in parallel!</span>
        <strong style="font-family:var(--font-display);font-size:1.05rem">Rice ready at: 22 min (-10 min saved!)</strong>
      `;
    }
  }

  // ---------------- STEP 3: Meal Setup & Custom Builder ----------------
  function selectMeal(mealId) {
    if (state.selectedMealId === mealId) return;
    state.selectedMealId = mealId;
    const meal = getCurrentMeal();
    state.caps = { ...meal.defaultCaps };
    resetRunState();
    renderMealCards();
    renderEquipmentControls();
    renderComplexitySummary();
    renderCustomTaskEditor();
  }

  function resetRunState() {
    stopGA();
    stopSimulation();
    state.playerOrder = [];
    state.playerSchedule = null;
    state.gaSnapshot = null;
    state.ganttSource = 'ga';
  }

  function renderMealCards() {
    const grid = $('#meals-grid');
    grid.innerHTML = state.meals.map(meal => {
      const bounds = ChefOptEngine.computeBounds(meal.tasks, meal.defaultCaps);
      const selected = meal.id === state.selectedMealId;
      const stars = '★'.repeat(meal.difficultyStars) + '☆'.repeat(3 - meal.difficultyStars);
      return `
        <button type="button" class="meal-card ${selected ? 'selected' : ''}" data-meal-id="${meal.id}">
          <div class="meal-card-top">
            <div style="display:flex;gap:12px;align-items:center">
              <div class="meal-emoji">${meal.emoji}</div>
              <div>
                <h3 class="meal-title">${escapeHtml(meal.name)}</h3>
                <div style="font-size:0.75rem;color:var(--ink-muted);margin-top:2px">
                  <span style="color:var(--saffron)">${stars}</span> ${escapeHtml(meal.difficulty)} • ${meal.tasks.length} steps
                </div>
              </div>
            </div>
            <span class="badge ${selected ? 'badge-active' : 'badge-neutral'}">${selected ? '✓ Selected' : escapeHtml(meal.badge)}</span>
          </div>
          <p class="meal-tagline">${escapeHtml(meal.tagline)}</p>
          <div class="ingredient-chips">
            ${meal.ingredients.map(i => `<span class="ing-chip">${escapeHtml(i)}</span>`).join('')}
          </div>
          <div class="meal-meta-row">
            <span class="badge badge-neutral">🐢 Sequential: ${bounds.sequentialSum}m</span>
            <span class="badge badge-passive">♨️ Passive: ${bounds.passiveSum}m</span>
            <span class="badge badge-active">🔪 Active: ${bounds.activeSum}m</span>
          </div>
        </button>
      `;
    }).join('');

    $$('.meal-card').forEach(btn => {
      btn.addEventListener('click', () => selectMeal(btn.dataset.mealId));
    });
  }

  function renderEquipmentControls() {
    ['cook', 'burner', 'oven'].forEach(key => {
      const valEl = $(`#cap-val-${key}`);
      if (valEl) valEl.textContent = state.caps[key];
      const meta = RESOURCE_META[key];
      const decBtn = $(`.qty-btn[data-cap="${key}"][data-delta="-1"]`);
      const incBtn = $(`.qty-btn[data-cap="${key}"][data-delta="1"]`);
      if (decBtn) decBtn.disabled = state.caps[key] <= meta.min;
      if (incBtn) incBtn.disabled = state.caps[key] >= meta.max;
    });
  }

  function renderComplexitySummary() {
    const meal = getCurrentMeal();
    const bounds = ChefOptEngine.computeBounds(meal.tasks, state.caps);
    $('#setup-selected-name').textContent = `${meal.emoji} ${meal.name}`;
    $('#setup-selected-story').textContent = meal.story;
    $('#stat-task-count').textContent = meal.tasks.length;
    $('#stat-factorial').textContent = formatFactorialApprox(meal.tasks.length);
    $('#stat-seq-time').textContent = `${bounds.sequentialSum} min`;
    $('#stat-lower-bound').textContent = `${bounds.lowerBound} min`;
  }

  function renderCustomTaskEditor() {
    const meal = getCurrentMeal();
    const depSel = $('#new-task-dep');
    depSel.innerHTML = `<option value="">No prerequisite</option>` +
      meal.tasks.map(t => `<option value="${t.id}">After: ${escapeHtml(t.name)}</option>`).join('');

    const list = $('#custom-task-list');
    list.innerHTML = meal.tasks.map(t => {
      const resLabel = t.res.length ? t.res.map(r => RESOURCE_META[r]?.icon || r).join(' ') : '✨ Counter';
      return `
        <div class="custom-task-row">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1">
            <span>${t.icon || '🍳'}</span>
            <strong style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(t.name)}</strong>
            <span class="badge ${t.active ? 'badge-active' : 'badge-passive'}">${t.active ? 'Active' : 'Passive'}</span>
            <span class="badge badge-neutral">${resLabel}</span>
            <span class="badge badge-neutral">${t.dur}m</span>
            ${t.hot ? '<span class="badge badge-hot">Hot</span>' : ''}
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-del-task="${t.id}" title="Remove task" style="padding:4px 8px;min-height:28px;color:var(--crimson)">✕</button>
        </div>
      `;
    }).join('');

    $$('[data-del-task]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.delTask;
        const m = getCurrentMeal();
        if (m.tasks.length <= 4) {
          showCustomError('Keep at least 4 tasks so the optimization challenge remains meaningful.');
          return;
        }
        m.tasks = m.tasks.filter(x => x.id !== tid);
        m.tasks.forEach(x => {
          x.deps = (x.deps || []).filter(d => d !== tid);
        });
        hideCustomError();
        resetRunState();
        renderMealCards();
        renderComplexitySummary();
        renderCustomTaskEditor();
      });
    });
  }

  function showCustomError(msg) {
    const el = $('#custom-task-error');
    el.textContent = msg;
    el.style.display = 'block';
  }

  function hideCustomError() {
    $('#custom-task-error').style.display = 'none';
  }

  function handleAddCustomTask() {
    const name = $('#new-task-name').value.trim();
    const dur = parseInt($('#new-task-dur').value, 10);
    const active = $('#new-task-mode').value === 'active';
    const resVal = $('#new-task-res').value;
    const depVal = $('#new-task-dep').value;

    if (!name) {
      showCustomError('Please enter a short task name (e.g., "Boil Green Tea").');
      return;
    }
    if (isNaN(dur) || dur < 1 || dur > 45) {
      showCustomError('Duration must be between 1 and 45 minutes.');
      return;
    }

    const meal = getCurrentMeal();
    const newId = 'custom_' + Date.now().toString(36);
    const newTask = {
      id: newId,
      name,
      icon: active ? '🔪' : '♨️',
      dur,
      active,
      res: resVal ? [resVal] : [],
      deps: depVal ? [depVal] : [],
      hot: resVal === 'burner' || resVal === 'oven',
      dish: 'Custom Dish',
      note: 'User-added custom kitchen step.'
    };

    const candidate = [...meal.tasks, newTask];
    if (ChefOptEngine.hasCycle(candidate)) {
      showCustomError('That dependency would create a cycle.');
      return;
    }

    meal.tasks.push(newTask);
    $('#new-task-name').value = '';
    hideCustomError();
    resetRunState();
    renderMealCards();
    renderComplexitySummary();
    renderCustomTaskEditor();
  }

  // ---------------- STEP 4: Beat the Algorithm Manual Arena ----------------
  function renderArena() {
    const meal = getCurrentMeal();
    const tasks = meal.tasks;
    const bounds = ChefOptEngine.computeBounds(tasks, state.caps);
    const placedSet = new Set(state.playerOrder);
    const taskMap = new Map(tasks.map(t => [t.id, t]));

    // Separate remaining into ready vs locked
    const ready = [];
    const locked = [];
    for (const t of tasks) {
      if (placedSet.has(t.id)) continue;
      const missing = (t.deps || []).filter(d => !placedSet.has(d));
      if (missing.length === 0) ready.push(t);
      else locked.push({ task: t, missing });
    }

    $('#ready-count').textContent = ready.length;
    $('#locked-count').textContent = locked.length;

    // Render Ready deck
    const readyEl = $('#ready-task-deck');
    if (ready.length === 0 && locked.length === 0) {
      readyEl.innerHTML = `
        <div style="padding:18px;text-align:center;background:var(--basil-soft);border-radius:14px;color:var(--basil-dark);font-weight:700">
          🎉 All ${tasks.length} steps scheduled! Tweak your queue arrows below or unleash the Genetic Algorithm to see if it can beat you!
        </div>
      `;
    } else {
      readyEl.innerHTML = ready.map(t => {
        const resTags = t.res.map(r => `<span class="badge badge-neutral">${RESOURCE_META[r]?.icon || ''} ${RESOURCE_META[r]?.short || r}</span>`).join('');
        return `
          <button type="button" class="task-pick-card ready" data-pick-id="${t.id}">
            <div class="task-pick-left">
              <span class="task-pick-icon">${t.icon}</span>
              <div>
                <span class="task-pick-name">${escapeHtml(t.name)}</span>
                <div class="task-pick-tags">
                  <span class="badge ${t.active ? 'badge-active' : 'badge-passive'}">${t.active ? '🔪 Active' : '♨️ Passive'}</span>
                  ${resTags}
                  ${t.hot ? '<span class="badge badge-hot">🔥 Serve Hot</span>' : ''}
                </div>
              </div>
            </div>
            <span class="task-dur-pill">${t.dur}m</span>
          </button>
        `;
      }).join('');

      $$('[data-pick-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.playerOrder.push(btn.dataset.pickId);
          renderArena();
        });
      });
    }

    // Render Locked deck
    const lockedEl = $('#locked-task-deck');
    if (locked.length === 0) {
      lockedEl.innerHTML = `<div style="font-size:0.8rem;color:var(--ink-muted);padding:8px 4px">No locked tasks remaining.</div>`;
    } else {
      lockedEl.innerHTML = locked.map(({ task: t, missing }) => {
        const waitNames = missing.map(mid => taskMap.get(mid)?.name || mid).join(', ');
        return `
          <div class="task-pick-card locked" aria-disabled="true">
            <div class="task-pick-left">
              <span class="task-pick-icon">🔒</span>
              <div>
                <span class="task-pick-name">${escapeHtml(t.name)}</span>
                <div class="task-pick-tags">
                  <span class="badge badge-neutral">Needs: ${escapeHtml(waitNames)}</span>
                </div>
              </div>
            </div>
            <span class="task-dur-pill">${t.dur}m</span>
          </div>
        `;
      }).join('');
    }

    // Decode current partial or complete player schedule
    if (state.playerOrder.length > 0) {
      const partialTasks = state.playerOrder.map(id => taskMap.get(id)).filter(Boolean);
      const sched = ChefOptEngine.decodeSchedule(partialTasks, { order: state.playerOrder, delays: {} }, state.caps);
      state.playerSchedule = state.playerOrder.length === tasks.length ? sched : null;

      $('#player-progress-val').textContent = `${state.playerOrder.length} / ${tasks.length}`;
      $('#player-progress-sub').textContent = state.playerOrder.length === tasks.length ? 'Complete! Ready for showdown' : `${tasks.length - state.playerOrder.length} steps remaining`;
      $('#player-cmax-val').textContent = `${sched.cmax} min`;
      const saved = bounds.sequentialSum - sched.cmax;
      $('#player-vs-seq').textContent = state.playerOrder.length === tasks.length
        ? `${saved >= 0 ? `-${saved}m` : `+${Math.abs(saved)}m`} vs. ${bounds.sequentialSum}m sequential`
        : `Running total (seq: ${bounds.sequentialSum}m)`;
      $('#player-fresh-val').textContent = `${sched.freshnessPct}%`;
      $('#player-cool-sub').textContent = `${sched.coolingPenalty}m excess cooling`;
      $('#player-fit-val').textContent = sched.fitness.toFixed(1);

      renderGanttChart('#player-gantt', '#player-gantt-tip', sched, state.caps, Math.max(sched.cmax, 24));
    } else {
      state.playerSchedule = null;
      $('#player-progress-val').textContent = `0 / ${tasks.length}`;
      $('#player-progress-sub').textContent = 'Tap ready cards on the left';
      $('#player-cmax-val').textContent = '— min';
      $('#player-vs-seq').textContent = `vs. ${bounds.sequentialSum}m sequential`;
      $('#player-fresh-val').textContent = '100%';
      $('#player-cool-sub').textContent = '0m excess cooling';
      $('#player-fit-val').textContent = '—';
      $('#player-gantt').innerHTML = `
        <div style="padding:36px 16px;text-align:center;color:var(--ink-muted);border:1.5px dashed var(--border-strong);border-radius:14px">
          <div style="font-size:1.6rem;margin-bottom:6px">⏱️</div>
          <strong>Your live kitchen timeline will appear here!</strong>
          <div style="font-size:0.84rem;margin-top:4px">Tap any green Ready task on the left (or click "Auto-Fill Rest" to see a starting schedule).</div>
        </div>
      `;
    }

    // Render Priority Queue Reorder Chips
    const qEl = $('#player-queue-chips');
    if (state.playerOrder.length === 0) {
      qEl.innerHTML = `<span style="font-size:0.8rem;color:var(--ink-muted)">No tasks queued yet.</span>`;
    } else {
      qEl.innerHTML = state.playerOrder.map((tid, idx) => {
        const t = taskMap.get(tid);
        const canLeft = idx > 0 && canSwapQueue(idx - 1, idx, taskMap);
        const canRight = idx < state.playerOrder.length - 1 && canSwapQueue(idx, idx + 1, taskMap);
        return `
          <span class="queue-pill">
            <span style="color:var(--ink-muted)">${idx + 1}.</span>
            <span>${t.icon} ${escapeHtml(t.name.split(' ').slice(0, 2).join(' '))}</span>
            <button type="button" class="queue-move-btn" data-qmove="${idx}" data-dir="-1" ${canLeft ? '' : 'disabled'} title="Move earlier">←</button>
            <button type="button" class="queue-move-btn" data-qmove="${idx}" data-dir="1" ${canRight ? '' : 'disabled'} title="Move later">→</button>
          </span>
        `;
      }).join('');

      $$('[data-qmove]').forEach(btn => {
        btn.addEventListener('click', () => {
          const i = Number(btn.dataset.qmove);
          const dir = Number(btn.dataset.dir);
          const j = i + dir;
          if (j >= 0 && j < state.playerOrder.length) {
            const tmp = state.playerOrder[i];
            state.playerOrder[i] = state.playerOrder[j];
            state.playerOrder[j] = tmp;
            renderArena();
          }
        });
      });
    }

    // Update launch button state
    const launchBtn = $('#btn-launch-ga');
    const rem = tasks.length - state.playerOrder.length;
    if (rem === 0) {
      launchBtn.textContent = '🧬 Lock In Plan & Unleash Genetic Algorithm →';
    } else {
      launchBtn.textContent = `✨ Auto-Complete ${rem} Left & Battle GA →`;
    }
  }

  function canSwapQueue(i, j, taskMap) {
    // Check if swapping adjacent order[i] and order[j] (j = i+1) respects dependencies
    const idA = state.playerOrder[i];
    const idB = state.playerOrder[j];
    const taskB = taskMap.get(idB);
    // Swapping puts B before A, so B must NOT depend on A
    return !(taskB.deps || []).includes(idA);
  }

  // ---------------- Shared Gantt Chart Renderer ----------------
  function renderGanttChart(containerSel, tooltipSel, schedule, caps, scaleMax, playheadMin = null) {
    const container = $(containerSel);
    const tipEl = $(tooltipSel);
    if (!schedule || !schedule.items.length) return;

    const totalSpan = Math.max(10, scaleMax || schedule.cmax);

    // Build lanes: Chef Hands (active), Burners, Rice Cooker, Oven, Sink, Board, Microwave, Hands-Free Counter
    const lanes = [];
    for (let u = 0; u < (caps.cook || 1); u++) {
      lanes.push({
        key: `cook_${u}`,
        label: caps.cook > 1 ? `👨‍🍳 Chef #${u + 1}` : '👨‍🍳 Chef Hands',
        items: schedule.items.filter(it => it.active && it.cookUnit === u)
      });
    }

    const resOrder = ['burner', 'rice_cooker', 'oven', 'sink', 'board', 'microwave'];
    for (const rKey of resOrder) {
      const cap = caps[rKey] || 1;
      for (let u = 0; u < cap; u++) {
        const laneItems = schedule.items.filter(it => (it.res || []).includes(rKey) && it.resUnits[rKey] === u);
        if (laneItems.length > 0) {
          const meta = RESOURCE_META[rKey];
          lanes.push({
            key: `${rKey}_${u}`,
            label: cap > 1 ? `${meta.icon} ${meta.short} #${u + 1}` : `${meta.icon} ${meta.short}`,
            items: laneItems
          });
        }
      }
    }

    // Passive tasks with NO appliance (e.g., Marinate Prawns, Rest Chicken)
    const passiveNoRes = schedule.items.filter(it => !it.active && (!it.res || it.res.length === 0));
    if (passiveNoRes.length > 0) {
      lanes.push({
        key: 'counter_passive',
        label: '⏳ Rest / Marinate',
        items: passiveNoRes
      });
    }

    // Axis ticks (approx 6-8 clean ticks)
    const stepTick = totalSpan <= 25 ? 5 : totalSpan <= 55 ? 5 : 10;
    const ticks = [];
    for (let t = 0; t <= totalSpan; t += stepTick) ticks.push(t);
    if (ticks[ticks.length - 1] < totalSpan) ticks.push(totalSpan);

    const axisHtml = `
      <div class="gantt-axis">
        ${ticks.map(t => `<span class="gantt-tick" style="left:${(t / totalSpan) * 100}%">${t}m</span>`).join('')}
      </div>
    `;

    const playheadHtml = playheadMin !== null
      ? `<div class="gantt-playhead" style="left:${Math.min(100, (playheadMin / totalSpan) * 100)}%"></div>`
      : '';

    const rowsHtml = lanes.map(lane => {
      const barsHtml = lane.items.map(it => {
        const leftPct = (it.start / totalSpan) * 100;
        const widthPct = Math.max(2.2, (it.dur / totalSpan) * 100);
        const color = getDishColor(it.dish);
        const cls = `gantt-bar ${it.active ? '' : 'passive'} ${it.hot ? 'hot-ring' : ''}`;
        return `
          <div
            class="${cls}"
            data-bar-tid="${it.id}"
            style="left:${leftPct.toFixed(2)}%;width:${widthPct.toFixed(2)}%;background-color:${color}"
            title="${escapeHtml(it.name)} (${it.start}m–${it.end}m)"
          >
            <span>${it.icon}</span>
            <span>${escapeHtml(it.name)}</span>
          </div>
        `;
      }).join('');

      return `
        <div class="gantt-row">
          <div class="gantt-label">${lane.label}</div>
          <div class="gantt-track">
            ${barsHtml}
            ${playheadHtml}
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = axisHtml + rowsHtml;

    const itemMap = new Map(schedule.items.map(i => [i.id, i]));
    container.querySelectorAll('[data-bar-tid]').forEach(bar => {
      const showInfo = () => {
        const it = itemMap.get(bar.dataset.barTid);
        if (!it || !tipEl) return;
        const resStr = it.res.length ? it.res.map(r => `${RESOURCE_META[r]?.icon || ''} ${RESOURCE_META[r]?.label || r}`).join(', ') : 'Counter / Bowl';
        const depStr = it.deps.length
          ? it.deps.map(d => itemMap.get(d)?.name || d).join(', ')
          : 'None (can start at 0m)';
        tipEl.innerHTML = `
          <div>
            <strong>${it.icon} ${escapeHtml(it.name)}</strong>
            <span class="badge ${it.active ? 'badge-active' : 'badge-passive'}" style="margin-left:6px">${it.active ? '🔪 Active Hands' : '♨️ Passive Auto'}</span>
            ${it.hot ? '<span class="badge badge-hot" style="margin-left:4px">🔥 Hot Serving</span>' : ''}
            <div style="font-size:0.78rem;margin-top:3px">${escapeHtml(it.note || '')} • <strong>Station:</strong> ${escapeHtml(resStr)} • <strong>After:</strong> ${escapeHtml(depStr)}</div>
          </div>
          <strong style="font-family:var(--font-mono);font-size:0.9rem;color:var(--ink)">${it.start}m → ${it.end}m (${it.dur}m)</strong>
        `;
      };
      bar.addEventListener('mouseenter', showInfo);
      bar.addEventListener('click', showInfo);
    });
  }

  // ---------------- STEP 5: Live Genetic Algorithm Evolution ----------------
  function stopGA() {
    state.gaRunning = false;
    if (state.gaAnimId) {
      cancelAnimationFrame(state.gaAnimId);
      state.gaAnimId = null;
    }
  }

  function renderStep5Static() {
    $('#val-pop').textContent = state.gaParams.popSize;
    $('#val-gen').textContent = state.gaParams.generations;
    $('#val-mut').textContent = `${Math.round(state.gaParams.mutationRate * 100)}%`;

    const meal = getCurrentMeal();
    const bounds = ChefOptEngine.computeBounds(meal.tasks, state.caps);
    $('#res-seq-time').textContent = `${bounds.sequentialSum} min`;
    $('#res-seq-sub').textContent = `${meal.tasks.length} steps, 1 at a time`;

    if (state.playerSchedule) {
      $('#res-player-time').textContent = `${state.playerSchedule.cmax} min`;
      $('#res-player-sub').textContent = `Fitness ${state.playerSchedule.fitness.toFixed(1)} • Freshness ${state.playerSchedule.freshnessPct}%`;
      $('#btn-gantt-player').disabled = false;
    } else {
      $('#res-player-time').textContent = 'Skipped';
      $('#res-player-sub').textContent = 'Play Step 4 to set a target!';
      $('#btn-gantt-player').disabled = true;
    }
  }

  function startGAEvolution() {
    stopGA();
    stopSimulation();

    const meal = getCurrentMeal();
    const session = ChefOptEngine.createOptimizerSession(meal.tasks, state.caps, state.gaParams);

    state.gaRunning = true;
    $('#btn-run-ga').disabled = true;
    $('#btn-run-ga').textContent = '🧬 Evolving...';

    // Run 2 generations per animation frame so 60 gens take ~0.5-0.8s smoothly
    const gensPerFrame = Math.max(1, Math.ceil(state.gaParams.generations / 42));

    function tick() {
      if (!state.gaRunning) return;
      let more = true;
      for (let i = 0; i < gensPerFrame && more; i++) {
        more = session.stepGeneration();
      }
      const snap = session.getSnapshot();
      state.gaSnapshot = snap;
      renderGASnapshot(snap);

      if (more) {
        state.gaAnimId = requestAnimationFrame(tick);
      } else {
        state.gaRunning = false;
        state.gaAnimId = null;
        $('#btn-run-ga').disabled = false;
        $('#btn-run-ga').textContent = '⚡ Re-Evolve GA';
        initSimulationFromSchedule(snap.gaBest);
      }
    }

    const initialSnap = session.getSnapshot();
    state.gaSnapshot = initialSnap;
    renderGASnapshot(initialSnap);
    state.gaAnimId = requestAnimationFrame(tick);
  }

  function renderGASnapshot(snap) {
    const pct = Math.round((snap.generation / snap.maxGenerations) * 100);
    $('#ga-progress-fill').style.width = `${pct}%`;
    $('#ga-status-gen').textContent = `Generation ${snap.generation} / ${snap.maxGenerations} • Best: ${snap.gaBest.cmax}m (Fitness ${snap.gaBest.fitness.toFixed(2)})`;
    $('#ga-status-evals').textContent = `Evaluations: ${snap.evaluations.toLocaleString()} (GA vs. ${snap.evaluations.toLocaleString()} Random)`;
    $('#ga-status-audit').textContent = snap.audit.valid
      ? `Hard Constraints: 0 Violations ✓`
      : `Violations: ${snap.audit.violationCount}`;

    const seq = snap.bounds.sequentialSum;
    const ga = snap.gaBest;
    const rs = snap.rsBest;
    const savedMin = seq - ga.cmax;
    const savedPct = Math.round((savedMin / Math.max(1, seq)) * 100);

    $('#res-seq-time').textContent = `${seq} min`;
    $('#res-rs-time').textContent = `${rs.cmax} min`;
    $('#res-rs-sub').textContent = `Fitness ${rs.fitness.toFixed(1)} • Freshness ${rs.freshnessPct}%`;

    $('#res-ga-time').textContent = `${ga.cmax} min`;
    $('#res-ga-sub').textContent = `Fitness ${ga.fitness.toFixed(1)} • -${savedMin}m (${savedPct}% faster!) • Fresh ${ga.freshnessPct}%`;

    // Update Verdict Banner
    const playerCard = $('#card-player-res');
    const gaCard = $('#card-ga-res');
    playerCard.classList.remove('player-win');
    gaCard.classList.add('winner');

    let verdictTitle = '';
    let verdictSub = '';
    if (state.playerSchedule) {
      const p = state.playerSchedule;
      if (p.fitness <= ga.fitness + 0.01) {
        playerCard.classList.add('player-win');
        verdictTitle = `🏆 Master Chef ${state.chefAlias}! You matched or beat the Genetic Algorithm!`;
        verdictSub = `Your ${p.cmax}m plan (fitness ${p.fitness.toFixed(1)}) went toe-to-toe with ${snap.evaluations.toLocaleString()} evolutionary evaluations (GA: ${ga.cmax}m, fitness ${ga.fitness.toFixed(1)}).`;
      } else {
        const beatByTime = p.cmax - ga.cmax;
        const beatByFit = (p.fitness - ga.fitness).toFixed(1);
        verdictTitle = `🧬 Genetic Algorithm takes the crown — saving ${savedMin} minutes (${savedPct}% faster than sequential)!`;
        verdictSub = beatByTime > 0
          ? `ChefSync beat ${state.chefAlias}'s ${p.cmax}m plan by ${beatByTime} min AND beat equal-budget Random Search (${rs.fitness.toFixed(1)} → ${ga.fitness.toFixed(1)}) with ${ga.freshnessPct}% hot-dish freshness!`
          : `Tied ${state.chefAlias} at ${ga.cmax}m makespan, while achieving hotter synchronized serving (+${beatByFit} fitness gain) and outperforming Random Search!`;
      }
    } else {
      const rsDiff = rs.fitness - ga.fitness;
      const rsPhrase = rsDiff > 0.05
        ? `Beat equal-budget Random Search by +${rsDiff.toFixed(1)} fitness pts`
        : Math.abs(rsDiff) <= 0.05
          ? `Matched equal-budget Random Search`
          : `Closing gap on Random Search...`;
      verdictTitle = `🧬 Dinner ready in ${ga.cmax} min instead of ${seq} min — ${savedMin} min of free time reclaimed (${savedPct}% faster)!`;
      verdictSub = `Peaks at ${ga.maxParallel} parallel kitchen tracks • ${rsPhrase} • Physical lower bound: ${snap.bounds.lowerBound}m.`;
    }
    $('#verdict-title').textContent = verdictTitle;
    $('#verdict-sub').textContent = verdictSub;
    $('#verdict-badge').textContent = snap.audit.valid ? '0 Hard Violations ✓' : 'Check Constraints';

    // Update Gantt Chart (using chosen source)
    renderActiveGantt();

    // Update Convergence Canvas
    drawConvergenceChart(snap);

    // Update Cooking Cheat Sheet
    renderCheatSheet(ga);

    // Update SDG 3 Calculator
    updateSDGCalculator();

    // Update Floorplan preview frame at current simTime
    if (!state.simPlaying) {
      renderKitchenFloorplan(ga, state.simTime);
    }
  }

  function renderActiveGantt() {
    if (!state.gaSnapshot) return;
    let sched = state.gaSnapshot.gaBest;
    if (state.ganttSource === 'player' && state.playerSchedule) {
      sched = state.playerSchedule;
    } else if (state.ganttSource === 'rs') {
      sched = state.gaSnapshot.rsBest;
    }
    const maxScale = Math.max(
      state.gaSnapshot.gaBest.cmax,
      state.gaSnapshot.rsBest.cmax,
      state.playerSchedule ? state.playerSchedule.cmax : 0
    );
    renderGanttChart('#ga-gantt', '#ga-gantt-tip', sched, state.caps, maxScale);
  }

  // ---------------- Convergence Canvas Chart ----------------
  function drawConvergenceChart(snap) {
    const canvas = $('#convergence-canvas');
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(320, rect.width || 880);
    const cssH = 300;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const hist = snap.history;
    if (!hist || hist.length === 0) return;

    const pad = { top: 24, right: 24, bottom: 38, left: 52 };
    const plotW = cssW - pad.left - pad.right;
    const plotH = cssH - pad.top - pad.bottom;

    // Determine Y bounds
    let yMin = snap.bounds.lowerBound - 2;
    let yMax = Math.max(
      ...hist.map(h => Math.max(h.gaAvgFitness, h.rsBestFitness, h.gaBestFitness)),
      state.playerSchedule ? state.playerSchedule.fitness : 0
    ) + 3;
    if (yMax <= yMin + 4) yMax = yMin + 10;

    const xOf = gen => {
      if (snap.maxGenerations <= 1) return pad.left;
      return pad.left + ((gen - 1) / (snap.maxGenerations - 1)) * plotW;
    };
    const yOf = val => pad.top + (1 - (val - yMin) / (yMax - yMin)) * plotH;

    // Grid lines
    ctx.strokeStyle = '#E6DDD0';
    ctx.lineWidth = 1;
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillStyle = '#78716C';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    const ySteps = 5;
    for (let i = 0; i <= ySteps; i++) {
      const val = yMin + (i / ySteps) * (yMax - yMin);
      const y = yOf(val);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();
      ctx.fillText(val.toFixed(0), pad.left - 8, y);
    }

    // X axis labels
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const xTicks = [1, Math.round(snap.maxGenerations * 0.25), Math.round(snap.maxGenerations * 0.5), Math.round(snap.maxGenerations * 0.75), snap.maxGenerations];
    for (const g of xTicks) {
      const x = xOf(g);
      ctx.fillText(`G${g}`, x, pad.top + plotH + 8);
    }
    ctx.fillStyle = '#57534E';
    ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Generation (Equal Fitness Evaluation Budget)', pad.left + plotW / 2, cssH - 14);

    // Lower Bound dashed line
    const lbY = yOf(snap.bounds.lowerBound);
    ctx.save();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(pad.left, lbY);
    ctx.lineTo(pad.left + plotW, lbY);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#0369A1';
    ctx.textAlign = 'left';
    ctx.font = '700 10.5px "JetBrains Mono", monospace';
    ctx.fillText(`Lower Bound (${snap.bounds.lowerBound}m)`, pad.left + 6, lbY - 12);

    // Player Score dashed line if played
    if (state.playerSchedule) {
      const pY = yOf(state.playerSchedule.fitness);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#7C3AED';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pad.left, pY);
      ctx.lineTo(pad.left + plotW, pY);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#7C3AED';
      ctx.textAlign = 'right';
      ctx.fillText(`${state.chefAlias}: ${state.playerSchedule.fitness.toFixed(1)}`, pad.left + plotW - 4, pY - 11);
    }

    // Helper to stroke series
    function strokeSeries(getter, color, width) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      hist.forEach((pt, idx) => {
        const x = xOf(pt.gen);
        const y = yOf(getter(pt));
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    // 1. GA Population Average
    strokeSeries(h => h.gaAvgFitness, '#86EFAC', 2);
    // 2. Random Search Best
    strokeSeries(h => h.rsBestFitness, '#EA580C', 2.4);
    // 3. GA Best-So-Far (foreground bold)
    strokeSeries(h => h.gaBestFitness, '#15803D', 3.4);

    // End dots & labels (place to the right during early gens to avoid overlapping Y-axis / Lower Bound)
    const last = hist[hist.length - 1];
    const lx = xOf(last.gen);
    const labelOnRight = last.gen < snap.maxGenerations * 0.35;
    const drawDot = (val, color, label, dy) => {
      const ly = yOf(val);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = labelOnRight ? 'left' : 'right';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillText(`${label}: ${val.toFixed(1)}`, labelOnRight ? lx + 8 : lx - 8, ly + dy);
    };

    drawDot(last.rsBestFitness, '#EA580C', 'Random', -12);
    drawDot(last.gaBestFitness, '#15803D', 'GA', 12);
  }

  // ---------------- Live Animated Kitchen Floorplan Simulator ----------------
  function initSimulationFromSchedule(schedule) {
    stopSimulation();
    state.simTime = 0;
    const scrubber = $('#sim-scrubber');
    scrubber.max = schedule.cmax;
    scrubber.value = 0;
    renderKitchenFloorplan(schedule, 0);
  }

  function stopSimulation() {
    state.simPlaying = false;
    state.simLastTs = null;
    if (state.simAnimId) {
      cancelAnimationFrame(state.simAnimId);
      state.simAnimId = null;
    }
    const playBtn = $('#btn-sim-play');
    if (playBtn) playBtn.textContent = '▶ Play Kitchen';
  }

  function toggleSimulation() {
    if (!state.gaSnapshot) return;
    const sched = state.gaSnapshot.gaBest;
    if (state.simPlaying) {
      stopSimulation();
      return;
    }
    if (state.simTime >= sched.cmax) {
      state.simTime = 0;
    }
    state.simPlaying = true;
    state.simLastTs = performance.now();
    $('#btn-sim-play').textContent = '⏸ Pause';

    function simFrame(now) {
      if (!state.simPlaying) return;
      const dtSec = (now - state.simLastTs) / 1000;
      state.simLastTs = now;
      // 1x = 1.6 cooking minutes per real second (snappy & lively!)
      state.simTime = Math.min(sched.cmax, state.simTime + dtSec * 1.6 * state.simSpeed);
      $('#sim-scrubber').value = state.simTime.toFixed(2);
      renderKitchenFloorplan(sched, state.simTime);

      if (state.simTime >= sched.cmax) {
        stopSimulation();
      } else {
        state.simAnimId = requestAnimationFrame(simFrame);
      }
    }
    state.simAnimId = requestAnimationFrame(simFrame);
  }

  function renderKitchenFloorplan(schedule, tNow) {
    if (!schedule) return;
    $('#sim-clock').textContent = `${formatMinSec(tNow)} / ${formatMinSec(schedule.cmax)}`;

    // Build visual station cards
    const stations = [];
    for (let u = 0; u < (state.caps.cook || 1); u++) {
      const running = schedule.items.find(it => it.active && it.cookUnit === u && it.start <= tNow && tNow < it.end);
      stations.push({
        title: state.caps.cook > 1 ? `👨‍🍳 Chef #${u + 1}` : '👨‍🍳 Chef Station (Hands)',
        item: running
      });
    }

    const activeResKeys = ['burner', 'rice_cooker', 'oven', 'sink', 'board', 'microwave'];
    for (const rKey of activeResKeys) {
      const usedInMeal = schedule.items.some(it => (it.res || []).includes(rKey));
      if (!usedInMeal) continue;
      const cap = state.caps[rKey] || 1;
      const meta = RESOURCE_META[rKey];
      for (let u = 0; u < cap; u++) {
        const running = schedule.items.find(it => (it.res || []).includes(rKey) && it.resUnits[rKey] === u && it.start <= tNow && tNow < it.end);
        stations.push({
          title: cap > 1 ? `${meta.icon} ${meta.short} #${u + 1}` : `${meta.icon} ${meta.label}`,
          item: running
        });
      }
    }

    // Counter / Resting station if meal has passive appliance-free steps
    const counterRunning = schedule.items.find(it => !it.active && (!it.res || it.res.length === 0) && it.start <= tNow && tNow < it.end);
    if (schedule.items.some(it => !it.active && (!it.res || it.res.length === 0))) {
      stations.push({
        title: '⏳ Counter (Marinate / Rest)',
        item: counterRunning
      });
    }

    const fp = $('#kitchen-floorplan');
    fp.innerHTML = stations.map(st => {
      const it = st.item;
      if (!it) {
        return `
          <div class="station-card">
            <div class="station-head">
              <span>${st.title}</span>
              <span class="station-status-dot"></span>
            </div>
            <div class="station-body"><span class="station-idle">Standby / Ready</span></div>
            <div class="station-prog"><div class="station-prog-bar" style="width:0%"></div></div>
          </div>
        `;
      }
      const prog = Math.max(2, Math.min(100, ((tNow - it.start) / it.dur) * 100));
      const modeCls = it.active ? 'busy-active' : 'busy-passive';
      const barColor = it.active ? 'var(--flame)' : 'var(--simmer)';
      return `
        <div class="station-card ${modeCls}">
          <div class="station-head">
            <span>${st.title}</span>
            <span class="station-status-dot"></span>
          </div>
          <div class="station-body">
            <div>${it.icon} ${escapeHtml(it.name)}</div>
            <div style="margin-top:4px;display:flex;gap:6px;flex-wrap:wrap">
              <span class="badge ${it.active ? 'badge-active' : 'badge-passive'}">${it.active ? 'Active' : 'Passive Auto'}</span>
              <span class="badge badge-neutral">${it.start}m → ${it.end}m</span>
            </div>
          </div>
          <div class="station-prog">
            <div class="station-prog-bar" style="width:${prog.toFixed(1)}%;background:${barColor}"></div>
          </div>
        </div>
      `;
    }).join('');

    // Live Sous-Chef Ticker narration
    const runningAll = schedule.items.filter(it => it.start <= tNow && tNow < it.end);
    const completedCount = schedule.items.filter(it => it.end <= tNow).length;
    const tickerEl = $('#sim-ticker-text');

    if (tNow >= schedule.cmax) {
      tickerEl.innerHTML = `<strong>🍽️ Dinner is served at minute ${schedule.cmax}!</strong> All ${schedule.items.length} steps complete with ${schedule.freshnessPct}% hot-dish synchronization.`;
    } else if (runningAll.length === 0) {
      tickerEl.textContent = `Minute ${Math.floor(tNow)}: Brief kitchen transition... (${completedCount}/${schedule.items.length} steps done)`;
    } else {
      const desc = runningAll.map(it => `${it.icon} <strong>${escapeHtml(it.name)}</strong> (${it.active ? 'Hands' : 'Passive'})`).join('  +  ');
      tickerEl.innerHTML = `<strong>${runningAll.length} parallel ${runningAll.length > 1 ? 'tracks' : 'track'} running:</strong> ${desc} <span style="opacity:0.7">(${completedCount}/${schedule.items.length} done)</span>`;
    }
  }

  // ---------------- Step-by-Step Cooking Cheat Sheet ----------------
  function renderCheatSheet(schedule) {
    const sorted = [...schedule.items].sort((a, b) => a.start - b.start || (a.active ? -1 : 1));
    const list = $('#cheatsheet-list');
    list.innerHTML = sorted.map((it, i) => {
      const resText = it.res.length ? it.res.map(r => RESOURCE_META[r]?.short || r).join(', ') : 'Counter';
      return `
        <label class="cheat-row" data-cheat-idx="${i}">
          <input type="checkbox" style="width:18px;height:18px;accent-color:var(--basil);cursor:pointer" />
          <span class="cheat-time">${String(it.start).padStart(2, '0')}m → ${String(it.end).padStart(2, '0')}m</span>
          <div style="flex:1;min-width:0">
            <strong>${it.icon} ${escapeHtml(it.name)}</strong>
            <span style="color:var(--ink-muted);margin-left:6px;font-size:0.8rem">(${escapeHtml(it.dish)} • ${escapeHtml(resText)})</span>
          </div>
          <span class="badge ${it.active ? 'badge-active' : 'badge-passive'}">${it.active ? '🔪 Active' : '♨️ Passive'}</span>
        </label>
      `;
    }).join('');

    list.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.addEventListener('change', () => {
        cb.closest('.cheat-row').classList.toggle('checked', cb.checked);
      });
    });
  }

  // ---------------- SDG 3 Impact Calculator ----------------
  function updateSDGCalculator() {
    const meal = getCurrentMeal();
    const bounds = ChefOptEngine.computeBounds(meal.tasks, state.caps);
    const gaCmax = state.gaSnapshot ? state.gaSnapshot.gaBest.cmax : bounds.lowerBound;
    const savedMinPerMeal = Math.max(5, bounds.sequentialSum - gaCmax);
    const freq = state.mealsPerWeek;

    const hoursPerYear = Math.round((savedMinPerMeal * freq * 52) / 60);
    const mealsPerYear = freq * 52;
    const wasteCutPct = Math.min(65, Math.round((savedMinPerMeal / Math.max(1, bounds.sequentialSum)) * 80));

    $('#sdg-meals-val').textContent = freq;
    $('#sdg-hours-year').textContent = `${hoursPerYear} hrs / yr`;
    $('#sdg-healthy-meals').textContent = `${mealsPerYear} meals / yr`;
    $('#sdg-energy-saved').textContent = `~${wasteCutPct}% less waste`;
  }

  // ---------------- Event Wiring ----------------
  function bindEvents() {
    // Brand & Stepper pills
    $('#btn-brand-home').addEventListener('click', () => goToStep(1));
    $$('.step-pill').forEach(pill => {
      pill.addEventListener('click', () => goToStep(Number(pill.dataset.step)));
    });
    $$('[data-goto]').forEach(btn => {
      btn.addEventListener('click', () => goToStep(Number(btn.dataset.goto)));
    });

    // Step 1 Check-In
    const aliasInput = $('#chef-alias-input');
    const captureAlias = () => {
      const val = aliasInput.value.trim();
      state.chefAlias = val || 'Chef';
      updateChefNameDisplays();
    };
    $('#btn-start-journey').addEventListener('click', () => {
      captureAlias();
      goToStep(2);
    });
    aliasInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        captureAlias();
        goToStep(2);
      }
    });
    $('#btn-quick-optimize').addEventListener('click', () => {
      captureAlias();
      goToStep(5, { autoRun: true });
    });

    // Step 2 Mini-Demo
    $('#demo-btn-bad').addEventListener('click', () => setIntuitionDemo('bad'));
    $('#demo-btn-good').addEventListener('click', () => setIntuitionDemo('good'));

    // Step 3 Setup & Custom Builder
    $('#btn-toggle-builder').addEventListener('click', () => {
      const panel = $('#custom-builder-panel');
      panel.classList.toggle('open');
      if (panel.classList.contains('open')) renderCustomTaskEditor();
    });
    $('#btn-add-custom-task').addEventListener('click', handleAddCustomTask);
    $('#btn-reset-meal-tasks').addEventListener('click', () => {
      const orig = MEAL_PRESETS.find(m => m.id === state.selectedMealId);
      if (orig) {
        const idx = state.meals.findIndex(m => m.id === state.selectedMealId);
        state.meals[idx] = cloneMeal(orig);
        resetRunState();
        renderMealCards();
        renderComplexitySummary();
        renderCustomTaskEditor();
      }
    });
    $$('.qty-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const cap = btn.dataset.cap;
        const delta = Number(btn.dataset.delta);
        const meta = RESOURCE_META[cap];
        const next = Math.max(meta.min, Math.min(meta.max, state.caps[cap] + delta));
        if (next !== state.caps[cap]) {
          state.caps[cap] = next;
          resetRunState();
          renderEquipmentControls();
          renderComplexitySummary();
        }
      });
    });
    $('#btn-enter-arena').addEventListener('click', () => goToStep(4));
    $('#btn-skip-to-ga').addEventListener('click', () => goToStep(5, { autoRun: true }));

    // Step 4 Manual Arena
    $('#btn-arena-undo').addEventListener('click', () => {
      if (state.playerOrder.length > 0) {
        state.playerOrder.pop();
        renderArena();
      }
    });
    $('#btn-arena-autofill').addEventListener('click', () => {
      const meal = getCurrentMeal();
      state.playerOrder = ChefOptEngine.greedyCompleteOrder(meal.tasks, state.playerOrder);
      renderArena();
    });
    $('#btn-arena-reset').addEventListener('click', () => {
      state.playerOrder = [];
      state.playerSchedule = null;
      renderArena();
    });
    $('#btn-arena-skip').addEventListener('click', () => {
      state.playerSchedule = null;
      goToStep(5, { autoRun: true });
    });
    $('#btn-launch-ga').addEventListener('click', () => {
      const meal = getCurrentMeal();
      if (state.playerOrder.length < meal.tasks.length) {
        state.playerOrder = ChefOptEngine.greedyCompleteOrder(meal.tasks, state.playerOrder);
        renderArena();
      }
      goToStep(5, { autoRun: true });
    });

    // Step 5 GA Params & Controls
    $('#param-pop').addEventListener('input', e => {
      state.gaParams.popSize = Number(e.target.value);
      $('#val-pop').textContent = state.gaParams.popSize;
    });
    $('#param-gen').addEventListener('input', e => {
      state.gaParams.generations = Number(e.target.value);
      $('#val-gen').textContent = state.gaParams.generations;
    });
    $('#param-mut').addEventListener('input', e => {
      state.gaParams.mutationRate = Number(e.target.value) / 100;
      $('#val-mut').textContent = `${e.target.value}%`;
    });
    $('#btn-run-ga').addEventListener('click', startGAEvolution);
    $('#btn-retry-challenge').addEventListener('click', () => goToStep(4));

    // Visualization Tabs
    $$('.viz-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.viz;
        state.activeVizTab = target;
        $$('.viz-tab').forEach(t => t.classList.toggle('active', t === tab));
        $$('.viz-pane').forEach(p => p.classList.toggle('active', p.id === `viz-${target}`));
        if (target === 'chart' && state.gaSnapshot) {
          drawConvergenceChart(state.gaSnapshot);
        }
        if (target !== 'sim') {
          stopSimulation();
        }
      });
    });

    // Gantt Source Switcher
    $$('[data-gantt-src]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        state.ganttSource = btn.dataset.ganttSrc;
        $$('[data-gantt-src]').forEach(b => b.classList.toggle('active', b === btn));
        renderActiveGantt();
      });
    });

    // Kitchen Simulator Controls
    $('#btn-sim-play').addEventListener('click', toggleSimulation);
    $('#btn-sim-reset').addEventListener('click', () => {
      if (state.gaSnapshot) initSimulationFromSchedule(state.gaSnapshot.gaBest);
    });
    $('#sim-scrubber').addEventListener('input', e => {
      stopSimulation();
      state.simTime = Number(e.target.value);
      if (state.gaSnapshot) renderKitchenFloorplan(state.gaSnapshot.gaBest, state.simTime);
    });
    $$('[data-speed]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.simSpeed = Number(btn.dataset.speed);
        $$('[data-speed]').forEach(b => b.classList.toggle('active', b === btn));
      });
    });

    // Copy Cooking Cheat Sheet
    $('#btn-copy-sheet').addEventListener('click', () => {
      if (!state.gaSnapshot) return;
      const meal = getCurrentMeal();
      const sorted = [...state.gaSnapshot.gaBest.items].sort((a, b) => a.start - b.start);
      const lines = [
        `ChefSync Optimized Plan — ${meal.name} (${state.gaSnapshot.gaBest.cmax} min total)`,
        ...sorted.map(it => `[${String(it.start).padStart(2, '0')}m-${String(it.end).padStart(2, '0')}m] ${it.name} (${it.active ? 'Active' : 'Passive'})`)
      ];
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(lines.join('\n')).then(() => {
          const btn = $('#btn-copy-sheet');
          btn.textContent = '✓ Copied!';
          setTimeout(() => { btn.textContent = '📋 Copy Timetable'; }, 1800);
        });
      }
    });

    // SDG Slider & Modal
    $('#sdg-meals-slider').addEventListener('input', e => {
      state.mealsPerWeek = Number(e.target.value);
      updateSDGCalculator();
    });

    const modal = $('#sdg-modal');
    const closeModal = () => modal.classList.remove('open');
    $('#btn-open-sdg').addEventListener('click', () => modal.classList.add('open'));
    $('#btn-close-sdg').addEventListener('click', closeModal);
    $('#btn-close-sdg-ok').addEventListener('click', closeModal);
    modal.addEventListener('click', e => {
      if (e.target === modal) closeModal();
    });

    // Redraw canvas cleanly on resize
    window.addEventListener('resize', () => {
      if (state.step === 5 && state.activeVizTab === 'chart' && state.gaSnapshot) {
        drawConvergenceChart(state.gaSnapshot);
      }
    });
  }

  // ---------------- Boot ----------------
  bindEvents();
  setIntuitionDemo('bad');
  renderMealCards();
  renderEquipmentControls();
  renderComplexitySummary();
  updateSDGCalculator();
})();
