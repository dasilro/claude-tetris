# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Vanilla JS Tetris (HTML5 Canvas + CSS). No `package.json`, no build, no tests, no linter, no dependencies. README is in Spanish.

## Running

Open `index.html` directly, or serve statically: `python3 -m http.server 8000` → http://localhost:8000.

## Architecture

- `index.html` – two canvases (`#board` 300×600 and a next-piece preview), side panel (score/lines/level), pause/game-over overlay.
- `style.css` – dark/retro theme.
- `game.js` – all logic in one file: board is a `ROWS×COLS` matrix (0 = empty, 1–18 = color index); pieces are square matrices rotated via `rotateCW`; `collide`, `tryRotate` (wall kicks ±1/±2), `ghostY`, `lockPiece`, `clearLines`; `requestAnimationFrame` `loop` accumulates time against `dropInterval`.
- Power-ups: every `POWERUP_EVERY` (5) lines the next piece is a 1-block power-up (types 13–17: bomb, lightning, tint, gravity, freeze) that fires `applyPowerup` on landing instead of merging. Tint turns a color into wildcard cells (`WILD`=18), each filling one gap when checking a full row (`rowComplete`). Freeze sets `freezeLeft` (5 s without auto-drop).
- Combos (`scoreTurn`): consecutive pieces that clear lines multiply points by `combo` (×1, ×2, ×3…; a piece without a clear resets it). T-spin (`isTSpin`: T piece, last move a rotation, ≥3 of 4 corners filled) uses `T_SPIN_SCORES`; back-to-back Tetris ×1.5 (any other line clear breaks the chain); perfect clear +2000 × level. Floating messages (`announce`/`drawEffects`) and Web Audio sounds (`playSound`, `M` mutes).
- Energy & skills: clearing lines fills a bar (`gainEnergy`, 10 per line, +10 for a Tetris, max `ENERGY_MAX`=100). `E` opens a menu (game paused) when full; any skill spends the whole bar. `SKILLS`: peek next 5 (`queue` holds `QUEUE_SIZE` upcoming pieces), swap piece (pick 1 of 3), slow time 10 s (`slowLeft`), undo last placement (`snapshot` taken in `lockPiece`, one level), (see Hold below). All UI text is in English.
- Hold (`holdPiece`, `C` or `Shift`): stashes the current piece in `held`, or swaps with it if one is stashed. Once per piece: `holdLocked` is set on use and cleared in `spawn()`; the HOLD slot is dimmed while locked. The undo `snapshot` also stores `held` so undo stays consistent.
- Pause menu (`P`/`Esc`, `#pause-menu`): Resume, Restart, Controls view, Start level (`startLevel`, applies on next `init()`; level = `startLevel + lines/10`, `intervalFor`). While `paused`, keys go only to `handlePauseKey`, so game inputs are blocked.
- Skins (`SKINS`, `setSkin`, `<select id="skin-select">`): retro/neon/pastel/pixel, each = color palette (`COLORS` is reassigned) + `paint` function used by `drawBlock`; CSS variables overridden per `data-skin` on `<html>`. Saved in localStorage (`tetris-skin`); switching redraws without reload.
- Scoring: `LINE_SCORES` × level; hard drop +2/cell, soft drop +1/row. Level up every 10 lines; interval = `max(100, 1000 − (level−1)×90)` ms.

## Gotchas

- Changing `COLS`, `ROWS` or `BLOCK` in `game.js` requires updating the `width`/`height` attributes of `<canvas id="board">` in `index.html` (`COLS×BLOCK` × `ROWS×BLOCK`).
