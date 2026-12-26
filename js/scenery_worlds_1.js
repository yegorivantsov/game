'use strict';
// Backgrounds of worlds 1-5: pine forest, marsh, lava cave, snowy mountains, desert. The painter shape is described
// in js/scenery.js. Flat shapes only (no ink outlines); no Math.random.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const kit = typeof require !== 'undefined' ? require('./scenery_kit.js') : SH.sceneryKit;
  const { GROUND_Y: G, VIEW_W, hash, mix, glow, poly, line, rect, disc, oval, puffs, curve, gradient, sky, band, ridge, specks, loop, floor } = kit;
  const PAINTERS = (SH.sceneryPainters = SH.sceneryPainters || {});
  const each = (n, fn) => {
    for (let i = 0; i < n; i++) fn(i);
  };

  // ---------- 1: pine forest at dusk, fireflies ----------

  // A pine as one jagged outline: `tiers` steps of branches up to the tip.
  function pine(ctx, x, base, h, w, fill, tiers = 4) {
    const pts = [];
    for (let i = 0; i < tiers; i++) {
      const y = base - (h * i) / (tiers + 0.6);
      const half = w * (1 - i / (tiers + 1));
      pts.push([x - half, y], [x - half * 0.42, y - h / (tiers + 1.6)]);
    }
    const left = pts.slice();
    pts.push([x, base - h]);
    for (let i = left.length - 1; i >= 0; i--) pts.push([2 * x - left[i][0], left[i][1]]);
    poly(ctx, pts, fill);
  }

  PAINTERS[1] = {
    sky(ctx, { pal }) {
      sky(ctx, [[0, '#1c1a48'], [0.4, pal.sky[0]], [0.62, pal.sky[1]], [0.85, pal.sky[2]]]);
      specks(ctx, 90, 101, 0, 0, VIEW_W, 260, 2, 'rgba(255,255,255,0.65)');
      glow(ctx, 940, 400, 230, pal.sunGlow, 0.75);
      disc(ctx, 940, 400, 52, pal.sun);
      each(5, (i) => oval(ctx, hash(i, 102) * VIEW_W, 120 + i * 46, 130 + hash(i, 103) * 120, 7, 'rgba(70,45,110,0.35)'));
    },
    layers: [
      {
        fx: 0.12, fy: 0.05, period: 1600, y0: 270, y1: 640, base: '#38406a',
        paint(ctx, { pal }) {
          const back = mix(pal.mountain, pal.sky[1], 0.35);
          each(44, (i) => pine(ctx, i * 36.4 + hash(i, 104) * 20, 545, 80 + hash(i, 105) * 150, 30, back, 3));
          rect(ctx, 0, 538, 1600, 30, back);
          band(ctx, 480, 90, pal.haze, 0.3);
          const front = mix(pal.mountain, '#1c2c4a', 0.55);
          each(34, (i) => pine(ctx, i * 47 + hash(i, 106) * 30, 600, 90 + hash(i, 107) * 120, 36, front, 3));
          rect(ctx, 0, 592, 1600, 50, '#38406a');
        },
      },
      {
        fx: 0.34, fy: 0.13, period: 1600, y0: 190, y1: 650, base: '#142a2a',
        paint(ctx, { pal }) {
          each(13, (i) => {
            const x = i * 123 + hash(i, 108) * 80;
            const h = 230 + hash(i, 109) * 200;
            const w = 60 + hash(i, 110) * 22;
            rect(ctx, x - 7, 560, 14, 60, pal.trunk);
            pine(ctx, x, 600, h, w, i % 2 ? pal.treeDark : mix(pal.treeDark, pal.treeLight, 0.55), 5);
            // the side the low sun catches
            poly(ctx, [[x, 600 - h], [x + w * 0.34, 600 - h * 0.62], [x, 600 - h * 0.66]], 'rgba(150,190,160,0.14)');
          });
          each(30, (i) => oval(ctx, i * 54 + hash(i, 111) * 40, 622, 36 + hash(i, 112) * 30, 22 + hash(i, 113) * 14, '#142a2a'));
          rect(ctx, 0, 620, 1600, 30, '#142a2a');
        },
      },
    ],
    live: {
      far(ctx, { t }) {
        each(3, (i) => oval(ctx, loop(i * 520, t * (6 + i * 3), 1900) - 100, 545 + i * 22, 300, 20, 'rgba(230,200,220,0.13)'));
      },
      mid(ctx, { t, camX, camY }) {
        each(34, (i) => {
          const x = loop(hash(i, 114) * 1400, Math.sin(t * 0.5 + i) * 40 - camX * 0.45);
          const y = 300 + hash(i, 115) * 290 + Math.sin(t * 1.1 + i * 2) * 18 + camY * 0.05;
          const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + hash(i, 116) * 6.28);
          disc(ctx, x, y, 7, `rgba(210,255,120,${(0.14 * pulse).toFixed(3)})`);
          disc(ctx, x, y, 2, `rgba(236,255,170,${(0.3 + 0.6 * pulse).toFixed(3)})`);
        });
      },
    },
    ground(ctx, { pal }) {
      floor(ctx, 1600, pal.dirt[0], pal.dirt[1], pal.grass, 13);
      each(130, (i) => {
        const x = i * 12.3 + hash(i, 117) * 8;
        poly(ctx, [[x - 4, G], [x + hash(i, 118) * 6 - 3, G - 7 - hash(i, 119) * 11], [x + 4, G]], pal.grass);
      });
      each(14, (i) => {
        const x = i * 114 + hash(i, 120) * 70;
        rect(ctx, x - 2, G + 3, 5, 12, '#e8dcc0');
        oval(ctx, x, G + 4, 9, 5, pal.flowers[i % 2]);
      });
      each(12, (i) => curve(ctx, i * 134 + 20, G + 13, i * 134 + 60, G + 60 + hash(i, 121) * 40, i * 134 + 30, G + 104, '#4a3022', 4));
      specks(ctx, 110, 122, 0, G + 28, 1600, 76, 5, 'rgba(160,140,125,0.45)');
    },
  };

  // ---------- 2: misty swamp, dead trees, frogs' eyes ----------

  function branch(ctx, x, y, angle, len, width, depth, seed, color) {
    const x1 = x + Math.cos(angle) * len;
    const y1 = y + Math.sin(angle) * len;
    curve(ctx, x, y, (x + x1) / 2 + (hash(seed, 1) - 0.5) * len * 0.6, (y + y1) / 2, x1, y1, color, width);
    if (depth <= 0) return;
    branch(ctx, x1, y1, angle - 0.5 - hash(seed, 2) * 0.6, len * 0.72, width * 0.62, depth - 1, seed * 3 + 1, color);
    branch(ctx, x1, y1, angle + 0.3 + hash(seed, 3) * 0.6, len * 0.66, width * 0.6, depth - 1, seed * 3 + 2, color);
  }

  PAINTERS[2] = {
    sky(ctx, { pal }) {
      sky(ctx, [[0, pal.sky[0]], [0.45, pal.sky[1]], [0.68, pal.sky[2]], [1, pal.sky[1]]]);
      glow(ctx, 930, 190, 200, pal.sunGlow, 0.6);
      disc(ctx, 930, 190, 44, 'rgba(244,246,220,0.75)');
      each(6, (i) => oval(ctx, hash(i, 201) * VIEW_W, 130 + i * 42, 200 + hash(i, 202) * 160, 12, 'rgba(225,235,215,0.22)'));
    },
    layers: [
      {
        fx: 0.1, fy: 0.04, period: 1600, y0: 300, y1: 650, base: '#3c5850',
        paint(ctx, { pal }) {
          const far = mix(pal.mountain, pal.sky[2], 0.5);
          const near = mix(pal.mountain, pal.sky[2], 0.25);
          for (const [n, color, size, seed] of [[30, far, 34, 203], [17, near, 46, 205]]) {
            each(n, (i) => {
              const x = i * (1600 / n) + hash(i, seed) * 40;
              const r = size * (0.6 + hash(i, seed + 1));
              puffs(ctx, [[x, 490 - r * 0.6, r], [x - r * 0.8, 494, r * 0.7], [x + r * 0.8, 496, r * 0.75]], color);
              rect(ctx, x - 3, 470, 6, 34, color);
            });
          }
          rect(ctx, 0, 500, 1600, 150, gradient(ctx, 0, 500, 0, 640, [[0, '#9db8a4'], [0.3, '#5c7c70'], [1, '#3c5850']]));
          each(90, (i) => rect(ctx, hash(i, 207) * 1560, 506 + hash(i, 208) * 120, 18 + hash(i, 209) * 60, 2, 'rgba(225,240,220,0.28)'));
          band(ctx, 460, 90, pal.haze, 0.55);
        },
      },
      {
        fx: 0.38, fy: 0.12, period: 1600, y0: 120, y1: 660, base: '#26341c',
        paint(ctx, { pal }) {
          const wood = '#2e3a30';
          ctx.lineCap = 'round';
          each(5, (i) => {
            const x = 90 + i * 320 + hash(i, 210) * 110;
            const h = 150 + hash(i, 211) * 130;
            poly(ctx, [[x - 30, 626], [x - 11, 600], [x - 9, 626 - h], [x + 9, 626 - h], [x + 13, 598], [x + 36, 626]], wood);
            branch(ctx, x, 628 - h, -Math.PI / 2 - 0.55, 70, 12, 2, 7 + i * 11, wood);
            branch(ctx, x, 640 - h, -Math.PI / 2 + 0.75, 62, 10, 2, 9 + i * 13, wood);
            each(5, (j) => {
              const mx = x - 62 + j * 30 + hash(i * 7 + j, 212) * 16;
              const my = 626 - h - 40 + hash(i * 7 + j, 213) * 50;
              curve(ctx, mx, my, mx + 5, my + 24, mx - 2, my + 34 + hash(j, 214) * 28, pal.treeLight, 4);
            });
          });
          each(10, (i) => {
            const x = i * 162 + hash(i, 215) * 90;
            each(7, (j) => {
              const rx = x + j * 9 - 27;
              const top = 560 + hash(i * 9 + j, 216) * 44;
              curve(ctx, rx, 640, rx - 4, 600, rx + (hash(j, i) - 0.5) * 18, top, pal.treeLight, 3);
              if (j % 3 === 1) oval(ctx, rx + (hash(j, i) - 0.5) * 16, top + 8, 4, 12, '#5a4426');
            });
          });
          each(16, (i) => oval(ctx, i * 100 + hash(i, 217) * 60, 634 + hash(i, 218) * 10, 34, 8, i % 3 ? pal.treeDark : pal.treeLight));
          rect(ctx, 0, 640, 1600, 22, '#26341c');
        },
      },
    ],
    live: {
      far(ctx, { t, camX }) {
        each(9, (i) => {
          if ((t * 0.55 + hash(i, 219)) % 1 > 0.9) return; // a blink
          const x = loop(hash(i, 220) * 1500, -camX * 0.1, 1500);
          const y = 528 + hash(i, 221) * 74;
          oval(ctx, x, y + 6, 20, 7, '#223a2c');
          for (const dx of [-7, 7]) {
            disc(ctx, x + dx, y, 6, '#223a2c');
            disc(ctx, x + dx, y - 1, 3.6, '#d8f45a');
            rect(ctx, x + dx - 1, y - 3, 2, 4, '#10200f');
          }
          rect(ctx, x - 22 - Math.sin(t * 2 + i) * 4, y + 13, 44 + Math.sin(t * 2 + i) * 8, 2, 'rgba(225,240,220,0.3)');
        });
      },
      mid(ctx, { t }) {
        each(4, (i) => oval(ctx, loop(i * 470, t * (9 + i * 4), 1900) - 150, 470 + i * 46, 310, 22 + i * 3, 'rgba(214,232,206,0.12)'));
      },
    },
    ground(ctx, { pal }) {
      floor(ctx, 1600, pal.dirt[0], pal.dirt[1], pal.grass, 10);
      each(16, (i) => {
        const x = i * 100 + hash(i, 222) * 50;
        oval(ctx, x + 30, G + 24 + hash(i, 223) * 40, 36 + hash(i, 224) * 30, 7, '#2c3a2a');
        oval(ctx, x + 22, G + 22 + hash(i, 223) * 40, 14, 2, 'rgba(200,230,200,0.35)');
        for (const dx of [-9, -3, 4, 10]) line(ctx, [[x + dx / 2, G], [x + dx, G - 9 - hash(i * 5 + dx, 225) * 14]], '#7a9a34', 3);
      });
      specks(ctx, 90, 226, 0, G + 16, 1600, 90, 4, 'rgba(20,24,12,0.5)');
    },
  };

  // ---------- 3: lava cave with stalactites ----------

  PAINTERS[3] = {
    sky(ctx, { pal }) {
      sky(ctx, [[0, pal.sky[0]], [0.55, '#2e100e'], [0.8, pal.sky[1]], [1, mix(pal.sky[2], pal.sky[1], 0.35)]]);
      each(60, (i) => oval(ctx, hash(i, 301) * VIEW_W, hash(i, 302) * 620, 20 + hash(i, 303) * 60, 14 + hash(i, 304) * 30, 'rgba(10,3,4,0.28)', hash(i, 305) * 3));
    },
    layers: [
      {
        fx: 0.14, fy: 0.07, period: 1600, y0: -200, y1: 720, base: '#2a1012',
        paint(ctx) {
          each(6, (i) => {
            const x = 90 + i * 266 + hash(i, 306) * 90;
            const w = 56 + hash(i, 307) * 56;
            const waist = 250 + hash(i, 308) * 200;
            poly(ctx, [[x - w, -200], [x - w * 0.55, waist - 150], [x - w * 0.34, waist], [x - w * 0.7, waist + 170], [x - w * 1.3, 720], [x + w * 1.3, 720], [x + w * 0.6, waist + 150], [x + w * 0.3, waist], [x + w * 0.62, waist - 170], [x + w, -200]], '#35151a');
            poly(ctx, [[x - w * 0.55, waist - 150], [x - w * 0.34, waist], [x - w * 0.7, waist + 170], [x - w * 0.42, waist + 40], [x - w * 0.1, waist - 20]], '#4a1f1e');
            line(ctx, [[x, waist - 90], [x + 10, waist - 30], [x - 6, waist + 20], [x + 8, waist + 96]], 'rgba(255,120,40,0.35)', 3);
          });
        },
      },
      {
        fx: 0.36, fy: 0.06, period: 1600, y0: -200, y1: 720, base: '#180a0c',
        paint(ctx, { pal }) {
          const rock = '#1a0a0d';
          rect(ctx, 0, -200, 1600, 214, rock);
          ridge(ctx, { period: 1600, step: 80, y: 40, amp: -46, seed: 309, fill: rock, bottom: -20 });
          each(20, (i) => {
            const x = i * 80 + hash(i, 310) * 46;
            const len = 40 + hash(i, 311) * hash(i, 312) * 260;
            const w = 16 + len * 0.1;
            poly(ctx, [[x - w, 8], [x - w * 0.3, len * 0.55], [x, len + 26], [x + w * 0.24, len * 0.5], [x + w, 8]], rock);
            poly(ctx, [[x - w * 0.6, 30], [x - w * 0.2, len * 0.55], [x - w * 0.14, 34]], '#3c1c1c');
          });
          each(15, (i) => {
            const x = i * 108 + hash(i, 313) * 70;
            const len = 40 + hash(i, 314) * 130;
            const w = 24 + len * 0.16;
            poly(ctx, [[x - w, 660], [x - w * 0.3, 640 - len * 0.6], [x + 2, 640 - len], [x + w * 0.4, 640 - len * 0.5], [x + w, 660]], '#220e10');
            line(ctx, [[x + 2, 640 - len], [x + w * 0.4, 640 - len * 0.5]], 'rgba(255,110,40,0.3)', 3);
          });
          rect(ctx, 0, 642, 1600, 78, '#180a0c');
          band(ctx, 610, 90, pal.sky[2], 0.3);
        },
      },
    ],
    live: {
      far(ctx, { t }) {
        rect(ctx, -20, 612, 1320, 128, `rgba(255,90,20,${(0.09 + 0.04 * Math.sin(t * 1.7)).toFixed(3)})`);
      },
      mid(ctx, { t, camX }) {
        each(52, (i) => {
          const age = (t * (0.04 + hash(i, 315) * 0.07) + hash(i, 316)) % 1;
          const x = loop(hash(i, 317) * 1400, Math.sin(t + i) * 16 - camX * 0.4);
          rect(ctx, x, 740 - age * 700, 3, 3 + 3 * (1 - age), `rgba(255,${150 + Math.floor(hash(i, 318) * 80)},60,${(0.7 * (1 - age)).toFixed(3)})`);
        });
      },
    },
    ground(ctx, { pal }) {
      floor(ctx, 1600, pal.dirt[0], pal.dirt[1], '#8c8c9c', 9);
      each(17, (i) => {
        const x = i * 94 + hash(i, 319) * 40;
        line(ctx, [[x, G + 24], [x + 12, G + 40], [x - 4, G + 58], [x + 20, G + 84]], '#9a4a22', 3);
        line(ctx, [[x + 12, G + 40], [x + 40, G + 50]], '#7a3a1c', 2);
        oval(ctx, x + 50, G + 22 + hash(i, 320) * 50, 18, 7, '#2a1a1c');
        oval(ctx, x + 52, G + 4, 7, 3, pal.grass); // a cinder
      });
    },
  };

  // ---------- 4: snowy mountains under an aurora ----------

  function peak(ctx, x, base, h, w) {
    const top = base - h;
    poly(ctx, [[x - w, base], [x, top], [x + w, base]], '#6d8fbe');
    poly(ctx, [[x, top], [x + w, base], [x + w * 0.16, base], [x - w * 0.06, top + h * 0.5]], '#46679a');
    const cap = h * 0.36;
    const side = (w * cap) / h;
    poly(ctx, [[x - side, top + cap], [x, top], [x + side, top + cap], [x + side * 0.55, top + cap * 0.76], [x + side * 0.2, top + cap * 1.12], [x - side * 0.2, top + cap * 0.8], [x - side * 0.6, top + cap * 1.05]], '#f4f9ff');
    poly(ctx, [[x, top], [x + side, top + cap], [x + side * 0.55, top + cap * 0.76], [x + side * 0.2, top + cap * 1.12], [x - side * 0.04, top + cap * 0.5]], '#c3d8f0');
  }

  function snowPine(ctx, x, base, h, fill) {
    for (let i = 0; i < 3; i++) {
      const y = base - (h * i) / 3.6;
      const w = h * (0.28 - i * 0.055);
      poly(ctx, [[x - w, y], [x, y - h / 2.4], [x + w, y]], fill);
      poly(ctx, [[x - w * 0.45, y - h / 4.4], [x, y - h / 2.4], [x + w * 0.45, y - h / 4.4], [x, y - h / 3.6]], '#f2f8ff');
    }
  }

  PAINTERS[4] = {
    sky(ctx, { pal }) {
      sky(ctx, [[0, pal.sky[0]], [0.4, pal.sky[1]], [0.78, pal.sky[2]]]);
      specks(ctx, 110, 401, 0, 0, VIEW_W, 300, 2, 'rgba(255,255,255,0.75)');
      disc(ctx, 1090, 120, 30, '#f4f8ff');
      glow(ctx, 1090, 120, 110, pal.sunGlow, 0.45);
    },
    layers: [
      {
        fx: 0.11, fy: 0.05, period: 1600, y0: 180, y1: 650, base: '#8aaad0',
        paint(ctx) {
          each(5, (i) => peak(ctx, 150 + i * 320 + hash(i, 402) * 70, 590, 250 + hash(i, 403) * 160, 230 + hash(i, 404) * 60));
          band(ctx, 500, 130, '#dcecf6', 0.75);
          ridge(ctx, { period: 1600, step: 100, y: 590, amp: 70, seed: 405, fill: '#8aaad0', bottom: 652 });
        },
      },
      {
        fx: 0.34, fy: 0.13, period: 1600, y0: 380, y1: 660, base: '#b4cce6',
        paint(ctx, { pal }) {
          ridge(ctx, { period: 1600, step: 200, y: 560, amp: 90, seed: 406, fill: '#cfe0f2', bottom: 662, smooth: true });
          each(26, (i) => snowPine(ctx, i * 61 + hash(i, 407) * 40, 560 + hash(i, 408) * 30, 60 + hash(i, 409) * 90, i % 2 ? pal.treeDark : pal.treeLight));
          ridge(ctx, { period: 1600, step: 160, y: 630, amp: 56, seed: 410, fill: '#b4cce6', bottom: 662, smooth: true });
        },
      },
    ],
    live: {
      sky(ctx, { t }) {
        const ribbons = [['rgba(60,255,170,', 130, 150, 0.13], ['rgba(80,220,255,', 200, 110, 0.1], ['rgba(190,110,255,', 90, 100, 0.09]];
        ribbons.forEach(([color, y, h, alpha], r) => {
          const wave = (x) => y + Math.sin(x / 190 + t * 0.35 + r * 2) * 44 + Math.sin(x / 67 - t * 0.5 + r) * 13;
          // a curtain fading upward: a tall faint band with a brighter hem inside it
          for (const [top, bottom] of [[-0.5, 0.45], [0.05, 0.4]]) {
            const pts = [];
            for (let x = -40; x <= 1320; x += 40) pts.push([x, wave(x) + h * top]);
            for (let x = 1320; x >= -40; x -= 40) pts.push([x, wave(x) + h * bottom]);
            poly(ctx, pts, `${color}${alpha})`);
          }
          for (let i = 0; i < 16; i++) {
            const x = i * 84 + r * 27 + Math.sin(t * 0.7 + i) * 14;
            rect(ctx, x, wave(x) - h * 0.5, 9, h * 0.75, `${color}${(0.07 + 0.06 * Math.sin(t * 1.6 + i * 1.3 + r)).toFixed(3)})`);
          }
        });
      },
      mid(ctx, { t, camX, camY }) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        each(90, (i) => {
          const x = loop(hash(i, 411) * 1400, Math.sin(t * 0.8 + i) * 24 - camX * 0.5);
          const y = loop(hash(i, 412) * 800, t * (26 + hash(i, 413) * 46) + camY * 0.4, 800) + 20;
          const r = 1.2 + hash(i, 414) * 2;
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, Math.PI * 2);
        });
        ctx.fill();
      },
    },
    ground(ctx, { pal }) {
      floor(ctx, 1600, pal.dirt[0], pal.dirt[1], pal.grass, 16);
      each(40, (i) => oval(ctx, i * 40 + hash(i, 415) * 20, G + 14, 16 + hash(i, 416) * 14, 7, pal.grass));
      each(22, (i) => oval(ctx, i * 73 + hash(i, 417) * 40, G + 2, 20 + hash(i, 418) * 20, 7, '#ffffff'));
      each(18, (i) => {
        const x = i * 89 + hash(i, 419) * 50;
        const y = G + 40 + hash(i, 420) * 50;
        poly(ctx, [[x, y], [x + 18, y - 9], [x + 34, y + 2], [x + 16, y + 10]], '#b8cce0');
      });
    },
  };

  // ---------- 5: desert, pyramids, a heavy sun ----------

  function pyramid(ctx, x, base, h) {
    const w = h * 0.95;
    poly(ctx, [[x - w, base], [x, base - h], [x + w * 0.25, base]], '#eab45c');
    poly(ctx, [[x + w * 0.25, base], [x, base - h], [x + w, base - 8]], '#b06c34');
    for (let i = 1; i < 6; i++) {
      const k = i / 6;
      line(ctx, [[x - w * k, base - h * (1 - k)], [x + w * 0.25 * k, base - h * (1 - k)]], 'rgba(130,80,30,0.25)', 2);
    }
  }

  function palm(ctx, x, base, h, lean, trunk, leaf) {
    curve(ctx, x, base, x + lean * 0.2, base - h * 0.6, x + lean, base - h, trunk, 12);
    const [tx, ty] = [x + lean, base - h];
    for (const [dx, dy] of [[-70, 18], [-54, -28], [-8, -48], [46, -34], [72, 12]]) {
      poly(ctx, [[tx, ty], [tx + dx * 0.55, ty + dy - 16], [tx + dx, ty + dy + 8], [tx + dx * 0.5, ty + dy + 2]], leaf);
    }
    disc(ctx, tx - 5, ty + 5, 6, '#7a4a20');
    disc(ctx, tx + 6, ty + 6, 6, '#7a4a20');
  }

  PAINTERS[5] = {
    sky(ctx, { pal }) {
      sky(ctx, [[0, pal.sky[0]], [0.45, pal.sky[1]], [0.78, pal.sky[2]]]);
      glow(ctx, 900, 230, 320, pal.sunGlow, 0.8);
      for (const r of [150, 118]) disc(ctx, 900, 230, r, 'rgba(255,246,190,0.16)');
      disc(ctx, 900, 230, 88, pal.sun);
      each(4, (i) => oval(ctx, hash(i, 501) * VIEW_W, 260 + i * 34, 220, 5, 'rgba(216,110,40,0.3)'));
    },
    layers: [
      {
        fx: 0.09, fy: 0.05, period: 1600, y0: 260, y1: 660, base: '#d8903e',
        paint(ctx) {
          ridge(ctx, { period: 1600, step: 200, y: 540, amp: 46, seed: 502, fill: '#e8a850', bottom: 662, smooth: true });
          pyramid(ctx, 300, 556, 210);
          pyramid(ctx, 540, 552, 128);
          pyramid(ctx, 1160, 562, 270);
          ridge(ctx, { period: 1600, step: 160, y: 590, amp: 56, seed: 503, fill: '#d8903e', bottom: 662, smooth: true });
        },
      },
      {
        fx: 0.36, fy: 0.14, period: 1600, y0: 300, y1: 690, base: '#96501f',
        paint(ctx, { pal }) {
          ridge(ctx, { period: 1600, step: 320, y: 590, amp: 80, seed: 504, fill: '#bc6e2c', bottom: 692, smooth: true });
          palm(ctx, 210, 600, 170, 36, '#8a5a2c', pal.treeDark);
          palm(ctx, 262, 604, 120, 58, '#8a5a2c', pal.treeLight);
          palm(ctx, 1010, 596, 190, -44, '#8a5a2c', pal.treeDark);
          for (const [x, h] of [[640, 96], [720, 62], [1380, 110]]) {
            line(ctx, [[x, 610], [x, 610 - h]], pal.treeDark, 18);
            line(ctx, [[x - 4, 610 - h * 0.5], [x - 26, 610 - h * 0.5], [x - 26, 610 - h * 0.82]], pal.treeDark, 11);
            line(ctx, [[x + 4, 610 - h * 0.36], [x + 24, 610 - h * 0.36], [x + 24, 610 - h * 0.64]], pal.treeDark, 11);
          }
          poly(ctx, [[828, 620], [846, 470], [860, 448], [872, 472], [886, 620]], '#8a4c22');
          poly(ctx, [[860, 448], [872, 472], [886, 620], [866, 620]], '#6e3a18');
          poly(ctx, [[900, 622], [918, 590], [972, 598], [976, 624]], '#8a4c22');
          ridge(ctx, { period: 1600, step: 200, y: 646, amp: 50, seed: 505, fill: '#96501f', bottom: 692, smooth: true });
        },
      },
    ],
    live: {
      sky(ctx, { t }) {
        const r = 100 + ((t * 14) % 70);
        ctx.beginPath();
        ctx.arc(900, 230, r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255,248,200,${(0.3 * (1 - (r - 100) / 70)).toFixed(3)})`;
        ctx.lineWidth = 6;
        ctx.stroke();
        each(3, (i) => {
          const x = 420 + i * 130 + Math.cos(t * 0.4 + i * 2) * 110;
          const y = 190 + i * 24 + Math.sin(t * 0.4 + i * 2) * 34;
          const flap = Math.sin(t * 3 + i) * 5;
          line(ctx, [[x - 18, y - flap], [x - 8, y - 5], [x, y], [x + 8, y - 5], [x + 18, y - flap]], '#6a3416', 3);
        });
      },
      mid(ctx, { t, camX }) {
        each(28, (i) => {
          const x = loop(hash(i, 506) * 1500, t * (90 + hash(i, 507) * 120) - camX * 0.6, 1500) - 60;
          const y = 470 + hash(i, 508) * 170 + Math.sin(t * 2 + i) * 6;
          rect(ctx, x, y, 30 + hash(i, 509) * 60, 2, 'rgba(255,230,160,0.4)');
        });
      },
    },
    ground(ctx, { pal }) {
      floor(ctx, 1600, pal.dirt[0], pal.dirt[1], pal.grass, 12);
      each(26, (i) => curve(ctx, i * 62, G + 30 + (i % 3) * 22, i * 62 + 30, G + 20 + (i % 3) * 22, i * 62 + 56, G + 30 + (i % 3) * 22, 'rgba(120,76,36,0.5)', 3));
      each(9, (i) => {
        const x = i * 178 + hash(i, 510) * 90;
        oval(ctx, x, G + 3, 34, 7, pal.grass);
        oval(ctx, x + 70, G + 52 + hash(i, 511) * 30, 9, 6, '#f4e8c8'); // a bleached bone or two
        line(ctx, [[x + 76, G + 54 + hash(i, 511) * 30], [x + 100, G + 58 + hash(i, 511) * 30]], '#f4e8c8', 4);
      });
      specks(ctx, 120, 512, 0, G + 18, 1600, 90, 3, 'rgba(100,64,28,0.45)');
    },
  };

  if (typeof module !== 'undefined') module.exports = PAINTERS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
