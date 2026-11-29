'use strict';
// Sprites for the troll and the archetypes added after the demo (skeleton, imp, bat, the golem, sorcerer and beast
// bosses), the ember, shockwave and volley projectiles and the blink and impact effects.
// js/art.js merges these tables into its own. Every enemy sprite is `(P, e, a)`: P is the hand-drawn pen (colour hue and
// red telegraph tint already handled by draw.pen), e the enemy, a = {wind 0..1 (winding up), strike 1..0 (recovering),
// walk, ph (walk phase), roar}. The origin is the enemy's feet, facing +x, up is -y. Draws only through P.ctx.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const draw = typeof require !== 'undefined' ? require('./draw.js') : SH.draw;
  const { INK, hash, jit, mix, lerp, ell, shape, limb, lowerLimb, glow } = draw;

  const swing = (a, s) => (a.walk ? Math.sin(a.ph + (s > 0 ? 0 : Math.PI)) * 8 : 0);

  const ENEMY_ART = {
    // The demo's boss: swipe, ground slam and charge.
    troll(P, e, a) {
      const tp = e.phase || 1;
      const skin = mix('#7f8a6c', '#c0583a', (tp - 1) * 0.18);
      const dark = mix(skin, '#000000', 0.3);
      const charge = e.attack === 'charge' && e.state === 'attack';
      if (tp >= 2) glow(P.ctx, 0, -80, 110, tp >= 3 ? '#ff3a1a' : '#ff9a2a', 0.2 + (tp - 2) * 0.12);
      for (const s of [-1, 1]) {
        const sw = a.walk ? Math.sin(a.ph + (s > 0 ? 0 : Math.PI)) * 9 : 0;
        limb(P, s * 18, -50, s * 22 + sw + (charge ? -s * 6 : 0), -3, 24, dark);
      }
      limb(P, -30, -110, -40, -66 - a.roar * 40, 18, dark); // far arm
      ell(P, 0, -88, 48, 44, skin);
      ell(P, 6, -80, 28, 28, mix(skin, '#ffffff', 0.25));
      shape(P, [[-30, -56], [30, -56], [26, -36], [0, -32], [-26, -36]], '#6b4528', true);
      const hx = 18 + (charge ? 16 : 0) - a.wind * 8 - a.roar * 10;
      const hy = -126 + (charge ? 8 : 0) - a.roar * 5;
      ell(P, hx, hy, 23, 20, skin);
      shape(P, [[hx - 4, hy - 8], [hx + 24, hy - 12], [hx + 20, hy - 3], [hx - 4, hy - 2]], dark, true); // brow
      ell(P, hx + 12, hy - 1, 4.5, 4, tp >= 2 ? '#ff4a2a' : '#ffe34a');
      if (a.roar) ell(P, hx + 12, hy + 11, 10, 8 + a.roar * 4, '#2a0c14');
      shape(P, [[hx + 3, hy + 6], [hx + 6, hy - 6], [hx + 10, hy + 6]], '#f6f0dc', true);
      shape(P, [[hx + 16, hy + 7], [hx + 20, hy - 5], [hx + 23, hy + 6]], '#f6f0dc', true);
      const up = e.state === 'windup' ? a.wind : 0;
      const rest = [52, -74];
      const top = e.attack === 'slam' ? [4, -176] : [14, -160];
      let hand = [lerp(rest[0], top[0], up), lerp(rest[1], top[1], up)];
      let ang = lerp(1.25, -2.4, up);
      if (e.state === 'attack' && !charge) {
        hand = [lerp(rest[0], 76, a.strike), lerp(rest[1], -34, a.strike)];
        ang = 1.25 + 0.4 * a.strike;
      }
      if (a.roar) {
        hand = [62, -150];
        ang = -1.0;
      }
      limb(P, 30, -112, hand[0], hand[1], 20, skin);
      P.ctx.save();
      P.ctx.translate(hand[0], hand[1]);
      P.ctx.rotate(ang);
      shape(P, [[-10, -5], [34, -6], [36, 6], [-10, 5]], '#6b4528', true);
      shape(P, [[34, -16], [80, -20], [88, 0], [80, 20], [34, 16]], '#8a5c34', true);
      ell(P, 56, -8, 4, 4, '#b8b2a8');
      ell(P, 70, 8, 4, 4, '#b8b2a8');
      P.ctx.restore();
    },
    // A heap of grey rock with glowing cracks that burn hotter every phase. Slow: it lifts both fists for the slam and
    // the shockwave, and drops them on the ground. Same pose conventions as the troll above.
    golem(P, e, a) {
      const tp = e.phase || 1;
      const rock = mix('#8a7e72', '#5a2e24', (tp - 1) * 0.22);
      const dark = mix(rock, '#000000', 0.35);
      const lava = tp >= 3 ? '#ff3a1a' : '#ffa42a';
      const up = e.state === 'windup' ? a.wind : 0;
      const wave = e.attack === 'shockwave';
      P.ctx.scale(1.1, 1.1); // a heap of rock that fills its 124 px wide, 150 px tall body box
      glow(P.ctx, 0, -84, 90 + tp * 12, lava, 0.12 + tp * 0.07);
      for (const s of [-1, 1]) {
        const sw = a.walk ? Math.sin(a.ph + (s > 0 ? 0 : Math.PI)) * 8 : 0;
        limb(P, s * 22, -56, s * 26 + sw, -4, 30, dark);
      }
      // arms: rest -> raised overhead (windup) -> fist on the ground (strike); both go up in a roar and a shockwave
      const hand = (rest, top, down) => {
        let h = [lerp(rest[0], top[0], up), lerp(rest[1], top[1], up)];
        if (e.state === 'attack' && a.strike > 0) h = [lerp(rest[0], down[0], a.strike), lerp(rest[1], down[1], a.strike)];
        return a.roar ? top : h;
      };
      // both fists go up and out to the sides, so the head stays between them
      const far = wave || a.roar ? hand([-58, -70], [-62, -188], [-70, -16]) : [-58, -70];
      const near = hand([60, -66], [66, -192], [82, -16]);
      limb(P, -36, -118, far[0], far[1], 24, dark);
      ell(P, far[0], far[1], 22, 20, dark);
      ell(P, 0, -92, 54, 48, rock);
      ell(P, 6, -84, 32, 30, mix(rock, '#ffffff', 0.18));
      shape(P, [[-34, -64], [34, -64], [28, -40], [0, -34], [-28, -40]], dark, true); // hips
      for (const [x1, y1, x2, y2, x3, y3] of [[-26, -112, -14, -92, -24, -72], [16, -116, 8, -96, 24, -78], [-4, -70, 4, -54, -2, -42]]) {
        P.ctx.strokeStyle = lava; // light, so drawn without an outline
        P.ctx.lineWidth = 3.5;
        P.ctx.beginPath();
        P.ctx.moveTo(x1, y1);
        P.ctx.lineTo(x2, y2);
        P.ctx.lineTo(x3, y3);
        P.ctx.stroke();
      }
      limb(P, 34, -118, near[0], near[1], 26, rock);
      ell(P, near[0], near[1], 27, 24, rock);
      ell(P, near[0] + 6, near[1] - 6, 9, 7, mix(rock, '#ffffff', 0.25));
      const hx = 20 - up * 6 - a.roar * 8;
      const hy = -136 - a.roar * 6;
      ell(P, hx, hy, 24, 20, rock);
      shape(P, [[hx - 4, hy - 9], [hx + 24, hy - 9], [hx + 22, hy - 2], [hx - 4, hy - 3]], dark, true); // brow
      ell(P, hx + 11, hy + 1, 5, 4, lava);
      if (a.roar) ell(P, hx + 10, hy + 12, 9, 6 + a.roar * 4, '#2a0c14');
    },
    // Bone-white, with a round shield and a long rusty blade: slow, sturdy, reaches further than a goblin.
    skeleton(P, e, a) {
      const bone = '#e8e2cc';
      const dark = '#9a9278';
      for (const s of [-1, 1]) lowerLimb(P, s * 6, -26, s * 7 + swing(a, s), -2, 5, bone);
      ell(P, 0, -27, 10, 5, dark); // pelvis
      limb(P, -2, -34, 10, -34, 4, bone); // arm holding the shield
      ell(P, 0, -42, 12, 15, bone); // ribcage
      for (const y of [-36, -42, -48]) limb(P, -8, y, 8, y, 1.5, dark);
      ell(P, 13, -35, 8, 11, '#7a5230'); // shield
      ell(P, 13, -35, 3, 3, '#c9b690');
      const hx = lerp(26, -2, a.wind) + a.strike * 20;
      const hy = lerp(-38, -80, a.wind) + a.strike * 14;
      ell(P, 4 - a.wind * 3, -64, 12, 11, '#f0ead6'); // skull
      ell(P, 9, -65, 3.5, 4, INK);
      ell(P, 0, -65, 3.5, 4, INK);
      ell(P, 10, -65, 1.4, 1.4, '#9affc8');
      ell(P, 1, -65, 1.4, 1.4, '#9affc8');
      shape(P, [[2, -56], [14, -56], [12, -51], [4, -51]], '#e0d8bc', true); // jaw
      limb(P, 6, -48, hx, hy, 4, bone);
      P.ctx.save();
      P.ctx.translate(hx, hy);
      P.ctx.rotate(lerp(-0.4, 1.0, a.strike) - a.wind * 1.2);
      shape(P, [[-3, -2], [-3, 2], [2, 2], [2, -2]], '#6b4528', true);
      shape(P, [[2, -7], [5, -7], [5, 7], [2, 7]], '#8a8478', true); // guard
      shape(P, [[5, -4], [46, -3], [58, 0], [46, 3], [5, 4]], '#dfe5ee', true); // long blade
      P.ctx.restore();
    },
    // A small grey-violet devil that carries an ember; the ember swells while it winds up and flies when it strikes.
    imp(P, e, a) {
      const skin = '#7a64a8';
      const hop = a.walk ? Math.abs(Math.sin(a.ph)) * 3 : 0;
      P.ctx.translate(0, -hop);
      shape(P, [[-4, -34], [-24 - a.wind * 6, -62 - a.wind * 8], [-14, -42], [-32, -48], [-12, -30]], '#5a4480', true); // wing
      limb(P, -8, -12, -24, -18, 3, skin); // tail
      shape(P, [[-22, -26], [-38, -24], [-24, -12]], '#7a6a98', true);
      for (const s of [-1, 1]) lowerLimb(P, s * 5, -12, s * 6 + swing(a, s) * 0.6, -1, 6, skin);
      ell(P, 0, -22, 11, 13, skin);
      ell(P, 3, -19, 6, 8, '#a08ac8');
      ell(P, 2, -42, 11, 10, skin);
      shape(P, [[-5, -48], [-9, -63], [2, -50]], '#e8dcc0', true); // horns
      shape(P, [[6, -50], [13, -63], [13, -47]], '#e8dcc0', true);
      ell(P, 8, -43, 3.2, 3.4, '#ffd23a');
      ell(P, 0, -43, 3.2, 3.4, '#ffd23a');
      ell(P, 9, -43, 1.2, 1.8, INK);
      ell(P, 1, -43, 1.2, 1.8, INK);
      shape(P, [[6, -37], [13, -36], [10, -32]], '#2a0c14', true);
      shape(P, [[8, -37], [9, -34], [10, -37]], '#ffffff', true);
      const hx = lerp(18, 12, a.wind) + a.strike * 14;
      const hy = lerp(-26, -62, a.wind) + a.strike * 14;
      limb(P, 6, -28, hx, hy, 4, skin);
      if (!a.strike) {
        const r = 6 + a.wind * 6; // the ember it is about to throw: light, so drawn without an outline
        glow(P.ctx, hx, hy - 6, 16 + r * 3, '#ff7a1a', 0.8);
        for (const [k, c] of [[1, '#ff7a1a'], [0.7, '#ffb23a'], [0.4, '#fff0a0']]) {
          P.ctx.fillStyle = c;
          P.ctx.beginPath();
          P.ctx.arc(hx, hy - 6, r * k, 0, Math.PI * 2);
          P.ctx.fill();
        }
      }
    },
    // Drawn hovering (art.js lifts flying enemies); its wings beat with the pen's boil, spread wide in the windup.
    bat(P, e, a) {
      const fur = '#6a5a82';
      const dark = '#3e3052';
      const beat = a.wind > 0 ? 1 : [-0.6, 0.1, 0.9][P.boil];
      const at = (p, q, k) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
      // a scalloped wing: shoulder S, finger tips T / f1 / f2 / R along the trailing edge, notches pulled toward S
      const wing = (k, reach, fill) => {
        const S = [3, -17];
        const T = [-reach - a.wind * 6, -14 - 26 * k];
        const R = [-12, -1];
        const notch = (q) => at(at(T, R, q), S, 0.3);
        shape(P, [S, T, notch(0.18), at(T, R, 0.38), notch(0.52), at(T, R, 0.7), notch(0.85), R], fill, true);
      };
      P.ctx.scale(1.35, 1.35);
      P.ctx.translate(-a.wind * 8 + a.strike * 14, (a.walk ? Math.sin(a.ph * 2) * 3 : 0) + a.strike * 5);
      wing(beat * 0.9, 22, dark);
      for (const x of [-2, 5]) limb(P, x, -5, x - 1, 3, 3, dark);
      ell(P, 0, -12, 12, 9, fur);
      ell(P, 3, -9, 7, 5, '#9a88b4');
      ell(P, 10, -17, 8, 7, fur);
      shape(P, [[7, -22], [8, -33], [13, -23]], fur, true);
      shape(P, [[12, -23], [18, -32], [17, -21]], fur, true);
      ell(P, 13, -18, 3, 3, '#ffd23a');
      if (a.wind > 0.2 || a.strike > 0) shape(P, [[13, -14], [23, -13], [20, -6], [14, -9]], '#2a0c14', true);
      shape(P, [[16, -13], [17, -9], [19, -13]], '#ffffff', true);
      wing(beat, 26, '#9a7ec0');
    },
    // A tall robed caster with a crooked hat and a staff topped by an orb. A volley: the staff points forward and the orb
    // swells; a meteor: the staff goes up over its head and a fire-orb gathers above it. Floats a little when it walks.
    sorcerer(P, e, a) {
      const tp = e.phase || 1;
      const robe = mix('#4a3a8a', '#7a2a6a', (tp - 1) * 0.3);
      const dark = mix(robe, '#000000', 0.35);
      const magic = e.attack === 'meteor' ? '#ff8a2a' : '#c06aff';
      const up = e.state === 'windup' ? a.wind : 0;
      const sky = e.attack === 'meteor';
      P.ctx.scale(1.1, 1.1);
      P.ctx.translate(0, -Math.abs(Math.sin(a.ph)) * (a.walk ? 3 : 0));
      glow(P.ctx, 0, -80, 80 + tp * 14, '#a05aff', 0.1 + tp * 0.06);
      shape(P, [[-26, -4], [-34 + Math.sin(a.ph * 2) * 3, -8], [-14, -96], [20, -96], [32, -8], [26, -2], [0, -12]], robe); // robe
      shape(P, [[-12, -96], [18, -96], [16, -80], [-10, -80]], '#e8c04a', true); // gold sash
      shape(P, [[-24, -6], [-14, -2], [0, -10], [14, -2], [26, -6], [0, -14]], dark, true);
      ell(P, 4, -112, 14, 14, '#e8d0b0'); // head
      shape(P, [[-4, -104], [18, -104], [10, -86], [0, -88]], '#d8d8e8', true); // beard
      for (const x of [10, 1]) ell(P, x, -114, 2.6, 2.6, '#7af0ff');
      shape(P, [[-20, -121], [28, -121], [14, -128], [-4, -128 - up * 6]], dark, true); // hat brim
      shape(P, [[-8, -124], [14, -124], [10, -140 - up * 8], [30 + up * 6, -160 - up * 12], [-2, -144]], robe, true); // crooked hat
      limb(P, -14, -92, -26 - a.roar * 12, -62 - a.roar * 40, 12, dark); // far arm
      // near arm and staff: held beside the body, forward for a volley, overhead for a meteor
      const rest = [34, -80];
      const hand = sky || a.roar ? [lerp(rest[0], 20, up || a.roar), lerp(rest[1], -150, up || a.roar)] : [lerp(rest[0], 56, up), lerp(rest[1], -92, up)];
      limb(P, 14, -92, hand[0], hand[1], 12, robe);
      const lean = sky || a.roar ? 0 : up * -1.0;
      const tip = [hand[0] + Math.sin(lean + 0.1) * 78, hand[1] - Math.cos(lean + 0.1) * 78];
      limb(P, hand[0] - Math.sin(lean + 0.1) * 30, hand[1] + Math.cos(lean + 0.1) * 30, tip[0], tip[1], 6, '#6b4528');
      const r = 9 + up * (sky ? 20 : 12) + a.strike * 6 + (a.roar ? 8 : 0);
      glow(P.ctx, tip[0], tip[1], 30 + r * 3, magic, 0.7);
      ell(P, tip[0], tip[1], r, r, magic);
      ell(P, tip[0] + 2, tip[1] - 2, r * 0.45, r * 0.45, '#ffffff');
      if (a.roar) ell(P, 10, -104, 6, 5 + a.roar * 3, '#2a0c14'); // open mouth
    },
    // A big maned cat on four legs: quick, crouches low for a pounce, stretches in the leap, runs head down in a charge.
    beast(P, e, a) {
      const tp = e.phase || 1;
      const fur = mix('#b88a4a', '#a8442a', (tp - 1) * 0.22);
      const mane = mix('#6b3f1d', '#3a1a10', (tp - 1) * 0.3);
      const air = e.y > 4 || (e.attack === 'pounce' && e.state === 'attack');
      const charge = e.attack === 'charge' && e.state === 'attack';
      const crouch = a.wind * 22 + (a.roar ? -8 : 0);
      const stretch = air ? 16 : charge ? 12 : 0;
      P.ctx.translate(stretch - a.wind * 10, crouch);
      if (tp >= 2) glow(P.ctx, 0, -60, 100, tp >= 3 ? '#ff3a1a' : '#ff9a2a', 0.15 + (tp - 2) * 0.1);
      const gait = (fx, s) => (air ? (fx > 0 ? 18 : -24) : a.walk || charge ? Math.sin(a.ph * (charge ? 2 : 1) + (fx > 0 ? 0 : Math.PI) + (s > 0 ? 1.6 : 0)) * 14 : 0);
      for (const s of [-1, 1]) {
        for (const fx of [-34, 34]) lowerLimb(P, fx, -48, fx + gait(fx, s) * (s > 0 ? 0.8 : 1), -2 - crouch * (air ? 0 : 1), 16, fur);
      }
      shape(P, [[-44, -66], [-78, -92 + a.wind * 20 + Math.sin(a.ph) * 4], [-84, -84], [-48, -52]], fur, true); // tail
      ell(P, -4, -62, 56, 30, fur);
      ell(P, 6, -52, 38, 14, '#e6c88a'); // belly
      ell(P, 44, -76, 34, 34, mane); // mane
      ell(P, 56 + a.strike * 6, -72 + (charge ? 14 : 0) + a.wind * 6, 24, 21, fur); // head
      shape(P, [[44, -92], [50, -112], [62, -94]], mane, true); // ears
      shape(P, [[68, -80], [96, -66 + (charge ? 14 : 0)], [92, -56], [66, -58]], fur, true); // muzzle
      ell(P, 96, -66 + (charge ? 14 : 0), 4, 3.4, INK);
      ell(P, 66 + a.strike * 6, -78 + (charge ? 14 : 0), 4.2, 3.6, tp >= 2 ? '#ff4a2a' : '#ffe34a');
      if (a.wind > 0.2 || a.strike > 0 || a.roar || air) {
        shape(P, [[70, -60], [94, -54], [84, -34 - a.roar * 6]], '#2a0c14', true);
        shape(P, [[74, -60], [78, -48], [82, -60]], '#ffffff', true);
        shape(P, [[86, -58], [89, -47], [92, -57]], '#ffffff', true);
      }
    },
  };

  // Projectiles drawn here instead of art.js's built-in kinds: (P, p, t), already translated to the projectile.
  const PROJECTILE_ART = {
    // The golem's wave: a crest of jagged rock and dust racing along the ground; a jump clears it.
    shockwave(P, p, t) {
      const f = Math.sin(t * 40) * 2;
      glow(P.ctx, 0, 6, 54, '#ffa42a', 0.55);
      P.ctx.scale(1.3, 1.3); // the hit zone is 30 px tall: draw it generously
      shape(P, [[-46 + f, 14], [-30, -4], [-18, 4], [-4, -22], [8, -2], [22, -14], [30, 14]], '#8a7e72', true);
      shape(P, [[-24, 14], [-12, 0], [0, 14]], '#c9bba8', true);
      ell(P, 28, 8, 9, 7, '#ffd28a');
      ell(P, -40, 10, 7, 5, '#c9bba8');
    },
    // The sorcerer's bolt: a violet orb with a bright core and a short trail, at knee height (a jump clears it).
    volley(P, p, t) {
      const f = Math.sin(t * 40) * 2;
      glow(P.ctx, 0, 0, 56, '#c06aff', 0.8);
      shape(P, [[-8, -11], [-46 + f, 0], [-8, 11]], '#8a3ae0', true);
      ell(P, 0, 0, 14 + f / 2, 14 + f / 2, '#b05aff');
      ell(P, 2, 0, 7, 7, '#f4e0ff');
    },
    ember(P, p, t) {
      const f = Math.sin(t * 40) * 2;
      glow(P.ctx, 0, 0, 44, '#ff7a1a', 0.75);
      shape(P, [[-6, -8], [-34 + f, 0], [-6, 8]], '#ff8a1a', true);
      ell(P, 0, 0, 10 + f / 2, 10 + f / 2, '#ff5a1a');
      ell(P, 2, 0, 5, 5, '#ffe27a');
    },
  };

  // Effects drawn here: (ctx, f, k) with k = 0..1 of the effect's life and f.sy the screen y of the event (alpha is set).
  const FX_ART = {
    // A smoke puff where the imp was (f.from) and a closing flash ring where it lands (f.x).
    blink(ctx, f, k) {
      const y = f.sy - 26;
      const from = f.from === undefined ? f.x : f.from;
      ctx.fillStyle = 'rgba(120,90,170,0.8)';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(from + jit(f.seed, i) * 18, y - k * 24 * (1 + hash(f.seed, i + 9)), 6 + 16 * k, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#ffb24a';
      ctx.lineWidth = 4 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(f.x, y, 34 * (1 - k) + 4, 0, Math.PI * 2);
      ctx.stroke();
    },
    // Where a meteor or a pounce lands: a flash, a flat dust ring and rock chips thrown up.
    impact(ctx, f, k) {
      glow(ctx, f.x, f.sy - 14, 110 * (0.5 + k), '#ff9a2a', 0.8 * (1 - k));
      ctx.strokeStyle = '#d8c8a8';
      ctx.lineWidth = 6 * (1 - k) + 1;
      ctx.beginPath();
      ctx.ellipse(f.x, f.sy, 30 + 150 * k, 6 + 22 * k, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#8a7e72';
      for (let i = 0; i < 7; i++) {
        const dx = jit(f.seed, i) * 90 * k;
        ctx.fillRect(f.x + dx - 4, f.sy - 4 - (1 - (2 * k - 1) ** 2) * (40 + hash(f.seed, i + 9) * 70), 8, 8);
      }
    },
  };

  // The rock that is about to fall onto the telegraphed spot: ctx at the target on the ground, k = windup progress 0..1.
  function meteorFall(ctx, k) {
    const y = -300 * (1 - k * k) - 30;
    const f = 1 + k * 0.4;
    glow(ctx, 0, y, 70 * f, '#ff7a1a', 0.7);
    ctx.fillStyle = 'rgba(255,150,40,0.45)';
    ctx.fillRect(-14 * f, y - 120, 28 * f, 120); // fiery tail
    ctx.fillStyle = '#5a4034';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, y, 26 * f, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff9a2a';
    ctx.beginPath();
    ctx.arc(-8 * f, y - 6 * f, 9 * f, 0, Math.PI * 2);
    ctx.fill();
  }

  // The dotted path a pounce will take, from x0 to x1 on the ground, as high as the leap goes (ctx in world space).
  function leapArc(ctx, x0, x1, ground, rise) {
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = 'rgba(255,200,190,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x0, ground);
    ctx.quadraticCurveTo((x0 + x1) / 2, ground - rise * 2, x1, ground);
    ctx.stroke();
    ctx.restore();
  }

  SH.sprites = { ENEMY_ART, PROJECTILE_ART, FX_ART, meteorFall, leapArc, GEAR: {}, WEAPON_ART: {} };
  if (typeof module !== 'undefined') module.exports = SH.sprites;
})(typeof globalThis !== 'undefined' ? globalThis : this);
