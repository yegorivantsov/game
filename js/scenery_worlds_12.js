'use strict';
// Backgrounds of worlds 12-15: clockwork tower, thorn castle, volcano, shadow citadel. The painter
// shape is described in js/scenery.js. Flat shapes only (no ink outlines); no Math.random.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const kit = typeof require !== 'undefined' ? require('./scenery_kit.js') : SH.sceneryKit;
  const { GROUND_Y: G, VIEW_W, VIEW_H, hash, mix, glow, poly, line, rect, disc, oval, puffs, curve, gradient, sky, band, ridge, specks, loop, floor } = kit;
  const PAINTERS = (SH.sceneryPainters = SH.sceneryPainters || {});
  const each = (n, fn) => {
    for (let i = 0; i < n; i++) fn(i);
  };

  // ---------- 12: inside the clockwork tower ----------

  // A toothed wheel with spokes, turned by `a`.
  function gear(ctx, x, y, r, teeth, a, color, hole) {
    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      for (const [k, d] of [[0, 1], [0.18, 1.14], [0.48, 1.14], [0.66, 1]]) {
        const at = a + ((i + k) * Math.PI * 2) / teeth;
        const [px, py] = [x + Math.cos(at) * r * d, y + Math.sin(at) * r * d];
        if (i === 0 && k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    disc(ctx, x, y, r * 0.72, hole);
    for (let i = 0; i < 5; i++) {
      const at = a + (i * Math.PI * 2) / 5;
      line(ctx, [[x, y], [x + Math.cos(at) * r * 0.76, y + Math.sin(at) * r * 0.76]], color, r * 0.12);
    }
    disc(ctx, x, y, r * 0.2, color);
    disc(ctx, x, y, r * 0.08, hole);
  }

  // [x, y, radius, teeth, turns per second]: neighbours turn against each other
  const GEARS = [[190, 520, 118, 16, 0.22], [345, 410, 70, 10, -0.37], [860, 170, 90, 13, -0.26], [985, 265, 54, 8, 0.43], [1340, 560, 150, 20, 0.16], [640, 640, 62, 9, -0.4]];
  const CLOCK = { x: 640, y: 250, r: 112 };

  PAINTERS[12] = {
    sky(ctx, { pal }) {
      sky(ctx, [[0, pal.sky[0]], [0.55, mix(pal.sky[1], pal.sky[0], 0.35)], [1, mix(pal.sky[2], pal.sky[0], 0.5)]]);
      glow(ctx, 640, 300, 520, pal.sunGlow, 0.22);
    },
    layers: [
      {
        fx: 0.12, fy: 0.12, period: 1600, q: 900,
        paint(ctx, { pal }) {
          for (let row = 0; row < 20; row++) {
            for (let i = 0; i < 17; i++) {
              const x = i * 100 + (row % 2) * 50 - 50;
              if (hash(i * 31 + row, 1201) < 0.55) rect(ctx, x + 4, row * 45 + 4, 92, 37, hash(row, i) < 0.5 ? 'rgba(20,12,6,0.22)' : 'rgba(255,200,130,0.06)');
              rect(ctx, x, row * 45, 3, 45, 'rgba(20,12,6,0.25)');
            }
            rect(ctx, 0, row * 45, 1600, 3, 'rgba(20,12,6,0.25)');
          }
          // arched windows onto the evening
          for (const [x, y] of [[190, 170], [1090, 620]]) {
            const glass = gradient(ctx, 0, y - 110, 0, y + 110, [[0, '#4a3a68'], [1, pal.sky[2]]]);
            disc(ctx, x, y - 60, 68, '#241a12');
            rect(ctx, x - 68, y - 60, 136, 176, '#241a12');
            disc(ctx, x, y - 60, 54, glass);
            rect(ctx, x - 54, y - 60, 108, 164, glass);
            line(ctx, [[x, y - 112], [x, y + 104]], '#241a12', 7);
            line(ctx, [[x - 54, y - 20], [x + 54, y - 20]], '#241a12', 7);
            line(ctx, [[x - 54, y + 44], [x + 54, y + 44]], '#241a12', 7);
          }
          // the great dial
          const { x, y, r } = CLOCK;
          disc(ctx, x, y, r + 22, '#4a3420');
          disc(ctx, x, y, r + 8, '#8a6430');
          disc(ctx, x, y, r, '#c8b084');
          for (let i = 0; i < 12; i++) {
            const a = (i * Math.PI) / 6;
            line(ctx, [[x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72], [x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9]], '#4a3420', i % 3 ? 4 : 10);
          }
        },
      },
      {
        fx: 0.36, fy: 0.24, period: 1600, q: 900,
        paint(ctx) {
          const pipe = (pts, w) => {
            line(ctx, pts, '#33241a', w);
            line(ctx, pts.map(([x, y]) => [x - w * 0.2, y - w * 0.2]), 'rgba(230,170,100,0.3)', w * 0.22);
          };
          pipe([[60, 0], [60, 900]], 34);
          pipe([[500, 0], [500, 900]], 22);
          pipe([[1180, 0], [1180, 900]], 40);
          pipe([[0, 760], [1600, 760]], 28);
          pipe([[500, 330], [760, 330], [760, 760]], 18);
          for (const [x, y, w] of [[60, 120, 50], [60, 560, 50], [500, 470, 36], [1180, 240, 58], [1180, 660, 58]]) {
            rect(ctx, x - w / 2, y, w, 18, '#4e3824');
            disc(ctx, x - w / 2 + 8, y + 9, 3, '#a8804a');
            disc(ctx, x + w / 2 - 8, y + 9, 3, '#a8804a');
          }
          disc(ctx, 760, 420, 28, '#4e3824');
          disc(ctx, 760, 420, 20, '#d8c8a0');
          line(ctx, [[760, 420], [772, 408]], '#8a2a1a', 3);
          for (let i = 0; i < 14; i++) oval(ctx, 1500, 40 + i * 24, i % 2 ? 5 : 9, 16, '#2c2016'); // a hanging chain
        },
      },
    ],
    live: {
      far(ctx, { t, camX, camY }) {
        const x = loop(CLOCK.x, -camX * 0.12, 1600);
        const y = loop(CLOCK.y, camY * 0.12, 900);
        for (const [a, len, w] of [[t * 0.6, 0.8, 6], [t * 0.05 + 2, 0.55, 9]]) line(ctx, [[x, y], [x + Math.cos(a) * CLOCK.r * len, y + Math.sin(a) * CLOCK.r * len]], '#3a2414', w);
        disc(ctx, x, y, 11, '#8a6430');
      },
      mid(ctx, { t, camX, camY }) {
        GEARS.forEach(([gx, gy, r, teeth, speed], i) => {
          const x = loop(gx, -camX * 0.36 + 200, 1600) - 140;
          const y = loop(gy, camY * 0.24 + 150, 1000) - 150;
          gear(ctx, x, y, r, teeth, t * speed * 2.4, i % 2 ? '#6c482a' : '#7e5c30', '#3c2c1e');
        });
        const px = loop(910, -camX * 0.36, 1600);
        const swing = Math.sin(t * 1.8) * 0.4;
        const [bx, by] = [px + Math.sin(swing) * 230, 330 + Math.cos(swing) * 230 + camY * 0.1];
        line(ctx, [[px, 330 + camY * 0.1], [bx, by]], '#8a6a3a', 7);
        disc(ctx, bx, by, 32, '#a87c34');
        disc(ctx, bx - 8, by - 8, 14, '#c89a48');
        each(6, (i) => {
          const age = (t * 0.4 + i / 6) % 1;
          disc(ctx, loop(520, -camX * 0.36, 1600) + age * 80 + Math.sin(i * 3) * 8, 470 - age * 120 + camY * 0.1, 8 + age * 26, `rgba(230,220,200,${(0.22 * (1 - age)).toFixed(3)})`);
        });
      },
    },
    ground(ctx, { pal }) {
      floor(ctx, 1600, pal.dirt[0], pal.dirt[1], pal.grass, 10);
      each(16, (i) => {
        const x = i * 100;
        rect(ctx, x + 2, G + 12, 96, 46, i % 2 ? '#54463a' : '#4a3e34');
        for (const [dx, dy] of [[10, 20], [88, 20], [10, 50], [88, 50]]) disc(ctx, x + dx, G + dy, 3.5, '#b89a64');
      });
      each(8, (i) => gear(ctx, i * 200 + 100, G + 112, 40, 10, i * 0.4, '#7e5c30', '#2c2018'));
    },
  };

  // ---------- 13: the castle in the thorns ----------

  function tower(ctx, x, base, w, h, body, roof, window) {
    rect(ctx, x - w / 2, base - h, w, h, body);
    poly(ctx, [[x - w * 0.7, base - h], [x, base - h - w * 1.25], [x + w * 0.7, base - h]], roof);
    line(ctx, [[x, base - h - w * 1.25], [x, base - h - w * 1.25 - 20]], body, 3);
    poly(ctx, [[x, base - h - w * 1.25 - 20], [x + 22, base - h - w * 1.25 - 15], [x, base - h - w * 1.25 - 9]], '#a8284e');
    for (let y = base - h + 22; y < base - 30; y += 52) {
      rect(ctx, x - 5, y, 10, 16, window);
      disc(ctx, x, y, 5, window);
    }
  }

  // A thorny cane: a thick curve with spikes along it and a rose or two.
  function cane(ctx, x0, y0, cx, cy, x1, y1, width, color, rose) {
    ctx.lineCap = 'round';
    curve(ctx, x0, y0, cx, cy, x1, y1, color, width);
    for (let i = 1; i < 10; i++) {
      const k = i / 10;
      const at = (a, b, c) => (1 - k) * (1 - k) * a + 2 * (1 - k) * k * b + k * k * c;
      const tx = 2 * (1 - k) * (cx - x0) + 2 * k * (x1 - cx);
      const ty = 2 * (1 - k) * (cy - y0) + 2 * k * (y1 - cy);
      const n = Math.hypot(tx, ty) || 1;
      const [px, py, s] = [at(x0, cx, x1), at(y0, cy, y1), i % 2 ? 1 : -1];
      poly(ctx, [[px - (tx / n) * 8, py - (ty / n) * 8], [px + (-ty / n) * s * (width * 0.5 + 13), py + (tx / n) * s * (width * 0.5 + 13)], [px + (tx / n) * 8, py + (ty / n) * 8]], color);
    }
    if (rose) {
      disc(ctx, x1, y1, 17, '#a02a50');
      disc(ctx, x1 - 3, y1 - 3, 10, '#c84068');
      disc(ctx, x1 - 4, y1 - 4, 4, '#8a1c3c');
    }
  }

  PAINTERS[13] = {
    sky(ctx, { pal }) {
      sky(ctx, [[0, pal.sky[0]], [0.45, pal.sky[1]], [0.78, pal.sky[2]], [1, pal.sky[1]]]);
      glow(ctx, 330, 420, 280, pal.sunGlow, 0.55);
      disc(ctx, 330, 420, 66, pal.sun);
      each(7, (i) => oval(ctx, hash(i, 1301) * VIEW_W, 90 + i * 44, 150 + hash(i, 1302) * 150, 9, 'rgba(60,8,40,0.4)'));
    },
    layers: [
      {
        fx: 0.1, fy: 0.07, period: 1600, y0: 120, y1: 680, base: '#3c1438',
        paint(ctx, { pal }) {
          ridge(ctx, { period: 1600, step: 200, y: 540, amp: 90, seed: 1303, fill: mix(pal.mountain, pal.sky[1], 0.3), bottom: 682, smooth: true });
          const body = '#43163e';
          const roof = '#2a0c2c';
          const lit = '#ffc870';
          tower(ctx, 760, 560, 56, 230, body, roof, lit);
          tower(ctx, 870, 560, 74, 310, body, roof, lit);
          tower(ctx, 1000, 560, 52, 200, body, roof, lit);
          tower(ctx, 1100, 560, 44, 150, body, roof, lit);
          tower(ctx, 650, 560, 40, 140, body, roof, lit);
          rect(ctx, 650, 470, 450, 100, body);
          each(19, (i) => rect(ctx, 652 + i * 24, 456, 13, 16, body));
          disc(ctx, 870, 540, 30, roof);
          rect(ctx, 840, 540, 60, 40, roof);
          ridge(ctx, { period: 1600, step: 160, y: 590, amp: 40, seed: 1304, fill: '#3c1438', bottom: 682, smooth: true });
        },
      },
      {
        fx: 0.38, fy: 0.12, period: 1600, y0: 200, y1: 690, base: '#140c16',
        paint(ctx) {
          const thorn = '#22141e';
          const green = '#1c2a20';
          cane(ctx, 0, 660, 40, 300, 250, 330, 24, thorn, true);
          cane(ctx, 120, 660, 300, 420, 190, 250, 16, green, false);
          cane(ctx, 330, 660, 500, 440, 660, 590, 20, thorn, true);
          cane(ctx, 620, 670, 560, 520, 470, 500, 12, green, true);
          cane(ctx, 1010, 660, 1180, 350, 1330, 470, 22, green, false);
          cane(ctx, 1260, 660, 1220, 380, 1090, 300, 18, thorn, true);
          cane(ctx, 1440, 660, 1520, 440, 1430, 380, 14, green, true);
          each(34, (i) => cane(ctx, i * 48, 668, i * 48 + 24, 590 + hash(i, 1305) * 40, i * 48 + 60 + hash(i, 1306) * 20, 640, 9, i % 2 ? thorn : green, false));
          rect(ctx, 0, 648, 1600, 44, '#140c16');
        },
      },
    ],
    live: {
      mid(ctx, { t, camX, camY }) {
        each(34, (i) => {
          const x = loop(hash(i, 1307) * 1400, t * (16 + hash(i, 1308) * 22) + Math.sin(t + i) * 30 - camX * 0.4);
          const y = loop(hash(i, 1309) * 780, t * (30 + hash(i, 1310) * 26) + camY * 0.3, 780);
          oval(ctx, x, y, 5.5, 2.5 + Math.abs(Math.sin(t * 3 + i)) * 2, 'rgba(255,120,160,0.75)', t * 1.5 + i);
        });
      },
    },
    ground(ctx, { pal }) {
      floor(ctx, 1600, pal.dirt[0], pal.dirt[1], pal.grass, 8);
      for (let row = 0; row < 3; row++) {
        for (let i = 0; i < 30; i++) {
          const x = i * 56 + (row % 2) * 28;
          oval(ctx, x + 20, G + 22 + row * 22, 24, 9, hash(i, row + 1311) < 0.5 ? '#5e3c46' : '#4e303a');
          oval(ctx, x + 16, G + 19 + row * 22, 12, 3, 'rgba(255,170,180,0.25)');
        }
      }
      each(13, (i) => {
        const x = i * 124 + hash(i, 1312) * 60;
        curve(ctx, x, G, x + 14, G - 16, x + 34, G - 3, '#2c4a26', 4);
        disc(ctx, x + 14, G - 9, 4.5, pal.flowers[i % 2]);
      });
    },
  };

  // ---------- 14: the erupting volcano ----------

  function volcano(ctx, x, apex, w, base, rock, shade) {
    poly(ctx, [[x - w, base], [x - w * 0.55, base - (base - apex) * 0.34], [x - w * 0.16, apex], [x + w * 0.16, apex], [x + w * 0.5, base - (base - apex) * 0.4], [x + w, base]], rock);
    poly(ctx, [[x + w * 0.16, apex], [x + w * 0.5, base - (base - apex) * 0.4], [x + w, base], [x + w * 0.3, base]], shade);
  }

  const CRATER = { x: 760, y: 220 };

  PAINTERS[14] = {
    sky(ctx, { pal }) {
      sky(ctx, [[0, pal.sky[0]], [0.5, pal.sky[1]], [0.82, mix(pal.sky[2], pal.sky[1], 0.35)], [1, pal.sky[1]]]);
      each(9, (i) => puffs(ctx, [[i * 160, 60 + hash(i, 1401) * 50, 60], [i * 160 + 70, 40 + hash(i, 1402) * 60, 80], [i * 160 + 140, 70, 55]], 'rgba(20,8,10,0.55)'));
    },
    layers: [
      {
        fx: 0.09, fy: 0.07, period: 1600, y0: 100, y1: 680, base: '#1a0a0c',
        paint(ctx) {
          const { x, y } = CRATER;
          glow(ctx, x, y, 190, '#ff5a10', 0.75);
          volcano(ctx, x, y, 470, 620, '#2e1418', '#1e0c10');
          oval(ctx, x, y + 2, 75, 13, '#ff8a2a');
          oval(ctx, x, y + 2, 46, 7, '#ffd060');
          ctx.lineCap = 'round';
          for (const pts of [[[x - 40, y + 6], [x - 70, y + 80], [x - 58, y + 140], [x - 120, y + 240], [x - 150, y + 330]], [[x + 20, y + 8], [x + 44, y + 110], [x + 30, y + 190], [x + 92, y + 300]], [[x - 58, y + 140], [x - 40, y + 220], [x - 52, y + 290]]]) {
            line(ctx, pts, '#a8321a', 13);
            line(ctx, pts, '#e8601c', 5);
          }
          volcano(ctx, 1380, 400, 260, 620, '#26101a', '#1a0a12');
          oval(ctx, 1380, 401, 40, 6, '#c8461a');
          ridge(ctx, { period: 1600, step: 100, y: 610, amp: 60, seed: 1403, fill: '#1a0a0c', bottom: 682 });
        },
      },
      {
        fx: 0.38, fy: 0.14, period: 1600, y0: 330, y1: 700, base: '#0c0506',
        paint(ctx) {
          each(19, (i) => {
            const x = i * 84 + hash(i, 1404) * 50;
            const h = 70 + hash(i, 1405) * hash(i, 1406) * 280;
            const w = 24 + h * 0.14;
            poly(ctx, [[x - w, 660], [x - w * 0.45, 640 - h * 0.7], [x - w * 0.1, 640 - h], [x + w * 0.25, 640 - h * 0.78], [x + w * 0.4, 640 - h * 0.86], [x + w, 660]], '#130809');
            poly(ctx, [[x - w * 0.1, 640 - h], [x - w * 0.45, 640 - h * 0.7], [x - w, 660], [x - w * 0.5, 660]], '#241012');
            if (i % 3 === 0) line(ctx, [[x, 640 - h * 0.6], [x + 8, 640 - h * 0.4], [x - 4, 640 - h * 0.22], [x + 10, 650]], '#8a2814', 3);
          });
          ridge(ctx, { period: 1600, step: 80, y: 656, amp: 30, seed: 1407, fill: '#0c0506', bottom: 702 });
          band(ctx, 636, 40, '#c83a14', 0.5);
        },
      },
    ],
    live: {
      sky(ctx, { t, camX, camY }) {
        const x = loop(CRATER.x, -camX * 0.09, 1600);
        const y = CRATER.y + camY * 0.07;
        glow(ctx, x, y, 240, '#ff7a20', 0.18 + 0.12 * Math.sin(t * 3));
        each(9, (i) => {
          const age = (t * 0.09 + i / 9) % 1;
          disc(ctx, x + age * 260 + Math.sin(i * 2.4) * 30, y - 20 - age * 220, 28 + age * 70, `rgba(70,44,48,${(0.55 * (1 - age)).toFixed(3)})`);
        });
      },
      far(ctx, { t, camX, camY }) {
        const x = loop(CRATER.x, -camX * 0.09, 1600);
        each(16, (i) => {
          const age = (t * (0.3 + hash(i, 1408) * 0.25) + hash(i, 1409)) % 1;
          const vx = (hash(i, 1410) - 0.5) * 380;
          const y = CRATER.y + camY * 0.07 - age * 420 + age * age * 520;
          rect(ctx, x + vx * age, y, 5, 5, `rgba(255,${120 + Math.floor(hash(i, 1411) * 100)},30,${(1 - age).toFixed(3)})`);
        });
      },
      mid(ctx, { t, camX }) {
        each(46, (i) => {
          const x = loop(hash(i, 1412) * 1400, Math.sin(t * 0.7 + i) * 26 - t * 14 - camX * 0.45);
          const y = loop(hash(i, 1413) * 780, t * (22 + hash(i, 1414) * 30), 780);
          rect(ctx, x, y, 3, 3, i % 4 ? 'rgba(180,160,165,0.6)' : 'rgba(255,140,50,0.8)');
        });
      },
    },
    ground(ctx, { pal }) {
      floor(ctx, 1600, pal.dirt[0], pal.dirt[1], '#5a4648', 12);
      each(16, (i) => {
        const x = i * 100 + hash(i, 1415) * 40;
        line(ctx, [[x, G + 24], [x + 16, G + 44], [x + 6, G + 62], [x + 30, G + 80], [x + 22, G + 108]], '#7a2412', 5);
        line(ctx, [[x + 16, G + 44], [x + 52, G + 38], [x + 70, G + 52]], '#6a1e10', 3);
        disc(ctx, x + 16, G + 44, 2.5, pal.grass);
        poly(ctx, [[x + 40, G], [x + 50, G - 9], [x + 66, G]], '#3a2426');
      });
    },
  };

  // ---------- 15: the shadow citadel, floating runes ----------

  function spire(ctx, x, base, w, h, color, edge) {
    poly(ctx, [[x - w, base], [x - w * 0.7, base - h * 0.72], [x - w * 1.1, base - h * 0.74], [x, base - h], [x + w * 1.1, base - h * 0.74], [x + w * 0.7, base - h * 0.72], [x + w, base]], color);
    line(ctx, [[x - w * 1.1, base - h * 0.74], [x, base - h]], edge, 2);
    for (let y = base - h * 0.66; y < base - 40; y += 58) poly(ctx, [[x - 4, y + 16], [x - 4, y + 4], [x, y - 4], [x + 4, y + 4], [x + 4, y + 16]], '#e070e0');
  }

  function rune(ctx, x, y, s, seed, color) {
    ctx.beginPath();
    ctx.arc(x, y, s, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    const at = (i) => [x + (Math.floor(hash(seed, i) * 3) - 1) * s * 0.5, y + (Math.floor(hash(seed, i + 20) * 3) - 1) * s * 0.55];
    ctx.moveTo(x, y - s * 0.6);
    for (let i = 1; i < 5; i++) ctx.lineTo(...at(i));
    ctx.lineTo(x, y + s * 0.6);
    ctx.stroke();
  }

  PAINTERS[15] = {
    sky(ctx, { pal }) {
      sky(ctx, [[0, pal.sky[0]], [0.42, pal.sky[1]], [0.72, pal.sky[2]], [0.86, '#c464b8'], [1, pal.sky[2]]]);
      specks(ctx, 70, 1501, 0, 0, VIEW_W, 300, 2, 'rgba(230,200,255,0.6)');
      glow(ctx, 930, 180, 230, pal.sunGlow, 0.85);
      disc(ctx, 930, 180, 78, '#ffc0f0');
      disc(ctx, 926, 176, 72, pal.sky[0]); // the eclipse
      each(14, (i) => {
        const a = (i * Math.PI) / 7 + hash(i, 1502) * 0.3;
        line(ctx, [[930 + Math.cos(a) * 86, 180 + Math.sin(a) * 86], [930 + Math.cos(a) * (120 + hash(i, 1503) * 70), 180 + Math.sin(a) * (120 + hash(i, 1503) * 70)]], 'rgba(255,150,230,0.3)', 3);
      });
    },
    layers: [
      {
        fx: 0.1, fy: 0.06, period: 1600, y0: 80, y1: 690, base: '#2c1250',
        paint(ctx, { pal }) {
          const stone = '#4a2474';
          const edge = pal.peak;
          for (const [x, w, h] of [[250, 26, 220], [320, 40, 340], [410, 30, 270], [480, 22, 190], [190, 18, 160], [1120, 24, 230], [1190, 34, 300], [1262, 20, 180]]) spire(ctx, x, 570, w, h, stone, edge);
          rect(ctx, 176, 500, 330, 90, stone);
          rect(ctx, 1096, 510, 186, 80, stone);
          curve(ctx, 506, 520, 800, 640, 1096, 530, stone, 12); // the hanging bridge
          for (let i = 1; i < 12; i++) line(ctx, [[506 + i * 49, 520 + Math.sin((i * Math.PI) / 12) * 58], [506 + i * 49, 545 + Math.sin((i * Math.PI) / 12) * 58]], stone, 3);
          ridge(ctx, { period: 1600, step: 100, y: 600, amp: 56, seed: 1504, fill: '#2c1250', bottom: 692 });
        },
      },
      {
        fx: 0.36, fy: 0.2, period: 1600, q: 900,
        paint(ctx) {
          for (const [x, y, w, h] of [[120, 180, 50, 130], [560, 420, 34, 80], [900, 130, 26, 60], [1330, 300, 62, 170], [330, 720, 44, 100], [1050, 690, 36, 76]]) {
            poly(ctx, [[x - w, y], [x - w * 0.3, y - h * 0.35], [x + w * 0.5, y - h * 0.2], [x + w, y + h * 0.12], [x + w * 0.2, y + h], [x - w * 0.5, y + h * 0.4]], '#24103e');
            poly(ctx, [[x - w, y], [x - w * 0.3, y - h * 0.35], [x + w * 0.5, y - h * 0.2], [x + w, y + h * 0.12], [x, y]], '#3c1c62');
            line(ctx, [[x - w * 0.2, y + h * 0.12], [x + w * 0.05, y + h * 0.3], [x - w * 0.06, y + h * 0.55]], '#c060e8', 3);
          }
        },
      },
    ],
    live: {
      far(ctx, { t }) {
        band(ctx, 500, 200, '#e070c8', 0.16 + 0.06 * Math.sin(t * 1.3));
      },
      mid(ctx, { t, camX, camY }) {
        each(13, (i) => {
          const x = loop(hash(i, 1505) * 1400, Math.sin(t * 0.4 + i) * 30 - camX * 0.45);
          const y = loop(130 + hash(i, 1506) * 640, camY * 0.3, 780) + Math.sin(t * 1.2 + i * 2) * 14;
          const pulse = 0.5 + 0.5 * Math.sin(t * 1.8 + i * 1.7);
          const size = 9 + hash(i, 1507) * 9;
          disc(ctx, x, y, size * 1.8, `rgba(190,110,255,${(0.06 + 0.08 * pulse).toFixed(3)})`);
          rune(ctx, x, y, size, 1508 + i, `rgba(214,170,255,${(0.3 + 0.45 * pulse).toFixed(3)})`);
        });
        each(30, (i) => {
          const age = (t * 0.06 + hash(i, 1509)) % 1;
          rect(ctx, loop(hash(i, 1510) * 1400, -camX * 0.5), VIEW_H - age * 700, 3, 3, `rgba(255,150,240,${(0.6 * (1 - age)).toFixed(3)})`);
        });
      },
    },
    ground(ctx, { pal }) {
      floor(ctx, 1600, pal.dirt[0], pal.dirt[1], '#8a5ab8', 8);
      each(16, (i) => {
        const x = i * 100;
        rect(ctx, x + 2, G + 12, 96, 44, i % 2 ? '#2c1e40' : '#342448');
        rune(ctx, x + 50, G + 34, 14, 1511 + i, pal.grass);
        line(ctx, [[x, G + 66], [x + 100, G + 66]], pal.grass, 2);
      });
    },
  };

  if (typeof module !== 'undefined') module.exports = PAINTERS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
