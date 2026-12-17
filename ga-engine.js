/**
 * ChefSync — Real In-Browser Resource-Constrained Project Scheduling (RCPSP)
 * Genetic Algorithm Engine.
 *
 * Representation (Dual-Part Genome):
 *   1. order: Precedence-feasible Activity List permutation [t_1, ..., t_N]
 *   2. delays: Per-task intentional start offset (for hot-dish JIT synchronization)
 *
 * Operators:
 *   - Decoding: Serial Schedule Generation Scheme (SSGS) with exact slot assignment
 *   - Selection: k-way Tournament Selection (k = 3) + Elitism (top 2)
 *   - Crossover: Hartmann 1-Point Precedence-Preserving Order Crossover + Uniform Delay Crossover
 *   - Mutation: Valid-Window Topological Shift Mutation + Bounded Step Delay Mutation
 *
 * Hard Constraints Guaranteed 100% by Construction & Explicitly Audited:
 *   (1) Precedence DAG edges (s_j >= s_i + d_i)
 *   (2) Cook active-attention capacity (sum active tasks at t <= H)
 *   (3) Equipment/appliance capacity per resource k (sum usage at t <= R_k)
 *   (4) Non-preemptive, complete execution of all N tasks
 *
 * Soft Constraints Penalized in Objective Function:
 *   F(chrom) = C_max + 0.08 * CoolingPenalty + 0.02 * CookIdleGaps
 */

const ChefOptEngine = (() => {
  const DELAY_INIT_POOL = [0, 0, 0, 0, 0, 2, 4, 6, 8, 12];
  const COOLING_WEIGHT = 0.08;
  const IDLE_WEIGHT = 0.02;
  const COOLING_TOLERANCE_MIN = 3;

  function buildGraphMeta(tasks) {
    const taskMap = new Map();
    const succs = new Map();
    const preds = new Map();
    for (const t of tasks) {
      taskMap.set(t.id, t);
      succs.set(t.id, []);
      preds.set(t.id, [...(t.deps || [])]);
    }
    for (const t of tasks) {
      for (const p of (t.deps || [])) {
        if (succs.has(p)) succs.get(p).push(t.id);
      }
    }
    return { taskMap, succs, preds };
  }

  /**
   * Detect if a task list contains any cycle (used by Custom Meal Builder).
   */
  function hasCycle(tasks) {
    const { succs } = buildGraphMeta(tasks);
    const indeg = new Map();
    for (const t of tasks) indeg.set(t.id, (t.deps || []).filter(d => succs.has(d)).length);
    const q = [];
    for (const [id, d] of indeg.entries()) if (d === 0) q.push(id);
    let visited = 0;
    while (q.length) {
      const u = q.shift();
      visited++;
      for (const v of succs.get(u)) {
        indeg.set(v, indeg.get(v) - 1);
        if (indeg.get(v) === 0) q.push(v);
      }
    }
    return visited !== tasks.length;
  }

  /**
   * Compute Theoretical Critical Path Lower Bound (longest precedence chain ignoring capacities)
   * and Active-Work Lower Bound (ceil(sum active dur / cooks)).
   */
  function computeBounds(tasks, caps) {
    const { taskMap } = buildGraphMeta(tasks);
    const memo = new Map();
    function dp(id) {
      if (memo.has(id)) return memo.get(id);
      const t = taskMap.get(id);
      if (!t) return 0;
      let maxPrev = 0;
      for (const p of (t.deps || [])) {
        if (taskMap.has(p)) maxPrev = Math.max(maxPrev, dp(p));
      }
      const val = t.dur + maxPrev;
      memo.set(id, val);
      return val;
    }
    let criticalPath = 0;
    let sequentialSum = 0;
    let activeSum = 0;
    let passiveSum = 0;
    for (const t of tasks) {
      criticalPath = Math.max(criticalPath, dp(t.id));
      sequentialSum += t.dur;
      if (t.active) activeSum += t.dur;
      else passiveSum += t.dur;
    }
    const cookBound = Math.ceil(activeSum / Math.max(1, caps.cook || 1));
    const lowerBound = Math.max(criticalPath, cookBound);
    return { criticalPath, cookBound, lowerBound, sequentialSum, activeSum, passiveSum };
  }

  /**
   * Generate a uniformly randomized valid topological ordering of the task DAG.
   */
  function randomTopologicalOrder(tasks) {
    const { succs } = buildGraphMeta(tasks);
    const indeg = new Map();
    for (const t of tasks) {
      indeg.set(t.id, (t.deps || []).filter(d => succs.has(d)).length);
    }
    const available = [];
    for (const [id, deg] of indeg.entries()) {
      if (deg === 0) available.push(id);
    }
    const order = [];
    while (available.length > 0) {
      const pickIdx = Math.floor(Math.random() * available.length);
      const tid = available.splice(pickIdx, 1)[0];
      order.push(tid);
      for (const nxt of succs.get(tid)) {
        const nd = indeg.get(nxt) - 1;
        indeg.set(nxt, nd);
        if (nd === 0) available.push(nxt);
      }
    }
    return order;
  }

  /**
   * Greedy longest-downstream-chain heuristic (used for "Auto-Finish Rest" helper in Game Mode).
   */
  function greedyCompleteOrder(tasks, partialOrder) {
    const { taskMap, succs } = buildGraphMeta(tasks);
    const placed = new Set(partialOrder);
    const order = [...partialOrder];
    // Compute remaining critical tail length for priority
    const tailMemo = new Map();
    function tailLen(id) {
      if (tailMemo.has(id)) return tailMemo.get(id);
      const t = taskMap.get(id);
      let best = 0;
      for (const sc of succs.get(id)) best = Math.max(best, tailLen(sc));
      const v = t.dur + best;
      tailMemo.set(id, v);
      return v;
    }
    while (order.length < tasks.length) {
      const ready = tasks.filter(t => !placed.has(t.id) && (t.deps || []).every(d => placed.has(d)));
      if (!ready.length) break;
      ready.sort((a, b) => {
        // Favor longer remaining chains, passive starters earlier, hot finishes slightly later
        const scoreA = tailLen(a.id) + (a.active ? 0 : 4) - (a.hot ? 3 : 0);
        const scoreB = tailLen(b.id) + (b.active ? 0 : 4) - (b.hot ? 3 : 0);
        return scoreB - scoreA;
      });
      const pick = ready[0];
      order.push(pick.id);
      placed.add(pick.id);
    }
    return order;
  }

  /**
   * Serial Schedule Generation Scheme (SSGS) Decoder.
   * Converts a chromosome { order, delays } into exact start/end times,
   * specific resource slot assignments (e.g., Burner #1 vs Burner #2),
   * makespan, cooling penalty, cook idle time, and composite fitness.
   */
  function decodeSchedule(tasks, chrom, caps) {
    const { taskMap } = buildGraphMeta(tasks);
    const order = chrom.order;
    const delays = chrom.delays || {};

    // Per-resource, per-unit timeline arrays: slots[resKey][unitIdx] = [[s, e], ...]
    const slots = {};
    const allResKeys = new Set(['cook', ...Object.keys(caps)]);
    for (const t of tasks) {
      for (const r of (t.res || [])) allResKeys.add(r);
    }
    for (const rk of allResKeys) {
      const cap = Math.max(1, caps[rk] || 1);
      slots[rk] = Array.from({ length: cap }, () => []);
    }

    function findFreeUnit(rk, s, e) {
      const unitLists = slots[rk];
      for (let u = 0; u < unitLists.length; u++) {
        let conflict = false;
        const intervals = unitLists[u];
        for (let k = 0; k < intervals.length; k++) {
          if (s < intervals[k][1] && e > intervals[k][0]) {
            conflict = true;
            break;
          }
        }
        if (!conflict) return u;
      }
      return -1;
    }

    const starts = {};
    const ends = {};
    const assignedUnits = {};

    for (let i = 0; i < order.length; i++) {
      const tid = order[i];
      const tk = taskMap.get(tid);
      if (!tk) continue;

      let earliest = 0;
      const deps = tk.deps || [];
      for (let d = 0; d < deps.length; d++) {
        const pe = ends[deps[d]];
        if (pe !== undefined && pe > earliest) earliest = pe;
      }
      earliest += (delays[tid] || 0);

      let s = earliest;
      const reqRes = tk.res || [];
      let cookUnit = -1;
      let resUnits = {};

      // Scan forward until cook (if active) and all required appliances have a free unit
      while (true) {
        const e = s + tk.dur;
        let ok = true;
        if (tk.active) {
          cookUnit = findFreeUnit('cook', s, e);
          if (cookUnit === -1) ok = false;
        }
        if (ok) {
          resUnits = {};
          for (let r = 0; r < reqRes.length; r++) {
            const rKey = reqRes[r];
            const uIdx = findFreeUnit(rKey, s, e);
            if (uIdx === -1) {
              ok = false;
              break;
            }
            resUnits[rKey] = uIdx;
          }
        }
        if (ok) break;
        s++;
      }

      const e = s + tk.dur;
      starts[tid] = s;
      ends[tid] = e;
      assignedUnits[tid] = { cook: tk.active ? cookUnit : null, res: resUnits };

      if (tk.active) {
        slots.cook[cookUnit].push([s, e]);
      }
      for (let r = 0; r < reqRes.length; r++) {
        const rKey = reqRes[r];
        slots[rKey][resUnits[rKey]].push([s, e]);
      }
    }

    let cmax = 0;
    for (const tid of order) {
      if (ends[tid] > cmax) cmax = ends[tid];
    }

    // Soft constraint 1: Hot dish cooling penalty (finishing > 3 min before meal completion)
    let coolingPenalty = 0;
    const hotDishes = [];
    for (const tid of order) {
      const tk = taskMap.get(tid);
      if (tk && tk.hot) {
        const waitMin = Math.max(0, (cmax - COOLING_TOLERANCE_MIN) - ends[tid]);
        coolingPenalty += waitMin;
        hotDishes.push({ id: tid, name: tk.name, end: ends[tid], waitBeforePlate: Math.max(0, cmax - ends[tid]), excessCool: waitMin });
      }
    }

    // Soft constraint 2: Cook active idle gaps (unproductive waiting time for Cook #1)
    let idleGaps = 0;
    const cookIntervals = [...slots.cook[0]].sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < cookIntervals.length; i++) {
      if (cookIntervals[i][0] > cookIntervals[i - 1][1]) {
        idleGaps += (cookIntervals[i][0] - cookIntervals[i - 1][1]);
      }
    }

    const fitness = Number((cmax + COOLING_WEIGHT * coolingPenalty + IDLE_WEIGHT * idleGaps).toFixed(4));

    // Freshness percentage: 100% if zero excess cooling; drops smoothly per cooling minute
    const freshnessPct = hotDishes.length === 0
      ? 100
      : Math.max(25, Math.round(100 - (coolingPenalty / (hotDishes.length * 10)) * 100));

    // Peak simultaneous active+passive parallelism
    let maxParallel = 0;
    let totalTaskMinutes = 0;
    for (const tid of order) totalTaskMinutes += taskMap.get(tid).dur;
    for (let t = 0; t < cmax; t++) {
      let running = 0;
      for (const tid of order) {
        if (starts[tid] <= t && t < ends[tid]) running++;
      }
      if (running > maxParallel) maxParallel = running;
    }

    const items = order.map(tid => {
      const tk = taskMap.get(tid);
      return {
        ...tk,
        start: starts[tid],
        end: ends[tid],
        cookUnit: assignedUnits[tid].cook,
        resUnits: assignedUnits[tid].res
      };
    });

    return {
      cmax,
      coolingPenalty,
      idleGaps,
      fitness,
      freshnessPct,
      maxParallel,
      totalTaskMinutes,
      hotDishes,
      starts,
      ends,
      items,
      order: [...order],
      delays: { ...delays }
    };
  }

  /**
   * Independent Hard-Constraint Auditor.
   * Explicitly checks every scheduled item against all 4 hard constraints.
   */
  function auditHardConstraints(tasks, schedule, caps) {
    const violations = [];
    const { taskMap } = buildGraphMeta(tasks);

    // 1. Completeness
    if (schedule.items.length !== tasks.length) {
      violations.push(`Completeness: scheduled ${schedule.items.length}/${tasks.length} tasks.`);
    }

    // 2. Precedence
    for (const item of schedule.items) {
      for (const dep of (item.deps || [])) {
        if (!taskMap.has(dep)) continue;
        const depEnd = schedule.ends[dep];
        if (depEnd === undefined || item.start < depEnd) {
          violations.push(`Precedence broken: ${item.name} starts at ${item.start}m before ${dep} ends at ${depEnd}m.`);
        }
      }
    }

    // 3 & 4. Cook capacity and Appliance capacities at every minute t
    for (let t = 0; t < schedule.cmax; t++) {
      let activeNow = 0;
      const resCount = {};
      for (const item of schedule.items) {
        if (item.start <= t && t < item.end) {
          if (item.active) activeNow++;
          for (const r of (item.res || [])) {
            resCount[r] = (resCount[r] || 0) + 1;
          }
        }
      }
      if (activeNow > (caps.cook || 1)) {
        violations.push(`Cook overload at minute ${t}: ${activeNow} active tasks > ${caps.cook} cook(s).`);
        break;
      }
      for (const [r, cnt] of Object.entries(resCount)) {
        const lim = caps[r] || 1;
        if (cnt > lim) {
          violations.push(`Resource ${r} overload at minute ${t}: ${cnt} > ${lim}.`);
          break;
        }
      }
    }

    return {
      valid: violations.length === 0,
      violationCount: violations.length,
      violations
    };
  }

  function randomChromosome(tasks) {
    const order = randomTopologicalOrder(tasks);
    const delays = {};
    for (const t of tasks) {
      delays[t.id] = t.hot
        ? DELAY_INIT_POOL[Math.floor(Math.random() * DELAY_INIT_POOL.length)]
        : 0;
    }
    return { order, delays };
  }

  /**
   * Hartmann's 1-Point Precedence-Preserving Order Crossover + Uniform Delay Crossover.
   * Mathematically guaranteed to preserve topological feasibility for any DAG.
   */
  function crossover(parentA, parentB, tasks) {
    const n = parentA.order.length;
    const cut = 1 + Math.floor(Math.random() * Math.max(1, n - 1));
    const prefix = parentA.order.slice(0, cut);
    const inPrefix = new Set(prefix);
    const suffix = [];
    for (let i = 0; i < parentB.order.length; i++) {
      const gene = parentB.order[i];
      if (!inPrefix.has(gene)) suffix.push(gene);
    }
    const childOrder = prefix.concat(suffix);

    const childDelays = {};
    for (let i = 0; i < tasks.length; i++) {
      const tid = tasks[i].id;
      childDelays[tid] = Math.random() < 0.5 ? (parentA.delays[tid] || 0) : (parentB.delays[tid] || 0);
    }
    return { order: childOrder, delays: childDelays };
  }

  /**
   * Precedence-Preserving Valid-Window Shift Mutation + Bounded Step Delay Mutation.
   */
  function mutate(chrom, tasks, graphMeta) {
    const order = [...chrom.order];
    const delays = { ...chrom.delays };
    const { taskMap, succs } = graphMeta;

    // 1. Shift one random task to a valid index strictly between its latest predecessor and earliest successor
    if (Math.random() < 0.78 && order.length > 1) {
      const idx = Math.floor(Math.random() * order.length);
      const tid = order[idx];
      const tk = taskMap.get(tid);

      let lo = 0;
      for (const p of (tk.deps || [])) {
        const pi = order.indexOf(p);
        if (pi + 1 > lo) lo = pi + 1;
      }
      let hi = order.length - 1;
      for (const sc of succs.get(tid)) {
        const si = order.indexOf(sc);
        if (si !== -1 && si - 1 < hi) hi = si - 1;
      }

      if (lo < hi) {
        let target = lo + Math.floor(Math.random() * (hi - lo + 1));
        if (target === idx) target = idx < hi ? idx + 1 : idx - 1;
        order.splice(idx, 1);
        order.splice(target, 0, tid);
      }
    }

    // 2. Adjust hot-dish timing delay to synchronize hot finishing times without sacrificing C_max
    const hotTasks = tasks.filter(t => t.hot);
    if (hotTasks.length > 0 && Math.random() < 0.72) {
      const ht = hotTasks[Math.floor(Math.random() * hotTasks.length)];
      if (Math.random() < 0.25) {
        delays[ht.id] = 0;
      } else {
        const steps = [-4, -2, -1, 1, 2, 4];
        const delta = steps[Math.floor(Math.random() * steps.length)];
        delays[ht.id] = Math.max(0, Math.min(18, (delays[ht.id] || 0) + delta));
      }
    }

    return { order, delays };
  }

  /**
   * Stateful Step-by-Step Genetic Algorithm Session (with parallel equal-budget Random Search).
   * Designed to be stepped generation-by-generation via requestAnimationFrame for live visualization!
   */
  function createOptimizerSession(tasks, caps, config = {}) {
    const popSize = Math.max(12, Math.min(100, config.popSize || 40));
    const maxGenerations = Math.max(15, Math.min(150, config.generations || 60));
    const mutationRate = config.mutationRate ?? 0.45;
    const crossoverRate = 0.85;
    const tournamentSize = 3;
    const eliteCount = 2;

    const graphMeta = buildGraphMeta(tasks);
    const bounds = computeBounds(tasks, caps);

    // Initialize GA population
    let population = Array.from({ length: popSize }, () => randomChromosome(tasks));
    let scoredPop = population.map(chrom => ({
      chrom,
      result: decodeSchedule(tasks, chrom, caps)
    }));
    scoredPop.sort((a, b) => a.result.fitness - b.result.fitness);

    // Equal-budget Random Search tracker (runs exactly `popSize` random samples per generation!)
    let rsBest = null;
    for (let i = 0; i < popSize; i++) {
      const rc = randomChromosome(tasks);
      const rr = decodeSchedule(tasks, rc, caps);
      if (!rsBest || rr.fitness < rsBest.fitness) rsBest = rr;
    }

    let generation = 1;
    let evaluations = popSize;

    const history = [];
    function recordStats() {
      const avgFit = scoredPop.reduce((acc, x) => acc + x.result.fitness, 0) / scoredPop.length;
      const best = scoredPop[0].result;
      history.push({
        gen: generation,
        evals: evaluations,
        gaBestFitness: best.fitness,
        gaBestCmax: best.cmax,
        gaAvgFitness: Number(avgFit.toFixed(2)),
        rsBestFitness: rsBest.fitness,
        rsBestCmax: rsBest.cmax
      });
    }
    recordStats();

    function tournamentPick() {
      let best = scoredPop[Math.floor(Math.random() * scoredPop.length)];
      for (let k = 1; k < tournamentSize; k++) {
        const cand = scoredPop[Math.floor(Math.random() * scoredPop.length)];
        if (cand.result.fitness < best.result.fitness) best = cand;
      }
      return best.chrom;
    }

    function stepGeneration() {
      if (generation >= maxGenerations) return false;

      const nextPop = [];
      // Elitism: preserve top solutions untouched
      for (let e = 0; e < Math.min(eliteCount, scoredPop.length); e++) {
        nextPop.push({
          order: [...scoredPop[e].chrom.order],
          delays: { ...scoredPop[e].chrom.delays }
        });
      }

      while (nextPop.length < popSize) {
        const p1 = tournamentPick();
        const p2 = tournamentPick();
        let child = Math.random() < crossoverRate
          ? crossover(p1, p2, tasks)
          : { order: [...p1.order], delays: { ...p1.delays } };
        if (Math.random() < mutationRate) {
          child = mutate(child, tasks, graphMeta);
        }
        nextPop.push(child);
      }

      population = nextPop;
      scoredPop = population.map(chrom => ({
        chrom,
        result: decodeSchedule(tasks, chrom, caps)
      }));
      scoredPop.sort((a, b) => a.result.fitness - b.result.fitness);

      // Advance equal-budget Random Search by `popSize` evaluations
      for (let i = 0; i < popSize; i++) {
        const rc = randomChromosome(tasks);
        const rr = decodeSchedule(tasks, rc, caps);
        if (rr.fitness < rsBest.fitness) rsBest = rr;
      }

      generation++;
      evaluations += popSize;
      recordStats();
      return generation < maxGenerations;
    }

    function getSnapshot() {
      const bestResult = scoredPop[0].result;
      const audit = auditHardConstraints(tasks, bestResult, caps);
      return {
        generation,
        maxGenerations,
        evaluations,
        done: generation >= maxGenerations,
        bounds,
        gaBest: bestResult,
        rsBest,
        audit,
        history: [...history]
      };
    }

    return {
      stepGeneration,
      getSnapshot
    };
  }

  return {
    buildGraphMeta,
    hasCycle,
    computeBounds,
    randomTopologicalOrder,
    greedyCompleteOrder,
    decodeSchedule,
    auditHardConstraints,
    createOptimizerSession
  };
})();
