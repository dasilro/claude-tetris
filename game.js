'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - pale blue
  '#ffb74d', // L - orange
  '#b0bec5', // N - nut (metallic gray)
  '#f06292', // + - plus (pink)
  '#4db6ac', // U - teal
  '#fff176', // Y - light yellow
  '#a1887f', // 1x1 - dot (brown)
  '#ff7043', // 13 power-up: bomb
  '#ffee58', // 14 power-up: lightning
  '#ce93d8', // 15 power-up: tint
  '#8d6e63', // 16 power-up: gravity
  '#80deea', // 17 power-up: freeze
  '#f5f5f5', // 18 wildcard (tinted block)
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[8,8,8],[8,0,8],[8,8,8]],                  // N - nut (challenge)
  [[0,9,0],[9,9,9],[0,9,0]],                  // + - plus
  [[10,0,10],[10,10,10],[0,0,0]],             // U
  [[0,11,0,0],[11,11,11,11],[0,0,0,0],[0,0,0,0]], // Y
  [[12]],                                      // 1x1 - dot
];

const FIRST_EXTRA = 8;     // first special piece (nut, +, U, Y, 1x1)
const EXTRA_CHANCE = 0.05; // chance of each special piece (challenge)

// Power-ups: every POWERUP_EVERY lines the next piece is a 1-block power-up
// that fires its effect on landing (instead of locking into the board).
const POWERUP_EVERY = 5;
const FREEZE_MS = 5000;
const WILD = 18; // wildcard: fills one empty gap when checking for a full row
const POWERUPS = {
  13: { name: 'bomb',      icon: '💣' },
  14: { name: 'lightning', icon: '⚡' },
  15: { name: 'tint',      icon: '🎨' },
  16: { name: 'gravity',   icon: '⬇️' },
  17: { name: 'freeze',    icon: '❄️' },
};
const POWERUP_TYPES = Object.keys(POWERUPS).map(Number);

const LINE_SCORES = [0, 100, 300, 500, 800];

// Combos and bonuses
const T_SPIN_SCORES = [400, 800, 1200, 1600]; // by lines cleared (× level)
const B2B_MULT = 1.5;                         // back-to-back Tetris multiplier
const PERFECT_CLEAR_BONUS = 2000;             // × level
const T_TYPE = 3;

// Energy bar and skills
const ENERGY_MAX = 100;
const ENERGY_PER_LINE = 10;   // a Tetris gives one extra line's worth
const QUEUE_SIZE = 5;         // upcoming pieces generated ahead of time
const SLOW_MS = 10000;
const SLOW_FACTOR = 2;        // drop interval multiplier while slowed
const PIECE_NAMES = ['', 'I', 'O', 'T', 'S', 'Z', 'J', 'L', 'Nut', 'Plus', 'U', 'Y', 'Dot'];
const EFFECT_MS = 1600;                       // floating message lifetime
const FLASH_MS = 350;

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const startBtn = document.getElementById('start-btn');
const themeBtn = document.getElementById('theme-toggle');
const skinSelect = document.getElementById('skin-select');
const freezeEl = document.getElementById('freeze');
const freezeTimeEl = document.getElementById('freeze-time');
const comboEl = document.getElementById('combo');
const comboValueEl = document.getElementById('combo-value');
const energySectionEl = document.getElementById('energy-section');
const energyFillEl = document.getElementById('energy-fill');
const energyHintEl = document.getElementById('energy-hint');
const holdSectionEl = document.getElementById('hold-section');
const holdCtx = document.getElementById('hold-canvas').getContext('2d');
const peekSectionEl = document.getElementById('peek');
const peekCanvas = document.getElementById('peek-canvas');
const peekCtx = peekCanvas.getContext('2d');
const slowEl = document.getElementById('slow');
const slowTimeEl = document.getElementById('slow-time');
const skillMenuEl = document.getElementById('skill-menu');
const skillTitleEl = document.getElementById('skill-title');
const skillListEl = document.getElementById('skill-list');

const THEME_KEY = 'tetris-theme';
const themeColors = { grid: '#22222e', shine: 'rgba(255,255,255,0.12)' };

function readThemeColors() {
  const cs = getComputedStyle(document.documentElement);
  themeColors.grid = cs.getPropertyValue('--grid').trim() || themeColors.grid;
  themeColors.shine = cs.getPropertyValue('--block-shine').trim() || themeColors.shine;
}

function setTheme(theme, persist = true) {
  const light = theme === 'light';
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  themeBtn.setAttribute('aria-pressed', String(light));
  themeBtn.setAttribute('aria-label', light ? 'Switch to dark mode' : 'Switch to light mode');
  themeBtn.textContent = light ? '🌙' : '☀️';
  if (persist) {
    try { localStorage.setItem(THEME_KEY, light ? 'light' : 'dark'); } catch (e) { /* ignore */ }
  }
  readThemeColorsAndRedraw();
}

function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (e) { /* ignore */ }
  setTheme(saved === 'light' ? 'light' : 'dark', false);
}

let board, current, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId, freezeLeft;
let started = false, runBestCombo = 0;
let combo, b2b, lastMoveWasRotation, effects, flash;
let queue, held, holdLocked, energy, slowLeft, peekLeft, snapshot;
let menuOpen = false, menuItems = [], menuIndex = 0;
let startLevel = 1; // level the next game starts at (chosen in the pause menu)
const MAX_START_LEVEL = 15;
const intervalForLevel = lv => Math.max(100, 1000 - (lv - 1) * 90);
const pauseMenuEl = document.getElementById('pause-menu');
const pauseMainEl = document.getElementById('pause-main');
const pauseControlsEl = document.getElementById('pause-controls');
const pauseListEl = document.getElementById('pause-list');
let pauseView = 'main', pauseIndex = 0;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function makePiece(type) {
  if (POWERUPS[type])
    return { type, power: true, shape: [[type]], x: Math.floor(COLS / 2), y: 0 };
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function randomPiece() {
  const extras = PIECES.length - FIRST_EXTRA;
  const roll = Math.random();
  const type = roll < EXTRA_CHANCE * extras
    ? FIRST_EXTRA + Math.floor(roll / EXTRA_CHANCE)
    : Math.floor(Math.random() * (FIRST_EXTRA - 1)) + 1;
  return makePiece(type);
}

function collide(shape, ox, oy, b = board) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && b[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      lastMoveWasRotation = true;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

// Full row: each wildcard can cover one empty gap in its row.
function rowComplete(row) {
  const empty = row.filter(v => v === 0).length;
  return empty === 0 || empty <= row.filter(v => v === WILD).length;
}

// T-spin: a T piece whose last move was a rotation and which has at least
// 3 of the 4 corners of its 3×3 box occupied (walls and floor count).
function isTSpin() {
  if (current.power || current.type !== T_TYPE || !lastMoveWasRotation) return false;
  let filled = 0;
  for (const [dy, dx] of [[0, 0], [0, 2], [2, 0], [2, 2]]) {
    const r = current.y + dy, c = current.x + dx;
    if (c < 0 || c >= COLS || r >= ROWS || (r >= 0 && board[r][c])) filled++;
  }
  return filled >= 3;
}

function clearLines(tspin = false) {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (rowComplete(board[r])) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    const before = lines;
    lines += cleared;
    if (Math.floor(lines / POWERUP_EVERY) > Math.floor(before / POWERUP_EVERY)) queue.splice(1, 0, makePiece(POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)])); // next-but-one piece
    scoreTurn(cleared, tspin);
    gainEnergy(cleared * ENERGY_PER_LINE + (cleared === 4 ? ENERGY_PER_LINE : 0));
    level = startLevel + Math.floor(lines / 10);
    dropInterval = intervalForLevel(level);
  } else {
    scoreTurn(0, tspin);
  }
  updateHUD();
}

const SPIN_NAMES = ['', 'SINGLE', 'DOUBLE', 'TRIPLE'];

// Scores a locked piece: base points, B2B, combo multiplier, perfect clear.
function scoreTurn(cleared, tspin) {
  if (!cleared) {
    combo = 0; // a turn without clearing breaks the chain
    if (tspin) {
      const gain = T_SPIN_SCORES[0] * level;
      score += gain;
      announce(`T-SPIN +${gain}`, '#ba68c8');
      playSound('tspin');
    }
    return;
  }
  combo++;
  if (combo > runBestCombo) runBestCombo = combo;
  const tetris = cleared === 4;
  let base = (tspin ? T_SPIN_SCORES[cleared] : LINE_SCORES[cleared]) * level;
  let label = tspin ? `T-SPIN ${SPIN_NAMES[cleared]}` : (tetris ? 'TETRIS' : '');
  const backToBack = tetris && b2b;
  if (backToBack) base = Math.floor(base * B2B_MULT);
  b2b = tetris; // only Tetrises keep the chain; any other clear breaks it
  const gain = base * combo;
  score += gain;
  if (label) announce(`${label} +${gain}`, tspin ? '#ba68c8' : '#4dd0e1');
  if (backToBack) announce('BACK-TO-BACK', '#ffd54f');
  if (combo >= 2) announce(`COMBO x${combo}`, '#ff7043');
  const perfect = board.every(row => row.every(v => !v));
  if (perfect) {
    const bonus = PERFECT_CLEAR_BONUS * level;
    score += bonus;
    announce(`PERFECT CLEAR +${bonus}`, '#fff176');
    flash = { born: performance.now(), color: '#fff176', strength: 0.5 };
  } else if (combo >= 2 || tetris || tspin) {
    flash = { born: performance.now(), color: tetris ? '#4dd0e1' : '#ff7043', strength: 0.18 };
  }
  playSound(perfect ? 'perfect' : tspin ? 'tspin' : tetris ? 'tetris' : 'clear');
  if (backToBack) playSound('b2b');
}

// ---- Floating messages ----
function announce(text, color) {
  effects.push({ text, color, born: performance.now() });
  if (effects.length > 5) effects.shift();
}

function drawEffects() {
  const now = performance.now();
  effects = effects.filter(e => now - e.born < EFFECT_MS);
  if (flash && now - flash.born < FLASH_MS) {
    ctx.globalAlpha = flash.strength * (1 - (now - flash.born) / FLASH_MS);
    ctx.fillStyle = flash.color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px sans-serif';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#000';
  effects.forEach((e, i) => {
    const age = (now - e.born) / EFFECT_MS;
    ctx.globalAlpha = Math.min(1, (1 - age) * 2);
    const y = 140 + i * 30 - age * 30;
    ctx.strokeText(e.text, canvas.width / 2, y);
    ctx.fillStyle = e.color;
    ctx.fillText(e.text, canvas.width / 2, y);
  });
  ctx.globalAlpha = 1;
}

// ---- Sound (Web Audio, no assets) ----
let audioCtx = null;
let muted = false;

function initAudio() {
  if (audioCtx || typeof AudioContext === 'undefined') return;
  try { audioCtx = new AudioContext(); } catch (e) { /* ignore */ }
}

function tone(freq, start, dur, type = 'square', vol = 0.06) {
  if (!audioCtx || muted) return;
  const t = audioCtx.currentTime + start;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(t);
  osc.stop(t + dur);
}

const semitone = n => 440 * 2 ** (n / 12);

function playSound(kind) {
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  if (kind === 'clear') { // pitch rises with the combo
    const step = Math.min(combo - 1, 12) * 2;
    tone(semitone(step), 0, 0.12);
    tone(semitone(step + 4), 0.07, 0.14);
  } else if (kind === 'tetris') {
    [0, 4, 7, 12].forEach((n, i) => tone(semitone(n), i * 0.07, 0.16));
  } else if (kind === 'tspin') {
    [7, 3, 10, 15].forEach((n, i) => tone(semitone(n), i * 0.06, 0.14, 'sawtooth'));
  } else if (kind === 'b2b') {
    tone(semitone(19), 0.3, 0.2, 'triangle', 0.08);
  } else if (kind === 'ready') {
    [0, 7, 12].forEach((n, i) => tone(semitone(n), i * 0.08, 0.15, 'triangle', 0.07));
  } else if (kind === 'skill') {
    [12, 16, 19].forEach((n, i) => tone(semitone(n), i * 0.05, 0.12, 'sine', 0.08));
  } else if (kind === 'perfect') {
    [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => tone(semitone(n), i * 0.08, 0.25, 'triangle', 0.08));
  }
}

function updateComboHUD() {
  comboEl.hidden = combo < 2;
  comboValueEl.textContent = 'x' + combo;
}

// ---- Energy and skills ----
function gainEnergy(amount) {
  const wasFull = energy >= ENERGY_MAX;
  energy = Math.min(ENERGY_MAX, energy + amount);
  if (!wasFull && energy >= ENERGY_MAX) {
    announce('ENERGY READY - PRESS E', '#7aa2f7');
    playSound('ready');
  }
}

function updateEnergyHUD() {
  energyFillEl.style.width = (energy / ENERGY_MAX * 100) + '%';
  energySectionEl.classList.toggle('ready', energy >= ENERGY_MAX);
  energyHintEl.textContent = energy >= ENERGY_MAX ? 'READY (E)' : '';
}

function updateSlowHUD() {
  slowEl.hidden = slowLeft <= 0;
  slowTimeEl.textContent = Math.ceil(slowLeft / 1000) + 's';
}

// Draws a shape trimmed to its blocks, centered on pixel (cx, cy).
function drawPieceCentered(context, shape, cx, cy, size) {
  const cells = [];
  shape.forEach((row, r) => row.forEach((v, c) => { if (v) cells.push([r, c, v]); }));
  if (!cells.length) return;
  const minR = Math.min(...cells.map(k => k[0])), maxR = Math.max(...cells.map(k => k[0]));
  const minC = Math.min(...cells.map(k => k[1])), maxC = Math.max(...cells.map(k => k[1]));
  context.save();
  context.translate(cx - (maxC - minC + 1) * size / 2, cy - (maxR - minR + 1) * size / 2);
  for (const [r, c, v] of cells) drawBlock(context, c - minC, r - minR, v, size);
  context.restore();
}

function updatePeekHUD() {
  peekSectionEl.hidden = peekLeft <= 0;
  if (peekLeft <= 0) return;
  peekCtx.clearRect(0, 0, peekCanvas.width, peekCanvas.height);
  for (let i = 0; i < QUEUE_SIZE; i++)
    drawPieceCentered(peekCtx, queue[i].shape, peekCanvas.width / 2, 20 + i * 40, 12);
}

function updateHoldHUD() {
  holdSectionEl.classList.toggle('locked', holdLocked); // dimmed until the current piece settles
  holdCtx.clearRect(0, 0, 120, 72);
  if (held !== null) drawPieceCentered(holdCtx, makePiece(held).shape, 60, 36, 18);
}

// Hold: stash the current piece, or swap it with the stashed one.
// Allowed once per piece; the lock is released when the next piece spawns.
function holdPiece() {
  if (holdLocked) return;
  if (held === null) {
    held = current.type;
    spawn(); // brings in the next piece (and releases the lock)
  } else {
    const piece = makePiece(held); // stashed piece re-enters at the spawn position, unrotated
    if (collide(piece.shape, piece.x, piece.y)) return;
    held = current.type;
    current = piece;
    lastMoveWasRotation = false;
    drawNext();
  }
  holdLocked = true;
  updateHoldHUD();
}

function undoReason() {
  if (!snapshot) return 'Nothing to undo';
  const p = makePiece(snapshot.type);
  return collide(p.shape, p.x, p.y, snapshot.board) ? 'No room' : null;
}

function undoPlacement() {
  const s = snapshot;
  board = s.board.map(row => [...row]);
  queue = [...s.queue];
  ({ score, lines, level, dropInterval, combo, b2b, held } = s);
  current = makePiece(s.type);
  snapshot = null;
  lastMoveWasRotation = false;
  drawNext();
  updatePeekHUD();
  updateHoldHUD();
}

function swapChoices() {
  const types = [];
  for (let t = 1; t < FIRST_EXTRA + 5; t++) if (t !== current.type) types.push(t);
  for (let i = types.length - 1; i > 0; i--) { // shuffle
    const j = Math.floor(Math.random() * (i + 1));
    [types[i], types[j]] = [types[j], types[i]];
  }
  return types.slice(0, 3).map(type => {
    const piece = makePiece(type);
    return {
      label: PIECE_NAMES[type],
      shape: piece.shape,
      reason: collide(piece.shape, piece.x, piece.y) ? 'No room' : null,
      use() { current = piece; lastMoveWasRotation = false; drawNext(); finishSkill('SWAP'); },
    };
  });
}

// Each skill: label, reason it can't be used right now (or null), and use().
// `use` returns true when it opens a follow-up menu instead of finishing.
const SKILLS = [
  { label: 'Peek next 5', reason: () => null, use() { peekLeft = QUEUE_SIZE; updatePeekHUD(); finishSkill('PEEK'); } },
  { label: 'Swap piece', reason: () => (current.power ? 'Not for power-ups' : null),
    use() { showMenu('PICK A PIECE', swapChoices()); return true; } },
  { label: 'Slow time (10s)', reason: () => null, use() { slowLeft = SLOW_MS; updateSlowHUD(); finishSkill('SLOW TIME'); } },
  { label: 'Undo last placement', reason: undoReason, use() { undoPlacement(); finishSkill('UNDO'); } },
];

function finishSkill(text) {
  energy = 0; // the whole bar is spent, even if the skill was undone later
  announce(text, '#7aa2f7');
  playSound('skill');
  closeMenu();
}

function showMenu(title, items) {
  menuItems = items;
  menuIndex = Math.max(0, items.findIndex(i => !i.reason));
  skillTitleEl.textContent = title;
  skillListEl.textContent = '';
  items.forEach((item, i) => {
    const li = document.createElement('li');
    li.classList.toggle('selected', i === menuIndex);
    li.classList.toggle('disabled', !!item.reason);
    if (item.shape) {
      const cv = document.createElement('canvas');
      cv.width = 48; cv.height = 48;
      drawPieceCentered(cv.getContext('2d'), item.shape, 24, 24, 10);
      li.appendChild(cv);
    }
    li.appendChild(document.createTextNode(`${i + 1}. ${item.label}`));
    if (item.reason) {
      const why = document.createElement('span');
      why.className = 'reason';
      why.textContent = item.reason;
      li.appendChild(why);
    }
    skillListEl.appendChild(li);
  });
  skillMenuEl.classList.remove('hidden');
}

function openMenu() {
  if (menuOpen || paused || gameOver || energy < ENERGY_MAX) return;
  menuOpen = true;
  cancelAnimationFrame(animId);
  showMenu('CHOOSE A SKILL', SKILLS.map(s => ({ label: s.label, reason: s.reason(), use: () => s.use() })));
}

function closeMenu() {
  if (!menuOpen) return;
  menuOpen = false;
  skillMenuEl.classList.add('hidden');
  lastTime = performance.now();
  updateHUD();
  draw();
  if (!gameOver) animId = requestAnimationFrame(loop);
}

function chooseMenuItem(i) {
  const item = menuItems[i];
  if (!item || item.reason) return;
  item.use();
}

function handleMenuKey(e) {
  e.preventDefault();
  if (e.code === 'KeyE' || e.code === 'Escape') { closeMenu(); return; }
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
  if (digit) { chooseMenuItem(+digit[1] - 1); return; }
  if (e.code === 'Enter') { chooseMenuItem(menuIndex); return; }
  if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
    menuIndex = (menuIndex + (e.code === 'ArrowDown' ? 1 : -1) + menuItems.length) % menuItems.length;
    [...skillListEl.children].forEach((li, i) => li.classList.toggle('selected', i === menuIndex));
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  if (gy > current.y) lastMoveWasRotation = false;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    lastMoveWasRotation = false;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

// Each power-up receives the cell (x, y) where it lands.
function bombPowerup(x, y) { // 3×3 area
  for (let r = y - 1; r <= y + 1; r++)
    for (let c = x - 1; c <= x + 1; c++)
      if (r >= 0 && r < ROWS && c >= 0 && c < COLS) board[r][c] = 0;
}

function lightningPowerup(x, y) { // entire row and column
  board[y].fill(0);
  for (let r = 0; r < ROWS; r++) board[r][x] = 0;
}

function tintPowerup(x, y) { // all blocks of one color → wildcards
  let target = y + 1 < ROWS ? board[y + 1][x] : 0; // color it lands on
  if (!target || target === WILD) {
    const count = {};
    for (const row of board) for (const v of row) if (v && v !== WILD) count[v] = (count[v] || 0) + 1;
    target = +Object.keys(count).sort((a, b) => count[b] - count[a])[0] || 0;
  }
  if (!target) return;
  for (const row of board)
    for (let c = 0; c < COLS; c++) if (row[c] === target) row[c] = WILD;
}

function gravityPowerup() { // compact gaps in every column
  for (let c = 0; c < COLS; c++) {
    const col = board.map(row => row[c]).filter(v => v);
    for (let r = ROWS - 1; r >= 0; r--) board[r][c] = col.pop() || 0;
  }
}

function freezePowerup() { // no automatic drop for FREEZE_MS
  freezeLeft = FREEZE_MS;
}

const POWERUP_EFFECTS = {
  13: bombPowerup,
  14: lightningPowerup,
  15: tintPowerup,
  16: gravityPowerup,
  17: freezePowerup,
};

function applyPowerup() {
  POWERUP_EFFECTS[current.type](current.x, current.y);
}

function lockPiece() {
  snapshot = {
    board: board.map(row => [...row]), type: current.type, queue: [...queue],
    score, lines, level, dropInterval, combo, b2b, held,
  };
  const tspin = isTSpin();
  if (current.power) applyPowerup(); else merge();
  clearLines(tspin);
  spawn();
}

function spawn() {
  current = queue.shift();
  while (queue.length < QUEUE_SIZE) queue.push(randomPiece());
  lastMoveWasRotation = false;
  holdLocked = false;
  if (peekLeft > 0) peekLeft--;
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
  updatePeekHUD();
}

function updateFreezeHUD() {
  freezeEl.hidden = freezeLeft <= 0;
  freezeTimeEl.textContent = Math.ceil(freezeLeft / 1000) + 's';
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
  updateComboHUD();
  updateEnergyHUD();
  updateSlowHUD();
}

// ---- Skins ----
const SKIN_KEY = 'tetris-skin';
let skin = 'retro';

function mix(hex, target, t) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [n >> 16 & 255, n >> 8 & 255, n & 255].map((v, i) => Math.round(v + (target[i] - v) * t));
  return `rgb(${ch[0]},${ch[1]},${ch[2]})`;
}

function roundRect(context, x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

// Each skin draws one block at pixel (px, py) with side s (s = size - 2 inner area).
const SKINS = {
  retro(context, px, py, s, color) {
    context.fillStyle = color;
    context.fillRect(px, py, s, s);
    context.fillStyle = themeColors.shine;
    context.fillRect(px, py, s, Math.max(2, s * 0.13));
  },
  neon(context, px, py, s, color) {
    context.shadowColor = color;
    context.shadowBlur = Math.max(4, s * 0.45);
    context.fillStyle = mix(color, [0, 0, 0], 0.7);
    context.fillRect(px, py, s, s);
    context.strokeStyle = color;
    context.lineWidth = 2;
    context.strokeRect(px + 1, py + 1, s - 2, s - 2);
    context.shadowBlur = 0;
    context.shadowColor = 'transparent';
  },
  pastel(context, px, py, s, color) {
    const r = s * 0.3;
    roundRect(context, px, py, s, s, r);
    context.fillStyle = mix(color, [255, 255, 255], 0.45);
    context.fill();
    context.strokeStyle = mix(color, [0, 0, 0], 0.3); // keeps contrast on light backgrounds
    context.lineWidth = 1.5;
    roundRect(context, px + 0.75, py + 0.75, s - 1.5, s - 1.5, r);
    context.stroke();
  },
  pixel(context, px, py, s, color) {
    const u = s / 6; // 6x6 "pixels" per block
    const light = mix(color, [255, 255, 255], 0.35), dark = mix(color, [0, 0, 0], 0.35);
    context.fillStyle = color;
    context.fillRect(px, py, s, s);
    context.fillStyle = light; // top/left bevel
    context.fillRect(px, py, s, u);
    context.fillRect(px, py, u, s);
    context.fillStyle = dark; // bottom/right bevel
    context.fillRect(px, py + s - u, s, u);
    context.fillRect(px + s - u, py, u, s);
    for (let i = 1; i < 5; i++)  // checker texture inside
      for (let j = 1; j < 5; j++)
        if ((i + j) % 2 === 0) {
          context.fillStyle = (i + j) % 4 === 0 ? light : dark;
          context.globalAlpha *= 0.45;
          context.fillRect(px + i * u, py + j * u, u, u);
          context.globalAlpha /= 0.45;
        }
  },
};

function readThemeColorsAndRedraw() {
  readThemeColors();
  if (typeof current !== 'undefined' && current) { draw(); drawNext(); updateHoldHUD(); updatePeekHUD(); }
}

function setSkin(name, persist = true) {
  skin = SKINS[name] ? name : 'retro';
  document.documentElement.dataset.skin = skin;
  skinSelect.value = skin;
  if (persist) {
    try { localStorage.setItem(SKIN_KEY, skin); } catch (e) { /* ignore */ }
  }
  readThemeColorsAndRedraw();
}

function initSkin() {
  let saved = null;
  try { saved = localStorage.getItem(SKIN_KEY); } catch (e) { /* ignore */ }
  setSkin(saved, false);
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  SKINS[skin](context, x * size + 1, y * size + 1, size - 2, color);
  const icon = POWERUPS[colorIndex]?.icon || (colorIndex === WILD ? '★' : '');
  if (icon) {
    context.fillStyle = skin === 'neon' ? '#fff' : '#222';
    context.font = `${Math.floor(size * 0.6)}px sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(icon, x * size + size / 2, y * size + size / 2 + 1);
  }
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = themeColors.grid;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);

  drawEffects();
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = queue[0].shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

// ---- Local records (localStorage) ----
const RECORDS_KEY = 'tetris.records.v1';
const MAX_RECORDS = 5;
const NAME_MAX = 12;
const startOverlay = document.getElementById('start-overlay');
const startRecordsEl = document.getElementById('start-records');
const overlayRecordsEl = document.getElementById('overlay-records');
const nameForm = document.getElementById('name-form');
const nameInput = document.getElementById('name-input');
let pendingRun = null; // finished run waiting for a name

function loadRecords() {
  const empty = { top: [], bestCombo: 0, maxLines: 0 };
  try {
    const d = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (!d || !Array.isArray(d.top)) return empty;
    return {
      top: d.top.filter(e => e && Number.isFinite(e.score))
        .map(e => ({ name: cleanName(e.name), score: e.score | 0 }))
        .sort((a, b) => b.score - a.score).slice(0, MAX_RECORDS),
      bestCombo: Number(d.bestCombo) || 0,
      maxLines: Number(d.maxLines) || 0,
    };
  } catch (_) { return empty; }
}

function saveRecords(rec) {
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(rec)); } catch (_) { /* storage unavailable */ }
}

function cleanName(s) {
  const n = String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, NAME_MAX);
  return n || 'PLAYER';
}

function qualifies(sc) {
  if (sc <= 0) return false;
  const top = loadRecords().top;
  return top.length < MAX_RECORDS || sc > top[top.length - 1].score;
}

// Renders the table with textContent only; highlightIdx marks the current run.
function renderRecords(el, highlightIdx = -1) {
  const rec = loadRecords();
  el.textContent = '';
  const h = document.createElement('h3');
  h.textContent = 'TOP 5';
  const ol = document.createElement('ol');
  for (let i = 0; i < MAX_RECORDS; i++) {
    const li = document.createElement('li');
    const e = rec.top[i];
    const rk = document.createElement('span'); rk.className = 'rk'; rk.textContent = (i + 1) + '.';
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = e ? e.name : '---';
    const sc = document.createElement('span'); sc.className = 'sc'; sc.textContent = e ? e.score.toLocaleString() : '';
    li.append(rk, nm, sc);
    if (!e) li.classList.add('empty');
    if (i === highlightIdx) li.classList.add('highlight');
    ol.appendChild(li);
  }
  const stats = document.createElement('div');
  stats.className = 'rec-stats';
  const a = document.createElement('span'); a.textContent = `Best combo: x${rec.bestCombo}`;
  const b = document.createElement('span'); b.textContent = `Max lines: ${rec.maxLines}`;
  stats.append(a, b);
  el.append(h, ol, stats);
}

function submitRecord(name) {
  const rec = loadRecords();
  const entry = { name: cleanName(name), score: pendingRun.score };
  rec.top.push(entry);
  rec.top.sort((a, b) => b.score - a.score);
  const idx = rec.top.indexOf(entry);
  rec.top = rec.top.slice(0, MAX_RECORDS);
  saveRecords(rec);
  pendingRun = null;
  nameForm.hidden = true;
  renderRecords(overlayRecordsEl, idx < MAX_RECORDS ? idx : -1);
  overlayTitle.textContent = 'NEW RECORD!';
  restartBtn.focus();
}

function resetRecords() {
  try { localStorage.removeItem(RECORDS_KEY); } catch (_) { /* ignore */ }
  renderRecords(startRecordsEl);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Score: ${score.toLocaleString()}`;
  // Best combo / max lines are tracked regardless of the score ranking.
  const rec = loadRecords();
  rec.bestCombo = Math.max(rec.bestCombo, runBestCombo);
  rec.maxLines = Math.max(rec.maxLines, lines);
  const makesTop = qualifies(score);
  saveRecords(rec);
  pendingRun = makesTop ? { score } : null;
  nameForm.hidden = !makesTop;
  renderRecords(overlayRecordsEl);
  overlayRecordsEl.hidden = false;
  overlay.classList.remove('hidden');
  if (makesTop) { nameInput.value = ''; setTimeout(() => nameInput.focus(), 0); }
}

function startGame() {
  if (started) return;
  started = true;
  startOverlay.classList.add('hidden');
  startBtn.blur();
  init();
}

const PAUSE_ITEMS = ['resume', 'restart', 'controls', 'level'];

function renderPauseMenu() {
  pauseMainEl.hidden = pauseView !== 'main';
  pauseControlsEl.hidden = pauseView !== 'controls';
  [...pauseListEl.children].forEach((li, i) => {
    li.classList.toggle('selected', i === pauseIndex);
    if (PAUSE_ITEMS[i] === 'level') li.querySelector('.level-value').textContent = startLevel;
  });
}

function pauseAction(i, dir = 0) {
  const id = PAUSE_ITEMS[i];
  if (id === 'resume') togglePause();
  else if (id === 'restart') init();
  else if (id === 'controls') { pauseView = 'controls'; renderPauseMenu(); }
  else if (id === 'level') {
    // Enter cycles upward (wrapping); arrows / clicks on < > step and clamp
    if (dir) startLevel = Math.min(MAX_START_LEVEL, Math.max(1, startLevel + dir));
    else startLevel = startLevel >= MAX_START_LEVEL ? 1 : startLevel + 1;
    renderPauseMenu();
  }
}

function handlePauseKey(e) {
  if (e.code === 'KeyP') { e.preventDefault(); if (pauseView === 'main') togglePause(); else { pauseView = 'main'; renderPauseMenu(); } return; }
  if (e.code === 'Escape') {
    e.preventDefault();
    if (pauseView === 'controls') { pauseView = 'main'; renderPauseMenu(); } else togglePause();
    return;
  }
  if (pauseView === 'controls') {
    if (e.code === 'Enter' || e.code === 'Backspace') { e.preventDefault(); pauseView = 'main'; renderPauseMenu(); }
    return;
  }
  switch (e.code) {
    case 'ArrowUp':
    case 'ArrowDown':
      e.preventDefault();
      pauseIndex = (pauseIndex + (e.code === 'ArrowDown' ? 1 : -1) + PAUSE_ITEMS.length) % PAUSE_ITEMS.length;
      renderPauseMenu();
      break;
    case 'ArrowLeft':
    case 'ArrowRight':
      e.preventDefault();
      if (PAUSE_ITEMS[pauseIndex] === 'level') pauseAction(pauseIndex, e.code === 'ArrowRight' ? 1 : -1);
      break;
    case 'Enter':
    case 'Space':
      e.preventDefault();
      pauseAction(pauseIndex);
      break;
  }
}

function togglePause() {
  if (gameOver || menuOpen) return;
  paused = !paused;
  if (!paused) {
    pauseMenuEl.classList.add('hidden');
    lastTime = performance.now(); // timers (freeze/slow/drop) are dt-based: no time elapses while paused
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    pauseView = 'main';
    pauseIndex = 0;
    renderPauseMenu();
    pauseMenuEl.classList.remove('hidden');
  }
}

function loop(ts) {
  if (gameOver || paused || menuOpen) return;
  const dt = ts - lastTime;
  lastTime = ts;
  if (freezeLeft > 0) {
    freezeLeft = Math.max(0, freezeLeft - dt);
    updateFreezeHUD();
  } else {
    dropAccum += dt;
  }
  if (slowLeft > 0) {
    slowLeft = Math.max(0, slowLeft - dt);
    updateSlowHUD();
  }
  if (dropAccum >= dropInterval * (slowLeft > 0 ? SLOW_FACTOR : 1)) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
      lastMoveWasRotation = false;
    } else {
      lockPiece();
    }
  }
  draw();
  // endGame() may have been called within this frame (via lockPiece → spawn);
  // cancelAnimationFrame doesn't cancel the current frame, so don't reschedule it.
  if (!gameOver) animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = startLevel;
  paused = false;
  pauseMenuEl.classList.add('hidden');
  gameOver = false;
  dropInterval = intervalForLevel(level);
  dropAccum = 0;
  freezeLeft = 0;
  energy = 0;
  held = null;
  holdLocked = false;
  slowLeft = 0;
  peekLeft = 0;
  snapshot = null;
  menuOpen = false;
  skillMenuEl.classList.add('hidden');
  combo = 0;
  runBestCombo = 0;
  b2b = false;
  lastMoveWasRotation = false;
  effects = [];
  flash = null;
  updateFreezeHUD();
  lastTime = performance.now();
  queue = [randomPiece()];
  spawn();
  updateHoldHUD();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  // Typing a name: never trigger game controls.
  if (e.target === nameInput) { e.stopPropagation(); return; }
  if (!started) {
    if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); startGame(); }
    return;
  }
  if (e.target === themeBtn) themeBtn.blur();
  initAudio(); // browsers only allow audio after a user gesture
  if (e.code === 'KeyM') { muted = !muted; return; }
  if (menuOpen) { handleMenuKey(e); return; }
  if (paused) { handlePauseKey(e); return; } // game inputs are blocked while paused
  if (e.code === 'KeyP' || (e.code === 'Escape' && !gameOver)) { togglePause(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'KeyE':
      openMenu();
      break;
    case 'KeyC':
    case 'ShiftLeft':
    case 'ShiftRight':
      holdPiece();
      break;
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) { current.x--; lastMoveWasRotation = false; }
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) { current.x++; lastMoveWasRotation = false; }
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', () => { pendingRun = null; restartBtn.blur(); init(); });
startBtn.addEventListener('click', startGame);
document.getElementById('reset-records-btn').addEventListener('click', e => {
  e.currentTarget.blur();
  if (confirm('Reset all records?')) resetRecords();
});
nameForm.addEventListener('submit', e => {
  e.preventDefault();
  if (pendingRun) submitRecord(nameInput.value);
});

// Pause menu: mouse support
[...pauseListEl.children].forEach((li, i) => {
  li.addEventListener('mouseenter', () => { pauseIndex = i; renderPauseMenu(); });
  li.addEventListener('click', e => {
    pauseIndex = i;
    const step = e.target.closest('[data-step]');
    if (PAUSE_ITEMS[i] === 'level' && !step) { renderPauseMenu(); return; }
    pauseAction(i, step ? +step.dataset.step : 0);
  });
});
document.getElementById('controls-back').addEventListener('click', () => { pauseView = 'main'; renderPauseMenu(); });

themeBtn.addEventListener('click', () => {
  setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  themeBtn.blur(); // prevents Space/Enter from re-triggering the button
});

skinSelect.addEventListener('change', () => { setSkin(skinSelect.value); skinSelect.blur(); });

initTheme();
initSkin();

renderRecords(startRecordsEl); // game starts from the start screen
