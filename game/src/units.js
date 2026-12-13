// Units, movement reach, combat math and turn flow.
'use strict';
let nextId = 1;

TL.makeUnit = function (cls, side, x, y) {
  const c = TL.CLASS_INFO[cls];
  return {
    id: nextId++, cls, side, x, y,
    name: c.name, glyph: c.glyph,
    hp: c.hp, maxHp: c.hp, atk: c.atk,
    rMin: c.rMin, rMax: c.rMax, move: c.move,
    hasMoved: false, hasActed: false, slowed: false,
  };
};
TL.unitName = (u) => u.name;
TL.alive = (side) => TL.state.units.filter((u) => u.side === side && u.hp > 0);
TL.unitAt = (x, y) => TL.state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
TL.terrainAt = (x, y) => TL.TERRAIN[TL.state.grid[y][x]];

TL.effMove = (u) => Math.max(1, u.move - (u.slowed ? 2 : 0));
// Standing on a warehouse roof extends a ranged unit's reach by 1.
TL.effRMax = (u) => u.rMax + (u.rMax > 1 && TL.state.grid[u.y][u.x] === 'H' ? 1 : 0);
TL.inRange = (att, def) => {
  const d = TL.dist(att, def);
  return d >= att.rMin && d <= TL.effRMax(att);
};

// Defense: terrain soak, +1 cover when hugging cargo crates.
TL.defenseOf = function (u) {
  let def = TL.terrainAt(u.x, u.y).def;
  const nearCrate = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) =>
    TL.inBoard(u.x + dx, u.y + dy) && TL.state.grid[u.y + dy][u.x + dx] === 'C');
  if (nearCrate) def += 1;
  return def;
};

// Base damage before the seeded +/-1 roll.
TL.baseDamage = function (att, def) {
  let dmg = att.atk - TL.defenseOf(def);
  if (att.cls === 'crane' && TL.state.grid[att.y][att.x] === 'H') dmg += 3;
  return Math.max(1, dmg);
};

// Forecast shown before committing: damage range, counter, KO chance.
TL.forecast = function (att, def) {
  const base = TL.baseDamage(att, def);
  const rolls = [base - 1, base, base + 1].map((d) => Math.max(1, d));
  const ko = rolls.filter((d) => d >= def.hp).length / 3;
  let counter = null;
  if (def.hp > rolls[0] && TL.inRange(def, att)) {
    const cb = TL.baseDamage(def, att);
    counter = { lo: Math.max(1, cb - 1), hi: cb + 1 };
  }
  return { lo: rolls[0], hi: rolls[2], ko, counter };
};

TL.rollDamage = function (att, def) {
  const jitter = Math.floor(TL.state.rng() * 3) - 1; // -1, 0 or +1
  return Math.max(1, TL.baseDamage(att, def) + jitter);
};

// Dijkstra reach: map key -> {x,y,cost,prev}. Flooded low tiles, water,
// crates and occupied tiles block; the unit's own tile is always included
// so a unit caught by the flood can still walk out.
TL.reachable = function (u) {
  const budget = TL.effMove(u);
  const seen = new Map([[TL.key(u.x, u.y), { x: u.x, y: u.y, cost: 0, prev: null }]]);
  const queue = [seen.get(TL.key(u.x, u.y))];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!TL.inBoard(nx, ny)) continue;
      const ch = TL.state.grid[ny][nx];
      if (TL.TERRAIN[ch].cost === Infinity || TL.isFlooded(nx, ny)) continue;
      const occ = TL.unitAt(nx, ny);
      if (occ && occ.id !== u.id) continue;
      const cost = cur.cost + TL.TERRAIN[ch].cost;
      if (cost > budget) continue;
      const k = TL.key(nx, ny);
      if (!seen.has(k) || seen.get(k).cost > cost) {
        const node = { x: nx, y: ny, cost, prev: cur };
        seen.set(k, node);
        queue.push(node);
      }
    }
  }
  return seen;
};

TL.pathTo = function (reach, x, y) {
  const path = [];
  let node = reach.get(TL.key(x, y));
  while (node) { path.unshift({ x: node.x, y: node.y }); node = node.prev; }
  return path;
};

// Enemies the unit could hit from where it stands right now.
TL.targetsFrom = function (u, x, y) {
  const probe = Object.assign({}, u, { x, y });
  return TL.state.units.filter((o) => o.hp > 0 && o.side !== u.side && TL.inRange(probe, o));
};

// Enemy threat range: every tile any living smuggler could attack on the
// next enemy turn — the union, over each enemy's reachable tiles, of the
// attack ring (rMin..effRMax, roof bonus included) from that tile. Reuses
// TL.reachable so terrain costs, flood, nets and blockers all match the AI.
// Cached on a board signature because the render loop asks every frame.
TL.threatTiles = function () {
  const st = TL.state;
  const sig = st.levelIdx + '|' + st.tideIdx + '|' + st.units
    .map((u) => (u.hp > 0 ? u.x + ',' + u.y + (u.slowed ? '~' : '') : 'x')).join(';');
  if (TL._threatCache && TL._threatCache.sig === sig) return TL._threatCache.tiles;
  const tiles = new Set();
  for (const u of TL.alive('enemy')) {
    for (const node of TL.reachable(u).values()) {
      const rMax = TL.effRMax(Object.assign({}, u, { x: node.x, y: node.y }));
      for (let y = 0; y < TL.ROWS; y++) for (let x = 0; x < TL.COLS; x++) {
        const d = Math.abs(x - node.x) + Math.abs(y - node.y);
        if (d >= u.rMin && d <= rMax) tiles.add(TL.key(x, y));
      }
    }
  }
  TL._threatCache = { sig, tiles };
  return tiles;
};

// Resolve one attack (and counterattack). Returns log lines.
TL.resolveAttack = function (att, def) {
  const lines = [];
  const dmg = TL.rollDamage(att, def);
  def.hp -= dmg;
  TL.addFloat(def.x, def.y, '-' + dmg, def.side === 'player' ? '#ff9d94' : '#ffe08a');
  lines.push(TL.unitName(att) + ' hits ' + TL.unitName(def) + ' for ' + dmg + '.');
  if (att.cls === 'net' && def.hp > 0) {
    def.slowed = true;
    lines.push(TL.unitName(def) + ' is netted (-2 Move).');
  }
  if (att.cls === 'tide' && def.hp > 0) {
    const dx = Math.sign(def.x - att.x), dy = Math.sign(def.y - att.y);
    const nx = def.x + (dx !== 0 ? dx : 0), ny = def.y + (dx !== 0 ? 0 : dy);
    if (TL.inBoard(nx, ny) && TL.TERRAIN[TL.state.grid[ny][nx]].cost !== Infinity &&
        !TL.isFlooded(nx, ny) && !TL.unitAt(nx, ny)) {
      def.x = nx; def.y = ny;
      lines.push('The wave shoves ' + TL.unitName(def) + ' back!');
    }
  }
  if (def.hp <= 0) {
    def.hp = 0;
    lines.push(TL.unitName(def) + ' is down!');
    return lines;
  }
  if (TL.inRange(def, att)) {
    const cd = TL.rollDamage(def, att);
    att.hp -= cd;
    TL.addFloat(att.x, att.y, '-' + cd, att.side === 'player' ? '#ff9d94' : '#ffe08a');
    lines.push(TL.unitName(def) + ' counters for ' + cd + '.');
    if (att.hp <= 0) { att.hp = 0; lines.push(TL.unitName(att) + ' is down!'); }
  }
  return lines;
};

TL.log = function (lines) {
  const st = TL.state;
  for (const l of [].concat(lines)) st.log.push(l);
  if (st.log.length > 40) st.log.splice(0, st.log.length - 40);
};

TL.checkEnd = function () {
  const st = TL.state;
  if (st.over) return true;
  if (TL.alive('enemy').length === 0) {
    st.over = 'win';
    TL.log('The harbor is clear. Ledger balanced!');
    return true;
  }
  if (TL.alive('player').length === 0) {
    st.over = 'lose';
    TL.log('The wardens are driven off the pier...');
    return true;
  }
  return false;
};

// Start a level. carryHp (array by class) keeps wounded wardens wounded,
// recovering half of what they lost between harbors.
TL.startLevel = function (idx, carryHp) {
  const lv = TL.LEVELS[idx];
  const st = TL.state;
  st.levelIdx = idx;
  st.grid = lv.rows.map((r) => r.split(''));
  st.units = [];
  for (const p of lv.players) {
    const u = TL.makeUnit(p.cls, 'player', p.x, p.y);
    if (carryHp && carryHp[p.cls] != null) {
      const healed = Math.ceil((u.maxHp - carryHp[p.cls]) / 2);
      u.hp = Math.min(u.maxHp, Math.max(1, carryHp[p.cls]) + healed);
    }
    st.units.push(u);
  }
  for (const e of lv.enemies) st.units.push(TL.makeUnit(e.cls, 'enemy', e.x, e.y));
  st.turn = 1;
  st.phase = 'player';
  st.tideIdx = 0;
  st.fullTurns = 0;
  st.selected = null;
  st.over = null;
  st.log = [lv.name + ' — ' + lv.sub];
  TL.aim = null;
  TL.floats = [];
  TL.showBanner('Turn 1 — Your Turn', lv.name);
};
