'use strict';
// Hero specials: one table of `use(b, api)` functions keyed by the hero's `special` id, plus their display names.
// Pure logic that never requires combat.js: combat hands in an `api` of its own helpers
// (api = {TUNING, rand, emit, hurtHero, startAttack, spawnEnemy, pushEnemyProjectile, blink, alive, body, clamp,
// hitEnemy, fireHeroProjectile, enemyDef, width, platform}; every helper takes the battle `b` first) and merges
// `TUNING` below into its own. On a level (b.map) specials stay on the hero's floor and never enter a wall.
// A special never damages the hero. The cooldown and the 'busy' check stay in combat; `use` only does the effect.
(function (root) {
  const SH = (root.SH = root.SH || {});

  // Special constants; SPECIAL_COOLDOWN and the generic hit knockback stay in combat.
  const TUNING = {
    ARROW_RAIN_OFFSET: 300,
    ARROW_RAIN_RADIUS: 200,
    ARROW_RAIN_MULT: 2,
    FIREBALL_RADIUS: 150,
    FIREBALL_MULT: 3.3,
    FIREBALL_SPEED: 700,
    FIREBALL_RANGE: 700,
    SHIELD_CHARGE_DIST: 260,
    SHIELD_CHARGE_TIME: 0.3,
    SHIELD_CHARGE_MULT: 2.4,
    SHIELD_CHARGE_KNOCKBACK: 520,
    // Rix, Alda and Grokh (worlds 1-5 tuned)
    SHADOW_STEP_RANGE: 450, // the nearest living enemy within this (centre to centre) is struck
    SHADOW_STEP_MULT: 3.0,
    SHADOW_STEP_INVULN: 0.3,
    SHADOW_STEP_DASH: 200, // no enemy in range: a dash this far forward
    SHADOW_STEP_GAP: 4, // landing spot: just clear of the enemy's body
    WHIRLWIND_RADIUS: 150,
    WHIRLWIND_MULT: 1.9,
    WHIRLWIND_KNOCKBACK: 300,
    QUAKE_RADIUS: 340,
    QUAKE_MULT: 2.3,
    QUAKE_KNOCKBACK: 420,
    QUAKE_MAX_Y: 12, // only enemies on the ground are hit (a pouncing beast in the air is not)
  };

  const NAMES = {
    arrowRain: 'Arrow Rain',
    fireball: 'Fireball',
    shieldCharge: 'Shield Charge',
    shadowStep: 'Shadow Step',
    whirlwind: 'Whirlwind',
    groundQuake: 'Ground Quake',
  };

  const USE = {
    // Arrows fall on a circle ARROW_RAIN_OFFSET in front of the hero.
    arrowRain(b, api) {
      const T = api.TUNING;
      const h = b.hero;
      const cx = api.clamp(h.x + h.facing * T.ARROW_RAIN_OFFSET, 0, api.width(b));
      for (const e of b.enemies) {
        if (api.alive(e) && Math.abs(e.x - cx) <= T.ARROW_RAIN_RADIUS && api.platform.sameLevel(b, e)) {
          api.hitEnemy(b, e, T.ARROW_RAIN_MULT, T.KNOCKBACK, e.x >= cx ? 1 : -1);
        }
      }
      api.emit(b, 'special', cx, b.map ? h.y : 0);
    },
    // An exploding bolt flies forward.
    fireball(b, api) {
      const T = api.TUNING;
      api.fireHeroProjectile(b, 'fireball', T.FIREBALL_MULT, T.FIREBALL_RADIUS, T.FIREBALL_RANGE);
      api.emit(b, 'special', b.hero.x, b.hero.y + T.PROJ_Y);
    },
    // An invulnerable charge; combat's moveHero moves the hero and applies the hits while h.chargeUntil lasts.
    shieldCharge(b, api) {
      const h = b.hero;
      h.chargeUntil = b.time + api.TUNING.SHIELD_CHARGE_TIME;
      h.chargeHits = [];
      h.invulnUntil = Math.max(h.invulnUntil, h.chargeUntil);
      api.emit(b, 'special', h.x, h.y);
    },
    // Blink behind the nearest living enemy in range (facing it) and strike it once; with none, a plain dash forward.
    // Either way the hero is invulnerable for SHADOW_STEP_INVULN. The 'special' event carries fromX for the art.
    // On a level only an enemy with a safe spot beside it, no wall on the way, can be struck.
    shadowStep(b, api) {
      const T = api.TUNING;
      const h = b.hero;
      const lo = T.HERO_HALF_W;
      const hi = api.width(b) - T.HERO_HALF_W;
      const dist = (e) => Math.abs(e.x - h.x);
      const inRange = b.enemies.filter((e) => api.alive(e) && api.platform.sameLevel(b, e) && dist(e) <= T.SHADOW_STEP_RANGE);
      inRange.sort((p, q) => dist(p) - dist(q));
      // the spot behind the enemy, then the one on this side of it
      const spots = (e) => {
        const off = (e.x >= h.x ? 1 : -1) * (api.body(e.type).hw + T.HERO_HALF_W + T.SHADOW_STEP_GAP);
        return [e.x + off, e.x - off];
      };
      const fromX = h.x;
      const target = b.map
        ? inRange.find((e) => api.platform.stepBeside(b, e, spots(e), !!api.enemyDef(e.type).flying, T))
        : inRange[0];
      if (target) {
        if (!b.map) {
          const [behind, before] = spots(target);
          h.x = api.clamp(behind < lo || behind > hi ? before : behind, lo, hi); // a wall behind it: this side
        }
        h.facing = target.x >= h.x ? 1 : -1;
        api.hitEnemy(b, target, T.SHADOW_STEP_MULT, T.KNOCKBACK, h.facing);
      } else if (b.map) {
        api.platform.slide(b, h.facing * T.SHADOW_STEP_DASH, T);
      } else {
        h.x = api.clamp(h.x + h.facing * T.SHADOW_STEP_DASH, lo, hi);
      }
      h.kbVx = 0;
      h.invulnUntil = Math.max(h.invulnUntil, b.time + T.SHADOW_STEP_INVULN);
      b.events.push({ type: 'special', x: h.x, y: h.y, fromX });
    },
    // A spin that hits every enemy around the hero and throws it outward.
    whirlwind(b, api) {
      const T = api.TUNING;
      const h = b.hero;
      for (const e of b.enemies) {
        if (api.alive(e) && Math.abs(e.x - h.x) <= T.WHIRLWIND_RADIUS && api.platform.sameLevel(b, e)) {
          api.hitEnemy(b, e, T.WHIRLWIND_MULT, T.WHIRLWIND_KNOCKBACK, e.x >= h.x ? 1 : -1);
        }
      }
      api.emit(b, 'special', h.x, h.y);
    },
    // A shockwave along the ground to both sides: every grounded enemy within QUAKE_RADIUS is hit and thrown outward.
    groundQuake(b, api) {
      const T = api.TUNING;
      const h = b.hero;
      for (const e of b.enemies) {
        // in an arena: on the floor or on a platform (the quake runs through both), never in mid-air
        const grounded = b.map ? api.platform.sameLevel(b, e) : e.y <= T.QUAKE_MAX_Y || api.platform.standsOn(b.arena, e.x, e.y, T.HERO_HALF_W);
        if (api.alive(e) && grounded && Math.abs(e.x - h.x) <= T.QUAKE_RADIUS) {
          api.hitEnemy(b, e, T.QUAKE_MULT, T.QUAKE_KNOCKBACK, e.x >= h.x ? 1 : -1);
        }
      }
      api.emit(b, 'special', h.x, b.map ? h.y : 0);
    },
  };

  function use(b, api) {
    const fn = USE[b.stats.special];
    if (!fn) throw new Error(`specials: unknown special '${b.stats.special}'`);
    fn(b, api);
  }

  SH.specials = { TUNING, NAMES, use };
  if (typeof module !== 'undefined') module.exports = SH.specials;
})(typeof globalThis !== 'undefined' ? globalThis : this);
