'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const art = require('../js/art.js');

test('parallaxOffset scales the camera by the layer factor', () => {
  assert.equal(art.parallaxOffset(100, 0), -20);
  assert.equal(art.parallaxOffset(100, 1), -50);
  assert.equal(art.parallaxOffset(100, 2), -100);
  assert.equal(art.parallaxOffset(0, 1), 0);
});

test('rarityColor returns 8 distinct strings', () => {
  const colors = [];
  for (let r = 0; r < 8; r++) colors.push(art.rarityColor(r, 0));
  for (const c of colors) assert.equal(typeof c, 'string');
  assert.equal(new Set(colors).size, 8);
});

test('rarityColor of Special animates with time', () => {
  assert.notEqual(art.rarityColor(7, 0), art.rarityColor(7, 0.5));
  assert.equal(art.rarityColor(2, 0), art.rarityColor(2, 5));
});

// A recording stand-in for CanvasRenderingContext2D: every call and property write is logged.
// (One shared gradient object, so two logs of the same drawing compare equal.)
const GRADIENT = { addColorStop() {} };

function recordingCtx(log) {
  const gradient = GRADIENT;
  const target = {};
  return new Proxy(target, {
    get(_, name) {
      if (name === 'createLinearGradient' || name === 'createRadialGradient') return () => gradient;
      if (name in target) return target[name];
      return (...args) => log.push([String(name), ...args]);
    },
    set(_, name, value) {
      target[name] = value;
      log.push(['set ' + String(name), value]);
      return true;
    },
  });
}

function renderScene(heroId, levelIndex, skinRarity) {
  const combat = require('../js/combat.js');
  const b = combat.createBattle({ heroId, levelIndex, seed: 3 });
  const input = { right: true, attack: true, special: true, dash: true };
  let t = 0;
  const log = [];
  const ctx = recordingCtx(log);
  art.resetEffects();
  for (let i = 0; i < 90; i++) {
    combat.stepBattle(b, input, 1 / 60);
    t += 1 / 60;
    art.drawBattle(ctx, b, t, { skinRarity, cameraX: 150 });
  }
  return log;
}

test('drawBattle draws every hero and the boss for every skin rarity without a DOM or Math.random', () => {
  const realRandom = Math.random;
  Math.random = () => {
    throw new Error('Math.random is forbidden in art code');
  };
  try {
    for (const [heroId, level] of [['lirel', 1], ['merlon', 3], ['bronn', 5]]) {
      for (const skin of [null, 0, 3, 7]) assert.ok(renderScene(heroId, level, skin).length > 100);
    }
  } finally {
    Math.random = realRandom;
  }
});

test('drawBattle is deterministic: the same battle renders the same draw calls', () => {
  assert.deepEqual(renderScene('bronn', 5, 7), renderScene('bronn', 5, 7));
});

test('drawBackdrop draws without a DOM', () => {
  const log = [];
  art.drawBackdrop(recordingCtx(log), 2.5);
  assert.ok(log.length > 100);
});

test('drawBackdrop draws every world without a DOM or Math.random', () => {
  const realRandom = Math.random;
  Math.random = () => {
    throw new Error('Math.random is forbidden in art code');
  };
  try {
    for (let world = 1; world <= 15; world++) {
      const log = [];
      art.drawBackdrop(recordingCtx(log), 2.5, world);
      assert.ok(log.length > 100, `world ${world}`);
    }
  } finally {
    Math.random = realRandom;
  }
});

// ---------- telegraph, per-id art coverage and FX ----------

const data = require('../js/data.js');
const combat = require('../js/combat.js');

function parseColor(c) {
  if (typeof c !== 'string') return null;
  let m = /^#([0-9a-f]{6})$/i.exec(c);
  if (m) {
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function isRed(c) {
  const rgb = parseColor(c);
  return !!rgb && rgb[0] >= 150 && rgb[0] >= rgb[1] * 1.6 && rgb[0] >= rgb[2] * 1.6;
}

// Every red colour written to fillStyle/strokeStyle, split into hex (the tinted sprite) and rgba (warning zone).
function reds(log) {
  const out = log.filter((e) => /^set (fill|stroke)Style$/.test(e[0]) && isRed(e[1])).map((e) => e[1]);
  return { hex: out.filter((c) => c[0] === '#'), rgba: out.filter((c) => c.startsWith('rgba')) };
}

const BADGE_RED = '#e8180c';
const PEAK_T = Math.PI / 2 / 28; // sin(t * 28) = 1: the telegraph pulse is at its strongest

// Hand-built battle: hero at x 700 facing right, one enemy of `type` at x 900 in the given state.
function enemyBattle(type, state, attack, opts) {
  const o = opts || {};
  const b = combat.createBattle({ heroId: o.heroId || 'lirel', levelIndex: o.level || 1, seed: 1, weapon: o.weapon });
  b.enemies = [];
  b.events = [];
  b.hero.x = 700;
  const e = combat.spawnEnemy(b, type, 900);
  e.x = 900;
  e.facing = -1;
  e.cd = 9;
  const def = data.ENEMIES.find((d) => d.id === type);
  if (def.role === 'boss' && attack) {
    combat.startMove(b, e, attack); // a boss's warnings are the boxes his move marks
    e.x = 900;
    e.y = 0;
    e.hidden = false;
    b.events = [];
  }
  e.state = state;
  e.attack = attack;
  e.timer = state === 'windup' ? def.windup * 0.4 : 0.2;
  if (o.phase) e.phase = o.phase;
  if (o.roar) e.roarUntil = b.time + 1;
  return b;
}

const close2 = (a, b) => Math.abs(a - b) <= 20;

function drawOnce(b, t, skin) {
  const log = [];
  art.resetEffects();
  art.drawBattle(recordingCtx(log), b, t, { skinRarity: skin === undefined ? null : skin, cameraX: 100 });
  return log;
}

// Level 1 and level 14 (the strongest enemy tint): the telegraph is red in both.
for (const level of [1, 14]) {
  test(`every ENEMIES id has art and its windup telegraph is red: tinted sprite, ground zone and "!" badge (level ${level})`, () => {
    everyEnemyTelegraphIsRed(level);
  });
}

function everyEnemyTelegraphIsRed(level) {
  for (const def of data.ENEMIES) {
    for (const attack of def.attacks) {
      const idle = drawOnce(enemyBattle(def.id, 'idle', null, { level }), PEAK_T);
      const wind = drawOnce(enemyBattle(def.id, 'windup', attack, { level }), PEAK_T);
      const label = `${def.id}/${attack}@${level}`;
      const ri = reds(idle);
      const rw = reds(wind);
      // tinted sprite: many more red hex fills than the same enemy idling (hero feather etc. are in both)
      assert.ok(rw.hex.length >= ri.hex.length + 5, `${label}: sprite not tinted red (${rw.hex.length} vs ${ri.hex.length})`);
      // warning zone: translucent red rect, plus the badge colour
      assert.ok(rw.rgba.length > ri.rgba.length, `${label}: no red warning zone`);
      assert.ok(rw.hex.includes(BADGE_RED), `${label}: no red badge`);
      assert.ok(wind.some((e) => e[0] === 'fillText' && e[1] === '!'), `${label}: badge has no "!"`);
      assert.ok(!idle.some((e) => e[0] === 'fillText'), `${label}: idle enemy must not show a badge`);
    }
  }
}

test('a flying enemy is drawn at least 40 px above the ground, a walking one stands on it', () => {
  const sy = (type) => drawOnce(enemyBattle(type, 'idle', null), 1.0).find((e) => e[0] === 'translate' && e[1] === 900)[2];
  for (const def of data.ENEMIES.filter((d) => d.flying)) {
    assert.ok(sy(def.id) <= art.GROUND_Y - 40, `${def.id} drawn at y ${sy(def.id)}`);
  }
  assert.ok(data.ENEMIES.some((d) => d.flying));
  assert.equal(sy('goblin'), art.GROUND_Y);
  assert.equal(sy('imp'), art.GROUND_Y);
});

test('the blink draws a puff where the imp left and a ring where it lands; the ember has its own sprite', () => {
  const b = enemyBattle('imp', 'idle', null);
  const baseline = drawOnce(b, 1.0).length;
  b.events = [{ type: 'blink', x: 600, y: 0, fromX: 900 }];
  assert.ok(drawOnce(b, 1.0).length > baseline);
  b.events = [];
  b.projectiles.push({ id: 99, owner: 'enemy', kind: 'ember', x: 800, y: 34, vx: -460, damage: 1 });
  const ember = setFills(drawOnce(b, 1.0));
  b.projectiles[0].kind = 'spore';
  assert.notDeepEqual(ember, setFills(drawOnce(b, 1.0)));
});

test('the red tint pulses: weakest pulse is less red than the strongest', () => {
  const sum = (log) => reds(log).hex.length;
  const strong = drawOnce(enemyBattle('goblin', 'windup', 'melee'), PEAK_T);
  const weak = drawOnce(enemyBattle('goblin', 'windup', 'melee'), (3 * Math.PI) / 2 / 28);
  assert.ok(sum(strong) > sum(weak));
});

test('every boss is drawn in every phase, attack pose and roar, with a red windup for each attack', () => {
  for (const [i, boss] of data.BOSSES.entries()) {
    const level = i + 1; // his own world's tint and palette
    const attacks = boss.moves.map((m) => m.id);
    for (const phase of [1, 2, 3]) {
      const calm = drawOnce(enemyBattle(boss.id, 'idle', null, { level, phase }), PEAK_T);
      for (const attack of attacks) {
        const label = `${boss.id} phase ${phase} ${attack}`;
        const wind = drawOnce(enemyBattle(boss.id, 'windup', attack, { level, phase }), PEAK_T);
        assert.ok(reds(wind).hex.length >= reds(calm).hex.length + 5, `${label}: sprite not red`);
        assert.ok(reds(wind).rgba.length > reds(calm).rgba.length, `${label}: no red warning zone`);
        assert.ok(reds(wind).hex.includes(BADGE_RED), `${label}: no badge`);
        assert.ok(wind.some((e) => e[0] === 'fillText' && e[1] === '!'), `${label}: badge has no "!"`);
        assert.ok(drawOnce(enemyBattle(boss.id, 'attack', attack, { level, phase }), 1.3).length > 100);
      }
      const roar = drawOnce(enemyBattle(boss.id, 'idle', null, { level, phase, roar: true }), 1.3);
      assert.ok(roar.length > drawOnce(enemyBattle(boss.id, 'idle', null, { level, phase }), 1.3).length, `${boss.id}: roar adds rings`);
    }
  }
});

test('the fifteen bosses are fifteen different silhouettes', () => {
  // the outline alone (the points of the paths, colours left out) of each boss standing at the same place
  const shapes = data.BOSSES.map((boss, i) => {
    const b = enemyBattle(boss.id, 'idle', null, { level: i + 1 });
    const withBoss = drawOnce(b, 1.0);
    return JSON.stringify(withBoss.filter((c) => c[0] === 'quadraticCurveTo' || c[0] === 'lineTo').map((c) => c.map((v) => (typeof v === 'number' ? Math.round(v) : v))));
  });
  assert.equal(new Set(shapes).size, data.BOSSES.length);
});

test('every attack is drawn twice over: its warning, then the thing itself', () => {
  for (const [i, boss] of data.BOSSES.entries()) {
    for (const m of boss.moves) {
      const b = enemyBattle(boss.id, 'windup', m.id, { level: i + 1 });
      const marked = b.hazards;
      const calm = enemyBattle(boss.id, 'idle', null, { level: i + 1 });
      const base = drawOnce(calm, 1.0).length;
      for (const z of marked) {
        calm.hazards = [z];
        if (z.kind !== 'ice') assert.ok(drawOnce(calm, 1.0).length > base, `${boss.id}/${m.id}: ${z.kind} warning`);
        calm.hazards = [{ ...z, warn: calm.time - 0.1, born: calm.time - 1 }];
        assert.ok(drawOnce(calm, 1.0).length > base, `${boss.id}/${m.id}: ${z.kind} active`);
      }
    }
  }
});

test('a warning covers the marked place, and a travelling one its whole lane', () => {
  const zones = (b) => drawOnce(b, PEAK_T).filter((c) => c[0] === 'strokeRect');
  const b = enemyBattle('troll', 'windup', 'clubSlam');
  const calm = enemyBattle('troll', 'idle', null);
  for (const z of b.hazards) {
    calm.hazards = [z];
    const [, x, , w] = zones(calm)[0];
    const end = z.x + z.vx * (z.until - z.warn);
    assert.ok(x <= Math.max(0, Math.min(z.x, end)) + 1 && x + w >= Math.min(1600, Math.max(z.x, end) + z.w) - 1, `${z.kind}: ${x}+${w}`);
  }
});

test('the speed lines of a lunge, swoop or charge trail behind the body, under it', () => {
  const hazardArt = require('../js/art_hazards.js');
  for (const boss of data.BOSSES) {
    for (const move of boss.moves.filter((m) => m.type === 'rush')) {
      for (const dir of [1, -1]) {
        const e = { id: 7, type: boss.id, x: 800, y: 0 };
        const w = move.hitW || 2 * boss.body.hw;
        const x = dir > 0 ? e.x + boss.body.hw - w : e.x - boss.body.hw;
        const z = { id: 1, owner: 7, kind: move.kind, x, y: 0, w, h: move.hitH, born: 0, warn: 0.5, until: 2, vx: dir * 500, fromX: null };
        const b = { world: 1, time: 1, hazards: [z], arena: null, enemies: [e], hero: { x: 0 } };
        const lines = (layer) => {
          const log = [];
          hazardArt.drawHazards(recordingCtx(log), b, 1, 610, layer);
          return log.filter((c) => c[0] === 'fillRect');
        };
        assert.equal(lines('over').length, 0, `${boss.id}: nothing drawn over the boss`);
        const under = lines('under');
        assert.ok(under.length >= 3, `${boss.id}: speed lines`);
        for (const [, lx, , lw] of under) {
          if (dir > 0) assert.ok(lx + lw <= e.x - boss.body.hw * 0.7, `${boss.id} runs right: a line reaches ${lx + lw}`);
          else assert.ok(lx >= e.x + boss.body.hw * 0.7, `${boss.id} runs left: a line starts at ${lx}`);
        }
      }
    }
  }
});

test('a shadow cannot be told from the Shadow Lord by the health bar', () => {
  const b = enemyBattle('shadowLord', 'windup', 'shadowCopies', { level: 15 });
  const boss = b.enemies.find((e) => !e.decoy);
  boss.hp = boss.maxHp / 2;
  const bars = drawOnce(b, 1.0).filter((c) => c[0] === 'fillRect' && c[4] === 5);
  assert.ok(bars.length >= 3, `${bars.length} bars`);
  assert.equal(new Set(bars.map((c) => Math.round(c[3]))).size, 1, JSON.stringify(bars));
});

test('a hidden boss is not drawn, an airborne one is drawn above the ground, a landing shakes the screen', () => {
  const b = enemyBattle('templeApe', 'idle', null, { level: 9 });
  const e = b.enemies[0];
  const sy = () => drawOnce(b, 1.0).find((c) => c[0] === 'translate' && c[1] === 900);
  const ground = sy()[2];
  e.y = 120;
  assert.equal(sy()[2], ground - 120);
  e.hidden = true;
  assert.equal(sy(), undefined);
  e.hidden = false;
  e.y = 0;
  const base = drawOnce(b, 1.0).length;
  b.events = [{ type: 'impact', x: 800, y: 0 }];
  assert.ok(drawOnce(b, 1.0).length > base);
});

test('every HEROES id is drawn with every weapon type and a skin from each rarity without throwing', () => {
  assert.ok(data.HEROES.length >= 3);
  for (const hero of data.HEROES) {
    for (const w of data.WEAPONS) {
      for (const swing of [false, true]) {
        const b = enemyBattle('goblin', 'idle', null, {
          heroId: hero.id,
          weapon: { type: w.type, rarity: 0, level: 0, stones: [] },
        });
        b.hero.attackCd = swing ? 0.1 : 0;
        b.hero.chargeUntil = swing ? b.time + 1 : -1;
        assert.ok(drawOnce(b, 1.2, null).length > 100, `${hero.id}/${w.type}`);
      }
    }
    for (let r = 0; r < data.RARITIES.length; r++) {
      assert.ok(drawOnce(enemyBattle('goblin', 'idle', null, { heroId: hero.id }), 1.2, r).length > 100);
    }
  }
});

test('each weapon type draws a different shape, held and swinging', () => {
  for (const swing of [false, true]) {
    const logs = data.WEAPONS.map((w) => {
      const b = enemyBattle('goblin', 'idle', null, { weapon: { type: w.type, rarity: 0, level: 0, stones: [] } });
      b.hero.attackCd = swing ? 0.1 : 0;
      return JSON.stringify(drawOnce(b, 1.2, null));
    });
    assert.equal(new Set(logs).size, data.WEAPONS.length, `swing ${swing}: six pairwise different drawings`);
  }
});

test('each hero draws differently (own gear) and each special has its own effect', () => {
  const same = { type: 'sword', rarity: 0, level: 0, stones: [] };
  const heroes = new Set(data.HEROES.map((h) => JSON.stringify(drawOnce(enemyBattle('goblin', 'idle', null, { heroId: h.id, weapon: same }), 1.2, null))));
  assert.equal(heroes.size, data.HEROES.length);
  // the same hero and scene with only the special swapped: the effect alone differs
  const fx = data.HEROES.map((h) => {
    const b = enemyBattle('goblin', 'idle', null, { heroId: 'lirel', weapon: same });
    const calm = drawOnce(b, 1.2, null);
    b.stats.special = h.special;
    b.events = [{ type: 'special', x: 700, y: 20, fromX: 500 }];
    const log = drawOnce(b, 1.2, null);
    assert.ok(log.length > calm.length + 3, `${h.special} draws an effect`);
    return JSON.stringify(log);
  });
  assert.equal(new Set(fx).size, data.HEROES.length, 'six different special effects');
});

test('higher rarity skins add glow and particles', () => {
  const b = enemyBattle('goblin', 'idle', null);
  const n = (skin) => drawOnce(b, 1.2, skin).length;
  assert.ok(n(0) > n(null));
  assert.ok(n(7) > n(1));
});

test('b.events produce effects and screen shake; the effects expire', () => {
  const b = enemyBattle('goblin', 'idle', null);
  const baseline = drawOnce(b, 1.0);
  const shakeOf = (log) => log.find((e) => e[0] === 'translate').slice(1);
  assert.deepEqual(shakeOf(baseline).map(Math.abs), [0, 0]);

  for (const type of ['hurt', 'hit', 'enemyDead', 'phase', 'special', 'dash']) {
    b.events = [{ type, x: 700, y: 35 }];
    const log = drawOnce(b, 1.0);
    assert.ok(log.length > baseline.length, `${type} draws extra ops`);
    if (type !== 'dash') assert.notDeepEqual(shakeOf(log).map(Math.abs), [0, 0], `${type} shakes the screen`);
  }

  // events that have no visual (win/lose) change nothing
  b.events = [{ type: 'win', x: 700, y: 0 }];
  assert.deepEqual(drawOnce(b, 1.0), baseline);

  // the same events array is ingested once even if drawn again (paused frame)
  b.events = [{ type: 'hurt', x: 700, y: 35 }];
  art.resetEffects();
  const log1 = [];
  const log2 = [];
  art.drawBattle(recordingCtx(log1), b, 1.0, { skinRarity: null, cameraX: 0 });
  art.drawBattle(recordingCtx(log2), b, 1.0, { skinRarity: null, cameraX: 0 });
  assert.deepEqual(log1, log2);

  // later, with a fresh events array, the effect has faded out
  b.events = [];
  const later = [];
  art.drawBattle(recordingCtx(later), b, 3.0, { skinRarity: null, cameraX: 0 });
  const fresh = [];
  art.resetEffects();
  art.drawBattle(recordingCtx(fresh), b, 3.0, { skinRarity: null, cameraX: 0 });
  assert.equal(later.length, fresh.length);
});

test('the boss slam shakes the screen while it lands', () => {
  const calm = drawOnce(enemyBattle('troll', 'idle', null), 1.0);
  const slam = drawOnce(enemyBattle('troll', 'attack', 'clubSlam'), 1.0);
  const first = (log) => log.find((e) => e[0] === 'translate').slice(1);
  assert.deepEqual(first(calm).map(Math.abs), [0, 0]);
  assert.notDeepEqual(first(slam).map(Math.abs), [0, 0]);
});

// ---------- per-world palettes and tints ----------

const COLOR_KEYS = ['sunGlow', 'sun', 'cloud', 'mountain', 'peak', 'haze', 'hill', 'treeDark', 'treeLight', 'trunk', 'grass', 'pebble'];
const dist = (a, b) => Math.hypot(...parseColor(a).map((v, i) => v - parseColor(b)[i]));

test('every world has a complete palette of colours', () => {
  assert.equal(data.WORLDS.length, 15);
  for (const w of data.WORLDS) {
    const p = w.palette;
    assert.ok(p, `${w.name} has no palette`);
    for (const k of COLOR_KEYS) assert.ok(parseColor(p[k]), `${w.name}.${k} = ${p[k]}`);
    for (const [k, n] of [['sky', 3], ['dirt', 2], ['flowers', 2]]) {
      assert.ok(Array.isArray(p[k]) && p[k].length === n, `${w.name}.${k} needs ${n} colours`);
      for (const c of p[k]) assert.ok(parseColor(c), `${w.name}.${k}: ${c}`);
    }
    assert.deepEqual(Object.keys(p).sort(), [...COLOR_KEYS, 'sky', 'dirt', 'flowers'].sort(), `${w.name}: unexpected keys`);
  }
});

test("world 1 palette is the demo's colours", () => {
  assert.deepEqual(data.WORLDS[0].palette, {
    sky: ['#2b2760', '#8a5c9e', '#f2b07a'],
    sunGlow: '#ffe2a0',
    sun: '#fff1c4',
    cloud: 'rgba(255,230,230,0.55)',
    mountain: '#7566ad',
    peak: '#f4ecff',
    haze: '#f4b07a',
    hill: '#183230',
    treeDark: '#1f4440',
    treeLight: '#285550',
    trunk: '#4a3328',
    dirt: ['#6d4a32', '#2e1d17'],
    grass: '#55a645',
    pebble: '#8a7f78',
    flowers: ['#f0d25a', '#e87aa0'],
  });
  assert.equal(data.WORLDS[0].enemyTint, null);
  assert.equal(data.BOSSES[0].tint, null);
});

test('no two worlds share a sky, and the skies are visibly different', () => {
  const skies = data.WORLDS.map((w) => w.palette.sky);
  assert.equal(new Set(skies.map((s) => s.join())).size, 15);
  for (let i = 0; i < 15; i++) {
    for (let j = i + 1; j < 15; j++) {
      const d = Math.max(...skies[i].map((c, k) => dist(c, skies[j][k])));
      assert.ok(d >= 60, `skies of worlds ${i + 1} and ${j + 1} are too alike (${d.toFixed(0)})`);
    }
  }
});

test('inside a world the layers separate: mountains, trees, hills and ground', () => {
  for (const w of data.WORLDS) {
    const p = w.palette;
    const pairs = [
      ['mountain vs sky', p.mountain, [p.sky[1], p.sky[2]].sort((a, b) => dist(b, p.mountain) - dist(a, p.mountain))[0], 60],
      ['mountain vs trees', p.mountain, p.treeDark, 35],
      ['trees vs hill', p.treeLight, p.hill, 30],
      ['trees vs ground', p.treeDark, p.dirt[0], 40],
      ['grass vs ground', p.grass, p.dirt[0], 55],
      ['hill vs ground', p.hill, p.dirt[0], 40],
    ];
    for (const [what, a, b, min] of pairs) assert.ok(dist(a, b) >= min, `${w.name}: ${what} ${dist(a, b).toFixed(0)} < ${min}`);
  }
});

test('enemy and boss tints are mild hue mixes, none in world 1 and none for the troll', () => {
  for (const w of data.WORLDS) {
    if (w.id === 1) continue;
    assert.ok(parseColor(w.enemyTint.color) && w.enemyTint.k > 0 && w.enemyTint.k <= 0.35, w.name);
  }
  for (const b of data.BOSSES) {
    if (b.id === 'troll') continue;
    assert.ok(parseColor(b.tint.color) && b.tint.k > 0 && b.tint.k <= 0.35, b.name);
  }
});

const setFills = (log) => log.filter((e) => e[0] === 'set fillStyle').map((e) => e[1]);

test("a battle is drawn with its world's palette", () => {
  const [w1, w3] = [data.WORLDS[0].palette, data.WORLDS[2].palette];
  const world1 = setFills(drawOnce(combat.createBattle({ heroId: 'lirel', levelIndex: 1, seed: 1 }), 1.0));
  const world3 = setFills(drawOnce(combat.createBattle({ heroId: 'lirel', levelIndex: 3, seed: 1 }), 1.0));
  assert.ok(world1.includes(w1.grass) && !world1.includes(w3.grass));
  assert.ok(world3.includes(w3.grass) && !world3.includes(w1.grass));
});

test('drawBackdrop reads the world palette and unknown worlds fall back to world 1', () => {
  const grass = (world) => setFills(recordedBackdrop(world));
  const recordedBackdrop = (world) => {
    const log = [];
    art.drawBackdrop(recordingCtx(log), 1, world);
    return log;
  };
  assert.ok(grass(4).includes(data.WORLDS[3].palette.grass));
  assert.deepEqual(recordedBackdrop(99), recordedBackdrop(1));
  assert.deepEqual(recordedBackdrop(undefined), recordedBackdrop(1));
  assert.equal(art.paletteOf(7), data.WORLDS[6].palette);
  assert.equal(art.paletteOf(0), data.WORLDS[0].palette);
});

test('world enemy tint changes the sprite; world 1 and the troll stay untinted', () => {
  const goblinSkin = '#8cc450';
  const fills = (level) => setFills(drawOnce(enemyBattle('goblin', 'idle', null, { level }), 1.0));
  assert.ok(fills(1).includes(goblinSkin));
  assert.ok(!fills(4).includes(goblinSkin), 'world 4 goblin is tinted');
  const tinted = fills(4).filter((c) => !fills(1).includes(c));
  assert.ok(tinted.length > 5);
  // a boss wears its own boss-row tint: same troll art, world 2's snapper differs from world 1's troll
  const bossFills = (level, id) => {
    const b = enemyBattle('troll', 'idle', null, { level });
    b.enemies[0].bossId = id;
    return setFills(drawOnce(b, 1.0));
  };
  assert.ok(bossFills(1, 'troll').includes('#7f8a6c'));
  assert.ok(!bossFills(2, 'swampCrocodile').includes('#7f8a6c'));
});

test('draw.pen mixes the hue before the red telegraph tint', () => {
  const draw = require('../js/draw.js');
  const fill = (hue, tint) => {
    const log = [];
    const P = draw.pen(recordingCtx(log), 1, 0, tint, hue);
    draw.ell(P, 0, 0, 5, 5, '#808080');
    return setFills(log)[0];
  };
  assert.equal(fill(null, 0), '#808080');
  assert.equal(fill({ color: '#0000ff', k: 0.25 }, 0), draw.mix('#808080', '#0000ff', 0.25));
  assert.equal(fill({ color: '#0000ff', k: 0.25 }, 0.5), draw.mix(draw.mix('#808080', '#0000ff', 0.25), draw.RED, 0.5));
  assert.equal(fill(undefined, 0.5), draw.mix('#808080', draw.RED, 0.5));
});
