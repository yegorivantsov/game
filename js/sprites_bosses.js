'use strict';
// The bosses of worlds 1-8, one character each. Conventions in boss_kit.js; each fills about the hit box boss_list.js
// gives him and has a pose per attack. art.js tints them (world hue, red telegraph, white when hit).
(function (root) {
  const SH = (root.SH = root.SH || {});
  const draw = typeof require !== 'undefined' ? require('./draw.js') : SH.draw;
  const kit = typeof require !== 'undefined' ? require('./boss_kit.js') : SH.bossKit;
  const { INK, mix, lerp, ell, shape, limb, lowerLimb, glow, halo } = draw;
  const { step, sway, moves, line, dot, eye, teeth } = kit;

  const BOSS_ART = {
    // A round-bellied mossy troll with tusks and a nail-studded club. Slam: the club high over his head in both hands.
    // Throw: a boulder held up behind him, the club trailing on the ground.
    troll(P, e, a) {
      const tp = e.phase || 1;
      const m = moves(e, a);
      const slam = m.wind('clubSlam');
      const rock = m.wind('rockThrow');
      const skin = mix('#7f8a6c', '#c0583a', (tp - 1) * 0.2);
      const dark = mix(skin, '#000000', 0.3);
      const br = sway(a, 2.4, 3);
      if (tp >= 2) glow(P.ctx, 0, -80, 110, tp >= 3 ? '#ff3a1a' : '#ff9a2a', 0.2 + (tp - 2) * 0.12);
      for (const s of [-1, 1]) {
        const x = s * 24 + step(a, s > 0 ? 0 : Math.PI, 11);
        limb(P, s * 18, -48, x, -12, 26, dark);
        ell(P, x + 7, -8, 19, 9, dark); // big feet
      }
      // far arm: hangs; holds the boulder up for the throw; flung forward after it
      const far = rock ? [-44, -164] : m.go('rockThrow') ? [62, -104] : [-52, -52 - a.roar * 90];
      limb(P, -28, -108, far[0], far[1], 19, dark);
      ell(P, far[0], far[1], 12, 11, dark);
      if (rock) {
        shape(P, [[-76, -176], [-70, -204], [-40, -214], [-14, -196], [-18, -172], [-44, -160]], '#9a948c', true);
        line(P, [[-60, -196], [-46, -188], [-50, -176]], '#5a544c', 3);
      }
      ell(P, -4 - slam * 6, -84, 50 + br * 0.4, 44 + br, skin); // hunched body
      ell(P, 10 - slam * 6, -74, 30, 28 + br * 0.6, mix(skin, '#f0e0b0', 0.45)); // belly
      dot(P, 16 - slam * 6, -66, 3.5, dark);
      shape(P, [[-34, -56], [36, -56], [30, -30], [16, -40], [2, -28], [-12, -40], [-30, -30]], '#7a5230', true);
      line(P, [[-32, -54], [34, -54]], '#3a2412', 6);
      // moss and two toadstools grow on his back
      ell(P, -36, -114 - br, 20, 11, '#4f8a3c');
      ell(P, -46, -96 - br, 13, 9, '#4f8a3c');
      for (const [x, y] of [[-44, -124], [-28, -128]]) {
        limb(P, x, y - br, x, y - 8 - br, 4, '#f0e3c4');
        shape(P, [[x - 9, y - 7 - br], [x, y - 17 - br], [x + 9, y - 7 - br]], '#d8402a');
      }
      const face = () => {
        const hx = 22 - slam * 14 - a.roar * 10;
        const hy = -122 - a.roar * 6 - br;
        shape(P, [[hx - 16, hy - 6], [hx - 40, hy - 22], [hx - 14, hy + 8]], skin, true); // ear
        ell(P, hx, hy, 27, 23, skin);
        shape(P, [[hx - 12, hy - 18], [hx - 8, hy - 34], [hx - 1, hy - 22], [hx + 8, hy - 33], [hx + 10, hy - 19]], '#4a3420', true);
        eye(P, hx + 6, hy - 5, 6, tp >= 2 ? '#ff6a3a' : '#ffe34a');
        eye(P, hx + 20, hy - 5, 5, tp >= 2 ? '#ff6a3a' : '#ffe34a');
        line(P, [[hx - 3, hy - 16], [hx + 12, hy - 9], [hx + 26, hy - 14]], dark, 6); // scowl
        ell(P, hx + 27, hy + 4, 10, 8, mix(skin, '#c0583a', 0.25)); // nose
        const open = Math.max(slam, rock, a.roar);
        ell(P, hx + 12, hy + 13, 13, 3 + open * 8, '#3a101a'); // mouth
        for (const x of [hx + 4, hx + 19]) shape(P, [[x - 3, hy + 17], [x, hy + 3], [x + 4, hy + 17]], '#f8f2dc', true);
      };
      if (!slam) face();
      // near arm and club
      let hand = [50, -74 + br];
      let ang = 1.05;
      if (slam) [hand, ang] = [[lerp(50, -6, slam), lerp(-68, -172, slam)], lerp(1.2, -2.5, slam)];
      else if (rock) [hand, ang] = [[58, -48], 1.45];
      else if (m.go('clubSlam')) [hand, ang] = [[74, -34], 0.45];
      else if (a.roar) [hand, ang] = [[62, -150], -1.0];
      if (slam) limb(P, -22, -108, hand[0] - 8, hand[1] + 6, 18, skin); // both hands on the club
      limb(P, 28, -108, hand[0], hand[1], 21, skin);
      P.ctx.save();
      P.ctx.translate(hand[0], hand[1]);
      P.ctx.rotate(ang);
      shape(P, [[-12, -6], [34, -7], [34, 7], [-12, 6]], '#6b4528', true);
      shape(P, [[30, -15], [66, -23], [84, -12], [84, 12], [66, 23], [30, 15]], '#9a6a3c', true);
      for (const [x, y] of [[48, -20], [70, -23], [56, 20]]) {
        shape(P, [[x - 5, y], [x, y + Math.sign(y) * 12], [x + 5, y]], '#c8c2b8', true);
      }
      P.ctx.restore();
      ell(P, hand[0], hand[1], 12, 11, skin);
      if (slam) face();
    },
    // Long and very low: huge toothy jaws, eyes on top, a ridged back and a striped tail. Lunge: it draws back with
    // the jaws wide open. Dive: nose down, tail in the air, water splashing.
    swampCrocodile(P, e, a) {
      const hide = '#5aa03c';
      const dark = '#2f5a26';
      const belly = '#d8d878';
      const m = moves(e, a);
      const lunge = m.wind('jawLunge');
      const dive = m.wind('diveBurst');
      const swish = sway(a, 2.2, 8);
      P.ctx.save();
      if (dive) {
        for (const [x, r] of [[30, 17], [74, 24], [112, 15], [-30, 12]]) {
          dot(P, x, -r * 0.3, r * 0.6, '#bfeaf4');
          dot(P, x + r * 0.7, -r * 1.5, 4, '#e8fbff');
        }
        P.ctx.translate(0, -26);
        P.ctx.rotate(0.3);
        P.ctx.translate(0, 8);
      } else if (m.go('diveBurst')) {
        P.ctx.translate(-10, -14);
        P.ctx.rotate(-0.3);
      } else P.ctx.translate(-lunge * 22 + (m.go('jawLunge') ? 18 : 0), 0);
      for (const x of [-48, 24]) lowerLimb(P, x - 8, -22, x - 16 + step(a, x), -5, 15, hide);
      const lift = lunge * 34 + dive * 44;
      shape(P, [[-44, -46], [-96, -36 - lift * 0.5], [-142, -30 + swish - lift], [-156, -16 + swish - lift * 1.3], [-106, -12 - lift * 0.4], [-44, -12]], hide, true);
      for (const x of [-78, -104]) line(P, [[x, -34 - lift * 0.5], [x - 4, -16 - lift * 0.5]], dark, 6);
      ell(P, -6, -32, 62, 25, hide);
      ell(P, 0, -18, 50, 10, belly);
      for (let x = -58; x <= 26; x += 17) shape(P, [[x, -52], [x + 8, -70], [x + 16, -53]], dark, true);
      for (const x of [-30, 40]) {
        const fx = x + step(a, x + 2);
        limb(P, x, -24, fx + 8, -6, 16, hide);
        for (const d of [2, 10, 18]) line(P, [[fx + d, -5], [fx + d + 4, -1]], '#f8f2dc', 3);
      }
      // the jaws open about the hinge
      const open = Math.max(lunge * 0.55, a.roar * 0.4, m.go('diveBurst') ? 0.45 : 0, 0.05 + sway(a, 1.7, 0.04));
      ell(P, 40, -36, 24, 22, hide);
      if (open > 0.15) shape(P, [[44, -34], [112, -34 - open * 66], [112, -20 + open * 16]], '#a8283a', true); // throat
      P.ctx.save();
      P.ctx.translate(42, -30);
      P.ctx.rotate(open * 0.3);
      shape(P, [[-4, 0], [82, 2], [80, 14], [-2, 18]], dark, true); // lower jaw
      teeth(P, 16, 80, 6, () => 3, () => -10);
      P.ctx.restore();
      P.ctx.save();
      P.ctx.translate(42, -34);
      P.ctx.rotate(-open);
      shape(P, [[-8, -20], [30, -18], [62, -12], [82, -16], [90, -6], [84, 2], [-4, 2]], hide, true); // upper jaw
      teeth(P, 16, 82, 6, () => 1, () => 14);
      dot(P, 80, -12, 3, INK); // nostril
      ell(P, 6, -22, 15, 14, hide); // eye bumps
      eye(P, 9, -25, 9, '#ffe34a');
      line(P, [[-4, -38], [20, -30]], dark, 6);
      P.ctx.restore();
      P.ctx.restore();
    },
    // A walking volcano: angular boulders, lava in the cracks, a smoking crater on its back. Geysers: both fists
    // raised and the crater erupting. Blob: one arm cocked back over its head with a ball of lava.
    magmaGolem(P, e, a) {
      const tp = e.phase || 1;
      const m = moves(e, a);
      const gey = m.wind('lavaGeysers');
      const blob = m.wind('lavaBlob');
      const rock = mix('#8a7a72', '#6a3228', (tp - 1) * 0.3);
      const dark = mix(rock, '#000000', 0.38);
      const lava = tp >= 3 ? '#ff4a1a' : '#ffa42a';
      const br = sway(a, 1.8, 3);
      halo(P.ctx, 0, -84, 100 + tp * 12, '255,140,40', 0.14 + tp * 0.07);
      for (const s of [-1, 1]) {
        const x = s * 30 + step(a, s > 0 ? 0 : Math.PI, 9);
        shape(P, [[s * 14 - 14, -62], [s * 14 + 14, -62], [x + 20, -2], [x - 20, -2]], dark, true);
      }
      // the crater on his back
      shape(P, [[-70, -108], [-52, -158 - br], [-30, -156 - br], [-14, -118]], dark, true);
      ell(P, -41, -157 - br, 12, 5, lava);
      const flare = 10 + gey * 46 + a.roar * 24 + sway(a, 7, 4);
      shape(P, [[-52, -158], [-47, -162 - flare], [-41, -160 - flare * 0.4], [-34, -164 - flare * 0.8], [-31, -158]], '#ff7a1a', true);
      dot(P, -41, -161 - flare * 0.3, 4, '#ffe27a');
      const fist = (x, y, r, c) => shape(P, [[x - r, y - r * 0.4], [x - r * 0.4, y - r], [x + r * 0.7, y - r * 0.8], [x + r, y + r * 0.2], [x + r * 0.4, y + r], [x - r * 0.7, y + r * 0.7]], c, true);
      const down = m.go('lavaGeysers');
      const far = gey || a.roar ? [-84, -172] : down ? [-60, -18] : blob ? [40, -22] : [-62, -52 + br];
      const near = gey || a.roar ? [86, -168] : down ? [84, -18] : blob ? [-20, -186] : m.go('lavaBlob') ? [88, -92] : [66, -50 + br];
      limb(P, -36, -118, far[0], far[1], 24, dark);
      fist(far[0], far[1], 24, dark);
      shape(P, [[-52, -132 - br], [-10, -146 - br], [40, -134 - br], [56, -102], [34, -56], [-30, -52], [-56, -90]], rock, true);
      shape(P, [[-20, -112], [18, -118], [30, -86], [2, -70], [-24, -86]], mix(rock, '#ffffff', 0.16), true);
      for (const c of [[[-40, -122], [-24, -102], [-36, -82], [-22, -62]], [[38, -122], [24, -100], [40, -84]], [[-6, -70], [8, -56], [0, -46]]]) {
        line(P, c, '#ff6a1a', 6);
        line(P, c, '#ffe27a', 2);
      }
      const hx = 34 - gey * 10 - a.roar * 12;
      const hy = -148 - br - a.roar * 6;
      shape(P, [[hx - 22, hy - 4], [hx - 12, hy - 22], [hx + 20, hy - 20], [hx + 30, hy], [hx + 22, hy + 20], [hx - 14, hy + 16]], rock, true);
      shape(P, [[hx - 8, hy - 11], [hx + 30, hy - 10], [hx + 28, hy - 3], [hx - 6, hy - 2]], dark, true); // brow
      for (const x of [hx + 4, hx + 20]) dot(P, x, hy + 1, 4.5, '#ffe27a');
      const gape = 3 + Math.max(gey, blob, a.roar) * 7;
      ell(P, hx + 11, hy + 13, 13, gape, '#ff5a1a'); // molten mouth
      limb(P, 30, -108, near[0], near[1], 27, rock);
      fist(near[0], near[1], 28, rock);
      if (blob) {
        glow(P.ctx, -26, -222, 60, '#ff7a1a', 0.9);
        ell(P, -26, -222, 27, 25, '#ff6a1a');
        dot(P, -30, -226, 13, '#ffd23a');
        for (const [x, y] of [[4, -204], [-56, -200], [-8, -250]]) dot(P, x, y, 6, '#ff8a1a');
      }
    },
    // A tall ice witch with a crooked hat, long white hair and a staff with an orb. Icicles: the staff points ahead and
    // shards gather above her. Frozen floor: both arms up, a great snowflake over her head.
    frostWitch(P, e, a) {
      const tp = e.phase || 1;
      const m = moves(e, a);
      const ice = m.wind('icicleFall');
      const frost = m.wind('frostFloor');
      const robe = mix('#3a2a80', '#7a2a6a', (tp - 1) * 0.3);
      const dark = mix(robe, '#000000', 0.35);
      const magic = e.attack === 'frostFloor' ? '#9ae8ff' : '#c06aff';
      P.ctx.translate(0, -5 + sway(a, 2.6, 4) - Math.abs(step(a, 0, 3)));
      halo(P.ctx, 0, -80, 85 + tp * 14, '160,90,255', 0.12 + tp * 0.06);
      const hem = step(a, 1, 6) + sway(a, 3, 3);
      shape(P, [[-26, -102], [-44 + hem, -14], [-20, -30], [-6, -96]], '#8ad0f0', true); // cape
      shape(P, [[-26, -2], [-36 + hem, -6], [-14, -96], [20, -96], [34, -6], [22, -1], [10, -12], [0, -1], [-12, -12]], robe, true);
      shape(P, [[-13, -97], [19, -97], [17, -82], [-11, -82]], '#e8c04a', true);
      limb(P, 4, -82, 6, -12, 6, '#8ad0f0');
      shape(P, [[-12, -122], [-30 + hem * 0.6, -84], [-14, -92], [-2, -108]], '#f4f8ff', true); // hair
      ell(P, 4, -112, 14, 14, '#f0d8c8');
      for (const x of [2, 13]) eye(P, x, -115, 4, '#7af0ff');
      line(P, [[-3, -123], [6, -120]], INK, 3);
      line(P, [[10, -120], [19, -123]], INK, 3);
      ell(P, 10, -104, 5, 2 + Math.max(ice, frost, a.roar) * 4, '#7a1a3a');
      shape(P, [[-24, -124], [32, -124], [16, -131], [-8, -131]], dark, true); // hat brim
      shape(P, [[-10, -129], [16, -129], [10, -148], [30 + frost * 6, -166 - frost * 4], [-3, -152]], robe, true);
      ell(P, 3, -133, 5, 4, '#9ae8ff');
      const up = Math.max(frost, a.roar);
      const farHand = up ? [-42, -156] : [-26, -66];
      limb(P, -13, -92, farHand[0], farHand[1], 11, dark);
      ell(P, farHand[0], farHand[1], 6, 6, '#f0d8c8');
      const hand = up ? [30, -150] : ice || m.go('icicleFall') ? [52, -90] : [34, -80];
      limb(P, 14, -92, hand[0], hand[1], 12, robe);
      const lean = ice || m.go('icicleFall') ? 1.0 : 0.1;
      const tip = [hand[0] + Math.sin(lean) * 68, hand[1] - Math.cos(lean) * 68];
      limb(P, hand[0] - Math.sin(lean) * 34, hand[1] + Math.cos(lean) * 34, tip[0], tip[1], 6, '#6b4528');
      const r = 10 + ice * 9 + frost * 6 + (a.roar ? 8 : 0);
      glow(P.ctx, tip[0], tip[1], 30 + r * 3, magic, 0.7);
      ell(P, tip[0], tip[1], r, r, magic);
      dot(P, tip[0] + 2, tip[1] - 3, r * 0.4, '#ffffff');
      if (ice) {
        for (const [x, y] of [[-40, -190], [-6, -206], [30, -196], [-64, -160]]) {
          shape(P, [[x - 8, y], [x + 8, y], [x + 1, y + 30 * ice]], '#c8f4ff', true);
        }
      }
      if (frost) {
        for (let i = 0; i < 6; i++) {
          const g = (i * Math.PI) / 3 + (a.t || 0);
          const tx = -4 + Math.cos(g) * 34 * frost;
          const ty = -200 + Math.sin(g) * 34 * frost;
          limb(P, -4, -200, tx, ty, 6, '#e8fcff');
          dot(P, tx, ty, 6, '#9ae8ff');
        }
      }
    },
    // A red-brown desert scorpion: two great pincers, six legs, a segmented tail curled over to a poison sting.
    // Burrow: claws dig and it sinks in flying sand. Sting rain: the tail rears straight up, dripping.
    sandScorpion(P, e, a) {
      const shell = '#b8502a';
      const dark = '#6a2414';
      const light = '#e8884a';
      const m = moves(e, a);
      const dig = m.wind('burrowPop');
      const sting = m.wind('stingRain');
      const br = sway(a, 3, 2.5);
      if (dig) for (const [x, y, r] of [[-86, -26, 15], [-60, -52, 9], [88, -30, 16], [106, -56, 8], [68, -10, 20]]) dot(P, x, y, r, '#f4dc98');
      P.ctx.save();
      if (dig) P.ctx.translate(0, 12);
      for (const x of [-40, -12, 18]) {
        const s = step(a, x * 0.2, 9);
        limb(P, x, -30, x - 18 + s, -44, 8, dark);
        limb(P, x - 18 + s, -44, x - 30 + s, -4, 6, dark);
      }
      // the tail: curled at rest, straight up to rain stings, flicked forward after
      const curl = [[-70, -52], [-78, -82], [-62, -106], [-34, -114]];
      const reared = [[-66, -60], [-66, -100], [-54, -136], [-34, -164]];
      const flung = [[-60, -68], [-40, -106], [-4, -122], [34, -112]];
      const tail = sting ? reared : m.go('stingRain') ? flung : curl;
      let px = -46;
      let py = -36;
      for (const [i, [x, y]] of tail.entries()) {
        const wob = sway(a, 2.5, 2 + i, i * 0.6);
        limb(P, px, py, x, y + wob, 15, shell);
        ell(P, x, y + wob, 18 - i * 1.5, 16 - i * 1.5, i % 2 ? light : shell);
        px = x;
        py = y + wob;
      }
      const tipx = sting ? px + 28 : px + 34;
      const tipy = sting ? py - 14 : py + 30;
      shape(P, [[px + 2, py - 13], [px + 22, py - 8], [tipx, tipy], [px + 6, py + 8]], '#3a1a3a', true); // sting
      if (sting) {
        glow(P.ctx, tipx, tipy, 34, '#9aff3a', 0.9);
        dot(P, tipx + 2, tipy - 4, 8, '#b8ff4a');
      }
      ell(P, -16, -36 - br * 0.4, 46, 25, shell);
      for (const x of [-42, -22, -2]) line(P, [[x, -58 - br], [x + 8, -38], [x + 2, -16]], dark, 4);
      ell(P, 32, -40 - br * 0.4, 26, 22, shell);
      const up = Math.max(sting ? 0 : a.roar, m.go('burrowPop') ? 1 : 0);
      for (const [by, far] of [[-52, true], [-28, false]]) {
        const cy = dig ? -8 : (far ? by - 18 : by) - up * 40 + (sting ? 8 : 0) + (far ? br : -br);
        const cx = (far ? 58 : 76) - dig * 6 - (m.go('stingRain') ? 10 : 0);
        limb(P, 40, -36, cx - 12, cy, 13, dark);
        ell(P, cx, cy, 19, 15, far ? mix(shell, '#000000', 0.2) : shell);
        const gape = 7 + up * 8 + sway(a, 4, 4, far ? 2 : 0);
        shape(P, [[cx + 6, cy - 13], [cx + 40, cy - 6 - gape], [cx + 18, cy]], light, true);
        shape(P, [[cx + 8, cy + 12], [cx + 34, cy + 2 + gape * 0.5], [cx + 16, cy + 2]], light, true);
      }
      for (const x of [34, 50]) eye(P, x, -58 - br, 7, '#ffe34a');
      line(P, [[27, -69 - br], [42, -64 - br], [57, -69 - br]], dark, 5);
      line(P, [[36, -28], [44, -24], [54, -30]], INK, 3);
      for (const x of [-30, -2]) lowerLimb(P, x, -22, x + 22 + step(a, x, 9), -3, 7, light);
      P.ctx.restore();
    },
    // A violet spider with a back full of glowing crystals, a face of pink eyes and two fangs. Drop: it hauls itself
    // up a silk thread with its legs folded. Web: it rears up, front legs high, a ball of web at its mouth.
    crystalSpider(P, e, a) {
      const body = '#8a3ab0';
      const dark = '#2a1450';
      const m = moves(e, a);
      const up = m.wind('ceilingDrop') || (e.y > 4 ? 1 : 0);
      const web = m.wind('webShot');
      const br = sway(a, 3.4, 3);
      if (up) line(P, [[-10, -70], [-10, -420]], '#e8f4ff', 3);
      const rise = web * 16;
      for (let i = 0; i < 4; i++) {
        for (const s of [-1, 1]) {
          const hx = s * 14;
          let kx = s * (38 + i * 16);
          let ky = -92 + i * 8 - br * (i % 2 ? 1 : -1);
          let fx = s * (46 + i * 21) + step(a, i * 1.7 + s, 9);
          let fy = -2;
          if (up) [kx, ky, fx, fy] = [s * (34 + i * 8), -78 + i * 12, s * (16 + i * 8), -12 - i * 2];
          else if (web && s > 0 && i < 2) [kx, ky, fx, fy] = [46 + i * 24, -128 + i * 18, 72 + i * 30, -100 + i * 20];
          limb(P, hx, -42 - rise, kx, ky, 8, dark);
          limb(P, kx, ky, fx, fy, 7, dark);
          dot(P, kx, ky, 4.5, '#7af4ff');
        }
      }
      halo(P.ctx, -10, -60, 80, '255,138,232', 0.4);
      ell(P, -16, -50 + br * 0.5, 44, 34 + br * 0.5, body);
      for (const [x, y, h, w] of [[-52, -62, 22, 15], [-36, -76, 34, 17], [-14, -80, 46, 19], [10, -74, 30, 16]]) {
        const tall = h + a.roar * 8 + br;
        shape(P, [[x, y + 6], [x + w * 0.2, y - tall * 0.6], [x + w * 0.6, y - tall], [x + w, y + 4]], '#8af4ff', true);
        line(P, [[x + w * 0.6, y - tall + 6], [x + w * 0.5, y]], '#ffffff', 2);
      }
      for (const [x, y] of [[-34, -42], [-14, -30], [-42, -58]]) dot(P, x, y, 5, '#e8a0ff');
      ell(P, 32, -40 - rise, 27, 23, body);
      eye(P, 30, -48 - rise, 8, '#ff7ad0');
      eye(P, 48, -46 - rise, 8, '#ff7ad0');
      for (const [x, y] of [[22, -59], [39, -61], [54, -57]]) dot(P, x, y - rise, 3.2, '#ff5ac8');
      const bite = web * 8 + (m.go('ceilingDrop') ? 9 : 0) + sway(a, 5, 2);
      shape(P, [[36, -30 - rise], [40 - bite, -8 - rise], [48, -28 - rise]], '#f4f0ff', true);
      shape(P, [[50, -30 - rise], [60 + bite, -10 - rise], [60, -30 - rise]], '#f4f0ff', true);
      if (web) {
        const [x, y] = [72, -44];
        dot(P, x, y, 18 * web, '#f4f8ff');
        for (let i = 0; i < 4; i++) {
          const g = (i * Math.PI) / 4;
          const [dx, dy] = [Math.cos(g) * 28 * web, Math.sin(g) * 28 * web];
          line(P, [[x - dx, y - dy], [x + dx, y + dy]], '#ffffff', 3);
        }
      }
    },
    // A great eagle with a white head and golden beak. Swoop: wings swept up and back, head down, talons out.
    // Lightning: wings spread high and wide with sparks jumping between their tips.
    stormEagle(P, e, a) {
      const feather = '#5a4a3a';
      const m = moves(e, a);
      const swoop = m.wind('swoop');
      const bolt = m.wind('lightning');
      const diving = m.go('swoop');
      const beat = sway(a, 5, 18) + step(a, 0, 8);
      halo(P.ctx, 0, -50, 110, '168,208,255', bolt ? 0.65 : 0.3);
      // wing: tip and the lower feathers, mirrored to each side of the body
      let tip = [118, -76 + beat];
      if (swoop) tip = [86, -148];
      if (bolt || a.roar) tip = [132, -134];
      if (diving) tip = [128, -44];
      const wing = (s, c) => {
        const back = swoop || diving ? -1 : s; // swept wings both trail behind him
        const [tx, ty] = [back * tip[0] - (back < 0 && s > 0 ? 18 : 0), tip[1] + (s > 0 && back < 0 ? 16 : 0)];
        shape(P, [[s * 6, -58], [back * 52, (ty - 66) / 2 - 14], [tx, ty], [tx - back * 12, ty + 22], [back * 80, ty * 0.45 - 16], [back * 78, ty * 0.45 + 2], [back * 48, -34], [back * 44, -22], [s * 4, -38]], c, true);
        line(P, [[back * 30, -52], [tx - back * 16, ty + 10]], mix(c, '#ffffff', 0.35), 4);
      };
      wing(-1, mix(feather, '#000000', 0.25));
      shape(P, [[-22, -52], [-68, -44], [-60, -34], [-70, -26], [-20, -32]], '#f4f4f8', true); // tail
      const foot = swoop || diving ? 26 : 0;
      for (const x of [-6, 14]) {
        limb(P, x, -30, x + foot, -10, 7, '#ffb820');
        for (const d of [-9, 2, 12]) line(P, [[x + foot, -10], [x + foot + d, -1]], '#ffb820', 4);
      }
      ell(P, 0, -46, 31, 23, feather);
      ell(P, 10, -40, 16, 13, '#a89070');
      wing(1, feather);
      const hx = 30 + (swoop || diving ? 10 : 0);
      const hy = -68 + (swoop ? 14 : diving ? 8 : 0) - bolt * 8 + sway(a, 2.5, 3);
      shape(P, [[hx - 18, hy + 4], [hx - 30, hy + 18], [hx - 12, hy + 14], [hx - 14, hy + 28], [hx + 4, hy + 14]], '#f4f4f8', true);
      ell(P, hx, hy, 20, 18, '#f4f4f8');
      const gape = bolt * 11 + a.roar * 12 + swoop * 5;
      shape(P, [[hx + 13, hy + 4], [hx + 34, hy + 8 + gape], [hx + 14, hy + 13]], '#e89a10', true);
      shape(P, [[hx + 12, hy - 10], [hx + 38, hy - 4], [hx + 37, hy + 12], [hx + 28, hy + 2], [hx + 14, hy + 4]], '#ffc820', true);
      eye(P, hx + 5, hy - 4, 7, '#ffe34a');
      line(P, [[hx - 5, hy - 15], [hx + 16, hy - 8]], '#3a2a1a', 5);
      if (bolt) {
        for (const s of [-1, 1]) {
          line(P, [[s * 132, -140], [s * 108, -160], [s * 118, -166], [s * 80, -196]], '#fff27a', 6);
          line(P, [[s * 80, -196], [s * 40, -176], [s * 52, -190], [0, -204]], '#fff27a', 4);
          glow(P.ctx, s * 126, -140, 30, '#fff27a', 0.9);
        }
      }
    },
    // A floating, ragged hooded skeleton with a long scythe. Strike: the scythe high behind his head. Wave: held out low
    // behind, to sweep the floor. Raising: both bony hands up over a green circle with a skull rising from it.
    boneReaper(P, e, a) {
      const robe = '#4a3a70';
      const dark = '#241a3c';
      const bone = '#f0ead4';
      const m = moves(e, a);
      const reap = m.wind('reapStrike');
      const wave = m.wind('scytheWave');
      const raise = m.wind('raiseSkeleton');
      halo(P.ctx, 0, -70, 90, '122,255,184', 0.3);
      if (raise) {
        glow(P.ctx, 62, -10, 60, '#5aff9a', 0.9);
        ell(P, 62, -4, 40 * raise, 8, '#5aff9a');
        ell(P, 62, -12 - 24 * raise, 13, 13, bone);
        for (const x of [57, 68]) dot(P, x, -14 - 24 * raise, 3.5, INK);
        line(P, [[56, -4 - 24 * raise], [68, -4 - 24 * raise]], INK, 3);
      }
      P.ctx.save();
      P.ctx.translate(0, -5 + sway(a, 2.2, 5));
      const trail = step(a, 0, 7) + sway(a, 3.1, 4);
      shape(P, [[-40 + trail, -2], [-24, -22], [-28, -92], [-12, -116], [16, -116], [26, -88], [32 + trail * 0.5, -3], [18, -20], [6, -2], [-8, -22], [-22, 0]], robe, true);
      shape(P, [[-4, -90], [12, -90], [8, -24], [0, -24]], dark, true);
      line(P, [[-20, -66], [22, -66]], '#c8a84a', 5);
      ell(P, 2, -120, 23, 24, dark); // hood
      shape(P, [[-16, -138], [-24, -156], [2, -144]], dark, true);
      ell(P, 8, -116, 14, 15, bone);
      for (const x of [4, 16]) {
        ell(P, x, -119, 4.5, 5.5, INK);
        glow(P.ctx, x, -119, 9 + reap * 8, '#5aff9a', 0.9);
        dot(P, x + 1, -119, 2.2, '#b8ffd8');
      }
      line(P, [[2, -107], [17, -107]], INK, 3);
      for (const x of [6, 10, 14]) line(P, [[x, -110], [x, -104]], INK, 1.5);
      // the scythe: upright at rest; [hand x, hand y, shaft angle, blade side]
      let [hx, hy, ang] = [32, -72, -0.05];
      if (reap) [hx, hy, ang] = [-12, -128, -0.95];
      else if (wave) [hx, hy, ang] = [-30, -52, -1.75];
      else if (raise) [hx, hy, ang] = [-38, -110, -0.3];
      else if (m.go('reapStrike')) [hx, hy, ang] = [48, -60, 1.35];
      else if (m.go('scytheWave')) [hx, hy, ang] = [52, -44, 1.75];
      else if (a.roar) [hx, hy, ang] = [30, -118, 0.2];
      limb(P, 8, -94, hx, hy, 6, bone);
      P.ctx.save();
      P.ctx.translate(hx, hy);
      P.ctx.rotate(ang);
      limb(P, 0, 54, 0, -72, 6, '#7a5230');
      const s = wave ? -1 : 1; // swept behind, the blade points down to the floor
      shape(P, [[-4 * s, -76], [30 * s, -90], [60 * s, -72], [72 * s, -40], [48 * s, -62], [24 * s, -70], [-2 * s, -64]], '#d8e4f4', true);
      line(P, [[8 * s, -80], [46 * s, -76]], '#ffffff', 3);
      P.ctx.restore();
      ell(P, hx, hy, 7, 7, bone);
      const far = raise ? [44, -132] : [-30, -70 + sway(a, 2.7, 4)];
      limb(P, -12, -92, far[0], far[1], 6, bone);
      ell(P, far[0], far[1], 7, 7, bone);
      for (const d of [-7, 0, 7]) line(P, [[far[0], far[1]], [far[0] + d, far[1] + (raise ? -16 : 14)]], bone, 3);
      P.ctx.restore();
    },
  };

  SH.spritesBosses = { BOSS_ART };
  if (typeof module !== 'undefined') module.exports = SH.spritesBosses;
})(typeof globalThis !== 'undefined' ? globalThis : this);
