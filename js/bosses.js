'use strict';
// Boss AI: one table of archetypes (troll, golem), each with its attack choice, how an attack lands and its
// per-tick movement. Pure logic that never requires combat.js: combat hands in an `api` of its own helpers
// (api = {TUNING, rand, emit, hurtHero, startAttack, spawnEnemy, pushEnemyProjectile, alive, body, clamp}; every
// helper takes the battle `b` first) and merges `TUNING` below into its own, so combat.TUNING.SLAM_RADIUS etc. exist.
// A boss row's twists (speedMult, cooldownMult, hpMult, summon) are applied by combat; this file only reads e.summon.
(function (root) {
  const SH = (root.SH = root.SH || {});

  // Boss constants; the per-enemy tables (ENEMY_BODY, ENEMY_REACH, ENEMY_COOLDOWN) stay in combat.
  const TUNING = {
    BOSS_KNOCKBACK_SCALE: 0.15,
    BOSS_DAMAGE_TAKEN: [0.19, 0.15, 0.11], // boss armor: multiplier on all damage it takes, per phase
    BOSS_ROAR_TIME: 1.5, // after each phase change the boss roars: no attacks, no damage taken
    BOSS_PHASES: [0.66, 0.33],
    BOSS_SPEED_PER_PHASE: 0.15,
    SLAM_RADIUS: 230,
    SLAM_MULT: 1.15,
    SLAM_WINDUP_MULT: 1.25,
    SLAM_CLEAR_Y: 30, // a hero higher than this dodges the slam
    SLAM_TRIGGER: 200,
    CHARGE_TRIGGER: 200,
    CHARGE_SPEED: 650,
    CHARGE_TIME: 0.7,
    CHARGE_MULT: 2.81,
    CHARGE_HIT_H: 84, // the charging troll's hitbox height: a full jump clears it
    // golem (provisional, tuned in the balance tasks): from phase 2 a far golem sends a low wave each way; a jump clears it
    SHOCKWAVE_SPEED: 380,
    SHOCKWAVE_RANGE: 900,
    SHOCKWAVE_Y: 22, // the wave's height: a hero higher than this + the projectile radius jumps it
    SHOCKWAVE_MULT: 0.9,
  };

  // How long an attack is telegraphed before it lands.
  function windupFor(def, attack) {
    return attack === 'slam' ? def.windup * TUNING.SLAM_WINDUP_MULT : def.windup;
  }

  function reachOf(e, api) {
    return api.TUNING.ENEMY_REACH[e.type];
  }

  // The swipe every boss shares: hits a grounded hero in front of it, within reach.
  function melee(b, e, api) {
    const h = b.hero;
    const front = (h.x - e.x) * e.facing;
    if (front >= -api.TUNING.HERO_HALF_W && front <= reachOf(e, api) && h.y < api.body(e.type).h) {
      api.hurtHero(b, e.damage, e.x);
    }
  }

  function slam(b, e, api) {
    const h = b.hero;
    if (Math.abs(h.x - e.x) <= TUNING.SLAM_RADIUS && h.y <= TUNING.SLAM_CLEAR_Y) {
      api.hurtHero(b, e.damage * TUNING.SLAM_MULT, e.x);
    }
  }

  // Close: a swipe or the slam (a coin flip once the hero is inside swipe range).
  function swipeOrSlam(b, e, def, dist, api) {
    const attack = dist <= reachOf(e, api) * 0.9 && api.rand(b) < 0.5 ? 'melee' : 'slam';
    api.startAttack(b, e, attack, windupFor(def, attack));
  }

  // A charging boss runs along the ground and hurts the hero it touches once.
  function chargeTick(b, e, dt, api) {
    if (e.state !== 'attack' || e.attack !== 'charge') return;
    const h = b.hero;
    e.x += e.facing * TUNING.CHARGE_SPEED * dt;
    if (!e.hitDone && Math.abs(h.x - e.x) <= api.body(e.type).hw + api.TUNING.HERO_HALF_W && h.y < TUNING.CHARGE_HIT_H) {
      e.hitDone = api.hurtHero(b, e.damage * TUNING.CHARGE_MULT, e.x - e.facing);
    }
  }

  // attacks: what the data row lists (art and tests iterate it). choose: starts an attack for an idle boss whose
  // cooldown is over; resolve: the blow lands (end of the windup); update: per tick, true = the archetype took over
  // this tick (the generic windup / attack / walk logic is skipped).
  const ARCHETYPES = {
    // phase 1 swipe; phase 2 adds the ground slam; phase 3 adds the charge
    troll: {
      attacks: ['melee', 'slam', 'charge'],
      choose(b, e, def, dist, api) {
        if (e.phase >= 3 && dist > TUNING.CHARGE_TRIGGER) {
          api.startAttack(b, e, 'charge', windupFor(def, 'charge'));
        } else if (e.phase >= 2 && dist <= TUNING.SLAM_TRIGGER) {
          swipeOrSlam(b, e, def, dist, api);
        } else if (dist <= reachOf(e, api) * 0.9) {
          api.startAttack(b, e, 'melee', windupFor(def, 'melee'));
        }
      },
      resolve(b, e, api) {
        if (e.attack === 'melee') melee(b, e, api);
        else if (e.attack === 'slam') slam(b, e, api);
        else if (e.attack === 'charge') e.timer = TUNING.CHARGE_TIME;
      },
      update(b, e, dt, api) {
        chargeTick(b, e, dt, api);
        return false;
      },
    },
    // slow; the slam from phase 1; from phase 2, when the hero is farther than the slam reaches, a jumpable wave
    // along the ground each way
    golem: {
      attacks: ['melee', 'slam', 'shockwave'],
      choose(b, e, def, dist, api) {
        if (e.phase >= 2 && dist > TUNING.SLAM_TRIGGER) {
          api.startAttack(b, e, 'shockwave', windupFor(def, 'shockwave'));
        } else if (dist <= TUNING.SLAM_TRIGGER) {
          swipeOrSlam(b, e, def, dist, api);
        }
      },
      resolve(b, e, api) {
        if (e.attack === 'melee') melee(b, e, api);
        else if (e.attack === 'slam') slam(b, e, api);
        else if (e.attack === 'shockwave') {
          for (const dir of [-1, 1]) {
            api.pushEnemyProjectile(b, e, 'shockwave', {
              y: TUNING.SHOCKWAVE_Y,
              speed: TUNING.SHOCKWAVE_SPEED,
              range: TUNING.SHOCKWAVE_RANGE,
              damage: e.damage * TUNING.SHOCKWAVE_MULT,
              dir,
            });
          }
        }
      },
      update() {
        return false;
      },
    },
  };

  // A boss's archetype is its enemy id; an id without one is a data error.
  function archetypeOf(type) {
    const a = ARCHETYPES[type];
    if (!a) throw new Error(`bosses: no archetype for boss '${type}'`);
    return a;
  }

  function choose(b, e, def, dist, api) {
    archetypeOf(def.id).choose(b, e, def, dist, api);
  }

  // Called at the end of a windup, once combat has put the boss in its 'attack' state with the recovery timer.
  function resolve(b, e, api) {
    archetypeOf(e.type).resolve(b, e, api);
  }

  function update(b, e, dt, api) {
    return archetypeOf(e.type).update(b, e, dt, api);
  }

  // The boss just entered a new phase (its roar has started): bring in its summons at the edge farthest from the hero.
  function onPhase(b, e, api) {
    if (!e.summon) return;
    const T = api.TUNING;
    const hero = b.hero;
    const right = hero.x < T.ARENA_W / 2; // the edge with the most room
    for (let i = 0; i < e.summon.count; i++) {
      const hw = api.body(e.summon.enemy).hw;
      let x = right ? T.ARENA_W - hw - i * (hw * 2 + 10) : hw + i * (hw * 2 + 10);
      if (Math.abs(x - hero.x) < T.SPAWN_MIN_GAP) x = right ? T.ARENA_W - hw : hw; // cannot happen with a 300 px gap
      const m = api.spawnEnemy(b, e.summon.enemy, x, undefined, 1);
      m.minion = true;
    }
  }

  SH.bosses = { TUNING, ARCHETYPES, windupFor, choose, resolve, update, onPhase };
  if (typeof module !== 'undefined') module.exports = SH.bosses;
})(typeof globalThis !== 'undefined' ? globalThis : this);
