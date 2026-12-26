'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const flow = require('../js/flow.js');
const data = require('../js/data.js');
const save = require('../js/save.js');
const combat = require('../js/combat.js');
const economy = require('../js/economy.js');

const fresh = () => save.defaultSave();

test('repairSave leaves a fresh save untouched', () => {
  const r = flow.repairSave(fresh());
  assert.equal(r.repaired, false);
  assert.deepEqual(r.save, fresh());
});

test('repairSave drops junk items, dangling uids and bad numbers', () => {
  const s = fresh();
  s.weapons.push(null, { uid: 'w9', type: 'laser', rarity: 0, level: 0, stones: [] }, 7);
  s.weapons[0].level = 99;
  s.weapons[0].stones = ['ghost'];
  s.stones.push({ uid: 's1', stat: 'luck', rarity: 1 }, { uid: 's2', stat: 'damage', rarity: 42 });
  s.coins = -5;
  s.selectedHero = 'nobody';
  s.equippedWeapon = 'gone';
  s.equippedSkin = 'gone';
  s.heroes.bronn = { level: 'x' };
  s.progress = { highestLevel: 99, deaths: null };
  const r = flow.repairSave(s);
  assert.equal(r.repaired, true);
  assert.equal(s.weapons.length, data.WEAPONS.length);
  assert.equal(s.weapons[0].level, 60);
  assert.deepEqual(s.weapons[0].stones, []);
  assert.equal(s.stones.length, 0);
  assert.equal(s.coins, 0);
  assert.equal(s.selectedHero, 'lirel');
  assert.equal(s.equippedWeapon, 'w2');
  assert.equal(s.equippedSkin, null);
  assert.equal(s.heroes.bronn.level, 0);
  assert.equal(s.progress.highestLevel, 15);
  assert.deepEqual(s.progress.deaths, {});
});

test('repairSave copes with no weapons at all', () => {
  const s = fresh();
  s.weapons = [];
  flow.repairSave(s);
  assert.equal(s.weapons.length, data.WEAPONS.length, 'a starter weapon of every type is restored');
  assert.ok(s.weapons.some((w) => w.uid === s.equippedWeapon));
  const b = flow.battleOptions(s, 1, 1);
  assert.equal(b.ok, true);
  assert.doesNotThrow(() => combat.createBattle(b.opts));
});

test('saveProblem accepts listed versions only', () => {
  const mk = (raw) => ({ getItem: () => raw });
  assert.equal(flow.saveProblem(null, 'k', [1, 2]), null);
  assert.equal(flow.saveProblem(mk(null), 'k', [1, 2]), null);
  assert.equal(flow.saveProblem(mk('{"version":1}'), 'k', [1, 2]), null);
  assert.equal(flow.saveProblem(mk('{"version":2}'), 'k', [1, 2]), null);
  assert.equal(flow.saveProblem(mk('{"version":2}'), 'k', [1]), 'unreadable');
  assert.equal(flow.saveProblem(mk('{"version":3}'), 'k', [1, 2]), 'unreadable');
  assert.equal(flow.saveProblem(mk('{"version":3}'), 'k', [1, 2, 3]), null);
  assert.equal(flow.saveProblem(mk('{"version":"1"}'), 'k', [1, 2]), 'unreadable');
  assert.equal(flow.saveProblem(mk('{"coins":5}'), 'k', [1, 2]), 'unreadable');
  assert.equal(flow.saveProblem(mk('{nope'), 'k', [1, 2]), 'unreadable');
  assert.equal(flow.saveProblem(mk('[]'), 'k', [1, 2]), 'unreadable');
  assert.equal(flow.saveProblem(mk('null'), 'k', [1, 2]), 'unreadable');
  assert.equal(
    flow.saveProblem(
      {
        getItem: () => {
          throw new Error('denied');
        },
      },
      'k',
      [1, 2],
    ),
    'unreadable',
  );
});

test('storedVersion reads the version of a stored save, null for nothing usable', () => {
  const mk = (raw) => ({ getItem: () => raw });
  assert.equal(flow.storedVersion(mk('{"version":1}'), 'k'), 1);
  assert.equal(flow.storedVersion(mk('{"version":2,"coins":3}'), 'k'), 2);
  assert.equal(flow.storedVersion(mk(null), 'k'), null);
  assert.equal(flow.storedVersion(mk(''), 'k'), null);
  assert.equal(flow.storedVersion(mk('{nope'), 'k'), null);
  assert.equal(flow.storedVersion(mk('[]'), 'k'), null);
  assert.equal(flow.storedVersion(mk('{"version":"1"}'), 'k'), null);
  assert.equal(flow.storedVersion(null, 'k'), null);
  assert.equal(
    flow.storedVersion(
      {
        getItem: () => {
          throw new Error('denied');
        },
      },
      'k',
    ),
    null,
  );
});

test('repairSave adds missing heroes and a starter weapon per missing type', () => {
  const s = fresh();
  s.heroes = { lirel: { level: 3 } };
  s.unlocked = ['lirel'];
  s.selectedHero = 'lirel';
  s.weapons = [{ uid: 'w5', type: 'bow', rarity: 2, level: 4, stones: [] }];
  s.equippedWeapon = 'w5';
  s.nextUid = 6;
  const r = flow.repairSave(s);
  assert.equal(r.repaired, true);
  assert.deepEqual(
    s.unlocked,
    data.HEROES.map((h) => h.id),
  );
  for (const h of data.HEROES) assert.ok(s.heroes[h.id], h.id);
  assert.equal(s.heroes.lirel.level, 3);
  for (const w of data.WEAPONS) assert.ok(s.weapons.some((x) => x.type === w.type), w.type);
  assert.equal(new Set(s.weapons.map((w) => w.uid)).size, s.weapons.length, 'uids are unique');
  assert.deepEqual(s.weapons[0], { uid: 'w5', type: 'bow', rarity: 2, level: 4, stones: [] });
  const added = s.weapons.slice(1);
  for (const w of added) {
    assert.equal(w.rarity, 0);
    assert.equal(w.level, 0);
    assert.deepEqual(w.stones, []);
  }
  assert.equal(s.equippedWeapon, 'w5');
  assert.equal(s.progress.complete, false);
  assert.equal(flow.repairSave(s).repaired, false, 'a second pass changes nothing');
});

test('repairSave keeps a migrated v1 save intact and owns every weapon type', () => {
  const raw = {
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
  const storage = { getItem: () => JSON.stringify(raw), setItem() {} };
  const s = flow.repairSave(save.createStore(storage).load()).save;
  assert.equal(s.version, 3);
  assert.equal(s.coins, 345);
  assert.equal(s.selectedHero, 'bronn');
  assert.equal(s.equippedWeapon, 'w7');
  assert.equal(s.equippedSkin, 'k9');
  assert.deepEqual(s.weapons.find((w) => w.uid === 'w7').stones, ['s8']);
  assert.equal(s.progress.highestLevel, 1);
  assert.deepEqual(s.progress.deaths, {});
  assert.equal(s.progress.complete, false);
  assert.equal(s.nextUid, 10 + data.WEAPONS.length - 3, 'one fresh uid per weapon type the v1 save lacked');
  for (const w of data.WEAPONS) assert.ok(s.weapons.some((x) => x.type === w.type), w.type);
  for (const h of data.HEROES) assert.ok(s.unlocked.includes(h.id), h.id);
});

test('sanitizeLoadout makes any odd loadout acceptable to createBattle', () => {
  const odd = [
    undefined,
    null,
    {},
    { heroId: 'ghost', heroLevel: 'x', weapon: null },
    { heroId: 'bronn', heroLevel: 1e9, weapon: { type: 'axe', rarity: 99, level: -4, stones: [{ stat: 'x' }, null] } },
    { heroId: 'merlon', weapon: { type: 'staff', rarity: 0, level: 0, stones: [{ stat: 'damage', rarity: 0 }, { stat: 'crit', rarity: 0 }] }, skinRarity: 'gold' },
  ];
  for (const o of odd) {
    const l = flow.sanitizeLoadout(o);
    const b = combat.createBattle(Object.assign({ levelIndex: 1 }, l));
    assert.equal(b.status, 'running');
    assert.ok(Number.isFinite(b.hero.maxHp) && b.hero.maxHp > 0);
  }
  const l = flow.sanitizeLoadout(odd[5]);
  assert.equal(l.weapon.stones.length, 1, 'a Normal weapon has one socket');
  assert.equal(l.skinRarity, null);
});

test('battleOptions: good save, locked level, unknown level, deaths and seed', () => {
  const s = fresh();
  const ok = flow.battleOptions(s, 1, 123);
  assert.equal(ok.ok, true);
  assert.equal(ok.opts.heroId, 'lirel');
  assert.equal(ok.opts.weapon.type, 'bow');
  assert.equal(ok.opts.levelIndex, 1);
  assert.equal(ok.opts.deaths, 0);
  assert.equal(ok.opts.seed, 123);
  assert.deepEqual(flow.battleOptions(s, 3, 1), { ok: false, reason: 'locked' });
  assert.deepEqual(flow.battleOptions(s, 99, 1), { ok: false, reason: 'missing' });
  economy.recordDeath(s, 1);
  assert.equal(flow.battleOptions(s, 1, 1).opts.deaths, 1);
});

test('battleOptions: the climb has the level map and its world roster, the boss phase is the arena', () => {
  const s = fresh();
  s.progress.highestLevel = 3;
  const climb = flow.battleOptions(s, 3, 1).opts;
  assert.equal(climb.map, data.LEVELS[2].map);
  assert.equal(climb.roster, data.WORLDS[2].roster);
  const b = combat.createBattle(climb);
  assert.equal(b.map.objects.filter((o) => o.kind === 'lever').length, 1);
  assert.equal(b.world, 3);
  assert.equal(b.stage, 1);
  const boss = flow.battleOptions(s, 3, 1, 'boss').opts;
  assert.equal(boss.map, undefined);
  const a = combat.createBattle(boss);
  assert.equal(a.map, undefined);
  assert.equal(a.enemies[0].bossId, 'magmaGolem');
  assert.equal(a.hero.hp, a.hero.maxHp, 'the boss fight starts at full health');
  assert.deepEqual(flow.battleOptions(s, 4, 1, 'boss'), { ok: false, reason: 'locked' });
});

test('battleOptions survives a save that makes economy.battleLoadout throw', () => {
  const s = fresh();
  s.weapons = [null];
  const b = flow.battleOptions(s, 1, 5);
  assert.equal(b.ok, true);
  assert.doesNotThrow(() => combat.createBattle(b.opts));
});

test('levels: unlocked by progress, next level stops after the last', () => {
  const s = fresh();
  assert.equal(flow.isLevelUnlocked(s, 1), true);
  assert.equal(flow.isLevelUnlocked(s, 2), false);
  s.progress.highestLevel = 3;
  assert.equal(flow.isLevelUnlocked(s, 3), true);
  assert.equal(flow.nextLevel(1), 2);
  assert.equal(flow.nextLevel(14), 15);
  assert.equal(flow.nextLevel(15), null);
  assert.equal(flow.lastLevel(), 15);
  assert.equal(flow.levelDef(6).world, 6);
  assert.equal(flow.levelDef(16), undefined);
});

test('level and boss names', () => {
  assert.equal(flow.worldName(1), 'Dark Forest');
  assert.equal(flow.worldName(15), 'Shadow Citadel');
  assert.equal(flow.worldName(16), null);
  assert.equal(flow.bossName(1), 'Ancient Troll');
  assert.equal(flow.bossName(2), 'Swamp Crocodile');
  assert.equal(flow.bossName(16), null);
});

test('repairSave clamps highestLevel to 1..15', () => {
  for (const [given, want] of [
    [99, 15],
    [0, 1],
    ['x', 1],
    [12, 12],
  ]) {
    const s = fresh();
    s.progress = { highestLevel: given, deaths: {} };
    assert.equal(flow.repairSave(s).save.progress.highestLevel, want, String(given));
  }
});

test('equipWeapon only accepts owned weapons', () => {
  const s = fresh();
  assert.deepEqual(flow.equipWeapon(s, 'w1'), { ok: true });
  assert.equal(s.equippedWeapon, 'w1');
  assert.deepEqual(flow.equipWeapon(s, 'nope'), { ok: false, reason: 'missing' });
  assert.equal(s.equippedWeapon, 'w1');
});

test('equipOwnWeapon picks the best weapon of the hero own type, else changes nothing', () => {
  const s = fresh();
  s.weapons.push({ uid: 'w9', type: 'sword', rarity: 3, level: 0, stones: [] });
  s.weapons.push({ uid: 'w8', type: 'sword', rarity: 3, level: 2, stones: [] });
  s.selectedHero = 'bronn';
  assert.deepEqual(flow.equipOwnWeapon(s), { ok: true });
  assert.equal(s.equippedWeapon, 'w8');
  s.selectedHero = 'merlon';
  flow.equipOwnWeapon(s);
  assert.equal(s.equippedWeapon, 'w3');
  s.weapons = s.weapons.filter((w) => w.type !== 'staff');
  assert.deepEqual(flow.equipOwnWeapon(s), { ok: false, reason: 'missing' });
  assert.equal(s.equippedWeapon, 'w3');
});

test('describeItem names weapons, stones and skins by rarity', () => {
  assert.deepEqual(flow.describeItem({ kind: 'weapon', type: 'bow', rarity: 2, level: 0, stones: [] }), {
    title: 'Rare Bow',
    detail: '2 socket(s)',
  });
  const stone = flow.describeItem({ kind: 'stone', stat: 'damage', rarity: 0 });
  assert.equal(stone.title, 'Normal Damage Stone');
  assert.equal(stone.detail, '+10% damage');
  assert.equal(flow.describeItem({ kind: 'skin', rarity: 7 }).title, 'Special Skin');
});

test('wrapIndex wraps both ways and survives empty lists', () => {
  assert.equal(flow.wrapIndex(0, -1, 3), 2);
  assert.equal(flow.wrapIndex(2, 1, 3), 0);
  assert.equal(flow.wrapIndex(1, 1, 3), 2);
  assert.equal(flow.wrapIndex(0, 1, 0), 0);
});

test('recoveryPlan: first error goes to a clean hub, repeated errors start fresh in memory and never persist', () => {
  const first = flow.recoveryPlan(1);
  assert.equal(first.fresh, false);
  assert.equal(first.screen, 'hub');
  assert.equal(first.resetView, true, 'a broken tab/selection must not be drawn again');
  for (const n of [2, 3, 10]) {
    const p = flow.recoveryPlan(n);
    assert.equal(p.fresh, true, `error ${n}`);
    assert.equal(p.persist, false, 'the stored save must survive until the player acts');
    assert.equal(p.resetView, true);
  }
  assert.equal(flow.recoveryPlan(1).persist, false);
});

test('backupStored writes once and never overwrites an existing backup', () => {
  const map = new Map([['k', '{"coins":99}']]);
  const storage = { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, v) };
  assert.equal(flow.backupStored(storage, 'k.backup', map.get('k')), 'written');
  assert.equal(map.get('k.backup'), '{"coins":99}');
  assert.equal(map.get('k'), '{"coins":99}');
  // a later fallback sees the fresh game in storage: it must not replace the original backup
  assert.equal(flow.backupStored(storage, 'k.backup', '{"coins":0}'), 'kept');
  assert.equal(map.get('k.backup'), '{"coins":99}');
});

test('backupStored reports failure for missing, non-string and throwing storage', () => {
  assert.equal(flow.backupStored(null, 'b', 'x'), 'failed');
  assert.equal(flow.backupStored({ getItem: () => null, setItem() {} }, 'b', null), 'failed');
  assert.equal(flow.backupStored({ getItem: () => null, setItem() { throw new Error('full'); } }, 'b', 'x'), 'failed');
  assert.equal(flow.backupStored({ getItem() { throw new Error('denied'); }, setItem() {} }, 'b', 'x'), 'failed');
});

test('backupCandidate: a damaged or repaired stored save is queued for backup, a clean one is not', () => {
  assert.equal(flow.backupCandidate('unreadable', false, '{bad json'), '{bad json');
  assert.equal(flow.backupCandidate('unreadable', false, '{"version":2,"coins":50}'), '{"version":2,"coins":50}');
  assert.equal(flow.backupCandidate(null, true, '{"version":1,"coins":-5}'), '{"version":1,"coins":-5}');
  assert.equal(flow.backupCandidate(null, false, '{"version":1}'), null);
  assert.equal(flow.backupCandidate('unreadable', false, ''), null, 'nothing worth keeping');
  assert.equal(flow.backupCandidate('unreadable', false, null), null);
  assert.equal(flow.backupCandidate('unreadable', false, undefined), null);
});

test('confirmReady: keyboard confirm is ignored for 0.7 s after entering result/reveal only', () => {
  assert.equal(flow.CONFIRM_DELAY, 0.7);
  for (const screen of ['result', 'reveal']) {
    assert.equal(flow.confirmReady(screen, 10, 10), false);
    assert.equal(flow.confirmReady(screen, 10, 10.69), false);
    assert.equal(flow.confirmReady(screen, 10, 10.7), true);
    assert.equal(flow.confirmReady(screen, 10, 12), true);
  }
  for (const screen of ['title', 'hub', 'battle']) assert.equal(flow.confirmReady(screen, 10, 10), true);
});

// ---------- level flow ----------

test('celebration: a first clear opens the next level, a replay is an ordinary win, level 15 is always the end', () => {
  assert.equal(flow.celebration(3, true), 'world');
  assert.equal(flow.celebration(3, false), 'level');
  assert.equal(flow.celebration(15, true), 'end');
  assert.equal(flow.celebration(15, false), 'end');
});

test('nextPlayable never offers a locked or missing level', () => {
  const s = fresh();
  s.progress.highestLevel = 12;
  assert.equal(flow.nextPlayable(s, 4), 5);
  assert.equal(flow.nextPlayable(s, 11), 12);
  assert.equal(flow.nextPlayable(s, 12), null);
  s.progress.highestLevel = 15;
  assert.equal(flow.nextPlayable(s, 14), 15);
  assert.equal(flow.nextPlayable(s, 15), null);
  s.progress.highestLevel = 'x';
  assert.equal(flow.nextPlayable(s, 1), null);
});

test('confirmReady ignores keyboard confirm for 0.7 s on the card screen', () => {
  assert.equal(flow.CARD_TIME, 2.6);
  assert.equal(flow.confirmReady('card', 10, 10.5), false);
  assert.equal(flow.confirmReady('card', 10, 10.7), true);
});

test('belowRecommended: selected hero under the recommended level of the world', () => {
  const s = fresh();
  s.selectedHero = 'lirel';
  s.heroes.lirel.level = 2;
  assert.equal(flow.belowRecommended(s, 2), true);
  s.heroes.lirel.level = 3;
  assert.equal(flow.belowRecommended(s, 2), false);
  s.heroes.lirel.level = 0;
  assert.equal(flow.belowRecommended(s, 1), false);
  assert.equal(flow.belowRecommended(s, 0), false);
});

test('canStart: only an existing unlocked level may start', () => {
  const s = fresh();
  s.progress.highestLevel = 12;
  assert.equal(flow.canStart(s, 12), true);
  assert.equal(flow.canStart(s, 13), false);
  assert.equal(flow.canStart(s, 0), false);
  assert.equal(flow.canStart(s, '5'), false);
});

test('repairSave keeps only deaths for real levels with whole non-negative counts', () => {
  const s = fresh();
  s.progress.deaths = { 5: 2, 7: 'x', 9: -50, 11: 1.5, 12: Infinity, 0: 3, 16: 1, abc: 2, 13: 0 };
  const r = flow.repairSave(s);
  assert.equal(r.repaired, true);
  assert.deepEqual(s.progress.deaths, { 5: 2, 13: 0 });
  const ok = fresh();
  ok.progress.deaths = { 5: 2, 15: 1 };
  assert.equal(flow.repairSave(ok).repaired, false);
});

test('bad deaths never make enemies hit harder or NaN', () => {
  const s = fresh();
  s.progress.highestLevel = 12;
  s.progress.deaths = { 5: 'x', 6: -50 };
  flow.repairSave(s);
  for (const i of [5, 6]) assert.ok(flow.battleOptions(s, i, 1).opts.deaths === 0);
  // even unrepaired input is safe
  const bad = fresh();
  bad.progress.highestLevel = 12;
  bad.progress.deaths = { 5: 'x', 6: -50 };
  for (const i of [5, 6]) {
    const m = require('../js/rules.js').mercyMultiplier(flow.deathsOn(bad, i));
    assert.ok(Number.isFinite(m) && m <= 1, `level ${i}: ${m}`);
  }
});

test('migrationNotice tells an upgraded player about the new levels', () => {
  const n = flow.migrationNotice(fresh());
  assert.deepEqual(n, { text: 'New: 15 platform levels! Your coins, weapons and heroes are kept.', good: true });
});

test('backupSlot: the usual key, or a second one when it already holds something else', () => {
  const map = new Map();
  const storage = { getItem: (k) => (map.has(k) ? map.get(k) : null) };
  assert.equal(flow.backupSlot(storage, 'k.backup', '{v2}', 2), 'k.backup');
  map.set('k.backup', '{v2}');
  assert.equal(flow.backupSlot(storage, 'k.backup', '{v2}', 2), 'k.backup', 'already stored');
  map.set('k.backup', '{v1}');
  assert.equal(flow.backupSlot(storage, 'k.backup', '{v2}', 2), 'k.backup.v2', 'the older backup is left alone');
  map.set('k.backup.v2', '{another v2}');
  assert.equal(flow.backupSlot(storage, 'k.backup', '{v2}', 2), 'k.backup.v2.2', 'both taken: the next free one');
  map.set('k.backup.v2.2', '{a third}');
  assert.equal(flow.backupSlot(storage, 'k.backup', '{v2}', 2), 'k.backup.v2.3');
  map.set('k.backup.v2.3', '{v2}');
  assert.equal(flow.backupSlot(storage, 'k.backup', '{v2}', 2), 'k.backup.v2.3', 'already stored there');
  assert.equal(flow.backupSlot(null, 'k.backup', '{v2}', 2), 'k.backup');
  const broken = {
    getItem: () => {
      throw new Error('denied');
    },
  };
  assert.equal(flow.backupSlot(broken, 'k.backup', '{v2}', 2), 'k.backup');
});
