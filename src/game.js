/* Bootstrap + main loop + screen flow (prep -> battle -> boon -> result). */
window.OB = window.OB || {};
(function (OB) {
  const D = OB.D, U = OB.U, R = OB.Render, Save = OB.Save;
  const G = (OB.game = { mode: 'boot', battle: null, last: 0, zoom: null, errors: [] });
  const $ = (s) => document.querySelector(s);
  let canvas, ctx;

  G.fit = () => {
    const w = window.innerWidth, h = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    R.resize(canvas, w, h, dpr); ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = false;
    const cs = getComputedStyle(document.documentElement);
    R.safe = { t: parseFloat(cs.getPropertyValue('--sat')) || 0 };
    if (G.mode === 'prep' || G.mode === 'boot') { R.setG(R.gPrep); G.rebuildPrep(); }
    else if (G.battle) R.setG(G.zoom ? R.g : R.gBattle);
    OB.Tree && OB.Tree.open && OB.Tree.layout();
  };
  G.rebuildPrep = () => {
    if (G.mode !== 'prep' && G.mode !== 'boot') return;
    R.setG(R.gPrep); G.battle = new OB.Battle(Save.data, Save.data.stage, R.W, R.H, { prep: true });
  };
  G.toPrep = () => {
    G.mode = 'prep'; G.zoom = null; UI().hideAll(); R.toasts.length = 0; G.rebuildPrep(); UI().refreshPrep(); UI().show('#prep');
    OB.Audio.ui();
  };
  const UI = () => OB.UI;

  G.startRun = () => {
    if (G.mode !== 'prep') return;
    OB.Audio.init(); UI().hideAll(); const a = R.arena();
    G.battle = new OB.Battle(Save.data, Save.data.stage, a.W, a.H);
    G.mode = 'battle'; G.zoom = { steps: [], t: 0 };
    for (let g = R.gPrep; g >= R.gBattle; g--) G.zoom.steps.push(g);   // integer steps only: no fractional scaling
    R.setG(G.zoom.steps[0]); UI().show('#btn-pause'); G.hudHidden = true;
    OB.Save.data.opts && OB.Audio.setOn(Save.data.opts.sound);
  };
  G.pause = () => { if (G.mode !== 'battle' || !G.battle) return; if (G.battle.state !== 'fight' && G.battle.state !== 'intro') return; G.mode = 'paused'; UI().showPause(); };
  G.resume = () => { if (G.mode !== 'paused') return; UI().hide('#pause'); G.mode = 'battle'; };
  G.boonPicked = (b) => { G.battle.pickBoon(b); G.battle.nextWave(); G.mode = 'battle'; };

  G.finish = (kind) => {
    const B = G.battle, s = Save.data, st = B.st; let crown = 0, unlock = 0;
    s.runs++; s.best[B.stage] = Math.max(s.best[B.stage] || 0, kind === 'victory' ? st.waves : Math.max(0, B.wave - 1 + (B.wave > 0 ? 0 : 0)));
    if (kind === 'victory') { crown = 1; s.crowns++; if (s.unlocked < D.STAGES.length && B.stage + 1 >= s.unlocked) { s.unlocked = B.stage + 2; unlock = B.stage + 2; } const sh = 8 * (B.stage + 1); }
    Save.save(true);
    G.mode = 'result'; UI().showResult({ kind, wave: B.wave, max: st.waves, kills: B.run.kills, coins: B.run.coins, shards: B.run.shards, cards: B.run.cards, crown, unlock });
  };

  G.drain = () => {
    const B = G.battle; if (!B) return;
    while (B.ev.length) {
      const e = B.ev.shift();
      if (e.t === 'card') { R.toast((D.EL[e.element].name + ' ' + D.TYPE[e.type].name + ' ' + e.rarity).toUpperCase() + (e.slot >= 0 ? ' >' + (e.slot + 1) : ''), D.RCOL[e.rarity], true); }
      else if (e.t === 'toast') R.toast(e.text, e.c);
      else if (e.t === 'boss') R.toast('BOSS: ' + e.name, '#e0c0ff', true);
      else if (e.t === 'clear') { G.mode = 'boon'; UI().showBoon(e.wave, e.shards); }
      else if (e.t === 'end') { G.finish(e.kind); }
    }
  };

  G.frame = (now) => {
    requestAnimationFrame(G.frame);
    try {
      const dt = Math.min(0.05, (now - G.last) / 1000 || 0.016); G.last = now;
      if (G.mode === 'boot') return;
      const B = G.battle;
      if (G.mode === 'battle' && B) {
        if (G.zoom) { G.zoom.t += dt; const i = Math.min(G.zoom.steps.length - 1, Math.floor(G.zoom.t / 0.09)); R.setG(G.zoom.steps[i]); if (i >= G.zoom.steps.length - 1) { G.zoom = null; R.setG(R.gBattle); } }
        B.update(dt); G.drain();
      } else if (B) { B.update(G.mode === 'paused' || G.mode === 'boon' ? 0 : dt * 0.6); if (B.prep) B.t += 0; }
      if (B) R.draw(ctx, B, { safeT: R.safe && R.safe.t });
    } catch (err) { G.errors.push(String(err && err.stack || err)); if (G.errors.length < 4) console.error(err); }
  };

  G.boot = async () => {
    canvas = $('#game'); Save.load(); OB.Audio.on = Save.data.opts.sound;
    G.fit(); OB.UI.init(G); OB.Input.init(canvas, G);
    await OB.Assets.load((p) => { const i = $('#boot-bar i'); if (i) i.style.width = Math.round(p * 100) + '%'; });
    if (OB.Assets.failed.length) console.warn('assets failed', OB.Assets.failed);
    $('#boot').hidden = true; G.mode = 'prep'; G.toPrep();
    window.addEventListener('resize', () => { clearTimeout(G._rt); G._rt = setTimeout(G.fit, 120); });
    window.addEventListener('orientationchange', () => setTimeout(G.fit, 200));
    document.addEventListener('visibilitychange', () => { if (document.hidden) { Save.save(true); G.pause(); } });
    window.addEventListener('pagehide', () => Save.save(true));
    document.addEventListener('pointerdown', () => OB.Audio.init(), { once: false });
    if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
    requestAnimationFrame(G.frame);
  };
  /* test/debug helpers (used by tools/verify.py) */
  G.debug = () => ({ mode: G.mode, wave: G.battle && G.battle.wave, state: G.battle && G.battle.state, heroes: Save.data.heroes.length, slots: Save.data.slots.slice(), g: R.g, W: R.W, H: R.H, enemies: G.battle && G.battle.enemies.length, failed: OB.Assets.failed.slice(), errors: G.errors.slice(), coins: Save.data.coins, hudHidden: $('#prep').hidden });
  window.addEventListener('error', (e) => G.errors.push(String(e.message)));
  window.addEventListener('DOMContentLoaded', G.boot);
})(window.OB);
