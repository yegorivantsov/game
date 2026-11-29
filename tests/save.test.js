'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const save = require('../js/save.js');
const { HEROES, WEAPONS } = require('../js/data.js');

function memoryStorage(initial) {
  const map = new Map(initial ? Object.entries(initial) : []);
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
  };
}

test('default unlocks every hero and owns one Normal weapon per type', () => {
  const d = save.defaultSave();
  assert.equal(d.version, 2);
  assert.equal(d.coins, 0);
  assert.deepEqual(
    d.unlocked,
    HEROES.map((h) => h.id),
  );
  assert.deepEqual(Object.keys(d.heroes), HEROES.map((h) => h.id));
  for (const h of HEROES) assert.deepEqual(d.heroes[h.id], { level: 0 });
  assert.equal(d.weapons.length, WEAPONS.length);
  assert.deepEqual(
    d.weapons.map((w) => w.uid),
    WEAPONS.map((_, i) => `w${i + 1}`),
  );
  assert.deepEqual(
    d.weapons.map((w) => w.type),
    WEAPONS.map((w) => w.type),
  );
  for (const w of d.weapons) {
    assert.equal(w.rarity, 0);
    assert.equal(w.level, 0);
    assert.deepEqual(w.stones, []);
  }
  assert.equal(d.nextUid, WEAPONS.length + 1);
  assert.deepEqual(d.progress, { highestLevel: 1, deaths: {}, complete: false });
  assert.equal(d.progress.complete, false);
  assert.equal(d.selectedHero, 'lirel');
  const equipped = d.weapons.find((w) => w.uid === d.equippedWeapon);
  assert.equal(equipped.type, 'bow', "Lirel's own weapon is equipped");
  assert.equal(equipped.type, HEROES[0].ownWeapon);
  assert.ok(d.unlocked.includes(d.selectedHero));
  assert.equal(save.KEY, 'shardHeroes.save');
  assert.equal(save.VERSION, 2);
});

test('defaultSave returns independent copies', () => {
  const a = save.defaultSave();
  a.weapons.push({ uid: 'x' });
  a.unlocked.length = 0;
  assert.equal(save.defaultSave().weapons.length, WEAPONS.length);
  assert.equal(save.defaultSave().unlocked.length, HEROES.length);
});

test('write then load round-trips', () => {
  const storage = memoryStorage();
  const store = save.createStore(storage);
  const s = save.defaultSave();
  s.coins = 250;
  s.muted = true;
  s.progress.deaths[2] = 3;
  assert.equal(store.write(s), true);
  assert.deepEqual(save.createStore(storage).load(), s);
});

test('corrupt JSON -> default', () => {
  const store = save.createStore(memoryStorage({ [save.KEY]: '{not json' }));
  assert.deepEqual(store.load(), save.defaultSave());
});

test('non-object JSON -> default', () => {
  for (const raw of ['null', '42', '"x"', '[]']) {
    const store = save.createStore(memoryStorage({ [save.KEY]: raw }));
    assert.deepEqual(store.load(), save.defaultSave(), raw);
  }
});

test('wrong version -> default', () => {
  const raw = JSON.stringify({ version: 99, coins: 999 });
  const store = save.createStore(memoryStorage({ [save.KEY]: raw }));
  assert.deepEqual(store.load(), save.defaultSave());
});

test('future, zero, string and missing versions load the default', () => {
  for (const version of [3, 99, 0, '1', undefined]) {
    const raw = JSON.stringify({ version, coins: 999, selectedHero: 'bronn' });
    const store = save.createStore(memoryStorage({ [save.KEY]: raw }));
    assert.deepEqual(store.load(), save.defaultSave(), String(version));
  }
});

test('a v1 save loads as v2 and keeps everything', () => {
  const v1 = {
    version: 1,
    coins: 345,
    heroes: { lirel: { level: 4 }, merlon: { level: 0 }, bronn: { level: 2 } },
    unlocked: ['lirel', 'merlon', 'bronn'],
    selectedHero: 'bronn',
    weapons: [
      { uid: 'w1', type: 'sword', rarity: 0, level: 0, stones: [] },
      { uid: 'w2', type: 'bow', rarity: 0, level: 0, stones: [] },
      { uid: 'w3', type: 'staff', rarity: 0, level: 0, stones: [] },
      { uid: 'w7', type: 'bow', rarity: 4, level: 5, stones: ['s8'] },
    ],
    stones: [{ uid: 's8', stat: 'damage', rarity: 3 }],
    skins: [{ uid: 'k9', rarity: 2 }],
    equippedSkin: 'k9',
    equippedWeapon: 'w7',
    progress: { highestLevel: 5, deaths: { 5: 2 } },
    pity: 4,
    muted: true,
    nextUid: 10,
  };
  const raw = JSON.stringify(v1);
  const loaded = save.createStore(memoryStorage({ [save.KEY]: raw })).load();
  assert.equal(loaded.version, 2);
  for (const k of Object.keys(v1)) {
    if (k !== 'version') assert.deepEqual(loaded[k], v1[k], k);
  }
  assert.equal(loaded.progress.deaths[5], 2);
});

test('migrate: v1 -> v2 copy, v2 as is, anything else null', () => {
  const v1 = { version: 1, coins: 5 };
  const m = save.migrate(v1);
  assert.deepEqual(m, { version: 2, coins: 5 });
  assert.equal(v1.version, 1, 'the input is not mutated');
  const v2 = save.defaultSave();
  assert.deepEqual(save.migrate(v2), v2);
  for (const bad of [{ version: 3 }, { version: 0 }, { version: '1' }, {}, null, 42, 'x', [], undefined]) {
    assert.equal(save.migrate(bad), null, JSON.stringify(bad));
  }
});

test('missing fields are filled from default', () => {
  const raw = JSON.stringify({ version: 2, coins: 5 });
  const loaded = save.createStore(memoryStorage({ [save.KEY]: raw })).load();
  const expected = save.defaultSave();
  expected.coins = 5;
  assert.deepEqual(loaded, expected);
});

test('fields with the wrong type fall back to default', () => {
  const raw = JSON.stringify({ version: 2, coins: 'lots', weapons: 'nope', progress: null });
  const loaded = save.createStore(memoryStorage({ [save.KEY]: raw })).load();
  assert.deepEqual(loaded, save.defaultSave());
});

test('storage that throws on setItem -> write returns false, load still works', () => {
  const storage = {
    getItem: () => null,
    setItem: () => {
      throw new Error('quota');
    },
  };
  const store = save.createStore(storage);
  assert.equal(store.write(save.defaultSave()), false);
  assert.deepEqual(store.load(), save.defaultSave());
});

test('storage that throws on getItem -> load returns default', () => {
  const storage = {
    getItem: () => {
      throw new Error('denied');
    },
    setItem: () => {},
  };
  assert.deepEqual(save.createStore(storage).load(), save.defaultSave());
});

test('null storage -> in-memory only, write returns false', () => {
  const store = save.createStore(null);
  assert.deepEqual(store.load(), save.defaultSave());
  const s = save.defaultSave();
  s.coins = 7;
  assert.equal(store.write(s), false);
  assert.deepEqual(store.load(), save.defaultSave());
});
