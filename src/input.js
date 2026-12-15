/* Pointer / keyboard input. Touch supports a vertical offset (finger below the circle) or direct touch; double-tap (<=320ms) / right-click / Space = BURST. */
window.OB = window.OB || {};
(function (OB) {
  const I = (OB.Input = { lastTap: 0, lastX: 0, lastY: 0, offsetCss: 46 });
  I.init = (canvas, game) => {
    const R = OB.Render;
    const toWorld = (ev) => {
      const B = game.battle; if (!B) return null;
      const rect = canvas.getBoundingClientRect(), d = R.dpr, px = (ev.clientX - rect.left) * d, py = (ev.clientY - rect.top) * d;
      const offx = Math.round(R.W / 2 - B.cx), offy = Math.round(R.H / 2 - B.cy);
      let y = py;
      if (ev.pointerType === 'touch' && OB.Save.data.opts.touch === 'offset') y -= I.offsetCss * d;
      return { x: px / R.g - offx, y: y / R.g - offy };
    };
    const live = () => game.mode === 'battle' && game.battle && (game.battle.state === 'fight' || game.battle.state === 'intro');
    canvas.addEventListener('pointerdown', (ev) => {
      OB.Audio.init(); if (!live()) return;
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
      if (ev.button === 2) { game.battle.burst(); return; }
      const now = performance.now();
      if (now - I.lastTap <= 320 && Math.hypot(ev.clientX - I.lastX, ev.clientY - I.lastY) < 60) { game.battle.burst(); I.lastTap = 0; }
      else I.lastTap = now;
      I.lastX = ev.clientX; I.lastY = ev.clientY;
      const w = toWorld(ev); if (w) game.battle.moveCursor(w.x, w.y);
    });
    canvas.addEventListener('pointermove', (ev) => { if (!live()) return; if (ev.pointerType === 'mouse' || ev.buttons) { const w = toWorld(ev); if (w) game.battle.moveCursor(w.x, w.y); } });
    canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
    window.addEventListener('keydown', (ev) => {
      if (ev.code === 'Space') { ev.preventDefault(); if (live()) game.battle.burst(); }
      if (ev.code === 'Escape' || ev.code === 'KeyP') { if (game.mode === 'battle') game.pause(); else if (game.mode === 'paused') game.resume(); }
    });
  };
})(window.OB);
