'use strict';
// The fifteen backgrounds and the cache of their still layers.
const test = require('node:test');
const assert = require('node:assert/strict');
const scenery = require('../js/scenery.js');
const art = require('../js/art.js');
const combat = require('../js/combat.js');
const view = require('../js/level_view.js');
const { WORLDS, LEVELS } = require('../js/data.js');

const WORLD_IDS = WORLDS.map((w) => w.id);
const ROSTER = { melee: 'goblin', fast: 'wolf', ranged: 'mushroom' };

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

const record = (fn) => {
  const log = [];
  fn(recordingCtx(log));
  return log;
};

// The geometry alone: what is drawn where, whatever its colour.
const shapeOf = (log) => JSON.stringify(log.filter((c) => !c[0].startsWith('set ')).map((c) => c.map((v) => (typeof v === 'number' ? Math.round(v) : typeof v === 'object' ? 0 : v))));

const background = (world, cam = { x: 0, y: 0 }, t = 1) => record((ctx) => scenery.draw(ctx, world, cam, t));
const ground = (world, cameraX = 0, t = 1) => record((ctx) => scenery.drawGround(ctx, world, cameraX, t));

test('each world has its own painter: it draws, and no two draw the same shapes', () => {
  const real = Math.random;
  Math.random = () => {
    throw new Error('Math.random is forbidden in art code');
  };
  try {
    for (const world of WORLD_IDS) {
      assert.ok(background(world).length > 100, `world ${world} background`);
      assert.ok(ground(world).length > 20, `world ${world} ground`);
    }
    assert.equal(new Set(WORLD_IDS.map((w) => shapeOf(background(w)))).size, 15, 'fifteen backgrounds of different shapes');
    assert.equal(new Set(WORLD_IDS.map((w) => shapeOf(ground(w)))).size, 15, 'fifteen floors of different shapes');
    const painters = WORLD_IDS.map((w) => scenery.theme(w));
    for (const key of ['sky', 'ground']) assert.equal(new Set(painters.map((p) => p[key])).size, 15, `one ${key} function a world`);
    assert.equal(new Set(painters.flatMap((p) => p.layers.map((l) => l.paint))).size, 30, 'two depths a world, none shared');
  } finally {
    Math.random = real;
  }
});

test('the background is deterministic, moves on its own, and follows the camera in x and y', () => {
  for (const world of WORLD_IDS) {
    const base = JSON.stringify(background(world, { x: 0, y: 0 }, 1));
    assert.equal(JSON.stringify(background(world, { x: 0, y: 0 }, 1)), base, `world ${world}: the same twice`);
    assert.notEqual(JSON.stringify(background(world, { x: 0, y: 0 }, 2.3)), base, `world ${world}: alive`);
    assert.notEqual(JSON.stringify(background(world, { x: 300, y: 0 }, 1)), base, `world ${world}: follows x`);
    assert.notEqual(JSON.stringify(background(world, { x: 0, y: 600 }, 1)), base, `world ${world}: follows y`);
  }
});

test('an unknown world looks like world 1', () => {
  assert.equal(scenery.theme(99), scenery.theme(1));
  assert.equal(scenery.theme(undefined), scenery.theme(1));
});

test('only the copies of a layer that the camera sees are drawn', () => {
  for (const period of [1280, 1600, 2000]) {
    for (const shift of [0, 1, 500, 1279, 1600, 5000, 123456]) {
      const xs = scenery.copies(shift, period);
      assert.ok(xs.length >= 1 && xs.length <= 3, `${shift}/${period}: ${xs}`);
      for (const x of xs) assert.ok(x < 1300 && x + period > -20, `${shift}/${period}: a copy at ${x} is out of view`);
      assert.ok(xs[0] <= -20 && xs[xs.length - 1] + period >= 1300, `${shift}/${period}: the view is covered, ${xs}`);
    }
  }
});

// A stand-in for document.createElement('canvas'): each canvas has its own log.
function fakeCanvases() {
  const made = [];
  const factory = (w, h) => {
    const log = [];
    const ctx = recordingCtx(log);
    const canvas = { width: w, height: h, log, getContext: () => ctx };
    made.push(canvas);
    return canvas;
  };
  return { made, factory };
}

test('the still layers are painted once onto offscreen canvases, then only blitted; a new world drops the old ones', () => {
  const { made, factory } = fakeCanvases();
  scenery.setCanvasFactory(factory);
  try {
    const first = background(5);
    const count = made.length;
    assert.ok(count >= 3, `sky and two depths cached (${count})`);
    const painted = made.map((c) => c.log.length);
    const second = background(5, { x: 40, y: 100 }, 1);
    assert.equal(made.length, count, 'nothing painted again');
    assert.deepEqual(made.map((c) => c.log.length), painted);
    assert.ok(second.filter((c) => c[0] === 'drawImage').length >= 3);
    assert.ok(second.length < first.length + 20);
    assert.ok(scenery.cached() === count);
    background(6);
    assert.ok(scenery.cached() <= made.length - count, 'world 5 is forgotten');
  } finally {
    scenery.setCanvasFactory(null);
  }
});

