'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const RETRO_COLORS = [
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

const NEON_COLORS = [
  null,
  '#00f0ff', '#ffee00', '#d500f9', '#39ff14', '#ff1744', '#2979ff', '#ff9100',
  '#cfd8dc', '#ff4081', '#1de9b6', '#f4ff81', '#ff6e40',
  '#ff3d00', '#ffff00', '#e040fb', '#c6a15b', '#18ffff', '#ffffff',
];

const PASTEL_COLORS = [
  null,
  '#a8e6ef', '#ffecb3', '#d7b8e8', '#c5e8c7', '#f5b7b1', '#bbdefb', '#ffd9b0',
  '#d5dde0', '#f8bbd0', '#b2dfdb', '#fff9c4', '#d7c4bd',
  '#ffab91', '#fff59d', '#e1bee7', '#bcaaa4', '#b2ebf2', '#ffffff',
];

let COLORS = RETRO_COLORS;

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
const pauseMenuEl = document.getElementById('pause-menu');
const pauseMainEl = document.getElementById('pause-main');
const pauseControlsEl = document.getElementById('pause-controls');
const pauseTitleEl = document.getElementById('pause-title');
const startLevelEl = document.getElementById('start-level');
const skillMenuEl = document.getElementById('skill-menu');
const skillTitleEl = document.getElementById('skill-title');
const skillListEl = document.getElementById('skill-list');

// ---- Skins: each one = palette + block painter (+ CSS vars via data-skin) ----
const SKIN_KEY = 'tetris-skin';

// Painters draw one cell at pixel (px, py), side `s`, in `color`.
function paintRetro(g, px, py, s, color) {
  g.fillStyle = color;
  g.fillRect(px + 1, py + 1, s - 2, s - 2);
  g.fillStyle = themeColors.shine;
  g.fillRect(px + 1, py + 1, s - 2, 4);
}

function paintNeon(g, px, py, s, color) {
  g.save();
  g.shadowColor = color;
  g.shadowBlur = s * 0.5;
  g.fillStyle = color + '33'; // translucent core
  g.fillRect(px + 2, py + 2, s - 4, s - 4);
  g.strokeStyle = color;
  g.lineWidth = 2;
  g.strokeRect(px + 2, py + 2, s - 4, s - 4);
  g.restore();
}

function paintPastel(g, px, py, s, color) {
  const rad = s * 0.28;
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(px + 1.5, py + 1.5, s - 3, s - 3, rad);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.beginPath();
  g.roundRect(px + 1.5 + s * 0.12, py + 1.5 + s * 0.1, s * 0.4, s * 0.14, s * 0.07);
  g.fill();
}

function paintPixel(g, px, py, s, color) {
  g.fillStyle = color;
  g.fillRect(px + 1, py + 1, s - 2, s - 2);
  const u = Math.max(2, Math.round(s / 6)); // texture "pixel"
  const n = Math.floor((s - 2) / u);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if ((i + j) % 2) continue; // checker texture
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(px + 1 + i * u, py + 1 + j * u, u, u);
    }
  g.fillStyle = 'rgba(0,0,0,0.45)'; // dark bevel: bottom + right
  g.fillRect(px + 1, py + s - 1 - u, s - 2, u);
  g.fillRect(px + s - 1 - u, py + 1, u, s - 2);
  g.fillStyle = 'rgba(255,255,255,0.55)'; // light bevel: top + left
  g.fillRect(px + 1, py + 1, s - 2, 2);
  g.fillRect(px + 1, py + 1, 2, s - 2);
}

const SKINS = {
  retro:  { label: 'Retro',     colors: RETRO_COLORS,  paint: paintRetro },
  neon:   { label: 'Neon',      colors: NEON_COLORS,   paint: paintNeon },
  pastel: { label: 'Pastel',    colors: PASTEL_COLORS, paint: paintPastel },
  pixel:  { label: 'Pixel art', colors: RETRO_COLORS,  paint: paintPixel },
};
let skin = SKINS.retro;

const nameForm = document.getElementById('name-form');
const nameInput = document.getElementById('name-input');
const recordMsgEl = document.getElementById('record-msg');
const recordsListEl = document.getElementById('records-list');
const recordsStatsEl = document.getElementById('records-stats');
const resetRecordsBtn = document.getElementById('reset-records-btn');

const THEME_KEY = 'tetris-theme';
const RECORDS_KEY = 'tetris-records';
const NAME_KEY = 'tetris-player-name';
const TOP_N = 5;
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
  readThemeColors();
  if (typeof current !== 'undefined' && current) { draw(); drawNext(); }
}

function setSkin(name, persist = true) {
  if (!SKINS[name]) name = 'retro';
  skin = SKINS[name];
  COLORS = skin.colors;
  document.documentElement.dataset.skin = name;
  skinSelect.value = name;
  if (persist) {
    try { localStorage.setItem(SKIN_KEY, name); } catch (e) { /* ignore */ }
  }
  readThemeColors();
  if (typeof current !== 'undefined' && current) { draw(); drawNext(); updateHoldHUD(); updatePeekHUD(); }
}

function initSkin() {
  let saved = null;
  try { saved = localStorage.getItem(SKIN_KEY); } catch (e) { /* ignore */ }
  setSkin(saved, false);
}

function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (e) { /* ignore */ }
  setTheme(saved === 'light' ? 'light' : 'dark', false);
}

let started = false, runBestCombo = 0, pendingRecord = null;
let board, current, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId, freezeLeft;
let combo, b2b, lastMoveWasRotation, effects, flash;
let queue, held, holdLocked, energy, slowLeft, peekLeft, snapshot;
let startLevel = 1, pauseView = 'main', pauseIndex = 0;
let menuOpen = false, menuItems = [], menuIndex = 0;

// ---- Local records (localStorage) ----
function loadRecords() {
  const empty = { scores: [], bestCombo: 0, maxLines: 0 };
  try {
    const r = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (!r || !Array.isArray(r.scores)) return empty;
    return {
      scores: r.scores.filter(e => e && Number.isFinite(e.score)).slice(0, TOP_N),
      bestCombo: +r.bestCombo || 0,
      maxLines: +r.maxLines || 0,
    };
  } catch (e) { return empty; }
}

function saveRecords(r) {
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(r)); } catch (e) { /* ignore */ }
}

// Rank (0-based) the score would take in the top, or -1 if it doesn't qualify.
function recordRank(sc, r = loadRecords()) {
  if (sc <= 0) return -1;
  let i = r.scores.findIndex(e => sc > e.score);
  if (i === -1) i = r.scores.length;
  return i < TOP_N ? i : -1;
}

function renderRecords(highlight = -1) {
  const r = loadRecords();
  recordsListEl.textContent = '';
  for (let i = 0; i < TOP_N; i++) {
    const e = r.scores[i];
    const li = document.createElement('li');
    const rank = document.createElement('span');
    rank.textContent = `${i + 1}.`;
    const name = document.createElement('span');
    name.className = 'rname';
    const val = document.createElement('span');
    if (e) {
      name.textContent = e.name;
      val.textContent = e.score.toLocaleString();
    } else {
      li.className = 'empty';
      name.textContent = '---';
    }
    if (i === highlight) li.classList.add('highlight');
    li.append(rank, name, val);
    recordsListEl.appendChild(li);
  }
  recordsStatsEl.textContent = `Best combo: x${r.bestCombo} · Max lines: ${r.maxLines}`;
}

function submitRecord(e) {
  e.preventDefault();
  if (!pendingRecord) return;
  const name = nameInput.value.trim().slice(0, 12) || 'Player';
  try { localStorage.setItem(NAME_KEY, name); } catch (err) { /* ignore */ }
  const r = loadRecords();
  const i = recordRank(pendingRecord.score, r);
  if (i !== -1) {
    r.scores.splice(i, 0, { name, score: pendingRecord.score, lines: pendingRecord.lines, date: Date.now() });
    r.scores.length = Math.min(r.scores.length, TOP_N);
    saveRecords(r);
  }
  pendingRecord = null;
  nameForm.hidden = true;
  renderRecords(i);
  restartBtn.focus();
}

function resetRecords() {
  if (!confirm('Reset all records?')) return;
  try { localStorage.removeItem(RECORDS_KEY); } catch (e) { /* ignore */ }
  pendingRecord = null;
  nameForm.hidden = true;
  renderRecords();
}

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
    dropInterval = intervalFor(level);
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
  runBestCombo = Math.max(runBestCombo, combo);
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

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  skin.paint(context, x * size, y * size, size, color);
  const icon = POWERUPS[colorIndex]?.icon || (colorIndex === WILD ? '★' : '');
  if (icon) {
    context.fillStyle = skin === SKINS.neon ? '#fff' : '#222';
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

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Score: ${score.toLocaleString()}`;
  restartBtn.textContent = 'Restart';

  const r = loadRecords();
  r.bestCombo = Math.max(r.bestCombo, runBestCombo);
  r.maxLines = Math.max(r.maxLines, lines);
  saveRecords(r);

  const rank = recordRank(score, r);
  renderRecords();
  overlay.classList.remove('hidden');
  if (rank !== -1) {
    pendingRecord = { score, lines };
    recordsListEl.children[rank].classList.add('highlight'); // slot the score will take
    recordMsgEl.textContent = `NEW RECORD! #${rank + 1}`;
    let saved = '';
    try { saved = localStorage.getItem(NAME_KEY) || ''; } catch (e) { /* ignore */ }
    nameInput.value = saved;
    nameForm.hidden = false;
    nameInput.focus();
    nameInput.select();
  } else {
    pendingRecord = null;
    nameForm.hidden = true;
  }
}

// Start screen: records + Start button; the game begins on click/Enter.
function showStart() {
  cancelAnimationFrame(animId);
  started = false;
  overlayTitle.textContent = 'TETRIS';
  overlayScore.textContent = '';
  restartBtn.textContent = 'Start';
  nameForm.hidden = true;
  renderRecords();
  overlay.classList.remove('hidden');
  restartBtn.focus();
}

function startGame() {
  started = true;
  init();
}

const MAX_START_LEVEL = 15;
const PAUSE_ACTIONS = ['resume', 'restart', 'controls', 'level'];

function intervalFor(lv) {
  return Math.max(100, 1000 - (lv - 1) * 90);
}

function renderPauseMenu() {
  const main = pauseView === 'main';
  pauseMainEl.hidden = !main;
  pauseControlsEl.hidden = main;
  pauseTitleEl.textContent = main ? 'PAUSED' : 'CONTROLS';
  startLevelEl.textContent = startLevel;
  pauseMainEl.querySelectorAll('[data-action]').forEach((el, i) =>
    el.classList.toggle('sel', main && i === pauseIndex));
}

function changeStartLevel(d) {
  startLevel = Math.min(MAX_START_LEVEL, Math.max(1, startLevel + d));
  renderPauseMenu();
}

function pauseAction(a) {
  if (a === 'resume') togglePause();
  else if (a === 'restart') init();
  else if (a === 'controls') { pauseView = 'controls'; renderPauseMenu(); }
  else if (a === 'back') { pauseView = 'main'; renderPauseMenu(); }
}

function handlePauseKey(e) {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (pauseView === 'controls') pauseAction('back'); else togglePause();
    return;
  }
  if (pauseView === 'controls') {
    if (e.code === 'Enter' || e.code === 'Space') pauseAction('back');
    return;
  }
  const n = PAUSE_ACTIONS.length;
  if (e.code === 'ArrowUp') pauseIndex = (pauseIndex + n - 1) % n;
  else if (e.code === 'ArrowDown') pauseIndex = (pauseIndex + 1) % n;
  else if (e.code === 'ArrowLeft') { if (PAUSE_ACTIONS[pauseIndex] === 'level') changeStartLevel(-1); return; }
  else if (e.code === 'ArrowRight') { if (PAUSE_ACTIONS[pauseIndex] === 'level') changeStartLevel(1); return; }
  else if (e.code === 'Enter' || e.code === 'Space') pauseAction(PAUSE_ACTIONS[pauseIndex]);
  renderPauseMenu();
}

function togglePause() {
  if (gameOver || !started) return;
  paused = !paused;
  if (!paused) {
    pauseMenuEl.classList.add('hidden');
    lastTime = performance.now();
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
  gameOver = false;
  dropInterval = intervalFor(level);
  pauseMenuEl.classList.add('hidden');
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
  pendingRecord = null;
  nameForm.hidden = true;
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
  if (e.target === nameInput) return; // typing a name: don't trigger game keys
  if (!started) return; // start screen: only the Start button reacts
  if (e.target === themeBtn || e.target === skinSelect) e.target.blur();
  initAudio(); // browsers only allow audio after a user gesture
  if (e.code === 'KeyM') { muted = !muted; return; }
  if (menuOpen) { handleMenuKey(e); return; }
  if (paused && !gameOver) { handlePauseKey(e); return; }
  if (e.code === 'KeyP' || e.code === 'Escape') { togglePause(); return; }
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

restartBtn.addEventListener('click', startGame);
nameForm.addEventListener('submit', submitRecord);
resetRecordsBtn.addEventListener('click', resetRecords);

pauseMenuEl.addEventListener('click', e => {
  const t = e.target;
  if (t.id === 'lvl-down') return changeStartLevel(-1);
  if (t.id === 'lvl-up') return changeStartLevel(1);
  const a = t.closest('button[data-action]');
  if (a) pauseAction(a.dataset.action);
  t.blur();
});

themeBtn.addEventListener('click', () => {
  setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  themeBtn.blur(); // prevents Space/Enter from re-triggering the button
});

skinSelect.addEventListener('change', () => {
  setSkin(skinSelect.value);
  skinSelect.blur(); // keep keyboard focus on the game
});

initTheme();
initSkin();

init();
showStart();
