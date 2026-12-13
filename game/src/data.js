// Emberline Tactics — static data: terrain, unit classes, and the three chapters.
// Everything the rules and the renderer need to agree on lives here, nowhere else.

export const COLS = 12;
export const ROWS = 9;

// Terrain codes used in the chapter maps below.
// cost: movement points to enter. def: damage soaked. evade: hit-chance penalty
// for anyone shooting at a unit standing here. heal: HP restored at round start.
export const TERRAIN = {
  '.': { name: 'Embergrass', cost: 1, def: 0, evade: 0, heal: 0, note: 'Open ground. No bonus.' },
  '=': { name: 'Old road', cost: 1, def: 0, evade: 0, heal: 0, note: 'Fast, exposed ground.' },
  'F': { name: 'Cinderpine', cost: 2, def: 2, evade: 18, heal: 0, note: '+2 DEF, attackers −18% hit.' },
  'H': { name: 'Ashen hill', cost: 2, def: 1, evade: 8, heal: 0, note: '+1 DEF, +2 ATK, +1 range for bows and spells.' },
  '~': { name: 'Meltwater', cost: 99, def: 0, evade: 0, heal: 0, note: 'Impassable. Cross at a bridge.' },
  'B': { name: 'Stone bridge', cost: 1, def: 0, evade: 0, heal: 0, note: 'The only way over the river.' },
  '+': { name: 'Wayfort', cost: 2, def: 3, evade: 10, heal: 4, note: '+3 DEF and +4 HP each round.' },
  '#': { name: 'Basalt crag', cost: 99, def: 0, evade: 0, heal: 0, note: 'Impassable rock.' },
};

// Six hero classes, five foe classes. Silhouette, colour and job differ per class
// so the board reads at a glance. ability.kind is interpreted by the turn engine.
export const CLASSES = {
  knight: {
    label: 'Knight', glyph: 'K', hp: 34, atk: 11, def: 5, move: 4, range: [1, 1], speed: 6,
    color: '#e8b64c', trim: '#7a4d12', weapon: 'Oathblade',
    ability: { name: 'Shield Bash', kind: 'stun', cd: 3, range: [1, 1],
      desc: 'Melee hit for −3 damage that stuns: the target skips its next turn.' },
    blurb: 'Armoured wall. Holds the bridge, bashes chargers senseless.',
  },
  archer: {
    label: 'Archer', glyph: 'A', hp: 22, atk: 10, def: 2, move: 5, range: [2, 3], speed: 9,
    color: '#7fc46a', trim: '#2e5b26', weapon: 'Yew longbow',
    ability: { name: 'Volley', kind: 'volley', cd: 3, range: [2, 4],
      desc: 'Arrows rain on a tile and every foe beside it for 6 damage. Cannot miss.' },
    blurb: 'Shoots over the front line. Deadly from a hill, helpless up close.',
  },
  mage: {
    label: 'Pyromancer', glyph: 'M', hp: 20, atk: 13, def: 1, move: 4, range: [1, 2], speed: 7,
    color: '#e0643c', trim: '#6e2413', weapon: 'Ember staff',
    ability: { name: 'Fireball', kind: 'blast', cd: 3, range: [2, 3],
      desc: 'Explodes on a tile: 9 damage to every foe on and beside it.' },
    blurb: 'Glass cannon. One fireball ends a packed formation.',
  },
  cleric: {
    label: 'Cleric', glyph: 'C', hp: 24, atk: 8, def: 3, move: 4, range: [1, 2], speed: 8,
    color: '#f2e3b3', trim: '#8a6d2f', weapon: 'Dawn mace',
    ability: { name: 'Mend', kind: 'heal', cd: 2, range: [0, 2],
      desc: 'Restore 13 HP to an ally (or yourself) within 2 tiles.' },
    blurb: 'Keeps the line alive. Her mace still stings.',
  },
  scout: {
    label: 'Scout', glyph: 'S', hp: 23, atk: 9, def: 2, move: 7, range: [1, 1], speed: 12,
    color: '#4fb3a9', trim: '#174f4a', weapon: 'Twin fangs',
    ability: { name: 'Dash', kind: 'dash', cd: 2, range: [0, 0],
      desc: 'Gain +4 movement this turn. Flanking hits deal double bonus.' },
    blurb: 'Fastest blade on the field. Lives for the flank.',
  },
  spear: {
    label: 'Spearman', glyph: 'P', hp: 28, atk: 10, def: 4, move: 4, range: [1, 2], speed: 5,
    color: '#6f9fd8', trim: '#274a73', weapon: 'Long spear',
    ability: { name: 'Sweep', kind: 'sweep', cd: 3, range: [1, 1],
      desc: 'Spin the spear: 7 damage to every foe standing beside you.' },
    blurb: 'Reach of two tiles. Counters anything that closes in.',
  },
  brute: {
    label: 'Crag Brute', glyph: 'B', hp: 38, atk: 13, def: 4, move: 4, range: [1, 1], speed: 4,
    color: '#b03a3a', trim: '#4d1414', weapon: 'Splitter axe',
    ability: { name: 'Smash', kind: 'stun', cd: 4, range: [1, 1],
      desc: 'A stunning overhead smash.' },
    blurb: 'Slow, huge, and hits like a falling gate.',
  },
  wolf: {
    label: 'Ash Wolf', glyph: 'W', hp: 20, atk: 10, def: 1, move: 7, range: [1, 1], speed: 11,
    color: '#8d8fa3', trim: '#33354a', weapon: 'Fangs',
    ability: { name: 'Pounce', kind: 'dash', cd: 3, range: [0, 0],
      desc: 'Bounds further this turn.' },
    blurb: 'Runs down archers and clerics first.',
  },
  hexer: {
    label: 'Hexer', glyph: 'X', hp: 21, atk: 11, def: 1, move: 4, range: [1, 2], speed: 7,
    color: '#9a63c9', trim: '#3d1f5c', weapon: 'Hex bolts',
    ability: { name: 'Wither', kind: 'curse', cd: 3, range: [1, 3],
      desc: 'Curses a hero: −3 DEF until the round ends.' },
    blurb: 'Softens armour so the brutes can finish the job.',
  },
  raider: {
    label: 'Raider', glyph: 'R', hp: 25, atk: 10, def: 3, move: 5, range: [1, 1], speed: 8,
    color: '#c9753c', trim: '#5c2f12', weapon: 'Hooked sabre',
    ability: { name: 'Sweep', kind: 'sweep', cd: 4, range: [1, 1],
      desc: 'A wide sabre sweep.' },
    blurb: 'Ashen Company foot-soldier. Fights best in a pack.',
  },
  captain: {
    label: 'Captain Varg', glyph: 'V', hp: 46, atk: 14, def: 6, move: 4, range: [1, 1], speed: 6,
    color: '#d84f6a', trim: '#571222', weapon: 'Varg’s greatsword',
    ability: { name: 'Rally', kind: 'rally', cd: 3, range: [0, 0],
      desc: 'Every foe gains +3 ATK until the round ends.' },
    blurb: 'Leader of the Ashen Company. Kill him and the company breaks.',
  },
};

// Roster entries: [class, name, x, y]. Heroes start west, foes east.
export const CHAPTERS = [
  {
    title: 'Chapter I — The Ashen Ford',
    objective: 'Defeat every foe across the river.',
    goal: 'rout',
    intro: 'The Ashen Company holds the far bank. Take the bridge, use the pines, and break them.',
    map: [
      '....F..~..F.',
      '.F....H~....',
      '....##.~.F..',
      '..F....~....',
      '=======B====',
      '..H....~..F.',
      '....F..~....',
      '.F.....~.H..',
      '....+..~..F.',
    ],
    heroes: [
      ['knight', 'Bram', 1, 4], ['spear', 'Odric', 1, 3], ['archer', 'Sella', 0, 5],
      ['mage', 'Ines', 0, 3], ['cleric', 'Mira', 0, 4], ['scout', 'Tavi', 2, 6],
    ],
    foes: [
      ['raider', 'Raider', 9, 3], ['raider', 'Raider', 9, 5], ['wolf', 'Ash Wolf', 10, 6],
      ['hexer', 'Hexer', 10, 2], ['brute', 'Crag Brute', 8, 4], ['raider', 'Raider', 11, 4],
      ['wolf', 'Ash Wolf', 11, 7], ['hexer', 'Hexer', 11, 1],
    ],
  },
  {
    title: 'Chapter II — Pines of the Company',
    objective: 'Defeat Captain Varg. His company breaks without him.',
    goal: 'captain',
    intro: 'Varg rallies his raiders among the cinderpines. Cut through, flank him, end it.',
    map: [
      '.F...F...F..',
      '...H...F....',
      '.F..##....F.',
      '....F..H....',
      '..=....=..+.',
      '....F.......',
      '.F....##..F.',
      '...H....F...',
      '..F...F.....',
    ],
    heroes: [
      ['knight', 'Bram', 1, 4], ['spear', 'Odric', 2, 3], ['archer', 'Sella', 0, 6],
      ['mage', 'Ines', 0, 2], ['cleric', 'Mira', 1, 5], ['scout', 'Tavi', 2, 6],
    ],
    foes: [
      ['raider', 'Raider', 8, 3], ['raider', 'Raider', 8, 5], ['wolf', 'Ash Wolf', 9, 7],
      ['hexer', 'Hexer', 10, 2], ['brute', 'Crag Brute', 9, 4], ['captain', 'Captain Varg', 10, 4],
      ['wolf', 'Ash Wolf', 7, 1], ['raider', 'Raider', 11, 6],
    ],
  },
  {
    title: 'Chapter III — The Wayfort at Dusk',
    objective: 'Hold the wayfort: defeat both waves. Reinforcements arrive in round 3.',
    goal: 'rout',
    intro: 'The Company comes for the wayfort at dusk. Fort tiles heal and harden whoever holds them.',
    map: [
      '....F....F..',
      '.H......H...',
      '....##......',
      '..F..++..F..',
      '....=++=....',
      '..F..++..F..',
      '....##......',
      '.H......H...',
      '....F....F..',
    ],
    heroes: [
      ['knight', 'Bram', 5, 4], ['spear', 'Odric', 6, 3], ['archer', 'Sella', 6, 2],
      ['mage', 'Ines', 6, 6], ['cleric', 'Mira', 5, 5], ['scout', 'Tavi', 4, 4],
    ],
    foes: [
      ['raider', 'Raider', 10, 3], ['raider', 'Raider', 10, 5], ['wolf', 'Ash Wolf', 11, 4],
      ['hexer', 'Hexer', 11, 2], ['brute', 'Crag Brute', 9, 4], ['raider', 'Raider', 1, 3],
      ['wolf', 'Ash Wolf', 0, 5], ['hexer', 'Hexer', 0, 2],
    ],
    reinforcements: [
      ['brute', 'Crag Brute', 11, 7], ['wolf', 'Ash Wolf', 11, 0], ['captain', 'Captain Varg', 10, 4],
    ],
  },
];
