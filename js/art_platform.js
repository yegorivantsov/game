'use strict';
// The level map, drawn plainly: tiles, moving and falling platforms, lifts and objects. Called with the canvas in world
// space (x = world x, y = GROUND_Y - height), only what the camera sees. No Math.random; motion depends on `t` only.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const platform = typeof require !== 'undefined' ? require('./platform.js') : SH.platform;
  const draw = typeof require !== 'undefined' ? require('./draw.js') : SH.draw;
  const { WORLDS } = typeof require !== 'undefined' ? require('./data.js') : SH.data;
  const { INK, hash, glow } = draw;
  const { TILE, TUNING } = platform;

  const W = 1280;
  const H = 720;
  const LAVA_WORLDS = [3, 14]; // the liquid is lava there, water elsewhere

  const SPIKES = { tip: '#e8ecf4', base: '#e04848' };
  const LAVA = { body: '#ff6a1a', crest: '#ffe27a' };
  const WATER = { body: '#2a86d8', crest: '#c8f4ff' };
  // The top strip of safe ground is the world's grass colour, except where that looks like a hazard of the world.
  const SAFE_GROUND = {
    3: '#8c8c9c', // grey stone, not lava orange
    4: '#7aa08c', // frosted pine, not spike white
    5: '#8a9a3a', // dry scrub
    6: '#b070e8', // violet crystal, not water blue
    8: '#8aa060', // grave moss
    12: '#70a060', // verdigris
    14: '#9a8c92', // ash, not lava yellow
  };
  const groundCap = (world) => SAFE_GROUND[world] || WORLDS[world - 1].palette.grass;
  const liquidOf = (world) => (LAVA_WORLDS.includes(world) ? LAVA : WATER);
  const hazardColours = (world) => [liquidOf(world).body, liquidOf(world).crest, SPIKES.tip, SPIKES.base];

  function box(ctx, x, y, w, h, fill, line = 3) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = INK;
    ctx.lineWidth = line;
    ctx.strokeRect(x, y, w, h);
  }

  function poly(ctx, points, fill, line = 3) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = line;
    ctx.stroke();
  }

  function circle(ctx, x, y, r, fill, line = 3) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = line;
    ctx.stroke();
  }

  function stroke(ctx, points, color, width) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  // ---------- tiles ----------

  // Each takes (ctx, x, y of the cell's top left, info {tx, ty, pal, above, world, t}).
  const TILES = {
    '#'(ctx, x, y, o) {
      ctx.fillStyle = o.pal.dirt[0];
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(x + 8 + hash(o.tx, o.ty) * 30, y + 22 + hash(o.ty, o.tx) * 24, 14, 8);
      if (o.above !== '#') {
        ctx.fillStyle = groundCap(o.world);
        ctx.fillRect(x, y, TILE, 14);
        stroke(ctx, [[x, y + 1], [x + TILE, y + 1]], INK, 3);
      }
    },
    i(ctx, x, y) {
      box(ctx, x, y, TILE, TILE, '#a8e4ff', 2);
      stroke(ctx, [[x + 8, y + 36], [x + 30, y + 14]], '#ffffff', 5);
      stroke(ctx, [[x + 30, y + 52], [x + 52, y + 30]], '#ffffff', 3);
    },
    '='(ctx, x, y) {
      box(ctx, x, y, TILE, 18, '#c08a4a');
      stroke(ctx, [[x + 8, y + 9], [x + 56, y + 9]], '#8a5c2c', 3);
    },
    S(ctx, x, y) {
      box(ctx, x + 6, y + 48, TILE - 12, 16, '#6a6a78');
      stroke(ctx, [[x + 14, y + 48], [x + 50, y + 40], [x + 14, y + 30], [x + 50, y + 20], [x + 14, y + 14]], '#ff5a4a', 6);
      box(ctx, x + 2, y, TILE - 4, 14, '#ffd84a');
    },
    '^'(ctx, x, y) {
      const base = y + TILE;
      for (let i = 0; i < 3; i++) {
        const left = x + (i * TILE) / 3;
        poly(ctx, [[left, base], [left + TILE / 6, base - TUNING.SPIKE_H], [left + TILE / 3, base]], SPIKES.tip, 2);
      }
      ctx.fillStyle = SPIKES.base;
      ctx.fillRect(x, base - 5, TILE, 5);
    },
    w(ctx, x, y, o) {
      const liquid = liquidOf(o.world);
      const top = y + TILE - TUNING.LIQUID_H;
      const wave = (dx) => top + Math.sin(o.t * 3 + (x + dx) / 20) * 4;
      poly(ctx, [[x, wave(0)], [x + 16, wave(16)], [x + 32, wave(32)], [x + 48, wave(48)], [x + TILE, wave(TILE)], [x + TILE, y + TILE], [x, y + TILE]], liquid.body, 0.5);
      stroke(ctx, [[x, wave(0)], [x + 16, wave(16)], [x + 32, wave(32)], [x + 48, wave(48)], [x + TILE, wave(TILE)]], liquid.crest, 5);
    },
  };

  function drawTiles(ctx, b, view, pal, t) {
    const { grid } = b.map;
    const last = Math.min(grid.length - 1, Math.floor(view.top / TILE));
    for (let ty = Math.max(0, Math.floor(view.bottom / TILE)); ty <= last; ty++) {
      for (let tx = Math.max(0, Math.floor(view.left / TILE)); tx <= Math.floor(view.right / TILE); tx++) {
        const c = grid[ty][tx];
        if (!TILES[c]) continue;
        const above = (grid[ty + 1] || '')[tx];
        TILES[c](ctx, tx * TILE, view.screenY((ty + 1) * TILE), { tx, ty, pal, above, world: b.world, t });
      }
    }
  }

  // ---------- platforms ----------

  function chevrons(ctx, x, y, dx, dy) {
    stroke(ctx, [[x - dx * 5 - dy * 6, y - dy * 5 - dx * 6], [x + dx * 5, y + dy * 5], [x - dx * 5 + dy * 6, y - dy * 5 + dx * 6]], INK, 4);
  }

  const PLATFORMS = {
    fall(ctx, p, view, t) {
      const home = view.screenY(p.homeY);
      const gone = p.state === 'fall';
      if (gone) {
        ctx.setLineDash([8, 8]);
        ctx.strokeStyle = 'rgba(255,240,220,0.6)';
        ctx.lineWidth = 3;
        ctx.strokeRect(p.x, home, p.w, 22);
        ctx.setLineDash([]);
      }
      const x = p.x + (p.state === 'shake' ? Math.sin(t * 70) * 4 : 0);
      const y = view.screenY(p.y);
      box(ctx, x, y, p.w, 22, p.state === 'idle' ? '#b9a58c' : '#d98a6a');
      // cracks: it will not hold for long
      for (let cx = x + 18; cx < x + p.w - 8; cx += 30) stroke(ctx, [[cx, y], [cx + 8, y + 9], [cx + 1, y + 15], [cx + 7, y + 22]], INK, 2);
    },
    mover(ctx, p, view) {
      const y = view.screenY(p.y);
      ctx.setLineDash([4, 10]);
      stroke(ctx, [[p.minX, y + 12], [p.maxX + p.w, y + 12]], 'rgba(255,255,255,0.55)', 3);
      ctx.setLineDash([]);
      box(ctx, p.x, y, p.w, 24, '#7aa6d8');
      chevrons(ctx, p.x + 16, y + 12, -1, 0);
      chevrons(ctx, p.x + p.w - 16, y + 12, 1, 0);
    },
    lift(ctx, p, view) {
      const y = view.screenY(p.y);
      const ends = [view.screenY(p.homeY), view.screenY(p.endY)];
      for (const rx of [p.x + 6, p.x + p.w - 6]) stroke(ctx, [[rx, Math.min(...ends)], [rx, Math.max(...ends)]], '#c8b070', 4);
      box(ctx, p.x, y, p.w, 26, '#d8a93a');
      const down = p.to < p.y || (p.to === p.y && p.to === p.homeY && p.endY < p.homeY);
      chevrons(ctx, p.x + p.w / 2, y + 13, 0, down ? 1 : -1);
    },
  };

  // ---------- objects ----------

  const DOOR_W = TILE;
  const DOOR_H = 2 * TILE;

  const OBJECTS = {
    coin(ctx, o, y, b, t) {
      if (o.used) return;
      const r = 13;
      const bob = Math.sin(t * 3 + o.x) * 3;
      circle(ctx, o.x, y - 30 + bob, r, '#ffd84a');
      stroke(ctx, [[o.x, y - 37 + bob], [o.x, y - 23 + bob]], '#a8761a', 4);
    },
    button(ctx, o, y) {
      box(ctx, o.x - 28, y - 10, 56, 10, '#6a6a78');
      if (o.used) box(ctx, o.x - 20, y - 15, 40, 6, '#5fcf7a');
      else poly(ctx, [[o.x - 22, y - 10], [o.x - 16, y - 28], [o.x + 16, y - 28], [o.x + 22, y - 10]], '#e83a2a');
    },
    lever(ctx, o, y) {
      const side = o.used ? 1 : -1;
      box(ctx, o.x - 18, y - 16, 36, 16, '#6a6a78');
      stroke(ctx, [[o.x, y - 14], [o.x + side * 22, y - 50]], INK, 11);
      stroke(ctx, [[o.x, y - 14], [o.x + side * 22, y - 50]], '#d8dce8', 5);
      circle(ctx, o.x + side * 22, y - 50, 11, o.used ? '#5fcf7a' : '#e83a2a');
    },
    crystal(ctx, o, y, b, t) {
      if (o.used) return;
      const cy = y - 34 + Math.sin(t * 2.5 + o.x) * 5;
      glow(ctx, o.x, cy, 44, '#6af0ff', 0.6);
      poly(ctx, [[o.x, cy - 24], [o.x + 16, cy], [o.x, cy + 24], [o.x - 16, cy]], '#6af0ff');
      stroke(ctx, [[o.x, cy - 24], [o.x - 5, cy], [o.x, cy + 24]], '#ffffff', 3);
    },
    checkpoint(ctx, o, y, b, t) {
      stroke(ctx, [[o.x - 14, y], [o.x - 14, y - 76]], INK, 6);
      const wave = Math.sin(t * 4) * 3;
      const top = o.active ? y - 76 : y - 46;
      poly(ctx, [[o.x - 12, top], [o.x + 26, top + 13 + wave], [o.x - 12, top + 26]], o.active ? '#5fcf7a' : '#9a92b0');
    },
    door(ctx, o, y, b, t) {
      const x = o.x - DOOR_W / 2;
      const top = y - DOOR_H;
      box(ctx, x - 8, top - 8, DOOR_W + 16, DOOR_H + 8, '#8a8498', 4);
      if (o.open) {
        glow(ctx, o.x, y - DOOR_H / 2, 110 + Math.sin(t * 4) * 10, '#ffe27a', 0.8);
        box(ctx, x, top, DOOR_W, DOOR_H, '#fff1b0');
        for (let i = -1; i <= 1; i++) stroke(ctx, [[o.x + i * 8, y - 30], [o.x + i * 24, top + 20]], '#ffffff', 5);
      } else {
        box(ctx, x, top, DOOR_W, DOOR_H, '#7a4a2a');
        for (const dx of [DOOR_W / 3, (2 * DOOR_W) / 3]) stroke(ctx, [[x + dx, top], [x + dx, y]], '#4a2a14', 3);
        circle(ctx, x + DOOR_W - 13, y - 52, 6, '#ffd84a', 2);
      }
      if (b.objective.type === 'crystals') {
        // three sockets over the door: filled with the crystals the hero holds
        const held = o.open ? 3 : b.objective.held;
        for (let i = 0; i < 3; i++) {
          const cx = o.x + (i - 1) * 24;
          poly(ctx, [[cx, top - 36], [cx + 9, top - 23], [cx, top - 10], [cx - 9, top - 23]], i < held ? '#6af0ff' : '#3a3450', 2);
        }
      }
    },
  };

  // ---------- the level ----------

  // camera = {x, y}: the world point at the bottom left corner of the screen; groundY = art.GROUND_Y.
  function drawLevel(ctx, b, t, camera, groundY, pal) {
    const view = {
      left: camera.x - TILE,
      right: camera.x + W + TILE,
      bottom: camera.y - TILE,
      top: camera.y + H + TILE,
      screenY: (worldY) => groundY - worldY,
    };
    drawTiles(ctx, b, view, pal, t);
    for (const p of b.map.platforms) {
      if (p.x + p.w >= view.left && p.x <= view.right) PLATFORMS[p.kind](ctx, p, view, t);
    }
    for (const o of b.map.objects) {
      if (o.x >= view.left && o.x <= view.right && o.y + 3 * TILE >= view.bottom && o.y <= view.top) {
        OBJECTS[o.kind](ctx, o, view.screenY(o.y), b, t);
      }
    }
  }

  SH.artPlatform = { drawLevel, groundCap, hazardColours };
  if (typeof module !== 'undefined') module.exports = SH.artPlatform;
})(typeof globalThis !== 'undefined' ? globalThis : this);
