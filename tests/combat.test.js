'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const data = require('../js/data.js');
const rules = require('../js/rules.js');
const combat = require('../js/combat.js');

const { TUNING } = combat;
const FRAME = 1 / 30;
const IDLE = { left: false, right: false, jump: false, attack: false, dash: false, special: false };

function inp(o) {
  return Object.assign({}, IDLE, o);
}

function heroDef(id) {
  return data.HEROES.find((h) => h.id === id);
}

// Starter loadout: the hero's own weapon type, Normal rarity, level 0, no stones.
function battle(heroId, opts = {}) {
  return combat.createBattle(
    Object.assign(
      {
        heroId,
        weapon: { type: heroDef(heroId).ownWeapon, rarity: 0, level: 0, stones: [] },
        heroLevel: 0,
        levelIndex: 1,
        deaths: 0,
        seed: 42,
      },
      opts
    )
  );
}

// Replace the wave with one hand-placed enemy. A dummy has no AI (never moves or attacks).
function solo(b, type, x, dummy = true) {
  b.enemies = [];
  const e = combat.spawnEnemy(b, type, x);
  e.dummy = dummy;
  return e;
}

// Steps whole frames; returns every event emitted along the way, tagged with the battle time.
function run(b, seconds, held = {}) {
  const out = [];
  const n = Math.round(seconds / FRAME);
  for (let i = 0; i < n; i++) {
    combat.stepBattle(b, inp(held), FRAME);
    for (const ev of b.events) out.push(Object.assign({ t: b.time }, ev));
  }
  return out;
}

function press(b, key, held = {}) {
  combat.stepBattle(b, inp(Object.assign({}, held, { [key]: true })), FRAME);
  return b.events.slice();
}

function types(events) {
  return events.map((e) => e.type);
}

function count(events, type) {
  return events.filter((e) => e.type === type).length;
}

function living(b) {
  return b.enemies.filter((e) => e.state !== 'dead');
}

function baseHit(heroId, weaponType) {
  const w = data.WEAPONS.find((x) => x.type === weaponType);
  const own = heroDef(heroId).ownWeapon === weaponType ? 1.15 : 1;
  return rules.attackDamage(w.baseDamage, 0, 0, 0) * own;
}

const close = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

test('createBattle builds a running battle with the hero on the ground and wave 1', () => {
  const b = battle('lirel');
  assert.equal(b.status, 'running');
  assert.equal(b.time, 0);
  assert.equal(b.wave, 1);
  assert.equal(b.coinsEarned, 0);
  assert.deepEqual(b.events, []);
  assert.equal(b.hero.y, 0);
  assert.equal(b.hero.hp, heroDef('lirel').hp);
  assert.equal(b.hero.maxHp, heroDef('lirel').hp);
  assert.equal(b.hero.facing, 1);
  const wave1 = data.LEVELS[0].waves[0];
  assert.equal(living(b).length, wave1.reduce((n, g) => n + g.count, 0)); // L1 wave 1 (goblins only)
  for (const e of b.enemies) {
    assert.equal(e.type, wave1[0].enemy);
    assert.ok(e.x >= 0 && e.x <= TUNING.ARENA_W);
    assert.ok(Math.abs(e.x - b.hero.x) >= 300, 'enemies do not spawn on top of the hero');
  }
});

test('createBattle throws for an unknown heroId', () => {
  assert.throws(() => battle('lirel', { heroId: 'nobody' }), /unknown heroId 'nobody'/);
});

test('createBattle throws for an unknown levelIndex', () => {
  assert.throws(() => battle('lirel', { levelIndex: 99 }), /unknown levelIndex 99/);
  assert.throws(() => battle('lirel', { levelIndex: 0 }), /unknown levelIndex 0/);
});

test('createBattle throws for an unknown weapon type', () => {
  const weapon = { type: 'club', rarity: 0, level: 0, stones: [] };
  assert.throws(() => battle('lirel', { weapon }), /unknown weapon type 'club'/);
});

test('spawning an enemy missing from a per-enemy TUNING table throws instead of using goblin values', () => {
  const b = battle('lirel');
  assert.throws(() => combat.spawnEnemy(b, 'dragon', 800), /unknown enemy 'dragon'/);
  for (const table of ['ENEMY_BODY', 'ENEMY_REACH', 'ENEMY_COOLDOWN']) {
    const saved = TUNING[table].wolf;
    delete TUNING[table].wolf;
    try {
      assert.throws(() => combat.spawnEnemy(b, 'wolf', 800), new RegExp(`TUNING.${table} entry for enemy 'wolf'`));
    } finally {
      TUNING[table].wolf = saved;
    }
  }
  assert.equal(combat.spawnEnemy(b, 'wolf', 800).type, 'wolf', 'restored tables work again');
});

test('mulberry32 and mulberryNext share one algorithm matching the reference mulberry32', () => {
  // reference implementation (same as tests/rules.test.js)
  function reference(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const ref = reference(42);
  const gen = combat.mulberry32(42);
  let state = 42;
  for (let i = 0; i < 100; i++) {
    const want = ref();
    const r = combat.mulberryNext(state);
    state = r.state;
    assert.equal(r.value, want);
    assert.equal(gen(), want);
  }
});

test('holding right for 1 s moves hero speed*1 px and stops at arena bounds', () => {
  const b = battle('lirel');
  solo(b, 'goblin', 60); // behind the hero, out of the way
  const x0 = b.hero.x;
  run(b, 1, { right: true });
  assert.ok(close(b.hero.x - x0, heroDef('lirel').speed * 1, 1e-6), `moved ${b.hero.x - x0}`);
  assert.equal(b.hero.facing, 1);
  run(b, 10, { right: true });
  assert.equal(b.hero.x, TUNING.ARENA_W - TUNING.HERO_HALF_W);

  const c = battle('bronn');
  solo(c, 'goblin', 1500);
  run(c, 1, { left: true });
  assert.ok(close(c.hero.x, TUNING.HERO_START_X - heroDef('bronn').speed));
  assert.equal(c.hero.facing, -1);
  run(c, 10, { left: true });
  assert.equal(c.hero.x, TUNING.HERO_HALF_W);
});

test('jump leaves the ground and lands; no mid-air jump', () => {
  const a = battle('lirel');
  const b = battle('lirel');
  solo(a, 'goblin', 1500);
  solo(b, 'goblin', 1500);
  press(a, 'jump');
  press(b, 'jump');
  run(a, 0.2);
  run(b, 0.2);
  assert.ok(a.hero.y > 0, 'hero is airborne');
  press(a, 'jump'); // mid-air: must be ignored
  combat.stepBattle(b, inp({}), FRAME);
  assert.deepEqual(a, b, 'a mid-air jump press changes nothing');
  const peak = (TUNING.JUMP_VELOCITY * TUNING.JUMP_VELOCITY) / (2 * TUNING.GRAVITY);
  let maxY = a.hero.y;
  for (let i = 0; i < 60 && a.hero.y > 0; i++) {
    combat.stepBattle(a, inp({}), FRAME);
    maxY = Math.max(maxY, a.hero.y);
  }
  assert.equal(a.hero.y, 0, 'landed');
  assert.equal(a.hero.vy, 0);
  assert.ok(maxY > peak * 0.9 && maxY <= peak + 1e-6, `peak ${maxY} vs ${peak}`);
  press(a, 'jump');
  assert.ok(a.hero.y > 0, 'can jump again after landing');
});

test('three attacks in 0.6 s windows deal [1,1,1.5] x attackDamage to a dummy', () => {
  const b = battle('bronn'); // sword, own weapon => x1.15
  const d = solo(b, 'goblin', b.hero.x + 50);
  d.hp = d.maxHp = 1000;
  const base = baseHit('bronn', 'sword');
  const deltas = [];
  let combos = [];
  for (let i = 0; i < 3; i++) {
    const before = d.hp;
    const ev = press(b, 'attack');
    assert.ok(types(ev).includes('hit'));
    deltas.push(before - d.hp);
    combos.push(b.hero.combo);
    run(b, 0.4); // next press lands inside the 0.6 s combo window
  }
  assert.ok(close(deltas[0], base) && close(deltas[1], base) && close(deltas[2], base * 1.5), `${deltas}`);
  assert.deepEqual(combos, [0, 1, 2]);
  // After the third hit the combo starts again from 1x.
  let before = d.hp;
  press(b, 'attack');
  assert.ok(close(before - d.hp, base));
  // Waiting longer than the window resets the combo.
  run(b, 0.4);
  before = d.hp;
  press(b, 'attack');
  assert.ok(close(before - d.hp, base), 'second hit inside window is still 1x');
  run(b, 0.8);
  before = d.hp;
  press(b, 'attack');
  assert.ok(close(before - d.hp, base), 'window expired: back to 1x');
  assert.equal(b.hero.combo, 0);
});

test('melee misses a dummy out of reach or behind the hero', () => {
  const b = battle('bronn');
  const d = solo(b, 'goblin', b.hero.x + 200);
  press(b, 'attack');
  assert.equal(d.hp, d.maxHp);
  d.x = b.hero.x - 50; // behind (hero faces right)
  run(b, 0.5);
  press(b, 'attack');
  assert.equal(d.hp, d.maxHp);
});

test('ranged weapons fire a projectile that hits the first enemy within reach', () => {
  const b = battle('lirel'); // bow, reach 420
  const near = solo(b, 'goblin', b.hero.x + 300);
  near.hp = near.maxHp = 1000;
  const ev = press(b, 'attack');
  assert.equal(count(ev, 'hit'), 0, 'arrow is in flight, not instant');
  assert.equal(b.projectiles.length, 1);
  run(b, 1);
  assert.ok(close(near.maxHp - near.hp, baseHit('lirel', 'bow')));
  assert.equal(b.projectiles.length, 0);

  const c = battle('lirel');
  const far = solo(c, 'goblin', c.hero.x + 600); // beyond bow reach
  press(c, 'attack');
  run(c, 2);
  assert.equal(far.hp, far.maxHp);
  assert.equal(c.projectiles.length, 0, 'arrow expires at its reach');
});

test('hero level, stones and non-own weapons scale stats', () => {
  const b = battle('lirel', {
    heroLevel: 5,
    weapon: {
      type: 'sword',
      rarity: 0,
      level: 0,
      stones: [
        { stat: 'health', rarity: 0 },
        { stat: 'speed', rarity: 0 },
      ],
    },
  });
  const lv = rules.heroLevelMult(5);
  assert.ok(close(b.hero.maxHp, heroDef('lirel').hp * lv * 1.1));
  assert.equal(b.hero.hp, b.hero.maxHp);
  const d = solo(b, 'goblin', b.hero.x + 50);
  d.hp = d.maxHp = 1000;
  press(b, 'attack');
  assert.ok(close(d.maxHp - d.hp, baseHit('lirel', 'sword') * lv), 'sword is not lirel own weapon: no x1.15');
  d.x = 1500;
  const x0 = b.hero.x;
  run(b, 1, { right: true });
  assert.ok(close(b.hero.x - x0, heroDef('lirel').speed * 1.05));

  // crit stones: every hit is either 1x or 2x, and both happen.
  const stones = [0, 1, 2, 3].map(() => ({ stat: 'crit', rarity: 7 }));
  const c = battle('bronn', { weapon: { type: 'sword', rarity: 0, level: 0, stones } });
  const t = solo(c, 'goblin', c.hero.x + 50);
  t.hp = t.maxHp = 1e6;
  const seen = new Set();
  for (let i = 0; i < 60; i++) {
    const before = t.hp;
    press(c, 'attack');
    run(c, 0.8); // keep the combo at its first hit
    const dmg = before - t.hp;
    const base = baseHit('bronn', 'sword');
    assert.ok(close(dmg, base) || close(dmg, base * 2), `damage ${dmg}`);
    seen.add(close(dmg, base) ? 1 : 2);
  }
  assert.deepEqual([...seen].sort(), [1, 2]);
});

test('dash: hero takes 0 damage during 0.25 s, dash again before 0.8 s is ignored', () => {
  // Hero pinned against the left wall facing left; a goblin right behind it starts an attack.
  function setup() {
    const b = battle('lirel');
    b.hero.x = TUNING.HERO_HALF_W;
    b.hero.facing = -1;
    const g = solo(b, 'goblin', TUNING.HERO_HALF_W + 45, false);
    g.cd = 0;
    let ev = [];
    for (let i = 0; i < 30 && !types(ev).includes('telegraph'); i++) ev = run(b, FRAME, { left: true });
    assert.ok(types(ev).includes('telegraph'));
    run(b, 0.4, { left: true }); // ~0.1 s of windup left
    return b;
  }
  const control = setup();
  const hurtCtl = run(control, 0.25, { left: true });
  assert.equal(count(hurtCtl, 'hurt'), 1, 'without a dash the attack lands');
  assert.ok(control.hero.hp < control.hero.maxHp);

  const b = setup();
  const ev = press(b, 'dash', { left: true });
  assert.equal(count(ev, 'dash'), 1);
  // the dash started at the beginning of this frame
  assert.ok(close(b.hero.invulnUntil - (b.time - FRAME), TUNING.DASH_INVULN, 1e-9));
  assert.ok(b.hero.dashCd > TUNING.DASH_COOLDOWN - FRAME && b.hero.dashCd <= TUNING.DASH_COOLDOWN);
  const during = run(b, 0.2, { left: true });
  assert.equal(count(during, 'hurt'), 0);
  assert.equal(b.hero.hp, b.hero.maxHp, 'the attack resolved during the invulnerable window');

  // 0.3 s after the dash, another press is ignored.
  run(b, 0.1);
  const cd = b.hero.dashCd;
  assert.ok(cd > 0);
  const again = press(b, 'dash');
  assert.equal(count(again, 'dash'), 0);
  assert.ok(close(b.hero.dashCd, cd - FRAME));
  run(b, 0.6);
  assert.equal(b.hero.dashCd, 0);
  assert.equal(count(press(b, 'dash'), 'dash'), 1, 'after 0.8 s the dash works again');
});

test('dash moves the hero quickly in the held direction', () => {
  const b = battle('merlon');
  solo(b, 'goblin', 1500);
  const x0 = b.hero.x;
  press(b, 'dash', { left: true });
  run(b, 0.3);
  assert.ok(x0 - b.hero.x > 150, `dashed ${x0 - b.hero.x} px`);
});

test("enemy emits 'telegraph' and deals no damage for the first 0.4 s of its attack", () => {
  for (const def of data.ENEMIES) assert.ok(def.windup >= 0.4, `${def.id} windup >= 0.4`);

  // every non-boss enemy: a telegraph first, then at least 0.4 s (its windup) before the hero takes any damage
  for (const def of data.ENEMIES.filter((d) => d.role !== 'boss')) {
    const b = battle('lirel');
    const e = solo(b, def.id, b.hero.x + 250, false);
    let t0 = null;
    let hurtAt = null;
    for (let i = 0; i < 300 && hurtAt === null; i++) {
      combat.stepBattle(b, inp({}), FRAME);
      for (const ev of b.events) {
        if (ev.type === 'telegraph' && t0 === null) {
          t0 = b.time;
          assert.equal(e.state, 'windup', def.id);
          assert.equal(typeof ev.x, 'number');
          assert.equal(typeof ev.y, 'number');
        }
        if (ev.type === 'hurt') hurtAt = b.time;
      }
      if (t0 !== null && b.time - t0 < 0.4) assert.equal(b.hero.hp, b.hero.maxHp, `${def.id}: no damage during windup`);
    }
    assert.ok(t0 !== null && hurtAt !== null, `${def.id} telegraphs and then hurts a hero standing still`);
    assert.ok(hurtAt - t0 >= def.windup - FRAME, `${def.id}: hurt ${hurtAt - t0} s after the telegraph`);
    // a melee blow lands exactly when the windup ends (a projectile needs time to fly)
    if (!def.ranged) assert.ok(hurtAt - t0 <= def.windup + FRAME, `${def.id}: hit after ${hurtAt - t0}s`);
    if (def.id === 'goblin') assert.ok(close(b.hero.maxHp - b.hero.hp, def.damage));
  }
});

test('mushroom keeps its distance and fires projectiles; jumping dodges them', () => {
  const b = battle('bronn', { levelIndex: 3 });
  b.hero.hp = b.hero.maxHp = 1e6;
  const m = solo(b, 'mushroom', b.hero.x + 100, false);
  const ev = run(b, 8);
  const gap = Math.abs(m.x - b.hero.x);
  assert.ok(gap >= TUNING.RANGED_KEEP - TUNING.RANGED_BAND - 20 && gap <= TUNING.RANGED_KEEP + TUNING.RANGED_BAND + 10, `mushroom backs off to ${gap} px`);
  assert.ok(count(ev, 'telegraph') >= 3);
  assert.ok(count(ev, 'hurt') >= 1, 'its spores hit a hero standing still');
  const far = battle('bronn', { levelIndex: 3 });
  far.hero.hp = far.hero.maxHp = 1e6;
  const m2 = solo(far, 'mushroom', 1500, false);
  run(far, 30); // mushrooms are slow (55 px/s)
  const gap2 = Math.abs(m2.x - far.hero.x);
  assert.ok(gap2 >= TUNING.RANGED_KEEP - TUNING.RANGED_BAND - 20 && gap2 <= TUNING.RANGED_KEEP + TUNING.RANGED_BAND + 10, `mushroom approaches to ${gap2} px`);

  // a spore flies at knee height: a hero at the top of a jump is not hit by it
  const j = battle('lirel', { levelIndex: 3 });
  const m3 = solo(j, 'mushroom', j.hero.x + 350, false);
  m3.cd = 0;
  let hurt = 0;
  for (let i = 0; i < 120; i++) {
    const near = j.projectiles.some((p) => p.owner === 'enemy' && Math.abs(p.x - j.hero.x) < 120);
    combat.stepBattle(j, inp({ jump: near }), FRAME);
    hurt += count(j.events, 'hurt');
  }
  assert.equal(hurt, 0, 'jumping over the spores avoids them');
});

test('imp fires embers that jumping avoids', () => {
  const b = battle('bronn', { levelIndex: 11 });
  b.hero.hp = b.hero.maxHp = 1e6;
  const imp = solo(b, 'imp', b.hero.x + 100, false);
  imp.blinkUntil = 1e9; // no blinking in this part: it backs off on foot like the mushroom
  const ev = run(b, 8);
  const gap = Math.abs(imp.x - b.hero.x);
  assert.ok(gap >= TUNING.RANGED_KEEP - TUNING.RANGED_BAND - 20 && gap <= TUNING.RANGED_KEEP + TUNING.RANGED_BAND + 10, `imp backs off to ${gap} px`);
  assert.ok(count(ev, 'telegraph') >= 3);
  assert.ok(count(ev, 'hurt') >= 1, 'its embers hit a hero standing still');
  assert.ok(b.projectiles.every((p) => p.kind === 'ember'), 'the imp throws embers, not spores');

  const far = battle('bronn', { levelIndex: 11 });
  far.hero.hp = far.hero.maxHp = 1e6;
  const imp2 = solo(far, 'imp', 1500, false);
  run(far, 30); // imps walk at 60 px/s
  const gap2 = Math.abs(imp2.x - far.hero.x);
  assert.ok(gap2 >= TUNING.RANGED_KEEP - TUNING.RANGED_BAND - 20 && gap2 <= TUNING.RANGED_KEEP + TUNING.RANGED_BAND + 10, `imp approaches to ${gap2} px`);

  // an ember flies at knee height: a hero at the top of a jump is not hit by it
  const j = battle('lirel', { levelIndex: 11 });
  const imp3 = solo(j, 'imp', j.hero.x + 350, false);
  imp3.cd = 0;
  let hurt = 0;
  let shots = 0;
  for (let i = 0; i < 120; i++) {
    const near = j.projectiles.some((p) => p.owner === 'enemy' && Math.abs(p.x - j.hero.x) < 120);
    combat.stepBattle(j, inp({ jump: near }), FRAME);
    hurt += count(j.events, 'hurt');
    shots += j.projectiles.filter((p) => p.kind === 'ember' && p.owner === 'enemy' && p.traveled < 20).length;
  }
  assert.ok(shots >= 1, 'the imp shot at least once');
  assert.equal(hurt, 0, 'jumping over the embers avoids them');
});

test('imp blinks away when the hero comes within BLINK_TRIGGER, at most once per BLINK_COOLDOWN, inside the arena', () => {
  assert.equal(TUNING.BLINK_TRIGGER, 120);
  assert.equal(TUNING.BLINK_COOLDOWN, 10);
  const hw = TUNING.ENEMY_BODY.imp.hw;
  const W = TUNING.ARENA_W;

  // the hero keeps chasing the imp: it blinks (never twice within the cooldown) and stays in the arena
  const b = battle('bronn', { levelIndex: 11 });
  b.hero.hp = b.hero.maxHp = 1e9;
  const imp = solo(b, 'imp', b.hero.x + 120, false);
  const blinks = [];
  for (let i = 0; i < 30 * 30; i++) {
    const before = imp.x;
    combat.stepBattle(b, inp({ right: imp.x > b.hero.x, left: imp.x < b.hero.x }), FRAME); // chases it
    for (const ev of b.events) {
      if (ev.type !== 'blink') continue;
      blinks.push(b.time);
      assert.ok(Math.abs(before - b.hero.x) < TUNING.BLINK_TRIGGER + 10, 'it blinked because the hero was close');
      assert.ok(close(Math.abs(imp.x - b.hero.x), TUNING.RANGED_KEEP, 25), `landed ${Math.abs(imp.x - b.hero.x)} px away`);
    }
    assert.ok(imp.x >= hw && imp.x <= W - hw, `imp inside the arena at ${imp.x}`);
  }
  assert.ok(blinks.length >= 2, `blinked ${blinks.length} times`);
  for (let i = 1; i < blinks.length; i++) assert.ok(blinks[i] - blinks[i - 1] >= TUNING.BLINK_COOLDOWN - FRAME);

  // cornered at either wall, the hero walks up to it: it blinks to the side with room, never out of the arena
  for (const side of [1, -1]) {
    const c = battle('bronn', { levelIndex: 11 });
    c.hero.hp = c.hero.maxHp = 1e9;
    const corner = side > 0 ? W - hw : hw;
    c.hero.x = corner - side * 600;
    const i2 = solo(c, 'imp', corner, false);
    i2.cd = 99; // it only blinks in this test
    const ev = run(c, 6, side > 0 ? { right: true } : { left: true });
    assert.equal(count(ev, 'blink'), 1, `side ${side}: blinked once within the cooldown`);
    assert.ok(i2.x >= hw && i2.x <= W - hw);
    assert.ok((c.hero.x - i2.x) * side > 250, `side ${side}: it landed behind the hero, on the side with room`);
  }
});

test('the blink needs the imp to be idle: not while it winds up, and not for a hero farther than the trigger', () => {
  const b = battle('bronn', { levelIndex: 11 });
  b.hero.hp = b.hero.maxHp = 1e9;
  const imp = solo(b, 'imp', b.hero.x + 300, false);
  imp.cd = 99;
  assert.equal(count(run(b, 2), 'blink'), 0, 'a hero 300 px away does not trigger it');
  imp.x = b.hero.x + 100;
  imp.state = 'windup';
  imp.attack = 'ember';
  imp.timer = 0.5;
  assert.equal(count(run(b, 0.3), 'blink'), 0, 'it finishes its telegraphed attack first');
});

test('bat: flies at the hero on the ground box, the hero hits it with a sword and a jump over it dodges', () => {
  const b = battle('bronn', { levelIndex: 6 });
  const bat = solo(b, 'bat', b.hero.x + 60);
  assert.ok(swingAt(b, bat) > 0, 'a sword swing hits the bat');
  // standing at the bat while it winds up, a hero that is up in the air is not hurt by its bite
  const j = battle('bronn', { levelIndex: 6 });
  j.hero.hp = j.hero.maxHp = 1e6;
  const bat2 = solo(j, 'bat', j.hero.x + 60, false);
  bat2.cd = 0;
  let hurt = 0;
  for (let i = 0; i < 90; i++) {
    combat.stepBattle(j, inp({ jump: bat2.state === 'windup' && j.hero.onGround }), FRAME);
    hurt += count(j.events, 'hurt');
  }
  assert.equal(hurt, 0, 'a hero that jumps at the telegraph is not bitten');
});

const SPECIAL_TEST = "each hero's special damages enemies in its area, emits 'special', and a second press within 8 s does nothing";
test(SPECIAL_TEST, () => {
  const cases = {
    lirel: { mult: TUNING.ARROW_RAIN_MULT, inside: [300, 150, 450], outside: [600, 80], wait: 0.1 },
    merlon: { mult: TUNING.FIREBALL_MULT, inside: [250, 330], outside: [600], wait: 1.2 },
    bronn: { mult: TUNING.SHIELD_CHARGE_MULT, inside: [100, 200], outside: [700], wait: 0.6 },
    // rix blinks behind the nearest enemy and strikes only it; the one 380 away is not hit
    rix: { mult: TUNING.SHADOW_STEP_MULT, inside: [200], outside: [380], wait: 0.1, endsBehind: 200 },
    alda: { mult: TUNING.WHIRLWIND_MULT, inside: [100, -120], outside: [300], wait: 0.1 },
    grokh: { mult: TUNING.QUAKE_MULT, inside: [200, -250], outside: [450], wait: 0.1 },
  };
  for (const [heroId, c] of Object.entries(cases)) {
    const b = battle(heroId);
    b.enemies = [];
    const x0 = b.hero.x;
    const mk = (dx) => {
      const e = combat.spawnEnemy(b, 'goblin', x0 + dx);
      e.dummy = true;
      e.hp = e.maxHp = 1000;
      return e;
    };
    const ins = c.inside.map(mk);
    const outs = c.outside.map(mk);
    const ev = press(b, 'special');
    assert.equal(count(ev, 'special'), 1, `${heroId} emits special`);
    assert.ok(close(b.hero.specialCd, TUNING.SPECIAL_COOLDOWN, FRAME));
    run(b, c.wait);
    const dmg = baseHit(heroId, heroDef(heroId).ownWeapon) * c.mult;
    for (const e of ins) assert.ok(close(e.maxHp - e.hp, dmg), `${heroId}: enemy at ${e.x} took ${e.maxHp - e.hp}`);
    for (const e of outs) assert.equal(e.hp, e.maxHp, `${heroId}: enemy at ${e.x} untouched`);
    if (c.endsBehind) assert.ok(b.hero.x > x0 + c.endsBehind, `${heroId} ends behind the first enemy (${b.hero.x - x0})`);

    const hp = b.enemies.map((e) => e.hp);
    run(b, 2);
    const again = press(b, 'special');
    assert.equal(count(again, 'special'), 0, `${heroId}: on cooldown`);
    run(b, 2);
    assert.deepEqual(
      b.enemies.map((e) => e.hp),
      hp
    );
    run(b, 4.2);
    assert.equal(count(press(b, 'special'), 'special'), 1, `${heroId}: ready again after 8 s`);
  }
});

// Specials never hurt the hero: no 'hurt' event and no hp lost while using one next to a helpless enemy.
test('the new specials never damage the hero', () => {
  for (const heroId of ['rix', 'alda', 'grokh']) {
    const b = battle(heroId);
    solo(b, 'goblin', b.hero.x + 100);
    const hp = b.hero.hp;
    const ev = run(b, 1, { special: true });
    assert.equal(count(ev, 'hurt'), 0);
    assert.equal(b.hero.hp, hp);
  }
});

test('shadow step lands just behind the nearest enemy in range, facing it, hitting only that one once', () => {
  const b = battle('rix');
  b.enemies = [];
  const x0 = b.hero.x;
  const far = combat.spawnEnemy(b, 'goblin', x0 + 380);
  const near = combat.spawnEnemy(b, 'goblin', x0 + 200);
  for (const e of [far, near]) Object.assign(e, { dummy: true, hp: 1000, maxHp: 1000 });
  const ev = press(b, 'special');
  assert.equal(count(ev, 'special'), 1);
  assert.equal(count(ev, 'hit'), 1, 'exactly one hit');
  assert.ok(b.hero.x > near.x && b.hero.x - near.x < 60, `just behind it: ${b.hero.x - near.x}`);
  assert.equal(b.hero.facing, -1, 'faces the enemy it passed');
  assert.ok(b.hero.invulnUntil - b.time > TUNING.SHADOW_STEP_INVULN - 2 * FRAME);
  assert.equal(far.hp, far.maxHp);
  // an enemy to the left is found too, and the hero ends on its far side facing right
  const l = battle('rix');
  const e = solo(l, 'goblin', l.hero.x - 150);
  e.hp = e.maxHp = 1000;
  press(l, 'special');
  assert.ok(l.hero.x < e.x && l.hero.facing === 1);
  assert.ok(e.hp < e.maxHp);
});

test('shadow step beside an arena wall lands in front of the enemy rather than inside it', () => {
  const b = battle('rix');
  b.hero.x = 1300;
  const e = solo(b, 'goblin', TUNING.ARENA_W - 24);
  press(b, 'special');
  assert.ok(Math.abs(b.hero.x - e.x) >= TUNING.HERO_HALF_W + 22, `not overlapping: ${b.hero.x} vs ${e.x}`);
  assert.equal(b.hero.facing, 1);
  assert.ok(b.hero.x <= TUNING.ARENA_W - TUNING.HERO_HALF_W);
});

test('shadow step with no enemy in range dashes 200 px and is invulnerable 0.3 s', () => {
  const b = battle('rix');
  solo(b, 'goblin', b.hero.x + 700);
  const x0 = b.hero.x;
  const ev = press(b, 'special');
  assert.equal(count(ev, 'special'), 1);
  assert.equal(count(ev, 'hit'), 0);
  assert.ok(close(b.hero.x - x0, 200, 1), `moved ${b.hero.x - x0}`);
  assert.ok(close(b.hero.invulnUntil - (b.time - FRAME), TUNING.SHADOW_STEP_INVULN, 1e-6), 'invulnerable for 0.3 s');
  // a blow that lands inside the window does nothing; the same blow after it hurts
  const bite = () => {
    const g = combat.spawnEnemy(b, 'goblin', b.hero.x + 30);
    Object.assign(g, { state: 'windup', attack: 'melee', timer: 0.01, facing: -1 });
    const hp = b.hero.hp;
    combat.stepBattle(b, inp(), FRAME);
    g.state = 'dead';
    return hp - b.hero.hp;
  };
  assert.equal(bite(), 0, 'invulnerable right after the step');
  run(b, 0.45);
  assert.ok(bite() > 0, 'vulnerable again after the window');
});

// A knocked-back enemy needs an AI (dummies never move), so these stand still on a long cooldown.
function stander(b, x) {
  const e = combat.spawnEnemy(b, 'goblin', x);
  Object.assign(e, { cd: 99, speedMul: 0, hp: 1000, maxHp: 1000 });
  return e;
}

test('alda whirlwind throws enemies outward; grokh quake skips enemies in the air and throws grounded ones outward', () => {
  const w = battle('alda');
  w.enemies = [];
  const near = stander(w, w.hero.x + 80);
  const left = stander(w, w.hero.x - 100);
  press(w, 'special');
  run(w, 0.2);
  assert.ok(near.hp < near.maxHp && left.hp < left.maxHp);
  assert.ok(near.x > w.hero.x + 80 && left.x < w.hero.x - 100, 'both pushed away');

  const q = battle('grokh');
  q.enemies = [];
  const air = stander(q, q.hero.x + 150);
  air.y = 80; // airborne (a pouncing beast)
  const ground = stander(q, q.hero.x - 150);
  press(q, 'special');
  run(q, 0.2);
  assert.equal(air.hp, air.maxHp, 'an enemy in the air is not hit');
  assert.ok(ground.hp < ground.maxHp && ground.x < q.hero.x - 150, 'a grounded one is hit and thrown outward');
});

test('daggers attack more often than the axe in 2 s of held attack (counted hit events on a dummy)', () => {
  const hits = (heroId) => {
    const b = battle(heroId);
    const e = solo(b, 'goblin', b.hero.x + 40);
    e.hp = e.maxHp = 1e9;
    return count(run(b, 2, { attack: true }), 'hit');
  };
  const dagger = hits('rix');
  const spear = hits('alda');
  const axe = hits('grokh');
  assert.ok(dagger > spear && spear > axe, `dagger ${dagger}, spear ${spear}, axe ${axe}`);
  assert.ok(dagger >= 8 && dagger <= 10 && axe >= 5 && axe <= 7, `cooldown 0.21 / 0.33: ${dagger}, ${axe}`);
});

test('the spear reaches 105 px and the dagger only 50: a dummy at 130 is hit by one and not the other', () => {
  const swing = (heroId, dx) => {
    const b = battle(heroId);
    const e = solo(b, 'goblin', b.hero.x + dx);
    run(b, 0.3, { attack: true });
    return e.hp < e.maxHp;
  };
  assert.ok(swing('alda', 100 + 22 - 2));
  assert.ok(!swing('alda', 105 + 22 + 10));
  assert.ok(swing('rix', 50 + 22 - 2));
  assert.ok(!swing('rix', 50 + 22 + 10));
});

test('bronn shield charge travels 260 px and knocks enemies back', () => {
  const b = battle('bronn');
  b.enemies = [];
  const g = combat.spawnEnemy(b, 'goblin', b.hero.x + 120);
  g.hp = g.maxHp = 1000;
  g.cd = 99;
  const x0 = b.hero.x;
  press(b, 'special');
  run(b, 0.5);
  assert.ok(close(b.hero.x - x0, TUNING.SHIELD_CHARGE_DIST, 1), `charged ${b.hero.x - x0}`);
  assert.ok(g.x > x0 + 120 + 40, 'goblin was knocked back');
});

const WAVES_TEST =
  'three waves: next wave spawns only when the current one is dead; status won and coinsEarned === levelCoins after the last';
test(WAVES_TEST, () => {
  const b = battle('lirel', { levelIndex: 1 });
  b.hero.hp = b.hero.maxHp = 1e9;
  const sizes = data.LEVELS[0].waves.map((w) => w.reduce((s, g) => s + g.count, 0));
  for (let w = 1; w <= 3; w++) {
    assert.equal(b.wave, w);
    assert.equal(living(b).length, sizes[w - 1]);
    // kill all but one: the wave does not advance
    const alive = living(b);
    for (const e of alive.slice(1)) e.hp = 0;
    const ev = run(b, 3);
    assert.ok(count(ev, 'enemyDead') >= sizes[w - 1] - 1);
    assert.equal(b.wave, w);
    assert.equal(b.status, 'running');
    assert.equal(b.coinsEarned, 0);
    alive[0].hp = 0;
    if (w < 3) {
      run(b, 3);
      assert.equal(b.status, 'running');
    }
  }
  const ev = run(b, 3);
  assert.equal(b.status, 'won');
  assert.equal(count(ev, 'win'), 1);
  assert.equal(b.coinsEarned, rules.levelCoins(1, 1));

  const boss = battle('lirel', { levelIndex: 5 });
  assert.equal(boss.world, 1);
  assert.equal(boss.stage, 5);
  assert.equal(boss.enemies.length, 1);
  assert.equal(boss.enemies[0].type, 'troll');
  assert.equal(boss.enemies[0].phase, 1);
  assert.equal(boss.enemies[0].bossId, 'troll');
  assert.equal(boss.enemies[0].maxHp, rules.enemyStats(data.ENEMIES[3], 5, 1).hp * data.BOSSES[0].hpMult);
  boss.enemies[0].hp = 0;
  run(boss, 1);
  assert.equal(boss.status, 'won');
  assert.equal(boss.coinsEarned, rules.levelCoins(5, 1));
});

test('a world 2 battle scales enemies by world and stage', () => {
  const b = battle('lirel', { levelIndex: 6 });
  assert.equal(b.world, 2);
  assert.equal(b.stage, 1);
  assert.equal(b.levelIndex, 6);
  assert.ok(b.enemies.length > 0);
  for (const e of b.enemies) {
    const def = data.ENEMIES.find((d) => d.id === e.type);
    const s = rules.enemyStats(def, 1, 2);
    assert.equal(e.maxHp, s.hp);
    assert.equal(e.damage, s.damage);
    assert.ok(e.maxHp > def.hp * 2);
  }
  b.hero.hp = b.hero.maxHp = 1e9;
  for (const e of b.enemies) e.hp = 0;
  run(b, 3);
  for (const e of b.enemies.filter((x) => x.hp > 0)) e.hp = 0;
  run(b, 3);
  for (const e of b.enemies.filter((x) => x.hp > 0)) e.hp = 0;
  run(b, 3);
  assert.equal(b.status, 'won');
  assert.equal(b.coinsEarned, rules.levelCoins(1, 2));
});

test('level 10 spawns its boss row archetype with phase 1 and the row id as bossId', () => {
  const b = battle('lirel', { levelIndex: 10 });
  assert.equal(b.world, 2);
  assert.equal(b.stage, 5);
  assert.equal(b.enemies.length, 1);
  const e = b.enemies[0];
  const row = data.BOSSES.find((x) => x.id === 'marshSnapper');
  assert.equal(e.type, row.archetype);
  assert.equal(e.phase, 1);
  assert.equal(e.bossId, 'marshSnapper');
  assert.equal(e.maxHp, rules.enemyStats(data.ENEMIES.find((d) => d.id === row.archetype), 5, 2).hp * row.hpMult);
  e.hp = 0;
  run(b, 1);
  assert.equal(b.status, 'won');
  assert.equal(b.coinsEarned, rules.levelCoins(5, 2));
});

test('spawnEnemy makes a boss only for role boss; normal enemies have no phase', () => {
  const b = battle('lirel');
  b.enemies = [];
  const g = combat.spawnEnemy(b, 'goblin', 900);
  assert.equal(g.phase, undefined);
  assert.equal(g.bossId, undefined);
  const t = combat.spawnEnemy(b, 'troll', 1000, 'graveTroll');
  assert.equal(t.phase, 1);
  assert.equal(t.roarUntil, -1);
  assert.equal(t.bossId, 'graveTroll');
});

test('createBattle rejects an unknown level index', () => {
  assert.throws(() => battle('lirel', { levelIndex: 76 }), /levelIndex/);
  assert.throws(() => battle('lirel', { levelIndex: 2.5 }), /levelIndex/);
});

test("boss emits 'phase' exactly once at <=66% and once at <=33% hp", () => {
  const b = battle('lirel', { levelIndex: 5 });
  const boss = b.enemies[0];
  boss.dummy = true;
  boss.hp = boss.maxHp * 0.67;
  assert.equal(count(run(b, 1), 'phase'), 0);
  assert.equal(boss.phase, 1);
  boss.hp = boss.maxHp * 0.66;
  assert.equal(count(run(b, 1), 'phase'), 1);
  assert.equal(boss.phase, 2);
  assert.equal(count(run(b, 2), 'phase'), 0);
  boss.hp = boss.maxHp * 0.34;
  assert.equal(count(run(b, 1), 'phase'), 0);
  boss.hp = boss.maxHp * 0.33;
  assert.equal(count(run(b, 1), 'phase'), 1);
  assert.equal(boss.phase, 3);
  boss.hp = boss.maxHp * 0.1;
  assert.equal(count(run(b, 2), 'phase'), 0);

  const c = battle('lirel', { levelIndex: 5 });
  c.enemies[0].dummy = true;
  c.enemies[0].hp = c.enemies[0].maxHp * 0.2; // one huge hit crosses both thresholds
  assert.equal(count(run(c, 1), 'phase'), 2);
  assert.equal(c.enemies[0].phase, 3);
});

// One sword swing from bronn (no stones: no crits) against a dummy at a fixed spot; returns the damage dealt.
function swingAt(b, e) {
  e.x = b.hero.x + 70;
  e.hp = e.maxHp = 1e6;
  b.hero.facing = 1;
  b.hero.attackCd = 0;
  b.hero.comboUntil = -1;
  press(b, 'attack');
  return e.maxHp - e.hp;
}

test('boss takes reduced damage (per phase) vs a goblin-equivalent hit', () => {
  const g = battle('bronn', { levelIndex: 5 });
  const goblinHit = swingAt(g, solo(g, 'goblin', g.hero.x + 70));
  assert.ok(close(goblinHit, g.stats.baseDamage));
  for (let phase = 1; phase <= 3; phase++) {
    const b = battle('bronn', { levelIndex: 5 });
    const boss = b.enemies[0];
    boss.dummy = true;
    boss.phase = phase;
    const dmg = swingAt(b, boss);
    const mult = TUNING.BOSS_DAMAGE_TAKEN[phase - 1];
    assert.ok(mult > 0 && mult < 1, `phase ${phase} multiplier ${mult}`);
    assert.ok(close(dmg, goblinHit * mult), `phase ${phase}: boss took ${dmg}, goblin ${goblinHit}`);
  }
});

test('boss damage multiplier does not affect normal enemies', () => {
  for (const type of ['goblin', 'wolf', 'mushroom']) {
    const b = battle('bronn', { levelIndex: 5 });
    assert.ok(close(swingAt(b, solo(b, type, b.hero.x + 70)), b.stats.baseDamage), type);
  }
});

test('boss roars at each phase change: no damage taken and no attacks for BOSS_ROAR_TIME', () => {
  assert.ok(TUNING.BOSS_ROAR_TIME >= 1 && TUNING.BOSS_ROAR_TIME <= 2);
  const b = battle('bronn', { levelIndex: 5 });
  b.hero.hp = b.hero.maxHp = 1e9;
  const boss = b.enemies[0];
  boss.x = b.hero.x + 100;
  boss.cd = 0;
  boss.hp = boss.maxHp * 0.66;
  const ev = run(b, FRAME);
  assert.equal(count(ev, 'phase'), 1);
  const hpAtRoar = boss.hp;
  const roarEnd = b.time - FRAME + TUNING.BOSS_ROAR_TIME;
  const during = [];
  while (b.time < roarEnd - 2 * FRAME) {
    b.hero.attackCd = 0;
    during.push(...press(b, 'attack'));
    boss.x = b.hero.x + 100;
  }
  assert.equal(boss.hp, hpAtRoar, 'no damage during the roar');
  assert.equal(count(during, 'telegraph'), 0, 'no attack during the roar');
  assert.equal(count(during, 'hurt'), 0);
  assert.equal(count(during, 'phase'), 0);
  run(b, 3 * FRAME);
  b.hero.attackCd = 0;
  boss.x = b.hero.x + 100;
  press(b, 'attack');
  assert.ok(boss.hp < hpAtRoar, 'takes damage again after the roar');
  const after = run(b, 3);
  assert.ok(count(after, 'telegraph') >= 1, 'attacks again after the roar');
});

test('troll slams in phase 2 (jumping avoids it) and charges in phase 3', () => {
  const b = battle('bronn', { levelIndex: 5, seed: 3 });
  b.hero.hp = b.hero.maxHp = 1e9;
  const boss = b.enemies[0];
  boss.x = b.hero.x + 150;
  boss.hp = boss.maxHp * 0.5;
  run(b, 0.1);
  assert.equal(boss.phase, 2);
  const attacks = new Set();
  for (let i = 0; i < 600; i++) {
    combat.stepBattle(b, inp({}), FRAME);
    if (boss.state === 'windup') attacks.add(boss.attack);
  }
  assert.ok(attacks.has('slam'), `phase 2 attacks: ${[...attacks]}`);

  // A slam about to land: a grounded hero is hit, a hero high in a jump is not.
  function slam(jumping) {
    const s = battle('bronn', { levelIndex: 5 });
    const t = s.enemies[0];
    t.hp = t.maxHp * 0.5;
    t.x = s.hero.x + 150;
    if (jumping) {
      press(s, 'jump');
      run(s, 0.2);
    }
    t.state = 'windup';
    t.attack = 'slam';
    t.timer = 0.001;
    return count(run(s, FRAME), 'hurt');
  }
  assert.equal(slam(false), 1);
  assert.equal(slam(true), 0);

  const c = battle('bronn', { levelIndex: 5 });
  const t = c.enemies[0];
  t.hp = t.maxHp * 0.3;
  t.cd = 0;
  t.x = 1400;
  c.hero.x = 400;
  c.hero.hp = c.hero.maxHp = 1e9;
  let tele = false;
  for (let i = 0; i < 60 && !tele; i++) tele = types(run(c, FRAME)).includes('telegraph');
  assert.ok(tele);
  assert.equal(t.attack, 'charge');
  const xStart = t.x;
  run(c, 1.6);
  assert.ok(xStart - t.x > 250, `troll charged ${xStart - t.x} px`);
});

test("hero hp <= 0 -> 'lost'; hero and last enemy dying in the same step -> 'lost'", () => {
  const b = battle('lirel');
  b.hero.hp = 1;
  const g = solo(b, 'goblin', b.hero.x + 45, false);
  g.cd = 0;
  const ev = run(b, 3);
  assert.equal(b.status, 'lost');
  assert.equal(count(ev, 'lose'), 1);
  assert.ok(b.hero.hp <= 0);
  const t = b.time;
  run(b, 1);
  assert.equal(b.time, t, 'a finished battle no longer advances');
  assert.deepEqual(b.events, []);

  // Last enemy of the last wave is about to land a lethal blow while the hero lands a lethal hit.
  function finale(heroHp) {
    const c = battle('bronn');
    c.wave = c.waveCount;
    const e = solo(c, 'goblin', c.hero.x + 45, false);
    e.hp = 1;
    e.state = 'windup';
    e.attack = 'melee';
    e.facing = -1;
    e.timer = 0.001;
    c.hero.hp = heroHp;
    const out = press(c, 'attack');
    return { c, e, out };
  }
  const { c, e, out } = finale(1);
  assert.equal(e.state, 'dead');
  assert.ok(c.hero.hp <= 0);
  assert.equal(c.status, 'lost');
  assert.ok(types(out).includes('lose'));
  assert.ok(!types(out).includes('win'));
  assert.equal(c.coinsEarned, 0);

  const ok = finale(100);
  assert.equal(ok.c.status, 'won', 'control: surviving hero wins');
});

test('deaths:3 makes enemy damage x0.7', () => {
  function firstHit(deaths) {
    const b = battle('lirel', { deaths });
    const g = solo(b, 'goblin', b.hero.x + 45, false);
    g.cd = 0;
    const ev = run(b, 2);
    assert.ok(count(ev, 'hurt') >= 1);
    assert.equal(count(ev, 'hurt'), 1, 'exactly one blow lands in 2 s');
    return b.hero.maxHp - b.hero.hp;
  }
  const d0 = firstHit(0);
  const d3 = firstHit(3);
  const d9 = firstHit(9);
  assert.ok(d0 > 0);
  assert.ok(close(d3, d0 * 0.7), `${d3} vs ${d0}`);
  assert.ok(close(d9, d0 * 0.7), 'mercy floor is 0.7');
});

test('stepBattle(b, input, 5) behaves like dt 1/30 (no tunneling)', () => {
  const a = battle('bronn');
  const b = battle('bronn');
  for (const x of [a, b]) {
    const d = solo(x, 'goblin', x.hero.x + 100);
    d.dummy = true;
  }
  for (let i = 0; i < 40; i++) {
    const input = inp({ right: true, dash: i === 3 });
    combat.stepBattle(a, input, 5);
    combat.stepBattle(b, input, FRAME);
  }
  assert.deepEqual(a, b);
  const d = a.enemies[0];
  assert.ok(a.hero.x < d.x, 'hero is still in front of the enemy');
  assert.ok(close(a.hero.x, d.x - TUNING.HERO_HALF_W - TUNING.ENEMY_BODY.goblin.hw));

  const c = battle('lirel');
  combat.stepBattle(c, inp({}), Infinity);
  combat.stepBattle(c, inp({}), NaN);
  combat.stepBattle(c, inp({}), -1);
  assert.ok(c.time <= FRAME + 1e-12 && Number.isFinite(c.hero.x));
});

test('same seed + same input sequence -> deep-equal state (determinism)', () => {
  function script(i) {
    return inp({
      left: i % 240 >= 150,
      right: i % 240 < 150,
      jump: i % 45 === 0,
      attack: i % 9 === 0,
      dash: i % 70 === 0,
      special: i % 120 === 5,
    });
  }
  function play(seed) {
    const b = battle('merlon', { levelIndex: 3, seed });
    for (let i = 0; i < 900; i++) combat.stepBattle(b, script(i), FRAME);
    return b;
  }
  const realRandom = Math.random;
  Math.random = () => {
    throw new Error('combat must not use Math.random');
  };
  try {
    const a = play(7);
    const b = play(7);
    assert.deepEqual(a, b);
    assert.notDeepEqual(play(8), a, 'a different seed gives a different fight');
  } finally {
    Math.random = realRandom;
  }
});

// ---------- boss module: golem, twists, summons ----------

const bosses = require('../js/bosses.js');

// A hand-placed boss `type`/`bossId` (default: the first boss of level `levelIndex`) that the hero may be hurt by
// without dying; returns [battle, boss].
function bossFight(levelIndex, opts = {}) {
  const b = battle(opts.heroId || 'bronn', { levelIndex, seed: opts.seed || 3 });
  b.hero.hp = b.hero.maxHp = 1e9;
  return [b, b.enemies[0]];
}

test('bosses.windupFor(def, attack) is >= 0.4 s for every boss archetype and each of its attacks', () => {
  const defs = data.ENEMIES.filter((d) => d.role === 'boss');
  assert.ok(defs.some((d) => d.id === 'troll') && defs.some((d) => d.id === 'golem'));
  for (const def of defs) {
    assert.ok(bosses.ARCHETYPES[def.id], `${def.id} has an archetype`);
    assert.deepEqual([...bosses.ARCHETYPES[def.id].attacks], def.attacks, `${def.id} attacks match the data row`);
    for (const attack of def.attacks) {
      assert.ok(bosses.windupFor(def, attack) >= 0.4, `${def.id}/${attack} ${bosses.windupFor(def, attack)}`);
    }
  }
  const troll = data.ENEMIES.find((d) => d.id === 'troll');
  assert.equal(bosses.windupFor(troll, 'slam'), troll.windup * bosses.TUNING.SLAM_WINDUP_MULT);
  assert.equal(bosses.windupFor(troll, 'charge'), troll.windup);
});

test('combat.TUNING carries the boss constants (merged from bosses.TUNING)', () => {
  for (const k of Object.keys(bosses.TUNING)) assert.equal(TUNING[k], bosses.TUNING[k], k);
  for (const k of ['SLAM_RADIUS', 'CHARGE_SPEED', 'BOSS_PHASES', 'SHOCKWAVE_SPEED', 'SHOCKWAVE_RANGE']) {
    assert.ok(k in TUNING, k);
  }
});

test('startAttack stores the windup length in e.windupTotal', () => {
  const [b, boss] = bossFight(5);
  boss.x = b.hero.x + 150;
  boss.cd = 0;
  boss.phase = 2;
  const attacks = {};
  for (let i = 0; i < 400; i++) {
    combat.stepBattle(b, inp({}), FRAME);
    if (boss.state === 'windup') attacks[boss.attack] = boss.windupTotal;
  }
  assert.equal(attacks.slam, 0.8 * TUNING.SLAM_WINDUP_MULT);
  assert.equal(attacks.melee, 0.8);
});

test('golem slams from phase 1 and sends shockwaves both ways from phase 2; a jump clears a shockwave, standing still does not', () => {
  // phase 1: slams (and melee) when close, never a shockwave, even from far away
  const [a, golem] = bossFight(15);
  assert.equal(golem.type, 'golem');
  assert.equal(golem.bossId, 'magmaGolem');
  golem.x = a.hero.x + 150;
  const seen = new Set();
  for (let i = 0; i < 900; i++) {
    combat.stepBattle(a, inp({}), FRAME);
    if (golem.state === 'windup') seen.add(golem.attack);
    if (i % 60 === 0) golem.cd = Math.min(golem.cd, 0.2);
  }
  assert.ok(seen.has('slam'), `phase 1 attacks: ${[...seen]}`);
  assert.ok(!seen.has('shockwave'), 'no shockwave in phase 1');
  const far = bossFight(15);
  far[1].x = far[0].hero.x + 700;
  far[1].cd = 0;
  const farAttacks = new Set();
  for (let i = 0; i < 90; i++) {
    combat.stepBattle(far[0], inp({}), FRAME);
    if (far[1].state === 'windup') farAttacks.add(far[1].attack);
  }
  assert.ok(!farAttacks.has('shockwave'), 'a far phase 1 golem walks closer instead');

  // phase 2, hero far away: the telegraph, then two ground projectiles, one each way
  function fire() {
    const [b, g] = bossFight(15);
    g.hp = g.maxHp * 0.5;
    g.x = b.hero.x + 600;
    run(b, FRAME);
    assert.equal(g.phase, 2);
    g.roarUntil = -1;
    g.cd = 0;
    let telegraph = false;
    for (let i = 0; i < 60 && b.projectiles.length === 0; i++) {
      if (types(run(b, FRAME)).includes('telegraph')) telegraph = true;
    }
    assert.ok(telegraph, 'telegraphed first');
    assert.equal(g.attack, 'shockwave');
    assert.equal(g.windupTotal, bosses.windupFor(data.ENEMIES.find((d) => d.id === 'golem'), 'shockwave'));
    g.dummy = true; // one blow only
    return [b, g];
  }
  const [b, g] = fire();
  const waves = b.projectiles.filter((p) => p.kind === 'shockwave');
  assert.equal(waves.length, 2);
  assert.deepEqual(waves.map((p) => Math.sign(p.vx)).sort(), [-1, 1]);
  for (const p of waves) {
    assert.equal(p.owner, 'enemy');
    assert.equal(p.y, TUNING.SHOCKWAVE_Y);
    assert.equal(Math.abs(p.vx), TUNING.SHOCKWAVE_SPEED);
    assert.equal(p.range, TUNING.SHOCKWAVE_RANGE);
    assert.ok(close(p.damage, g.damage * TUNING.SHOCKWAVE_MULT));
  }
  assert.ok(Math.abs(waves[0].x - g.x) <= 80 && Math.abs(waves[1].x - g.x) <= 80, 'both leave the golem');

  const standing = fire()[0];
  assert.equal(count(run(standing, 3), 'hurt'), 1, 'standing still is hit');
  assert.equal(standing.projectiles.length, 0);

  const jumper = fire()[0];
  let hurts = 0;
  for (let i = 0; i < 90; i++) {
    const near = jumper.projectiles.some((p) => p.kind === 'shockwave' && Math.sign(jumper.hero.x - p.x) === Math.sign(p.vx) && Math.abs(jumper.hero.x - p.x) < 220);
    combat.stepBattle(jumper, inp({ jump: near && jumper.hero.onGround }), FRAME);
    hurts += count(jumper.events, 'hurt');
  }
  assert.equal(hurts, 0, 'a jump clears the shockwave');
  assert.equal(jumper.projectiles.length, 0);
});

// A boss row that exists only for one test: pushed into BOSSES and removed again.
function withRow(row, fn) {
  const full = Object.assign({ id: 'testRow', name: 'Test', archetype: 'troll', tint: null, speedMult: 1, cooldownMult: 1, hpMult: 1, summon: null }, row);
  data.BOSSES.push(full);
  try {
    return fn(full.id);
  } finally {
    data.BOSSES.splice(data.BOSSES.indexOf(full), 1);
  }
}

// A battle of level 5 with the boss replaced by one of row `id`, same seed every time.
function twistFight(id) {
  const b = battle('bronn', { levelIndex: 5, seed: 11 });
  b.hero.hp = b.hero.maxHp = 1e9;
  b.enemies = [];
  const e = combat.spawnEnemy(b, 'troll', 1500, id);
  return [b, e];
}

test('twists scale speed, cooldown and hp', () => {
  // speed: walks 1.2x as far in 1 s
  const walked = (id) => {
    const [b, e] = twistFight(id);
    e.cd = 99;
    const x0 = e.x;
    run(b, 1);
    return x0 - e.x;
  };
  const base = withRow({ speedMult: 1 }, walked);
  const fast = withRow({ speedMult: 1.2 }, walked);
  assert.ok(base > 200, `base walk ${base}`);
  assert.ok(close(fast, base * 1.2, 1e-6), `${fast} vs ${base * 1.2}`);
  // cooldown: the cd after a blow is x0.85
  const cdAfterBlow = (id) => {
    const [b, e] = twistFight(id);
    e.state = 'attack';
    e.attack = 'melee';
    e.timer = 0.001;
    combat.stepBattle(b, inp({}), TUNING.SUBSTEP); // one substep: the cd is not yet counting down
    assert.equal(e.state, 'idle');
    return e.cd;
  };
  const cd1 = withRow({ cooldownMult: 1 }, cdAfterBlow);
  const cd2 = withRow({ cooldownMult: 0.85 }, cdAfterBlow);
  assert.ok(cd1 >= 0.8 - 1e-9);
  assert.ok(close(cd2, cd1 * 0.85, 1e-9), `${cd2} vs ${cd1 * 0.85}`);
  // hp
  const maxHp = (id) => twistFight(id)[1].maxHp;
  assert.ok(close(withRow({ hpMult: 1.1 }, maxHp), withRow({ hpMult: 1 }, maxHp) * 1.1, 1e-9));
  // a boss without a row (no bossId in BOSSES) is untwisted
  const [b] = twistFight('nonexistent');
  assert.equal(b.enemies[0].maxHp, rules.enemyStats(data.ENEMIES.find((d) => d.id === 'troll'), 5, 1).hp);
});

test('summons arrive at each phase change, die with the boss, and the level is then won', () => {
  const [b, boss] = bossFight(40);
  assert.equal(boss.bossId, 'graveTroll');
  const hero = b.hero;
  const skeleton = data.ENEMIES.find((d) => d.id === 'skeleton');
  boss.dummy = true;
  const minions = () => b.enemies.filter((e) => e.minion);
  assert.equal(minions().length, 0);
  boss.hp = boss.maxHp * 0.7;
  assert.equal(count(run(b, 0.3), 'phase'), 0);
  assert.equal(minions().length, 0);
  boss.hp = boss.maxHp * 0.5;
  run(b, 0.3);
  assert.equal(boss.phase, 2);
  const perPhase = data.BOSSES.find((r) => r.id === 'graveTroll').summon.count;
  assert.equal(minions().length, perPhase);
  for (const m of minions()) {
    assert.equal(m.type, 'skeleton');
    assert.equal(m.phase, undefined, 'a minion is a normal enemy');
    assert.ok(m.x > TUNING.ARENA_W / 2, 'spawns at the edge farthest from the hero');
    assert.ok(Math.abs(m.x - hero.x) >= TUNING.SPAWN_MIN_GAP);
    assert.ok(close(m.maxHp, rules.enemyStats(skeleton, 1, 8).hp), 'scaled by the boss world');
    assert.ok(m.x <= TUNING.ARENA_W - TUNING.ENEMY_BODY.skeleton.hw);
  }
  assert.equal(b.status, 'running');
  // the hero on the far side: the minions come from the left edge
  hero.x = 1450;
  boss.hp = boss.maxHp * 0.3;
  run(b, 0.3);
  assert.equal(boss.phase, 3);
  assert.equal(minions().length, perPhase * 2);
  const late = minions().slice(perPhase);
  for (const m of late) assert.ok(m.x < TUNING.ARENA_W / 2 && Math.abs(m.x - hero.x) >= TUNING.SPAWN_MIN_GAP);
  // kill one minion by hand: it stays dead, the rest live on
  late[0].hp = 0;
  run(b, FRAME);
  assert.equal(late[0].state, 'dead');
  boss.hp = 0;
  const ev = run(b, 1);
  assert.equal(minions().filter((m) => m.state !== 'dead').length, 0, 'minions die with the boss');
  assert.equal(count(ev, 'enemyDead'), 2 * perPhase, 'the boss and all living minions (one was killed by hand)');
  assert.equal(b.status, 'won');
  assert.equal(b.coinsEarned, rules.levelCoins(5, 8));
});

test('a boss without a summon never spawns minions', () => {
  const [b, boss] = bossFight(5);
  boss.dummy = true;
  boss.hp = boss.maxHp * 0.2;
  run(b, 0.3);
  assert.equal(boss.phase, 3);
  assert.equal(b.enemies.length, 1);
});

test('a boss level with summons is deterministic (level 40)', () => {
  function script(i) {
    return inp({ left: i % 200 >= 120, right: i % 200 < 120, jump: i % 40 === 0, attack: i % 7 === 0, dash: i % 60 === 0, special: i % 100 === 5 });
  }
  function play(seed) {
    const b = battle('bronn', { levelIndex: 40, seed });
    b.hero.hp = b.hero.maxHp = 1e9;
    b.enemies[0].hp = b.enemies[0].maxHp * 0.7;
    for (let i = 0; i < 1200; i++) {
      if (i === 300) b.enemies[0].hp = Math.min(b.enemies[0].hp, b.enemies[0].maxHp * 0.5);
      if (i === 600) b.enemies[0].hp = Math.min(b.enemies[0].hp, b.enemies[0].maxHp * 0.3);
      combat.stepBattle(b, script(i), FRAME);
    }
    return b;
  }
  const realRandom = Math.random;
  Math.random = () => {
    throw new Error('combat must not use Math.random');
  };
  try {
    const a = play(5);
    assert.ok(a.enemies.some((e) => e.minion), 'minions were summoned');
    assert.deepEqual(a, play(5));
    assert.notDeepEqual(play(6), a);
  } finally {
    Math.random = realRandom;
  }
});

// ---------- boss module: sorcerer and beast ----------

// Steps until `pred()` holds (checking before each step); returns the events of the steps taken. Fails if it never does.
function until(b, pred, seconds, held = {}) {
  const out = [];
  for (let i = 0; i < Math.round(seconds / FRAME); i++) {
    if (pred()) return out;
    combat.stepBattle(b, inp(held), FRAME);
    for (const ev of b.events) out.push(Object.assign({ t: b.time }, ev));
  }
  assert.ok(pred(), 'condition not reached in time');
  return out;
}

// A boss fight at `levelIndex`, the boss placed `gap` px right of the hero, in `phase` (roar over), ready to attack.
function placed(levelIndex, gap, phase = 1, heroId = 'bronn') {
  const [b, e] = bossFight(levelIndex, { heroId });
  e.x = b.hero.x + gap;
  e.phase = phase;
  e.roarUntil = -1;
  e.cd = 0;
  e.blinkUntil = 0;
  return [b, e];
}

// Keeps the boss re-arming until its next windup is `attack`; returns the events of the steps taken.
function untilWindup(b, e, attack, seconds = 40) {
  return until(
    b,
    () => {
      if (e.state === 'idle') e.cd = 0;
      return e.state === 'windup' && e.attack === attack;
    },
    seconds
  );
}

test('sorcerer keeps its distance and fires a 3-bolt volley that jumping avoids', () => {
  const [a, s] = bossFight(20);
  assert.equal(s.type, 'sorcerer');
  assert.equal(s.bossId, 'frostWitch');
  assert.deepEqual(data.ENEMIES.find((d) => d.id === 'sorcerer').attacks, ['volley', 'meteor']);
  // close by, it backs off to RANGED_KEEP; far away, it approaches to it
  s.x = a.hero.x + 80;
  s.cd = 99;
  run(a, 6);
  assert.ok(Math.abs(Math.abs(s.x - a.hero.x) - TUNING.RANGED_KEEP) <= TUNING.RANGED_BAND + 10, `gap ${s.x - a.hero.x}`);
  const far = bossFight(20);
  far[1].x = 1500;
  far[1].cd = 99;
  run(far[0], 40); // the sorcerer walks at 40 px/s
  assert.ok(Math.abs(far[1].x - far[0].hero.x) <= TUNING.RANGED_KEEP + TUNING.RANGED_BAND + 10, `gap ${far[1].x - far[0].hero.x}`);

  // one windup, then three bolts VOLLEY_GAP apart, flying toward the hero
  function volley() {
    const [b, sorc] = placed(20, TUNING.RANGED_KEEP);
    const tele = untilWindup(b, sorc, 'volley');
    assert.equal(count(tele, 'telegraph'), 1);
    assert.ok(sorc.windupTotal >= 0.4);
    const t0 = b.time;
    const seen = new Map(); // bolt id -> time it appeared
    const hurts = [];
    for (let i = 0; i < 60; i++) {
      sorc.cd = 99; // exactly one volley
      combat.stepBattle(b, inp({}), FRAME);
      for (const p of b.projectiles) if (!seen.has(p.id)) seen.set(p.id, b.time);
      if (count(b.events, 'hurt')) hurts.push(b.time);
    }
    return { b, sorc, t0, seen, hurts, tele };
  }
  const v = volley();
  const times = [...v.seen.values()];
  assert.equal(times.length, TUNING.VOLLEY_COUNT);
  assert.equal(TUNING.VOLLEY_COUNT, 3);
  assert.ok(times[0] - v.t0 >= 0.4 - FRAME, `first bolt ${times[0] - v.t0} s after the telegraph`);
  assert.ok(Math.abs(times[1] - times[0] - TUNING.VOLLEY_GAP) <= FRAME && Math.abs(times[2] - times[1] - TUNING.VOLLEY_GAP) <= FRAME, `gaps ${times}`);
  assert.ok(v.hurts.length >= 1, 'standing still is hit');
  assert.ok(v.hurts[0] - v.t0 >= 0.4, 'nothing hurts during the windup');

  // one well-timed jump clears all three bolts
  const [b, sorc] = placed(20, TUNING.RANGED_KEEP);
  untilWindup(b, sorc, 'volley');
  let hurts = 0;
  let jumped = false;
  for (let i = 0; i < 90; i++) {
    sorc.cd = 99;
    const near = b.projectiles.some((p) => p.kind === 'volley' && Math.sign(b.hero.x - p.x) === Math.sign(p.vx) && (Math.abs(b.hero.x - p.x) - 26) / Math.abs(p.vx) <= 0.12);
    const jump = near && b.hero.onGround && !jumped;
    jumped = jumped || jump;
    combat.stepBattle(b, inp({ jump }), FRAME);
    hurts += count(b.events, 'hurt');
  }
  assert.ok(jumped);
  assert.equal(hurts, 0, 'one jump avoids the whole volley');
  assert.equal(b.projectiles.length, 0);
});

test('meteor lands where the hero stood: staying hurts, walking 200 px away does not', () => {
  const setup = () => {
    const [b, s] = placed(20, 450, 2, 'lirel');
    const tele = untilWindup(b, s, 'meteor');
    assert.ok(count(tele, 'telegraph') >= 1);
    assert.ok(close(s.targetX, b.hero.x, 5), 'the target is the hero spot at the start of the windup');
    // earlier volleys may have hurt him: start the experiment clean
    Object.assign(b.hero, { hp: b.hero.maxHp, invulnUntil: 0, kbVx: 0 });
    b.projectiles = [];
    assert.ok(s.windupTotal >= 0.4);
    return [b, s];
  };
  const keep = (s) => (s.cd = 99);
  // phase 1 never throws meteors
  const [p1, s1] = placed(20, TUNING.RANGED_KEEP, 1);
  const seen = new Set();
  for (let i = 0; i < 900; i++) {
    if (s1.state === 'idle') s1.cd = 0;
    combat.stepBattle(p1, inp({}), FRAME);
    if (s1.state === 'windup') seen.add(s1.attack);
  }
  assert.ok(seen.has('volley') && !seen.has('meteor'), `phase 1 attacks ${[...seen]}`);

  // staying: no damage before the windup is over, then a hit
  const [b, s] = setup();
  const t0 = b.time;
  keep(s);
  const ev = [];
  while (!count(ev, 'hurt') && b.time - t0 < 3) {
    combat.stepBattle(b, inp({}), FRAME);
    for (const e of b.events) ev.push(e);
    if (!count(ev, 'hurt')) assert.equal(b.hero.hp, b.hero.maxHp);
    keep(s);
  }
  assert.equal(count(ev, 'hurt'), 1, 'standing on the spot is hit');
  assert.ok(b.time - t0 >= s.windupTotal - FRAME, `hit ${b.time - t0} s after the telegraph`);

  // regardless of height: a hero in the air above the spot is hit
  const [h, hs] = setup();
  keep(hs);
  until(h, () => hs.timer <= FRAME * 1.5, 3);
  h.hero.y = 90;
  h.hero.vy = 0;
  h.hero.onGround = false;
  assert.equal(count(run(h, 3 * FRAME), 'hurt'), 1, 'a jump does not dodge a meteor');

  // walking 200 px away during the windup avoids it entirely
  const [w, ws] = setup();
  keep(ws);
  const x0 = w.hero.x;
  let hurts = 0;
  while (ws.state === 'windup') {
    combat.stepBattle(w, inp({ left: w.hero.x > 100 && x0 > 250, right: x0 <= 250 }), FRAME);
    hurts += count(w.events, 'hurt');
    keep(ws);
  }
  assert.ok(Math.abs(w.hero.x - x0) >= 200, `walked ${Math.abs(w.hero.x - x0)} px`);
  run(w, 0.3);
  assert.equal(hurts + count(run(w, 0.3), 'hurt'), 0, 'no damage 200 px away');
});

test('sorcerer blinks away from phase 2 when the hero is close, never in phase 1', () => {
  const [p1, s1] = placed(20, 100, 1);
  s1.cd = 99;
  assert.equal(count(run(p1, 1.5), 'blink'), 0, 'phase 1 backs off on foot');

  const [b, s] = placed(20, 100, 2);
  s.cd = 99;
  const ev = run(b, 0.3);
  assert.equal(count(ev, 'blink'), 1);
  assert.ok(Math.abs(Math.abs(s.x - b.hero.x) - TUNING.RANGED_KEEP) <= 1, `landed ${Math.abs(s.x - b.hero.x)} px away`);
  assert.ok(s.x >= TUNING.ENEMY_BODY.sorcerer.hw && s.x <= TUNING.ARENA_W - TUNING.ENEMY_BODY.sorcerer.hw);
  // no second blink inside the cooldown, even when the hero closes in again
  b.hero.x = s.x - 60;
  const again = run(b, TUNING.BLINK_COOLDOWN - 0.6);
  assert.equal(count(again, 'blink'), 0);
  // it finishes a telegraphed attack first
  const [c, cs] = placed(20, 100, 2);
  cs.cd = 0;
  const first = run(c, 0.2);
  assert.equal(count(first, 'blink') + count(first, 'telegraph') >= 1, true);
});

test('beast pounces onto the hero\'s spot; dashing out avoids it', () => {
  const setup = () => {
    const [b, e] = placed(10, 400);
    assert.equal(e.type, 'beast');
    assert.equal(e.bossId, 'marshSnapper');
    const tele = until(b, () => e.state === 'windup', 3);
    assert.equal(count(tele, 'telegraph'), 1);
    assert.equal(e.attack, 'pounce', 'phase 1 pounces at range');
    assert.ok(e.windupTotal >= 0.4);
    assert.equal(e.targetX, b.hero.x, 'the spot is fixed when the windup starts');
    return [b, e];
  };
  // standing: no damage during the windup, the leap crosses the gap, the landing hurts
  const [b, e] = setup();
  const target = e.targetX;
  const t0 = b.time;
  let landedAt = null;
  let hurtAt = null;
  for (let i = 0; i < 120 && hurtAt === null; i++) {
    e.cd = 99;
    combat.stepBattle(b, inp({}), FRAME);
    if (count(b.events, 'hurt')) hurtAt = b.time;
    if (e.state === 'attack' && e.y === 0 && landedAt === null) landedAt = b.time;
  }
  assert.ok(hurtAt !== null && hurtAt - t0 >= e.windupTotal + TUNING.POUNCE_TIME - 2 * FRAME, `hurt ${hurtAt - t0} s after the telegraph`);
  assert.ok(close(e.x, target, 1), `landed at ${e.x}, target ${target}`);
  assert.equal(e.y, 0);

  // mid-leap the beast is in the air
  const [c, ce] = setup();
  let maxY = 0;
  for (let i = 0; i < 60; i++) {
    ce.cd = 99;
    combat.stepBattle(c, inp({}), FRAME);
    maxY = Math.max(maxY, ce.y);
  }
  assert.ok(maxY > 40, `leap height ${maxY}`);

  // dashing out (away from the spot) before it lands: no damage
  const [d, de] = setup();
  let hurts = 0;
  let dashed = false;
  for (let i = 0; i < 90; i++) {
    de.cd = 99;
    const dash = !dashed && de.timer <= 0.35 && de.state === 'windup';
    dashed = dashed || dash;
    combat.stepBattle(d, inp({ dash, left: true }), FRAME);
    hurts += count(d.events, 'hurt');
  }
  assert.ok(dashed);
  assert.ok(Math.abs(d.hero.x - de.targetX) > TUNING.POUNCE_RADIUS, 'the hero left the spot');
  assert.equal(hurts, 0, 'the dash avoids the pounce');
});

test('beast charges from phase 2 and twice in phase 3, each charge preceded by a telegraph >= 0.4 s earlier', () => {
  const chargeSeqs = (phase, seed) => {
    const [b, e] = placed(10, 900, phase);
    b.hero.x = 200;
    e.x = 1300;
    // log every telegraph and the moment a charge starts running; no blow may land inside a fresh windup
    const log = [];
    let lastTele = null;
    let prevState = e.state;
    for (let i = 0; i < 30 * 8; i++) {
      if (e.state === 'idle' && e.attack === null && log.filter((l) => l.k === 'charge').length >= (phase >= 3 ? 2 : 1)) e.cd = 99;
      combat.stepBattle(b, inp({}), FRAME);
      for (const ev of b.events) {
        if (ev.type === 'telegraph') {
          lastTele = b.time;
          log.push({ k: 'tele', attack: e.attack, t: b.time, total: e.windupTotal });
        }
        if (ev.type === 'hurt' && lastTele !== null) assert.ok(b.time - lastTele >= 0.4 - FRAME, `hurt ${b.time - lastTele} s after a telegraph`);
      }
      if (e.state === 'attack' && e.attack === 'charge' && prevState === 'windup') log.push({ k: 'charge', t: b.time });
      prevState = e.state;
    }
    return log;
  };
  const p2 = chargeSeqs(2);
  assert.equal(p2.filter((l) => l.k === 'charge').length, 1, 'one charge in phase 2');
  assert.ok(p2.find((l) => l.k === 'tele').total >= 0.4);
  const p3 = chargeSeqs(3);
  const charges = p3.filter((l) => l.k === 'charge');
  assert.equal(charges.length, 2, `phase 3 charges twice: ${JSON.stringify(p3)}`);
  const teles = p3.filter((l) => l.k === 'tele' && l.attack === 'charge');
  assert.equal(teles.length, 2, `each charge has its own telegraph: ${JSON.stringify(p3)}`);
  for (const [i, c] of charges.entries()) {
    assert.ok(c.t - teles[i].t >= 0.4 - FRAME, `charge ${i + 1} ${c.t - teles[i].t} s after its telegraph`);
    assert.ok(teles[i].total >= 0.4);
  }
  assert.ok(teles[1].t > charges[0].t, 'the second telegraph comes after the first charge started');
  // phase 1 never charges
  const [b, e] = placed(10, 900, 1);
  const seen = new Set();
  for (let i = 0; i < 300; i++) {
    if (e.state === 'idle') e.cd = 0;
    combat.stepBattle(b, inp({}), FRAME);
    if (e.state === 'windup') seen.add(e.attack);
  }
  assert.ok(seen.has('pounce') && !seen.has('charge'), `phase 1 attacks ${[...seen]}`);
});

test('a beast that changes phase in mid-leap lands where it is and roars on the ground', () => {
  const [b, e] = placed(10, 400);
  until(b, () => e.state === 'windup', 3);
  until(b, () => e.state === 'attack' && e.y > 20, 3);
  e.hp = e.maxHp * 0.5; // phase 2 while airborne
  run(b, 3 * FRAME);
  assert.equal(e.phase, 2);
  assert.equal(e.y, 0);
  assert.equal(e.state, 'idle');
  run(b, 0.5);
  assert.equal(e.y, 0);
});
