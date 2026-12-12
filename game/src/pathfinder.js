// pathfinder.js — breadth-first search over the maze graph.
//
// One honest BFS powers four things in Prism Cartographer:
//   * click-to-move (the dotted route the mapmaker auto-walks),
//   * Sentinel patrol routes between waypoints,
//   * placing shards / keys / gates off the direct route, and
//   * the deterministic screenshot states, which really walk these paths.
// No DOM access: importable from Node for the verification script.

import { openNeighbours, cellKey } from './maze-generator.js';

// Shortest path from start to goal as a list of {x, y} cells including both
// ends, or null when unreachable. `blockedEdges` optionally seals gate edges.
export function bfsPath(maze, start, goal, blockedEdges) {
  if (start.x === goal.x && start.y === goal.y) return [{ x: start.x, y: start.y }];
  const prev = new Map();
  const seen = new Set([cellKey(start.x, start.y)]);
  const queue = [{ x: start.x, y: start.y }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const next of openNeighbours(maze, cur.x, cur.y, blockedEdges)) {
      const key = cellKey(next.x, next.y);
      if (seen.has(key)) continue;
      seen.add(key);
      prev.set(key, cur);
      if (next.x === goal.x && next.y === goal.y) {
        const path = [{ x: goal.x, y: goal.y }];
        let step = cur;
        while (step) {
          path.unshift({ x: step.x, y: step.y });
          step = prev.get(cellKey(step.x, step.y));
        }
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

// BFS distance (in steps) from `start` to every reachable cell.
// Returns a Map from "x,y" to distance.
export function bfsDistances(maze, start, blockedEdges) {
  const dist = new Map([[cellKey(start.x, start.y), 0]]);
  const queue = [{ x: start.x, y: start.y }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist.get(cellKey(cur.x, cur.y));
    for (const next of openNeighbours(maze, cur.x, cur.y, blockedEdges)) {
      const key = cellKey(next.x, next.y);
      if (!dist.has(key)) {
        dist.set(key, d + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

// Distance from every cell to the nearest cell of `targets` (multi-source BFS).
// Used to measure how far a candidate shard sits from the direct route.
export function distanceToSet(maze, targets, blockedEdges) {
  const dist = new Map();
  const queue = [];
  for (const t of targets) {
    const key = cellKey(t.x, t.y);
    if (!dist.has(key)) {
      dist.set(key, 0);
      queue.push({ x: t.x, y: t.y });
    }
  }
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist.get(cellKey(cur.x, cur.y));
    for (const next of openNeighbours(maze, cur.x, cur.y, blockedEdges)) {
      const key = cellKey(next.x, next.y);
      if (!dist.has(key)) {
        dist.set(key, d + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

// Steps between two cells, or Infinity when unreachable.
export function pathLength(maze, start, goal, blockedEdges) {
  const path = bfsPath(maze, start, goal, blockedEdges);
  return path ? path.length - 1 : Infinity;
}
