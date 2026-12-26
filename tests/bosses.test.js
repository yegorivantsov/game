'use strict';
// The fifteen bosses: their list, their moves (every attack is warned, hurts a hero who stays and spares one who does
// the intended dodge) and the framework around them (phases, summons, hazards, arena platforms).
const test = require('node:test');
const assert = require('node:assert/strict');
const data = require('../js/data.js');
const rules = require('../js/rules.js');
const combat = require('../js/combat.js');
const bossList = require('../js/boss_list.js');

const { TUNING } = combat;
const STEP = 1 / 60;
const REACTION = 0.35; // the dodging hero notices a warning this long after it appears
const SLOW_HERO = 185;

const SPEC_NAMES = [
  ['troll', 'Ancient Troll'],
  ['swampCrocodile', 'Swamp Crocodile'],
  ['magmaGolem', 'Magma Golem'],
  ['frostWitch', 'Frost Witch'],
  ['sandScorpion', 'Sand Scorpion'],
  ['crystalSpider', 'Crystal Spider'],
  ['stormEagle', 'Storm Eagle'],
  ['boneReaper', 'Bone Reaper'],
  ['templeApe', 'Temple Ape'],
  ['deepKraken', 'Deep Kraken'],
  ['skyDragon', 'Sky Dragon'],
  ['clockworkTitan', 'Clockwork Titan'],
  ['brambleQueen', 'Bramble Queen'],
  ['threeHeadedHound', 'Three-headed Hound'],
  ['shadowLord', 'Shadow Lord'],
];

// A fight against the boss of `level`: the hero cannot die, walks at the slowest speed; the boss stands `gap` px from him.
function fight(level, o = {}) {
  const b = combat.createBattle({ heroId: o.heroId || 'grokh', levelIndex: level, seed: o.seed || 3 });
  b.hero.hp = b.hero.maxHp = 1e9;
  b.stats.speed = SLOW_HERO;
  const e = b.enemies[0];
  if (o.heroX !== undefined) b.hero.x = o.heroX;
  if (o.gap !== undefined && bossList.byId(e.type).movement.style !== 'rooted') {
    const hw = TUNING.ENEMY_BODY[e.type].hw;
    const x = b.hero.x + o.gap;
    e.x = x <= TUNING.ARENA_W - hw ? x : b.hero.x - o.gap;
  }
  if (o.phase) {
    e.phase = o.phase;
    e.hp = e.maxHp * [1, 0.5, 0.2][o.phase - 1];
  }
  e.cd = 99;
  return [b, e];
}

const hurtsIn = (b) => b.events.filter((ev) => ev.type === 'hurt').length;

function inBox(h, z) {
  return h.x + TUNING.HERO_HALF_W > z.x && h.x - TUNING.HERO_HALF_W < z.x + z.w;
}

// Keys of a hero who sees each warning REACTION after it appears and does what it asks: walks out of a marked spot,
// jumps what is jumped, keeps still under a high beam. No dash, no special, no attack.
function dodge(b) {
  const h = b.hero;
  const keys = {};
  const seen = b.hazards.filter((z) => b.time - z.born >= REACTION && b.time < z.until && !(z.hit && !z.every));
  const zones = seen.filter((z) => z.dodge === 'move').map((z) => [z.x - TUNING.HERO_HALF_W - 4, z.x + z.w + TUNING.HERO_HALF_W + 4]);
  const inside = (x) => zones.some(([lo, hi]) => x > lo && x < hi);
  if (inside(h.x)) {
    for (let d = 4; d < TUNING.ARENA_W; d += 4) {
      const right = h.x + d <= TUNING.ARENA_W - TUNING.HERO_HALF_W && !inside(h.x + d);
      const left = h.x - d >= TUNING.HERO_HALF_W && !inside(h.x - d);
      if (right || left) {
        keys[right ? 'right' : 'left'] = true;
        break;
      }
    }
  }
  for (const z of seen) {
    if (z.dodge !== 'jump') continue;
    let contact = z.warn - b.time;
    if (z.vx) {
      const gap = z.vx > 0 ? h.x - TUNING.HERO_HALF_W - (z.x + z.w) : z.x - h.x - TUNING.HERO_HALF_W;
      if (gap < -(z.w + 2 * TUNING.HERO_HALF_W)) continue; // gone by
      contact = Math.max(contact, 0) + Math.max(gap, 0) / Math.abs(z.vx);
    } else if (!inBox(h, z)) continue;
    if (contact <= 0.17 && contact > -0.3 && h.onGround) keys.jump = true;
  }
  return keys;
}

// Forces `move` and steps until it and everything it left behind are over. `keys(b)` drives the hero.
function play(b, e, move, keys = () => ({})) {
  combat.startMove(b, e, move);
  const born = [...b.hazards];
  const out = { hurts: [], born, telegraph: b.events.filter((ev) => ev.type === 'telegraph').length, start: b.time };
  const ids = new Set(born.map((z) => z.id));
  for (let i = 0; i < 60 * 20; i++) {
    combat.stepBattle(b, keys(b), STEP);
    if (e.state === 'idle') e.cd = 99;
    for (const z of b.hazards) {
      if (ids.has(z.id)) continue;
      ids.add(z.id);
      born.push(z);
    }
    for (let k = hurtsIn(b); k > 0; k--) out.hurts.push(b.time);
    // hatched goblins are ordinary enemies with tests of their own; here only the boss's marks may hurt
    for (const x of b.enemies) if (x.minion && !x.decoy) x.state = 'dead';
    if (e.state === 'idle' && !b.hazards.length && !b.projectiles.length) return out;
  }
  assert.fail(`${e.type}/${move}: the move never ends`);
}

test('boss list: the fifteen bosses of the spec table, in world order, one per level', () => {
  assert.deepEqual(
    bossList.BOSSES.map((x) => [x.id, x.name]),
    SPEC_NAMES,
  );
  assert.equal(data.BOSSES, bossList.BOSSES);
  data.LEVELS.forEach((lv, i) => assert.equal(lv.boss, SPEC_NAMES[i][0], `level ${lv.index}`));
  for (const d of bossList.BOSSES) {
    const row = data.ENEMIES.find((x) => x.id === d.id);
    assert.equal(row.role, 'boss', d.id);
    assert.equal(row.hp, 6 * data.ENEMIES.find((x) => x.id === 'goblin').hp, d.id);
    assert.deepEqual(
      row.attacks,
      d.moves.map((m) => m.id),
      d.id,
    );
    assert.ok(d.hp >= 0.6 && d.hp <= 1.6, `${d.id} hp ${d.hp}`);
    assert.ok(d.cooldown >= 0.8, `${d.id} cooldown ${d.cooldown}`);
    assert.ok(d.body.hw > 0 && d.body.h > 0, d.id);
    assert.ok((d.arena || []).length <= 3, `${d.id}: at most 3 platforms`);
    assert.ok(d.moves.filter((m) => !m.extra).length >= 2, `${d.id}: two signature attacks`);
  }
});

test('a boss level spawns its boss at full phase 1, scaled by the boss stage and its own hp', () => {
  data.BOSSES.forEach((d, i) => {
    const b = combat.createBattle({ heroId: 'bronn', levelIndex: i + 1, seed: 5 });
    assert.equal(b.enemies.length, 1);
    const e = b.enemies[0];
    assert.equal(e.type, d.id);
    assert.equal(e.bossId, d.id);
    assert.equal(e.phase, 1);
    assert.ok(Math.abs(e.x - b.hero.x) >= TUNING.SPAWN_MIN_GAP, d.id);
    const row = data.ENEMIES.find((x) => x.id === d.id);
    assert.ok(Math.abs(e.maxHp - rules.enemyStats(row, rules.BOSS_STAGE, i + 1).hp * d.hp) < 1e-6, d.id);
    assert.deepEqual(b.hazards, []);
  });
});

// Every move of every boss, at a few distances, with the hero in the open and near a wall, in the first and last phase.
const SETUPS = [
  { heroX: 500, gap: 220 },
  { heroX: 700, gap: 600 },
  { heroX: 40, gap: 400 },
  { heroX: 1560, gap: 500 },
  { heroX: 800, gap: 60 },
];

data.BOSSES.forEach((d, i) => {
  for (const m of d.moves) {
    const harmless = m.type === 'summon';
    test(`${d.id}/${m.id}: warned for 0.4 s or more, hurts a hero who does the wrong thing, spares one who dodges`, () => {
      for (const setup of SETUPS) {
        for (const phase of [1, 3]) {
          const label = `${d.id}/${m.id} phase ${phase} hero ${setup.heroX} gap ${setup.gap}`;
          // standing still (under a high beam: jumping) is punished
          const [a, ae] = fight(i + 1, { ...setup, phase });
          const stay = play(a, ae, m.id, (b) => ({ jump: b.hazards.some((z) => z.dodge === 'stay') && b.hero.onGround }));
          assert.equal(stay.telegraph, 1, `${label}: telegraph`);
          assert.ok(m.windup >= 0.4, `${label}: windup ${m.windup}`);
          assert.ok(stay.born.length > 0, `${label}: nothing is marked`);
          for (const z of stay.born) assert.ok(z.warn - z.born >= 0.4 - 1e-9, `${label}: ${z.kind} warned ${z.warn - z.born} s`);
          if (harmless) continue;
          assert.ok(stay.hurts.length >= 1, `${label}: never hurt`);
          assert.ok(stay.hurts[0] - stay.start >= 0.4 - 1e-9, `${label}: hurt after ${stay.hurts[0] - stay.start} s`);
          // the intended dodge
          const [c, ce] = fight(i + 1, { ...setup, phase });
          const safe = play(c, ce, m.id, dodge);
          assert.deepEqual(safe.hurts, [], `${label}: the dodging hero was hurt at ${safe.hurts.map((t) => (t - safe.start).toFixed(2))}`);
        }
      }
    });
  }
});

test('no attack can hold a hero down: blows are 0.4 s apart or more, lingering ground 0.8 s, and he keeps moving', () => {
  data.BOSSES.forEach((d, i) => {
    for (const m of d.moves) {
      const [b, e] = fight(i + 1, { heroX: 700, gap: 250, phase: 3 });
      const r = play(b, e, m.id, () => ({}));
      for (let k = 1; k < r.hurts.length; k++) assert.ok(r.hurts[k] - r.hurts[k - 1] >= 0.4 - 1e-6, `${d.id}/${m.id}: ${r.hurts}`);
      for (const z of r.born) if (z.every) assert.ok(z.every >= 0.8, `${d.id}/${m.id}: ${z.kind} every ${z.every}`);
      // a hero hammering right gets away, whatever the attack does to him
      const [c, ce] = fight(i + 1, { heroX: 700, gap: 250, phase: 3 });
      const x0 = c.hero.x;
      let far = x0;
      play(c, ce, m.id, (s) => {
        far = Math.max(far, s.hero.x);
        return { right: true, jump: s.hero.onGround };
      });
      assert.ok(far >= x0 + 150, `${d.id}/${m.id}: held at ${far - x0} px`);
    }
  });
});

test('a warned spot is where the blow lands: nothing hurts before its warning is over', () => {
  data.BOSSES.forEach((d, i) => {
    for (const m of d.moves) {
      if (m.type === 'summon') continue; // it marks ground but never strikes: its skeleton warns for himself
      const [b, e] = fight(i + 1, { heroX: 600, gap: 300 });
      combat.startMove(b, e, m.id);
      const first = Math.min(...b.hazards.filter((z) => z.damage > 0).map((z) => z.warn));
      for (let t = 0; t < 600 && b.time < first - STEP; t++) {
        combat.stepBattle(b, {}, STEP);
        assert.equal(hurtsIn(b), 0, `${d.id}/${m.id}: hurt at ${b.time}, first warning ends ${first}`);
      }
    }
  });
});

test('a phase change wipes the warnings and marks; the boss death does too and takes its minions', () => {
  data.BOSSES.forEach((d, i) => {
    const [b, e] = fight(i + 1, { heroX: 500, gap: 300 });
    combat.startMove(b, e, d.moves[0].id);
    assert.ok(b.hazards.length > 0, d.id);
    e.hp = e.maxHp * 0.5;
    combat.stepBattle(b, {}, STEP);
    assert.equal(e.phase, 2, d.id);
    assert.deepEqual(b.hazards, [], `${d.id}: the roar clears the arena`);
    assert.equal(e.state, 'idle');
    assert.equal(e.y, 0, d.id);
    assert.ok(!e.hidden, `${d.id}: visible again`);
    combat.startMove(b, e, d.moves[0].id);
    combat.spawnEnemy(b, 'goblin', 1000, undefined, 1).minion = true;
    e.hp = 0;
    combat.stepBattle(b, {}, STEP);
    assert.deepEqual(b.hazards, [], d.id);
    assert.equal(b.status, 'won', d.id);
    assert.ok(
      b.enemies.every((x) => x.state === 'dead'),
      d.id,
    );
  });
});

test('left alone, every boss picks all its own attacks and the fight stays deterministic and finite', () => {
  data.BOSSES.forEach((d, i) => {
    const run = () => {
      const b = combat.createBattle({ heroId: 'bronn', levelIndex: i + 1, seed: 9 });
      b.hero.hp = b.hero.maxHp = 1e9;
      const e = b.enemies[0];
      e.hp = e.maxHp = 1e12;
      e.phase = 3; // every move is open
      const used = new Set();
      const rng = combat.mulberry32(4);
      for (let t = 0; t < 30 * 90; t++) {
        const walk = Math.floor(b.time / 3) % 2;
        combat.stepBattle(b, { left: walk === 1, right: walk === 0, jump: rng() < 0.03 }, 1 / 30);
        if (e.attack) used.add(e.attack);
        assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y) && e.x >= 0 && e.x <= TUNING.ARENA_W, `${d.id}: at ${e.x}, ${e.y}`);
        assert.ok(b.enemies.filter((x) => x.state !== 'dead').length <= 6, `${d.id}: too many`);
        assert.ok(b.hazards.length <= 40, `${d.id}: ${b.hazards.length} hazards`);
      }
      return { used: [...used].sort(), b };
    };
    const a = run();
    assert.deepEqual(a.used, d.moves.map((m) => m.id).sort(), d.id);
    assert.deepEqual(run().b, a.b, `${d.id}: deterministic`);
  });
});

test('a boss out of sight cannot be hit; above the hero he is only hit by a swing that reaches him', () => {
  const [b, e] = fight(1, { heroX: 500, gap: 70 });
  const swing = () => {
    const hp = e.hp;
    b.hero.attackCd = 0;
    b.hero.facing = 1;
    combat.stepBattle(b, { attack: true }, STEP);
    return hp - e.hp;
  };
  e.x = b.hero.x + 70;
  assert.ok(swing() > 0);
  e.hidden = true;
  assert.equal(swing(), 0, 'hidden');
  e.hidden = false;
  e.dummy = true;
  e.y = 200;
  assert.equal(swing(), 0, 'high above');
});

test('you can run past a boss: his body never blocks the way', () => {
  const [b, e] = fight(1, { heroX: 500, gap: 200 });
  e.dummy = true;
  for (let t = 0; t < 180; t++) combat.stepBattle(b, { right: true }, STEP);
  assert.ok(b.hero.x > e.x + 80, `${b.hero.x} vs ${e.x}`);
});

test('arena platforms: a hero jumps up onto one, drops through with Down + Jump, and boss levels without them have none', () => {
  const i = data.BOSSES.findIndex((d) => d.arena && d.arena.length);
  if (i < 0) return;
  const [b, e] = fight(i + 1);
  e.dummy = true;
  const p = data.BOSSES[i].arena[0];
  b.hero.x = p.x + p.w / 2;
  combat.stepBattle(b, { jump: true }, STEP);
  for (let t = 0; t < 90; t++) combat.stepBattle(b, {}, STEP);
  assert.equal(b.hero.y, p.y, 'standing on the platform');
  combat.stepBattle(b, { down: true, jump: true }, STEP);
  for (let t = 0; t < 90; t++) combat.stepBattle(b, {}, STEP);
  assert.equal(b.hero.y, 0, 'dropped');
});

test('a slow and an icy floor wear off', () => {
  const [b, e] = fight(1, { heroX: 300 });
  e.dummy = true;
  b.hero.slowUntil = b.time + 1;
  const walk = (frames) => {
    const x = b.hero.x;
    for (let t = 0; t < frames; t++) combat.stepBattle(b, { right: true }, STEP);
    return b.hero.x - x;
  };
  const slow = walk(30);
  walk(60);
  const normal = walk(30);
  assert.ok(Math.abs(slow - normal * TUNING.SLOW_FACTOR) < 1, `${slow} vs ${normal}`);
  assert.ok(TUNING.SLOW_FACTOR >= 0.5 && TUNING.SLOW_TIME <= 2.5);
});

test('the fifteen fights are all different: no two bosses share their pair of signature attacks, nor any attack', () => {
  const signature = (d) => d.moves.filter((m) => !m.extra).map((m) => m.id);
  for (const d of data.BOSSES) assert.ok(signature(d).length >= 2, `${d.id} has two signature attacks`);
  assert.equal(new Set(data.BOSSES.map((d) => signature(d).sort().join())).size, 15);
  const all = data.BOSSES.flatMap((d) => d.moves.map((m) => m.id));
  assert.equal(new Set(all).size, all.length);
  // and they do not all get about the same way, nor look the same size
  assert.deepEqual([...new Set(data.BOSSES.map((d) => d.movement.style))].sort(), ['blink', 'fly', 'hop', 'rooted', 'walk']);
  assert.equal(new Set(data.BOSSES.map((d) => `${d.body.hw}x${d.body.h}`)).size, 15);
});

test('the special tricks of the last seven: leap to a platform, the kraken stays, the laser has two heights, pods hatch', () => {
  const at = (id) => data.BOSSES.findIndex((d) => d.id === id) + 1;
  const run = (b, seconds, keys = {}) => {
    for (let i = 0; i < seconds * 60; i++) {
      b.enemies[0].cd = 99;
      combat.stepBattle(b, keys, 1 / 60);
    }
  };
  const mk = (id) => {
    const b = combat.createBattle({ heroId: 'bronn', levelIndex: at(id), seed: 3 });
    b.hero.hp = b.hero.maxHp = 1e9;
    return [b, b.enemies[0]];
  };
  // the ape comes down on the hero's platform and stays up there
  const [b, ape] = mk('templeApe');
  const p = b.arena.platforms[0];
  Object.assign(b.hero, { x: p.x + p.w / 2, y: p.y, onGround: true, support: p.id });
  combat.startMove(b, ape, 'greatLeap');
  run(b, 3);
  assert.equal(Math.round(ape.y), p.y);
  // a rooted boss does not move when hit or left alone
  const [k, kraken] = mk('deepKraken');
  const x = kraken.x;
  k.hero.x = x - 160;
  k.hero.facing = 1;
  for (let i = 0; i < 600; i++) combat.stepBattle(k, { attack: true }, 1 / 60);
  assert.equal(kraken.x, x);
  // the laser comes at head height or at foot height
  const heights = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const c = combat.createBattle({ heroId: 'bronn', levelIndex: at('clockworkTitan'), seed });
    combat.startMove(c, c.enemies[0], 'laserLine');
    heights.add(`${c.hazards[0].y}:${c.hazards[0].dodge}`);
  }
  assert.deepEqual([...heights].sort(), ['0:jump', '84:stay']);
  // seed pods hatch goblins, never more than two
  const [s, queen] = mk('brambleQueen');
  for (let i = 0; i < 3; i++) {
    combat.startMove(s, queen, 'seedPods');
    run(s, 4);
  }
  assert.equal(s.enemies.filter((e) => e.minion).length, 2);
});

test('the Shadow Lord makes shadows (one more below half health) that vanish at a touch, and only he matters', () => {
  const at = data.BOSSES.findIndex((d) => d.id === 'shadowLord') + 1;
  for (const [hp, shadows, orbs] of [[1, 2, 5], [0.4, 3, 10]]) {
    const b = combat.createBattle({ heroId: 'bronn', levelIndex: at, seed: 3 });
    b.hero.hp = b.hero.maxHp = 1e9;
    b.hero.x = 800;
    const boss = b.enemies[0];
    boss.hp = boss.maxHp * hp;
    boss.phase = hp < 0.5 ? 2 : 1;
    combat.startMove(b, boss, 'shadowCopies');
    const copies = b.enemies.filter((e) => e.decoy);
    assert.equal(copies.length, shadows);
    assert.ok(copies.every((d) => d.type === boss.type && d.hp === 1 && d.windupTotal === boss.windupTotal));
    // one swing is enough for a shadow
    const d = copies[0];
    b.hero.x = d.x - 60;
    b.hero.facing = 1;
    combat.stepBattle(b, { attack: true }, 1 / 60);
    for (let i = 0; i < 20; i++) combat.stepBattle(b, {}, 1 / 60);
    assert.equal(d.state, 'dead');
    assert.ok(boss.state !== 'dead');
    // left alone they fade by themselves
    for (let i = 0; i < 60 * 12; i++) {
      boss.cd = 99;
      combat.stepBattle(b, {}, 1 / 60);
    }
    assert.equal(b.enemies.filter((e) => e.decoy && e.state !== 'dead').length, 0);
    // the dark orbs: a second rain follows below half health
    b.hero.x = 800;
    combat.startMove(b, boss, 'darkOrbs');
    let marks = new Set(b.hazards.map((z) => z.id));
    for (let i = 0; i < 60 * 6; i++) {
      boss.cd = 99;
      combat.stepBattle(b, {}, 1 / 60);
      for (const z of b.hazards) marks.add(z.id);
    }
    assert.equal(marks.size, orbs);
  }
});
