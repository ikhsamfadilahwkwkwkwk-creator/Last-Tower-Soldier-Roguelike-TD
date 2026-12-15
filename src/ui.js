/* DOM menus: prep screen, SLOTS (inspection, filters, lock, salvage preview, forge, merge), recruit, pause, boon, result. */
window.OB = window.OB || {};
(function (OB) {
  const D = OB.D, U = OB.U, Save = OB.Save;
  const $ = (s) => document.querySelector(s);
  const UI = (OB.UI = { sel: { slot: 0, card: null }, fEl: 'all', fType: 'all', salv: false, marks: new Set() });
  const LOCK = '<svg viewBox="0 0 8 8" shape-rendering="crispEdges"><path d="M2 3V2a2 2 0 0 1 4 0v1h1v5H1V3zm1 0h2V2a1 1 0 0 0-2 0z"/></svg>';
  const ELCOL = (e) => D.EL[e].c;
  const img = (card, cls) => '<img class="' + (cls || 'cardimg') + '" src="' + D.cardPath(card) + '" alt="">';
  const nm = (c) => D.EL[c.element].name + ' ' + D.TYPE[c.type].name;

  UI.init = (game) => {
    UI.game = game;
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act],button[id]'); if (!b) return;
      const act = b.dataset.act, id = b.id; OB.Audio.init();
      if (id === 'btn-start') game.startRun();
      else if (id === 'btn-slots') UI.openSlots();
      else if (id === 'btn-skills') UI.openSkills();
      else if (id === 'btn-recruit') UI.recruit();
      else if (id === 'btn-snd') { Save.data.opts.sound = !Save.data.opts.sound; OB.Audio.setOn(Save.data.opts.sound); Save.save(); UI.refreshPrep(); }
      else if (id === 'btn-rst') UI.resetSave();
      else if (id === 'btn-pause') game.pause();
      else if (act) UI.act(act, b);
    });
    $('#sl-grid').addEventListener('click', UI.gridClick);
    $('#sl-slots').addEventListener('click', (e) => { const s = e.target.closest('.slot'); if (!s) return; UI.sel.slot = +s.dataset.i; const hid = Save.data.slots[UI.sel.slot]; if (hid != null) UI.sel.card = hid; OB.Audio.ui(); UI.renderSlots(); });
    $('#sl-inspect').addEventListener('click', UI.inspectClick);
    $('#sl-filters').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (!b) return; if (b.dataset.k === 'el') UI.fEl = b.dataset.f; else UI.fType = b.dataset.f; UI.renderSlots(); });
    $('#stage-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (!b || b.classList.contains('lock')) return; Save.data.stage = +b.dataset.s; Save.save(); OB.Audio.ui(); game.rebuildPrep(); UI.refreshPrep(); });
    $('#elrow').addEventListener('click', (e) => { const c = e.target.closest('[data-el]'); if (!c) return; UI.showElTip(c.dataset.el); });
    OB.Tree.init($('#tree'), $('#sk-detail'), () => { UI.syncSkillHdr(); UI.refreshPrep(); game.rebuildPrep(); });
  };
  UI.show = (id) => { const e = $(id); if (e) e.hidden = false; };
  UI.hide = (id) => { const e = $(id); if (e) e.hidden = true; };
  UI.hideAll = () => ['#prep', '#slots', '#skills', '#recruit', '#pause', '#boon', '#result', '#btn-pause'].forEach(UI.hide);

  UI.act = (a, b) => {
    const game = UI.game;
    if (a === 'close') { const p = b.closest('.panel,.modal'); if (p) p.hidden = true; UI.salv = false; UI.marks.clear(); game.rebuildPrep(); UI.refreshPrep(); OB.Audio.ui(); }
    else if (a === 'center') OB.Tree.center();
    else if (a === 'salvmode') { UI.salv = !UI.salv; UI.marks.clear(); UI.renderSlots(); }
    else if (a === 'merge') UI.merge();
    else if (a === 'resume') game.resume();
    else if (a === 'snd') { Save.data.opts.sound = !Save.data.opts.sound; OB.Audio.setOn(Save.data.opts.sound); Save.save(); UI.refreshPause(); }
    else if (a === 'touch') { Save.data.opts.touch = Save.data.opts.touch === 'offset' ? 'direct' : 'offset'; Save.save(); UI.refreshPause(); }
    else if (a === 'retreat') { UI.hide('#pause'); game.mode = 'battle'; game.battle.retreat(); }
    else if (a === 'again') { if (b.id === 'rc-again') UI.recruit(); else { UI.hide('#result'); game.startRun(); } }
    else if (a === 'menu') { UI.hide('#result'); game.toPrep(); }
  };

  /* ---------- prep ---------- */
  UI.refreshPrep = () => {
    const s = Save.data;
    $('#p-coins').textContent = U.fmt(s.coins); $('#p-shards').textContent = U.fmt(s.shards); $('#p-crowns').textContent = U.fmt(s.crowns);
    $('#btn-snd').textContent = s.opts.sound ? 'SND' : 'MUTE';
    $('#stage-tabs').innerHTML = D.STAGES.map((st, i) => '<button data-s="' + i + '" class="' + (i === s.stage ? 'on ' : '') + (i >= s.unlocked ? 'lock' : '') + '">' + st.roman + '</button>').join('');
    const cnt = s.heroes.length, eq = s.slots.filter((x) => x != null).length, st = D.STAGES[s.stage];
    $('#p-info').textContent = st.name + ' - BEST ' + (s.best[s.stage] || 0) + '/' + st.waves + (cnt === 0 ? ' - NO HEROES: FIGHT, THEN RECRUIT' : ' - ' + eq + '/7 DEPLOYED');
    $('#btn-slots').textContent = 'SLOTS (7)';
    const rc = UI.recruitCost(); $('#btn-recruit').textContent = 'RECRUIT ' + rc; $('#btn-recruit').disabled = false;
    const C = OB.Battle.counts(s);
    $('#elrow').innerHTML = D.ELEMENTS.map((e) => { const n = C.cnt[e], t = C.tier[e]; return '<button class="elchip' + (t ? ' act' : '') + '" data-el="' + e + '" style="--c:' + ELCOL(e) + '"><img src="assets/ui/badges/badge_' + e + '_3x.png" alt=""><span>' + D.EL[e].name + '</span><b>' + n + '</b><span class="pips"><i class="' + (n >= 2 ? 'on' : '') + '"></i><i class="' + (n >= 3 ? 'on' : '') + '"></i><i class="' + (n >= 4 ? 'on' : '') + '"></i></span></button>'; }).join('');
  };
  UI.showElTip = (e) => { const el = D.EL[e], t = $('#eltip'); t.innerHTML = '<b style="color:' + el.c + '">' + el.name + ' - ' + el.fx + '</b><br>' + el.tip.join('<br>') + '<br><span style="color:#9a8aa0">THRESHOLDS 2 / 3 / 4</span>'; t.hidden = false; clearTimeout(UI.tipT); UI.tipT = setTimeout(() => (t.hidden = true), 4200); };
  UI.resetSave = () => { if (UI._rst) { Save.reset(); OB.Audio.setOn(true); UI._rst = 0; UI.game.rebuildPrep(); UI.refreshPrep(); $('#btn-rst').textContent = 'RST'; } else { UI._rst = 1; $('#btn-rst').textContent = 'SURE?'; setTimeout(() => { UI._rst = 0; $('#btn-rst').textContent = 'RST'; }, 3000); } };

  /* ---------- slots ---------- */
  UI.openSlots = () => { UI.show('#slots'); UI.salv = false; UI.marks.clear(); const s = Save.data; if (UI.sel.card == null || !Save.hero(UI.sel.card)) UI.sel.card = null; UI.renderSlots(); };
  UI.visible = () => {
    const rank = (h) => D.parseCard(h.card).ri;
    return Save.data.heroes.filter((h) => { const c = D.parseCard(h.card); return (UI.fEl === 'all' || c.element === UI.fEl) && (UI.fType === 'all' || c.type === UI.fType); }).sort((a, b) => rank(b) - rank(a) || b.lvl - a.lvl || a.id - b.id);
  };
  UI.renderSlots = () => {
    const s = Save.data; $('#sl-title').textContent = 'SLOTS (7)'; $('#sl-shards').textContent = U.fmt(s.shards); $('#sl-salv').classList.toggle('on', UI.salv);
    $('#sl-slots').innerHTML = s.slots.map((id, i) => { const h = id != null && Save.hero(id); return '<button class="slot' + (i === UI.sel.slot ? ' sel' : '') + '" data-i="' + i + '"><span class="n">' + (i + 1) + '</span>' + (h ? img(h.card) : '') + '</button>'; }).join('');
    const fe = ['all'].concat(D.ELEMENTS), ft = ['all'].concat(D.TYPES);
    $('#sl-filters').innerHTML = '<div class="fr">' + fe.map((f) => '<button class="btn' + (UI.fEl === f ? ' on' : '') + '" data-k="el" data-f="' + f + '">' + (f === 'all' ? 'ALL' : D.EL[f].name) + '</button>').join('') + '</div><div class="fr">' + ft.map((f) => '<button class="btn' + (UI.fType === f ? ' on' : '') + '" data-k="ty" data-f="' + f + '">' + (f === 'all' ? 'ALL' : D.TYPE[f].name) + '</button>').join('') + '</div>';
    const list = UI.visible(), eqSlot = (id) => s.slots.indexOf(id);
    $('#sl-grid').innerHTML = list.length ? list.map((h) => { const c = D.parseCard(h.card), e = eqSlot(h.id); return '<div class="card' + (UI.sel.card === h.id ? ' sel' : '') + (e >= 0 ? ' eqd' : '') + (UI.marks.has(h.id) ? ' mark' : '') + '" data-id="' + h.id + '" data-r="' + c.ri + '">' + img(h.card) + (e >= 0 ? '<span class="bd">' + (e + 1) + '</span>' : '') + '<span class="lv" style="color:' + D.RCOL[c.rarity] + '">L' + h.lvl + '</span><button class="lk' + (h.lock ? ' on' : '') + '" data-lock="' + h.id + '" aria-label="Lock">' + LOCK + '</button><span class="chk">X</span></div>'; }).join('') : '<div style="grid-column:1/-1;color:#9a8aa0;padding:10px">' + (s.heroes.length ? 'NO CARDS MATCH THIS FILTER' : 'NO HEROES YET. FIGHT A RUN FOR DROPS OR PRESS RECRUIT.') + '</div>';
    UI.renderInspect(); UI.renderSalvBar();
  };
  UI.gridClick = (e) => {
    const lk = e.target.closest('[data-lock]');
    if (lk) { const h = Save.hero(+lk.dataset.lock); if (h) { h.lock = !h.lock; UI.marks.delete(h.id); Save.save(); UI.renderSlots(); } return; }
    const c = e.target.closest('.card'); if (!c) return; const id = +c.dataset.id, h = Save.hero(id); if (!h) return;
    OB.Audio.ui();
    if (UI.salv) { if (h.lock || Save.data.slots.includes(id)) { OB.Render.toast('LOCKED OR EQUIPPED', '#ff8a98'); return; } if (UI.marks.has(id)) UI.marks.delete(id); else UI.marks.add(id); }
    else UI.sel.card = id;
    UI.renderSlots();
  };
  UI.renderInspect = () => {
    const s = Save.data, el = $('#sl-inspect'), h = UI.sel.card != null && Save.hero(UI.sel.card);
    if (!h) { el.innerHTML = '<span style="color:#9a8aa0">TAP A CARD TO INSPECT IT. SELECT A SLOT, THEN EQUIP.</span>'; return; }
    const c = D.parseCard(h.card), st = OB.Battle.heroStat(h, s.skills), cur = s.slots[UI.sel.slot] != null ? Save.hero(s.slots[UI.sel.slot]) : null, cs = cur && cur.id !== h.id ? OB.Battle.heroStat(cur, s.skills) : null;
    const T = D.TYPE[c.type];
    const cmp = (a, b, f) => { if (!cs) return ''; const d = a - b; return Math.abs(d) < 0.005 ? '<span class="eq"> =</span>' : d > 0 ? '<span class="up"> &#9650;' + f(Math.abs(d)) + '</span>' : '<span class="dn"> &#9660;' + f(Math.abs(d)) + '</span>'; };
    const f1 = (v) => (v >= 100 ? Math.round(v) : v.toFixed(1));
    const eqAt = s.slots.indexOf(h.id), fc = D.forgeCost(h.lvl);
    el.innerHTML = '<div class="ins"><div class="pic">' + img(h.card) + '</div><div style="flex:1;min-width:0"><h3 style="color:' + D.RCOL[c.rarity] + '">' + nm(c) + '</h3><span style="color:#9a8aa0">' + c.rarity + ' LV ' + h.lvl + '/' + D.FORGE_MAX + '</span>' +
      '<div class="st"><span>DMG ' + (c.type === 'healer' ? 'HEAL ' + f1(st.heal) : f1(st.dmg)) + (c.type === 'healer' ? cmp(st.heal, cs ? cs.heal : 0, f1) : cmp(st.dmg, cs ? cs.dmg : 0, f1)) + '</span><span>SPD ' + st.rate.toFixed(2) + cmp(st.rate, cs ? cs.rate : 0, (v) => v.toFixed(2)) + '</span><span>RNG ' + st.range + cmp(st.range, cs ? cs.range : 0, (v) => Math.round(v)) + '</span><span style="color:' + ELCOL(c.element) + '">' + D.EL[c.element].fx + '</span></div>' +
      '<div class="sk">' + T.skill + ' ' + D.EL[c.element].name + ' resonance via 2/3/4 matching.</div>' +
      '<div class="row"><button class="btn sm" data-ins="equip">' + (eqAt === UI.sel.slot ? 'EQUIPPED' : 'EQUIP SLOT ' + (UI.sel.slot + 1)) + '</button>' + (eqAt >= 0 ? '<button class="btn sm" data-ins="unequip">UNEQUIP</button>' : '') + '<button class="btn sm" data-ins="forge"' + (h.lvl >= D.FORGE_MAX || s.shards < fc ? ' disabled' : '') + '>' + (h.lvl >= D.FORGE_MAX ? 'MAX' : 'FORGE ' + fc + ' SHARD') + '</button></div></div></div>';
  };
  UI.inspectClick = (e) => {
    const b = e.target.closest('[data-ins]'); if (!b) return; const s = Save.data, h = Save.hero(UI.sel.card); if (!h) return; OB.Audio.ui();
    if (b.dataset.ins === 'equip') UI.equip(h.id, UI.sel.slot);
    else if (b.dataset.ins === 'unequip') { const i = s.slots.indexOf(h.id); if (i >= 0) s.slots[i] = null; Save.save(); }
    else if (b.dataset.ins === 'forge') { const c = D.forgeCost(h.lvl); if (h.lvl < D.FORGE_MAX && s.shards >= c) { s.shards -= c; h.lvl++; OB.Audio.levelup(); Save.save(); } }
    UI.renderSlots();
  };
  UI.equip = (id, slot) => {
    const s = Save.data, from = s.slots.indexOf(id), disp = s.slots[slot];
    if (from === slot) return; if (from >= 0) s.slots[from] = disp != null ? disp : null;
    s.slots[slot] = id; Save.save();
  };
  UI.renderSalvBar = () => {
    const bar = $('#sl-salvbar'); bar.hidden = !UI.salv; if (!UI.salv) return;
    const hs = [...UI.marks].map((id) => Save.hero(id)).filter(Boolean); let total = 0;
    const names = hs.map((h) => { const c = D.parseCard(h.card); total += D.RSALV[c.ri] * (1 + (h.lvl - 1) * 0.5); return nm(c) + ' L' + h.lvl; });
    total = Math.round(total);
    bar.innerHTML = '<b>SALVAGE PREVIEW: ' + hs.length + ' CARDS = +' + total + ' SHARDS</b><div class="lst">' + (names.length ? names.join(', ') : 'TAP CARDS TO MARK THEM. LOCKED / EQUIPPED CARDS ARE SAFE.') + '</div><div class="mrow" style="margin:0;justify-content:flex-start"><button class="btn go" data-sv="ok"' + (hs.length ? '' : ' disabled') + '>CONFIRM SALVAGE</button><button class="btn" data-sv="rare">MARK RARE</button><button class="btn" data-sv="no">CANCEL</button></div>';
    bar.onclick = (e) => {
      const b = e.target.closest('[data-sv]'); if (!b) return;
      if (b.dataset.sv === 'no') { UI.salv = false; UI.marks.clear(); }
      else if (b.dataset.sv === 'rare') { Save.data.heroes.forEach((h) => { if (!h.lock && !Save.data.slots.includes(h.id) && D.parseCard(h.card).ri === 0) UI.marks.add(h.id); }); }
      else { Save.data.shards += total; const ids = new Set(UI.marks); Save.data.heroes = Save.data.heroes.filter((h) => !ids.has(h.id)); if (ids.has(UI.sel.card)) UI.sel.card = null; UI.marks.clear(); UI.salv = false; OB.Audio.coin(); OB.Render.toast('+' + total + ' SHARDS', '#6ab0ff'); Save.save(true); }
      UI.renderSlots();
    };
  };
  UI.merge = () => {
    const s = Save.data; let done = false;
    for (let ri = 0; ri < 3 && !done; ri++) {
      const pool = s.heroes.filter((h) => !h.lock && !s.slots.includes(h.id) && D.parseCard(h.card).ri === ri);
      if (pool.length < 3) continue; const cost = D.MERGE_COST[ri];
      if (s.shards < cost) { OB.Render.toast('NEED ' + cost + ' SHARDS', '#ff8a98'); UI.mergeMsg('NEED ' + cost + ' SHARDS TO MERGE ' + D.RARITIES[ri].toUpperCase()); return; }
      pool.sort((a, b) => a.lvl - b.lvl).slice(0, 3).forEach((h) => s.heroes.splice(s.heroes.indexOf(h), 1)); s.shards -= cost;
      const card = D.randomCard([0, 0, 0, 0].map((_, i) => (i === ri + 1 ? 1 : 0))), nh = Save.addHero(card); Save.save(true); OB.Audio.drop(ri + 1); UI.sel.card = nh.id; UI.showCard(card, 'MERGED INTO ' + D.RARITIES[ri + 1].toUpperCase(), false); done = true;
    }
    if (!done) UI.mergeMsg('NEED 3 UNLOCKED, UNEQUIPPED CARDS OF THE SAME RARITY');
    UI.renderSlots();
  };
  UI.mergeMsg = (t) => { const el = $('#sl-inspect'); el.insertAdjacentHTML('afterbegin', '<div style="color:#ff8a98;margin-bottom:3px">' + t + '</div>'); };

  /* ---------- recruit ---------- */
  UI.recruitCost = () => Math.max(10, Math.round(D.RECRUIT_COST * (1 - Math.min(0.5, Save.data.skills.D3 ? OB.D.skillStats(Save.data.skills).luck * 0.4 : 0))));
  UI.recruit = () => {
    const s = Save.data, cost = UI.recruitCost();
    if (s.coins < cost) { UI.show('#recruit'); $('#rc-card').className = ''; $('#rc-card').innerHTML = ''; $('#rc-info').innerHTML = 'NEED ' + cost + ' COINS<br><span style="color:#9a8aa0">FIGHT A RUN TO EARN MORE</span>'; $('#rc-again').textContent = 'RECRUIT ' + cost; $('#rc-again').disabled = true; return; }
    s.coins -= cost; const card = D.randomCard(), h = Save.addHero(card), slot = Save.firstEmptySlot(); let note = 'ADDED TO COLLECTION';
    if (slot >= 0) { s.slots[slot] = h.id; note = 'DEPLOYED TO SLOT ' + (slot + 1); }
    Save.save(true); OB.Audio.drop(D.parseCard(card).ri); UI.showCard(card, note, true);
  };
  UI.showCard = (card, note, canAgain) => {
    const c = D.parseCard(card), cost = UI.recruitCost();
    UI.show('#recruit'); $('#rc-card').className = 'r' + c.ri; $('#rc-card').innerHTML = img(card, ''); $('#rc-info').innerHTML = '<b style="color:' + D.RCOL[c.rarity] + '">' + c.rarity.toUpperCase() + ' ' + nm(c) + '</b><br><span style="color:#9a8aa0">' + note + '</span>';
    $('#rc-again').hidden = !canAgain; $('#rc-again').textContent = 'RECRUIT ' + cost; $('#rc-again').disabled = Save.data.coins < cost; UI.refreshPrep(); if (!$('#slots').hidden) UI.renderSlots();
  };
  UI.openSkills = () => { UI.show('#skills'); $('#sk-coins').textContent = U.fmt(Save.data.coins); $('#sk-crowns').textContent = U.fmt(Save.data.crowns); OB.Tree.show(); };
  UI.syncSkillHdr = () => { $('#sk-coins').textContent = U.fmt(Save.data.coins); $('#sk-crowns').textContent = U.fmt(Save.data.crowns); };

  /* ---------- pause / boon / result ---------- */
  UI.refreshPause = () => { $('#pz-snd').textContent = 'SOUND: ' + (Save.data.opts.sound ? 'ON' : 'OFF'); $('#pz-touch').textContent = 'TOUCH: ' + (Save.data.opts.touch === 'offset' ? 'OFFSET DRAG' : 'DIRECT'); };
  UI.showPause = () => { UI.refreshPause(); UI.show('#pause'); };
  UI.showBoon = (wave, shards) => {
    const pool = D.BOONS.slice().sort(() => Math.random() - 0.5).slice(0, 3);
    $('#bn-title').textContent = 'WAVE ' + wave + ' CLEARED - CHOOSE A BOON';
    $('#bn-cards').innerHTML = pool.map((b, i) => '<button class="boon" data-b="' + i + '"><b>' + b.name + '</b><span>' + b.desc + '</span></button>').join('');
    $('#bn-cards').onclick = (e) => { const b = e.target.closest('[data-b]'); if (!b) return; UI.hide('#boon'); UI.game.boonPicked(pool[+b.dataset.b]); };
    UI.show('#boon');
  };
  UI.showResult = (r) => {
    $('#rs-title').textContent = r.kind === 'victory' ? 'VICTORY' : r.kind === 'retreat' ? 'RETREATED' : 'CITADEL FALLEN'; $('#rs-title').style.color = r.kind === 'victory' ? '#7dff9a' : r.kind === 'retreat' ? '#f2c14e' : '#ff6a7a';
    const cards = r.cards.map((c) => { const p = D.parseCard(c); return '<span style="color:' + D.RCOL[p.rarity] + '">' + nm(p) + '</span>'; }).join(', ');
    $('#rs-body').innerHTML = '<span class="k">WAVE</span> ' + r.wave + '/' + r.max + ' &nbsp; <span class="k">KILLS</span> ' + r.kills + '<br><span class="k">COINS KEPT</span> <b style="color:#ffd860">+' + U.fmt(r.coins) + '</b> &nbsp; <span class="k">SHARDS</span> <b style="color:#6ab0ff">+' + r.shards + '</b>' + (r.crown ? '<br><b style="color:#ffe9a0">+1 CROWN' + (r.unlock ? ' - STAGE ' + r.unlock + ' UNLOCKED' : '') + '</b>' : '') + (cards ? '<br><span class="k">CARDS</span> ' + cards : '') + '<br><span style="color:#9a8aa0">EVERYTHING YOU COLLECTED IS KEPT. SPEND IT AND RETURN STRONGER.</span>';
    UI.show('#result');
  };
})(window.OB);
