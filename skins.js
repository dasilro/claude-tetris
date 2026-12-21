'use strict';

// Visual skins. Each skin: colors (indices match piece/power-up ids, 0 unused),
// grid (line color or null = CSS theme), boardBg (null = CSS theme), drawCell.
const SKIN_KEY = 'tetris-skin';
const DEFAULT_SKIN = 'retro';

const RETRO_COLORS = [
  null,
  '#4dd0e1', '#ffd54f', '#ba68c8', '#81c784', '#e57373', '#90caf9', '#ffb74d',
  '#b0bec5', '#f06292', '#4db6ac', '#fff176', '#a1887f',
  '#ff7043', '#ffee58', '#ce93d8', '#8d6e63', '#80deea', '#f5f5f5',
];
const NEON_COLORS = [
  null,
  '#00f0ff', '#fff200', '#d500f9', '#39ff14', '#ff1744', '#2979ff', '#ff9100',
  '#cfd8dc', '#ff4081', '#1de9b6', '#eeff41', '#ff8a65',
  '#ff3d00', '#ffea00', '#e040fb', '#c6a15b', '#18ffff', '#ffffff',
];
const PASTEL_COLORS = [
  null,
  '#a8e6ef', '#fff3b0', '#d7b8f0', '#b8e6c1', '#f5b7b1', '#bcd9f5', '#fbd1a2',
  '#d5dde0', '#f8bbd0', '#a9dfd8', '#fdf6a8', '#d7c4bb',
  '#ffab91', '#fff59d', '#e1bee7', '#bcaaa4', '#b2ebf2', '#fffaf5',
];
const PIXEL_COLORS = [
  null,
  '#29b6d6', '#f5c518', '#9c4dcc', '#4caf50', '#d84343', '#4a90d9', '#f08a1c',
  '#8a9ba5', '#e0457b', '#26a69a', '#e6d84a', '#8d6e63',
  '#e64a19', '#fdd835', '#ab47bc', '#6d4c41', '#4dd0e1', '#e0e0e0',
];

function skinRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const SKINS = {
  retro: {
    label: 'Retro',
    colors: RETRO_COLORS,
    grid: null,
    boardBg: null,
    drawCell(ctx, px, py, size, color) {
      ctx.fillStyle = color;
      ctx.fillRect(px + 1, py + 1, size - 2, size - 2);
      ctx.fillStyle = themeColors.shine;
      ctx.fillRect(px + 1, py + 1, size - 2, 4);
    },
  },
  neon: {
    label: 'Neon',
    colors: NEON_COLORS,
    grid: '#1a1a2e',
    boardBg: '#000000',
    iconColor: '#ffffff',
    drawCell(ctx, px, py, size, color) {
      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = size * 0.45;
      ctx.fillStyle = color;
      ctx.globalAlpha *= 0.35;
      ctx.fillRect(px + 2, py + 2, size - 4, size - 4);
      ctx.restore(); // also resets shadowBlur
      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = size * 0.4;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 2.5, py + 2.5, size - 5, size - 5);
      ctx.restore();
    },
  },
  pastel: {
    label: 'Pastel',
    colors: PASTEL_COLORS,
    grid: null,
    boardBg: null,
    drawCell(ctx, px, py, size, color) {
      const r = size * 0.28;
      skinRoundRect(ctx, px + 1.5, py + 1.5, size - 3, size - 3, r);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      skinRoundRect(ctx, px + 0.75, py + 0.75, size - 1.5, size - 1.5, r + 1);
      ctx.strokeStyle = 'rgba(120,100,140,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    },
  },
  pixel: {
    label: 'Pixel art',
    colors: PIXEL_COLORS,
    grid: null,
    boardBg: null,
    drawCell(ctx, px, py, size, color) {
      const s = size - 2, x = px + 1, y = py + 1, q = s / 4; // 4x4 texture grid
      ctx.fillStyle = color;
      ctx.fillRect(x, y, s, s);
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          if ((i + j) % 2) continue; // checkerboard dither
          if (i + j < 3) ctx.fillStyle = 'rgba(255,255,255,0.28)';
          else if (i + j > 3) ctx.fillStyle = 'rgba(0,0,0,0.25)';
          else continue;
          ctx.fillRect(x + j * q, y + i * q, q, q);
        }
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
    },
  },
};
