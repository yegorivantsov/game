'use strict';
// The boxes a boss's attacks mark (b.hazards): adding one, and each substep arming, moving, hurting and expiring them.
// boss_moves.js places them, art_hazards.js draws them, the sim bot dodges them. Pure logic that never requires
// combat.js: `api` is combat's helpers {TUNING, rand, emit, hurtHero, spawnEnemy, alive, body, clamp}.
//
// A hazard: {id, owner (enemy id), kind, x (left edge), y (bottom edge, up from the ground), w, h, born, warn, until,
// damage, dodge: 'move' (get out) | 'jump' | 'stay' (stay on the ground) | 'none', vx (moves once dangerous), every
// (s between two hits of the same box; 0 = hits once), effect: 'slow' | 'push' | 'ice' | null, fromX, fromY (where a
// thrown thing comes from), lockAt (until then the box follows the hero), boom (shakes and dusts when it lands), spawn:
// {enemy, cap} | null, active (dangerous now), hit, last (time of the last hit)}.
(function (root) {
  const SH = (root.SH = root.SH || {});

  const TUNING = {
    SLOW_TIME: 1.8, // a web or ink slows the hero this long (it does not stack) ...
    SLOW_FACTOR: 0.55, // ... to this share of his speed; he can still jump and attack
    GUST_PUSH: 900, // the knockback speed of a gust (~110 px)
  };

  const EPS = 1e-9;

  // Adds a box: o.delay = seconds of warning from now, o.life = seconds it stays dangerous, o.cx (centre) or o.x (left).
  function add(b, owner, o) {
    const z = {
      id: b.nextId++,
      owner: owner.id,
      kind: o.kind,
      x: o.x !== undefined ? o.x : o.cx - o.w / 2,
      y: o.y || 0,
      w: o.w,
      h: o.h,
      born: b.time,
      warn: b.time + o.delay,
      until: b.time + o.delay + o.life,
      damage: o.damage || 0,
      dodge: o.dodge,
      vx: o.vx || 0,
      every: o.every || 0,
      effect: o.effect || null,
      fromX: o.fromX === undefined ? null : o.fromX,
      fromY: o.fromY === undefined ? null : o.fromY,
      lockAt: o.track ? b.time + o.track : null,
      boom: !!o.boom,
      spawn: o.spawn || null,
      active: false,
      hit: false,
      last: 0,
    };
    b.hazards.push(z);
    return z;
  }

  const minions = (b, api) => b.enemies.filter((x) => x.minion && !x.decoy && api.alive(x)).length;

  // ---------- the hazards, each substep ----------

  function touches(h, z, T) {
    return h.x + T.HERO_HALF_W > z.x && h.x - T.HERO_HALF_W < z.x + z.w && h.y < z.y + z.h && h.y + T.HERO_H > z.y;
  }

  function hit(b, z, api) {
    const h = b.hero;
    if (z.effect === 'ice') {
      h.iceUntil = b.time + 0.1;
      return;
    }
    if (z.hit && !(z.every && b.time - z.last >= z.every)) return;
    z.hit = true; // a blow dodged by invulnerability is used up too
    z.last = b.time;
    const from = z.vx ? h.x - Math.sign(z.vx) : z.x + z.w / 2;
    if (!(z.damage > 0 && api.hurtHero(b, z.damage, from))) return;
    if (z.effect === 'slow') h.slowUntil = b.time + api.TUNING.SLOW_TIME;
    else if (z.effect === 'push') h.kbVx = Math.sign(z.vx) * api.TUNING.GUST_PUSH;
  }

  function activate(b, z, api) {
    z.active = true;
    if (z.boom) api.emit(b, 'impact', api.clamp(z.x + z.w / 2, 0, api.TUNING.ARENA_W), z.y);
    if (z.spawn && minions(b, api) < z.spawn.cap) {
      const minion = api.spawnEnemy(b, z.spawn.enemy, z.x + z.w / 2, undefined, 1);
      Object.assign(minion, { minion: true, damage: z.spawn.damage }); // no harder a hitter than his master
    }
  }

  // Moves, arms and expires the boxes and the shadows. A box goes with whoever made it.
  function tick(b, dt, api) {
    for (const e of b.enemies) {
      if (e.decoy && e.state !== 'dead' && b.time >= e.until) {
        e.state = 'dead';
        b.events.push({ type: 'blink', x: e.x, y: 0, fromX: e.x });
      }
    }
    if (!b.hazards.length) return;
    const owners = new Set(b.enemies.filter(api.alive).map((e) => e.id));
    b.hazards = b.hazards.filter((z) => owners.has(z.owner) && b.time < z.until - EPS);
    const W = api.TUNING.ARENA_W;
    for (const z of b.hazards) {
      if (z.lockAt !== null && b.time < z.lockAt) z.x = api.clamp(b.hero.x, 0, W) - z.w / 2;
      if (b.time < z.warn - EPS) continue;
      if (z.active) z.x += z.vx * dt;
      else activate(b, z, api);
      if (touches(b.hero, z, api.TUNING)) hit(b, z, api);
    }
  }

  SH.hazards = { TUNING, add, minions, tick };
  if (typeof module !== 'undefined') module.exports = SH.hazards;
})(typeof globalThis !== 'undefined' ? globalThis : this);
