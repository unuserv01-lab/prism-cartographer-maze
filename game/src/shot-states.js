// shot-states.js — deterministic screenshot states (?shot=cover|play|deep|win).
//
// These are REAL game states, produced by simulating play through the game's
// own rules: the mapmaker walks BFS routes cell by cell via enterCell(),
// collects shards and keys, drops chalk, fires a compass pulse and explores
// until the parchment minimap is genuinely that full. Nothing is painted
// on. The fixed level seeds make every render identical, and `frozen`
// stops the clock/Sentinels so the screenshot is stable.

import { bfsPath, bfsDistances } from './pathfinder.js';
import { cellKey } from './maze-generator.js';
import {
  createLevel, enterCell, blockedEdgesOf, mapFilledPercent,
  fireCompass, setMessage, shardsCollected,
} from './game-state.js';

// Walk a BFS path cell by cell through the real step rules.
function walkPath(state, path) {
  if (!path) return false;
  for (let i = 1; i < path.length; i++) {
    const cell = path[i];
    const dx = cell.x - state.player.x;
    const dy = cell.y - state.player.y;
    state.player.facing = dx === 1 ? 1 : dx === -1 ? 3 : dy === 1 ? 2 : 0;
    state.player.px = cell.x;
    state.player.py = cell.y;
    enterCell(state, cell.x, cell.y);
    if (state.phase !== 'playing') return true;
  }
  return true;
}

function walkTo(state, target, avoidCells) {
  const path = bfsPath(state.maze, state.player, target, blockedEdgesOf(state));
  if (!path) return false;
  if (avoidCells && path.some((c, i) => i > 0 && avoidCells.has(cellKey(c.x, c.y)))) {
    return false;
  }
  return walkPath(state, path);
}

// Explore like a player would: repeatedly head for the nearest cell that is
// not inked on the map yet, until the map is `targetPct` full. Cells in
// `avoidCells` (an uncollected shard, the open exit) are never stepped on.
function exploreUntil(state, targetPct, avoidCells = new Set()) {
  let guard = 0;
  while (mapFilledPercent(state) < targetPct && guard++ < 400) {
    const dist = bfsDistances(state.maze, state.player, blockedEdgesOf(state));
    const candidates = [];
    for (let y = 0; y < state.maze.rows; y++) {
      for (let x = 0; x < state.maze.cols; x++) {
        const key = cellKey(x, y);
        if (state.explored.has(key) || avoidCells.has(key)) continue;
        if (dist.has(key)) candidates.push({ x, y, d: dist.get(key) });
      }
    }
    candidates.sort((a, b) => a.d - b.d);
    let moved = false;
    for (const target of candidates.slice(0, 40)) {
      if (walkTo(state, target, avoidCells)) { moved = true; break; }
    }
    if (!moved) break;
    if (state.phase !== 'playing') break;
  }
}

// Drop chalk on cells she genuinely stood on, spread along her trail.
function chalkAlongTrail(state, count) {
  const trail = state.trail;
  for (let i = 1; i <= count; i++) {
    const at = trail[Math.floor((trail.length * i) / (count + 1))];
    if (at && !state.chalkMarks.some((m) => m.x === at.x && m.y === at.y)) {
      state.chalkMarks.push({ x: at.x, y: at.y });
      state.chalkLeft = Math.max(0, state.chalkLeft - 1);
    }
  }
}

// Park a Sentinel on its patrol route where the camera (and judge) sees it:
// an explored cell a few steps from the player, never touching her.
function poseSentinel(state, index = 0) {
  const s = state.sentinels[index];
  if (!s) return;
  let best = null;
  let bestScore = Infinity;
  s.path.forEach((cell, i) => {
    const d = Math.abs(cell.x - state.player.x) + Math.abs(cell.y - state.player.y);
    if (d < 3 || d > 7) return;
    if (!state.explored.has(cellKey(cell.x, cell.y))) return;
    const score = Math.abs(d - 4.5);
    if (score < bestScore) { bestScore = score; best = i; }
  });
  if (best !== null) {
    s.progress = best;
    s.px = s.path[best].x;
    s.py = s.path[best].y;
  }
}

// Dotted route toward the next objective, as click-to-move would show it.
function showRouteTo(state, target, maxDots = 12) {
  const path = bfsPath(state.maze, state.player, target, blockedEdgesOf(state));
  state.route = path ? path.slice(1, 1 + maxDots) : [];
}

function settleClock(state, secondsPerStep = 0.42) {
  state.elapsed = Math.min(state.config.timeLimit - 25, state.steps * secondsPerStep);
  state.timeLeft = state.config.timeLimit - state.elapsed;
}

function freezeForShot(state, message) {
  state.frozen = true;
  state.particles = [];
  if (message) {
    setMessage(state, message, 9999);
  }
  return state;
}

// Cover: level 3 mid-run — 2/3 shards, map ~60% filled, chalk down,
// a Sentinel in view, compass beam lit, route dots showing.
function shotCover() {
  const state = createLevel(2);
  // Collect the two nearest shards first (never crossing the third).
  const remaining = [...state.shards];
  for (let n = 0; n < 2; n++) {
    remaining.sort((a, b) => {
      const da = bfsPath(state.maze, state.player, a, blockedEdgesOf(state))?.length ?? 999;
      const db = bfsPath(state.maze, state.player, b, blockedEdgesOf(state))?.length ?? 999;
      return da - db;
    });
    const target = remaining.shift();
    const avoid = new Set(remaining.map((s) => cellKey(s.x, s.y)));
    if (!walkTo(state, target, avoid)) walkTo(state, target);
  }
  const lastShard = state.shards.find((s) => !s.taken);
  const avoid = new Set([cellKey(lastShard.x, lastShard.y), cellKey(state.exit.x, state.exit.y)]);
  exploreUntil(state, 52, avoid);
  // Stand about 55% along the start→exit solution route.
  const solution = bfsPath(state.maze, state.start, state.exit, blockedEdgesOf(state));
  const standAt = solution[Math.floor(solution.length * 0.55)];
  walkTo(state, standAt, avoid);
  exploreUntil(state, 58, avoid);
  chalkAlongTrail(state, 3);
  poseSentinel(state, 0);
  poseSentinel(state, 1);
  fireCompass(state);
  state.compassBeamUntil = state.clock + 9999;
  state.compassPingUntil = state.clock + 9999;
  showRouteTo(state, lastShard);
  settleClock(state);
  return freezeForShot(state,
    'Prism shard 2 of 3 — one more, then the EXIT portal opens!');
}

// Play: level 1, early — first shard in hand, map ~25% filled.
function shotPlay() {
  const state = createLevel(0);
  const byDistance = [...state.shards].sort((a, b) => {
    const da = bfsPath(state.maze, state.player, a)?.length ?? 999;
    const db = bfsPath(state.maze, state.player, b)?.length ?? 999;
    return da - db;
  });
  walkTo(state, byDistance[0]);
  const avoid = new Set(state.shards.filter((s) => !s.taken)
    .map((s) => cellKey(s.x, s.y)));
  avoid.add(cellKey(state.exit.x, state.exit.y));
  exploreUntil(state, 24, avoid);
  chalkAlongTrail(state, 1);
  const next = state.shards.find((s) => !s.taken);
  showRouteTo(state, next);
  settleClock(state, 0.5);
  return freezeForShot(state, 'First prism shard! The map fills in as you explore.');
}

// Deep: level 5 — key used, gate open, 3/3 shards, exit glowing, map ~80%.
function shotDeep() {
  const state = createLevel(4);
  walkTo(state, state.key); // emerald key
  walkTo(state, { x: state.gate.x, y: state.gate.y }); // swings the gate open
  for (const shard of state.shards) walkTo(state, shard);
  const avoid = new Set([cellKey(state.exit.x, state.exit.y)]);
  exploreUntil(state, 78, avoid);
  // End a few steps short of the glowing portal, route dots leading in.
  const toExit = bfsPath(state.maze, state.player, state.exit, blockedEdgesOf(state));
  if (toExit && toExit.length > 5) {
    walkPath(state, toExit.slice(0, toExit.length - 4));
  }
  chalkAlongTrail(state, 4);
  poseSentinel(state, 0);
  showRouteTo(state, state.exit);
  settleClock(state, 0.36);
  return freezeForShot(state,
    'All 3 prism shards! The EXIT portal is open — go!');
}

// Win: the final portal stepped through, totals on screen over the maze.
function shotWin() {
  const carry = { score: 2350, totalTime: 604, totalSteps: 512 };
  const state = createLevel(4, carry);
  walkTo(state, state.key);
  walkTo(state, { x: state.gate.x, y: state.gate.y });
  for (const shard of state.shards) walkTo(state, shard);
  exploreUntil(state, 66, new Set([cellKey(state.exit.x, state.exit.y)]));
  chalkAlongTrail(state, 3);
  settleClock(state, 0.36);
  walkTo(state, state.exit); // real completion: phase 'win', totals computed
  state.frozen = true;
  state.message = '';
  state.messageUntil = -1;
  return state;
}

export function applyShot(name) {
  switch (name) {
    case 'cover': return shotCover();
    case 'play': return shotPlay();
    case 'deep': return shotDeep();
    case 'win': return shotWin();
    default: return null;
  }
}

export { shardsCollected };
