'use strict';
// Headless balance simulator (Node only).
// node tools/sim.js [--runs 500] [--check]
//   prints first-try win rates (hero x level) with the expected gear, average fight durations
//   and hits-to-kill for normal enemies; --check exits 1 when a value is outside its band.
const data = require('../js/data.js');
const rules = require('../js/rules.js');
const economy = require('../js/economy.js');
const save = require('../js/save.js');
const combat = require('../js/combat.js');
const { botInput } = require('./bot.js');

const FRAME = 1 / 30;
const MAX_TIME = 300; // a fight still running after 5 minutes counts as lost
const WIN_BAND = [0.6, 0.9];
const BOSS_BAND = [60, 90]; // seconds
const HITS_BAND = [3, 5];

const HERO_IDS = data.HEROES.map((h) => h.id);
// World 1 only until the simulator covers every world (Task 3).
const LEVEL_IDS = data.LEVELS.filter((l) => l.world === 1).map((l) => l.index);

// Starter Normal weapon, no stones; all coins of the previous levels (no chests) spent on hero and
// weapon upgrades, alternating (hero first). When the next one in turn is too dear, the other is
// bought if affordable; spending stops when neither is.
function expectedGear(heroId, levelIndex) {
  const s = save.defaultSave();
  economy.selectHero(s, heroId);
  for (const lv of data.LEVELS) if (lv.index < levelIndex) s.coins += rules.levelCoins(lv.stage, lv.world);
  const hero = data.HEROES.find((h) => h.id === heroId);
  const weapon = s.weapons.find((w) => w.type === hero.ownWeapon);
  s.equippedWeapon = weapon.uid;
  const buy = [() => economy.upgradeHero(s, heroId), () => economy.upgradeWeapon(s, weapon.uid)];
  let turn = 0;
  for (;;) {
    if (buy[turn]().ok) turn = 1 - turn;
    else if (!buy[1 - turn]().ok) break;
  }
  const loadout = economy.battleLoadout(s);
  return { heroLevel: loadout.heroLevel, weapon: loadout.weapon };
}

function mixSeed(seed) {
  return (Math.imul(seed >>> 0, 2654435761) ^ 0x9e3779b9) >>> 0;
}

// One first-try fight driven by the bot. Returns the result and the battle time it took.
function simulate(heroId, levelIndex, gear, seed) {
  const b = combat.createBattle({
    heroId,
    levelIndex,
    heroLevel: gear.heroLevel,
    weapon: gear.weapon,
    deaths: 0,
    seed,
  });
  const rng = combat.mulberry32(mixSeed(seed));
  while (b.status === 'running' && b.time < MAX_TIME) combat.stepBattle(b, botInput(b, rng), FRAME);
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
    rules.worldOf(levelIndex)
  ).hp;
  const mults = combat.TUNING.COMBO_MULTS;
  let dealt = 0;
  let n = 0;
  while (dealt < hp - 1e-9) dealt += b.stats.baseDamage * mults[n++ % mults.length];
  return n;
}

function pct(x) {
  return `${Math.round(x * 100)}%`.padStart(5);
}

function main(argv) {
  const i = argv.indexOf('--runs');
  const runs = i >= 0 ? Number(argv[i + 1]) : 500;
  if (!(Number.isInteger(runs) && runs > 0)) {
    console.error('usage: node tools/sim.js [--runs N] [--check]');
    return 2;
  }
  const check = argv.includes('--check');
  const problems = [];
  const bossLevel = data.LEVELS.find((l) => l.boss).index;
  const normals = [...new Set(data.LEVELS.flatMap((l) => l.waves.flat().map((g) => g.enemy)))];

  console.log(`First-try win rate with expected gear (${runs} runs each); avg duration of won fights`);
  console.log('hero    ' + LEVEL_IDS.map((l) => `     L${l}       `).join(''));
  const rates = [];
  const bossTimes = [];
  for (const heroId of HERO_IDS) {
    let line = heroId.padEnd(8);
    for (const lv of LEVEL_IDS) {
      const gear = expectedGear(heroId, lv);
      let wins = 0;
      let wonTime = 0;
      for (let seed = 1; seed <= runs; seed++) {
        const r = simulate(heroId, lv, gear, seed);
        if (r.result === 'won') {
          wins++;
          wonTime += r.time;
        }
      }
      const rate = wins / runs;
      const avg = wins ? wonTime / wins : NaN;
      rates.push(rate);
      if (lv === bossLevel) bossTimes.push(avg);
      line += `${pct(rate)} ${(avg.toFixed(0) + 's').padStart(5)}    `;
      if (rate < WIN_BAND[0] || rate > WIN_BAND[1]) problems.push(`${heroId} L${lv} win rate ${pct(rate).trim()}`);
      if (lv === bossLevel && !(avg >= BOSS_BAND[0] && avg <= BOSS_BAND[1])) {
        problems.push(`${heroId} boss fight ${avg.toFixed(1)}s outside ${BOSS_BAND[0]}-${BOSS_BAND[1]}s`);
      }
    }
    console.log(line);
  }
  const sorted = rates.slice().sort((a, b) => a - b);
  console.log(`median win rate ${pct(sorted[Math.floor(sorted.length / 2)]).trim()}`);
  console.log(`boss fight avg ${bossTimes.map((t) => t.toFixed(1) + 's').join(' / ')} (${HERO_IDS.join(' / ')})`);

  console.log('\nHits to kill a normal enemy with expected gear (min-max over levels 1-4)');
  for (const heroId of HERO_IDS) {
    const parts = normals.map((enemyId) => {
      const hits = LEVEL_IDS.filter((lv) => lv !== bossLevel).map((lv) =>
        hitsToKill(heroId, lv, expectedGear(heroId, lv), enemyId)
      );
      const lo = Math.min(...hits);
      const hi = Math.max(...hits);
      if (lo < HITS_BAND[0] || hi > HITS_BAND[1]) problems.push(`${heroId} kills ${enemyId} in ${lo}-${hi} hits`);
      return `${enemyId} ${lo}-${hi}`;
    });
    console.log(`${heroId.padEnd(8)}${parts.join('   ')}`);
  }

  if (check) {
    if (problems.length) {
      console.log('\nCHECK FAILED:\n  ' + problems.join('\n  '));
      return 1;
    }
    console.log('\nCHECK OK');
  }
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { expectedGear, runFight, simulate, hitsToKill, main };
