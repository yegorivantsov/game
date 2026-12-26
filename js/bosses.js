'use strict';
// How a boss behaves: how he gets about between attacks (walker, rooted, flyer, teleporter, jumper), which move he
// picks, the run of a move (windup, attack, rest) and what a new phase or death does. The moves themselves are in
// boss_moves.js, the fifteen bosses in boss_list.js. Pure logic that never requires combat.js: combat hands in its
// helpers as `api` (see boss_moves.js) and merges `TUNING` below into its own.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const list = typeof require !== 'undefined' ? require('./boss_list.js') : SH.bossList;
  const moves = typeof require !== 'undefined' ? require('./boss_moves.js') : SH.bossMoves;

  const TUNING = {
    BOSS_KNOCKBACK_SCALE: 0.15,
    BOSS_DAMAGE_TAKEN: [0.19, 0.15, 0.11], // boss armor: multiplier on all damage it takes, per phase
    BOSS_ROAR_TIME: 1.5, // after each phase change the boss roars: no attacks, no damage taken
    BOSS_PHASES: [0.66, 0.33],
    BOSS_SPEED_PER_PHASE: 0.15,
    BOSS_REST_JITTER: 0.5, // added to a boss's cooldown between two attacks, at random
    BOSS_HOP_TIME: 0.6,
    BOSS_HOP_PEAK: 90,
    BOSS_FALL_SPEED: 900,
  };
  Object.assign(TUNING, moves.TUNING);

  const dirTo = (from, to) => (to >= from ? 1 : -1);

  function moveOf(def, id) {
    const m = def.moves.find((x) => x.id === id);
    if (!m) throw new Error(`bosses: '${def.id}' has no move '${id}'`);
    return m;
  }

  // What a freshly spawned boss carries besides an enemy's usual fields.
  function init(e) {
    Object.assign(e, { phase: 1, roarUntil: -1, act: null, last: null, hidden: false, hop: null, hopAt: 0 });
  }

  // Starts `id` now: the windup begins and the move marks what it is going to hit.
  function startMove(b, e, id, api) {
    const m = moveOf(list.byId(e.type), id);
    Object.assign(e, { state: 'windup', attack: id, last: id, timer: m.windup, windupTotal: m.windup, hop: null });
    e.facing = dirTo(e.x, b.hero.x);
    e.act = { move: id, start: b.time, windup: m.windup, duration: 0 };
    e.act.duration = moves.TYPES[m.type].start(b, e, m, api);
    api.emit(b, 'telegraph', e.x, e.y + api.body(e.type).h);
  }

  // One of the moves that fit the distance and the phase; mostly not the one just used. Null: get closer first.
  function choose(b, e, def, api) {
    const dist = Math.abs(b.hero.x - e.x);
    // one who settles waits until everything he sent out is gone (no laser over rolling saws, no drop among webs)
    if (def.settle && b.hazards.some((z) => z.owner === e.id)) return null;
    let open = def.moves.filter((m) => {
      const type = moves.TYPES[m.type];
      return (m.minPhase || 1) <= e.phase && !(dist < m.near) && !(dist > m.far) && (!type.can || type.can(b, e, m, api));
    });
    if (!open.length) return null;
    if (open.length > 1 && api.rand(b) < 0.75) open = open.filter((m) => m.id !== e.last);
    return open[Math.floor(api.rand(b) * open.length)];
  }

  // ---------- getting about ----------

  function approach(e, x, step) {
    e.x += Math.abs(x - e.x) <= step ? x - e.x : Math.sign(x - e.x) * step;
  }

  // An arc through the air to (x1, y1): a jumper's hop, or the eagle soaring over the hero.
  function arc(b, e, x1, y1, time, peak, api) {
    const hw = api.body(e.type).hw;
    e.hop = { x0: e.x, y0: e.y, x1: api.clamp(x1, hw, api.TUNING.ARENA_W - hw), y1, t0: b.time, time, peak };
  }

  function fly(b, e, mv) {
    const h = e.hop;
    const k = Math.min(1, (b.time - h.t0) / h.time);
    e.x = h.x0 + (h.x1 - h.x0) * k;
    e.y = h.y0 + (h.y1 - h.y0) * k + h.peak * 4 * k * (1 - k);
    if (k >= 1) {
      e.hop = null;
      e.y = h.y1;
      e.hopAt = b.time + mv.every;
    }
  }

  // Where a jumper goes next: a platform of his arena now and then; else toward a hero who is far, or past one who is
  // near (he never just backs away, so a hero with a sword can always get at him).
  function hop(b, e, mv, api) {
    const platforms = b.arena ? b.arena.platforms : [];
    const side = b.hero.x >= e.x ? 1 : -1;
    let x1 = Math.abs(b.hero.x - e.x) > mv.stand ? e.x + side * mv.leap : b.hero.x + side * 110;
    let y1 = 0;
    if (platforms.length && api.rand(b) < 0.4) {
      const p = platforms[Math.floor(api.rand(b) * platforms.length)];
      x1 = p.x + p.w / 2;
      y1 = p.y;
    }
    arc(b, e, x1, y1, TUNING.BOSS_HOP_TIME, TUNING.BOSS_HOP_PEAK, api);
  }

  function travel(b, e, def, dt, api) {
    const mv = def.movement;
    const dist = Math.abs(b.hero.x - e.x);
    const step = mv.speed * (1 + TUNING.BOSS_SPEED_PER_PHASE * (e.phase - 1)) * dt;
    e.facing = dirTo(e.x, b.hero.x);
    if (mv.style === 'walk') {
      if (dist > mv.stand) approach(e, b.hero.x, step);
    } else if (mv.style === 'fly') {
      // glides in, and every few seconds soars over the hero to his other side
      if (e.hop) fly(b, e, mv);
      else if (b.time >= e.hopAt) arc(b, e, b.hero.x + (b.hero.x >= e.x ? 1 : -1) * mv.stand, 0, mv.flight, mv.peak, api);
      else if (dist > mv.stand) approach(e, b.hero.x, step);
    } else if (mv.style === 'blink') {
      if (b.time >= e.blinkUntil && (dist < mv.near || dist > mv.stand + 250)) {
        const hw = api.body(e.type).hw;
        const room = b.hero.x < api.TUNING.ARENA_W / 2 ? 1 : -1; // to the side with more of the arena
        const x = api.clamp(b.hero.x + room * mv.stand, hw, api.TUNING.ARENA_W - hw);
        b.events.push({ type: 'blink', x, y: 0, fromX: e.x });
        e.x = x;
        e.blinkUntil = b.time + mv.every;
      } else if (dist > mv.stand) approach(e, b.hero.x, step);
    } else if (mv.style === 'hop') {
      if (e.hop) fly(b, e, mv);
      else if (b.time >= e.hopAt) hop(b, e, mv, api);
    } // rooted: stays where he grew
  }

  // ---------- the run of a move ----------

  function finish(b, e, def, api) {
    if (moveOf(def, e.act.move).fly) e.hopAt = 0; // after a swoop or a fire run it soars straight back to the hero
    // a leap onto a platform stays up there, and so does a jumper who attacked from one
    if (e.act.ty !== undefined) e.y = e.act.ty;
    else if (def.movement.style !== 'hop') e.y = 0;
    Object.assign(e, { state: 'idle', attack: null, act: null, hidden: false });
    e.cd = def.cooldown + api.rand(b) * TUNING.BOSS_REST_JITTER;
  }

  // A boss with nothing under him (cut short in mid-air, or knocked over the edge of a platform) falls.
  function fall(b, e, dt, api) {
    if (e.act || e.hop || e.y <= 0 || api.platform.standsOn(b.arena, e.x, e.y, api.TUNING.HERO_HALF_W)) return;
    e.y = Math.max(0, e.y - TUNING.BOSS_FALL_SPEED * dt);
  }

  function update(b, e, dt, api) {
    fall(b, e, dt, api);
    if (b.time < e.roarUntil) return;
    const def = list.byId(e.type);
    if (e.state === 'idle') {
      travel(b, e, def, dt, api);
      if (e.cd <= 0 && !e.hop && b.hero.hp > 0) {
        const m = choose(b, e, def, api);
        if (m) startMove(b, e, m.id, api);
      }
      return;
    }
    const a = e.act;
    const m = moveOf(def, a.move);
    const t = b.time - a.start;
    if (t >= a.windup - 1e-9) e.state = 'attack';
    e.timer = e.state === 'windup' ? a.windup - t : a.windup + a.duration - t;
    const type = moves.TYPES[m.type];
    if (type.tick && type.tick(b, e, m, api, t) === 'again') return;
    if (t >= a.windup + a.duration - 1e-9) finish(b, e, def, api);
  }

  // The boss just entered a new phase: the attack in progress stops, and the arena is swept clean of marks and shadows.
  function onPhase(b, e) {
    Object.assign(e, { state: 'idle', attack: null, act: null, hidden: false, hop: null }); // if in the air, he falls
    e.cd = TUNING.BOSS_ROAR_TIME + 0.5; // a breath after the roar
    b.hazards = [];
    for (const d of b.enemies) if (d.decoy) d.state = 'dead';
  }

  SH.bosses = { TUNING, init, startMove, update, onPhase };
  if (typeof module !== 'undefined') module.exports = SH.bosses;
})(typeof globalThis !== 'undefined' ? globalThis : this);
