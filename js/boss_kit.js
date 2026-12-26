'use strict';
// Shared helpers of the boss sprites (sprites_bosses.js, sprites_bosses_2.js). Every boss drawer is (P, e, a) like the
// enemy sprites: origin at the feet, facing +x, up is -y, a = {wind, strike, walk, ph, roar, t (visual time, s)}.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const draw = typeof require !== 'undefined' ? require('./draw.js') : SH.draw;
  const { INK, ell, shape } = draw;

  const step = (a, k, far = 8) => (a.walk ? Math.sin(a.ph + k) * far : 0);
  const sway = (a, speed, far, k = 0) => Math.sin((a.t || 0) * speed + k) * far; // breathing, tails, floating

  // Which attack he is showing. wind(id): 0, or how far into its telegraph pose (it snaps in early and then holds, so a
  // child has time to read it); go(id): it is under way; fade(id): 1..0 while it runs.
  function moves(e, a) {
    const on = (id, state) => e.attack === id && e.state === state;
    return {
      wind: (id) => (on(id, 'windup') ? Math.min(1, 0.55 + a.wind * 1.4) : 0),
      go: (id) => on(id, 'attack'),
      fade: (id) => (on(id, 'attack') ? a.strike : 0),
    };
  }

  // A light (no outline) line through points, for cracks, strings, brows and mouths.
  function line(P, pts, color, w) {
    P.ctx.strokeStyle = color;
    P.ctx.lineWidth = w;
    P.ctx.lineCap = 'round';
    P.ctx.beginPath();
    pts.forEach((p, i) => (i ? P.ctx.lineTo(p[0], p[1]) : P.ctx.moveTo(p[0], p[1])));
    P.ctx.stroke();
  }

  // A plain round spot without an outline: pupils, glints, embers, sparks.
  function dot(P, x, y, r, color) {
    P.ctx.fillStyle = color;
    P.ctx.beginPath();
    P.ctx.arc(x, y, r, 0, Math.PI * 2);
    P.ctx.fill();
  }

  // A big cartoon eye looking forward.
  function eye(P, x, y, r, iris) {
    ell(P, x, y, r, r, iris);
    dot(P, x + r * 0.3, y, r * 0.5, INK);
    dot(P, x + r * 0.12, y - r * 0.3, r * 0.2, '#ffffff');
  }

  // A row of n teeth from x0 to x1; `tip(x)` and `base(x)` give the two edges, so they can follow a slanted jaw.
  function teeth(P, x0, x1, n, base, tip) {
    const w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const x = x0 + i * w;
      shape(P, [[x, base(x)], [x + w / 2, tip(x + w / 2)], [x + w, base(x + w)]], '#f8f2dc', true);
    }
  }

  SH.bossKit = { step, sway, moves, line, dot, eye, teeth };
  if (typeof module !== 'undefined') module.exports = SH.bossKit;
})(typeof globalThis !== 'undefined' ? globalThis : this);
