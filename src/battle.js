/* Battle simulation (DOM-free so it can be balance-tested in Node). World units = sprite pixels. */
window.OB = window.OB || {};
(function (OB) {
  const U = OB.U, D = OB.D;
  const sfx = (n, a, b, c) => { const A = OB.Audio; if (A && A[n]) A[n](a, b, c); };
  const NEIGH = { 0: [6, 4], 6: [0, 1], 1: [6, 5], 5: [1, 3], 3: [5, 2], 2: [3, 4], 4: [2, 0] };
  const CAST_A = 32, CAST_B = 22;

  class Battle {
    /* static helpers shared with the UI */
    static heroStat(h, skills) {
      const c = h && D.parseCard(h.card); if (!c) return null;
      const T = D.TYPE[c.type], S = D.skillStats(skills || {});
      const lm = 1 + 0.2 * ((h.lvl || 1) - 1), rm = D.RMULT[c.ri];
      return { h, c, type: c.type, el: c.element, ri: c.ri, rarity: c.rarity, lvl: h.lvl || 1,
        dmg: T.dmg * rm * lm * (1 + S.heroDmg), rate: T.rate * (1 + 0.02 * ((h.lvl || 1) - 1)) * (1 + S.heroRate),
        range: T.range, heal: (T.heal || 0) * rm * lm };
    }
    static counts(save) {
      const cnt = { light: 0, fire: 0, dark: 0, tree: 0, rock: 0 };
      (save.slots || []).forEach((id) => { const h = id != null && OB.Save.hero(id); const c = h && D.parseCard(h.card); if (c) cnt[c.element]++; });
      const S = D.skillStats(save.skills);
      let dom = null, best = 0;
      D.ELEMENTS.forEach((e) => { if (cnt[e] > best) { best = cnt[e]; dom = e; } });
      if (dom && S.prismCount > 0) cnt[dom] += S.prismCount;
      const tier = {}; D.ELEMENTS.forEach((e) => { tier[e] = cnt[e] >= 4 ? 3 : cnt[e] >= 3 ? 2 : cnt[e] >= 2 ? 1 : 0; });
      let aura = null, bt = 0, bc = 0;
      D.ELEMENTS.forEach((e) => { if (tier[e] > 0 && (tier[e] > bt || (tier[e] === bt && cnt[e] > bc))) { aura = e; bt = tier[e]; bc = cnt[e]; } });
      return { cnt, tier, aura };
    }
    static castleTier(skills) {
      const s = Object.keys(skills || {}).reduce((a, k) => a + (skills[k] || 0), 0);
      return 1 + (s >= 6) + (s >= 18) + (s >= 40);
    }

    constructor(save, stage, W, H, o) {
      o = o || {};
      this.save = save; this.stage = U.clamp(stage | 0, 0, D.STAGES.length - 1); this.st = D.STAGES[this.stage];
      this.prep = !!o.prep; this.W = W; this.H = H; this.cx = Math.round(W / 2); this.cy = Math.round(H / 2);
      this.S = D.skillStats(save.skills);
      this.boon = { cursorDmg: 0, radius: 0, tick: 0, crit: 0, coin: 0, heroDmg: 0, burstCharge: 0, knock: 0, magnet: 0, ember: 0, shield: 0 };
      this.boonList = [];
      this.t = 0; this.wave = 0; this.state = this.prep ? 'prep' : 'intro'; this.stateT = 0;
      this.enemies = []; this.proj = []; this.coins = []; this.parts = []; this.floats = []; this.objs = []; this.rings = []; this.beams = []; this.ev = [];
      this.shake = 0; this.combo = 0; this.comboT = 0; this.goldenT = 0; this.coinFlow = 0;
      this.run = { coins: 0, shards: 0, cards: [], kills: 0, wave: 0, boss: false };
      this.cursor = { x: this.cx, y: this.cy + 46, tx: this.cx, ty: this.cy + 46, tickT: 0, burst: 0, circle: 0, surge: 0, pulse: 0, hits: 0 };
      this.queue = []; this.spawnT = 0; this.waveSpawning = false; this.guaranteed = false; this.domT = {};
      this.refreshLoadout();
      const mx = Math.round(120 * (1 + this.S.hp));
      this.castle = { hp: mx, max: mx, shield: 0, shieldMax: 0, flash: 0, hitT: 99, tier: Battle.castleTier(save.skills), hurtSfx: 0 };
      this.sockets = OB.CASTLE.sockets[this.castle.tier];
    }
    ox() { return this.cx - OB.CASTLE.w / 2; }
    oy() { return this.cy - OB.CASTLE.h / 2 - 4; }
    refreshLoadout() {
      const save = this.save, c = Battle.counts(save);
      this.cnt = c.cnt; this.tier = c.tier; this.aura = c.aura;
      this.units = (save.slots || []).map((id, i) => {
        const h = id != null ? OB.Save.hero(id) : null; const st = h ? Battle.heroStat(h, save.skills) : null;
        return st ? { i, st, cd: Math.random() * 0.5, kick: 0, glow: 0, off: 0, face: 1, buffRate: 0, buffEl: 0, healCd: 0 } : null;
      });
      this.heroCount = this.units.filter(Boolean).length;
      this.knockMul = 1 + 0.35 * this.tier.rock;
    }
    sock(i) { const s = (this.sockets || OB.CASTLE.sockets[1])[i]; return { x: this.ox() + s[0], y: this.oy() + s[1] }; }
    pw() { return 1 + this.S.resonance; }
    cursorBase() { return 6 * (1 + this.S.cursorDmg + this.boon.cursorDmg) * (this.cursor.surge > 0 ? 1.8 : 1); }
    radius() { return 26 * (1 + this.S.radius + this.boon.radius) * (this.cursor.surge > 0 ? 1.45 : 1); }
    emit(t, o) { this.ev.push(Object.assign({ t }, o || {})); }

    /* ---------- control ---------- */
    moveCursor(x, y) { this.cursor.tx = U.clamp(x, 4, this.W - 4); this.cursor.ty = U.clamp(y, 4, this.H - 4); }
    burst() {
      const c = this.cursor;
      if (this.state !== 'fight' && this.state !== 'intro') return false;
      if (c.burst >= 1) {
        c.burst = 0; c.pulse = 0.4; const R = 74 * (1 + this.S.eclipse), base = this.cursorBase() * 7 * (1 + this.S.eclipse);
        this.rings.push({ x: c.x, y: c.y, r: 4, max: R, life: 0.45, t: 0.45, c: '#ffe9a0' });
        this.enemies.slice().forEach((e) => { if (U.d2(e.x, e.y, c.x, c.y) < (R + e.r) * (R + e.r)) { this.damage(e, base, { src: 'burst', kb: 260, ox: c.x, oy: c.y }); this.applyAll(e); } });
        this.shake = Math.max(this.shake, 7); sfx('burst'); this.burstParts(c.x, c.y, '#ffe9a0', 26);
        return true;
      }
      if (c.circle >= 1) {
        c.circle = 0; const R = 125, base = this.cursorBase() * 3 * (1 + this.S.eclipse);
        this.rings.push({ x: this.cx, y: this.cy, r: 8, max: R, life: 0.55, t: 0.55, c: '#8fe6ff', big: true });
        this.enemies.slice().forEach((e) => { if (U.d2(e.x, e.y, this.cx, this.cy) < (R + e.r) * (R + e.r)) { this.damage(e, base, { src: 'burst', kb: 200, ox: this.cx, oy: this.cy }); this.applyAll(e); } });
        this.heal(this.castle.max * 0.06); this.shake = Math.max(this.shake, 4); sfx('circle');
        return true;
      }
      return false;
    }
    heal(a) { const c = this.castle; c.hp = Math.min(c.max, c.hp + a); }
    pickBoon(b) {
      this.boonList.push(b.id);
      if (b.instant) { if (b.k === 'repair') this.heal(this.castle.max * b.v); if (b.k === 'shield') { this.castle.shield += b.v; this.castle.shieldMax += b.v; } }
      else this.boon[b.k] = (this.boon[b.k] || 0) + b.v;
      sfx('pick');
    }
    nextWave() { if (this.state === 'cleared') this.startWave(); }
    retreat() { if (this.state === 'fight' || this.state === 'intro' || this.state === 'cleared') { this.state = 'retreat'; this.emit('end', { kind: 'retreat' }); } }

    /* ---------- waves ---------- */
    buildQueue(w) {
      const n = Math.round(16 + 7 * w + this.st.cnt + w * w * 0.4), q = [];
      for (let i = 0; i < n; i++) {
        const r = Math.random();
        let t = 'small';
        if (w >= 2 && r < 0.2) t = 'fast';
        else if (w >= 3 && r < 0.33) t = 'tanky';
        else if (w >= 4 && r < 0.42) t = 'long_range';
        else if (w >= 2 && r < 0.46) t = 'gold_carrier';
        else if (w >= 5 && r < 0.52) t = 'mechanic';
        q.push(t);
      }
      if (w >= 3 && !q.includes('gold_carrier')) q.push('gold_carrier');
      if (w >= 5 && !q.includes('mechanic')) q.push('mechanic');
      if (w === this.st.waves) q.push('boss');
      return q;
    }
    startWave() {
      this.wave++; this.run.wave = this.wave; this.state = 'fight'; this.stateT = 0;
      this.queue = this.buildQueue(this.wave); this.spawnT = 0; this.waveSpawning = true; this.waveKills = 0;
      this.castle.shieldMax = this.S.shield + 18 * this.tier.rock * this.pw() + (this.castle.shieldMax > 0 ? Math.max(0, this.castle.shieldMax - (this.S.shield + 18 * this.tier.rock * this.pw())) : 0);
      this.castle.shield = Math.max(this.castle.shield, this.castle.shieldMax);
      if (this.wave >= 2 && !this.objs.length && Math.random() < 0.7) this.spawnObj();
      this.emit('wave', { wave: this.wave });
    }
    spawnObj() {
      const kind = Math.random() < 0.55 ? 'chest' : 'shrine', a = U.rand(0, Math.PI * 2);
      this.objs.push({ kind, x: Math.round(this.cx + Math.cos(a) * this.W * 0.36), y: Math.round(this.cy + Math.sin(a) * this.H * 0.34), prog: 0, life: 18, need: 2.2, v: U.ri(0, 2) });
    }
    edgePos(a, jit) {
      const rx = this.W / 2 + 10 + (jit || 0), ry = this.H / 2 + 10 + (jit || 0);
      return { x: this.cx + Math.cos(a) * rx, y: this.cy + Math.sin(a) * ry };
    }
    mkEnemy(type, x, y) {
      const def = D.ENEMY[type] || D.ENEMY.small;
      const hp = def.hp * this.st.hpMul * Math.pow(D.waveGrowth, this.wave - 1);
      const e = { type, def, x, y, vx: 0, vy: 0, hp, max: hp, spd: def.spd * U.rand(0.9, 1.1), dmg: def.dmg * (1 + (this.stage * 1.2)), r: def.r, coin: def.coin, id: D.enemySprite(type, this.stage),
        anim: Math.random() * 3, flash: 0, burnT: 0, burnDps: 0, burnAcc: 0, slowT: 0, slowF: 0, rootT: 0, mark: 0, markT: 0, cd: U.rand(1, 3), atkCd: 0, stop: def.stop || 0, dead: false, boss: false, armor: type === 'mechanic' && this.st.mechName === 'golem', face: 1 };
      return e;
    }
    spawnGroup() {
      const n = Math.min(this.queue.length, this.wave === 1 ? 8 : 9 + Math.floor(this.wave / 2));
      const a = U.rand(0, Math.PI * 2);
      for (let i = 0; i < n; i++) {
        const type = this.queue.shift();
        const p = this.edgePos(a + U.rand(-0.16, 0.16), U.rand(0, 18));
        if (type === 'boss') {
          const b = this.mkEnemy('tanky', p.x, p.y); const bs = this.st.boss;
          Object.assign(b, { boss: true, id: bs.id, hp: bs.hp, max: bs.hp, r: 14, spd: 9, dmg: 14 * (1 + this.stage), coin: 80, armor: false, tele: 0, slamCd: 7, summonCd: 5, frames: 3 });
          this.enemies.push(b); this.emit('boss', { name: bs.name });
        } else this.enemies.push(this.mkEnemy(type, p.x, p.y));
      }
    }

    /* ---------- damage ---------- */
    damage(e, amt, o) {
      if (e.dead) return 0; o = o || {};
      let crit = false;
      if (!o.noCrit) {
        const cc = 0.05 + this.S.crit + this.boon.crit + (this.tier.dark >= 2 ? 0.04 * this.tier.dark : 0);
        if (Math.random() < cc) { crit = true; amt *= 2 + this.S.critDmg; }
      }
      if (e.markT > 0) amt *= 1 + e.mark;
      if (e.armor && o.src === 'cursor') amt *= 0.4;
      e.hp -= amt; e.flash = 0.07;
      if (!o.quiet) this.floatDmg(e, amt, crit);
      if (o.kb && !e.boss) {
        const dx = e.x - o.ox, dy = e.y - o.oy, d = Math.hypot(dx, dy) || 1, f = o.kb * (this.knockMul + this.boon.knock) / Math.max(1, e.r / 5);
        e.vx += (dx / d) * f; e.vy += (dy / d) * f;
      }
      if (o.src !== 'burn') { this.combo++; this.comboT = 1.3; this.cursor.hits++; sfx('hit', this.combo, crit, U.clamp((e.x - this.cx) / (this.W / 2), -1, 1)); }
      if (crit) this.shake = Math.max(this.shake, 2.2);
      if (!e.boss && this.S.execute > 0 && e.hp > 0 && e.hp <= this.S.execute * e.max) e.hp = 0;
      if (e.hp <= 0) this.kill(e, o);
      return amt;
    }
    floatDmg(e, amt, crit) {
      if (this.floats.length > 48) return;
      this.floats.push({ x: e.x + U.rand(-4, 4), y: e.y - e.r - 2, txt: U.fmt(amt), crit, life: crit ? 0.8 : 0.55, max: crit ? 0.8 : 0.55 });
    }
    applyAll(e) { D.ELEMENTS.forEach((el) => { if (this.tier[el] > 0) this.applyEl(e, el, this.tier[el], null); }); if (this.boon.ember) this.applyEl(e, 'fire', 1, null, true); }
    applyEl(e, el, tier, o, weak) {
      if (e.dead || tier <= 0) return; const p = this.pw();
      if (el === 'fire') { e.burnT = 2.6; e.burnDps = Math.max(e.burnDps, (weak ? 1.6 : (2 + 2.2 * tier)) * p * this.cursorBase() / 3); }
      else if (el === 'tree') { e.slowT = 1.3; e.slowF = U.clamp((0.18 + 0.12 * tier) * p, 0, 0.75); if (tier >= 2 && Math.random() < 0.12 * tier && !e.boss) e.rootT = 0.9; }
      else if (el === 'dark') { e.mark = 0.1 * tier * p; e.markT = 3; }
      else if (el === 'light' && !(o && o.noChain)) this.chain(e, tier === 1 ? 1 : tier === 2 ? 2 : 3, this.cursorBase() * 0.9 * p);
    }
    chain(from, n, dmg) {
      let cur = from; const hit = new Set([from]);
      for (let k = 0; k < n; k++) {
        let best = null, bd = 52 * 52;
        for (const o of this.enemies) { if (o.dead || hit.has(o)) continue; const d = U.d2(cur.x, cur.y, o.x, o.y); if (d < bd) { bd = d; best = o; } }
        if (!best) break; hit.add(best);
        this.beams.push({ x1: cur.x, y1: cur.y, x2: best.x, y2: best.y, life: 0.14, max: 0.14, c: '#fff4c0' });
        this.damage(best, dmg, { src: 'chain', quiet: false, noChain: true }); cur = best;
      }
    }
    burstParts(x, y, c, n) { for (let i = 0; i < n; i++) { const a = U.rand(0, 6.28), s = U.rand(30, 120); this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: U.rand(0.3, 0.7), max: 0.7, c, s: 1 + (i % 3 === 0), g: 0 }); } }
    kill(e, o) {
      if (e.dead) return; e.dead = true; this.run.kills++; this.save.kills = (this.save.kills || 0) + 1; this.waveKills++;
      const cur = this.cursor; cur.burst = Math.min(1, cur.burst + 0.008 * (1 + this.S.burstCharge + this.boon.burstCharge)); cur.circle = Math.min(1, cur.circle + 0.006 * (1 + this.S.circleCharge));
      const col = e.boss ? '#e0c0ff' : e.type === 'gold_carrier' ? '#ffd860' : '#b9a6c8';
      for (let i = 0; i < (e.boss ? 40 : 9); i++) { const a = U.rand(0, 6.28), s = U.rand(25, 90); this.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: U.rand(0.3, 0.6), max: 0.6, c: i % 3 === 0 ? '#ffffff' : col, s: 1, g: 160 }); }
      let v = e.coin * (1 + this.S.coin + this.boon.coin) * (this.goldenT > 0 ? 2 : 1) * (e.type === 'gold_carrier' ? 1 + this.S.goldDrop : 1);
      if (Math.random() < this.S.midas) v *= 2;
      this.spawnCoins(e.x, e.y, Math.max(1, Math.round(v)));
      if (e.type === 'tanky' && Math.random() < 0.12 || e.type === 'gold_carrier' && Math.random() < 0.3 || e.boss) { const s = e.boss ? 8 * (this.stage + 1) : 1 + this.stage; this.run.shards += s; this.save.shards += s; this.emit('toast', { text: '+' + s + ' SHARD', c: '#6ab0ff' }); }
      this.dropCard(e);
      if (this.tier.fire >= 3 && o && o.src !== 'burn' && Math.random() < 0.25) { this.rings.push({ x: e.x, y: e.y, r: 2, max: 22, life: 0.25, t: 0.25, c: '#ff7a3a' }); this.enemies.forEach((q) => { if (!q.dead && U.d2(q.x, q.y, e.x, e.y) < 22 * 22) this.damage(q, this.cursorBase() * 2, { src: 'burn', quiet: true, noCrit: true }); }); }
      if (this.tier.tree >= 3 && Math.random() < 0.08) this.heal(this.castle.max * 0.01);
      sfx(e.boss ? 'boom' : 'ui');
      if (e.boss) { this.shake = 10; this.run.boss = true; }
    }
    spawnCoins(x, y, val) {
      const n = Math.min(val, val > 40 ? 10 : 5), per = val / n;
      for (let i = 0; i < n; i++) { const a = U.rand(0, 6.28), s = U.rand(20, 70); this.coins.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, z: 0, vz: U.rand(70, 120), v: per, age: 0, sp: 0 }); }
    }
    dropCard(e) {
      const luck = 1 + this.S.luck;
      let p = (0.006 + (e.type === 'gold_carrier' ? 0.06 : 0) + (e.type === 'tanky' ? 0.012 : 0)) * luck;
      if (e.boss) p = 1;
      let forced = false;
      if (!this.guaranteed && this.save.heroes.length === 0 && this.run.kills >= 22) { forced = true; p = 1; }
      if (Math.random() >= p) return;
      this.guaranteed = this.guaranteed || forced;
      const s = this.stage, odds = [0.84 - 0.06 * s, 0.14 + 0.04 * s, 0.018 + 0.015 * s, 0.002 + 0.005 * s];
      this.giveCard(D.randomCard(odds), e.x, e.y);
    }
    giveCard(card, x, y) {
      const h = OB.Save.addHero(card), c = D.parseCard(card), slot = OB.Save.firstEmptySlot();
      this.run.cards.push(card);
      if (slot >= 0) { this.save.slots[slot] = h.id; this.refreshLoadout(); }
      this.emit('card', { card, rarity: c.rarity, ri: c.ri, element: c.element, type: c.type, slot });
      sfx('drop', c.ri); OB.Save.save();
    }

    /* ---------- greed objects ---------- */
    openObj(o) {
      o.done = true; const m = 1 + this.S.goldDrop;
      if (o.kind === 'chest') {
        this.spawnCoins(o.x, o.y, Math.round((40 + 25 * this.wave) * (1 + this.stage * 3) * m * (1 + this.S.coin)));
        const sh = 2 + this.stage * 2; this.run.shards += sh; this.save.shards += sh;
        if (Math.random() < 0.45 * (1 + this.S.luck)) this.giveCard(D.randomCard([0.5, 0.35, 0.12, 0.03]), o.x, o.y);
        this.emit('toast', { text: 'CURSED CHEST! +' + sh + ' SHARD', c: '#ff7a8a' });
        for (let i = 0; i < 7; i++) { const p = this.edgePos(U.rand(0, 6.28), 0), e = this.mkEnemy('fast', p.x, p.y); e.hp *= 3; e.max = e.hp; e.coin = 3; this.enemies.push(e); }
        this.shake = 5; sfx('boom');
      } else {
        this.goldenT = 12; this.spawnCoins(o.x, o.y, Math.round(25 * this.wave * (1 + this.stage * 3) * m));
        this.emit('toast', { text: 'GOLDEN SHRINE: COINS x2', c: '#ffd860' }); sfx('levelup');
      }
      this.rings.push({ x: o.x, y: o.y, r: 3, max: 30, life: 0.4, t: 0.4, c: o.kind === 'chest' ? '#ff5a78' : '#ffd860' });
    }

    /* ---------- castle ---------- */
    hurtCastle(a) {
      const c = this.castle; c.hitT = 0;
      if (c.shield > 0) { const s = Math.min(c.shield, a); c.shield -= s; a -= s; }
      if (a > 0) { c.hp -= a; c.flash = 0.1; this.shake = Math.max(this.shake, 0.8); if (c.hurtSfx <= 0) { sfx('hurt'); c.hurtSfx = 0.35; } }
    }
    dominion(el) {
      const R = 150, base = this.cursorBase() * 7 * this.pw();
      this.rings.push({ x: this.cx, y: this.cy, r: 10, max: R, life: 0.7, t: 0.7, c: D.EL[el].c, big: true }); this.shake = Math.max(this.shake, 5); sfx('boom');
      const list = this.enemies.filter((e) => !e.dead && U.d2(e.x, e.y, this.cx, this.cy) < (R + e.r) * (R + e.r));
      if (el === 'light') { list.sort(() => Math.random() - 0.5).slice(0, 8).forEach((e) => { this.beams.push({ x1: e.x, y1: e.y - 90, x2: e.x, y2: e.y, life: 0.25, max: 0.25, c: '#fff4c0' }); this.damage(e, base * 1.6, { src: 'dominion', noChain: true }); }); }
      else list.forEach((e) => {
        this.damage(e, base, { src: 'dominion', kb: el === 'rock' ? 240 : 0, ox: this.cx, oy: this.cy });
        if (el === 'fire') { e.burnT = 3; e.burnDps = base * 0.2; } else if (el === 'dark') { e.mark = 0.3; e.markT = 5; } else if (el === 'tree') e.rootT = 1.6; else if (el === 'rock') e.rootT = 0.8;
      });
      if (el === 'tree') this.heal(this.castle.max * 0.12);
    }

    /* ---------- main update ---------- */
    update(dt) {
      dt = Math.min(dt, 0.05); this.t += dt; this.stateT += dt;
      if (this.prep) { this.idleUnits(dt); this.updateFx(dt); return; }
      const st = this.state;
      if (st === 'intro' && this.stateT > (this.save.heroes.length === 0 && this.save.runs < 1 ? 3.2 : 1.6)) this.startWave();
      if (st === 'fight' || st === 'intro') this.updateFight(dt);
      this.updateFx(dt);
    }
    idleUnits(dt) { this.units.forEach((u) => { if (u) { u.kick = Math.max(0, u.kick - dt * 6); u.glow = Math.max(0, u.glow - dt * 3); } }); const c = this.cursor; c.x += (c.tx - c.x) * Math.min(1, dt * 20); c.y += (c.ty - c.y) * Math.min(1, dt * 20); }
    updateFx(dt) {
      const f = (a, fn) => { for (let i = a.length - 1; i >= 0; i--) { if (fn(a[i], dt) === false) a.splice(i, 1); } };
      f(this.parts, (p) => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= 0.98; return p.life > 0; });
      f(this.floats, (p) => { p.life -= dt; p.y -= (p.crit ? 22 : 16) * dt; return p.life > 0; });
      f(this.rings, (r) => { r.t -= dt; r.r = r.max * (1 - Math.pow(r.t / r.life, 2)); return r.t > 0; });
      f(this.beams, (b) => { b.life -= dt; return b.life > 0; });
      this.shake = Math.max(0, this.shake - dt * 14);
      this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
      this.castle.flash = Math.max(0, this.castle.flash - dt); this.castle.hurtSfx -= dt;
      this.cursor.pulse = Math.max(0, this.cursor.pulse - dt);
    }
    updateFight(dt) {
      const c = this.cursor, cs = this.castle;
      /* cursor smoothing */
      const k = 1 - Math.exp(-dt * 28); c.x += (c.tx - c.x) * k; c.y += (c.ty - c.y) * k;
      if (c.surge > 0) c.surge -= dt;
      this.goldenT = Math.max(0, this.goldenT - dt);
      /* spawn */
      if (this.state === 'fight' && this.queue.length) { this.spawnT -= dt; if (this.spawnT <= 0) { this.spawnGroup(); this.spawnT = this.wave === 1 ? 2.2 : 1.7; } }
      /* passive charge */
      c.burst = Math.min(1, c.burst + dt * 0.02 * (1 + this.S.burstCharge + this.boon.burstCharge));
      c.circle = Math.min(1, c.circle + dt * 0.022 * (1 + this.S.circleCharge));
      /* castle regen */
      const healers = this.units.filter((u) => u && u.st.type === 'healer' && u.off <= 0).length;
      if (cs.hp > 0) this.heal(dt * (this.S.regen + healers * cs.max * 0.004));
      cs.hitT += dt; if (cs.hitT > 5 && cs.shield < cs.shieldMax) cs.shield = Math.min(cs.shieldMax, cs.shield + dt * 6);
      if (cs.hp <= 0) { this.lose(); return; }   // dead is dead: no last-frame heals
      /* cursor tick */
      c.tickT -= dt;
      if (c.tickT <= 0) {
        c.tickT = 0.32 / (1 + this.boon.tick); const R = this.radius(), base = this.cursorBase(); let n = 0;
        for (const e of this.enemies.slice()) {
          if (e.dead) continue; const rr = R + e.r * 0.5;
          if (U.d2(e.x, e.y, c.x, c.y) < rr * rr) { n++; this.damage(e, base, { src: 'cursor', kb: 85, ox: c.x, oy: c.y }); if (!e.dead) this.applyAll(e); }
        }
        c.burst = Math.min(1, c.burst + n * 0.0012 * (1 + this.S.burstCharge + this.boon.burstCharge));
        c.circle = Math.min(1, c.circle + n * 0.0012 * (1 + this.S.circleCharge));
      }
      /* dominion */
      D.ELEMENTS.forEach((el) => {
        if (this.tier[el] >= 3) { this.domT[el] = (this.domT[el] || 0) + dt; if (this.domT[el] > 11 * (1 - Math.min(0.6, this.S.dominion))) { this.domT[el] = 0; this.dominion(el); } }
      });
      this.updateUnits(dt); this.updateEnemies(dt); this.updateProj(dt); this.updateCoins(dt); this.updateObjs(dt);
      this.enemies = this.enemies.filter((e) => !e.dead);
      /* end conditions */
      if (cs.hp <= 0) { this.lose(); return; }
      if (this.state === 'fight' && !this.queue.length && !this.enemies.length) this.waveClear();
    }
    lose() { this.castle.hp = 0; if (this.state === 'defeat') return; this.state = 'defeat'; this.emit('end', { kind: 'defeat' }); sfx('lose'); }
    waveClear() {
      if (this.state !== 'fight') return;   // idempotent: a wave can only be cleared once
      const last = this.wave >= this.st.waves, sh = 1 + Math.floor(this.wave / 3);
      this.run.shards += sh; this.save.shards += sh;
      this.objs = []; OB.Save.save();
      if (last) { this.state = 'victory'; this.emit('end', { kind: 'victory' }); sfx('levelup'); }
      else { this.state = 'cleared'; this.emit('clear', { wave: this.wave, shards: sh }); }
    }

    /* ---------- units ---------- */
    updateUnits(dt) {
      const c = this.cursor, R = this.radius();
      this.units.forEach((u) => { if (u) { u.buffRate = 0; u.buffEl = 0; } });
      this.units.forEach((u) => {
        if (!u || u.off > 0 || u.st.type !== 'support') return;
        NEIGH[u.i].forEach((j) => { const v = this.units[j]; if (v) { v.buffRate += 0.25 * (1 + this.S.support); v.buffEl += 0.12 * (1 + this.S.support); } });
      });
      const inCircle = this.enemies.filter((e) => !e.dead && U.d2(e.x, e.y, c.x, c.y) < (R + e.r) * (R + e.r));
      this.units.forEach((u) => {
        if (!u) return; const st = u.st, s = this.sock(u.i);
        u.cd -= dt; u.kick = Math.max(0, u.kick - dt * 7); u.glow = Math.max(0, u.glow - dt * 3.5); u.off = Math.max(0, u.off - dt); u.healCd -= dt;
        u.face = c.x < s.x - 2 ? -1 : c.x > s.x + 2 ? 1 : u.face;
        if (u.off > 0) return;
        const mulD = (1 + this.boon.heroDmg + this.S.hymn * this.heroCount) * 1, rate = st.rate * (1 + u.buffRate);
        const power = 1 + u.buffEl, tier = this.tier[st.el] || 0;
        if (st.type === 'ranged' || st.type === 'support') {
          if (u.cd > 0) return;
          const dmgMul = st.type === 'support' ? 0.35 : 1;
          let tgt = null, bd = 1e9, focus = false;
          const pool = inCircle.length ? inCircle : this.enemies;
          for (const e of pool) { if (e.dead) continue; const d = U.d2(e.x, e.y, s.x, s.y); if ((inCircle.length || d < st.range * st.range) && d < bd) { bd = d; tgt = e; } }
          if (tgt) {
            focus = inCircle.length > 0;
            this.proj.push({ x: s.x, y: s.y - 6, tg: tgt, dmg: st.dmg * mulD * dmgMul * (focus ? 1.5 : 1), el: st.el, tier, power, sp: 230, life: 3, ri: st.ri });
            u.cd = 1 / rate; u.kick = 1; u.glow = 0.5;
          }
        } else if (st.type === 'melee') {
          if (u.cd > 0) return;
          const a0 = Math.atan2(s.y - this.cy, s.x - this.cx); const ca = Math.atan2(c.y - this.cy, c.x - this.cx);
          let da = Math.abs(((ca - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI); da = Math.PI - da;
          const cd = Math.hypot(c.x - this.cx, c.y - this.cy), near = this.enemies.some((e) => !e.dead && U.d2(e.x, e.y, s.x, s.y) < 55 * 55 && Math.abs(((Math.atan2(e.y - this.cy, e.x - this.cx) - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) > Math.PI - 1.2);
          if ((da < 0.8 && cd < 150) || near) {
            let hits = 0;
            this.enemies.slice().forEach((e) => {
              if (e.dead) return; const d = Math.hypot(e.x - s.x, e.y - s.y); if (d > st.range + e.r + 14) return;
              const ea = Math.atan2(e.y - this.cy, e.x - this.cx); let de = Math.abs(((ea - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI); de = Math.PI - de;
              if (de < 1.15) { hits++; this.damage(e, st.dmg * mulD * (1 + (power - 1)), { src: 'hero', kb: 120, ox: this.cx, oy: this.cy }); if (!e.dead && tier > 0) this.applyEl(e, st.el, tier, null); }
            });
            if (hits || near) { this.rings.push({ x: s.x + Math.cos(a0) * 8, y: s.y + Math.sin(a0) * 8, r: 3, max: st.range, life: 0.22, t: 0.22, c: D.EL[st.el].c, arc: a0 }); u.cd = 1 / rate; u.kick = 1; u.glow = 0.8; }
            else u.cd = 0.15;
          }
        } else if (st.type === 'healer') {
          const dc = Math.hypot(c.x - this.cx, c.y - this.cy);
          if (dc < 30 && u.healCd <= 0 && this.castle.hp < this.castle.max) {
            this.heal(st.heal * 2.4 * (1 + this.S.support * 0.3)); u.healCd = 1.3 / (1 + u.buffRate); u.kick = 1; u.glow = 1;
            this.rings.push({ x: this.cx, y: this.cy, r: 4, max: 36, life: 0.4, t: 0.4, c: '#7dff9a' }); sfx('pick');
          }
        }
      });
    }
    updateProj(dt) {
      for (let i = this.proj.length - 1; i >= 0; i--) {
        const p = this.proj[i]; p.life -= dt;
        if (p.hostile) { p.x += (p.tx - p.x) * Math.min(1, dt * 5); p.y += (p.ty - p.y) * Math.min(1, dt * 5); if (Math.hypot(p.tx - p.x, p.ty - p.y) < 4 || p.life <= 0) { this.hurtCastle(p.dmg); this.proj.splice(i, 1); } continue; }
        if (!p.tg || p.tg.dead) { let b = null, bd = 1e9; for (const e of this.enemies) { if (e.dead) continue; const d = U.d2(e.x, e.y, p.x, p.y); if (d < bd) { bd = d; b = e; } } p.tg = b; }
        if (!p.tg || p.life <= 0) { this.proj.splice(i, 1); continue; }
        const dx = p.tg.x - p.x, dy = p.tg.y - p.y, d = Math.hypot(dx, dy) || 1, st = p.sp * dt;
        p.px = p.x; p.py = p.y;
        if (d <= st + p.tg.r) { this.damage(p.tg, p.dmg, { src: 'hero', kb: 40, ox: p.x, oy: p.y }); if (!p.tg.dead && p.tier > 0) this.applyEl(p.tg, p.el, p.tier, null); this.proj.splice(i, 1); }
        else { p.x += (dx / d) * st; p.y += (dy / d) * st; }
      }
    }

    /* ---------- enemies ---------- */
    updateEnemies(dt) {
      const list = this.enemies, cs = this.castle;
      for (const e of list) {
        if (e.dead) continue;
        e.anim += dt; e.flash = Math.max(0, e.flash - dt); e.markT -= dt; e.slowT -= dt; e.rootT -= dt;
        if (e.burnT > 0) { e.burnT -= dt; e.burnAcc += dt; if (e.burnAcc >= 0.5) { e.burnAcc -= 0.5; this.damage(e, e.burnDps * 0.5, { src: 'burn', noCrit: true, quiet: true }); if (e.dead) continue; if (this.tier.fire >= 2 && Math.random() < 0.3) { const q = list.find((o) => o !== e && !o.dead && o.burnT <= 0 && U.d2(o.x, o.y, e.x, e.y) < 18 * 18); if (q) { q.burnT = 2; q.burnDps = e.burnDps * 0.7; } } } }
        e.x += e.vx * dt; e.y += e.vy * dt; const damp = Math.exp(-dt * 7); e.vx *= damp; e.vy *= damp;
        const dx = this.cx - e.x, dy = this.cy - e.y, d = Math.hypot(dx, dy) || 1;
        const q = (dx * dx) / ((CAST_A + e.r * 0.4) * (CAST_A + e.r * 0.4)) + (dy * dy) / ((CAST_B + e.r * 0.4) * (CAST_B + e.r * 0.4));
        e.face = dx >= 0 ? 1 : -1;
        const sf = (e.rootT > 0 ? 0 : 1) * (e.slowT > 0 ? 1 - e.slowF : 1);
        if (e.stop && d < e.stop) {
          e.cd -= dt; if (e.cd <= 0) { e.cd = 1.8; this.proj.push({ hostile: true, x: e.x, y: e.y, tx: this.cx, ty: this.cy, dmg: e.dmg * 1.2, life: 1.2 }); }
        } else if (q < 1) {
          cs.hitT = 0; this.hurtCastle(e.dmg * dt); if (this.S.thorns > 0) this.damage(e, this.S.thorns * dt * (1 + this.stage * 2), { src: 'burn', noCrit: true, quiet: true });
        } else if (sf > 0) { e.x += (dx / d) * e.spd * sf * dt; e.y += (dy / d) * e.spd * sf * dt; }
        /* mechanics */
        if (e.type === 'mechanic' && !e.boss) {
          e.cd -= dt;
          if (this.st.mechName === 'snuffer' && e.cd <= 0) { e.cd = 5; const us = this.units.filter((u) => u && u.off <= 0); const u = U.pick(us); if (u) { u.off = 4; const s = this.sock(u.i); this.beams.push({ x1: e.x, y1: e.y, x2: s.x, y2: s.y, life: 0.3, max: 0.3, c: '#6a4a8a' }); } }
          if (this.st.mechName === 'bell' && e.cd <= 0) { e.cd = 4; this.rings.push({ x: e.x, y: e.y, r: 2, max: 40, life: 0.4, t: 0.4, c: '#ffd860' }); list.forEach((o) => { if (!o.dead && U.d2(o.x, o.y, e.x, e.y) < 40 * 40) o.hp = Math.min(o.max, o.hp + o.max * 0.12); }); }
        }
        if (e.boss) {
          e.slamCd -= dt; e.summonCd -= dt;
          if (e.tele > 0) { e.tele -= dt; if (e.tele <= 0) { this.hurtCastle(cs.max * 0.12); this.rings.push({ x: this.cx, y: this.cy, r: 4, max: 70, life: 0.4, t: 0.4, c: '#ff5a78' }); this.shake = 8; sfx('boom'); } }
          else if (e.slamCd <= 0) { e.tele = 1.2; e.slamCd = 8; }
          if (e.summonCd <= 0) { e.summonCd = 9; for (let i = 0; i < 6; i++) { const m = this.mkEnemy('small', e.x + U.rand(-12, 12), e.y + U.rand(-12, 12)); this.enemies.push(m); } }
        }
      }
      /* soft separation for a tight swarm */
      const n = list.length;
      for (let i = 0; i < n; i++) { const a = list[i]; if (a.dead) continue; for (let j = i + 1; j < n; j++) { const b = list[j]; if (b.dead) continue; const dx = b.x - a.x, dy = b.y - a.y, md = (a.r + b.r) * 0.7; if (Math.abs(dx) > md || Math.abs(dy) > md) continue; const d2 = dx * dx + dy * dy; if (d2 < md * md && d2 > 0.01) { const d = Math.sqrt(d2), p = (md - d) * 0.25; a.x -= (dx / d) * p; a.y -= (dy / d) * p; b.x += (dx / d) * p; b.y += (dy / d) * p; } } }
    }

    /* ---------- coins & objs ---------- */
    updateCoins(dt) {
      const c = this.cursor, mag = this.S.magnet + this.boon.magnet;
      for (let i = this.coins.length - 1; i >= 0; i--) {
        const k = this.coins[i]; k.age += dt;
        const dc = Math.hypot(k.x - this.cx, k.y - this.cy), dm = Math.hypot(k.x - c.x, k.y - c.y);
        const pull = k.age > 0.55 && (dc < 70 + mag || dm < 26 + mag || k.age > 2);
        if (!pull) { k.x += k.vx * dt; k.y += k.vy * dt; k.vx *= 0.96; k.vy *= 0.96; k.vz -= 380 * dt; k.z += k.vz * dt; if (k.z < 0) { k.z = 0; k.vz = Math.abs(k.vz) * 0.45; } }
        else { k.sp = Math.min(k.sp + (520 + mag * 4) * dt, 300); k.z = Math.max(0, k.z - 60 * dt); const dx = this.cx - k.x, dy = this.cy - 4 - k.y, d = Math.hypot(dx, dy) || 1; k.x += (dx / d) * k.sp * dt; k.y += (dy / d) * k.sp * dt; }
        if (Math.hypot(k.x - this.cx, k.y - (this.cy - 4)) < 12 && k.age > 0.4) {
          const v = Math.max(1, Math.round(k.v)); this.save.coins += v; this.run.coins += v; sfx('coin'); this.coins.splice(i, 1); OB.Save.save();
        }
      }
    }
    updateObjs(dt) {
      const c = this.cursor, R = this.radius() * 0.7 + 6;
      for (let i = this.objs.length - 1; i >= 0; i--) {
        const o = this.objs[i]; o.life -= dt;
        if (Math.hypot(o.x - c.x, o.y - c.y) < R) o.prog += dt; else o.prog = Math.max(0, o.prog - dt * 0.4);
        if (o.prog >= o.need && !o.done) { this.openObj(o); this.objs.splice(i, 1); } else if (o.life <= 0) this.objs.splice(i, 1);
      }
    }
  }
  OB.Battle = Battle;
})(window.OB);
