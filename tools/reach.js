'use strict';
// Reachability proof for the platform levels. It searches over the places the hero can stand, expanding each with a fixed
// set of key scripts (walk, jump, jump and steer, drop through, steer after a spring, wait for a mover or lift), all run by
// the real engine (combat.stepBattle) on a copy of the battle with the enemies removed, hero speed 185, no dash, no special.
//
//   node tools/reach.js [level ...] [--show]     check levels (default all); --show prints the maps
//
// check(level) -> {ok, missing}. `missing` names every coin, checkpoint, crystal, button, lever and door never reached,
// and 'softlock: ...' spots: a place the search stood on from which the door or an objective piece is no longer reached
// by moving (getting hurt to be put back at a checkpoint does not count as a way out).
//
// What this proves: each thing not listed was reached by real engine moves from real states. What it does not: places are
// merged into 32 px cells (the first state seen stands for the cell); waiting is assumed (a fallen platform is back, an
// empty lift is at the end nearer the hero); only the scripted moves are tried, so a softlock spot that none of them lands
// on is not examined; enemies, knockback and a player's reaction time are not modelled.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const os = require('os');
const combat = require('../js/combat.js');
const platform = require('../js/platform.js');
const goals = require('../js/platform_goals.js');
const data = require('../js/data.js');

const { TUNING } = combat;
const { TILE } = platform;
const FRAME = 1 / 60;
const SPEED = 185;
const CELL = 32;
const MAX_FRAMES = 360;
const FORK_EVERY = 24; // frames between tries while waiting for a mover or a lift
const SWING_REACH = 50; // the shortest melee reach (daggers)
const DEFAULT_ROSTER = { melee: 'goblin', fast: 'wolf', ranged: 'mushroom' };

const INPUTS = {};
for (const dir of [-1, 0, 1]) {
  for (const jump of [false, true]) {
    for (const down of [false, true]) INPUTS[`${dir},${jump},${down}`] = { left: dir < 0, right: dir > 0, jump, down };
  }
}
const keys = (dir, jump = false, down = false) => INPUTS[`${dir},${jump},${down}`];

// ---------- the scripts: hold `a` for `t` frames, then `c`, until the hero stands again ----------

// `at` is the frame the jump key goes down
const script = (o) => Object.assign({ jump: false, down: false, a: 0, t: 0, c: 0, off: false, at: 0 }, o);

const WALKS = [];
const JUMPS = [script({ jump: true })];
const DROPS = [script({ jump: true, down: true })];
for (const d of [-1, 1]) {
  WALKS.push(script({ a: d, t: 11 }), script({ a: d, t: 33 }));
  WALKS.push(script({ a: d, t: MAX_FRAMES, off: true }), script({ a: d, c: d, t: MAX_FRAMES, off: true }));
  JUMPS.push(script({ jump: true, a: d, c: d }));
  for (const t of [8, 20, 32]) JUMPS.push(script({ jump: true, a: d, t }));
  for (const t of [12, 22, 30]) JUMPS.push(script({ jump: true, t, c: d }));
  DROPS.push(script({ jump: true, down: true, a: d, c: d }), script({ jump: true, down: true, t: 14, c: d }));
}
// the tries made at moments of a wait: to get on to a moving platform, or off a moving lift
const HOPS = [script({ jump: true })];
for (const d of [-1, 1]) {
  HOPS.push(script({ jump: true, a: d, c: d }), script({ jump: true, a: d, t: 20 }), script({ a: d, c: d, t: MAX_FRAMES, off: true }));
}
const IDLE = script({ t: 100 });
// on a crumbling ledge: a few quick steps, then jump, before it goes (it shakes for 36 frames)
const RUN_UPS = [];
for (const d of [-1, 1]) {
  for (const at of [8, 16, 26]) RUN_UPS.push(script({ jump: true, at, a: d, t: MAX_FRAMES }));
} // on a falling platform: stay and fall with it

const AIR = [script({})]; // after a spring
for (const d of [-1, 1]) {
  AIR.push(script({ a: d, c: d }));
  for (const t of [10, 20, 32, 46]) AIR.push(script({ a: d, t }), script({ t, c: d }));
}

// ---------- the search ----------

function clone(b) {
  const map = Object.assign({}, b.map);
  map.platforms = map.platforms.map((p) => Object.assign({}, p));
  map.objects = map.objects.map((o) => Object.assign({}, o));
  const hero = Object.assign({}, b.hero);
  return Object.assign({}, b, { hero, map, objective: Object.assign({}, b.objective), events: [], projectiles: [], enemies: [] });
}

const moving = (lift) => lift.y !== lift.to && !lift.stuck;

const liftOf = (b) => b.hero.onGround && b.map.platforms.find((p) => p.id === b.hero.ride);

function create(level) {
  const roster = level.world ? data.WORLDS[level.world - 1].roster : DEFAULT_ROSTER;
  const b = combat.createBattle({ heroId: 'rix', map: level.map, world: level.world, roster, seed: 1 });
  b.enemies = [];
  b.stats.speed = SPEED;
  return b;
}

const goalName = (o) => `${o.kind}@${Math.floor(o.x / TILE)},${Math.floor(o.y / TILE)}`;

function search(level) {
  const first = create(level);
  const goalList = first.map.objects.map(goalName);
  const goalIds = new Map(goalList.map((name, i) => [name, i]));
  const door = first.map.objects.find((o) => o.kind === 'door');
  const nodes = [];
  const byKey = new Map();
  const reached = new Set();
  const queue = [];
  const waited = new Set(); // cells a mover has already been waited for from

  // the goals this frame touched
  function note(b, hits) {
    for (const e of b.events) {
      let kind = e.type;
      if (kind !== 'coin' && kind !== 'crystal' && kind !== 'checkpoint' && kind !== 'button' && kind !== 'lever') continue;
      hits.add(goalIds.get(goalName({ kind, x: e.x, y: e.y })));
    }
    const h = b.hero;
    if (Math.abs(h.x - door.x) <= 24 && h.y < door.y + 2 * TILE && h.y + TUNING.HERO_H > door.y) {
      hits.add(goalIds.get(goalName(door)));
    }
  }

  // Everything untouched again (so it reports again) and everything a player could wait for, waited for.
  function settle(b) {
    const h = b.hero;
    for (const o of b.map.objects) {
      if (o.kind === 'door') o.open = false;
      else if (o.kind === 'checkpoint') o.active = false;
      else o.used = false;
    }
    Object.assign(b.objective, { done: false, held: 0 });
    b.status = 'running';
    Object.assign(h, { vx: 0, jumpAt: -1, groundedAt: b.time, dropY: null });
    for (const p of b.map.platforms) {
      if (p.kind === 'fall') {
        const standing = Math.abs(p.y - h.y) < 0.5 && h.x + TUNING.HERO_HALF_W > p.x && h.x - TUNING.HERO_HALF_W < p.x + p.w;
        if (!standing) Object.assign(p, { state: 'idle', timer: 0, vy: 0, y: p.homeY, dy: 0 });
      } else if (p.kind === 'lift' && p.id !== h.ride) {
        p.to = Math.abs(h.y - p.homeY) <= Math.abs(h.y - p.endY) ? p.endY : p.homeY;
        Object.assign(p, { y: p.to === p.endY ? p.homeY : p.endY, ridden: false, stuck: false, dy: 0 });
      }
    }
  }

  const onFall = (b) => b.map.platforms.some((p) => p.kind === 'fall' && p.state === 'shake' && Math.abs(p.y - b.hero.y) < 0.5);

  function keyOf(b, launched) {
    const h = b.hero;
    if (launched) return `S${Math.round(h.x / CELL)},${Math.round(h.y)}`;
    const ride = liftOf(b);
    if (ride && ride.kind === 'mover') return `m${ride.id},${Math.round((h.x - ride.x) / TILE)}`;
    // a moving car is one place per direction, wherever it is; an arrived one is a place of its own
    if (ride) return `l${ride.id},${moving(ride) ? 'to' : 'at'}${ride.to},${Math.round(h.x / CELL)}`;
    return `${Math.floor(h.x / CELL)},${Math.round(h.y)},${onFall(b) ? 'f' : ''}`;
  }

  function node(b, launched) {
    if (!launched) settle(b);
    const key = keyOf(b, launched);
    let n = byKey.get(key);
    if (n === undefined) {
      n = nodes.length;
      byKey.set(key, n);
      nodes.push({ b, launched, edges: [], x: b.hero.x, y: b.hero.y });
      queue.push(n);
    }
    return n;
  }

  const keep = (hits) => {
    for (const g of hits) reached.add(g);
  };

  // Runs one script from a copy of `from` and records where it ends.
  function play(n, from, s, before) {
    const b = clone(from);
    const h = b.hero;
    const hits = new Set(before);
    let left = false;
    let f = 0;
    let to = null;
    let x = null;
    for (; f < MAX_FRAMES; f++) {
      const early = f < s.t && !(s.off && left);
      const dir = early ? s.a : s.c;
      combat.stepBattle(b, keys(dir, s.jump && f === s.at, s.down && f === s.at), FRAME);
      if (b.events.length || Math.abs(h.x - door.x) <= 24) note(b, hits);
      // a fall into spikes or liquid leads nowhere here: a way out must not depend on getting hurt
      if (b.events.some((e) => e.type === 'hazard' || e.type === 'respawn')) return void keep(hits);
      if (b.events.some((e) => e.type === 'spring')) {
        to = node(b, true);
        break;
      }
      if (b.status !== 'running') break;
      if (!h.onGround) left = true;
      else if (left || (!s.jump && !s.off && f + 1 >= s.t)) {
        if (h.surface !== 'ice' || Math.abs(h.vx) < 1) break; // on ice, wait until he has stopped
      } else if (s.jump ? f > s.at + 8 : s.off && h.x === x) break; // the jump never happened, or a wall
      x = h.x;
    }
    if (to === null && h.onGround && b.status === 'running') to = node(b, false);
    keep(hits);
    if (to !== null) nodes[n].edges.push({ to, hits });
  }

  const nearMover = (b) => {
    const h = b.hero;
    return b.map.platforms.some(
      (p) => p.kind === 'mover' && h.x > p.minX - 2.5 * TILE && h.x < p.maxX + p.w + 2.5 * TILE && p.y - h.y <= 2 * TILE && h.y - p.y <= 5 * TILE
    );
  };

  // Waits (keys up) and tries `scripts` from moments along the wait, until the platform has done its round.
  function wait(n, from, scripts, frames, done) {
    const b = clone(from);
    const hits = new Set();
    for (let f = 0; f <= frames; f++) {
      const over = done && done(b);
      if (f % FORK_EVERY === 0 || over) {
        const moment = clone(b);
        moment.hero.groundedAt = moment.time;
        for (const s of scripts) play(n, moment, s, hits);
      }
      if (over) break;
      combat.stepBattle(b, keys(0), FRAME);
      note(b, hits);
      if (!b.hero.onGround || b.status !== 'running') return; // carried off, or through the door
    }
    for (const g of hits) reached.add(g);
    if (done) nodes[n].edges.push({ to: node(clone(b), false), hits });
  }

  const period = (b) => {
    const movers = b.map.platforms.filter((p) => p.kind === 'mover');
    return Math.ceil(Math.max(...movers.map((p) => (2 * (p.maxX - p.minX)) / TUNING.MOVER_SPEED / FRAME)));
  };

  // the start: fall to the ground first
  for (let i = 0; i < 120 && !first.hero.onGround; i++) combat.stepBattle(first, keys(0), FRAME);
  node(first, false);

  while (queue.length) {
    const n = queue.shift();
    const { b, launched } = nodes[n];
    if (launched) {
      for (const s of AIR) play(n, b, s);
      continue;
    }
    const h = b.hero;
    const hits = new Set();
    for (const facing of [-1, 1]) {
      const c = clone(b);
      c.hero.facing = facing;
      goals.swing(c, SWING_REACH, TUNING);
      note(c, hits);
    }
    for (const g of hits) reached.add(g);
    if (hits.size) nodes[n].edges.push({ to: n, hits });
    const ride = liftOf(b);
    const scripts = [...WALKS, ...JUMPS];
    if (h.oneWay) scripts.push(...DROPS);
    if (ride && ride.kind === 'lift') {
      // on a moving car: ride it to the end, trying the exits on the way
      if (!moving(ride)) for (const s of scripts) play(n, b, s);
      else wait(n, b, HOPS, MAX_FRAMES * 4, (c) => liftOf(c) && !moving(liftOf(c)));
    } else if (ride) {
      wait(n, b, scripts, period(b));
    } else {
      if (onFall(b)) scripts.push(IDLE, ...RUN_UPS);
      for (const s of scripts) play(n, b, s);
      const spot = `${Math.floor(h.x / TILE)},${h.y}`;
      if (!onFall(b) && nearMover(b) && !waited.has(spot)) {
        waited.add(spot);
        wait(n, b, HOPS, period(b));
      }
    }
  }
  return { nodes, reached, goalList, start: first };
}

// Places from which some door or objective piece can no longer be reached.
function softlocks(found) {
  const { nodes, goalList } = found;
  const back = nodes.map(() => []);
  nodes.forEach((n, i) => n.edges.forEach((e) => back[e.to].push(i)));
  const stuck = new Map();
  goalList.forEach((name, g) => {
    if (!/^(door|button|lever|crystal)@/.test(name) || !found.reached.has(g)) return;
    const good = new Array(nodes.length).fill(false);
    const queue = [];
    nodes.forEach((n, i) => {
      if (n.edges.some((e) => e.hits.has(g))) queue.push(i);
    });
    for (const i of queue) good[i] = true;
    while (queue.length) {
      for (const i of back[queue.pop()]) {
        if (!good[i]) {
          good[i] = true;
          queue.push(i);
        }
      }
    }
    good.forEach((ok, i) => {
      if (!ok && !stuck.has(i)) stuck.set(i, name);
    });
  });
  return [...stuck].map(([i, name]) => `softlock: from ${(nodes[i].x / TILE - 0.5).toFixed(1)},${(nodes[i].y / TILE).toFixed(1)} no way to ${name}`);
}

function check(level, opts = {}) {
  const found = search(level);
  const missing = found.goalList.filter((_, i) => !found.reached.has(i));
  if (opts.softlock !== false) {
    const spots = softlocks(found);
    missing.push(...spots.slice(0, 8));
    if (spots.length > 8) missing.push(`softlock: ${spots.length - 8} more places`);
  }
  return { ok: missing.length === 0, missing };
}

// check() for many levels at once, one worker thread per core; the results come back in the levels' order.
function checkAll(levels) {
  const out = new Array(levels.length);
  let next = 0;
  const work = async () => {
    while (next < levels.length) {
      const i = next++;
      out[i] = await new Promise((resolve, reject) => {
        const w = new Worker(__filename, { workerData: { reachLevel: levels[i] } });
        w.once('message', resolve);
        w.once('error', reject);
      });
    }
  };
  return Promise.all(Array.from({ length: os.availableParallelism() }, work)).then(() => out);
}

// The map as text with a ruler: rows are numbered by the height a hero stands at in them, counted from the bottom.
function render(level) {
  const rows = level.map;
  const cols = rows[0].length;
  const ruler = (f) => `    ${Array.from({ length: cols }, (_, c) => f(c)).join('')}`;
  const head = [ruler((c) => Math.floor(c / 10)), ruler((c) => c % 10)];
  return [...head, ...rows.map((r, i) => `${String(rows.length - 1 - i).padStart(3)} ${r}`), ...head.slice().reverse()].join('\n');
}

module.exports = { check, checkAll, search, render };

if (!isMainThread && workerData && workerData.reachLevel) parentPort.postMessage(check(workerData.reachLevel));
else if (require.main === module) {
  const { LEVELS15 } = require('../js/levels.js');
  const args = process.argv.slice(2);
  const show = args.includes('--show');
  const wanted = args.filter((a) => !a.startsWith('--')).map(Number);
  let failed = false;
  for (const level of LEVELS15.filter((l) => !wanted.length || wanted.includes(l.index))) {
    const t = Date.now();
    const out = check(level);
    failed = failed || !out.ok;
    const size = `${level.map[0].length}x${level.map.length}`;
    console.log(`${level.index}. ${level.name} (${level.objective}, ${size}) ${out.ok ? 'ok' : 'FAIL'} ${Date.now() - t} ms`);
    if (show) console.log(render(level));
    for (const m of out.missing) console.log(`   ${m}`);
  }
  process.exitCode = failed ? 1 : 0;
}
