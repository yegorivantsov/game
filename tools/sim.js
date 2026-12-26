'use strict';
// Headless boss check (Node only).
// node tools/sim.js [--world N] [--runs R] [--seed-offset K] [--check]
//   For every level's boss and every hero: R fights (default 20) by the kid-level bot with the gear a player has on
//   reaching that level; prints wins and the average won-fight time. --check exits 1 when a hero wins fewer than half
//   of its fights against any boss. --world N looks at one level; --seed-offset K uses seeds K+1..K+R.
const data = require('../js/data.js');
const rules = require('../js/rules.js');
const economy = require('../js/economy.js');
const save = require('../js/save.js');
const combat = require('../js/combat.js');
const { botInput, PROFILES } = require('./bot.js');

const FRAME = 1 / 30;
const MAX_TIME = 300; // a fight still running after 5 minutes counts as lost
const DEFAULT_RUNS = 20;
const MIN_WIN_SHARE = 0.5;

const HERO_IDS = data.HEROES.map((h) => h.id);
const WORLDS = data.LEVELS.map((l) => l.world);
const USAGE = 'usage: node tools/sim.js [--world 1-15] [--runs N] [--seed-offset K] [--check]';

// Spends all coins on hero and equipped-weapon upgrades, alternating (hero first). When the next one
// in turn is too dear, the other is bought if affordable; spending stops when neither is.
function spendAll(s, heroId) {
  const buy = [() => economy.upgradeHero(s, heroId), () => economy.upgradeWeapon(s, s.equippedWeapon)];
  let turn = 0;
  for (;;) {
    if (buy[turn]().ok) turn = 1 - turn;
    else if (!buy[1 - turn]().ok) break;
  }
}

// The save of a player who beat every level below levelIndex once, in order: the hero's own Normal starter weapon,
// each level's reward coins and its (minimum-rarity) boss weapon, all coins spent after every level. The chest item
// and picked coins are left out, so a real player is never weaker than this.
function expectedSave(heroId, levelIndex) {
  const s = save.defaultSave();
  economy.selectHero(s, heroId);
  const hero = data.HEROES.find((h) => h.id === heroId);
  s.equippedWeapon = s.weapons.find((w) => w.type === hero.ownWeapon).uid;
  for (const lv of data.LEVELS) {
    if (lv.index >= levelIndex) break;
    s.coins += rules.worldReward(lv.world);
    economy.grantBossWeapon(s, lv.world, () => 0);
    spendAll(s, heroId);
  }
  return s;
}

function gearOf(s) {
  const loadout = economy.battleLoadout(s);
  return { heroLevel: loadout.heroLevel, weapon: loadout.weapon };
}

function expectedGear(heroId, levelIndex) {
  return gearOf(expectedSave(heroId, levelIndex));
}

function mixSeed(seed) {
  return (Math.imul(seed >>> 0, 2654435761) ^ 0x9e3779b9) >>> 0;
}

// One first-try boss fight driven by the bot. Returns the result and the battle time it took.
// opts.profile picks the bot (casual by default), opts.deaths the mercy level (0 by default).
function simulate(heroId, levelIndex, gear, seed, opts = {}) {
  const profile = opts.profile || PROFILES.casual;
  const b = combat.createBattle({
    heroId,
    levelIndex,
    heroLevel: gear.heroLevel,
    weapon: gear.weapon,
    deaths: opts.deaths || 0,
    seed,
  });
  const rng = combat.mulberry32(mixSeed(seed));
  while (b.status === 'running' && b.time < MAX_TIME) combat.stepBattle(b, botInput(b, rng, profile), FRAME);
  return { result: b.status === 'won' ? 'won' : 'lost', time: b.time };
}

function runFight(heroId, levelIndex, gear, seed) {
  return simulate(heroId, levelIndex, gear, seed).result;
}

// -> {worlds, runs, seedOffset, check} or {error}
function parseArgs(argv) {
  let world = null;
  let runs = DEFAULT_RUNS;
  let seedOffset = 0;
  let check = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--check') check = true;
    else if (a === '--world' || a === '--runs' || a === '--seed-offset') {
      const v = argv[++i];
      if (v === undefined || !/^\d+$/.test(v)) return { error: `${a} needs a whole number` };
      if (a === '--world') world = Number(v);
      else if (a === '--runs') runs = Number(v);
      else seedOffset = Number(v);
    } else return { error: `unknown argument ${a}` };
  }
  if (world !== null && !WORLDS.includes(world)) return { error: `--world must be 1-${WORLDS.length}` };
  if (runs < 1) return { error: '--runs must be at least 1' };
  return { worlds: world === null ? WORLDS.slice() : [world], runs, seedOffset, check };
}

// One boss against every hero -> [{heroId, wins, time (average of won fights, NaN with none)}]
function bossRow(levelIndex, runs, seedOffset = 0) {
  return HERO_IDS.map((heroId) => {
    const gear = expectedGear(heroId, levelIndex);
    let wins = 0;
    let wonTime = 0;
    for (let seed = seedOffset + 1; seed <= seedOffset + runs; seed++) {
      const r = simulate(heroId, levelIndex, gear, seed, { profile: PROFILES.kid });
      if (r.result === 'won') {
        wins++;
        wonTime += r.time;
      }
    }
    return { heroId, wins, time: wins ? wonTime / wins : NaN };
  });
}

function main(argv) {
  const args = parseArgs(argv);
  if (args.error) {
    console.error(`${args.error}\n${USAGE}`);
    return 2;
  }
  const problems = [];
  console.log(`Boss fights: wins of ${args.runs} (average won-fight time), kid-level bot, expected gear`);
  console.log('level boss           ' + HERO_IDS.map((h) => h.padEnd(10)).join(''));
  for (const world of args.worlds) {
    const lv = data.LEVELS[world - 1];
    const cells = bossRow(lv.index, args.runs, args.seedOffset);
    const name = data.BOSSES.find((b) => b.id === lv.boss).name;
    const text = cells.map((c) => `${c.wins}${c.wins ? ` (${c.time.toFixed(0)}s)` : ''}`.padEnd(10)).join('');
    console.log(`${String(world).padStart(5)} ${name.padEnd(15)}${text}`);
    for (const c of cells) {
      if (c.wins < args.runs * MIN_WIN_SHARE) problems.push(`level ${world} ${name}: ${c.heroId} wins ${c.wins}/${args.runs}`);
    }
  }
  if (!args.check) return 0;
  if (problems.length) {
    console.log('\nCHECK FAILED:\n  ' + problems.join('\n  '));
    return 1;
  }
  console.log('\nCHECK OK');
  return 0;
}

module.exports = { expectedSave, spendAll, gearOf, expectedGear, simulate, runFight, parseArgs, bossRow, main };

if (require.main === module) process.exitCode = main(process.argv.slice(2));
