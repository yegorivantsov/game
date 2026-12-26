'use strict';
// Enemy AI: walking, attack choice, telegraphs, how a blow lands, death and boss phases; on a level (b.map) enemies
// keep to their platforms and need vertical overlap. Never requires combat.js: `create(api)` takes
// combat's helpers {TUNING, rand, emit, hurtHero, alive, body, tuned, enemyDef, width, clamp}. The same api is what
// bosses.js receives, with startAttack, pushEnemyProjectile and blink taken from here.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const bosses = typeof require !== 'undefined' ? require('./bosses.js') : SH.bosses;
  const platform = typeof require !== 'undefined' ? require('./platform.js') : SH.platform;

  // A walker on the hero's floor and near enough chases; else it patrols its platform.
  function engaged(b, e, ranged, reach) {
    const P = platform.TUNING;
    const range = ranged ? Math.max(reach, P.AGGRO_X) : P.AGGRO_X;
    return b.hero.hp > 0 && platform.sameLevel(b, e) && Math.abs(b.hero.x - e.x) <= range;
  }

  function patrol(e, speed, dt) {
    if (e.maxX - e.minX < platform.TILE / 2) return; // hardly any room: stand, don't jitter
    if (e.x >= e.maxX - 0.01) e.dir = -1;
    else if (e.x <= e.minX + 0.01) e.dir = 1;
    e.facing = e.dir;
    e.x += e.dir * speed * platform.TUNING.PATROL_SPEED * dt;
  }

  const approach = (v, target, step) => (Math.abs(target - v) <= step ? target : v + Math.sign(target - v) * step);

  // A flyer chases a hero within BAT_SIGHT through the air, stopping `stop` px short of him, else goes home.
  // Returns true while chasing.
  function fly(b, e, speed, stop, dt) {
    const h = b.hero;
    const chase = h.hp > 0 && Math.hypot(h.x - e.x, h.y - e.y) <= platform.TUNING.BAT_SIGHT;
    const tx = chase ? h.x : e.homeX;
    const step = speed * platform.TUNING.BAT_SPEED * dt;
    e.facing = tx >= e.x ? 1 : -1;
    if (!chase || Math.abs(tx - e.x) > stop) e.x = approach(e.x, tx, step);
    e.y = approach(e.y, chase ? h.y : e.homeY, step);
    return chase;
  }

  function create(api) {
    const { TUNING, rand, emit, hurtHero, alive, body, tuned, enemyDef, width, clamp } = api;

    const feet = (b, e) => (b.map ? e.y : 0); // the arena's events and shots are measured from the ground

    // the hero's box against the enemy's, vertically
    function level(b, e) {
      return b.map ? platform.overlaps(b.hero, e, body(e.type).h, TUNING) : b.hero.y < body(e.type).h;
    }

    function startAttack(b, e, attack, windup) {
      e.state = 'windup';
      e.attack = attack;
      e.timer = windup;
      e.windupTotal = windup; // how long this telegraph lasts in all (art draws its progress from it)
      e.hitDone = false;
      e.facing = b.hero.x >= e.x ? 1 : -1;
      emit(b, 'telegraph', e.x, feet(b, e) + body(e.type).h);
    }

    function chooseAttack(b, e, def, dist) {
      const reach = tuned('ENEMY_REACH', e.type);
      if (e.phase) bosses.choose(b, e, def, dist, api);
      else if (def.ranged) {
        if (dist <= reach && platform.sameLevel(b, e)) startAttack(b, e, def.attacks[0], def.windup);
      } else if (dist <= reach * 0.9 && (!b.map || level(b, e))) startAttack(b, e, 'melee', def.windup);
    }

    function resolveAttack(b, e) {
      const h = b.hero;
      if (e.phase !== undefined) {
        bosses.resolve(b, e, api);
      } else if (e.attack === 'melee') {
        const reach = tuned('ENEMY_REACH', e.type);
        const front = (h.x - e.x) * e.facing;
        if (front >= -TUNING.HERO_HALF_W && front <= reach && level(b, e)) hurtHero(b, e.damage, e.x);
      } else if (TUNING.ENEMY_SHOT[e.attack]) {
        pushEnemyProjectile(b, e, e.attack, Object.assign({ damage: e.damage, dir: e.facing }, TUNING.ENEMY_SHOT[e.attack]));
      }
    }

    // An enemy's projectile leaves its front (dir = the way it flies); `o` = {y, speed, range, damage, dir}.
    function pushEnemyProjectile(b, e, kind, o) {
      const x = e.x + o.dir * body(e.type).hw;
      const p = { id: b.nextId++, owner: 'enemy', kind, x, y: feet(b, e) + o.y, vx: o.dir * o.speed };
      b.projectiles.push(Object.assign(p, { mult: 1, radius: 0, range: o.range, traveled: 0, damage: o.damage }));
    }

    // Where an enemy may be: the arena, or its own platform.
    function bounds(b, e) {
      if (b.map && !enemyDef(e.type).flying) return [e.minX, e.maxX];
      const hw = body(e.type).hw;
      return [hw, width(b) - hw];
    }

    // An imp whose hero came too close teleports RANGED_KEEP away from him, on the side with more room.
    function blink(b, e) {
      const [lo, hi] = bounds(b, e);
      const h = b.hero;
      const side = hi - h.x >= h.x - lo ? 1 : -1;
      const toX = clamp(h.x + side * TUNING.RANGED_KEEP, lo, hi);
      b.events.push({ type: 'blink', x: toX, y: feet(b, e), fromX: e.x });
      e.x = toX;
      e.vx = 0;
      e.blinkUntil = b.time + TUNING.BLINK_COOLDOWN;
    }

    // An enemy with nothing else going on: walk (or blink) and maybe start an attack.
    function idle(b, e, def, dt, dist) {
      const h = b.hero;
      const bd = body(e.type);
      const reach = tuned('ENEMY_REACH', e.type);
      if (def.blink && dist < TUNING.BLINK_TRIGGER && b.time >= e.blinkUntil && platform.sameLevel(b, e)) return blink(b, e);
      const speed = def.speed * e.speedMul * (1 + TUNING.BOSS_SPEED_PER_PHASE * ((e.phase || 1) - 1)) * (e.speedMult || 1);
      const stop = Math.max(reach * 0.75, bd.hw + TUNING.HERO_HALF_W);
      if (b.map && def.flying) {
        if (fly(b, e, speed, stop, dt) && e.cd <= 0) chooseAttack(b, e, def, Math.abs(h.x - e.x));
        return;
      }
      if (b.map && !engaged(b, e, def.ranged, reach)) return patrol(e, speed, dt);
      e.facing = h.x >= e.x ? 1 : -1;
      let move = 0;
      if (def.ranged) {
        if (dist > TUNING.RANGED_KEEP + TUNING.RANGED_BAND) move = e.facing;
        else if (dist < TUNING.RANGED_KEEP - TUNING.RANGED_BAND) move = -e.facing;
      } else if (dist > stop) move = e.facing;
      e.x += move * speed * dt;
      if (e.cd <= 0 && h.hp > 0) chooseAttack(b, e, def, dist);
    }

    function update(b, e, dt) {
      const def = enemyDef(e.type);
      e.x += e.vx * dt;
      e.vx *= Math.exp(-TUNING.KNOCKBACK_DECAY * dt);
      if (e.cd > 0) e.cd = Math.max(0, e.cd - dt);
      const dist = Math.abs(b.hero.x - e.x);

      if (e.phase !== undefined && (b.time < e.roarUntil || bosses.update(b, e, dt, api))) {
        // roaring (stands still, never attacks), or the boss archetype took over this tick
      } else if (e.state === 'windup') {
        e.timer -= dt; // no damage while winding up
        if (e.timer <= 0) {
          e.state = 'attack';
          e.timer = TUNING.ENEMY_RECOVER; // a boss attack may set its own while it resolves
          resolveAttack(b, e);
        }
      } else if (e.state === 'attack') {
        e.timer -= dt;
        if (e.timer <= 0) {
          e.state = 'idle';
          e.attack = null;
          const base = tuned('ENEMY_COOLDOWN', e.type);
          e.cd = (base + rand(b) * TUNING.ENEMY_COOLDOWN_JITTER) * (e.cooldownMult || 1);
        }
      } else idle(b, e, def, dt, dist);
      const [lo, hi] = bounds(b, e);
      e.x = clamp(e.x, lo, hi);
    }

    function kill(b, e) {
      e.hp = 0;
      e.state = 'dead';
      e.vx = 0;
      emit(b, 'enemyDead', e.x, feet(b, e) + body(e.type).h / 2);
    }

    // Marks killed enemies dead (a dead boss takes its minions with it) and advances boss phases: 'phase' is emitted
    // once per threshold and the boss module brings in that phase's summons.
    function finalize(b) {
      for (const e of b.enemies.slice()) {
        if (!alive(e)) continue;
        if (e.hp <= 0) {
          kill(b, e);
          if (e.phase !== undefined) for (const m of b.enemies) if (m.minion && alive(m)) kill(b, m);
          continue;
        }
        while (e.phase && e.phase <= TUNING.BOSS_PHASES.length && e.hp <= e.maxHp * TUNING.BOSS_PHASES[e.phase - 1]) {
          e.phase += 1;
          // the roar cancels any attack in progress
          e.roarUntil = b.time + TUNING.BOSS_ROAR_TIME;
          e.state = 'idle';
          e.attack = null;
          e.y = 0; // a beast roaring mid-pounce comes down
          emit(b, 'phase', e.x, body(e.type).h);
          bosses.onPhase(b, e, api);
        }
      }
    }

    return { startAttack, pushEnemyProjectile, blink, update, finalize };
  }

  SH.enemies = { create };
  if (typeof module !== 'undefined') module.exports = SH.enemies;
})(typeof globalThis !== 'undefined' ? globalThis : this);
