// Smuggler AI: each enemy scores every reachable tile — best damage dealt,
// kills first, avoid counters and flooded ground, prefer roofs and cover —
// then walks there step by step and strikes.
'use strict';

TL.aiPlan = function (u) {
  const reach = TL.reachable(u);
  let best = null;
  for (const node of reach.values()) {
    const probe = Object.assign({}, u, { x: node.x, y: node.y });
    const targets = TL.targetsFrom(u, node.x, node.y);
    const terrainBonus = TL.terrainAt(node.x, node.y).def * 2 +
      (TL.state.grid[node.y][node.x] === 'L' && TL.tide().id === 'rising' ? -14 : 0);
    if (targets.length) {
      for (const t of targets) {
        const f = TL.forecast(probe, t);
        let score = 100 + f.hi * 4 + f.ko * 90 + terrainBonus - node.cost;
        if (f.counter) score -= (f.counter.lo + f.counter.hi) * 1.6;
        if (t.hp <= f.lo) score += 120;              // guaranteed kill
        if (!best || score > best.score) best = { score, dest: node, target: t };
      }
    } else {
      // No shot: close distance to the nearest warden, stay out of the flood.
      const nearest = Math.min(...TL.alive('player').map((p) => TL.dist(probe, p)));
      const score = 40 - nearest * 6 + terrainBonus - node.cost * 0.5;
      if (!best || score > best.score) best = { score, dest: node, target: null };
    }
  }
  return best;
};

// Run the whole enemy phase with step animation, then hand back control.
TL.runEnemyPhase = function (draw, done) {
  const st = TL.state;
  st.phase = 'enemy';
  st.selected = null;
  TL.aim = null;
  TL.busy = true;
  TL.showBanner('Enemy Turn', 'The smugglers move...');
  draw();
  const queue = TL.alive('enemy').slice();
  let i = 0;

  function nextUnit() {
    if (TL.checkEnd() || i >= queue.length) return finish();
    const u = queue[i++];
    if (u.hp <= 0) return nextUnit();
    const plan = TL.aiPlan(u);
    if (!plan) return nextUnit();
    const path = TL.pathTo(TL.reachable(u), plan.dest.x, plan.dest.y);
    let step = 1;
    (function walk() {
      if (step < path.length) {
        u.x = path[step].x; u.y = path[step].y; step++;
        draw();
        setTimeout(walk, 150);
        return;
      }
      setTimeout(() => {
        if (plan.target && plan.target.hp > 0 && TL.inRange(u, plan.target)) {
          TL.aim = { from: { x: u.x, y: u.y }, to: { x: plan.target.x, y: plan.target.y } };
          draw();
          setTimeout(() => {
            TL.log(TL.resolveAttack(u, plan.target));
            TL.aim = null;
            draw();
            setTimeout(nextUnit, 340);
          }, 300);
        } else {
          draw();
          setTimeout(nextUnit, 160);
        }
      }, 120);
    })();
  }

  function finish() {
    TL.busy = false;
    if (TL.checkEnd()) { draw(); return; }
    // A full round just ended: the tide shifts every two rounds.
    st.fullTurns++;
    if (st.fullTurns % 2 === 0) {
      TL.log(TL.advanceTide());
      if (TL.checkEnd()) { draw(); return; }
    }
    st.turn++;
    st.phase = 'player';
    for (const u of st.units) {
      u.hasMoved = false; u.hasActed = false;
      if (u.side === 'player') u.slowed = false;
    }
    // Enemy nets wear off after they have slowed one enemy phase.
    for (const u of TL.alive('enemy')) u.slowed = false;
    TL.showBanner('Turn ' + st.turn + ' — Your Turn', TL.tide().label + ': ' + TL.tide().note);
    TL.log('— Turn ' + st.turn + ' · ' + TL.tide().label + ' —');
    draw();
    if (done) done();
  }

  setTimeout(nextUnit, 620);
};
