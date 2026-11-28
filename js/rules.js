'use strict';
(function (root) {
  const SH = (root.SH = root.SH || {});
  const data = typeof require !== 'undefined' ? require('./data.js') : SH.data;
  const { RARITIES, STONE_STATS, ECONOMY } = data;

  const MAX_LEVEL = ECONOMY.MAX_LEVEL;
  const BOSS_LEVEL_INDEX = 5;

  function rarityMult(r) {
    return RARITIES[r].mult;
  }

  function socketCount(r) {
    return 1 + Math.floor(r / 2);
  }

  function attackDamage(base, rarity, weaponLevel, stoneBonusValue) {
    return base * rarityMult(rarity) * (1 + 0.1 * weaponLevel) * (1 + stoneBonusValue);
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

  function enemyStats(def, levelIndex, world) {
    const worldMult = world === 2 ? ECONOMY.WORLD2_MULT : 1;
    const k = Math.pow(ECONOMY.ENEMY_LEVEL_GROWTH, levelIndex - 1) * worldMult;
    return { hp: def.hp * k, damage: def.damage * k };
  }

  function mercyMultiplier(deaths) {
    return Math.max(ECONOMY.MERCY_FLOOR, 1 - ECONOMY.MERCY_STEP * deaths);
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
    return Math.round((kind === 'hero' ? 30 : 25) * Math.pow(1.35, level));
  }

  function levelCoins(levelIndex, world) {
    const worldMult = world === 2 ? ECONOMY.WORLD2_MULT : 1;
    const bossMult = levelIndex === BOSS_LEVEL_INDEX ? ECONOMY.BOSS_COIN_MULT : 1;
    return Math.round(40 * Math.pow(ECONOMY.ENEMY_LEVEL_GROWTH, levelIndex - 1) * worldMult * bossMult);
  }

  SH.rules = {
    MAX_LEVEL,
    rarityMult,
    socketCount,
    attackDamage,
    stoneBonus,
    enemyStats,
    mercyMultiplier,
    rollChest,
    upgradeCost,
    levelCoins,
  };
  if (typeof module !== 'undefined') module.exports = SH.rules;
})(typeof globalThis !== 'undefined' ? globalThis : this);
