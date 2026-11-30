'use strict';
// Guards the Global Constraints that balance tuning (Task 5) must never break.
const test = require('node:test');
const assert = require('node:assert/strict');
const data = require('../js/data.js');
const { TUNING } = require('../js/combat.js');

const enemy = (id) => data.ENEMIES.find((e) => e.id === id);

test('every enemy telegraphs its attack for at least 0.4 s', () => {
  for (const e of data.ENEMIES) assert.ok(e.windup >= 0.4, `${e.id} windup ${e.windup} >= 0.4`);
});

test('boss hp is exactly 6x a normal enemy (troll = 6 x goblin)', () => {
  assert.equal(enemy('troll').hp, 6 * enemy('goblin').hp);
});

const SPEC_WORLDS = [
  ['Dark Forest', 'Ancient Troll'],
  ['Sunken Marsh', 'Marsh Snapper'],
  ['Ember Caves', 'Magma Golem'],
  ['Frost Peaks', 'Frost Witch'],
  ['Golden Dunes', 'Dune Lion'],
  ['Crystal Mines', 'Crystal Golem'],
  ['Storm Cliffs', 'Storm Caller'],
  ['Moonlit Graveyard', 'Grave Troll'],
  ['Jungle Ruins', 'Thunder Ape'],
  ['Coral Depths', 'Coral Colossus'],
  ['Cloud Kingdom', 'Sky Queen'],
  ['Clockwork Tower', 'Clockwork Titan'],
  ['Bramble Keep', 'Bramble King'],
  ['Volcano Heart', 'Lava Hound'],
  ['Shadow Citadel', 'Shadow Lord'],
];
const BOSS_IDS = [
  'troll',
  'marshSnapper',
  'magmaGolem',
  'frostWitch',
  'duneLion',
  'crystalGolem',
  'stormCaller',
  'graveTroll',
  'thunderApe',
  'coralColossus',
  'skyQueen',
  'clockworkTitan',
  'brambleKing',
  'lavaHound',
  'shadowLord',
];

test('15 worlds and 15 bosses in spec order, each world names its own boss', () => {
  assert.equal(data.WORLDS.length, 15);
  assert.equal(data.BOSSES.length, 15);
  assert.deepEqual(
    data.WORLDS.map((w) => w.name),
    SPEC_WORLDS.map((w) => w[0])
  );
  assert.deepEqual(
    data.BOSSES.map((b) => b.name),
    SPEC_WORLDS.map((w) => w[1])
  );
  assert.deepEqual(
    data.BOSSES.map((b) => b.id),
    BOSS_IDS
  );
  assert.equal(new Set(data.WORLDS.map((w) => w.name)).size, 15);
  assert.equal(new Set(data.WORLDS.map((w) => w.boss)).size, 15);
  data.WORLDS.forEach((w, i) => {
    assert.equal(w.id, i + 1);
    assert.equal(w.boss, data.BOSSES[i].id);
    for (const slot of ['melee', 'fast', 'ranged']) assert.ok(enemy(w.roster[slot]), `${w.name} ${slot}`);
    assert.ok(w.roster.extra === null || enemy(w.roster.extra), `${w.name} extra`);
  });
});

// The spec's world table (melee / fast / ranged, extra), literally.
const SPEC_ROSTERS = [
  ['goblin', 'wolf', 'mushroom', null],
  ['goblin', 'bat', 'mushroom', null],
  ['skeleton', 'bat', 'imp', null],
  ['goblin', 'wolf', 'imp', null],
  ['skeleton', 'wolf', 'mushroom', null],
  ['skeleton', 'bat', 'mushroom', 'imp'],
  ['goblin', 'wolf', 'imp', 'bat'],
  ['skeleton', 'bat', 'imp', 'goblin'],
  ['goblin', 'wolf', 'mushroom', 'skeleton'],
  ['skeleton', 'bat', 'mushroom', 'wolf'],
  ['goblin', 'bat', 'imp', 'wolf'],
  ['skeleton', 'wolf', 'imp', 'mushroom'],
  ['goblin', 'wolf', 'mushroom', 'imp'],
  ['skeleton', 'bat', 'imp', 'wolf'],
  ['skeleton', 'wolf', 'imp', 'bat'],
];

test("every world's roster matches the spec table and each slot's archetype has that role", () => {
  assert.equal(data.WORLDS.length, SPEC_ROSTERS.length);
  data.WORLDS.forEach((w, i) => {
    const [melee, fast, ranged, extra] = SPEC_ROSTERS[i];
    assert.deepEqual(w.roster, { melee, fast, ranged, extra }, `world ${w.id} roster`);
    for (const slot of ['melee', 'fast', 'ranged']) assert.equal(enemy(w.roster[slot]).role, slot, `world ${w.id} ${slot}`);
  });
});

test('every ENEMIES row has a role and a non-empty list of attacks', () => {
  for (const e of data.ENEMIES) {
    assert.ok(['melee', 'fast', 'ranged', 'boss'].includes(e.role), `${e.id} role`);
    assert.ok(Array.isArray(e.attacks) && e.attacks.length > 0, `${e.id} attacks`);
  }
});

test('the new archetypes: skeleton is sturdier, slower and longer-reached than a goblin; imp blinks; bat flies', () => {
  const [gob, skel, imp, bat] = ['goblin', 'skeleton', 'imp', 'bat'].map(enemy);
  assert.ok(skel.hp > gob.hp && skel.speed < gob.speed);
  assert.ok(TUNING.ENEMY_REACH.skeleton > TUNING.ENEMY_REACH.goblin);
  assert.deepEqual([skel.role, skel.attacks], ['melee', ['melee']]);
  assert.deepEqual([imp.role, imp.attacks, imp.ranged, imp.blink], ['ranged', ['ember'], true, true]);
  assert.deepEqual([bat.role, bat.attacks, bat.flying], ['fast', ['melee'], true]);
  assert.ok(bat.speed > gob.speed);
});

test('roster slots hold enemies of the matching role; extra only in worlds 6-15', () => {
  for (const w of data.WORLDS) {
    for (const slot of ['melee', 'fast', 'ranged']) assert.equal(enemy(w.roster[slot]).role, slot);
    assert.equal(w.roster.extra !== null, w.id >= 6, `world ${w.id} extra`);
    if (w.roster.extra) assert.notEqual(enemy(w.roster.extra).role, 'boss');
  }
});

test('75 levels: index, world and stage are consistent; stages 1-4 have 3 waves, stage 5 is the boss', () => {
  assert.equal(data.LEVELS.length, 75);
  const nonBoss = new Set(data.ENEMIES.filter((e) => e.role !== 'boss').map((e) => e.id));
  data.LEVELS.forEach((lv, pos) => {
    assert.equal(lv.index, pos + 1);
    assert.equal(lv.world, Math.ceil(lv.index / 5));
    assert.equal(lv.stage, ((lv.index - 1) % 5) + 1);
    if (lv.stage < 5) {
      assert.equal(lv.waves.length, 3, `level ${lv.index} waves`);
      assert.equal(lv.boss, undefined, `level ${lv.index} has no boss`);
    } else {
      assert.deepEqual(lv.waves, []);
      assert.equal(lv.boss, data.WORLDS[lv.world - 1].boss);
    }
    for (const wave of lv.waves) {
      assert.ok(wave.length > 0);
      for (const grp of wave) {
        assert.ok(nonBoss.has(grp.enemy), `level ${lv.index}: ${grp.enemy}`);
        assert.ok(Number.isInteger(grp.count) && grp.count >= 1);
      }
    }
  });
});

test('every boss row points at a boss archetype in ENEMIES', () => {
  for (const b of data.BOSSES) {
    assert.equal(enemy(b.archetype).role, 'boss', b.id);
  }
});

test('enemy rows carry a role and the attacks their art and AI must telegraph', () => {
  const rows = Object.fromEntries(data.ENEMIES.map((e) => [e.id, [e.role, e.attacks]]));
  assert.deepEqual(rows, {
    goblin: ['melee', ['melee']],
    wolf: ['fast', ['melee']],
    mushroom: ['ranged', ['spore']],
    skeleton: ['melee', ['melee']],
    imp: ['ranged', ['ember']],
    bat: ['fast', ['melee']],
    troll: ['boss', ['melee', 'slam', 'charge']],
    golem: ['boss', ['melee', 'slam', 'shockwave']],
    sorcerer: ['boss', ['volley', 'meteor']],
    beast: ['boss', ['melee', 'pounce', 'charge']],
  });
});

test('ECONOMY holds the log-linear constants', () => {
  assert.deepEqual(data.ECONOMY, {
    CHEST_PRICE: 120,
    MAX_LEVEL: 60,
    HERO_LEVEL_GROWTH: 1.08,
    WEAPON_LEVEL_GROWTH: 1.1,
    HERO_COST_BASE: 83,
    WEAPON_COST_BASE: 71,
    COST_GROWTH: 1.12,
    LEVELS_PER_WORLD: 3,
    WORLD_LEVEL_OFFSET: 0.4,
    COIN_BASE: 40,
    ENEMY_LEVEL_GROWTH: 1.25,
    BOSS_COIN_MULT: 3,
    BOSS_MIN_RARITY: 2,
    BOSS_RARITY_STEP: 3,
    BOSS_RARITY_CAP: 6,
    PITY_THRESHOLD: 10,
    PITY_MIN_RARITY: 4,
    MERCY_STEP: 0.1,
    MERCY_FLOOR: 0.7,
  });
});

test('the boss never attacks back to back: cooldown >= 0.8 s, windup >= 0.4 s', () => {
  for (const b of data.BOSSES) {
    assert.ok(TUNING.ENEMY_COOLDOWN[b.archetype] >= 0.8, `${b.archetype} cooldown ${TUNING.ENEMY_COOLDOWN[b.archetype]}`);
    assert.ok(enemy(b.archetype).windup >= 0.4);
  }
});

test('hero class identity: two heroes per class; hp light < medium < heavy, speed light > medium > heavy, armor light <= medium <= heavy', () => {
  const of = (cls) => data.HEROES.filter((h) => h.cls === cls);
  const [light, medium, heavy] = ['light', 'medium', 'heavy'].map(of);
  for (const group of [light, medium, heavy]) assert.equal(group.length, 2);
  const max = (g, k) => Math.max(...g.map((h) => h[k]));
  const min = (g, k) => Math.min(...g.map((h) => h[k]));
  assert.ok(max(light, 'hp') < min(medium, 'hp') && max(medium, 'hp') < min(heavy, 'hp'), 'hp');
  assert.ok(min(light, 'speed') > max(medium, 'speed') && min(medium, 'speed') > max(heavy, 'speed'), 'speed');
  assert.ok(max(light, 'armor') <= min(medium, 'armor') && max(medium, 'armor') <= min(heavy, 'armor'), 'armor');
});

test('every hero special has a name in specials.NAMES, and every name belongs to a hero', () => {
  const { NAMES } = require('../js/specials.js');
  for (const h of data.HEROES) assert.equal(typeof NAMES[h.special], 'string', `${h.id}: ${h.special}`);
  assert.deepEqual(Object.keys(NAMES).sort(), data.HEROES.map((h) => h.special).sort());
});

test('every weapon type has an attack cooldown and the new types are melee', () => {
  const w = (t) => data.WEAPONS.find((x) => x.type === t);
  // tuned in the balance tasks (the sim runs at 30 fps, so each value counts in whole frames)
  assert.deepEqual([w('sword').cooldown, w('bow').cooldown, w('staff').cooldown], [0.25, 0.26, 0.28]);
  assert.deepEqual([w('dagger').cooldown, w('spear').cooldown, w('axe').cooldown], [0.21, 0.29, 0.33]);
  assert.deepEqual([w('dagger').reach, w('spear').reach, w('axe').reach], [50, 105, 65]);
  for (const t of ['dagger', 'spear', 'axe']) assert.equal(w(t).ranged, false);
  assert.equal(w('dagger').name, 'Daggers');
});

// Each boss row's twists (speed x, cooldown x, summons) as tuned by the balance tasks. The first draft of the spec
// table named a different set (summons of 2, speed 1.2-1.25 beasts and trolls, cooldown 0.85-0.9); the balance sim
// could not keep every hero's win rate in band with those, so the spec's world table now lists the set below, which
// is what the sim approved (hpMult is a pure tuning knob and is only checked against its 0.8-1.25 limit). A boss that
// nobody tuned would fail the sim, not this test.
// Keep it equal to the boss column of the world table in docs/superpowers/specs/2026-11-29-fifteen-worlds-design.md.
const TUNED_TWISTS = {
  troll: [1.4, 1, null],
  marshSnapper: [1, 1, null],
  magmaGolem: [1, 1, null],
  frostWitch: [1, 1, null],
  duneLion: [1.075, 1, null],
  crystalGolem: [1, 1, { enemy: 'bat', count: 1 }],
  stormCaller: [1, 1, null],
  graveTroll: [0.9, 1.3, { enemy: 'skeleton', count: 1 }],
  thunderApe: [1.2, 1, null],
  coralColossus: [1, 1, { enemy: 'wolf', count: 1 }],
  skyQueen: [1, 1, { enemy: 'bat', count: 3 }],
  clockworkTitan: [1, 0.85, null],
  brambleKing: [0.9, 1, { enemy: 'goblin', count: 1 }],
  lavaHound: [1, 1, null],
  shadowLord: [1, 1.4, { enemy: 'imp', count: 1 }],
};

test('boss rows: twists equal the tuned table, cooldown x mult >= 0.8, hpMult 0.8-1.25, summon is a normal enemy', () => {
  assert.deepEqual(data.BOSSES.map((b) => b.id), Object.keys(TUNED_TWISTS));
  const normal = new Set(data.ENEMIES.filter((e) => e.role !== 'boss').map((e) => e.id));
  for (const b of data.BOSSES) {
    assert.deepEqual([b.speedMult, b.cooldownMult, b.summon], TUNED_TWISTS[b.id], `${b.id} twists`);
    assert.ok(b.hpMult >= 0.8 && b.hpMult <= 1.25, `${b.id} hpMult ${b.hpMult}`);
    assert.ok(TUNING.ENEMY_COOLDOWN[b.archetype] * b.cooldownMult >= 0.8, `${b.id} cooldown`);
    if (b.summon !== null) {
      assert.ok(normal.has(b.summon.enemy), `${b.id} summons a normal enemy`);
      assert.ok(Number.isInteger(b.summon.count) && b.summon.count >= 1 && b.summon.count <= 3, `${b.id} count`);
    }
  }
});

test('the golem is the archetype of worlds 3, 6, 10 and 12', () => {
  const golems = data.BOSSES.map((b, i) => [b.archetype, i + 1]).filter(([a]) => a === 'golem').map(([, w]) => w);
  assert.deepEqual(golems, [3, 6, 10, 12]);
  assert.equal(enemy('golem').hp, 6 * enemy('goblin').hp);
});

// The spec's boss table, literally: archetype per world.
const SPEC_ARCHETYPES = [
  'troll', 'beast', 'golem', 'sorcerer', 'beast', 'golem', 'sorcerer', 'troll',
  'beast', 'golem', 'sorcerer', 'golem', 'troll', 'beast', 'sorcerer',
];

test('BOSSES archetypes equal the spec table; every boss archetype has 6x goblin hp and a real cooldown', () => {
  assert.deepEqual(data.BOSSES.map((b) => b.archetype), SPEC_ARCHETYPES);
  const bosses = data.ENEMIES.filter((e) => e.role === 'boss');
  assert.deepEqual(bosses.map((e) => e.id).sort(), ['beast', 'golem', 'sorcerer', 'troll']);
  for (const e of bosses) {
    assert.equal(e.hp, 6 * enemy('goblin').hp, `${e.id} hp`);
    assert.ok(TUNING.ENEMY_COOLDOWN[e.id] >= 0.8, `${e.id} cooldown`);
  }
  // the new archetypes need a real cooldown, not the troll's 0.8 floor: their x0.9 / x0.85 twists must stay >= 0.8
  for (const id of ['sorcerer', 'beast']) assert.ok(TUNING.ENEMY_COOLDOWN[id] >= 0.95, `${id} cooldown`);
  assert.equal(enemy('sorcerer').ranged, true);
  assert.ok(enemy('beast').speed >= enemy('troll').speed, 'the beast is at least as fast as the troll');
});
