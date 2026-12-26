'use strict';
// Plain drawings of what a boss arena holds besides the fighters: its platforms and the boxes in b.hazards. A box not
// yet dangerous is a red dashed warning that fills up as the time runs out (with its lane when it will travel, and the
// thing on its way when something is thrown or falls); a dangerous one is drawn by kind. World x, ground at `ground`.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const draw = typeof require !== 'undefined' ? require('./draw.js') : SH.draw;
  const tiles = typeof require !== 'undefined' ? require('./art_tiles.js') : SH.artTiles;
  const { BOSSES } = typeof require !== 'undefined' ? require('./data.js') : SH.data;
  const { INK, hash, clamp, glow } = draw;

  const ARENA_W = 1600;

  function fill(ctx, color) {
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function circle(ctx, x, y, r, color) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    fill(ctx, color);
  }

  function poly(ctx, pts, color) {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    fill(ctx, color);
  }

  // A row of spikes or flames across the box, each as tall as the box (flames flicker).
  function teeth(ctx, x, floorY, w, h, color, wide, flicker, t) {
    const n = Math.max(1, Math.round(w / wide));
    for (let i = 0; i < n; i++) {
      const top = floorY - h * (1 - flicker * hash(i + 3, Math.floor(t * 12)));
      poly(ctx, [[x + (i * w) / n, floorY], [x + ((i + 0.5) * w) / n, top], [x + ((i + 1) * w) / n, floorY]], color);
    }
  }

  // The thrown or falling thing: a small shape centred on (x, y), by kind.
  const MISSILE = {
    rock: (ctx, x, y) => circle(ctx, x, y, 26, '#8a7e72'),
    blob: (ctx, x, y) => circle(ctx, x, y, 22, '#ff7a1a'),
    icicle: (ctx, x, y) => poly(ctx, [[x - 18, y - 30], [x + 18, y - 30], [x, y + 34]], '#d8f4ff'),
    sting: (ctx, x, y) => poly(ctx, [[x - 12, y - 24], [x + 12, y - 24], [x, y + 26]], '#e84a2a'),
    seed: (ctx, x, y) => circle(ctx, x, y, 20, '#8ab83c'),
    fireball: (ctx, x, y) => {
      glow(ctx, x, y, 50, '#ff7a1a', 0.8);
      circle(ctx, x, y, 20, '#ffb23a');
    },
    orb: (ctx, x, y) => {
      glow(ctx, x, y, 46, '#d82ac0', 0.8);
      circle(ctx, x, y, 18, '#5a1a7a');
    },
  };

  // Dangerous boxes: (ctx, z, x, top, floorY, t). `top` is the screen y of the box's top, floorY of its bottom.
  const ACTIVE = {
    shockwave: (ctx, z, x, top, floorY) => teeth(ctx, x, floorY, z.w, z.h, '#b8a890', 22, 0, 0),
    slam: (ctx, z, x, top, floorY, t) => teeth(ctx, x, floorY, z.w, z.h, '#d8c8a8', 40, 0.5, t),
    geyser(ctx, z, x, top, floorY, t) {
      glow(ctx, x + z.w / 2, floorY, z.w, '#ff5a1a', 0.7);
      teeth(ctx, x, floorY, z.w, z.h, '#ff6a1a', 36, 0.25, t);
      teeth(ctx, x + z.w * 0.2, floorY, z.w * 0.6, z.h * 0.7, '#ffd23a', 30, 0.3, t);
    },
    lava(ctx, z, x, top, floorY, t) {
      glow(ctx, x + z.w / 2, floorY, z.w * 0.7, '#ff5a1a', 0.6);
      teeth(ctx, x, floorY, z.w, z.h, '#ff7a1a', 30, 0.6, t / 3);
    },
    fire(ctx, z, x, top, floorY, t) {
      teeth(ctx, x, floorY, z.w, z.h, '#ff5a1a', 30, 0.35, t);
      teeth(ctx, x + 10, floorY, z.w - 20, z.h * 0.6, '#ffd23a', 24, 0.4, t);
    },
    vine: (ctx, z, x, top, floorY) => teeth(ctx, x, floorY, z.w, z.h, '#3a8a34', 22, 0, 0),
    tentacle(ctx, z, x, top, floorY, t) {
      const sway = Math.sin(t * 9 + z.id) * 14;
      poly(ctx, [[x + 8, floorY], [x + z.w / 2 + sway - 10, top + 30], [x + z.w / 2 + sway, top], [x + z.w / 2 + sway + 18, top + 26], [x + z.w - 8, floorY]], '#8a4aa8');
    },
    lightning(ctx, z, x, top, floorY, t) {
      glow(ctx, x + z.w / 2, floorY - 40, z.w, '#fff6a0', 0.9);
      const pts = [];
      for (let i = 0; i <= 8; i++) pts.push([x + z.w / 2 + (hash(i, Math.floor(t * 20)) - 0.5) * z.w * 0.8, top + (z.h * i) / 8]);
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.strokeStyle = '#ffe23a';
      ctx.lineWidth = 16;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.stroke();
    },
    laser(ctx, z, x, top) {
      ctx.fillStyle = 'rgba(255,40,40,0.75)';
      ctx.fillRect(x, top, z.w, z.h);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, top + z.h * 0.35, z.w, z.h * 0.3);
    },
    frost(ctx, z, x, top, floorY, t) {
      teeth(ctx, x, floorY, z.w, z.h * 1.4, '#e8fbff', 46, 0.4, t);
    },
    ice(ctx, z, x, top, floorY) {
      ctx.fillStyle = 'rgba(150,220,255,0.55)';
      ctx.fillRect(x, floorY - 8, z.w, 12);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 24; i++) ctx.fillRect(x + hash(i, 91) * z.w, floorY - 6, 26, 2);
    },
    boulder(ctx, z, x, top) {
      const r = z.w / 2;
      circle(ctx, x + r, top + z.h / 2, r, '#8a6a4a');
      const a = (z.x / r) % (Math.PI * 2);
      circle(ctx, x + r + Math.cos(a) * r * 0.5, top + z.h / 2 + Math.sin(a) * r * 0.5, 6, '#5a4028');
    },
    saw(ctx, z, x, top) {
      const cx = x + z.w / 2;
      const cy = top + z.h / 2;
      const pts = [];
      for (let i = 0; i < 20; i++) {
        const a = z.x / 24 + (i * Math.PI) / 10;
        const r = i % 2 ? z.w / 2 : z.w / 2 - 12;
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
      poly(ctx, pts, '#cfd8e8');
      circle(ctx, cx, cy, 8, '#c8903a');
    },
    web(ctx, z, x, top) {
      const cx = x + z.w / 2;
      const cy = top + z.h / 2;
      circle(ctx, cx, cy, z.w / 2, 'rgba(240,240,255,0.75)');
      ctx.strokeStyle = '#8a8aa8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4;
        ctx.moveTo(cx - Math.cos(a) * 22, cy - Math.sin(a) * 22);
        ctx.lineTo(cx + Math.cos(a) * 22, cy + Math.sin(a) * 22);
      }
      ctx.stroke();
    },
    ink(ctx, z, x, top) {
      circle(ctx, x + z.w / 2, top + z.h / 2, z.w / 2, '#1a1030');
      circle(ctx, x + z.w / 2 - Math.sign(z.vx) * 26, top + z.h / 2 + 8, 10, '#1a1030');
    },
    gust(ctx, z, x, top) {
      ctx.strokeStyle = 'rgba(235,250,255,0.9)';
      ctx.lineWidth = 6;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x + z.w / 2, top + (z.h * (i + 0.5)) / 3, z.h / 6, -1.3, 1.8);
        ctx.stroke();
      }
    },
    scythe(ctx, z, x, top) {
      const s = Math.sign(z.vx) || 1;
      const cx = x + z.w / 2;
      poly(ctx, [[cx - s * 14, top], [cx + s * 22, top + z.h * 0.35], [cx + s * 22, top + z.h * 0.65], [cx - s * 14, top + z.h], [cx + s * 2, top + z.h / 2]], '#d8e8ff');
    },
    shadowbolt(ctx, z, x, top) {
      glow(ctx, x + z.w / 2, top + z.h / 2, 50, '#d82ac0', 0.8);
      circle(ctx, x + z.w / 2, top + z.h / 2, z.w / 2, '#5a1a7a');
    },
    // the boss's own body does these: a few speed lines behind him
    lunge: (ctx, z, x, top, floorY, t, b) => speed(ctx, z, floorY, b),
    swoop: (ctx, z, x, top, floorY, t, b) => speed(ctx, z, floorY, b),
    charge: (ctx, z, x, top, floorY, t, b) => speed(ctx, z, floorY, b),
    reap(ctx, z, x, top, floorY) {
      ctx.strokeStyle = 'rgba(220,235,255,0.9)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(x + z.w / 2, floorY - z.h / 2, z.w / 2, z.h / 2, 0, -2.6, 0.9);
      ctx.stroke();
    },
    raise: (ctx, z, x, top, floorY) => teeth(ctx, x, floorY, z.w, 24, '#6a5a48', 24, 0.5, 0),
  };

  // Behind the body that is running (the box may be only its jaws or heads), never across it.
  function speed(ctx, z, floorY, b) {
    const boss = b.enemies.find((e) => e.id === z.owner);
    const def = boss && BOSSES.find((x) => x.id === boss.type);
    if (!def) return;
    const dir = Math.sign(z.vx) || 1;
    const rear = boss.x - dir * def.body.hw * 0.8;
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    for (let i = 0; i < 3; i++) {
      const length = 130 - i * 24;
      ctx.fillRect(dir > 0 ? rear - length : rear, floorY - (z.h * (i + 1)) / 4, length, 6);
    }
  }

  // Bursting up, landing: a ring of thrown dirt the width of the box.
  function burst(ctx, z, x, top, floorY) {
    teeth(ctx, x, floorY, z.w, Math.min(z.h, 90), z.kind === 'bubbles' ? '#8ad8e8' : '#c8a878', 34, 0.6, z.id);
  }

  // The edge of a warning reads on any backdrop: bright dashes on an ink underlay.
  function border(ctx, x, y, w, h) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = '#fff0c0';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);
  }

  // The warning: where it will hit and, with the fill, how soon.
  function warning(ctx, z, b, t, ground) {
    const k = clamp((b.time - z.born) / (z.warn - z.born), 0, 1);
    let x = z.x;
    let w = z.w;
    if (z.vx) {
      const end = z.x + z.vx * (z.until - z.warn);
      x = clamp(Math.min(z.x, end), 0, ARENA_W);
      w = clamp(Math.max(z.x, end) + z.w, 0, ARENA_W) - x;
    }
    const top = ground - z.y - z.h;
    ctx.fillStyle = `rgba(255,30,20,${0.08 + 0.2 * k})`;
    ctx.fillRect(x, top, w, z.h);
    ctx.fillStyle = `rgba(255,60,40,${0.45 + 0.35 * (0.5 + 0.5 * Math.sin(t * 28))})`;
    ctx.fillRect(x, ground - z.y - 4, w * k, 8);
    border(ctx, x, top, w, z.h);
    if (z.vx) {
      // arrows along the lane, the way it will travel
      const s = Math.sign(z.vx);
      for (let ax = x + 40; ax < x + w - 20; ax += 130) {
        poly(ctx, [[ax - s * 12, top + z.h / 2 - 12], [ax + s * 12, top + z.h / 2], [ax - s * 12, top + z.h / 2 + 12]], 'rgba(255,120,90,0.8)');
      }
    }
    if (z.kind === 'bubbles') {
      for (let i = 0; i < 6; i++) circle(ctx, z.x + hash(i, 5) * z.w, ground - ((t * 40 + i * 17) % 60), 5 + hash(i, 6) * 7, '#8ad8e8');
    }
    if (z.kind === 'drop') {
      ctx.fillStyle = `rgba(0,0,0,${0.3 + 0.3 * k})`;
      ctx.beginPath();
      ctx.ellipse(z.x + z.w / 2, ground - z.y, (z.w / 2) * (0.4 + 0.6 * k), 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const thrown = z.fromX !== null && MISSILE[z.kind];
    if (thrown) {
      const cx = z.x + z.w / 2;
      const mx = z.fromX + (cx - z.fromX) * k;
      const lob = z.fromX === cx ? 0 : 220 * 4 * k * (1 - k);
      const my = z.fromY + (z.y + 24 - z.fromY) * k * k + lob;
      thrown(ctx, mx, ground - my);
    }
  }

  function drawPlatforms(ctx, b, ground) {
    for (const p of b.arena ? b.arena.platforms : []) tiles.themeOf(b.world).ledge(ctx, p.x, ground - p.y, p.w, 22);
  }

  // layer 'under' (before the fighters): platforms, warnings, what lies on the floor and what trails behind a
  // running boss; 'over': the rest.
  const UNDER = new Set(['ice', 'lava', 'lunge', 'swoop', 'charge']);

  function drawHazards(ctx, b, t, ground, layer) {
    if (layer === 'under') drawPlatforms(ctx, b, ground);
    for (const z of b.hazards) {
      const warned = b.time < z.warn - 1e-9;
      if (warned) {
        if (layer === 'under' && z.kind !== 'ice') warning(ctx, z, b, t, ground);
        continue;
      }
      if ((layer === 'under') !== UNDER.has(z.kind)) continue;
      const floorY = ground - z.y;
      (ACTIVE[z.kind] || burst)(ctx, z, z.x, floorY - z.h, floorY, t, b);
    }
  }

  // A webbed or inked hero wears strands of it and says so, for as long as it slows him.
  function drawSlowed(ctx, b, t, ground) {
    const h = b.hero;
    if (!(b.time < h.slowUntil)) return;
    const feet = ground - h.y;
    ctx.fillStyle = 'rgba(190,215,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(h.x, feet - 36, 30, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,248,255,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const y = feet - 8 - i * 18;
      ctx.moveTo(h.x - 28, y - 8);
      ctx.quadraticCurveTo(h.x, y + 10, h.x + 28, y - 12 + Math.sin(t * 5 + i) * 3);
    }
    ctx.moveTo(h.x - 20, feet);
    ctx.lineTo(h.x + 6, feet - 72);
    ctx.moveTo(h.x + 22, feet);
    ctx.lineTo(h.x - 4, feet - 72);
    ctx.stroke();
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.strokeText('SLOWED', h.x, feet - 96);
    ctx.fillStyle = '#e8f0ff';
    ctx.fillText('SLOWED', h.x, feet - 96);
  }

  SH.artHazards = { drawHazards, drawSlowed, border };
  if (typeof module !== 'undefined') module.exports = SH.artHazards;
})(typeof globalThis !== 'undefined' ? globalThis : this);
