// Deterministic screenshot states: ?shot=cover|attack|tide|win&seed=7 drops
// straight into a staged mid-battle moment, no interaction needed.
'use strict';

function place(cls, x, y, hp) {
  const u = TL.state.units.find((o) => o.cls === cls && o.hp > 0 && !o._placed) ||
            TL.state.units.find((o) => o.cls === cls);
  u._placed = true;
  u.x = x; u.y = y;
  if (hp != null) u.hp = hp;
  return u;
}
function stage(level, turn, tideIdx, phase) {
  TL.startLevel(level, null);
  const st = TL.state;
  st.turn = turn; st.tideIdx = tideIdx; st.phase = phase;
  st.log = [];
  TL.banner = null;
  TL.showThreat = false;   // threat overlay stays off in screenshot states
  return st;
}

TL.applyShot = function (shot) {
  const st = TL.state;
  if (shot === 'cover') {
    // Mid-battle, Rising tide: Netcaster selected, blue move reach, two red
    // foes in net range, forecast up, flood warnings on the market tiles.
    stage(0, 3, 1, 'player');
    place('guard', 2, 4, 22); place('net', 3, 3, 17);
    place('tide', 2, 5, 14); place('crane', 1, 2, 19);
    place('runner', 5, 3, 11); place('slinger', 4, 4, 13);
    place('brute', 7, 3, 27); place('runner', 8, 6, 16);
    st.log = ['— Turn 3 · Rising —', 'Harbor Guard hits Brute for 7.',
              '⚠ Low Market floods next tide shift!'];
    TL.addFloat(7, 3, '-7', '#ffe08a');   // the Guard's hit from the log
    TL.select(st.units.find((u) => u.cls === 'net'));
    TL.hover = { x: 4, y: 4 };
    TL.refreshForecast();
  } else if (shot === 'attack') {
    // Tidecaller lines up the wave on Captain Vex across the bridge.
    stage(2, 4, 3, 'player');
    place('guard', 4, 3, 24); place('net', 3, 2, 15);
    place('tide', 5, 3, 16); place('crane', 2, 6, 19);
    place('captain', 8, 3, 7); place('brute', 7, 4, 21);
    place('slinger', 9, 1, 17); place('runner', 8, 6, 12);
    place('slinger', 9, 6, 17); place('runner', 8, 0, 16);
    st.log = ['— Turn 4 · Falling —', 'Netcaster nets Brute (-2 Move).',
              'Captain Vex is reeling on the roof!'];
    st.units.find((u) => u.cls === 'brute').slowed = true;
    TL.addFloat(8, 3, '-6', '#ffe08a');   // wave damage on Captain Vex
    TL.select(st.units.find((u) => u.cls === 'tide'));
    TL.hover = { x: 8, y: 3 };
    TL.refreshForecast();
  } else if (shot === 'tide') {
    // High tide: the low market is a lake, everyone clings to dock and roof.
    stage(1, 5, 2, 'enemy');
    place('guard', 0, 3, 21); place('net', 0, 2, 18);
    place('tide', 0, 5, 15); place('crane', 1, 1, 19);
    place('runner', 9, 1, 10); place('slinger', 9, 3, 14);
    place('brute', 9, 4, 25); place('runner', 7, 6, 13);
    place('slinger', 9, 6, 17);
    st.log = ['Tide shifts: High Tide.', 'Runner is caught by the flood (-3 HP).',
              'Low Market is under water.'];
    TL.addFloat(7, 6, '-3', '#9fd8f5');   // flood damage on the Runner
    TL.select(st.units.find((u) => u.cls === 'guard'));
    TL.banner = { text: 'Enemy Turn', sub: 'High Tide — the market is a lake',
                  until: Date.now() + 60000 };
  } else if (shot === 'win') {
    stage(0, 6, 3, 'player');
    place('guard', 6, 3, 18); place('net', 5, 4, 12);
    place('tide', 4, 5, 14); place('crane', 5, 2, 19);
    for (const u of st.units) if (u.side === 'enemy') u.hp = 0;
    st.over = 'win';
    st.log = ['Slinger is down!', 'The harbor is clear. Ledger balanced!'];
    TL.select(st.units.find((u) => u.cls === 'guard'));
  }
};
