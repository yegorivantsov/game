'use strict';
(function (root) {
  const SH = (root.SH = root.SH || {});
  const worlds = typeof require !== 'undefined' ? require('./worlds.js') : SH.worlds;
  const { WORLDS, BOSSES, LEVELS } = worlds;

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

  // Hero/enemy/weapon numbers and wave sizes are tuned with the balance simulator (tools/sim.js).
  const HEROES = [
    {
      id: 'lirel',
      name: 'Lirel',
      cls: 'light',
      hp: 76,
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
      hp: 80,
      speed: 220,
      armor: 0.1,
      ownWeapon: 'staff',
      special: 'fireball',
      colors: { body: '#5b4bb5', head: '#f1c9a0', cape: '#3a2d85' },
    },
    {
      id: 'bronn',
      name: 'Bronn',
      cls: 'heavy',
      hp: 86,
      speed: 180,
      armor: 0.11,
      ownWeapon: 'sword',
      special: 'shieldCharge',
      colors: { body: '#8a8f99', head: '#e0b88f', cape: '#a83232' },
    },
    // Rix, Alda and Grokh: provisional numbers inside the class order (light hp < medium < heavy, speed the reverse,
    // armor light <= medium <= heavy), tuned in the balance tasks.
    {
      id: 'rix',
      name: 'Rix',
      cls: 'light',
      hp: 74,
      speed: 275,
      armor: 0,
      ownWeapon: 'dagger',
      special: 'shadowStep',
      colors: { body: '#3b4a6b', head: '#e8c19a', cape: '#6a2a8a' },
    },
    {
      id: 'alda',
      name: 'Alda',
      cls: 'medium',
      hp: 83,
      speed: 210,
      armor: 0.1,
      ownWeapon: 'spear',
      special: 'whirlwind',
      colors: { body: '#c9822e', head: '#f1c9a0', cape: '#8a3a1a' },
    },
    {
      id: 'grokh',
      name: 'Grokh',
      cls: 'heavy',
      hp: 88,
      speed: 160,
      armor: 0.12,
      ownWeapon: 'axe',
      special: 'groundQuake',
      colors: { body: '#6b7a4a', head: '#c9a07a', cape: '#4a2f1a' },
    },
  ];

  const WEAPONS = [
    // cooldown: seconds between two attacks. The new types' base damage is provisional (balance tasks): daggers strike
    // fast and short (the dagger is strong per second to make up for Rix's reach and hp), the spear is slow-ish with a
    // long reach, the axe slow and heavy.
    { type: 'sword', name: 'Sword', baseDamage: 10.5, reach: 60, ranged: false, cooldown: 0.28 },
    { type: 'bow', name: 'Bow', baseDamage: 9.2, reach: 420, ranged: true, cooldown: 0.28 },
    { type: 'staff', name: 'Staff', baseDamage: 8.5, reach: 320, ranged: true, cooldown: 0.28 },
    { type: 'dagger', name: 'Daggers', baseDamage: 9.5, reach: 50, ranged: false, cooldown: 0.2 },
    { type: 'spear', name: 'Spear', baseDamage: 11.2, reach: 105, ranged: false, cooldown: 0.32 },
    { type: 'axe', name: 'Axe', baseDamage: 13.5, reach: 65, ranged: false, cooldown: 0.42 },
  ];

  const STONE_STATS = [
    { stat: 'damage', base: 0.1 },
    { stat: 'crit', base: 0.05 },
    { stat: 'health', base: 0.1 },
    { stat: 'speed', base: 0.05 },
  ];

  // role: the roster slot a normal enemy fills (see worlds.js); attacks: what its art and AI must telegraph.
  const ENEMIES = [
    { id: 'goblin', name: 'Goblin', role: 'melee', attacks: ['melee'], hp: 34, damage: 33, speed: 220, windup: 0.5 },
    { id: 'wolf', name: 'Wolf', role: 'fast', attacks: ['melee'], hp: 25, damage: 10.5, speed: 280, windup: 0.45 },
    { id: 'mushroom', name: 'Mushroom', role: 'ranged', attacks: ['spore'], hp: 26, damage: 4.5, speed: 50, windup: 0.6, ranged: true },
    { id: 'troll', name: 'Troll', role: 'boss', attacks: ['melee', 'slam', 'charge'], hp: 204, damage: 5.5, speed: 350, windup: 0.8 },
    // The golem is slower than the troll and slams from phase 1; its numbers are provisional until the balance tasks.
    { id: 'golem', name: 'Golem', role: 'boss', attacks: ['melee', 'slam', 'shockwave'], hp: 204, damage: 5.5, speed: 240, windup: 0.9 },
    // The sorcerer keeps its distance (ranged) and its blink and meteor start in phase 2 (bosses.js); the beast is as
    // fast as the troll and quicker to strike. Provisional numbers until the balance tasks.
    { id: 'sorcerer', name: 'Sorcerer', role: 'boss', attacks: ['volley', 'meteor'], hp: 204, damage: 5.5, speed: 200, windup: 0.7, ranged: true },
    { id: 'beast', name: 'Beast', role: 'boss', attacks: ['melee', 'pounce', 'charge'], hp: 204, damage: 5.5, speed: 360, windup: 0.6 },
    // Provisional stats for the new archetypes (tuned in the balance tasks): the skeleton is a sturdier, slower,
    // longer-reaching goblin; the imp a mushroom that blinks away; the bat a lighter, quicker wolf that hovers.
    { id: 'skeleton', name: 'Skeleton', role: 'melee', attacks: ['melee'], hp: 46, damage: 33, speed: 170, windup: 0.6 },
    { id: 'imp', name: 'Imp', role: 'ranged', attacks: ['ember'], hp: 22, damage: 4.5, speed: 90, windup: 0.55, ranged: true, blink: true },
    { id: 'bat', name: 'Bat', role: 'fast', attacks: ['melee'], hp: 20, damage: 9.5, speed: 300, windup: 0.45, flying: true },
  ];

  // Log-linear scaling (see docs/superpowers/specs/2026-11-29-fifteen-worlds-design.md): every player upgrade
  // multiplies power by a fixed factor, costs and coins grow by a fixed factor per world, and enemy stats grow
  // by the power an expected player gains per world. These constants are never repeated as literals in rules.
  const ECONOMY = {
    CHEST_PRICE: 120, // world 1; chestPrice(w) grows by COST_GROWTH per world
    MAX_LEVEL: 60, // hero and weapon
    HERO_LEVEL_GROWTH: 1.08, // hero hp and damage per level
    WEAPON_LEVEL_GROWTH: 1.1, // weapon damage per level
    HERO_COST_BASE: 70, // upgradeCost = round(base * COST_GROWTH^level)
    WEAPON_COST_BASE: 60,
    COST_GROWTH: 1.12,
    LEVELS_PER_WORLD: 3, // expected player upgrade levels gained per world
    WORLD_LEVEL_OFFSET: 1, // extra enemy levels per world beyond the first (tunable)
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
