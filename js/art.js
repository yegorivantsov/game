'use strict';
// Canvas 2D art: parallax scenery, hand-drawn heroes/enemies, projectiles and effects.
// Draws only through the ctx it is given (no DOM at load time). No Math.random: outline jitter is
// seeded per entity id, and animation only depends on the battle state and the visual time `t`.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const data = typeof require !== 'undefined' ? require('./data.js') : SH.data;
  const combat = typeof require !== 'undefined' ? require('./combat.js') : SH.combat;
  const draw = typeof require !== 'undefined' ? require('./draw.js') : SH.draw;
  const sprites = typeof require !== 'undefined' ? require('./sprites.js') : SH.sprites;
  const { HEROES, RARITIES, ENEMIES, WORLDS, BOSSES } = data;
  const { INK, hash, jit, mix, lerp, clamp, pen, shape, ell, limb, lowerLimb, glow } = draw;
  const T = combat.TUNING;

  const VIEW_W = 1280;
  const VIEW_H = 720;
  const GROUND_Y = 610; // screen y of world y = 0
  const FACTORS = [0.2, 0.5, 1.0]; // camera factor of sky/mountains, trees, foreground

  // ---------- pure helpers ----------

  function parallaxOffset(cameraX, layer) {
    return 0 - cameraX * FACTORS[layer]; // "0 -" keeps zero as +0
  }

  function rarityColor(r, t) {
    if (r >= RARITIES.length - 1) return `hsl(${Math.floor(((t || 0) * 120) % 360)}, 100%, 60%)`; // Special: rainbow
    return RARITIES[Math.max(0, r)].color;
  }

  // ---------- scenery (3 parallax layers, coloured by the world's palette) ----------

  // Unknown or missing worlds look like world 1.
  function paletteOf(world) {
    return (WORLDS[world - 1] || WORLDS[0]).palette;
  }

  // The hue the enemies of a battle are mixed with: a boss wears its own row's tint, everything else the world's.
  function hueOf(e, world) {
    if (e.phase !== undefined) {
      const row = BOSSES.find((x) => x.id === e.bossId);
      return row ? row.tint : null;
    }
    return (WORLDS[world - 1] || WORLDS[0]).enemyTint;
  }

  // Calls fn(k, wx) for every cell of width `cell` that is visible with the layer scrolled by `off`.
  function eachCell(off, cell, fn) {
    for (let k = Math.floor((-off - 150) / cell); k * cell + off < VIEW_W + 150; k++) fn(k, k * cell + off);
  }

  function haze(ctx, pal, h, alpha) {
    const [r, g0, b] = [1, 3, 5].map((i) => parseInt(pal.haze.slice(i, i + 2), 16));
    const g = ctx.createLinearGradient(0, GROUND_Y - h, 0, GROUND_Y);
    g.addColorStop(0, `rgba(${r},${g0},${b},0)`);
    g.addColorStop(1, `rgba(${r},${g0},${b},${alpha})`);
    ctx.fillStyle = g;
    ctx.fillRect(-20, GROUND_Y - h, VIEW_W + 40, h);
  }

  function drawLayer0(ctx, pal, cameraX, t) {
    const off = parallaxOffset(cameraX, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, pal.sky[0]);
    sky.addColorStop(0.55, pal.sky[1]);
    sky.addColorStop(1, pal.sky[2]);
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, VIEW_W + 40, VIEW_H + 40);
    glow(ctx, 900 + off, 230, 190, pal.sunGlow, 0.7);
    ctx.fillStyle = pal.sun;
    ctx.beginPath();
    ctx.arc(900 + off, 230, 46, 0, Math.PI * 2);
    ctx.fill();
    // drifting hand-drawn clouds
    for (let i = 0; i < 6; i++) {
      const x = ((hash(i, 1) * 1900 + off + t * (4 + i)) % 1900) - 300;
      const P = pen(ctx, 500 + i, 0, 0);
      P.amp = 2;
      const y = 80 + hash(i, 2) * 170;
      ell(P, x, y, 70, 16, pal.cloud);
      ell(P, x + 28, y - 12, 38, 14, pal.cloud);
    }
    // far mountain ridge: peaks every 260px with hashed heights
    eachCell(off, 260, (k, wx) => {
      const P = pen(ctx, 100 + k, 0, 0);
      const peak = 190 + hash(k, 3) * 150;
      const x = wx + hash(k, 4) * 60;
      shape(P, [[x - 190, GROUND_Y - 40], [x - 20, GROUND_Y - peak], [x + 190, GROUND_Y - 40]], pal.mountain, true);
      shape(P, [[x - 52, GROUND_Y - peak + 56], [x - 20, GROUND_Y - peak], [x + 18, GROUND_Y - peak + 52], [x, GROUND_Y - peak + 40]], pal.peak, true);
    });
    haze(ctx, pal, 170, 0.45); // depth: mist between the far and middle layers
  }

  function drawLayer1(ctx, pal, cameraX) {
    const off = parallaxOffset(cameraX, 1);
    ctx.fillStyle = pal.hill;
    ctx.fillRect(-20, GROUND_Y - 36, VIEW_W + 40, 60);
    eachCell(off, 96, (k, wx) => {
      const P = pen(ctx, 900 + k, 0, 0);
      const x = wx + hash(k, 5) * 50;
      const h = 130 + hash(k, 6) * 120;
      const dark = hash(k, 7) < 0.5;
      shape(P, [[x - 5, GROUND_Y], [x - 5, GROUND_Y - 36], [x + 5, GROUND_Y - 36], [x + 5, GROUND_Y]], pal.trunk, true);
      for (let tier = 0; tier < 3; tier++) {
        const w = 44 - tier * 10;
        const y = GROUND_Y - 30 - (h * tier) / 3.4;
        shape(P, [[x - w, y], [x, y - h / 2.6], [x + w, y]], dark ? pal.treeDark : pal.treeLight, true);
      }
    });
    haze(ctx, pal, 110, 0.16);
  }

  function drawLayer2(ctx, pal, cameraX) {
    const off = parallaxOffset(cameraX, 2);
    const dirt = ctx.createLinearGradient(0, GROUND_Y, 0, VIEW_H);
    dirt.addColorStop(0, pal.dirt[0]);
    dirt.addColorStop(1, pal.dirt[1]);
    ctx.fillStyle = dirt;
    ctx.fillRect(-20, GROUND_Y, VIEW_W + 40, VIEW_H - GROUND_Y + 20);
    // grass edge: a jagged strip of blades whose height is hashed from the world cell
    ctx.beginPath();
    ctx.moveTo(-20, GROUND_Y + 8);
    eachCell(off, 16, (k, wx) => {
      ctx.lineTo(wx, GROUND_Y + 4);
      ctx.lineTo(wx + 8, GROUND_Y - 6 - hash(k, 8) * 14);
    });
    ctx.lineTo(VIEW_W + 40, GROUND_Y + 8);
    ctx.closePath();
    ctx.fillStyle = pal.grass;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.stroke();
    eachCell(off, 70, (k, wx) => {
      const P = pen(ctx, 1500 + k, 0, 0);
      const x = wx + hash(k, 9) * 50;
      const y = GROUND_Y + 30 + hash(k, 10) * 60;
      if (hash(k, 11) < 0.5) ell(P, x, y, 9 + hash(k, 12) * 8, 5, pal.pebble);
      else ell(P, x, y, 3, 3, pal.flowers[hash(k, 13) < 0.5 ? 0 : 1]);
    });
  }

  function drawScenery(ctx, world, cameraX, t) {
    const pal = paletteOf(world);
    drawLayer0(ctx, pal, cameraX, t);
    drawLayer1(ctx, pal, cameraX);
    drawLayer2(ctx, pal, cameraX);
  }

  function drawOverlay(ctx) {
    // paper grain: fixed specks (same every frame), then a soft vignette
    for (const [color, salt] of [['rgba(255,255,255,0.07)', 21], ['rgba(20,10,30,0.08)', 22]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < 260; i++) ctx.rect(hash(i, salt) * VIEW_W, hash(i, salt + 10) * VIEW_H, 2, 2);
      ctx.fill();
    }
    const v = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 380, VIEW_W / 2, VIEW_H / 2, 800);
    v.addColorStop(0, 'rgba(10,0,20,0)');
    v.addColorStop(1, 'rgba(10,0,20,0.4)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  function drawBackdrop(ctx, t, world = 1) {
    drawScenery(ctx, world, 400 + t * 18, t);
    drawOverlay(ctx);
  }

  // ---------- heroes ----------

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
    bronn(P, c) {
      shape(P, [[-11, -58], [-11, -68], [-4, -73], [8, -72], [12, -64], [12, -58]], '#9aa2ae', true); // helmet
      shape(P, [[-2, -73], [-6, -86], [4, -82], [8, -72]], c.cape, true); // plume
    },
  };

  function drawWeapon(P, type, ang, p, swinging, orbPulse) {
    const c = P.ctx;
    c.save();
    if (type === 'sword') {
      c.rotate(ang);
      shape(P, [[0, -2], [8, -3.5], [44, -1.5], [52, 0], [44, 1.5], [8, 3.5], [0, 2]], '#dfe5ee', true);
      shape(P, [[4, -9], [9, -9], [9, 9], [4, 9]], '#e0b030', true);
    } else if (type === 'bow') {
      const pull = swinging ? (1 - p) * 8 * Math.sin(p * 40) : 0;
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
    } else {
      c.rotate(ang);
      limb(P, -14, 0, 46, 0, 4, '#7a5230');
      glow(c, 50, 0, 20 + orbPulse, '#8af0ff', 0.9);
      ell(P, 50, 0, 7 + orbPulse / 3, 7 + orbPulse / 3, '#c8fbff');
    }
    c.restore();
  }

  function drawHero(ctx, b, t, skin) {
    const h = b.hero;
    const idx = HEROES.findIndex((x) => x.id === b.heroId);
    const hd = HEROES[idx];
    const c = hd.colors;
    const P = pen(ctx, 7 + idx, t, 0);
    const dashing = b.time < h.dashUntil;
    const charging = b.time < h.chargeUntil;
    const swinging = h.attackCd > 0;
    const p = swinging ? 1 - h.attackCd / T.ATTACK_COOLDOWN : 1;
    const moving = Math.abs(h.vx) > 5 && h.onGround;
    const ph = h.x * 0.09;
    const fwd = h.vx * h.facing;
    const dead = h.hp <= 0;

    if (skin !== null) {
      const col0 = rarityColor(skin, t);
      glow(ctx, h.x, GROUND_Y - h.y - 38, 36 + skin * 6, col0, 0.28 + skin * 0.05);
      for (let i = 0; i < skin * 2; i++) {
        const age = (t * (0.5 + hash(i, 31) * 0.5) + hash(i, 32)) % 1;
        const x = h.x + Math.sin(t * 2 + i * 1.7) * (14 + skin * 2) + jit(i, 33) * 10;
        const y = GROUND_Y - h.y - 4 - age * 80;
        ctx.globalAlpha = 1 - age;
        ctx.fillStyle = skin >= RARITIES.length - 1 ? `hsl(${Math.floor((t * 120 + i * 45) % 360)}, 100%, 65%)` : col0;
        const s = 2 + skin * 0.4;
        ctx.beginPath();
        ctx.moveTo(x, y - s * 1.6);
        ctx.lineTo(x + s, y);
        ctx.lineTo(x, y + s * 1.6);
        ctx.lineTo(x - s, y);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(h.x, GROUND_Y + 2, 22 - Math.min(10, h.y / 12), 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(h.x, GROUND_Y - h.y);
    ctx.scale(h.facing, 1);
    if (dead) ctx.rotate(-Math.PI / 2);
    if (dashing || charging) ctx.globalAlpha = 0.75;
    else if (b.time < h.invulnUntil) ctx.globalAlpha = Math.sin(t * 60) > 0 ? 1 : 0.45;
    if (skin !== null) {
      ctx.shadowColor = rarityColor(skin, t);
      ctx.shadowBlur = 5 + skin * 2.5;
    }
    if (dashing || charging) {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(-26 - i * 4, -16 - i * 14);
        ctx.lineTo(-80 - i * 10, -16 - i * 14);
        ctx.stroke();
      }
    }
    const back = -18 - clamp(fwd * 0.03, -4, 9) - Math.sin(t * 5) * 2;
    shape(P, [[-4, -54], [6, -52], [0, -30], [back + 6, -8], [back, -16], [back - 2, -36]], c.cape, true);
    for (const s of [-1, 1]) {
      const swing = moving ? Math.sin(ph + (s > 0 ? 0 : Math.PI)) : 0;
      const air = !h.onGround;
      limb(P, s * 4, -26, s * 5 + swing * 9 + (air ? 5 : 0), air ? -10 : -2 - Math.max(0, swing) * 4, 7, mix(c.body, '#000000', 0.35));
    }
    ell(P, 0, -39, 12, 15, c.body);
    limb(P, -11, -31, 11, -31, 3, '#5a3b22');
    ell(P, 1, -60, 10, 10, c.head);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(5, -61, 1.7, 0, Math.PI * 2);
    ctx.fill();
    GEAR[hd.id](P, c);
    if (hd.special === 'shieldCharge') {
      const sx = charging ? 22 : 12;
      ell(P, sx, -38, charging ? 9 : 7, charging ? 22 : 16, '#a7afbb');
      ell(P, sx + 1, -38, 3, 4, c.cape);
    }
    // weapon arm and weapon
    const type = b.stats.weaponType;
    const ang = type === 'staff' ? (swinging ? lerp(-1.7, -0.6, p) : -1.3) : swinging ? lerp(-2.2, 0.8, p) : -0.9;
    const hand = [12, type === 'bow' ? -42 : -40];
    limb(P, 4, -46, hand[0], hand[1], 5, c.head);
    ctx.translate(hand[0], hand[1]);
    if (type === 'sword' && swinging && p < 0.85) {
      ctx.beginPath();
      ctx.arc(0, 0, 50, -2.2, ang);
      ctx.strokeStyle = h.combo === 2 ? 'rgba(255,220,110,0.8)' : 'rgba(255,255,255,0.6)';
      ctx.lineWidth = h.combo === 2 ? 12 : 7;
      ctx.stroke();
    }
    drawWeapon(P, type, ang, p, swinging, swinging ? (1 - p) * 8 : Math.sin(t * 4) * 1.5);
    ctx.restore();
    ctx.shadowBlur = 0;
  }

  // ---------- enemies ----------

  const FLY_HEIGHT = 44; // flying enemies hover this far above the ground (their shadow stays on it)

  const ENEMY_ART = Object.assign({
    goblin(P, e, a) {
      for (const s of [-1, 1]) {
        const sw = a.walk ? Math.sin(a.ph + (s > 0 ? 0 : Math.PI)) * 7 : 0;
        lowerLimb(P, s * 6, -18, s * 7 + sw, -2, 7, '#7fb446');
      }
      ell(P, 0, -30, 13, 15, '#7a4a26');
      ell(P, 3 - a.wind * 3, -49, 14, 11, '#8cc450');
      for (const ear of [[[-10, -52], [-30, -62], [-12, -44]], [[12, -52], [28, -64], [14, -44]]]) shape(P, ear, '#8cc450', true);
      for (const x of [9, 1]) ell(P, x, -51, 3.5, 3, '#ffe34a');
      shape(P, [[8, -44], [10, -39], [12, -44]], '#ffffff', true);
      const hx = lerp(22, -6, a.wind) + a.strike * 14;
      const hy = lerp(-30, -66, a.wind) + a.strike * 8;
      limb(P, 8, -36, hx, hy, 5, '#8cc450');
      P.ctx.save();
      P.ctx.translate(hx, hy);
      P.ctx.rotate(lerp(-0.4, 1.0, a.strike) - a.wind * 1.2);
      shape(P, [[0, -2.5], [24, -1], [30, 0], [24, 1], [0, 2.5]], '#dfe5ee', true);
      P.ctx.restore();
    },
    wolf(P, e, a) {
      const lunge = a.strike * 16 - a.wind * 8;
      const crouch = a.wind * 8;
      P.ctx.translate(lunge, crouch);
      for (const s of [-1, 1]) {
        for (const fx of [-16, 16]) {
          const sw = a.walk ? Math.sin(a.ph + (fx > 0 ? 0 : Math.PI) + (s > 0 ? 1.6 : 0)) * 8 : 0;
          lowerLimb(P, fx, -20, fx + sw, -2 - crouch, 6, '#8b8f9c');
        }
      }
      shape(P, [[-26, -30], [-44, -44 + a.wind * 10], [-36, -26]], '#8b8f9c', true); // tail
      ell(P, 0, -28, 28, 14, '#9ca0ad');
      ell(P, 8, -24, 18, 8, '#c9ccd6');
      ell(P, 28, -36, 12, 11, '#9ca0ad'); // head
      shape(P, [[34, -40], [56, -34], [54, -26], [36, -26]], '#9ca0ad', true); // snout
      shape(P, [[22, -44], [24, -58], [32, -46]], '#7d808c', true);
      ell(P, 56, -37, 3, 3, INK);
      ell(P, 32, -39, 3, 2.6, '#ffd84a');
      if (a.wind > 0.2 || a.strike > 0) {
        shape(P, [[40, -26], [56, -24], [48, -14]], '#2a0c14', true);
        shape(P, [[44, -26], [47, -20], [50, -26]], '#ffffff', true);
      }
    },
    mushroom(P, e, a) {
      const puff = 1 + a.wind * 0.18;
      for (const s of [-1, 1]) lowerLimb(P, s * 6, -8, s * 7, -1, 6, '#f0e3c4');
      ell(P, 0, -22, 12, 18, '#f0e3c4');
      for (const x of [3, 10]) ell(P, x, -22, 2.5, 3.5, INK);
      limb(P, 4, -13, 11, -13, 2, '#7a2a2a');
      P.ctx.save();
      P.ctx.translate(0, -34);
      P.ctx.scale(puff, puff * (1 - a.strike * 0.12));
      shape(P, [[-27, 0], [-24, -16], [-10, -26], [10, -26], [24, -16], [27, 0], [0, 4]], '#8a55c8');
      ell(P, -10, -14, 5, 4, '#f2e8ff');
      ell(P, 8, -17, 6, 4.5, '#f2e8ff');
      ell(P, 17, -7, 3.5, 3, '#f2e8ff');
      P.ctx.restore();
    },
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
  }, sprites.ENEMY_ART);

  // Telegraph: the ground zone the coming blow covers, drawn under the enemy (world space).
  function drawWarning(ctx, e, def, t) {
    const hw = T.ENEMY_BODY[e.type].hw;
    const prog = clamp(1 - e.timer / (e.windupTotal || def.windup), 0, 1);
    let x0;
    let x1;
    let y0 = 0;
    let top = T.ENEMY_BODY[e.type].h;
    if (e.attack === 'slam') {
      [x0, x1, top] = [e.x - T.SLAM_RADIUS, e.x + T.SLAM_RADIUS, 40];
    } else if (e.attack === 'charge') {
      [x0, x1, top] = [e.x, e.x + e.facing * (T.CHARGE_SPEED * T.CHARGE_TIME + hw), T.CHARGE_HIT_H];
    } else if (e.attack === 'shockwave') {
      [x0, x1, y0, top] = [e.x - T.SHOCKWAVE_RANGE, e.x + T.SHOCKWAVE_RANGE, 0, T.SHOCKWAVE_Y + T.PROJ_RADIUS * 2];
    } else if (def.ranged) {
      [x0, x1, y0, top] = [e.x, e.x + e.facing * T.ENEMY_SHOT[e.attack].range, 16, 28];
    } else {
      [x0, x1] = [e.x - e.facing * T.HERO_HALF_W, e.x + e.facing * T.ENEMY_REACH[e.type]];
    }
    const lo = Math.min(x0, x1);
    const w = Math.abs(x1 - x0);
    ctx.fillStyle = `rgba(255,30,20,${0.14 + 0.22 * prog})`;
    ctx.fillRect(lo, GROUND_Y - y0 - top, w, top - y0);
    ctx.fillStyle = `rgba(255,60,40,${0.5 + 0.4 * (0.5 + 0.5 * Math.sin(t * 28))})`;
    ctx.fillRect(lo, GROUND_Y - 5, w, 10);
    ctx.strokeStyle = 'rgba(255,200,190,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(lo, GROUND_Y - y0 - top, w, top - y0);
    ctx.setLineDash([]);
  }

  function drawBadge(ctx, x, y, t) {
    const s = 1 + 0.18 * Math.sin(t * 28);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = '#e8180c';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);
    ctx.restore();
  }

  function drawEnemy(ctx, b, e, t) {
    const def = ENEMIES.find((x) => x.id === e.type);
    const bd = T.ENEMY_BODY[e.type];
    const boss = e.phase !== undefined;
    const winding = e.state === 'windup';
    const roar = boss && b.time < e.roarUntil ? 1 : 0;
    const a = {
      wind: winding ? clamp(1 - e.timer / (e.windupTotal || def.windup), 0, 1) : 0,
      strike: e.state === 'attack' ? clamp(e.timer / (e.attack === 'charge' ? T.CHARGE_TIME : T.ENEMY_RECOVER), 0, 1) : 0,
      walk: e.state === 'idle' && !roar,
      ph: e.x * 0.08,
      roar,
    };
    if (winding) drawWarning(ctx, e, def, t);
    const tint = winding ? 0.3 + 0.4 * (0.5 + 0.5 * Math.sin(t * 28)) : 0;
    const P = pen(ctx, 40 + e.id, t, tint, hueOf(e, b.world));
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(e.x, GROUND_Y + 2, bd.hw + 4, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(e.x, GROUND_Y - e.y - (def.flying ? FLY_HEIGHT : 0));
    ctx.scale(e.facing, 1);
    ENEMY_ART[e.type](P, e, a);
    ctx.restore();
    if (boss && roar) {
      const k = 1 - (e.roarUntil - b.time) / T.BOSS_ROAR_TIME;
      for (let i = 0; i < 2; i++) {
        const r = ((k * 2 + i * 0.5) % 1) * 200 + 20;
        ctx.strokeStyle = `rgba(255,70,40,${1 - r / 220})`;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(e.x, GROUND_Y - bd.h * 0.8, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (e.hp < e.maxHp || boss) {
      const w = boss ? 120 : 46;
      const y = GROUND_Y - bd.h - (boss ? 34 : 16);
      ctx.fillStyle = INK;
      ctx.fillRect(e.x - w / 2 - 2, y - 2, w + 4, 9);
      ctx.fillStyle = '#e04040';
      ctx.fillRect(e.x - w / 2, y, w * clamp(e.hp / e.maxHp, 0, 1), 5);
    }
    if (winding) drawBadge(ctx, e.x, GROUND_Y - bd.h - (boss ? 62 : 40), t);
  }

  // ---------- projectiles ----------

  function drawProjectile(ctx, p, t) {
    const P = pen(ctx, 3000 + p.id, t, 0);
    ctx.save();
    ctx.translate(p.x, GROUND_Y - p.y);
    ctx.scale(Math.sign(p.vx) || 1, 1);
    if (sprites.PROJECTILE_ART[p.kind]) sprites.PROJECTILE_ART[p.kind](P, p, t);
    else if (p.kind === 'arrow') {
      limb(P, -18, 0, 8, 0, 3, '#9a6a35');
      shape(P, [[6, -5], [20, 0], [6, 5]], '#dfe5ee', true);
      shape(P, [[-20, 0], [-14, -5], [-12, 0], [-14, 5]], '#d84a3a', true);
    } else if (p.kind === 'bolt') {
      glow(ctx, -10, 0, 26, '#8af0ff', 0.8);
      ell(P, 0, 0, 8, 8, '#e8feff');
    } else if (p.kind === 'fireball') {
      const f = Math.sin(t * 40) * 2;
      glow(ctx, 0, 0, 56, '#ff7a1a', 0.7);
      shape(P, [[-8, -12], [-46 + f, 0], [-8, 12]], '#ff8a1a', true);
      ell(P, 0, 0, 17 + f, 17 + f, '#ff5a1a');
      ell(P, 3, 0, 9, 9, '#ffe27a');
    } else {
      ell(P, -4, 2, 9, 8, '#b6e85a');
      ell(P, 6, -3, 8, 7, '#8fd04a');
      ell(P, 2, 6, 6, 5, '#d6f58a');
    }
    ctx.restore();
  }

  // ---------- effects (hit sparks, bursts, rings) and screen shake ----------

  const FX_LIFE = { hit: 0.28, hurt: 0.4, dash: 0.3, enemyDead: 0.55, special: 0.8, phase: 1.2, blink: 0.45 };
  const SHAKE = { hit: [1.5, 0.1], hurt: [7, 0.3], enemyDead: [3, 0.25], special: [3, 0.2], phase: [10, 0.6] };
  const fx = { b: null, events: null, last: 0, n: 0, list: [] };

  function resetEffects() {
    Object.assign(fx, { b: null, events: null, last: 0, n: 0, list: [] });
  }

  // Events are one frame long (stepBattle replaces b.events), so remember them here with their visual time.
  function ingest(b, t) {
    if (fx.b !== b || t < fx.last) {
      resetEffects();
      fx.b = b;
    }
    fx.last = t;
    if (b.events !== fx.events) {
      fx.events = b.events;
      for (const ev of b.events) {
        if (FX_LIFE[ev.type]) fx.list.push({ type: ev.type, x: ev.x, y: ev.y, t0: t, seed: ++fx.n, kind: b.stats.special, from: ev.fromX });
      }
    }
    fx.list = fx.list.filter((f) => t - f.t0 < FX_LIFE[f.type]);
  }

  function shakeOf(b, t) {
    let amp = 0;
    for (const f of fx.list) {
      const [a, d] = SHAKE[f.type] || [0, 1];
      amp += a * (1 - (t - f.t0) / d > 0 ? 1 - (t - f.t0) / d : 0);
    }
    for (const e of b.enemies) {
      if (e.state === 'attack' && e.attack === 'slam') amp += 12 * clamp(e.timer / T.ENEMY_RECOVER, 0, 1);
    }
    amp = Math.min(amp, 14);
    return [Math.sin(t * 90) * amp, Math.cos(t * 77) * amp];
  }

  function spokes(ctx, f, k, n, len, color) {
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineWidth = 4 * (1 - k) + 1;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const ang = hash(f.seed, i) * Math.PI * 2;
      const r0 = len * 0.25 * k + 6;
      const r1 = r0 + len * (0.5 + hash(f.seed, i + 40) * 0.5) * Math.min(1, k * 2.5 + 0.2);
      ctx.moveTo(f.x + Math.cos(ang) * r0, f.sy + Math.sin(ang) * r0);
      ctx.lineTo(f.x + Math.cos(ang) * r1, f.sy + Math.sin(ang) * r1);
    }
    ctx.stroke();
  }

  function ring(ctx, x, y, r, color, w) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (y >= GROUND_Y - 2 ? 0.18 : 1), 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawFx(ctx, f, t) {
    const k = (t - f.t0) / FX_LIFE[f.type];
    f.sy = GROUND_Y - f.y;
    ctx.globalAlpha = clamp(1.4 - k * 1.4, 0, 1);
    if (f.type === 'hit') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(f.x, f.sy, 18 * (1 - k), 0, Math.PI * 2);
      ctx.fill();
      spokes(ctx, f, k, 8, 34, '#ffe27a');
    } else if (f.type === 'hurt') {
      glow(ctx, f.x, f.sy, 50 * (1 + k), '#ff3a2a', 0.8);
      spokes(ctx, f, k, 10, 44, '#ff5a4a');
    } else if (f.type === 'enemyDead') {
      spokes(ctx, f, k, 12, 56, '#ffd27a');
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = 'rgba(200,190,180,0.8)';
        ctx.beginPath();
        ctx.arc(f.x + jit(f.seed, i) * 30, f.sy - k * 30 * (1 + hash(f.seed, i + 9)), 8 + 14 * k, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (f.type === 'dash') {
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = 'rgba(220,210,190,0.7)';
        ctx.beginPath();
        ctx.arc(f.x - i * 14 * (1 + k), GROUND_Y - 8 - k * 14, 6 + 8 * k, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (f.type === 'special') {
      if (f.kind === 'arrowRain') {
        ring(ctx, f.x, GROUND_Y, T.ARROW_RAIN_RADIUS, 'rgba(255,240,150,0.8)', 4);
        for (let i = 0; i < 16; i++) {
          const q = clamp(k * 1.4 - i * 0.025, 0, 1);
          if (q <= 0 || q >= 1) continue;
          const ax = f.x + jit(f.seed, i) * T.ARROW_RAIN_RADIUS;
          const ay = GROUND_Y - (1 - q) * 420;
          ctx.strokeStyle = '#f4ecd0';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(ax - 4, ay - 26);
          ctx.lineTo(ax, ay);
          ctx.stroke();
        }
      } else {
        const color = f.kind === 'fireball' ? '#ff8a1a' : '#dfe5ee';
        ring(ctx, f.x, f.sy, 20 + k * 90, color, 6 * (1 - k) + 1);
        ring(ctx, f.x, f.sy, 10 + k * 60, '#ffffff', 3);
      }
    } else if (f.type === 'blink') sprites.FX_ART.blink(ctx, f, k);
    else if (f.type === 'phase') {
      for (let i = 0; i < 3; i++) ring(ctx, f.x, f.sy, 30 + ((k + i * 0.18) % 1) * 280, '#ff4a2a', 6);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- battle ----------

  function drawBattle(ctx, b, t, opts) {
    const o = opts || {};
    const cameraX = o.cameraX || 0;
    const skin = o.skinRarity !== undefined ? o.skinRarity : b.skinRarity;
    ingest(b, t);
    const [sx, sy] = shakeOf(b, t);
    ctx.save();
    ctx.translate(sx, sy);
    drawScenery(ctx, b.world, cameraX, t);
    ctx.translate(parallaxOffset(cameraX, 2), 0); // from here on: world x, ground at GROUND_Y
    for (const e of b.enemies) if (e.state !== 'dead') drawEnemy(ctx, b, e, t);
    drawHero(ctx, b, t, skin === undefined ? null : skin);
    for (const p of b.projectiles) drawProjectile(ctx, p, t);
    for (const f of fx.list) drawFx(ctx, f, t);
    ctx.restore();
    drawOverlay(ctx);
  }

  SH.art = { VIEW_W, VIEW_H, GROUND_Y, parallaxOffset, rarityColor, drawBattle, drawBackdrop, paletteOf, resetEffects };
  if (typeof module !== 'undefined') module.exports = SH.art;
})(typeof globalThis !== 'undefined' ? globalThis : this);
