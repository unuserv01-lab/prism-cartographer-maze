// maze-generator.js — seeded labyrinth generation for Prism Cartographer.
//
// A recursive-backtracker carves a perfect maze (exactly one route between
// any two cells), then a handful of extra walls are knocked through
// ("braiding") so the labyrinth has loops: wrong turns, shortcuts behind
// coloured gates, and room for Sentinels to patrol without sealing a corridor.
//
// Cell walls are stored as [north, east, south, west] booleans.
// This module has no DOM access and is importable from Node for testing.

import { shuffle } from './seeded-random.js';

// Direction table: index, dx, dy, opposite direction index.
export const DIRS = [
  { name: 'north', dx: 0, dy: -1, opposite: 2 },
  { name: 'east', dx: 1, dy: 0, opposite: 3 },
  { name: 'south', dx: 0, dy: 1, opposite: 0 },
  { name: 'west', dx: -1, dy: 0, opposite: 1 },
];

export function cellKey(x, y) {
  return x + ',' + y;
}

// Canonical key for the edge between two adjacent cells (order-independent).
export function edgeKey(ax, ay, bx, by) {
  const a = cellKey(ax, ay);
  const b = cellKey(bx, by);
  return a < b ? a + '>' + b : b + '>' + a;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

// Generate a maze. `braid` is how many extra walls to remove to create loops.
export function generateMaze(cols, rows, rng, braid = 6) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) {
      row.push({ x, y, walls: [true, true, true, true], visited: false });
    }
    cells.push(row);
  }
  const maze = { cols, rows, cells };

  // Recursive backtracker (iterative, with an explicit stack).
  const stack = [cells[0][0]];
  cells[0][0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (let d = 0; d < 4; d++) {
      const nx = current.x + DIRS[d].dx;
      const ny = current.y + DIRS[d].dy;
      if (inBounds(maze, nx, ny) && !cells[ny][nx].visited) {
        options.push({ d, cell: cells[ny][nx] });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { d, cell: next } = options[Math.floor(rng() * options.length)];
    current.walls[d] = false;
    next.walls[DIRS[d].opposite] = false;
    next.visited = true;
    stack.push(next);
  }

  // Braiding: remove a few interior walls so the maze gains loops. Prefer
  // dead ends — opening them turns a pointless stub into a real choice.
  const deadEnds = [];
  const interiorWalls = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const cell = cells[y][x];
      const open = cell.walls.filter((w) => !w).length;
      if (open === 1) deadEnds.push(cell);
      for (const d of [1, 2]) { // east + south only, so each wall is listed once
        const nx = x + DIRS[d].dx;
        const ny = y + DIRS[d].dy;
        if (inBounds(maze, nx, ny) && cell.walls[d]) {
          interiorWalls.push({ x, y, d });
        }
      }
    }
  }
  shuffle(rng, deadEnds);
  shuffle(rng, interiorWalls);
  let removed = 0;
  const knockThrough = (x, y, d) => {
    const nx = x + DIRS[d].dx;
    const ny = y + DIRS[d].dy;
    if (!inBounds(maze, nx, ny) || !cells[y][x].walls[d]) return false;
    cells[y][x].walls[d] = false;
    cells[ny][nx].walls[DIRS[d].opposite] = false;
    removed++;
    return true;
  };
  for (const cell of deadEnds) {
    if (removed >= braid) break;
    const closed = [0, 1, 2, 3].filter((d) => cell.walls[d]
      && inBounds(maze, cell.x + DIRS[d].dx, cell.y + DIRS[d].dy));
    if (closed.length > 0) {
      knockThrough(cell.x, cell.y, closed[Math.floor(rng() * closed.length)]);
    }
  }
  for (const wall of interiorWalls) {
    if (removed >= braid) break;
    knockThrough(wall.x, wall.y, wall.d);
  }

  // Generation bookkeeping is not part of the maze.
  for (const row of cells) for (const cell of row) delete cell.visited;
  return maze;
}

// Can the player step from (x, y) in direction d? `blockedEdges` is an
// optional Set of edgeKey() strings (a closed coloured gate lives there).
export function canMove(maze, x, y, d, blockedEdges) {
  if (!inBounds(maze, x, y)) return false;
  if (maze.cells[y][x].walls[d]) return false;
  const nx = x + DIRS[d].dx;
  const ny = y + DIRS[d].dy;
  if (!inBounds(maze, nx, ny)) return false;
  if (blockedEdges && blockedEdges.has(edgeKey(x, y, nx, ny))) return false;
  return true;
}

// All open neighbours of a cell: [{x, y, d}].
export function openNeighbours(maze, x, y, blockedEdges) {
  const out = [];
  for (let d = 0; d < 4; d++) {
    if (canMove(maze, x, y, d, blockedEdges)) {
      out.push({ x: x + DIRS[d].dx, y: y + DIRS[d].dy, d });
    }
  }
  return out;
}

// Count of open passages of a cell (1 = dead end, 3+ = junction).
export function degree(maze, x, y) {
  return maze.cells[y][x].walls.filter((w) => !w).length;
}
