/* Asset loader + pixel-exact sprite drawing. Chooses assets/*_3x.png when the pixel scale is a multiple of 3, else 1x. */
window.OB = window.OB || {};
(function (OB) {
  const As = (OB.Assets = { sets: { 1: {}, 3: {} }, meta: {}, failed: [], sil: {} });
  OB.ASSET_LIST.forEach((a) => { As.meta[a[0]] = { id: a[0], group: a[1], p1: a[2], p3: a[3], w: a[4], h: a[5], frames: a[6] }; });
  const GROUPS = { soldiers: 1, enemies: 1, bosses: 1, castle: 1, props: 1, tower: 1, cursor: 1, currency: 1 };
  As.load = (onProgress) => new Promise((resolve) => {
    // castle models are rendered from assets/castle (custom). Canvas groups only: soldiers, enemies, bosses, props, castle
    const list = [];
    OB.ASSET_LIST.forEach((a) => { if (['soldiers', 'enemies', 'bosses', 'props'].includes(a[1])) list.push(a); });
    for (let i = 1; i <= 4; i++) list.push(['castle_' + i, 'castlemodel', 'castle/castle_' + i + '.png', 'castle/castle_' + i + '_3x.png', OB.CASTLE.w, OB.CASTLE.h, 1]);
    list.forEach((a) => { As.meta[a[0]] = { id: a[0], group: a[1], p1: a[2], p3: a[3], w: a[4], h: a[5], frames: a[6] }; });
    let total = list.length * 2, done = 0;
    const fin = () => { done++; if (onProgress) onProgress(done / total); if (done >= total) resolve(); };
    list.forEach((a) => {
      [[1, a[2]], [3, a[3]]].forEach(([k, p]) => {
        const im = new Image();
        im.onload = () => { As.sets[k][a[0]] = im; fin(); };
        im.onerror = () => { As.failed.push(p); fin(); };
        im.src = 'assets/' + p;
      });
    });
  });
  As.has = (id) => !!As.meta[id];
  /* returns {img,k,m} for scale g */
  As.pick = (id, g) => {
    const m = As.meta[id]; if (!m) return null;
    const pref = g % 3 === 0 ? 3 : 1;
    const img = As.sets[pref][id] || As.sets[pref === 3 ? 1 : 3][id];
    if (!img) return null;
    const k = img.width / (m.w * m.frames);
    return { img, k, m, pref };
  };
  /* white / tinted silhouette cache */
  const silhouette = (p, id, color) => {
    const key = id + '|' + p.pref + '|' + color;
    let c = As.sil[key]; if (c) return c;
    c = document.createElement('canvas'); c.width = p.img.width; c.height = p.img.height;
    const x = c.getContext('2d'); x.drawImage(p.img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    As.sil[key] = c; return c;
  };
  /* Draw sprite id frame f with bottom-center anchor (wx,wy) in world px; g = device px per sprite px */
  As.draw = (ctx, id, f, wx, wy, g, o) => {
    o = o || {};
    const p = As.pick(id, g); if (!p) return;
    const w = p.m.w, h = p.m.h, fr = Math.min(f | 0, p.m.frames - 1);
    const dx = Math.round(wx - (o.center ? w / 2 : w / 2)) * g, dy = Math.round(wy - (o.mid ? h / 2 : h)) * g;
    const sw = w * p.k, sh = h * p.k, sx = fr * sw;
    ctx.save();
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    if (o.flip) { ctx.translate(dx + w * g, 0); ctx.scale(-1, 1); ctx.drawImage(p.img, sx, 0, sw, sh, 0, dy, w * g, h * g); }
    else ctx.drawImage(p.img, sx, 0, sw, sh, dx, dy, w * g, h * g);
    ctx.restore();
    if (o.flash || o.glow) {
      const sil = silhouette(p, id, o.glowColor || '#ffffff');
      ctx.save();
      ctx.globalAlpha = o.flash ? 0.92 : o.glow;
      if (o.glow && !o.flash) ctx.globalCompositeOperation = 'lighter';
      if (o.flip) { ctx.translate(dx + w * g, 0); ctx.scale(-1, 1); ctx.drawImage(sil, sx, 0, sw, sh, 0, dy, w * g, h * g); }
      else ctx.drawImage(sil, sx, 0, sw, sh, dx, dy, w * g, h * g);
      ctx.restore();
    }
  };
  /* top-left variant used for baked floor props */
  As.drawTL = (ctx, id, f, x, y, g) => {
    const p = As.pick(id, g); if (!p) return;
    const sw = p.m.w * p.k, sh = p.m.h * p.k;
    ctx.drawImage(p.img, Math.min(f | 0, p.m.frames - 1) * sw, 0, sw, sh, Math.round(x) * g, Math.round(y) * g, p.m.w * g, p.m.h * g);
  };
})(window.OB);
