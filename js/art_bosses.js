'use strict';
// Placeholder sprites for the bosses that have no drawing of their own in sprites.js, one silhouette each. Same
// conventions as there: (P, e, a), origin at the boss's feet, facing +x, up is -y, a = {wind, strike, walk, ph, roar}.
// Each fills about the hit box boss_list.js gives it.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const draw = typeof require !== 'undefined' ? require('./draw.js') : SH.draw;
  const { INK, mix, ell, shape, limb, lowerLimb, glow } = draw;

  const step = (a, k) => (a.walk ? Math.sin(a.ph + k) * 7 : 0);

  // A light (no outline) line through points, for cracks, strings and whiskers.
  function line(P, pts, color, w) {
    P.ctx.strokeStyle = color;
    P.ctx.lineWidth = w;
    P.ctx.beginPath();
    pts.forEach((p, i) => (i ? P.ctx.lineTo(p[0], p[1]) : P.ctx.moveTo(p[0], p[1])));
    P.ctx.stroke();
  }

  const BOSS_ART = {
    // Long and very low, with a huge pair of jaws.
    swampCrocodile(P, e, a) {
      const hide = '#4f8a3c';
      const dark = '#2f5a26';
      const open = Math.max(a.wind, a.strike) * 20 + a.roar * 16;
      for (const x of [-48, -22, 22, 46]) lowerLimb(P, x, -20, x + step(a, x), -2, 14, hide);
      shape(P, [[-40, -44], [-112, -24], [-150, -8 - step(a, 2)], [-100, -8], [-40, -14]], hide, true); // tail
      ell(P, -4, -30, 62, 24, hide);
      ell(P, 0, -20, 50, 10, '#c8cc7a'); // belly
      for (let x = -56; x <= 30; x += 17) shape(P, [[x, -50], [x + 8, -66], [x + 16, -50]], dark, true); // ridge
      shape(P, [[44, -46 - open], [118, -30 - open], [122, -22 - open], [46, -24]], hide, true); // upper jaw
      shape(P, [[44, -22], [116, -16 + open * 0.3], [112, -8 + open * 0.3], [42, -8]], dark, true); // lower jaw
      for (let x = 62; x < 116; x += 12) {
        shape(P, [[x, -26 - open * 0.8], [x + 4, -17 - open * 0.8], [x + 8, -26 - open * 0.8]], '#f6f0dc', true);
        shape(P, [[x + 4, -18 + open * 0.3], [x + 8, -26 + open * 0.3], [x + 12, -18 + open * 0.3]], '#f6f0dc', true);
      }
      ell(P, 54, -52 - open, 11, 10, hide); // eye bump
      ell(P, 57, -53 - open, 5, 6, '#ffe34a');
      ell(P, 58, -53 - open, 1.6, 4.5, INK);
    },
    // Claws in front, a tail that curls over its back with the sting hanging ahead.
    sandScorpion(P, e, a) {
      const shell = '#c8873a';
      const dark = '#7a4a1c';
      for (const x of [-42, -16, 10, 34]) {
        limb(P, x, -28, x - 16 + step(a, x), -44, 7, dark);
        limb(P, x - 16 + step(a, x), -44, x - 28 + step(a, x), -2, 6, dark);
      }
      const lift = a.wind * 18;
      let px = -52;
      let py = -40;
      for (const [x, y, r] of [[-78, -62, 17], [-80, -94, 15], [-56, -118, 13], [-22, -124 - lift, 12]]) {
        limb(P, px, py, x, y, 14, shell);
        ell(P, x, y, r, r, shell);
        px = x;
        py = y;
      }
      shape(P, [[-16, -132 - lift], [20 + a.strike * 22, -116 - lift], [28 + a.strike * 26, -92 - lift], [4, -116 - lift]], '#e84a2a', true); // sting
      ell(P, -14, -34, 46, 24, shell);
      for (const x of [-38, -18, 2]) line(P, [[x, -56], [x + 6, -34], [x, -14]], dark, 3);
      ell(P, 34, -38, 24, 20, shell);
      for (const [y, s] of [[-58, 1], [-20, -1]]) {
        limb(P, 40, -36, 62 - a.wind * 10, y, 12, dark);
        const cx = 80 - a.wind * 10 + a.strike * 12;
        ell(P, cx - 8, y, 16, 13, shell);
        shape(P, [[cx, y - 12], [cx + 30, y - 6 * s], [cx + 8, y]], shell, true);
        shape(P, [[cx, y + 10], [cx + 26, y + 4 * s], [cx + 6, y + 1]], shell, true);
      }
      ell(P, 44, -48, 4, 4, INK);
      ell(P, 54, -46, 4, 4, INK);
    },
    // A round faceted body on eight long arched legs.
    crystalSpider(P, e, a) {
      const body = '#3a9ab8';
      const dark = '#1d4a6a';
      for (let i = 0; i < 4; i++) {
        for (const s of [-1, 1]) {
          const kx = s * (38 + i * 17);
          const tuck = e.y > 4 ? 26 : 0;
          const fx = s * (48 + i * 22 - tuck) + step(a, i * 1.7 + s);
          limb(P, s * 14, -42, kx, -96 + i * 9, 7, dark);
          limb(P, kx, -96 + i * 9, fx, -2 - tuck, 6, dark);
        }
      }
      glow(P.ctx, -8, -52, 70, '#7af4ff', 0.35);
      ell(P, -12, -48, 42, 34, body);
      for (const [x, y, h] of [[-36, -66, 26], [-14, -74, 38], [8, -70, 24]]) {
        shape(P, [[x, y], [x + 8, y - h], [x + 17, y + 2]], '#a8f4ff', true);
      }
      ell(P, 32, -38, 24, 20, body);
      for (const [x, y, r] of [[34, -44, 5], [46, -42, 5], [30, -34, 3], [50, -32, 3]]) ell(P, x, y, r, r, '#ff5ac8');
      const bite = a.wind * 6 + a.strike * 6;
      shape(P, [[40, -24], [46 + bite, -6], [50, -24]], '#f4f0ff', true);
      shape(P, [[52, -26], [62 + bite, -12], [58, -28]], '#f4f0ff', true);
    },
    // Huge wings, a white head, a hooked beak; it hangs in the air with its talons down.
    stormEagle(P, e, a) {
      const feather = '#4a5a8a';
      const flap = a.wind > 0 ? -28 : [-22, 0, 24][P.boil];
      const wing = (s, c) =>
        shape(P, [[-6, -58], [s * 62, -86 + flap], [s * 128, -70 + flap * 1.5], [s * 96, -52 + flap], [s * 104, -38 + flap * 0.6], [s * 66, -40], [s * 62, -28], [6, -40]], c, true);
      glow(P.ctx, 0, -50, 100, '#8ab4ff', 0.25 + a.wind * 0.3);
      wing(-1, mix(feather, '#000000', 0.25));
      shape(P, [[-24, -50], [-66, -38], [-60, -26], [-20, -34]], feather, true); // tail
      for (const x of [-4, 16]) {
        limb(P, x, -30, x + a.strike * 8, -12, 5, '#e8b030');
        for (const d of [-8, 0, 9]) line(P, [[x + a.strike * 8, -12], [x + d + a.strike * 8, -2]], '#e8b030', 3);
      }
      ell(P, 0, -46, 30, 22, feather);
      wing(1, feather);
      ell(P, 30, -66, 18, 16, '#f4f4f8');
      shape(P, [[42, -74], [68, -64], [62, -48], [54, -60], [42, -58]], '#ffc83a', true); // beak
      ell(P, 36, -69, 4, 4, '#ffe34a');
      ell(P, 37, -69, 2, 2, INK);
      line(P, [[-30, -92], [-18, -108], [-24, -108], [-10, -126]], '#ffe86a', 3);
    },
    // A tall thin hooded skeleton with a long scythe.
    boneReaper(P, e, a) {
      const robe = '#2a2438';
      const float = Math.sin(a.ph * 2 + P.boil) * 2;
      P.ctx.translate(0, float);
      shape(P, [[-30, -2], [-18, -20], [-24, -92], [-10, -118], [14, -118], [22, -92], [32, -4], [16, -16], [2, -2], [-14, -16]], robe, true);
      ell(P, 4, -122, 20, 20, robe); // hood
      ell(P, 9, -119, 12, 13, '#e8e2cc');
      for (const x of [6, 15]) ell(P, x, -121, 3, 4, INK);
      ell(P, 15, -121, 1.5, 1.5, '#9affc8');
      line(P, [[3, -111], [16, -111]], INK, 2);
      const up = e.state === 'windup' ? a.wind : 0;
      const hx = 28 - up * 36 + a.strike * 24;
      const hy = -72 - up * 40 + a.strike * 20;
      limb(P, 8, -94, hx, hy, 5, '#e8e2cc');
      P.ctx.save();
      P.ctx.translate(hx, hy);
      P.ctx.rotate(-0.15 - up * 0.9 + a.strike * 1.4);
      limb(P, 0, 62, 0, -70, 5, '#6b4528');
      shape(P, [[-2, -74], [34, -84], [64, -62], [74, -34], [52, -56], [26, -66], [0, -64]], '#cfd8e8', true); // blade
      P.ctx.restore();
    },
    // Broad shoulders, fists to the ground, a small head.
    templeApe(P, e, a) {
      const fur = '#7a5a2a';
      const dark = mix(fur, '#000000', 0.3);
      const air = e.y > 4;
      const up = Math.max(a.wind, a.roar);
      for (const s of [-1, 1]) lowerLimb(P, s * 18, -40, s * 26 + step(a, s), air ? -16 : -4, 24, fur);
      limb(P, -34, -92, -62, -40 - up * 84, 22, dark);
      ell(P, -62, -34 - up * 90, 17, 15, dark);
      ell(P, 0, -76, 48, 40, fur);
      ell(P, 8, -66, 26, 24, '#d8a860');
      ell(P, 16, -114 + a.wind * 6, 22, 21, fur);
      ell(P, 22, -110 + a.wind * 6, 16, 14, '#e8c080');
      for (const x of [17, 30]) ell(P, x, -115 + a.wind * 6, 3, 3, INK);
      ell(P, 26, -101 + a.wind * 6, 7, 3 + a.roar * 5, '#4a1a14');
      shape(P, [[2, -132], [12, -144], [18, -132], [28, -146], [32, -128], [6, -126]], '#e8c04a', true); // temple crown
      limb(P, 34, -92, 62 + a.strike * 10, -26 - up * 98, 24, fur);
      ell(P, 62 + a.strike * 10, -18 - up * 104, 19, 16, fur);
    },
    // A huge domed head with great eyes on a nest of curling arms; it never leaves its spot.
    deepKraken(P, e, a) {
      const skin = '#6a3a8a';
      const wave = (k) => Math.sin(P.boil * 2 + k * 2) * 8;
      for (const [s, i] of [[-1, 0], [-1, 1], [-1, 2], [1, 0], [1, 1], [1, 2]]) {
        const x = s * (40 + i * 34);
        limb(P, s * (20 + i * 12), -44, x, -12 - i * 5, 20 - i * 3, skin);
        limb(P, x, -12 - i * 5, x + s * 24, -40 - wave(i + s) - a.wind * 30, 11, skin);
      }
      shape(P, [[-72, -34], [-86, -104], [-58, -158], [0, -176 - a.wind * 8], [58, -158], [86, -104], [72, -34], [0, -22]], skin);
      for (const [x, y, r] of [[-46, -140, 8], [-60, -96, 6], [30, -154, 7]]) ell(P, x, y, r, r, '#a46ac8');
      for (const x of [-4, 48]) {
        ell(P, x, -92, 21, 24 - a.wind * 8, '#f4f0c8');
        ell(P, x + 6, -90, 8, 13, a.wind > 0 ? '#e8181a' : INK);
      }
      shape(P, [[8, -52], [34, -58], [24, -36 + a.roar * 10]], '#e8a84a', true); // beak
    },
    // A long neck, a horned head, big wings.
    skyDragon(P, e, a) {
      const scale = '#c83a2a';
      const dark = mix(scale, '#000000', 0.3);
      const flap = e.y > 4 || a.wind > 0 ? [-40, -10, 26][P.boil] : 0;
      shape(P, [[-20, -76], [-92, -158 - flap], [-128, -108 - flap], [-100, -96], [-112, -66], [-74, -74], [-56, -50]], dark, true); // wing
      shape(P, [[-50, -52], [-128, -36], [-156, -62 + step(a, 1)], [-140, -20], [-48, -24]], scale, true); // tail
      for (const x of [-30, 24]) lowerLimb(P, x, -36, x + step(a, x), -3, 18, scale);
      ell(P, -10, -52, 56, 32, scale);
      ell(P, 0, -40, 40, 15, '#f0c060');
      const lean = a.wind * 12 - a.strike * 16;
      limb(P, 30, -60, 54 - lean, -98, 26, scale);
      limb(P, 54 - lean, -98, 76 - lean, -112, 22, scale);
      ell(P, 80 - lean, -116, 24, 19, scale);
      shape(P, [[88 - lean, -126], [126 - lean, -112], [122 - lean, -104], [90 - lean, -106]], scale, true);
      shape(P, [[92 - lean, -106], [118 - lean, -98 + a.wind * 8], [90 - lean, -94]], dark, true);
      for (const x of [62, 76]) shape(P, [[x - lean, -130], [x - 16 - lean, -154], [x + 10 - lean, -132]], '#f4e8c0', true);
      ell(P, 88 - lean, -120, 5, 5, '#ffe34a');
      if (a.wind > 0.2) glow(P.ctx, 126 - lean, -104, 24 + a.wind * 20, '#ffb02a', 0.9);
      shape(P, [[-6, -76], [-52, -150 - flap], [-88, -112 - flap], [-60, -100], [-66, -72], [-36, -84], [-24, -60]], scale, true);
    },
    // A walking iron tower: boxes, rivets, gears, a chimney and one eye.
    clockworkTitan(P, e, a) {
      const iron = '#8a7a6a';
      const brass = '#c8903a';
      const gear = (x, y, r, turn) => {
        for (let i = 0; i < 8; i++) {
          const g = turn + (i * Math.PI) / 4;
          limb(P, x, y, x + Math.cos(g) * (r + 7), y + Math.sin(g) * (r + 7), 7, brass);
        }
        ell(P, x, y, r, r, brass);
        ell(P, x, y, r * 0.35, r * 0.35, INK);
      };
      const turn = e.x * 0.03 + a.wind * 6;
      for (const s of [-1, 1]) {
        const x = s * 34 + step(a, s);
        shape(P, [[x - 16, -52], [x + 16, -52], [x + 18, -2], [x - 18, -2]], mix(iron, '#000000', 0.3), true);
      }
      shape(P, [[-58, -138], [58, -138], [66, -48], [-66, -48]], iron, true);
      gear(-24, -94, 20, turn);
      gear(20, -76, 14, -turn * 1.4);
      shape(P, [[-30, -176], [32, -176], [36, -136], [-34, -136]], iron, true); // head
      shape(P, [[-24, -198 - a.roar * 6], [-8, -198 - a.roar * 6], [-10, -176], [-22, -176]], '#4a4038', true);
      ell(P, 14, -157, 13, 13, a.wind > 0 ? '#ff3a1a' : '#ffe34a');
      ell(P, 17, -157, 5, 5, INK);
      for (const [x, y] of [[-48, -128], [48, -128], [-54, -58], [54, -58]]) ell(P, x, y, 4, 4, '#d8c8a8');
      const up = Math.max(a.wind, a.roar);
      limb(P, 58, -122, 88, -74 - up * 60, 18, iron);
      gear(90, -66 - up * 68, 16, turn * 2);
    },
    // A rose queen grown from a thorny stem: she never walks.
    brambleQueen(P, e, a) {
      const stem = '#2f7a34';
      const rose = '#d8305e';
      const sway = Math.sin(P.boil * 2) * 3;
      for (const [x, y] of [[-70, -4], [-46, -2], [44, -2], [72, -6]]) limb(P, 0, -18, x, y, 11, '#4a3a20');
      shape(P, [[-22, -6], [-12, -62], [-30, -112], [34, -112], [12, -62], [24, -6]], stem);
      for (const [x, y, d] of [[-16, -40, -1], [14, -54, 1], [-20, -86, -1], [20, -92, 1]]) {
        shape(P, [[x, y - 6], [x + d * 18, y - 2], [x, y + 6]], '#e8f0b0', true); // thorns
      }
      const up = Math.max(a.wind, a.roar);
      for (const s of [-1, 1]) {
        limb(P, s * 16, -94, s * (48 + up * 8), -74 - up * 62 + sway, 9, stem);
        shape(P, [[s * (44 + up * 8), -80 - up * 62], [s * (72 + up * 8), -92 - up * 66], [s * (56 + up * 8), -62 - up * 62]], '#5aa83c', true);
      }
      for (const [x, y] of [[-28, -128], [-20, -154], [20, -154], [28, -128], [0, -112]]) ell(P, x + sway, y, 19, 17, rose);
      ell(P, sway, -136, 23, 24, '#f4c8b0'); // face
      for (const x of [-4, 12]) ell(P, x + sway, -140, 3, 4, INK);
      line(P, [[-4 + sway, -124], [4 + sway, -127 + a.roar * 5], [13 + sway, -124]], '#8a1a3a', 3);
      shape(P, [[-20 + sway, -156], [-24 + sway, -180], [-8 + sway, -166], [2 + sway, -186], [10 + sway, -166], [26 + sway, -180], [22 + sway, -156]], '#ffd84a', true);
    },
    // A heavy hound with three heads.
    threeHeadedHound(P, e, a) {
      const fur = '#5a3a3a';
      const dark = '#2a1418';
      const crouch = a.wind * 14;
      P.ctx.translate(-a.wind * 8 + a.strike * 14, crouch);
      for (const x of [-46, -24, 22, 44]) lowerLimb(P, x, -42, x + step(a, x * 0.1) * 1.6, -2 - crouch, 17, fur);
      shape(P, [[-52, -60], [-92, -90 + a.wind * 20], [-86, -74], [-54, -44]], dark, true);
      ell(P, -8, -52, 56, 28, fur);
      ell(P, 0, -40, 38, 12, '#a8605a');
      for (const [x, y] of [[26, -96], [48, -68], [30, -40]]) {
        limb(P, 12, -56, x, y, 20, fur);
        ell(P, x + 8, y, 19, 16, fur);
        shape(P, [[x + 20, y - 6], [x + 48, y + 2], [x + 44, y + 10], [x + 18, y + 8]], fur, true);
        shape(P, [[x - 6, y - 12], [x - 2, y - 30], [x + 10, y - 14]], dark, true);
        ell(P, x + 14, y - 5, 4, 3.5, '#ff6a1a');
        ell(P, x + 48, y + 2, 3.4, 3, INK);
        if (a.wind > 0.2 || a.strike > 0 || a.roar) {
          glow(P.ctx, x + 38, y + 10, 14 + a.wind * 12, '#ff9a2a', 0.9);
          shape(P, [[x + 26, y + 6], [x + 32, y + 16], [x + 36, y + 7]], '#ffffff', true);
        }
      }
    },
    // A floating cloak with horns and two burning eyes: the shadows look exactly like him.
    shadowLord(P, e, a) {
      const cloak = '#2a1248';
      const float = Math.sin(a.ph * 2 + P.boil) * 3 - 4;
      P.ctx.translate(0, float);
      glow(P.ctx, 0, -80, 105, '#ff5ae0', 0.5 + a.wind * 0.3);
      shape(P, [[-44, -6], [-24, -30], [-34, -112], [-58, -128], [-18, -120], [0, -136], [20, -120], [58, -130], [34, -112], [28, -30], [46, -4], [22, -16], [8, 0], [-8, -18], [-24, -2]], cloak, true);
      shape(P, [[-12, -100], [14, -100], [6, -40], [-6, -40]], '#7a2a8a', true);
      ell(P, 4, -130, 19, 19, '#120818');
      for (const s of [-1, 1]) shape(P, [[s * 12, -142], [s * 34, -170], [s * 20, -134]], '#e8d8f8', true);
      for (const x of [0, 14]) ell(P, x, -131, 4.5, 3, '#ff4ad8');
      const up = Math.max(a.wind, a.roar);
      for (const s of [-1, 1]) {
        limb(P, s * 26, -106, s * 52, -70 - up * 62, 9, cloak);
        glow(P.ctx, s * 54, -66 - up * 66, 16 + up * 14, '#ff4ad8', 0.9);
        ell(P, s * 54, -66 - up * 66, 7, 7, '#f8a8f0');
      }
    },
  };

  SH.artBosses = { BOSS_ART };
  if (typeof module !== 'undefined') module.exports = SH.artBosses;
})(typeof globalThis !== 'undefined' ? globalThis : this);
