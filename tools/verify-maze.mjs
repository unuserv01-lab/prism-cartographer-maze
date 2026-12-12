// verify-maze.mjs — independent checks for Prism Cartographer.
// Run: node tools/verify-maze.mjs
// Asserts every level is solvable, shards/key are reachable with the gate
// shut, the gate is a real shortcut, generation is deterministic, Sentinel
// patrols are valid walks, and the screenshot states hold their promises.

import { createLevel, blockedEdgesOf, mapFilledPercent, shardsCollected } from '../game/src/game-state.js';
import { bfsPath, bfsDistances } from '../game/src/pathfinder.js';
import { cellKey, canMove, DIRS } from '../game/src/maze-generator.js';
import { LEVELS, SHARDS_PER_LEVEL } from '../game/src/levels.js';
import { applyShot } from '../game/src/shot-states.js';

let failures = 0;
function check(label, ok, detail = '') {
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + label + (detail ? '  — ' + detail : ''));
  if (!ok) failures++;
}

for (let i = 0; i < LEVELS.length; i++) {
  const s = createLevel(i);
  const name = 'L' + (i + 1) + ' ' + s.config.name;
  const open = bfsPath(s.maze, s.start, s.exit);
  check(name + ': solvable start->exit', !!open, open ? open.length - 1 + ' steps' : 'no path');

  const shut = blockedEdgesOf(s);
  const reachableShut = bfsDistances(s.maze, s.start, shut);
  check(name + ': ' + SHARDS_PER_LEVEL + ' shards placed', s.shards.length === SHARDS_PER_LEVEL);
  for (const shard of s.shards) {
    check(name + ': shard at ' + shard.x + ',' + shard.y + ' reachable (gate shut)',
      reachableShut.has(cellKey(shard.x, shard.y)));
  }
  if (s.config.hasGate) {
    check(name + ': key reachable (gate shut)',
      reachableShut.has(cellKey(s.key.x, s.key.y)), 'key at ' + s.key.x + ',' + s.key.y);
    const detour = bfsPath(s.maze, s.start, s.exit, shut);
    check(name + ': gate shut still solvable, gate open is shorter',
      !!detour && detour.length > open.length,
      'shut ' + (detour ? detour.length - 1 : '∞') + ' vs open ' + (open.length - 1) + ' steps');
  } else {
    check(name + ': no gate on level 1', s.gate === null && s.key === null);
  }

  check(name + ': sentinel count', s.sentinels.length === s.config.sentinels,
    s.sentinels.length + ' patrolling');
  for (const sentinel of s.sentinels) {
    let valid = sentinel.path.length >= 10;
    for (let k = 1; k < sentinel.path.length && valid; k++) {
      const a = sentinel.path[k - 1];
      const b = sentinel.path[k];
      const dir = DIRS.findIndex((d) => d.dx === b.x - a.x && d.dy === b.y - a.y);
      valid = dir !== -1 && canMove(s.maze, a.x, a.y, dir);
    }
    check(name + ': sentinel patrol is a valid walk', valid,
      sentinel.path.length + ' cells');
  }

  // Determinism: rebuilding the level yields the identical labyrinth.
  const again = createLevel(i);
  const wallsOf = (st) => st.maze.cells.flat()
    .map((c) => c.walls.map((w) => (w ? '1' : '0')).join('')).join('|');
  check(name + ': seeded generation deterministic',
    wallsOf(s) === wallsOf(again)
    && JSON.stringify(s.shards) === JSON.stringify(again.shards)
    && s.exit.x === again.exit.x && s.exit.y === again.exit.y);
}

// Screenshot states: real simulated play, checked against their brief.
const cover = applyShot('cover');
check('shot cover: level 3, 2/3 shards, map ~60%, chalk + compass + route',
  cover.levelIndex === 2 && shardsCollected(cover) === 2
  && mapFilledPercent(cover) >= 50 && mapFilledPercent(cover) <= 70
  && cover.chalkMarks.length >= 2 && cover.route.length > 0
  && cover.clock < cover.compassBeamUntil,
  'map ' + mapFilledPercent(cover) + '%, steps ' + cover.steps);

const play = applyShot('play');
check('shot play: level 1, 1 shard, map ~25%',
  play.levelIndex === 0 && shardsCollected(play) === 1
  && mapFilledPercent(play) >= 15 && mapFilledPercent(play) <= 35,
  'map ' + mapFilledPercent(play) + '%');

const deep = applyShot('deep');
check('shot deep: level 5, key used, gate open, 3/3 shards, map ~80%',
  deep.levelIndex === 4 && deep.key.taken && deep.gate.open
  && shardsCollected(deep) === 3
  && mapFilledPercent(deep) >= 70 && mapFilledPercent(deep) <= 90
  && deep.phase === 'playing',
  'map ' + mapFilledPercent(deep) + '%');

const win = applyShot('win');
check('shot win: phase win with totals',
  win.phase === 'win' && !!win.finalTotals && win.finalTotals.score > 0,
  JSON.stringify(win.finalTotals));

console.log(failures === 0
  ? '\nALL CHECKS PASSED'
  : '\n' + failures + ' CHECK(S) FAILED');
process.exit(failures === 0 ? 0 : 1);
