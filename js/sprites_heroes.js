'use strict';
// Hero art that varies per hero, weapon and special: the head/body gear of each hero, the six weapons and the
// special-move effects. js/art.js merges nothing from here, it looks the tables up by id. Draws only through the
// ctx it is given (no DOM at load time, no Math.random).
//   GEAR[heroId](P, c, st)            head and body gear; c = hero colours, st = {charging}. Origin: the hero's feet,
//                                     facing +x, up is -y.
//   WEAPON_ART[type](P, o)            the weapon in the hand (ctx already at the hand); o = {p 0..1 swing progress,
//                                     swinging, pulse, combo}
//   SPECIAL_ART[special](ctx, f, k, T) the effect of a special: f = the effect ({x, y, sy, seed, from}), k = 0..1 of
//                                     its life (alpha is set), T = combat TUNING
(function (root) {
  const SH = (root.SH = root.SH || {});
  const draw = typeof require !== 'undefined' ? require('./draw.js') : SH.draw;
  const { INK, hash, jit, lerp, clamp, shape, ell, limb, glow } = draw;

  const PI2 = Math.PI * 2;

  const GEAR = {
    lirel(P, c) {
      shape(P, [[-11, -62], [-6, -75], [6, -76], [13, -64], [4, -66]], c.cape, true); // hood cap
      shape(P, [[-4, -74], [-14, -86], [-2, -80]], '#d84a3a', true); // feather
    },
    merlon(P, c) {
      ell(P, 1, -53, 9, 8, '#ece6d8'); // beard
      shape(P, [[-15, -66], [15, -66], [8, -88], [-2, -102], [-6, -88]], c.cape, true); // hat
      ell(P, 0, -67, 18, 4, c.cape);
      limb(P, -9, -72, 9, -72, 3, '#f0c040');
    },
    bronn(P, c, st) {
      shape(P, [[-11, -58], [-11, -68], [-4, -73], [8, -72], [12, -64], [12, -58]], '#9aa2ae', true); // helmet
      shape(P, [[-2, -73], [-6, -86], [4, -82], [8, -72]], c.cape, true); // plume
      const sx = st.charging ? 22 : 12; // the shield stretches forward in a charge
      ell(P, sx, -38, st.charging ? 9 : 7, st.charging ? 22 : 16, '#a7afbb');
      ell(P, sx + 1, -38, 3, 4, c.cape);
    },
    rix(P, c) {
      shape(P, [[-12, -57], [-11, -72], [0, -78], [10, -71], [11, -62], [3, -65], [-4, -60]], c.cape, true); // hood
      shape(P, [[-8, -50], [-26, -44], [-36, -53], [-26, -50], [-10, -54]], '#e04a9a', true); // scarf tail
      limb(P, -6, -52, 8, -52, 4, '#e04a9a'); // scarf
    },
    alda(P, c) {
      shape(P, [[-10, -62], [-9, -73], [2, -76], [11, -69], [11, -63], [0, -67]], '#7a3a1a', true); // hair
      shape(P, [[-10, -64], [-24, -63], [-31, -50], [-22, -57], [-11, -58]], '#7a3a1a', true); // ponytail
      limb(P, -9, -66, 11, -66, 3, '#f0c040'); // headband
    },
    grokh(P, c) {
      shape(P, [[-11, -58], [-11, -68], [-4, -73], [8, -72], [12, -64], [12, -58]], '#7d6a4a', true); // helmet
      shape(P, [[-8, -69], [-19, -84], [-12, -66]], '#f0ead8', true); // horns
      shape(P, [[6, -70], [16, -84], [11, -66]], '#f0ead8', true);
      ell(P, 4, -50, 10, 6, '#5a4028'); // fur pauldron
    },
  };

  // A weapon that is rotated about the hand by `ang`.
  function rotated(P, ang, fn) {
    const c = P.ctx;
    c.save();
    c.rotate(ang);
    fn(c);
    c.restore();
  }

  // The arc a swing leaves in the air (ctx at the hand).
  function trail(c, radius, from, to, color, width) {
    c.beginPath();
    c.arc(0, 0, radius, from, to);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }

  const WEAPON_ART = {
    sword(P, o) {
      const ang = o.swinging ? lerp(-2.2, 0.8, o.p) : -0.9;
      if (o.swinging && o.p < 0.85) trail(P.ctx, 50, -2.2, ang, o.combo === 2 ? 'rgba(255,220,110,0.8)' : 'rgba(255,255,255,0.6)', o.combo === 2 ? 12 : 7);
      rotated(P, ang, () => {
        shape(P, [[0, -2], [8, -3.5], [44, -1.5], [52, 0], [44, 1.5], [8, 3.5], [0, 2]], '#dfe5ee', true);
        shape(P, [[4, -9], [9, -9], [9, 9], [4, 9]], '#e0b030', true);
      });
    },
    bow(P, o) {
      const c = P.ctx;
      const pull = o.swinging ? (1 - o.p) * 8 * Math.sin(o.p * 40) : 0;
      c.save();
      c.translate(0, -2); // the bow is held a little higher than the other weapons
      c.beginPath();
      c.arc(-8, 0, 24, -1.15, 1.15);
      c.strokeStyle = INK;
      c.lineWidth = 8;
      c.stroke();
      c.strokeStyle = '#9a6a35';
      c.lineWidth = 4.5;
      c.stroke();
      c.beginPath();
      c.moveTo(-8 + 24 * Math.cos(1.15), 24 * Math.sin(1.15));
      c.lineTo(-8 + 24 * Math.cos(1.15) - pull - 2, 0);
      c.lineTo(-8 + 24 * Math.cos(1.15), -24 * Math.sin(1.15));
      c.strokeStyle = '#f2ead0';
      c.lineWidth = 1.6;
      c.stroke();
      c.restore();
    },
    staff(P, o) {
      rotated(P, o.swinging ? lerp(-1.7, -0.6, o.p) : -1.3, (c) => {
        limb(P, -14, 0, 46, 0, 4, '#7a5230');
        glow(c, 50, 0, 20 + o.pulse, '#8af0ff', 0.9);
        ell(P, 50, 0, 7 + o.pulse / 3, 7 + o.pulse / 3, '#c8fbff');
      });
    },
    // Two short blades: a quick flick of the front one, the second held back.
    dagger(P, o) {
      const ang = o.swinging ? lerp(-1.5, 0.9, o.p) : -0.7;
      if (o.swinging && o.p < 0.8) trail(P.ctx, 36, -1.5, ang, 'rgba(255,255,255,0.7)', 6);
      for (const [dx, dy, da] of [[-5, 6, 0.55], [0, 0, 0]]) {
        P.ctx.save();
        P.ctx.translate(dx, dy);
        rotated(P, ang + da, () => {
          shape(P, [[0, -3], [6, -4.5], [34, -1.2], [41, 0], [34, 1.2], [6, 4.5], [0, 3]], '#f2f6fc', true);
          shape(P, [[1, -8], [6, -8], [6, 8], [1, 8]], '#b05ae0', true);
        });
        P.ctx.restore();
      }
    },
    // A long shaft that thrusts straight forward rather than swinging.
    spear(P, o) {
      const c = P.ctx;
      const ext = o.swinging ? Math.sin(Math.min(1, o.p * 1.6) * Math.PI) * 30 : 0;
      c.save();
      c.translate(ext, 0);
      c.rotate(o.swinging ? -0.05 : -0.22);
      if (ext > 4) {
        c.strokeStyle = 'rgba(255,255,255,0.6)';
        c.lineWidth = 3;
        for (const dy of [-5, 5]) {
          c.beginPath();
          c.moveTo(60 - ext * 1.6, dy);
          c.lineTo(94 - ext, dy);
          c.stroke();
        }
      }
      limb(P, -26, 0, 90, 0, 4, '#8a5a30');
      shape(P, [[88, -2], [96, -8], [114, 0], [96, 8], [88, 2]], '#dfe5ee', true);
      shape(P, [[82, -4], [88, -4], [88, 4], [82, 4]], '#c04040', true); // tassel
      c.restore();
    },
    // A heavy overhead chop with a wide trail.
    axe(P, o) {
      const ang = o.swinging ? lerp(-2.7, 1.0, o.p) : -1.0;
      if (o.swinging && o.p < 0.85) trail(P.ctx, 56, -2.7, ang, o.combo === 2 ? 'rgba(255,170,70,0.85)' : 'rgba(255,230,200,0.6)', 14);
      rotated(P, ang, () => {
        limb(P, -12, 0, 52, 0, 5, '#7a5230');
        shape(P, [[40, -3], [38, -26], [56, -34], [68, -18], [58, -3]], '#b8c0cc', true);
        shape(P, [[40, 1], [32, 10], [46, 9]], '#9aa2ae', true); // back spike
      });
    },
  };

  // A flat ring on the ground (flat) or a round one in the air.
  function ring(ctx, x, y, r, color, w, flat) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (flat ? 0.18 : 1), 0, 0, PI2);
    ctx.stroke();
  }

  const burst = (color) => (ctx, f, k) => {
    ring(ctx, f.x, f.sy, 20 + k * 90, color, 6 * (1 - k) + 1, f.y <= 2);
    ring(ctx, f.x, f.sy, 10 + k * 60, '#ffffff', 3, f.y <= 2);
  };

  const SPECIAL_ART = {
    arrowRain(ctx, f, k, T) {
      ring(ctx, f.x, f.sy, T.ARROW_RAIN_RADIUS, 'rgba(255,240,150,0.8)', 4, true);
      for (let i = 0; i < 16; i++) {
        const q = clamp(k * 1.4 - i * 0.025, 0, 1);
        if (q <= 0 || q >= 1) continue;
        const ax = f.x + jit(f.seed, i) * T.ARROW_RAIN_RADIUS;
        const ay = f.sy - (1 - q) * 420;
        ctx.strokeStyle = '#f4ecd0';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(ax - 4, ay - 26);
        ctx.lineTo(ax, ay);
        ctx.stroke();
      }
    },
    fireball: burst('#ff8a1a'),
    shieldCharge: burst('#dfe5ee'),
    // A dark afterimage where the hero was, a violet streak to where he landed and a cross-slash there.
    shadowStep(ctx, f, k) {
      const from = f.from === undefined ? f.x : f.from;
      const y = f.sy - 36;
      ctx.fillStyle = 'rgba(70,40,110,0.65)';
      ctx.beginPath();
      ctx.ellipse(from, y, 14 * (1 - k * 0.5), 34, 0, 0, PI2);
      ctx.fill();
      ctx.strokeStyle = '#e8c8ff';
      ctx.lineCap = 'round';
      ctx.lineWidth = 7 * (1 - k) + 1;
      ctx.beginPath();
      ctx.moveTo(from, y);
      ctx.lineTo(f.x, y);
      ctx.stroke();
      glow(ctx, f.x, y, 60 * (1 + k), '#b05aff', 0.7);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4 * (1 - k) + 1;
      const r = 26 + 16 * k;
      ctx.beginPath();
      ctx.moveTo(f.x - r, y - r * 0.8);
      ctx.lineTo(f.x + r, y + r * 0.8);
      ctx.moveTo(f.x - r, y + r * 0.8);
      ctx.lineTo(f.x + r, y - r * 0.8);
      ctx.stroke();
    },
    // Three pale arcs spinning round the hero out to the whirlwind's radius, with a dust ring on the ground.
    whirlwind(ctx, f, k, T) {
      const R = T.WHIRLWIND_RADIUS * (0.55 + 0.45 * Math.min(1, k * 2));
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a = k * PI2 * 2 + i * 2.1;
        ctx.strokeStyle = i === 1 ? '#ffffff' : '#ffe6a0';
        ctx.lineWidth = 8 * (1 - k) + 2;
        ctx.beginPath();
        ctx.ellipse(f.x, f.sy - 20 - i * 18, R, R * 0.28, 0, a, a + 1.7);
        ctx.stroke();
      }
      ring(ctx, f.x, f.sy + 2, R, 'rgba(230,215,190,0.8)', 4, true);
    },
    // A crack racing along the ground to both sides with dust and rock chips thrown up.
    groundQuake(ctx, f, k, T) {
      const reach = T.QUAKE_RADIUS * Math.min(1, k * 2.4);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const side of [-1, 1]) {
        for (const [w, color] of [[14, INK], [7, '#ffd8a0']]) {
          ctx.strokeStyle = color;
          ctx.lineWidth = w * (1 - k * 0.6);
          ctx.beginPath();
          ctx.moveTo(f.x, f.sy);
          for (let x = 18; x <= reach; x += 18) ctx.lineTo(f.x + side * x, f.sy + jit(f.seed + side, x) * 7);
          ctx.stroke();
        }
      }
      ring(ctx, f.x, f.sy, 40 + reach, 'rgba(216,200,168,0.85)', 6 * (1 - k) + 1, true);
      ctx.fillStyle = '#8a7e72';
      for (let i = 0; i < 12; i++) {
        const dx = (hash(f.seed, i) * 2 - 1) * reach;
        const rise = (1 - (2 * k - 1) ** 2) * (30 + hash(f.seed, i + 9) * 60);
        ctx.fillRect(f.x + dx - 4, f.sy - 4 - rise, 8, 8);
      }
    },
  };

  SH.spritesHeroes = { GEAR, WEAPON_ART, SPECIAL_ART };
  if (typeof module !== 'undefined') module.exports = SH.spritesHeroes;
})(typeof globalThis !== 'undefined' ? globalThis : this);
