// input-controls.js — keyboard, mouse and on-screen touch controls.
//
//   WASD / arrow keys .... walk (hold to keep gliding)
//   Click a cell ......... auto-walk the BFS route (dotted line)
//   C or right-click ..... drop a chalk mark
//   Space ................ compass pulse toward the EXIT
//   P pause · R restart level · M mute · H help
//   On-screen D-pad + buttons mirror all of it for touch play.
// The module only translates events into handler callbacks; main.js owns
// what each action does to the game state.

import { unlockAudio } from './audio-tones.js';

const KEY_DIRS = {
  ArrowUp: 0, KeyW: 0,
  ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2,
  ArrowLeft: 3, KeyA: 3,
};

export function attachInput(canvas, handlers) {
  const held = new Set();

  window.addEventListener('keydown', (event) => {
    unlockAudio();
    if (event.code in KEY_DIRS) {
      event.preventDefault();
      const dir = KEY_DIRS[event.code];
      if (!held.has(dir)) {
        held.add(dir);
        handlers.onDirection(dir, true);
      }
      return;
    }
    switch (event.code) {
      case 'Space':
        event.preventDefault();
        if (!event.repeat) handlers.onCompass();
        break;
      case 'KeyC': if (!event.repeat) handlers.onChalk(); break;
      case 'KeyP': if (!event.repeat) handlers.onPause(); break;
      case 'KeyR': if (!event.repeat) handlers.onRestart(); break;
      case 'KeyM': if (!event.repeat) handlers.onMute(); break;
      case 'KeyH': if (!event.repeat) handlers.onHelp(); break;
      case 'Enter': if (!event.repeat) handlers.onConfirm(); break;
      case 'Escape': handlers.onEscape(); break;
      default: break;
    }
  });

  window.addEventListener('keyup', (event) => {
    if (event.code in KEY_DIRS) {
      const dir = KEY_DIRS[event.code];
      held.delete(dir);
      handlers.onDirection(dir, false);
    }
  });
  window.addEventListener('blur', () => {
    for (const dir of held) handlers.onDirection(dir, false);
    held.clear();
  });

  // Mouse: left-click a maze cell to pathfind there; right-click = chalk.
  canvas.addEventListener('click', (event) => {
    unlockAudio();
    const rect = canvas.getBoundingClientRect();
    handlers.onMazeClick(event.clientX - rect.left, event.clientY - rect.top);
  });
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    unlockAudio();
    handlers.onChalk();
  });
  canvas.addEventListener('touchstart', (event) => {
    unlockAudio();
    const touch = event.touches[0];
    const rect = canvas.getBoundingClientRect();
    handlers.onMazeClick(touch.clientX - rect.left, touch.clientY - rect.top);
  }, { passive: true });

  // On-screen D-pad: press-and-hold directions.
  document.querySelectorAll('[data-dir]').forEach((button) => {
    const dir = Number(button.dataset.dir);
    const press = (event) => {
      event.preventDefault();
      unlockAudio();
      handlers.onDirection(dir, true);
    };
    const release = () => handlers.onDirection(dir, false);
    button.addEventListener('pointerdown', press);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointerleave', release);
    button.addEventListener('pointercancel', release);
  });

  const bind = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', () => { unlockAudio(); fn(); });
  };
  bind('btn-compass', handlers.onCompass);
  bind('btn-chalk', handlers.onChalk);
  bind('btn-pause', handlers.onPause);
  bind('btn-help', handlers.onHelp);
  bind('btn-restart', handlers.onRestart);
  bind('btn-mute', handlers.onMute);
  bind('overlay-button', handlers.onConfirm);
}
