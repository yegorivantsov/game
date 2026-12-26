'use strict';
// The backgrounds: one hand-written painter per world (js/scenery_worlds_*.js), put together here.
//
// A painter is {sky, layers: [far, mid], live: {sky, far, mid}, ground}:
//   sky(ctx, k)     what never moves with the camera.
//   layers          still, repeating strips that follow the camera by fx (across) and fy (down as it climbs):
//                   {fx, fy, period, y0, y1, base, paint(ctx, k)} paints x in [0, period), y = screen y at camera 0;
//                   `base` fills everything below y1. With `q` it repeats every q px upward too (y from 0 to q).
//   live            what moves by itself, drawn right after the sky, the far and the mid layer.
//   ground(ctx, k)  the floor of the boss arena, repeating every GROUND_PERIOD.
// k = {pal} for the still parts; live parts also get {t, camX, camY}.
//
// Still parts are painted once onto offscreen canvases when the browser can make them, and only blitted after that.
// Without one (tests) they are drawn directly. Only copies the camera sees are drawn.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const kit = typeof require !== 'undefined' ? require('./scenery_kit.js') : SH.sceneryKit;
  const { WORLDS } = typeof require !== 'undefined' ? require('./data.js') : SH.data;
  if (typeof require !== 'undefined') {
    require('./scenery_worlds_1.js');
    require('./scenery_worlds_6.js');
    require('./scenery_worlds_9.js');
    require('./scenery_worlds_12.js');
  }
  const PAINTERS = SH.sceneryPainters;
  const { VIEW_W, VIEW_H, GROUND_Y } = kit;

  const GROUND_PERIOD = 1600;
  const GROUND_TOP = GROUND_Y - 30; // tufts and stones may stick up this far
  const MARGIN = 20; // the screen shakes by up to 14 px

  const known = (world) => (PAINTERS[world] ? world : 1);
  const theme = (world) => PAINTERS[known(world)];
  const paletteOf = (world) => (WORLDS[world - 1] || WORLDS[0]).palette;

  // Where the copies of a strip `period` wide start when it has scrolled `shift` to the left: only those in view.
  function copies(shift, period, size = VIEW_W) {
    let x = -(((shift % period) + period) % period) || 0;
    if (x > -MARGIN) x -= period;
    const xs = [];
    for (; x < size + MARGIN; x += period) if (x + period > -MARGIN) xs.push(x);
    return xs;
  }

  // ---------- the cache ----------

  let factory = null;
  const cache = new Map(); // key -> canvas, for one world
  let cacheWorld = null;
  let overlayCanvas = null;

  function makeCanvas(w, h) {
    if (factory) return factory(w, h);
    if (typeof document === 'undefined' || !document.createElement) return null;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  // Tests pass their own; null goes back to the browser's.
  function setCanvasFactory(f) {
    factory = f;
    cache.clear();
    cacheWorld = null;
    overlayCanvas = null;
  }

  function cached(key, w, h, paint) {
    let c = cache.get(key);
    if (c === undefined) {
      c = makeCanvas(w, h);
      if (c) paint(c.getContext('2d', { alpha: key !== 'sky' })); // an opaque sky blits faster
      cache.set(key, c);
    }
    return c;
  }

  // ---------- drawing ----------

  function drawSky(ctx, painter, k) {
    const c = cached('sky', VIEW_W + 2 * MARGIN, VIEW_H + 2 * MARGIN, (g) => {
      g.translate(MARGIN, MARGIN);
      painter.sky(g, k);
    });
    if (c) ctx.drawImage(c, -MARGIN, -MARGIN);
    else painter.sky(ctx, k);
  }

  // One strip, repeating across (and upward, when it has `q`), scrolled to (shiftX, shiftY).
  function strip(ctx, key, layer, shiftX, shiftY, k) {
    const { period, q } = layer;
    const y0 = q ? 0 : layer.y0;
    const h = q || layer.y1 - layer.y0;
    const c = cached(key, period, h, (g) => {
      g.translate(0, -y0);
      for (const dy of q ? [-q, 0, q] : [0]) {
        for (const dx of [-period, 0, period]) {
          g.save();
          g.translate(dx, dy);
          layer.paint(g, k);
          g.restore();
        }
      }
    });
    const tops = q ? copies(-shiftY, q, VIEW_H) : [y0 + shiftY];
    for (const top of tops) {
      if (top > VIEW_H + MARGIN || top + h < -MARGIN) continue;
      for (const x of copies(shiftX, period)) {
        if (c) ctx.drawImage(c, Math.round(x), Math.round(top));
        else {
          ctx.save();
          ctx.translate(x, top - y0);
          layer.paint(ctx, k);
          ctx.restore();
        }
      }
    }
    if (layer.base && !q) {
      const from = Math.round(y0 + shiftY + h) - 1;
      if (from < VIEW_H + MARGIN) kit.rect(ctx, -MARGIN, from, VIEW_W + 2 * MARGIN, VIEW_H + MARGIN - from, layer.base);
    }
  }

  function use(world) {
    if (cacheWorld !== known(world)) {
      cache.clear();
      cacheWorld = known(world);
    }
  }

  // The whole background of `world` seen from camera {x, y}, at time t.
  function drawBackground(ctx, world, camera, t) {
    use(world);
    const painter = theme(world);
    const k = { pal: paletteOf(world), t, camX: camera.x, camY: camera.y };
    drawSky(ctx, painter, k);
    const live = painter.live || {};
    if (live.sky) live.sky(ctx, k);
    painter.layers.forEach((layer, i) => {
      strip(ctx, `layer${i}`, layer, camera.x * layer.fx, camera.y * layer.fy, k);
      const moving = i === 0 ? live.far : live.mid;
      if (moving) moving(ctx, k);
    });
  }

  // The floor of the boss arena: it moves with the fighters.
  function drawGround(ctx, world, cameraX) {
    use(world);
    const painter = theme(world);
    const layer = { period: GROUND_PERIOD, y0: GROUND_TOP, y1: VIEW_H + 30, paint: painter.ground };
    strip(ctx, 'ground', layer, cameraX, 0, { pal: paletteOf(world) });
  }

  // Paper grain (the same specks every frame) and a soft vignette over everything.
  function paintOverlay(ctx) {
    for (const [color, salt] of [['rgba(255,255,255,0.07)', 21], ['rgba(20,10,30,0.08)', 22]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < 260; i++) ctx.rect(kit.hash(i, salt) * VIEW_W, kit.hash(i, salt + 10) * VIEW_H, 2, 2);
      ctx.fill();
    }
    const v = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 380, VIEW_W / 2, VIEW_H / 2, 800);
    v.addColorStop(0, 'rgba(10,0,20,0)');
    v.addColorStop(1, 'rgba(10,0,20,0.4)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  // The vignette is clear within 380 px of the middle: only the four strips around that are worth blending.
  const RIM = [[0, 0, VIEW_W, 100], [0, 620, VIEW_W, VIEW_H - 620], [0, 100, 376, 520], [904, 100, VIEW_W - 904, 520]];

  function drawOverlay(ctx) {
    if (!overlayCanvas) {
      overlayCanvas = makeCanvas(VIEW_W, VIEW_H);
      if (overlayCanvas) paintOverlay(overlayCanvas.getContext('2d'));
    }
    if (!overlayCanvas) return paintOverlay(ctx);
    for (const [x, y, w, h] of RIM) ctx.drawImage(overlayCanvas, x, y, w, h, x, y, w, h);
  }

  SH.scenery = { makeCanvas, theme, draw: drawBackground, drawGround, drawOverlay, copies, setCanvasFactory, cached: () => cache.size };
  if (typeof module !== 'undefined') module.exports = SH.scenery;
})(typeof globalThis !== 'undefined' ? globalThis : this);
