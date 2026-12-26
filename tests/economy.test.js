'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const economy = require('../js/economy.js');
const rules = require('../js/rules.js');
const { defaultSave } = require('../js/save.js');
const { ECONOMY, WEAPONS } = require('../js/data.js');

const zero = () => 0;
const clone = (x) => JSON.parse(JSON.stringify(x));

function seq(values) {
  let i = 0;
  return () => values[i++ % values.length];
}

test('upgradeHero spends coins and raises level', () => {
  const s = defaultSave();
  s.coins = 100;
  const r = economy.upgradeHero(s, 'lirel');
  assert.equal(r.ok, true);
  assert.equal(s.heroes.lirel.level, 1);
  assert.equal(s.coins, 100 - rules.upgradeCost(0, 'hero'));
});

test('upgradeHero tolerates a missing heroes entry (level 0)', () => {
  const s = defaultSave();
  s.heroes = {};
  s.coins = 100;
  assert.equal(economy.upgradeHero(s, 'merlon').ok, true);
  assert.equal(s.heroes.merlon.level, 1);
});

test('upgradeWeapon spends coins and raises weapon level', () => {
  const s = defaultSave();
  s.coins = 100;
  const r = economy.upgradeWeapon(s, 'w1');
  assert.equal(r.ok, true);
  assert.equal(s.weapons[0].level, 1);
  assert.equal(s.coins, 100 - rules.upgradeCost(0, 'weapon'));
});

test('upgrade with too few coins -> {ok:false,reason:"coins"} and save deep-equals before', () => {
  const s = defaultSave();
  s.coins = rules.upgradeCost(0, 'weapon') - 1; // cheaper than the hero upgrade: both must refuse
  const before = clone(s);
  assert.deepEqual(economy.upgradeHero(s, 'lirel'), { ok: false, reason: 'coins' });
  assert.deepEqual(s, before);
  assert.deepEqual(economy.upgradeWeapon(s, 'w1'), { ok: false, reason: 'coins' });
  assert.deepEqual(s, before);
});

test('upgrade at level 10 -> reason "max"', () => {
  const s = defaultSave();
  s.coins = 1e6;
  s.heroes.lirel.level = rules.MAX_LEVEL;
  s.weapons[0].level = rules.MAX_LEVEL;
  const before = clone(s);
  assert.deepEqual(economy.upgradeHero(s, 'lirel'), { ok: false, reason: 'max' });
  assert.deepEqual(economy.upgradeWeapon(s, 'w1'), { ok: false, reason: 'max' });
  assert.deepEqual(s, before);
});

test('unknown hero or weapon -> reason "missing", save unchanged', () => {
  const s = defaultSave();
  s.coins = 1000;
  const before = clone(s);
  assert.deepEqual(economy.upgradeHero(s, 'nobody'), { ok: false, reason: 'missing' });
  assert.deepEqual(economy.upgradeWeapon(s, 'w99'), { ok: false, reason: 'missing' });
  assert.deepEqual(s, before);
});

test('coins never negative after any refused action', () => {
  const s = defaultSave();
  s.coins = 5;
  s.heroes.merlon.level = rules.MAX_LEVEL;
  const attempts = [
    () => economy.upgradeHero(s, 'lirel'),
    () => economy.upgradeHero(s, 'merlon'),
    () => economy.upgradeHero(s, 'ghost'),
    () => economy.upgradeWeapon(s, 'w1'),
    () => economy.upgradeWeapon(s, 'nope'),
    () => economy.buyChest(s, zero),
    () => economy.socketStone(s, 'w1', 's9'),
    () => economy.unsocketStone(s, 'w1', 's9'),
  ];
  for (const attempt of attempts) {
    const before = clone(s);
    const r = attempt();
    assert.equal(r.ok, false);
    assert.ok(s.coins >= 0);
    assert.deepEqual(s, before);
  }
});

function addStones(s, n, rarity) {
  for (let i = 0; i < n; i++) s.stones.push({ uid: 's' + (100 + i), stat: 'damage', rarity: rarity || 0 });
}

test('socketStone fills up to socketCount then refuses with "sockets"', () => {
  const s = defaultSave();
  s.weapons[0].rarity = 2; // 2 sockets
  addStones(s, 3);
  assert.equal(economy.socketStone(s, 'w1', 's100').ok, true);
  assert.equal(economy.socketStone(s, 'w1', 's101').ok, true);
  const before = clone(s);
  assert.deepEqual(economy.socketStone(s, 'w1', 's102'), { ok: false, reason: 'sockets' });
  assert.deepEqual(s, before);
  assert.deepEqual(s.weapons[0].stones, ['s100', 's101']);
  assert.equal(s.stones.length, 3); // stones stay in save.stones
});

test('socketStone refuses unknown ids and a stone that is already socketed', () => {
  const s = defaultSave();
  addStones(s, 2);
  s.weapons[0].rarity = 4;
  s.weapons[1].rarity = 4;
  assert.equal(economy.socketStone(s, 'w1', 's100').ok, true);
  const before = clone(s);
  assert.deepEqual(economy.socketStone(s, 'w1', 's100'), { ok: false, reason: 'missing' });
  assert.deepEqual(economy.socketStone(s, 'w2', 's100'), { ok: false, reason: 'missing' });
  assert.deepEqual(economy.socketStone(s, 'w1', 'sX'), { ok: false, reason: 'missing' });
  assert.deepEqual(economy.socketStone(s, 'wX', 's101'), { ok: false, reason: 'missing' });
  assert.deepEqual(s, before);
});

test('unsocket returns stone to inventory', () => {
  const s = defaultSave();
  addStones(s, 1);
  economy.socketStone(s, 'w1', 's100');
  assert.deepEqual(economy.inventoryStones(s), []);
  assert.equal(economy.unsocketStone(s, 'w1', 's100').ok, true);
  assert.deepEqual(s.weapons[0].stones, []);
  assert.deepEqual(
    economy.inventoryStones(s).map((x) => x.uid),
    ['s100'],
  );
  const before = clone(s);
  assert.deepEqual(economy.unsocketStone(s, 'w1', 's100'), { ok: false, reason: 'missing' });
  assert.deepEqual(economy.unsocketStone(s, 'wX', 's100'), { ok: false, reason: 'missing' });
  assert.deepEqual(s, before);
});

test('buyChest costs 120, adds item, refuses at 119 coins', () => {
  const s = defaultSave();
  s.coins = ECONOMY.CHEST_PRICE - 1;
  const before = clone(s);
  assert.deepEqual(economy.buyChest(s, zero), { ok: false, reason: 'coins' });
  assert.deepEqual(s, before);

  s.coins = 120;
  const r = economy.buyChest(s, zero);
  assert.equal(r.ok, true);
  assert.equal(s.coins, 0);
  assert.equal(r.item.kind, 'weapon');
  const n = WEAPONS.length; // one starter weapon per type, so the chest weapon is w(n+1)
  assert.equal(s.weapons.length, n + 1);
  assert.deepEqual(s.weapons[n], {
    uid: `w${n + 1}`,
    type: 'sword',
    rarity: 0,
    level: 0,
    stones: [],
  });
  assert.equal(s.nextUid, n + 2);
});

test('openChest picks weapon 40% / stone 45% / skin 15% with fresh prefixed uids', () => {
  const s = defaultSave();
  // roll sequence per chest: rarity roll, kind roll, then type/stat roll (if any)
  const w = economy.openChest(s, seq([0, 0.39, 0]));
  const st = economy.openChest(s, seq([0, 0.4, 0]));
  const st2 = economy.openChest(s, seq([0, 0.849, 0.99]));
  const sk = economy.openChest(s, seq([0, 0.85, 0]));
  assert.equal(w.kind, 'weapon');
  assert.equal(st.kind, 'stone');
  assert.equal(st2.kind, 'stone');
  assert.equal(sk.kind, 'skin');
  const n = WEAPONS.length; // the starter weapons took w1..wn
  assert.deepEqual([w.uid, st.uid, st2.uid, sk.uid], [`w${n + 1}`, `s${n + 2}`, `s${n + 3}`, `k${n + 4}`]);
  assert.equal(s.nextUid, n + 5);
  assert.deepEqual(s.stones.map((x) => x.uid), [`s${n + 2}`, `s${n + 3}`]);
  assert.deepEqual(s.skins, [{ uid: `k${n + 4}`, rarity: sk.rarity }]);
  assert.equal(s.weapons.at(-1).uid, `w${n + 1}`);
  assert.ok(['damage', 'crit', 'health', 'speed'].includes(st.stat));
  assert.ok(['damage', 'crit', 'health', 'speed'].includes(st2.stat));
});

test('openChest with minRarity never returns lower', () => {
  const s = defaultSave();
  const item = economy.openChest(s, zero, 3);
  assert.ok(item.rarity >= 3);
});

test('pity counter increments over 10 non-Epic chests and the 11th is Epic+', () => {
  const s = defaultSave();
  s.coins = 120 * 11;
  for (let i = 1; i <= 10; i++) {
    const r = economy.buyChest(s, zero);
    assert.equal(r.ok, true);
    assert.ok(r.item.rarity < 4);
    assert.equal(s.pity, i);
  }
  const r = economy.buyChest(s, zero);
  assert.equal(r.ok, true);
  assert.ok(r.item.rarity >= 4);
  assert.equal(s.pity, 0);
  assert.equal(s.coins, 0);
});

test('the boss reward is a weapon of the selected hero own type, >= Rare in world 1', () => {
  const s = defaultSave();
  economy.selectHero(s, 'merlon');
  const r = economy.grantLevelReward(s, 5, zero);
  assert.equal(r.ok, true);
  assert.equal(r.item.kind, 'weapon');
  assert.equal(r.item.type, 'staff');
  assert.ok(r.item.rarity >= 2);
  assert.ok(s.weapons.some((w) => w.uid === r.item.uid));
  assert.equal(r.complete, false);
});

test('a level also gives a chest item for the climb, at normal odds, next to the boss weapon', () => {
  const s = defaultSave();
  const owned = s.weapons.length;
  const r = economy.grantLevelReward(s, 1, zero);
  assert.equal(r.chest.kind, 'weapon');
  assert.equal(r.chest.rarity, 0);
  assert.equal(r.item.kind, 'weapon');
  assert.equal(r.item.rarity, 2);
  assert.equal(s.weapons.length, owned + 2);
  assert.equal(s.coins, rules.worldReward(1));
  assert.equal(s.pity, 2);
});

test('coins picked up on the climb are paid on their own, scaled by the world', () => {
  const s = defaultSave();
  assert.deepEqual(economy.grantPickedCoins(s, 1, 7), { ok: true, coins: 28 });
  assert.equal(s.coins, 28);
  assert.deepEqual(economy.grantPickedCoins(s, 2, 10), { ok: true, coins: 60 });
  assert.equal(s.coins, 88);
  for (const junk of [undefined, -3, NaN]) assert.deepEqual(economy.grantPickedCoins(s, 1, junk), { ok: true, coins: 0 });
  assert.equal(s.coins, 88);
  assert.deepEqual(economy.grantPickedCoins(s, 16, 3), { ok: false, reason: 'missing' });
  assert.equal(s.progress.highestLevel, 1, 'picking up coins unlocks nothing');
});

test('grantLevelReward pays the whole world reward and raises highestLevel only when higher', () => {
  const s = defaultSave();
  s.coins = 7;
  const r = economy.grantLevelReward(s, 1, zero);
  assert.equal(r.coins, 524);
  assert.equal(s.coins, 531);
  assert.equal(s.progress.highestLevel, 2);
  assert.equal(r.item.type, 'bow'); // lirel's own type
  assert.ok(r.item.rarity >= 2);

  const t = defaultSave();
  t.progress.highestLevel = 4;
  economy.grantLevelReward(t, 2, zero);
  assert.equal(t.progress.highestLevel, 4); // never lowered
  economy.grantLevelReward(t, 4, zero);
  assert.equal(t.progress.highestLevel, 5); // winning level 4 unlocks 5
});

test('grantLevelReward rejects an unknown level without touching the save', () => {
  const s = defaultSave();
  const before = clone(s);
  assert.deepEqual(economy.grantLevelReward(s, 16, zero), { ok: false, reason: 'missing' });
  assert.deepEqual(economy.grantLevelReward(s, 0, zero), { ok: false, reason: 'missing' });
  assert.deepEqual(economy.grantLevelReward(s, 1.5, zero), { ok: false, reason: 'missing' });
  assert.deepEqual(s, before);
});

test('recordDeath increments, win clears', () => {
  const s = defaultSave();
  assert.equal(economy.recordDeath(s, 3).ok, true);
  economy.recordDeath(s, 3);
  economy.recordDeath(s, 2);
  assert.equal(s.progress.deaths[3], 2);
  assert.equal(s.progress.deaths[2], 1);
  economy.grantLevelReward(s, 3, zero);
  assert.equal(s.progress.deaths[3], undefined);
  assert.equal(s.progress.deaths[2], 1);
});

test('recordDeath and rewards tolerate missing progress.deaths', () => {
  const s = defaultSave();
  s.progress = { highestLevel: 1 };
  assert.equal(economy.recordDeath(s, 1).ok, true);
  assert.equal(s.progress.deaths[1], 1);
  const t = defaultSave();
  t.progress = { highestLevel: 1 };
  assert.equal(economy.grantLevelReward(t, 1, zero).ok, true);
  assert.equal(economy.recordDeath(t, 16).ok, false);
});

test('equipSkin equips an owned skin or clears with null', () => {
  const s = defaultSave();
  const item = economy.openChest(s, seq([0, 0.9]));
  assert.equal(item.kind, 'skin');
  assert.equal(economy.equipSkin(s, item.uid).ok, true);
  assert.equal(s.equippedSkin, item.uid);
  const before = clone(s);
  assert.deepEqual(economy.equipSkin(s, 'k999'), { ok: false, reason: 'missing' });
  assert.deepEqual(s, before);
  assert.equal(economy.equipSkin(s, null).ok, true);
  assert.equal(s.equippedSkin, null);
});

test('selectHero selects an unlocked hero only', () => {
  const s = defaultSave();
  assert.equal(economy.selectHero(s, 'bronn').ok, true);
  assert.equal(s.selectedHero, 'bronn');
  const before = clone(s);
  assert.deepEqual(economy.selectHero(s, 'ghost'), { ok: false, reason: 'missing' });
  assert.deepEqual(s, before);
});

test('battleLoadout resolves hero, weapon, socketed stones and skin', () => {
  const s = defaultSave();
  s.selectedHero = 'bronn';
  s.heroes.bronn.level = 3;
  s.equippedWeapon = 'w1';
  s.weapons[0].rarity = 4;
  s.weapons[0].level = 2;
  s.stones.push({ uid: 's10', stat: 'crit', rarity: 2 }, { uid: 's11', stat: 'health', rarity: 1 });
  s.weapons[0].stones = ['s10', 'sGONE'];
  s.skins.push({ uid: 'k12', rarity: 5 });
  s.equippedSkin = 'k12';
  assert.deepEqual(economy.battleLoadout(s), {
    heroId: 'bronn',
    heroLevel: 3,
    weapon: { type: 'sword', rarity: 4, level: 2, stones: [{ stat: 'crit', rarity: 2 }] },
    skinRarity: 5,
  });
});

test('battleLoadout defaults: level 0 for a missing hero entry, no skin, fallback weapon', () => {
  const s = defaultSave();
  s.heroes = {};
  const l = economy.battleLoadout(s);
  assert.equal(l.heroId, 'lirel');
  assert.equal(l.heroLevel, 0);
  assert.equal(l.skinRarity, null);
  assert.deepEqual(l.weapon, { type: 'bow', rarity: 0, level: 0, stones: [] });
  s.equippedWeapon = 'gone';
  assert.equal(economy.battleLoadout(s).weapon.type, 'bow'); // hero's own weapon type
  s.equippedSkin = 'gone';
  assert.equal(economy.battleLoadout(s).skinRarity, null);
});

test('winning level 15 sets complete and keeps highestLevel 15', () => {
  const s = defaultSave();
  s.progress.highestLevel = 15;
  const r = economy.grantLevelReward(s, 15, zero);
  assert.equal(r.ok, true);
  assert.equal(r.complete, true);
  assert.equal(s.progress.complete, true);
  assert.equal(s.progress.highestLevel, 15);
  assert.equal(r.coins, rules.worldReward(15));
  const t = defaultSave();
  const r2 = economy.grantLevelReward(t, 5, zero);
  assert.equal(r2.complete, false);
  assert.equal(t.progress.complete, false);
});

test('grantLevelReward(save, 16) is refused and leaves the save unchanged', () => {
  const s = defaultSave();
  s.progress.highestLevel = 15;
  const before = clone(s);
  assert.deepEqual(economy.grantLevelReward(s, 16, zero), { ok: false, reason: 'missing' });
  assert.deepEqual(s, before);
});

test('an old level replay pays that level and keeps progress', () => {
  const s = defaultSave();
  s.progress.highestLevel = 2;
  economy.grantLevelReward(s, 1, zero);
  assert.equal(s.coins, 524);
  assert.equal(s.progress.highestLevel, 2);
  const t = defaultSave();
  t.progress.highestLevel = 2;
  const r = economy.grantLevelReward(t, 2, zero);
  assert.equal(r.coins, rules.worldReward(2));
  assert.equal(t.progress.highestLevel, 3);
});

test('boss weapon floors by world', () => {
  for (const [level, rarity] of [
    [1, 2],
    [2, 2],
    [4, 3],
    [7, 4],
    [10, 5],
    [13, 6],
    [15, 6],
  ]) {
    const s = defaultSave();
    const item = economy.grantLevelReward(s, level, zero).item;
    assert.equal(item.rarity, rarity, `level ${level}`);
    assert.equal(item.kind, 'weapon');
  }
});

test('grantBossWeapon: own type of the selected hero, rarity from the pity-aware roll, pity updated', () => {
  const s = defaultSave();
  economy.selectHero(s, 'bronn');
  const item = economy.grantBossWeapon(s, 3, zero);
  assert.equal(item.kind, 'weapon');
  assert.equal(item.type, 'sword');
  assert.equal(item.rarity, 2);
  assert.equal(s.pity, 1);
  assert.ok(s.weapons.some((w) => w.uid === item.uid && w.type === 'sword' && !('kind' in w)));
  const t = defaultSave();
  t.pity = 10; // pity forces Epic+
  assert.ok(economy.grantBossWeapon(t, 1, zero).rarity >= 4);
  assert.equal(t.pity, 0);
});

test('boss weapon is equipped only when rarer and takes the stones along', () => {
  const s = defaultSave();
  s.weapons[0].rarity = 2; // w1 = the Rare bow
  s.weapons[0].stones = ['s100'];
  s.stones.push({ uid: 's100', stat: 'damage', rarity: 0 });
  s.equippedWeapon = 'w1';
  const rarer = economy.grantBossWeapon(s, 4, zero); // floor 3 (Super Rare) > Rare
  assert.equal(rarer.rarity, 3);
  assert.equal(s.equippedWeapon, rarer.uid);
  assert.deepEqual(s.weapons.find((w) => w.uid === rarer.uid).stones, ['s100']);
  assert.deepEqual(s.weapons.find((w) => w.uid === 'w1').stones, []);

  const t = defaultSave();
  t.weapons[0].rarity = 6; // Mythic bow equipped
  t.equippedWeapon = 'w1';
  const lower = economy.grantBossWeapon(t, 1, zero);
  assert.equal(lower.rarity, 2);
  assert.equal(t.equippedWeapon, 'w1');
  const same = economy.grantBossWeapon(t, 13, zero); // floor 6 = equal rarity: not replaced
  assert.equal(same.rarity, 6);
  assert.equal(t.equippedWeapon, 'w1');
});

test('new weapons inherit the best level of their type', () => {
  const s = defaultSave();
  s.weapons.find((w) => w.type === 'bow').level = 7;
  const typeRoll = (type) => (WEAPONS.findIndex((w) => w.type === type) + 0.5) / WEAPONS.length;
  const bow = economy.openChest(s, seq([0, 0.39, typeRoll('bow')]));
  assert.equal(bow.type, 'bow');
  assert.equal(bow.level, 7);
  assert.equal(s.weapons.at(-1).level, 7);
  const fromBoss = economy.grantBossWeapon(s, 1, zero);
  assert.equal(fromBoss.type, 'bow');
  assert.equal(fromBoss.level, 7);
  s.weapons = s.weapons.filter((w) => w.type !== 'sword');
  const sword = economy.openChest(s, seq([0, 0.39, typeRoll('sword')])); // not owned any more
  assert.equal(sword.type, 'sword');
  assert.equal(sword.level, 0);
});

test('chest price follows the highest unlocked world', () => {
  const s = defaultSave();
  assert.equal(economy.chestPrice(s), 120);
  s.progress.highestLevel = 2;
  assert.equal(economy.chestPrice(s), 169);
  s.coins = 168;
  const before = clone(s);
  assert.deepEqual(economy.buyChest(s, zero), { ok: false, reason: 'coins' });
  assert.deepEqual(s, before);
  s.coins = 169;
  assert.equal(economy.buyChest(s, zero).ok, true);
  assert.equal(s.coins, 0);
  s.coins = 0;
  economy.grantLevelReward(s, 1, zero); // replaying level 1 pays world-1 coins, price stays
  assert.equal(s.coins, 524);
  assert.equal(economy.chestPrice(s), 169);
  s.progress.highestLevel = 999; // hand-edited: treated as world 1, never NaN
  assert.equal(economy.chestPrice(s), 120);
});

test('recordDeath(save, 6) is keyed by the global index and leaves level 5 alone', () => {
  const s = defaultSave();
  economy.recordDeath(s, 5);
  assert.equal(economy.recordDeath(s, 6).ok, true);
  assert.equal(s.progress.deaths[6], 1);
  assert.equal(s.progress.deaths[5], 1);
  economy.recordDeath(s, 6);
  assert.equal(s.progress.deaths[6], 2);
  assert.equal(s.progress.deaths[5], 1);
});

test('freshUid never collides with an existing uid', () => {
  const s = defaultSave();
  const a = economy.freshUid(s, 'w');
  const b = economy.freshUid(s, 'w');
  assert.notEqual(a, b);
  assert.ok(!s.weapons.some((w) => w.uid === a || w.uid === b));
});

test('grantLevelReward reports firstClear: true only when the win is at the highest unlocked level', () => {
  const s = defaultSave();
  s.progress.highestLevel = 12;
  assert.equal(economy.grantLevelReward(s, 10, zero).firstClear, false); // a replay
  assert.equal(economy.grantLevelReward(s, 12, zero).firstClear, true);
  assert.equal(s.progress.highestLevel, 13);
  assert.equal(economy.grantLevelReward(s, 12, zero).firstClear, false);
  const t = defaultSave();
  t.progress.highestLevel = 5;
  assert.equal(economy.grantLevelReward(t, 5, zero).firstClear, true);
  t.progress.highestLevel = 15;
  const r = economy.grantLevelReward(t, 15, zero);
  assert.equal(r.firstClear, true);
  assert.equal(r.complete, true);
  assert.equal(t.progress.highestLevel, 15);
});
