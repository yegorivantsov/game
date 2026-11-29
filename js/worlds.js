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

  // Rosters name the enemies that exist today. The design (skeleton / bat / imp) is mapped
  // skeleton -> goblin, bat -> wolf, imp -> mushroom until those archetypes land (see each row's comment).
  const WORLDS = [
    { id: 1, name: 'Dark Forest', roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: null }, boss: 'troll' },
    // goblin / bat / mushroom
    { id: 2, name: 'Sunken Marsh', roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: null }, boss: 'marshSnapper' },
    // skeleton / bat / imp
    { id: 3, name: 'Ember Caves', roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: null }, boss: 'magmaGolem' },
    // goblin / wolf / imp
    { id: 4, name: 'Frost Peaks', roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: null }, boss: 'frostWitch' },
    // skeleton / wolf / mushroom
    { id: 5, name: 'Golden Dunes', roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: null }, boss: 'duneLion' },
    // skeleton / bat / mushroom (+imp)
    { id: 6, name: 'Crystal Mines', roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: 'mushroom' }, boss: 'crystalGolem' },
    // goblin / wolf / imp (+bat)
    { id: 7, name: 'Storm Cliffs', roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: 'wolf' }, boss: 'stormCaller' },
    // skeleton / bat / imp (+goblin)
    { id: 8, name: 'Moonlit Graveyard', roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: 'goblin' }, boss: 'graveTroll' },
    // goblin / wolf / mushroom (+skeleton)
    { id: 9, name: 'Jungle Ruins', roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: 'goblin' }, boss: 'thunderApe' },
    // skeleton / bat / mushroom (+wolf)
    { id: 10, name: 'Coral Depths', roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: 'wolf' }, boss: 'coralColossus' },
    // goblin / bat / imp (+wolf)
    { id: 11, name: 'Cloud Kingdom', roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: 'wolf' }, boss: 'skyQueen' },
    // skeleton / wolf / imp (+mushroom)
    { id: 12, name: 'Clockwork Tower', roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: 'mushroom' }, boss: 'clockworkTitan' },
    // goblin / wolf / mushroom (+imp)
    { id: 13, name: 'Bramble Keep', roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: 'mushroom' }, boss: 'brambleKing' },
    // skeleton / bat / imp (+wolf)
    { id: 14, name: 'Volcano Heart', roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: 'wolf' }, boss: 'lavaHound' },
    // skeleton / wolf / imp (+bat)
    { id: 15, name: 'Shadow Citadel', roster: { melee: 'goblin', fast: 'wolf', ranged: 'mushroom', extra: 'wolf' }, boss: 'shadowLord' },
  ];

  // Same order as WORLDS. Every archetype is the troll until the golem, sorcerer and beast bosses land.
  const BOSSES = [
    { id: 'troll', name: 'Ancient Troll', archetype: 'troll' },
    { id: 'marshSnapper', name: 'Marsh Snapper', archetype: 'troll' },
    { id: 'magmaGolem', name: 'Magma Golem', archetype: 'troll' },
    { id: 'frostWitch', name: 'Frost Witch', archetype: 'troll' },
    { id: 'duneLion', name: 'Dune Lion', archetype: 'troll' },
    { id: 'crystalGolem', name: 'Crystal Golem', archetype: 'troll' },
    { id: 'stormCaller', name: 'Storm Caller', archetype: 'troll' },
    { id: 'graveTroll', name: 'Grave Troll', archetype: 'troll' },
    { id: 'thunderApe', name: 'Thunder Ape', archetype: 'troll' },
    { id: 'coralColossus', name: 'Coral Colossus', archetype: 'troll' },
    { id: 'skyQueen', name: 'Sky Queen', archetype: 'troll' },
    { id: 'clockworkTitan', name: 'Clockwork Titan', archetype: 'troll' },
    { id: 'brambleKing', name: 'Bramble King', archetype: 'troll' },
    { id: 'lavaHound', name: 'Lava Hound', archetype: 'troll' },
    { id: 'shadowLord', name: 'Shadow Lord', archetype: 'troll' },
  ];

  // Stages 1-4 as tuned for world 1, with each enemy replaced by its roster slot.
  const slot = (name, count) => ({ slot: name, count });
  const WAVE_TEMPLATE = [
    [
      [slot('melee', 4)],
      [slot('melee', 5), slot('fast', 1)],
      [slot('melee', 5), slot('fast', 1), slot('ranged', 1)],
    ],
    [
      [slot('melee', 2)],
      [slot('melee', 3), slot('fast', 2), slot('ranged', 1)],
      [slot('melee', 3), slot('fast', 2), slot('ranged', 2)],
    ],
    [
      [slot('melee', 1)],
      [slot('melee', 2), slot('fast', 2), slot('ranged', 3)],
      [slot('melee', 2), slot('fast', 2), slot('ranged', 4)],
    ],
    [
      [slot('melee', 2)],
      [slot('melee', 2), slot('fast', 2), slot('ranged', 1)],
      [slot('melee', 2), slot('fast', 2), slot('ranged', 1)],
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
