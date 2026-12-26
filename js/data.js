'use strict';
(function (root) {
  const SH = (root.SH = root.SH || {});
  const worlds = typeof require !== 'undefined' ? require('./worlds.js') : SH.worlds;
  const levels = typeof require !== 'undefined' ? require('./levels.js') : SH.levels;
  const { WORLDS, BOSSES } = worlds;

  // One level per world: level N is world N's platform climb, then its boss.
  const LEVELS = levels.LEVELS15.map((l) => ({
    index: l.index,
    world: l.world,
    boss: WORLDS[l.world - 1].boss,
    objective: l.objective,
    map: l.map,
  }));

  const RARITIES = [
    { id: 'normal', name: 'Normal', mult: 1.0, weight: 55, color: '#9a9a9a' },
    { id: 'medium', name: 'Medium', mult: 1.1, weight: 25, color: '#5fbf5f' },
    { id: 'rare', name: 'Rare', mult: 1.25, weight: 10, color: '#4a90e2' },
    { id: 'superrare', name: 'Super Rare', mult: 1.45, weight: 5, color: '#2fc4c4' },
    { id: 'epic', name: 'Epic', mult: 1.7, weight: 3, color: '#a45fe0' },
    { id: 'legendary', name: 'Legendary', mult: 2.0, weight: 1.5, color: '#f0a020' },
    { id: 'mythic', name: 'Mythic', mult: 2.4, weight: 0.45, color: '#e04848' },
    { id: 'special', name: 'Special', mult: 3.0, weight: 0.05, color: '#ffd84a' },
  ];

  // Hero/enemy/weapon numbers are tuned with tools/sim.js, which checks that every boss can be beaten with the gear a
  // player has by then (`npm run sim -- --check`).

  const HEROES = [
    {
      id: 'lirel',
      name: 'Lirel',
      cls: 'light',
      hp: 83,
      speed: 260,
      armor: 0,
      ownWeapon: 'bow',
      special: 'arrowRain',
      colors: { body: '#3a9d5d', head: '#f1c9a0', cape: '#1f6b3a' },
    },
    {
      id: 'merlon',
      name: 'Merlon',
      cls: 'medium',
      hp: 86,
      speed: 220,
      armor: 0.04,
      ownWeapon: 'staff',
      special: 'fireball',
      colors: { body: '#5b4bb5', head: '#f1c9a0', cape: '#3a2d85' },
    },
    {
      id: 'bronn',
      name: 'Bronn',
      cls: 'heavy',
      hp: 88,
      speed: 200,
      armor: 0.04,
      ownWeapon: 'sword',
      special: 'shieldCharge',
      colors: { body: '#8a8f99', head: '#e0b88f', cape: '#a83232' },
    },
    // Balance (worlds 1-5): hp, speed and armor stay inside the class order (light hp < medium < heavy, speed the reverse,
    // armor light <= medium <= heavy); the armor values are small because the hp gaps carry the class identity.
    {
      id: 'rix',
      name: 'Rix',
      cls: 'light',
      hp: 84,
      speed: 275,
      armor: 0.02,
      ownWeapon: 'dagger',
      special: 'shadowStep',
      colors: { body: '#3b4a6b', head: '#e8c19a', cape: '#6a2a8a' },
    },
    {
      id: 'alda',
      name: 'Alda',
      cls: 'medium',
      hp: 87,
      speed: 210,
      armor: 0.04,
      ownWeapon: 'spear',
      special: 'whirlwind',
      colors: { body: '#c9822e', head: '#f1c9a0', cape: '#8a3a1a' },
    },
    {
      id: 'grokh',
      name: 'Grokh',
      cls: 'heavy',
      hp: 90,
      speed: 190,
      armor: 0.05,
      ownWeapon: 'axe',
      special: 'groundQuake',
      colors: { body: '#6b7a4a', head: '#c9a07a', cape: '#4a2f1a' },
    },
  ];

  const WEAPONS = [
    // cooldown: seconds between two attacks (the sim steps at 30 fps, so each counts in whole frames). Base damages are
    // close together on purpose: every hero must kill a normal enemy in 3-5 hits (the sim's band), so the weapons
    // differ by cooldown and reach: daggers strike fast and short, the spear is slow-ish with a long reach, the axe
    // slow and heavy.
    { type: 'sword', name: 'Sword', baseDamage: 10.6, reach: 60, ranged: false, cooldown: 0.25 },
    { type: 'bow', name: 'Bow', baseDamage: 9.5, reach: 420, ranged: true, cooldown: 0.26 },
    { type: 'staff', name: 'Staff', baseDamage: 9.4, reach: 320, ranged: true, cooldown: 0.28 },
    { type: 'dagger', name: 'Daggers', baseDamage: 9.7, reach: 50, ranged: false, cooldown: 0.21 },
    { type: 'spear', name: 'Spear', baseDamage: 10.8, reach: 105, ranged: false, cooldown: 0.29 },
    { type: 'axe', name: 'Axe', baseDamage: 12.2, reach: 65, ranged: false, cooldown: 0.33 },
  ];

  const STONE_STATS = [
    { stat: 'damage', base: 0.1 },
    { stat: 'crit', base: 0.05 },
    { stat: 'health', base: 0.1 },
    { stat: 'speed', base: 0.05 },
  ];

  // role: the roster slot a normal enemy fills (see worlds.js); attacks: what its art and AI must telegraph.
  const ENEMIES = [
    { id: 'goblin', name: 'Goblin', role: 'melee', attacks: ['melee'], hp: 30, damage: 25.25, speed: 190, windup: 0.5 },
    { id: 'wolf', name: 'Wolf', role: 'fast', attacks: ['melee'], hp: 30, damage: 11.5, speed: 310, windup: 0.45 },
    { id: 'mushroom', name: 'Mushroom', role: 'ranged', attacks: ['spore'], hp: 29, damage: 5.5, speed: 55, windup: 0.6, ranged: true },
    { id: 'troll', name: 'Troll', role: 'boss', attacks: ['melee', 'slam', 'charge'], hp: 180, damage: 4.5, speed: 350, windup: 0.8 },
    // The golem is slower than the troll and slams from phase 1.
    { id: 'golem', name: 'Golem', role: 'boss', attacks: ['melee', 'slam', 'shockwave'], hp: 180, damage: 5.2, speed: 240, windup: 0.9 },
    // The sorcerer keeps its distance (ranged) and its blink and meteor start in phase 2 (bosses.js); the beast is as
    // fast as the troll and quicker to strike. The sorcerer walks slowly (40 px/s): a melee hero's kill time passes the
    // 90 s limit above ~55 px/s (100+ s at 200), so it holds its ground and blinks. Its danger is the meteor (hits every hero
    // alike) more than the volley (hits melee heroes, who stand where the bolts leave), see bosses.js; the windup is long.
    { id: 'sorcerer', name: 'Sorcerer', role: 'boss', attacks: ['volley', 'meteor'], hp: 180, damage: 5.8, speed: 40, windup: 0.8, ranged: true },
    { id: 'beast', name: 'Beast', role: 'boss', attacks: ['melee', 'pounce', 'charge'], hp: 180, damage: 5.2, speed: 360, windup: 0.6 },
    // The new archetypes (worlds 1-5 tuned): the skeleton is a slightly sturdier, slower-hitting,
    // longer-reaching goblin; the imp a mushroom that blinks away; the bat a lighter, quicker wolf that hovers.
    { id: 'skeleton', name: 'Skeleton', role: 'melee', attacks: ['melee'], hp: 31.5, damage: 26, speed: 185, windup: 0.6 },
    { id: 'imp', name: 'Imp', role: 'ranged', attacks: ['ember'], hp: 28, damage: 4.5, speed: 60, windup: 0.55, ranged: true, blink: true },
    { id: 'bat', name: 'Bat', role: 'fast', attacks: ['melee'], hp: 28, damage: 8.2, speed: 320, windup: 0.45, flying: true },
  ];

  // Log-linear scaling (see docs/superpowers/specs/2026-11-29-fifteen-worlds-design.md): every player upgrade
  // multiplies power by a fixed factor, costs and coins grow by a fixed factor per world, and enemy stats grow
  // by the power an expected player gains per world. These constants are never repeated as literals in rules.
  const ECONOMY = {
    CHEST_PRICE: 120, // world 1; chestPrice(w) grows by COST_GROWTH per world
    MAX_LEVEL: 60, // hero and weapon
    HERO_LEVEL_GROWTH: 1.08, // hero hp and damage per level
    WEAPON_LEVEL_GROWTH: 1.1, // weapon damage per level
    // upgradeCost = round(base * COST_GROWTH^level). The bases make one world's coins pay for exactly LEVELS_PER_WORLD
    // upgrade pairs (coins per world / pair cost = 1): the expected player then sits on 3(w-1) hero and weapon levels in
    // every world, so no world drifts easy or hard (with 70 / 60 the first worlds ran 0.5-1 pair behind and the later
    // ones 2-4 hero levels ahead of their weapons).
    HERO_COST_BASE: 83,
    WEAPON_COST_BASE: 71,
    COST_GROWTH: 1.12,
    LEVELS_PER_WORLD: 3, // expected player upgrade levels gained per world
    WORLD_LEVEL_OFFSET: 0.4, // extra enemy levels per world beyond the first (tunable; 0.1 is about 2 win points)
    COIN_BASE: 40,
    ENEMY_LEVEL_GROWTH: 1.25, // per stage within a world
    BOSS_COIN_MULT: 3,
    BOSS_MIN_RARITY: 2, // boss weapon floor in world 1 (Rare) ...
    BOSS_RARITY_STEP: 3, // ... plus one rarity every 3 worlds ...
    BOSS_RARITY_CAP: 6, // ... up to Mythic
    PITY_THRESHOLD: 10,
    PITY_MIN_RARITY: 4,
    MERCY_STEP: 0.1,
    MERCY_FLOOR: 0.7,
  };

  SH.data = { RARITIES, HEROES, WEAPONS, STONE_STATS, ENEMIES, WORLDS, BOSSES, LEVELS, ECONOMY };
  if (typeof module !== 'undefined') module.exports = SH.data;
})(typeof globalThis !== 'undefined' ? globalThis : this);
