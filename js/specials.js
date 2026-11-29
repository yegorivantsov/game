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
  };

  const NAMES = {
    arrowRain: 'Arrow Rain',
    fireball: 'Fireball',
    shieldCharge: 'Shield Charge',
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
  };

  function use(b, api) {
    const fn = USE[b.stats.special];
    if (!fn) throw new Error(`specials: unknown special '${b.stats.special}'`);
    fn(b, api);
  }

  SH.specials = { TUNING, NAMES, use };
  if (typeof module !== 'undefined') module.exports = SH.specials;
})(typeof globalThis !== 'undefined' ? globalThis : this);
