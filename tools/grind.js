'use strict';
// Grind check (Node only): can a kid who loses a lot still get past a boss by replaying that world's
// levels 1-4 for coins? A "kid" bot fights the boss at the mercy floor (KID_DEATHS deaths); each replay
// adds what levels 1-4 of that world pay and spends it on the hero and weapon. The boss must reach a
// GRIND_TARGET win rate within MAX_GRIND_REPLAYS replays. Deterministic (fixed seeds).
const data = require('../js/data.js');
const rules = require('../js/rules.js');
const economy = require('../js/economy.js');
const { PROFILES } = require('./bot.js');
const sim = require('./sim.js');

const KID_DEATHS = 3; // 1 - 0.1 x 3 = 0.7 = the mercy floor
const MAX_GRIND_REPLAYS = 3;
const GRIND_TARGET = 0.4;

// What one replay of a world's levels 1-4 pays.
function replayCoins(world) {
  let sum = 0;
  for (let stage = 1; stage < rules.STAGES_PER_WORLD; stage++) sum += rules.levelCoins(stage, world);
  return sum;
}

function bossWinRate(heroId, bossIndex, gear, runs, seedOffset = 0) {
  let wins = 0;
  for (let seed = seedOffset + 1; seed <= seedOffset + runs; seed++) {
    const r = sim.simulate(heroId, bossIndex, gear, seed, { profile: PROFILES.kid, deaths: KID_DEATHS });
    if (r.result === 'won') wins++;
  }
  return wins / runs;
}

// -> {replays, winRate}: replays needed (0 = the expected gear already suffices) and the win rate then;
// stops at maxReplays even when the target is still not reached. opts.save replaces the expected save.
function grindReplays(heroId, world, opts = {}) {
  const runs = opts.runs || 12;
  const seedOffset = opts.seedOffset || 0;
  const maxReplays = opts.maxReplays === undefined ? 6 : opts.maxReplays;
  const bossIndex = rules.levelIndexOf(world, rules.STAGES_PER_WORLD);
  const s = opts.save ? JSON.parse(JSON.stringify(opts.save)) : sim.expectedSave(heroId, bossIndex);
  economy.selectHero(s, heroId);
  let replays = 0;
  let winRate = bossWinRate(heroId, bossIndex, sim.gearOf(s), runs, seedOffset);
  while (winRate < GRIND_TARGET && replays < maxReplays) {
    replays++;
    s.coins += replayCoins(world);
    sim.spendAll(s, heroId);
    winRate = bossWinRate(heroId, bossIndex, sim.gearOf(s), runs, seedOffset);
  }
  return { replays, winRate };
}

// -> {rows: [{world, heroId, replays, winRate}], problems} over every world and hero given.
function grindTable(worlds, heroIds, seedOffset = 0) {
  const rows = [];
  const problems = [];
  for (const world of worlds) {
    for (const heroId of heroIds) {
      const r = grindReplays(heroId, world, { seedOffset });
      rows.push({ world, heroId, replays: r.replays, winRate: r.winRate });
      if (r.winRate < GRIND_TARGET || r.replays > MAX_GRIND_REPLAYS) {
        const got = `${Math.round(r.winRate * 100)}% after ${r.replays} replays`;
        problems.push(
          `W${world} ${heroId} grind: kid boss win ${got} (needs ${GRIND_TARGET * 100}% within ${MAX_GRIND_REPLAYS})`,
        );
      }
    }
  }
  return { rows, problems };
}

module.exports = { KID_DEATHS, MAX_GRIND_REPLAYS, GRIND_TARGET, replayCoins, grindReplays, grindTable };
