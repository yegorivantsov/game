'use strict';
// Canvas 2D art: hand-drawn heroes/enemies, projectiles, effects and the battle as a whole (backgrounds: scenery.js).
// Draws only through the ctx it is given (no DOM at load time). No Math.random: outline jitter is
// seeded per entity id, and animation only depends on the battle state and the visual time `t`.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const data = typeof require !== 'undefined' ? require('./data.js') : SH.data;
  const combat = typeof require !== 'undefined' ? require('./combat.js') : SH.combat;
  const draw = typeof require !== 'undefined' ? require('./draw.js') : SH.draw;
  const scenery = typeof require !== 'undefined' ? require('./scenery.js') : SH.scenery;
  const tiles = typeof require !== 'undefined' ? require('./art_tiles.js') : SH.artTiles;
  const sprites = typeof require !== 'undefined' ? require('./sprites.js') : SH.sprites;
  const heroArt = typeof require !== 'undefined' ? require('./sprites_heroes.js') : SH.spritesHeroes;
  const levelArt = typeof require !== 'undefined' ? require('./art_platform.js') : SH.artPlatform;
  const bossArt1 = typeof require !== 'undefined' ? require('./sprites_bosses.js') : SH.spritesBosses;
  const bossArt2 = typeof require !== 'undefined' ? require('./sprites_bosses_2.js') : SH.spritesBosses2;
  const hazardArt = typeof require !== 'undefined' ? require('./art_hazards.js') : SH.artHazards;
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

  // ---------- scenery (js/scenery.js) ----------

  // Unknown or missing worlds look like world 1.
  function paletteOf(world) {
    return (WORLDS[world - 1] || WORLDS[0]).palette;
  }

  // The hue the enemies of a battle are mixed with: a boss wears its own row's tint, everything else the world's.
  function hueOf(e, world) {
    if (e.bossId !== undefined) {
      const row = BOSSES.find((x) => x.id === e.bossId);
      return row ? row.tint : null;
    }
    return (WORLDS[world - 1] || WORLDS[0]).enemyTint;
  }

  function drawBackdrop(ctx, t, world = 1) {
    const cameraX = 400 + t * 18;
    scenery.draw(ctx, world, { x: cameraX, y: 0 }, t);
    scenery.drawGround(ctx, world, cameraX, t);
    scenery.drawOverlay(ctx);
  }

  // ---------- light behind the fighters ----------

  // On a dim world the ink outlines would sink into the backdrop: a soft pale light behind each fighter.
  function backlight(ctx, world, x, y, r) {
    if (tiles.themeOf(world).dark) draw.halo(ctx, x, y, r, '226,218,255', 0.27);
  }

  // ---------- heroes ----------

  function drawHero(ctx, b, t, skin) {
    const h = b.hero;
    const idx = HEROES.findIndex((x) => x.id === b.heroId);
    const hd = HEROES[idx];
    const c = hd.colors;
    const P = pen(ctx, 7 + idx, t, 0);
    const dashing = b.time < h.dashUntil;
    const charging = b.time < h.chargeUntil;
    const swinging = h.attackCd > 0;
    const p = swinging ? 1 - h.attackCd / b.stats.cooldown : 1;
    const moving = Math.abs(h.vx) > 5 && h.onGround;
    const ph = h.x * 0.09;
    const fwd = h.vx * h.facing;
    const dead = h.hp <= 0;

    backlight(ctx, b.world, h.x, GROUND_Y - h.y - 36, 68);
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
    if (!b.map || h.onGround) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(h.x, GROUND_Y + 2 - (b.map ? h.y : 0), 22 - (b.map ? 0 : Math.min(10, h.y / 12)), 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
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
    heroArt.GEAR[hd.id](P, c, { charging });
    // weapon arm and weapon
    limb(P, 4, -46, 12, -40, 5, c.head);
    ctx.translate(12, -40);
    heroArt.WEAPON_ART[b.stats.weaponType](P, { p, swinging, combo: h.combo, pulse: swinging ? (1 - p) * 8 : Math.sin(t * 4) * 1.5 });
    ctx.restore();
    ctx.shadowBlur = 0;
  }

  // ---------- enemies ----------

  const HIT_FLASH = 0.12; // seconds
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
  }, sprites.ENEMY_ART, bossArt1.BOSS_ART, bossArt2.BOSS_ART);

  // Telegraph of an ordinary enemy: the ground zone the coming blow covers, drawn under him (world space). A boss's
  // warnings are the boxes of b.hazards (art_hazards.js).
  function drawWarning(ctx, e, def, t) {
    const prog = clamp(1 - e.timer / (e.windupTotal || def.windup), 0, 1);
    let x0;
    let x1;
    let y0 = 0;
    let top = T.ENEMY_BODY[e.type].h;
    if (def.ranged) {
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
    hazardArt.border(ctx, lo, GROUND_Y - y0 - top, w, top - y0);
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
    if (e.hidden) return; // burrowed, dived or gone up out of sight: only his mark shows
    const def = ENEMIES.find((x) => x.id === e.type);
    const bd = T.ENEMY_BODY[e.type];
    const boss = e.phase !== undefined;
    const winding = e.state === 'windup';
    const roar = boss && b.time < e.roarUntil ? 1 : 0;
    const a = {
      wind: winding ? clamp(1 - e.timer / (e.windupTotal || def.windup), 0, 1) : 0,
      strike: e.state === 'attack' ? clamp(e.timer / ((e.act && e.act.duration) || T.ENEMY_RECOVER), 0, 1) : 0,
      walk: e.state === 'idle' && !roar,
      ph: e.x * 0.08,
      roar,
      t,
    };
    const lift = b.map ? e.y : 0; // a level enemy's floor; in the arena a leaping beast's warnings stay on the ground
    if (winding && !boss && !e.decoy) {
      ctx.save();
      ctx.translate(0, -lift);
      drawWarning(ctx, e, def, t);
      ctx.restore();
    }
    const tint = winding ? 0.3 + 0.4 * (0.5 + 0.5 * Math.sin(t * 28)) : 0;
    const P = pen(ctx, 40 + e.id, t, tint, hueOf(e, b.world));
    if (b.time < e.hitAt + HIT_FLASH) P.flash = 0.65; // a boss just hit goes pale for a blink
    backlight(ctx, b.world, e.x, GROUND_Y - e.y - (def.flying ? FLY_HEIGHT : 0) - bd.h / 2, Math.max(bd.hw * 1.6, bd.h * 0.8));
    if (!(b.map && def.flying)) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(e.x, GROUND_Y - lift + 2, bd.hw + 4, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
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
    const big = boss || !!e.decoy; // a shadow wears the same bar as its boss, so the bar gives nothing away
    const shown = e.decoy ? b.enemies.find((x) => x.type === e.type && !x.decoy) || e : e;
    if (e.hp < e.maxHp || big) {
      const w = big ? 120 : 46;
      const y = GROUND_Y - e.y - bd.h - (big ? 34 : 16);
      ctx.fillStyle = INK;
      ctx.fillRect(e.x - w / 2 - 2, y - 2, w + 4, 9);
      ctx.fillStyle = '#e04040';
      ctx.fillRect(e.x - w / 2, y, w * clamp(shown.hp / shown.maxHp, 0, 1), 5);
    }
    if (winding) drawBadge(ctx, e.x, GROUND_Y - e.y - bd.h - (big ? 62 : 40), t);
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

  const FX_LIFE = { hit: 0.28, hurt: 0.4, dash: 0.3, enemyDead: 0.55, special: 0.8, phase: 1.2, blink: 0.45, impact: 0.5 };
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
      if (e.state === 'attack' && e.attack === 'clubSlam') amp += 12 * clamp(e.timer / T.ENEMY_RECOVER, 0, 1);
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
        ctx.arc(f.x - i * 14 * (1 + k), f.sy - 8 - k * 14, 6 + 8 * k, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (f.type === 'special') {
      (heroArt.SPECIAL_ART[f.kind] || heroArt.SPECIAL_ART.shieldCharge)(ctx, f, k, T);
    } else if (sprites.FX_ART[f.type]) sprites.FX_ART[f.type](ctx, f, k);
    else if (f.type === 'phase') {
      for (let i = 0; i < 3; i++) ring(ctx, f.x, f.sy, 30 + ((k + i * 0.18) % 1) * 280, '#ff4a2a', 6);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- battle ----------

  // opts.cameraX / cameraY: the world point at the bottom left of the view (cameraY only on a level).
  function drawBattle(ctx, b, t, opts) {
    const o = opts || {};
    const camera = { x: o.cameraX || 0, y: o.cameraY || 0 };
    const skin = o.skinRarity !== undefined ? o.skinRarity : b.skinRarity;
    ingest(b, t);
    const [sx, sy] = shakeOf(b, t);
    ctx.save();
    ctx.translate(sx, sy);
    if (b.map) {
      scenery.draw(ctx, b.world, camera, t);
      // from here on: world x, height h at GROUND_Y - h (whole pixels: the cached tiles stay sharp and quick)
      ctx.translate(-Math.round(camera.x), VIEW_H - GROUND_Y + Math.round(camera.y));
      levelArt.drawLevel(ctx, b, t, camera, GROUND_Y);
    } else {
      scenery.draw(ctx, b.world, camera, t);
      scenery.drawGround(ctx, b.world, camera.x, t);
      ctx.translate(parallaxOffset(camera.x, 2), 0); // from here on: world x, ground at GROUND_Y
      hazardArt.drawHazards(ctx, b, t, GROUND_Y, 'under');
    }
    // on a level, only what the camera sees (with room for a big body or a ranged warning)
    const seen = (o, reach) => !b.map || (o.x > camera.x - reach && o.x < camera.x + VIEW_W + reach && o.y > camera.y - 200 && o.y < camera.y + VIEW_H + 100);
    for (const e of b.enemies) if (e.state !== 'dead' && seen(e, e.state === 'windup' ? 700 : 150)) drawEnemy(ctx, b, e, t);
    drawHero(ctx, b, t, skin === undefined ? null : skin);
    hazardArt.drawSlowed(ctx, b, t, GROUND_Y);
    for (const p of b.projectiles) if (seen(p, 100)) drawProjectile(ctx, p, t);
    if (!b.map) hazardArt.drawHazards(ctx, b, t, GROUND_Y, 'over');
    for (const f of fx.list) drawFx(ctx, f, t);
    ctx.restore();
    scenery.drawOverlay(ctx);
  }

  SH.art = { VIEW_W, VIEW_H, GROUND_Y, parallaxOffset, rarityColor, drawBattle, drawBackdrop, paletteOf, resetEffects };
  if (typeof module !== 'undefined') module.exports = SH.art;
})(typeof globalThis !== 'undefined' ? globalThis : this);
