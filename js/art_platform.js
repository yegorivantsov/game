'use strict';
// The level map: tiles (dressed per world by art_tiles.js), moving and falling platforms, lifts and objects. Called with the canvas in world
// space (x = world x, y = GROUND_Y - height), only what the camera sees. No Math.random; motion depends on `t` only.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const platform = typeof require !== 'undefined' ? require('./platform.js') : SH.platform;
  const draw = typeof require !== 'undefined' ? require('./draw.js') : SH.draw;
  const tiles = typeof require !== 'undefined' ? require('./art_tiles.js') : SH.artTiles;
  const scenery = typeof require !== 'undefined' ? require('./scenery.js') : SH.scenery;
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

  const SOLID = '#iS';

  // An edge of a block that faces the air: the ink outline with the world's light rim just inside it.
  function edge(ctx, from, to, inX, inY, rim) {
    stroke(ctx, [[from[0] + inX * 4.5, from[1] + inY * 4.5], [to[0] + inX * 4.5, to[1] + inY * 4.5]], rim, 3);
    stroke(ctx, [[from[0] + inX * 1.5, from[1] + inY * 1.5], [to[0] + inX * 1.5, to[1] + inY * 1.5]], INK, 3);
  }

  // Each takes (ctx, x, y of the cell's top left, info {tx, ty, above, below, left, right, world, t}).
  const TILES = {
    '#'(ctx, x, y, o) {
      const theme = tiles.themeOf(o.world);
      ctx.fillStyle = theme.body;
      ctx.fillRect(x, y, TILE, TILE);
      theme.texture(ctx, x, y, o);
      const open = (c) => c !== undefined && !SOLID.includes(c); // beyond the map counts as solid
      const top = o.above !== '#';
      if (top) {
        ctx.fillStyle = groundCap(o.world);
        ctx.fillRect(x, y, TILE, 14);
        stroke(ctx, [[x, y + 15.5], [x + TILE, y + 15.5]], theme.rim, 3);
        stroke(ctx, [[x, y + 1], [x + TILE, y + 1]], INK, 3);
      }
      const from = top ? y + 1 : y;
      if (open(o.left)) edge(ctx, [x, from], [x, y + TILE], 1, 0, theme.rim);
      if (open(o.right)) edge(ctx, [x + TILE, from], [x + TILE, y + TILE], -1, 0, theme.rim);
      if (open(o.below)) edge(ctx, [x, y + TILE], [x + TILE, y + TILE], 0, -1, theme.rim);
    },
    i(ctx, x, y) {
      box(ctx, x, y, TILE, TILE, '#a8e4ff', 2);
      stroke(ctx, [[x + 8, y + 36], [x + 30, y + 14]], '#ffffff', 5);
      stroke(ctx, [[x + 30, y + 52], [x + 52, y + 30]], '#ffffff', 3);
    },
    // drawn a whole run at a time (drawTiles), so that a ledge reads as one plank
    '='(ctx, x, y, o) {
      tiles.themeOf(o.world).ledge(ctx, x, y, o.run * TILE, 18);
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
      const surface = (up) => [[x, wave(0) - up], [x + 16, wave(16) - up], [x + 32, wave(32) - up], [x + 48, wave(48) - up], [x + TILE, wave(TILE) - up]];
      stroke(ctx, surface(0), liquid.crest, 5);
      stroke(ctx, surface(4), INK, 3);
    },
  };

  // One cell at screen (x, y). A ledge is drawn a whole run at a time, by its first cell at or after column `from`,
  // from where the run really starts.
  function paintTile(ctx, grid, world, tx, ty, from, x, y, t) {
    const c = grid[ty][tx];
    if (!TILES[c]) return;
    let start = tx;
    let run = 1;
    if (c === '=') {
      if (tx > from && grid[ty][tx - 1] === '=') return;
      while (grid[ty][start - 1] === '=') start--;
      while (grid[ty][start + run] === '=') run++;
    }
    const info = { tx, ty, run, above: (grid[ty + 1] || '')[tx], below: (grid[ty - 1] || '')[tx], left: grid[ty][tx - 1], right: grid[ty][tx + 1], world, t };
    TILES[c](ctx, x - (tx - start) * TILE, y, info);
  }

  // The tiles that never change are painted once per map into square chunks, CHUNK tiles a side, and blitted after
  // that. Liquid moves, so it is drawn every frame. Without offscreen canvases everything is.
  const CHUNK = 8;
  const SIZE = CHUNK * TILE;
  const chunks = new WeakMap(); // grid -> Map of 'cx,cy' -> canvas, or null for a chunk with nothing still in it

  function chunk(grid, world, cx, cy) {
    let made = chunks.get(grid);
    if (!made) chunks.set(grid, (made = new Map()));
    const key = `${cx},${cy}`;
    if (made.has(key)) return made.get(key);
    // one tile of margin all round: outlines and hanging moss reach over the edge of their cell
    const cells = [];
    for (let ty = Math.max(0, cy * CHUNK - 1); ty <= Math.min(grid.length - 1, (cy + 1) * CHUNK); ty++) {
      for (let tx = Math.max(0, cx * CHUNK - 1); tx <= Math.min(grid[ty].length - 1, (cx + 1) * CHUNK); tx++) {
        if (grid[ty][tx] !== 'w' && TILES[grid[ty][tx]]) cells.push([tx, ty]);
      }
    }
    const canvas = cells.length ? scenery.makeCanvas(SIZE, SIZE) : null;
    if (cells.length && !canvas) return undefined;
    if (canvas) {
      const g = canvas.getContext('2d');
      for (const [tx, ty] of cells) paintTile(g, grid, world, tx, ty, cx * CHUNK - 1, tx * TILE - cx * SIZE, (cy + 1) * SIZE - (ty + 1) * TILE, 0);
    }
    made.set(key, canvas);
    return canvas;
  }

  // Draws the still tiles from the chunks; false when the browser gives no offscreen canvas.
  function blitTiles(ctx, b, view) {
    const { grid } = b.map;
    for (let cy = Math.max(0, Math.floor(view.bottom / SIZE)); cy <= Math.floor(Math.min(view.top, b.map.height - 1) / SIZE); cy++) {
      for (let cx = Math.max(0, Math.floor(view.left / SIZE)); cx <= Math.floor(Math.min(view.right, b.map.width - 1) / SIZE); cx++) {
        const canvas = chunk(grid, b.world, cx, cy);
        if (canvas === undefined) return false;
        if (canvas) ctx.drawImage(canvas, cx * SIZE, view.screenY((cy + 1) * SIZE));
      }
    }
    return true;
  }

  function drawTiles(ctx, b, view, t) {
    const { grid } = b.map;
    const blitted = blitTiles(ctx, b, view);
    const first = Math.max(0, Math.floor(view.left / TILE));
    const last = Math.min(grid.length - 1, Math.floor(view.top / TILE));
    for (let ty = Math.max(0, Math.floor(view.bottom / TILE)); ty <= last; ty++) {
      for (let tx = first; tx <= Math.floor(view.right / TILE); tx++) {
        if (!blitted || grid[ty][tx] === 'w') paintTile(ctx, grid, b.world, tx, ty, first, tx * TILE, view.screenY((ty + 1) * TILE), t);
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
      box(ctx, x, y, p.w, 22, p.state === 'idle' ? '#cdb99c' : '#e8906a');
      ctx.fillStyle = '#fff2d8';
      ctx.fillRect(x + 2, y + 2, p.w - 4, 3);
      // cracks: it will not hold for long
      for (let cx = x + 18; cx < x + p.w - 8; cx += 30) stroke(ctx, [[cx, y], [cx + 8, y + 9], [cx + 1, y + 15], [cx + 7, y + 22]], INK, 2);
    },
    mover(ctx, p, view) {
      const y = view.screenY(p.y);
      stroke(ctx, [[p.minX, y + 12], [p.maxX + p.w, y + 12]], 'rgba(27,20,32,0.7)', 6);
      ctx.setLineDash([4, 10]);
      stroke(ctx, [[p.minX, y + 12], [p.maxX + p.w, y + 12]], '#ffffff', 3);
      ctx.setLineDash([]);
      box(ctx, p.x, y, p.w, 24, '#7aa6d8');
      ctx.fillStyle = '#d8ecff';
      ctx.fillRect(p.x + 2, y + 2, p.w - 4, 4);
      chevrons(ctx, p.x + 16, y + 12, -1, 0);
      chevrons(ctx, p.x + p.w - 16, y + 12, 1, 0);
    },
    lift(ctx, p, view) {
      const y = view.screenY(p.y);
      const ends = [view.screenY(p.homeY), view.screenY(p.endY)];
      for (const rx of [p.x + 6, p.x + p.w - 6]) {
        stroke(ctx, [[rx, Math.min(...ends)], [rx, Math.max(...ends)]], INK, 8);
        stroke(ctx, [[rx, Math.min(...ends)], [rx, Math.max(...ends)]], '#e8d090', 3);
      }
      box(ctx, p.x, y, p.w, 26, '#e8b83a');
      ctx.fillStyle = '#fff0b0';
      ctx.fillRect(p.x + 2, y + 2, p.w - 4, 4);
      const down = p.to < p.y || (p.to === p.y && p.to === p.homeY && p.endY < p.homeY);
      chevrons(ctx, p.x + p.w / 2, y + 13, 0, down ? 1 : -1);
    },
  };

  // ---------- objects ----------

  const DOOR_W = TILE;
  const DOOR_H = 2 * TILE;

  // What sets an item apart from the backdrop: a pale light on a dim world, a soft shade on a bright one.
  function halo(ctx, x, y, r, world) {
    const dark = tiles.themeOf(world).dark;
    draw.halo(ctx, x, y, r, dark ? '255,244,200' : '36,20,72', dark ? 0.42 : 0.34);
  }

  const OBJECTS = {
    coin(ctx, o, y, b, t) {
      if (o.used) return;
      const r = 13;
      const bob = Math.sin(t * 3 + o.x) * 3;
      halo(ctx, o.x, y - 30 + bob, 30, b.world);
      circle(ctx, o.x, y - 30 + bob, r, '#ffd84a');
      stroke(ctx, [[o.x, y - 37 + bob], [o.x, y - 23 + bob]], '#a8761a', 4);
    },
    button(ctx, o, y, b) {
      if (!o.used) halo(ctx, o.x, y - 18, 56, b.world);
      box(ctx, o.x - 28, y - 10, 56, 10, '#6a6a78');
      if (o.used) box(ctx, o.x - 20, y - 15, 40, 6, '#5fcf7a');
      else poly(ctx, [[o.x - 22, y - 10], [o.x - 16, y - 28], [o.x + 16, y - 28], [o.x + 22, y - 10]], '#e83a2a');
    },
    lever(ctx, o, y, b) {
      const side = o.used ? 1 : -1;
      halo(ctx, o.x, y - 32, 56, b.world);
      box(ctx, o.x - 18, y - 16, 36, 16, '#6a6a78');
      stroke(ctx, [[o.x, y - 14], [o.x + side * 22, y - 50]], INK, 11);
      stroke(ctx, [[o.x, y - 14], [o.x + side * 22, y - 50]], '#d8dce8', 5);
      circle(ctx, o.x + side * 22, y - 50, 11, o.used ? '#5fcf7a' : '#e83a2a');
    },
    crystal(ctx, o, y, b, t) {
      if (o.used) return;
      const cy = y - 34 + Math.sin(t * 2.5 + o.x) * 5;
      halo(ctx, o.x, cy, 56, b.world);
      glow(ctx, o.x, cy, 44, '#6af0ff', 0.6);
      poly(ctx, [[o.x, cy - 24], [o.x + 16, cy], [o.x, cy + 24], [o.x - 16, cy]], '#6af0ff');
      stroke(ctx, [[o.x, cy - 24], [o.x - 5, cy], [o.x, cy + 24]], '#ffffff', 3);
    },
    checkpoint(ctx, o, y, b, t) {
      halo(ctx, o.x, y - 50, 54, b.world);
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
  function drawLevel(ctx, b, t, camera, groundY) {
    const view = {
      left: camera.x - TILE,
      right: camera.x + W + TILE,
      bottom: camera.y - TILE,
      top: camera.y + H + TILE,
      screenY: (worldY) => groundY - worldY,
    };
    drawTiles(ctx, b, view, t);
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
