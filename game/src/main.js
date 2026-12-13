// Boot: read ?seed= / ?shot=, wire input, run the render loop.
'use strict';
(function () {
  const params = new URLSearchParams(location.search);
  const seed = parseInt(params.get('seed') || '7', 10);
  TL.shot = params.get('shot');
  TL.state = {
    rng: TL.makeRng(Number.isFinite(seed) ? seed : 7),
    levelIdx: 0, grid: [], units: [], turn: 1, phase: 'player',
    tideIdx: 0, fullTurns: 0, selected: null, over: null, log: [],
  };
  TL.startLevel(0, null);
  if (TL.shot) TL.applyShot(TL.shot);

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const draw = () => TL.draw(ctx);

  function toGame(ev) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - r.left) * TL.W / r.width,
      y: (ev.clientY - r.top) * TL.H / r.height,
    };
  }
  canvas.addEventListener('pointermove', (ev) => {
    const p = toGame(ev);
    const tx = Math.floor((p.x - TL.BX) / TL.TILE);
    const ty = Math.floor((p.y - TL.BY) / TL.TILE);
    TL.hover = TL.inBoard(tx, ty) ? { x: tx, y: ty } : null;
    if (TL.hover) TL.cursor = TL.hover;
    TL.refreshForecast();
  });
  canvas.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    const p = toGame(ev);
    TL.handleClick(p.x, p.y, draw);
  });
  window.addEventListener('keydown', (ev) => TL.handleKey(ev, draw));

  // Continuous loop keeps banners, floats and the aim line alive; the game
  // state itself only changes on input or during the enemy phase.
  (function frame() {
    draw();
    requestAnimationFrame(frame);
  })();
})();
