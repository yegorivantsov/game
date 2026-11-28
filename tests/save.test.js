'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const save = require('../js/save.js');

function memoryStorage(initial) {
  const map = new Map(initial ? Object.entries(initial) : []);
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
  };
}

test('default has 3 unlocked heroes and 3 Normal weapons', () => {
  const d = save.defaultSave();
  assert.equal(d.version, 1);
  assert.equal(d.coins, 0);
  assert.deepEqual(d.unlocked, ['lirel', 'merlon', 'bronn']);
  assert.equal(d.weapons.length, 3);
  assert.deepEqual(
    d.weapons.map((w) => w.uid),
    ['w1', 'w2', 'w3'],
  );
  assert.deepEqual(d.weapons.map((w) => w.type).sort(), ['bow', 'staff', 'sword']);
  for (const w of d.weapons) {
    assert.equal(w.rarity, 0);
    assert.equal(w.level, 0);
    assert.deepEqual(w.stones, []);
  }
  assert.equal(d.progress.highestLevel, 1);
  assert.ok(d.weapons.some((w) => w.uid === d.equippedWeapon));
  assert.ok(d.unlocked.includes(d.selectedHero));
  assert.equal(save.KEY, 'shardHeroes.save');
  assert.equal(save.VERSION, 1);
});

test('defaultSave returns independent copies', () => {
  const a = save.defaultSave();
  a.weapons.push({ uid: 'x' });
  a.unlocked.length = 0;
  assert.equal(save.defaultSave().weapons.length, 3);
  assert.equal(save.defaultSave().unlocked.length, 3);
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
  const raw = JSON.stringify({ version: 2, coins: 999 });
  const store = save.createStore(memoryStorage({ [save.KEY]: raw }));
  assert.deepEqual(store.load(), save.defaultSave());
});

test('missing fields are filled from default', () => {
  const raw = JSON.stringify({ version: 1, coins: 5 });
  const loaded = save.createStore(memoryStorage({ [save.KEY]: raw })).load();
  const expected = save.defaultSave();
  expected.coins = 5;
  assert.deepEqual(loaded, expected);
});

test('fields with the wrong type fall back to default', () => {
  const raw = JSON.stringify({ version: 1, coins: 'lots', weapons: 'nope', progress: null });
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
