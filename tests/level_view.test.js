'use strict';
// What the player is shown on a level: the camera, the objective line, the arrow to the next thing and the drawing of
// the map itself.
const test = require('node:test');
const assert = require('node:assert/strict');
const combat = require('../js/combat.js');
const view = require('../js/level_view.js');
const art = require('../js/art.js');
const { LEVELS } = require('../js/data.js');

const W = 1280;
const H = 720;
const ROSTER = { melee: 'goblin', fast: 'wolf', ranged: 'mushroom' };

const climb = (map, opts) => combat.createBattle(Object.assign({ heroId: 'lirel', levelIndex: 1, seed: 1, map, roster: ROSTER }, opts));
const levelBattle = (index) => climb(LEVELS[index - 1].map, { levelIndex: index });

const inside = (b, cam) => cam.x >= 0 && cam.y >= 0 && cam.x <= b.map.width - W && cam.y <= b.map.height - H;

// ---------- camera ----------

test('the camera starts on the hero and never shows outside the map', () => {
  for (const level of LEVELS) {
    const b = levelBattle(level.index);
    const cam = view.snapCamera(b);
    assert.ok(inside(b, cam), `level ${level.index}: ${JSON.stringify(cam)} in ${b.map.width}x${b.map.height}`);
    const sx = b.hero.x - cam.x;
    const sy = H - (b.hero.y - cam.y);
    assert.ok(sx > 0 && sx < W && sy > 120 && sy <= H, `level ${level.index}: hero on screen at ${sx},${sy}`);
  }
});

test('the camera follows the hero smoothly in x and y, clamped at every edge', () => {
  const b = levelBattle(15);
  let cam = view.snapCamera(b);
  Object.assign(b.hero, { x: 1400, y: 1200, onGround: true });
  const first = view.followCamera(cam, b, 1 / 60);
  assert.ok(first.x > cam.x && first.y > cam.y, 'it moves toward him');
  assert.ok(first.x - cam.x < 200, 'but not in one jump');
  for (let i = 0; i < 300; i++) cam = view.followCamera(cam, b, 1 / 60);
  assert.ok(Math.abs(cam.x - (b.hero.x - W / 2)) < 2, `x ${cam.x}`);
  assert.ok(Math.abs(cam.y - (b.hero.y - view.FEET)) < 2, `y ${cam.y}`);
  for (const [x, y] of [[0, 0], [b.map.width, b.map.height], [b.map.width, 0], [0, b.map.height]]) {
    Object.assign(b.hero, { x, y });
    for (let i = 0; i < 300; i++) {
      cam = view.followCamera(cam, b, 1 / 60);
      assert.ok(inside(b, cam), `hero at ${x},${y}: ${JSON.stringify(cam)}`);
    }
  }
});

test('a jump does not bob the camera, and a long fall never loses the hero off the screen', () => {
  const b = levelBattle(15);
  Object.assign(b.hero, { x: 1000, y: 1600, onGround: true });
  let cam = view.snapCamera(b);
  const y0 = cam.y;
  b.hero.onGround = false;
  for (const dy of [50, 100, 154, 100, 50, 0]) {
    b.hero.y = 1600 + dy;
    for (let i = 0; i < 4; i++) cam = view.followCamera(cam, b, 1 / 60);
  }
  assert.equal(cam.y, y0, 'a normal jump leaves the view still');
  b.hero.vy = -1200;
  while (b.hero.y > 0) {
    b.hero.y = Math.max(0, b.hero.y - 20);
    cam = view.followCamera(cam, b, 1 / 60);
    const sy = H - (b.hero.y - cam.y);
    assert.ok(sy <= H && sy >= 0, `hero at screen y ${sy}`);
    assert.ok(inside(b, cam));
  }
});

test('the boss arena camera only moves sideways', () => {
  const b = combat.createBattle({ heroId: 'lirel', levelIndex: 1, seed: 1 });
  let cam = view.snapCamera(b);
  assert.deepEqual(cam, { x: 0, y: 0 });
  b.hero.x = 900;
  for (let i = 0; i < 300; i++) cam = view.followCamera(cam, b, 1 / 60);
  assert.ok(Math.abs(cam.x - (900 - W / 2)) < 2 && cam.y === 0);
});

// ---------- objective and arrow ----------

const BUTTON = ['......B.....', '..m......#..', '.H.......#.D', '############'];
const LEVER = ['............', '............', '.H.L.......D', '############'];
const CRYSTALS = ['............', '.........C..', '.H.C.C.....D', '############'];

test('the objective line says what to do, with a count', () => {
  const b = climb(CRYSTALS);
  assert.equal(view.objectiveText(b), 'Find the crystals  0/3');
  b.objective.held = 1;
  assert.equal(view.objectiveText(b), 'Find the crystals  1/3');
  b.objective.held = 3;
  assert.equal(view.objectiveText(b), 'Take the crystals to the door  3/3');
  b.objective.done = true;
  assert.equal(view.objectiveText(b), 'The door is open: go in!');
  assert.equal(view.objectiveText(climb(BUTTON)), 'Find the button and stand on it  0/1');
  assert.equal(view.objectiveText(climb(LEVER)), 'Find the lever and hit it with J  0/1');
  for (const type of ['button', 'lever', 'crystals']) assert.ok(view.GOALS[type].length > 20, type);
});

test('the arrow goes to the next objective piece, then to the door', () => {
  const b = climb(CRYSTALS);
  const door = b.map.objects.find((o) => o.kind === 'door');
  const crystals = b.map.objects.filter((o) => o.kind === 'crystal');
  const nearest = () => crystals.filter((c) => !c.used).sort((p, q) => Math.hypot(p.x - b.hero.x, p.y - b.hero.y) - Math.hypot(q.x - b.hero.x, q.y - b.hero.y))[0];
  let t = view.objectiveTarget(b);
  assert.equal(t.x, nearest().x);
  nearest().used = true;
  b.objective.held = 1;
  t = view.objectiveTarget(b);
  assert.equal(t.x, nearest().x, 'the next nearest, never a taken one');
  for (const c of crystals) c.used = true;
  b.objective.held = 3;
  assert.equal(view.objectiveTarget(b).x, door.x, 'all three held: to the door');
  const lever = climb(LEVER);
  assert.equal(view.objectiveTarget(lever).x, lever.map.objects.find((o) => o.kind === 'lever').x);
  lever.objective.done = true;
  assert.equal(view.objectiveTarget(lever).x, lever.map.objects.find((o) => o.kind === 'door').x);
});

test('while the lever lies below him the arrow goes to the lift, then down it, then to the lever', () => {
  for (const level of [3, 6, 9, 12]) {
    const b = levelBattle(level);
    const lever = b.map.objects.find((o) => o.kind === 'lever');
    const lift = b.map.platforms.find((p) => p.kind === 'lift');
    const low = Math.max(lift.homeY, lift.endY) === lift.homeY ? lift.endY : lift.homeY;
    const mid = lift.x + lift.w / 2;
    Object.assign(b.hero, { x: lever.x, y: low + 448, onGround: true, ride: null });
    assert.equal(view.objectiveTarget(b).x, mid, `level ${level}: from above, to the lift`);
    Object.assign(b.hero, { x: mid, y: low + 448, ride: lift.id });
    const down = view.objectiveTarget(b);
    assert.deepEqual([down.x, down.y], [mid, low + 32], `level ${level}: riding it, the way is down the shaft`);
    Object.assign(b.hero, { x: mid, y: low, ride: lift.id });
    assert.equal(view.objectiveTarget(b).x, lever.x, `level ${level}: at the bottom, to the lever`);
    Object.assign(b.hero, { x: lever.x + 64, y: low + 154, onGround: false, ride: null });
    assert.equal(view.objectiveTarget(b).x, lever.x, `level ${level}: a jump down there does not turn the arrow away`);
  }
});

test('once the lever is hit the arrow leads back out by the lift, not at the door through the rock', () => {
  for (const level of [3, 6, 9, 12]) {
    const b = levelBattle(level);
    const lever = b.map.objects.find((o) => o.kind === 'lever');
    const door = b.map.objects.find((o) => o.kind === 'door');
    const lift = b.map.platforms.find((p) => p.kind === 'lift');
    const low = Math.min(lift.homeY, lift.endY);
    const high = Math.max(lift.homeY, lift.endY);
    const mid = lift.x + lift.w / 2;
    lever.used = true;
    b.objective.done = true;
    const at = (hero) => {
      Object.assign(b.hero, { onGround: true, ride: null }, hero);
      const t = view.objectiveTarget(b);
      return [t.x, t.y];
    };
    assert.deepEqual(at({ x: lever.x, y: lever.y }), [mid, low + 32], `level ${level}: by the lever, to the lift`);
    assert.deepEqual(at({ x: lever.x + 64, y: lever.y + 154, onGround: false }), [mid, low + 32], `level ${level}: mid-jump down there`);
    assert.deepEqual(at({ x: mid, y: low + 200, ride: lift.id }), [mid, high + 32], `level ${level}: riding, up the shaft`);
    assert.deepEqual(at({ x: mid, y: high, ride: lift.id }), [door.x, door.y + 64], `level ${level}: at the top, to the door`);
    assert.deepEqual(at({ x: door.x, y: door.y }), [door.x, door.y + 64], `level ${level}: up there, to the door`);
  }
});

test('the arrow hangs over a target on screen, else sits at the screen edge pointing at it', () => {
  const cam = { x: 0, y: 0 };
  const near = view.arrow({ x: 600, y: 128 }, cam);
  assert.equal(near.onScreen, true);
  assert.equal(near.x, 600);
  assert.ok(near.y < H - 128 - 40 && near.y > H - 128 - 140, `above it (${near.y})`);
  assert.ok(Math.abs(near.angle - Math.PI / 2) < 1e-9, 'pointing down at it');
  for (const [target, angle] of [
    [{ x: 4000, y: 360 }, 0],
    [{ x: -2000, y: 360 }, Math.PI],
    [{ x: 640, y: 3000 }, -Math.PI / 2],
    [{ x: 640, y: -2000 }, Math.PI / 2],
  ]) {
    const a = view.arrow(target, cam);
    assert.equal(a.onScreen, false);
    assert.ok(a.x >= 50 && a.x <= W - 50 && a.y >= 130 && a.y <= H - 80, `inside the screen, above the keys hint ${a.x},${a.y}`);
    assert.ok(Math.abs(Math.cos(a.angle - angle) - 1) < 0.05, `${JSON.stringify(target)}: angle ${a.angle}`);
  }
});

test('the parts of the HUD the hero is behind are found, so that they can be drawn see-through', () => {
  const cam = { x: 100, y: 200 };
  const at = (sx, sy) => view.behindHud({ hero: { x: cam.x + sx, y: cam.y + H - sy } }, cam); // sy = screen y of his feet
  assert.deepEqual(at(640, 130), { panel: false, title: true }, 'on the top ledge, under the objective line');
  assert.deepEqual(at(200, 180), { panel: true, title: false }, 'under the health panel');
  assert.deepEqual(at(640, 460), { panel: false, title: false }, 'where he usually stands');
  assert.deepEqual(at(1100, 130), { panel: false, title: false });
});

// ---------- drawing ----------

const GRADIENT = { addColorStop() {} };

function recordingCtx(log) {
  const target = {};
  return new Proxy(target, {
    get(_, name) {
      if (name === 'createLinearGradient' || name === 'createRadialGradient') return () => GRADIENT;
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

function drawn(b, t = 1) {
  const log = [];
  art.resetEffects();
  const cam = view.snapCamera(b);
  art.drawBattle(recordingCtx(log), b, t, { cameraX: cam.x, cameraY: cam.y });
  return JSON.stringify(log);
}

// A 20 x 12 room with a floor; `put` writes a string into a row (row 0 is the top).
function room(put = []) {
  const rows = Array.from({ length: 10 }, () => '.'.repeat(20)).concat(['#'.repeat(20), '#'.repeat(20)]);
  for (const [row, col, s] of [[9, 1, 'H'], [9, 18, 'D'], [4, 10, 'B'], ...put]) rows[row] = rows[row].slice(0, col) + s + rows[row].slice(col + s.length);
  return rows;
}

test('every kind of tile, platform and object is visibly drawn', () => {
  const plain = drawn(climb(room()));
  for (const [name, put] of [
    ['wall', [[9, 6, '#']]],
    ['one-way', [[7, 5, '==']]],
    ['falling', [[7, 5, '~~']]],
    ['mover', [[7, 5, '--__']]],
    ['lift', [[7, 5, ':'], [8, 5, 'E']]],
    ['ice', [[9, 6, 'i']]],
    ['spring', [[9, 6, 'S']]],
    ['spikes', [[9, 6, '^']]],
    ['liquid', [[10, 6, 'w']]],
    ['coin', [[9, 6, '$']]],
    ['flag', [[9, 6, 'F']]],
  ]) {
    assert.notEqual(drawn(climb(room(put))), plain, name);
  }
});

test('tiles that look like each other in data are drawn differently', () => {
  const looks = ['#', '=', '~', 'i', 'S', '^', 'w'].map((ch) => drawn(climb(room([[9, 6, ch]]))));
  assert.equal(new Set(looks).size, looks.length);
});

test('safe ground never looks like a hazard: its top strip is far from spikes, water or lava on all 15 palettes', () => {
  const platformArt = require('../js/art_platform.js');
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const distance = (a, b) => {
    const [x, y] = [rgb(a), rgb(b)];
    const r = (x[0] + y[0]) / 2;
    const [dr, dg, db] = [0, 1, 2].map((i) => x[i] - y[i]);
    return Math.sqrt((2 + r / 256) * dr * dr + 4 * dg * dg + (2 + (255 - r) / 256) * db * db);
  };
  for (const level of LEVELS) {
    const cap = platformArt.groundCap(level.world);
    for (const hazard of platformArt.hazardColours(level.world)) {
      assert.ok(distance(cap, hazard) >= 180, `world ${level.world}: ground ${cap} is too close to ${hazard}`);
    }
    // and it is the colour the ground is really drawn with
    const log = [];
    const b = levelBattle(level.index);
    art.drawBattle(recordingCtx(log), b, 1, { cameraX: 0, cameraY: 0 });
    assert.ok(log.some((e) => e[0] === 'set fillStyle' && e[1] === cap), `world ${level.world}: ${cap} drawn`);
  }
});

test('buttons, levers, crystals, coins, flags and the door change their look when used', () => {
  const b = climb(room([[9, 6, '$'], [9, 8, 'F']]));
  const before = drawn(b);
  for (const kind of ['button', 'coin', 'checkpoint', 'door']) {
    const c = climb(room([[9, 6, '$'], [9, 8, 'F']]));
    const o = c.map.objects.find((x) => x.kind === kind);
    if (kind === 'door') o.open = true;
    else if (kind === 'checkpoint') o.active = true;
    else o.used = true;
    assert.notEqual(drawn(c), before, kind);
  }
  const l = climb(LEVER);
  const unpulled = drawn(l);
  l.map.objects.find((o) => o.kind === 'lever').used = true;
  assert.notEqual(drawn(l), unpulled);
  const x = climb(CRYSTALS);
  const empty = drawn(x);
  x.objective.held = 2;
  assert.notEqual(drawn(x), empty, 'the door shows the crystals held');
});

test('a shaking platform moves, and a fallen one leaves a mark where it comes back', () => {
  const b = climb(room([[7, 5, '~~']]));
  const p = b.map.platforms[0];
  const still = drawn(b);
  p.state = 'shake';
  assert.notEqual(drawn(b), still);
  p.state = 'fall';
  p.y = -2000;
  assert.ok(drawn(b).includes('setLineDash'), 'a dashed ghost at its home');
});

test('level enemies are drawn at their own height, their warning zone too', () => {
  const b = climb(['........', '.....m..', '.....###', '........', '.H.....D', 'B#######']);
  const e = b.enemies[0];
  Object.assign(e, { state: 'windup', attack: 'melee', timer: 0.2, windupTotal: 0.5 });
  const log = [];
  art.resetEffects();
  art.drawBattle(recordingCtx(log), b, 1, {});
  const badge = log.find((c) => c[0] === 'translate' && c[1] === e.x && c[2] < art.GROUND_Y - e.y - 60);
  assert.ok(badge, 'the badge is above the enemy');
  assert.ok(log.some((c) => c[0] === 'translate' && c[1] === 0 && c[2] === -e.y), 'the warning zone is lifted to its floor');
});

test('a whole level draws every frame without Math.random, on every level', () => {
  const real = Math.random;
  Math.random = () => {
    throw new Error('Math.random is forbidden in art code');
  };
  try {
    for (const level of LEVELS) assert.ok(drawn(levelBattle(level.index)).length > 3000, `level ${level.index}`);
  } finally {
    Math.random = real;
  }
});
