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

const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test('level index math: one level per world, 1..15', () => {
  assert.equal(rules.STAGES_PER_WORLD, 5);
  assert.deepEqual([1, 2, 6, 15].map(rules.worldOf), [1, 2, 6, 15]);
  for (const bad of [0, 16, 75, 2.5, '5', null, undefined, NaN, -1]) {
    assert.equal(rules.worldOf(bad), null, `worldOf(${String(bad)})`);
  }
});

test('a level pays what the five stages of its world paid, and picked coins are a small extra', () => {
  for (const w of [1, 2, 8, 15]) {
    const sum = [1, 2, 3, 4, 5].reduce((n, st) => n + rules.levelCoins(st, w), 0);
    assert.equal(rules.worldReward(w), sum, `world ${w}`);
  }
  assert.equal(rules.worldReward(1), 524);
  assert.equal(rules.pickupCoins(0, 1), 0);
  assert.equal(rules.pickupCoins(1, 1), 4);
  assert.equal(rules.pickupCoins(10, 2), 60);
  assert.ok(rules.pickupCoins(12, 15) < rules.worldReward(15) / 5, 'small beside the reward');
});

test('the boss is scaled below the old boss stage: the player meets it before this level has paid', () => {
  assert.ok(rules.BOSS_STAGE >= 1 && rules.BOSS_STAGE < rules.STAGES_PER_WORLD);
});

test('attackDamage', () => {
  assert.equal(rules.attackDamage(10, 7, 0, 0), 30);
  assert.ok(near(rules.attackDamage(10, 0, 5, 0), 16.1051));
  assert.ok(near(rules.attackDamage(10, 2, 0, 0.2), 15));
});

test('heroLevelMult grows 8% per level', () => {
  assert.equal(rules.heroLevelMult(0), 1);
  assert.ok(near(rules.heroLevelMult(10), 2.158925, 1e-6));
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
  // world 2: E = 3 + WORLD_LEVEL_OFFSET levels, previous world's boss rarity floor (Rare, x1.25) on hp
  const off = data.ECONOMY.WORLD_LEVEL_OFFSET;
  const w2 = rules.enemyStats(def, 1, 2);
  assert.ok(near(w2.hp, def.hp * 1.188 ** (3 + off) * 1.25, 1e-6 * def.hp));
  assert.ok(near(w2.damage, def.damage * 1.08 ** (3 + off), 1e-6 * def.damage));
  const w15 = rules.enemyStats(def, 5, 15);
  assert.ok(near(w15.hp / (def.hp * 1.25 ** 4 * 1.188 ** (42 + off) * 2.4), 1, 1e-9));
  assert.ok(near(w15.damage / (def.damage * 1.25 ** 4 * 1.08 ** (42 + off)), 1, 1e-9));
  const l1 = rules.enemyStats(def, 1, 1);
  assert.equal(l1.hp, def.hp);
});

test('mercyMultiplier', () => {
  assert.equal(rules.mercyMultiplier(0), 1);
  assert.ok(Math.abs(rules.mercyMultiplier(2) - 0.8) < 1e-9);
  assert.equal(rules.mercyMultiplier(5), 0.7);
  assert.equal(rules.mercyMultiplier(50), 0.7);
  for (const bad of ['x', -50, NaN, Infinity, -Infinity, undefined, null, {}]) {
    assert.equal(rules.mercyMultiplier(bad), 1, String(bad));
  }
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

test('upgrade cost, level coins and chest price', () => {
  assert.equal(rules.upgradeCost(0, 'hero'), 83);
  assert.equal(rules.upgradeCost(1, 'weapon'), 80);
  assert.equal(rules.upgradeCost(10, 'hero'), 258);
  assert.equal(rules.MAX_LEVEL, 60);
  assert.equal(rules.MAX_LEVEL, data.ECONOMY.MAX_LEVEL);
  assert.equal(rules.levelCoins(1, 1), 40);
  assert.equal(rules.levelCoins(5, 1), 293);
  assert.equal(rules.levelCoins(1, 2), 56);
  assert.equal(rules.levelCoins(5, 15), 34196);
  assert.equal(rules.chestPrice(1), 120);
  assert.equal(rules.chestPrice(2), 169);
  assert.equal(rules.chestPrice(15), 14007);
  assert.equal(rules.coinWorldMult(1), 1);
  assert.ok(near(rules.coinWorldMult(2), 1.12 ** 3));
});

test('boss rarity floors and the recommended hero level per world', () => {
  assert.deepEqual([1, 2, 3, 4, 7, 10, 13, 15].map(rules.bossMinRarity), [2, 2, 2, 3, 4, 5, 6, 6]);
  assert.deepEqual([1, 2, 5].map(rules.expectedRarity), [0, 2, 3]);
  assert.deepEqual([1, 2, 15].map(rules.recommendedHeroLevel), [0, 3, 42]);
  const off = data.ECONOMY.WORLD_LEVEL_OFFSET;
  assert.deepEqual([1, 2, 15].map(rules.enemyWorldLevels), [0, 3 + off, 42 + off]);
});

test('data tables shape', () => {
  assert.deepEqual(
    data.HEROES.map((h) => [h.id, h.cls, h.ownWeapon, h.special]),
    [
      ['lirel', 'light', 'bow', 'arrowRain'],
      ['merlon', 'medium', 'staff', 'fireball'],
      ['bronn', 'heavy', 'sword', 'shieldCharge'],
      ['rix', 'light', 'dagger', 'shadowStep'],
      ['alda', 'medium', 'spear', 'whirlwind'],
      ['grokh', 'heavy', 'axe', 'groundQuake'],
    ]
  );
  assert.deepEqual(
    data.WEAPONS.map((w) => w.type),
    ['sword', 'bow', 'staff', 'dagger', 'spear', 'axe']
  );
  assert.equal(data.STONE_STATS.find((s) => s.stat === 'speed').base, 0.05);
  assert.equal(data.WORLDS.length, 15);
  assert.equal(data.BOSSES.length, 15);
  assert.equal(data.LEVELS.length, 15);
});
