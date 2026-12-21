'use strict';
// Pause menu (Resume / Restart / Controls / Starting level). Loaded before game.js.
// game.js wires it up via PauseMenu.onResume / PauseMenu.onRestart and calls
// PauseMenu.open(), PauseMenu.hide(), PauseMenu.handleKey(e), PauseMenu.blocksGameKey(e).

const START_LEVEL_KEY = 'tetris-start-level';
const START_LEVEL_MIN = 1;
const START_LEVEL_MAX = 10;
const RESUME_GUARD_MS = 200; // ignore game keys this long after resuming
const CONTROLS_LIST = [
  ['← →', 'Move'],
  ['↑ / X', 'Rotate'],
  ['↓', 'Soft drop'],
  ['Space', 'Hard drop'],
  ['C / Shift', 'Hold'],
  ['E', 'Skills (when energy is full)'],
  ['P / Esc', 'Pause menu'],
  ['M', 'Toggle sound'],
];

const PauseMenu = (() => {
  const el = document.getElementById('pause-menu');
  const titleEl = document.getElementById('pause-title');
  const listEl = document.getElementById('pause-list');
  const helpEl = document.getElementById('pause-help');
  let open = false, view = 'main', index = 0;
  let guardUntil = 0;
  const down = new Set(); // keys currently held (tracked for the resume guard)
  const held = new Set(); // keys that were held at resume time
  let startLevel = START_LEVEL_MIN;

  try {
    const n = parseInt(localStorage.getItem(START_LEVEL_KEY), 10);
    if (n >= START_LEVEL_MIN && n <= START_LEVEL_MAX) startLevel = n;
  } catch (e) { /* ignore */ }

  const api = { onResume() {}, onRestart() {} };

  function setStartLevel(n) {
    startLevel = Math.min(START_LEVEL_MAX, Math.max(START_LEVEL_MIN, n));
    try { localStorage.setItem(START_LEVEL_KEY, String(startLevel)); } catch (e) { /* ignore */ }
    render();
  }

  const ITEMS = [
    { label: 'Resume', act: () => api.onResume() },
    { label: 'Restart', act: () => api.onRestart() },
    { label: 'Controls', act: () => { view = 'controls'; index = 0; render(); } },
    { label: 'Starting level', level: true },
  ];

  function render() {
    listEl.textContent = '';
    if (view === 'controls') {
      titleEl.textContent = 'CONTROLS';
      CONTROLS_LIST.forEach(([key, desc]) => {
        const li = document.createElement('li');
        li.className = 'static';
        const kbd = document.createElement('kbd');
        kbd.textContent = key;
        li.append(kbd, ' ' + desc);
        listEl.appendChild(li);
      });
      const back = document.createElement('li');
      back.className = 'selected';
      back.textContent = 'Back';
      back.addEventListener('click', () => { view = 'main'; index = 2; render(); });
      listEl.appendChild(back);
      helpEl.textContent = 'Enter / Esc to go back';
      return;
    }
    titleEl.textContent = 'PAUSED';
    ITEMS.forEach((item, i) => {
      const li = document.createElement('li');
      li.classList.toggle('selected', i === index);
      li.append(item.label);
      if (item.level) {
        const ctl = document.createElement('span');
        ctl.className = 'level-ctl';
        const mk = (txt, d, label) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = txt;
          b.setAttribute('aria-label', label);
          b.addEventListener('click', e => { e.stopPropagation(); index = i; setStartLevel(startLevel + d); });
          return b;
        };
        const val = document.createElement('span');
        val.id = 'pause-start-level';
        val.textContent = startLevel;
        ctl.append(mk('◀', -1, 'Lower starting level'), val, mk('▶', 1, 'Raise starting level'));
        li.appendChild(ctl);
      } else {
        li.addEventListener('click', () => { index = i; item.act(); });
      }
      listEl.appendChild(li);
    });
    helpEl.textContent = '↑↓ + Enter · ←→ starting level · P / Esc to resume';
  }

  api.isOpen = () => open;
  api.getStartLevel = () => startLevel;

  api.open = () => {
    open = true; view = 'main'; index = 0;
    render();
    el.classList.remove('hidden');
  };

  // Hide and arm the input guard (held keys stay blocked until released).
  api.hide = () => {
    open = false;
    el.classList.add('hidden');
    guardUntil = performance.now() + RESUME_GUARD_MS;
    held.clear();
    down.forEach(k => held.add(k));
  };

  api.blocksGameKey = e => {
    if (open) return true;
    if (performance.now() < guardUntil) return true;
    return held.has(e.code);
  };

  api.handleKey = e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!/^(Arrow|Enter|Escape|KeyP|Backspace)/.test(e.code)) return;
    e.preventDefault();
    if (e.repeat && !e.code.startsWith('Arrow')) return;
    if (view === 'controls') {
      if (e.code === 'Enter' || e.code === 'Escape' || e.code === 'Backspace') { view = 'main'; index = 2; render(); }
      return;
    }
    if (e.code === 'Escape' || e.code === 'KeyP') { api.onResume(); return; }
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      index = (index + (e.code === 'ArrowDown' ? 1 : -1) + ITEMS.length) % ITEMS.length;
      render();
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      if (ITEMS[index].level) setStartLevel(startLevel + (e.code === 'ArrowRight' ? 1 : -1));
    } else if (e.code === 'Enter') {
      if (ITEMS[index].act) ITEMS[index].act();
    }
  };

  // Registered before game.js's listener, so `down` is current when it runs.
  document.addEventListener('keydown', e => { down.add(e.code); }, true);
  document.addEventListener('keyup', e => { down.delete(e.code); held.delete(e.code); }, true);
  window.addEventListener('blur', () => { down.clear(); held.clear(); });

  return api;
})();
