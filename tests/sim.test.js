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

// The gradient proof. It used to demand >= 80% losses without upgrades at level 5, the world 1 boss. With first-try wins
// of 60-90% there and an expected gear of only 2 hero levels, the curve at level 5 is flat (a hero with no upgrades still
// wins 25-33 of 50 against 38-47 with the expected gear), so the proof moved to level 10, the world 2 boss, where the
// expected player is 4 levels ahead: with no upgrades the hero must win clearly less than with the expected gear
// (at most 0.25 x its wins and at most 8 of 50; it wins 0-1 against 34-41 today). It still fails if upgrades stop mattering.
test('a hero with no upgrades loses level 10 clearly more often than one with the expected gear', () => {
  for (const heroId of HERO_IDS) {
    const none = { heroLevel: 0, weapon: { type: ownWeapon(heroId), rarity: 0, level: 0, stones: [] } };
    const wins = winsOf(heroId, 10, none, 50);
    const expected = winsOf(heroId, 10, sim.expectedGear(heroId, 10), 50);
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
  assert.equal(all.runsFor(1), 300);
  assert.equal(all.runsFor(2), 30);
  assert.equal(all.check, false);
  assert.equal(all.seedOffset, 0);
  assert.equal(all.tolerance, null, 'no explicit tolerance');
  const one = sim.parseArgs(['--world', '3']);
  assert.deepEqual(one.worlds, [3]);
  assert.equal(one.runsFor(3), 200);
  const runs = sim.parseArgs(['--runs', '40', '--check']);
  assert.equal(runs.runsFor(1), 40);
  assert.equal(runs.runsFor(9), 40);
  assert.equal(runs.check, true);
  assert.equal(sim.parseArgs(['--seed-offset', '1000']).seedOffset, 1000);
  assert.equal(sim.parseArgs(['--tolerance', '3']).tolerance, 3);
  for (const bad of [['--world', '16'], ['--world', 'x'], ['--runs', '0'], ['--runs'], ['--seed-offset'], ['--seed-offset', 'x'], ['--tolerance'], ['--tolerance', 'x'], ['--tolerance', '11'], ['--bogus']]) {
    assert.ok(sim.parseArgs(bad).error, `${bad.join(' ')} is an error`);
  }
});

test('bands widen by the tolerance on both edges and stay exact at 0', () => {
  const exact = sim.bands();
  assert.deepEqual(exact.win, [0.6, 0.9]);
  assert.deepEqual(exact.boss, [60, 90]);
  const wide = sim.bands(3);
  assert.ok(Math.abs(wide.win[0] - 0.57) < 1e-12 && Math.abs(wide.win[1] - 0.93) < 1e-12);
  assert.deepEqual(wide.boss, [57, 93]);
  const split = sim.bands(24, 5);
  assert.ok(Math.abs(split.win[0] - 0.36) < 1e-12 && Math.abs(split.win[1] - 1.14) < 1e-12);
  assert.deepEqual(split.boss, [55, 95]);
});

test('toleranceFor: derived from the runs per cell below 100 runs, none above, an explicit value always wins', () => {
  const quick = sim.toleranceFor(30);
  assert.deepEqual(quick, { win: 24, boss: 5, kind: 'derived' }, '3 binomial standard errors at n = 30');
  const fifty = sim.toleranceFor(50);
  assert.ok(fifty.win > 0 && fifty.win < quick.win && fifty.boss < quick.boss, 'shrinks as n grows');
  for (const n of [100, 150, 300]) assert.deepEqual(sim.toleranceFor(n), { win: 0, boss: 0, kind: 'none' }, `n = ${n}`);
  assert.deepEqual(sim.toleranceFor(30, 0), { win: 0, boss: 0, kind: 'none' }, 'explicit 0 keeps few runs strict');
  assert.deepEqual(sim.toleranceFor(30, 3), { win: 3, boss: 3, kind: 'explicit' }, 'explicit wins over derived');
  assert.deepEqual(sim.toleranceFor(300, 3), { win: 3, boss: 3, kind: 'explicit' });
});

test('the verdict line always names the tolerance; a bare CHECK OK only at tolerance 0', () => {
  const none = sim.toleranceFor(300);
  assert.equal(sim.verdict(true, [none, none]), 'CHECK OK');
  assert.equal(sim.verdict(false, [none]), 'CHECK FAILED');
  const quick = sim.verdict(true, [none, sim.toleranceFor(30)]); // world 1 at 300 runs is exact, the others derived
  assert.ok(quick.startsWith('CHECK OK (quick tier: win band widened by 24 points, boss time by 5 s'), quick);
  assert.ok(quick.includes('npm run sim:balance'));
  assert.ok(sim.verdict(false, [sim.toleranceFor(30)]).startsWith('CHECK FAILED (quick tier: win band widened by 24 points'));
  const held = sim.verdict(true, [sim.toleranceFor(300, 3)]);
  assert.ok(held.startsWith('CHECK OK (tolerance 3: win band widened by 3 points, boss time by 3 s'), held);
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

test('the bot jumps a golem shockwave like a spore, never dashes from its windup, and copes with summoned minions', () => {
  const { botInput } = require('../tools/bot.js');
  const combat = require('../js/combat.js');
  const never = () => 0.99; // never misplays
  const mk = () => {
    const b = combat.createBattle({ heroId: 'bronn', levelIndex: 15, seed: 4 });
    b.hero.hp = b.hero.maxHp = 1e9;
    return b;
  };
  // windup of the shockwave: no dash (it is jumped, not outrun)
  const w = mk();
  const golem = w.enemies[0];
  golem.x = w.hero.x + 500;
  golem.state = 'windup';
  golem.attack = 'shockwave';
  golem.timer = 0.4;
  for (let i = 0; i < 30; i++) {
    assert.equal(botInput(w, never).dash, false, 'no dash during the shockwave windup');
    combat.stepBattle(w, { dummy: 0 }, 1 / 60);
    golem.timer = 0.4;
    golem.state = 'windup';
  }
  // a wave on its way: the bot asks for a jump shortly before it arrives (we press nothing else: the hero stands
  // still, so the timing is the rule's own), and that jump clears it
  const b = mk();
  b.enemies[0].dummy = true;
  b.enemies[0].x = b.hero.x + 700;
  b.projectiles.push({ id: 90, owner: 'enemy', kind: 'shockwave', x: b.hero.x - 250, y: 22, vx: 380, mult: 1, radius: 0, range: 900, traveled: 0, damage: 5 });
  let jumped = false;
  let hurt = 0;
  for (let i = 0; i < 120; i++) {
    const jump = !jumped && botInput(b, never).jump;
    jumped = jumped || jump;
    combat.stepBattle(b, { jump }, 1 / 60);
    hurt += b.events.filter((e) => e.type === 'hurt').length;
  }
  assert.ok(jumped, 'the bot jumped');
  assert.equal(hurt, 0, 'and the wave missed');
  // summoned minions are ordinary enemies: a whole boss fight with summons runs without throwing
  const s = combat.createBattle({ heroId: 'bronn', levelIndex: 40, seed: 2 });
  s.enemies[0].hp = s.enemies[0].maxHp * 0.4;
  const rng = combat.mulberry32(5);
  for (let i = 0; i < 1500 && s.status === 'running'; i++) combat.stepBattle(s, botInput(s, rng), 1 / 30);
  assert.ok(s.enemies.some((e) => e.minion));
});

test('the bot dashes away from a meteor or pounce it notices (never from a volley), and a missed one is not dodged', () => {
  const { botInput, REACTION_DELAY } = require('../tools/bot.js');
  const combat = require('../js/combat.js');
  const never = () => 0.99; // never misplays
  const always = () => 0; // misplays every beat and misses every telegraph
  const mk = (level, attack, rng) => {
    const b = combat.createBattle({ heroId: 'bronn', levelIndex: level, seed: 4 });
    b.hero.hp = b.hero.maxHp = 1e9;
    const boss = b.enemies[0];
    boss.x = b.hero.x + (attack === 'pounce' ? 400 : 350);
    boss.cd = 99;
    boss.state = 'windup';
    boss.attack = attack;
    boss.windupTotal = boss.timer = REACTION_DELAY + 0.1;
    if (attack !== 'volley') boss.targetX = b.hero.x;
    return [b, boss, rng];
  };
  const dashSeen = (b, boss, rng) => {
    let dash = false;
    let hurts = 0;
    for (let i = 0; i < 24 && !dash; i++) {
      const input = botInput(b, rng);
      dash = dash || input.dash;
      combat.stepBattle(b, input, 1 / 60);
      hurts += b.events.filter((e) => e.type === 'hurt').length;
    }
    return { dash, hurts };
  };
  for (const [level, attack] of [[20, 'meteor'], [10, 'pounce']]) {
    const [b, boss] = mk(level, attack);
    assert.equal(boss.type, level === 20 ? 'sorcerer' : 'beast');
    const r = dashSeen(b, boss, never);
    assert.ok(r.dash, `${attack}: the bot dashes within 0.4 s`);
    assert.equal(r.hurts, 0, `${attack}: and is not hit`);
    const [m, mb] = mk(level, attack);
    assert.equal(dashSeen(m, mb, always).dash, false, `${attack}: a missed telegraph is not dodged`);
  }
  // a volley is jumped, not dashed
  const [v, vb] = mk(20, 'volley');
  assert.equal(dashSeen(v, vb, never).dash, false);
});

// ---------- the bot against the sorcerer's volley ----------

// A phase 1 fight against the Frost Witch (level 20) that can neither kill nor be killed: runs until the sorcerer has
// started `volleys` volleys and the last one's bolts have flown (2 s later), and counts the times the hero was hurt (in
// phase 1 only bolts hurt). `profile` is the bot's (reaction, misplay), `rng` its random source.
function volleyFight(heroId, rng, profile, volleys = 10) {
  const { botInput } = require('../tools/bot.js');
  const combat = require('../js/combat.js');
  const b = combat.createBattle({ heroId, levelIndex: 20, seed: 6 });
  const boss = b.enemies[0];
  b.hero.hp = b.hero.maxHp = 1e9;
  boss.hp = boss.maxHp = 1e9;
  let started = 0;
  let wasWinding = false;
  let hurts = 0;
  let over = null;
  for (let i = 0; i < 30 * 600; i++) {
    combat.stepBattle(b, botInput(b, rng, profile), 1 / 30);
    const winding = boss.state === 'windup' && boss.attack === 'volley';
    if (winding && !wasWinding) started += 1;
    wasWinding = winding;
    hurts += b.events.filter((e) => e.type === 'hurt').length;
    if (started === volleys && over === null) over = b.time + 2;
    if (over !== null && b.time >= over) break;
  }
  assert.ok(over !== null, 'the sorcerer threw its volleys');
  return { started, hurts, time: b.time, heroX: b.hero.x, rng: b.rng };
}

test('the bot jumps a sorcerer volley in time, whether it fights close up or from afar; misplays and a missed windup are hit', () => {
  const { PROFILES } = require('../tools/bot.js');
  const combat = require('../js/combat.js');
  const never = () => 0.99; // never misplays and never misses a telegraph
  const hopeless = { reaction: PROFILES.casual.reaction, misplay: 1 }; // misses every telegraph and plays wild every beat
  // bronn chases the sorcerer to point blank (the bolts are born next to him), lirel shoots from afar
  for (const heroId of ['bronn', 'lirel']) {
    const good = volleyFight(heroId, never, PROFILES.casual);
    const bad = volleyFight(heroId, combat.mulberry32(5), hopeless);
    assert.equal(good.started, 10);
    assert.ok(good.hurts <= 3, `${heroId}: ${good.hurts} bolts hit in 10 volleys when the bot reacts`);
    assert.ok(bad.hurts >= 6 && bad.hurts >= 3 * good.hurts + 3, `${heroId}: ${bad.hurts} hits without the dodge vs ${good.hurts} with it`);
    // the kid profile (slower, 25 % misplays) is still hit sometimes, but dodges far more than it fails
    const kid = volleyFight(heroId, combat.mulberry32(11), PROFILES.kid);
    assert.ok(kid.hurts >= 1 && kid.hurts < bad.hurts, `${heroId}: kid ${kid.hurts} vs hopeless ${bad.hurts}`);
  }
});

test('the bot against the sorcerer is deterministic for a seed: same profile and rng, same fight', () => {
  const { PROFILES } = require('../tools/bot.js');
  const combat = require('../js/combat.js');
  const run = () => volleyFight('bronn', combat.mulberry32(21), PROFILES.casual);
  assert.deepEqual(run(), run());
});
