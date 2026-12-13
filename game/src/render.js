// Emberline Tactics — canvas renderer: terrain, unit silhouettes, overlays,
// projectiles and floating combat text. Pure drawing; all state lives in main.
import { COLS, ROWS, CLASSES } from './data.js';

export const TILE = 64;
export const BOARD_W = COLS * TILE;
export const BOARD_H = ROWS * TILE;

// Stable per-tile pseudo-random in [0,1) so decoration never shimmers.
function hash(x, y, i) {
  let h = (x * 374761393 + y * 668265263 + i * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

const GRASS = ['#5d7d43', '#64854a', '#58763f', '#6b8c4f'];

function drawGround(ctx, code, x, y, time) {
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = GRASS[Math.floor(hash(x, y, 1) * GRASS.length)];
  ctx.fillRect(px, py, TILE, TILE);
  // Grass flecks.
  ctx.strokeStyle = 'rgba(30,50,22,0.35)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 5; i++) {
    const gx = px + 6 + hash(x, y, 10 + i) * (TILE - 12);
    const gy = py + 8 + hash(x, y, 20 + i) * (TILE - 14);
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 2, gy - 5); ctx.stroke();
  }
  if (code === '=') {
    ctx.fillStyle = '#b39a68';
    ctx.fillRect(px, py + 14, TILE, TILE - 28);
    ctx.fillStyle = 'rgba(90,70,40,0.35)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 8 + hash(x, y, 30 + i) * 52, py + 20 + hash(x, y, 40 + i) * 28, 4, 2.4, 0, 0, 7);
      ctx.fill();
    }
  }
  if (code === '~' || code === 'B') {
    const grad = ctx.createLinearGradient(px, py, px + TILE, py + TILE);
    grad.addColorStop(0, '#2e6f8e'); grad.addColorStop(1, '#1d4e68');
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(190,230,245,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 20 + Math.sin(time / 700 + x + i * 2) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 6, wy);
      ctx.quadraticCurveTo(px + TILE / 2, wy - 6, px + TILE - 6, wy);
      ctx.stroke();
    }
  }
  if (code === 'B') {
    ctx.fillStyle = '#8a6a44';
    ctx.fillRect(px - 1, py + 12, TILE + 2, TILE - 24);
    ctx.fillStyle = '#a37f52';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 3 + i * 13, py + 14, 10, TILE - 28);
    ctx.fillStyle = '#6d5233';
    ctx.fillRect(px - 1, py + 10, TILE + 2, 5);
    ctx.fillRect(px - 1, py + TILE - 15, TILE + 2, 5);
  }
  if (code === 'F') {
    ctx.fillStyle = 'rgba(24,48,28,0.55)';
    ctx.fillRect(px, py, TILE, TILE);
    const pines = [[18, 48, 38], [44, 54, 44], [32, 34, 30]];
    for (const [ox, oy, h] of pines) {
      ctx.fillStyle = '#4a3620';
      ctx.fillRect(px + ox - 2, py + oy - 4, 4, 7);
      for (let tier = 0; tier < 3; tier++) {
        const w = (h * 0.62) * (1 - tier * 0.24);
        const ty = py + oy - 4 - tier * (h / 3.4);
        ctx.fillStyle = tier === 2 ? '#2f6b3a' : '#26552f';
        ctx.beginPath();
        ctx.moveTo(px + ox - w / 2, ty);
        ctx.lineTo(px + ox + w / 2, ty);
        ctx.lineTo(px + ox, ty - h / 2.6);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(240,140,60,0.8)'; // ember tip
      ctx.beginPath(); ctx.arc(px + ox, py + oy - 4 - h * 0.92, 1.8, 0, 7); ctx.fill();
    }
  }
  if (code === 'H') {
    ctx.fillStyle = '#8d8558';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(70,62,36,0.55)';
    ctx.lineWidth = 2;
    for (const r of [26, 18, 10]) {
      ctx.beginPath(); ctx.ellipse(px + TILE / 2, py + TILE / 2 + 4, r + 6, r * 0.72, 0, 0, 7); ctx.stroke();
    }
    ctx.fillStyle = '#a79b6b';
    ctx.beginPath();
    ctx.moveTo(px + 14, py + 52); ctx.lineTo(px + 34, py + 16); ctx.lineTo(px + 54, py + 52);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8e0c8';
    ctx.beginPath();
    ctx.moveTo(px + 28, py + 27); ctx.lineTo(px + 34, py + 16); ctx.lineTo(px + 40, py + 27);
    ctx.lineTo(px + 34, py + 31); ctx.closePath(); ctx.fill();
  }
  if (code === '+') {
    ctx.fillStyle = '#7d7a72';
    ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
    ctx.fillStyle = '#97938a';
    ctx.fillRect(px + 8, py + 8, TILE - 16, TILE - 16);
    ctx.strokeStyle = 'rgba(40,38,34,0.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px + 8.5, py + 8.5, TILE - 17, TILE - 17);
    for (const [cx, cy] of [[8, 8], [TILE - 16, 8], [8, TILE - 16], [TILE - 16, TILE - 16]]) {
      ctx.fillStyle = '#6b6862';
      ctx.fillRect(px + cx, py + cy, 8, 8);
    }
    ctx.fillStyle = '#c94f30'; // banner
    ctx.beginPath();
    ctx.moveTo(px + TILE / 2, py + 6); ctx.lineTo(px + TILE / 2 + 13, py + 10);
    ctx.lineTo(px + TILE / 2, py + 15); ctx.closePath(); ctx.fill();
  }
  if (code === '#') {
    ctx.fillStyle = '#4c4a4e';
    ctx.fillRect(px, py, TILE, TILE);
    const rocks = [[8, 54, 22, 30], [30, 58, 26, 42], [50, 54, 16, 24]];
    for (const [ox, oy, w, h] of rocks) {
      ctx.fillStyle = '#66636c';
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy); ctx.lineTo(px + ox + w / 2, py + oy - h);
      ctx.lineTo(px + ox + w, py + oy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.moveTo(px + ox + w / 2, py + oy - h); ctx.lineTo(px + ox + w, py + oy);
      ctx.lineTo(px + ox + w / 2, py + oy); ctx.closePath(); ctx.fill();
    }
  }
}

function tileOverlay(ctx, x, y, fill, stroke) {
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = fill;
  ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
  }
}

// One unit figure. Drawn facing right; foes are mirrored by the caller.
// Distinct gear per class is the whole point: bow, hat, shield, spear, horns.
function drawFigure(ctx, unit, cx, cy, time) {
  const def = CLASSES[unit.cls];
  const bob = Math.sin(time / 420 + unit.id * 1.7) * 1.6;
  const y = cy + bob;
  ctx.lineJoin = 'round';
  if (unit.cls === 'wolf') {
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.ellipse(cx, y + 8, 21, 10, 0, 0, 7); ctx.fill(); // body
    ctx.beginPath(); ctx.ellipse(cx + 20, y + 1, 10, 8, 0, 0, 7); ctx.fill(); // head
    ctx.beginPath(); // snout
    ctx.moveTo(cx + 26, y - 2); ctx.lineTo(cx + 36, y + 3); ctx.lineTo(cx + 26, y + 7);
    ctx.closePath(); ctx.fill();
    for (const ex of [14, 22]) { // ears
      ctx.beginPath();
      ctx.moveTo(cx + ex, y - 5); ctx.lineTo(cx + ex + 3, y - 15); ctx.lineTo(cx + ex + 7, y - 5);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = def.trim; ctx.lineWidth = 5; // tail
    ctx.beginPath(); ctx.moveTo(cx - 20, y + 4);
    ctx.quadraticCurveTo(cx - 32, y - 4, cx - 30, y - 14); ctx.stroke();
    ctx.lineWidth = 4; // legs
    for (const lx of [-14, -6, 10, 17]) {
      ctx.beginPath(); ctx.moveTo(cx + lx, y + 15); ctx.lineTo(cx + lx, y + 26); ctx.stroke();
    }
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath(); ctx.arc(cx + 23, y, 2, 0, 7); ctx.fill(); // eye
    return;
  }
  const big = unit.cls === 'brute' || unit.cls === 'captain' ? 1.18 : 1;
  ctx.save();
  ctx.translate(cx, y);
  ctx.scale(big, big);
  // Cloak / robe body.
  ctx.fillStyle = def.trim;
  ctx.beginPath();
  ctx.moveTo(-13, 26); ctx.lineTo(-9, -6); ctx.lineTo(9, -6); ctx.lineTo(14, 26);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = def.color;
  ctx.beginPath();
  ctx.moveTo(-10, 26); ctx.lineTo(-7, -5); ctx.lineTo(7, -5); ctx.lineTo(11, 26);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; // belt
  ctx.fillRect(-8, 8, 17, 4);
  // Head.
  ctx.fillStyle = unit.side === 'hero' ? '#eec39a' : '#c99b7a';
  ctx.beginPath(); ctx.arc(1, -14, 8, 0, 7); ctx.fill();
  ctx.fillStyle = '#26221e';
  ctx.beginPath(); ctx.arc(4.5, -14, 1.5, 0, 7); ctx.fill(); // eye
  const gear = unit.cls;
  if (gear === 'knight' || gear === 'captain') {
    ctx.fillStyle = gear === 'knight' ? '#c8ccd4' : '#5a4a52';
    ctx.beginPath(); ctx.arc(1, -16, 9, Math.PI, 0); ctx.fill(); // helm dome
    ctx.fillRect(-8, -17, 18, 3);
    ctx.fillStyle = gear === 'knight' ? '#c94f30' : '#d84f6a'; // plume / crest
    ctx.beginPath();
    ctx.moveTo(-6, -24); ctx.quadraticCurveTo(2, -33, 11, -25);
    ctx.quadraticCurveTo(2, -27, -6, -20); ctx.closePath(); ctx.fill();
    if (gear === 'knight') { // shield with ember cross
      ctx.fillStyle = '#8d939e';
      ctx.beginPath();
      ctx.moveTo(-17, -4); ctx.lineTo(-4, -4); ctx.lineTo(-4, 12);
      ctx.quadraticCurveTo(-10, 20, -17, 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c94f30';
      ctx.fillRect(-12, -2, 3.4, 15); ctx.fillRect(-15.5, 3, 10, 3.4);
    }
    ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = 3.4; // sword
    ctx.beginPath(); ctx.moveTo(10, 4); ctx.lineTo(24, -14); ctx.stroke();
    ctx.strokeStyle = '#7a4d12'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(7, 7); ctx.lineTo(12, 1); ctx.stroke();
  } else if (gear === 'archer' || gear === 'scout') {
    ctx.fillStyle = def.trim; // hood
    ctx.beginPath();
    ctx.moveTo(-9, -8); ctx.quadraticCurveTo(-6, -26, 3, -26);
    ctx.quadraticCurveTo(12, -24, 10, -8); ctx.quadraticCurveTo(1, -13, -9, -8);
    ctx.closePath(); ctx.fill();
    if (gear === 'archer') { // bow
      ctx.strokeStyle = '#7a4d12'; ctx.lineWidth = 3;
      ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.arc(12, 0, 21, -1.3, 1.3); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 1.2;
      const bx = 12 + Math.cos(1.3) * 21, by = Math.sin(1.3) * 21;
      ctx.beginPath(); ctx.moveTo(bx, -by); ctx.lineTo(bx, by); ctx.stroke();
    } else { // twin daggers + scarf
      ctx.fillStyle = '#e0643c';
      ctx.fillRect(-6, -8, 14, 4);
      ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(9, 6); ctx.lineTo(20, -3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-9, 8); ctx.lineTo(-18, 0); ctx.stroke();
    }
  } else if (gear === 'mage' || gear === 'hexer') {
    ctx.fillStyle = def.trim; // pointed hat
    ctx.beginPath();
    ctx.moveTo(-11, -19); ctx.lineTo(11, -19); ctx.lineTo(3, -40);
    ctx.quadraticCurveTo(8, -34, 13, -33); ctx.lineTo(6, -26); ctx.closePath(); ctx.fill();
    ctx.fillStyle = def.color;
    ctx.fillRect(-11, -21, 22, 4);
    ctx.strokeStyle = '#6d4a26'; ctx.lineWidth = 3.4; // staff
    ctx.beginPath(); ctx.moveTo(13, 24); ctx.lineTo(17, -20); ctx.stroke();
    const glow = 0.65 + Math.sin(time / 300 + unit.id) * 0.35;
    ctx.fillStyle = gear === 'mage' ? `rgba(255,150,50,${glow})` : `rgba(190,120,255,${glow})`;
    ctx.beginPath(); ctx.arc(17, -24, 5.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(17, -24, 2.2, 0, 7); ctx.fill();
  } else if (gear === 'cleric') {
    ctx.strokeStyle = '#f4c95d'; ctx.lineWidth = 2.6; // halo
    ctx.beginPath(); ctx.ellipse(1, -27, 8, 3, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = '#8a6d2f'; // hair
    ctx.beginPath(); ctx.arc(1, -16, 8.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.strokeStyle = '#7a4d12'; ctx.lineWidth = 3; // mace
    ctx.beginPath(); ctx.moveTo(9, 8); ctx.lineTo(19, -8); ctx.stroke();
    ctx.fillStyle = '#f4c95d';
    ctx.beginPath(); ctx.arc(20, -11, 5, 0, 7); ctx.fill();
  } else if (gear === 'spear') {
    ctx.fillStyle = '#aeb8c4'; // helm + crest
    ctx.beginPath(); ctx.arc(1, -16, 8.5, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#6f9fd8';
    ctx.fillRect(-2, -31, 5, 9);
    ctx.strokeStyle = '#6d4a26'; ctx.lineWidth = 3; // long spear
    ctx.beginPath(); ctx.moveTo(-12, 24); ctx.lineTo(22, -26); ctx.stroke();
    ctx.fillStyle = '#e8ecf2';
    ctx.beginPath();
    ctx.moveTo(22, -26); ctx.lineTo(28, -34); ctx.lineTo(26, -22); ctx.closePath(); ctx.fill();
  } else if (gear === 'brute') {
    ctx.strokeStyle = '#e8ddc8'; ctx.lineWidth = 4; // horns
    ctx.beginPath(); ctx.moveTo(-6, -20); ctx.quadraticCurveTo(-15, -24, -16, -33); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -20); ctx.quadraticCurveTo(16, -24, 17, -33); ctx.stroke();
    ctx.strokeStyle = '#6d4a26'; ctx.lineWidth = 4; // axe haft
    ctx.beginPath(); ctx.moveTo(10, 16); ctx.lineTo(22, -16); ctx.stroke();
    ctx.fillStyle = '#b9bec8'; // axe head
    ctx.beginPath();
    ctx.moveTo(22, -22); ctx.quadraticCurveTo(36, -16, 33, -2);
    ctx.quadraticCurveTo(27, -8, 21, -8); ctx.closePath(); ctx.fill();
  } else if (gear === 'raider') {
    ctx.fillStyle = '#7a2e1d'; // bandana
    ctx.beginPath(); ctx.arc(1, -16, 8.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(-8, -18, 18, 4);
    ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = 3.2; // curved sabre
    ctx.beginPath(); ctx.moveTo(9, 6); ctx.quadraticCurveTo(24, 0, 26, -15); ctx.stroke();
  }
  ctx.restore();
}

function drawUnit(ctx, unit, state, time) {
  const cx = unit.px, cy = unit.py;
  const active = state.activeId === unit.id;
  // Ground shadow + team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 27, 20, 6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.side === 'hero' ? '#ffd75e' : '#ff5a4e';
  ctx.lineWidth = active ? 3.4 : 2.2;
  ctx.beginPath(); ctx.ellipse(cx, cy + 26, 21, 7, 0, 0, 7); ctx.stroke();
  if (active) {
    const pulse = 24 + Math.sin(time / 240) * 3;
    ctx.strokeStyle = 'rgba(255,240,180,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, cy + 26, pulse, pulse * 0.34, 0, 0, 7); ctx.stroke();
    // Bouncing marker over the acting unit.
    const my = cy - 52 + Math.sin(time / 260) * 3;
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath();
    ctx.moveTo(cx - 7, my); ctx.lineTo(cx + 7, my); ctx.lineTo(cx, my + 10);
    ctx.closePath(); ctx.fill();
  }
  ctx.save();
  if (unit.acted && !active) ctx.globalAlpha = 0.55;
  if (unit.side === 'foe') { ctx.translate(cx * 2, 0); ctx.scale(-1, 1); }
  if (unit.flash > 0) {
    ctx.shadowColor = 'rgba(255,80,60,0.95)';
    ctx.shadowBlur = 18 * unit.flash;
  }
  drawFigure(ctx, unit, cx, cy, time);
  ctx.restore();
  // HP bar.
  const w = 44, frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(12,12,14,0.72)';
  const hpY = Math.max(2, cy - 42);
  ctx.fillRect(cx - w / 2 - 1, hpY, w + 2, 7);
  ctx.fillStyle = frac > 0.5 ? '#6fce62' : frac > 0.25 ? '#f4c95d' : '#ff5a4e';
  ctx.fillRect(cx - w / 2, hpY + 1, w * frac, 5);
  // Name plate for heroes and the captain; class glyph for the rest.
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = unit.side === 'hero' || unit.cls === 'captain' ? unit.name : CLASSES[unit.cls].label;
  ctx.fillStyle = 'rgba(10,10,12,0.55)';
  const tw = ctx.measureText(label).width + 8;
  const plateY = unit.y >= ROWS - 1 ? cy - 60 : cy + 29;
  ctx.fillRect(cx - tw / 2, plateY, tw, 13);
  ctx.fillStyle = unit.side === 'hero' ? '#ffe9b0' : '#ffc4bc';
  ctx.fillText(label, cx, plateY + 10);
  if (unit.stunned) {
    ctx.fillStyle = '#ffe95e';
    ctx.font = '700 13px system-ui, sans-serif';
    for (let i = 0; i < 3; i++) {
      const a = time / 300 + (i * Math.PI * 2) / 3;
      ctx.fillText('✦', cx + Math.cos(a) * 13, cy - 30 + Math.sin(a) * 4);
    }
  }
  if (unit.cursed) {
    ctx.fillStyle = '#c99aff';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText('▼ DEF', cx + 24, cy - 34);
  }
}

export function drawBoard(ctx, state, time) {
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawGround(ctx, state.grid[y][x], x, y, time);
  }
  // Grid lines.
  ctx.strokeStyle = 'rgba(20,28,16,0.28)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) {
    ctx.beginPath(); ctx.moveTo(x * TILE + 0.5, 0); ctx.lineTo(x * TILE + 0.5, BOARD_H); ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y++) {
    ctx.beginPath(); ctx.moveTo(0, y * TILE + 0.5); ctx.lineTo(BOARD_W, y * TILE + 0.5); ctx.stroke();
  }
  // Movement reach (blue), weapon range (red rim), ability aim (violet).
  if (state.reach) {
    for (const tile of state.reach.values()) {
      if (tile.cost === 0) continue;
      tileOverlay(ctx, tile.x, tile.y, 'rgba(70,150,255,0.30)', 'rgba(140,200,255,0.55)');
    }
  }
  if (state.rangeTiles) {
    for (const k of state.rangeTiles) {
      const [x, y] = k.split(',').map(Number);
      tileOverlay(ctx, x, y, 'rgba(255,70,50,0.16)', 'rgba(255,110,90,0.65)');
    }
  }
  if (state.abilityTiles) {
    for (const k of state.abilityTiles) {
      const [x, y] = k.split(',').map(Number);
      tileOverlay(ctx, x, y, 'rgba(180,110,255,0.20)', 'rgba(205,160,255,0.7)');
    }
  }
  if (state.aimCentre) { // splash footprint preview
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > 1) continue;
        const x = state.aimCentre.x + dx, y = state.aimCentre.y + dy;
        if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
        tileOverlay(ctx, x, y, 'rgba(255,150,40,0.38)', 'rgba(255,190,90,0.9)');
      }
    }
  }
  // Hovered path.
  if (state.path && state.path.length > 1) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const step of state.path.slice(1)) {
      ctx.beginPath();
      ctx.arc(step.x * TILE + TILE / 2, step.y * TILE + TILE / 2, 4.5, 0, 7);
      ctx.fill();
    }
  }
  if (state.hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(state.hover.x * TILE + 2, state.hover.y * TILE + 2, TILE - 4, TILE - 4);
  }
  if (state.cursor) {
    const { x, y } = state.cursor, px = x * TILE, py = y * TILE, L = 14;
    ctx.strokeStyle = '#ffe95e';
    ctx.lineWidth = 3;
    for (const [cx, cy, sx, sy] of [[px, py, 1, 1], [px + TILE, py, -1, 1], [px, py + TILE, 1, -1], [px + TILE, py + TILE, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * L, cy + 2 * sy);
      ctx.lineTo(cx + 2 * sx, cy + 2 * sy);
      ctx.lineTo(cx + 2 * sx, cy + sy * L);
      ctx.stroke();
    }
  }
  // Units, back rows first so front rows overlap naturally.
  const sorted = state.units.filter((u) => u.alive).slice().sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnit(ctx, unit, state, time);
  // Target reticle on the previewed defender.
  if (state.previewTarget) {
    const t = state.previewTarget;
    ctx.strokeStyle = '#ff4b3a';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(t.px, t.py - 4, 27 + Math.sin(time / 200) * 2, 0, 7); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(t.px - 36, t.py - 4); ctx.lineTo(t.px - 22, t.py - 4);
    ctx.moveTo(t.px + 22, t.py - 4); ctx.lineTo(t.px + 36, t.py - 4);
    ctx.moveTo(t.px, t.py - 40); ctx.lineTo(t.px, t.py - 26);
    ctx.moveTo(t.px, t.py + 18); ctx.lineTo(t.px, t.py + 32);
    ctx.stroke();
  }
  // Projectiles and impact rings.
  for (const fx of state.effects) {
    const t = Math.min(1, fx.t);
    const x = fx.x + (fx.tx - fx.x) * t;
    const y = fx.y + (fx.ty - fx.y) * t - Math.sin(t * Math.PI) * (fx.arc || 0);
    if (fx.kind === 'arrow') {
      const ang = Math.atan2(fx.ty - fx.y, fx.tx - fx.x);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(9, 0); ctx.stroke();
      ctx.fillStyle = '#f2f2f2';
      ctx.beginPath(); ctx.moveTo(9, -3.4); ctx.lineTo(15, 0); ctx.lineTo(9, 3.4); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (fx.kind === 'fire' || fx.kind === 'bolt') {
      ctx.fillStyle = fx.kind === 'fire' ? 'rgba(255,140,40,0.95)' : 'rgba(195,130,255,0.95)';
      ctx.beginPath(); ctx.arc(x, y, fx.kind === 'fire' ? 9 : 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff3d6';
      ctx.beginPath(); ctx.arc(x, y, 3.6, 0, 7); ctx.fill();
    } else if (fx.kind === 'ring') {
      ctx.strokeStyle = fx.color;
      ctx.globalAlpha = 1 - t;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, 8 + t * (fx.radius || 46), 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (fx.kind === 'slash') {
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, 24, fx.angle - 0.9 + t * 1.4, fx.angle - 0.2 + t * 1.4);
      ctx.stroke();
    }
  }
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Floating combat text.
  ctx.textAlign = 'center';
  for (const f of state.floats) {
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    ctx.font = `800 ${f.big ? 24 : 17}px system-ui, sans-serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,10,12,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
