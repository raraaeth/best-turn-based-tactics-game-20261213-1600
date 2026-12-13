// The three harbors. Legend: D dock, L low market (floods), H warehouse roof,
// W deep water, C cargo crates, B bridge. Player spawns west, smugglers east.
'use strict';
TL.LEVELS = [
  {
    name: 'Saltmarket Quay',
    sub: 'Drive the smugglers off the morning market.',
    rows: [
      'DDLLDDWWDD',
      'DLCCLDWWDD',
      'DDLLDHHDCD',
      'DDLBBBLLDD',
      'DDLLDDLLCD',
      'DLHDLDWWDD',
      'DDLLDDWWDD',
      'DDDLDDDLDD',
    ],
    players: [
      { cls: 'guard', x: 1, y: 3 }, { cls: 'net', x: 1, y: 2 },
      { cls: 'tide', x: 0, y: 5 }, { cls: 'crane', x: 2, y: 5 },
    ],
    enemies: [
      { cls: 'runner', x: 9, y: 2 }, { cls: 'slinger', x: 9, y: 4 },
      { cls: 'runner', x: 8, y: 6 }, { cls: 'brute', x: 9, y: 3 },
    ],
  },
  {
    name: 'Crateyard Narrows',
    sub: 'Two bridges, one rising tide. Hold the narrows.',
    rows: [
      'DDLDDWWDDD',
      'DHCDLWWCDD',
      'DDLLBBLLDD',
      'DLCCDDCCLD',
      'DDLLDDLLDD',
      'DLCDLWWDLD',
      'DDHDBBDLDD',
      'DDLLDDWDDD',
    ],
    players: [
      { cls: 'guard', x: 1, y: 3 }, { cls: 'net', x: 0, y: 2 },
      { cls: 'tide', x: 1, y: 5 }, { cls: 'crane', x: 1, y: 1 },
    ],
    enemies: [
      { cls: 'runner', x: 8, y: 1 }, { cls: 'slinger', x: 9, y: 3 },
      { cls: 'brute', x: 8, y: 4 }, { cls: 'runner', x: 7, y: 6 },
      { cls: 'slinger', x: 9, y: 6 },
    ],
  },
  {
    name: "Vex's Ledger Pier",
    sub: 'Captain Vex counts his coins on the high pier.',
    rows: [
      'DDLLDDWWDD',
      'DLCDDHHDCD',
      'DDLLDDLLDD',
      'DHDBBBBDHD',
      'DDLLDDLLDD',
      'DLCCDLCCLD',
      'DDHDLDWWDD',
      'DDLLDDDLDD',
    ],
    players: [
      { cls: 'guard', x: 1, y: 3 }, { cls: 'net', x: 1, y: 2 },
      { cls: 'tide', x: 0, y: 4 }, { cls: 'crane', x: 1, y: 6 },
    ],
    enemies: [
      { cls: 'captain', x: 8, y: 3 }, { cls: 'brute', x: 8, y: 4 },
      { cls: 'slinger', x: 9, y: 1 }, { cls: 'runner', x: 8, y: 6 },
      { cls: 'slinger', x: 9, y: 6 }, { cls: 'runner', x: 8, y: 0 },
    ],
  },
];
