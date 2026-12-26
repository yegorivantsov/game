'use strict';
// Backgrounds of worlds 9-11: jungle temple, coral reef, cloud kingdom. The painter shape is described
// in js/scenery.js. Flat shapes only (no ink outlines); no Math.random.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const kit = typeof require !== 'undefined' ? require('./scenery_kit.js') : SH.sceneryKit;
  const { GROUND_Y: G, hash, mix, glow, poly, line, rect, disc, oval, puffs, curve, gradient, sky, band, ridge, specks, loop, floor } = kit;
  const PAINTERS = (SH.sceneryPainters = SH.sceneryPainters || {});
  const each = (n, fn) => {
    for (let i = 0; i < n; i++) fn(i);
  };

  // ---------- 9: jungle temple and waterfalls ----------

  function temple(ctx, x, base, s, stone, shade, dark) {
    for (let i = 0; i < 5; i++) {
      const w = (190 - i * 32) * s;
      const y = base - (i + 1) * 46 * s;
      rect(ctx, x - w, y, w * 2, 46 * s + 1, stone);
      rect(ctx, x + w * 0.35, y, w * 0.65, 46 * s + 1, shade);
      rect(ctx, x - w - 6, y, w * 2 + 12, 7 * s, dark);
    }
    poly(ctx, [[x - 34 * s, base], [x - 18 * s, base - 230 * s], [x + 18 * s, base - 230 * s], [x + 34 * s, base]], shade);
    for (let i = 1; i < 12; i++) line(ctx, [[x - (34 - i * 1.3) * s, base - i * 19 * s], [x + (34 - i * 1.3) * s, base - i * 19 * s]], dark, 2);
    rect(ctx, x - 34 * s, base - 284 * s, 68 * s, 54 * s, stone);
    rect(ctx, x - 42 * s, base - 292 * s, 84 * s, 10 * s, dark);
    rect(ctx, x - 12 * s, base - 266 * s, 24 * s, 36 * s, dark);
  }

  function leaf(ctx, x, y, len, turn, fill, vein) {
    const dx = Math.cos(turn);
    const dy = Math.sin(turn);
    oval(ctx, x + dx * len * 0.5, y + dy * len * 0.5, len * 0.5, len * 0.2, fill, turn);
    line(ctx, [[x, y], [x + dx * len * 0.9, y + dy * len * 0.9]], vein, 2);
  }

  // The waterfalls pour off these cliffs of the far layer: x, top, width.
  const FALLS = [[105, 300, 54], [900, 330, 40]];

  PAINTERS[9] = {
    sky(ctx, { pal }) {
      sky(ctx, [[0, pal.sky[0]], [0.4, pal.sky[1]], [0.75, pal.sky[2]]]);
      glow(ctx, 760, 180, 300, pal.sunGlow, 0.8);
      disc(ctx, 760, 180, 40, pal.sun);
      each(4, (i) => poly(ctx, [[700 + i * 50, 120], [724 + i * 50, 120], [520 + i * 190, 720], [440 + i * 190, 720]], 'rgba(255,250,190,0.07)'));
    },
    layers: [
      {
        fx: 0.11, fy: 0.06, period: 1600, y0: 180, y1: 660, base: '#3e7a4c',
        paint(ctx, { pal }) {
          const cliff = mix('#5a7a48', pal.sky[1], 0.3);
          for (const [x, top, w] of FALLS) {
            poly(ctx, [[x - w * 2, 660], [x - w * 1.2, top + 24], [x - w * 0.6, top - 6], [x + w * 0.7, top - 2], [x + w * 1.4, top + 40], [x + w * 2.2, 660]], cliff);
            puffs(ctx, [[x - w * 1.2, top + 20, 26], [x - w * 0.7, top, 22], [x + w, top + 6, 28], [x + w * 1.5, top + 34, 20]], '#4a8a48');
          }
          temple(ctx, 470, 560, 1, mix(pal.mountain, pal.sky[2], 0.3), mix(pal.mountain, pal.sky[0], 0.35), mix(pal.mountain, pal.sky[0], 0.6));
          temple(ctx, 1280, 560, 0.66, mix(pal.mountain, pal.sky[2], 0.45), mix(pal.mountain, pal.sky[1], 0.4), mix(pal.mountain, pal.sky[0], 0.45));
          each(34, (i) => puffs(ctx, [[i * 48 + hash(i, 901) * 20, 572 - hash(i, 902) * 30, 30 + hash(i, 903) * 22], [i * 48 + 26, 584, 26]], i % 2 ? '#3e7a4c' : '#4a8a52'));
          rect(ctx, 0, 582, 1600, 80, '#3e7a4c');
          band(ctx, 500, 110, pal.haze, 0.3);
        },
      },
      {
        fx: 0.38, fy: 0.08, period: 1600, y0: -160, y1: 690, base: '#0f3020',
        paint(ctx, { pal }) {
          const bark = '#28301c';
          for (const x of [70, 790]) {
            poly(ctx, [[x - 70, 690], [x - 30, 590], [x - 26, -160], [x + 30, -160], [x + 34, 580], [x + 84, 690]], bark);
            line(ctx, [[x - 6, -160], [x + 2, 260], [x - 8, 640]], '#3c4426', 8);
          }
          for (const [x, h] of [[360, 130], [430, 70], [1180, 170]]) {
            rect(ctx, x - 20, 630 - h, 40, h, '#8a805a');
            rect(ctx, x + 6, 630 - h, 14, h, '#6c6446');
            rect(ctx, x - 28, 630 - h - 14, 56, 15, '#8a805a');
            curve(ctx, x - 26, 630 - h - 8, x + 30, 630 - h * 0.5, x - 14, 626, pal.treeDark, 7);
          }
          each(18, (i) => {
            const x = i * 90 + hash(i, 904) * 50;
            each(4, (j) => leaf(ctx, x, 646, 66 + hash(i * 4 + j, 905) * 50, -2.7 + j * 0.75 + hash(i, j) * 0.3, j % 2 ? pal.treeDark : mix(pal.treeDark, pal.treeLight, 0.5), '#3c7a3a'));
          });
          rect(ctx, 0, 644, 1600, 48, '#0f3020');
          // the canopy overhead, with vines
          rect(ctx, 0, -160, 1600, 172, '#123a22');
          each(40, (i) => puffs(ctx, [[i * 40 + hash(i, 906) * 20, 8 + hash(i, 907) * 34, 28 + hash(i, 908) * 16]], '#123a22'));
          each(26, (i) => leaf(ctx, i * 62 + hash(i, 909) * 30, 26, 46 + hash(i, 910) * 34, 1 + hash(i, 911) * 1.1, pal.treeDark, pal.treeLight));
          each(9, (i) => {
            const x = 40 + i * 178 + hash(i, 912) * 80;
            const len = 80 + hash(i, 913) * 190;
            curve(ctx, x, 20, x + 30, len * 0.6, x + 4, len, '#1c5028', 4);
            each(4, (j) => leaf(ctx, x + 12 - j, 40 + j * len * 0.2, 18, j % 2 ? 0.5 : 2.6, '#2a7036', '#1c5028'));
          });
        },
      },
    ],
    live: {
      far(ctx, { t, camX, camY }) {
        for (const [fx, top, w] of FALLS) {
          const x = loop(fx, -camX * 0.11, 1600);
          const y = top + camY * 0.06;
          rect(ctx, x - w / 2, y, w, 590 - top, gradient(ctx, 0, y, 0, y + 590 - top, [[0, 'rgba(235,252,255,0.9)'], [1, 'rgba(180,230,235,0.55)']]));
          for (let i = 0; i < 16; i++) {
            const sy = y + ((t * 190 + hash(i, 914) * 260) % (570 - top));
            rect(ctx, x - w / 2 + 4 + hash(i, 915) * (w - 12), sy, 3, 22, 'rgba(255,255,255,0.85)');
          }
          puffs(ctx, [[x - w * 0.6, y + 590 - top, 20 + Math.sin(t * 6) * 3], [x, y + 586 - top, 26 + Math.sin(t * 5 + 2) * 3], [x + w * 0.6, y + 592 - top, 19 + Math.sin(t * 7 + 4) * 3]], 'rgba(235,252,255,0.6)');
        }
      },
      mid(ctx, { t, camX, camY }) {
        each(6, (i) => {
          const x = loop(hash(i, 916) * 1400, Math.sin(t * 0.7 + i) * 90 + t * 12 - camX * 0.4);
          const y = 260 + hash(i, 917) * 260 + Math.sin(t * 1.9 + i * 3) * 30 + camY * 0.08;
          const open = 2 + Math.abs(Math.sin(t * 11 + i)) * 7;
          oval(ctx, x - open * 0.6, y, open * 0.7, 6, pal9(i), -0.5);
          oval(ctx, x + open * 0.6, y, open * 0.7, 6, pal9(i), 0.5);
        });
      },
    },
    ground(ctx, { pal }) {
      floor(ctx, 1600, pal.dirt[0], pal.dirt[1], pal.grass, 8);
      each(20, (i) => {
        const x = i * 80;
        rect(ctx, x + 3, G + 9, 74, 22, '#8a805a');
        rect(ctx, x + 3, G + 9, 74, 4, '#a89c70');
        curve(ctx, x + 18 + hash(i, 918) * 30, G + 9, x + 30, G + 24, x + 46, G + 29, '#4a6a2a', 3);
        leaf(ctx, x + hash(i, 919) * 60, G + 2, 26, -2.4 + hash(i, 920) * 1.8, pal.grass, '#3a7a20');
      });
      specks(ctx, 80, 921, 0, G + 42, 1600, 66, 5, 'rgba(160,144,112,0.5)');
    },
  };
  const pal9 = (i) => (i % 2 ? '#ff8a4a' : '#ff6ab0');

  // ---------- 10: the coral reef under water ----------

  function branching(ctx, x, y, angle, len, width, depth, color) {
    const x1 = x + Math.cos(angle) * len;
    const y1 = y + Math.sin(angle) * len;
    ctx.lineCap = 'round';
    line(ctx, [[x, y], [x1, y1]], color, width);
    if (depth <= 0) return;
    branching(ctx, x1, y1, angle - 0.5, len * 0.76, width * 0.74, depth - 1, color);
    branching(ctx, x1, y1, angle + 0.45, len * 0.7, width * 0.74, depth - 1, color);
  }

  function fan(ctx, x, y, r, color) {
    for (let i = 0; i <= 9; i++) {
      const a = Math.PI * (1.12 + (i * 0.76) / 9);
      curve(ctx, x, y, x + Math.cos(a) * r * 0.5 + 6, y + Math.sin(a) * r * 0.6, x + Math.cos(a) * r, y + Math.sin(a) * r, color, 4);
    }
    for (const k of [0.55, 0.85]) {
      ctx.beginPath();
      ctx.arc(x, y, r * k, Math.PI * 1.12, Math.PI * 1.88);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function kelp(ctx, x, base, h, sway, color) {
    ctx.lineCap = 'round';
    curve(ctx, x, base, x - sway, base - h * 0.5, x + sway * 0.6, base - h, color, 7);
    for (let i = 1; i < 6; i++) {
      const y = base - (h * i) / 6;
      oval(ctx, x + Math.sin(i * 1.7) * sway * 0.4 + (i % 2 ? 9 : -9), y, 13, 5, color, i % 2 ? -0.6 : 0.6);
    }
  }

  PAINTERS[10] = {
    sky(ctx, { pal }) {
      sky(ctx, [[0, pal.sky[2]], [0.3, pal.sky[1]], [0.85, pal.sky[0]]]);
      each(9, (i) => oval(ctx, i * 160 + hash(i, 1001) * 60, 14, 90, 8, 'rgba(220,255,250,0.3)'));
    },
    layers: [
      {
        fx: 0.12, fy: 0.08, period: 1600, y0: 180, y1: 690, base: '#0a3c56',
        paint(ctx) {
          const rock = '#11546e';
          for (const [x, w, h] of [[250, 190, 260], [820, 130, 150], [1330, 210, 320]]) {
            poly(ctx, [[x - w, 660], [x - w * 0.85, 660 - h * 0.8], [x - w * 0.4, 660 - h], [x + w * 0.3, 660 - h * 0.94], [x + w * 0.8, 660 - h * 0.6], [x + w, 660]], rock);
            oval(ctx, x - w * 0.1, 662, w * 0.34, h * 0.56, '#0e6076'); // the arch you can swim through
          }
          each(24, (i) => kelp(ctx, i * 67 + hash(i, 1002) * 40, 660, 100 + hash(i, 1003) * 200, 22, '#14606a'));
          ridge(ctx, { period: 1600, step: 160, y: 648, amp: 40, seed: 1004, fill: '#0a3c56', bottom: 692, smooth: true });
        },
      },
      {
        fx: 0.38, fy: 0.16, period: 1600, y0: 380, y1: 700, base: '#1d4a58',
        paint(ctx) {
          const water = '#135a72';
          const pink = mix('#f06a90', water, 0.3);
          const orange = mix('#f0904a', water, 0.3);
          const violet = mix('#a46ad8', water, 0.25);
          const yellow = mix('#e8d060', water, 0.35);
          each(5, (i) => {
            const x = 60 + i * 330 + hash(i, 1005) * 90;
            branching(ctx, x, 632, -Math.PI / 2, 46, 13, 3, i % 2 ? pink : orange);
            fan(ctx, x + 120, 630, 66 + hash(i, 1006) * 30, i % 2 ? orange : violet);
            oval(ctx, x + 205, 628, 46, 30, yellow);
            for (let j = -1; j <= 1; j++) curve(ctx, x + 170, 628 + j * 11, x + 205, 614 + j * 13, x + 240, 628 + j * 11, mix(yellow, water, 0.5), 4);
            for (let j = 0; j < 3; j++) {
              const h = 34 + hash(i * 3 + j, 1007) * 44;
              rect(ctx, x + 262 + j * 17, 634 - h, 12, h, violet);
              oval(ctx, x + 268 + j * 17, 634 - h, 7, 4, '#0a3c56');
            }
          });
          ridge(ctx, { period: 1600, step: 100, y: 640, amp: 22, seed: 1008, fill: '#1d4a58', bottom: 702, smooth: true });
        },
      },
    ],
    live: {
      sky(ctx, { t }) {
        each(7, (i) => {
          const x = 80 + i * 195 + Math.sin(t * 0.35 + i * 1.9) * 46;
          const w = 26 + hash(i, 1009) * 46;
          poly(ctx, [[x, -20], [x + w, -20], [x - 150 + w * 2.4, 640], [x - 150, 640]], `rgba(190,255,245,${(0.075 + 0.035 * Math.sin(t * 0.9 + i)).toFixed(3)})`);
        });
      },
      far(ctx, { t, camX, camY }) {
        each(4, (school) => {
          const dir = school % 2 ? -1 : 1;
          const x0 = loop(school * 420, dir * t * (24 + school * 7) - camX * 0.2, 1700) - 140;
          const y0 = 190 + school * 96 + Math.sin(t * 0.8 + school) * 16 + camY * 0.1;
          const color = ['#4fb8c0', '#e8a85a', '#7a9ae0', '#c87aa8'][school];
          for (let i = 0; i < 7; i++) {
            const x = x0 + (i % 3) * 34 - dir * Math.floor(i / 3) * 30;
            const y = y0 + (i - 3) * 13;
            oval(ctx, x, y, 11, 5.5, color);
            const tail = x - dir * 10;
            poly(ctx, [[tail, y], [tail - dir * 9, y - 7 + Math.sin(t * 9 + i) * 2], [tail - dir * 9, y + 7 + Math.sin(t * 9 + i) * 2]], color);
            disc(ctx, x + dir * 5, y - 1, 1.6, '#06222c');
          }
        });
      },
      mid(ctx, { t, camX, camY }) {
        each(8, (i) => {
          const x = loop(70 + i * 190, -camX * 0.45, 1520);
          kelp(ctx, x, 660 + camY * 0.16, 90 + hash(i, 1010) * 130, Math.sin(t * 1.3 + i) * 24, '#2a8a62');
        });
        ctx.beginPath();
        each(30, (i) => {
          const age = (t * (0.03 + hash(i, 1011) * 0.05) + hash(i, 1012)) % 1;
          const x = loop(hash(i, 1013) * 1400, Math.sin(t * 2 + i) * 9 - camX * 0.3);
          const r = 2 + hash(i, 1014) * 5;
          const y = 740 - age * 780;
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, Math.PI * 2);
        });
        ctx.strokeStyle = 'rgba(215,250,255,0.55)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      },
    },
    ground(ctx, { pal }) {
      floor(ctx, 1600, pal.dirt[0], pal.dirt[1], '#e8d8a8', 12);
      each(32, (i) => curve(ctx, i * 50, G + 22 + (i % 3) * 24, i * 50 + 25, G + 14 + (i % 3) * 24, i * 50 + 46, G + 22 + (i % 3) * 24, 'rgba(120,100,70,0.45)', 3));
      each(9, (i) => {
        const x = i * 178 + hash(i, 1015) * 90;
        for (let j = 0; j < 5; j++) {
          const a = (j * Math.PI * 2) / 5 - 1.57;
          line(ctx, [[x, G + 44], [x + Math.cos(a) * 14, G + 44 + Math.sin(a) * 14]], pal.grass, 6);
        }
        disc(ctx, x + 70, G + 3, 7, pal.flowers[0]);
        disc(ctx, x + 84, G + 4, 5, pal.flowers[1]);
      });
    },
  };

  // ---------- 11: floating islands in the clouds ----------

  function cloud(ctx, x, y, s, shade, light) {
    const lump = [[x - 74 * s, y + 6 * s, 30 * s], [x - 34 * s, y - 14 * s, 46 * s], [x + 22 * s, y - 24 * s, 52 * s], [x + 70 * s, y - 2 * s, 36 * s], [x, y + 8 * s, 40 * s]];
    puffs(ctx, lump.map(([cx, cy, r]) => [cx, cy + 9 * s, r]), shade);
    puffs(ctx, lump.map(([cx, cy, r]) => [cx - 2 * s, cy, r * 0.93]), light);
  }

  function island(ctx, x, y, w, castle, c) {
    poly(ctx, [[x - w, y], [x - w * 0.7, y + w * 0.34], [x - w * 0.24, y + w * 0.52], [x - w * 0.05, y + w * 0.9], [x + w * 0.22, y + w * 0.46], [x + w * 0.66, y + w * 0.36], [x + w, y]], c.rock);
    poly(ctx, [[x - w * 0.05, y + w * 0.9], [x + w * 0.22, y + w * 0.46], [x + w * 0.66, y + w * 0.36], [x + w, y], [x + w * 0.1, y]], c.shade);
    oval(ctx, x, y, w, w * 0.13, c.grass);
    if (castle) {
      for (const [dx, h, tw] of [[-0.45, 0.62, 0.11], [0, 0.95, 0.15], [0.45, 0.5, 0.11]]) {
        rect(ctx, x + (dx - tw) * w, y - h * w, tw * 2 * w, h * w, c.wall);
        poly(ctx, [[x + (dx - tw * 1.4) * w, y - h * w], [x + dx * w, y - (h + 0.34) * w], [x + (dx + tw * 1.4) * w, y - h * w]], c.roof);
        rect(ctx, x + (dx - 0.03) * w, y - h * w * 0.7, 0.06 * w, 0.13 * w, c.shade);
      }
      rect(ctx, x - 0.45 * w, y - 0.3 * w, 0.9 * w, 0.3 * w, c.wall);
    } else {
      for (const dx of [-0.5, 0.1, 0.5]) puffs(ctx, [[x + dx * w, y - w * 0.16, w * 0.14], [x + (dx + 0.14) * w, y - w * 0.1, w * 0.1]], c.tree);
    }
  }

  const FAR_ISLE = { rock: '#8c8ac4', shade: '#7674b0', grass: '#9cd0a8', wall: '#ded6f0', roof: '#c884b4', tree: '#78b498' };

  PAINTERS[11] = {
    sky(ctx, { pal }) {
      sky(ctx, [[0, mix(pal.sky[0], '#1c4aa8', 0.45)], [0.35, pal.sky[0]], [0.66, pal.sky[1]], [0.95, pal.sky[2]]]);
      glow(ctx, 1040, 150, 260, pal.sunGlow, 0.8);
      disc(ctx, 1040, 150, 52, pal.sun);
      ['#f08a8a', '#f4c07a', '#f4e88a', '#9cdc9a', '#8ac0f0', '#b89ae8'].forEach((color, i) => {
        ctx.beginPath();
        ctx.arc(420, 760, 560 - i * 15, Math.PI * 1.06, Math.PI * 1.94);
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.4;
        ctx.lineWidth = 15;
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    },
    layers: [
      {
        fx: 0.1, fy: 0.14, period: 1600, q: 1000,
        paint(ctx) {
          island(ctx, 280, 340, 140, true, FAR_ISLE);
          island(ctx, 870, 190, 66, false, FAR_ISLE);
          island(ctx, 1280, 470, 110, false, FAR_ISLE);
          island(ctx, 620, 720, 90, false, FAR_ISLE);
          island(ctx, 1120, 870, 60, false, FAR_ISLE);
          line(ctx, [[1330, 476], [1334, 600]], 'rgba(235,248,255,0.7)', 9); // water falling off an island
          line(ctx, [[1318, 480], [1320, 560]], 'rgba(235,248,255,0.55)', 5);
        },
      },
      {
        fx: 0.32, fy: 0.3, period: 1600, q: 900,
        paint(ctx) {
          for (const [x, y, s] of [[180, 620, 1.3], [520, 700, 1.7], [930, 640, 1.2], [1300, 720, 1.8], [760, 260, 0.7], [1440, 180, 0.9], [120, 120, 0.6]]) {
            cloud(ctx, x, y, s, '#b4b8ea', '#dcdcf8');
          }
        },
      },
    ],
    live: {
      far(ctx, { t, camX }) {
        each(5, (i) => cloud(ctx, loop(i * 340, t * (7 + i * 3) - camX * 0.16, 1700) - 130, 90 + hash(i, 1101) * 330, 0.3 + hash(i, 1102) * 0.25, 'rgba(200,205,244,0.55)', 'rgba(255,255,255,0.6)'));
      },
      mid(ctx, { t }) {
        each(7, (i) => {
          const x = loop(i * 57 + (i % 2) * 20, t * 46, 1900) - 200;
          const y = 210 + Math.abs(i - 3) * 20 + Math.sin(t * 0.9 + i) * 8;
          const flap = Math.sin(t * 6 + i) * 6;
          line(ctx, [[x - 11, y - flap], [x, y], [x + 11, y - flap]], '#44549a', 2.5);
        });
      },
    },
    ground(ctx, { pal }) {
      floor(ctx, 1600, pal.dirt[0], pal.dirt[1], pal.grass, 11);
      each(20, (i) => {
        const x = i * 80;
        line(ctx, [[x, G + 12], [x + 10, G + 52]], '#a8b0e0', 3);
        curve(ctx, x + 16, G + 34, x + 40, G + 22, x + 64, G + 34, '#d8c070', 4);
        disc(ctx, x + 40, G + 6, 3, '#fff4c0');
      });
      rect(ctx, 0, G + 52, 1600, 4, pal.grass);
      each(30, (i) => puffs(ctx, [[i * 54 + 10, G + 104, 24 + hash(i, 1103) * 18], [i * 54 + 34, G + 112, 26]], i % 2 ? '#ffffff' : '#dfe4fa'));
    },
  };

  if (typeof module !== 'undefined') module.exports = PAINTERS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
