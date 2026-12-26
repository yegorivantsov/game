'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const data = require('../js/data.js');
const rules = require('../js/rules.js');
const sim = require('../tools/sim.js');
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

test('expectedGear: no upgrades at level 1, more with every level beaten, never past MAX_LEVEL', () => {
  const total = (g) => g.heroLevel + g.weapon.level;
  for (const heroId of HERO_IDS) {
    const g1 = sim.expectedGear(heroId, 1);
    assert.equal(g1.heroLevel, 0);
    assert.deepEqual(g1.weapon, { type: ownWeapon(heroId), rarity: 0, level: 0, stones: [] });
    const g2 = sim.expectedGear(heroId, 2);
    const g5 = sim.expectedGear(heroId, 5);
    assert.ok(g2.weapon.rarity >= 2, `${heroId} has the first boss weapon at level 2`);
    assert.ok(total(g5) > total(g2) && total(g2) > total(g1), `${heroId}: ${total(g1)} < ${total(g2)} < ${total(g5)}`);
    const g15 = sim.expectedGear(heroId, 15);
    assert.ok(g15.heroLevel < rules.MAX_LEVEL && g15.weapon.level < rules.MAX_LEVEL, `${heroId} at 15`);
    assert.equal(g15.weapon.type, ownWeapon(heroId));
  }
});

test('a hero with Special-rarity max-level gear beats the first boss in >= 95% of 50 runs', () => {
  for (const heroId of HERO_IDS) {
    const gear = { heroLevel: 10, weapon: { type: ownWeapon(heroId), rarity: 7, level: 10, stones: [] } };
    const wins = winsOf(heroId, 1, gear, 50);
    assert.ok(wins >= 48, `${heroId} won ${wins}/50`);
  }
});

// Upgrades still matter: by the third boss a hero who never upgraded wins clearly less than one with the expected gear.
test('a hero with no upgrades loses the third boss clearly more often than one with the expected gear', () => {
  for (const heroId of HERO_IDS) {
    const none = { heroLevel: 0, weapon: { type: ownWeapon(heroId), rarity: 0, level: 0, stones: [] } };
    const wins = winsOf(heroId, 3, none, 50);
    const expected = winsOf(heroId, 3, sim.expectedGear(heroId, 3), 50);
    assert.ok(wins <= 8, `${heroId} won ${wins}/50 without upgrades`);
    assert.ok(wins <= expected * 0.25, `${heroId}: ${wins}/50 without upgrades vs ${expected}/50 with the expected gear`);
  }
});

test('parseArgs defaults and overrides', () => {
  const all = sim.parseArgs([]);
  assert.deepEqual(
    all.worlds,
    Array.from({ length: 15 }, (_, i) => i + 1),
  );
  assert.equal(all.runs, 20);
  assert.equal(all.check, false);
  assert.equal(all.seedOffset, 0);
  assert.deepEqual(sim.parseArgs(['--world', '3']).worlds, [3]);
  const runs = sim.parseArgs(['--runs', '40', '--check']);
  assert.equal(runs.runs, 40);
  assert.equal(runs.check, true);
  assert.equal(sim.parseArgs(['--seed-offset', '1000']).seedOffset, 1000);
  for (const bad of [['--world', '16'], ['--world', 'x'], ['--runs', '0'], ['--runs'], ['--seed-offset'], ['--seed-offset', 'x'], ['--bogus']]) {
    assert.ok(sim.parseArgs(bad).error, `${bad.join(' ')} is an error`);
  }
});

test('bossRow: one result per hero, deterministic', () => {
  const a = sim.bossRow(2, 4);
  assert.deepEqual(a.map((c) => c.heroId), HERO_IDS);
  for (const c of a) assert.ok(c.wins >= 0 && c.wins <= 4 && (c.wins === 0 || c.time > 0), JSON.stringify(c));
  assert.deepEqual(sim.bossRow(2, 4), a);
});

test('the kid bot wins the eighth boss less often than the casual bot', () => {
  let casual = 0;
  let kid = 0;
  for (const heroId of HERO_IDS) {
    const gear = sim.expectedGear(heroId, 8);
    for (let seed = 1; seed <= 20; seed++) {
      if (sim.simulate(heroId, 8, gear, seed, { profile: PROFILES.casual }).result === 'won') casual++;
      if (sim.simulate(heroId, 8, gear, seed, { profile: PROFILES.kid }).result === 'won') kid++;
    }
  }
  assert.ok(kid < casual, `kid ${kid} < casual ${casual}`);
});

// ---------- the bot against a boss's marked boxes ----------

const never = () => 0.99; // never misplays and never misses a mark
const always = () => 0.9999; // with misplay 1: misses every mark, and its wild beats are standing still

// A boss who has just started `move` against a hero who stands still unless the bot says otherwise; runs until the move
// is over and counts the hurts. `gap` is how far the boss stands from the hero.
function botAgainst(level, move, rng, gap = 250, heroId = 'bronn') {
  const { botInput } = require('../tools/bot.js');
  const combat = require('../js/combat.js');
  const b = combat.createBattle({ heroId, levelIndex: level, seed: 4 });
  const boss = b.enemies[0];
  b.hero.hp = b.hero.maxHp = 1e9;
  b.hero.x = 700;
  boss.x = b.hero.x + gap;
  combat.startMove(b, boss, move);
  let hurts = 0;
  for (let i = 0; i < 60 * 8 && (boss.state !== 'idle' || b.hazards.length); i++) {
    boss.hp = boss.maxHp;
    boss.cd = 99;
    const input = botInput(b, rng, { reaction: 0.35, misplay: rng === always ? 1 : 0.25 });
    combat.stepBattle(b, Object.assign({}, input, { attack: false, special: false }), 1 / 60);
    hurts += b.events.filter((e) => e.type === 'hurt').length;
  }
  return hurts;
}

test('the bot gets out of a marked spot and jumps a marked wave; a mark it misses still hits', () => {
  for (const [level, move, gap] of [
    [1, 'clubSlam', 200],
    [1, 'rockThrow', 400],
    [2, 'diveBurst', 300],
    [3, 'lavaGeysers', 300],
    [4, 'frostFloor', 400],
    [6, 'webShot', 300],
  ]) {
    assert.equal(botAgainst(level, move, never, gap), 0, `${move}: dodged`);
    assert.ok(botAgainst(level, move, always, gap) > 0, `${move}: a missed mark hits`);
  }
});

test('the bot fights every boss deterministically for a seed', () => {
  for (const lv of data.LEVELS) {
    const gear = sim.expectedGear('rix', lv.index);
    const run = () => sim.simulate('rix', lv.index, gear, 9, { profile: PROFILES.kid });
    assert.deepEqual(run(), run(), `level ${lv.index}`);
  }
});
