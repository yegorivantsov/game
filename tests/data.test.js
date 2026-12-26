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
  ['Sunken Marsh', 'Swamp Crocodile'],
  ['Ember Caves', 'Magma Golem'],
  ['Frost Peaks', 'Frost Witch'],
  ['Golden Dunes', 'Sand Scorpion'],
  ['Crystal Mines', 'Crystal Spider'],
  ['Storm Cliffs', 'Storm Eagle'],
  ['Moonlit Graveyard', 'Bone Reaper'],
  ['Jungle Ruins', 'Temple Ape'],
  ['Coral Depths', 'Deep Kraken'],
  ['Cloud Kingdom', 'Sky Dragon'],
  ['Clockwork Tower', 'Clockwork Titan'],
  ['Bramble Keep', 'Bramble Queen'],
  ['Volcano Heart', 'Three-headed Hound'],
  ['Shadow Citadel', 'Shadow Lord'],
];
const BOSS_IDS = [
  'troll',
  'swampCrocodile',
  'magmaGolem',
  'frostWitch',
  'sandScorpion',
  'crystalSpider',
  'stormEagle',
  'boneReaper',
  'templeApe',
  'deepKraken',
  'skyDragon',
  'clockworkTitan',
  'brambleQueen',
  'threeHeadedHound',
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

test('15 levels, one per world: a map with its objective, ending in that world boss', () => {
  const platform = require('../js/platform.js');
  assert.equal(data.LEVELS.length, 15);
  data.LEVELS.forEach((lv, pos) => {
    assert.equal(lv.index, pos + 1);
    assert.equal(lv.world, lv.index);
    assert.equal(lv.boss, data.WORLDS[pos].boss);
    assert.equal(platform.parse(lv.map).objective, lv.objective, `level ${lv.index}`);
    assert.equal(lv.waves, undefined, 'the wave data is gone');
  });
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
    ...Object.fromEntries(data.BOSSES.map((b) => [b.id, ['boss', b.moves.map((m) => m.id)]])),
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
    assert.ok(TUNING.ENEMY_COOLDOWN[b.id] >= 0.8, `${b.id} cooldown ${TUNING.ENEMY_COOLDOWN[b.id]}`);
    for (const m of b.moves) assert.ok(m.windup >= 0.4, `${b.id}/${m.id} windup ${m.windup}`);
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
