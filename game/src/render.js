// All drawing: harbor board, terrain, tokens, highlights, side panel with
// tide gauge, unit card, combat forecast, roster and log.
'use strict';
TL.buttons = [];
// Floating damage number ("-N") above a token: rises and fades over
// ~0.9 s. Purely cosmetic canvas text — never blocks input, and the AI
// animation timers run independently of it. Simultaneous hits on the same
// tile stagger by 120 ms so attack + counter stay readable.
TL.FLOAT_MS = 900;
TL.addFloat = function (x, y, text, color) {
  const now = Date.now();
  const queued = TL.floats.filter((f) => f.x === x && f.y === y && now - f.born < TL.FLOAT_MS).length;
  TL.floats.push({ x, y, text, color, born: now + queued * 120 });
};
TL.showBanner = function (text, sub) {
  TL.banner = { text, sub: sub || '', until: Date.now() + 1500 };
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
// Deterministic per-tile decoration hash (no RNG state touched).
function hash2(x, y, n) {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

TL.draw = function (ctx) {
  const st = TL.state, C = TL.COLORS;
  TL.buttons = [];
  const bg = ctx.createLinearGradient(0, 0, 0, TL.H);
  bg.addColorStop(0, '#0e1e36'); bg.addColorStop(1, '#081426');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, TL.W, TL.H);
  drawHeader(ctx);
  drawBoard(ctx);
  drawPanel(ctx);
  if (st.over) drawEndOverlay(ctx);
  drawBanner(ctx);
  drawFloats(ctx);
};

function drawHeader(ctx) {
  const st = TL.state, C = TL.COLORS, lv = TL.LEVELS[st.levelIdx];
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = C.gold; ctx.font = 'bold 29px Georgia, serif';
  ctx.fillText('⚓ TIDEBOUND LEDGER', 28, 38);
  ctx.fillStyle = '#9fd8f5'; ctx.font = 'italic bold 16.5px Georgia, serif';
  ctx.fillText('Harbor Tactics Where the Rising Tide Rewrites the Battlefield', 28, 62);
  // Terrain legend chips.
  const chips = [['D', 'Dock'], ['L', 'Low Market'], ['H', 'Roof +2 DEF'],
                 ['C', 'Cargo cover'], ['B', 'Bridge'], ['W', 'Deep Water']];
  let x = 28;
  ctx.font = '11px system-ui, sans-serif';
  for (const [ch, label] of chips) {
    ctx.fillStyle = TL.TERRAIN[ch].fill;
    rr(ctx, x, 76, 14, 14, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.stroke();
    ctx.fillStyle = C.dim;
    ctx.fillText(label, x + 19, 87);
    x += 24 + ctx.measureText(label).width + 14;
  }
  ctx.fillStyle = C.faint; ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('Cyan tiles = move range (number = cost) · red brackets = attack range · ⚔ foe = target · E = End Turn · T = Threat · Esc = cancel', 28, 706);
}

function drawBoard(ctx) {
  const st = TL.state, T = TL.TILE;
  // Frame + water moat.
  ctx.fillStyle = '#123f57';
  rr(ctx, TL.BX - 10, TL.BY - 10, TL.COLS * T + 20, TL.ROWS * T + 20, 14); ctx.fill();
  ctx.strokeStyle = '#2a6a8a'; ctx.lineWidth = 2; ctx.stroke();

  for (let y = 0; y < TL.ROWS; y++) for (let x = 0; x < TL.COLS; x++) {
    drawTile(ctx, x, y, st.grid[y][x]);
  }
  drawThreat(ctx);       // under the player's move/attack highlights
  drawHighlights(ctx);
  for (const u of st.units) if (u.hp > 0) drawUnit(ctx, u);
  if (TL.aim) drawAim(ctx);
  // Hover / keyboard cursor.
  const cur = TL.hover || TL.cursor;
  if (cur && TL.inBoard(cur.x, cur.y) && !st.over) {
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2.5;
    rr(ctx, TL.BX + cur.x * T + 2, TL.BY + cur.y * T + 2, T - 4, T - 4, 8); ctx.stroke();
  }
}

function drawTile(ctx, x, y, ch) {
  const T = TL.TILE, px = TL.BX + x * T, py = TL.BY + y * T;
  const ter = TL.TERRAIN[ch];
  ctx.fillStyle = ter.fill; ctx.fillRect(px, py, T, T);
  ctx.strokeStyle = 'rgba(20,16,8,.35)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + .5, py + .5, T - 1, T - 1);

  if (ch === 'D' || ch === 'B') {           // dock planks
    ctx.strokeStyle = 'rgba(60,38,18,.45)';
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(px, py + i * T / 4); ctx.lineTo(px + T, py + i * T / 4); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(40,26,12,.6)';
    for (const [ox, oy] of [[7, 7], [T - 7, 7], [7, T - 7], [T - 7, T - 7]]) {
      ctx.beginPath(); ctx.arc(px + ox, py + oy, 2, 0, 7); ctx.fill();
    }
    if (ch === 'B') {                        // bridge rails
      ctx.fillStyle = '#6e4f2c';
      ctx.fillRect(px, py + 3, T, 5); ctx.fillRect(px, py + T - 8, T, 5);
    }
  } else if (ch === 'L') {                   // market stalls + awning stripes
    ctx.fillStyle = 'rgba(146,64,52,.85)';
    ctx.fillRect(px + 8, py + 8, 24, 14);
    ctx.fillStyle = 'rgba(240,225,190,.9)';
    for (let i = 0; i < 3; i++) ctx.fillRect(px + 11 + i * 8, py + 8, 4, 14);
    ctx.fillStyle = 'rgba(90,64,32,.8)';
    ctx.fillRect(px + 42, py + 34, 20, 16);
    ctx.fillStyle = '#d98e4a';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(px + 47 + (i % 2) * 10, py + 39 + Math.floor(i / 2) * 8, 3.4, 0, 7); ctx.fill();
    }
  } else if (ch === 'H') {                   // warehouse roof
    ctx.strokeStyle = 'rgba(60,30,24,.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(px + 4, py + 12 + i * 16); ctx.lineTo(px + T - 4, py + 12 + i * 16); ctx.stroke();
    }
    ctx.strokeStyle = '#e8b25a'; ctx.lineWidth = 3;
    ctx.strokeRect(px + 3, py + 3, T - 6, T - 6);
  } else if (ch === 'W') {                   // deep water waves
    ctx.strokeStyle = 'rgba(170,225,245,.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 20, off = hash2(x, y, i) * 14;
      ctx.beginPath();
      for (let s = 0; s <= 4; s++) {
        const wx = px + 8 + off + s * 12;
        const yy = wy + (s % 2 ? -3 : 3);
        if (s === 0) ctx.moveTo(wx, yy); else ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
  } else if (ch === 'C') {                   // cargo crates
    for (const [ox, oy, s] of [[8, 10, 30], [36, 26, 30], [14, 38, 24]]) {
      ctx.fillStyle = '#966f3e'; ctx.fillRect(px + ox, py + oy, s, s);
      ctx.strokeStyle = '#5d4526'; ctx.lineWidth = 2.5;
      ctx.strokeRect(px + ox, py + oy, s, s);
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy); ctx.lineTo(px + ox + s, py + oy + s);
      ctx.moveTo(px + ox + s, py + oy); ctx.lineTo(px + ox, py + oy + s);
      ctx.stroke();
    }
  }

  // Flood + flood warning.
  if (TL.isFlooded(x, y)) {
    ctx.fillStyle = 'rgba(28,110,160,.78)'; ctx.fillRect(px, py, T, T);
    ctx.strokeStyle = 'rgba(190,235,255,.8)'; ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const wy = py + 22 + i * 26;
      ctx.beginPath();
      for (let s = 0; s <= 4; s++) {
        const wx = px + 8 + s * 14, yy = wy + (s % 2 ? -3 : 3);
        if (s === 0) ctx.moveTo(wx, yy); else ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
  } else if (TL.willFlood(x, y)) {
    ctx.save();
    ctx.beginPath(); ctx.rect(px, py, T, T); ctx.clip();
    ctx.strokeStyle = 'rgba(60,160,230,.75)'; ctx.lineWidth = 4;
    for (let i = -2; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(px + i * 18, py + T + 4); ctx.lineTo(px + i * 18 + T, py - 4);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#0d4d73';
    rr(ctx, px + T - 30, py + 3, 27, 15, 4); ctx.fill();
    ctx.fillStyle = '#bfe9ff'; ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('🌊!', px + T - 16, py + 14);
    ctx.textAlign = 'left';
  }

  const label = { L: 'MARKET', H: 'ROOF +2', C: 'CARGO', W: 'WATER', B: 'BRIDGE' }[ch];
  if (label) {
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(10,14,20,.55)';
    const w = ctx.measureText(label).width + 8;
    rr(ctx, px + 3, py + T - 16, w, 13, 3); ctx.fill();
    ctx.fillStyle = '#f4ead8'; ctx.fillText(label, px + 7, py + T - 6);
  }
}

// Enemy threat overlay: magenta hatch on every tile a smuggler could hit
// next enemy turn. Off by default (and in ?shot= states); toggled by the
// Threat button or the T key.
function drawThreat(ctx) {
  if (!TL.showThreat || TL.state.over) return;
  const T = TL.TILE;
  for (const k of TL.threatTiles()) {
    const [x, y] = k.split(',').map(Number);
    const px = TL.BX + x * T, py = TL.BY + y * T;
    ctx.fillStyle = TL.COLORS.threat;
    ctx.fillRect(px + 1, py + 1, T - 2, T - 2);
    ctx.save();
    ctx.beginPath(); ctx.rect(px + 1, py + 1, T - 2, T - 2); ctx.clip();
    ctx.strokeStyle = 'rgba(217,70,239,.45)'; ctx.lineWidth = 3;
    for (let i = -2; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(px + i * 18, py + T + 4); ctx.lineTo(px + i * 18 + T, py - 4);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = TL.COLORS.threatEdge; ctx.lineWidth = 1.5;
    ctx.strokeRect(px + 1.5, py + 1.5, T - 3, T - 3);
  }
}

// Range overlay for the selected warden, readable at a glance:
//  - cyan filled tiles = everywhere it can MOVE this turn (number = cost)
//  - red corner brackets = every tile inside its WEAPON range from here
//  - red filled tile + crosshair + ⚔ badge = an enemy it can hit now
//  - dotted gold line = the path it would walk to the hovered move tile
function drawHighlights(ctx) {
  const st = TL.state, T = TL.TILE, sel = st.selected;
  if (!sel || sel.hp <= 0 || st.phase !== 'player' || sel.hasActed || st.over) return;
  let reach = null;
  if (!sel.hasMoved) {
    reach = TL.reachable(sel);
    for (const node of reach.values()) {
      if (node.x === sel.x && node.y === sel.y) continue;
      const px = TL.BX + node.x * T, py = TL.BY + node.y * T;
      ctx.fillStyle = TL.COLORS.move;
      rr(ctx, px + 2, py + 2, T - 4, T - 4, 9); ctx.fill();
      ctx.strokeStyle = TL.COLORS.moveEdge; ctx.lineWidth = 2; ctx.stroke();
      if (!TL.unitAt(node.x, node.y)) {
        ctx.fillStyle = 'rgba(255,255,255,.9)';
        ctx.beginPath(); ctx.arc(TL.tileCX(node.x), TL.tileCY(node.y), 3.5, 0, 7); ctx.fill();
      }
      // movement cost of entering this tile, bottom-right pill
      ctx.fillStyle = 'rgba(6,40,66,.85)';
      rr(ctx, px + T - 21, py + T - 19, 17, 15, 4); ctx.fill();
      ctx.fillStyle = '#e0f2fe'; ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(node.cost), px + T - 12.5, py + T - 7.5);
      ctx.textAlign = 'left';
    }
  }
  // Weapon-range ring (rMin..effRMax diamond) as red corner brackets, drawn
  // over the cyan so a tile that is both reachable and in range shows both.
  const rMax = TL.effRMax(sel);
  ctx.strokeStyle = 'rgba(255,96,82,.95)'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  for (let dy = -rMax; dy <= rMax; dy++) for (let dx = -rMax; dx <= rMax; dx++) {
    const d = Math.abs(dx) + Math.abs(dy);
    if (d < sel.rMin || d > rMax) continue;
    const tx = sel.x + dx, ty = sel.y + dy;
    if (!TL.inBoard(tx, ty)) continue;
    const px = TL.BX + tx * T + 5, py = TL.BY + ty * T + 5, q = T - 10, arm = 13;
    ctx.beginPath();
    ctx.moveTo(px, py + arm); ctx.lineTo(px, py); ctx.lineTo(px + arm, py);
    ctx.moveTo(px + q - arm, py); ctx.lineTo(px + q, py); ctx.lineTo(px + q, py + arm);
    ctx.moveTo(px + q, py + q - arm); ctx.lineTo(px + q, py + q); ctx.lineTo(px + q - arm, py + q);
    ctx.moveTo(px + arm, py + q); ctx.lineTo(px, py + q); ctx.lineTo(px, py + q - arm);
    ctx.stroke();
  }
  // Enemies that can be hit right now: red fill, crosshair, sword badge.
  for (const t of TL.targetsFrom(sel, sel.x, sel.y)) {
    const px = TL.BX + t.x * T, py = TL.BY + t.y * T;
    ctx.fillStyle = TL.COLORS.attack;
    rr(ctx, px + 2, py + 2, T - 4, T - 4, 9); ctx.fill();
    ctx.strokeStyle = TL.COLORS.attackEdge; ctx.lineWidth = 3; ctx.stroke();
    const cx = TL.tileCX(t.x), cy = TL.tileCY(t.y);
    ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy, 30, 0, 7); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 36, cy); ctx.lineTo(cx - 24, cy);
    ctx.moveTo(cx + 24, cy); ctx.lineTo(cx + 36, cy);
    ctx.moveTo(cx, cy - 36); ctx.lineTo(cx, cy - 24);
    ctx.stroke();
    ctx.fillStyle = '#b02e26';
    rr(ctx, px + 3, py + 3, 22, 20, 5); ctx.fill();
    ctx.strokeStyle = '#ffd2cc'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚔', px + 14, py + 18);
    ctx.textAlign = 'left';
  }
  // Dotted path preview to the hovered reachable tile.
  const cur = TL.hover || TL.cursor;
  if (reach && cur && reach.has(TL.key(cur.x, cur.y)) &&
      !(cur.x === sel.x && cur.y === sel.y) && !TL.unitAt(cur.x, cur.y)) {
    const path = TL.pathTo(reach, cur.x, cur.y);
    ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.setLineDash([1, 10]);
    ctx.beginPath();
    path.forEach((n, i) => {
      const x = TL.tileCX(n.x), y = TL.tileCY(n.y);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke(); ctx.setLineDash([]);
  }
}

// ---- Unit sprites -------------------------------------------------------
// Hand-drawn vector figures (canvas paths only, no images, no network):
// every class has its own silhouette, hat and weapon so it reads at board
// scale, wardens in blues/teals with gold trim, smugglers in reds/rust.
// Local space: origin at figure centre, feet at y=+26, head top ~y=-30.
const SPRITE_STYLE = {
  guard:   { coat: '#2f6db3', trim: '#f2c14e', skin: '#f2c79b', pants: '#33415c' },
  net:     { coat: '#0e7c86', trim: '#a7e8e0', skin: '#e8b088', pants: '#274156' },
  tide:    { coat: '#2743a6', trim: '#7fd4ff', skin: '#f2c79b', pants: '#1d2c5e' },
  crane:   { coat: '#1f7a5c', trim: '#f2c14e', skin: '#e8b088', pants: '#3a4a3a' },
  runner:  { coat: '#c2502e', trim: '#ffd34d', skin: '#e8b088', pants: '#4a3226' },
  brute:   { coat: '#8e2f26', trim: '#5d4526', skin: '#d99a6c', pants: '#3d2c22' },
  slinger: { coat: '#a63d40', trim: '#e8b25a', skin: '#f2c79b', pants: '#4a3a2e' },
  captain: { coat: '#7a1f2b', trim: '#f2c14e', skin: '#e8b088', pants: '#2b2438' },
};
function drawSprite(ctx, cls, cx, cy, s) {
  const st = SPRITE_STYLE[cls] || SPRITE_STYLE.guard;
  const ink = 'rgba(16,20,30,.85)';
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(s, s);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const poly = (pts, fill, lw) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = lw || 2; ctx.stroke();
  };
  const circ = (x, y, r, fill, lw) => {
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = lw || 2; ctx.stroke();
  };
  const limb = (x1, y1, x2, y2, w, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  };
  const wide = cls === 'brute' ? 1.45 : cls === 'captain' ? 1.15 : 1;
  const robe = cls === 'tide';

  // Legs + boots (robe classes hide them under the hem).
  if (!robe) {
    limb(-6 * wide, 12, -8 * wide, 24, 7, st.pants);
    limb(6 * wide, 12, 9 * wide, 24, 7, st.pants);
    poly([[-13 * wide, 24], [-3 * wide, 24], [-3 * wide, 28], [-14 * wide, 28]], '#2b2118', 1.5);
    poly([[4 * wide, 24], [14 * wide, 24], [15 * wide, 28], [4 * wide, 28]], '#2b2118', 1.5);
  }
  // Back-layer gear: quiver, coat tails, club shaft.
  if (cls === 'crane') {
    poly([[-17, -14], [-9, -17], [-6, 4], [-14, 6]], '#6e4f2c');
    limb(-14, -15, -17, -26, 2.5, '#d8c9a3'); limb(-10, -16, -11, -28, 2.5, '#d8c9a3');
    poly([[-20, -30], [-14, -30], [-17, -24]], '#f0564a', 1.2);
    poly([[-14, -32], [-8, -32], [-11, -26]], '#f0564a', 1.2);
  }
  if (cls === 'captain') poly([[-13, 2], [13, 2], [17, 27], [6, 22], [0, 28], [-6, 22], [-17, 27]], '#5e1620');
  if (cls === 'brute') limb(10, -6, 24, -26, 6, '#6e4f2c');

  // Torso: trapezoid coat (robe flares to the feet), belt, trim stripe.
  const tw = 12 * wide;
  poly([[-tw, -8], [tw, -8], [tw + (robe ? 7 : 2), robe ? 27 : 15],
        [-tw - (robe ? 7 : 2), robe ? 27 : 15]], st.coat);
  ctx.fillStyle = st.trim; ctx.fillRect(-2, -8, 4, robe ? 32 : 20);
  if (!robe) { ctx.fillStyle = '#3a2a1a'; ctx.fillRect(-tw - 1, 8, (tw + 1) * 2, 5); }
  if (robe) {  // wave hem
    ctx.strokeStyle = st.trim; ctx.lineWidth = 3; ctx.beginPath();
    for (let i = 0; i <= 4; i++) {
      const x = -16 + i * 8, y = 21 + (i % 2 ? -3 : 3);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  if (cls === 'brute') {  // bare chest V + big belt buckle
    poly([[-9, -8], [9, -8], [0, 4]], st.skin);
    ctx.fillStyle = '#f2c14e'; ctx.fillRect(-5, 7, 10, 7);
    ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.strokeRect(-5, 7, 10, 7);
  }
  if (cls === 'captain') {  // gold epaulettes + star badge
    circ(-13, -8, 5, st.trim); circ(13, -8, 5, st.trim);
    ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('★', 0, 2); ctx.textAlign = 'left';
  }
  if (cls === 'runner') poly([[8, 6], [19, 9], [17, 19], [7, 16]], '#8a6a3b'); // satchel
  if (cls === 'slinger') circ(-13, 13, 6, '#8a6a3b');                          // stone pouch

  // Arms (sleeve then hand), posed per class below with the weapon.
  const armW = cls === 'brute' ? 10 : 7;
  if (cls === 'slinger') { limb(-10, -4, -17, 8, armW, st.coat); limb(10, -4, 19, -18, armW, st.coat); }
  else if (cls === 'brute') { limb(-15, -4, -22, 10, armW, st.skin); limb(15, -4, 21, -14, armW, st.skin); }
  else if (cls === 'crane') { limb(-10, -4, -4, 4, armW, st.coat); limb(10, -4, 20, -2, armW, st.coat); }
  else { limb(-tw + 1, -4, -tw - 6, 8, armW, st.coat); limb(tw - 1, -4, tw + 6, 8, armW, st.coat); }
  circ(-tw - 6, 9, 3.6, st.skin, 1.5);
  if (cls !== 'slinger' && cls !== 'brute') circ(tw + 6, 9, 3.6, st.skin, 1.5);

  // Head + face.
  const hr = cls === 'brute' ? 11.5 : 10;
  circ(0, -18, hr, st.skin);
  ctx.fillStyle = '#1c2433';
  ctx.beginPath(); ctx.arc(-3.6, -18, 1.5, 0, 7); ctx.arc(3.6, -18, 1.5, 0, 7); ctx.fill();
  ctx.strokeStyle = '#8a5a3b'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0, -13.5, 3.4, 0.25, Math.PI - 0.25); ctx.stroke();
  if (cls === 'brute') poly([[-8, -12], [8, -12], [5, -3], [-5, -3]], '#4a3423'); // beard

  // Hats / hair — the fastest class tell after the weapon.
  if (cls === 'guard') {            // steel helm + cyan plume
    ctx.beginPath(); ctx.arc(0, -19, 11, Math.PI, 0); ctx.closePath();
    ctx.fillStyle = '#b9c9d9'; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#8fa9c4'; ctx.fillRect(-11, -21, 22, 4);
    poly([[-3, -29], [7, -34], [4, -27], [-1, -26]], '#38bdf8', 1.5);
  } else if (cls === 'net' || cls === 'crane') {  // hood
    ctx.beginPath(); ctx.arc(0, -18, 12.5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(9, -9); ctx.lineTo(-9, -9); ctx.closePath();
    ctx.fillStyle = cls === 'net' ? '#0a5c66' : '#14532d'; ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.stroke();
    circ(0, -18, 8.6, st.skin, 0);
    ctx.fillStyle = '#1c2433';
    ctx.beginPath(); ctx.arc(-3.2, -18, 1.4, 0, 7); ctx.arc(3.2, -18, 1.4, 0, 7); ctx.fill();
  } else if (cls === 'tide') {      // tall bent wave-hat
    poly([[-12, -24], [12, -24], [3, -44], [13, -40], [6, -33]], '#1d3a8f');
    ctx.fillStyle = '#16306e'; ctx.fillRect(-13, -26, 26, 5);
    circ(12, -40, 3.4, '#7fd4ff', 1.2);
  } else if (cls === 'runner') {    // red bandana + tails
    ctx.beginPath(); ctx.arc(0, -19, 10.5, Math.PI, 0); ctx.closePath();
    ctx.fillStyle = '#d63a2a'; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.stroke();
    poly([[9, -24], [19, -19], [10, -16]], '#d63a2a', 1.5);
    circ(0, -25, 2.6, '#ffd34d', 1);
  } else if (cls === 'slinger') {   // flat cap
    poly([[-11, -24], [11, -24], [8, -30], [-8, -30]], '#6d2a2e');
    ctx.fillStyle = '#572226'; ctx.fillRect(4, -25, 12, 3.5);
  } else if (cls === 'captain') {   // tricorn, gold trim
    poly([[-17, -24], [-6, -34], [6, -34], [17, -24], [8, -21], [-8, -21]], '#241d33');
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-16, -24.5); ctx.quadraticCurveTo(0, -19, 16, -24.5); ctx.stroke();
    circ(0, -27, 3, '#f2c14e', 1);
  }

  // Weapons — drawn last, in front of the body.
  if (cls === 'guard') {            // kite shield + spear
    limb(19, -26, 19, 26, 3.5, '#6e4f2c');
    poly([[15, -26], [23, -26], [19, -38]], '#d7e5f2', 1.5);
    poly([[-19, -10], [-1, -10], [-2, 12], [-10, 24], [-18, 12]], '#1c6fb8');
    poly([[-15, -6], [-5, -6], [-6, 10], [-10, 18], [-14, 10]], '#2f8fd6', 1.5);
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-10, -4); ctx.lineTo(-10, 14);
    ctx.moveTo(-14, 2); ctx.lineTo(-6, 2); ctx.stroke();
  } else if (cls === 'net') {      // casting net, mesh + weights
    circ(20, 2, 14, 'rgba(210,240,245,.28)');
    ctx.strokeStyle = 'rgba(240,250,252,.95)'; ctx.lineWidth = 1.4;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(20 + i * 6, -10); ctx.lineTo(20 + i * 6, 14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, 2 + i * 6); ctx.lineTo(32, 2 + i * 6); ctx.stroke();
    }
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      circ(20 + Math.cos(a) * 14, 2 + Math.sin(a) * 14, 2.2, '#8fa9c4', 1);
    }
    limb(12, 8, 9, 2, 2.5, '#c9a86a');
  } else if (cls === 'tide') {     // staff with wave orb
    limb(-19, -30, -19, 26, 4, '#4a3a6e');
    circ(-19, -34, 7.5, '#38bdf8');
    ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 2.4; ctx.beginPath();
    ctx.moveTo(-24, -34); ctx.quadraticCurveTo(-21, -39, -19, -34);
    ctx.quadraticCurveTo(-17, -29, -14, -34); ctx.stroke();
  } else if (cls === 'crane') {    // longbow + nocked arrow
    ctx.strokeStyle = '#6e4f2c'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(14, -2, 24, -1.25, 1.25); ctx.stroke();
    const bx = 14 + Math.cos(1.25) * 24, by = Math.sin(1.25) * 24;
    ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(bx, -2 - by); ctx.lineTo(8, -2); ctx.lineTo(bx, -2 + by); ctx.stroke();
    limb(-2, -2, 34, -2, 2.6, '#d8c9a3');
    poly([[34, -5.5], [34, 1.5], [42, -2]], '#d7e5f2', 1.2);
  } else if (cls === 'runner') {   // dagger
    limb(15, 9, 21, 3, 3.5, '#3a2a1a');
    poly([[20, 4], [31, -8], [24, 7]], '#d7e5f2', 1.5);
  } else if (cls === 'brute') {    // spiked club over the shoulder
    circ(21, -15, 4.5, '#d99a6c', 1.5);
    limb(18, -12, 27, -30, 8, '#7a5c36');
    circ(28, -32, 8, '#8a6a3b');
    for (const [x, y] of [[23, -38], [31, -39], [35, -31], [24, -26]])
      poly([[x - 3, y + 3], [x + 3, y + 3], [x, y - 4]], '#c9c9c9', 1);
  } else if (cls === 'slinger') {  // whirling sling + stone
    circ(19, -19, 3.8, st.skin, 1.5);
    ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(19, -19); ctx.lineTo(30, -34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(19, -19); ctx.lineTo(12, -36); ctx.stroke();
    circ(21, -37, 5.5, '#9aa3ad');
  } else if (cls === 'captain') {  // curved cutlass
    limb(15, 9, 20, 4, 3.5, '#3a2a1a');
    ctx.beginPath();
    ctx.moveTo(19, 5); ctx.quadraticCurveTo(34, -4, 36, -20);
    ctx.quadraticCurveTo(28, -6, 22, 8); ctx.closePath();
    ctx.fillStyle = '#d7e5f2'; ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 1.8; ctx.stroke();
    circ(19, 7, 3.4, '#f2c14e', 1.2);
  }
  ctx.restore();
}

function drawUnit(ctx, u) {
  const C = TL.COLORS, cx = TL.tileCX(u.x), cy = TL.tileCY(u.y) - 2;
  const mine = u.side === 'player';
  const done = mine && u.hasActed && TL.state.phase === 'player';
  ctx.save();
  if (done) ctx.globalAlpha = 0.55;
  // ground shadow + side ring: blue ring = warden, red ring = smuggler
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 27, 25, 7.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = mine ? 'rgba(63,169,245,.30)' : 'rgba(240,86,74,.32)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 26, 27, 9, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = u.cls === 'captain' ? C.gold : (mine ? '#7cc7ff' : '#ff9d94');
  ctx.lineWidth = u.cls === 'captain' ? 4 : 3;
  ctx.beginPath(); ctx.ellipse(cx, cy + 26, 27, 9, 0, 0, 7); ctx.stroke();
  drawSprite(ctx, u.cls, cx, cy, 1);
  // HP bar + number
  const bw = 52, bx = cx - bw / 2, by = cy + 31;
  ctx.fillStyle = 'rgba(8,14,24,.85)';
  rr(ctx, bx - 2, by - 2, bw + 4, 13, 4); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? C.good : frac > 0.25 ? C.gold : C.bad;
  if (frac > 0) { rr(ctx, bx, by, bw * frac, 9, 3); ctx.fill(); }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(u.hp + '/' + u.maxHp, cx, by + 8.5);
  // status badges
  if (u.slowed) {
    ctx.fillStyle = '#1d6fb8';
    ctx.beginPath(); ctx.arc(cx + 24, cy - 26, 10, 0, 7); ctx.fill();
    ctx.strokeStyle = '#bfe9ff'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('~', cx + 24, cy - 22);
  }
  if (done) {
    ctx.fillStyle = '#2e7d46';
    ctx.beginPath(); ctx.arc(cx + 24, cy - 26, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('✓', cx + 24, cy - 22);
  }
  ctx.restore();
  if (TL.state.selected && TL.state.selected.id === u.id) {
    ctx.strokeStyle = C.gold; ctx.lineWidth = 3.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath(); ctx.arc(cx, cy - 2, 35, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.textAlign = 'left';
}

function drawAim(ctx) {
  const a = TL.aim;
  ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3.5; ctx.setLineDash([9, 6]);
  ctx.beginPath();
  ctx.moveTo(TL.tileCX(a.from.x), TL.tileCY(a.from.y) - 4);
  ctx.lineTo(TL.tileCX(a.to.x), TL.tileCY(a.to.y) - 4);
  ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = '#ff5a4d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(TL.tileCX(a.to.x), TL.tileCY(a.to.y) - 4, 33, 0, 7); ctx.stroke();
}

function drawBanner(ctx) {
  if (!TL.banner || Date.now() > TL.banner.until) return;
  const cx = TL.BX + TL.COLS * TL.TILE / 2;
  ctx.fillStyle = 'rgba(8,18,34,.88)';
  rr(ctx, cx - 230, TL.BY + 14, 460, 62, 12); ctx.fill();
  ctx.strokeStyle = TL.COLORS.gold; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff'; ctx.font = 'bold 27px Georgia, serif';
  ctx.fillText(TL.banner.text, cx, TL.BY + 46);
  ctx.fillStyle = TL.COLORS.dim; ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(TL.banner.sub, cx, TL.BY + 67);
  ctx.textAlign = 'left';
}

function drawFloats(ctx) {
  const now = Date.now();
  if (!TL.shot) TL.floats = TL.floats.filter((f) => now - f.born < TL.FLOAT_MS);
  ctx.textAlign = 'center';
  for (const f of TL.floats) {
    const age = TL.shot ? 260 : now - f.born;  // staged shots freeze floats mid-rise
    if (age < 0) continue;                       // staggered, not born yet
    const t = age / TL.FLOAT_MS;                 // 0..1 over ~0.9 s
    const rise = (1 - (1 - t) * (1 - t)) * 42;   // ease-out climb
    ctx.globalAlpha = t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45;
    ctx.font = 'bold ' + Math.round(26 - 5 * t) + 'px system-ui, sans-serif';
    ctx.lineWidth = 4.5; ctx.strokeStyle = 'rgba(0,0,0,.78)';
    const x = TL.tileCX(f.x), y = TL.tileCY(f.y) - 36 - rise;
    ctx.strokeText(f.text, x, y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, x, y);
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
}

function panelBox(ctx, y, h) {
  ctx.fillStyle = TL.COLORS.panel;
  rr(ctx, TL.PX, y, TL.PW, h, 12); ctx.fill();
  ctx.strokeStyle = TL.COLORS.panelEdge; ctx.lineWidth = 1.5; ctx.stroke();
}

function drawPanel(ctx) {
  const st = TL.state, C = TL.COLORS, lv = TL.LEVELS[st.levelIdx];
  panelBox(ctx, 14, 692);
  const x = TL.PX + 18, w = TL.PW - 36;
  ctx.textAlign = 'left';
  // Turn / phase line
  ctx.fillStyle = C.ink; ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText(lv.name, x, 44);
  const phaseTxt = st.over ? (st.over === 'win' ? 'VICTORY' : 'DEFEAT')
    : st.phase === 'player' ? 'YOUR TURN' : 'ENEMY TURN';
  ctx.font = 'bold 14px system-ui, sans-serif';
  const pw = ctx.measureText(phaseTxt).width + 22;
  ctx.fillStyle = st.phase === 'player' && !st.over ? '#1c6fb8' : '#b02e26';
  rr(ctx, TL.PX + TL.PW - 18 - pw, 24, pw, 26, 13); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
  ctx.fillText(phaseTxt, TL.PX + TL.PW - 18 - pw / 2, 42);
  ctx.textAlign = 'left';
  ctx.fillStyle = C.dim; ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Turn ' + st.turn + '  ·  Wardens ' + TL.alive('player').length +
    '  vs  Smugglers ' + TL.alive('enemy').length, x, 68);
  if (TL.showThreat) {
    ctx.fillStyle = '#e879f9'; ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('Enemy threat shown', x + w, 68);
    ctx.textAlign = 'left';
  }

  drawTideGauge(ctx, x, 80, w);
  drawUnitCard(ctx, x, 196, w);
  drawForecast(ctx, x, 322, w);
  drawButtons(ctx, x, 440, w);
  drawRoster(ctx, x, 494, w);
  drawLog(ctx, x, 626, w);
}

function drawTideGauge(ctx, x, y, w) {
  const C = TL.COLORS, tide = TL.tide();
  ctx.fillStyle = C.card; rr(ctx, x, y, w, 104, 10); ctx.fill();
  ctx.strokeStyle = C.panelEdge; ctx.stroke();
  ctx.fillStyle = C.gold; ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('🌊 TIDE GAUGE', x + 12, y + 21);
  ctx.fillStyle = '#7fd4ff'; ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(tide.label.toUpperCase(), x + w - 12, y + 21);
  ctx.textAlign = 'left';
  const segW = (w - 24 - 18) / 4;
  TL.TIDE_PHASES.forEach((p, i) => {
    const sx = x + 12 + i * (segW + 6), sy = y + 30, sh = 44;
    ctx.fillStyle = '#0b1c30'; rr(ctx, sx, sy, segW, sh, 6); ctx.fill();
    const fh = sh * p.level;
    const grad = ctx.createLinearGradient(0, sy + sh - fh, 0, sy + sh);
    grad.addColorStop(0, '#4db8e8'); grad.addColorStop(1, '#1d6fb8');
    ctx.fillStyle = grad;
    rr(ctx, sx + 2, sy + sh - fh, segW - 4, fh - 2, 4); ctx.fill();
    ctx.strokeStyle = i === TL.state.tideIdx ? C.gold : 'rgba(255,255,255,.18)';
    ctx.lineWidth = i === TL.state.tideIdx ? 3 : 1;
    rr(ctx, sx, sy, segW, sh, 6); ctx.stroke();
    ctx.fillStyle = i === TL.state.tideIdx ? '#fff' : C.faint;
    ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(p.label.replace(' Tide', '').toUpperCase(), sx + segW / 2, sy + sh + 15);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = tide.id === 'rising' ? '#ffb35c' : C.dim;
  ctx.font = 'bold 12.5px system-ui, sans-serif';
  ctx.fillText((tide.id === 'rising' ? '⚠ ' : '') + tide.note +
    '  (shifts every 2 turns)', x + 12, y + 98);
}

function drawUnitCard(ctx, x, y, w) {
  const C = TL.COLORS, sel = TL.state.selected;
  ctx.fillStyle = C.card; rr(ctx, x, y, w, 114, 10); ctx.fill();
  ctx.strokeStyle = C.panelEdge; ctx.stroke();
  if (!sel) {
    ctx.fillStyle = C.ink; ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('Select a harbor warden', x + 14, y + 30);
    ctx.fillStyle = C.dim; ctx.font = '13.5px system-ui, sans-serif';
    ctx.fillText('Cyan tiles = move range · red brackets = attack range.', x + 14, y + 54);
    ctx.fillText('Roofs give +2 DEF and +1 range. Cargo cover +1 DEF.', x + 14, y + 74);
    ctx.fillText('Watch the gauge: Low Market floods at High Tide!', x + 14, y + 94);
    return;
  }
  const mine = sel.side === 'player';
  ctx.fillStyle = mine ? 'rgba(63,169,245,.22)' : 'rgba(240,86,74,.22)';
  ctx.beginPath(); ctx.arc(x + 34, y + 34, 27, 0, 7); ctx.fill();
  ctx.strokeStyle = mine ? '#7cc7ff' : '#ff9d94'; ctx.lineWidth = 2.5; ctx.stroke();
  drawSprite(ctx, sel.cls, x + 34, y + 36, 0.72);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText(sel.name, x + 70, y + 32);
  ctx.fillStyle = C.dim; ctx.font = '12.5px system-ui, sans-serif';
  const ter = TL.terrainAt(sel.x, sel.y);
  ctx.fillText((mine ? 'Harbor Warden' : 'Smuggler') + ' · on ' + ter.name +
    (TL.isFlooded(sel.x, sel.y) ? ' (FLOODED)' : ''), x + 70, y + 51);
  // HP bar
  const bw = w - 28, frac = Math.max(0, sel.hp / sel.maxHp);
  ctx.fillStyle = '#0b1c30'; rr(ctx, x + 14, y + 62, bw, 14, 5); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? C.good : frac > 0.25 ? C.gold : C.bad;
  if (frac > 0) { rr(ctx, x + 14, y + 62, bw * frac, 14, 5); ctx.fill(); }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 11.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HP ' + sel.hp + ' / ' + sel.maxHp, x + w / 2, y + 73);
  ctx.textAlign = 'left';
  ctx.fillStyle = C.ink; ctx.font = 'bold 14px system-ui, sans-serif';
  const status = sel.hasActed ? 'Done' : sel.hasMoved ? 'Moved — may attack' : 'Ready';
  ctx.fillText('ATK ' + sel.atk + '   RNG ' + sel.rMin + '–' + TL.effRMax(sel) +
    '   MOVE ' + TL.effMove(sel) + (sel.slowed ? ' (netted)' : '') +
    '   DEF ' + TL.defenseOf(sel) + '   · ' + status, x + 14, y + 94);
  ctx.fillStyle = C.dim; ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(TL.CLASS_INFO[sel.cls].trait, x + 14, y + 110);
}

function drawForecast(ctx, x, y, w) {
  const C = TL.COLORS, st = TL.state, sel = st.selected;
  const target = TL.hoverTarget || null;
  ctx.fillStyle = '#1d2c1e'; rr(ctx, x, y, w, 106, 10); ctx.fill();
  ctx.strokeStyle = target ? C.gold : 'rgba(255,255,255,.14)';
  ctx.lineWidth = target ? 2.5 : 1.5; ctx.stroke();
  ctx.fillStyle = C.gold; ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('⚔ COMBAT FORECAST', x + 12, y + 22);
  if (!sel || !target) {
    ctx.fillStyle = C.dim; ctx.font = '13.5px system-ui, sans-serif';
    ctx.fillText(sel ? 'Hover a red foe to preview the exchange.'
                     : 'Select a warden, then hover a foe in range.', x + 12, y + 48);
    ctx.fillText('Damage rolls ±1. Foes counter if you stay in their range.', x + 12, y + 70);
    ctx.fillText('Defeat every smuggler to clear the harbor.', x + 12, y + 92);
    return;
  }
  const f = TL.forecast(sel, target);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(sel.name + '  →  ' + target.name, x + 12, y + 48);
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = '#ffe08a';
  ctx.fillText('DMG ' + f.lo + '–' + f.hi, x + 12, y + 74);
  ctx.fillStyle = f.ko > 0 ? '#ff9d94' : C.dim;
  ctx.fillText('KO ' + Math.round(f.ko * 100) + '%', x + 150, y + 74);
  ctx.fillStyle = C.dim;
  ctx.fillText(f.counter ? 'Counter ' + f.counter.lo + '–' + f.counter.hi : 'No counter',
    x + 250, y + 74);
  ctx.font = '12.5px system-ui, sans-serif'; ctx.fillStyle = C.dim;
  const notes = [];
  if (sel.cls === 'net') notes.push('Net: target -2 Move');
  if (sel.cls === 'tide') notes.push('Wave: shoves target back');
  if (sel.cls === 'crane' && st.grid[sel.y][sel.x] === 'H') notes.push('Roof bonus +3 DMG');
  notes.push('Target DEF ' + TL.defenseOf(target) + ' (' + TL.terrainAt(target.x, target.y).name + ')');
  ctx.fillText(notes.join(' · '), x + 12, y + 96);
}

function drawButtons(ctx, x, y, w) {
  const st = TL.state, C = TL.COLORS;
  const defs = [
    { id: 'end', label: '⏭ End Turn', color: '#1c6fb8',
      enabled: st.phase === 'player' && !st.over && !TL.busy },
    { id: 'wait', label: '✋ Wait', color: '#3d5a80',
      enabled: !!(st.selected && st.phase === 'player' && !st.selected.hasActed && !st.over) },
    { id: 'threat', label: '⚠ Threat', color: TL.showThreat ? '#a21caf' : '#6d2a7a',
      enabled: !st.over },
    { id: 'restart', label: '↻ Restart', color: '#5a4a3d', enabled: true },
  ];
  const bw = (w - 24) / 4;
  defs.forEach((b, i) => {
    const bx = x + i * (bw + 8);
    ctx.globalAlpha = b.enabled ? 1 : 0.4;
    ctx.fillStyle = b.color; rr(ctx, bx, y, bw, 42, 9); ctx.fill();
    const active = b.id === 'threat' && TL.showThreat;
    ctx.strokeStyle = active ? '#f0abfc' : 'rgba(255,255,255,.35)';
    ctx.lineWidth = active ? 2.5 : 1.5; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText(b.label, bx + bw / 2, y + 27);
    ctx.textAlign = 'left'; ctx.globalAlpha = 1;
    TL.buttons.push({ id: b.id, x: bx, y, w: bw, h: 42, enabled: b.enabled });
  });
}

function drawRoster(ctx, x, y, w) {
  const C = TL.COLORS;
  const colW = (w - 14) / 2;
  const groups = [
    { title: 'WARDENS', units: TL.state.units.filter((u) => u.side === 'player'), color: C.player },
    { title: 'SMUGGLERS', units: TL.state.units.filter((u) => u.side === 'enemy'), color: C.enemy },
  ];
  groups.forEach((g, gi) => {
    const gx = x + gi * (colW + 14);
    ctx.fillStyle = g.color; ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(g.title, gx, y + 12);
    g.units.forEach((u, i) => {
      const ry = y + 20 + i * 17;
      ctx.globalAlpha = u.hp > 0 ? 1 : 0.35;
      ctx.fillStyle = u.side === 'player' ? 'rgba(63,169,245,.25)' : 'rgba(240,86,74,.25)';
      ctx.beginPath(); ctx.arc(gx + 9, ry + 6, 8.5, 0, 7); ctx.fill();
      drawSprite(ctx, u.cls, gx + 9, ry + 7, 0.24);
      ctx.fillStyle = C.ink; ctx.font = '12px system-ui, sans-serif';
      const short = u.name.replace('Harbor ', '').replace('Captain ', 'Capt. ');
      ctx.fillText(short + (u.slowed && u.hp > 0 ? ' ~' : '') +
        (u.hasActed && u.side === 'player' && u.hp > 0 ? ' ✓' : ''), gx + 20, ry + 9);
      ctx.fillStyle = '#0b1c30';
      rr(ctx, gx + colW - 62, ry, 40, 8, 3); ctx.fill();
      const frac = Math.max(0, u.hp / u.maxHp);
      ctx.fillStyle = frac > 0.5 ? C.good : frac > 0.25 ? C.gold : C.bad;
      if (frac > 0) { rr(ctx, gx + colW - 62, ry, 40 * frac, 8, 3); ctx.fill(); }
      ctx.fillStyle = C.dim; ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText(String(u.hp), gx + colW - 18, ry + 9);
      ctx.globalAlpha = 1;
    });
  });
}

function drawLog(ctx, x, y, w) {
  const C = TL.COLORS;
  ctx.fillStyle = C.faint; ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('HARBOR LOG', x, y);
  ctx.font = '12.5px system-ui, sans-serif';
  const lines = TL.state.log.slice(-4);
  lines.forEach((l, i) => {
    ctx.fillStyle = i === lines.length - 1 ? C.ink : C.dim;
    let s = l;
    while (ctx.measureText(s).width > w && s.length > 4) s = s.slice(0, -2);
    if (s !== l) s = s.slice(0, -1) + '…';
    ctx.fillText(s, x, y + 18 + i * 16);
  });
}

function drawEndOverlay(ctx) {
  const st = TL.state, C = TL.COLORS;
  const bw = TL.COLS * TL.TILE, bh = TL.ROWS * TL.TILE;
  ctx.fillStyle = 'rgba(6,14,26,.62)';
  rr(ctx, TL.BX - 10, TL.BY - 10, bw + 20, bh + 20, 14); ctx.fill();
  const cx = TL.BX + bw / 2, cy = TL.BY + bh / 2;
  ctx.fillStyle = 'rgba(10,24,44,.95)';
  rr(ctx, cx - 260, cy - 130, 520, 260, 16); ctx.fill();
  ctx.strokeStyle = st.over === 'win' ? C.gold : C.enemy; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = st.over === 'win' ? C.gold : '#ff9d94';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(st.over === 'win' ? '⚓ HARBOR CLEAR!' : 'PIER LOST...', cx, cy - 62);
  ctx.fillStyle = C.ink; ctx.font = '17px system-ui, sans-serif';
  const survivors = TL.alive('player').length;
  if (st.over === 'win') {
    ctx.fillText(TL.LEVELS[st.levelIdx].name + ' is safe again.', cx, cy - 26);
    ctx.fillText('Cleared in ' + st.turn + ' turns · ' + survivors + '/4 wardens standing', cx, cy + 2);
    ctx.fillStyle = C.dim; ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Wardens recover half their wounds before the next harbor.', cx, cy + 28);
  } else {
    ctx.fillText('The smugglers keep ' + TL.LEVELS[st.levelIdx].name + ' tonight.', cx, cy - 26);
    ctx.fillText('Fell on turn ' + st.turn + ' · ' + TL.alive('enemy').length + ' smugglers remain', cx, cy + 2);
    ctx.fillStyle = C.dim; ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Tip: hold roofs and bridges, and never end a turn on Low Market at Rising tide.', cx, cy + 28);
  }
  const last = st.levelIdx >= TL.LEVELS.length - 1;
  const label = st.over === 'win' ? (last ? '▶ Play Again' : '▶ Next Harbor') : '↻ Retry Harbor';
  ctx.fillStyle = st.over === 'win' ? '#1c7a3d' : '#b02e26';
  rr(ctx, cx - 130, cy + 52, 260, 52, 11); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(label, cx, cy + 86);
  TL.buttons.push({ id: 'next', x: cx - 130, y: cy + 52, w: 260, h: 52, enabled: true });
  ctx.textAlign = 'left';
}
