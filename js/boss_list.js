'use strict';
// The fifteen bosses, in world order: data only, no dependencies.
// body: half width and height of the hit box. tint: the hue its sprite is mixed with ({color, k}) or null.
// hp: multiplier on a boss's base health; damage: its base hit (each move multiplies it); cooldown: rest between attacks.
// movement.style: 'walk' | 'rooted' | 'fly' | 'blink' | 'hop'. arena: up to 3 one-way platforms {x, y (top), w}.
// spawnX: where a boss who does not come in from the far end stands. settle: he starts a move only when nothing of
// his last one is left.
// moves: {id, type (boss_moves.js), windup (s of warning), near / far (only within that distance), extra (not one of
// the two signature attacks), minPhase, ...the type's numbers}.
(function (root) {
  const SH = (root.SH = root.SH || {});

  const hue = (color, k = 0.3) => ({ color, k });

  const BOSSES = [
    {
      id: 'troll',
      name: 'Ancient Troll',
      body: { hw: 55, h: 140 },
      tint: null,
      hp: 1,
      damage: 5.8,
      cooldown: 1.3,
      movement: { style: 'walk', speed: 150, stand: 130 },
      moves: [
        { id: 'clubSlam', type: 'slam', windup: 1.0, far: 520, w: 320, h: 40, mult: 1.3, waveW: 44, waveH: 34, speed: 320, range: 520, waveMult: 1 },
        { id: 'rockThrow', type: 'spots', windup: 1.1, near: 200, kind: 'rock', from: 'boss', at: [0], more: [260], stagger: 0.35, w: 130, h: 90, mult: 1.2 },
      ],
    },
    {
      id: 'swampCrocodile',
      name: 'Swamp Crocodile',
      body: { hw: 95, h: 62 },
      tint: hue('#3a8a4a', 0.15),
      hp: 1,
      damage: 3.8,
      cooldown: 1.3,
      movement: { style: 'walk', speed: 120, stand: 190 },
      moves: [
        { id: 'jawLunge', type: 'rush', windup: 0.9, far: 600, kind: 'lunge', speed: 560, dist: 420, hitH: 62, hitW: 110, mult: 1.6 },
        { id: 'diveBurst', type: 'jump', mode: 'burrow', windup: 1.6, kind: 'bubbles', track: 0.6, w: 170, h: 200, mult: 1.5, recover: 1.1 },
      ],
    },
    {
      id: 'magmaGolem',
      name: 'Magma Golem',
      body: { hw: 62, h: 150 },
      tint: hue('#ff6a1a'),
      hp: 0.76,
      damage: 4,
      cooldown: 1.3,
      movement: { style: 'walk', speed: 90, stand: 220 },
      moves: [
        { id: 'lavaGeysers', type: 'spots', windup: 1.2, kind: 'geyser', at: [0, -250, 250], more: [500, -500], w: 110, h: 230, life: 0.5, mult: 1.3 },
        {
          id: 'lavaBlob',
          type: 'spots',
          windup: 1.1,
          kind: 'blob',
          from: 'boss',
          at: [0],
          w: 120,
          h: 70,
          mult: 1,
          leave: { kind: 'lava', w: 150, h: 22, life: 4, every: 1, mult: 0.45 },
        },
      ],
    },
    {
      id: 'frostWitch',
      name: 'Frost Witch',
      body: { hw: 34, h: 150 },
      tint: hue('#7ac8ff'),
      hp: 0.65,
      damage: 6,
      cooldown: 1.2,
      movement: { style: 'blink', speed: 60, stand: 340, near: 120, every: 9 },
      moves: [
        { id: 'icicleFall', type: 'spots', windup: 1.1, kind: 'icicle', at: [0, -220, 220], more: [-440, 440], stagger: 0.15, w: 80, h: 230, mult: 1.1 },
        { id: 'frostFloor', type: 'floor', windup: 1.4, kind: 'frost', h: 30, ice: 5, mult: 0.9 },
      ],
    },
    {
      id: 'sandScorpion',
      name: 'Sand Scorpion',
      body: { hw: 70, h: 90 },
      tint: hue('#e8a030', 0.2),
      hp: 0.84,
      damage: 5.4,
      cooldown: 1.2,
      movement: { style: 'walk', speed: 110, stand: 230 },
      moves: [
        { id: 'burrowPop', type: 'jump', mode: 'burrow', windup: 1.6, kind: 'burrow', track: 0.6, w: 170, h: 140, mult: 1.5, recover: 1.1 },
        { id: 'stingRain', type: 'spots', windup: 1.0, kind: 'sting', from: 'boss', at: [0, 220, -220], more: [440, -440], stagger: 0.3, w: 90, h: 80, mult: 1 },
      ],
    },
    {
      id: 'crystalSpider',
      name: 'Crystal Spider',
      body: { hw: 60, h: 80 },
      tint: hue('#3ae0f0', 0.2),
      hp: 0.72,
      damage: 4.5,
      cooldown: 1.2,
      settle: true,
      movement: { style: 'hop', speed: 0, stand: 220, every: 2.2, leap: 240 },
      moves: [
        { id: 'ceilingDrop', type: 'jump', mode: 'drop', windup: 2.2, kind: 'drop', track: 0.7, w: 170, h: 120, mult: 1.5 },
        { id: 'webShot', type: 'roll', windup: 0.9, kind: 'web', count: 2, more: 1, gap: 0.9, speed: 300, w: 44, h: 44, mult: 0.8, effect: 'slow' },
      ],
    },
    {
      id: 'stormEagle',
      name: 'Storm Eagle',
      body: { hw: 65, h: 80 },
      tint: hue('#6a7ac8', 0.2),
      hp: 0.6,
      damage: 5.3,
      cooldown: 1.2,
      movement: { style: 'fly', speed: 150, stand: 130, every: 6, flight: 0.9, peak: 190 },
      moves: [
        { id: 'swoop', type: 'rush', windup: 1.2, kind: 'swoop', fly: true, speed: 650, run: 600, past: 300, hitH: 75, mult: 1.5 },
        { id: 'lightning', type: 'spots', windup: 1.1, kind: 'lightning', at: [0, -250, 250], more: [500, -500], stagger: 0.3, w: 90, h: 620, mult: 1.3 },
      ],
    },
    {
      id: 'boneReaper',
      name: 'Bone Reaper',
      body: { hw: 32, h: 130 },
      tint: hue('#8a7ab8', 0.2),
      hp: 0.95,
      damage: 3.8,
      cooldown: 1.3,
      movement: { style: 'blink', speed: 70, stand: 330, near: 0, every: 5 },
      moves: [
        { id: 'reapStrike', type: 'behind', windup: 1.1, kind: 'reap', gap: 90, reach: 180, h: 100, mult: 1.5 },
        { id: 'scytheWave', type: 'roll', windup: 1.0, kind: 'scythe', count: 1, speed: 330, w: 50, h: 70, both: true, mult: 1.3 },
        { id: 'raiseSkeleton', type: 'summon', windup: 1.0, kind: 'raise', enemy: 'skeleton', cap: 1, mult: 0.9, extra: true, minPhase: 2 },
      ],
    },
    {
      id: 'templeApe',
      name: 'Temple Ape',
      body: { hw: 60, h: 120 },
      tint: hue('#c87a2a', 0.2),
      hp: 0.6,
      damage: 3.2,
      cooldown: 1.2,
      movement: { style: 'hop', speed: 0, stand: 180, every: 2.6, leap: 280 },
      arena: [
        { x: 360, y: 128, w: 240 },
        { x: 1000, y: 128, w: 240 },
      ],
      moves: [
        { id: 'greatLeap', type: 'jump', mode: 'leap', windup: 1.4, kind: 'leap', track: 0.5, arc: 260, w: 240, h: 90, mult: 1.5 },
        { id: 'boulderRoll', type: 'roll', windup: 1.0, kind: 'boulder', count: 2, more: 1, gap: 1, speed: 300, w: 60, h: 50, mult: 1.2 },
      ],
    },
    {
      id: 'deepKraken',
      name: 'Deep Kraken',
      body: { hw: 110, h: 170 },
      tint: hue('#4a3ac8', 0.2),
      hp: 1,
      damage: 3.5,
      cooldown: 1.2,
      spawnX: 1330,
      movement: { style: 'rooted', speed: 0 },
      moves: [
        { id: 'tentacleRise', type: 'spots', windup: 1.2, kind: 'tentacle', at: [0, -260, 260], more: [-520, 520], w: 100, h: 230, life: 0.8, mult: 1.3 },
        { id: 'inkBlobs', type: 'roll', windup: 1.0, kind: 'ink', count: 2, more: 1, gap: 0.9, speed: 260, w: 46, h: 46, mult: 1, effect: 'slow' },
      ],
    },
    {
      id: 'skyDragon',
      name: 'Sky Dragon',
      body: { hw: 100, h: 120 },
      tint: hue('#e83a2a', 0.15),
      hp: 0.6,
      damage: 4.3,
      cooldown: 1.2,
      movement: { style: 'fly', speed: 160, stand: 130, every: 9, flight: 1.1, peak: 230 },
      moves: [
        { id: 'fireSweep', type: 'sweep', windup: 1.6, kind: 'fire', fly: 220, step: 0.08, life: 0.6, h: 90, gapAt: 190, gapW: 280, mult: 1.3 },
        { id: 'wingGust', type: 'roll', windup: 1.0, kind: 'gust', count: 1, speed: 480, w: 70, h: 80, mult: 0.8, effect: 'push' },
      ],
    },
    {
      id: 'clockworkTitan',
      name: 'Clockwork Titan',
      body: { hw: 75, h: 175 },
      tint: hue('#c8903a', 0.2),
      hp: 0.9,
      damage: 5.4,
      cooldown: 1.3,
      settle: true,
      movement: { style: 'walk', speed: 70, stand: 260 },
      moves: [
        { id: 'sawGears', type: 'roll', windup: 1.1, kind: 'saw', count: 2, more: 1, gap: 1, speed: 340, w: 60, h: 56, mult: 1.2 },
        { id: 'laserLine', type: 'laser', windup: 1.4, kind: 'laser', headY: 84, headH: 50, footH: 34, mult: 1.4 },
      ],
    },
    {
      id: 'brambleQueen',
      name: 'Bramble Queen',
      body: { hw: 50, h: 165 },
      tint: hue('#2aa84a', 0.2),
      hp: 0.9,
      damage: 4.2,
      cooldown: 1.3,
      spawnX: 1250,
      movement: { style: 'rooted', speed: 0 },
      moves: [
        { id: 'vineMarch', type: 'march', windup: 1.0, kind: 'vine', step: 95, stagger: 0.14, life: 0.18, w: 60, h: 46, both: true, mult: 1.2 },
        {
          id: 'seedPods',
          type: 'spots',
          windup: 1.2,
          kind: 'seed',
          from: 'boss',
          at: [0, 240],
          more: [-240],
          stagger: 0.3,
          w: 100,
          h: 90,
          mult: 1,
          spawn: { enemy: 'goblin', cap: 2, mult: 0.8 },
        },
      ],
    },
    {
      id: 'threeHeadedHound',
      name: 'Three-headed Hound',
      body: { hw: 75, h: 100 },
      tint: hue('#c83a1a', 0.2),
      hp: 0.9,
      damage: 4.4,
      cooldown: 1.2,
      movement: { style: 'walk', speed: 170, stand: 220 },
      moves: [
        { id: 'fireFan', type: 'spots', windup: 1.0, kind: 'fireball', from: 'boss', at: [0, -240, 240], more: [-480, 480], w: 90, h: 80, mult: 1.1 },
        { id: 'doubleCharge', type: 'rush', windup: 1.0, far: 700, kind: 'charge', speed: 560, dist: 480, hitH: 60, hitW: 100, mult: 1.3, repeats: 2, again: 0.9 },
      ],
    },
    {
      id: 'shadowLord',
      name: 'Shadow Lord',
      body: { hw: 38, h: 150 },
      tint: hue('#8a2ac8', 0.2),
      hp: 0.68,
      damage: 3.55,
      cooldown: 1.3,
      movement: { style: 'blink', speed: 60, stand: 320, near: 110, every: 8 },
      moves: [
        { id: 'shadowCopies', type: 'copies', windup: 1.2, kind: 'shadowbolt', speed: 300, apart: 1.1, w: 46, h: 50, mult: 1.1 },
        { id: 'darkOrbs', type: 'spots', windup: 1.1, kind: 'orb', at: [0, -230, 230, -460, 460], stagger: 0.2, w: 90, h: 70, mult: 1.2, wave2: 1 },
      ],
    },
  ];

  function byId(id) {
    const d = BOSSES.find((x) => x.id === id);
    if (!d) throw new Error(`boss_list: unknown boss '${id}'`);
    return d;
  }

  SH.bossList = { BOSSES, byId };
  if (typeof module !== 'undefined') module.exports = SH.bossList;
})(typeof globalThis !== 'undefined' ? globalThis : this);
