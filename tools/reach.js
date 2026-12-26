'use strict';
// Reachability proof for the platform levels. It searches over the places the hero can stand, expanding each with a fixed
// set of key scripts (walk, jump, jump and steer, drop through, steer after a spring, wait for a mover or lift), all run by
// the real engine (combat.stepBattle) on a copy of the battle with the enemies removed, hero speed 185, no dash, no special.
//
//   node tools/reach.js [level ...] [--show]     check levels (default all); --show prints the maps
//
// analyse(level) adds the length of the shortest play-through and whether it can be done with forgiving jumps only:
// every required jump from a still floor to another, or onto a falling stone, works from a stretch at least
// MIN_WINDOW px wide.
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
const MIN_WINDOW = 48; // px of floor from which a required jump must work
const STEP = 4; // how finely take-off spots are tried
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
// from a moving platform, along its round: the hops, and a jump up with a late steer
const RIDES = [...HOPS];
for (const d of [-1, 1]) RIDES.push(script({ jump: true, t: 14, c: d }));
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

// One key script from the battle's present state. `seen()` is called on the frames worth a look. Returns how it ended:
// 'stand', 'spring' (just launched), 'hurt' or 'other'.
function run(b, s, doorX, seen) {
  const h = b.hero;
  let left = false;
  let x = null;
  for (let f = 0; f < MAX_FRAMES; f++) {
    const early = f < s.t && !(s.off && left);
    const dir = early ? s.a : s.c;
    combat.stepBattle(b, keys(dir, s.jump && f === s.at, s.down && f === s.at), FRAME);
    if (b.events.length || Math.abs(h.x - doorX) <= 24) seen();
    let spring = false;
    for (const e of b.events) {
      if (e.type === 'hazard' || e.type === 'respawn') return 'hurt';
      if (e.type === 'spring') spring = true;
    }
    if (spring) return 'spring';
    if (b.status !== 'running') break;
    if (!h.onGround) left = true;
    else if (left || (!s.jump && !s.off && f + 1 >= s.t)) {
      if (h.surface !== 'ice' || Math.abs(h.vx) < 1) break; // on ice, wait until he has stopped
    } else if (s.jump ? f > s.at + 8 : s.off && h.x === x) break; // the jump never happened, or a wall
    x = h.x;
  }
  return h.onGround && b.status === 'running' ? 'stand' : 'other';
}

// Which surface a standing hero is on: a platform, or a stretch of floor between walls, gaps, spikes and springs.
function surfaceOf(b) {
  const h = b.hero;
  if (h.ride) return `p${h.ride}`;
  const fall = b.map.platforms.find(
    (p) => p.kind === 'fall' && Math.abs(p.y - h.y) < 0.5 && h.x + TUNING.HERO_HALF_W > p.x && h.x - TUNING.HERO_HALF_W < p.x + p.w
  );
  if (fall) return `p${fall.id}`;
  const ty = Math.round(h.y / TILE) - 1;
  const stands = (tx) => '#i='.includes(platform.cell(b.map, tx, ty)) && !'#iS^w'.includes(platform.cell(b.map, tx, ty + 1));
  let tx = Math.floor((h.x - TUNING.HERO_HALF_W + 0.01) / TILE);
  if (!stands(tx)) tx = Math.floor((h.x + TUNING.HERO_HALF_W - 0.01) / TILE);
  while (stands(tx - 1)) tx--;
  return `${ty},${tx}`;
}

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
      nodes.push({ b, launched, edges: [], x: b.hero.x, y: b.hero.y, surf: launched ? 'spring' : surfaceOf(b) });
      queue.push(n);
    }
    return n;
  }

  const keep = (hits) => {
    for (const g of hits) reached.add(g);
  };

  // Runs one script from a copy of `from` and records where it ends. `before` are goals already touched on the way.
  function play(n, from, s, before) {
    const b = clone(from);
    const hits = new Set(before);
    const end = run(b, s, door.x, () => note(b, hits));
    keep(hits);
    // a fall into spikes or liquid leads nowhere here: a way out must not depend on getting hurt
    const to = end === 'spring' ? node(b, true) : end === 'stand' ? node(b, false) : null;
    if (to !== null) nodes[n].edges.push({ to, hits, script: s });
    return to !== null && { to, hits, script: s };
  }

  // Walking off an end of a firm floor goes the same way from anywhere on it, so it is run once per floor and way.
  const walkedOff = new Map();
  function walkOff(n, s) {
    const { b, surf } = nodes[n];
    const key = `${surf},${s.a},${s.c}`;
    if (!walkedOff.has(key)) walkedOff.set(key, play(n, b, s));
    else if (walkedOff.get(key)) nodes[n].edges.push(walkedOff.get(key));
  }

  const movers = first.map.platforms.filter((p) => p.kind === 'mover');
  // the movers a hero standing still could meet from here
  const near = (h) =>
    movers.filter(
      (p) => h.x > p.minX - 2.5 * TILE && h.x < p.maxX + p.w + 2.5 * TILE && p.y - h.y <= 2 * TILE && h.y - p.y <= 5 * TILE
    );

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

  // frames until all of these have been everywhere they go
  const period = (list) => Math.ceil(Math.max(...list.map((p) => (2 * (p.maxX - p.minX)) / TUNING.MOVER_SPEED / FRAME)));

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
      for (const s of scripts) play(n, b, s);
      // the others' rounds count too: an exit may wait for one of them
      wait(n, b, RIDES, period(movers));
    } else {
      if (onFall(b)) scripts.push(IDLE, ...RUN_UPS);
      const firm = !nodes[n].surf.startsWith('p');
      for (const s of scripts) {
        if (firm && s.off) walkOff(n, s);
        else play(n, b, s);
      }
      const spot = `${Math.floor(h.x / TILE)},${h.y}`;
      const met = near(h);
      if (!onFall(b) && met.length && !waited.has(spot)) {
        waited.add(spot);
        wait(n, b, HOPS, period(met));
      }
    }
  }
  return { nodes, reached, goalList, start: first, doorX: door.x };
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

// ---------- take-off windows and the route ----------

// Is script `s`, taken from x on the floor `from` stands on, a landing on `target`?
function lands(found, from, surf, x, s, target) {
  const b = clone(from);
  const h = b.hero;
  Object.assign(h, { x, vx: 0, groundedAt: b.time });
  if (!platform.support(b.map, h, TUNING) || surfaceOf(b) !== surf) return false;
  const end = run(b, s, found.doorX, () => {});
  if (target === 'spring') return end === 'spring';
  return end === 'stand' && surfaceOf(b) === target;
}

// The width in px (counted up to MIN_WINDOW) of the best stretch of take-off spots for the jump from one floor to
// another, over the jump scripts the search saw make it.
function takeOff(found, surf, target) {
  const { nodes } = found;
  const tries = [];
  nodes.forEach((n) => {
    if (n.surf !== surf) return;
    for (const e of n.edges) if (e.script && e.script.jump && !e.script.down && nodes[e.to].surf === target) tries.push([n, e.script]);
  });
  let best = 0;
  // grow outward from the spots the search jumped from
  for (const [n, s] of tries) {
    const ok = (x) => lands(found, n.b, surf, x, s, target);
    if (!ok(n.x)) continue;
    let lo = n.x;
    let hi = n.x;
    while (hi - lo + STEP < MIN_WINDOW && ok(lo - STEP)) lo -= STEP;
    while (hi - lo + STEP < MIN_WINDOW && ok(hi + STEP)) hi += STEP;
    best = Math.max(best, hi - lo + STEP);
    if (best >= MIN_WINDOW) return best;
  }
  // none was wide: look along the whole floor, for each way of jumping
  const xs = nodes.filter((n) => n.surf === surf).map((n) => n.x);
  for (const [s, n] of new Map(tries.map(([n, s]) => [s, n]))) {
    let width = 0;
    for (let x = Math.min(...xs) - TILE; x <= Math.max(...xs) + TILE && width < MIN_WINDOW; x += STEP) {
      width = lands(found, n.b, surf, x, s, target) ? width + STEP : 0;
      best = Math.max(best, width);
    }
    if (best >= MIN_WINDOW) break;
  }
  return best;
}

// The play-through (objective, then door) with the fewest floor changes; null when there is none. With `comfy` it is
// first the one with the fewest jumps that are not forgiving: a jump from a still floor to another one, or onto a
// falling stone (it has not moved yet), that works only from a stretch under MIN_WINDOW px wide. Jumps off a stone, on
// and off movers and lifts, drops and springs are not measured.
// Returns {changes, tight: those jumps, as 'x,y->x,y (width)'}.
function route(found, comfy) {
  const { nodes, goalList } = found;
  const needed = goalList.map((_, i) => i).filter((i) => /^(button|lever|crystal)@/.test(goalList[i]));
  const door = goalList.findIndex((name) => name.startsWith('door@'));
  const full = (1 << needed.length) - 1;
  const windows = new Map();
  const stones = new Set(found.start.map.platforms.filter((p) => p.kind === 'fall').map((p) => `p${p.id}`));
  const at = (i) => `${(nodes[i].x / TILE - 0.5).toFixed(0)},${(nodes[i].y / TILE).toFixed(0)}`;
  // the name of the jump if edge `e` of node `n` is a tight one
  const tightJump = (n, e) => {
    const [surf, target] = [nodes[n].surf, nodes[e.to].surf];
    if (surf === target || !e.script || !e.script.jump || e.script.down) return null;
    if (surf.startsWith('p') || (target.startsWith('p') && !stones.has(target))) return null;
    const key = `${surf}>${target}`;
    if (!windows.has(key)) windows.set(key, takeOff(found, surf, target));
    return windows.get(key) < MIN_WINDOW ? `${at(n)}->${at(e.to)} (${Math.round(windows.get(key))}px)` : null;
  };
  const REFUSED = 10000; // one tight jump costs more than any number of floor changes
  const best = new Map([['0,0', 0]]);
  const queue = new Map([[0, [{ n: 0, mask: 0, tight: [] }]]]);
  while (queue.size) {
    const cost = Math.min(...queue.keys());
    const layer = queue.get(cost);
    if (!layer.length) {
      queue.delete(cost);
      continue;
    }
    const state = layer.pop();
    const { n, mask } = state;
    if (state.done) return { changes: cost % REFUSED, tight: state.tight };
    if (best.get(`${n},${mask}`) < cost) continue;
    for (const e of nodes[n].edges) {
      const change = nodes[e.to].surf !== nodes[n].surf ? 1 : 0;
      const jump = comfy ? tightJump(n, e) : null;
      let m = mask;
      needed.forEach((g, bit) => {
        if (e.hits.has(g)) m |= 1 << bit;
      });
      const done = m === full && e.hits.has(door);
      const next = cost + change + (jump ? REFUSED : 0);
      const key = `${e.to},${m}`;
      if (!done && best.get(key) <= next) continue;
      if (!done) best.set(key, next);
      if (!queue.has(next)) queue.set(next, []);
      queue.get(next).push({ n: e.to, mask: m, done, tight: jump ? [...state.tight, jump] : state.tight });
    }
  }
  return null;
}

// Everything check() says, plus the length of the shortest full play-through: `changes` with any jump, `comfy` with
// only forgiving ones (null if there is no such way; `tight` then lists the tight jumps that cannot be avoided).
function analyse(level) {
  const found = search(level);
  const any = route(found, false);
  const kind = route(found, true);
  return Object.assign(verdict(found), {
    changes: any && any.changes,
    comfy: kind && !kind.tight.length ? kind.changes : null,
    tight: kind ? kind.tight : [],
  });
}

function verdict(found, opts = {}) {
  const missing = found.goalList.filter((_, i) => !found.reached.has(i));
  if (opts.softlock !== false) {
    const spots = softlocks(found);
    missing.push(...spots.slice(0, 8));
    if (spots.length > 8) missing.push(`softlock: ${spots.length - 8} more places`);
  }
  return { ok: missing.length === 0, missing };
}

const check = (level, opts) => verdict(search(level), opts);

// analyse() for many levels at once, one worker thread per core; the results come back in the levels' order.
function analyseAll(levels) {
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
  const cores = os.availableParallelism();
  if (cores < 2) return Promise.resolve(levels.map(analyse)); // a worker would only add its start-up
  return Promise.all(Array.from({ length: cores }, work)).then(() => out);
}

// The map as text with a ruler: rows are numbered by the height a hero stands at in them, counted from the bottom.
function render(level) {
  const rows = level.map;
  const cols = rows[0].length;
  const ruler = (f) => `    ${Array.from({ length: cols }, (_, c) => f(c)).join('')}`;
  const head = [ruler((c) => Math.floor(c / 10)), ruler((c) => c % 10)];
  return [...head, ...rows.map((r, i) => `${String(rows.length - 1 - i).padStart(3)} ${r}`), ...head.slice().reverse()].join('\n');
}

const SCRIPTS = [...WALKS, ...JUMPS, ...DROPS]; // the everyday moves (tests/e2e/route.js plays a level with them)

module.exports = { check, analyse, analyseAll, search, render, run, SCRIPTS, MIN_WINDOW };

if (!isMainThread && workerData && workerData.reachLevel) parentPort.postMessage(analyse(workerData.reachLevel));
else if (require.main === module) {
  const { LEVELS15 } = require('../js/levels.js');
  const args = process.argv.slice(2);
  const show = args.includes('--show');
  const wanted = args.filter((a) => !a.startsWith('--')).map(Number);
  const unknown = args.filter((a) => a !== '--show' && !LEVELS15.some((l) => l.index === Number(a)));
  if (unknown.length) {
    console.error(`reach: no level ${unknown.join(', ')} (levels are 1-${LEVELS15.length}; the only option is --show)`);
    process.exit(2);
  }
  let failed = false;
  for (const level of LEVELS15.filter((l) => !wanted.length || wanted.includes(l.index))) {
    const t = Date.now();
    const out = analyse(level);
    failed = failed || !out.ok || out.comfy === null;
    const size = `${level.map[0].length}x${level.map.length}`;
    const verdictText = out.ok && out.comfy !== null ? 'ok' : 'FAIL';
    const length = `route ${out.comfy} floor changes (${out.changes} if tight jumps are allowed)`;
    console.log(`${level.index}. ${level.name} (${level.objective}, ${size}) ${verdictText}, ${length}, ${Date.now() - t} ms`);
    if (out.comfy === null) console.log(`   no forgiving way through; tight: ${out.tight.join('; ')}`);
    if (show) console.log(render(level));
    for (const m of out.missing) console.log(`   ${m}`);
  }
  process.exitCode = failed ? 1 : 0;
}
