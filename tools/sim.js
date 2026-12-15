/* Headless balance simulator: node tools/sim.js [runs] [stage]. A "human-ish" bot chases dense enemy clusters at finger speed. */
global.window = global; global.localStorage = { _: {}, getItem(k) { return this._[k] || null; }, setItem(k, v) { this._[k] = v; }, removeItem(k) { delete this._[k]; } };
['util', 'data', 'castle_data', 'save', 'battle'].forEach((f) => require('../src/' + f + '.js'));
const OB = global.OB, runs = +process.argv[2] || 1, stage = +process.argv[3] || 0;
OB.Save.load();
function run() {
  if (process.env.FRESH) OB.Save.reset();
  const save = OB.Save.data, b = new OB.Battle(save, stage, 420, 200);
  let t = 0, bx = b.cx, by = b.cy + 40;
  while (t < 600 && !['victory', 'defeat'].includes(b.state)) {
    if (b.state === 'cleared') { b.pickBoon(OB.D.BOONS[Math.floor(Math.random() * 6)]); b.nextWave(); }
    // bot: aim at the enemy with most neighbours (skill 0.8 => finger speed limited)
    let best = null, bs = -1;
    for (const e of b.enemies) { let s = 0; for (const o of b.enemies) if ((o.x - e.x) ** 2 + (o.y - e.y) ** 2 < 900) s++; if (s > bs) { bs = s; best = e; } }
    const tx = best ? best.x : b.cx, ty = best ? best.y : b.cy + 30, sp = 150 * 0.05;
    const dx = tx - bx, dy = ty - by, d = Math.hypot(dx, dy) || 1; bx += (dx / d) * Math.min(d, sp); by += (dy / d) * Math.min(d, sp);
    b.moveCursor(bx, by); if (b.cursor.burst >= 1 && b.enemies.length > 12) b.burst();
    b.update(0.05); t += 0.05; b.ev.length = 0;
  }
  return { state: b.state, wave: b.wave, kills: b.run.kills, coins: b.run.coins, t: Math.round(t), hp: Math.round(b.castle.hp), cards: b.run.cards.length };
}
for (let i = 0; i < runs; i++) console.log(JSON.stringify(run()));
