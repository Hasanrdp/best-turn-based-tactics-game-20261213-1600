// Emberline Tactics — game state, turn engine, enemy AI, input and HUD.
// Rules maths lives in rules.js, drawing in render.js, static data in data.js.
import { COLS, ROWS, TERRAIN, CLASSES, CHAPTERS } from './data.js';
import {
  makeRng, key, dist, terrainAt, rangeOf, inRange, reachableTiles, pathTo,
  previewStrike, rollStrike, abilityTargets, splashVictims, initiativeOrder,
} from './rules.js';
import { TILE, drawBoard } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const el = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const centre = (x, y) => ({ x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 });

const state = {
  chapterIndex: 0, chapter: null, grid: [], units: [], round: 1,
  order: [], turnPos: 0, activeId: null, phase: 'title', mode: 'move',
  reach: null, rangeTiles: null, abilityTiles: null, aimCentre: null,
  hover: null, cursor: null, path: null, previewTarget: null,
  effects: [], particles: [], floats: [], shake: 0,
  rng: makeRng(20261213), log: [], kills: 0, heroesLost: 0,
  undo: null, busy: false, over: false, reinforced: false,
};
let nextId = 1;

function makeUnit(side, cls, name, x, y) {
  const def = CLASSES[cls];
  const c = centre(x, y);
  return {
    id: nextId++, side, cls, name, x, y, px: c.x, py: c.y,
    hp: def.hp, maxHp: def.hp, atk: def.atk, def: def.def,
    move: def.move, moveLeft: def.move, speed: def.speed,
    alive: true, acted: false, stunned: false, cooldown: 0,
    buffAtk: 0, cursed: 0, flash: 0,
  };
}

const unitById = (id) => state.units.find((u) => u.id === id);
const activeUnit = () => unitById(state.activeId);
const unitAt = (x, y) => state.units.find((u) => u.alive && u.x === x && u.y === y);
const heroesAlive = () => state.units.filter((u) => u.alive && u.side === 'hero');
const foesAlive = () => state.units.filter((u) => u.alive && u.side === 'foe');

function logLine(html, cls = '') {
  state.log.push({ html, cls });
  const box = el('log');
  const div = document.createElement('div');
  if (cls) div.className = cls;
  div.innerHTML = html;
  box.appendChild(div);
  while (box.children.length > 60) box.removeChild(box.firstChild);
  box.scrollTop = box.scrollHeight;
}

function banner(text, ms = 1100) {
  const node = el('banner');
  node.textContent = text;
  node.style.opacity = '1';
  clearTimeout(banner.timer);
  banner.timer = setTimeout(() => { node.style.opacity = '0'; }, ms);
}

function floatText(unit, text, color, big = false) {
  state.floats.push({ x: unit.px, y: unit.py - 48, text, color, big, life: 1.25 });
}

function burst(x, y, color, count = 16, speed = 130) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 55,
      life: 0.55 + Math.random() * 0.5, color, size: 2 + Math.random() * 3,
    });
  }
}

function startChapter(index, keepSeed = true) {
  const chapter = CHAPTERS[index];
  state.chapterIndex = index;
  state.chapter = chapter;
  state.grid = chapter.map.map((row) => row.split(''));
  state.units = [];
  nextId = 1;
  for (const [cls, name, x, y] of chapter.heroes) state.units.push(makeUnit('hero', cls, name, x, y));
  for (const [cls, name, x, y] of chapter.foes) state.units.push(makeUnit('foe', cls, name, x, y));
  state.round = 1;
  state.kills = 0;
  state.heroesLost = 0;
  state.over = false;
  state.reinforced = false;
  state.effects = []; state.particles = []; state.floats = [];
  state.log = [];
  el('log').innerHTML = '';
  if (!keepSeed) state.rng = makeRng((Date.now() % 100000000) + index * 7919);
  el('chapterTitle').textContent = chapter.title;
  el('objectiveText').textContent = chapter.objective;
  logLine(`<b>${chapter.title}</b> — ${chapter.objective}`, 'sys');
  beginRound(true);
}

function beginRound(first = false) {
  for (const u of state.units) {
    u.acted = false;
    u.buffAtk = 0;
    u.cursed = 0;
    if (u.alive && state.grid[u.y][u.x] === '+') {
      const healed = Math.min(TERRAIN['+'].heal, u.maxHp - u.hp);
      if (healed > 0 && !first) {
        u.hp += healed;
        floatText(u, `+${healed} fort`, '#6fce62');
      }
    }
  }
  if (state.chapter.reinforcements && state.round === 3 && !state.reinforced) {
    state.reinforced = true;
    for (const [cls, name, x, y] of state.chapter.reinforcements) {
      if (!unitAt(x, y)) state.units.push(makeUnit('foe', cls, name, x, y));
    }
    banner('REINFORCEMENTS!', 1400);
    logLine('Horns from the east — <b>Captain Varg</b> arrives with the second wave!', 'foe');
    sfx.turn();
  }
  state.order = initiativeOrder(state.units);
  state.turnPos = 0;
  if (!first) {
    banner(`ROUND ${state.round}`, 950);
    logLine(`— Round ${state.round} —`, 'sys');
  }
  advanceTurn();
}

// Move to the next living unit in the order bar, or roll into a new round.
async function advanceTurn() {
  if (state.over) return;
  clearOverlays();
  while (state.turnPos < state.order.length) {
    const unit = unitById(state.order[state.turnPos]);
    if (unit && unit.alive && !unit.acted) {
      await startActivation(unit);
      return;
    }
    state.turnPos++;
  }
  state.round++;
  beginRound();
}

async function startActivation(unit) {
  state.activeId = unit.id;
  state.mode = 'move';
  state.undo = null;
  unit.moveLeft = unit.move;
  if (unit.cooldown > 0) unit.cooldown--;
  updateHud(unit);
  if (unit.stunned) {
    unit.stunned = false;
    unit.acted = true;
    floatText(unit, 'STUNNED — turn skipped', '#ffe95e', true);
    logLine(`<b>${unit.name}</b> is stunned and loses the turn.`, unit.side);
    sfx.stun();
    await sleep(750);
    state.turnPos++;
    advanceTurn();
    return;
  }
  if (unit.side === 'hero') {
    state.phase = 'hero';
    state.cursor = { x: unit.x, y: unit.y };
    refreshOverlays();
    sfx.select();
    updateHud(unit);
  } else {
    state.phase = 'foe';
    updateHud(unit);
    await sleep(520);
    await runEnemyTurn(unit);
  }
}

function endActivation(unit) {
  unit.acted = true;
  clearOverlays();
  state.turnPos++;
  if (!checkBattleEnd()) advanceTurn();
}

function clearOverlays() {
  state.reach = null;
  state.rangeTiles = null;
  state.abilityTiles = null;
  state.aimCentre = null;
  state.path = null;
  state.previewTarget = null;
}

// Blue move tiles + red weapon-range rim for the acting hero.
function refreshOverlays() {
  const unit = activeUnit();
  if (!unit || unit.side !== 'hero') return;
  state.reach = reachableTiles(unit, state.units, state.grid);
  const [lo, hi] = rangeOf(unit, state.grid);
  state.rangeTiles = new Set();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
      if (d >= lo && d <= hi) state.rangeTiles.add(key(x, y));
    }
  }
  state.abilityTiles = state.mode === 'ability'
    ? abilityTargets(unit, state.units, state.grid)
    : null;
}

function checkBattleEnd() {
  if (state.over) return true;
  const captainDown = state.chapter.goal === 'captain' &&
    !state.units.some((u) => u.alive && u.cls === 'captain');
  if (foesAlive().length === 0 || captainDown) {
    state.over = true;
    state.phase = 'over';
    setTimeout(() => showVictory(captainDown), 650);
    return true;
  }
  if (heroesAlive().length === 0) {
    state.over = true;
    state.phase = 'over';
    setTimeout(showDefeat, 650);
    return true;
  }
  return false;
}

function starRating() {
  const alive = heroesAlive().length;
  if (alive >= 6 && state.round <= 7) return 3;
  if (alive >= 4) return 2;
  return 1;
}

function showVictory(captainDown) {
  sfx.victory();
  const stars = starRating();
  const last = state.chapterIndex >= CHAPTERS.length - 1;
  el('overlayTitle').innerHTML = last ? 'THE FORD IS <span class="flame">FREE</span>' : 'VICTORY';
  const starNode = el('overlayStars');
  starNode.hidden = false;
  starNode.innerHTML = '★'.repeat(stars) + `<span class="off">${'★'.repeat(3 - stars)}</span>`;
  el('overlayBody').innerHTML =
    `${captainDown ? 'Captain Varg falls and the Ashen Company scatters. ' : 'The last foe breaks and runs. '}` +
    `Won in <b>${state.round} rounds</b> with <b>${heroesAlive().length} of 6 heroes</b> standing, ` +
    `<b>${state.kills} foes</b> defeated.`;
  el('overlayHow').style.display = 'none';
  const btn = el('overlayBtn');
  btn.textContent = last ? 'Play again from Chapter I' : `Begin ${CHAPTERS[state.chapterIndex + 1].title.split(' — ')[0]}`;
  btn.onclick = () => {
    el('overlay').hidden = true;
    startChapter(last ? 0 : state.chapterIndex + 1, false);
  };
  el('overlay').hidden = false;
  updateHud(activeUnit());
}

function showDefeat() {
  sfx.defeat();
  el('overlayTitle').textContent = 'THE LINE BREAKS';
  el('overlayStars').hidden = true;
  el('overlayBody').innerHTML =
    `Your heroes fall in round <b>${state.round}</b> after defeating <b>${state.kills} foes</b>. ` +
    'Hold the bridge, keep Sella on high ground, and flank before you strike.';
  el('overlayHow').style.display = 'none';
  const btn = el('overlayBtn');
  btn.textContent = `Retry ${state.chapter.title.split(' — ')[0]}`;
  btn.onclick = () => { el('overlay').hidden = true; startChapter(state.chapterIndex, false); };
  el('overlay').hidden = false;
}

// ---------- HUD ----------
function updateHud(focusUnit) {
  el('roundNum').textContent = state.round;
  el('foeCount').textContent = foesAlive().length;
  const bar = el('orderBar');
  bar.innerHTML = '';
  state.order.forEach((id, i) => {
    const u = unitById(id);
    if (!u || !u.alive) return;
    const chip = document.createElement('span');
    chip.className = `chip ${u.side}` +
      (id === state.activeId ? ' now' : '') + (u.acted ? ' done' : '');
    chip.title = `${u.name} (${CLASSES[u.cls].label}) — speed ${u.speed}`;
    chip.innerHTML =
      `<span class="dot" style="background:${CLASSES[u.cls].color}">${CLASSES[u.cls].glyph}</span>` +
      `${u.side === 'hero' || u.cls === 'captain' ? u.name : CLASSES[u.cls].label}` +
      `<span class="hp">${u.hp} hp</span>` + (u.stunned ? ' ✦' : '');
    bar.appendChild(chip);
    void i;
  });
  const unit = focusUnit || activeUnit();
  if (unit) showUnitCard(unit, unit.id === state.activeId);
  updateButtons();
}

function showUnitCard(unit, isActive) {
  const def = CLASSES[unit.cls];
  el('unitCardTitle').textContent = isActive
    ? (unit.side === 'hero' ? 'NOW ACTING — YOUR MOVE' : 'NOW ACTING — ENEMY')
    : 'INSPECTING';
  el('unitName').textContent = unit.name;
  el('unitClass').textContent = def.label;
  const side = el('unitSide');
  side.textContent = unit.side === 'hero' ? '◆ HERO' : '◆ ASHEN COMPANY';
  side.style.color = unit.side === 'hero' ? '#ffd75e' : '#ff8a7a';
  el('unitHpFill').style.width = `${Math.max(0, (unit.hp / unit.maxHp) * 100)}%`;
  el('unitHpFill').style.background = unit.hp / unit.maxHp > 0.35 ? '#6fce62' : '#ff5a4e';
  el('stHp').textContent = `${unit.hp}/${unit.maxHp}`;
  el('stAtk').textContent = unit.atk + (unit.buffAtk || 0);
  el('stDef').textContent = unit.def - (unit.cursed || 0);
  el('stMove').textContent = unit.id === state.activeId ? unit.moveLeft : unit.move;
  const r = rangeOf(unit, state.grid);
  el('stRange').textContent = r[0] === r[1] ? r[0] : `${r[0]}–${r[1]}`;
  el('unitBlurb').textContent = `${def.weapon}. ${def.blurb}`;
  const ground = terrainAt(state.grid, unit.x, unit.y);
  el('terrainLine').textContent = `Standing on ${ground.name}: ${ground.note}` +
    (unit.cooldown > 0 ? ` Ability ready in ${unit.cooldown} turn(s).` : '');
}

function updateButtons() {
  const unit = activeUnit();
  const heroTurn = state.phase === 'hero' && unit && unit.side === 'hero' && !state.busy && !state.over;
  const ability = unit ? CLASSES[unit.cls].ability : null;
  const btn = el('btnAbility');
  btn.textContent = ability
    ? `${ability.name}${unit.cooldown > 0 ? ` (${unit.cooldown})` : ''}`
    : 'Ability';
  btn.title = ability ? ability.desc : '';
  btn.disabled = !heroTurn || unit.cooldown > 0;
  btn.style.outline = state.mode === 'ability' ? '2px solid #c99aff' : '';
  el('btnUndo').disabled = !heroTurn || !state.undo;
  el('btnWait').disabled = !heroTurn;
  const hint = el('actionHint');
  if (state.over) hint.textContent = 'The battle is decided.';
  else if (!unit) hint.textContent = '';
  else if (unit.side === 'foe') hint.textContent = `${unit.name} is moving… watch the order bar for who acts next.`;
  else if (state.mode === 'ability') {
    hint.textContent = `${ability.name}: ${ability.desc} Click a violet tile to unleash it, Esc to cancel.`;
  } else {
    hint.textContent =
      `${unit.name} to act: click a blue tile to move (${unit.moveLeft} left), ` +
      `click a foe in red range to attack with the ${CLASSES[unit.cls].weapon}, ` +
      `or press 1 for ${ability.name}. Attacking or an ability ends the turn.`;
  }
}

function showPreview(html) {
  el('previewBody').innerHTML = html;
}

function defaultPreview() {
  showPreview('Hover a foe in red range to see exact damage, hit chance and the counterattack before you commit.');
}

// ---------- Combat ----------
async function animateMove(unit, path) {
  for (const step of path.slice(1)) {
    const from = { x: unit.px, y: unit.py };
    const to = centre(step.x, step.y);
    const started = performance.now();
    sfx.step();
    await new Promise((resolve) => {
      const tick = (now) => {
        const t = Math.min(1, (now - started) / 110);
        unit.px = from.x + (to.x - from.x) * t;
        unit.py = from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 5;
        if (t < 1) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    unit.x = step.x; unit.y = step.y;
    unit.px = to.x; unit.py = to.y;
  }
}

function projectileFx(attacker, defender) {
  const ranged = CLASSES[attacker.cls].range[1] >= 2 && dist(attacker, defender) > 1;
  if (!ranged) {
    state.effects.push({
      kind: 'slash', x: defender.px, y: defender.py - 6,
      angle: attacker.side === 'hero' ? -0.4 : Math.PI + 0.4, t: 0, speed: 3.4,
    });
    sfx.sword();
    return 190;
  }
  const kind = attacker.cls === 'archer' ? 'arrow'
    : attacker.cls === 'mage' ? 'fire' : 'bolt';
  state.effects.push({
    kind, x: attacker.px, y: attacker.py - 22,
    tx: defender.px, ty: defender.py - 14, t: 0, speed: 2.6, arc: 46,
  });
  if (kind === 'arrow') sfx.bow();
  else if (kind === 'fire') sfx.fire();
  else sfx.bow();
  return 400;
}

function applyDamage(target, amount, sourceName) {
  target.hp -= amount;
  target.flash = 1;
  state.shake = Math.max(state.shake, amount >= 12 ? 7 : 3.5);
  burst(target.px, target.py - 12, target.side === 'hero' ? '#ffb0a4' : '#ffd75e', 13);
  if (target.hp <= 0 && target.alive) {
    target.hp = 0;
    target.alive = false;
    burst(target.px, target.py - 10, CLASSES[target.cls].color, 30, 190);
    state.effects.push({ kind: 'ring', x: target.px, y: target.py - 8, color: '#ffd75e', t: 0, speed: 1.8, radius: 52 });
    floatText(target, 'DEFEATED', '#ffd75e', true);
    logLine(`<b>${target.name}</b> is defeated${sourceName ? ` by ${sourceName}` : ''}!`,
      target.side === 'foe' ? 'good' : 'foe');
    if (target.side === 'foe') state.kills++;
    else state.heroesLost++;
    sfx.death();
  }
}

// One strike, with the counterattack the preview promised. Returns the roll.
async function resolveStrike(attacker, defender, opts = {}) {
  const wait = projectileFx(attacker, defender);
  await sleep(wait);
  const result = rollStrike(state.rng, attacker, defender, state.units, state.grid, opts);
  if (result.outcome === 'miss') {
    floatText(defender, 'MISS', '#c9bda3', true);
    const why = result.reasons.length ? ` (${result.reasons.join('; ')})` : '';
    logLine(`<b>${attacker.name}</b> attacks ${defender.name} — <b>misses</b> ` +
      `(needed ≤${result.hit}, rolled ${result.roll})${why}.`, attacker.side);
    sfx.miss();
  } else {
    applyDamage(defender, result.dealt, attacker.name);
    floatText(defender, result.outcome === 'crit' ? `CRIT −${result.dealt}` : `−${result.dealt}`,
      result.outcome === 'crit' ? '#ffe95e' : '#ffffff', result.outcome === 'crit');
    logLine(`<b>${attacker.name}</b> hits ${defender.name} for <b>${result.dealt}</b>` +
      `${result.outcome === 'crit' ? ' (critical!)' : ''}${result.flank ? ' — flanked' : ''}.`,
      attacker.side);
    sfx.hurt();
  }
  updateHud(attacker);
  await sleep(330);
  if (result.outcome !== 'miss' && defender.alive && result.counter &&
      inRange(defender, attacker, state.grid)) {
    const back = rollStrike(state.rng, defender, attacker, state.units, state.grid,
      { noCounter: true, dmgMod: -2 });
    const wait2 = projectileFx(defender, attacker);
    await sleep(wait2);
    if (back.outcome === 'miss') {
      floatText(attacker, 'COUNTER MISSED', '#c9bda3');
      logLine(`${defender.name} counters — and misses.`, defender.side);
      sfx.miss();
    } else {
      applyDamage(attacker, back.dealt, defender.name);
      floatText(attacker, `counter −${back.dealt}`, '#ffb0a4');
      logLine(`<b>${defender.name}</b> counters ${attacker.name} for <b>${back.dealt}</b>.`, defender.side);
      sfx.hurt();
    }
    updateHud(attacker);
    await sleep(330);
  }
  return result;
}

// ---------- Abilities ----------
async function useAbility(unit, centreTile, targetUnit) {
  const ability = CLASSES[unit.cls].ability;
  unit.cooldown = ability.cd + 1; // ticks down at each of its activations
  state.mode = 'move';
  clearOverlays();
  if (ability.kind === 'dash') {
    unit.moveLeft += 4;
    floatText(unit, '+4 MOVE', '#7db8ff', true);
    logLine(`<b>${unit.name}</b> dashes — +4 movement this turn.`, unit.side);
    sfx.turn();
    refreshOverlays();
    updateHud(unit);
    return false; // dash does not end the turn
  }
  if (ability.kind === 'rally') {
    for (const foe of foesAlive()) {
      foe.buffAtk = 3;
      burst(foe.px, foe.py - 18, '#ff8a7a', 8, 80);
    }
    banner('VARG RALLIES THE COMPANY!', 1050);
    logLine('<b>Captain Varg</b> rallies: every foe gains +3 ATK this round.', 'foe');
    sfx.turn();
    await sleep(650);
    return true;
  }
  if (ability.kind === 'heal' && targetUnit) {
    const healed = Math.min(13, targetUnit.maxHp - targetUnit.hp);
    targetUnit.hp += healed;
    burst(targetUnit.px, targetUnit.py - 20, '#6fce62', 22, 95);
    state.effects.push({ kind: 'ring', x: targetUnit.px, y: targetUnit.py - 8, color: '#6fce62', t: 0, speed: 1.6, radius: 44 });
    floatText(targetUnit, `+${healed} HP`, '#6fce62', true);
    logLine(`<b>${unit.name}</b> mends ${targetUnit.name} for <b>${healed} HP</b>.`, 'good');
    sfx.heal();
    updateHud(unit);
    await sleep(600);
    return true;
  }
  if (ability.kind === 'curse' && targetUnit) {
    targetUnit.cursed = 3;
    burst(targetUnit.px, targetUnit.py - 18, '#c99aff', 20, 90);
    floatText(targetUnit, 'WITHERED −3 DEF', '#c99aff', true);
    logLine(`<b>${unit.name}</b> withers ${targetUnit.name}: −3 DEF until the round ends.`, unit.side);
    sfx.fire();
    updateHud(unit);
    await sleep(600);
    return true;
  }
  if (ability.kind === 'stun' && targetUnit) {
    const result = await resolveStrike(unit, targetUnit, { dmgMod: -3, noCounter: true });
    if (result.outcome !== 'miss' && targetUnit.alive) {
      targetUnit.stunned = true;
      floatText(targetUnit, 'STUNNED ✦', '#ffe95e', true);
      logLine(`<b>${targetUnit.name}</b> is stunned and will skip its next turn.`, unit.side);
      sfx.stun();
      await sleep(450);
    }
    return true;
  }
  if (ability.kind === 'sweep') {
    const victims = state.units.filter((u) =>
      u.alive && u.side !== unit.side && dist(u, unit) === 1);
    state.effects.push({ kind: 'ring', x: unit.px, y: unit.py - 8, color: '#e8ecf2', t: 0, speed: 2.2, radius: 74 });
    sfx.sword();
    await sleep(260);
    for (const victim of victims) {
      applyDamage(victim, 7, unit.name);
      floatText(victim, '−7 sweep', '#ffffff');
    }
    logLine(`<b>${unit.name}</b> sweeps the spear — ${victims.length} foe(s) take 7.`, unit.side);
    updateHud(unit);
    await sleep(550);
    return true;
  }
  if ((ability.kind === 'blast' || ability.kind === 'volley') && centreTile) {
    const victims = splashVictims(centreTile, state.units, unit.side);
    const c = centre(centreTile.x, centreTile.y);
    const damage = ability.kind === 'blast' ? 9 : 6;
    if (ability.kind === 'blast') {
      state.effects.push({ kind: 'fire', x: unit.px, y: unit.py - 26, tx: c.x, ty: c.y, t: 0, speed: 2.2, arc: 70 });
      sfx.fire();
      await sleep(460);
      burst(c.x, c.y, '#ff9a3c', 46, 240);
      burst(c.x, c.y, '#e0643c', 30, 160);
      state.shake = 9;
    } else {
      for (let i = 0; i < 7; i++) {
        state.effects.push({
          kind: 'arrow', x: unit.px, y: unit.py - 30,
          tx: c.x + (Math.random() - 0.5) * 90, ty: c.y + (Math.random() - 0.5) * 70,
          t: -i * 0.09, speed: 2.4, arc: 90,
        });
      }
      sfx.bow();
      await sleep(520);
      burst(c.x, c.y, '#e8dcc0', 18, 120);
    }
    state.effects.push({ kind: 'ring', x: c.x, y: c.y, color: '#ffb35e', t: 0, speed: 1.7, radius: 96 });
    for (const victim of victims) {
      applyDamage(victim, damage, unit.name);
      floatText(victim, `−${damage}`, '#ffb35e', true);
    }
    logLine(`<b>${unit.name}</b> unleashes ${ability.name} — ` +
      (victims.length ? `${victims.map((v) => v.name).join(', ')} take ${damage}.` : 'it hits empty ground.'),
      unit.side);
    updateHud(unit);
    await sleep(600);
    return true;
  }
  return true;
}

// ---------- Enemy AI ----------
// Scores every (tile, target) pair with the same preview maths the player sees,
// then walks the best one. Special abilities fire when they are clearly right.
async function runEnemyTurn(unit) {
  state.busy = true;
  updateButtons();
  const ability = CLASSES[unit.cls].ability;
  const heroes = heroesAlive();
  const finish = async (endsTurn = true) => {
    state.busy = false;
    if (endsTurn) endActivation(unit);
    else { state.busy = true; await runEnemyTurn(unit); }
  };
  if (!heroes.length) { state.busy = false; endActivation(unit); return; }

  if (unit.cooldown === 0 && ability.kind === 'rally' && foesAlive().length >= 3) {
    await useAbility(unit);
    await finish();
    return;
  }
  if (unit.cooldown === 0 && ability.kind === 'curse') {
    const target = heroes
      .filter((h) => inRange(unit, h, state.grid, ability.range) && !h.cursed)
      .sort((a, b) => b.def - a.def)[0];
    if (target) { await useAbility(unit, null, target); await finish(); return; }
  }
  if (unit.cooldown === 0 && ability.kind === 'sweep') {
    const adjacent = heroes.filter((h) => dist(h, unit) === 1);
    if (adjacent.length >= 2) { await useAbility(unit); await finish(); return; }
  }

  const reach = reachableTiles(unit, state.units, state.grid);
  let best = null;
  for (const tile of reach.values()) {
    const ghost = { ...unit, x: tile.x, y: tile.y };
    for (const hero of heroes) {
      if (!inRange(ghost, hero, state.grid)) continue;
      const p = previewStrike(ghost, hero, state.units, state.grid);
      let score = (p.hit / 100) * p.dmg * 10;
      if (p.dmg >= hero.hp) score += 90;               // finish a hero
      if (hero.cls === 'cleric' || hero.cls === 'mage') score += 14; // hunt soft targets
      if (p.flank) score += 12;
      if (p.counter) score -= (p.counterDmg) * 4;
      score += terrainAt(state.grid, tile.x, tile.y).def * 3;
      score -= tile.cost * 0.6;
      if (!best || score > best.score) best = { score, tile, hero };
    }
  }
  if (best) {
    if (best.tile.cost > 0) {
      await animateMove(unit, pathTo(reach, best.tile.x, best.tile.y));
      unit.moveLeft -= best.tile.cost;
      updateHud(unit);
      await sleep(140);
    }
    if (unit.cooldown === 0 && ability.kind === 'stun' && dist(unit, best.hero) === 1 &&
        best.hero.hp > 14 && Math.random() < 0.75) {
      await useAbility(unit, null, best.hero);
    } else {
      await resolveStrike(unit, best.hero);
    }
    await finish();
    return;
  }
  // No attack in reach: close on the nearest hero, preferring cover, and
  // spend a dash if that is what it takes to threaten next round.
  if (unit.cooldown === 0 && ability.kind === 'dash') {
    const nearest = Math.min(...heroes.map((h) => dist(unit, h)));
    if (nearest > unit.move + 1) {
      unit.cooldown = ability.cd + 1;
      unit.moveLeft += 4;
      floatText(unit, 'POUNCE +4 MOVE', '#c9cbe0');
      logLine(`<b>${unit.name}</b> bounds forward.`, 'foe');
      await sleep(350);
    }
  }
  const reach2 = reachableTiles(unit, state.units, state.grid);
  let bestTile = null;
  for (const tile of reach2.values()) {
    const nearest = Math.min(...heroes.map((h) => Math.abs(h.x - tile.x) + Math.abs(h.y - tile.y)));
    const cover = terrainAt(state.grid, tile.x, tile.y);
    const score = -nearest * 10 + cover.def * 4 + cover.evade * 0.25 - tile.cost * 0.4;
    if (!bestTile || score > bestTile.score) bestTile = { score, tile };
  }
  if (bestTile && bestTile.tile.cost > 0) {
    await animateMove(unit, pathTo(reach2, bestTile.tile.x, bestTile.tile.y));
    unit.moveLeft -= bestTile.tile.cost;
    logLine(`<b>${unit.name}</b> advances.`, 'foe');
    updateHud(unit);
    await sleep(160);
  }
  // A foe that advanced into range still strikes.
  const target = heroesAlive()
    .filter((h) => inRange(unit, h, state.grid))
    .sort((a, b) => a.hp - b.hp)[0];
  if (target) await resolveStrike(unit, target);
  await finish();
}

// ---------- Player actions ----------
async function playerMove(unit, tile) {
  const reach = state.reach;
  const node = reach.get(key(tile.x, tile.y));
  if (!node || node.cost === 0) return;
  if (!state.undo) {
    state.undo = { x: unit.x, y: unit.y, moveLeft: unit.moveLeft };
  }
  state.busy = true;
  updateButtons();
  const path = pathTo(reach, tile.x, tile.y);
  await animateMove(unit, path);
  unit.moveLeft -= node.cost;
  state.path = null;
  refreshOverlays();
  state.busy = false;
  updateHud(unit);
  logLine(`<b>${unit.name}</b> moves to ${terrainAt(state.grid, unit.x, unit.y).name.toLowerCase()} ` +
    `(${unit.moveLeft} move left).`, 'hero');
}

async function playerAttack(unit, target) {
  state.busy = true;
  clearOverlays();
  updateButtons();
  await resolveStrike(unit, target);
  state.busy = false;
  defaultPreview();
  endActivation(unit);
}

async function playerAbility(unit, tile, target) {
  state.busy = true;
  updateButtons();
  const ends = await useAbility(unit, tile, target);
  state.busy = false;
  defaultPreview();
  if (ends) endActivation(unit);
  else updateHud(unit);
}

function previewFor(unit, target) {
  const p = previewStrike(unit, target, state.units, state.grid);
  state.previewTarget = target;
  showPreview(
    `<b>${unit.name}</b> → <b>${target.name}</b> (${target.hp} HP): ` +
    `<span class="big">${p.dmg} dmg</span> at <b>${p.hit}%</b> hit, ${p.crit}% crit` +
    (p.dmg >= target.hp ? ' — <b>lethal!</b>' : '') +
    `<br><span class="miss">${100 - p.hit}% miss</span>` +
    (p.counter
      ? ` · counterattack <b>${p.counterDmg} dmg</b> if ${target.name} survives`
      : ' · no counterattack (out of their range)') +
    (p.reasons.length ? `<br><span class="why">${p.reasons.join(' · ')}</span>` : ''),
  );
}

function abilityPreview(unit, tile) {
  const ability = CLASSES[unit.cls].ability;
  if (ability.kind === 'blast' || ability.kind === 'volley') {
    state.aimCentre = tile;
    const victims = splashVictims(tile, state.units, unit.side);
    const damage = ability.kind === 'blast' ? 9 : 6;
    showPreview(
      `<b>${ability.name}</b> on this tile: <span class="big">${damage} dmg</span> to ` +
      (victims.length
        ? victims.map((v) => `<b>${v.name}</b> (${v.hp} HP${damage >= v.hp ? ', lethal' : ''})`).join(', ')
        : 'nobody — aim at a packed formation') +
      '. Cannot miss, no counterattack.',
    );
  } else if (ability.kind === 'heal') {
    const target = unitAt(tile.x, tile.y);
    if (target && target.side === 'hero') {
      state.previewTarget = target;
      showPreview(`<b>Mend</b> ${target.name}: <span class="big">+${Math.min(13, target.maxHp - target.hp)} HP</span> ` +
        `(${target.hp}/${target.maxHp}). Click to heal.`);
    }
  } else if (ability.kind === 'stun') {
    const target = unitAt(tile.x, tile.y);
    if (target && target.side === 'foe') {
      const p = previewStrike(unit, target, state.units, state.grid, { dmgMod: -3, noCounter: true });
      state.previewTarget = target;
      showPreview(`<b>Shield Bash</b> ${target.name}: <span class="big">${p.dmg} dmg</span> at <b>${p.hit}%</b> ` +
        'and <b>stun</b> — they skip their next turn. No counterattack.');
    }
  }
}

async function handleTileClick(x, y) {
  if (state.phase !== 'hero' || state.busy || state.over) return;
  const unit = activeUnit();
  if (!unit || unit.side !== 'hero') return;
  const clicked = unitAt(x, y);
  if (state.mode === 'ability') {
    const ability = CLASSES[unit.cls].ability;
    if (ability.kind === 'dash' || ability.kind === 'rally' || ability.kind === 'sweep') {
      await playerAbility(unit, { x, y }, clicked);
      return;
    }
    if (!state.abilityTiles || !state.abilityTiles.has(key(x, y))) return;
    if (ability.kind === 'heal') {
      if (clicked && clicked.side === 'hero') await playerAbility(unit, { x, y }, clicked);
      return;
    }
    if (ability.kind === 'stun') {
      if (clicked && clicked.side === 'foe') await playerAbility(unit, { x, y }, clicked);
      return;
    }
    await playerAbility(unit, { x, y }, clicked);
    return;
  }
  if (clicked && clicked.side === 'foe') {
    if (inRange(unit, clicked, state.grid)) {
      await playerAttack(unit, clicked);
    } else {
      const r = rangeOf(unit, state.grid);
      showPreview(`<b>${clicked.name}</b> is ${dist(unit, clicked)} tiles away — ` +
        `${unit.name}'s range is ${r[0]}–${r[1]}. Move closer (blue tiles) or pick another target.`);
      sfx.miss();
    }
    return;
  }
  if (state.reach && state.reach.has(key(x, y))) {
    await playerMove(unit, { x, y });
  }
}

function tileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((event.clientX - rect.left) / rect.width) * COLS);
  const y = Math.floor(((event.clientY - rect.top) / rect.height) * ROWS);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

function handleHover(tile) {
  state.hover = tile;
  state.aimCentre = null;
  state.previewTarget = null;
  state.path = null;
  if (!tile) { updateHud(activeUnit()); return; }
  const hovered = unitAt(tile.x, tile.y);
  const unit = activeUnit();
  if (hovered) showUnitCard(hovered, hovered.id === state.activeId);
  else if (unit) showUnitCard(unit, true);
  if (state.phase !== 'hero' || !unit || unit.side !== 'hero' || state.busy) return;
  if (state.mode === 'ability') {
    if (state.abilityTiles && state.abilityTiles.has(key(tile.x, tile.y))) {
      abilityPreview(unit, tile);
    }
    return;
  }
  if (hovered && hovered.side === 'foe' && inRange(unit, hovered, state.grid)) {
    previewFor(unit, hovered);
    return;
  }
  if (state.reach && state.reach.has(key(tile.x, tile.y))) {
    state.path = pathTo(state.reach, tile.x, tile.y);
    const ground = terrainAt(state.grid, tile.x, tile.y);
    const node = state.reach.get(key(tile.x, tile.y));
    if (node.cost > 0) {
      showPreview(`Move ${unit.name} to <b>${ground.name}</b> — costs ${node.cost} of ` +
        `${unit.moveLeft} move. ${ground.note}`);
    }
  }
}

canvas.addEventListener('mousemove', (event) => handleHover(tileFromEvent(event)));
canvas.addEventListener('mouseleave', () => handleHover(null));
canvas.addEventListener('click', (event) => {
  const tile = tileFromEvent(event);
  if (tile) { state.cursor = tile; handleTileClick(tile.x, tile.y); }
});

function toggleAbility() {
  const unit = activeUnit();
  if (state.phase !== 'hero' || state.busy || !unit || unit.side !== 'hero') return;
  if (unit.cooldown > 0) return;
  const ability = CLASSES[unit.cls].ability;
  if (ability.kind === 'dash' || ability.kind === 'sweep') {
    playerAbility(unit, { x: unit.x, y: unit.y }, null);
    return;
  }
  state.mode = state.mode === 'ability' ? 'move' : 'ability';
  refreshOverlays();
  if (state.mode === 'move') defaultPreview();
  else showPreview(`<b>${ability.name}</b>: ${ability.desc}`);
  sfx.select();
  updateHud(unit);
}

el('btnAbility').addEventListener('click', toggleAbility);
el('btnWait').addEventListener('click', () => {
  const unit = activeUnit();
  if (state.phase !== 'hero' || state.busy || !unit) return;
  logLine(`<b>${unit.name}</b> waits.`, 'hero');
  endActivation(unit);
});
el('btnUndo').addEventListener('click', () => {
  const unit = activeUnit();
  if (!state.undo || state.busy || !unit) return;
  unit.x = state.undo.x; unit.y = state.undo.y;
  unit.moveLeft = state.undo.moveLeft;
  const c = centre(unit.x, unit.y);
  unit.px = c.x; unit.py = c.y;
  state.undo = null;
  refreshOverlays();
  updateHud(unit);
  logLine(`<b>${unit.name}</b> steps back — move undone.`, 'sys');
});
el('btnRestart').addEventListener('click', () => {
  el('overlay').hidden = true;
  startChapter(state.chapterIndex, false);
});
el('btnSound').addEventListener('click', () => {
  setMuted(!isMuted());
  el('btnSound').textContent = isMuted() ? 'Sound off' : 'Sound on';
});

document.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'm') { el('btnSound').click(); return; }
  if (k === 'r') { el('btnRestart').click(); return; }
  if (state.phase !== 'hero' || state.busy || state.over) return;
  const unit = activeUnit();
  if (!unit) return;
  const cursor = state.cursor || { x: unit.x, y: unit.y };
  const moves = {
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  };
  if (moves[k]) {
    event.preventDefault();
    cursor.x = Math.max(0, Math.min(COLS - 1, cursor.x + moves[k][0]));
    cursor.y = Math.max(0, Math.min(ROWS - 1, cursor.y + moves[k][1]));
    state.cursor = cursor;
    handleHover({ ...cursor });
  } else if (k === 'enter') {
    handleTileClick(cursor.x, cursor.y);
  } else if (k === ' ' || k === 'spacebar') {
    event.preventDefault();
    el('btnWait').click();
  } else if (k === '1') {
    toggleAbility();
  } else if (k === 'u') {
    el('btnUndo').click();
  } else if (k === 'escape') {
    if (state.mode === 'ability') toggleAbility();
    else el('btnUndo').click();
  } else if (k === 'tab') {
    event.preventDefault();
    // Jump the cursor to the next hero still to act this round.
    const upcoming = state.order.slice(state.turnPos + 1)
      .map(unitById).find((u) => u && u.alive && u.side === 'hero' && !u.acted);
    if (upcoming) {
      state.cursor = { x: upcoming.x, y: upcoming.y };
      handleHover({ ...state.cursor });
      showPreview(`Next hero after ${unit.name}: <b>${upcoming.name}</b> (${CLASSES[upcoming.cls].label}). ` +
        'Finish this turn to reach them — the order bar is the law.');
    }
  }
});

// ---------- Screenshot staging (?shot=…) ----------
// Deterministic mid-battle tableaux rendered by the real engine, so the
// dossier screenshots show exactly what a player sees.
function place(unit, x, y, hp) {
  unit.x = x; unit.y = y;
  const c = centre(x, y);
  unit.px = c.x; unit.py = c.y;
  if (hp !== undefined) unit.hp = hp;
}
const byClass = (side, cls, nth = 0) =>
  state.units.filter((u) => u.side === side && u.cls === cls)[nth];

function stageShot(name) {
  el('overlay').hidden = true;
  if (name === 'cover') {
    startChapter(0);
    state.round = 2;
    place(byClass('hero', 'knight'), 7, 4, 28);
    place(byClass('hero', 'spear'), 6, 3, 24);
    place(byClass('hero', 'archer'), 6, 5, 22);
    place(byClass('hero', 'mage'), 5, 3, 20);
    place(byClass('hero', 'cleric'), 5, 4, 21);
    place(byClass('hero', 'scout'), 8, 5, 19);
    place(byClass('foe', 'brute'), 8, 4, 26);
    place(byClass('foe', 'raider', 0), 9, 3, 25);
    place(byClass('foe', 'raider', 1), 9, 5, 17);
    place(byClass('foe', 'wolf', 0), 10, 6, 20);
    place(byClass('foe', 'hexer', 0), 10, 2, 21);
    logLine('<b>Bram</b> holds the bridge — Shield Bash stuns the Crag Brute’s advance.', 'hero');
    logLine('<b>Tavi</b> slips behind the brute: flank ready, +20% hit and +6 damage.', 'hero');
    logLine('<b>Sella</b> draws on the flanked brute — preview shows 9 damage at 98%.', 'sys');
    state.order = initiativeOrder(state.units);
    const archer = byClass('hero', 'archer');
    state.turnPos = state.order.indexOf(archer.id);
    state.units.forEach((u) => { u.acted = state.order.indexOf(u.id) < state.turnPos; });
    state.activeId = archer.id;
    state.phase = 'hero';
    archer.moveLeft = archer.move;
    refreshOverlays();
    state.hover = { x: 8, y: 4 };
    state.cursor = { x: 8, y: 4 };
    previewFor(archer, byClass('foe', 'brute'));
    updateHud(archer);
  } else if (name === 'fireball') {
    startChapter(1);
    state.round = 3;
    place(byClass('hero', 'knight'), 7, 4, 30);
    place(byClass('hero', 'spear'), 6, 3, 26);
    place(byClass('hero', 'archer'), 4, 6, 22);
    place(byClass('hero', 'mage'), 6, 5, 18);
    place(byClass('hero', 'cleric'), 5, 5, 24);
    place(byClass('hero', 'scout'), 5, 6, 20);
    place(byClass('foe', 'raider', 0), 8, 4, 19);
    place(byClass('foe', 'raider', 1), 8, 5, 25);
    place(byClass('foe', 'brute'), 8, 3, 31);
    place(byClass('foe', 'captain'), 9, 4, 40);
    place(byClass('foe', 'hexer'), 10, 3, 21);
    place(byClass('foe', 'wolf', 0), 9, 7, 20);
    logLine('<b>Captain Varg</b> rallies — every foe gains +3 ATK this round.', 'foe');
    logLine('The Company packs tight around its captain. <b>Ines</b> smiles.', 'hero');
    logLine('<b>Fireball</b> aimed: 9 damage to four foes at once, no counterattack.', 'sys');
    state.order = initiativeOrder(state.units);
    const mage = byClass('hero', 'mage');
    state.turnPos = state.order.indexOf(mage.id);
    state.units.forEach((u) => { u.acted = state.order.indexOf(u.id) < state.turnPos; });
    state.activeId = mage.id;
    state.phase = 'hero';
    state.mode = 'ability';
    mage.moveLeft = mage.move;
    refreshOverlays();
    state.hover = { x: 8, y: 4 };
    state.cursor = { x: 8, y: 4 };
    abilityPreview(mage, { x: 8, y: 4 });
    updateHud(mage);
  } else if (name === 'wayfort') {
    startChapter(2);
    state.round = 3;
    state.reinforced = true;
    for (const [cls, nm, x, y] of state.chapter.reinforcements) {
      if (!unitAt(x, y)) state.units.push(makeUnit('foe', cls, nm, x, y));
    }
    place(byClass('hero', 'knight'), 6, 4, 27);
    place(byClass('hero', 'spear'), 5, 3, 22);
    place(byClass('hero', 'archer'), 6, 2, 20);
    place(byClass('hero', 'mage'), 6, 6, 16);
    place(byClass('hero', 'cleric'), 5, 5, 24);
    place(byClass('hero', 'scout'), 7, 5, 18);
    place(byClass('foe', 'brute', 0), 7, 4, 29);
    place(byClass('foe', 'raider', 0), 8, 3, 25);
    place(byClass('foe', 'raider', 1), 8, 5, 14);
    place(byClass('foe', 'captain'), 9, 4, 46);
    logLine('Horns from the east — <b>Captain Varg</b> arrives with the second wave!', 'foe');
    logLine('<b>Mira</b> mends Bram for 13 HP; the wayfort adds +3 DEF and heals 4 a round.', 'good');
    logLine('<b>Bram</b> braces in the fort gate as the brute closes in.', 'hero');
    state.order = initiativeOrder(state.units);
    const knight = byClass('hero', 'knight');
    state.turnPos = state.order.indexOf(knight.id);
    state.units.forEach((u) => { u.acted = state.order.indexOf(u.id) < state.turnPos; });
    state.activeId = knight.id;
    state.phase = 'hero';
    knight.moveLeft = knight.move;
    refreshOverlays();
    state.hover = { x: 7, y: 4 };
    state.cursor = { x: 7, y: 4 };
    previewFor(knight, byClass('foe', 'brute', 0));
    updateHud(knight);
  } else if (name === 'victory') {
    startChapter(0);
    state.round = 6;
    state.kills = 8;
    place(byClass('hero', 'knight'), 9, 4, 24);
    place(byClass('hero', 'spear'), 9, 3, 19);
    place(byClass('hero', 'archer'), 8, 5, 22);
    place(byClass('hero', 'mage'), 8, 3, 14);
    place(byClass('hero', 'cleric'), 9, 5, 21);
    place(byClass('hero', 'scout'), 10, 4, 17);
    for (const foe of foesAlive()) { foe.alive = false; foe.hp = 0; }
    logLine('<b>Sella</b> hits Hexer for <b>11</b> — flanked.', 'hero');
    logLine('<b>Hexer</b> is defeated by Sella!', 'good');
    state.order = initiativeOrder(state.units);
    state.activeId = byClass('hero', 'archer').id;
    state.phase = 'over';
    state.over = true;
    updateHud(byClass('hero', 'archer'));
    showVictory(false);
  }
}

// ---------- Boot + render loop ----------
let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  for (const fx of state.effects) fx.t += dt * (fx.speed || 2);
  state.effects = state.effects.filter((fx) => fx.t < 1.05);
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const f of state.floats) { f.y -= 34 * dt; f.life -= dt; }
  state.floats = state.floats.filter((f) => f.life > 0);
  for (const u of state.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 2.4);
  state.shake = Math.max(0, state.shake - dt * 26);
  drawBoard(ctx, state, now);
  requestAnimationFrame(frame);
}

const seedParam = Number(params.get('seed'));
if (seedParam) state.rng = makeRng(seedParam);
const shot = params.get('shot');
if (shot) {
  stageShot(shot);
} else {
  startChapter(0);
  state.phase = 'title';
  el('overlayBody').innerHTML =
    'Six heroes hold the Emberline against the Ashen Company across <b>three chapters</b> — ' +
    'a river ford, the cinderpines, and a wayfort at dusk. Every turn is previewed, ' +
    'every tile of terrain matters, and the order bar never lies.';
  const btn = el('overlayBtn');
  btn.textContent = 'Begin Chapter I — The Ashen Ford';
  btn.onclick = () => {
    el('overlay').hidden = true;
    state.phase = state.activeId && activeUnit().side === 'hero' ? 'hero' : state.phase;
    if (state.phase === 'title') { state.phase = 'hero'; refreshOverlays(); updateHud(activeUnit()); }
    banner('CHAPTER I — THE ASHEN FORD', 1300);
    sfx.turn();
  };
}
requestAnimationFrame(frame);

// Hooks for the headless play-test (not used by the game itself).
window.__ember = { state, startChapter, handleTileClick, activeUnit, unitAt, CHAPTERS };

