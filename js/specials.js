'use strict';
// Hero specials: one table of `use(b, api)` functions keyed by the hero's `special` id, plus their display names.
// Pure logic that never requires combat.js: combat hands in an `api` of its own helpers
// (api = {TUNING, rand, emit, hurtHero, startAttack, spawnEnemy, pushEnemyProjectile, blink, alive, body, clamp,
// hitEnemy, fireHeroProjectile}; every helper takes the battle `b` first) and merges `TUNING` below into its own.
// A special never damages the hero. The cooldown and the 'busy' check stay in combat; `use` only does the effect.
(function (root) {
  const SH = (root.SH = root.SH || {});

  // Special constants; SPECIAL_COOLDOWN and the generic hit knockback stay in combat.
  const TUNING = {
    ARROW_RAIN_OFFSET: 300,
    ARROW_RAIN_RADIUS: 160,
    ARROW_RAIN_MULT: 1.54,
    FIREBALL_RADIUS: 120,
    FIREBALL_MULT: 2,
    FIREBALL_SPEED: 700,
    FIREBALL_RANGE: 700,
    SHIELD_CHARGE_DIST: 260,
    SHIELD_CHARGE_TIME: 0.3,
    SHIELD_CHARGE_MULT: 2.59,
    SHIELD_CHARGE_KNOCKBACK: 520,
    // Rix, Alda and Grokh (provisional numbers, tuned in the balance tasks)
    SHADOW_STEP_RANGE: 450, // the nearest living enemy within this (centre to centre) is struck
    SHADOW_STEP_MULT: 3,
    SHADOW_STEP_INVULN: 0.3,
    SHADOW_STEP_DASH: 200, // no enemy in range: a dash this far forward
    SHADOW_STEP_GAP: 4, // landing spot: just clear of the enemy's body
    WHIRLWIND_RADIUS: 150,
    WHIRLWIND_MULT: 1.9,
    WHIRLWIND_KNOCKBACK: 300,
    QUAKE_RADIUS: 300,
    QUAKE_MULT: 1.4,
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
      const cx = api.clamp(h.x + h.facing * T.ARROW_RAIN_OFFSET, 0, T.ARENA_W);
      for (const e of b.enemies) {
        if (api.alive(e) && Math.abs(e.x - cx) <= T.ARROW_RAIN_RADIUS) {
          api.hitEnemy(b, e, T.ARROW_RAIN_MULT, T.KNOCKBACK, e.x >= cx ? 1 : -1);
        }
      }
      api.emit(b, 'special', cx, 0);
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
    shadowStep(b, api) {
      const T = api.TUNING;
      const h = b.hero;
      const lo = T.HERO_HALF_W;
      const hi = T.ARENA_W - T.HERO_HALF_W;
      let target = null;
      for (const e of b.enemies) {
        const d = Math.abs(e.x - h.x);
        if (api.alive(e) && d <= T.SHADOW_STEP_RANGE && (!target || d < Math.abs(target.x - h.x))) target = e;
      }
      const fromX = h.x;
      if (target) {
        const dir = target.x >= h.x ? 1 : -1;
        const off = api.body(target.type).hw + T.HERO_HALF_W + T.SHADOW_STEP_GAP;
        let toX = target.x + dir * off;
        if (toX < lo || toX > hi) toX = target.x - dir * off; // a wall behind it: land on this side instead
        h.x = api.clamp(toX, lo, hi);
        h.facing = target.x >= h.x ? 1 : -1;
        api.hitEnemy(b, target, T.SHADOW_STEP_MULT, T.KNOCKBACK, h.facing);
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
        if (api.alive(e) && Math.abs(e.x - h.x) <= T.WHIRLWIND_RADIUS) {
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
        if (api.alive(e) && e.y <= T.QUAKE_MAX_Y && Math.abs(e.x - h.x) <= T.QUAKE_RADIUS) {
          api.hitEnemy(b, e, T.QUAKE_MULT, T.QUAKE_KNOCKBACK, e.x >= h.x ? 1 : -1);
        }
      }
      api.emit(b, 'special', h.x, 0);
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
