// render-maze.js — draws the big labyrinth for Prism Cartographer.
//
// Bright jewel walls on pale parchment corridors: explored cells are inked
// in the level colour (the map filling itself, visible in the maze as well
// as the minimap), the exit portal glows gold-green once the three prism
// shards unlock it, and every actor — mapmaker, Sentinels, chalk, key, gate,
// route dots, compass beam — is drawn big enough to read in a screenshot.

import { DIRS, cellKey } from './maze-generator.js';
import { shardsCollected, exitUnlocked } from './game-state.js';
import { SHARDS_PER_LEVEL } from './levels.js';

// Fit the maze into the canvas; shared with click handling in main.js.
export function mazeLayout(state, width, height) {
  const cell = Math.floor(Math.min(width / state.maze.cols, height / state.maze.rows));
  return {
    cell,
    ox: Math.round((width - cell * state.maze.cols) / 2),
    oy: Math.round((height - cell * state.maze.rows) / 2),
  };
}

function centre(layout, x, y) {
  return {
    cx: layout.ox + (x + 0.5) * layout.cell,
    cy: layout.oy + (y + 0.5) * layout.cell,
  };
}

export function drawMaze(ctx, state, width, height, now) {
  const pal = state.config.palette;
  const layout = mazeLayout(state, width, height);
  const { cell, ox, oy } = layout;
  const { maze } = state;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = pal.deep;
  ctx.fillRect(0, 0, width, height);

  // ---- Corridor floors: pale parchment, inked jewel where explored. ----
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const seen = state.explored.has(cellKey(x, y));
      ctx.fillStyle = seen ? pal.explored : ((x + y) % 2 === 0 ? pal.floor : pal.floorAlt);
      ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    }
  }

  // ---- Trail of visited cells (the cartographer's ink line). ----
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  const trailSeen = new Set();
  for (const step of state.trail) {
    const key = cellKey(step.x, step.y);
    if (trailSeen.has(key)) continue;
    trailSeen.add(key);
    const { cx, cy } = centre(layout, step.x, step.y);
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2, cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- Click-to-move route: dotted path ahead of the mapmaker. ----
  if (state.route.length > 0) {
    ctx.fillStyle = '#ff8c1a';
    for (const step of state.route) {
      const { cx, cy } = centre(layout, step.x, step.y);
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(3, cell * 0.13), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  drawStart(ctx, state, layout);
  drawExit(ctx, state, layout, now);
  for (const shard of state.shards) {
    if (!shard.taken) drawShard(ctx, layout, shard.x, shard.y, now);
  }
  if (state.key && !state.key.taken) {
    drawKey(ctx, layout, state.key.x, state.key.y, state.config.keyColor, now);
  }
  if (state.gate && !state.gate.open) drawGate(ctx, state, layout);
  for (const mark of state.chalkMarks) drawChalk(ctx, layout, mark.x, mark.y);

  // ---- Compass beam toward the exit. ----
  if (state.clock < state.compassBeamUntil) {
    drawCompassBeam(ctx, state, layout, now);
  }

  // ---- Walls: thick jewel strokes with a bright top edge. ----
  const segments = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const walls = maze.cells[y][x].walls;
      const left = ox + x * cell;
      const top = oy + y * cell;
      if (walls[0]) segments.push([left, top, left + cell, top]);
      if (walls[3]) segments.push([left, top, left, top + cell]);
      if (y === maze.rows - 1 && walls[2]) segments.push([left, top + cell, left + cell, top + cell]);
      if (x === maze.cols - 1 && walls[1]) segments.push([left + cell, top, left + cell, top + cell]);
    }
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = pal.wall;
  ctx.lineWidth = Math.max(5, cell * 0.2);
  ctx.beginPath();
  for (const [x1, y1, x2, y2] of segments) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
  ctx.stroke();
  ctx.strokeStyle = pal.wallTop;
  ctx.lineWidth = Math.max(2, cell * 0.07);
  ctx.beginPath();
  for (const [x1, y1, x2, y2] of segments) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
  ctx.stroke();

  // Gate bars sit on top of the wall pass so they stay readable; an opened
  // gate stays visible as a swung-aside plate with a check mark.
  if (state.gate && !state.gate.open) drawGate(ctx, state, layout);
  else if (state.gate && state.gate.open) drawGateOpen(ctx, state, layout);

  for (const sentinel of state.sentinels) drawSentinel(ctx, layout, sentinel, now);
  drawPlayer(ctx, state, layout, now);
  drawParticles(ctx, state, layout);

  // Sentinel-hit flash.
  if (state.clock < state.flashUntil) {
    ctx.fillStyle = 'rgba(220,38,38,0.28)';
    ctx.fillRect(0, 0, width, height);
  }

  // Toast message across the top of the maze.
  if (state.message && state.clock < state.messageUntil) {
    ctx.font = 'bold 19px system-ui, sans-serif';
    const w = Math.min(width - 32, ctx.measureText(state.message).width + 36);
    const x = (width - w) / 2;
    ctx.fillStyle = 'rgba(20,16,40,0.88)';
    roundRect(ctx, x, 10, w, 38, 12);
    ctx.fill();
    ctx.fillStyle = '#fff7d6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.message, width / 2, 30, w - 20);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStart(ctx, state, layout) {
  const { cx, cy } = centre(layout, state.start.x, state.start.y);
  const cell = layout.cell;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.strokeStyle = state.config.palette.deep;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = state.config.palette.deep;
  ctx.font = 'bold ' + Math.max(9, cell * 0.24) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('S', cx, cy + 1);
}

function drawExit(ctx, state, layout, now) {
  const { cx, cy } = centre(layout, state.exit.x, state.exit.y);
  const cell = layout.cell;
  const open = exitUnlocked(state);
  const pulse = 1 + Math.sin(now * 4) * 0.08;

  if (open) {
    // Pulsing gold rings + green-gold portal disc.
    for (let i = 0; i < 3; i++) {
      const r = cell * (0.34 + i * 0.14) * pulse;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,201,40,0.95)' : 'rgba(61,220,132,0.8)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 0.36);
    grad.addColorStop(0, '#eaffea');
    grad.addColorStop(0.55, '#3ddc84');
    grad.addColorStop(1, '#0a8a4d');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.35 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#063d23';
    ctx.font = 'bold ' + Math.max(11, cell * 0.3) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXIT', cx, cy + 1);
  } else {
    // Sealed portal: grey disc, shard pips showing what is still missing.
    ctx.fillStyle = '#8b93a7';
    ctx.strokeStyle = '#4b5265';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2f3547';
    ctx.font = 'bold ' + Math.max(10, cell * 0.27) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXIT', cx, cy - cell * 0.1);
    const got = shardsCollected(state);
    for (let i = 0; i < SHARDS_PER_LEVEL; i++) {
      const px = cx + (i - 1) * cell * 0.24;
      const py = cy + cell * 0.18;
      ctx.fillStyle = i < got ? '#ffd93d' : 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.moveTo(px, py - cell * 0.1);
      ctx.lineTo(px + cell * 0.08, py);
      ctx.lineTo(px, py + cell * 0.1);
      ctx.lineTo(px - cell * 0.08, py);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawShard(ctx, layout, x, y, now) {
  const { cx, cy } = centre(layout, x, y);
  const cell = layout.cell;
  const bob = Math.sin(now * 3 + x * 1.7 + y) * cell * 0.05;
  const r = cell * 0.3;
  // Glow halo.
  const grad = ctx.createRadialGradient(cx, cy + bob, 1, cx, cy + bob, cell * 0.52);
  grad.addColorStop(0, 'rgba(255,217,61,0.85)');
  grad.addColorStop(1, 'rgba(255,217,61,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy + bob, cell * 0.52, 0, Math.PI * 2);
  ctx.fill();
  // Faceted prism diamond.
  ctx.fillStyle = '#ffd93d';
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy + bob - r);
  ctx.lineTo(cx + r * 0.72, cy + bob);
  ctx.lineTo(cx, cy + bob + r);
  ctx.lineTo(cx - r * 0.72, cy + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(cx, cy + bob - r);
  ctx.lineTo(cx + r * 0.72, cy + bob);
  ctx.lineTo(cx, cy + bob);
  ctx.closePath();
  ctx.fill();
}

function drawKey(ctx, layout, x, y, keyColor, now) {
  const { cx, cy } = centre(layout, x, y);
  const cell = layout.cell;
  const bob = Math.sin(now * 3.4 + x) * cell * 0.04;
  ctx.strokeStyle = keyColor.dark;
  ctx.fillStyle = keyColor.main;
  ctx.lineWidth = Math.max(3, cell * 0.11);
  ctx.lineCap = 'round';
  // Bow (ring) + shaft + teeth, drawn at a jaunty angle.
  ctx.beginPath();
  ctx.arc(cx - cell * 0.16, cy + bob - cell * 0.12, cell * 0.17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.04, cy + bob);
  ctx.lineTo(cx + cell * 0.3, cy + bob + cell * 0.24);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + cell * 0.18, cy + bob + cell * 0.15);
  ctx.lineTo(cx + cell * 0.3, cy + bob + cell * 0.04);
  ctx.moveTo(cx + cell * 0.28, cy + bob + cell * 0.23);
  ctx.lineTo(cx + cell * 0.4, cy + bob + cell * 0.12);
  ctx.stroke();
  ctx.fillStyle = keyColor.dark;
  ctx.font = 'bold ' + Math.max(9, cell * 0.22) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KEY', cx, cy + cell * 0.44);
}

function drawGate(ctx, state, layout) {
  const g = state.gate;
  const a = centre(layout, g.x, g.y);
  const b = centre(layout, g.nx, g.ny);
  const mx = (a.cx + b.cx) / 2;
  const my = (a.cy + b.cy) / 2;
  const vertical = g.x !== g.nx; // gate edge runs vertically between side-by-side cells
  const cell = layout.cell;
  const color = state.config.keyColor;
  // Plate.
  ctx.fillStyle = color.main;
  ctx.strokeStyle = color.dark;
  ctx.lineWidth = 2.5;
  const w = vertical ? cell * 0.34 : cell * 0.96;
  const h = vertical ? cell * 0.96 : cell * 0.34;
  roundRect(ctx, mx - w / 2, my - h / 2, w, h, 5);
  ctx.fill();
  ctx.stroke();
  // Bars.
  ctx.strokeStyle = color.dark;
  ctx.lineWidth = Math.max(2.5, cell * 0.07);
  ctx.beginPath();
  for (let i = -1; i <= 1; i++) {
    if (vertical) {
      ctx.moveTo(mx + i * cell * 0.1, my - h / 2 + 3);
      ctx.lineTo(mx + i * cell * 0.1, my + h / 2 - 3);
    } else {
      ctx.moveTo(mx - w / 2 + 3, my + i * cell * 0.1);
      ctx.lineTo(mx + w / 2 - 3, my + i * cell * 0.1);
    }
  }
  ctx.stroke();
  // Keyhole.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(mx, my, Math.max(3, cell * 0.09), 0, Math.PI * 2);
  ctx.fill();
}

// The opened gate: plate swung flat against the corridor wall, check mark
// showing the shortcut is yours now.
function drawGateOpen(ctx, state, layout) {
  const g = state.gate;
  const a = centre(layout, g.x, g.y);
  const b = centre(layout, g.nx, g.ny);
  const mx = (a.cx + b.cx) / 2;
  const my = (a.cy + b.cy) / 2;
  const vertical = g.x !== g.nx;
  const cell = layout.cell;
  const color = state.config.keyColor;
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = color.main;
  ctx.strokeStyle = color.dark;
  ctx.lineWidth = 2;
  const w = vertical ? cell * 0.2 : cell * 0.9;
  const h = vertical ? cell * 0.9 : cell * 0.2;
  const ox = vertical ? mx - cell * 0.42 : mx - w / 2;
  const oy = vertical ? my - h / 2 : my - cell * 0.42;
  roundRect(ctx, ox, oy, w, h, 4);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = color.dark;
  ctx.lineWidth = Math.max(2.5, cell * 0.08);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(mx - cell * 0.14, my);
  ctx.lineTo(mx - cell * 0.04, my + cell * 0.12);
  ctx.lineTo(mx + cell * 0.16, my - cell * 0.14);
  ctx.stroke();
}

function drawChalk(ctx, layout, x, y) {
  const { cx, cy } = centre(layout, x, y);
  const r = layout.cell * 0.26;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(40,36,60,0.55)';
  ctx.lineWidth = Math.max(4, layout.cell * 0.13);
  ctx.beginPath();
  ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
  ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2.5, layout.cell * 0.08);
  ctx.beginPath();
  ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
  ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
  ctx.stroke();
}

function drawCompassBeam(ctx, state, layout, now) {
  const from = centre(layout, state.player.px, state.player.py);
  const to = centre(layout, state.exit.x, state.exit.y);
  const dx = to.cx - from.cx;
  const dy = to.cy - from.cy;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const beamLen = layout.cell * 3.2;
  const tipX = from.cx + ux * beamLen;
  const tipY = from.cy + uy * beamLen;
  // Faint dashed guide all the way, bright beam + arrowhead near the player.
  ctx.strokeStyle = 'rgba(255,140,26,0.45)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(from.cx, from.cy);
  ctx.lineTo(to.cx, to.cy);
  ctx.stroke();
  ctx.setLineDash([]);
  const grad = ctx.createLinearGradient(from.cx, from.cy, tipX, tipY);
  grad.addColorStop(0, 'rgba(255,217,61,0.95)');
  grad.addColorStop(1, 'rgba(255,140,26,0.15)');
  ctx.strokeStyle = grad;
  ctx.lineWidth = 9 + Math.sin(now * 8) * 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(from.cx, from.cy);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  ctx.fillStyle = '#ff8c1a';
  ctx.beginPath();
  ctx.moveTo(tipX + ux * 16, tipY + uy * 16);
  ctx.lineTo(tipX - uy * 11, tipY + ux * 11);
  ctx.lineTo(tipX + uy * 11, tipY - ux * 11);
  ctx.closePath();
  ctx.fill();
}

function drawSentinel(ctx, layout, s, now) {
  const cx = layout.ox + (s.px + 0.5) * layout.cell;
  const cy = layout.oy + (s.py + 0.5) * layout.cell;
  const cell = layout.cell;
  // Warning halo.
  const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, cell * 0.55);
  grad.addColorStop(0, 'rgba(220,38,38,0.4)');
  grad.addColorStop(1, 'rgba(220,38,38,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.55, 0, Math.PI * 2);
  ctx.fill();
  // Spiked orb.
  ctx.fillStyle = '#7f1d3a';
  ctx.strokeStyle = '#450a1e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a1 = (i / 8) * Math.PI * 2 + now * 1.6;
    const a2 = a1 + Math.PI / 8;
    const r1 = cell * 0.38;
    const r2 = cell * 0.27;
    if (i === 0) ctx.moveTo(cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1);
    else ctx.lineTo(cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1);
    ctx.lineTo(cx + Math.cos(a2) * r2, cy + Math.sin(a2) * r2);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // One glaring eye.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a0505';
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.04, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(ctx, state, layout, now) {
  const p = state.player;
  let cx = layout.ox + (p.px + 0.5) * layout.cell;
  let cy = layout.oy + (p.py + 0.5) * layout.cell;
  const cell = layout.cell;
  // Bump feedback: a quick nudge toward the wall she walked into.
  const bumpAge = state.clock - state.bumpAt;
  if (bumpAge >= 0 && bumpAge < 0.18) {
    const d = DIRS[state.bumpDir];
    const push = Math.sin((bumpAge / 0.18) * Math.PI) * cell * 0.14;
    cx += d.dx * push;
    cy += d.dy * push;
  }
  const bob = Math.sin(now * 6) * cell * 0.02;
  // Shadow.
  ctx.fillStyle = 'rgba(20,16,40,0.25)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + cell * 0.34, cell * 0.26, cell * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = '#0ea5a4';
  ctx.strokeStyle = '#083f43';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy + bob, cell * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Hood + face.
  ctx.fillStyle = '#fdf6e3';
  ctx.beginPath();
  ctx.arc(cx, cy + bob - cell * 0.05, cell * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath();
  ctx.arc(cx, cy + bob - cell * 0.03, cell * 0.15, 0, Math.PI * 2);
  ctx.fill();
  // Eyes look toward facing.
  const look = DIRS[p.facing];
  ctx.fillStyle = '#26223a';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(
      cx + look.dx * cell * 0.05 + side * cell * 0.06,
      cy + bob - cell * 0.05 + look.dy * cell * 0.05,
      Math.max(1.6, cell * 0.035), 0, Math.PI * 2,
    );
    ctx.fill();
  }
  // Satchel with a rolled map.
  ctx.fillStyle = '#b45309';
  roundRect(ctx, cx + cell * 0.14, cy + bob + cell * 0.1, cell * 0.2, cell * 0.18, 3);
  ctx.fill();
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#fff7d6';
  ctx.beginPath();
  ctx.arc(cx + cell * 0.24, cy + bob + cell * 0.08, cell * 0.06, 0, Math.PI * 2);
  ctx.fill();
  // Invulnerability ring after a Sentinel hit.
  if (state.clock < state.invulnerableUntil) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(cx, cy + bob, cell * 0.44, now * 3, now * 3 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawParticles(ctx, state, layout) {
  for (const p of state.particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(
      layout.ox + p.x * layout.cell,
      layout.oy + p.y * layout.cell,
      Math.max(1.5, p.size * layout.cell), 0, Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
