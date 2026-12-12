// game-state.js — level construction and the rules of Prism Cartographer.
//
// createLevel() builds one labyrinth from its fixed seed and places the
// start, exit portal, three prism shards (off the direct route), the
// coloured key + gate shortcut (levels 2–5) and the patrolling Sentinels.
// The placement rules are checked with the same BFS the player uses, and a
// seed variant is only accepted when every promise holds:
//   * the exit is reachable, shards and key are reachable with the gate shut,
//   * the gate genuinely shortcuts the route once opened.
// enterCell() is the single doorway every step goes through — keyboard,
// click-to-move, touch pad and the screenshot simulations all call it, so
// pickups, explored-map filling and win checks behave identically.

import { makeRng, shuffle } from './seeded-random.js';
import { generateMaze, canMove, degree, edgeKey, cellKey, DIRS } from './maze-generator.js';
import { bfsPath, bfsDistances, distanceToSet } from './pathfinder.js';
import {
  LEVELS, SHARDS_PER_LEVEL, CHALK_PER_LEVEL, COMPASS_PER_LEVEL,
  COMPASS_SCORE_COST, BASE_SEED,
} from './levels.js';

export function blockedEdgesOf(state) {
  const blocked = new Set();
  if (state.gate && !state.gate.open) {
    blocked.add(edgeKey(state.gate.x, state.gate.y, state.gate.nx, state.gate.ny));
  }
  return blocked;
}

export function shardsCollected(state) {
  return state.shards.filter((s) => s.taken).length;
}

export function exitUnlocked(state) {
  return shardsCollected(state) >= SHARDS_PER_LEVEL;
}

export function mapFilledPercent(state) {
  const total = state.maze.cols * state.maze.rows;
  return Math.round((state.explored.size / total) * 100);
}

// The cartographer's eyes: her own cell, the ring around it, and straight
// sight-lines down each corridor until a wall stops the view. Everything
// seen is inked onto the parchment minimap — the map that fills itself.
export function markExplored(state) {
  const { maze, player } = state;
  const add = (x, y) => {
    if (x >= 0 && y >= 0 && x < maze.cols && y < maze.rows) {
      state.explored.add(cellKey(x, y));
    }
  };
  add(player.x, player.y);
  // Diagonal neighbours peek through only when both corner walls are open —
  // she cannot see through solid prism.
  for (let dy = -1; dy <= 1; dy += 2) {
    for (let dx = -1; dx <= 1; dx += 2) {
      const horiz = dx === 1 ? 1 : 3;
      const vert = dy === 1 ? 2 : 0;
      if (!maze.cells[player.y][player.x].walls[horiz]
        && !maze.cells[player.y][player.x].walls[vert]) {
        add(player.x + dx, player.y + dy);
      }
    }
  }
  for (let d = 0; d < 4; d++) {
    let x = player.x;
    let y = player.y;
    for (let step = 0; step < 2; step++) {
      if (!canMove(maze, x, y, d)) break;
      x += DIRS[d].dx;
      y += DIRS[d].dy;
      add(x, y);
    }
  }
}

function burst(state, x, y, color, count = 16) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const speed = 1.2 + Math.random() * 2.2;
    state.particles.push({
      x: x + 0.5, y: y + 0.5,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: 0.7 + Math.random() * 0.4, maxLife: 1.1,
      color, size: 0.05 + Math.random() * 0.06,
    });
  }
}

export function setMessage(state, text, seconds = 2.6) {
  state.message = text;
  state.messageUntil = state.clock + seconds;
}

// Build one level. `carry` keeps score/totals from earlier levels.
export function createLevel(levelIndex, carry = null) {
  const config = LEVELS[levelIndex];
  for (let variant = 0; variant < 80; variant++) {
    const built = tryBuildLevel(levelIndex, config, variant, carry);
    if (built) return built;
  }
  throw new Error('Could not build level ' + (levelIndex + 1));
}

function tryBuildLevel(levelIndex, config, variant, carry) {
  const rng = makeRng(BASE_SEED + '-level-' + (levelIndex + 1) + '-v' + variant);
  const maze = generateMaze(config.cols, config.rows, rng, config.braid);
  const start = { x: 0, y: config.rows - 1 };
  const distFromStart = bfsDistances(maze, start);

  // Exit: the farthest cell from the start in the eastern half of the maze.
  let exit = null;
  let exitDist = -1;
  for (let y = 0; y < config.rows; y++) {
    for (let x = Math.floor(config.cols * 0.55); x < config.cols; x++) {
      const d = distFromStart.get(cellKey(x, y)) ?? -1;
      if (d > exitDist) { exitDist = d; exit = { x, y }; }
    }
  }
  if (!exit) return null;
  const solution = bfsPath(maze, start, exit);
  if (!solution || solution.length < 12) return null;
  const distToSolution = distanceToSet(maze, solution);

  // ---- Coloured gate: an edge on the direct route whose closure forces a
  // real detour, so opening it with the key is a genuine shortcut. ----
  let gate = null;
  let key = null;
  if (config.hasGate) {
    const candidates = [];
    for (let i = 2; i < solution.length - 3; i++) {
      const a = solution[i];
      const b = solution[i + 1];
      const blocked = new Set([edgeKey(a.x, a.y, b.x, b.y)]);
      const detour = bfsPath(maze, start, exit, blocked);
      if (!detour) continue; // gate must never seal the level shut
      const saving = detour.length - solution.length;
      if (saving >= 4) {
        candidates.push({ a, b, saving, at: i / solution.length });
      }
    }
    if (candidates.length === 0) return null;
    candidates.sort((p, q) => (q.saving - Math.abs(q.at - 0.55) * 10)
      - (p.saving - Math.abs(p.at - 0.55) * 10));
    const chosen = candidates[0];
    gate = {
      x: chosen.a.x, y: chosen.a.y, nx: chosen.b.x, ny: chosen.b.y,
      open: false, saving: chosen.saving,
    };

    // Key: reachable while the gate is shut, tucked off the direct route.
    const gateBlocked = new Set([edgeKey(gate.x, gate.y, gate.nx, gate.ny)]);
    const reachableShut = bfsDistances(maze, start, gateBlocked);
    const keySpots = [];
    for (let y = 0; y < config.rows; y++) {
      for (let x = 0; x < config.cols; x++) {
        if ((x === start.x && y === start.y) || (x === exit.x && y === exit.y)) continue;
        if (!reachableShut.has(cellKey(x, y))) continue;
        const off = distToSolution.get(cellKey(x, y)) ?? 0;
        const fromStart = distFromStart.get(cellKey(x, y)) ?? 0;
        if (off < 2 || fromStart < 5) continue;
        keySpots.push({
          x, y,
          score: Math.min(off, 5) * 2 + (degree(maze, x, y) === 1 ? 4 : 0)
            + Math.min(fromStart, 18) * 0.15 + rng() * 2,
        });
      }
    }
    if (keySpots.length === 0) return null;
    keySpots.sort((p, q) => q.score - p.score);
    key = { x: keySpots[0].x, y: keySpots[0].y, taken: false };
  }

  // ---- Prism shards: off the direct route, spread apart, always reachable
  // with the gate shut so the level can be finished without the key. ----
  const gateBlocked = gate
    ? new Set([edgeKey(gate.x, gate.y, gate.nx, gate.ny)]) : undefined;
  const reachableShut = bfsDistances(maze, start, gateBlocked);
  const shardSpots = [];
  for (let y = 0; y < config.rows; y++) {
    for (let x = 0; x < config.cols; x++) {
      if ((x === start.x && y === start.y) || (x === exit.x && y === exit.y)) continue;
      if (key && x === key.x && y === key.y) continue;
      if (!reachableShut.has(cellKey(x, y))) continue;
      const off = distToSolution.get(cellKey(x, y)) ?? 0;
      const fromStart = distFromStart.get(cellKey(x, y)) ?? 0;
      if (off < 2 || fromStart < 6) continue;
      shardSpots.push({
        x, y,
        score: Math.min(off, 6) * 2 + (degree(maze, x, y) === 1 ? 5 : 0)
          + Math.min(fromStart, 22) * 0.12 + rng() * 2.5,
      });
    }
  }
  shardSpots.sort((p, q) => q.score - p.score);
  const shards = [];
  for (const spot of shardSpots) {
    if (shards.length >= SHARDS_PER_LEVEL) break;
    const spaced = shards.every((s) => {
      const d = bfsDistances(maze, s).get(cellKey(spot.x, spot.y)) ?? 0;
      return d >= 6;
    });
    if (spaced) shards.push({ x: spot.x, y: spot.y, taken: false });
  }
  if (shards.length < SHARDS_PER_LEVEL) return null;

  // ---- Sentinels: patrol a long BFS route between two distant waypoints. ----
  const sentinels = [];
  const farCells = [];
  for (let y = 0; y < config.rows; y++) {
    for (let x = 0; x < config.cols; x++) {
      const d = distFromStart.get(cellKey(x, y)) ?? 0;
      if (d > exitDist * 0.45 && !(x === exit.x && y === exit.y)) {
        farCells.push({ x, y, d });
      }
    }
  }
  shuffle(rng, farCells);
  for (let i = 0; i < config.sentinels; i++) {
    let placed = null;
    for (const a of farCells) {
      for (const b of farCells) {
        if (a === b) continue;
        const path = bfsPath(maze, a, b);
        if (path && path.length >= 10 && path.length <= 26) {
          const mid = path[Math.floor(path.length / 2)];
          const clash = sentinels.some((s) => Math.abs(s.px - mid.x) + Math.abs(s.py - mid.y) < 5);
          if (!clash) { placed = { path, mid }; break; }
        }
      }
      if (placed) break;
    }
    if (!placed) return null;
    sentinels.push({
      path: placed.path,
      progress: Math.floor(placed.path.length / 2), // float index along path
      dirSign: i % 2 === 0 ? 1 : -1,
      speed: 1.35 + levelIndex * 0.12 + i * 0.08, // cells per second
      px: placed.mid.x, py: placed.mid.y,
    });
  }

  const state = {
    levelIndex, config, maze, start, exit, gate, key, shards, sentinels,
    player: { x: start.x, y: start.y, px: start.x, py: start.y, facing: 1 },
    chalkMarks: [], chalkLeft: CHALK_PER_LEVEL,
    compassLeft: COMPASS_PER_LEVEL, compassBeamUntil: -1, compassPingUntil: -1,
    explored: new Set(), trail: [{ x: start.x, y: start.y }],
    route: [], particles: [],
    steps: 0, score: carry ? carry.score : 0,
    levelStartScore: carry ? carry.score : 0,
    carryTotals: carry
      ? { time: carry.totalTime, steps: carry.totalSteps }
      : { time: 0, steps: 0 },
    timeLeft: config.timeLimit, elapsed: 0, clock: 0,
    phase: 'playing', // playing | levelComplete | win | timeout
    paused: false, helpOpen: false, muted: false, frozen: false,
    invulnerableUntil: -1, flashUntil: -1, bumpAt: -1, bumpDir: 0,
    message: '', messageUntil: -1,
    finalTotals: null, lastBonus: 0,
  };
  markExplored(state);
  return state;
}

// The single doorway for every step. Returns event names for sound/particles.
export function enterCell(state, x, y) {
  const events = [];
  state.player.x = x;
  state.player.y = y;
  state.steps++;
  state.trail.push({ x, y });
  if (state.trail.length > 900) state.trail.shift();
  markExplored(state);

  for (const shard of state.shards) {
    if (!shard.taken && shard.x === x && shard.y === y) {
      shard.taken = true;
      state.score += 150;
      burst(state, x, y, '#ffd93d', 22);
      const got = shardsCollected(state);
      setMessage(state, got >= SHARDS_PER_LEVEL
        ? 'All 3 prism shards! The EXIT portal is open!'
        : 'Prism shard ' + got + ' of 3 collected  (+150)');
      events.push('shard');
    }
  }

  if (state.key && !state.key.taken && state.key.x === x && state.key.y === y) {
    state.key.taken = true;
    state.score += 100;
    burst(state, x, y, state.config.keyColor.main, 18);
    setMessage(state, state.config.keyColor.name + ' key found! Take it to the '
      + state.config.keyColor.name.toLowerCase() + ' gate for a shortcut.');
    events.push('key');
  }

  // Standing beside the gate with its key swings it open.
  if (state.gate && !state.gate.open && state.key && state.key.taken) {
    const beside = (x === state.gate.x && y === state.gate.y)
      || (x === state.gate.nx && y === state.gate.ny);
    if (beside) {
      state.gate.open = true;
      state.score += 50;
      burst(state, state.gate.x, state.gate.y, state.config.keyColor.main, 20);
      setMessage(state, state.config.keyColor.name + ' gate open — shortcut unlocked! (+50)');
      events.push('gate');
    }
  }

  if (x === state.exit.x && y === state.exit.y) {
    if (exitUnlocked(state)) {
      completeLevel(state);
      events.push('exit');
    } else {
      const missing = SHARDS_PER_LEVEL - shardsCollected(state);
      setMessage(state, 'The portal is sealed — ' + missing + ' prism shard'
        + (missing === 1 ? '' : 's') + ' still missing.');
      events.push('lockedExit');
    }
  }
  return events;
}

export function completeLevel(state) {
  const timeBonus = Math.max(0, Math.round(state.timeLeft)) * 2;
  state.lastBonus = timeBonus;
  state.score += timeBonus;
  burst(state, state.exit.x, state.exit.y, '#3ddc84', 34);
  burst(state, state.exit.x, state.exit.y, '#ffd93d', 24);
  if (state.levelIndex >= LEVELS.length - 1) {
    state.phase = 'win';
    state.finalTotals = {
      time: state.carryTotals.time + state.elapsed,
      steps: state.carryTotals.steps + state.steps,
      score: state.score,
    };
  } else {
    state.phase = 'levelComplete';
  }
}

// Carry-over bundle handed to the next level.
export function carryFrom(state) {
  return {
    score: state.score,
    totalTime: state.carryTotals.time + state.elapsed,
    totalSteps: state.carryTotals.steps + state.steps,
  };
}

// Drop a chalk mark: Sentinel insurance and a note on the map.
export function dropChalk(state) {
  const { x, y } = state.player;
  if (state.chalkLeft <= 0) {
    setMessage(state, 'No chalk left this level.');
    return false;
  }
  if (state.chalkMarks.some((m) => m.x === x && m.y === y)) {
    setMessage(state, 'Already chalked here.');
    return false;
  }
  state.chalkMarks.push({ x, y });
  state.chalkLeft--;
  setMessage(state, 'Chalk mark dropped (' + state.chalkLeft + ' left). '
    + 'A Sentinel hit returns you here.', 2.2);
  return true;
}

// Spend a compass pulse: a beam toward the exit + a ping on the minimap.
export function fireCompass(state) {
  if (state.compassLeft <= 0) {
    setMessage(state, 'No compass pulses left this level.');
    return false;
  }
  state.compassLeft--;
  state.score = Math.max(0, state.score - COMPASS_SCORE_COST);
  state.compassBeamUntil = state.clock + 4;
  state.compassPingUntil = state.clock + 4;
  setMessage(state, 'Compass pulse! The beam points to the EXIT (−25 score).', 2.2);
  return true;
}

// Sentinel touch: +5s of clock pressure, flash, knockback to last chalk.
export function sentinelHit(state) {
  state.timeLeft = Math.max(0, state.timeLeft - 5);
  state.elapsed += 5;
  state.flashUntil = state.clock + 0.45;
  state.invulnerableUntil = state.clock + 2;
  state.route = [];
  const anchor = state.chalkMarks.length > 0
    ? state.chalkMarks[state.chalkMarks.length - 1] : state.start;
  state.player.x = anchor.x;
  state.player.y = anchor.y;
  state.player.px = anchor.x;
  state.player.py = anchor.y;
  state.trail.push({ x: anchor.x, y: anchor.y });
  markExplored(state);
  setMessage(state, 'Sentinel touch! +5 seconds and back to your '
    + (state.chalkMarks.length > 0 ? 'last chalk mark.' : 'start.'), 3);
}

// Advance Sentinels along their patrol paths (ping-pong).
export function updateSentinels(state, dt) {
  for (const s of state.sentinels) {
    s.progress += s.dirSign * s.speed * dt;
    if (s.progress >= s.path.length - 1) {
      s.progress = s.path.length - 1;
      s.dirSign = -1;
    } else if (s.progress <= 0) {
      s.progress = 0;
      s.dirSign = 1;
    }
    const i = Math.min(Math.floor(s.progress), s.path.length - 2);
    const frac = s.progress - i;
    const a = s.path[i];
    const b = s.path[i + 1] || a;
    s.px = a.x + (b.x - a.x) * frac;
    s.py = a.y + (b.y - a.y) * frac;
  }
}

export function updateParticles(state, dt) {
  state.particles = state.particles.filter((p) => {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    return p.life > 0;
  });
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
