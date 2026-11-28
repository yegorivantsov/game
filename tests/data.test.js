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

test('levels 1-4 have exactly 3 waves; level 5 is the troll boss with no waves', () => {
  assert.equal(data.LEVELS.length, 5);
  for (const lv of data.LEVELS.slice(0, 4)) {
    assert.equal(lv.waves.length, 3, `level ${lv.index} waves`);
    assert.equal(lv.boss, undefined, `level ${lv.index} has no boss`);
  }
  assert.equal(data.LEVELS[4].index, 5);
  assert.equal(data.LEVELS[4].boss, 'troll');
  assert.deepEqual(data.LEVELS[4].waves, []);
});

test('the boss never attacks back to back: cooldown >= 0.8 s, windup >= 0.4 s', () => {
  for (const lv of data.LEVELS.filter((l) => l.boss)) {
    assert.ok(TUNING.ENEMY_COOLDOWN[lv.boss] >= 0.8, `${lv.boss} cooldown ${TUNING.ENEMY_COOLDOWN[lv.boss]}`);
    assert.ok(enemy(lv.boss).windup >= 0.4);
  }
});

test('hero class identity: hp light < medium < heavy, speed light > medium > heavy, armor light <= medium <= heavy', () => {
  const byCls = Object.fromEntries(data.HEROES.map((h) => [h.cls, h]));
  const { light, medium, heavy } = byCls;
  assert.ok(light.hp < medium.hp && medium.hp < heavy.hp, `hp ${light.hp} < ${medium.hp} < ${heavy.hp}`);
  assert.ok(light.speed > medium.speed && medium.speed > heavy.speed, 'speed');
  assert.ok(light.armor <= medium.armor && medium.armor <= heavy.armor, 'armor');
});
