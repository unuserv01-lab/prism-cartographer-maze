// main.js — Prism Cartographer: game loop and wiring.
//
// The mapmaker glides cell to cell (keyboard, touch pad, or click-to-move
// along the dotted BFS route). Every arrival goes through enterCell(), so
// shards, keys, gates, the filling map and the exit behave the same however
// she got there. Sentinels patrol their BFS routes; a touch costs +5
// seconds and knocks her back to her last chalk mark. Five labyrinths,
// three prism shards each, one parchment map that fills itself.

import { canMove, DIRS } from './maze-generator.js';
import { bfsPath } from './pathfinder.js';
import {
  createLevel, enterCell, blockedEdgesOf, carryFrom, dropChalk,
  fireCompass, sentinelHit, updateSentinels, updateParticles,
  setMessage, formatTime, mapFilledPercent,
} from './game-state.js';
import { drawMaze, mazeLayout } from './render-maze.js';
import { drawMinimap } from './render-minimap.js';
import { initHud, updateHud } from './render-hud.js';
import { attachInput } from './input-controls.js';
import { sounds, setMuted } from './audio-tones.js';
import { applyShot } from './shot-states.js';
import { LEVELS } from './levels.js';

const mazeCanvas = document.getElementById('maze');
const mazeCtx = mazeCanvas.getContext('2d');
const minimapCanvas = document.getElementById('minimap');
const minimapCtx = minimapCanvas.getContext('2d');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayBody = document.getElementById('overlay-body');
const overlayButton = document.getElementById('overlay-button');
const muteButton = document.getElementById('btn-mute');

const params = new URLSearchParams(window.location.search);
let state = applyShot(params.get('shot')) || createLevel(0);

const heldDirs = []; // stack of held directions, most recent last
let movingTo = null; // {x, y} cell she is currently gliding into
let lastBumpSoundAt = -1;
let overlayKey = '';

initHud();
updateHud(state);
syncOverlay();

// Scale the fixed 1280x720 stage to smaller windows (exact at 1280x720).
function fitStage() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720, 1);
  document.getElementById('app').style.transform = scale < 1 ? 'scale(' + scale + ')' : '';
}
window.addEventListener('resize', fitStage);
fitStage();

// ---------------- Movement ----------------

function tryStep(dir) {
  const p = state.player;
  p.facing = dir;
  if (canMove(state.maze, p.x, p.y, dir, blockedEdgesOf(state))) {
    movingTo = { x: p.x + DIRS[dir].dx, y: p.y + DIRS[dir].dy };
    return true;
  }
  // Bump feedback against the wall.
  state.bumpAt = state.clock;
  state.bumpDir = dir;
  if (state.clock - lastBumpSoundAt > 0.25) {
    sounds.bump();
    lastBumpSoundAt = state.clock;
  }
  return false;
}

function decideNextStep() {
  if (state.phase !== 'playing' || state.paused || state.helpOpen) return;
  // Click-to-move route first.
  while (state.route.length > 0) {
    const next = state.route[0];
    const dx = next.x - state.player.x;
    const dy = next.y - state.player.y;
    if (Math.abs(dx) + Math.abs(dy) !== 1) { state.route = []; break; }
    const dir = DIRS.findIndex((d) => d.dx === dx && d.dy === dy);
    state.route.shift();
    if (tryStep(dir)) return;
    state.route = []; // gate shut en route: stop rather than grind
    break;
  }
  // Then held keys / touch pad, most recent direction wins.
  if (heldDirs.length > 0) tryStep(heldDirs[heldDirs.length - 1]);
}

function arriveAtCell() {
  const { x, y } = movingTo;
  movingTo = null;
  state.player.px = x;
  state.player.py = y;
  const events = enterCell(state, x, y);
  if (events.length === 0) sounds.step();
  for (const event of events) {
    if (event === 'shard') sounds.shard();
    else if (event === 'key') sounds.key();
    else if (event === 'gate') sounds.gate();
    else if (event === 'lockedExit') sounds.locked();
    else if (event === 'exit') {
      if (state.phase === 'win') sounds.win();
      else sounds.levelComplete();
    }
  }
  updateHud(state);
  syncOverlay();
  decideNextStep();
}

function updatePlayer(dt) {
  if (!movingTo) {
    decideNextStep();
    if (!movingTo) return;
  }
  const speed = 7; // cells per second: a brisk glide, not a teleport
  const p = state.player;
  const dx = movingTo.x - p.px;
  const dy = movingTo.y - p.py;
  const dist = Math.hypot(dx, dy);
  const step = speed * dt;
  if (dist <= step) {
    arriveAtCell();
  } else {
    p.px += (dx / dist) * step;
    p.py += (dy / dist) * step;
  }
}

function checkSentinelTouch() {
  if (state.phase !== 'playing' || state.clock < state.invulnerableUntil) return;
  for (const s of state.sentinels) {
    const d = Math.hypot(s.px - state.player.px, s.py - state.player.py);
    if (d < 0.45) {
      sentinelHit(state);
      movingTo = null;
      sounds.sentinel();
      updateHud(state);
      return;
    }
  }
}

// ---------------- Actions ----------------

function restartLevel() {
  const carry = {
    score: state.levelStartScore,
    totalTime: state.carryTotals.time,
    totalSteps: state.carryTotals.steps,
  };
  const muted = state.muted;
  state = createLevel(state.levelIndex, carry);
  state.muted = muted;
  movingTo = null;
  heldDirs.length = 0;
  setMessage(state, 'Level restarted — fresh parchment, same labyrinth.');
  updateHud(state);
  syncOverlay();
}

function confirmOverlay() {
  if (state.helpOpen) {
    state.helpOpen = false;
  } else if (state.phase === 'levelComplete') {
    const muted = state.muted;
    state = createLevel(state.levelIndex + 1, carryFrom(state));
    state.muted = muted;
    movingTo = null;
    heldDirs.length = 0;
    setMessage(state, 'Level ' + (state.levelIndex + 1) + ': ' + state.config.name
      + ' — collect 3 prism shards!');
  } else if (state.phase === 'win') {
    const muted = state.muted;
    state = createLevel(0);
    state.muted = muted;
    movingTo = null;
    heldDirs.length = 0;
    setMessage(state, 'A new atlas begins — collect 3 prism shards!');
  } else if (state.phase === 'timeout') {
    restartLevel();
    return;
  } else if (state.paused) {
    state.paused = false;
  }
  updateHud(state);
  syncOverlay();
}

attachInput(mazeCanvas, {
  onDirection(dir, pressed) {
    const at = heldDirs.indexOf(dir);
    if (pressed) {
      if (at === -1) heldDirs.push(dir);
      state.route = []; // manual steering cancels auto-walk
      state.player.facing = dir;
    } else if (at !== -1) {
      heldDirs.splice(at, 1);
    }
  },
  onMazeClick(px, py) {
    if (state.phase !== 'playing' || state.paused || state.helpOpen) return;
    const layout = mazeLayout(state, mazeCanvas.width, mazeCanvas.height);
    const cellX = Math.floor((px - layout.ox) / layout.cell);
    const cellY = Math.floor((py - layout.oy) / layout.cell);
    if (cellX < 0 || cellY < 0 || cellX >= state.maze.cols || cellY >= state.maze.rows) return;
    if (cellX === state.player.x && cellY === state.player.y) return;
    const path = bfsPath(state.maze, state.player, { x: cellX, y: cellY }, blockedEdgesOf(state));
    if (path && path.length > 1) {
      state.route = path.slice(1);
      if (!movingTo) decideNextStep();
    } else {
      setMessage(state, 'No route there — a shut gate may be in the way.');
    }
  },
  onChalk() {
    if (state.phase !== 'playing' || state.paused || state.helpOpen) return;
    if (dropChalk(state)) sounds.chalk();
    updateHud(state);
  },
  onCompass() {
    if (state.phase !== 'playing' || state.paused || state.helpOpen) return;
    if (fireCompass(state)) sounds.compass();
    updateHud(state);
  },
  onPause() {
    if (state.phase !== 'playing') return;
    state.paused = !state.paused;
    updateHud(state);
    syncOverlay();
  },
  onRestart() {
    if (state.phase === 'playing' || state.phase === 'timeout') restartLevel();
  },
  onMute() {
    state.muted = !state.muted;
    setMuted(state.muted);
    muteButton.textContent = state.muted ? '✕ Muted' : '♪ Sound';
    setMessage(state, state.muted ? 'Sound off.' : 'Sound on.', 1.4);
  },
  onHelp() {
    state.helpOpen = !state.helpOpen;
    syncOverlay();
  },
  onConfirm() {
    if (state.helpOpen || state.phase !== 'playing' || state.paused) confirmOverlay();
  },
  onEscape() {
    if (state.helpOpen) { state.helpOpen = false; syncOverlay(); }
    else if (state.paused) { state.paused = false; updateHud(state); syncOverlay(); }
  },
});
// (The overlay button itself is bound in input-controls.js via onConfirm.)

// ---------------- Overlay ----------------

function syncOverlay() {
  let key = 'none';
  if (state.helpOpen) key = 'help';
  else if (state.phase === 'win') key = 'win';
  else if (state.phase === 'levelComplete') key = 'levelComplete';
  else if (state.phase === 'timeout') key = 'timeout';
  else if (state.paused) key = 'paused';
  if (key === overlayKey) return;
  overlayKey = key;
  if (key === 'none') {
    overlay.classList.add('hidden');
    return;
  }
  overlay.classList.remove('hidden');
  if (key === 'help') {
    overlayTitle.textContent = 'How to play';
    overlayBody.innerHTML =
      '<p>Cross each prism labyrinth and ink the parchment map as you go. '
      + 'Collect <b>3 prism shards</b> to unlock the <b>EXIT</b> portal, then step through it before time runs out.</p>'
      + '<ul>'
      + '<li><b>WASD / arrows / touch pad</b> — walk; <b>click a cell</b> to auto-walk there</li>'
      + '<li><b>C / right-click</b> — drop a chalk mark (Sentinel hits return you to it)</li>'
      + '<li><b>Space</b> — compass pulse: beam + minimap ping toward the EXIT (−25 score)</li>'
      + '<li><b>Coloured key</b> opens the matching gate shortcut (levels 2–5)</li>'
      + '<li><b>Sentinels</b> patrol — a touch costs +5 seconds and a knockback</li>'
      + '<li><b>P</b> pause · <b>R</b> restart · <b>M</b> mute · <b>H</b> help</li>'
      + '</ul>';
    overlayButton.textContent = 'Back to the maze';
  } else if (key === 'win') {
    const t = state.finalTotals;
    overlayTitle.textContent = '🏆 Atlas Complete!';
    overlayBody.innerHTML =
      '<p>All five labyrinths mapped, every shard gathered. '
      + 'The parchment is full — the map that filled itself is finished.</p>'
      + '<div class="big-stats">'
      + '<div><b>' + formatTime(t.time) + '</b><span>TOTAL TIME</span></div>'
      + '<div><b>' + t.steps + '</b><span>TOTAL STEPS</span></div>'
      + '<div><b>' + t.score + '</b><span>FINAL SCORE</span></div>'
      + '</div>'
      + '<p>Final map filled: ' + mapFilledPercent(state) + '%</p>';
    overlayButton.textContent = '▶ Play Again';
  } else if (key === 'levelComplete') {
    overlayTitle.textContent = '✦ ' + state.config.name + ' Mapped!';
    overlayBody.innerHTML =
      '<p>Portal crossed with ' + formatTime(state.timeLeft) + ' to spare. '
      + 'Time bonus <b>+' + state.lastBonus + '</b> · Map filled ' + mapFilledPercent(state) + '%</p>'
      + '<div class="big-stats">'
      + '<div><b>' + state.steps + '</b><span>STEPS</span></div>'
      + '<div><b>' + state.score + '</b><span>SCORE</span></div>'
      + '</div>'
      + '<p>Next: Level ' + (state.levelIndex + 2) + ' — ' + LEVELS[state.levelIndex + 1].name + '</p>';
    overlayButton.textContent = 'Next Level ▶';
  } else if (key === 'timeout') {
    overlayTitle.textContent = '⏰ Time Up!';
    overlayBody.innerHTML =
      '<p>The light faded over ' + state.config.name + ' with the map '
      + mapFilledPercent(state) + '% filled. The labyrinth keeps its shape — '
      + 'your chalk notes remember the way.</p>';
    overlayButton.textContent = '↺ Retry Level';
  } else if (key === 'paused') {
    overlayTitle.textContent = '⏸ Paused';
    overlayBody.innerHTML = '<p>The ink is drying. Press P or the button to keep mapping.</p>';
    overlayButton.textContent = 'Resume';
  }
}

// ---------------- Loop ----------------

let lastTimestamp = performance.now();
let frame = 0;
function loop(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  frame++;

  if (!state.paused && !state.helpOpen) {
    state.clock += dt;
    updateParticles(state, dt);
    if (state.phase === 'playing' && !state.frozen) {
      state.elapsed += dt;
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        state.phase = 'timeout';
        state.route = [];
        movingTo = null;
        sounds.timeout();
        updateHud(state);
        syncOverlay();
      } else {
        updatePlayer(dt);
        updateSentinels(state, dt);
        checkSentinelTouch();
      }
    }
  }

  const now = timestamp / 1000;
  drawMaze(mazeCtx, state, mazeCanvas.width, mazeCanvas.height, now);
  drawMinimap(minimapCtx, state, minimapCanvas.width, minimapCanvas.height, now);
  if (frame % 6 === 0) updateHud(state);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
