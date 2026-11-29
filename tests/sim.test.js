'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const data = require('../js/data.js');
const rules = require('../js/rules.js');
const sim = require('../tools/sim.js');
const grind = require('../tools/grind.js');
const { PROFILES } = require('../tools/bot.js');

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

test('parseArgs defaults and overrides', () => {
  const all = sim.parseArgs([]);
  assert.deepEqual(
    all.worlds,
    Array.from({ length: 15 }, (_, i) => i + 1),
  );
  assert.equal(all.runsFor(1), 150);
  assert.equal(all.runsFor(2), 30);
  assert.equal(all.check, false);
  const one = sim.parseArgs(['--world', '3']);
  assert.deepEqual(one.worlds, [3]);
  assert.equal(one.runsFor(3), 200);
  const runs = sim.parseArgs(['--runs', '40', '--check']);
  assert.equal(runs.runsFor(1), 40);
  assert.equal(runs.runsFor(9), 40);
  assert.equal(runs.check, true);
  for (const bad of [['--world', '16'], ['--world', 'x'], ['--runs', '0'], ['--runs'], ['--bogus']]) {
    assert.ok(sim.parseArgs(bad).error, `${bad.join(' ')} is an error`);
  }
});

test('expectedGear crosses worlds', () => {
  for (const heroId of HERO_IDS) {
    const g5 = sim.expectedGear(heroId, 5);
    const g6 = sim.expectedGear(heroId, 6);
    assert.equal(g5.weapon.rarity, 0);
    assert.equal(g6.weapon.type, ownWeapon(heroId));
    assert.ok(g6.weapon.rarity >= 2, `${heroId} rarity ${g6.weapon.rarity}`);
    assert.ok(g6.heroLevel + g6.weapon.level > g5.heroLevel + g5.weapon.level, `${heroId} more upgrades at 6`);
  }
});

test('expectedGear at level 75 stays below MAX_LEVEL', () => {
  for (const heroId of HERO_IDS) {
    const g = sim.expectedGear(heroId, 75);
    assert.ok(g.heroLevel < rules.MAX_LEVEL, `${heroId} hero ${g.heroLevel}`);
    assert.ok(g.weapon.level < rules.MAX_LEVEL, `${heroId} weapon ${g.weapon.level}`);
    assert.equal(g.weapon.type, ownWeapon(heroId));
  }
});

test('replayCoins(1) pays 231', () => {
  assert.equal(grind.replayCoins(1), 231);
});

test('the kid bot wins level 1 less often than the casual bot', () => {
  const gear = sim.expectedGear('lirel', 1);
  let casual = 0;
  let kid = 0;
  for (let seed = 1; seed <= 30; seed++) {
    if (sim.simulate('lirel', 1, gear, seed, { profile: PROFILES.casual }).result === 'won') casual++;
    if (sim.simulate('lirel', 1, gear, seed, { profile: PROFILES.kid }).result === 'won') kid++;
  }
  assert.ok(kid < casual, `kid ${kid} < casual ${casual}`);
});

test('grindReplays is deterministic and a max-gear hero needs 0 replays in world 1', () => {
  const save = sim.expectedSave('lirel', 5);
  const own = save.weapons.find((w) => w.uid === save.equippedWeapon);
  own.rarity = 7;
  own.level = rules.MAX_LEVEL;
  save.heroes.lirel = { level: rules.MAX_LEVEL };
  const a = grind.grindReplays('lirel', 1, { runs: 6, save });
  const b = grind.grindReplays('lirel', 1, { runs: 6, save });
  assert.deepEqual(a, b);
  assert.equal(a.replays, 0);
  assert.ok(a.winRate >= grind.GRIND_TARGET);
});
