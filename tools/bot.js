'use strict';
// Bot controller for the headless balance simulator (Node only).
// Approximates a casual player: it decides from what it sees now, but its keys take effect
// REACTION_DELAY later, and for MISPLAY_CHANCE of its "beats" it presses something random instead.
// Deterministic: all randomness comes from the rng passed in (never Math.random).
const combat = require('../js/combat.js');
const data = require('../js/data.js');

const { TUNING } = combat;
const REACTION_DELAY = 0.25;
const MISPLAY_CHANCE = 0.15;
// Player profiles: the casual bot is the balance reference; the kid bot reacts slower and misplays more
// (used by the grind check). Every use of the delay and the misplay chance reads the profile.
const PROFILES = Object.freeze({
  casual: Object.freeze({ reaction: REACTION_DELAY, misplay: MISPLAY_CHANCE }),
  kid: Object.freeze({ reaction: 0.35, misplay: 0.25 }),
});
const BEAT = 0.25; // a misplay lasts one beat
const KITE_DIST = 140; // ranged heroes keep at least this far from the nearest enemy while the dash recharges
// When the bot presses special: the distance to its target at which each hero's special lands (specials.js).
const SPECIAL_RANGE = {
  arrowRain: (d) => d >= 150 && d <= 440,
  fireball: (d) => d <= 500,
  shieldCharge: (d) => d <= 200,
  shadowStep: (d) => d >= 100 && d <= 420, // blink behind the target (it strikes the nearest enemy in 450)
  whirlwind: (d) => d <= 140,
  groundQuake: (d) => d <= 280,
};

const IDLE = Object.freeze({ left: false, right: false, jump: false, attack: false, dash: false, special: false });

const ENEMY_BY_ID = Object.fromEntries(data.ENEMIES.map((e) => [e.id, e]));

// Per-battle memory (the queue of delayed decisions and the misplay beat), keyed by the battle object.
const memory = new WeakMap();

function alive(e) {
  return e.state !== 'dead';
}

// ---------- a boss's marked boxes (b.hazards) ----------

const LOOK_AHEAD = 1.5; // the player walks out of a mark that turns dangerous within this many seconds
const MARGIN = TUNING.HERO_HALF_W + 10; // how far outside a mark he wants to stand
const SPEED = 185; // the slowest hero: when walking will not do, he dashes

const harmful = (z) => z.damage > 0;

// When a jump started now is above height `top`: [from, to] in seconds (it rises to ~154 px).
function airWindow(top) {
  const root = Math.sqrt(Math.max(0, TUNING.JUMP_VELOCITY ** 2 - 2 * TUNING.GRAVITY * top));
  return [(TUNING.JUMP_VELOCITY - root) / TUNING.GRAVITY, (TUNING.JUMP_VELOCITY + root) / TUNING.GRAVITY];
}

// The height he stands at (in the air: the floor he will come down to).
const footing = (h) => (h.onGround ? h.y : 0);

// Seconds until box `z` reaches the hero (0 = it is on him), or Infinity when it never will.
function arrival(b, z) {
  const h = b.hero;
  const wait = Math.max(0, z.warn - b.time);
  if (z.y >= footing(h) + TUNING.HERO_H || z.y + z.h <= footing(h)) return Infinity; // passes over or under him
  const gapL = z.x - (h.x + TUNING.HERO_HALF_W);
  const gapR = h.x - TUNING.HERO_HALF_W - (z.x + z.w);
  if (gapL < 0 && gapR < 0) return wait;
  if (!z.vx) return Infinity;
  const gap = z.vx > 0 ? gapR : gapL;
  if (gap < 0) return Infinity; // already past
  const eta = wait + gap / Math.abs(z.vx);
  return eta < z.until - b.time ? eta : Infinity;
}

// Should the jump be pressed now? It takes effect `delay` later, and should carry him over the whole of the box.
function jumpNow(b, z, delay) {
  const eta = arrival(b, z) - delay;
  const [from, to] = airWindow(z.y + z.h - footing(b.hero));
  const pass = z.vx ? (z.w + 2 * TUNING.HERO_HALF_W) / Math.abs(z.vx) : Math.min(z.until - z.warn, to - from);
  const lead = Math.max(from + 0.02, (from + to - pass) / 2);
  return eta <= lead && eta > lead - 0.09;
}

// The stretches of floor to get out of: marks that are (or soon will be) dangerous and cannot just be jumped.
function marked(b, seen) {
  return b.hazards.filter((z) => harmful(z) && z.dodge === 'move' && z.warn - b.time <= LOOK_AHEAD && seen(z));
}

const inside = (zones, x) => zones.some((z) => x > z.x - MARGIN && x < z.x + z.w + MARGIN);

// The nearest place outside every mark; between two equally near ones, the one toward the middle.
function safeSpot(zones, x) {
  const mid = TUNING.ARENA_W / 2;
  const edges = zones.flatMap((z) => [z.x - MARGIN - 4, z.x + z.w + MARGIN + 4]);
  const free = edges.filter((c) => c >= TUNING.HERO_HALF_W && c <= TUNING.ARENA_W - TUNING.HERO_HALF_W && !inside(zones, c));
  const cost = (c) => Math.abs(c - x) + (Math.abs(c - mid) < Math.abs(x - mid) ? 0 : 1);
  return free.sort((p, q) => cost(p) - cost(q))[0];
}

// Where the hero will stand `delay` from now: a player knows which keys he has already pressed.
function whereNext(b, m, delay) {
  const walk = (keys) => (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  let x = b.hero.x;
  let t = b.time;
  let keys = m.current;
  for (const q of m.queue) {
    x += walk(keys) * b.stats.speed * Math.max(0, q.due - t);
    t = Math.max(t, q.due);
    keys = q.input;
  }
  x += walk(keys) * b.stats.speed * Math.max(0, b.time + delay - t);
  return Math.max(TUNING.HERO_HALF_W, Math.min(TUNING.ARENA_W - TUNING.HERO_HALF_W, x));
}

// What the player would press right now, given the battle as it is. Each enemy attack is judged
// once, when its windup is first seen: for MISPLAY_CHANCE of them the player fails to react.
function decide(b, m, rng, profile) {
  const delay = profile.reaction;
  const h = b.hero;
  const s = b.stats;
  const input = Object.assign({}, IDLE);
  let target = null;
  let best = Infinity;
  for (const e of b.enemies) {
    if (!alive(e) || e.hidden) continue; // nothing to aim at while the boss is out of sight
    const d = Math.abs(e.x - h.x);
    if (d < best) {
      best = d;
      target = e;
    }
  }
  for (const e of b.enemies) {
    const prev = m.state.get(e.id);
    if (e.state === 'windup' && prev !== 'windup') {
      if (rng() < profile.misplay) m.missed.add(e.id);
      else m.missed.delete(e.id);
    }
    m.state.set(e.id, e.state);
  }
  // each marked box is noticed, or missed, once
  const seen = (z) => {
    const key = `h${z.id}`;
    if (!m.state.has(key)) m.state.set(key, rng() < profile.misplay ? 'missed' : 'seen');
    return m.state.get(key) === 'seen';
  };

  // Dodge an ordinary enemy's blow that is about to land (accounting for the reaction delay): dash away from it. Its
  // spores and embers are not dashed: the rule below jumps the projectile instead. A boss's blows are the marked boxes.
  for (const e of b.enemies) {
    if (!alive(e) || e.state !== 'windup' || e.phase !== undefined || e.decoy || ENEMY_BY_ID[e.type].ranged) continue;
    if (m.missed.has(e.id)) continue;
    const late = e.timer - delay;
    const reach = TUNING.ENEMY_REACH[e.type] + TUNING.HERO_HALF_W + 30;
    if (late > 0 && late <= 0.17 && Math.abs(e.x - h.x) <= reach && h.dashCd <= delay) {
      input.dash = true;
      const away = h.x >= e.x ? 1 : -1;
      const room = away > 0 ? TUNING.ARENA_W - h.x : h.x;
      const dir = room > 120 ? away : -away;
      input.right = dir > 0;
      input.left = dir < 0;
      return input;
    }
  }
  // Spores and embers: jump over one that will reach the hero shortly after the reaction delay.
  for (const p of b.projectiles) {
    if (p.owner !== 'enemy' || Math.sign(h.x - p.x) !== Math.sign(p.vx)) continue;
    if (!m.state.has(-p.id)) m.state.set(-p.id, rng() < profile.misplay ? 'missed' : 'seen');
    if (m.state.get(-p.id) === 'missed') continue;
    const eta = (Math.abs(h.x - p.x) - TUNING.HERO_HALF_W) / Math.abs(p.vx);
    if (eta > delay && eta <= delay + 0.15 && h.onGround) input.jump = true;
  }
  // Marked boxes to be jumped (waves, lanes, rolling things); one at head height means keeping both feet down.
  let keepDown = false;
  let brace = false; // something is rolling at him: he waits for it, walking into it would bring it in early
  for (const z of b.hazards) {
    if (!harmful(z) || !seen(z)) continue;
    if (z.dodge === 'stay' && z.warn - b.time < 1) keepDown = true;
    else if (z.dodge === 'jump') {
      const near = !z.vx && z.warn - b.time < delay + 0.5 && Math.abs(z.x + z.w / 2 - h.x) < 130;
      if (near || (z.vx && arrival(b, z) < delay + 0.9)) brace = true;
      if (jumpNow(b, z, delay)) input.jump = true; // if he is still in the air, the press waits for him
    }
  }

  const zones = marked(b, seen);
  const px = whereNext(b, m, delay); // where he will be when what he presses now takes effect
  if (inside(zones, px)) {
    // out of the marked floor first; everything else waits
    const to = safeSpot(zones, px);
    if (to !== undefined) {
      input.left = to < px;
      input.right = to > px;
      const soon = Math.min(...zones.filter((z) => inside([z], px)).map((z) => z.warn - b.time));
      input.dash = h.dashCd <= delay && Math.abs(to - px) > 100 && soon - delay < Math.abs(to - px) / SPEED;
    }
    if (keepDown) input.jump = false;
    return input;
  }
  if (!target) return input;

  const dx = target.x - h.x;
  const dir = dx >= 0 ? 1 : -1;
  const dist = Math.abs(dx);
  const hw = TUNING.ENEMY_BODY[target.type].hw;
  let move = 0;
  let inRange;
  if (s.ranged) {
    inRange = dist <= s.reach - 20;
    if (dist > s.reach - 60) move = dir;
    else if (dist < KITE_DIST && h.dashCd > delay) {
      // kite: while the dash is not ready, back off from a close enemy (unless cornered)
      const room = -dir > 0 ? TUNING.ARENA_W - h.x : h.x;
      if (room > 150) move = -dir;
    }
  } else {
    inRange = dist <= s.reach + hw - 8;
    if (dist > s.reach + hw - 20) move = dir;
  }
  if (brace) move = 0;
  if (move !== 0 && inside(zones, px + move * 25)) move = 0; // never walk into a mark
  if (move === 0 && h.facing !== dir) move = dir; // turn to face the target
  input.right = move > 0;
  input.left = move < 0;
  const facing = move !== 0 ? move : h.facing;
  if (inRange && facing === dir) input.attack = true;
  // one who is up in the air (a perch, a leap) is met with a jumping swing
  if (inRange && !s.ranged && target.y > 50 && target.y < 190 && h.onGround && zones.length === 0) input.jump = true;
  if (keepDown) input.jump = false;

  if (h.specialCd <= delay && facing === dir) {
    input.special = SPECIAL_RANGE[s.special](dist);
  }
  return input;
}

function misplay(rng) {
  const r = rng();
  return {
    left: r < 0.33,
    right: r >= 0.33 && r < 0.66,
    jump: rng() < 0.2,
    attack: rng() < 0.5,
    dash: false,
    special: false,
  };
}

function botInput(b, rng, profile = PROFILES.casual) {
  let m = memory.get(b);
  if (!m) {
    // state: last seen state per enemy id (and, under -id, per spore); missed: attacks it will not dodge
    m = { queue: [], current: IDLE, beatEnd: -1, wild: null, state: new Map(), missed: new Set() };
    memory.set(b, m);
  }
  m.queue.push({ due: b.time + profile.reaction - 1e-9, input: decide(b, m, rng, profile) });
  while (m.queue.length && m.queue[0].due <= b.time) m.current = m.queue.shift().input;
  if (b.time >= m.beatEnd) {
    m.beatEnd = b.time + BEAT;
    m.wild = rng() < profile.misplay ? misplay(rng) : null;
  }
  return m.wild || m.current;
}

module.exports = { botInput, PROFILES, REACTION_DELAY, MISPLAY_CHANCE };
