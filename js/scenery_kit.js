'use strict';
// Drawing helpers for the backgrounds. Nothing here strokes the ink outline: in this game a thick dark edge means
// "you can touch it", so scenery is flat shapes only. No Math.random, no DOM.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const draw = typeof require !== 'undefined' ? require('./draw.js') : SH.draw;
  const { hash, mix, glow } = draw;

  const VIEW_W = 1280;
  const VIEW_H = 720;
  const GROUND_Y = 610; // screen y of the arena floor

  function path(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  }

  function poly(ctx, pts, fill) {
    path(ctx, pts);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function line(ctx, pts, color, width) {
    path(ctx, pts);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function rect(ctx, x, y, w, h, fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
  }

  function disc(ctx, x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function oval(ctx, x, y, rx, ry, fill, turn = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  // A filled cloud/bush/foam: several discs as one path, so a translucent colour does not double up.
  function puffs(ctx, circles, fill) {
    ctx.beginPath();
    for (const [x, y, r] of circles) {
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function curve(ctx, x0, y0, cx, cy, x1, y1, color, width) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  // stops = [[offset, colour], ...]
  function gradient(ctx, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [k, color] of stops) g.addColorStop(k, color);
    return g;
  }

  // The whole sky, top to bottom (a little past the view: the screen shakes).
  function sky(ctx, stops) {
    rect(ctx, -20, -20, VIEW_W + 40, VIEW_H + 40, gradient(ctx, 0, 0, 0, VIEW_H, stops));
  }

  // A horizontal band that fades in and out: mist, haze, water glow.
  function band(ctx, y, h, color, alpha) {
    ctx.globalAlpha = alpha;
    rect(ctx, -20, y, VIEW_W + 40, h, gradient(ctx, 0, y, 0, y + h, [[0, 'rgba(0,0,0,0)'], [0.5, color], [1, 'rgba(0,0,0,0)']]));
    ctx.globalAlpha = 1;
  }

  // A hill line that repeats every `period`: heights are hashed per step, so both ends meet.
  // o = {period, step, y (lowest crest), amp, seed, fill, bottom, smooth}
  function ridge(ctx, o) {
    const n = Math.round(o.period / o.step);
    const at = (i) => [i * o.step, o.y - hash(((i % n) + n) % n, o.seed) * o.amp];
    ctx.beginPath();
    ctx.moveTo(-o.step, o.bottom);
    const first = at(-1);
    ctx.lineTo(first[0], first[1]);
    for (let i = -1; i <= n; i++) {
      const a = at(i);
      const b = at(i + 1);
      if (o.smooth) ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      else ctx.lineTo(b[0], b[1]);
    }
    ctx.lineTo((n + 1) * o.step, o.bottom);
    ctx.closePath();
    ctx.fillStyle = o.fill;
    ctx.fill();
  }

  // Small dots scattered over an area: stars, pebbles, specks.
  function specks(ctx, n, seed, x, y, w, h, size, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < n; i++) ctx.rect(x + hash(i, seed) * w, y + hash(i, seed + 1) * h, size + (hash(i, seed + 2) > 0.85 ? 1 : 0), size);
    ctx.fill();
  }

  // Where a drifting thing is now: `base` moved by `shift`, kept in a loop a little wider than the view.
  const loop = (base, shift, size = VIEW_W + 120) => ((((base + shift) % size) + size) % size) - 60;

  // The arena floor shared by most worlds: soil, a top band and the hard line the fighters stand on.
  function floor(ctx, period, top, bottom, cap, capH = 12) {
    rect(ctx, 0, GROUND_Y, period, VIEW_H - GROUND_Y + 30, gradient(ctx, 0, GROUND_Y, 0, VIEW_H, [[0, top], [1, bottom]]));
    rect(ctx, 0, GROUND_Y, period, capH, cap);
    rect(ctx, 0, GROUND_Y - 2, period, 4, '#1b1420');
  }

  SH.sceneryKit = { VIEW_W, VIEW_H, GROUND_Y, hash, mix, glow, poly, line, rect, disc, oval, puffs, curve, gradient, sky, band, ridge, specks, loop, floor };
  if (typeof module !== 'undefined') module.exports = SH.sceneryKit;
})(typeof globalThis !== 'undefined' ? globalThis : this);
