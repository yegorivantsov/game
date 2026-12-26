'use strict';
// The bosses' sprites: one drawer each, sized like the hit box, moving when idle, a pose per attack, a hurt flash.
const test = require('node:test');
const assert = require('node:assert/strict');
const draw = require('../js/draw.js');
const data = require('../js/data.js');
const combat = require('../js/combat.js');
const art = require('../js/art.js');
const sprites = require('../js/sprites.js');

const DRAWERS = Object.assign({}, require('../js/sprites_bosses.js').BOSS_ART, require('../js/sprites_bosses_2.js').BOSS_ART);
const IDS = data.BOSSES;

// A recording context that follows translate / rotate / scale, so path points come out in the boss's own frame.
function tracker(points, styles) {
  let m = [1, 0, 0, 1, 0, 0];
  const stack = [];
  const put = (x, y) => points.push([m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
  const mul = (a, b, c, d, e, f) => {
    m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]];
  };
  const own = {
    save: () => stack.push(m.slice()),
    restore: () => (m = stack.pop()),
    translate: (x, y) => mul(1, 0, 0, 1, x, y),
    scale: (x, y) => mul(x, 0, 0, y, 0, 0),
    rotate: (r) => mul(Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0),
    moveTo: put,
    lineTo: put,
    quadraticCurveTo: (cx, cy, x, y) => (put(cx, cy), put(x, y)),
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
  };
  return new Proxy(own, {
    get: (o, n) => (n in o ? o[n] : () => {}),
    set: (o, n, v) => (styles && /Style$/.test(String(n)) && styles.push(v), true),
  });
}

// The path points of one boss drawn alone. pose: {attack, state, wind, strike, walk, ph, roar, t, y}.
function outline(id, pose) {
  const p = Object.assign({ attack: null, state: 'idle', wind: 0, strike: 0, walk: false, ph: 0, roar: 0, t: 1, y: 0 }, pose);
  const points = [];
  const e = { id: 1, type: id, x: 900, y: p.y, state: p.state, attack: p.attack, phase: 1, facing: 1, timer: 0.5 };
  const a = { wind: p.wind, strike: p.strike, walk: p.walk, ph: p.ph, roar: p.roar, t: p.t };
  DRAWERS[id](draw.pen(tracker(points), 41, p.t, 0, null), e, a);
  return points;
}

const newPoints = (pose, base) => pose.filter(([x, y]) => !base.some(([u, v]) => Math.hypot(x - u, y - v) < 5)).length;
const moved = (a, b) => a.length !== b.length || a.some(([x, y], i) => Math.hypot(x - b[i][0], y - b[i][1]) > 1.5);

test('every boss has a drawer of its own, not an enemy sprite', () => {
  for (const boss of IDS) {
    assert.equal(typeof DRAWERS[boss.id], 'function', boss.id);
    assert.equal(sprites.ENEMY_ART[boss.id], undefined, `${boss.id} is still drawn in sprites.js too`);
  }
});

test('each boss is about as big as his hit box and stands on his feet', () => {
  for (const boss of IDS) {
    const pts = outline(boss.id);
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const w = Math.max(...xs) - Math.min(...xs);
    const h = -Math.min(...ys);
    const { hw } = boss.body;
    assert.ok(w >= 1.7 * hw && w <= 4.5 * hw, `${boss.id}: ${w.toFixed()} wide for a half width of ${hw}`);
    assert.ok(h >= 0.85 * boss.body.h && h <= 1.6 * boss.body.h, `${boss.id}: ${h.toFixed()} tall for ${boss.body.h}`);
    assert.ok(Math.max(...ys) <= 14, `${boss.id} sinks ${Math.max(...ys).toFixed()} into the floor`);
  }
});

test('every boss moves while idle and while walking', () => {
  for (const boss of IDS) {
    // 1.0 and 1.5 s give the same line wobble, so only real motion differs
    assert.ok(moved(outline(boss.id, { t: 1 }), outline(boss.id, { t: 1.5 })), `${boss.id}: frozen when idle`);
    assert.ok(moved(outline(boss.id, { walk: true }), outline(boss.id, { walk: true, ph: 1.6 })), `${boss.id}: walk`);
  }
});

test('every attack has a telegraph pose of its own', () => {
  for (const boss of IDS) {
    const idle = outline(boss.id);
    const poses = boss.moves.map((m) => outline(boss.id, { state: 'windup', attack: m.id, wind: 0.6 }));
    for (const [i, m] of boss.moves.entries()) {
      assert.ok(newPoints(poses[i], idle) >= 12, `${boss.id}/${m.id} looks like idling`);
      for (let j = 0; j < i; j++) {
        assert.ok(newPoints(poses[i], poses[j]) >= 12, `${boss.id}: ${m.id} looks like ${boss.moves[j].id}`);
      }
    }
  }
});

test('a boss who was just hit flashes pale, and only for a moment', () => {
  const styles = (ago) => {
    const b = combat.createBattle({ heroId: 'lirel', levelIndex: 1, seed: 1 });
    b.time = 5;
    if (ago !== null) b.enemies[0].hitAt = b.time - ago;
    const seen = [];
    art.resetEffects();
    art.drawBattle(tracker([], seen), b, 1, { cameraX: 100 });
    return JSON.stringify(seen);
  };
  assert.notEqual(styles(0.02), styles(null));
  assert.equal(styles(1), styles(null));
});

test('a blow that lands marks the boss as hit', () => {
  const b = combat.createBattle({ heroId: 'bronn', levelIndex: 1, seed: 1 });
  const e = b.enemies[0];
  b.hero.x = e.x - 80;
  b.hero.facing = 1;
  for (let i = 0; i < 60 && e.hitAt === undefined; i++) combat.stepBattle(b, { attack: true }, 1 / 60);
  assert.ok(e.hitAt !== undefined, 'no hitAt after a second of blows');
});
