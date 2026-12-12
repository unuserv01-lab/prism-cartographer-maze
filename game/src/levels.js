// levels.js — the five prism labyrinths of Prism Cartographer.
//
// Each level grows the maze, tightens the clock per cell, adds Sentinels and
// wears its own jewel palette. The palettes are deliberately BRIGHT — pale
// parchment corridors, deep jewel walls, a gold-green exit — so the maze,
// the exit portal and the filling minimap read instantly in a screenshot.
// No DOM access: importable from Node for the verification script.

export const GAME_TITLE = 'Prism Cartographer';
export const GAME_SUBTITLE = 'The Map That Fills Itself';
export const SHARDS_PER_LEVEL = 3;
export const CHALK_PER_LEVEL = 8;
export const COMPASS_PER_LEVEL = 3;
export const COMPASS_SCORE_COST = 25;
export const SENTINEL_TIME_PENALTY = 5; // seconds added to the clock pressure
export const BASE_SEED = 'prism-cartographer-2026';

export const LEVELS = [
  {
    name: 'Teal Threshold',
    cols: 15, rows: 11, braid: 5,
    timeLimit: 150, sentinels: 0, hasGate: false,
    palette: {
      wall: '#0f5e63', wallTop: '#17a2a8', floor: '#e8f6f3', floorAlt: '#d7efe9',
      explored: '#9fe3d8', accent: '#0ea5a4', deep: '#083f43', paper: '#fdf6e3',
    },
    keyColor: null,
  },
  {
    name: 'Amber Archives',
    cols: 17, rows: 13, braid: 7,
    timeLimit: 180, sentinels: 1, hasGate: true,
    palette: {
      wall: '#8a5a12', wallTop: '#d99a26', floor: '#fdf3dd', floorAlt: '#f7e8c8',
      explored: '#f6d488', accent: '#d97706', deep: '#5c3d0a', paper: '#fff8e7',
    },
    keyColor: { name: 'Amber', main: '#f59e0b', dark: '#92400e' },
  },
  {
    name: 'Violet Vaults',
    cols: 19, rows: 13, braid: 8,
    timeLimit: 210, sentinels: 2, hasGate: true,
    palette: {
      wall: '#4c2a85', wallTop: '#7c4dff', floor: '#f1eafd', floorAlt: '#e2d4fb',
      explored: '#c4a6f5', accent: '#7c3aed', deep: '#2e1a52', paper: '#faf5ff',
    },
    keyColor: { name: 'Violet', main: '#8b5cf6', dark: '#4c1d95' },
  },
  {
    name: 'Rose Reliquary',
    cols: 21, rows: 15, braid: 10,
    timeLimit: 240, sentinels: 2, hasGate: true,
    palette: {
      wall: '#8e2447', wallTop: '#e0527e', floor: '#fdeef2', floorAlt: '#fadbe4',
      explored: '#f6a8c1', accent: '#db2777', deep: '#57142c', paper: '#fff5f7',
    },
    keyColor: { name: 'Rose', main: '#ec4899', dark: '#831843' },
  },
  {
    name: 'Emerald Crown',
    cols: 23, rows: 15, braid: 12,
    timeLimit: 270, sentinels: 3, hasGate: true,
    palette: {
      wall: '#0c5c36', wallTop: '#1fae62', floor: '#e9f7ee', floorAlt: '#d3efdd',
      explored: '#93dcb0', accent: '#059669', deep: '#063d23', paper: '#f4fdf6',
    },
    keyColor: { name: 'Emerald', main: '#10b981', dark: '#064e3b' },
  },
];
