// The tide cycle: Low -> Rising -> High -> Falling, one step every two full
// turns. At High the low-market tiles flood: impassable, and anyone caught
// standing in them takes flood damage when the water arrives.
'use strict';
TL.TIDE_PHASES = [
  { id: 'low',     label: 'Low Tide',  level: 0.18, note: 'Market tiles are dry.' },
  { id: 'rising',  label: 'Rising',    level: 0.45, note: 'Low Market floods next shift!' },
  { id: 'high',    label: 'High Tide', level: 0.92, note: 'Low Market is under water.' },
  { id: 'falling', label: 'Falling',   level: 0.6,  note: 'Water is draining away.' },
];
TL.FLOOD_DAMAGE = 3;

TL.tide = () => TL.TIDE_PHASES[TL.state.tideIdx];
TL.isFlooded = (x, y) => TL.tide().id === 'high' && TL.state.grid[y][x] === 'L';
TL.willFlood = (x, y) => TL.tide().id === 'rising' && TL.state.grid[y][x] === 'L';

// Advance one tide step; returns log lines (flood damage applied here).
TL.advanceTide = function () {
  const st = TL.state;
  st.tideIdx = (st.tideIdx + 1) % TL.TIDE_PHASES.length;
  const lines = ['Tide shifts: ' + TL.tide().label + '.'];
  if (TL.tide().id === 'high') {
    for (const u of st.units) {
      if (u.hp > 0 && st.grid[u.y][u.x] === 'L') {
        u.hp -= TL.FLOOD_DAMAGE;
        TL.addFloat(u.x, u.y, '-' + TL.FLOOD_DAMAGE, '#7fd4ff');
        lines.push(TL.unitName(u) + ' is caught by the flood (-' + TL.FLOOD_DAMAGE + ' HP).');
        if (u.hp <= 0) { u.hp = 0; lines.push(TL.unitName(u) + ' is swept away!'); }
      }
    }
  }
  TL.showBanner(TL.tide().label, TL.tide().note);
  return lines;
};
