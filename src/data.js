/* Static game data: elements, rarities, unit types, stages, enemies, skill tree, boons. */
window.OB = window.OB || {};
(function (OB) {
  const D = (OB.D = {});

  D.ELEMENTS = ['light', 'fire', 'dark', 'tree', 'rock'];
  D.EL = {
    light: { c: '#f8e4a8', name: 'LIGHT', fx: 'CHAIN', tip: ['2: lightning chains to 1 more foe', '3: chains to 2 foes', '4: DOMINION - judgement bolts rain down'] },
    fire: { c: '#ff7a3a', name: 'FIRE', fx: 'BURN', tip: ['2: hits ignite foes', '3: stronger burn that spreads', '4: DOMINION - firestorm blast'] },
    dark: { c: '#b07cff', name: 'DARK', fx: 'CURSE', tip: ['2: cursed foes take +10% dmg', '3: +20% dmg and crit chance', '4: DOMINION - curse nova'] },
    tree: { c: '#5ccf6a', name: 'TREE', fx: 'ROOT', tip: ['2: hits slow foes', '3: bigger slow, roots foes', '4: DOMINION - thorn bloom heals'] },
    rock: { c: '#c9b89a', name: 'ROCK', fx: 'AEGIS', tip: ['2: stone shield + knockback', '3: bigger shield, harder knock', '4: DOMINION - quake stomp'] }
  };
  D.RARITIES = ['rare', 'epic', 'legendary', 'mythical'];
  D.RMULT = [1, 1.8, 3.2, 5.5];
  D.RSALV = [3, 9, 25, 70];
  D.RCOL = { rare: '#7ab8ff', epic: '#b07cff', legendary: '#ffb040', mythical: '#ff5a78' };
  D.TYPES = ['melee', 'ranged', 'healer', 'support'];
  D.TYPE = {
    melee: { name: 'MELEE', dmg: 15, rate: 1.0, range: 50, skill: 'Slashes a wave outward when the circle sweeps near its sector.' },
    ranged: { name: 'RANGED', dmg: 9, rate: 1.5, range: 140, skill: 'Fires bolts at foes inside the circle (focus +50% dmg).' },
    healer: { name: 'HEALER', dmg: 0, rate: 0.7, range: 0, heal: 7, skill: 'Pulses HP back into the citadel when the circle sweeps over it.' },
    support: { name: 'SUPPORT', dmg: 3, rate: 0.9, range: 90, skill: 'Links a beam to neighbouring slots: +25% attack speed and element power.' }
  };
  D.RECRUIT_COST = 45;
  D.RECRUIT_ODDS = [0.70, 0.25, 0.045, 0.005];
  D.FORGE_MAX = 10;
  D.forgeCost = (lvl) => Math.round(4 * Math.pow(1.55, lvl - 1));
  D.MERGE_COST = [6, 18, 50];

  /* card id: <type>_<rarity>_<variant>_<element> */
  D.parseCard = (id) => {
    const p = String(id || '').split('_');
    if (p.length < 4) return null;
    return { type: p[0], rarity: p[1], variant: +p[2], element: p[3], base: p.slice(0, 3).join('_'), ri: D.RARITIES.indexOf(p[1]) };
  };
  D.cardPath = (id) => {
    const c = D.parseCard(id);
    return c ? 'assets/cards/' + c.type + '/' + id + '_3x.png' : '';
  };
  D.randomCard = (odds) => {
    const o = odds || D.RECRUIT_ODDS;
    let r = Math.random(), ri = 0;
    for (let i = 0; i < o.length; i++) { if (r < o[i]) { ri = i; break; } r -= o[i]; ri = i; }
    const type = OB.U.pick(D.TYPES), el = OB.U.pick(D.ELEMENTS);
    return type + '_' + D.RARITIES[ri] + '_' + OB.U.ri(1, 3) + '_' + el;
  };

  /* Stages */
  D.STAGES = [
    { name: 'CHAPEL CRYPT', roman: 'I', lv: 1, waves: 8, hpMul: 1, cnt: 0, boss: { id: 'boss_l1_ashen_deacon', name: 'ASHEN DEACON', hp: 700 }, mech: 'l1_mechanic_snuffer', mechName: 'snuffer' },
    { name: 'BELL BELFRY', roman: 'II', lv: 2, waves: 8, hpMul: 9, cnt: 6, boss: { id: 'boss_l2_bell_keeper_warden', name: 'BELL KEEPER', hp: 6500 }, mech: 'l2_mechanic_bell_acolyte', mechName: 'bell' },
    { name: 'BASTION VAULT', roman: 'III', lv: 3, waves: 8, hpMul: 70, cnt: 12, boss: { id: 'boss_l3_sovereign_of_vaults', name: 'VAULT SOVEREIGN', hp: 60000 }, mech: 'l3_mechanic_mason_golem', mechName: 'golem' }
  ];
  /* enemy archetypes (hp is multiplied by stage hpMul and wave growth) */
  D.ENEMY = {
    small: { hp: 9, spd: 24, dmg: 3, r: 5, coin: 1, key: 'small', w: 16 },
    fast: { hp: 6, spd: 42, dmg: 2, r: 5, coin: 1, key: 'fast', w: 16 },
    tanky: { hp: 42, spd: 13, dmg: 9, r: 9, coin: 4, key: 'tanky', w: 24 },
    long_range: { hp: 14, spd: 22, dmg: 4, r: 6, coin: 2, key: 'longrange', w: 20, stop: 70 },
    gold_carrier: { hp: 26, spd: 17, dmg: 2, r: 7, coin: 9, key: 'gold', w: 20 },
    mechanic: { hp: 30, spd: 15, dmg: 4, r: 7, coin: 5, key: null, w: 20 }
  };
  D.enemySprite = (type, stage) => {
    const st = D.STAGES[stage] || D.STAGES[0];
    return type === 'mechanic' ? st.mech : 'l' + st.lv + '_' + D.ENEMY[type].key;
  };
  D.waveGrowth = 1.42;

  /* Skill tree: grid positions are orthogonal; each node max 5 levels. */
  D.BRANCH = {
    A: { name: 'CITADEL', c: '#6ab0ff' }, B: { name: 'COINS', c: '#f0c858' }, C: { name: 'DAMAGE', c: '#ff5a5a' },
    D: { name: 'SOLDIERS', c: '#b8a8c8' }, E: { name: 'CURSOR', c: '#c58aff' }, F: { name: 'SYNERGY', c: '#4fe0c0' }
  };
  const N = (id, br, name, stat, per, unit, desc, gx, gy, parent, tier, key) => ({ id, br, name, stat, per, unit, desc, gx, gy, parent, tier, key: !!key, max: 5 });
  D.NODES = [
    N('A1', 'A', 'REINFORCED WALLS', 'hp', 0.2, '%', 'Citadel max HP', 0, -1, null, 0),
    N('A2', 'A', 'MASON REPAIR', 'regen', 0.6, 'hp/s', 'Citadel regeneration', 0, -2, 'A1', 1),
    N('A3', 'A', 'STONE AEGIS', 'shield', 12, '', 'Shield absorbed each wave', 0, -3, 'A2', 2),
    N('A4', 'A', 'BASTION SPIKES', 'thorns', 3, 'dps', 'Foes touching the walls take dmg', 1, -3, 'A3', 3, true),
    N('B1', 'B', 'GREEDY HANDS', 'coin', 0.15, '%', 'Coins from every kill', 1, 0, null, 0),
    N('B2', 'B', 'LOADSTONE', 'magnet', 14, 'px', 'Coin magnet radius', 2, 0, 'B1', 1),
    N('B3', 'B', 'TITHE COLLECTOR', 'goldDrop', 0.2, '%', 'Gold carrier loot, chest rewards', 3, 0, 'B2', 2),
    N('B4', 'B', 'MIDAS TOUCH', 'midas', 0.06, '%', 'Chance to double any coin drop', 3, -1, 'B3', 3, true),
    N('C1', 'C', 'SHARP CIRCLE', 'cursorDmg', 0.25, '%', 'Circle damage', 0, 1, null, 0),
    N('C2', 'C', 'KEEN EDGE', 'crit', 0.04, '%', 'Critical hit chance', 0, 2, 'C1', 1),
    N('C3', 'C', 'CRUEL EDGE', 'critDmg', 0.25, '%', 'Critical hit damage', 0, 3, 'C2', 2),
    N('C4', 'C', 'EXECUTIONER', 'execute', 0.04, '%', 'Execute foes below this HP', -1, 3, 'C3', 3, true),
    N('D1', 'D', 'BARRACKS', 'heroDmg', 0.15, '%', 'Soldier damage', -1, 0, null, 0),
    N('D2', 'D', 'DRILL SERGEANT', 'heroRate', 0.08, '%', 'Soldier attack speed', -2, 0, 'D1', 1),
    N('D3', 'D', 'RECRUITER LUCK', 'luck', 0.25, '%', 'Card drops, cheaper recruits', -3, 0, 'D2', 2),
    N('D4', 'D', 'BATTLE HYMN', 'hymn', 0.04, '%', 'Soldier dmg per equipped soldier', -3, 1, 'D3', 3, true),
    N('E1', 'E', 'WIDE CIRCLE', 'radius', 0.1, '%', 'Circle radius', 2, 1, 'B2', 1),
    N('E2', 'E', 'QUICK CHARGE', 'burstCharge', 0.2, '%', 'BURST charge speed', 2, 2, 'E1', 2),
    N('E3', 'E', 'SWIFT TAP', 'circleCharge', 0.2, '%', 'CIRCLE charge speed', 2, 3, 'E2', 2),
    N('E4', 'E', 'ECLIPSE RING', 'eclipse', 0.2, '%', 'BURST and CIRCLE power', 3, 3, 'E3', 3, true),
    N('F1', 'F', 'RESONANCE', 'resonance', 0.15, '%', 'Element effect power', -2, -1, 'D2', 1),
    N('F2', 'F', 'SUPPORT LINK', 'support', 0.12, '%', 'Support buff strength', -2, -2, 'F1', 2),
    N('F3', 'F', 'ELEMENT PRISM', 'prism', 0.4, '', 'Bonus element count at Lv3 / Lv5', -2, -3, 'F2', 2),
    N('F4', 'F', 'DOMINION RITE', 'dominion', 0.15, '%', 'Faster Dominion pulses', -3, -3, 'F3', 3, true)
  ];
  D.NODE = {};
  D.NODES.forEach((n) => (D.NODE[n.id] = n));
  D.nodeCost = (n, lvl) => Math.round([28, 50, 90, 160][n.tier] * Math.pow(1.8, lvl));
  D.nodeCrown = (n, lvl) => (n.key && lvl === 0 ? 1 : 0);
  /* 8x8 glyphs, '#'=light '+'=mid. Each node has its own icon; rendered doubled into a 16x16 pixel icon. */
  D.GLYPH = {
    A1: ['#.#.#.#.', '########', '#++##++#', '#++##++#', '########', '#++##++#', '#++##++#', '########'],
    A2: ['..####..', '.######.', '.##++##.', '...++...', '...++...', '...++...', '...++...', '...##...'],
    A3: ['########', '#++++++#', '#++##++#', '#+####+#', '.#+##+#.', '.##++##.', '..####..', '...##...'],
    A4: ['#.#..#.#', '########', '.#++++#.', '.#+##+#.', '.#++++#.', '##+##+##', '#.####.#', '#......#'],
    B1: ['..####..', '.#++++#.', '#++##++#', '#+#++#+#', '#+#++#+#', '#++##++#', '.#++++#.', '..####..'],
    B2: ['##....##', '#+....+#', '#+....+#', '#+....+#', '##.##.##', '.#+##+#.', '.#+##+#.', '..####..'],
    B3: ['..#..#..', '...##...', '..####..', '.#++++#.', '#++##++#', '#++##++#', '#++++++#', '.######.'],
    B4: ['#..#..#.', '##.##.##', '########', '#++##++#', '########', '#++++++#', '########', '........'],
    C1: ['...##...', '..#++#..', '.#+..+#.', '##+..+##', '##+..+##', '.#+..+#.', '..#++#..', '...##...'],
    C2: ['...##...', '...##...', '.######.', '########', '.######.', '..####..', '.##..##.', '##....##'],
    C3: ['#......#', '##....##', '.##..##.', '..####..', '..####..', '.##..##.', '##.++.##', '#..++..#'],
    C4: ['.######.', '########', '#++##++#', '#++##++#', '########', '.#.##.#.', '.######.', '..#..#..'],
    D1: ['......##', '.....###', '....###.', '#..###..', '##.##...', '.###....', '.###....', '#..#....'],
    D2: ['..####..', '.######.', '########', '#++++++#', '#+#++#+#', '#++++++#', '##....##', '##....##'],
    D3: ['.######.', '.#++++#.', '.#+##+#.', '.#++++#.', '.#+##+#.', '.#++++#.', '.#++++#.', '.######.'],
    D4: ['...####.', '...#..#.', '...#..#.', '...#.##.', '.###.##.', '####..#.', '####....', '.##.....'],
    E1: ['#..##..#', '.#....#.', '........', '#..++..#', '#..++..#', '........', '.#....#.', '#..##..#'],
    E2: ['....###.', '...###..', '..###...', '.######.', '...###..', '..##....', '.##.....', '##......'],
    E3: ['...##...', '...##...', '...##...', '.######.', '########', '########', '.######.', '..####..'],
    E4: ['..####..', '.##++##.', '##+..###', '#++...##', '#++...##', '##+..###', '.##++##.', '..####..'],
    F1: ['........', '##....##', '#+#..#+#', '#++##++#', '.#++++#.', '..####..', '........', '........'],
    F2: ['.###....', '#...#...', '#.#.#...', '#.#.####', '..#.#..#', '..#.#.##', '...###..', '........'],
    F3: ['...##...', '..####..', '.##++##.', '##++++##', '.##++##.', '..####..', '...##...', '........'],
    F4: ['..#..#..', '.##.##..', '.######.', '########', '#++++++#', '#+#++#+#', '#++++++#', '.######.']
  };

  /* Skill stats derived from the save's skill levels. */
  D.skillStats = (skills) => {
    const S = {};
    D.NODES.forEach((n) => { S[n.stat] = (skills && skills[n.id] ? skills[n.id] : 0) * n.per; });
    S.prismCount = Math.floor((S.prism || 0) + 0.001);
    return S;
  };
  D.lvl = (skills, id) => (skills && skills[id]) || 0;

  /* Run boons (offered 3 at a time after every wave) */
  D.BOONS = [
    { id: 'dmg', name: 'RAZOR CIRCLE', desc: '+25% circle damage', k: 'cursorDmg', v: 0.25 },
    { id: 'rad', name: 'WIDE SWEEP', desc: '+15% circle radius', k: 'radius', v: 0.15 },
    { id: 'rate', name: 'QUICKENING', desc: '+20% circle tick speed', k: 'tick', v: 0.2 },
    { id: 'crit', name: 'LUCKY STAR', desc: '+10% crit chance', k: 'crit', v: 0.1 },
    { id: 'coin', name: 'GILDED TOUCH', desc: '+30% coins this run', k: 'coin', v: 0.3 },
    { id: 'hero', name: 'WAR DRUMS', desc: '+25% soldier damage', k: 'heroDmg', v: 0.25 },
    { id: 'repair', name: 'MENDING MORTAR', desc: 'Repair 35% citadel HP', k: 'repair', v: 0.35, instant: true },
    { id: 'burst', name: 'FURY CHARGE', desc: '+35% BURST charge rate', k: 'burstCharge', v: 0.35 },
    { id: 'knock', name: 'HEAVY BLOWS', desc: '+40% knockback', k: 'knock', v: 0.4 },
    { id: 'magnet', name: 'GREEDY PULL', desc: '+25 coin magnet radius', k: 'magnet', v: 25 },
    { id: 'burn', name: 'EMBER SEED', desc: 'Circle ignites foes', k: 'ember', v: 1 },
    { id: 'wall', name: 'STONE PLATE', desc: '+30 shield now', k: 'shield', v: 30, instant: true }
  ];
})(window.OB);
