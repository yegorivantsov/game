'use strict';
(function (root) {
  const SH = (root.SH = root.SH || {});
  const data = typeof require !== 'undefined' ? require('./data.js') : SH.data;
  const { RARITIES, STONE_STATS, WORLDS, ECONOMY } = data;

  const MAX_LEVEL = ECONOMY.MAX_LEVEL;
  const STAGES_PER_WORLD = 5; // a level pays what these five stages of its world paid before there was one level
  const LEVEL_COUNT = WORLDS.length; // level N is world N
  // The boss is scaled between the second and third of the five old stages: it is met before its level has paid anything,
  // and tools/sim.js (kid-level bot) must still win at least half of its fights.
  const BOSS_STAGE = 2.5;

  // ---------- level index math: level 1..15 is world 1..15 ----------

  const isInt = (v) => Number.isInteger(v);

  function worldOf(i) {
    return isInt(i) && i >= 1 && i <= LEVEL_COUNT ? i : null;
  }

  function rarityMult(r) {
    return RARITIES[r].mult;
  }

  function socketCount(r) {
    return 1 + Math.floor(r / 2);
  }

  function heroLevelMult(level) {
    return Math.pow(ECONOMY.HERO_LEVEL_GROWTH, level);
  }

  function attackDamage(base, rarity, weaponLevel, stoneBonusValue) {
    return (
      base * rarityMult(rarity) * Math.pow(ECONOMY.WEAPON_LEVEL_GROWTH, weaponLevel) * (1 + stoneBonusValue)
    );
  }

  function stoneBonus(stones, stat) {
    const entry = STONE_STATS.find((s) => s.stat === stat);
    if (!entry) return 0;
    let sum = 0;
    for (const stone of stones) {
      if (stone.stat === stat) sum += entry.base * rarityMult(stone.rarity);
    }
    return sum;
  }

  // Boss weapon rarity floor: Rare in worlds 1-3, one step up every 3 worlds, capped at Mythic.
  function bossMinRarity(world) {
    const steps = Math.floor((world - 1) / ECONOMY.BOSS_RARITY_STEP);
    return Math.min(ECONOMY.BOSS_RARITY_CAP, ECONOMY.BOSS_MIN_RARITY + steps);
  }

  // The weapon rarity an expected player holds when entering `world`: the previous world's boss floor.
  function expectedRarity(world) {
    return world <= 1 ? 0 : bossMinRarity(world - 1);
  }

  // Player upgrade levels the enemies of `world` are scaled by.
  function enemyWorldLevels(world) {
    return world <= 1 ? 0 : ECONOMY.LEVELS_PER_WORLD * (world - 1) + ECONOMY.WORLD_LEVEL_OFFSET;
  }

  function recommendedHeroLevel(world) {
    return ECONOMY.LEVELS_PER_WORLD * (world - 1);
  }

  // hp grows by hero level x weapon level (the player's power per upgrade level pair) and by the expected
  // weapon rarity; damage only by the hero level, so hits stay survivable.
  function enemyStats(def, stage, world) {
    const k = Math.pow(ECONOMY.ENEMY_LEVEL_GROWTH, stage - 1);
    const e = enemyWorldLevels(world);
    const power = Math.pow(ECONOMY.HERO_LEVEL_GROWTH * ECONOMY.WEAPON_LEVEL_GROWTH, e);
    return {
      hp: def.hp * k * power * rarityMult(expectedRarity(world)),
      damage: def.damage * k * Math.pow(ECONOMY.HERO_LEVEL_GROWTH, e),
    };
  }

  function mercyMultiplier(deaths) {
    const n = Number.isFinite(deaths) && deaths > 0 ? deaths : 0; // junk or negative input counts as no deaths
    return Math.max(ECONOMY.MERCY_FLOOR, 1 - ECONOMY.MERCY_STEP * n);
  }

  // rng() returns [0, 1). pity = chests opened since the last Epic+.
  // A pity-forced or minRarity roll is drawn from the tail of the table starting at that rarity.
  function rollChest(rng, pity, minRarity) {
    let min = minRarity || 0;
    if (pity >= ECONOMY.PITY_THRESHOLD) min = Math.max(min, ECONOMY.PITY_MIN_RARITY);
    let lo = 0;
    for (let i = 0; i < min; i++) lo += RARITIES[i].weight;
    let total = 0;
    for (const r of RARITIES) total += r.weight;
    const roll = lo + rng() * (total - lo);
    let acc = 0;
    let rarity = RARITIES.length - 1;
    for (let i = 0; i < RARITIES.length; i++) {
      acc += RARITIES[i].weight;
      if (roll < acc) {
        rarity = i;
        break;
      }
    }
    rarity = Math.max(rarity, min);
    return { rarity, pity: rarity >= ECONOMY.PITY_MIN_RARITY ? 0 : pity + 1 };
  }

  function upgradeCost(level, kind) {
    const base = kind === 'hero' ? ECONOMY.HERO_COST_BASE : ECONOMY.WEAPON_COST_BASE;
    return Math.round(base * Math.pow(ECONOMY.COST_GROWTH, level));
  }

  // Coins and chest prices grow by COST_GROWTH for every LEVELS_PER_WORLD upgrade levels a world is ahead.
  function coinWorldMult(world) {
    return Math.pow(ECONOMY.COST_GROWTH, ECONOMY.LEVELS_PER_WORLD * (world - 1));
  }

  function levelCoins(stage, world) {
    const bossMult = stage === STAGES_PER_WORLD ? ECONOMY.BOSS_COIN_MULT : 1;
    const stageMult = Math.pow(ECONOMY.ENEMY_LEVEL_GROWTH, stage - 1);
    return Math.round(ECONOMY.COIN_BASE * stageMult * coinWorldMult(world) * bossMult);
  }

  // What beating a level's boss pays.
  function worldReward(world) {
    let sum = 0;
    for (let stage = 1; stage <= STAGES_PER_WORLD; stage++) sum += levelCoins(stage, world);
    return sum;
  }

  // The coins found on the climb: a small extra, a tenth of the first stage's pay each.
  function pickupCoins(count, world) {
    return count > 0 ? count * Math.round(levelCoins(1, world) / 10) : 0;
  }

  function chestPrice(world) {
    return Math.round(ECONOMY.CHEST_PRICE * coinWorldMult(world));
  }

  SH.rules = {
    MAX_LEVEL,
    STAGES_PER_WORLD,
    BOSS_STAGE,
    worldOf,
    rarityMult,
    socketCount,
    heroLevelMult,
    attackDamage,
    stoneBonus,
    bossMinRarity,
    expectedRarity,
    enemyWorldLevels,
    recommendedHeroLevel,
    enemyStats,
    mercyMultiplier,
    rollChest,
    upgradeCost,
    coinWorldMult,
    levelCoins,
    worldReward,
    pickupCoins,
    chestPrice,
  };
  if (typeof module !== 'undefined') module.exports = SH.rules;
})(typeof globalThis !== 'undefined' ? globalThis : this);
