'use strict';
// World, boss and level tables: data only, no dependencies. js/data.js re-exports them.
// A level is addressed everywhere by its global index 1..75: world = ceil(i / 5), stage = (i - 1) % 5 + 1.
// Stage 5 of every world is its boss; stages 1-4 are three waves built from WAVE_TEMPLATE and the world's roster.
// To add a world: one WORLDS row + one BOSSES row (the level rows are generated).
(function (root) {
  const SH = (root.SH = root.SH || {});

  const STAGES_PER_WORLD = 5;
  // Last wave of these stages swaps one melee enemy for the world's `extra` enemy.
  const EXTRA_STAGES = [3, 4];

  // palette: the scenery colours (sky = top / middle / horizon, dirt = top / bottom, flowers = the two kinds, haze = the
  // mist colour over the layer bases, which should sit near the horizon colour). enemyTint / a boss's tint: {color, k}
  // mixes every fill of that enemy toward `color` by k (<= 0.35, so it never hides the red telegraph) or null.
  // roster: the enemy ids filling the melee / fast / ranged slots (and the optional extra), as in the spec's world
  // table; the comment above each row repeats it.
  const WORLDS = [
    {
      id: 1,
      name: 'Dark Forest',
      roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: null },
      boss: 'troll',
      palette: {
        sky: ['#2b2760', '#8a5c9e', '#f2b07a'],
        sunGlow: '#ffe2a0',
        sun: '#fff1c4',
        cloud: 'rgba(255,230,230,0.55)',
        mountain: '#7566ad',
        peak: '#f4ecff',
        haze: '#f4b07a',
        hill: '#183230',
        treeDark: '#1f4440',
        treeLight: '#285550',
        trunk: '#4a3328',
        dirt: ['#6d4a32', '#2e1d17'],
        grass: '#55a645',
        pebble: '#8a7f78',
        flowers: ['#f0d25a', '#e87aa0'],
      },
      enemyTint: null,
    },
    // goblin / bat / mushroom
    {
      id: 2,
      name: 'Sunken Marsh',
      roster: { melee: 'goblin', fast: 'bat', ranged: 'mushroom', extra: null },
      boss: 'marshSnapper',
      palette: {
        sky: ['#3d4f4a', '#7f9a8c', '#c6d4b8'],
        sunGlow: '#e8f0c0',
        sun: '#f4f6dc',
        cloud: 'rgba(225,235,225,0.55)',
        mountain: '#4e6a62',
        peak: '#dfe9dc',
        haze: '#b5c8a8',
        hill: '#1b2614',
        treeDark: '#2c3a1c',
        treeLight: '#44582a',
        trunk: '#3d3020',
        dirt: ['#625a34', '#1f2314'],
        grass: '#92b43c',
        pebble: '#7c8266',
        flowers: ['#e8d86a', '#c47ab0'],
      },
      enemyTint: { color: '#6a8a3a', k: 0.25 },
    },
    // skeleton / bat / imp
    {
      id: 3,
      name: 'Ember Caves',
      roster: { melee: 'skeleton', fast: 'bat', ranged: 'imp', extra: null },
      boss: 'magmaGolem',
      palette: {
        sky: ['#1a0c0e', '#5a1c14', '#d8682a'],
        sunGlow: '#ff7a2a',
        sun: '#ffb25a',
        cloud: 'rgba(120,60,50,0.4)',
        mountain: '#7a4048',
        peak: '#ffa04a',
        haze: '#d0581e',
        hill: '#0a0506',
        treeDark: '#140a0c',
        treeLight: '#2a1418',
        trunk: '#2a1a1a',
        dirt: ['#5a3a34', '#140c0e'],
        grass: '#e8761e',
        pebble: '#6a5a5c',
        flowers: ['#ffb43a', '#ff6a2a'],
      },
      enemyTint: { color: '#e0603a', k: 0.2 },
    },
    // goblin / wolf / imp
    {
      id: 4,
      name: 'Frost Peaks',
      roster: { melee: 'goblin', fast: 'wolf', ranged: 'imp', extra: null },
      boss: 'frostWitch',
      palette: {
        sky: ['#4a78b8', '#9cc4e4', '#e4f0f8'],
        sunGlow: '#ffffff',
        sun: '#fffdf0',
        cloud: 'rgba(255,255,255,0.6)',
        mountain: '#5d7fa8',
        peak: '#ffffff',
        haze: '#dcecf6',
        hill: '#1f3a52',
        treeDark: '#1c3a4c',
        treeLight: '#3a6478',
        trunk: '#4a3a30',
        dirt: ['#9fb2c4', '#4a5a70'],
        grass: '#f4f8ff',
        pebble: '#7a8aa0',
        flowers: ['#8ad4ff', '#c8b4ff'],
      },
      enemyTint: { color: '#a8d8ff', k: 0.25 },
    },
    // skeleton / wolf / mushroom
    {
      id: 5,
      name: 'Golden Dunes',
      roster: { melee: 'skeleton', fast: 'wolf', ranged: 'mushroom', extra: null },
      boss: 'duneLion',
      palette: {
        sky: ['#d8742a', '#f2a83a', '#fde39a'],
        sunGlow: '#fff2b0',
        sun: '#fffbe0',
        cloud: 'rgba(255,240,200,0.5)',
        mountain: '#a85c2a',
        peak: '#f6d890',
        haze: '#fbd890',
        hill: '#7a4420',
        treeDark: '#3a5a22',
        treeLight: '#5a8a3a',
        trunk: '#6a4a28',
        dirt: ['#c89a58', '#8a5a30'],
        grass: '#f0d890',
        pebble: '#8a6a4a',
        flowers: ['#e84a3a', '#fff0c0'],
      },
      enemyTint: { color: '#e8b050', k: 0.25 },
    },
    // skeleton / bat / mushroom (+imp)
    {
      id: 6,
      name: 'Crystal Mines',
      roster: { melee: 'skeleton', fast: 'bat', ranged: 'mushroom', extra: 'imp' },
      boss: 'crystalGolem',
      palette: {
        sky: ['#1a1060', '#4a2aa0', '#3a8ad8'],
        sunGlow: '#6ae4ff',
        sun: '#c8f6ff',
        cloud: 'rgba(140,180,255,0.3)',
        mountain: '#7a6ad8',
        peak: '#7af4ff',
        haze: '#4a9ae8',
        hill: '#0c0c2a',
        treeDark: '#1d4a7a',
        treeLight: '#2a8aa8',
        trunk: '#2a2a60',
        dirt: ['#4a3e8a', '#14123a'],
        grass: '#38d8c8',
        pebble: '#7a88c8',
        flowers: ['#7af4ff', '#ff7ae0'],
      },
      enemyTint: { color: '#4ae0e8', k: 0.22 },
    },
    // goblin / wolf / imp (+bat)
    {
      id: 7,
      name: 'Storm Cliffs',
      roster: { melee: 'goblin', fast: 'wolf', ranged: 'imp', extra: 'bat' },
      boss: 'stormCaller',
      palette: {
        sky: ['#2a3040', '#5a6a82', '#98a6ba'],
        sunGlow: '#c8d4e8',
        sun: '#e8eef8',
        cloud: 'rgba(60,70,90,0.55)',
        mountain: '#3a4256',
        peak: '#a8b8d0',
        haze: '#8898b0',
        hill: '#0c0e14',
        treeDark: '#12241e',
        treeLight: '#1e3a30',
        trunk: '#3a2e26',
        dirt: ['#54545c', '#22222a'],
        grass: '#6a8a58',
        pebble: '#8a909c',
        flowers: ['#c8d0e0', '#8ab4e8'],
      },
      enemyTint: { color: '#7a8aa8', k: 0.25 },
    },
    // skeleton / bat / imp (+goblin)
    {
      id: 8,
      name: 'Moonlit Graveyard',
      roster: { melee: 'skeleton', fast: 'bat', ranged: 'imp', extra: 'goblin' },
      boss: 'graveTroll',
      palette: {
        sky: ['#070a1e', '#141c46', '#3c5090'],
        sunGlow: '#b8c8f0',
        sun: '#f4f6ff',
        cloud: 'rgba(160,170,210,0.3)',
        mountain: '#2c3a78',
        peak: '#8a9ed0',
        haze: '#3c5090',
        hill: '#0a0e22',
        treeDark: '#0c1a22',
        treeLight: '#16303a',
        trunk: '#2a2430',
        dirt: ['#3a4058', '#10121e'],
        grass: '#5aa88a',
        pebble: '#8a90a8',
        flowers: ['#e8e8f8', '#a47ae0'],
      },
      enemyTint: { color: '#8a9ad0', k: 0.25 },
    },
    // goblin / wolf / mushroom (+skeleton)
    {
      id: 9,
      name: 'Jungle Ruins',
      roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: 'skeleton' },
      boss: 'thunderApe',
      palette: {
        sky: ['#1c5a3a', '#4a9a58', '#c8d878'],
        sunGlow: '#f4f0a0',
        sun: '#fffbd0',
        cloud: 'rgba(230,250,200,0.45)',
        mountain: '#a08a4a',
        peak: '#e8d8a0',
        haze: '#b8d070',
        hill: '#0f3020',
        treeDark: '#1a5a2a',
        treeLight: '#2a8038',
        trunk: '#5a3a20',
        dirt: ['#7a4a22', '#331e10'],
        grass: '#7acc3a',
        pebble: '#a09070',
        flowers: ['#ff7a3a', '#ff4a8a'],
      },
      enemyTint: { color: '#4aa84a', k: 0.25 },
    },
    // skeleton / bat / mushroom (+wolf)
    {
      id: 10,
      name: 'Coral Depths',
      roster: { melee: 'skeleton', fast: 'bat', ranged: 'mushroom', extra: 'wolf' },
      boss: 'coralColossus',
      palette: {
        sky: ['#06304a', '#0e6a86', '#3ab4b8'],
        sunGlow: '#a8f4f0',
        sun: '#e0fffa',
        cloud: 'rgba(180,255,250,0.28)',
        mountain: '#c05a84',
        peak: '#ffd0dc',
        haze: '#4ac4c0',
        hill: '#04202e',
        treeDark: '#1a6a4a',
        treeLight: '#2a9a64',
        trunk: '#1a4a40',
        dirt: ['#c8b890', '#5a5a58'],
        grass: '#ff8aa8',
        pebble: '#e0d0b8',
        flowers: ['#ffb0c8', '#ffe86a'],
      },
      enemyTint: { color: '#3ab8c0', k: 0.25 },
    },
    // goblin / bat / imp (+wolf)
    {
      id: 11,
      name: 'Cloud Kingdom',
      roster: { melee: 'goblin', fast: 'bat', ranged: 'imp', extra: 'wolf' },
      boss: 'skyQueen',
      palette: {
        sky: ['#5a9ae8', '#a8d0f8', '#fff4e0'],
        sunGlow: '#fff0b0',
        sun: '#fffbe6',
        cloud: 'rgba(255,255,255,0.7)',
        mountain: '#7a94d0',
        peak: '#fff4d0',
        haze: '#fff0d0',
        hill: '#6a8ac8',
        treeDark: '#d8b050',
        treeLight: '#f0d078',
        trunk: '#8a6a30',
        dirt: ['#f0f4ff', '#a8b8e0'],
        grass: '#f0c850',
        pebble: '#c0cce8',
        flowers: ['#ffd84a', '#ff9ac0'],
      },
      enemyTint: { color: '#f8e0a0', k: 0.22 },
    },
    // skeleton / wolf / imp (+mushroom)
    {
      id: 12,
      name: 'Clockwork Tower',
      roster: { melee: 'skeleton', fast: 'wolf', ranged: 'imp', extra: 'mushroom' },
      boss: 'clockworkTitan',
      palette: {
        sky: ['#1c1814', '#6a5238', '#a8783a'],
        sunGlow: '#ffc060',
        sun: '#ffe0a0',
        cloud: 'rgba(180,150,110,0.4)',
        mountain: '#2e2824',
        peak: '#d8a050',
        haze: '#b88848',
        hill: '#14100c',
        treeDark: '#7a4a24',
        treeLight: '#a86a34',
        trunk: '#2a2420',
        dirt: ['#4a4038', '#1c1814'],
        grass: '#c89a3a',
        pebble: '#8a7a6a',
        flowers: ['#e8c050', '#d8683a'],
      },
      enemyTint: { color: '#c8903a', k: 0.25 },
    },
    // goblin / wolf / mushroom (+imp)
    {
      id: 13,
      name: 'Bramble Keep',
      roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: 'imp' },
      boss: 'brambleKing',
      palette: {
        sky: ['#4a0a2a', '#c8305e', '#ff8a70'],
        sunGlow: '#ffc8c0',
        sun: '#ffe4dc',
        cloud: 'rgba(255,200,220,0.5)',
        mountain: '#5a2a58',
        peak: '#f4b8c8',
        haze: '#f88a7a',
        hill: '#0c2018',
        treeDark: '#143a24',
        treeLight: '#245a30',
        trunk: '#3a1a20',
        dirt: ['#4a2a30', '#1c1014'],
        grass: '#58a83c',
        pebble: '#8a6a70',
        flowers: ['#ff4a7a', '#ffb0c8'],
      },
      enemyTint: { color: '#d84a78', k: 0.22 },
    },
    // skeleton / bat / imp (+wolf)
    {
      id: 14,
      name: 'Volcano Heart',
      roster: { melee: 'skeleton', fast: 'bat', ranged: 'imp', extra: 'wolf' },
      boss: 'lavaHound',
      palette: {
        sky: ['#060204', '#3a0612', '#d01818'],
        sunGlow: '#ff3a10',
        sun: '#ffe060',
        cloud: 'rgba(40,20,20,0.6)',
        mountain: '#1c1214',
        peak: '#ff6a1a',
        haze: '#e0481a',
        hill: '#030102',
        treeDark: '#6a2616',
        treeLight: '#8a3418',
        trunk: '#1a0c0c',
        dirt: ['#40201a', '#0e0606'],
        grass: '#ffc02a',
        pebble: '#6a4a44',
        flowers: ['#ff7a1a', '#ffe060'],
      },
      enemyTint: { color: '#ff4a1a', k: 0.25 },
    },
    // skeleton / wolf / imp (+bat)
    {
      id: 15,
      name: 'Shadow Citadel',
      roster: { melee: 'skeleton', fast: 'wolf', ranged: 'imp', extra: 'bat' },
      boss: 'shadowLord',
      palette: {
        sky: ['#08040f', '#2a1050', '#8a2a8a'],
        sunGlow: '#ff4ad8',
        sun: '#ffb0f0',
        cloud: 'rgba(120,60,160,0.35)',
        mountain: '#58308a',
        peak: '#ff6ae8',
        haze: '#a03aa0',
        hill: '#0a0414',
        treeDark: '#1a0c2a',
        treeLight: '#30164a',
        trunk: '#2a1030',
        dirt: ['#3a2a4c', '#0e0816'],
        grass: '#d82ac0',
        pebble: '#6a5a80',
        flowers: ['#ff4ad8', '#7af0ff'],
      },
      enemyTint: { color: '#a83ae0', k: 0.28 },
    },
  ];

  // Same order as WORLDS. archetype: which boss AI and art (an ENEMIES id with role 'boss'). Twists: speedMult
  // (walking speed), cooldownMult (its attack cooldowns; ENEMY_COOLDOWN x mult stays >= 0.8 s), hpMult (0.8-1.25,
  // tuning only), summon ({enemy, count} arrive at each phase change and vanish with the boss) or null.
  // The balance sim set every twist (the spec table lists them); tests/data.test.js TUNED_TWISTS must match.
  const bossRow = (id, name, archetype, tint, twist) =>
    Object.assign({ id, name, archetype, tint, speedMult: 1, cooldownMult: 1, hpMult: 1, summon: null }, twist);
  const hue = (color, k = 0.3) => ({ color, k });
  const BOSSES = [
    bossRow('troll', 'Ancient Troll', 'troll', null, { speedMult: 1.4, hpMult: 0.99 }),
    bossRow('marshSnapper', 'Marsh Snapper', 'beast', hue('#3a8a4a'), { hpMult: 0.9 }),
    bossRow('magmaGolem', 'Magma Golem', 'golem', hue('#ff6a1a')),
    bossRow('frostWitch', 'Frost Witch', 'sorcerer', hue('#7ac8ff'), { hpMult: 0.95 }),
    bossRow('duneLion', 'Dune Lion', 'beast', hue('#e8a030'), { speedMult: 1.075 }),
    bossRow('crystalGolem', 'Crystal Golem', 'golem', hue('#3ae0f0'), { hpMult: 0.95, summon: { enemy: 'bat', count: 1 } }),
    bossRow('stormCaller', 'Storm Caller', 'sorcerer', hue('#6a7ac8'), { hpMult: 0.95 }),
    bossRow('graveTroll', 'Grave Troll', 'troll', hue('#8a7ab8'), { speedMult: 0.9, cooldownMult: 1.3, summon: { enemy: 'skeleton', count: 1 } }),
    bossRow('thunderApe', 'Thunder Ape', 'beast', hue('#c8b02a'), { speedMult: 1.2 }),
    bossRow('coralColossus', 'Coral Colossus', 'golem', hue('#e8607a'), { hpMult: 0.95, summon: { enemy: 'wolf', count: 1 } }),
    bossRow('skyQueen', 'Sky Queen', 'sorcerer', hue('#f0d050'), { hpMult: 0.85, summon: { enemy: 'bat', count: 3 } }),
    bossRow('clockworkTitan', 'Clockwork Titan', 'golem', hue('#c88030'), { cooldownMult: 0.85, hpMult: 0.95 }),
    bossRow('brambleKing', 'Bramble King', 'troll', hue('#c83a6a'), { speedMult: 0.9, hpMult: 0.88, summon: { enemy: 'goblin', count: 1 } }),
    bossRow('lavaHound', 'Lava Hound', 'beast', hue('#ff3a1a', 0.33), { hpMult: 0.95 }),
    bossRow('shadowLord', 'Shadow Lord', 'sorcerer', hue('#9a2ae0', 0.33), { cooldownMult: 1.4, hpMult: 0.9, summon: { enemy: 'imp', count: 1 } }),
  ];

  // Stages 1-4 as tuned on all fifteen worlds, with each enemy replaced by its roster slot.
  const slot = (name, count) => ({ slot: name, count });
  const WAVE_TEMPLATE = [
    [
      [slot('melee', 4)],
      [slot('melee', 6), slot('fast', 2), slot('ranged', 2)],
      [slot('melee', 2), slot('fast', 1), slot('ranged', 7)],
    ],
    [
      [slot('melee', 2)],
      [slot('melee', 4), slot('fast', 2), slot('ranged', 2)],
      [slot('melee', 2), slot('fast', 2), slot('ranged', 1)],
    ],
    [
      [slot('melee', 1)],
      [slot('melee', 3), slot('fast', 2)],
      [slot('melee', 2), slot('fast', 1), slot('ranged', 1)],
    ],
    [
      [slot('melee', 1)],
      [slot('melee', 2), slot('fast', 2), slot('ranged', 1)],
      [slot('melee', 1), slot('fast', 3)],
    ],
  ];

  function stageWaves(world, stage) {
    const template = WAVE_TEMPLATE[stage - 1];
    return template.map((wave, w) => {
      const groups = wave.map((g) => ({ enemy: world.roster[g.slot], count: g.count }));
      if (world.roster.extra && EXTRA_STAGES.includes(stage) && w === template.length - 1) {
        const melee = groups.find((g, i) => wave[i].slot === 'melee');
        melee.count -= 1;
        groups.push({ enemy: world.roster.extra, count: 1 });
        return groups.filter((g) => g.count > 0);
      }
      return groups;
    });
  }

  function buildLevels(worlds) {
    const levels = [];
    worlds.forEach((world, wi) => {
      for (let stage = 1; stage <= STAGES_PER_WORLD; stage++) {
        const level = { index: wi * STAGES_PER_WORLD + stage, world: wi + 1, stage };
        if (stage === STAGES_PER_WORLD) {
          level.waves = [];
          level.boss = world.boss;
        } else {
          level.waves = stageWaves(world, stage);
        }
        levels.push(level);
      }
    });
    return levels;
  }

  const LEVELS = buildLevels(WORLDS);

  SH.worlds = { WORLDS, BOSSES, WAVE_TEMPLATE, LEVELS, buildLevels };
  if (typeof module !== 'undefined') module.exports = SH.worlds;
})(typeof globalThis !== 'undefined' ? globalThis : this);
