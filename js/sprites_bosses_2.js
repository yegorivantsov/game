'use strict';
// The bosses of worlds 9-15. Same conventions as sprites_bosses.js.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const draw = typeof require !== 'undefined' ? require('./draw.js') : SH.draw;
  const kit = typeof require !== 'undefined' ? require('./boss_kit.js') : SH.bossKit;
  const { INK, mix, ell, shape, limb, lowerLimb, glow, halo } = draw;
  const { step, sway, moves, line, dot, eye, teeth } = kit;

  // A cog: teeth as stubby limbs round a disc.
  function gear(P, x, y, r, turn, color) {
    for (let i = 0; i < 8; i++) {
      const g = turn + (i * Math.PI) / 4;
      limb(P, x, y, x + Math.cos(g) * (r + 7), y + Math.sin(g) * (r + 7), 7, color);
    }
    ell(P, x, y, r, r, color);
    ell(P, x, y, r * 0.35, r * 0.35, '#3a2c20');
  }

  // A smooth tapering arm along the joints `pts` (Catmull-Rom), w wide at its root, with pale suckers.
  function tentacle(P, pts, w, color, pale) {
    const at = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
    const spine = [];
    for (let i = 0; i < pts.length - 1; i++) {
      for (let k = i ? 1 : 0; k <= 4; k++) {
        const t = k / 4;
        const c = (j) =>
          0.5 * (2 * at(i)[j] + (at(i + 1)[j] - at(i - 1)[j]) * t + (2 * at(i - 1)[j] - 5 * at(i)[j] + 4 * at(i + 1)[j] - at(i + 2)[j]) * t * t + (3 * at(i)[j] - at(i - 1)[j] - 3 * at(i + 1)[j] + at(i + 2)[j]) * t * t * t);
        spine.push([c(0), c(1)]);
      }
    }
    const left = [];
    const right = [];
    const last = spine.length - 1;
    for (const [i, [x, y]] of spine.entries()) {
      const [ax, ay] = spine[Math.max(0, i - 1)];
      const [bx, by] = spine[Math.min(last, i + 1)];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const half = (w / 2) * (1 - i / last) + 3;
      const nx = (-(by - ay) / len) * half;
      const ny = ((bx - ax) / len) * half;
      left.push([x + nx, y + ny]);
      right.unshift([x - nx, y - ny]);
    }
    shape(P, [...left, ...right], color, true);
    for (let i = 2; i < last; i += 3) dot(P, spine[i][0], spine[i][1], 5 * (1 - i / last) + 2, pale);
  }

  // A saw blade: sharp teeth round a steel disc.
  function saw(P, x, y, r, turn) {
    const pts = [];
    for (let i = 0; i < 20; i++) {
      const g = turn + (i * Math.PI) / 10;
      const d = i % 2 ? r : r * 1.38;
      pts.push([x + Math.cos(g) * d, y + Math.sin(g) * d]);
    }
    shape(P, pts, '#dfe8f0', true);
    ell(P, x, y, r * 0.45, r * 0.45, '#8a94a4');
    dot(P, x, y, r * 0.15, INK);
  }

  const BOSS_ART = {
    // A huge temple ape: broad chest, long knuckle-walking arms, a gold crown. Leap: a deep crouch with both arms
    // swung back (arms up once in the air). Boulder: a carved rock heaved over his head.
    templeApe(P, e, a) {
      const fur = '#8a4a22';
      const dark = mix(fur, '#000000', 0.32);
      const skin = '#f0c890';
      const m = moves(e, a);
      const air = e.y > 4;
      const leap = air ? 0 : m.wind('greatLeap');
      const rock = m.wind('boulderRoll');
      const br = sway(a, 2.6, 3);
      const drop = leap * 26;
      for (const s of [-1, 1]) {
        const x = s * 30 + step(a, s > 0 ? 0 : Math.PI, 10);
        const fy = air ? -24 : -7;
        limb(P, s * 18, -44 + drop * 0.6, x + (leap ? s * 16 : 0), fy - (leap ? 8 : 0), 26, dark);
        ell(P, x + 8, fy, 18, 9, skin);
      }
      const y = -76 + drop + br * 0.5;
      // [hand x, hand y] of the far and the near arm
      let far = [-62, -14];
      let near = [66, -12];
      if (rock) [far, near] = [[-34, -154], [34, -154]];
      else if (leap) [far, near] = [[-96, -76], [-56, -30]];
      else if (air || a.roar) [far, near] = [[-58, -164], [72, -160]];
      else if (m.go('boulderRoll')) [far, near] = [[44, -38], [88, -52]];
      else [far, near] = [[far[0] + step(a, 2, 9), far[1]], [near[0] - step(a, 2, 9), near[1]]];
      limb(P, -34, y - 16, far[0], far[1], 24, dark);
      ell(P, far[0], far[1], 17, 15, dark);
      ell(P, -4, y, 50 + br * 0.5, 40 + br, fur);
      ell(P, 8, y + 8, 30, 26, skin);
      line(P, [[8, y - 8], [8, y + 22]], '#c89860', 3);
      line(P, [[-10, y - 2], [8, y + 6], [26, y - 2]], '#c89860', 3);
      const hx = 20 + leap * 16;
      const hy = -116 + drop + br - rock * 2;
      for (const s of [-1, 1]) ell(P, hx + s * 25, hy, 9, 11, skin); // ears
      ell(P, hx, hy, 27, 25, fur);
      ell(P, hx + 6, hy + 4, 20, 17, skin);
      eye(P, hx - 1, hy - 3, 6, '#fff4c0');
      eye(P, hx + 15, hy - 3, 6, '#fff4c0');
      line(P, [[hx - 10, hy - 14], [hx + 6, hy - 8], [hx + 23, hy - 13]], dark, 7);
      ell(P, hx + 9, hy + 13, 11, 4 + Math.max(leap, rock, a.roar) * 6, '#5a1a14');
      teeth(P, hx, hx + 18, 3, () => hy + 9, () => hy + 15);
      shape(P, [[hx - 20, hy - 18], [hx - 16, hy - 37], [hx - 7, hy - 26], [hx + 2, hy - 42], [hx + 11, hy - 26], [hx + 20, hy - 37], [hx + 22, hy - 18]], '#ffd23a', true);
      dot(P, hx + 2, hy - 25, 4.5, '#3ae8a0');
      if (rock) {
        shape(P, [[-42, -168], [-48, -204], [-20, -226], [24, -224], [48, -198], [38, -166], [0, -158]], '#8a9a7a', true);
        line(P, [[-20, -206], [6, -210], [2, -186], [22, -182], [20, -200]], '#3a4a32', 4);
      }
      limb(P, 36, y - 16, near[0], near[1], 26, fur);
      ell(P, near[0], near[1], 19, 16, fur);
      for (const d of [-9, 0, 9]) line(P, [[near[0] + d, near[1] + 4], [near[0] + d + 1, near[1] + 13]], skin, 5);
    },
    // A giant sea monster: a tall domed head, two enormous eyes, curling arms with suckers. It never leaves its spot.
    // Tentacles: two arms plunge into the floor. Ink: its siphon swells with a great ball of ink.
    deepKraken(P, e, a) {
      const skin = '#d8508a';
      const dark = mix(skin, '#2a1050', 0.45);
      const pale = '#ffc0d8';
      const m = moves(e, a);
      const dive = m.wind('tentacleRise');
      const ink = m.wind('inkBlobs');
      const br = sway(a, 1.8, 5);
      for (const s of [-1, 1]) {
        for (let i = 2; i >= 0; i--) {
          const w = sway(a, 2.4, 10, i * 1.9 + s) + step(a, i * 2 + s, 6);
          const x = s * (44 + i * 34);
          let pts = [[s * (24 + i * 14), -46], [x, -12 - i * 2], [x + s * 34, -18 - w], [x + s * 36, -48 - w - i * 6], [x + s * 18, -54 - w - i * 8]];
          if (dive && i < 2) pts = [[s * (30 + i * 14), -66], [s * (84 + i * 36), -116 + i * 20], [s * (108 + i * 42), -62], [s * (104 + i * 42), -4]];
          else if (ink && i === 2) pts = [[s * 60, -50], [s * 104, -88], [s * 126, -140], [s * 104, -168 - w]];
          else if (m.go('tentacleRise') && i === 2) pts = [[s * 50, -44], [s * 108, -26], [s * 140, -60], [s * 136, -124]];
          tentacle(P, pts, 30 - i * 3, i % 2 ? dark : skin, pale);
        }
      }
      if (dive) for (const x of [-148, -104, 104, 148]) ell(P, x, -6, 18 * dive, 7, '#3a2050');
      const puff = ink * 8;
      shape(P, [[-70 - puff, -36], [-88 - puff, -108], [-62, -160 - br], [0, -182 - br - dive * 6], [62, -160 - br], [88 + puff, -108], [70 + puff, -36], [0, -22]], skin);
      shape(P, [[-34, -168 - br], [-52, -194 - br], [-14, -181 - br]], dark, true);
      for (const [x, y, r] of [[-50, -142, 10], [-64, -104, 7], [24, -160, 8], [62, -138, 6]]) ell(P, x, y - br * 0.5, r, r * 0.8, pale);
      const shut = Math.abs(sway(a, 0.9, 1)) > 0.985 ? 0.2 : 1; // a blink now and then
      for (const x of [-12, 46]) {
        ell(P, x, -96, 25, 27 * shut, '#fff8d0');
        dot(P, x + 7, -94, 12 * shut, dive ? '#e8181a' : INK);
        dot(P, x + 3, -101, 4.5 * shut, '#ffffff');
        const lid = dive * 12 + ink * 4;
        line(P, [[x - 28, -124 - br * 0.5 + (x < 0 ? -lid : lid)], [x + 28, -124 - br * 0.5 + (x < 0 ? lid : -lid)]], dark, 9);
      }
      if (ink) {
        ell(P, 40, -48, 20, 16, dark);
        glow(P.ctx, 76, -44, 50, '#20103a', 0.8);
        dot(P, 76, -44, 26 * ink, '#1a0c30');
        dot(P, 68, -53, 7, '#8a6ac8');
        for (const [x, y] of [[108, -62], [112, -30], [98, -84]]) dot(P, x, y, 6, '#1a0c30');
      } else line(P, [[2, -54], [18, -46 + a.roar * 10], [36, -56]], INK, 5);
    },
    // A crimson dragon with great wings, a long neck and horns. Fire sweep: the head reared far back, the chest
    // glowing. Wing gust: both wings swung forward in front of it.
    skyDragon(P, e, a) {
      const scale = '#d83028';
      const dark = '#8a1420';
      const gold = '#ffc850';
      const m = moves(e, a);
      const fire = m.wind('fireSweep');
      const gust = m.wind('wingGust');
      const flap = sway(a, 4, 16) + step(a, 0, 6);
      const wing = (dx, c, membrane) => {
        let tips = [[-44, -176 - flap], [-112, -160 - flap], [-134, -108 - flap * 0.6]];
        if (gust) tips = [[126, -112], [166, -66], [132, -10]];
        else if (fire) tips = [[-30, -188], [-96, -188], [-138, -140]];
        else if (m.go('wingGust')) tips = [[96, -20], [140, -36], [120, -6]];
        const [p, q, r] = tips.map(([x, y]) => [x + dx, y]);
        const root0 = [-4 + dx, -76];
        const inner = (u, v) => [((u[0] + v[0]) / 2) * 0.82 + root0[0] * 0.18, ((u[1] + v[1]) / 2) * 0.82 + root0[1] * 0.18];
        shape(P, [root0, p, inner(p, q), q, inner(q, r), r, inner(r, root0), [-30 + dx, -56]], membrane, true);
        for (const t of [p, q, r]) line(P, [root0, t], c, 4);
        limb(P, root0[0], root0[1], p[0], p[1], 7, c);
      };
      wing(34, dark, '#a8303a');
      const tail = sway(a, 2.6, 10);
      shape(P, [[-44, -66], [-100, -44 + tail * 0.5], [-140, -60 + tail], [-138, -46 + tail], [-96, -18 + tail * 0.5], [-40, -30]], scale, true);
      shape(P, [[-132, -62 + tail], [-168, -84 + tail], [-158, -52 + tail], [-172, -34 + tail], [-134, -42 + tail]], gold, true);
      for (const x of [-34, 26]) {
        lowerLimb(P, x, -40, x + step(a, x, 10), -8, 22, scale);
        for (const d of [4, 14, 22]) line(P, [[x + step(a, x, 10) + d - 6, -8], [x + step(a, x, 10) + d, -1]], '#f8f2dc', 4);
      }
      ell(P, -10, -54, 56, 34, scale);
      ell(P, 4, -42, 40, 18, gold);
      for (const x of [-12, 6, 22]) line(P, [[x, -56], [x + 4, -28]], '#d89028', 3);
      for (let x = -48; x <= -4; x += 16) shape(P, [[x, -82], [x + 6, -100], [x + 14, -84]], gold, true);
      // head position: reared back to breathe fire, thrust out while it burns
      let [hx, hy] = [82, -118 + sway(a, 2.2, 5)];
      if (fire || a.roar) [hx, hy] = [34, -160];
      else if (gust) [hx, hy] = [50, -154];
      else if (m.go('fireSweep')) [hx, hy] = [108, -84];
      limb(P, 30, -62, 44 - fire * 24, -104, 30, scale);
      limb(P, 44 - fire * 24, -104, hx, hy, 24, scale);
      if (fire) {
        glow(P.ctx, 34, -62, 55, '#ffd23a', 0.95);
        dot(P, 34, -62, 14 * fire, '#fff0a0');
      }
      for (const d of [-16, -2]) shape(P, [[hx + d, hy - 12], [hx + d - 24, hy - 40], [hx + d + 14, hy - 17]], '#f4e8c0', true);
      const open = Math.max(fire, a.roar, m.go('fireSweep') ? 1 : 0);
      shape(P, [[hx + 4, hy + 4], [hx + 44, hy + 6 + open * 18], [hx + 40, hy + 13 + open * 20], [hx, hy + 17]], dark, true);
      ell(P, hx, hy, 24, 21, scale);
      shape(P, [[hx + 6, hy - 15], [hx + 50, hy - 6 - open * 4], [hx + 48, hy + 7 - open * 4], [hx + 8, hy + 8]], scale, true);
      teeth(P, hx + 14, hx + 46, 4, () => hy + 6 - open * 3, () => hy + 14 - open * 3);
      dot(P, hx + 42, hy - 6 - open * 4, 3, INK);
      eye(P, hx + 6, hy - 6, 8, '#ffe34a');
      line(P, [[hx - 6, hy - 19], [hx + 18, hy - 11]], dark, 5);
      if (open) {
        glow(P.ctx, hx + 46, hy + 10, 20 + open * 26, '#ffb02a', 0.95);
        dot(P, hx + 44, hy + 9, 9 * open, '#fff0a0');
        for (const [x, y] of [[62, -14], [74, 6], [66, 22]]) dot(P, hx + x, hy + y, 5, '#ff8a1a');
      }
      wing(0, scale, '#f06a3a');
    },
    // A walking tower of blue steel and brass cogs with a chimney and one lamp eye. Saws: a great toothed blade
    // wound back in its fist. Laser: both arms out, the lens in its chest and its eye blazing.
    clockworkTitan(P, e, a) {
      const iron = '#56688c';
      const lite = '#7a90b8';
      const brass = '#d89a38';
      const m = moves(e, a);
      const saws = m.wind('sawGears');
      const beam = m.wind('laserLine');
      const tick = Math.floor((a.t || 0) * 4) * 0.4; // the cogs click round
      const turn = tick + e.x * 0.03;
      const br = sway(a, 3.2, 2);
      for (const s of [-1, 1]) {
        const lift = a.walk ? Math.max(0, Math.sin(a.ph + (s > 0 ? 0 : Math.PI))) * 10 : 0;
        const x = s * 38 + step(a, s > 0 ? 0 : Math.PI, 10);
        shape(P, [[x - 14, -56], [x + 14, -56], [x + 16, -14 - lift], [x - 16, -14 - lift]], mix(iron, '#000000', 0.3), true);
        shape(P, [[x - 22, -18 - lift], [x + 26, -18 - lift], [x + 30, -lift], [x - 22, -lift]], brass, true);
      }
      const far = beam ? [-112, -150] : saws ? [70, -52] : [-84, -58 + br];
      limb(P, -56, -130, far[0], far[1], 18, mix(iron, '#000000', 0.25));
      gear(P, far[0], far[1], 14, -turn, brass);
      shape(P, [[-60, -144 - br], [60, -144 - br], [68, -100], [46, -46], [-46, -46], [-68, -100]], iron, true);
      line(P, [[-60, -100], [60, -100]], '#2a3450', 4);
      gear(P, -28, -76, 17, turn, brass);
      gear(P, 6, -62, 11, -turn * 1.5, '#b8bcc8');
      ell(P, 24, -108 - br, 22, 22, brass); // chest lens
      ell(P, 24, -108 - br, 14, 14, beam ? '#ff3a2a' : '#8ae8ff');
      dot(P, 20, -113 - br, 4, '#ffffff');
      for (const [x, y] of [[-50, -134], [50, -134], [-40, -56], [40, -56]]) dot(P, x, y - br * 0.5, 4, '#e8d8a8');
      shape(P, [[-28, -182 - br], [-8, -196 - br], [30, -190 - br], [38, -146 - br], [-34, -146 - br]], lite, true); // head
      shape(P, [[-24, -212 - a.roar * 8], [-8, -212 - a.roar * 8], [-10, -188], [-22, -186]], '#4a4038', true);
      for (const [k, r] of [[0, 8], [1, 11]]) {
        const u = ((a.t || 0) * 0.8 + k * 0.5) % 1;
        dot(P, -18 - u * 18, -222 - u * 30, r * (0.5 + u * 0.5), 'rgba(230,230,240,0.55)');
      }
      shape(P, [[-4, -180 - br], [36, -178 - br], [36, -160 - br], [-4, -160 - br]], '#222a40', true);
      glow(P.ctx, 20, -170 - br, 20 + beam * 30, beam ? '#ff2a1a' : '#ffe34a', 0.9);
      dot(P, 20, -170 - br, 7 + beam * 4, beam ? '#ff6a4a' : '#ffe34a');
      line(P, [[2, -153 - br], [30, -153 - br]], '#222a40', 4);
      if (beam) {
        for (const y of [-108, -170]) {
          for (let i = 0; i < 3; i++) line(P, [[52 + i * 16, y - br - 8 - i * 3], [52 + i * 16, y - br + 8 + i * 3]], '#ff8a7a', 4);
        }
        line(P, [[-112, -166], [-122, -188], [-108, -184], [-114, -206]], '#9ae8ff', 4);
      }
      let near = [88, -64 - br];
      if (saws) near = [-4, -198];
      else if (beam) near = [104, -62];
      else if (m.go('sawGears')) near = [108, -44];
      else if (a.roar) near = [94, -168];
      ell(P, 58, -134 - br, 18, 16, brass);
      limb(P, 58, -132 - br, near[0], near[1], 20, iron);
      if (saws) saw(P, near[0] - 34, near[1] - 8, 30, tick * 3);
      else if (m.go('sawGears')) saw(P, near[0] + 16, near[1], 24, tick * 3);
      else gear(P, near[0], near[1], 17, turn * 1.3, brass);
    },
    // A rose queen grown out of a knot of thorny roots. Vines: she bends and drives both hands into the soil, thorns
    // bursting up round her. Seeds: two glowing pods held high.
    brambleQueen(P, e, a) {
      const stem = '#1f5a34';
      const leaf = '#6ac83a';
      const rose = '#e8306a';
      const deep = '#a81850';
      const m = moves(e, a);
      const vine = m.wind('vineMarch');
      const seed = m.wind('seedPods');
      const s0 = sway(a, 1.9, 4);
      const bow = vine * 26;
      const thorn = (x, y, dx, dy) => shape(P, [[x, y - 5], [x + dx, y + dy], [x, y + 5]], '#f0f0c0', true);
      for (const [x, y] of [[-82, -4], [-52, -2], [50, -2], [84, -6]]) {
        limb(P, 0, -20, x * 0.55, -26 - s0 * (x < 0 ? 0.5 : -0.5), 13, '#5a3a20');
        limb(P, x * 0.55, -26 - s0 * (x < 0 ? 0.5 : -0.5), x, y, 9, '#5a3a20');
        thorn(x * 0.55, -28, 0, -16);
      }
      shape(P, [[-34, -4], [-14, -40], [-28, -108 + bow], [32, -108 + bow], [14, -40], [36, -4], [0, -14]], stem);
      for (const [x, y, d] of [[-16, -40, -1], [16, -54, 1], [-20, -80, -1], [21, -86, 1]]) thorn(x, y + bow * 0.4, d * 20, -2);
      const hy = -132 + bow + s0 * 0.5;
      const hx = s0 + vine * 14;
      // petal collar behind her head
      for (const [x, y] of [[-34, 4], [-28, -24], [-8, -36], [20, -32], [34, -12], [32, 14]]) ell(P, hx + x, hy + y, 21, 19, deep);
      for (const [x, y] of [[-24, 16], [-24, -12], [0, -26], [22, -16], [24, 12]]) ell(P, hx + x, hy + y, 16, 14, rose);
      ell(P, hx + 2, hy + 2, 22, 25, '#f8d0b8');
      for (const x of [-6, 13]) eye(P, hx + x, hy - 3, 6.5, '#d8ff6a');
      line(P, [[hx - 15, hy - 17], [hx - 2, hy - 11]], '#5a1030', 4);
      line(P, [[hx + 9, hy - 11], [hx + 22, hy - 17]], '#5a1030', 4);
      const open = Math.max(vine, seed, a.roar);
      ell(P, hx + 6, hy + 14, 8, 3 + open * 5, '#a81040');
      shape(P, [[hx - 18, hy - 22], [hx - 24, hy - 50], [hx - 8, hy - 34], [hx + 3, hy - 58], [hx + 13, hy - 34], [hx + 28, hy - 50], [hx + 22, hy - 22]], '#ffd84a', true);
      dot(P, hx + 3, hy - 34, 4.5, rose);
      for (const s of [-1, 1]) {
        let [x, y] = [s * 62, -78 + sway(a, 2.3, 7, s) + step(a, s, 5)];
        if (vine) [x, y] = [s * 58 + 16, -12];
        else if (seed || a.roar) [x, y] = [s * 62, -188];
        else if (m.go('seedPods')) [x, y] = [s * 40 + 52, -118];
        limb(P, s * 22, -96 + bow, s * 52 + (vine ? 16 : 0), seed ? -110 : -68 + bow * 0.4, 10, stem);
        limb(P, s * 52 + (vine ? 16 : 0), seed ? -110 : -68 + bow * 0.4, x, y, 8, stem);
        shape(P, [[x, y], [x + s * 24, y - 14], [x + s * 20, y + 4], [x + s * 28, y + 12], [x + s * 6, y + 10]], leaf, true);
        if (seed) {
          glow(P.ctx, x, y - 20, 34, '#d8ff6a', 0.9);
          ell(P, x, y - 20, 16 * seed, 21 * seed, '#b8d83a');
          line(P, [[x, y - 40], [x, y]], '#6a7a1a', 3);
          shape(P, [[x - 6, y - 40], [x, y - 54], [x + 8, y - 40]], leaf, true);
        }
      }
      if (vine) {
        for (const x of [-98, -72, 92, 118]) {
          const tall = (x > 0 ? 70 : 48) * vine;
          shape(P, [[x - 10, -2], [x - 4, -tall * 0.6], [x + 6, -tall], [x + 4, -tall * 0.5], [x + 12, -2]], stem, true);
          thorn(x - 3, -tall * 0.5, -14, -6);
        }
      }
    },
    // A great dark hound with three heads and manes of flame. Fire: all three heads lift with fire in their jaws.
    // Charge: it crouches, heads low, pawing up dust.
    threeHeadedHound(P, e, a) {
      const fur = '#7a5678';
      const dark = '#341c38';
      const muzzle = '#c094a0';
      const m = moves(e, a);
      const fire = m.wind('fireFan');
      const charge = m.wind('doubleCharge');
      const run = m.go('doubleCharge');
      const br = sway(a, 3, 2.5);
      const flick = sway(a, 11, 4);
      P.ctx.translate(-charge * 16 + (run ? 14 : 0), 0);
      const low = charge * 18;
      for (const [x, far] of [[-52, true], [24, true], [-30, false], [44, false]]) {
        let fx = x + (run ? (x > 0 ? 26 : -26) : step(a, x * 0.1, 13));
        let fy = -5;
        if (charge && x === 44) [fx, fy] = [78, -26]; // the pawing foot
        limb(P, x, -48 + low, fx, fy, 18, far ? dark : fur);
        ell(P, fx + 7, fy, 13, 7, far ? dark : fur);
        for (const d of [8, 15]) line(P, [[fx + d, fy + 1], [fx + d + 5, fy + 4]], '#f8f2dc', 3);
      }
      const tail = [[-58, -62 + low], [-92, -96 - charge * 10 + sway(a, 4, 6)]];
      limb(P, tail[0][0], tail[0][1], tail[1][0], tail[1][1], 13, fur);
      const [tx, ty] = tail[1];
      shape(P, [[tx - 8, ty + 6], [tx - 18, ty - 18 - flick], [tx - 2, ty - 8], [tx + 4, ty - 26 + flick], [tx + 10, ty - 2]], '#ff7a1a', true);
      ell(P, -10, -56 + low * 0.7 + br * 0.4, 58, 30 + br * 0.5, fur);
      ell(P, 2, -42 + low * 0.7, 36, 13, '#8a5a78');
      // mane flames along his neck
      for (const [x, y, h] of [[-26, -80, 24], [-6, -84, 34], [14, -82, 28]]) {
        shape(P, [[x - 10, y + 8 + low * 0.7], [x - 8, y - h - flick + low], [x + 2, y - h * 0.4 + low], [x + 10, y - h * 0.8 + flick + low], [x + 14, y + 6 + low * 0.7]], '#ff7a1a', true);
      }
      // the three heads: far, upper, near; [x, y]
      let heads = [[6, -120], [56, -84], [40, -36]];
      if (fire) heads = [[-8, -140], [56, -112], [62, -50]];
      else if (charge) heads = [[16, -82], [62, -56], [48, -20]];
      else if (run) heads = [[34, -94], [72, -66], [56, -32]];
      const open = fire || a.roar ? 1 : run ? 0.6 : 0.12 + Math.abs(sway(a, 2, 0.15));
      for (const [i, [x0, y0]] of heads.entries()) {
        const x = x0 + step(a, i * 2, 3);
        const y = y0 + sway(a, 3.3, 3, i * 2.1);
        limb(P, 14 + i * 3, -60 + low, x, y, 22, i ? fur : dark);
        shape(P, [[x - 14, y - 8], [x - 16, y - 34], [x, y - 18]], dark, true);
        shape(P, [[x + 2, y - 16], [x + 8, y - 34], [x + 15, y - 12]], dark, true);
        shape(P, [[x + 8, y + 4], [x + 40, y + 6 + open * 14], [x + 34, y + 13 + open * 15], [x + 6, y + 15]], dark, true);
        ell(P, x, y, 23, 21, i ? fur : mix(fur, '#000000', 0.2));
        shape(P, [[x + 8, y - 10], [x + 42, y - 3], [x + 42, y + 8], [x + 8, y + 9]], muzzle, true);
        teeth(P, x + 16, x + 40, 3, () => y + 7, () => y + 15);
        ell(P, x + 42, y - 2, 4.5, 4, INK);
        eye(P, x + 7, y - 6, 8, '#ffe34a');
        line(P, [[x - 3, y - 17], [x + 17, y - 9]], dark, 4);
        if (fire) {
          glow(P.ctx, x + 46, y + 10, 30, '#ff9a2a', 0.95);
          dot(P, x + 46, y + 11, 12 * fire, '#ff7a1a');
          dot(P, x + 47, y + 9, 6 * fire, '#fff0a0');
        }
        if (charge) for (const [dx, dy, r] of [[52, -6, 5], [62, -12, 7]]) dot(P, x + dx, y + dy, r, 'rgba(240,240,250,0.8)');
      }
      if (charge) {
        for (const [x, y, r] of [[64, -8, 12], [44, -18, 8], [-86, -10, 14], [-108, -24, 9]]) dot(P, x, y, r, 'rgba(220,200,180,0.85)');
      }
    },
    // The last one: a tall black-cloaked lord edged in pale light, great horns, a crown and burning eyes. Shadows: the
    // cloak spread wide like wings, two faces in its folds. Orbs: a great dark star held over his head.
    shadowLord(P, e, a) {
      const cloak = '#140a24';
      const lining = '#c02878';
      const trim = '#ffd8ff';
      const m = moves(e, a);
      const copy = m.wind('shadowCopies');
      const orb = m.wind('darkOrbs');
      P.ctx.translate(0, -6 + sway(a, 2, 5));
      halo(P.ctx, 0, -86, 118, '255,214,255', 0.72); // he would sink into the night without it
      const hem = step(a, 0, 8) + sway(a, 2.8, 5);
      const wide = copy * 62;
      const outer = [[-42 - wide + hem, -6], [-30 - wide * 0.7, -54], [-44 - wide, -120 - copy * 20], [-20, -114], [0, -122], [20, -114], [44 + wide, -120 - copy * 20], [30 + wide * 0.7, -54], [44 + wide + hem * 0.5, -6], [26, -24], [12, 2], [-2, -20], [-18, 0], [-28, -22]];
      shape(P, outer, cloak, true);
      line(P, [...outer, outer[0]], trim, 2);
      shape(P, [[-16, -112], [18, -112], [10, -20], [-8, -20]], lining, true);
      shape(P, [[-10, -108], [12, -108], [4, -44], [-2, -44]], cloak, true);
      if (copy) {
        for (const s of [-1, 1]) {
          const x = s * 62;
          ell(P, x, -80, 15, 17, '#3a1a5a');
          for (const d of [-5, 7]) dot(P, x + d, -82, 3.5, '#ff8ae8');
          shape(P, [[x - 12, -92], [x - 18, -110], [x - 3, -96]], '#3a1a5a', true);
          shape(P, [[x + 4, -96], [x + 18, -110], [x + 13, -90]], '#3a1a5a', true);
        }
      }
      for (const s of [-1, 1]) shape(P, [[s * 14, -112], [s * 46, -138], [s * 30, -108]], lining, true); // collar
      ell(P, 4, -130, 21, 22, '#0a0414');
      for (const s of [-1, 1]) {
        shape(P, [[s * 10, -146], [s * 40, -160], [s * 42, -188], [s * 30, -167], [s * 16, -158]], '#f0e0ff', true);
      }
      shape(P, [[-12, -148], [-10, -168], [-2, -156], [5, -174], [12, -156], [20, -168], [20, -148]], '#ffd84a', true);
      for (const x of [-2, 15]) {
        glow(P.ctx, x, -132, 12 + Math.max(copy, orb) * 8, '#ff4ad8', 1);
        shape(P, [[x - 7, -136], [x + 7, -132], [x + 2, -128], [x - 5, -129]], '#ff8ae8', true);
        dot(P, x, -131, 2, '#ffffff');
      }
      line(P, [[-3, -119], [2, -116], [6, -119], [10, -116], [15, -119]], '#ff8ae8', 2);
      const up = Math.max(orb, a.roar);
      for (const s of [-1, 1]) {
        let [x, y] = [s * 56, -70 + sway(a, 2.5, 6, s * 2)];
        if (up) [x, y] = [s * 34, -184];
        else if (copy) [x, y] = [s * 112, -138];
        else if (m.go('darkOrbs') || m.go('shadowCopies')) [x, y] = [s * 20 + 52, -80];
        limb(P, s * 26, -106, x, y, 9, cloak);
        line(P, [[s * 26, -110], [x, y - 4]], trim, 2);
        ell(P, x, y, 7, 7, '#f0e0ff');
        for (const d of [-8, 0, 8]) line(P, [[x, y], [x + s * 12, y + d]], '#f0e0ff', 3);
        if (!orb) {
          glow(P.ctx, x + s * 8, y, 18, '#ff4ad8', 0.9);
          dot(P, x + s * 8, y, 5, '#ffc8f4');
        }
      }
      if (orb) {
        glow(P.ctx, 0, -222, 62, '#ff4ad8', 0.95);
        ell(P, 0, -222, 30 * orb, 30 * orb, '#1a0430');
        for (let i = 0; i < 5; i++) {
          const g = (i * Math.PI * 2) / 5 + (a.t || 0) * 3;
          dot(P, Math.cos(g) * 42, -222 + Math.sin(g) * 42, 6, '#ff8ae8');
        }
        dot(P, -8, -230, 7, '#ff8ae8');
      }
    },
  };

  SH.spritesBosses2 = { BOSS_ART };
  if (typeof module !== 'undefined') module.exports = SH.spritesBosses2;
})(typeof globalThis !== 'undefined' ? globalThis : this);
