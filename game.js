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
const freezeEl = document.getElementById('freeze');
const freezeTimeEl = document.getElementById('freeze-time');
const comboEl = document.getElementById('combo');
const comboValueEl = document.getElementById('combo-value');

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
  themeBtn.setAttribute('aria-label', light ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro');
  themeBtn.textContent = light ? '🌙' : '☀️';
  if (persist) {
    try { localStorage.setItem(THEME_KEY, light ? 'light' : 'dark'); } catch (e) { /* ignore */ }
  }
  readThemeColors();
  if (typeof current !== 'undefined' && current) { draw(); drawNext(); }
}

function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (e) { /* ignore */ }
  setTheme(saved === 'light' ? 'light' : 'dark', false);
}

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId, powerupPending, freezeLeft;
let combo, b2b, lastMoveWasRotation, effects, flash;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  if (powerupPending) {
    powerupPending = false;
    const type = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
    return { type, power: true, shape: [[type]], x: Math.floor(COLS / 2), y: 0 };
  }
  const extras = PIECES.length - FIRST_EXTRA;
  const roll = Math.random();
  const type = roll < EXTRA_CHANCE * extras
    ? FIRST_EXTRA + Math.floor(roll / EXTRA_CHANCE)
    : Math.floor(Math.random() * (FIRST_EXTRA - 1)) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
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
    if (Math.floor(lines / POWERUP_EVERY) > Math.floor(before / POWERUP_EVERY)) powerupPending = true;
    scoreTurn(cleared, tspin);
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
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
  } else if (kind === 'perfect') {
    [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => tone(semitone(n), i * 0.08, 0.25, 'triangle', 0.08));
  }
}

function updateComboHUD() {
  comboEl.hidden = combo < 2;
  comboValueEl.textContent = 'x' + combo;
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
  const tspin = isTSpin();
  if (current.power) applyPowerup(); else merge();
  clearLines(tspin);
  spawn();
}

function spawn() {
  current = next;
  lastMoveWasRotation = false;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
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
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = themeColors.shine;
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  const icon = POWERUPS[colorIndex]?.icon || (colorIndex === WILD ? '★' : '');
  if (icon) {
    context.fillStyle = '#222';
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
  const shape = next.shape;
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
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.textContent = '';
    overlay.classList.remove('hidden');
  }
}

function loop(ts) {
  if (gameOver || paused) return;
  const dt = ts - lastTime;
  lastTime = ts;
  if (freezeLeft > 0) {
    freezeLeft = Math.max(0, freezeLeft - dt);
    updateFreezeHUD();
  } else {
    dropAccum += dt;
  }
  if (dropAccum >= dropInterval) {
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
  level = 1;
  paused = false;
  gameOver = false;
  dropInterval = 1000;
  dropAccum = 0;
  powerupPending = false;
  freezeLeft = 0;
  combo = 0;
  b2b = false;
  lastMoveWasRotation = false;
  effects = [];
  flash = null;
  updateFreezeHUD();
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (e.target === themeBtn) themeBtn.blur();
  initAudio(); // browsers only allow audio after a user gesture
  if (e.code === 'KeyM') { muted = !muted; return; }
  if (e.code === 'KeyP') { togglePause(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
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

restartBtn.addEventListener('click', init);

themeBtn.addEventListener('click', () => {
  setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  themeBtn.blur(); // prevents Space/Enter from re-triggering the button
});

initTheme();

init();
