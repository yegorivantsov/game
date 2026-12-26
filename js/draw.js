'use strict';
// Hand-drawn drawing primitives shared by the art: seeded wobbly shapes with a thick outline, limbs and glows.
// Draws only through the ctx it is given (no DOM at load time). No Math.random: the wobble is hashed from the
// entity seed, and re-seeds 6 times a second from the visual time `t`.
(function (root) {
  const SH = (root.SH = root.SH || {});

  const INK = '#1b1420';
  const RED = '#ff2a1a';

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, k) => a + (b - a) * k;

  // Deterministic hash of two integers -> [0, 1). jit() maps it to [-1, 1).
  function hash(a, b) {
    let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const jit = (a, b) => hash(a, b) * 2 - 1;

  function mix(c, d, k) {
    const a = parseInt(c.slice(1), 16);
    const b = parseInt(d.slice(1), 16);
    const ch = (s) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
    return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
  }

  // ---------- hand-drawn pen ----------
  // A pen carries the entity seed and the red telegraph tint. Every shape is a wobbly polygon with a thick
  // dark outline plus a thin second sketch line; the wobble re-seeds 6 times a second ("boiling" lines).

  // `hue` ({color, k} or null) is the per-world tint: every fill moves toward `color` by k, then the red telegraph
  // tint is mixed on top of that, so a telegraph is red in every world.
  function pen(ctx, seed, t, tint, hue) {
    return { ctx, seed, n: 0, boil: Math.floor(t * 6) % 3, tint: tint || 0, hue: hue || null, amp: 1.2 };
  }

  function col(P, c) {
    if (c[0] !== '#') return c;
    const hued = P.hue ? mix(c, P.hue.color, P.hue.k) : c;
    const tinted = P.tint > 0 ? mix(hued, RED, P.tint) : hued;
    return P.flash ? mix(tinted, '#ffffff', P.flash) : tinted;
  }

  function ellPts(cx, cy, rx, ry, n) {
    const pts = [];
    for (let i = 0; i < (n || 10); i++) {
      const a = (i / (n || 10)) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
    }
    return pts;
  }

  function tracePath(ctx, pts, seed, amp, sharp) {
    const p = pts.map((q, i) => [q[0] + jit(seed, i * 2) * amp, q[1] + jit(seed, i * 2 + 1) * amp]);
    const n = p.length;
    ctx.beginPath();
    if (sharp) {
      ctx.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < n; i++) ctx.lineTo(p[i][0], p[i][1]);
    } else {
      ctx.moveTo((p[0][0] + p[n - 1][0]) / 2, (p[0][1] + p[n - 1][1]) / 2);
      for (let i = 0; i < n; i++) {
        const a = p[i];
        const c = p[(i + 1) % n];
        ctx.quadraticCurveTo(a[0], a[1], (a[0] + c[0]) / 2, (a[1] + c[1]) / 2);
      }
    }
    ctx.closePath();
  }

  function shape(P, pts, fill, sharp) {
    const ctx = P.ctx;
    const seed = P.seed * 131 + P.n++ + P.boil * 7919;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    tracePath(ctx, pts, seed, P.amp, sharp);
    ctx.fillStyle = col(P, fill);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    tracePath(ctx, pts, seed + 5003, P.amp * 1.6, sharp);
    ctx.strokeStyle = 'rgba(27,20,32,0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  const ell = (P, cx, cy, rx, ry, fill) => shape(P, ellPts(cx, cy, rx, ry), fill);

  function limb(P, x1, y1, x2, y2, w, fill) {
    const c = P.ctx;
    const s = P.seed * 131 + P.n++ + P.boil * 7919;
    const j = (i) => jit(s, i) * P.amp;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x1 + j(0), y1 + j(1));
    c.lineTo(x2 + j(2), y2 + j(3));
    c.strokeStyle = INK;
    c.lineWidth = w + 5;
    c.stroke();
    c.strokeStyle = col(P, fill);
    c.lineWidth = w;
    c.stroke();
  }

  // A limb in a darker shade of `c` (the far side of a walker).
  const lowerLimb = (P, x1, y1, x2, y2, w, c) => limb(P, x1, y1, x2, y2, w, mix(c, '#000000', 0.3));

  function glow(ctx, x, y, r, color, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  }

  // A soft round light or shade, `rgb` = 'r,g,b', fading from `alpha` at the centre. Drawn once into a small image and
  // stretched after that (a fresh gradient for every item and fighter each frame is slow without a graphics card).
  const sprites = new Map();
  const HALO = 128;

  function haloPaint(ctx, x, y, r, rgb, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${alpha})`);
    g.addColorStop(0.55, `rgba(${rgb},${alpha * 0.55})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function halo(ctx, x, y, r, rgb, alpha) {
    if (typeof document === 'undefined') return haloPaint(ctx, x, y, r, rgb, alpha);
    const key = `${rgb},${alpha}`;
    let c = sprites.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = c.height = HALO;
      haloPaint(c.getContext('2d'), HALO / 2, HALO / 2, HALO / 2, rgb, alpha);
      sprites.set(key, c);
    }
    ctx.drawImage(c, x - r, y - r, r * 2, r * 2);
  }

  SH.draw = { halo, INK, RED, hash, jit, mix, lerp, clamp, ellPts, tracePath, pen, shape, ell, limb, lowerLimb, glow };
  if (typeof module !== 'undefined') module.exports = SH.draw;
})(typeof globalThis !== 'undefined' ? globalThis : this);
