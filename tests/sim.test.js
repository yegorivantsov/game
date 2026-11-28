'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const data = require('../js/data.js');
const sim = require('../tools/sim.js');

const HERO_IDS = data.HEROES.map((h) => h.id);
const ownWeapon = (id) => data.HEROES.find((h) => h.id === id).ownWeapon;

function winsOf(heroId, levelIndex, gear, runs) {
  let wins = 0;
  for (let seed = 1; seed <= runs; seed++) if (sim.runFight(heroId, levelIndex, gear, seed) === 'won') wins++;
  return wins;
}

test('runFight is deterministic for the same seed', () => {
  for (const heroId of HERO_IDS) {
    const gear = sim.expectedGear(heroId, 3);
    for (const seed of [1, 7, 123]) {
      const a = sim.runFight(heroId, 3, gear, seed);
      assert.ok(a === 'won' || a === 'lost', `result ${a}`);
      assert.equal(sim.runFight(heroId, 3, gear, seed), a);
    }
  }
});

test('expectedGear level 1 has no upgrades, level 5 has more total upgrade levels than level 2', () => {
  const total = (g) => g.heroLevel + g.weapon.level;
  for (const heroId of HERO_IDS) {
    const g1 = sim.expectedGear(heroId, 1);
    assert.equal(g1.heroLevel, 0);
    assert.deepEqual(g1.weapon, { type: ownWeapon(heroId), rarity: 0, level: 0, stones: [] });
    const g2 = sim.expectedGear(heroId, 2);
    const g5 = sim.expectedGear(heroId, 5);
    assert.ok(total(g5) > total(g2), `${heroId}: L5 ${total(g5)} > L2 ${total(g2)}`);
    assert.equal(g5.weapon.rarity, 0);
    assert.deepEqual(g5.weapon.stones, []);
  }
});

test('a hero with Special-rarity max-level gear beats level 5 in >= 95% of 50 runs', () => {
  for (const heroId of HERO_IDS) {
    const gear = { heroLevel: 10, weapon: { type: ownWeapon(heroId), rarity: 7, level: 10, stones: [] } };
    const wins = winsOf(heroId, 5, gear, 50);
    assert.ok(wins >= 48, `${heroId} won ${wins}/50`);
  }
});

test('a hero with no upgrades loses level 5 in >= 80% of 50 runs', () => {
  for (const heroId of HERO_IDS) {
    const gear = { heroLevel: 0, weapon: { type: ownWeapon(heroId), rarity: 0, level: 0, stones: [] } };
    const wins = winsOf(heroId, 5, gear, 50);
    assert.ok(wins <= 10, `${heroId} won ${wins}/50`);
  }
});
