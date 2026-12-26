'use strict';
// Tiny inline maps, one per rule of the "Level maps" table and "Physics and rules" in
// docs/superpowers/specs/2026-12-26-platform-levels-design.md. Rows are written top to bottom.
const test = require('node:test');
const assert = require('node:assert/strict');
const data = require('../js/data.js');
const rules = require('../js/rules.js');
const platform = require('../js/platform.js');
const combat = require('../js/combat.js');
const input = require('../js/input.js');

const { TUNING } = combat;
const T = 64;
const FRAME = 1 / 60;
const ROSTER = { melee: 'goblin', fast: 'wolf', ranged: 'mushroom' };
const IDLE = { left: false, right: false, down: false, jump: false, attack: false, dash: false, special: false };
const RIGHT = { right: true };
const LEFT = { left: true };

const centre = (tx) => tx * T + T / 2;

function level(map, opts = {}) {
  return combat.createBattle(Object.assign({ heroId: 'bronn', levelIndex: 1, seed: 7, map, roster: ROSTER }, opts));
}

function step(b, held = {}) {
  combat.stepBattle(b, Object.assign({}, IDLE, held), FRAME);
  return b.events.map((e) => Object.assign({ t: b.time }, e));
}

function run(b, seconds, held = {}) {
  const out = [];
  for (let i = 0; i < Math.round(seconds / FRAME); i++) out.push(...step(b, held));
  return out;
}

// Steps until the predicate holds; fails the test if it never does.
function until(b, pred, held = {}, max = 10) {
  const out = [];
  for (let i = 0; i < max / FRAME; i++) {
    if (pred(b)) return out;
    out.push(...step(b, held));
  }
  assert.fail(`condition not reached in ${max} s (hero ${b.hero.x.toFixed(0)},${b.hero.y.toFixed(0)})`);
}

const count = (events, type) => events.filter((e) => e.type === type).length;

// The hero stands at (x, y); x may be off by the substep that follows a respawn within the same step.
function assertAt(b, x, y, why) {
  assert.ok(Math.abs(b.hero.x - x) < 2 && b.hero.y === y, `${why || ''} hero at ${b.hero.x},${b.hero.y}, not ${x},${y}`);
}
const object = (b, kind) => b.map.objects.find((o) => o.kind === kind);
const plat = (b, kind) => b.map.platforms.find((p) => p.kind === kind);

// A flat floor with a floating (never pressable) button, so a test can add what it needs.
const FLAT = [
  '...........B',
  '............',
  '............',
  '.H.........D',
  '############',
];

// ---------- parse ----------

test('TILE is 64 and parse returns the level as plain data with y counted up from the bottom row', () => {
  assert.equal(platform.TILE, 64);
  const lv = platform.parse(FLAT);
  assert.equal(lv.cols, 12);
  assert.equal(lv.rows, 5);
  assert.equal(lv.width, 12 * T);
  assert.equal(lv.height, 5 * T);
  assert.equal(lv.objective, 'button');
  assert.deepEqual(lv.start, { x: centre(1), y: T });
  assert.equal(lv.grid[0], '############');
  assert.deepEqual(structuredClone(lv), lv);
});

test('parse throws on a broken map', () => {
  const bad = (rows, why) => assert.throws(() => platform.parse(rows), why);
  bad([], /rows/);
  bad(['H.BD', '###'], /length/);
  bad(['H?BD', '####'], /unknown/);
  bad(['..BD', '####'], /H/);
  bad(['H.B.', '####'], /D/);
  bad(['HDBD', '####'], /D/);
  bad(['H..D', '####'], /objective/);
  bad(['HBLD', '####'], /objective/);
  bad(['HBCD', '####'], /objective/);
  bad(['HCCD', '####'], /objective/);
  bad(['HBBD', '####'], /objective/);
  bad(['.--.', 'HB.D', '####'], /track/);
  bad(['.EE.', 'HB.D', '####'], /shaft/);
});

test('parse finds the three objectives', () => {
  assert.equal(platform.parse(['HLD', '###']).objective, 'lever');
  assert.equal(platform.parse(['HCCCD', '#####']).objective, 'crystals');
});

// ---------- createBattle ----------

test('createBattle with a map places the hero, the objective and roster enemies with stage-1 scaling', () => {
  const b = level(['.....B......', '............', '.H.m.f.r.b.D', '############'], { levelIndex: 13 });
  assert.equal(b.status, 'running');
  assert.deepEqual([b.hero.x, b.hero.y, b.hero.onGround], [centre(1), T, true]);
  assert.deepEqual(b.objective, { type: 'button', done: false, held: 0 });
  assert.equal(b.coinsPicked, 0);
  assert.deepEqual(
    b.enemies.map((e) => e.type),
    ['goblin', 'wolf', 'mushroom', 'bat']
  );
  for (const e of b.enemies) {
    const def = data.ENEMIES.find((d) => d.id === e.type);
    assert.equal(e.hp, rules.enemyStats(def, 1, rules.worldOf(13)).hp, e.type);
    assert.equal(e.y, T, e.type);
  }
  assert.deepEqual(structuredClone(b), b, 'the battle stays plain cloneable data');
});

test('a map with enemies needs a roster entry for each; opts.world overrides the scaling world', () => {
  assert.throws(() => level(['HmBD', '####'], { roster: {} }), /roster/);
  const b = level(['H..m.BD', '#######'], { world: 4 });
  const goblin = data.ENEMIES.find((d) => d.id === 'goblin');
  assert.equal(b.enemies[0].hp, rules.enemyStats(goblin, 1, 4).hp);
});

test('a cloned battle steps exactly like the original', () => {
  const rows = ['.......B........', '.H..m.r.b...--__', '#####~~##......D', '...............#', '################'];
  const a = level(rows);
  run(a, 0.5, RIGHT);
  const c = structuredClone(a);
  run(a, 2, RIGHT);
  run(c, 2, RIGHT);
  assert.deepEqual(c, a);
});

// ---------- landing, one-way, drop ----------

test('a hero in the air lands on solid ground and emits land once', () => {
  const b = level(['.H.B', '....', '....', '...D', '####']);
  assert.equal(b.hero.onGround, false);
  const ev = run(b, 1);
  assert.equal(b.hero.y, T);
  assert.equal(b.hero.onGround, true);
  assert.equal(count(ev, 'land'), 1);
});

const ONE_WAY = ['.....B', '......', '......', '===...', '.H...D', '######'];
// the hero stands on the floor (y 64) under a one-way platform whose top is 2 tiles higher (y 192)

test('jumping goes up through a one-way platform and lands on it', () => {
  const b = level(ONE_WAY);
  step(b, { jump: true });
  run(b, 1);
  assert.equal(b.hero.y, 3 * T);
  assert.equal(b.hero.onGround, true);
});

test('Down+Jump drops through a one-way platform to the floor below', () => {
  const b = level(ONE_WAY);
  step(b, { jump: true });
  run(b, 1);
  step(b, { down: true, jump: true });
  run(b, 1, { down: true });
  assert.equal(b.hero.y, T);
});

test('Down alone does nothing, and Down+Jump on solid ground is an ordinary jump', () => {
  const b = level(FLAT);
  run(b, 0.3, { down: true });
  assert.equal(b.hero.y, T);
  step(b, { down: true, jump: true });
  run(b, 0.2, { down: true });
  assert.ok(b.hero.y > 2 * T);
});

test('input: S and ArrowDown are the down key, present only while held', () => {
  const none = input.inputFromKeys(new Set(), new Set());
  assert.equal('down' in none, false);
  for (const code of ['KeyS', 'ArrowDown']) {
    assert.equal(input.inputFromKeys(new Set([code]), new Set()).down, true, code);
    assert.equal(input.inputFromKeys(new Set(), new Set([code])).down, true, code);
    assert.equal(input.isGameCode(code), true, code);
    assert.equal(input.menuAction(code), 'down', code);
  }
});

// ---------- walls and ceiling ----------

test('walls block from both sides and the map edges are walls', () => {
  const b = level(['.....B', '......', '#.H.#D', '######']);
  run(b, 1, RIGHT);
  assert.equal(b.hero.x, 4 * T - TUNING.HERO_HALF_W);
  run(b, 1, LEFT);
  assert.equal(b.hero.x, T + TUNING.HERO_HALF_W);
  const open = level(['......B', 'H.....D', '#######']);
  run(open, 3, LEFT);
  assert.equal(open.hero.x, TUNING.HERO_HALF_W);
});

test('a ceiling stops a jump', () => {
  const b = level(['...B', '###.', '....', '.H.D', '####']);
  step(b, { jump: true });
  let top = 0;
  for (let i = 0; i < 60; i++) {
    step(b);
    top = Math.max(top, b.hero.y);
  }
  assert.ok(top + TUNING.HERO_H <= 3 * T + 1e-6, `head went into the ceiling: ${top}`);
  assert.ok(top > T + 40);
  assert.equal(b.hero.y, T);
});

test('a dash cannot pass through a wall', () => {
  const b = level(['.....B', '...#..', '.H.#.D', '######']);
  run(b, 1, { right: true, dash: true });
  assert.ok(b.hero.x <= 3 * T - TUNING.HERO_HALF_W);
});

// ---------- coyote time and jump buffer ----------

const LEDGE = ['.........B', '..........', '.H........', '####......', '..........', '.........D', '##########'];

function walkOff(b) {
  until(b, (s) => !s.hero.onGround, RIGHT);
}

test('coyote time: jumping up to 0.1 s after walking off a ledge still works', () => {
  const b = level(LEDGE);
  walkOff(b);
  run(b, 0.06);
  step(b, { jump: true });
  assert.ok(b.hero.vy > 0);
});

test('coyote time is over after 0.1 s', () => {
  const b = level(LEDGE);
  walkOff(b);
  run(b, 0.12);
  step(b, { jump: true });
  assert.ok(b.hero.vy < 0);
});

const DROP = ['.H.B', '....', '....', '....', '...D', '####'];

test('a jump pressed up to 0.1 s before landing happens on landing', () => {
  const b = level(DROP);
  until(b, (s) => s.hero.y < T + 50);
  step(b, { jump: true });
  run(b, 0.2);
  assert.ok(b.hero.y > T + 60, `no buffered jump: y ${b.hero.y}`);
});

test('a jump pressed much earlier is forgotten', () => {
  const b = level(DROP);
  until(b, (s) => s.hero.y < T + 170);
  step(b, { jump: true });
  run(b, 0.6);
  assert.equal(b.hero.y, T);
});

test('there is no mid-air jump', () => {
  const b = level(FLAT);
  step(b, { jump: true });
  run(b, 0.2);
  const vy = b.hero.vy;
  step(b, { jump: true });
  assert.ok(b.hero.vy < vy);
});

// ---------- falling platforms ----------

const FALLER = ['.H.....B', '.~~.....', '........', '.......D', '########'];

test('a falling platform shakes 0.6 s after being stood on, falls, and returns after 3 s', () => {
  const b = level(FALLER);
  const home = 4 * T;
  assert.equal(b.hero.y, home);
  let ev = run(b, 0.5);
  assert.equal(b.hero.y, home);
  assert.equal(plat(b, 'fall').state, 'shake');
  assert.equal(count(ev, 'crumble'), 0);
  ev = run(b, 0.2);
  assert.equal(count(ev, 'crumble'), 1);
  assert.equal(plat(b, 'fall').state, 'fall');
  assert.ok(b.hero.y < home);
  run(b, 2.8);
  assert.equal(b.hero.y, T);
  assert.equal(plat(b, 'fall').state, 'fall');
  run(b, 0.2);
  assert.equal(plat(b, 'fall').state, 'idle');
  assert.equal(plat(b, 'fall').y, home);
});

test('the shake goes on after the hero leaves the platform', () => {
  const b = level(FALLER);
  run(b, 0.1);
  step(b, { jump: true });
  const ev = run(b, 0.7, RIGHT);
  assert.equal(count(ev, 'crumble'), 1);
});

test('a falling platform does not return into the hero', () => {
  const b = level(['.H.....B', '.~~.....', '.......D', '########']);
  run(b, 4.5);
  assert.equal(plat(b, 'fall').state, 'fall', 'the hero stands where it would reappear');
  run(b, 1, RIGHT);
  assert.equal(plat(b, 'fall').state, 'idle');
});

// ---------- moving platforms and lifts ----------

const MOVER = ['..........B', '.H.........', '.--_____...', '..........D', '###########'];

test('a moving platform runs along its track and carries the hero', () => {
  const b = level(MOVER);
  const p = plat(b, 'mover');
  assert.deepEqual([p.x, p.y, p.w], [T, 3 * T, 2 * T]);
  const gap = b.hero.x - p.x;
  run(b, 1);
  assert.ok(Math.abs(p.x - (T + TUNING.MOVER_SPEED)) < 2);
  assert.ok(Math.abs(b.hero.x - p.x - gap) < 1e-6);
  assert.equal(b.hero.y, 3 * T);
  let min = p.x;
  let max = p.x;
  for (let i = 0; i < 1200; i++) {
    step(b);
    min = Math.min(min, p.x);
    max = Math.max(max, p.x);
    assert.ok(Math.abs(b.hero.x - p.x - gap) < 1e-6 && b.hero.onGround);
  }
  assert.ok(min >= T && max <= 8 * T - p.w);
  assert.ok(max - min > 4 * T);
});

test('a moving platform that carries the hero into a wall leaves him outside the wall', () => {
  const b = level(['..........B', '.H...#.....', '.--____....', '..........D', '###########']);
  const wall = 5 * T;
  let furthest = 0;
  for (let i = 0; i < 900; i++) {
    step(b);
    if (b.hero.y < 3 * T) break; // the platform slid out from under him
    furthest = Math.max(furthest, b.hero.x + TUNING.HERO_HALF_W);
    assert.ok(b.hero.x + TUNING.HERO_HALF_W <= wall + 1e-6, `inside the wall: ${b.hero.x}`);
  }
  assert.ok(Math.abs(furthest - wall) < 1e-6, `never reached the wall: ${furthest}`);
});

const LIFT = ['.........B', '.H........', '#EE#......', '.::.......', '.::.......', '.::....D..', '##########'];

// From the floor beside the car at the bottom (64), jumps onto its surface (128) and stands there.
function hopOn(b) {
  step(b, { left: true, jump: true });
  until(b, (s) => s.hero.x <= 2 * T, LEFT);
  until(b, (s) => s.hero.onGround);
}

test('a lift carries the hero down, waits there for him, and carries him up again', () => {
  const b = level(LIFT);
  const p = plat(b, 'lift');
  assert.equal(b.hero.y, 5 * T);
  run(b, 0.5);
  assert.ok(Math.abs(p.y - (5 * T - 0.5 * TUNING.LIFT_SPEED)) < 3);
  assert.equal(b.hero.y, p.y);
  run(b, 3);
  assert.deepEqual([p.y, b.hero.y], [2 * T, 2 * T], 'arrives and stays while he stays on it');
  until(b, (s) => s.hero.y === T, RIGHT);
  run(b, 2);
  assert.equal(p.y, 2 * T, 'the empty car waits at the end nearer to him');
  hopOn(b);
  assert.equal(b.hero.ride, p.id); // aboard again, and already on the way up
  run(b, 3);
  assert.deepEqual([p.y, b.hero.y], [5 * T, 5 * T]);
});

test('an empty lift comes to the end nearer in height to the hero', () => {
  const b = level(LIFT);
  const p = plat(b, 'lift');
  run(b, 3);
  until(b, (s) => s.hero.y === T, RIGHT);
  assert.equal(p.y, 2 * T);
  Object.assign(b.hero, { x: 3 * T + 30, y: 5 * T }); // standing on the ledge at the top
  run(b, 2);
  assert.equal(b.hero.y, 5 * T);
  assert.equal(p.y, 5 * T);
});

test('jumping on a riding lift holds it, then it goes on the same way', () => {
  const b = level(LIFT);
  const p = plat(b, 'lift');
  run(b, 1);
  step(b, { jump: true });
  const held = p.y;
  run(b, 0.2);
  assert.equal(p.y, held);
  run(b, 3);
  assert.deepEqual([p.y, b.hero.y], [2 * T, 2 * T]);
});

test('a hop on a lift that has arrived sends it back, so a walled-in car cannot trap the hero', () => {
  const b = level(['....B', '.H...', '#EE#.', '#::#.', '#::#D', '####.']);
  const p = plat(b, 'lift');
  run(b, 3);
  assert.deepEqual([p.y, b.hero.y], [2 * T, 2 * T]);
  step(b, { jump: true });
  run(b, 3);
  assert.deepEqual([p.y, b.hero.y], [4 * T, 4 * T]);
});

test('a lift does not move under a hero who also stands on the ledge beside it', () => {
  const b = level(LIFT);
  b.hero.x = 3 * T - 5; // half on the ledge
  run(b, 1);
  assert.equal(plat(b, 'lift').y, 5 * T);
  assert.equal(b.hero.y, 5 * T);
});

test('a rising lift never crushes the hero into a ceiling', () => {
  const b = level(['......B.', '.##.....', '.::.....', '.H:.....', '.EE....D', '########']);
  run(b, 3);
  assert.ok(b.hero.y > 2 * T, 'it did rise');
  assert.ok(b.hero.y + TUNING.HERO_H <= 4 * T + 1e-6);
  step(b, { jump: true }); // bumps his head, lands, and the car takes him back
  run(b, 2);
  assert.equal(b.hero.y, 2 * T);
});

// ---------- ice and spring ----------

test('ice keeps momentum; ordinary ground stops the hero at once', () => {
  const floor = (c) => ['...........B', 'H..........D', c.repeat(12)];
  const slide = (c) => {
    const b = level(floor(c));
    run(b, 1, RIGHT);
    const x = b.hero.x;
    run(b, 0.3);
    return b.hero.x - x;
  };
  assert.equal(slide('#'), 0);
  assert.ok(slide('i') > 25);
});

test('on ice the hero needs a moment to get going', () => {
  const b = level(['...........B', 'H..........D', 'iiiiiiiiiiii']);
  const x = b.hero.x;
  run(b, 0.2, RIGHT);
  assert.ok(b.hero.x - x < 0.2 * b.stats.speed * 0.75);
});

test('a spring launches the hero about 5 tiles up', () => {
  const b = level(['.......B', '........', '........', '........', '........', '........', '........', '.H.....D', '###S####']);
  until(b, (s) => s.hero.vy > 1000, RIGHT);
  let top = 0;
  for (let i = 0; i < 90; i++) {
    step(b);
    top = Math.max(top, b.hero.y);
  }
  assert.ok(top - T >= 5 * T && top - T < 6 * T, `rose ${top - T}`);
});

test('a spring emits spring, also when landed on', () => {
  const b = level(['.H.B', '....', '...D', '#S##']);
  const ev = run(b, 0.6);
  assert.equal(count(ev, 'spring'), 1);
});

// ---------- hazards, checkpoint, respawn ----------

test('spikes cost 15 % of max hp and put the hero back at the checkpoint with 1 s invulnerability', () => {
  const b = level(['.......B', '.H..^^.D', '########']);
  const ev = until(b, (s) => s.hero.hp < s.hero.maxHp, RIGHT);
  assert.equal(count(ev, 'hazard'), 1);
  assert.ok(Math.abs(b.hero.hp - b.hero.maxHp * 0.85) < 1e-9);
  assertAt(b, centre(1), T);
  assert.ok(b.hero.invulnUntil >= b.time + 1 - 2 * FRAME);
});

test('deadly liquid does the same, and so does falling out of the map', () => {
  for (const floor of ['###ww###', '###..###']) {
    const b = level(['.......B', '.H.....D', floor]);
    const ev = until(b, (s) => s.hero.hp < s.hero.maxHp, RIGHT);
    assert.equal(count(ev, 'hazard'), 1, floor);
    assert.ok(Math.abs(b.hero.hp - b.hero.maxHp * 0.85) < 1e-9, floor);
    assertAt(b, centre(1), T, floor);
  }
});

test('a checkpoint flag moves the respawn point', () => {
  const b = level(['.........B', '.H..F.^..D', '##########']);
  const ev = until(b, (s) => s.hero.hp < s.hero.maxHp, RIGHT);
  assert.equal(count(ev, 'checkpoint'), 1);
  assert.deepEqual(b.map.checkpoint, { x: centre(4), y: T });
  assertAt(b, centre(4), T);
});

test('at 0 hp the hero respawns at the checkpoint with full hp and the battle goes on', () => {
  const b = level(['.........C', '.H.CC^...D', '##########']);
  b.hero.hp = 1;
  const ev = until(b, (s) => s.events.some((e) => e.type === 'respawn'), RIGHT);
  assert.equal(b.status, 'running');
  assert.equal(b.hero.hp, b.hero.maxHp);
  assertAt(b, centre(1), T);
  assert.equal(b.objective.held, 2, 'collected crystals stay');
  assert.equal(count(ev, 'lose'), 0);
});

test('killed by an enemy: respawn, enemies go back to their places, the dead stay dead', () => {
  const b = level(['..............B', '.H...m......m.D', '###############']);
  b.enemies[1].hp = 0;
  b.enemies[1].state = 'dead';
  const home = b.enemies[0].x;
  b.hero.hp = 0.001;
  const ev = until(b, (s) => s.events.some((e) => e.type === 'respawn'), RIGHT);
  assert.equal(count(ev, 'hurt'), 1);
  assert.equal(b.status, 'running');
  assert.equal(b.hero.hp, b.hero.maxHp);
  assert.equal(b.enemies[0].x, home);
  assert.equal(b.enemies[0].state, 'idle');
  assert.equal(b.enemies[1].state, 'dead');
  assert.equal(b.projectiles.length, 0);
});

test('respawn restores fallen platforms and calls the lift home', () => {
  const b = level(['.......B..', '.H........', '.~~EE.....', '...::....D', '####^^^###']);
  run(b, 0.8);
  assert.equal(plat(b, 'fall').state, 'fall');
  plat(b, 'lift').y = 2 * T;
  b.hero.hp = 0;
  step(b);
  assert.notEqual(plat(b, 'fall').state, 'fall'); // back, and already shaking under the respawned hero
  assert.equal(plat(b, 'fall').y, plat(b, 'fall').homeY);
  assert.equal(plat(b, 'lift').y, plat(b, 'lift').homeY);
});

test('killing every enemy does not end a level', () => {
  const b = level(['.......B', '.H...m.D', '########']);
  b.enemies[0].hp = 0;
  run(b, 2);
  assert.equal(b.status, 'running');
});

// ---------- objects ----------

test('button: standing on it opens the door; walking into the open door goes through', () => {
  const b = level(['.........', '.H..B..D.', '#########']);
  const ev = until(b, (s) => s.status !== 'running', RIGHT);
  assert.equal(count(ev, 'button'), 1);
  assert.equal(count(ev, 'doorOpen'), 1);
  assert.deepEqual(b.objective, { type: 'button', done: true, held: 0 });
  assert.equal(object(b, 'door').open, true);
  assert.equal(b.status, 'through');
  assert.ok(Math.abs(b.hero.x - object(b, 'door').x) <= T / 2);
});

test('button: jumping over it does not press it', () => {
  const b = level(['........', '........', '.HB....D', '########']);
  step(b, { right: true, jump: true });
  run(b, 0.7, RIGHT);
  assert.equal(b.objective.done, false);
});

test('a closed door blocks nothing and does nothing', () => {
  const b = level(['.......B', '.H.D....', '########']);
  const ev = run(b, 3, RIGHT);
  assert.equal(b.status, 'running');
  assert.equal(ev.length, 0);
  assert.equal(b.hero.x, 8 * T - TUNING.HERO_HALF_W);
});

for (const heroId of ['bronn', 'merlon', 'lirel']) {
  test(`lever: ${heroId} opens the door by attacking it, not by walking past`, () => {
    const b = level(['.........', '.H..L..D.', '#########'], { heroId });
    run(b, 1.5, RIGHT);
    assert.equal(b.objective.done, false);
    run(b, 1.5, LEFT);
    step(b, RIGHT);
    until(b, (s) => s.hero.x >= centre(4) - 70, RIGHT);
    const ev = run(b, 0.3, { attack: true });
    assert.equal(count(ev, 'lever'), 1);
    assert.equal(count(ev, 'doorOpen'), 1);
    assert.equal(b.objective.done, true);
  });
}

test('lever: an attack from another height misses it', () => {
  const b = level(['.....L...', '.........', '.........', '.H.....D.', '#########']);
  run(b, 1, { right: true, attack: true });
  assert.equal(b.objective.done, false);
});

test('crystals: three are collected, then touching the door places them and opens it', () => {
  const b = level(['..........', '.H.CCC..D.', '##########']);
  const ev = until(b, (s) => s.status !== 'running', RIGHT);
  assert.equal(count(ev, 'crystal'), 3);
  assert.equal(count(ev, 'placed'), 1);
  assert.equal(count(ev, 'doorOpen'), 1);
  assert.deepEqual(b.objective, { type: 'crystals', done: true, held: 3 });
  assert.equal(b.status, 'through');
});

test('crystals: with fewer than three the door does nothing', () => {
  const b = level(['.........C', '..........', '.H.CC...D.', '##########']);
  const ev = run(b, 3, RIGHT);
  assert.equal(b.objective.held, 2);
  assert.equal(count(ev, 'placed'), 0);
  assert.equal(b.status, 'running');
});

test('coins are counted once each', () => {
  const b = level(['.........B', '.H.$$$...D', '##########']);
  const ev = run(b, 2, RIGHT);
  run(b, 2, LEFT);
  assert.equal(b.coinsPicked, 3);
  assert.equal(count(ev, 'coin'), 3);
});

// ---------- enemies on platforms ----------

const PERCH = ['.........B..', '....m.......', '...=====....', '............', 'H.........D.', '############'];

function track(b, e, seconds, held = {}) {
  let min = e.x;
  let max = e.x;
  for (let i = 0; i < seconds / FRAME; i++) {
    step(b, held);
    min = Math.min(min, e.x);
    max = Math.max(max, e.x);
  }
  return { min, max };
}

test('an enemy patrols its own platform and never walks off', () => {
  const b = level(PERCH);
  const e = b.enemies[0];
  assert.equal(e.y, 4 * T);
  const { min, max } = track(b, e, 15);
  assert.ok(min >= 3 * T + TUNING.ENEMY_BODY.goblin.hw - 1e-6, `${min}`);
  assert.ok(max <= 8 * T - TUNING.ENEMY_BODY.goblin.hw + 1e-6, `${max}`);
  assert.ok(max - min > 150, 'it really walks');
  assert.equal(e.y, 4 * T);
});

test('a chasing enemy stops at the edge of its platform, and knockback does not push it off', () => {
  const b = level(['...........B', '...H....m..D', '####...=====']);
  const e = b.enemies[0];
  const lo = 7 * T + TUNING.ENEMY_BODY.goblin.hw;
  const { min } = track(b, e, 4);
  assert.ok(Math.abs(min - lo) < 1e-6, `${min}`);
  e.vx = -3000;
  assert.ok(track(b, e, 1).min >= lo - 1e-6);
});

test('walls and spikes end a patrol', () => {
  // the hero waits on a ledge far above, so the goblin only patrols
  const b = level(['H.........B', '=..........', '...........', '.#..m..^..D', '###########']);
  const e = b.enemies[0];
  const { min, max } = track(b, e, 12);
  const hw = TUNING.ENEMY_BODY.goblin.hw;
  assert.ok(min >= 2 * T + hw && min < 2 * T + hw + 2 && max <= 7 * T - hw && max > 7 * T - hw - 2, `${min}..${max}`);
});

test('a walker with hardly any room to walk stands still', () => {
  const b = level(['H.........B', '=..........', '...........', '....m.....D', '....=......', '###########']);
  const e = b.enemies[0];
  const start = [e.x, e.facing];
  for (let i = 0; i < 180; i++) {
    step(b);
    assert.deepEqual([e.x, e.facing], start);
  }
});

test('a walker with no ground below it is a broken map', () => {
  assert.throws(() => level(['H..B.mD', '####...']), /ground/);
});

// A mushroom 1 and 2 tiles above the hero.
const ONE_UP = ['...........B', '............', '.....r......', '.H..===....D', '############'];
const TWO_UP = ['...........B', '.....r......', '....===.....', '.H.........D', '############'];

test('a ranged enemy shoots only at a hero within 1.5 tiles of its height', () => {
  const near = level(ONE_UP);
  assert.equal(near.enemies[0].y, 2 * T);
  assert.ok(count(run(near, 4), 'telegraph') > 0);
  const far = level(TWO_UP);
  assert.equal(far.enemies[0].y, 3 * T);
  assert.equal(count(run(far, 4), 'telegraph'), 0);
  assert.equal(far.projectiles.length, 0);
});

test('spores fly at the height of the enemy and hit a hero on its level', () => {
  const b = level(['............B', '.H.....r...D.', '#############']);
  const ev = until(b, (s) => s.projectiles.length > 0);
  assert.equal(b.projectiles[0].y, T + TUNING.ENEMY_SHOT.spore.y);
  ev.push(...run(b, 2));
  assert.ok(count(ev, 'hurt') > 0);
});

test('projectiles stop at walls', () => {
  const b = level(['........B', '.H.#.m.D.', '#########'], { heroId: 'merlon' });
  const e = b.enemies[0];
  e.dummy = true;
  run(b, 1, { attack: true });
  assert.equal(e.hp, e.maxHp);
});

// A goblin on a ledge two tiles above the hero.
const ABOVE = ['.......B', '.m......', '===.....', '.H.....D', '########'];

for (const heroId of ['bronn', 'lirel', 'merlon']) {
  test(`${heroId}: attacks need vertical overlap`, () => {
    const b = level(ABOVE, { heroId });
    const e = b.enemies[0];
    e.dummy = true;
    e.x = b.hero.x + 40;
    run(b, 1, { attack: true });
    assert.equal(e.hp, e.maxHp);
    e.y = b.hero.y;
    run(b, 1, { attack: true });
    assert.ok(e.hp < e.maxHp);
  });
}

test('an enemy does not strike a hero above or below it', () => {
  const b = level(ABOVE);
  b.hero.x = b.enemies[0].x;
  const ev = run(b, 4);
  assert.equal(count(ev, 'hurt'), 0);
  assert.equal(count(ev, 'telegraph'), 0);
});

test('an enemy attack on the hero level is telegraphed at least 0.4 s before it hurts', () => {
  const b = level(['.........B', '.H..m....D', '##########']);
  const ev = run(b, 3);
  const warn = ev.find((e) => e.type === 'telegraph');
  const hit = ev.find((e) => e.type === 'hurt');
  assert.ok(warn && hit && hit.t - warn.t >= 0.4);
  assert.equal(warn.y, T + TUNING.ENEMY_BODY.goblin.h);
});

const BAT = (gap) => [
  '...............B',
  '................',
  '.'.repeat(1 + gap) + 'b' + '.'.repeat(14 - gap),
  '................',
  '.H.............D',
  '################',
];

test('a bat chases a hero within 6 tiles, in both directions', () => {
  const b = level(BAT(4));
  const e = b.enemies[0];
  e.cd = 100;
  run(b, 2.5);
  assert.ok(Math.abs(e.x - b.hero.x) < 70, `x ${e.x}`);
  assert.ok(Math.abs(e.y - b.hero.y) < 1, `y ${e.y}`);
});

test('a bat farther than 6 tiles stays where it is, and returns there when the hero is gone', () => {
  const b = level(BAT(8));
  const e = b.enemies[0];
  const home = [e.x, e.y];
  run(b, 2);
  assert.deepEqual([e.x, e.y], home);
  e.x -= 2 * T;
  e.y -= T;
  b.hero.x = TUNING.HERO_HALF_W;
  run(b, 3);
  assert.deepEqual([e.x, e.y], home);
});

test('a bat attack hurts the hero it reaches', () => {
  const b = level(BAT(3));
  assert.ok(count(run(b, 5), 'hurt') > 0);
});

test('an imp blinks only along its own platform', () => {
  const b = level(['..........B', '....Hr....D', '###########'], { roster: { ranged: 'imp' } });
  const e = b.enemies[0];
  const ev = run(b, 0.3);
  assert.equal(count(ev, 'blink'), 1);
  assert.ok(e.x >= e.minX && e.x <= e.maxX);
  assert.ok(Math.abs(e.x - b.hero.x) >= 150);
});

// ---------- specials on a level ----------

function dummies(b) {
  for (const e of b.enemies) e.dummy = true;
  return b.enemies;
}

test('area specials stay on the hero level', () => {
  for (const heroId of ['alda', 'grokh', 'lirel']) {
    const b = level(['.........B', '...m......', '.=====....', '..........', '.H.......D', '##########'], { heroId });
    assert.equal(b.enemies.length, 1, heroId);
    const [above] = dummies(b);
    run(b, 0.5);
    step(b, { special: true });
    assert.equal(above.hp, above.maxHp, heroId);
  }
});

test('area specials reach an enemy on the same raised floor', () => {
  for (const heroId of ['alda', 'grokh', 'lirel']) {
    const b = level(['.........B', '.H...m...D', '##########', '##########'], { heroId });
    const [e] = dummies(b);
    e.x = b.hero.x + (heroId === 'lirel' ? 300 : 100);
    step(b, { special: true });
    assert.ok(e.hp < e.maxHp, heroId);
  }
});

test('shadow step never puts the hero inside a wall or over a drop', () => {
  const b = level(['.......B', '.H..m#.D', '########'], { heroId: 'rix' });
  const [e] = dummies(b);
  e.x = 5 * T - TUNING.ENEMY_BODY.goblin.hw;
  step(b, { special: true });
  assert.ok(e.hp < e.maxHp);
  assert.ok(b.hero.x + TUNING.HERO_HALF_W <= e.x, 'it lands on the near side, not in the wall');
  const edge = level(['........B', '.H..m...D', '#####....'], { heroId: 'rix' });
  const [f] = dummies(edge);
  f.x = 5 * T - TUNING.ENEMY_BODY.goblin.hw;
  step(edge, { special: true });
  assert.ok(f.hp < f.maxHp);
  assert.ok(edge.hero.x > centre(3) && edge.hero.x < f.x, `beside it, not over the drop: ${edge.hero.x}`);
});

test('shadow step does not go through walls into a sealed room', () => {
  const b = level(['...........B', '...#####....', '...#...#....', '.H.#.m.#...D', '############'], { heroId: 'rix' });
  const [e] = dummies(b);
  step(b, { special: true });
  assert.equal(e.hp, e.maxHp, 'no blow from afar');
  assert.equal(b.hero.x, 3 * T - TUNING.HERO_HALF_W, 'a dash up to the wall instead');
});

test('shadow step picks a farther enemy when the nearest cannot be reached', () => {
  const b = level(['.............B', '.#####........', '.#...#........', '.#.m.#H..m...D', '##############'], {
    heroId: 'rix',
  });
  const [sealed, open] = dummies(b);
  step(b, { special: true });
  assert.equal(sealed.hp, sealed.maxHp);
  assert.ok(open.hp < open.maxHp);
});

test('shadow step rejects a spot over spikes and takes the other side', () => {
  const b = level(['.........B', '.H..m^...D', '##########'], { heroId: 'rix' });
  const [e] = dummies(b);
  const ev = step(b, { special: true });
  assert.ok(e.hp < e.maxHp);
  assert.ok(b.hero.x < e.x && b.hero.x > centre(1));
  ev.push(...run(b, 1));
  assert.equal(count(ev, 'hazard'), 0);
});

test('shadow step does not drop the hero into liquid beside a bat', () => {
  const b = level(['........B', '.H..b...D', '#####w###'], { heroId: 'rix' });
  const [e] = dummies(b);
  e.x = 5 * T - 10; // the spot behind it is over the water
  const ev = step(b, { special: true });
  assert.ok(e.hp < e.maxHp);
  assert.ok(b.hero.x < e.x && b.hero.x > centre(1));
  ev.push(...run(b, 1));
  assert.equal(count(ev, 'hazard'), 0);
});

test('with no safe spot shadow step strikes nothing and its dash stops short of the spikes', () => {
  const b = level(['.........B', '.H.^m^...D', '##########'], { heroId: 'rix' });
  const [e] = dummies(b);
  const ev = step(b, { special: true });
  assert.equal(e.hp, e.maxHp);
  assert.ok(b.hero.x > centre(1) + 60 && b.hero.x < 3 * T, `${b.hero.x}`);
  ev.push(...run(b, 1));
  assert.equal(count(ev, 'hazard'), 0);
});

test('shadow step with nobody to strike stops at a wall', () => {
  const b = level(['.....B', '.H.#.D', '######'], { heroId: 'rix' });
  step(b, { special: true });
  assert.equal(b.hero.x, 3 * T - TUNING.HERO_HALF_W);
});

test('specials on a level are shown on the floor of the hero', () => {
  for (const heroId of ['grokh', 'lirel']) {
    const b = level(['.........B', '.H.......D', '##########', '##########'], { heroId });
    const ev = step(b, { special: true });
    assert.equal(ev.find((e) => e.type === 'special').y, 2 * T, heroId);
  }
});

// ---------- nothing may wedge the hero ----------

test('a long random play never leaves the hero inside a wall or outside the map', () => {
  const rows = [
    '....................',
    '.B.......~~.....C...',
    '..==.........#......',
    '......--___...#..m..',
    '....#.........######',
    '.EE....S.....#......',
    '.::..####...==......',
    '.::........#.....b..',
    '.H:...m..i.#.r.....D',
    '####iii###^^##ww#..#',
  ].map((r, i) => (i === 1 ? r.replace('C', '.') : r));
  const b = level(rows, { heroId: 'rix' });
  const next = combat.mulberry32(11);
  let held = {};
  const seen = new Set(); // what the play actually went through
  for (let i = 0; i < 60 * 240; i++) {
    if (i % 180 === 0) {
      // drop the hero somewhere else in the open, so that the whole map gets played
      const x = TUNING.HERO_HALF_W + next() * (b.map.width - 2 * TUNING.HERO_HALF_W);
      const y = Math.floor(next() * rows.length) * T;
      if (!platform.blocked(b.map, x, y, TUNING)) Object.assign(b.hero, { x, y, vy: 0, onGround: false, ride: null });
    }
    if (i % 12 === 0) {
      held = { right: next() < 0.5, down: next() < 0.2, jump: next() < 0.4, dash: next() < 0.15, special: next() < 0.1 };
      held.left = !held.right && next() < 0.7;
      held.attack = next() < 0.2;
    }
    step(b, Object.assign({}, held, { jump: held.jump && i % 12 === 0 }));
    const h = b.hero;
    assert.ok(!platform.blocked(b.map, h.x, h.y, TUNING), `inside a wall at ${h.x},${h.y}, frame ${i}`);
    assert.ok(h.x >= TUNING.HERO_HALF_W && h.x <= b.map.width - TUNING.HERO_HALF_W && h.y >= -T - 20, `${h.x},${h.y}`);
    assert.equal(b.status, 'running');
    for (const ev of b.events) seen.add(ev.type);
    const ride = b.map.platforms.find((p) => p.id === h.ride);
    if (ride) seen.add(ride.kind);
  }
  for (const what of ['mover', 'lift', 'spring', 'crumble', 'hazard', 'land']) assert.ok(seen.has(what), `never met: ${what}`);
});

// ---------- a plain platform list (boss arenas) ----------

test('the collision works with a floor and a list of one-way platforms, without a tile map', () => {
  const space = { width: 1600, floor: 0, platforms: [{ id: 1, kind: 'static', x: 200, y: 120, w: 200 }] };
  const h = { x: 300, y: 250, vx: 0, vy: 0, onGround: false };
  const fall = (seconds) => {
    let t = 0;
    for (let i = 0; i < seconds * 120; i++) platform.moveBody(h, space, 0, 1 / 120, (t += 1 / 120), TUNING);
  };
  fall(1);
  assert.deepEqual([h.y, h.onGround], [120, true]);
  platform.press(h, { jump: true, down: true }, 1);
  fall(1);
  assert.deepEqual([h.y, h.onGround], [0, true]);
});
