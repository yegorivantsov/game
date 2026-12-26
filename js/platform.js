'use strict';
// Platform levels, movement: hero collision, one-way / moving / falling platforms and lifts, ice and springs. Maps are
// read by platform_parse.js, objects and objectives live in platform_goals.js. Pure logic that never requires combat.js;
// combat passes its TUNING (`T`) where hero sizes and gravity are needed. All state is plain cloneable data.
// Coordinates as in combat: x to the right, y = height above the bottom of the map.
//
// The collision works on a `space`: {width, grid?, floor?, platforms?}. A level's b.map is one; a flat arena with a
// few one-way platforms is {width, floor: 0, platforms: [{id, kind: 'static', x, y, w}]} (y = top surface).
// A `hero` there needs {x, y, vx, vy, onGround}; moveBody adds the rest.
(function (root) {
  const SH = (root.SH = root.SH || {});

  const { TILE, parse } = typeof require !== 'undefined' ? require('./platform_parse.js') : SH.platformParse;

  const TUNING = {
    COYOTE_TIME: 0.1,
    JUMP_BUFFER: 0.1,
    MAX_FALL: 1200,
    ICE_ACCEL: 400, // px/s^2: how fast the hero speeds up and slows down on ice
    SPRING_VELOCITY: 1270, // rises 336 px, a bit over 5 tiles
    SPIKE_H: 32, // hazard height inside its cell
    LIQUID_H: 44,
    HAZARD_HALF_W: 10, // narrower than the hero: brushing an edge is forgiven
    HAZARD_COST: 0.15, // of max hp
    RESPAWN_INVULN: 1,
    FALL_SHAKE: 0.6,
    FALL_RETURN: 3, // seconds after it starts to fall
    MOVER_SPEED: 90,
    LIFT_SPEED: 120,
    LEVEL_BAND: 1.5 * TILE, // "the same floor": ranged enemies and area specials reach this far up or down
    AGGRO_X: 6 * TILE, // a walking enemy on the hero's floor chases from this far, else it patrols
    PATROL_SPEED: 0.3, // of the enemy's speed
    BAT_SIGHT: 6 * TILE,
    BAT_SPEED: 0.45,
  };

  const SOLID = '#iS';
  const EPS = 0.01;

  const tileOf = (v) => Math.floor(v / TILE);
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const approach = (v, target, step) => (Math.abs(target - v) <= step ? target : v + Math.sign(target - v) * step);

  function emit(b, type, x, y) {
    b.events.push({ type, x, y });
  }

  // ---------- collision ----------

  function cell(space, tx, ty) {
    const row = space.grid && space.grid[ty];
    return (row && row[tx]) || '.';
  }

  function solid(space, tx, ty) {
    return SOLID.includes(cell(space, tx, ty));
  }

  function solidAt(space, x, y) {
    return solid(space, tileOf(x), tileOf(y));
  }

  const firstCol = (x, T) => tileOf(x - T.HERO_HALF_W + EPS);
  const lastCol = (x, T) => tileOf(x + T.HERO_HALF_W - EPS);

  // Would the hero's box at (x, y) overlap a solid tile?
  function blocked(space, x, y, T) {
    for (let ty = tileOf(y + EPS); ty <= tileOf(y + T.HERO_H - EPS); ty++) {
      for (let tx = firstCol(x, T); tx <= lastCol(x, T); tx++) if (solid(space, tx, ty)) return true;
    }
    return false;
  }

  const over = (x, p, T) => x + T.HERO_HALF_W > p.x && x - T.HERO_HALF_W < p.x + p.w;
  const gone = (p) => p.state === 'fall';
  // one-way surfaces at or above the one the hero dropped from no longer hold him, until he lands
  const dropped = (h, y) => h.dropY !== undefined && h.dropY !== null && y > h.dropY - 0.5;

  // What holds a hero whose feet are exactly at h.y, or null.
  function support(space, h, T) {
    let fixed = false; // held by something that never moves
    let hard = false; // ... that cannot be dropped through
    let spring = false;
    let ice = false;
    const held = [];
    if (space.floor !== undefined && h.y <= space.floor + 0.5) fixed = hard = true;
    const ty = Math.round(h.y / TILE) - 1;
    if (Math.abs((ty + 1) * TILE - h.y) < 0.5) {
      for (let tx = firstCol(h.x, T); tx <= lastCol(h.x, T); tx++) {
        const c = cell(space, tx, ty);
        if (SOLID.includes(c)) {
          fixed = hard = true;
          spring = spring || c === 'S';
          ice = ice || c === 'i';
        } else if (c === '=' && !dropped(h, h.y)) fixed = true;
      }
    }
    for (const p of space.platforms || []) {
      if (!gone(p) && over(h.x, p, T) && Math.abs(p.y - h.y) < 0.5 && !dropped(h, p.y)) held.push(p);
    }
    if (!fixed && !held.length) return null;
    const lift = held.find((p) => p.kind === 'lift');
    const ride = fixed ? null : lift || held.find((p) => p.kind === 'mover');
    return { spring, ice, oneWay: !hard && !lift, ride: ride ? ride.id : null, held };
  }

  // The highest surface crossed by feet falling from y0 to y1, or null. `moving` = false looks at tiles only.
  function landing(space, h, y0, y1, T, moving = true) {
    let best = null;
    if (space.floor !== undefined && y1 <= space.floor) best = space.floor;
    for (let ty = tileOf(y0 + EPS) - 1; ty >= 0 && (ty + 1) * TILE >= y1 - EPS; ty--) {
      const y = (ty + 1) * TILE;
      let hit = false;
      for (let tx = firstCol(h.x, T); tx <= lastCol(h.x, T); tx++) {
        const c = cell(space, tx, ty);
        if (SOLID.includes(c) || (c === '=' && !dropped(h, y))) hit = true;
      }
      if (hit) {
        best = best === null ? y : Math.max(best, y);
        break;
      }
    }
    if (!moving) return best;
    for (const p of space.platforms || []) {
      if (gone(p) || !over(h.x, p, T) || dropped(h, p.y)) continue;
      if (y0 >= p.y - (p.dy || 0) - EPS && y1 <= p.y + EPS && (best === null || p.y > best)) best = p.y;
    }
    return best;
  }

  // Horizontal move, stopped by solid tiles and the edges of the space. Returns true when stopped short.
  function moveX(h, space, dx, T) {
    if (!dx) return false;
    const hw = T.HERO_HALF_W;
    let x = h.x + dx;
    let hit = false;
    const tx = dx > 0 ? lastCol(x, T) : firstCol(x, T);
    for (let ty = tileOf(h.y + EPS); ty <= tileOf(h.y + T.HERO_H - EPS) && !hit; ty++) {
      if (solid(space, tx, ty)) {
        hit = true;
        x = dx > 0 ? Math.max(h.x, tx * TILE - hw) : Math.min(h.x, (tx + 1) * TILE + hw);
      }
    }
    h.x = clamp(x, hw, space.width - hw);
    return hit || h.x !== x;
  }

  // ---------- hazards ----------

  function onHazard(space, h, T) {
    if (h.y < -TILE) return true; // out of the bottom of the map
    for (let tx = tileOf(h.x - TUNING.HAZARD_HALF_W); tx <= tileOf(h.x + TUNING.HAZARD_HALF_W); tx++) {
      for (let ty = tileOf(h.y); ty <= tileOf(h.y + T.HERO_H); ty++) {
        const c = cell(space, tx, ty);
        const top = c === '^' ? TUNING.SPIKE_H : c === 'w' ? TUNING.LIQUID_H : 0;
        if (top && h.y < ty * TILE + top && h.y + T.HERO_H > ty * TILE) return true;
      }
    }
    return false;
  }

  // ---------- hero movement ----------

  // A fresh jump press: Down+Jump on a one-way support drops through it, else the press is kept for JUMP_BUFFER.
  function press(h, input, t) {
    if (!input.jump) return;
    if (input.down && h.onGround && h.oneWay) {
      h.dropY = h.y;
      h.onGround = false;
      h.ride = null;
      h.groundedAt = -1;
      h.jumpAt = -1;
    } else h.jumpAt = t;
  }

  function settle(h, sup, t) {
    h.onGround = true;
    h.groundedAt = t;
    h.ride = sup.ride;
    h.oneWay = sup.oneWay;
    h.surface = sup.spring ? 'spring' : sup.ice ? 'ice' : null;
    for (const p of sup.held) {
      if (p.kind === 'fall' && p.state === 'idle') {
        p.state = 'shake';
        p.timer = TUNING.FALL_SHAKE;
      }
    }
  }

  function airborne(h) {
    h.onGround = false;
    h.ride = null;
    h.surface = null;
    h.oneWay = false;
  }

  function launch(h) {
    airborne(h);
    h.vy = TUNING.SPRING_VELOCITY;
    h.groundedAt = -1;
    h.jumpAt = -1;
    return 'spring';
  }

  // One substep of a body in `space`: a buffered jump, the horizontal move dx, then gravity, ceiling and landing.
  // Returns 'land', 'spring' or null.
  function moveBody(h, space, dx, dt, t, T) {
    const busy = t < h.dashUntil || t < h.chargeUntil;
    // `!(a <= b)` also refuses a body that never pressed or never stood
    if (!busy && t - h.jumpAt <= TUNING.JUMP_BUFFER && (h.onGround || t - h.groundedAt <= TUNING.COYOTE_TIME)) {
      airborne(h);
      h.vy = T.JUMP_VELOCITY;
      h.jumpAt = -1;
      h.groundedAt = -1;
    }
    if (moveX(h, space, dx, T)) h.vx = 0;
    if (h.onGround) {
      const sup = support(space, h, T);
      if (sup) {
        settle(h, sup, t);
        return sup.spring ? launch(h) : null;
      }
      airborne(h);
    }
    h.vy = Math.max(h.vy - T.GRAVITY * dt, -TUNING.MAX_FALL);
    let y = h.y + h.vy * dt;
    if (h.vy > 0) {
      const ty = tileOf(y + T.HERO_H - EPS);
      if (h.y + T.HERO_H <= ty * TILE + EPS) {
        for (let tx = firstCol(h.x, T); tx <= lastCol(h.x, T); tx++) {
          if (solid(space, tx, ty)) {
            y = ty * TILE - T.HERO_H;
            h.vy = 0;
          }
        }
      }
      h.y = y;
      return null;
    }
    const ground = landing(space, h, h.y, y, T);
    if (ground === null) {
      h.y = y;
      return null;
    }
    h.y = ground;
    h.vy = 0;
    h.dropY = null;
    const sup = support(space, h, T);
    settle(h, sup, t);
    return sup.spring ? launch(h) : 'land';
  }

  // ---------- platforms ----------

  function insideCell(h, p, T) {
    return over(h.x, p, T) && h.y < p.homeY && h.y + T.HERO_H > p.homeY - TILE;
  }

  function resetPlatform(p) {
    if (p.kind === 'fall') Object.assign(p, { state: 'idle', timer: 0, vy: 0, y: p.homeY });
    else if (p.kind === 'lift') Object.assign(p, { y: p.homeY, to: p.endY, ridden: false, stuck: false });
    p.dx = p.dy = 0;
  }

  const otherEnd = (p, y) => (y === p.homeY ? p.endY : p.homeY);

  // Where a lift car goes this substep. A hero who boards it is carried to the other end (`to`; boarding mid-way it
  // keeps the way it was to take him). Empty, it goes to the end nearer in height to where he stands. While he is in
  // the air it holds still, so a jump on a riding car changes nothing; a hop on an arrived or stuck car sends it back,
  // so it can never trap him.
  function liftTarget(h, p, T) {
    if (h.onGround && h.ride === p.id) {
      if (!p.ridden) {
        if (p.stuck) p.to = otherEnd(p, p.to);
        else if (p.y === p.homeY || p.y === p.endY) p.to = otherEnd(p, p.y);
        p.stuck = false;
      }
      p.ridden = true;
      return p.to;
    }
    p.ridden = false;
    if (!h.onGround) return p.y;
    p.stuck = false;
    p.to = Math.abs(h.y - p.homeY) <= Math.abs(h.y - p.endY) ? p.endY : p.homeY;
    return otherEnd(p, p.to);
  }

  function advance(b, dt, T) {
    const h = b.hero;
    const space = b.map;
    for (const p of space.platforms) {
      p.dx = p.dy = 0;
      if (p.kind === 'mover') {
        const x = clamp(p.x + p.dir * TUNING.MOVER_SPEED * dt, p.minX, p.maxX);
        if (x <= p.minX) p.dir = 1;
        else if (x >= p.maxX) p.dir = -1;
        p.dx = x - p.x;
        p.x = x;
      } else if (p.kind === 'lift') {
        const y = approach(p.y, liftTarget(h, p, T), TUNING.LIFT_SPEED * dt);
        if (p.ridden && y > p.y && blocked(space, h.x, y, T)) {
          p.stuck = true; // never crush the rider into a ceiling
          continue;
        }
        p.dy = y - p.y;
        p.y = y;
      } else if (p.state === 'shake') {
        p.timer -= dt;
        if (p.timer <= 0) {
          p.state = 'fall';
          p.timer = TUNING.FALL_RETURN;
          emit(b, 'crumble', p.x + p.w / 2, p.y);
        }
      } else if (p.state === 'fall') {
        p.vy = Math.min(p.vy + T.GRAVITY * dt, TUNING.MAX_FALL);
        p.y -= p.vy * dt;
        p.timer -= dt;
        if (p.timer <= 0 && !insideCell(h, p, T)) resetPlatform(p); // waits while the hero is in the way
      }
    }
  }

  // One substep of the level hero: platforms move and carry him, then he moves by dx and falls.
  function moveHero(b, dx, dt, T) {
    const h = b.hero;
    advance(b, dt, T);
    const ride = h.onGround && b.map.platforms.find((p) => p.id === h.ride);
    if (ride && ride.kind === 'mover') moveX(h, b.map, ride.dx, T);
    else if (ride && ride.kind === 'lift') {
      // a ledge in the shaft catches the rider rather than letting the car pull him into it
      const ledge = ride.dy < 0 ? landing(b.map, h, h.y, ride.y, T, false) : null;
      h.y = ledge === null ? ride.y : ledge;
    }
    const event = moveBody(h, b.map, dx, dt, b.time, T);
    if (event) emit(b, event, h.x, h.y);
  }

  // The hero's speed on ice: it creeps toward the speed the keys ask for.
  function iceSpeed(vx, target, max, dt) {
    return approach(clamp(vx, -max, max), target, TUNING.ICE_ACCEL * dt);
  }

  // ---------- specials that move the hero ----------

  // Would a hero put at (x, y) stay clear of spikes, liquid and the bottom of the map, there and as he falls?
  function safeSpot(space, x, y, T) {
    let at = y;
    for (;;) {
      if (onHazard(space, { x, y: at }, T)) return false;
      if (support(space, { x, y: at }, T)) return true;
      const ground = landing(space, { x }, at, at - 16, T);
      at = ground === null ? at - 16 : ground;
    }
  }

  // Does the hero's box get from (x0, y0) to (x1, y1) in a straight line without meeting a wall?
  function clearLine(space, x0, y0, x1, y1, T) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / 8));
    for (let i = 1; i <= n; i++) if (blocked(space, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, T)) return false;
    return true;
  }

  // A wall-free way to (x, y): up or down first then across, or across first.
  function reachable(space, h, x, y, T) {
    const via = (cx, cy) => clearLine(space, h.x, h.y, cx, cy, T) && clearLine(space, cx, cy, x, y, T);
    return via(h.x, y) || via(x, h.y);
  }

  // slide: a dash forward that stops at a wall, and before carrying him from safety over a hazard.
  function slide(b, dist, T) {
    const h = b.hero;
    for (let left = Math.abs(dist); left > 0; left -= 8) {
      const from = h.x;
      const safe = safeSpot(b.map, from, h.y, T);
      const hit = moveX(h, b.map, Math.sign(dist) * Math.min(8, left), T);
      if (safe && !safeSpot(b.map, h.x, h.y, T)) {
        h.x = from;
        break;
      }
      if (hit) break;
    }
  }

  // Puts the hero beside enemy `e`, at the first x of `xs` that he can reach without passing a wall, that is no hazard
  // and (for a walker) not over a drop. False, and nothing moves, when there is none.
  function stepBeside(b, e, xs, flying, T) {
    const h = b.hero;
    const y = flying ? h.y : e.y;
    for (const want of xs) {
      const x = clamp(want, T.HERO_HALF_W, b.map.width - T.HERO_HALF_W);
      const sup = support(b.map, { x, y }, T);
      if ((!flying && !sup) || !safeSpot(b.map, x, y, T) || !reachable(b.map, h, x, y, T)) continue;
      Object.assign(h, { x, y, vy: 0, onGround: !!sup, ride: null, dropY: null });
      return true;
    }
    return false;
  }

  // ---------- levels of height ----------

  const sameLevel = (b, e) => !b.map || Math.abs(e.y - b.hero.y) <= TUNING.LEVEL_BAND;

  // Does the hero's box overlap an enemy of this height, vertically?
  const overlaps = (h, e, height, T) => h.y < e.y + height && h.y + T.HERO_H > e.y;

  // Is there a platform of `space` (a boss arena, or null) under a body at (x, y)? `margin`: how far past its edge counts.
  const standsOn = (space, x, y, margin) =>
    !!space && space.platforms.some((p) => Math.abs(p.y - y) < 1 && x >= p.x - margin && x <= p.x + p.w + margin);

  SH.platform = {
    TILE,
    TUNING,
    parse,
    cell,
    solid,
    solidAt,
    blocked,
    support,
    settle,
    airborne,
    resetPlatform,
    onHazard,
    press,
    moveBody,
    moveHero,
    iceSpeed,
    slide,
    stepBeside,
    sameLevel,
    overlaps,
    standsOn,
  };
  if (typeof module !== 'undefined') module.exports = SH.platform;
})(typeof globalThis !== 'undefined' ? globalThis : this);
