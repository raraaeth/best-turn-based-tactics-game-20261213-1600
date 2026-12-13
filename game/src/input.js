// Pointer, touch and keyboard control, plus the player-phase actions.
'use strict';

TL.refreshForecast = function () {
  const st = TL.state, sel = st.selected;
  TL.hoverTarget = null;
  TL.aim = TL.busy ? TL.aim : null;
  if (!sel || sel.hp <= 0 || sel.hasActed || st.phase !== 'player' || st.over) return;
  const cur = TL.hover || TL.cursor;
  if (!cur) return;
  const u = TL.unitAt(cur.x, cur.y);
  if (u && u.side === 'enemy' && TL.inRange(sel, u)) {
    TL.hoverTarget = u;
    TL.aim = { from: { x: sel.x, y: sel.y }, to: { x: u.x, y: u.y } };
  }
};

TL.select = function (u) {
  TL.state.selected = u;
  if (u) TL.cursor = { x: u.x, y: u.y };
  TL.refreshForecast();
};

function afterPlayerAction() {
  const st = TL.state;
  if (st.selected && (st.selected.hasActed || st.selected.hp <= 0)) st.selected = null;
  TL.refreshForecast();
  TL.checkEnd();
}

TL.playerAttack = function (target) {
  const sel = TL.state.selected;
  if (!sel || sel.hasActed || !TL.inRange(sel, target)) return;
  TL.log(TL.resolveAttack(sel, target));
  sel.hasActed = true;
  sel.hasMoved = true;
  afterPlayerAction();
};

TL.playerMove = function (x, y) {
  const sel = TL.state.selected;
  if (!sel || sel.hasMoved || sel.hasActed) return false;
  const reach = TL.reachable(sel);
  if (!reach.has(TL.key(x, y)) || (x === sel.x && y === sel.y)) return false;
  sel.x = x; sel.y = y; sel.hasMoved = true;
  TL.cursor = { x, y };
  TL.log(sel.name + ' moves to the ' + TL.terrainAt(x, y).name.toLowerCase() + '.');
  TL.refreshForecast();
  return true;
};

TL.waitSelected = function () {
  const sel = TL.state.selected;
  if (!sel || sel.hasActed) return;
  sel.hasActed = true; sel.hasMoved = true;
  TL.log(sel.name + ' holds position.');
  afterPlayerAction();
};

TL.endTurn = function (draw) {
  const st = TL.state;
  if (st.phase !== 'player' || st.over || TL.busy) return;
  TL.log('Wardens end their turn.');
  TL.runEnemyPhase(draw);
};

// Toggle the enemy threat-range overlay (Threat button / T key).
TL.toggleThreat = function () {
  TL.showThreat = !TL.showThreat;
  TL.log(TL.showThreat ? 'Enemy threat shown — magenta tiles can be hit next turn.'
                       : 'Enemy threat hidden.');
};

TL.restartLevel = function () {
  TL.busy = false;
  TL.startLevel(TL.state.levelIdx, null);
};

TL.nextLevel = function () {
  const st = TL.state;
  if (st.over === 'win' && st.levelIdx < TL.LEVELS.length - 1) {
    const carry = {};
    for (const u of st.units) if (u.side === 'player') carry[u.cls] = Math.max(1, u.hp);
    TL.startLevel(st.levelIdx + 1, carry);
  } else if (st.over === 'win') {
    TL.startLevel(0, null);
  } else {
    TL.startLevel(st.levelIdx, null);
  }
};

// One board-tile activation, shared by mouse, touch and keyboard Enter.
TL.activateTile = function (x, y, draw) {
  const st = TL.state;
  if (st.over || st.phase !== 'player' || TL.busy) return;
  TL.cursor = { x, y };
  const clicked = TL.unitAt(x, y);
  const sel = st.selected;
  if (sel && !sel.hasActed && clicked && clicked.side === 'enemy' && TL.inRange(sel, clicked)) {
    TL.playerAttack(clicked);
    return;
  }
  if (clicked && clicked.side === 'player' && !clicked.hasActed) {
    TL.select(clicked);
    return;
  }
  if (sel && !sel.hasMoved && TL.playerMove(x, y)) return;
  if (clicked) { TL.select(clicked); return; }   // inspect any unit
  if (sel && sel.hasMoved) return;               // keep aiming after a move
  st.selected = null;
  TL.refreshForecast();
};

TL.handleClick = function (px, py, draw) {
  for (const b of TL.buttons) {
    if (b.enabled && px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
      if (b.id === 'end') TL.endTurn(draw);
      else if (b.id === 'wait') TL.waitSelected();
      else if (b.id === 'threat') TL.toggleThreat();
      else if (b.id === 'restart') TL.restartLevel();
      else if (b.id === 'next') TL.nextLevel();
      draw();
      return;
    }
  }
  const tx = Math.floor((px - TL.BX) / TL.TILE);
  const ty = Math.floor((py - TL.BY) / TL.TILE);
  if (TL.inBoard(tx, ty)) {
    TL.hover = { x: tx, y: ty };
    TL.activateTile(tx, ty, draw);
    TL.refreshForecast();
    draw();
  }
};

TL.handleKey = function (ev, draw) {
  const st = TL.state;
  const k = ev.key;
  if (k.startsWith('Arrow')) {
    ev.preventDefault();
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    TL.cursor = {
      x: Math.min(TL.COLS - 1, Math.max(0, TL.cursor.x + d[0])),
      y: Math.min(TL.ROWS - 1, Math.max(0, TL.cursor.y + d[1])),
    };
    TL.hover = null;
    TL.refreshForecast();
  } else if (k === 'Enter' || k === ' ') {
    ev.preventDefault();
    if (st.over) TL.nextLevel();
    else TL.activateTile(TL.cursor.x, TL.cursor.y, draw);
    TL.refreshForecast();
  } else if (k === 'e' || k === 'E') {
    TL.endTurn(draw);
  } else if (k === 'w' || k === 'W') {
    TL.waitSelected();
  } else if (k === 't' || k === 'T') {
    TL.toggleThreat();
  } else if (k === 'Escape') {
    st.selected = null;
    TL.refreshForecast();
  } else {
    return;
  }
  draw();
};
