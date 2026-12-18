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
- Scoring: `LINE_SCORES` × level; hard drop +2/cell, soft drop +1/row. Level up every 10 lines; interval = `max(100, 1000 − (level−1)×90)` ms.

## Gotchas

- Changing `COLS`, `ROWS` or `BLOCK` in `game.js` requires updating the `width`/`height` attributes of `<canvas id="board">` in `index.html` (`COLS×BLOCK` × `ROWS×BLOCK`).
