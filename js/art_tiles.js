'use strict';
// What each world's ground and ledges are made of. themeOf(world) -> {dark, body, rim, texture, ledge}:
//   body     the fill of a solid block; rim: the light line that goes with the ink outline on its exposed edges
//   dark     the backdrop is dim: fighters and items get a soft light behind them
//   texture(ctx, x, y, o)   the marks inside one block, o = {tx, ty}; x, y = the cell's top left
//   ledge(ctx, x, y, w, h)  a one-way platform (levels and boss arenas); its top edge is exactly y
// No Math.random.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const draw = typeof require !== 'undefined' ? require('./draw.js') : SH.draw;
  const { INK, hash } = draw;

  const TILE = 64;

  function line(ctx, pts, color, width) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function dot(ctx, x, y, r, color) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function rect(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  // Calls fn(cx, i) every `step` px along a ledge.
  function along(x, w, step, fn) {
    for (let i = 0; (i + 0.5) * step < w; i++) fn(x + (i + 0.5) * step, i);
  }

  // The part every ledge shares: the slab, a light top and the ink around it.
  function slab(ctx, x, y, w, h, fill, light) {
    rect(ctx, x, y, w, h, fill);
    rect(ctx, x, y + 2, w, 4, light);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
  }

  const DARK = 'rgba(0,0,0,0.26)';
  const PALE = 'rgba(255,255,255,0.16)';

  const THEMES = {
    // forest earth and roots; split logs
    1: {
      dark: true, body: '#7a5436', rim: '#e0bc90',
      texture(ctx, x, y, o) {
        const k = hash(o.tx, o.ty);
        line(ctx, [[x + 6, y + 24 + k * 20], [x + 22, y + 34 + k * 16], [x + 38, y + 28 + k * 22], [x + 56, y + 44 + k * 10]], '#4c2f1e', 3);
        dot(ctx, x + 18 + k * 26, y + 52, 5, DARK);
      },
      ledge(ctx, x, y, w, h) {
        slab(ctx, x, y, w, h, '#b87c40', '#f0c078');
        along(x, w, 48, (cx) => {
          line(ctx, [[cx + 20, y + 1], [cx + 20, y + h - 1]], INK, 2);
          line(ctx, [[cx - 14, y + h * 0.66], [cx + 12, y + h * 0.66]], '#7a4c22', 2);
        });
      },
    },
    // marsh mud; rotting boards trailing moss
    2: {
      dark: false, body: '#5e5230', rim: '#d4d494',
      texture(ctx, x, y, o) {
        const k = hash(o.ty, o.tx);
        rect(ctx, x + 10 + k * 30, y + 20, 6, 18 + k * 14, DARK);
        dot(ctx, x + 13 + k * 30, y + 38 + k * 14, 3, DARK);
        dot(ctx, x + 48 - k * 30, y + 50, 6, PALE);
      },
      ledge(ctx, x, y, w, h) {
        along(x, w, 34, (cx, i) => line(ctx, [[cx, y + h - 2], [cx + (i % 2 ? 4 : -3), y + h + 7 + (i % 3) * 3]], '#6e8a30', 3));
        slab(ctx, x, y, w, h, '#8a7440', '#b8c060');
        along(x, w, 64, (cx) => line(ctx, [[cx - 6, y + 2], [cx + 2, y + h * 0.55], [cx - 4, y + h - 1]], INK, 2));
      },
    },
    // cave rock, cracked; chipped stone shelves
    3: {
      dark: true, body: '#705852', rim: '#e8c0a0',
      texture(ctx, x, y, o) {
        const k = hash(o.tx, o.ty + 7);
        line(ctx, [[x + 12 + k * 20, y + 18], [x + 26 + k * 20, y + 32], [x + 20 + k * 20, y + 46], [x + 32 + k * 16, y + 60]], '#44302e', 3);
        rect(ctx, x + 44 - k * 30, y + 40, 16, 7, PALE);
      },
      ledge(ctx, x, y, w, h) {
        slab(ctx, x, y, w, h, '#98827a', '#e8d0c0');
        along(x, w, 40, (cx, i) => line(ctx, [[cx - 8, y + h], [cx + (i % 2 ? 2 : -2), y + h - 8], [cx + 10, y + h]], INK, 2.5));
      },
    },
    // ice-bound stone; snowy logs
    4: {
      dark: false, body: '#5c7490', rim: '#e0f0ff',
      texture(ctx, x, y, o) {
        const k = hash(o.tx + 3, o.ty);
        line(ctx, [[x + 8, y + 52], [x + 26 + k * 16, y + 30]], 'rgba(220,240,255,0.45)', 4);
        dot(ctx, x + 40 + k * 12, y + 24 + k * 26, 3, '#e8f6ff');
        dot(ctx, x + 14 + k * 30, y + 46, 2, '#e8f6ff');
      },
      ledge(ctx, x, y, w, h) {
        slab(ctx, x, y, w, h, '#8a6248', '#ffffff');
        rect(ctx, x + 1, y + 1, w - 2, 6, '#ffffff');
        along(x, w, 32, (cx, i) => dot(ctx, cx, y + 6, 5 + (i % 2) * 2, '#ffffff'));
        along(x, w, 70, (cx) => line(ctx, [[cx, y + h - 5], [cx + 26, y + h - 5]], '#5c3c2a', 2));
      },
    },
    // sandstone courses; carved slabs
    5: {
      dark: false, body: '#c4905a', rim: '#fff0c4',
      texture(ctx, x, y, o) {
        line(ctx, [[x, y + 38], [x + TILE, y + 38]], '#94642e', 3);
        const v = o.ty % 2 ? 20 : 44;
        line(ctx, [[x + v, y + 14], [x + v, y + 38]], '#94642e', 3);
        line(ctx, [[x + 64 - v, y + 38], [x + 64 - v, y + TILE]], '#94642e', 3);
      },
      ledge(ctx, x, y, w, h) {
        slab(ctx, x, y, w, h, '#e0ac66', '#fff2c8');
        along(x, w, 32, (cx) => rect(ctx, cx - 7, y + h - 8, 14, 4, '#94642e'));
      },
    },
    // mine rock with a glint of ore; iron-banded planks
    6: {
      dark: true, body: '#7a6250', rim: '#f4dcbc',
      texture(ctx, x, y, o) {
        const k = hash(o.tx, o.ty + 2);
        if (k > 0.45) line(ctx, [[x + 8, y + 42], [x + 28 + k * 12, y + 28], [x + 50, y + 38]], '#5a463c', 3);
        const [cx, cy] = [x + 14 + k * 34, y + 50];
        if (k > 0.8) line(ctx, [[cx, cy - 7], [cx + 4, cy], [cx, cy + 6], [cx - 4, cy], [cx, cy - 7]], '#d890ff', 2.5);
      },
      ledge(ctx, x, y, w, h) {
        slab(ctx, x, y, w, h, '#a87848', '#f0c890');
        along(x, w, 64, (cx) => {
          rect(ctx, cx - 7, y, 14, h, '#8a90a8');
          dot(ctx, cx, y + 6, 2.5, INK);
          dot(ctx, cx, y + h - 5, 2.5, INK);
        });
      },
    },
    // slate in layers; roped driftwood
    7: {
      dark: true, body: '#6e5c4e', rim: '#e8dcc4',
      texture(ctx, x, y, o) {
        const k = hash(o.ty + 9, o.tx) * 6;
        for (const [dy, a, b] of [[24, 0, 4], [38, 5, 1], [52, 2, 6]]) line(ctx, [[x, y + dy + a], [x + TILE, y + dy + b + (k > 3 ? 2 : 0)]], '#463a32', 3);
      },
      ledge(ctx, x, y, w, h) {
        slab(ctx, x, y, w, h, '#9a8468', '#e0d4bc');
        along(x, w, 56, (cx) => {
          for (const dx of [-5, 3]) line(ctx, [[cx + dx, y - 1], [cx + dx + 4, y + h + 1]], '#e8d8a8', 3);
        });
      },
    },
    // graveyard brickwork; tomb slabs
    8: {
      dark: true, body: '#666e8a', rim: '#d0dcf8',
      texture(ctx, x, y, o) {
        for (const dy of [30, 47]) line(ctx, [[x, y + dy], [x + TILE, y + dy]], '#404862', 3);
        line(ctx, [[x + (o.ty % 2 ? 16 : 40), y + 14], [x + (o.ty % 2 ? 16 : 40), y + 30]], '#404862', 3);
        line(ctx, [[x + (o.ty % 2 ? 44 : 12), y + 30], [x + (o.ty % 2 ? 44 : 12), y + 47]], '#404862', 3);
        line(ctx, [[x + 30, y + 47], [x + 30, y + TILE]], '#404862', 3);
      },
      ledge(ctx, x, y, w, h) {
        slab(ctx, x, y, w, h, '#8890ac', '#e0e8ff');
        along(x, w, 64, (cx) => {
          line(ctx, [[cx, y + 7], [cx, y + h - 3]], '#404862', 3);
          line(ctx, [[cx - 6, y + 11], [cx + 6, y + 11]], '#404862', 3);
        });
      },
    },
    // carved temple blocks under moss; mossy logs
    9: {
      dark: false, body: '#857650', rim: '#e8e4a8',
      texture(ctx, x, y, o) {
        const k = hash(o.tx, o.ty + 6);
        line(ctx, [[x, y + 40], [x + TILE, y + 40]], '#6a5c3a', 2);
        if (k > 0.82) line(ctx, [[x + 18, y + 20], [x + 46, y + 20], [x + 46, y + 56], [x + 18, y + 56], [x + 18, y + 29], [x + 37, y + 29], [x + 37, y + 47], [x + 28, y + 47]], '#5e5030', 2.5);
        else if (k < 0.22) dot(ctx, x + 20 + k * 100, y + 36, 8, '#70883a');
      },
      ledge(ctx, x, y, w, h) {
        slab(ctx, x, y, w, h, '#8a5c34', '#b8d860');
        rect(ctx, x + 1, y + 1, w - 2, 5, '#6cb438');
        along(x, w, 40, (cx, i) => dot(ctx, cx, y + 6, 4 + (i % 3) * 1.5, '#6cb438'));
        along(x, w, 52, (cx) => dot(ctx, cx + 12, y + h - 6, 3, '#5a3a1c'));
      },
    },
    // reef rock with barnacles; coral shelves
    10: {
      dark: true, body: '#b0906c', rim: '#fff0cc',
      texture(ctx, x, y, o) {
        const k = hash(o.tx, o.ty + 4);
        for (const [dx, dy, r] of [[14 + k * 30, 28, 7], [44 - k * 20, 48, 5], [52, 24 + k * 20, 3.5]]) {
          ctx.beginPath();
          ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
          ctx.strokeStyle = '#6e5440';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      },
      ledge(ctx, x, y, w, h) {
        along(x, w, 28, (cx, i) => dot(ctx, cx, y + h - 1, 6 + (i % 2) * 3, '#d8607c'));
        slab(ctx, x, y, w, h, '#f08098', '#ffd0d8');
        along(x, w, 24, (cx, i) => dot(ctx, cx, y + 10 + (i % 2) * 4, 2.5, '#fff0e0'));
      },
    },
    // the earth of a floating island; gilded marble
    11: {
      dark: false, body: '#a8745a', rim: '#fadcb4',
      texture(ctx, x, y, o) {
        const k = hash(o.ty, o.tx + 5);
        for (const [dx, dy, r] of [[12 + k * 20, 30, 6], [42 + k * 12, 46, 8], [22, 54 - k * 8, 4]]) dot(ctx, x + dx, y + dy, r, '#7e5240');
      },
      ledge(ctx, x, y, w, h) {
        slab(ctx, x, y, w, h, '#fbf2dc', '#ffffff');
        rect(ctx, x + 1, y + h - 7, w - 2, 6, '#e0a830');
        along(x, w, 46, (cx) => line(ctx, [[cx - 8, y + 6], [cx + 4, y + h - 8]], '#c8b48c', 2));
      },
    },
    // riveted iron; brass gratings
    12: {
      dark: true, body: '#66707f', rim: '#d8e4f8',
      texture(ctx, x, y) {
        ctx.strokeStyle = '#424a58';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 7, y + 20, TILE - 14, TILE - 27);
        for (const [dx, dy] of [[13, 26], [51, 26], [13, 51], [51, 51]]) dot(ctx, x + dx, y + dy, 3, '#c8d0e0');
      },
      ledge(ctx, x, y, w, h) {
        slab(ctx, x, y, w, h, '#d0a040', '#ffe498');
        along(x, w, 20, (cx) => rect(ctx, cx - 3, y + 8, 6, h - 12, '#5a4016'));
      },
    },
    // old keep cobbles; woven timber
    13: {
      dark: true, body: '#7a6c68', rim: '#ece0d8',
      texture(ctx, x, y, o) {
        const k = hash(o.tx + 1, o.ty);
        for (const [dx, dy, rx, ry] of [[18 + k * 10, 31, 13, 8], [44 - k * 12, 51, 11, 8]]) {
          ctx.beginPath();
          ctx.ellipse(x + dx, y + dy, rx, ry, 0, 0, Math.PI * 2);
          ctx.fillStyle = k > 0.5 ? DARK : PALE;
          ctx.fill();
        }
      },
      ledge(ctx, x, y, w, h) {
        slab(ctx, x, y, w, h, '#946a4c', '#e8c098');
        along(x, w, 24, (cx, i) => line(ctx, i % 2 ? [[cx - 10, y + 7], [cx + 10, y + h - 2]] : [[cx + 10, y + 7], [cx - 10, y + h - 2]], '#50301e', 3));
      },
    },
    // basalt columns with embers; black slabs with a hot seam
    14: {
      dark: true, body: '#64545a', rim: '#f0c0a0',
      texture(ctx, x, y, o) {
        const k = hash(o.tx, o.ty + 8);
        line(ctx, [[x + 20 + k * 22, y + 16], [x + 14 + k * 22, y + 38], [x + 20 + k * 22, y + TILE]], '#4a3a40', 3);
        if (k > 0.75) dot(ctx, x + 12 + k * 20, y + 42, 3.5, '#d8703c');
      },
      ledge(ctx, x, y, w, h) {
        slab(ctx, x, y, w, h, '#76666a', '#f0d0c0');
        along(x, w, 36, (cx, i) => line(ctx, [[cx - 14, y + 11 + (i % 2) * 4], [cx, y + 13], [cx + 14, y + 10 + (i % 2) * 5]], '#e8702c', 2.5));
      },
    },
    // citadel obsidian with cold runes
    15: {
      dark: true, body: '#485474', rim: '#c0e0ff',
      texture(ctx, x, y, o) {
        const k = hash(o.tx, o.ty + 11);
        const [cx, cy] = [x + 32, y + 40];
        if (k > 0.45) line(ctx, [[cx, cy - 14], [cx + 10, cy], [cx, cy + 14], [cx - 10, cy], [cx, cy - 14], [cx, cy + 14]], '#8ab4f0', 2.5);
        else line(ctx, [[x + 8, y + 22 + k * 30], [x + 56, y + 46 + k * 20]], '#2c3450', 3);
      },
      ledge(ctx, x, y, w, h) {
        slab(ctx, x, y, w, h, '#6c7cac', '#d8f0ff');
        along(x, w, 30, (cx) => line(ctx, [[cx, y + 8], [cx + 5, y + 12], [cx, y + 16], [cx - 5, y + 12], [cx, y + 8]], '#e8f8ff', 2));
      },
    },
  };

  const themeOf = (world) => THEMES[world] || THEMES[1];

  SH.artTiles = { themeOf };
  if (typeof module !== 'undefined') module.exports = SH.artTiles;
})(typeof globalThis !== 'undefined' ? globalThis : this);
