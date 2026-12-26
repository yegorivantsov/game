'use strict';
(function (root) {
  const SH = (root.SH = root.SH || {});
  const data = typeof require !== 'undefined' ? require('./data.js') : SH.data;
  const rules = typeof require !== 'undefined' ? require('./rules.js') : SH.rules;
  const { HEROES, WEAPONS, STONE_STATS, LEVELS } = data;
  const LAST_LEVEL = LEVELS.length;

  // Chest content odds: weapon 40% / stone 45% / skin 15%.
  const WEAPON_SHARE = 0.4;
  const STONE_SHARE = 0.85; // cumulative

  const fail = (reason) => ({ ok: false, reason });

  // Every action checks all preconditions before its first mutation. The save is shallow-merged
  // on load, so nested data may be missing: heroes[id] counts as level 0, progress.deaths may be absent.
  function coinsOf(save) {
    return Number.isFinite(save.coins) ? save.coins : 0;
  }

  function findWeapon(save, uid) {
    return (save.weapons || []).find((w) => w.uid === uid);
  }

  function isSocketed(save, stoneUid) {
    return (save.weapons || []).some((w) => (w.stones || []).includes(stoneUid));
  }

  function inventoryStones(save) {
    return (save.stones || []).filter((s) => !isSocketed(save, s.uid));
  }

  function isValidLevel(levelIndex) {
    return rules.worldOf(levelIndex) !== null;
  }

  function isUnlockedHero(save, heroId) {
    return HEROES.some((h) => h.id === heroId) && (save.unlocked || []).includes(heroId);
  }

  function heroLevel(save, heroId) {
    const entry = save.heroes && save.heroes[heroId];
    return entry && Number.isFinite(entry.level) ? entry.level : 0;
  }

  // A new weapon arrives at the level of the best owned weapon of its type (rarity never costs levels).
  function bestLevelOf(save, type) {
    let best = 0;
    for (const w of save.weapons || []) {
      if (w.type === type && Number.isFinite(w.level) && w.level > best) best = w.level;
    }
    return best;
  }

  function freshUid(save, prefix) {
    let n = Number.isFinite(save.nextUid) ? save.nextUid : 1;
    const taken = (uid) =>
      (save.weapons || []).some((w) => w.uid === uid) ||
      (save.stones || []).some((s) => s.uid === uid) ||
      (save.skins || []).some((k) => k.uid === uid);
    while (taken(prefix + n)) n++;
    save.nextUid = n + 1;
    return prefix + n;
  }

  function upgradeHero(save, heroId) {
    if (!isUnlockedHero(save, heroId)) return fail('missing');
    const level = heroLevel(save, heroId);
    if (level >= rules.MAX_LEVEL) return fail('max');
    const cost = rules.upgradeCost(level, 'hero');
    if (coinsOf(save) < cost) return fail('coins');
    save.coins = coinsOf(save) - cost;
    if (!save.heroes) save.heroes = {};
    save.heroes[heroId] = Object.assign({}, save.heroes[heroId], { level: level + 1 });
    return { ok: true, level: level + 1, cost };
  }

  function upgradeWeapon(save, weaponUid) {
    const weapon = findWeapon(save, weaponUid);
    if (!weapon) return fail('missing');
    const level = weapon.level || 0;
    if (level >= rules.MAX_LEVEL) return fail('max');
    const cost = rules.upgradeCost(level, 'weapon');
    if (coinsOf(save) < cost) return fail('coins');
    save.coins = coinsOf(save) - cost;
    weapon.level = level + 1;
    return { ok: true, level: level + 1, cost };
  }

  // A stone that is already socketed (anywhere) is not in the inventory, so it reads as 'missing'.
  function socketStone(save, weaponUid, stoneUid) {
    const weapon = findWeapon(save, weaponUid);
    if (!weapon) return fail('missing');
    if (!(save.stones || []).some((s) => s.uid === stoneUid)) return fail('missing');
    if (isSocketed(save, stoneUid)) return fail('missing');
    if ((weapon.stones || []).length >= rules.socketCount(weapon.rarity)) return fail('sockets');
    weapon.stones = (weapon.stones || []).concat(stoneUid);
    return { ok: true };
  }

  function unsocketStone(save, weaponUid, stoneUid) {
    const weapon = findWeapon(save, weaponUid);
    if (!weapon) return fail('missing');
    if (!(weapon.stones || []).includes(stoneUid)) return fail('missing');
    weapon.stones = weapon.stones.filter((u) => u !== stoneUid);
    return { ok: true };
  }

  function pick(list, rng) {
    return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
  }

  // Rolls rarity (with pity), then kind, then type/stat; appends the item to the save. Always succeeds.
  function openChest(save, rng, minRarity) {
    const roll = rules.rollChest(rng, Number.isFinite(save.pity) ? save.pity : 0, minRarity);
    const kindRoll = rng();
    let item;
    if (kindRoll < WEAPON_SHARE) {
      const type = pick(WEAPONS, rng).type;
      item = {
        kind: 'weapon',
        uid: freshUid(save, 'w'),
        type,
        rarity: roll.rarity,
        level: bestLevelOf(save, type),
        stones: [],
      };
    } else if (kindRoll < STONE_SHARE) {
      const stat = pick(STONE_STATS, rng).stat;
      item = { kind: 'stone', uid: freshUid(save, 's'), stat, rarity: roll.rarity };
    } else {
      item = { kind: 'skin', uid: freshUid(save, 'k'), rarity: roll.rarity };
    }
    save.pity = roll.pity;
    // The save stores items without `kind` (the array they live in says what they are).
    const { kind, ...stored } = item;
    if (kind === 'weapon') save.weapons.push(stored);
    else if (kind === 'stone') save.stones.push(stored);
    else save.skins.push(stored);
    return item;
  }

  // The chest price follows the highest unlocked world, so replaying an old world cannot buy cheap chests.
  // A hand-edited highestLevel outside 1..15 counts as world 1.
  function chestPrice(save) {
    const highest = save.progress ? save.progress.highestLevel : 1;
    return rules.chestPrice(rules.worldOf(highest) || 1);
  }

  function buyChest(save, rng) {
    const price = chestPrice(save);
    if (coinsOf(save) < price) return fail('coins');
    save.coins = coinsOf(save) - price;
    return { ok: true, item: openChest(save, rng) };
  }

  // The boss reward: a weapon of the selected hero's own type, rarity at least bossMinRarity(world)
  // (chest odds above that floor, pity applies), arriving at the best owned level of its type. It is
  // equipped only when rarer than the equipped weapon, and then takes that weapon's stones along.
  function grantBossWeapon(save, world, rng) {
    const hero = HEROES.find((h) => h.id === save.selectedHero) || HEROES[0];
    const roll = rules.rollChest(rng, Number.isFinite(save.pity) ? save.pity : 0, rules.bossMinRarity(world));
    const weapon = {
      uid: freshUid(save, 'w'),
      type: hero.ownWeapon,
      rarity: roll.rarity,
      level: bestLevelOf(save, hero.ownWeapon),
      stones: [],
    };
    const equipped = findWeapon(save, save.equippedWeapon);
    save.pity = roll.pity;
    save.weapons.push(weapon);
    if (!equipped || weapon.rarity > equipped.rarity) {
      if (equipped) {
        weapon.stones = equipped.stones || [];
        equipped.stones = [];
      }
      save.equippedWeapon = weapon.uid;
    }
    return Object.assign({ kind: 'weapon' }, weapon);
  }

  // Beating level N's boss unlocks level N+1, so progress.highestLevel is "highest unlocked level"
  // (default 1) and never goes down or past the last level. A win pays the world's coins, a chest item
  // (for the climb) and a boss weapon; beating the last boss sets progress.complete.
  function grantLevelReward(save, levelIndex, rng) {
    if (!isValidLevel(levelIndex)) return fail('missing');
    const world = rules.worldOf(levelIndex);
    const complete = levelIndex === LAST_LEVEL;
    const coins = rules.worldReward(world);
    const chest = openChest(save, rng, 0);
    const item = grantBossWeapon(save, world, rng);
    save.coins = coinsOf(save) + coins;
    if (!save.progress) save.progress = { highestLevel: 1, deaths: {} };
    const unlocked = Math.min(levelIndex + 1, LAST_LEVEL);
    // First clear: this win is at (or past) the highest unlocked level, so it is what opened the next one.
    const firstClear = !(save.progress.highestLevel > levelIndex);
    if (!(save.progress.highestLevel >= unlocked)) save.progress.highestLevel = unlocked;
    if (save.progress.deaths) delete save.progress.deaths[levelIndex];
    if (complete) save.progress.complete = true;
    return { ok: true, coins, chest, item, complete, firstClear };
  }

  // The coins the hero picked up on a climb, paid when he reaches the door.
  function grantPickedCoins(save, levelIndex, count) {
    if (!isValidLevel(levelIndex)) return fail('missing');
    const coins = rules.pickupCoins(count, rules.worldOf(levelIndex));
    save.coins = coinsOf(save) + coins;
    return { ok: true, coins };
  }

  function recordDeath(save, levelIndex) {
    if (!isValidLevel(levelIndex)) return fail('missing');
    if (!save.progress) save.progress = { highestLevel: 1, deaths: {} };
    if (!save.progress.deaths) save.progress.deaths = {};
    const deaths = (save.progress.deaths[levelIndex] || 0) + 1;
    save.progress.deaths[levelIndex] = deaths;
    return { ok: true, deaths };
  }

  function equipSkin(save, uid) {
    if (uid !== null && !(save.skins || []).some((k) => k.uid === uid)) return fail('missing');
    save.equippedSkin = uid;
    return { ok: true };
  }

  function selectHero(save, id) {
    if (!isUnlockedHero(save, id)) return fail('missing');
    save.selectedHero = id;
    return { ok: true };
  }

  // The shape createBattle takes. Falls back gracefully on dangling uids (hand-edited saves).
  function battleLoadout(save) {
    const heroId = save.selectedHero;
    const hero = HEROES.find((h) => h.id === heroId);
    let weapon = findWeapon(save, save.equippedWeapon);
    if (!weapon && hero) weapon = (save.weapons || []).find((w) => w.type === hero.ownWeapon);
    if (!weapon) weapon = (save.weapons || [])[0];
    const stones = ((weapon && weapon.stones) || [])
      .map((uid) => (save.stones || []).find((s) => s.uid === uid))
      .filter(Boolean)
      .map((s) => ({ stat: s.stat, rarity: s.rarity }));
    const skin = (save.skins || []).find((k) => k.uid === save.equippedSkin);
    return {
      heroId,
      heroLevel: heroLevel(save, heroId),
      weapon: weapon
        ? { type: weapon.type, rarity: weapon.rarity, level: weapon.level || 0, stones }
        : { type: hero ? hero.ownWeapon : 'sword', rarity: 0, level: 0, stones },
      skinRarity: skin ? skin.rarity : null,
    };
  }

  SH.economy = {
    inventoryStones,
    upgradeHero,
    upgradeWeapon,
    socketStone,
    unsocketStone,
    openChest,
    chestPrice,
    buyChest,
    grantBossWeapon,
    grantLevelReward,
    grantPickedCoins,
    freshUid,
    recordDeath,
    equipSkin,
    selectHero,
    battleLoadout,
  };
  if (typeof module !== 'undefined') module.exports = SH.economy;
})(typeof globalThis !== 'undefined' ? globalThis : this);
