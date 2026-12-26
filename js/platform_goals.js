'use strict';
// What a level asks of the hero: setting it up from a map, the objects and the three objectives, the door, hazards,
// checkpoints and respawn. Collision and movement are in platform.js. Never requires combat.js.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const platform = typeof require !== 'undefined' ? require('./platform.js') : SH.platform;
  const { TILE, TUNING, parse, cell, solid, support, settle, airborne, resetPlatform } = platform;

  const tileOf = (v) => Math.floor(v / TILE);
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  function emit(b, type, x, y) {
    b.events.push({ type, x, y });
  }

  function fail(msg) {
    throw new Error(`platform: ${msg}`);
  }

  // ---------- objects, hazards, respawn ----------

  function touches(h, o, halfW, height, T) {
    return Math.abs(h.x - o.x) < halfW + T.HERO_HALF_W && h.y < o.y + height && h.y + T.HERO_H > o.y;
  }

  function openDoor(b) {
    const door = b.map.objects.find((o) => o.kind === 'door');
    b.objective.done = true;
    door.open = true;
    emit(b, 'doorOpen', door.x, door.y);
  }

  function pull(b, lever) {
    lever.used = true;
    emit(b, 'lever', lever.x, lever.y);
    openDoor(b);
  }

  const unpulled = (b) => b.map.objects.find((o) => o.kind === 'lever' && !o.used);

  // A melee swing: pulls the lever in front of the hero.
  function swing(b, reach, T) {
    const h = b.hero;
    const o = unpulled(b);
    if (!o) return;
    const front = (o.x - h.x) * h.facing;
    if (front >= -24 && front <= reach + 24 && h.y < o.y + TILE && h.y + T.HERO_H > o.y) pull(b, o);
  }

  // A hero projectile: true when it struck the lever (and is used up).
  function shot(b, p, radius) {
    const o = unpulled(b);
    if (!o || Math.abs(p.x - o.x) > 24 + radius || p.y < o.y - radius || p.y > o.y + TILE + radius) return false;
    pull(b, o);
    return true;
  }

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

  // Back to the checkpoint. Projectiles are cleared, enemies go home (the dead stay dead) and platforms reset;
  // objects, the objective and coins are kept.
  function toCheckpoint(b, T) {
    const h = b.hero;
    Object.assign(h, {
      x: b.map.checkpoint.x,
      y: b.map.checkpoint.y,
      vx: 0,
      vy: 0,
      kbVx: 0,
      dashUntil: -1,
      chargeUntil: -1,
      jumpAt: -1,
      groundedAt: -1,
      dropY: null,
      invulnUntil: Math.max(h.invulnUntil, b.time + TUNING.RESPAWN_INVULN),
    });
    airborne(h);
    for (const p of b.map.platforms) resetPlatform(p);
    const sup = support(b.map, h, T);
    if (sup) settle(h, sup, b.time);
    b.projectiles = [];
    for (const e of b.enemies) {
      if (e.state === 'dead') continue;
      Object.assign(e, { x: e.homeX, y: e.homeY, vx: 0, state: 'idle', attack: null, cd: T.SPAWN_DELAY });
    }
  }

  function respawn(b, T) {
    b.hero.hp = b.hero.maxHp;
    toCheckpoint(b, T);
    emit(b, 'respawn', b.hero.x, b.hero.y);
  }

  function touchObject(b, o, T) {
    const h = b.hero;
    if (o.kind === 'coin' && !o.used && touches(h, o, 12, 48, T)) {
      o.used = true;
      b.coinsPicked += 1;
      emit(b, 'coin', o.x, o.y);
    } else if (o.kind === 'crystal' && !o.used && touches(h, o, 16, 56, T)) {
      o.used = true;
      b.objective.held += 1;
      emit(b, 'crystal', o.x, o.y);
    } else if (o.kind === 'checkpoint' && !o.active && touches(h, o, 16, TILE, T)) {
      for (const other of b.map.objects) if (other.kind === 'checkpoint') other.active = other === o;
      b.map.checkpoint = { x: o.x, y: o.y };
      emit(b, 'checkpoint', o.x, o.y);
    } else if (o.kind === 'button' && !o.used && h.onGround && Math.abs(h.x - o.x) <= TILE / 2 && Math.abs(h.y - o.y) <= 8) {
      o.used = true;
      emit(b, 'button', o.x, o.y);
      openDoor(b);
    }
  }

  function atDoor(b, T) {
    const h = b.hero;
    const door = b.map.objects.find((o) => o.kind === 'door');
    const obj = b.objective;
    if (!door.open && obj.type === 'crystals' && obj.held === 3 && touches(h, door, TILE / 2, 2 * TILE, T)) {
      emit(b, 'placed', door.x, door.y);
      openDoor(b);
    }
    if (door.open && Math.abs(h.x - door.x) <= 24 && h.y < door.y + 2 * TILE && h.y + T.HERO_H > door.y) b.status = 'through';
  }

  // End of a substep: death, hazards, then what the hero touches. A level is never lost.
  function tick(b, T) {
    const h = b.hero;
    if (h.hp <= 0) return respawn(b, T);
    if (onHazard(b.map, h, T)) {
      h.hp -= TUNING.HAZARD_COST * h.maxHp;
      emit(b, 'hazard', h.x, h.y);
      return h.hp <= 0 ? respawn(b, T) : toCheckpoint(b, T);
    }
    for (const o of b.map.objects) touchObject(b, o, T);
    atDoor(b, T);
  }

  // ---------- setup ----------

  // Stands a walking enemy on the ground under its map cell and finds how far it may walk: to the last tile with
  // ground under it and neither a wall nor a hazard in it. `body` = {hw, h}.
  function perch(map, e, body) {
    const stands = (tx, ty) => solid(map, tx, ty) || cell(map, tx, ty) === '=';
    const col = tileOf(e.x);
    let ty = tileOf(e.y);
    while (ty > 0 && !stands(col, ty - 1)) ty--;
    if (!stands(col, ty - 1)) {
      e.minX = e.maxX = e.x;
      return;
    }
    e.y = ty * TILE;
    const free = (tx) => {
      if (tx < 0 || tx >= map.cols || !stands(tx, ty - 1) || '^w'.includes(cell(map, tx, ty))) return false;
      for (let y = ty; y <= tileOf(e.y + body.h - 1); y++) if (solid(map, tx, y)) return false;
      return true;
    };
    let left = col;
    let right = col;
    while (free(left - 1)) left--;
    while (free(right + 1)) right++;
    e.minX = left * TILE + body.hw;
    e.maxX = (right + 1) * TILE - body.hw;
  }

  // Turns a new battle into a level: the map, the objective, the hero at the start and the enemies on their places.
  // api = combat's helpers (spawnEnemy, body, enemyDef, TUNING).
  function setup(b, rows, roster, api) {
    const T = api.TUNING;
    const { enemies, objective, ...map } = parse(rows);
    b.map = Object.assign(map, { checkpoint: { x: map.start.x, y: map.start.y } });
    b.objective = { type: objective, done: false, held: 0 };
    b.coinsPicked = 0;
    const h = Object.assign(b.hero, { x: map.start.x, y: map.start.y, jumpAt: -1, groundedAt: -1, dropY: null });
    airborne(h);
    const sup = support(map, h, T);
    if (sup) settle(h, sup, 0);
    for (const spawn of enemies) {
      const type = spawn.kind === 'bat' ? 'bat' : roster[spawn.kind];
      if (!type) fail(`the roster has no '${spawn.kind}' enemy`);
      const e = api.spawnEnemy(b, type, spawn.x, undefined, 1); // stage 1: scaled by the world only
      e.y = spawn.y;
      if (!api.enemyDef(type).flying) {
        perch(b.map, e, api.body(type));
        e.x = clamp(e.x, e.minX, e.maxX);
      }
      Object.assign(e, { homeX: e.x, homeY: e.y, dir: e.facing });
    }
  }

  SH.platformGoals = { setup, swing, shot, tick };
  if (typeof module !== 'undefined') module.exports = SH.platformGoals;
})(typeof globalThis !== 'undefined' ? globalThis : this);
