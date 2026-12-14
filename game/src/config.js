// Tidebound Ledger: Harbor Tactics Where the Rising Tide Rewrites the
// Battlefield — shared constants, palette and the seeded RNG.
'use strict';
const TL = {
  W: 1280, H: 720,
  COLS: 10, ROWS: 8, TILE: 72,
  BX: 28, BY: 104,            // board origin
  PX: 776, PW: 476,           // side panel
  state: null,
  hover: null,                // {x,y} tile under pointer / keyboard cursor
  cursor: { x: 1, y: 3 },
  floats: [],                 // floating combat text
  aim: null,                  // {from,to} aiming line for forecast
  banner: null,               // {text, sub, until}
  showThreat: false,          // enemy threat-range overlay (Threat button / T)
  busy: false,                // enemy phase animation running
  shot: null,
};

TL.tileCX = (x) => TL.BX + x * TL.TILE + TL.TILE / 2;
TL.tileCY = (y) => TL.BY + y * TL.TILE + TL.TILE / 2;
TL.inBoard = (x, y) => x >= 0 && y >= 0 && x < TL.COLS && y < TL.ROWS;
TL.dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
TL.key = (x, y) => x + ',' + y;

// Deterministic RNG (mulberry32) so ?seed= replays identically.
TL.makeRng = function (seed) {
  let s = (seed >>> 0) || 1;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// Terrain table. def = damage soaked by a unit standing there.
// cost = movement points to enter; Infinity = impassable.
TL.TERRAIN = {
  D: { name: 'Dock',        def: 0, cost: 1,        fill: '#9a6b43', edge: '#7c5330' },
  L: { name: 'Low Market',  def: 0, cost: 1,        fill: '#c9a86a', edge: '#a98850' },
  H: { name: 'Warehouse Roof', def: 2, cost: 2,     fill: '#8d5a4e', edge: '#6e4238' },
  W: { name: 'Deep Water',  def: 0, cost: Infinity, fill: '#1d5f7a', edge: '#164a61' },
  C: { name: 'Cargo Crates', def: 0, cost: Infinity, fill: '#7a5c36', edge: '#5d4526' },
  B: { name: 'Bridge',      def: 0, cost: 1,        fill: '#b08a5a', edge: '#8f6f45' },
};

TL.COLORS = {
  ink: '#f4ead8', dim: '#b9c4d4', faint: '#7f8ea3',
  panel: '#12233c', panelEdge: '#2a4468', card: '#182d4d',
  player: '#3fa9f5', playerDark: '#1c6fb8',
  enemy: '#f0564a', enemyDark: '#b02e26',
  gold: '#f2c14e', move: 'rgba(56,189,248,0.52)', moveEdge: '#bae6fd',
  attack: 'rgba(239,68,68,0.48)', attackEdge: '#ff7a6e',
  threat: 'rgba(199,44,214,0.30)', threatEdge: 'rgba(232,121,249,0.85)',
  good: '#57d977', bad: '#ff7a6e',
};

TL.CLASS_INFO = {
  guard:   { name: 'Harbor Guard', hp: 30, atk: 9,  rMin: 1, rMax: 1, move: 4,
             trait: 'Tank. Soaks hits on the dock line.' },
  net:     { name: 'Netcaster',    hp: 20, atk: 6,  rMin: 1, rMax: 2, move: 5,
             trait: 'Nets slow the target: -2 Move next turn.' },
  tide:    { name: 'Tidecaller',   hp: 18, atk: 8,  rMin: 1, rMax: 3, move: 4,
             trait: 'Wave shoves the target 1 tile away.' },
  crane:   { name: 'Crane Archer', hp: 19, atk: 8,  rMin: 2, rMax: 3, move: 4,
             trait: '+3 damage when firing from a roof.' },
  runner:  { name: 'Runner',       hp: 16, atk: 6,  rMin: 1, rMax: 1, move: 6,
             trait: 'Fast smuggler courier.' },
  brute:   { name: 'Brute',        hp: 34, atk: 10, rMin: 1, rMax: 1, move: 3,
             trait: 'Huge HP, heavy fists.' },
  slinger: { name: 'Slinger',      hp: 17, atk: 7,  rMin: 1, rMax: 2, move: 4,
             trait: 'Lobs stones from behind cargo.' },
  captain: { name: 'Captain Vex',  hp: 36, atk: 11, rMin: 1, rMax: 2, move: 4,
             trait: 'Smuggler captain. Ends the ledger.' },
};
