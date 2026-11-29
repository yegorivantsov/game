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
const IDLE = Object.freeze({ left: false, right: false, jump: false, attack: false, dash: false, special: false });

const ENEMY_BY_ID = Object.fromEntries(data.ENEMIES.map((e) => [e.id, e]));

// Per-battle memory (the queue of delayed decisions and the misplay beat), keyed by the battle object.
const memory = new WeakMap();

function alive(e) {
  return e.state !== 'dead';
}

// Attacks that are jumped like a spore, not outrun; the meteor and the pounce hit a spot fixed at windup start (e.targetX).
const JUMPED = new Set(['shockwave', 'volley']);
const SPOT_ATTACK = { meteor: TUNING.METEOR_RADIUS, pounce: TUNING.POUNCE_RADIUS };

// Where an enemy attack that is being wound up will land (its own spot for most, the fixed target for a meteor or pounce).
function threatSpot(e) {
  return SPOT_ATTACK[e.attack] === undefined ? e.x : e.targetX;
}

// The hit area of an enemy attack that is being wound up, as a distance from its spot.
function threatReach(e) {
  if (SPOT_ATTACK[e.attack] !== undefined) return SPOT_ATTACK[e.attack] + 30;
  if (e.attack === 'slam') return TUNING.SLAM_RADIUS + 40;
  if (e.attack === 'charge') return TUNING.ARENA_W;
  return TUNING.ENEMY_REACH[e.type] + TUNING.HERO_HALF_W + 30;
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
    if (!alive(e)) continue;
    const d = Math.abs(e.x - h.x);
    if (d < best) {
      best = d;
      target = e;
    }
  }
  if (!target) return input;
  for (const e of b.enemies) {
    const prev = m.state.get(e.id);
    if (e.state === 'windup' && prev !== 'windup') {
      if (rng() < profile.misplay) m.missed.add(e.id);
      else m.missed.delete(e.id);
    }
    m.state.set(e.id, e.state);
  }

  // Dodge: an enemy blow is about to land (accounting for the reaction delay) -> dash away from it. Projectile attacks
  // (a spore, an ember, the golem's shockwave, the sorcerer's volley) are not dashed: the rule below jumps the projectile
  // instead. A meteor or pounce is dashed out of the spot it will hit, wherever its caster stands.
  for (const e of b.enemies) {
    if (!alive(e) || e.state !== 'windup' || JUMPED.has(e.attack) || (e.phase === undefined && ENEMY_BY_ID[e.type].ranged)) continue;
    if (m.missed.has(e.id)) continue;
    const late = e.timer - delay;
    const spot = threatSpot(e);
    if (late > 0 && late <= 0.17 && Math.abs(spot - h.x) <= threatReach(e) && h.dashCd <= delay) {
      input.dash = true;
      const away = h.x >= spot ? 1 : -1;
      const room = away > 0 ? TUNING.ARENA_W - h.x : h.x;
      const dir = room > 120 ? away : -away;
      input.right = dir > 0;
      input.left = dir < 0;
      return input;
    }
  }
  // Spores and shockwaves: jump over one that will reach the hero shortly after the reaction delay.
  for (const p of b.projectiles) {
    if (p.owner !== 'enemy' || Math.sign(h.x - p.x) !== Math.sign(p.vx)) continue;
    if (!m.state.has(-p.id)) m.state.set(-p.id, rng() < profile.misplay ? 'missed' : 'seen');
    if (m.state.get(-p.id) === 'missed') continue;
    const eta = (Math.abs(h.x - p.x) - TUNING.HERO_HALF_W) / Math.abs(p.vx);
    if (eta > delay && eta <= delay + 0.15 && h.onGround) input.jump = true;
  }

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
  if (move === 0 && h.facing !== dir) move = dir; // turn to face the target
  input.right = move > 0;
  input.left = move < 0;
  const facing = move !== 0 ? move : h.facing;
  if (inRange && facing === dir) input.attack = true;

  if (h.specialCd <= delay && facing === dir) {
    if (s.special === 'arrowRain') input.special = dist >= 150 && dist <= 440;
    else if (s.special === 'fireball') input.special = dist <= 500;
    else input.special = dist <= 200;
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
