/* Canvas renderer: pixel-exact (integer world coords x integer scale g), dark crypt floor, castle + soldiers, ultra-minimal HUD. */
window.OB = window.OB || {};
(function (OB) {
  const U = OB.U, D = OB.D, As = OB.Assets;
  const R = (OB.Render = { g: 3, cw: 0, ch: 0, W: 0, H: 0, dpr: 1, toasts: [], floors: {}, hudS: 2, tip: 0 });

  /* 3x5 pixel font */
  const F = { A: [2, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [3, 4, 4, 4, 3], D: [6, 5, 5, 5, 6], E: [7, 4, 6, 4, 7], F: [7, 4, 6, 4, 4], G: [3, 4, 5, 5, 3], H: [5, 5, 7, 5, 5], I: [7, 2, 2, 2, 7], J: [1, 1, 1, 5, 2], K: [5, 5, 6, 5, 5], L: [4, 4, 4, 4, 7], M: [5, 7, 7, 5, 5], N: [6, 5, 5, 5, 5], O: [2, 5, 5, 5, 2], P: [6, 5, 6, 4, 4], Q: [2, 5, 5, 6, 3], R: [6, 5, 6, 5, 5], S: [3, 4, 2, 1, 6], T: [7, 2, 2, 2, 2], U: [5, 5, 5, 5, 7], V: [5, 5, 5, 5, 2], W: [5, 5, 7, 7, 5], X: [5, 5, 2, 5, 5], Y: [5, 5, 2, 2, 2], Z: [7, 1, 2, 4, 7],
    0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [6, 1, 2, 4, 7], 3: [6, 1, 2, 1, 6], 4: [5, 5, 7, 1, 1], 5: [7, 4, 6, 1, 6], 6: [3, 4, 7, 5, 7], 7: [7, 1, 2, 2, 2], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 6],
    '+': [0, 2, 7, 2, 0], '-': [0, 0, 7, 0, 0], '/': [1, 1, 2, 4, 4], '!': [2, 2, 2, 0, 2], '.': [0, 0, 0, 0, 2], ':': [0, 2, 0, 2, 0], ' ': [0, 0, 0, 0, 0], X: [5, 5, 2, 5, 5], '%': [5, 1, 2, 4, 5], '>': [4, 2, 1, 2, 4], '<': [1, 2, 4, 2, 1] };
  R.textW = (s, k) => String(s).length * 4 * k - k;
  R.text = (ctx, str, x, y, k, col, align, shadow) => {
    str = String(str).toUpperCase(); const w = R.textW(str, k);
    let px = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x); y = Math.round(y);
    const draw = (ox, oy, c) => {
      ctx.fillStyle = c; let cx = px;
      for (const ch of str) { const g = F[ch] || F[' ']; for (let r = 0; r < 5; r++) for (let b = 0; b < 3; b++) if (g[r] & (4 >> b)) ctx.fillRect(cx + b * k + ox, y + r * k + oy, k, k); cx += 4 * k; }
    };
    if (shadow !== false) draw(k, k, '#000000'); draw(0, 0, col);
  };

  R.resize = (canvas, cssW, cssH, dpr) => {
    dpr = dpr || 1; R.dpr = dpr;
    canvas.width = Math.max(1, Math.round(cssW * dpr)); canvas.height = Math.max(1, Math.round(cssH * dpr));
    R.cw = canvas.width; R.ch = canvas.height;
    const land = cssW >= cssH, target = land ? 400 : 250;
    R.gBattle = Math.max(1, Math.round(R.cw / target));
    R.gPrep = R.gBattle + Math.max(1, Math.round(R.gBattle * 0.5));
    R.hudS = Math.max(2, Math.round(dpr * 1.6));
    R.setG(R.gBattle);
  };
  R.setG = (g) => { R.g = g; R.W = Math.ceil(R.cw / g); R.H = Math.ceil(R.ch / g); };
  R.arena = () => ({ W: Math.ceil(R.cw / R.gBattle), H: Math.ceil(R.ch / R.gBattle) });

  /* ---------- baked floor (world resolution, quantised light, vignette, static props) ---------- */
  const TINT = [[1, 0.85, 1.05], [0.8, 0.95, 1.15], [1.1, 1.0, 0.8]];
  R.bakeFloor = (W, H, stage, cx, cy) => {
    const key = W + 'x' + H + 's' + stage + 'c' + cx + ',' + cy;
    if (R.floors[key]) return R.floors[key];
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), im = x.createImageData(W, H), d = im.data, t = TINT[stage] || TINT[0];
    const rad = Math.max(W, H) * 0.55;
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const tx = Math.floor(px / 16), ty = Math.floor(py / 16), lx = px % 16, ly = py % 16;
      const v = U.hash(tx, ty, stage + 3), n = U.hash(px, py, 9);
      let b = 22 + v * 7 + (n < 0.07 ? 5 : 0) - (n > 0.95 ? 4 : 0);
      if (lx === 0 || ly === 0) b -= 8; else if (lx === 1 || ly === 1) b += 2;
      const dd = Math.hypot((px - cx) / 1.35, (py - cy)) / rad, band = Math.max(0, Math.min(4, Math.floor((1 - dd) * 6)));
      let m = 0.42 + band * 0.13;
      const vg = Math.hypot((px - W / 2) / (W / 2), (py - H / 2) / (H / 2)); m *= 1 - Math.max(0, vg - 0.75) * 0.9;
      const i = (py * W + px) * 4;
      d[i] = Math.min(255, b * m * t[0] * 1.15); d[i + 1] = Math.min(255, b * m * t[1] * 0.95); d[i + 2] = Math.min(255, b * m * t[2] * 1.05); d[i + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    /* static decor (kept away from the castle, dimmed so projectiles & coins stand out) */
    const decor = ['candles', 'rubble', 'rune_tiles', 'barricades', 'wall_spikes', 'floor_spikes', 'totems', 'obelisks'];
    let placed = 0;
    for (let i = 0; i < 60 && placed < 14; i++) {
      const px = Math.floor(U.hash(i, 1, stage + 40) * (W - 16)), py = Math.floor(U.hash(i, 2, stage + 40) * (H - 16));
      if (Math.hypot((px + 8 - cx) / 1.4, py + 8 - cy) < 70) continue;
      if (px < 26 || px > W - 42 || py < 26 || py > H - 42) continue;   // keep HUD corners clean
      const name = decor[Math.floor(U.hash(i, 3, stage) * decor.length)] + '_' + (1 + Math.floor(U.hash(i, 4, stage) * 3)), img = As.sets[1][name]; if (!img) continue;
      x.globalAlpha = 0.55; x.drawImage(img, px, py); placed++;
    }
    x.globalAlpha = 1;
    R.floors = { [key]: c }; return c;
  };

  /* ---------- pixel primitives ---------- */
  const rect = (ctx, g, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x) * g, Math.round(y) * g, w * g, h * g); };
  const disc = (ctx, g, cx, cy, r, c, a) => { ctx.globalAlpha = a; ctx.fillStyle = c; cx = Math.round(cx); cy = Math.round(cy); for (let y = -r; y <= r; y++) { const hw = Math.floor(Math.sqrt(r * r - y * y)); ctx.fillRect((cx - hw) * g, (cy + y) * g, (hw * 2 + 1) * g, g); } ctx.globalAlpha = 1; };
  const arcPx = (ctx, g, cx, cy, r, a0, a1, c, thick) => {
    ctx.fillStyle = c; const n = Math.max(12, Math.ceil(Math.abs(a1 - a0) * r * 1.6)), seen = new Set();
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * (i / n), px = Math.round(cx + Math.cos(a) * r), py = Math.round(cy + Math.sin(a) * r), k = px * 10007 + py; if (seen.has(k)) continue; seen.add(k); ctx.fillRect(px * g, py * g, g * (thick || 1), g * (thick || 1)); }
  };
  const line = (ctx, g, x1, y1, x2, y2, c) => { ctx.fillStyle = c; const n = Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1))); for (let i = 0; i <= n; i++) { const t = n ? i / n : 0; ctx.fillRect(Math.round(x1 + (x2 - x1) * t) * g, Math.round(y1 + (y2 - y1) * t) * g, g, g); } };
  R.rect = rect; R.disc = disc; R.arcPx = arcPx;

  /* ---------- main draw ---------- */
  R.draw = (ctx, B, o) => {
    o = o || {}; const g = R.g, W = R.W, H = R.H, cw = R.cw, ch = R.ch;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#07040a'; ctx.fillRect(0, 0, cw, ch);
    if (!B) return;
    const shk = B.shake > 0.3 ? Math.round(B.shake) : 0, sx = shk ? U.ri(-shk, shk) : 0, sy = shk ? U.ri(-shk, shk) : 0;
    /* arena is centred in the view; B.cx/B.cy are arena coords, view may be larger/smaller when g changes */
    const offx = Math.round(W / 2 - B.cx) + sx, offy = Math.round(H / 2 - B.cy) + sy;
    ctx.save(); ctx.translate(offx * g, offy * g);
    const fl = R.bakeFloor(B.W, B.H, B.stage, B.cx, B.cy);
    /* floor may be smaller than the view when zoomed out: tile edge fill */
    ctx.drawImage(fl, 0, 0, B.W * g, B.H * g);
    /* soft light pool around the castle (quantised) */
    const aura = B.aura ? D.EL[B.aura].c : '#e8b860';
    disc(ctx, g, B.cx, B.cy + 4, 58, aura, 0.035); disc(ctx, g, B.cx, B.cy + 4, 42, aura, 0.04); disc(ctx, g, B.cx, B.cy + 4, 28, aura, 0.05);
    /* objects */
    (B.objs || []).forEach((ob) => {
      const id = ob.kind === 'chest' ? 'chests_' + (1 + ob.v) : (ob.v % 2 ? 'obelisks_' : 'totems_') + (1 + ob.v);
      if (ob.kind === 'chest') disc(ctx, g, ob.x, ob.y - 2, 12, '#ff3050', 0.08 + 0.04 * Math.sin(B.t * 5)); else disc(ctx, g, ob.x, ob.y - 2, 12, '#ffd860', 0.1 + 0.04 * Math.sin(B.t * 4));
      As.draw(ctx, id, 0, ob.x, ob.y + 6, g, { glow: 0.12 * (1 + Math.sin(B.t * 6)) });
      if (ob.prog > 0) arcPx(ctx, g, ob.x, ob.y - 2, 11, -Math.PI / 2, -Math.PI / 2 + (ob.prog / ob.need) * Math.PI * 2, ob.kind === 'chest' ? '#ff5a78' : '#ffd860', 1);
      if (ob.life < 5 && Math.floor(B.t * 6) % 2) disc(ctx, g, ob.x, ob.y - 2, 1, '#fff', 0.6);
    });
    /* rings */
    (B.rings || []).forEach((r) => { const a = Math.max(0, r.t / r.life); ctx.globalAlpha = Math.min(1, a * 1.4); if (r.arc != null) arcPx(ctx, g, r.x, r.y, Math.max(2, r.r), r.arc - 1.1, r.arc + 1.1, r.c, 2); else { arcPx(ctx, g, r.x, r.y, Math.max(2, r.r), 0, 6.283, r.c, r.big ? 2 : 1); } ctx.globalAlpha = 1; });
    /* castle */
    const ct = B.castle ? B.castle.tier : 1;
    As.draw(ctx, 'castle_' + ct, 0, B.ox() + OB.CASTLE.w / 2, B.oy() + OB.CASTLE.h, g, { glow: B.castle && B.castle.flash > 0 ? 0.4 : 0, glowColor: '#ff3a3a' });
    if (B.castle && B.castle.shield > 0) { ctx.globalAlpha = 0.5; arcPx(ctx, g, B.cx, B.cy + 2, 38, Math.PI * 0.12, Math.PI * 0.88, '#9fd8ff', 1); arcPx(ctx, g, B.cx, B.cy + 2, 38, Math.PI * 1.12, Math.PI * 1.88, '#9fd8ff', 1); ctx.globalAlpha = 1; }
    /* soldiers on battlements + support links */
    (B.units || []).forEach((u) => {
      if (!u) return; const s = B.sock(u.i), id = u.st.c.base, k = u.st.el;
      disc(ctx, g, s.x, s.y, 2, D.EL[k].c, 0.18);
      NEIGH_DRAW(ctx, g, B, u);
    });
    (B.units || []).forEach((u) => {
      if (!u) return; const s = B.sock(u.i), fr = (Math.floor(B.t * 2.5 + u.i) % 2);
      const bob = u.kick > 0 ? -Math.round(u.kick * 2) : 0;
      As.draw(ctx, u.st.c.base, fr, s.x, s.y + 1 + bob, g, { flip: u.face < 0, glow: u.off > 0 ? 0 : u.glow * 0.7, glowColor: D.EL[u.st.el].c, alpha: u.off > 0 ? 0.35 : 1 });
      rect(ctx, g, s.x - 1, s.y + 2, 3, 1, D.EL[u.st.el].c);
      if (u.off > 0) { ctx.globalAlpha = 0.8; R.text(ctx, '?', (s.x) * g, (s.y - 16) * g, Math.max(1, g >> 1), '#b07cff', 'center'); ctx.globalAlpha = 1; }
    });
    /* enemies */
    const en = (B.enemies || []).slice().sort((a, b) => a.y - b.y);
    en.forEach((e) => {
      if (e.x < -20 || e.x > B.W + 20 || e.y < -20 || e.y > B.H + 20) return;
      const m = As.meta[e.id]; if (!m) return; const fr = e.boss ? (e.tele > 0 ? 2 : Math.floor(e.anim * 3) % 2) : Math.floor(e.anim * 4) % 2;
      rect(ctx, g, e.x - Math.floor(m.w / 3), e.y - 1, Math.floor(m.w * 0.66), 2, 'rgba(0,0,0,0.45)');
      As.draw(ctx, e.id, fr, e.x, e.y + 2, g, { flip: e.face < 0, flash: e.flash > 0, glow: e.burnT > 0 ? 0.25 : e.markT > 0 ? 0.2 : 0, glowColor: e.burnT > 0 ? '#ff7a3a' : '#b07cff' });
      if (e.slowT > 0) rect(ctx, g, e.x - 2, e.y + 2, 4, 1, '#5ccf6a');
      if ((e.type === 'tanky' || e.boss || e.armor) && e.hp < e.max) { const w = Math.round(m.w * 0.7); rect(ctx, g, e.x - w / 2, e.y - m.h - 1, w, 1, '#200'); rect(ctx, g, e.x - w / 2, e.y - m.h - 1, Math.max(1, Math.round(w * e.hp / e.max)), 1, '#e04050'); }
      if (e.tele > 0) { ctx.globalAlpha = 0.6; arcPx(ctx, g, B.cx, B.cy, 70 * (1 - e.tele / 1.2), 0, 6.283, '#ff5a78', 1); ctx.globalAlpha = 1; }
    });
    /* beams (lightning) */
    (B.beams || []).forEach((b) => { ctx.globalAlpha = Math.min(1, b.life / b.max * 1.5); const mx = (b.x1 + b.x2) / 2 + U.rand(-3, 3), my = (b.y1 + b.y2) / 2 + U.rand(-3, 3); line(ctx, g, b.x1, b.y1, mx, my, b.c); line(ctx, g, mx, my, b.x2, b.y2, b.c); ctx.globalAlpha = 1; });
    /* projectiles */
    (B.proj || []).forEach((p) => { const c = p.hostile ? '#ff5a78' : D.EL[p.el].c; rect(ctx, g, p.x - 1, p.y - 1, 2, 2, c); rect(ctx, g, p.x - 2, p.y - 2, 4, 4, c); ctx.globalAlpha = 1; if (p.px != null) { ctx.globalAlpha = 0.4; rect(ctx, g, (p.x + p.px) / 2 - 1, (p.y + p.py) / 2 - 1, 2, 2, c); ctx.globalAlpha = 1; } });
    /* coins */
    (B.coins || []).forEach((k) => { const y = k.y - k.z; rect(ctx, g, k.x - 1, y - 1, 3, 3, '#7a5214'); rect(ctx, g, k.x - 1, y - 1, 2, 2, '#ffd860'); rect(ctx, g, k.x - 1, y - 1, 1, 1, '#fff6c0'); });
    /* particles */
    (B.parts || []).forEach((p) => { ctx.globalAlpha = Math.min(1, p.life / p.max * 1.6); rect(ctx, g, p.x, p.y, p.s, p.s, p.c); }); ctx.globalAlpha = 1;
    /* cursor */
    if (!B.prep && (B.state === 'fight' || B.state === 'intro')) drawCursor(ctx, g, B);
    /* floaters */
    const fk = Math.max(1, Math.round(g / 2.2));
    (B.floats || []).forEach((f) => { const a = Math.min(1, f.life / f.max * 2); ctx.globalAlpha = a; const k = f.crit ? fk + 1 : fk; R.text(ctx, f.txt, f.x * g, f.y * g, k, f.crit ? '#ffe45a' : '#ffffff', 'center'); }); ctx.globalAlpha = 1;
    ctx.restore();
    if (!B.prep) drawHUD(ctx, B, o);
  };
  function NEIGH_DRAW(ctx, g, B, u) {
    if (u.st.type !== 'support' || u.off > 0) return;
    const ring = { 0: [6, 4], 6: [0, 1], 1: [6, 5], 5: [1, 3], 3: [5, 2], 2: [3, 4], 4: [2, 0] }[u.i]; const a = B.sock(u.i);
    ring.forEach((j) => { if (!B.units[j]) return; const b = B.sock(j); ctx.globalAlpha = 0.5 + 0.3 * Math.sin(B.t * 6); line(ctx, g, a.x, a.y - 6, b.x, b.y - 6, '#8fe6ff'); ctx.globalAlpha = 1; });
  }
  function drawCursor(ctx, g, B) {
    const c = B.cursor, r = Math.round(B.radius()), col = B.aura ? D.EL[B.aura].c : '#f2c14e';
    disc(ctx, g, c.x, c.y, r, col, 0.07); disc(ctx, g, c.x, c.y, Math.round(r * 0.6), col, 0.06);
    arcPx(ctx, g, c.x, c.y, r, 0, 6.283, col, 1);
    if (c.surge > 0) arcPx(ctx, g, c.x, c.y, r + 2, 0, 6.283, '#ffffff', 1);
    const pulse = (v) => v >= 1 ? 0.65 + 0.35 * Math.sin(B.t * 12) : 1;
    ctx.globalAlpha = 0.3; arcPx(ctx, g, c.x, c.y, r + 4, 0, 6.283, '#4a3a18', 1); arcPx(ctx, g, c.x, c.y, r + 7, 0, 6.283, '#143a44', 1); ctx.globalAlpha = 1;
    if (c.burst > 0.01) { ctx.globalAlpha = pulse(c.burst); arcPx(ctx, g, c.x, c.y, r + 4, -Math.PI / 2, -Math.PI / 2 + c.burst * 6.283, c.burst >= 1 ? '#fff2a8' : '#f2c14e', c.burst >= 1 ? 2 : 1); ctx.globalAlpha = 1; }
    if (c.circle > 0.01) { ctx.globalAlpha = pulse(c.circle); arcPx(ctx, g, c.x, c.y, r + 7, -Math.PI / 2, -Math.PI / 2 + c.circle * 6.283, c.circle >= 1 ? '#c8f4ff' : '#4fc3e8', c.circle >= 1 ? 2 : 1); ctx.globalAlpha = 1; }
    rect(ctx, g, c.x, c.y, 1, 1, '#fff');
  }
  function drawHUD(ctx, B, o) {
    const k = R.hudS, cw = R.cw, ch = R.ch, g = R.g, pad = Math.round(8 * R.dpr);
    const safeT = (o && o.safeT || 0) * R.dpr, safeL = (o && o.safeL || 0) * R.dpr, safeR = (o && o.safeR || 0) * R.dpr, safeB = (o && o.safeB || 0) * R.dpr;
    /* gold (top-left) */
    const gx = pad + safeL, gy = pad + safeT; rect(ctx, 1, gx, gy, 0, 0, '#000');
    ctx.fillStyle = '#7a5214'; ctx.fillRect(gx, gy, 5 * k, 5 * k); ctx.fillStyle = '#ffd860'; ctx.fillRect(gx + k, gy + k, 3 * k, 3 * k); ctx.fillStyle = '#fff6c0'; ctx.fillRect(gx + k, gy + k, k, k);
    R.text(ctx, U.fmt(OB.Save.data.coins), gx + 7 * k, gy, k, '#ffd860', 'left');
    /* wave (top-right, left of the pause button) */
    const px = cw - pad - safeR - 34 * R.dpr - 4 * R.dpr, wy = pad + safeT + 2 * R.dpr;
    R.text(ctx, Math.max(1, B.wave) + '/' + B.st.waves, px, wy, k, '#cdbfd6', 'right');
    /* castle hp bar under the castle */
    const cs = B.castle, bw = 40, by = (Math.round(R.H / 2) + 33) * g, bx = Math.round(R.W / 2) * g;
    const hw = bw * g, hx = bx - hw / 2, hh = Math.max(2, g);
    ctx.fillStyle = '#000'; ctx.fillRect(hx - 1, by - 1, hw + 2, hh + 2); ctx.fillStyle = '#3a0c14'; ctx.fillRect(hx, by, hw, hh);
    ctx.fillStyle = cs.hp / cs.max > 0.35 ? '#d83a4a' : '#ff7a3a'; ctx.fillRect(hx, by, Math.round(hw * U.clamp(cs.hp / cs.max, 0, 1)), hh);
    if (cs.shield > 0 && cs.shieldMax > 0) { ctx.fillStyle = '#9fd8ff'; ctx.fillRect(hx, by - Math.max(1, g >> 1) - 1, Math.round(hw * U.clamp(cs.shield / cs.shieldMax, 0, 1)), Math.max(1, g >> 1)); }
    /* boss bar */
    const boss = B.enemies.find((e) => e.boss);
    if (boss) { const w = Math.min(cw * 0.5, 200 * R.dpr), x = (cw - w) / 2, y = pad + safeT + 14 * R.dpr; ctx.fillStyle = '#000'; ctx.fillRect(x - 1, y - 1, w + 2, 5 * R.dpr + 2); ctx.fillStyle = '#3a0c2a'; ctx.fillRect(x, y, w, 5 * R.dpr); ctx.fillStyle = '#c040e0'; ctx.fillRect(x, y, w * U.clamp(boss.hp / boss.max, 0, 1), 5 * R.dpr); R.text(ctx, B.st.boss.name, cw / 2, y + 8 * R.dpr, k, '#e0c0ff', 'center'); }
    /* wave banner / tip */
    if (B.state === 'intro' || (B.state === 'fight' && B.stateT < 1.6)) {
      const a = B.state === 'intro' ? 1 : U.clamp(1 - (B.stateT - 0.9) / 0.7, 0, 1); ctx.globalAlpha = a;
      R.text(ctx, B.state === 'intro' ? 'WAVE ' + (B.wave + 1) : 'WAVE ' + B.wave, cw / 2, ch * 0.2, k * 2, '#ffe9a0', 'center');
      if (B.save.heroes.length === 0 && B.save.runs < 1) { R.text(ctx, 'DRAG THE CIRCLE OVER FOES', cw / 2, ch * 0.2 + 14 * k, k, '#cdbfd6', 'center'); R.text(ctx, 'DOUBLE-TAP WHEN THE ARC GLOWS', cw / 2, ch * 0.2 + 22 * k, k, '#cdbfd6', 'center'); }
      ctx.globalAlpha = 1;
    }
    /* edge arrows for off-screen enemies */
    const buckets = new Array(24).fill(0);
    B.enemies.forEach((e) => { const sxp = e.x + Math.round(R.W / 2 - B.cx), syp = e.y + Math.round(R.H / 2 - B.cy); if (sxp < 0 || sxp > R.W || syp < 0 || syp > R.H) { const a = Math.atan2(e.y - B.cy, e.x - B.cx); buckets[Math.floor(((a + Math.PI) / (2 * Math.PI)) * 24) % 24]++; } });
    buckets.forEach((n, i) => {
      if (!n) return; const a = ((i + 0.5) / 24) * 2 * Math.PI - Math.PI, dx = Math.cos(a), dy = Math.sin(a), m = 10 * R.dpr;
      const t = Math.min((cw / 2 - m) / Math.abs(dx || 1e-6), (ch / 2 - m) / Math.abs(dy || 1e-6)), x = cw / 2 + dx * t, y = ch / 2 + dy * t, s = Math.max(2, Math.round(R.dpr * (n > 6 ? 2.5 : 2)));
      ctx.fillStyle = n > 6 ? '#ff5a5a' : '#c8707a'; ctx.globalAlpha = 0.85;
      for (let j = 0; j < 4; j++) { const bx2 = x - dx * j * s, by2 = y - dy * j * s, w = (3 - j); for (let q = -w; q <= w; q++) ctx.fillRect(Math.round(bx2 - dy * q * s * 0.7), Math.round(by2 + dx * q * s * 0.7), s, s); }
      ctx.globalAlpha = 1;
    });
    /* toasts above the castle */
    const cxp = Math.round(R.W / 2) * g, cyp = (Math.round(R.H / 2) - 34) * g;
    R.toasts = R.toasts.filter((t) => (t.t -= 1 / 60) > 0);
    R.toasts.forEach((t, i) => { const a = U.clamp(t.t / 0.6, 0, 1); ctx.globalAlpha = a; const y = cyp - (2.4 - t.t) * 6 * R.dpr - i * 9 * k; if (t.card) { ctx.fillStyle = '#0c0710'; ctx.fillRect(cxp - R.textW(t.text, k) / 2 - 3 * k, y - 2 * k, R.textW(t.text, k) + 6 * k, 9 * k); ctx.fillStyle = t.c; ctx.fillRect(cxp - R.textW(t.text, k) / 2 - 3 * k, y - 2 * k, R.textW(t.text, k) + 6 * k, k); } R.text(ctx, t.text, cxp, y, k, t.c, 'center'); }); ctx.globalAlpha = 1;
    /* combo */
    if (B.combo >= 8) R.text(ctx, 'x' + B.combo, cw - pad - safeR, ch - pad - safeB - 6 * k, k, '#ffe9a0', 'right');
    void safeB;
  }
  R.toast = (text, c, card) => { R.toasts.push({ text, c: c || '#fff', t: 2.4, card: !!card }); if (R.toasts.length > 4) R.toasts.shift(); };
})(window.OB);
