// render-hud.js — the right-hand panel: title, objective, big timer, steps,
// score, shard/key/chalk/compass state and the map-filled percentage.
// DOM text (not canvas) so every number stays crisp and large in screenshots.

import { shardsCollected, exitUnlocked, mapFilledPercent, formatTime } from './game-state.js';
import { SHARDS_PER_LEVEL, LEVELS } from './levels.js';

const els = {};
export function initHud() {
  for (const id of [
    'hud-level', 'hud-objective', 'hud-shards', 'hud-key', 'hud-timer',
    'hud-steps', 'hud-score', 'hud-chalk', 'hud-compass', 'hud-mapfill',
    'hud-mapbar', 'hud-status',
  ]) {
    els[id] = document.getElementById(id);
  }
}

export function updateHud(state) {
  const got = shardsCollected(state);
  els['hud-level'].textContent = 'Level ' + (state.levelIndex + 1) + ' / '
    + LEVELS.length + ' — ' + state.config.name;
  els['hud-objective'].textContent = exitUnlocked(state)
    ? 'Portal open — reach the EXIT!'
    : 'Collect 3 prism shards, then reach the EXIT';

  // Shard icons: filled gold diamonds vs hollow outlines.
  let shardHtml = '';
  for (let i = 0; i < SHARDS_PER_LEVEL; i++) {
    shardHtml += '<span class="shard-icon' + (i < got ? ' got' : '') + '"></span>';
  }
  els['hud-shards'].innerHTML = shardHtml + '<span class="shard-count">'
    + got + ' / ' + SHARDS_PER_LEVEL + ' shards</span>';

  if (!state.config.hasGate) {
    els['hud-key'].textContent = 'Key: none on this level';
  } else if (state.gate.open) {
    els['hud-key'].textContent = state.config.keyColor.name + ' gate: OPEN ✓';
  } else if (state.key.taken) {
    els['hud-key'].textContent = state.config.keyColor.name + ' key: in your satchel — find the gate!';
  } else {
    els['hud-key'].textContent = state.config.keyColor.name + ' key: hidden in the maze';
  }
  els['hud-key'].style.color = state.config.hasGate
    ? state.config.keyColor.dark : '';

  els['hud-timer'].textContent = formatTime(state.timeLeft);
  els['hud-timer'].classList.toggle('timer-low', state.timeLeft <= 20 && state.phase === 'playing');
  els['hud-steps'].textContent = String(state.steps);
  els['hud-score'].textContent = String(state.score);
  els['hud-chalk'].textContent = '✕ Chalk: ' + state.chalkLeft + ' left (C)';
  els['hud-compass'].textContent = '◎ Compass: ' + state.compassLeft + ' pulses (Space)';

  const pct = mapFilledPercent(state);
  els['hud-mapfill'].textContent = 'Map filled: ' + pct + '%';
  els['hud-mapbar'].style.width = pct + '%';

  els['hud-status'].textContent = state.paused
    ? 'Paused — press P to resume'
    : state.sentinels.length > 0
      ? state.sentinels.length + ' Sentinel' + (state.sentinels.length > 1 ? 's' : '')
        + ' patrolling — a touch costs +5s'
      : 'No Sentinels here — learn the ropes';
}
