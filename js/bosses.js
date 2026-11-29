'use strict';
// Boss AI: one table of archetypes (troll, golem, sorcerer, beast), each with its attack choice, how an attack lands and its
// per-tick movement. Pure logic that never requires combat.js: combat hands in an `api` of its own helpers
// (api = {TUNING, rand, emit, hurtHero, startAttack, spawnEnemy, pushEnemyProjectile, blink, alive, body, clamp}; every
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
    // sorcerer (provisional): a volley of VOLLEY_COUNT bolts VOLLEY_GAP s apart, each flying at knee height so one jump
    // clears them all; from phase 2 a meteor on the spot the hero stood on when the windup began
    VOLLEY_COUNT: 3,
    VOLLEY_GAP: 0.2,
    VOLLEY_SPEED: 420,
    VOLLEY_RANGE: 800,
    VOLLEY_Y: 30, // a hero higher than this + the projectile radius jumps the bolt
    VOLLEY_MULT: 0.8,
    METEOR_CHANCE: 0.4, // in phase 2+, of the sorcerer's attacks
    METEOR_RADIUS: 120, // hits any hero within this of the target spot, however high he is
    METEOR_MULT: 1.6,
    METEOR_WINDUP_MULT: 1.4, // slow enough to walk out of the circle
    // beast (provisional): a leap onto the hero's spot (fixed when the windup starts), troll-style charges from phase 2
    POUNCE_MIN: 250,
    POUNCE_MAX: 650,
    POUNCE_TIME: 0.4, // the leap
    POUNCE_ARC: 130, // its peak height
    POUNCE_RADIUS: 100, // hurts any hero within this of the target spot on landing
    POUNCE_MULT: 1.5,
    POUNCE_CHANCE: 0.5, // in phase 2+, pounce rather than charge when both reach
  };

  // How long an attack is telegraphed before it lands.
  function windupFor(def, attack) {
    const mult = attack === 'slam' ? TUNING.SLAM_WINDUP_MULT : attack === 'meteor' ? TUNING.METEOR_WINDUP_MULT : 1;
    return def.windup * mult;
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
    // keeps its distance (the generic ranged walk): a volley, from phase 2 sometimes a meteor, and from phase 2 it blinks
    // away from a hero who gets close (the imp's rule)
    sorcerer: {
      attacks: ['volley', 'meteor'],
      choose(b, e, def, dist, api) {
        if (dist > reachOf(e, api)) return;
        const meteor = e.phase >= 2 && api.rand(b) < TUNING.METEOR_CHANCE;
        api.startAttack(b, e, meteor ? 'meteor' : 'volley', windupFor(def, meteor ? 'meteor' : 'volley'));
        e.targetX = b.hero.x; // where the meteor will land (a volley ignores it)
      },
      resolve(b, e, api) {
        if (e.attack === 'volley') {
          e.volleyLeft = TUNING.VOLLEY_COUNT;
          e.volleyAt = b.time; // the first bolt now, the rest every VOLLEY_GAP while the sorcerer stays in 'attack'
          e.timer = (TUNING.VOLLEY_COUNT - 1) * TUNING.VOLLEY_GAP + api.TUNING.ENEMY_RECOVER;
        } else if (Math.abs(b.hero.x - e.targetX) <= TUNING.METEOR_RADIUS) {
          api.hurtHero(b, e.damage * TUNING.METEOR_MULT, e.targetX);
        }
        if (e.attack === 'meteor') api.emit(b, 'impact', e.targetX, 0);
      },
      update(b, e, dt, api) {
        if (e.state === 'attack' && e.attack === 'volley' && e.volleyLeft > 0 && b.time >= e.volleyAt) {
          e.volleyLeft -= 1;
          e.volleyAt += TUNING.VOLLEY_GAP;
          api.pushEnemyProjectile(b, e, 'volley', {
            y: TUNING.VOLLEY_Y,
            speed: TUNING.VOLLEY_SPEED,
            range: TUNING.VOLLEY_RANGE,
            damage: e.damage * TUNING.VOLLEY_MULT,
            dir: e.facing,
          });
        }
        if (e.state === 'idle' && e.phase >= 2 && Math.abs(b.hero.x - e.x) < api.TUNING.BLINK_TRIGGER && b.time >= e.blinkUntil) {
          api.blink(b, e);
          return true;
        }
        return false;
      },
    },
    // fast: a bite up close, a pounce onto the hero's spot in between (phase 1), from phase 2 troll-style charges
    // (a lone one at range or in place of a pounce), in phase 3 each charge followed by a second one back
    beast: {
      attacks: ['melee', 'pounce', 'charge'],
      choose(b, e, def, dist, api) {
        const charge = () => {
          api.startAttack(b, e, 'charge', windupFor(def, 'charge'));
          e.chargesLeft = e.phase >= 3 ? 2 : 1;
        };
        if (dist <= reachOf(e, api) * 0.9) {
          api.startAttack(b, e, 'melee', windupFor(def, 'melee'));
        } else if (dist >= TUNING.POUNCE_MIN && dist <= TUNING.POUNCE_MAX) {
          if (e.phase >= 2 && api.rand(b) >= TUNING.POUNCE_CHANCE) charge();
          else {
            api.startAttack(b, e, 'pounce', windupFor(def, 'pounce'));
            e.targetX = b.hero.x;
          }
        } else if (e.phase >= 2 && dist > TUNING.POUNCE_MAX) {
          charge();
        }
      },
      resolve(b, e, api) {
        if (e.attack === 'melee') melee(b, e, api);
        else if (e.attack === 'charge') e.timer = TUNING.CHARGE_TIME;
        else if (e.attack === 'pounce') {
          e.fromX = e.x;
          e.timer = TUNING.POUNCE_TIME + api.TUNING.ENEMY_RECOVER; // the leap, then the recovery
        }
      },
      update(b, e, dt, api) {
        if (e.state !== 'attack') return false;
        chargeTick(b, e, dt, api);
        if (e.attack === 'charge' && e.chargesLeft > 1 && e.timer - dt <= 0) {
          e.chargesLeft = 1; // the second charge, back the way it came, has a telegraph of its own
          api.startAttack(b, e, 'charge', e.windupTotal);
          return true;
        }
        if (e.attack === 'pounce' && !e.hitDone) {
          const left = e.timer - api.TUNING.ENEMY_RECOVER - dt; // seconds of leap left after this tick
          const k = Math.min(1, 1 - left / TUNING.POUNCE_TIME);
          e.x = e.fromX + (e.targetX - e.fromX) * k;
          e.y = 4 * TUNING.POUNCE_ARC * k * (1 - k);
          if (left <= 0) {
            e.hitDone = true;
            if (Math.abs(b.hero.x - e.targetX) <= TUNING.POUNCE_RADIUS) api.hurtHero(b, e.damage * TUNING.POUNCE_MULT, e.targetX);
            api.emit(b, 'impact', e.targetX, 0);
          }
        }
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
