'use strict';
// The boss move library. Every boss attack is a list of boxes in b.hazards (see hazards.js): a box is shown as a
// warning from `born` until `warn`, then it is dangerous until `until`. A move type places its boxes when the windup
// starts (so the warned place is where the blow lands) and may steer the boss while it runs. boss_list.js says which
// boss uses which type with which numbers; bosses.js runs them. Pure logic that never requires combat.js: `api` is
// combat's helpers {TUNING, rand, emit, hurtHero, spawnEnemy, alive, body, clamp}.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const hazards = typeof require !== 'undefined' ? require('./hazards.js') : SH.hazards;
  const { TUNING, add, minions, tick } = hazards;

  const EPS = 1e-9;
  const SKY = 560; // where a thing falling from above starts

  const dirTo = (from, to) => (to >= from ? 1 : -1);

  // ---------- spots: marked places around the hero (rocks, geysers, icicles, stings, lightning, tentacles, pods) ----------

  function placeSpots(b, e, m, api, delay) {
    const W = api.TUNING.ARENA_W;
    const offsets = e.phase >= 2 && m.more ? m.at.concat(m.more) : m.at;
    const hx = b.hero.x;
    offsets.forEach((off, i) => {
      const cx = hx + off;
      if (cx < 0 || cx > W) return;
      const at = { cx, delay: delay + i * (m.stagger || 0), dodge: 'move' };
      const thrown = m.from === 'boss';
      add(b, e, {
        ...at,
        kind: m.kind,
        w: m.w,
        h: m.h,
        life: m.life || 0.25,
        damage: e.damage * m.mult,
        boom: true,
        spawn: m.spawn && { ...m.spawn, damage: e.damage * m.spawn.mult },
        fromX: thrown ? e.x : cx,
        fromY: thrown ? e.y + api.body(e.type).h : SKY,
      });
      const l = m.leave; // what stays on the floor afterwards
      if (l) add(b, e, { ...at, kind: l.kind, w: l.w, h: l.h, life: l.life, every: l.every, damage: e.damage * l.mult });
    });
    return (offsets.length - 1) * (m.stagger || 0) + 0.5;
  }

  const spots = {
    start(b, e, m, api) {
      // m.wave2: below half health a second rain follows, on the place the hero has run to
      e.act.wave2 = !!m.wave2 && e.hp <= e.maxHp / 2;
      return placeSpots(b, e, m, api, m.windup);
    },
    tick(b, e, m, api, t) {
      if (!e.act.wave2 || t < e.act.windup + e.act.duration - EPS) return;
      e.act.wave2 = false;
      e.act.duration += m.wave2 + placeSpots(b, e, m, api, m.wave2);
    },
  };

  // ---------- roll: boxes that travel along the floor from the boss (waves, boulders, gears, webs, gusts) ----------

  const roll = {
    start(b, e, m, api) {
      const W = api.TUNING.ARENA_W;
      const ahead = dirTo(e.x, b.hero.x);
      const dirs = m.both && e.phase >= 3 ? [ahead, -ahead] : [ahead];
      Object.assign(e.act, { y0: e.y, ty: 0 }); // one who is up on a platform climbs down during the warning
      const count = m.count + (e.phase >= 2 ? m.more || 0 : 0);
      for (let i = 0; i < count; i++) {
        for (const d of dirs) {
          add(b, e, {
            kind: m.kind,
            cx: e.x,
            w: m.w,
            h: m.h,
            delay: m.windup + i * (m.gap || 0),
            life: (d > 0 ? W - e.x : e.x) / m.speed + 0.2,
            vx: d * m.speed,
            damage: e.damage * m.mult,
            effect: m.effect,
            dodge: 'jump',
          });
        }
      }
      return (count - 1) * (m.gap || 0) + 0.5;
    },
    tick(b, e, m, api, t) {
      const a = e.act;
      e.y = a.y0 * Math.max(0, 1 - t / (a.windup * 0.6));
    },
  };

  // ---------- slam: the club comes down and a wave runs out both ways ----------

  const slam = {
    start(b, e, m) {
      const at = { delay: m.windup, dodge: 'jump' };
      add(b, e, { ...at, kind: 'slam', cx: e.x, w: m.w, h: m.h, life: 0.15, damage: e.damage * m.mult, boom: true });
      for (const d of [-1, 1]) {
        const x = d > 0 ? e.x + m.w / 2 : e.x - m.w / 2 - m.waveW;
        add(b, e, { ...at, kind: 'shockwave', x, w: m.waveW, h: m.waveH, life: m.range / m.speed, vx: d * m.speed, damage: e.damage * m.waveMult });
      }
      return 0.6;
    },
  };

  // ---------- rush: the boss's own body runs along the marked lane (lunge, swoop, charge) ----------

  const MIN_LANE_TIME = 0.25; // a lane stays dangerous this long even when the wall leaves the boss no room to run

  // The box that strikes is the boss's front (m.hitW wide: jaws, heads) or his whole width.
  function lane(b, e, m, api) {
    const a = e.act;
    const hw = api.body(e.type).hw;
    const life = Math.max(MIN_LANE_TIME, Math.abs(a.to - a.from) / m.speed);
    const w = m.hitW || 2 * hw;
    const x = a.dir > 0 ? a.from + hw - w : a.from - hw;
    add(b, e, { kind: m.kind, x, w, h: m.hitH, delay: a.windup, life, vx: a.dir * m.speed, damage: e.damage * m.mult, dodge: 'jump' });
    return life + 0.5;
  }

  function aim(b, e, m, api) {
    const hw = api.body(e.type).hw;
    const W = api.TUNING.ARENA_W;
    const a = e.act;
    a.dir = dirTo(e.x, b.hero.x); // toward the hero, even when the wall stops the run short
    if (m.fly) {
      // a swoop comes from far off on the boss's side of the hero and pulls up a little way past him
      a.from = api.clamp(b.hero.x - a.dir * m.run, hw, W - hw);
      a.to = api.clamp(b.hero.x + a.dir * m.past, hw, W - hw);
    } else {
      a.from = e.x;
      a.to = api.clamp(e.x + a.dir * Math.max(m.dist, Math.abs(b.hero.x - e.x) + 200), hw, W - hw);
    }
    e.facing = a.dir;
  }

  const rush = {
    start(b, e, m, api) {
      e.act.x0 = e.x;
      e.act.left = m.repeats || 1;
      aim(b, e, m, api);
      return lane(b, e, m, api);
    },
    tick(b, e, m, api, t) {
      const a = e.act;
      if (t < a.windup) {
        if (!m.fly) return;
        // glide to the start of the swoop, high up, and come down as the warning ends
        const k = Math.min(1, t / (a.windup * 0.6));
        e.x = a.x0 + (a.from - a.x0) * k;
        e.y = 180 * Math.min(k, (a.windup - t) / (a.windup * 0.2));
        return;
      }
      const run = Math.min(Math.abs(a.to - a.from), m.speed * (t - a.windup));
      e.x = a.from + a.dir * run;
      e.y = 0;
      if (a.left > 1 && t >= a.windup + a.duration - 0.1) {
        // and back again, with a warning of its own
        a.left -= 1;
        a.start = b.time;
        a.windup = e.windupTotal = e.timer = m.again;
        e.state = 'windup';
        aim(b, e, m, api);
        a.duration = lane(b, e, m, api);
        api.emit(b, 'telegraph', e.x, api.body(e.type).h);
        return 'again';
      }
    },
  };

  // ---------- jump: the boss comes down (or up) on a marked spot: a leap, a drop from the ceiling, a burrow or dive ----------

  const jump = {
    start(b, e, m, api) {
      const hw = api.body(e.type).hw;
      const high = m.mode === 'leap' && b.hero.onGround ? b.hero.y : 0; // onto the hero's platform
      const tx = api.clamp(b.hero.x, hw, api.TUNING.ARENA_W - hw);
      const z = add(b, e, {
        kind: m.kind,
        cx: tx,
        y: high,
        w: m.w,
        h: m.h,
        delay: m.windup,
        life: 0.2,
        damage: e.damage * m.mult,
        track: m.track,
        boom: true,
        dodge: 'move',
      });
      Object.assign(e.act, { x0: e.x, y0: e.y, tx, level: high, ty: high, box: z.id });
      return m.recover || 0.9;
    },
    tick(b, e, m, api, t) {
      const a = e.act;
      const T = a.windup;
      if (t >= T) {
        e.x = a.tx;
        e.y = a.ty;
        e.hidden = false;
        return;
      }
      const hw = api.body(e.type).hw;
      const z = b.hazards.find((h) => h.id === a.box);
      if (z) a.tx = api.clamp(z.x + z.w / 2, hw, api.TUNING.ARENA_W - hw);
      if (m.mode === 'leap') {
        // while he follows the hero, the mark takes the floor the hero stands on; it is never left hanging in the air
        if (t < m.track && b.hero.onGround) a.level = b.hero.y;
        a.ty = api.platform.standsOn(b.arena, a.tx, a.level, api.TUNING.HERO_HALF_W) ? a.level : 0;
        if (z) z.y = a.ty;
        const k = api.clamp((t / T - 0.4) / 0.6, 0, 1); // crouch first
        e.x = a.x0 + (a.tx - a.x0) * k;
        e.y = a.y0 + (a.ty - a.y0) * k + m.arc * 4 * k * (1 - k);
      } else if (m.mode === 'drop') {
        const up = t < 0.35;
        const down = t > T - 0.25;
        if (!up) e.x = a.tx;
        e.y = up ? a.y0 + (500 * t) / 0.35 : down ? (500 * (T - t)) / 0.25 : 500;
        e.hidden = !up && !down;
      } else if (t > 0.35) {
        e.hidden = true; // under the ground (or the water)
        e.x = a.tx;
        e.y = 0;
      }
    },
  };

  // ---------- behind: the reaper appears at the hero's back and swings ----------

  const behind = {
    start(b, e, m, api) {
      const hw = api.body(e.type).hw;
      const W = api.TUNING.ARENA_W;
      const h = b.hero;
      let x = h.x - h.facing * m.gap;
      if (x < hw || x > W - hw) x = h.x + h.facing * m.gap;
      x = api.clamp(x, hw, W - hw);
      b.events.push({ type: 'blink', x, y: 0, fromX: e.x });
      e.x = x;
      e.y = 0;
      e.facing = dirTo(x, h.x);
      add(b, e, {
        kind: m.kind,
        x: e.facing > 0 ? x - 10 : x + 10 - m.reach,
        w: m.reach,
        h: m.h,
        delay: m.windup,
        life: 0.15,
        damage: e.damage * m.mult,
        dodge: 'move',
        boom: true,
      });
      return 0.8;
    },
  };

  // ---------- sweep: the floor catches fire strip by strip, with one safe gap ----------

  const sweep = {
    start(b, e, m, api) {
      const W = api.TUNING.ARENA_W;
      const hw = api.body(e.type).hw;
      const seg = 100;
      const dir = e.x >= W / 2 ? -1 : 1; // from the boss's side
      const hx = b.hero.x;
      const gap = api.clamp(hx + (hx < W / 2 ? m.gapAt : -m.gapAt), m.gapW / 2, W - m.gapW / 2);
      // strips on both sides of the gap, lit one after another from the boss's side
      const strips = [];
      for (let r = gap - m.gapW / 2; r > 0; r -= seg) strips.push([Math.max(0, r - seg), r]);
      for (let l = gap + m.gapW / 2; l < W; l += seg) strips.push([l, Math.min(W, l + seg)]);
      strips.sort((p, q) => dir * (p[0] - q[0]));
      const reach = dir > 0 ? (p) => p[0] : (p) => W - p[1]; // how far from where the fire starts
      for (const p of strips) {
        const delay = m.windup + (reach(p) / seg) * m.step;
        add(b, e, { kind: m.kind, x: p[0], w: p[1] - p[0], h: m.h, delay, life: m.life, damage: e.damage * m.mult, dodge: 'move' });
      }
      const cross = (W / seg) * m.step;
      // the flame-breather crosses the stretch around the hero, so he is seen while it burns
      const from = api.clamp(hx - dir * 560, hw, W - hw);
      Object.assign(e.act, { x0: e.x, from, to: api.clamp(hx + dir * 560, hw, W - hw), dir, cross });
      return cross + m.life;
    },
    tick(b, e, m, api, t) {
      const a = e.act;
      if (t < a.windup) {
        const k = Math.min(1, t / (a.windup * 0.8));
        e.x = a.x0 + (a.from - a.x0) * k;
        e.y = m.fly * k;
      } else {
        e.x = a.from + (a.to - a.from) * Math.min(1, (t - a.windup) / a.cross);
        e.y = m.fly * Math.min(1, (a.windup + a.duration - t) / 0.5); // and comes down at the end
      }
      e.facing = a.dir;
    },
  };

  // ---------- laser: a beam across the arena at head height (keep down) or at foot height (jump) ----------

  const laser = {
    start(b, e, m, api) {
      const high = api.rand(b) < 0.5;
      add(b, e, {
        kind: m.kind,
        x: 0,
        y: high ? m.headY : 0,
        w: api.TUNING.ARENA_W,
        h: high ? m.headH : m.footH,
        delay: m.windup,
        life: 0.3,
        damage: e.damage * m.mult,
        dodge: high ? 'stay' : 'jump',
        boom: true,
      });
      e.act.high = high;
      return 0.6;
    },
  };

  // ---------- floor: the whole floor freezes (jump the snap), then it is slippery for a while ----------

  const floor = {
    start(b, e, m, api) {
      const at = { x: 0, w: api.TUNING.ARENA_W, h: m.h, delay: m.windup };
      add(b, e, { ...at, kind: m.kind, life: 0.15, damage: e.damage * m.mult, dodge: 'jump', boom: true });
      add(b, e, { ...at, kind: 'ice', life: m.ice, effect: 'ice', dodge: 'none' });
      return 0.6;
    },
    can: (b, e) => !b.hazards.some((z) => z.owner === e.id && z.effect === 'ice'),
  };

  // ---------- march: spikes come up one after another from the boss toward the hero ----------

  const march = {
    start(b, e, m, api) {
      const W = api.TUNING.ARENA_W;
      const ahead = dirTo(e.x, b.hero.x);
      const dirs = m.both && e.phase >= 3 ? [ahead, -ahead] : [ahead];
      let longest = 0;
      for (const d of dirs) {
        for (let i = 0; i < 14; i++) {
          const cx = e.x + d * (10 + i * m.step); // from under her own roots: no safe spot inside her
          if (cx < -m.w / 2 || cx > W + m.w / 2) break; // the last one comes up right at the wall
          add(b, e, { kind: m.kind, cx, w: m.w, h: m.h, delay: m.windup + i * m.stagger, life: m.life, damage: e.damage * m.mult, dodge: 'jump' });
          longest = Math.max(longest, i);
        }
      }
      return longest * m.stagger + m.life + 0.2;
    },
  };

  // ---------- copies: the boss splits into shadows (one real); each throws a low bolt in turn ----------

  // A shadow looks like its boss, throws like him, and is gone at the first hit.
  function decoy(b, e, x, until) {
    const d = {
      id: b.nextId++,
      type: e.type,
      bossId: e.type,
      x,
      y: 0,
      vx: 0,
      hp: 1,
      maxHp: 1,
      damage: 0,
      state: 'windup',
      attack: e.attack,
      timer: e.windupTotal,
      windupTotal: e.windupTotal,
      cd: 0,
      facing: dirTo(x, b.hero.x),
      hitDone: false,
      speedMul: 1,
      blinkUntil: 0,
      dummy: false,
      decoy: true,
      minion: true,
      until,
    };
    b.enemies.push(d);
    return d;
  }

  const copies = {
    start(b, e, m, api) {
      const W = api.TUNING.ARENA_W;
      const hw = api.body(e.type).hw;
      for (const d of b.enemies) if (d.decoy) d.state = 'dead';
      const hx = b.hero.x;
      const many = e.hp <= e.maxHp / 2 ? 3 : 2; // below half health: one shadow more
      const spot = [-430, 430, -250, 250, -610, 610]
        .map((o) => hx + o)
        .filter((x) => x >= hw && x <= W - hw)
        .slice(0, many + 1);
      const mine = Math.floor(api.rand(b) * spot.length);
      const first = Math.floor(api.rand(b) * spot.length); // who throws first says nothing about who is real
      const far = Math.max(...spot.map((x) => Math.abs(hx - x)));
      const lead = m.windup + far / m.speed; // when the first bolt gets to where the hero stood
      b.events.push({ type: 'blink', x: spot[mine], y: 0, fromX: e.x });
      e.x = spot[mine];
      e.facing = dirTo(e.x, hx);
      let last = m.windup;
      const figures = spot.map((x, i) => (i === mine ? e : decoy(b, e, x, b.time + lead + spot.length * m.apart + 2)));
      figures.forEach((f, i) => {
        const x = spot[i];
        const delay = lead + ((i + first) % spot.length) * m.apart - Math.abs(hx - x) / m.speed;
        const d = dirTo(x, hx);
        add(b, f, {
          kind: m.kind,
          cx: x,
          w: m.w,
          h: m.h,
          delay,
          life: (d > 0 ? W - x : x) / m.speed + 0.2,
          vx: d * m.speed,
          damage: e.damage * m.mult,
          dodge: 'jump',
        });
        last = Math.max(last, delay);
      });
      return last - m.windup + 0.8;
    },
  };

  // ---------- summon: something climbs out of a marked patch of ground ----------

  const summon = {
    start(b, e, m, api) {
      const W = api.TUNING.ARENA_W;
      const hx = b.hero.x;
      const x = Math.abs(e.x - hx) >= 260 ? e.x : hx + (hx < W / 2 ? 320 : -320);
      const spawn = { enemy: m.enemy, cap: m.cap, damage: e.damage * m.mult };
      add(b, e, { kind: m.kind, cx: x, w: 90, h: 80, delay: m.windup, life: 0.2, dodge: 'none', boom: true, spawn });
      return 0.5;
    },
    can: (b, e, m, api) => minions(b, api) < m.cap,
  };

  const TYPES = { spots, roll, slam, rush, jump, behind, sweep, laser, floor, march, copies, summon };

  SH.bossMoves = { TUNING, TYPES, tick };
  if (typeof module !== 'undefined') module.exports = SH.bossMoves;
})(typeof globalThis !== 'undefined' ? globalThis : this);
