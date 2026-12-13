// Emberline Tactics — pure rules: seeded dice, movement, ranges, combat maths.
// No DOM, no canvas: the same functions drive the player UI, the enemy AI,
// and the headless self-checks, so a preview can never disagree with a result.
import { COLS, ROWS, TERRAIN, CLASSES } from './data.js';

// Deterministic dice. One stream per battle, seeded from the URL (?seed=) or a
// fixed default, so a battle replays identically and screenshots are stable.
export function makeRng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function terrainAt(grid, x, y) {
  return TERRAIN[grid[y][x]] || TERRAIN['.'];
}

// A bow or spell fired from a hill reaches one tile further.
export function rangeOf(unit, grid) {
  const base = CLASSES[unit.cls].range;
  const hill = grid[unit.y][unit.x] === 'H' && base[1] >= 2 ? 1 : 0;
  return [base[0], base[1] + hill];
}

export function inRange(unit, target, grid, range) {
  const r = range || rangeOf(unit, grid);
  const d = dist(unit, target);
  return d >= r[0] && d <= r[1];
}

// Dijkstra over terrain costs. Returns a Map key -> {x, y, cost, from} for every
// tile the unit can end its move on; occupied tiles block, allies can be passed
// through but not stopped on, foes block completely.
export function reachableTiles(unit, units, grid, movePoints) {
  const budget = movePoints ?? unit.moveLeft;
  const occupied = new Map();
  for (const u of units) if (u.alive && u.id !== unit.id) occupied.set(key(u.x, u.y), u);
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, from: null }]]);
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBoard(x, y)) continue;
      const step = terrainAt(grid, x, y).cost;
      if (step >= 99) continue;
      const blocker = occupied.get(key(x, y));
      if (blocker && blocker.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(x, y);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { x, y, cost, from: key(cur.x, cur.y) });
        queue.push({ x, y, cost });
      }
    }
  }
  for (const [k, tile] of [...best]) {
    const blocker = occupied.get(k);
    if (blocker) best.delete(k); // may pass an ally, may not share a tile
    else tile.stop = true;
  }
  return best;
}

// Rebuild the walked path (start..end) from a reachableTiles result.
export function pathTo(reach, x, y) {
  const path = [];
  let k = key(x, y);
  while (k) {
    const node = reach.get(k);
    if (!node) return [];
    path.unshift({ x: node.x, y: node.y });
    k = node.from;
  }
  return path;
}

// Flanking: an ally of the attacker standing beside the defender (not the
// attacker itself) pins the defender. Scouts cash the flank in twice as hard.
export function flankBonus(attacker, defender, units) {
  const pinned = units.some((u) =>
    u.alive && u.side === attacker.side && u.id !== attacker.id && dist(u, defender) === 1);
  if (!pinned) return { hit: 0, dmg: 0, pinned: false };
  const scout = attacker.cls === 'scout';
  return { hit: scout ? 20 : 12, dmg: scout ? 6 : 3, pinned: true };
}

export function effectiveAtk(unit, grid) {
  const hill = grid[unit.y][unit.x] === 'H' ? 2 : 0;
  return unit.atk + hill + (unit.buffAtk || 0);
}

export function effectiveDef(unit, grid) {
  return Math.max(0, unit.def + terrainAt(grid, unit.x, unit.y).def - (unit.cursed || 0));
}

// The one source of truth for a strike. The UI preview, the AI scorer and the
// resolution all read these numbers; resolution only adds the dice roll.
export function previewStrike(attacker, defender, units, grid, opts = {}) {
  const flank = flankBonus(attacker, defender, units);
  const ground = terrainAt(grid, defender.x, defender.y);
  const hit = clamp(
    86 + (attacker.speed - defender.speed) * 2 + flank.hit - ground.evade + (opts.hitMod || 0),
    35, 98,
  );
  const raw = effectiveAtk(attacker, grid) + flank.dmg + (opts.dmgMod || 0);
  const dmg = Math.max(1, raw - effectiveDef(defender, grid));
  const crit = attacker.cls === 'scout' && flank.pinned ? 25 : 10;
  const counter = !opts.noCounter && defender.alive && dmg < defender.hp &&
    inRange(defender, attacker, grid);
  const counterDmg = counter
    ? Math.max(1, effectiveAtk(defender, grid) - effectiveDef(attacker, grid))
    : 0;
  const reasons = [];
  if (flank.pinned) reasons.push(`flanked +${flank.hit}% hit, +${flank.dmg} dmg`);
  if (ground.evade) reasons.push(`${ground.name} −${ground.evade}% hit`);
  if (ground.def) reasons.push(`${ground.name} +${ground.def} DEF`);
  if (grid[attacker.y][attacker.x] === 'H') reasons.push('high ground +2 ATK');
  if (defender.cursed) reasons.push('withered −3 DEF');
  if (attacker.buffAtk) reasons.push('rallied +3 ATK');
  return { hit, dmg, crit, counter, counterDmg, flank: flank.pinned, reasons };
}

// Roll one strike. Returns what happened; the caller applies HP and effects.
export function rollStrike(rng, attacker, defender, units, grid, opts = {}) {
  const p = previewStrike(attacker, defender, units, grid, opts);
  const roll = Math.floor(rng() * 100);
  if (roll >= p.hit) return { ...p, outcome: 'miss', dealt: 0, roll };
  const isCrit = rng() * 100 < p.crit;
  const variance = Math.floor(rng() * 3) - 1; // −1..+1, shown in the log
  const dealt = Math.max(1, Math.round(p.dmg * (isCrit ? 1.5 : 1)) + variance);
  return { ...p, outcome: isCrit ? 'crit' : 'hit', dealt, roll };
}

// Tiles an ability of the given kind can be aimed at, as a Set of keys, plus
// the units it would touch from a chosen centre tile.
export function abilityTargets(unit, units, grid) {
  const ability = CLASSES[unit.cls].ability;
  const tiles = new Set();
  const [lo, hi] = ability.range;
  const hill = grid[unit.y][unit.x] === 'H' && hi >= 2 ? 1 : 0;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
      if (d >= lo && d <= hi + hill) tiles.add(key(x, y));
    }
  }
  return tiles;
}

export function splashVictims(centre, units, side) {
  return units.filter((u) => u.alive && u.side !== side && dist(u, centre) <= 1);
}

// Initiative: speed decides, heroes win ties, then roster order. The order bar
// in the HUD is exactly this array, so what you see is what acts.
export function initiativeOrder(units) {
  return units
    .filter((u) => u.alive)
    .slice()
    .sort((a, b) =>
      b.speed - a.speed ||
      (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1))
    .map((u) => u.id);
}
