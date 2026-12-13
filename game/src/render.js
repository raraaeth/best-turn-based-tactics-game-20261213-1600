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
  ctx.fillStyle = C.gold; ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('⚓ TIDEBOUND LEDGER', 28, 42);
  ctx.fillStyle = C.dim; ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Harbor ' + (st.levelIdx + 1) + '/3 · ' + lv.name + ' — ' + lv.sub, 28, 66);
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
  ctx.fillText('Click a warden → blue tiles move · red foe attacks · Arrows+Enter · E = End Turn · T = Threat · Esc = cancel', 28, 706);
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

function drawHighlights(ctx) {
  const st = TL.state, T = TL.TILE, sel = st.selected;
  if (!sel || sel.hp <= 0 || st.phase !== 'player' || sel.hasActed || st.over) return;
  if (!sel.hasMoved) {
    for (const node of TL.reachable(sel).values()) {
      if (node.x === sel.x && node.y === sel.y) continue;
      ctx.fillStyle = TL.COLORS.move;
      rr(ctx, TL.BX + node.x * T + 3, TL.BY + node.y * T + 3, T - 6, T - 6, 9); ctx.fill();
      ctx.strokeStyle = 'rgba(140,210,255,.85)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath(); ctx.arc(TL.tileCX(node.x), TL.tileCY(node.y), 3, 0, 7); ctx.fill();
    }
  }
  for (const t of TL.targetsFrom(sel, sel.x, sel.y)) {
    ctx.fillStyle = TL.COLORS.attack;
    rr(ctx, TL.BX + t.x * T + 3, TL.BY + t.y * T + 3, T - 6, T - 6, 9); ctx.fill();
    ctx.strokeStyle = '#ff8a7d'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚔', TL.tileCX(t.x), TL.BY + t.y * T + 17);
    ctx.textAlign = 'left';
  }
}

function drawUnit(ctx, u) {
  const C = TL.COLORS, cx = TL.tileCX(u.x), cy = TL.tileCY(u.y) - 4;
  const mine = u.side === 'player';
  const done = mine && u.hasActed && TL.state.phase === 'player';
  ctx.save();
  if (done) ctx.globalAlpha = 0.55;
  // shadow + token
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 25, 24, 7, 0, 0, 7); ctx.fill();
  const grad = ctx.createRadialGradient(cx - 8, cy - 10, 4, cx, cy, 27);
  grad.addColorStop(0, mine ? '#7cc7ff' : '#ff9d94');
  grad.addColorStop(1, mine ? C.playerDark : C.enemyDark);
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, 25, 0, 7); ctx.fill();
  ctx.lineWidth = u.cls === 'captain' ? 4.5 : 3.5;
  ctx.strokeStyle = u.cls === 'captain' ? C.gold : (mine ? '#cfeaff' : '#ffd2cc');
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 23px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(u.glyph, cx, cy + 1);
  ctx.textBaseline = 'alphabetic';
  // HP bar + number
  const bw = 52, bx = cx - bw / 2, by = cy + 28;
  ctx.fillStyle = 'rgba(8,14,24,.85)';
  rr(ctx, bx - 2, by - 2, bw + 4, 13, 4); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? C.good : frac > 0.25 ? C.gold : C.bad;
  if (frac > 0) { rr(ctx, bx, by, bw * frac, 9, 3); ctx.fill(); }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.fillText(u.hp + '/' + u.maxHp, cx, by + 8.5);
  // status badges
  if (u.slowed) {
    ctx.fillStyle = '#1d6fb8';
    ctx.beginPath(); ctx.arc(cx + 21, cy - 20, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('~', cx + 21, cy - 16);
  }
  if (done) {
    ctx.fillStyle = '#2e7d46';
    ctx.beginPath(); ctx.arc(cx + 21, cy - 20, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('✓', cx + 21, cy - 16);
  }
  ctx.restore();
  if (TL.state.selected && TL.state.selected.id === u.id) {
    ctx.strokeStyle = C.gold; ctx.lineWidth = 3.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath(); ctx.arc(cx, cy, 31, 0, 7); ctx.stroke();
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
  TL.floats = TL.floats.filter((f) => now - f.born < TL.FLOAT_MS);
  ctx.textAlign = 'center';
  for (const f of TL.floats) {
    const age = now - f.born;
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
    ctx.fillText('Blue tiles = move · Red foe = attack in range.', x + 14, y + 54);
    ctx.fillText('Roofs give +2 DEF and +1 range. Cargo cover +1 DEF.', x + 14, y + 74);
    ctx.fillText('Watch the gauge: Low Market floods at High Tide!', x + 14, y + 94);
    return;
  }
  const mine = sel.side === 'player';
  ctx.fillStyle = mine ? C.playerDark : C.enemyDark;
  ctx.beginPath(); ctx.arc(x + 34, y + 36, 24, 0, 7); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.fillText(sel.glyph, x + 34, y + 44);
  ctx.textAlign = 'left';
  ctx.font = 'bold 19px system-ui, sans-serif';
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
      ctx.fillStyle = u.side === 'player' ? C.playerDark : C.enemyDark;
      ctx.beginPath(); ctx.arc(gx + 8, ry + 5, 7.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 9.5px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.fillText(u.glyph, gx + 8, ry + 8.5);
      ctx.textAlign = 'left';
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
