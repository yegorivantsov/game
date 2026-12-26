'use strict';
// Backgrounds of worlds 6-8: crystal mine, storm cliffs, graveyard. The painter shape is
// described in js/scenery.js. Flat shapes only (no ink outlines); no Math.random.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const kit = typeof require !== 'undefined' ? require('./scenery_kit.js') : SH.sceneryKit;
  const { GROUND_Y: G, VIEW_W, hash, mix, glow, poly, line, rect, disc, oval, puffs, gradient, sky, ridge, specks, loop, floor } = kit;
  const PAINTERS = (SH.sceneryPainters = SH.sceneryPainters || {});
  const each = (n, fn) => {
    for (let i = 0; i < n; i++) fn(i);
  };

  // ---------- 6: crystal mine, timber beams and glowing clusters ----------

  // A clump of crystals growing out of a point, up (dir 1) or down (-1).
  function cluster(ctx, x, y, size, color, light, dir = 1) {
    glow(ctx, x, y - dir * size * 0.5, size * 1.6, color, 0.35);
    for (const [dx, h, w, lean] of [[-0.5, 0.7, 0.18, -0.35], [0.45, 0.8, 0.18, 0.4], [0, 1.2, 0.24, 0.05]]) {
      const bx = x + dx * size;
      const tip = [bx + lean * size, y - dir * h * size];
      poly(ctx, [[bx - w * size, y], [bx - w * size * 0.8 + lean * size * 0.7, y - dir * h * size * 0.72], tip, [bx + w * size * 0.8 + lean * size * 0.7, y - dir * h * size * 0.72], [bx + w * size, y]], color);
      poly(ctx, [[bx, y], tip, [bx - w * size * 0.8 + lean * size * 0.7, y - dir * h * size * 0.72], [bx - w * size, y]], light);
    }
  }

  function lantern(ctx, x, y) {
    line(ctx, [[x, y - 26], [x, y]], '#2a2040', 3);
    glow(ctx, x, y + 12, 90, '#ffb860', 0.4);
    rect(ctx, x - 9, y, 18, 24, '#c8904a');
    rect(ctx, x - 5, y + 5, 10, 14, '#ffe6a8');
  }

  const TIMBER = '#342450';
  const TIMBER_LIGHT = '#41305e';

  PAINTERS[6] = {
    sky(ctx, { pal }) {
      sky(ctx, [[0, pal.sky[0]], [0.55, pal.sky[1]], [1, pal.sky[2]]]);
      each(40, (i) => oval(ctx, hash(i, 601) * VIEW_W, hash(i, 602) * 720, 40 + hash(i, 603) * 70, 24 + hash(i, 604) * 40, 'rgba(12,6,34,0.3)', hash(i, 605) * 3));
    },
    layers: [
      {
        fx: 0.14, fy: 0.12, period: 1600, q: 900,
        paint(ctx) {
          each(22, (i) => {
            const x = hash(i, 606) * 1600;
            const y = hash(i, 607) * 900;
            const r = 40 + hash(i, 608) * 80;
            poly(ctx, [[x - r, y], [x - r * 0.5, y - r * 0.6], [x + r * 0.4, y - r * 0.7], [x + r, y - r * 0.1], [x + r * 0.6, y + r * 0.6], [x - r * 0.4, y + r * 0.5]], i % 2 ? '#261c5a' : '#31246c');
          });
          each(16, (i) => {
            const x = hash(i, 609) * 1600;
            const y = hash(i, 610) * 900;
            poly(ctx, [[x, y - 16], [x + 7, y], [x, y + 12], [x - 7, y]], '#6a4ac0');
            poly(ctx, [[x + 14, y - 6], [x + 20, y + 5], [x + 12, y + 12]], '#8a5ac8');
          });
        },
      },
      {
        fx: 0.38, fy: 0.24, period: 1600, q: 900,
        paint(ctx) {
          for (const x of [120, 620, 1150]) {
            rect(ctx, x, 0, 30, 900, TIMBER);
            rect(ctx, x + 4, 0, 6, 900, TIMBER_LIGHT);
          }
          // pit props: peaked caps with braces, never a flat ledge to mistake for a platform
          for (const [y, x0, w] of [[190, 60, 620], [640, 560, 660]]) {
            line(ctx, [[x0 + 90, y + 130], [x0 + 210, y + 26]], TIMBER, 14);
            line(ctx, [[x0 + w - 90, y + 130], [x0 + w - 210, y + 26]], TIMBER, 14);
            line(ctx, [[x0, y + 60], [x0 + w / 2, y], [x0 + w, y + 60]], TIMBER, 26);
            for (const dx of [0.2, 0.5, 0.8]) disc(ctx, x0 + w * dx, y + 60 - (1 - Math.abs(dx - 0.5) * 2) * 60, 4, '#1c1430');
          }
          lantern(ctx, 370, 216);
          lantern(ctx, 890, 666);
          cluster(ctx, 470, 560, 62, '#b04ad0', '#e08af0');
          cluster(ctx, 960, 330, 56, '#6a58e0', '#a894ff');
          cluster(ctx, 1380, 420, 82, '#c0408a', '#f07ab8');
          cluster(ctx, 300, 680, 50, '#6a58e0', '#a894ff', -1);
          // a loaded cart left far back
          poly(ctx, [[760, 566], [846, 566], [832, 600], [774, 600]], '#453a60');
          puffs(ctx, [[780, 564, 12], [802, 558, 15], [824, 564, 12]], '#7a52b0');
          disc(ctx, 782, 604, 9, '#22183a');
          disc(ctx, 824, 604, 9, '#22183a');
        },
      },
    ],
    live: {
      mid(ctx, { t, camX, camY }) {
        each(34, (i) => {
          const x = loop(hash(i, 611) * 1400, -camX * 0.38);
          const y = loop(hash(i, 612) * 800, camY * 0.24, 800);
          const s = Math.max(0, Math.sin(t * (1.2 + hash(i, 613)) + i * 2.1)) * 6;
          if (s < 0.6) return;
          const color = i % 2 ? 'rgba(255,190,255,0.8)' : 'rgba(170,220,255,0.8)';
          line(ctx, [[x - s, y], [x + s, y]], color, 1.6);
          line(ctx, [[x, y - s], [x, y + s]], color, 1.6);
        });
      },
    },
    ground(ctx, { pal }) {
      floor(ctx, 1600, pal.dirt[0], pal.dirt[1], '#4e4670', 14);
      each(40, (i) => rect(ctx, i * 40 + 8, G + 3, 18, 10, '#3a2a40'));
      rect(ctx, 0, G + 4, 1600, 3, '#b8b8d8');
      each(12, (i) => cluster(ctx, i * 134 + 50 + hash(i, 614) * 40, G + 92 + hash(i, 615) * 12, 26 + hash(i, 616) * 20, i % 3 ? mix(pal.grass, '#2a2060', 0.4) : '#8a4ac0', i % 3 ? pal.grass : '#c080e8'));
      specks(ctx, 90, 617, 0, G + 18, 1600, 50, 4, 'rgba(160,150,220,0.45)');
    },
  };

  // ---------- 7: storm over the sea cliffs ----------

  function thunderhead(ctx, x, y, s, color) {
    puffs(ctx, [[x - 90 * s, y, 44 * s], [x - 34 * s, y - 24 * s, 62 * s], [x + 40 * s, y - 14 * s, 58 * s], [x + 96 * s, y + 4 * s, 40 * s], [x, y + 8 * s, 54 * s]], color);
  }

  function crag(ctx, x, w, h, seed) {
    const n = 7;
    const pts = [[x - w, 720]];
    for (let i = 0; i <= n; i++) pts.push([x - w * 0.7 + (i * w * 1.4) / n, 640 - h * (i === 0 || i === n ? 0.45 : 0.7 + hash(seed, i) * 0.3)]);
    pts.push([x + w, 720]);
    poly(ctx, pts, '#181c28');
    for (let i = 1; i < 5; i++) {
      const y = 640 - h * 0.14 * i;
      line(ctx, [[x - w * 0.72, y], [x - w * 0.2, y + 9], [x + w * 0.2, y - 4], [x + w * 0.66, y + 7]], '#2c3446', 4);
    }
  }

  PAINTERS[7] = {
    sky(ctx, { pal }) {
      sky(ctx, [[0, pal.sky[0]], [0.4, pal.sky[1]], [0.66, pal.sky[2]], [1, pal.sky[1]]]);
      each(8, (i) => thunderhead(ctx, i * 180 + hash(i, 701) * 80, 130 + hash(i, 702) * 90, 1 + hash(i, 703) * 0.5, 'rgba(46,54,74,0.6)'));
    },
    layers: [
      {
        fx: 0.08, fy: 0.04, period: 1600, y0: 300, y1: 660, base: '#24324a',
        paint(ctx) {
          rect(ctx, 0, 470, 1600, 192, gradient(ctx, 0, 470, 0, 660, [[0, '#7a8aa4'], [0.25, '#44587a'], [1, '#24324a']]));
          poly(ctx, [[1040, 486], [1090, 446], [1150, 438], [1200, 462], [1250, 488]], '#2c3448');
          // the lighthouse on its rock
          poly(ctx, [[1108, 442], [1116, 344], [1140, 344], [1148, 442]], '#c8ccd8');
          rect(ctx, 1113, 384, 30, 16, '#a84a4a');
          rect(ctx, 1112, 326, 32, 18, '#f8e8a0');
          poly(ctx, [[1108, 326], [1128, 306], [1148, 326]], '#6a3440');
          poly(ctx, [[220, 484], [262, 458], [300, 486]], '#323c54');
        },
      },
      {
        fx: 0.4, fy: 0.14, period: 1600, y0: 260, y1: 720, base: '#101420',
        paint(ctx) {
          crag(ctx, 150, 150, 310, 704);
          crag(ctx, 330, 96, 170, 705);
          crag(ctx, 900, 110, 220, 706);
          crag(ctx, 1420, 170, 360, 707);
          each(24, (i) => puffs(ctx, [[i * 68, 660, 16], [i * 68 + 20, 654, 12], [i * 68 + 36, 662, 14]], 'rgba(200,215,235,0.45)'));
          rect(ctx, 0, 662, 1600, 60, '#101420');
        },
      },
    ],
    live: {
      sky(ctx, { t }) {
        const beat = Math.floor(t / 7);
        const age = t % 7;
        if (age < 0.35) {
          // one soft flash and one bolt, never a flicker
          const fade = 1 - age / 0.35;
          rect(ctx, -20, -20, 1320, 760, `rgba(210,222,255,${(0.2 * fade).toFixed(3)})`);
          let x = 200 + hash(beat, 708) * 800;
          const pts = [[x, 120]];
          for (let i = 1; i <= 7; i++) pts.push([(x += (hash(beat * 9 + i, 709) - 0.5) * 70), 120 + i * 50]);
          line(ctx, pts, `rgba(255,255,230,${(0.8 * fade).toFixed(3)})`, 4);
        }
        each(5, (i) => thunderhead(ctx, loop(i * 330, t * (14 + i * 5), 1700) - 160, 46 + (i % 3) * 30, 1.1, 'rgba(30,36,52,0.75)'));
      },
      far(ctx, { t, camX, camY }) {
        const lx = loop(1128, -camX * 0.08, 1600);
        const swing = Math.sin(t * 0.8) * 90;
        poly(ctx, [[lx, 335 + camY * 0.04], [lx - 520, 290 + swing], [lx - 520, 340 + swing]], 'rgba(255,240,170,0.11)');
        ctx.beginPath();
        for (let row = 0; row < 5; row++) {
          const y = 488 + row * 30 + camY * 0.04;
          for (let i = 0; i < 16; i++) {
            const x = loop(i * 90 + row * 37, t * (18 + row * 9) - camX * (0.1 + row * 0.04), 1440);
            ctx.moveTo(x, y);
            ctx.quadraticCurveTo(x + 14, y - 8 - row, x + 30, y);
          }
        }
        ctx.strokeStyle = 'rgba(200,216,240,0.4)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      },
      mid(ctx, { t, camX }) {
        ctx.beginPath();
        each(150, (i) => {
          const y = loop(hash(i, 710) * 800, t * (620 + hash(i, 711) * 220), 800);
          const x = loop(hash(i, 712) * 1400, -t * 130 - camX * 0.5);
          ctx.moveTo(x, y);
          ctx.lineTo(x - 6, y + 26);
        });
        ctx.strokeStyle = 'rgba(190,206,240,0.34)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      },
    },
    ground(ctx, { pal }) {
      floor(ctx, 1600, pal.dirt[0], pal.dirt[1], pal.grass, 10);
      each(20, (i) => {
        const x = i * 80 + hash(i, 713) * 40;
        line(ctx, [[x, G + 24 + (i % 3) * 24], [x + 50, G + 30 + (i % 3) * 24]], '#1c1e28', 4);
        oval(ctx, x + 40, G + 5, 22, 3, 'rgba(210,225,255,0.4)'); // rain puddles
        line(ctx, [[x + 6, G], [x - 2, G - 12]], pal.grass, 3);
        line(ctx, [[x + 10, G], [x + 6, G - 9]], pal.grass, 3);
      });
    },
  };

  // ---------- 8: graveyard under a great moon ----------

  function grave(ctx, x, base, kind, s, color, light) {
    if (kind === 0) {
      rect(ctx, x - 16 * s, base - 40 * s, 32 * s, 40 * s, color);
      disc(ctx, x, base - 40 * s, 16 * s, color);
      line(ctx, [[x - 16 * s, base], [x - 16 * s, base - 40 * s]], light, 3);
      line(ctx, [[x - 8 * s, base - 36 * s], [x + 8 * s, base - 36 * s]], light, 3);
    } else if (kind === 1) {
      rect(ctx, x - 6 * s, base - 66 * s, 12 * s, 66 * s, color);
      rect(ctx, x - 22 * s, base - 52 * s, 44 * s, 11 * s, color);
      line(ctx, [[x - 6 * s, base], [x - 6 * s, base - 66 * s]], light, 3);
    } else if (kind === 2) {
      poly(ctx, [[x - 20 * s, base], [x - 16 * s, base - 46 * s], [x + 12 * s, base - 52 * s], [x + 20 * s, base]], color);
      line(ctx, [[x - 16 * s, base - 46 * s], [x + 12 * s, base - 52 * s]], light, 3);
    } else {
      poly(ctx, [[x - 11 * s, base], [x - 7 * s, base - 68 * s], [x, base - 80 * s], [x + 7 * s, base - 68 * s], [x + 11 * s, base]], color);
      line(ctx, [[x - 11 * s, base], [x - 7 * s, base - 68 * s], [x, base - 80 * s]], light, 3);
    }
  }

  function bareTree(ctx, x, y, angle, len, width, depth, color) {
    const x1 = x + Math.cos(angle) * len;
    const y1 = y + Math.sin(angle) * len;
    line(ctx, [[x, y], [x1, y1]], color, width);
    if (depth <= 0) return;
    bareTree(ctx, x1, y1, angle - 0.6, len * 0.7, width * 0.6, depth - 1, color);
    bareTree(ctx, x1, y1, angle + 0.45, len * 0.75, width * 0.6, depth - 1, color);
  }

  PAINTERS[8] = {
    sky(ctx, { pal }) {
      sky(ctx, [[0, pal.sky[0]], [0.45, pal.sky[1]], [0.8, pal.sky[2]]]);
      specks(ctx, 130, 801, 0, 0, VIEW_W, 380, 2, 'rgba(255,255,255,0.7)');
      glow(ctx, 900, 220, 340, pal.sunGlow, 0.45);
      disc(ctx, 900, 220, 128, '#dfe4f6');
      for (const [x, y, r] of [[850, 180, 30], [946, 250, 40], [880, 286, 18], [962, 168, 16], [830, 256, 14], [910, 140, 11]]) {
        disc(ctx, x, y, r, '#c4cbe4');
        disc(ctx, x + 3, y + 3, r * 0.72, '#cfd5ec');
      }
      oval(ctx, 800, 262, 170, 9, 'rgba(40,52,100,0.5)');
      oval(ctx, 1010, 196, 130, 7, 'rgba(40,52,100,0.45)');
    },
    layers: [
      {
        fx: 0.1, fy: 0.05, period: 1600, y0: 280, y1: 660, base: '#18224a',
        paint(ctx) {
          ridge(ctx, { period: 1600, step: 200, y: 520, amp: 80, seed: 802, fill: '#26346a', bottom: 662, smooth: true });
          const stone = '#1a2450';
          // the chapel on the hill
          rect(ctx, 300, 440, 130, 90, stone);
          poly(ctx, [[290, 442], [365, 396], [440, 442]], stone);
          rect(ctx, 424, 380, 44, 150, stone);
          poly(ctx, [[418, 382], [446, 310], [474, 382]], stone);
          line(ctx, [[446, 312], [446, 290]], stone, 4);
          line(ctx, [[437, 298], [455, 298]], stone, 4);
          for (const [x, y] of [[340, 464], [382, 464], [440, 400]]) {
            rect(ctx, x, y, 12, 22, '#c8a860');
            disc(ctx, x + 6, y, 6, '#c8a860');
          }
          bareTree(ctx, 980, 540, -Math.PI / 2, 76, 12, 3, stone);
          bareTree(ctx, 1420, 540, -Math.PI / 2 + 0.1, 60, 9, 3, stone);
          ridge(ctx, { period: 1600, step: 160, y: 572, amp: 44, seed: 803, fill: '#18224a', bottom: 662, smooth: true });
        },
      },
      {
        fx: 0.36, fy: 0.13, period: 1600, y0: 440, y1: 690, base: '#0c1126',
        paint(ctx) {
          each(24, (i) => grave(ctx, i * 67 + hash(i, 804) * 34, 612 - hash(i, 805) * 16, Math.floor(hash(i, 806) * 4), 0.8 + hash(i, 807) * 0.6, '#232b50', '#46548a'));
          const iron = '#0c1028';
          each(46, (i) => {
            const x = i * 35;
            if (i % 23 > 15) return; // a gap where the fence has fallen
            rect(ctx, x, 566, 5, 66, iron);
            poly(ctx, [[x - 3, 568], [x + 2.5, 554], [x + 8, 568]], iron);
            rect(ctx, x, 584, 35, 4, iron);
          });
          ridge(ctx, { period: 1600, step: 200, y: 640, amp: 34, seed: 808, fill: '#0c1126', bottom: 692, smooth: true });
        },
      },
    ],
    live: {
      far(ctx, { t }) {
        each(3, (i) => oval(ctx, loop(i * 560, t * (10 + i * 4), 1900) - 150, 540 + i * 24, 320, 24, 'rgba(160,180,230,0.14)'));
      },
      mid(ctx, { t, camX, camY }) {
        each(9, (i) => {
          const x = loop(hash(i, 809) * 1400, Math.sin(t * 0.6 + i * 2) * 50 - camX * 0.4);
          const y = 500 + hash(i, 810) * 110 + Math.sin(t * 1.4 + i) * 20 + camY * 0.13;
          disc(ctx, x, y, 16, 'rgba(110,255,210,0.10)');
          disc(ctx, x, y, 7, 'rgba(140,255,220,0.22)');
          oval(ctx, x, y - 2, 2.5, 5 + Math.sin(t * 8 + i) * 1.5, 'rgba(210,255,240,0.85)');
        });
        each(2, (i) => oval(ctx, loop(i * 800, -t * 16, 1900) - 150, 636 + camY * 0.1, 360, 20, 'rgba(150,170,220,0.12)'));
      },
    },
    ground(ctx, { pal }) {
      floor(ctx, 1600, pal.dirt[0], pal.dirt[1], pal.grass, 9);
      each(52, (i) => line(ctx, [[i * 31 + 5, G], [i * 31 + hash(i, 811) * 12 - 1, G - 6 - hash(i, 812) * 10]], pal.grass, 2.5));
      each(11, (i) => {
        const x = i * 145 + hash(i, 813) * 80;
        const y = G + 32 + hash(i, 814) * 40;
        oval(ctx, x, y, 12, 10, '#c8ccdc'); // a skull in the soil
        rect(ctx, x - 6, y + 6, 12, 7, '#c8ccdc');
        disc(ctx, x - 4, y, 3, pal.dirt[1]);
        disc(ctx, x + 5, y, 3, pal.dirt[1]);
        line(ctx, [[x + 26, y + 14], [x + 60, y + 4]], '#a8acc0', 4);
      });
    },
  };

  if (typeof module !== 'undefined') module.exports = PAINTERS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
