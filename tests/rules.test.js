'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const data = require('../js/data.js');
const rules = require('../js/rules.js');

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('rarity table', () => {
  assert.equal(data.RARITIES.length, 8);
  assert.deepEqual(
    data.RARITIES.map((r) => r.mult),
    [1.0, 1.1, 1.25, 1.45, 1.7, 2.0, 2.4, 3.0]
  );
  const total = data.RARITIES.reduce((s, r) => s + r.weight, 0);
  assert.ok(Math.abs(total - 100) < 1e-9, `weights sum to ${total}`);
  assert.deepEqual(
    data.RARITIES.map((r) => r.name),
    ['Normal', 'Medium', 'Rare', 'Super Rare', 'Epic', 'Legendary', 'Mythic', 'Special']
  );
});

test('attackDamage', () => {
  assert.equal(rules.attackDamage(10, 7, 0, 0), 30);
  assert.equal(rules.attackDamage(10, 0, 5, 0), 15);
  assert.ok(Math.abs(rules.attackDamage(10, 2, 0, 0.2) - 15) < 1e-9);
});

test('socketCount', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(rules.socketCount), [1, 1, 2, 2, 3, 3, 4, 4]);
});

test('stoneBonus', () => {
  const stones = [
    { stat: 'damage', rarity: 0 },
    { stat: 'damage', rarity: 7 },
    { stat: 'crit', rarity: 7 },
  ];
  assert.ok(Math.abs(rules.stoneBonus(stones, 'damage') - (0.1 * 1.0 + 0.1 * 3.0)) < 1e-9);
  assert.ok(Math.abs(rules.stoneBonus(stones, 'crit') - 0.05 * 3.0) < 1e-9);
  assert.equal(rules.stoneBonus(stones, 'health'), 0);
  assert.equal(rules.stoneBonus([], 'damage'), 0);
});

test('enemyStats', () => {
  const def = data.ENEMIES.find((e) => e.id === 'goblin');
  const l3 = rules.enemyStats(def, 3, 1);
  assert.ok(Math.abs(l3.hp - def.hp * 1.5625) < 1e-9);
  assert.ok(Math.abs(l3.damage - def.damage * 1.5625) < 1e-9);
  const w2 = rules.enemyStats(def, 1, 2);
  assert.ok(Math.abs(w2.hp - def.hp * 2.2) < 1e-9);
  assert.ok(Math.abs(w2.damage - def.damage * 2.2) < 1e-9);
  const l1 = rules.enemyStats(def, 1, 1);
  assert.equal(l1.hp, def.hp);
});

test('mercyMultiplier', () => {
  assert.equal(rules.mercyMultiplier(0), 1);
  assert.ok(Math.abs(rules.mercyMultiplier(2) - 0.8) < 1e-9);
  assert.equal(rules.mercyMultiplier(5), 0.7);
  assert.equal(rules.mercyMultiplier(50), 0.7);
});

test('rollChest', () => {
  assert.equal(rules.rollChest(() => 0, 0).rarity, 0);
  assert.equal(rules.rollChest(() => 0.99999, 0).rarity, 7);
  assert.equal(rules.rollChest(() => 0, 0, 2).rarity, 2);
  const pitied = rules.rollChest(() => 0, 10);
  assert.ok(pitied.rarity >= 4);
  assert.equal(pitied.pity, 0);
  assert.equal(rules.rollChest(() => 0, 3).pity, 4);
  const rng = mulberry32(42);
  for (let i = 0; i < 2000; i++) {
    const res = rules.rollChest(rng, i % 11);
    if (res.rarity >= 4) assert.equal(res.pity, 0);
    else assert.ok(res.pity > 0);
  }
});

test('chest distribution', () => {
  const rng = mulberry32(12345);
  let normal = 0;
  const N = 100000;
  // pity is fixed at 0 so this measures the base odds table, not the pity guarantee
  for (let i = 0; i < N; i++) {
    if (rules.rollChest(rng, 0).rarity === 0) normal++;
  }
  const share = normal / N;
  assert.ok(share >= 0.54 && share <= 0.56, `Normal share ${share}`);
});

test('upgrade cost and level coins', () => {
  assert.equal(rules.upgradeCost(0, 'hero'), 30);
  assert.equal(rules.upgradeCost(1, 'weapon'), 34);
  assert.equal(rules.MAX_LEVEL, 10);
  assert.equal(rules.MAX_LEVEL, data.ECONOMY.MAX_LEVEL);
  assert.equal(rules.levelCoins(1, 1), 40);
  assert.equal(rules.levelCoins(5, 1), 293);
});

test('data tables shape', () => {
  assert.deepEqual(
    data.HEROES.map((h) => [h.id, h.cls, h.ownWeapon, h.special]),
    [
      ['lirel', 'light', 'bow', 'arrowRain'],
      ['merlon', 'medium', 'staff', 'fireball'],
      ['bronn', 'heavy', 'sword', 'shieldCharge'],
    ]
  );
  assert.deepEqual(
    data.WEAPONS.map((w) => w.type),
    ['sword', 'bow', 'staff']
  );
  assert.equal(data.STONE_STATS.find((s) => s.stat === 'speed').base, 0.05);
  assert.equal(data.LEVELS.length, 5);
  for (const lv of data.LEVELS.slice(0, 4)) assert.equal(lv.waves.length, 3);
  assert.equal(data.LEVELS[4].boss, 'troll');
  assert.equal(data.LEVELS[4].waves.length, 0);
  const ids = new Set(data.ENEMIES.map((e) => e.id));
  for (const lv of data.LEVELS) {
    for (const wave of lv.waves) for (const g of wave) assert.ok(ids.has(g.enemy));
  }
});
