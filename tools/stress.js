/* Exercises rare code paths headlessly: bosses, chests/shrines, Dominion (4 matching), mechanics, all 3 stages. */
global.window = global; global.localStorage = { _: {}, getItem(k) { return this._[k] || null; }, setItem(k, v) { this._[k] = v; }, removeItem(k) { delete this._[k]; } };
['util', 'data', 'castle_data', 'save', 'battle'].forEach((f) => require('../src/' + f + '.js'));
const OB = global.OB; let fails = 0;
for (const el of OB.D.ELEMENTS) for (let stage = 0; stage < 3; stage++) {
  OB.Save.reset(); const s = OB.Save.data;
  s.skills = {}; OB.D.NODES.forEach((n) => (s.skills[n.id] = 5));
  ['melee', 'ranged', 'healer', 'support', 'ranged', 'melee', 'ranged'].forEach((t, i) => { const h = OB.Save.addHero(t + '_mythical_1_' + (i < 4 ? el : 'fire')); h.lvl = 10; s.slots[i] = h.id; });
  s.unlocked = 3; const b = new OB.Battle(s, stage, 420, 200); let t = 0, objs = 0, doms = 0, ang = 0;
  try {
    while (t < 900 && !['victory', 'defeat'].includes(b.state)) {
      if (b.state === 'cleared') { b.pickBoon(OB.D.BOONS[Math.floor(Math.random() * OB.D.BOONS.length)]); b.nextWave(); }
      ang += 0.05; const o = b.objs[0]; b.moveCursor(o ? o.x : b.cx + Math.cos(ang) * 60, o ? o.y : b.cy + Math.sin(ang) * 40);
      if (b.cursor.burst >= 1 || b.cursor.circle >= 1) b.burst();
      objs = Math.max(objs, b.objs.length); b.update(0.05); t += 0.05; b.ev.length = 0;
    }
  } catch (e) { fails++; console.log('EXCEPTION', el, stage, e.stack.split('\n').slice(0, 3).join(' | ')); continue; }
  console.log(el, 'stage', stage + 1, b.state, 'wave', b.wave, 'boss', b.run.boss, 'objs', objs, 'tiers', JSON.stringify(b.tier));
}
console.log(fails ? 'STRESS FAIL' : 'STRESS OK'); process.exit(fails ? 1 : 0);
