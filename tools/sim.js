'use strict';
// Headless balance simulator (Node only).
// node tools/sim.js [--world N] [--runs R] [--seed-offset K] [--tolerance T] [--check]
//   per world: first-try win rates (hero x stage) with the expected gear, average won-fight durations,
//   boss averages and hits-to-kill for normal enemies. --check also runs the grind check (tools/grind.js)
//   and exits 1 when a value is outside its band. No --world: worlds 1-15 (300 runs for world 1, 30 for
//   the others, which keeps the whole run near a minute); --world N: 200 runs; --runs R overrides all.
//   --seed-offset K shifts every fight seed by K (runs use seeds K+1..K+R; default 0) to test on held-out seeds.
//   Two tiers. STRICT: `--world N --runs 300 --check` (tolerance 0, every band exact; `npm run sim:balance` runs all 15
//   worlds this way and is the acceptance gate for number changes). QUICK: the plain `--check` (world 1 at 300 runs, the
//   others at 30): one standard error of a win rate at 30 runs is about 8 points, so an exact per-cell band cannot pass
//   by chance. Hits-to-kill, the grind check and each world's median win rate stay exact; per-cell win rates and boss
//   times are compared with a tolerance derived from the runs per cell n when n < 100: about 3 binomial standard errors
//   (win rate, assuming p = 0.75: 24 points at n = 30) and 3 standard errors of a mean fight time (SD 7 s over ~0.75 n
//   wins: 5 s at n = 30). The tolerance is printed with every table and in the verdict line.
//   --tolerance T (0-10) overrides that: it widens the win band by T points and the boss-time band by T seconds on both
//   edges (0 = strict even for few runs). It is meant for the held-out run (--seed-offset 1000 --tolerance 3): about
//   1.2 standard errors at 300 runs. Hits-to-kill and the grind check stay exact.
const data = require('../js/data.js');
const rules = require('../js/rules.js');
const economy = require('../js/economy.js');
const save = require('../js/save.js');
const combat = require('../js/combat.js');
const { botInput, PROFILES } = require('./bot.js');

const FRAME = 1 / 30;
const MAX_TIME = 300; // a fight still running after 5 minutes counts as lost
const WIN_BAND = [0.6, 0.9];
const BOSS_BAND = [60, 90]; // seconds
const HITS_BAND = [3, 5];

const HERO_IDS = data.HEROES.map((h) => h.id);
const WORLDS = [...new Set(data.LEVELS.map((l) => l.world))];
const MAX_TOLERANCE = 10;
const DERIVE_BELOW_RUNS = 100; // fewer runs per cell than this: the tolerance comes from the sample size
const ASSUMED_WIN_RATE = 0.75; // binomial variance of a cell, near the middle of the band
const BOSS_TIME_SD = 7; // seconds, spread of one won boss fight (measured 2-7 s over 5 world/hero cells; the top is used)
const SE_FACTOR = 3;
const USAGE = 'usage: node tools/sim.js [--world 1-15] [--runs N] [--seed-offset K] [--tolerance 0-10] [--check]';
const DEFAULT_RUNS = { first: 300, others: 30, single: 200 };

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

// The save of a player who cleared every level below levelIndex once, in order: the hero's own Normal
// starter weapon, no chests, no stones; each level pays its coins, each boss level its (minimum-rarity)
// boss weapon, and all coins are spent after every level.
function expectedSave(heroId, levelIndex) {
  const s = save.defaultSave();
  economy.selectHero(s, heroId);
  const hero = data.HEROES.find((h) => h.id === heroId);
  s.equippedWeapon = s.weapons.find((w) => w.type === hero.ownWeapon).uid;
  for (const lv of data.LEVELS) {
    if (lv.index >= levelIndex) break;
    s.coins += rules.levelCoins(lv.stage, lv.world);
    if (lv.boss) economy.grantBossWeapon(s, lv.world, () => 0);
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

// One first-try fight driven by the bot. Returns the result and the battle time it took.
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

// Attacks needed to kill a normal enemy from full hp with the combo (no crits: expected gear has no stones).
function hitsToKill(heroId, levelIndex, gear, enemyId) {
  const b = combat.createBattle({ heroId, levelIndex, heroLevel: gear.heroLevel, weapon: gear.weapon, seed: 1 });
  const hp = rules.enemyStats(
    data.ENEMIES.find((e) => e.id === enemyId),
    rules.stageOf(levelIndex),
    rules.worldOf(levelIndex),
  ).hp;
  const mults = combat.TUNING.COMBO_MULTS;
  let dealt = 0;
  let n = 0;
  while (dealt < hp - 1e-9) dealt += b.stats.baseDamage * mults[n++ % mults.length];
  return n;
}

// The win-rate band (fractions) and the boss-time band (seconds), widened by winPoints points / bossSeconds seconds.
function bands(winPoints = 0, bossSeconds = winPoints) {
  return {
    win: [WIN_BAND[0] - winPoints / 100, WIN_BAND[1] + winPoints / 100],
    boss: [BOSS_BAND[0] - bossSeconds, BOSS_BAND[1] + bossSeconds],
  };
}

// The tolerance of one world's table: {win (points), boss (seconds), kind: 'none' | 'explicit' | 'derived'}.
// An explicit --tolerance (even 0) wins; otherwise fewer than DERIVE_BELOW_RUNS runs per cell derive it from n.
function toleranceFor(runs, explicit = null) {
  if (explicit !== null) return { win: explicit, boss: explicit, kind: explicit > 0 ? 'explicit' : 'none' };
  if (runs >= DERIVE_BELOW_RUNS) return { win: 0, boss: 0, kind: 'none' };
  const win = Math.ceil(SE_FACTOR * 100 * Math.sqrt((ASSUMED_WIN_RATE * (1 - ASSUMED_WIN_RATE)) / runs) - 1e-9);
  const boss = Math.ceil((SE_FACTOR * BOSS_TIME_SD) / Math.sqrt(ASSUMED_WIN_RATE * runs) - 1e-9);
  return { win, boss, kind: 'derived' };
}

// The verdict line, always naming the tolerance that was applied; a bare CHECK OK only at tolerance 0.
function verdict(ok, tols) {
  const word = ok ? 'CHECK OK' : 'CHECK FAILED';
  const applied = tols.filter((t) => t.kind !== 'none');
  if (!applied.length) return word;
  const win = Math.max(...applied.map((t) => t.win));
  const boss = Math.max(...applied.map((t) => t.boss));
  if (applied.some((t) => t.kind === 'derived')) {
    return `${word} (quick tier: win band widened by ${win} points, boss time by ${boss} s, for worlds with fewer than ${DERIVE_BELOW_RUNS} runs per cell; strict gate = npm run sim:balance)`;
  }
  return `${word} (tolerance ${win}: win band widened by ${win} points, boss time by ${boss} s; strict gate = npm run sim:balance)`;
}

const pct = (x) => `${Math.round(x * 100)}%`.padStart(5);

// -> {worlds, runsFor(world), seedOffset, tolerance (null = not given), check} or {error}
function parseArgs(argv) {
  let world = null;
  let runs = null;
  let seedOffset = 0;
  let tolerance = null;
  let check = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--check') check = true;
    else if (a === '--world' || a === '--runs' || a === '--seed-offset' || a === '--tolerance') {
      const v = argv[++i];
      if (v === undefined || !/^\d+$/.test(v)) return { error: `${a} needs a whole number` };
      if (a === '--world') world = Number(v);
      else if (a === '--runs') runs = Number(v);
      else if (a === '--seed-offset') seedOffset = Number(v);
      else tolerance = Number(v);
    } else return { error: `unknown argument ${a}` };
  }
  if (world !== null && !WORLDS.includes(world)) return { error: `--world must be 1-${WORLDS.length}` };
  if (runs !== null && runs < 1) return { error: '--runs must be at least 1' };
  if (tolerance !== null && tolerance > MAX_TOLERANCE) return { error: `--tolerance must be 0-${MAX_TOLERANCE}` };
  const runsFor = (w) => {
    if (runs !== null) return runs;
    if (world !== null) return DEFAULT_RUNS.single;
    return w === 1 ? DEFAULT_RUNS.first : DEFAULT_RUNS.others;
  };
  return { worlds: world === null ? WORLDS.slice() : [world], runsFor, seedOffset, tolerance, check };
}

function median(xs) {
  const sorted = xs.slice().sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

// Prints one world's tables and returns {medianWin, bossTimes, problems}.
function reportWorld(world, runs, seedOffset = 0, tol = { win: 0, boss: 0, kind: 'none' }) {
  const { win: winBand, boss: bossBand } = bands(tol.win, tol.boss);
  const levels = data.LEVELS.filter((l) => l.world === world);
  const problems = [];
  const rates = [];
  const bossTimes = [];
  console.log(`\nWorld ${world}: first-try win rate with expected gear (${runs} runs each); avg won-fight time`);
  if (tol.kind !== 'none') {
    console.log(`tolerance (${tol.kind}): win band ${pct(winBand[0]).trim()}-${pct(winBand[1]).trim()}, boss time ${bossBand[0]}-${bossBand[1]} s; median stays 60-90%`);
  }
  console.log('hero    ' + levels.map((l) => `     S${l.stage}        `).join(''));
  for (const heroId of HERO_IDS) {
    let line = heroId.padEnd(8);
    for (const lv of levels) {
      const gear = expectedGear(heroId, lv.index);
      let wins = 0;
      let wonTime = 0;
      for (let seed = seedOffset + 1; seed <= seedOffset + runs; seed++) {
        const r = simulate(heroId, lv.index, gear, seed);
        if (r.result === 'won') {
          wins++;
          wonTime += r.time;
        }
      }
      const rate = wins / runs;
      const avg = wins ? wonTime / wins : NaN;
      rates.push(rate);
      if (lv.boss) bossTimes.push(avg);
      line += `${pct(rate)} ${(avg.toFixed(0) + 's').padStart(5)}    `;
      if (rate < winBand[0] - 1e-9 || rate > winBand[1] + 1e-9) {
        problems.push(`W${world} ${heroId} S${lv.stage} win rate ${pct(rate).trim()}`);
      }
      if (lv.boss && !(avg >= bossBand[0] && avg <= bossBand[1])) {
        problems.push(`W${world} ${heroId} boss fight ${avg.toFixed(1)}s outside ${bossBand[0]}-${bossBand[1]}s`);
      }
    }
    console.log(line);
  }
  const medianWin = median(rates);
  if (medianWin < WIN_BAND[0] || medianWin > WIN_BAND[1]) {
    problems.push(`W${world} median win rate ${pct(medianWin).trim()} outside ${WIN_BAND[0] * 100}-${WIN_BAND[1] * 100}%`);
  }
  console.log(`median win rate ${pct(medianWin).trim()}`);
  console.log(`boss fight avg ${bossTimes.map((t) => t.toFixed(1) + 's').join(' / ')} (${HERO_IDS.join(' / ')})`);

  const normalLevels = levels.filter((l) => !l.boss);
  const normals = [...new Set(normalLevels.flatMap((l) => l.waves.flat().map((g) => g.enemy)))];
  console.log(`Hits to kill a normal enemy (min-max over stages 1-4)`);
  for (const heroId of HERO_IDS) {
    const parts = normals.map((enemyId) => {
      const hits = normalLevels.map((lv) => hitsToKill(heroId, lv.index, expectedGear(heroId, lv.index), enemyId));
      const lo = Math.min(...hits);
      const hi = Math.max(...hits);
      if (lo < HITS_BAND[0] || hi > HITS_BAND[1])
        problems.push(`W${world} ${heroId} kills ${enemyId} in ${lo}-${hi} hits`);
      return `${enemyId} ${lo}-${hi}`;
    });
    console.log(`${heroId.padEnd(8)}${parts.join('   ')}`);
  }
  return { medianWin, bossTimes, problems };
}

function main(argv) {
  const args = parseArgs(argv);
  if (args.error) {
    console.error(`${args.error}\n${USAGE}`);
    return 2;
  }
  const started = Date.now(); // wall time is only printed, never used by the simulation
  const problems = [];
  const summary = [];
  const tols = [];
  for (const world of args.worlds) {
    const tol = toleranceFor(args.runsFor(world), args.tolerance);
    tols.push(tol);
    const r = reportWorld(world, args.runsFor(world), args.seedOffset, tol);
    problems.push(...r.problems);
    const boss = r.bossTimes.map((t) => t.toFixed(0)).join('/');
    summary.push(
      `world ${String(world).padStart(2)}  median win ${pct(r.medianWin).trim().padStart(4)}  boss s ${boss}  problems ${r.problems.length}`,
    );
  }
  if (args.check) {
    const grind = require('./grind.js'); // lazy: grind.js requires this file
    console.log(
      `\nGrind check: kid bot, boss at the mercy floor, replays of levels 1-4 until ${grind.GRIND_TARGET * 100}% wins`,
    );
    console.log('replays (boss win rate) per hero: ' + HERO_IDS.join(' / '));
    const g = grind.grindTable(args.worlds, HERO_IDS, args.seedOffset);
    for (const world of args.worlds) {
      const rows = g.rows.filter((r) => r.world === world);
      console.log(
        `world ${String(world).padStart(2)}  ` + rows.map((r) => `${r.replays} (${pct(r.winRate).trim()})`).join('  '),
      );
    }
    problems.push(...g.problems);
    console.log(`grind problems ${g.problems.length}`);
  }
  console.log('\nSummary');
  for (const line of summary) console.log(line);
  console.log(`\nelapsed ${Math.round((Date.now() - started) / 1000)} s`);
  if (args.check) {
    if (problems.length) {
      console.log(`\n${verdict(false, tols)}:\n  ` + problems.join('\n  '));
      return 1;
    }
    console.log(`\n${verdict(true, tols)}`);
  }
  return 0;
}

module.exports = { expectedSave, spendAll, gearOf, expectedGear, simulate, runFight, hitsToKill, parseArgs, bands, toleranceFor, verdict, main };

// Exports come first: grind.js requires this file back while main runs.
if (require.main === module) process.exitCode = main(process.argv.slice(2));
