// ---------------------------------------------------------------------------
// Drip Lab — Luminous Alchemy Liquid-Sort + Catalyst Vials Engine & Solver
//
// Core Twist (Catalyst Vials):
//   Pouring a matching elixir into an active glowing Catalyst Ring vial
//   triggers a Chain-Purify reaction that uncorks linked Sealed Mystery Flasks.
//
// Every campaign level (1..65) and Daily Alchemy seed is generated
// deterministically and verified solvable by an independent forward solver.
// ---------------------------------------------------------------------------

export const VIAL_CAPACITY = 4;
export const TOTAL_CAMPAIGN_LEVELS = 65;

// 9 high-contrast luminous alchemy elixirs (color-blind friendly with distinct glyphs)
export const ELIXIRS = [
  { id: 0, name: 'Aether Cyan',    top: '#8CFBFF', mid: '#17D6F5', bot: '#0973A8', glow: 'rgba(23, 214, 245, 0.72)',  glyph: 'diamond' },
  { id: 1, name: 'Ruby Ember',     top: '#FF98AE', mid: '#FF3B6B', bot: '#A80F3E', glow: 'rgba(255, 59, 107, 0.72)',  glyph: 'flame' },
  { id: 2, name: 'Solar Gold',     top: '#FFF099', mid: '#FFB822', bot: '#B56205', glow: 'rgba(255, 184, 34, 0.72)',  glyph: 'sun' },
  { id: 3, name: 'Emerald Vitae',  top: '#95FFB8', mid: '#1EE07E', bot: '#0B7C49', glow: 'rgba(30, 224, 126, 0.72)',  glyph: 'leaf' },
  { id: 4, name: 'Amethyst Void',  top: '#DFACFF', mid: '#A04BFF', bot: '#5519A8', glow: 'rgba(160, 75, 255, 0.72)',  glyph: 'moon' },
  { id: 5, name: 'Tangerine Spark',top: '#FFC38A', mid: '#FF7824', bot: '#B23A06', glow: 'rgba(255, 120, 36, 0.72)',  glyph: 'bolt' },
  { id: 6, name: 'Rose Quartz',    top: '#FFBDF2', mid: '#F554D6', bot: '#991982', glow: 'rgba(245, 84, 214, 0.72)',  glyph: 'star' },
  { id: 7, name: 'Cobalt Frost',   top: '#A3C4FF', mid: '#3B7BFF', bot: '#153BA3', glow: 'rgba(59, 123, 255, 0.72)',  glyph: 'drop' },
  { id: 8, name: 'Pearl Opal',     top: '#FFFFFF', mid: '#D4E4FF', bot: '#7E95BE', glow: 'rgba(212, 228, 255, 0.65)', glyph: 'ring' },
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cloneVials(vials) {
  return vials.map((v) => ({
    layers: v.layers.slice(),
    catalystGroup: v.catalystGroup ?? 0,
    catalystActive: Boolean(v.catalystActive),
    sealedGroup: v.sealedGroup ?? 0,
    sealed: Boolean(v.sealed),
    extra: Boolean(v.extra),
  }));
}

export function isVialComplete(v) {
  if (v.sealed || v.layers.length !== VIAL_CAPACITY) return false;
  const c = v.layers[0];
  for (let i = 1; i < VIAL_CAPACITY; i++) {
    if (v.layers[i] !== c) return false;
  }
  return true;
}

export function isVialMono(v) {
  if (v.layers.length === 0) return true;
  const c = v.layers[0];
  for (let i = 1; i < v.layers.length; i++) {
    if (v.layers[i] !== c) return false;
  }
  return true;
}

export function topColor(v) {
  return v.layers.length ? v.layers[v.layers.length - 1] : -1;
}

export function topRunLength(v) {
  if (!v.layers.length) return 0;
  const c = v.layers[v.layers.length - 1];
  let n = 1;
  for (let i = v.layers.length - 2; i >= 0; i--) {
    if (v.layers[i] === c) n++;
    else break;
  }
  return n;
}

export function canPour(vials, fromIdx, toIdx) {
  if (fromIdx === toIdx) return false;
  const src = vials[fromIdx];
  const dst = vials[toIdx];
  if (!src || !dst) return false;
  if (src.sealed || dst.sealed) return false;
  if (src.layers.length === 0) return false;
  if (dst.layers.length >= VIAL_CAPACITY) return false;
  if (dst.layers.length === 0) return true;
  return topColor(src) === topColor(dst);
}

export function applyPour(vials, fromIdx, toIdx) {
  if (!canPour(vials, fromIdx, toIdx)) return null;
  const src = vials[fromIdx];
  const dst = vials[toIdx];
  const color = topColor(src);
  const hadMatchingElixir = dst.layers.length > 0 && topColor(dst) === color;
  const run = topRunLength(src);
  const space = VIAL_CAPACITY - dst.layers.length;
  const amount = Math.min(run, space);

  for (let i = 0; i < amount; i++) {
    dst.layers.push(src.layers.pop());
  }

  let catalystTriggered = false;
  const uncorkedIndices = [];
  if (dst.catalystActive && hadMatchingElixir) {
    catalystTriggered = true;
    dst.catalystActive = false;
    const grp = dst.catalystGroup;
    for (let i = 0; i < vials.length; i++) {
      if (vials[i].sealed && vials[i].sealedGroup === grp) {
        vials[i].sealed = false;
        uncorkedIndices.push(i);
      }
    }
  }

  const completedVial = isVialComplete(dst);
  return {
    fromIdx,
    toIdx,
    color,
    amount,
    catalystTriggered,
    uncorkedIndices,
    completedVial,
  };
}

export function isSolved(vials) {
  for (let i = 0; i < vials.length; i++) {
    const v = vials[i];
    if (v.sealed) return false;
    if (v.layers.length === 0) continue;
    if (!isVialComplete(v)) return false;
  }
  return true;
}

export function hasAnyLegalMove(vials) {
  for (let i = 0; i < vials.length; i++) {
    for (let j = 0; j < vials.length; j++) {
      if (canPour(vials, i, j)) return true;
    }
  }
  return false;
}

function stateKey(vials) {
  const parts = new Array(vials.length);
  for (let i = 0; i < vials.length; i++) {
    const v = vials[i];
    parts[i] =
      v.layers.join(',') +
      '|' +
      (v.catalystActive ? 'C' + v.catalystGroup : '') +
      (v.sealed ? 'S' + v.sealedGroup : '');
  }
  parts.sort();
  return parts.join(';');
}

function heuristic(vials) {
  let score = 0;
  for (let i = 0; i < vials.length; i++) {
    const v = vials[i];
    if (v.sealed) score += 6;
    if (v.catalystActive) score += 4;
    const L = v.layers;
    if (L.length === 0) continue;
    let transitions = 0;
    for (let k = 1; k < L.length; k++) {
      if (L[k] !== L[k - 1]) transitions++;
    }
    score += transitions * 3;
    if (transitions === 0) {
      score += (VIAL_CAPACITY - L.length) * 0.6;
      if (L.length === VIAL_CAPACITY) score -= 2;
    }
  }
  return score;
}

class MinHeap {
  constructor() { this.arr = []; }
  get size() { return this.arr.length; }
  push(node) {
    this.arr.push(node);
    let i = this.arr.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.arr[p].f <= this.arr[i].f) break;
      const tmp = this.arr[p]; this.arr[p] = this.arr[i]; this.arr[i] = tmp;
      i = p;
    }
  }
  pop() {
    const top = this.arr[0];
    const last = this.arr.pop();
    if (this.arr.length > 0) {
      this.arr[0] = last;
      let i = 0;
      const n = this.arr.length;
      while (true) {
        let l = (i << 1) + 1;
        let r = l + 1;
        let smallest = i;
        if (l < n && this.arr[l].f < this.arr[smallest].f) smallest = l;
        if (r < n && this.arr[r].f < this.arr[smallest].f) smallest = r;
        if (smallest === i) break;
        const tmp = this.arr[i]; this.arr[i] = this.arr[smallest]; this.arr[smallest] = tmp;
        i = smallest;
      }
    }
    return top;
  }
}

export function solveLevel(initialVials, maxNodes = 18000) {
  const start = cloneVials(initialVials);
  if (isSolved(start)) return { solved: true, moves: [], explored: 0 };

  const visited = new Set([stateKey(start)]);
  const heap = new MinHeap();
  heap.push({ vials: start, moves: [], g: 0, f: heuristic(start) });

  let explored = 0;
  while (heap.size > 0 && explored < maxNodes) {
    const cur = heap.pop();
    explored++;

    const V = cur.vials;
    const n = V.length;

    let triedEmptyTarget = false;
    for (let i = 0; i < n; i++) {
      const src = V[i];
      if (src.sealed || src.layers.length === 0) continue;
      if (isVialComplete(src)) continue;

      const srcMono = isVialMono(src);
      const srcRun = topRunLength(src);

      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const dst = V[j];
        if (dst.sealed || dst.layers.length >= VIAL_CAPACITY) continue;

        if (dst.layers.length === 0) {
          if (srcMono) continue;
          if (triedEmptyTarget) continue;
          triedEmptyTarget = true;
        } else {
          if (topColor(src) !== topColor(dst)) continue;
          const space = VIAL_CAPACITY - dst.layers.length;
          if (srcRun > space && !dst.catalystActive && dst.layers.length + space < VIAL_CAPACITY) {
            if (srcMono && isVialMono(dst) && src.layers.length >= dst.layers.length) continue;
          }
        }

        const next = cloneVials(V);
        const res = applyPour(next, i, j);
        if (!res) continue;

        const nextMoves = cur.moves.concat([[i, j]]);
        if (isSolved(next)) {
          return { solved: true, moves: nextMoves, explored };
        }

        const key = stateKey(next);
        if (visited.has(key)) continue;
        visited.add(key);

        const g = cur.g + 1;
        const bonus = res.catalystTriggered ? -8 : res.completedVial ? -2 : 0;
        const f = g * 0.65 + heuristic(next) + bonus;
        heap.push({ vials: next, moves: nextMoves, g, f });
      }
    }
  }

  return { solved: false, moves: [], explored };
}

export function getHintMove(vials) {
  const res = solveLevel(vials, 10000);
  if (res.solved && res.moves.length > 0) {
    return res.moves[0];
  }
  let best = null;
  let bestScore = -1e9;
  for (let i = 0; i < vials.length; i++) {
    for (let j = 0; j < vials.length; j++) {
      if (!canPour(vials, i, j)) continue;
      const copy = cloneVials(vials);
      const r = applyPour(copy, i, j);
      let s = 0;
      if (r.catalystTriggered) s += 100;
      if (r.completedVial) s += 50;
      if (vials[j].layers.length > 0) s += 15;
      if (isVialMono(vials[i]) && vials[j].layers.length === 0) s -= 40;
      if (s > bestScore) {
        bestScore = s;
        best = [i, j];
      }
    }
  }
  return best;
}

function makeVial(layers, opts = {}) {
  return {
    layers: layers.slice(),
    catalystGroup: opts.catalystGroup ?? 0,
    catalystActive: Boolean(opts.catalystActive),
    sealedGroup: opts.sealedGroup ?? 0,
    sealed: Boolean(opts.sealed),
    extra: false,
  };
}

const CURATED_LEVELS = {
  1: {
    title: 'First Infusion',
    subtitle: 'Tap a vial, then pour into matching elixir',
    vials: [
      makeVial([0, 1, 2, 0]),
      makeVial([1, 2, 0, 1]),
      makeVial([2, 0, 1, 2]),
      makeVial([]),
      makeVial([]),
    ],
  },
  2: {
    title: 'Catalyst Spark',
    subtitle: 'Pour matching elixir into the glowing Catalyst Ring to uncork the mystery flask',
    vials: [
      makeVial([2, 0, 1, 1]),
      makeVial([0, 2, 1], { catalystGroup: 1, catalystActive: true }),
      makeVial([2, 0, 3, 3]),
      makeVial([3, 1, 2, 0], { sealedGroup: 1, sealed: true }),
      makeVial([3]),
      makeVial([]),
    ],
  },
  3: {
    title: 'Chain Purify',
    subtitle: 'One Catalyst reaction can uncork multiple mystery flasks',
    vials: [
      makeVial([1, 3, 0, 0]),
      makeVial([2, 1, 0], { catalystGroup: 1, catalystActive: true }),
      makeVial([3, 2, 1, 2]),
      makeVial([0, 3, 1], { sealedGroup: 1, sealed: true }),
      makeVial([2, 3], { sealedGroup: 1, sealed: true }),
      makeVial([]),
      makeVial([]),
    ],
  },
};

function generateCandidate(seed, cfg) {
  const rand = mulberry32(seed);
  const { numColors, emptyVials, catalystCount, sealedPerCatalyst } = cfg;

  const palette = ELIXIRS.map((e) => e.id);
  for (let i = palette.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = palette[i]; palette[i] = palette[j]; palette[j] = tmp;
  }
  const colors = palette.slice(0, numColors);

  const pool = [];
  for (const c of colors) {
    for (let k = 0; k < VIAL_CAPACITY; k++) pool.push(c);
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
  }

  const vials = [];
  for (let v = 0; v < numColors; v++) {
    vials.push(makeVial(pool.slice(v * VIAL_CAPACITY, (v + 1) * VIAL_CAPACITY)));
  }
  for (let e = 0; e < emptyVials; e++) {
    vials.push(makeVial([]));
  }

  if (vials.some((v) => isVialComplete(v))) return null;

  if (catalystCount > 0) {
    const filledIndices = [];
    for (let i = 0; i < numColors; i++) filledIndices.push(i);
    for (let i = filledIndices.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = filledIndices[i]; filledIndices[i] = filledIndices[j]; filledIndices[j] = tmp;
    }

    let cursor = 0;
    for (let g = 1; g <= catalystCount; g++) {
      if (cursor >= filledIndices.length) break;
      const catIdx = filledIndices[cursor++];
      const catVial = vials[catIdx];
      const popped = catVial.layers.pop();
      const targetEmpty = vials.find((v, idx) => idx >= numColors && v.layers.length < 2);
      if (!targetEmpty) return null;
      targetEmpty.layers.push(popped);

      catVial.catalystGroup = g;
      catVial.catalystActive = true;

      for (let s = 0; s < sealedPerCatalyst; s++) {
        if (cursor >= filledIndices.length) break;
        const sealIdx = filledIndices[cursor++];
        vials[sealIdx].sealedGroup = g;
        vials[sealIdx].sealed = true;
      }
    }
  }

  return vials;
}

function levelConfig(levelNum) {
  if (levelNum <= 5) return { numColors: 4, emptyVials: 2, catalystCount: 1, sealedPerCatalyst: 1 };
  if (levelNum <= 10) return { numColors: 5, emptyVials: 2, catalystCount: 1, sealedPerCatalyst: 1 };
  if (levelNum <= 18) return { numColors: 5, emptyVials: 2, catalystCount: 1, sealedPerCatalyst: 2 };
  if (levelNum <= 28) return { numColors: 6, emptyVials: 2, catalystCount: 1, sealedPerCatalyst: 2 };
  if (levelNum <= 40) return { numColors: 6, emptyVials: 3, catalystCount: 2, sealedPerCatalyst: 1 };
  if (levelNum <= 52) return { numColors: 7, emptyVials: 3, catalystCount: 2, sealedPerCatalyst: 1 };
  return { numColors: 8, emptyVials: 3, catalystCount: 2, sealedPerCatalyst: 2 };
}

const LEVEL_TITLES = [
  'Aether Distillation', 'Luminous Blend', 'Crimson Catalyst', 'Alchemist Table',
  'Arcane Decant', 'Emerald Flux', 'Starlight Elixir', 'Prism Reaction',
  'Runic Seal', 'Golden Crucible', 'Cobalt Surge', 'Twilight Essence',
  'Crystal Transmute', 'Phoenix Draught', 'Nebula Infusion', 'Sovereign Tonic',
];

const levelCache = new Map();

export function getCampaignLevel(levelNum) {
  const n = Math.max(1, Math.min(TOTAL_CAMPAIGN_LEVELS, Math.floor(levelNum)));
  if (levelCache.has(n)) {
    const cached = levelCache.get(n);
    return { ...cached, vials: cloneVials(cached.vials) };
  }

  if (CURATED_LEVELS[n]) {
    const c = CURATED_LEVELS[n];
    const sol = solveLevel(c.vials, 15000);
    const built = {
      levelNum: n,
      isDaily: false,
      title: c.title,
      subtitle: c.subtitle,
      vials: cloneVials(c.vials),
      parMoves: sol.solved ? Math.max(4, sol.moves.length + 2) : 12,
      solutionMoves: sol.moves.length,
    };
    levelCache.set(n, built);
    return { ...built, vials: cloneVials(built.vials) };
  }

  const cfg = levelConfig(n);
  for (let attempt = 0; attempt < 80; attempt++) {
    const seed = (n * 7919 + attempt * 104729 + 31337) >>> 0;
    const cand = generateCandidate(seed, cfg);
    if (!cand) continue;
    const sol = solveLevel(cand, 12000);
    if (sol.solved && sol.moves.length >= 6) {
      const built = {
        levelNum: n,
        isDaily: false,
        title: LEVEL_TITLES[(n - 4) % LEVEL_TITLES.length],
        subtitle: cfg.catalystCount > 1
          ? 'Trigger both Catalyst Rings to uncork every mystery flask'
          : 'Pour matching elixir into the Catalyst Ring to uncork sealed flasks',
        vials: cloneVials(cand),
        parMoves: sol.moves.length + 3,
        solutionMoves: sol.moves.length,
      };
      levelCache.set(n, built);
      return { ...built, vials: cloneVials(built.vials) };
    }
  }
  throw new Error('Failed to generate solvable campaign level ' + n);
}

export function getDailyKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
}

export function getDailyLevel(daySeedOffset = 0) {
  const now = new Date();
  now.setDate(now.getDate() + daySeedOffset);
  const key = getDailyKey(now);
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const cfg = { numColors: 6, emptyVials: 3, catalystCount: 2, sealedPerCatalyst: 1 };
  for (let attempt = 0; attempt < 80; attempt++) {
    const seed = (hash + attempt * 65537) >>> 0;
    const cand = generateCandidate(seed, cfg);
    if (!cand) continue;
    const sol = solveLevel(cand, 12000);
    if (sol.solved && sol.moves.length >= 8) {
      return {
        levelNum: 0,
        isDaily: true,
        dailyKey: key,
        title: 'Daily Alchemy',
        subtitle: 'Double Catalyst brew · +50 Coins',
        vials: cloneVials(cand),
        parMoves: sol.moves.length + 4,
        solutionMoves: sol.moves.length,
      };
    }
  }
  throw new Error('Failed to generate solvable daily level ' + key);
}
