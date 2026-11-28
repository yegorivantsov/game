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
