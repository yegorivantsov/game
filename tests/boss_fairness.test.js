'use strict';
// Fair play for a young child: no safe or hopeless corner, jumps that need no precise timing, no trap that a slowed
// hero cannot walk out of, and a boss who never jumps about by magic.
const test = require('node:test');
const assert = require('node:assert/strict');
const data = require('../js/data.js');
const combat = require('../js/combat.js');
const bossList = require('../js/boss_list.js');
const art = require('../js/art.js');

const { TUNING } = combat;
const STEP = 1 / 60;
const W = TUNING.ARENA_W;
const HALF = TUNING.HERO_HALF_W;
const levelOf = (id) => bossList.BOSSES.findIndex((d) => d.id === id) + 1;
const hurts = (b) => b.events.filter((e) => e.type === 'hurt').length;

function fight(id, o = {}) {
  const b = combat.createBattle({ heroId: o.heroId || 'grokh', levelIndex: levelOf(id), seed: o.seed || 3 });
  b.hero.hp = b.hero.maxHp = 1e9;
  b.stats.speed = 185;
  const e = b.enemies[0];
  if (o.heroX !== undefined) b.hero.x = o.heroX;
  if (o.bossX !== undefined) e.x = o.bossX;
  if (o.phase) {
    e.phase = o.phase;
    e.hp = e.maxHp * [1, 0.5, 0.2][o.phase - 1];
  }
  e.cd = 99;
  return [b, e];
}

function step(b, keys = {}) {
  b.enemies[0].cd = 99;
  combat.stepBattle(b, keys, STEP);
}

// ---------- the boss against a wall, the hero between him and it ----------

test('a boss at the wall still reaches a hero between him and the wall, and faces him', () => {
  for (const d of bossList.BOSSES) {
    const hw = d.body.hw;
    for (const m of d.moves) {
      if (m.type === 'summon') continue;
      for (const wall of [-1, 1]) {
        const bossX = wall < 0 ? hw : W - hw;
        for (const from of [HALF, (HALF + hw) / 2, hw - 4]) {
          for (const phase of [1, 3]) {
            const heroX = wall < 0 ? from : W - from;
            const label = `${d.id}/${m.id} phase ${phase} boss ${bossX} hero ${heroX}`;
            const [b, e] = fight(d.id, { heroX, bossX, phase });
            combat.startMove(b, e, m.id);
            const h = b.hero;
            if (m.type !== 'sweep' && Math.abs(h.x - e.x) > 1) assert.equal(e.facing, Math.sign(h.x - e.x), `${label}: faces away`);
            for (const z of b.hazards) if (z.damage > 0) assert.ok(z.until - z.warn >= 0.15 - 1e-9, `${label}: ${z.kind} lives ${z.until - z.warn}`);
            let hit = 0;
            for (let i = 0; i < 60 * 14 && !hit; i++) {
              step(b, { jump: h.onGround && b.hazards.some((z) => z.dodge === 'stay') });
              hit += hurts(b);
            }
            assert.ok(hit > 0, `${label}: safe in the corner`);
          }
        }
      }
    }
  }
});

// ---------- how precise a jump has to be ----------

const PRESS_EARLY = 0.7; // press times tried before the blow would land ...
const PRESS_LATE = 0.05; // ... and after

// One run: the hero stands, presses jump once at `press` (absolute battle time). -> time of the first hurt, or null.
function run(id, move, o, press, end) {
  const [b, e] = fight(id, o);
  combat.startMove(b, e, move);
  let pressed = false;
  let second = !o.secondLeg;
  for (let i = 0; i < 60 * 12 && b.time < end; i++) {
    if (!second) b.hero.invulnUntil = b.time + 1; // the first leg is not what is being measured
    const jump = !pressed && b.time >= press - 1e-9;
    pressed = pressed || jump;
    step(b, { jump });
    if (!second && e.act && e.act.left === 1) {
      second = true;
      b.hero.invulnUntil = 0;
    }
    if (hurts(b)) return b.time;
  }
  return null;
}

// The longest stretch of press times that save a hero standing at o.heroX, in seconds; null if nothing hits him there.
function jumpWindow(id, move, o) {
  const contact = run(id, move, o, Infinity, Infinity);
  if (contact === null) return null;
  let best = 0;
  let now = 0;
  for (let press = contact - PRESS_EARLY; press <= contact + PRESS_LATE; press += STEP) {
    now = run(id, move, o, press, contact + 0.45) === null ? now + STEP : 0;
    best = Math.max(best, now);
  }
  return best;
}

test('every jump leaves a child a quarter of a second or more to press, wherever he stands', () => {
  const narrow = [];
  for (const d of bossList.BOSSES) {
    for (const m of d.moves) {
      if (!['slam', 'rush', 'roll', 'march', 'floor', 'laser', 'copies'].includes(m.type)) continue;
      let worst = Infinity;
      // distances from the boss, a few px off a regular grid so that spikes are met at every offset
      for (let gap = 40; gap <= 640; gap += 37) {
        const bossX = d.spawnX || 1200;
        const o = { heroX: bossX - gap, bossX, seed: 3 };
        if (m.type === 'laser') while (lowBeam(d.id, m.id, o) === false) o.seed += 1;
        for (const secondLeg of m.repeats ? [false, true] : [false]) {
          const w = jumpWindow(d.id, m.id, { ...o, secondLeg });
          if (w !== null) worst = Math.min(worst, w);
        }
      }
      assert.ok(worst < Infinity, `${d.id}/${m.id}: never reached a standing hero`);
      if (worst < 0.25 - 1e-9) narrow.push(`${d.id}/${m.id} ${Math.round(worst * 1000)} ms`);
    }
  }
  assert.deepEqual(narrow, []);
});

function lowBeam(id, move, o) {
  const [b, e] = fight(id, o);
  combat.startMove(b, e, move);
  return b.hazards[0].dodge === 'jump';
}

// ---------- the Titan, the Spider and the Kraken ----------

// An autonomous fight against a hero who stands and cannot die; `see(b, e)` is called as each new move starts.
function watch(id, seconds, see, seed = 3) {
  const b = combat.createBattle({ heroId: 'grokh', levelIndex: levelOf(id), seed });
  b.hero.hp = b.hero.maxHp = 1e9;
  const e = b.enemies[0];
  let act = null;
  for (let i = 0; i < seconds * 60; i++) {
    const before = b.hazards.slice();
    combat.stepBattle(b, {}, STEP);
    if (e.act && e.act !== act) {
      act = e.act;
      see(b, e, before);
    }
  }
}

test('the Titan never fires the laser while his saws are still rolling, and still uses it', () => {
  let lasers = 0;
  for (const seed of [3, 4, 5]) {
    watch('clockworkTitan', 90, (b, e, before) => {
      if (e.act.move !== 'laserLine') return;
      lasers += 1;
      assert.deepEqual(before.filter((z) => z.kind === 'saw' && z.until > b.time), [], 'a saw is still out');
    }, seed);
  }
  assert.ok(lasers >= 6, `${lasers} lasers`);
});

test('the Spider drops only when her webs are gone', () => {
  let drops = 0;
  for (const seed of [3, 4, 5]) {
    watch('crystalSpider', 90, (b, e, before) => {
      if (e.act.move !== 'ceilingDrop') return;
      drops += 1;
      assert.deepEqual(before.filter((z) => z.kind === 'web' && z.until > b.time), []);
    }, seed);
  }
  assert.ok(drops >= 6, `${drops} drops`);
});

test('a webbed or inked hero can still walk out of the Spider drop mark and from under the tentacles', () => {
  for (const [id, move] of [['crystalSpider', 'ceilingDrop'], ['deepKraken', 'tentacleRise']]) {
    for (const heroX of [HALF, 90, 300, 800, 1300, W - HALF]) {
      for (const phase of [1, 3]) {
        const [b, e] = fight(id, { heroX, phase });
        b.hero.slowUntil = b.time + 60;
        combat.startMove(b, e, move);
        let hit = 0;
        for (let i = 0; i < 60 * 8 && (e.state !== 'idle' || b.hazards.length); i++) {
          const h = b.hero;
          // notices each mark 0.35 s after it shows, then walks to the nearest floor outside them all
          const zones = b.hazards.filter((z) => b.time - z.born >= 0.35 && !z.hit).map((z) => [z.x - HALF - 4, z.x + z.w + HALF + 4]);
          const inside = (x) => zones.some(([lo, hi]) => x > lo && x < hi);
          const keys = {};
          for (let off = 4; inside(h.x) && off < W; off += 4) {
            if (h.x + off <= W - HALF && !inside(h.x + off)) keys.right = true;
            else if (h.x - off >= HALF && !inside(h.x - off)) keys.left = true;
            if (keys.right || keys.left) break;
          }
          step(b, keys);
          hit += hurts(b);
        }
        assert.equal(hit, 0, `${id}/${move} phase ${phase} from ${heroX}`);
      }
    }
  }
});

// ---------- the Temple Ape and his platforms ----------

function ape(heroOnPlatform) {
  const [b, e] = fight('templeApe', { heroX: 700 });
  const p = b.arena.platforms[0];
  if (heroOnPlatform) Object.assign(b.hero, { x: p.x + p.w / 2, y: p.y, onGround: true, support: p.id });
  return [b, e, p];
}

// Runs until the ape is idle again and returns the largest change of his height in one step.
function biggestStep(b, e, seconds, keys = () => ({})) {
  let y = e.y;
  let most = 0;
  for (let i = 0; i < seconds * 60; i++) {
    step(b, keys(b));
    most = Math.max(most, Math.abs(e.y - y));
    y = e.y;
  }
  return most;
}

test('the Ape climbs down before he rolls boulders: no jump from the platform to the floor by magic', () => {
  const [b, e, p] = ape(false);
  Object.assign(e, { x: p.x + 60, y: p.y });
  combat.startMove(b, e, 'boulderRoll');
  const warn = Math.min(...b.hazards.map((z) => z.warn));
  let y = e.y;
  while (b.time < warn) {
    step(b);
    assert.ok(Math.abs(e.y - y) < 20, `jumped from ${y} to ${e.y}`);
    y = e.y;
  }
  assert.equal(e.y, 0, 'on the floor when the boulders start');
  assert.ok(biggestStep(b, e, 4) < 20);
});

test('the Ape leaps onto real ground: down to the floor when the hero walks off the platform', () => {
  const [b, e, p] = ape(true);
  b.hero.x = p.x + p.w - 30; // near the edge, so he is off before the mark stops following him
  e.hopAt = 1e9; // no hop after the leap: where he lands is what is checked
  combat.startMove(b, e, 'greatLeap');
  const most = biggestStep(b, e, 3, (s) => (s.hero.x < p.x + p.w + 60 ? { right: true } : {}));
  assert.equal(b.hero.y, 0, 'the hero left the platform');
  assert.equal(e.y, 0);
  assert.ok(most < 40, `height changed by ${most} in one step`);
});

test('the Ape stays on his platform through a phase change, and falls when knocked past its edge', () => {
  const [b, e, p] = ape(false);
  Object.assign(e, { x: p.x + p.w / 2, y: p.y, hopAt: 1e9 });
  b.hero.x = e.x;
  e.hp = e.maxHp * 0.5;
  step(b);
  assert.equal(e.phase, 2);
  assert.equal(e.y, p.y);
  e.x = p.x + p.w + 90;
  const most = biggestStep(b, e, 1);
  assert.equal(e.y, 0);
  assert.ok(most < 30, `${most}`);
});

test('Ground Quake reaches the Ape on a platform, but not one in mid-air', () => {
  for (const [y, hit] of [
    [128, true],
    [90, false],
  ]) {
    const [b, e, p] = ape(false);
    Object.assign(e, { x: p.x + p.w / 2, y, hopAt: 1e9 });
    if (y !== p.y) e.hop = { x0: e.x, y0: y, x1: e.x, y1: y, t0: 0, time: 99, peak: 0 };
    b.hero.x = e.x - 200;
    const hp = e.hp;
    step(b, { special: true });
    assert.equal(e.hp < hp, hit, `at height ${y}`);
  }
});

// ---------- the slowed hero shows it ----------

function recordingCtx(log) {
  const gradient = { addColorStop() {} };
  const target = {};
  return new Proxy(target, {
    get(_, name) {
      if (name === 'createLinearGradient' || name === 'createRadialGradient') return () => gradient;
      if (name in target) return target[name];
      return (...args) => log.push([String(name), ...args]);
    },
    set(_, name, value) {
      target[name] = value;
      return true;
    },
  });
}

test('a slowed hero wears webs and the word SLOWED, only while it lasts', () => {
  const draw = (slow) => {
    const [b] = fight('crystalSpider');
    b.hero.slowUntil = b.time + slow;
    const log = [];
    art.resetEffects();
    art.drawBattle(recordingCtx(log), b, 1.0, { skinRarity: null, cameraX: 0 });
    return log;
  };
  const word = (log) => log.filter((c) => c[0] === 'fillText' && c[1] === 'SLOWED').length;
  const strokes = (log) => log.filter((c) => c[0] === 'stroke').length;
  assert.equal(word(draw(1)), 1);
  assert.equal(word(draw(0)), 0);
  assert.ok(strokes(draw(1)) > strokes(draw(0)));
});
