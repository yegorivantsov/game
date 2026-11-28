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
  const b = combat.createBattle({ heroId: o.heroId || 'lirel', levelIndex: 1, seed: 1, weapon: o.weapon });
  b.enemies = [];
  b.events = [];
  b.hero.x = 700;
  const e = combat.spawnEnemy(b, type, 900);
  e.x = 900;
  e.facing = -1;
  e.state = state;
  e.attack = attack;
  e.cd = 9;
  const def = data.ENEMIES.find((d) => d.id === type);
  e.timer = state === 'windup' ? def.windup * 0.4 : 0.2;
  if (o.phase) e.phase = o.phase;
  if (o.roar) e.roarUntil = b.time + 1;
  return b;
}

function drawOnce(b, t, skin) {
  const log = [];
  art.resetEffects();
  art.drawBattle(recordingCtx(log), b, t, { skinRarity: skin === undefined ? null : skin, cameraX: 100 });
  return log;
}

const ATTACKS = { goblin: ['melee'], wolf: ['melee'], mushroom: ['spore'], troll: ['melee', 'slam', 'charge'] };

test('every ENEMIES id has art and its windup telegraph is red: tinted sprite, ground zone and "!" badge', () => {
  for (const def of data.ENEMIES) {
    for (const attack of ATTACKS[def.id]) {
      const idle = drawOnce(enemyBattle(def.id, 'idle', null), PEAK_T);
      const wind = drawOnce(enemyBattle(def.id, 'windup', attack), PEAK_T);
      const label = `${def.id}/${attack}`;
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
});

test('the red tint pulses: weakest pulse is less red than the strongest', () => {
  const sum = (log) => reds(log).hex.length;
  const strong = drawOnce(enemyBattle('goblin', 'windup', 'melee'), PEAK_T);
  const weak = drawOnce(enemyBattle('goblin', 'windup', 'melee'), (3 * Math.PI) / 2 / 28);
  assert.ok(sum(strong) > sum(weak));
});

test('the boss is drawn in every phase, attack pose and roar, with a red windup for each attack', () => {
  for (const phase of [1, 2, 3]) {
    for (const attack of ['melee', 'slam', 'charge']) {
      const wind = drawOnce(enemyBattle('troll', 'windup', attack, { phase }), PEAK_T);
      assert.ok(reds(wind).hex.length > 5 && reds(wind).rgba.length > 0, `troll phase ${phase} ${attack}`);
      assert.ok(drawOnce(enemyBattle('troll', 'attack', attack, { phase }), 1.3).length > 100);
    }
    const roar = drawOnce(enemyBattle('troll', 'idle', null, { phase, roar: true }), 1.3);
    const calm = drawOnce(enemyBattle('troll', 'idle', null, { phase }), 1.3);
    assert.ok(roar.length > calm.length, `roar adds rings (phase ${phase})`);
  }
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
  const slam = drawOnce(enemyBattle('troll', 'attack', 'slam'), 1.0);
  const first = (log) => log.find((e) => e[0] === 'translate').slice(1);
  assert.deepEqual(first(calm).map(Math.abs), [0, 0]);
  assert.notDeepEqual(first(slam).map(Math.abs), [0, 0]);
});
