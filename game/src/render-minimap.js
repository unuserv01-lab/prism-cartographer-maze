// render-minimap.js — the parchment map that fills itself.
//
// Explored cells are inked in the level colour with their walls; unexplored
// parchment stays blank, so the map visibly grows as the cartographer
// walks. The ink trail, chalk marks, prism shards, the exit star and the
// player dot all live here, plus the compass ping ring when a pulse fires.

import { cellKey } from './maze-generator.js';
import { exitUnlocked } from './game-state.js';

export function drawMinimap(ctx, state, width, height, now) {
  const pal = state.config.palette;
  const { maze } = state;
  const cell = Math.min(width / maze.cols, height / maze.rows);
  const ox = (width - cell * maze.cols) / 2;
  const oy = (height - cell * maze.rows) / 2;

  // Parchment.
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = pal.paper;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(120,90,40,0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (height / 5) * i + 6);
    ctx.lineTo(width, (height / 5) * i + 2);
    ctx.stroke();
  }

  // Explored cells inked in; blank parchment where she has not been.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!state.explored.has(cellKey(x, y))) continue;
      ctx.fillStyle = pal.explored;
      ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    }
  }
  // Walls of explored cells.
  ctx.strokeStyle = pal.wall;
  ctx.lineWidth = Math.max(1.4, cell * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!state.explored.has(cellKey(x, y))) continue;
      const walls = maze.cells[y][x].walls;
      const left = ox + x * cell;
      const top = oy + y * cell;
      if (walls[0]) { ctx.moveTo(left, top); ctx.lineTo(left + cell, top); }
      if (walls[3]) { ctx.moveTo(left, top); ctx.lineTo(left, top + cell); }
      if (walls[2]) { ctx.moveTo(left, top + cell); ctx.lineTo(left + cell, top + cell); }
      if (walls[1]) { ctx.moveTo(left + cell, top); ctx.lineTo(left + cell, top + cell); }
    }
  }
  ctx.stroke();

  const centre = (x, y) => ({ cx: ox + (x + 0.5) * cell, cy: oy + (y + 0.5) * cell });

  // Ink trail of the walked route.
  ctx.strokeStyle = 'rgba(90,50,140,0.75)';
  ctx.lineWidth = Math.max(1.6, cell * 0.18);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  state.trail.forEach((step, i) => {
    const { cx, cy } = centre(step.x, step.y);
    if (i === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  });
  ctx.stroke();

  // Chalk marks.
  ctx.strokeStyle = '#26223a';
  ctx.lineWidth = 2;
  for (const mark of state.chalkMarks) {
    const { cx, cy } = centre(mark.x, mark.y);
    const r = Math.max(3, cell * 0.3);
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }

  // Prism shards: faint diamonds until explored, bright once seen.
  for (const shard of state.shards) {
    if (shard.taken) continue;
    const seen = state.explored.has(cellKey(shard.x, shard.y));
    const { cx, cy } = centre(shard.x, shard.y);
    const r = Math.max(3.5, cell * 0.34);
    ctx.fillStyle = seen ? '#f5b301' : 'rgba(245,179,1,0.4)';
    ctx.strokeStyle = seen ? '#92400e' : 'rgba(146,64,14,0.4)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.7, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.7, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Key dot while it still waits in the maze.
  if (state.key && !state.key.taken) {
    const { cx, cy } = centre(state.key.x, state.key.y);
    ctx.fillStyle = state.config.keyColor.main;
    ctx.strokeStyle = state.config.keyColor.dark;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(3, cell * 0.28), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Exit star, gold-green when open, grey while sealed.
  const exitC = centre(state.exit.x, state.exit.y);
  const open = exitUnlocked(state);
  drawStar(ctx, exitC.cx, exitC.cy, Math.max(6, cell * 0.55),
    open ? '#16a34a' : '#8b93a7', open ? '#f5b301' : '#4b5265');
  // Compass ping: expanding rings around the exit.
  if (state.clock < state.compassPingUntil) {
    for (let i = 0; i < 2; i++) {
      const phase = ((now * 1.4 + i * 0.5) % 1);
      ctx.strokeStyle = 'rgba(255,140,26,' + (0.9 - phase * 0.8) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(exitC.cx, exitC.cy, 6 + phase * cell * 2.4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Sentinels as red dots once their cell is explored.
  for (const s of state.sentinels) {
    if (!state.explored.has(cellKey(Math.round(s.px), Math.round(s.py)))) continue;
    const { cx, cy } = centre(s.px, s.py);
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(3, cell * 0.3), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // The mapmaker herself: a bright teal dot with a white ring.
  const pc = centre(state.player.px, state.player.py);
  ctx.fillStyle = '#0ea5a4';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(pc.cx, pc.cy, Math.max(4.5, cell * 0.4), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#083f43';
  ctx.beginPath();
  ctx.arc(pc.cx, pc.cy, Math.max(1.8, cell * 0.16), 0, Math.PI * 2);
  ctx.fill();

  // Frame.
  ctx.strokeStyle = pal.deep;
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, width - 3, height - 3);
}

function drawStar(ctx, cx, cy, r, fill, stroke) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? r : r * 0.45;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}
