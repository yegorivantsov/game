'use strict';
(function (root) {
  const SH = (root.SH = root.SH || {});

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
  ];

  const WEAPONS = [
    { type: 'sword', name: 'Sword', baseDamage: 10.5, reach: 60, ranged: false },
    { type: 'bow', name: 'Bow', baseDamage: 9.2, reach: 420, ranged: true },
    { type: 'staff', name: 'Staff', baseDamage: 8.5, reach: 320, ranged: true },
  ];

  const STONE_STATS = [
    { stat: 'damage', base: 0.1 },
    { stat: 'crit', base: 0.05 },
    { stat: 'health', base: 0.1 },
    { stat: 'speed', base: 0.05 },
  ];

  const ENEMIES = [
    { id: 'goblin', name: 'Goblin', hp: 34, damage: 33, speed: 220, windup: 0.5 },
    { id: 'wolf', name: 'Wolf', hp: 25, damage: 10.5, speed: 280, windup: 0.45 },
    { id: 'mushroom', name: 'Mushroom', hp: 26, damage: 4.5, speed: 50, windup: 0.6, ranged: true },
    { id: 'troll', name: 'Troll', hp: 204, damage: 5.5, speed: 350, windup: 0.8 },
  ];

  const LEVELS = [
    {
      world: 1,
      index: 1,
      waves: [
        [{ enemy: 'goblin', count: 4 }],
        [
          { enemy: 'goblin', count: 5 },
          { enemy: 'wolf', count: 1 },
        ],
        [
          { enemy: 'goblin', count: 5 },
          { enemy: 'wolf', count: 1 },
          { enemy: 'mushroom', count: 1 },
        ],
      ],
    },
    {
      world: 1,
      index: 2,
      waves: [
        [{ enemy: 'goblin', count: 2 }],
        [
          { enemy: 'goblin', count: 3 },
          { enemy: 'wolf', count: 2 },
          { enemy: 'mushroom', count: 1 },
        ],
        [
          { enemy: 'goblin', count: 3 },
          { enemy: 'wolf', count: 2 },
          { enemy: 'mushroom', count: 2 },
        ],
      ],
    },
    {
      world: 1,
      index: 3,
      waves: [
        [{ enemy: 'goblin', count: 1 }],
        [
          { enemy: 'goblin', count: 2 },
          { enemy: 'wolf', count: 2 },
          { enemy: 'mushroom', count: 3 },
        ],
        [
          { enemy: 'goblin', count: 2 },
          { enemy: 'wolf', count: 2 },
          { enemy: 'mushroom', count: 4 },
        ],
      ],
    },
    {
      world: 1,
      index: 4,
      waves: [
        [{ enemy: 'goblin', count: 2 }],
        [
          { enemy: 'goblin', count: 2 },
          { enemy: 'wolf', count: 2 },
          { enemy: 'mushroom', count: 1 },
        ],
        [
          { enemy: 'goblin', count: 2 },
          { enemy: 'wolf', count: 2 },
          { enemy: 'mushroom', count: 1 },
        ],
      ],
    },
    { world: 1, index: 5, waves: [], boss: 'troll' },
  ];

  const ECONOMY = {
    CHEST_PRICE: 120,
    MAX_LEVEL: 10,
    HERO_LEVEL_SCALE: 0.08,
    PITY_THRESHOLD: 10,
    PITY_MIN_RARITY: 4,
    BOSS_MIN_RARITY: 2,
    MERCY_STEP: 0.1,
    MERCY_FLOOR: 0.7,
    ENEMY_LEVEL_GROWTH: 1.25,
    WORLD2_MULT: 2.2,
    BOSS_COIN_MULT: 3,
  };

  SH.data = { RARITIES, HEROES, WEAPONS, STONE_STATS, ENEMIES, LEVELS, ECONOMY };
  if (typeof module !== 'undefined') module.exports = SH.data;
})(typeof globalThis !== 'undefined' ? globalThis : this);
