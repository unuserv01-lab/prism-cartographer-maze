# Prism Cartographer — The Map That Fills Itself

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/unuserv01-lab/prism-cartographer-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/unuserv01-lab/prism-cartographer-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A bright crystal-prism maze game in five jewel-toned labyrinths. You are a
young mapmaker crossing prism vaults with a satchel, a stick of chalk and a
parchment map that **fills itself in as you explore**. Collect the
**3 prism shards** hidden off the direct route in each level to unlock the
glowing **EXIT** portal, then step through it before the clock runs out.

Every level is a seeded labyrinth (recursive backtracker + braided loops),
so layouts are identical for every player. The parchment minimap inks in
explored corridors, your walked trail, chalk marks, shards and the exit
star, with a live **"Map filled: NN%"** counter.

## How to play

- **Goal:** collect 3 prism shards, then reach the EXIT portal. Five levels:
  Teal Threshold → Amber Archives → Violet Vaults → Rose Reliquary →
  Emerald Crown, each bigger, tighter on time, with more Sentinels.
- **Move:** WASD / arrow keys, the on-screen touch D-pad, or **click any
  maze cell** to auto-walk the dotted BFS route there.
- **Chalk (C or right-click):** drop a mark (8 per level). Marks show on the
  maze and the minimap, and a Sentinel hit knocks you back to your last one.
- **Compass pulse (Space):** a glowing beam points toward the EXIT and the
  minimap pings it (3 per level, −25 score each).
- **Coloured key + gate (levels 2–5):** the key opens the matching gate,
  which blocks a genuine shortcut corridor.
- **Sentinels** patrol fixed routes (0 on level 1, up to 3 on level 5).
  A touch costs **+5 seconds** and knocks you back to your last chalk mark.
- **Scoring:** shards +150, key +100, gate +50, compass −25, plus a
  time bonus for finishing with clock to spare. HUD shows timer, steps,
  score, shards, key state, chalk, compass charges and map-filled %.
- **P** pause · **R** restart level · **M** mute · **H** help overlay.
- Sound is synthesised WebAudio chimes (shard arpeggio, gate unlock,
  Sentinel buzz, win fanfare) — no audio files, muted until first input.

## How to run

```sh
node serve.ts        # then open the local address it prints
```

…or simply open `game/index.html` in a browser. The game is plain static
files (HTML/CSS/ES modules), fully offline, no network requests, no
libraries. Screenshot states are built in: `?shot=cover`, `?shot=play`,
`?shot=deep`, `?shot=win` — each produced by simulating real play through
the game's own rules.

Verify the mazes independently:

```sh
node tools/verify-maze.mjs
```

This asserts every level is solvable, shards/key are reachable with the
gate shut, the gate is a real shortcut, seeded generation is
deterministic, Sentinel patrols are valid walks, and the screenshot
states hold their promises.

## Structure

- `game/index.html` / `game/style.css` — 1280×720 stage: maze left, parchment HUD right
- `game/src/seeded-random.js` — deterministic RNG (mulberry32 + seed hashing)
- `game/src/maze-generator.js` — recursive-backtracker labyrinths with braided loops
- `game/src/pathfinder.js` — BFS: click-to-move, Sentinel patrols, placement checks
- `game/src/levels.js` — the five labyrinths and their jewel palettes
- `game/src/game-state.js` — level construction, placement rules, step rules, tools
- `game/src/render-maze.js` — the big labyrinth: walls, portal, actors, beam, particles
- `game/src/render-minimap.js` — the parchment map that fills itself
- `game/src/render-hud.js` — title, objective, timer, steps, score, map-filled %
- `game/src/input-controls.js` — keyboard, mouse click-to-move, touch D-pad
- `game/src/audio-tones.js` — synthesised WebAudio chimes
- `game/src/shot-states.js` — deterministic screenshot states via simulated play
- `game/src/main.js` — game loop, gliding movement, collisions, overlays
- `tools/verify-maze.mjs` — Node verification script
- `main.ts` / `serve.ts` / `vendor/makefun-game.ts` — make.fun kit entrypoint

MIT licensed (see `LICENSE`).
