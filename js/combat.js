'use strict';
// Deterministic side-view battle simulation. No DOM, no Math.random, no clock:
// all randomness comes from a mulberry32 state stored in the battle (b.rng).
// Coordinates: x in [0, ARENA_W] left to right; y = height above the ground (ground y = 0, up is +).
(function (root) {
  const SH = (root.SH = root.SH || {});
  const data = typeof require !== 'undefined' ? require('./data.js') : SH.data;
  const rules = typeof require !== 'undefined' ? require('./rules.js') : SH.rules;
  const bosses = typeof require !== 'undefined' ? require('./bosses.js') : SH.bosses;
  const { HEROES, WEAPONS, ENEMIES, BOSSES, LEVELS } = data;

  // Feel/physics constants (hp/damage/speeds/windups live in data.js).
  const TUNING = {
    ARENA_W: 1600,
    MAX_DT: 1 / 30, // a frame longer than this is clamped
    SUBSTEP: 1 / 120, // fixed internal step: max ~11 px of movement per substep, far below any body width
    HERO_START_X: 300,
    HERO_HALF_W: 18,
    HERO_H: 70,
    GRAVITY: 2400,
    JUMP_VELOCITY: 860, // peak ~154 px, ~0.72 s airtime
    ATTACK_COOLDOWN: 0.28,
    COMBO_MULTS: [1, 1, 1.5],
    COMBO_WINDOW: 0.6,
    OWN_WEAPON_MULT: 1.15,
    CRIT_MULT: 2,
    DASH_SPEED: 1000,
    DASH_TIME: 0.18, // 180 px
    DASH_INVULN: 0.25,
    DASH_COOLDOWN: 0.8,
    HURT_INVULN: 0.4, // mercy frames after being hit
    HURT_KNOCKBACK: 240,
    KNOCKBACK: 160,
    KNOCKBACK_DECAY: 8, // per second, exponential
    SPECIAL_COOLDOWN: 8,
    ARROW_RAIN_OFFSET: 300,
    ARROW_RAIN_RADIUS: 160,
    ARROW_RAIN_MULT: 1.54,
    FIREBALL_RADIUS: 120,
    FIREBALL_MULT: 2,
    FIREBALL_SPEED: 700,
    FIREBALL_RANGE: 700,
    SHIELD_CHARGE_DIST: 260,
    SHIELD_CHARGE_TIME: 0.3,
    SHIELD_CHARGE_MULT: 2.59,
    SHIELD_CHARGE_KNOCKBACK: 520,
    PROJ_RADIUS: 8,
    PROJ_Y: 40, // projectiles fly at hero.y + PROJ_Y
    PROJ_SPEED: { bow: 950, staff: 800 },
    ENEMY_BODY: {
      goblin: { hw: 22, h: 60 },
      wolf: { hw: 28, h: 45 },
      mushroom: { hw: 22, h: 55 },
      troll: { hw: 55, h: 140 },
      golem: { hw: 62, h: 150 },
      skeleton: { hw: 24, h: 66 },
      imp: { hw: 18, h: 60 },
      sorcerer: { hw: 34, h: 150 },
      beast: { hw: 50, h: 95 },
      bat: { hw: 24, h: 78 }, // hovers (art), but its box covers the drawn bat and reaches the ground: swords hit it
    },
    ENEMY_REACH: { goblin: 70, wolf: 75, mushroom: 450, troll: 160, golem: 170, skeleton: 92, imp: 450, bat: 70, sorcerer: 520, beast: 120 }, // centre-to-centre; the sorcerer's: how far it shoots
    ENEMY_COOLDOWN: { goblin: 1.0, wolf: 1.0, mushroom: 2.0, troll: 0.8, golem: 1.0, skeleton: 1.3, imp: 2.0, bat: 1.0, sorcerer: 1.0, beast: 1.0 },
    ENEMY_COOLDOWN_JITTER: 0.4,
    ENEMY_SPEED_JITTER: 0.15, // each enemy walks at speed x(1 +- jitter)
    ENEMY_RECOVER: 0.35, // 'attack' state duration after the blow
    SPAWN_DELAY: 0.6, // seconds before a fresh enemy may start its first attack
    SPAWN_MIN_GAP: 300, // enemies never spawn closer than this to the hero
    WAVE_DELAY: 1.0,
    RANGED_KEEP: 350,
    RANGED_BAND: 40,
    // a ranged enemy's attack name is its projectile kind
    ENEMY_SHOT: { spore: { speed: 380, range: 650, y: 30 }, ember: { speed: 460, range: 650, y: 34 } },
    BLINK_TRIGGER: 160, // an imp this close to the hero blinks away ...
    BLINK_COOLDOWN: 3, // ... at most this often
  };
  Object.assign(TUNING, bosses.TUNING); // boss constants live in bosses.js, readable here as before

  // One mulberry32 step: takes the 32-bit state, returns the value in [0, 1) and the next state.
  function mulberryNext(state) {
    const next = (state + 0x6d2b79f5) >>> 0;
    let t = next;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: next };
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      const r = mulberryNext(a);
      a = r.state;
      return r.value;
    };
  }

  // The battle's generator keeps its state as a plain number (b.rng) so the battle stays cloneable
  // and two battles can be compared with deepEqual.
  function rand(b) {
    const r = mulberryNext(b.rng);
    b.rng = r.state;
    return r.value;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function emit(b, type, x, y) {
    b.events.push({ type, x, y });
  }

  // Per-enemy TUNING entry; an enemy id missing from a table is a data error, never a silent goblin.
  function tuned(table, type) {
    const v = TUNING[table][type];
    if (v === undefined) throw new Error(`combat: no TUNING.${table} entry for enemy '${type}'`);
    return v;
  }

  function body(type) {
    return tuned('ENEMY_BODY', type);
  }

  function enemyDef(type) {
    const def = ENEMIES.find((e) => e.id === type);
    if (!def) throw new Error(`combat: unknown enemy '${type}'`);
    return def;
  }

  function levelWaves(levelIndex) {
    const level = LEVELS.find((l) => l.index === levelIndex);
    if (!level) throw new Error(`combat: unknown levelIndex ${levelIndex}`);
    const boss = BOSSES.find((x) => x.id === level.boss);
    return boss ? [[{ enemy: boss.archetype, count: 1, bossId: boss.id }]] : level.waves;
  }

  function createBattle(opts) {
    const hero = HEROES.find((h) => h.id === opts.heroId);
    if (!hero) throw new Error(`combat: unknown heroId '${opts.heroId}'`);
    const w = opts.weapon || { type: hero.ownWeapon, rarity: 0, level: 0, stones: [] };
    const wdef = WEAPONS.find((x) => x.type === w.type);
    if (!wdef) throw new Error(`combat: unknown weapon type '${w.type}'`);
    const stones = w.stones || [];
    const heroLevel = opts.heroLevel || 0;
    const levelMult = rules.heroLevelMult(heroLevel);
    const levelIndex = opts.levelIndex === undefined ? 1 : opts.levelIndex;
    levelWaves(levelIndex); // throws for an unknown level before anything is built
    const deaths = opts.deaths || 0;
    const maxHp = hero.hp * levelMult * (1 + rules.stoneBonus(stones, 'health'));
    const baseDamage =
      rules.attackDamage(wdef.baseDamage, w.rarity || 0, w.level || 0, rules.stoneBonus(stones, 'damage')) *
      levelMult *
      (hero.ownWeapon === wdef.type ? TUNING.OWN_WEAPON_MULT : 1);
    const b = {
      status: 'running',
      time: 0,
      heroId: hero.id,
      levelIndex,
      world: rules.worldOf(levelIndex),
      stage: rules.stageOf(levelIndex),
      deaths,
      skinRarity: opts.skinRarity === undefined ? null : opts.skinRarity,
      rng: (opts.seed || 0) >>> 0,
      nextId: 1,
      stats: {
        speed: hero.speed * (1 + rules.stoneBonus(stones, 'speed')),
        armor: hero.armor || 0,
        baseDamage,
        critChance: rules.stoneBonus(stones, 'crit'),
        weaponType: wdef.type,
        ranged: !!wdef.ranged,
        reach: wdef.reach,
        special: hero.special,
        enemyDamageMult: rules.mercyMultiplier(deaths),
      },
      hero: {
        x: TUNING.HERO_START_X,
        y: 0,
        vx: 0,
        vy: 0,
        hp: maxHp,
        maxHp,
        facing: 1,
        onGround: true,
        invulnUntil: 0,
        dashCd: 0,
        specialCd: 0,
        attackCd: 0,
        combo: 0,
        comboUntil: -1,
        dashUntil: -1,
        dashDir: 1,
        chargeUntil: -1,
        chargeHits: [],
        kbVx: 0,
      },
      enemies: [],
      projectiles: [],
      wave: 1,
      waveCount: 0,
      waveTimer: -1,
      coinsEarned: 0,
      events: [],
    };
    b.waveCount = levelWaves(levelIndex).length;
    spawnWave(b);
    return b;
  }

  const NO_TWIST = { speedMult: 1, cooldownMult: 1, hpMult: 1, summon: null }; // a boss without a BOSSES row

  // `stage` defaults to the battle's own; summoned minions pass 1 (scaled by the world, not by the boss stage).
  function spawnEnemy(b, type, x, bossId, stage) {
    const def = enemyDef(type);
    // fail at spawn, not mid-fight, if this enemy is missing from any per-enemy TUNING table
    for (const table of ['ENEMY_BODY', 'ENEMY_REACH', 'ENEMY_COOLDOWN']) tuned(table, type);
    const s = rules.enemyStats(def, stage === undefined ? b.stage : stage, b.world);
    const e = {
      id: b.nextId++,
      type,
      x: clamp(x, body(type).hw, TUNING.ARENA_W - body(type).hw),
      y: 0,
      vx: 0,
      hp: s.hp,
      maxHp: s.hp,
      damage: s.damage,
      state: 'idle',
      timer: 0,
      cd: TUNING.SPAWN_DELAY,
      facing: x > b.hero.x ? -1 : 1,
      attack: null,
      hitDone: false,
      speedMul: 1 + (rand(b) * 2 - 1) * TUNING.ENEMY_SPEED_JITTER,
      blinkUntil: 0,
      dummy: false,
    };
    if (def.role === 'boss') {
      e.phase = 1;
      e.roarUntil = -1;
      e.bossId = bossId || type;
      const row = BOSSES.find((r) => r.id === e.bossId) || NO_TWIST; // its row's twists
      Object.assign(e, { speedMult: row.speedMult, cooldownMult: row.cooldownMult, summon: row.summon });
      e.hp = e.maxHp = s.hp * row.hpMult;
    }
    b.enemies.push(e);
    return e;
  }

  function spawnWave(b) {
    b.enemies = b.enemies.filter((e) => e.state !== 'dead');
    const groups = levelWaves(b.levelIndex)[b.wave - 1] || [];
    const W = TUNING.ARENA_W;
    let i = 0;
    for (const g of groups) {
      for (let k = 0; k < g.count; k++, i++) {
        const hw = body(g.enemy).hw;
        const offset = hw + 40 + rand(b) * 120 + Math.floor(i / 2) * 60;
        let x = i % 2 === 0 ? W - offset : offset;
        if (Math.abs(x - b.hero.x) < TUNING.SPAWN_MIN_GAP) x = W - x; // mirror to the far edge
        if (Math.abs(x - b.hero.x) < TUNING.SPAWN_MIN_GAP) x = b.hero.x < W / 2 ? W - hw : hw;
        spawnEnemy(b, g.enemy, x, g.bossId);
      }
    }
  }

  // ---------- damage ----------

  function hurtHero(b, amount, srcX) {
    const h = b.hero;
    if (b.time < h.invulnUntil || h.hp <= 0) return false;
    h.hp -= amount * b.stats.enemyDamageMult * (1 - b.stats.armor);
    h.invulnUntil = b.time + TUNING.HURT_INVULN;
    h.kbVx = (h.x >= srcX ? 1 : -1) * TUNING.HURT_KNOCKBACK;
    emit(b, 'hurt', h.x, h.y + TUNING.HERO_H / 2);
    return true;
  }

  // Hero damage is applied to hp now; the 'dead' transition happens at the end of the substep,
  // so an enemy struck down in the same substep its blow lands still lands it (simultaneous deaths).
  function hitEnemy(b, e, mult, knock, dir) {
    const boss = e.phase !== undefined;
    if (boss && b.time < e.roarUntil) return; // roaring: takes no damage
    let dmg = b.stats.baseDamage * mult;
    if (rand(b) < b.stats.critChance) dmg *= TUNING.CRIT_MULT;
    if (boss) dmg *= TUNING.BOSS_DAMAGE_TAKEN[e.phase - 1];
    e.hp -= dmg;
    if (!e.dummy && knock) {
      const scale = boss ? TUNING.BOSS_KNOCKBACK_SCALE : 1;
      e.vx = dir * knock * scale;
    }
    emit(b, 'hit', e.x, body(e.type).h / 2);
  }

  function alive(e) {
    return e.state !== 'dead';
  }

  // ---------- hero ----------

  function heroActions(b, input) {
    const h = b.hero;
    const t = b.time;
    const busy = t < h.dashUntil || t < h.chargeUntil;
    if (input.jump && h.onGround && !busy) {
      h.vy = TUNING.JUMP_VELOCITY;
      h.onGround = false;
    }
    if (input.dash && h.dashCd <= 0 && !busy) {
      h.dashDir = input.left && !input.right ? -1 : input.right && !input.left ? 1 : h.facing;
      h.facing = h.dashDir;
      h.dashUntil = t + TUNING.DASH_TIME;
      h.invulnUntil = Math.max(h.invulnUntil, t + TUNING.DASH_INVULN);
      h.dashCd = TUNING.DASH_COOLDOWN;
      emit(b, 'dash', h.x, h.y);
    }
    if (input.attack && h.attackCd <= 0 && !busy) heroAttack(b);
    if (input.special && h.specialCd <= 0 && !busy) heroSpecial(b);
  }

  function heroAttack(b) {
    const h = b.hero;
    h.combo = b.time <= h.comboUntil ? (h.combo + 1) % 3 : 0;
    h.comboUntil = b.time + TUNING.COMBO_WINDOW;
    h.attackCd = TUNING.ATTACK_COOLDOWN;
    const mult = TUNING.COMBO_MULTS[h.combo];
    if (b.stats.ranged) {
      fireHeroProjectile(b, b.stats.weaponType === 'bow' ? 'arrow' : 'bolt', mult, 0, b.stats.reach);
      return;
    }
    for (const e of b.enemies) {
      if (!alive(e)) continue;
      const bd = body(e.type);
      const front = (e.x - h.x) * h.facing;
      if (front >= -bd.hw && front <= b.stats.reach + bd.hw && h.y <= bd.h) {
        hitEnemy(b, e, mult, TUNING.KNOCKBACK, h.facing);
      }
    }
  }

  function fireHeroProjectile(b, kind, mult, radius, range) {
    const h = b.hero;
    const speed = kind === 'fireball' ? TUNING.FIREBALL_SPEED : TUNING.PROJ_SPEED[b.stats.weaponType] || 900;
    b.projectiles.push({
      id: b.nextId++,
      owner: 'hero',
      kind,
      x: h.x + h.facing * TUNING.HERO_HALF_W,
      y: h.y + TUNING.PROJ_Y,
      vx: h.facing * speed,
      mult,
      radius,
      range,
      traveled: 0,
      damage: 0,
    });
  }

  function heroSpecial(b) {
    const h = b.hero;
    h.specialCd = TUNING.SPECIAL_COOLDOWN;
    const kind = b.stats.special;
    if (kind === 'arrowRain') {
      const cx = clamp(h.x + h.facing * TUNING.ARROW_RAIN_OFFSET, 0, TUNING.ARENA_W);
      for (const e of b.enemies) {
        if (alive(e) && Math.abs(e.x - cx) <= TUNING.ARROW_RAIN_RADIUS) {
          hitEnemy(b, e, TUNING.ARROW_RAIN_MULT, TUNING.KNOCKBACK, e.x >= cx ? 1 : -1);
        }
      }
      emit(b, 'special', cx, 0);
    } else if (kind === 'fireball') {
      fireHeroProjectile(b, 'fireball', TUNING.FIREBALL_MULT, TUNING.FIREBALL_RADIUS, TUNING.FIREBALL_RANGE);
      emit(b, 'special', h.x, h.y + TUNING.PROJ_Y);
    } else {
      // shieldCharge
      h.chargeUntil = b.time + TUNING.SHIELD_CHARGE_TIME;
      h.chargeHits = [];
      h.invulnUntil = Math.max(h.invulnUntil, h.chargeUntil);
      emit(b, 'special', h.x, h.y);
    }
  }

  function moveHero(b, input, dt) {
    const h = b.hero;
    const t = b.time;
    const prevX = h.x;
    const charging = t < h.chargeUntil;
    if (charging) {
      h.vx = (h.facing * TUNING.SHIELD_CHARGE_DIST) / TUNING.SHIELD_CHARGE_TIME;
    } else if (t < h.dashUntil) {
      h.vx = h.dashDir * TUNING.DASH_SPEED;
    } else {
      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      h.vx = dir * b.stats.speed;
      if (dir) h.facing = dir;
    }
    // A charge ending mid-substep only travels for the remaining time, so it covers exactly its distance.
    const moveDt = charging ? Math.min(dt, h.chargeUntil - t) : dt;
    h.x += h.vx * moveDt + h.kbVx * dt;
    h.kbVx *= Math.exp(-TUNING.KNOCKBACK_DECAY * dt);
    if (!h.onGround) {
      h.vy -= TUNING.GRAVITY * dt;
      h.y += h.vy * dt;
      if (h.y <= 0) {
        h.y = 0;
        h.vy = 0;
        h.onGround = true;
      }
    }
    h.x = clamp(h.x, TUNING.HERO_HALF_W, TUNING.ARENA_W - TUNING.HERO_HALF_W);

    for (const e of b.enemies) {
      if (!alive(e)) continue;
      const bd = body(e.type);
      const reach = TUNING.HERO_HALF_W + bd.hw;
      if (charging) {
        if (Math.abs(h.x - e.x) <= reach && !h.chargeHits.includes(e.id)) {
          h.chargeHits.push(e.id);
          hitEnemy(b, e, TUNING.SHIELD_CHARGE_MULT, TUNING.SHIELD_CHARGE_KNOCKBACK, h.facing);
        }
        continue; // the charge goes through bodies
      }
      // Bodies block: the hero may never move deeper into a grounded enemy (no passing through).
      if (h.y >= bd.h) continue;
      const before = Math.abs(prevX - e.x);
      const after = Math.abs(h.x - e.x);
      if (after < reach && after < before) {
        if (before >= reach) h.x = e.x + (prevX < e.x ? -reach : reach);
        else h.x = prevX;
      }
    }
  }

  // ---------- projectiles ----------

  function explode(b, p) {
    for (const e of b.enemies) {
      if (alive(e) && Math.abs(e.x - p.x) <= p.radius) hitEnemy(b, e, p.mult, TUNING.KNOCKBACK, e.x >= p.x ? 1 : -1);
    }
  }

  function moveProjectiles(b, dt) {
    const keep = [];
    const h = b.hero;
    for (const p of b.projectiles) {
      const step = p.vx * dt;
      p.x += step;
      p.traveled += Math.abs(step);
      let done = p.traveled >= p.range || p.x < 0 || p.x > TUNING.ARENA_W;
      if (p.owner === 'hero') {
        const target = b.enemies.find(
          (e) => alive(e) && Math.abs(p.x - e.x) <= body(e.type).hw + TUNING.PROJ_RADIUS
        );
        if (target) {
          if (p.radius > 0) explode(b, p);
          else hitEnemy(b, target, p.mult, TUNING.KNOCKBACK, Math.sign(p.vx));
          done = true;
        } else if (done && p.radius > 0) {
          explode(b, p);
        }
      } else if (
        Math.abs(p.x - h.x) <= TUNING.HERO_HALF_W + TUNING.PROJ_RADIUS &&
        h.y <= p.y + TUNING.PROJ_RADIUS &&
        h.hp > 0
      ) {
        hurtHero(b, p.damage, p.x - p.vx);
        done = true; // a dodged (invulnerable) hit still consumes the spore
      }
      if (!done) keep.push(p);
    }
    b.projectiles = keep;
  }

  // ---------- enemies ----------

  function startAttack(b, e, attack, windup) {
    e.state = 'windup';
    e.attack = attack;
    e.timer = windup;
    e.windupTotal = windup; // how long this telegraph lasts in all (art draws its progress from it)
    e.hitDone = false;
    e.facing = b.hero.x >= e.x ? 1 : -1;
    emit(b, 'telegraph', e.x, body(e.type).h);
  }

  function chooseAttack(b, e, def, dist) {
    const reach = tuned('ENEMY_REACH', e.type);
    if (e.phase) bosses.choose(b, e, def, dist, bossApi);
    else if (def.ranged) {
      if (dist <= reach) startAttack(b, e, def.attacks[0], def.windup);
    } else if (dist <= reach * 0.9) startAttack(b, e, 'melee', def.windup);
  }

  function resolveAttack(b, e) {
    const h = b.hero;
    if (e.phase !== undefined) {
      bosses.resolve(b, e, bossApi);
    } else if (e.attack === 'melee') {
      const reach = tuned('ENEMY_REACH', e.type);
      const front = (h.x - e.x) * e.facing;
      if (front >= -TUNING.HERO_HALF_W && front <= reach && h.y < body(e.type).h) hurtHero(b, e.damage, e.x);
    } else if (TUNING.ENEMY_SHOT[e.attack]) {
      pushEnemyProjectile(b, e, e.attack, Object.assign({ damage: e.damage, dir: e.facing }, TUNING.ENEMY_SHOT[e.attack]));
    }
  }

  // An enemy's projectile leaves its front (dir = the way it flies); `o` = {y, speed, range, damage, dir}.
  function pushEnemyProjectile(b, e, kind, o) {
    const p = { id: b.nextId++, owner: 'enemy', kind, x: e.x + o.dir * body(e.type).hw, y: o.y, vx: o.dir * o.speed };
    b.projectiles.push(Object.assign(p, { mult: 1, radius: 0, range: o.range, traveled: 0, damage: o.damage }));
  }

  // What the boss module may use of combat (it never requires this file).
  const bossApi = { TUNING, rand, emit, hurtHero, startAttack, spawnEnemy, pushEnemyProjectile, blink, alive, body, clamp };

  // An imp whose hero came too close teleports RANGED_KEEP away from him, on the side with more room.
  function blink(b, e) {
    const hw = body(e.type).hw;
    const h = b.hero;
    const side = TUNING.ARENA_W - h.x >= h.x ? 1 : -1;
    const toX = clamp(h.x + side * TUNING.RANGED_KEEP, hw, TUNING.ARENA_W - hw);
    b.events.push({ type: 'blink', x: toX, y: 0, fromX: e.x });
    e.x = toX;
    e.vx = 0;
    e.blinkUntil = b.time + TUNING.BLINK_COOLDOWN;
  }

  function updateEnemy(b, e, dt) {
    const def = enemyDef(e.type);
    const h = b.hero;
    const bd = body(e.type);
    e.x += e.vx * dt;
    e.vx *= Math.exp(-TUNING.KNOCKBACK_DECAY * dt);
    if (e.cd > 0) e.cd = Math.max(0, e.cd - dt);
    const dx = h.x - e.x;
    const dist = Math.abs(dx);

    if (e.phase !== undefined && (b.time < e.roarUntil || bosses.update(b, e, dt, bossApi))) {
      // roaring (stands still, never attacks), or the boss archetype took over this tick
    } else if (e.state === 'windup') {
      e.timer -= dt; // no damage while winding up
      if (e.timer <= 0) {
        e.state = 'attack';
        e.timer = TUNING.ENEMY_RECOVER; // a boss attack may set its own while it resolves
        resolveAttack(b, e);
      }
    } else if (e.state === 'attack') {
      e.timer -= dt;
      if (e.timer <= 0) {
        e.state = 'idle';
        e.attack = null;
        const base = tuned('ENEMY_COOLDOWN', e.type);
        e.cd = (base + rand(b) * TUNING.ENEMY_COOLDOWN_JITTER) * (e.cooldownMult || 1);
      }
    } else {
      if (def.blink && dist < TUNING.BLINK_TRIGGER && b.time >= e.blinkUntil) return blink(b, e);
      e.facing = dx >= 0 ? 1 : -1;
      const speed = def.speed * e.speedMul * (1 + TUNING.BOSS_SPEED_PER_PHASE * ((e.phase || 1) - 1)) * (e.speedMult || 1);
      let move = 0;
      if (def.ranged) {
        if (dist > TUNING.RANGED_KEEP + TUNING.RANGED_BAND) move = e.facing;
        else if (dist < TUNING.RANGED_KEEP - TUNING.RANGED_BAND) move = -e.facing;
      } else {
        const reach = tuned('ENEMY_REACH', e.type);
        if (dist > Math.max(reach * 0.75, bd.hw + TUNING.HERO_HALF_W)) move = e.facing;
      }
      e.x += move * speed * dt;
      if (e.cd <= 0 && h.hp > 0) chooseAttack(b, e, def, dist);
    }
    e.x = clamp(e.x, bd.hw, TUNING.ARENA_W - bd.hw);
  }

  // Marks killed enemies dead (a dead boss takes its minions with it) and advances boss phases: 'phase' is emitted
  // once per threshold and the boss module brings in that phase's summons.
  function finalizeEnemies(b) {
    for (const e of b.enemies.slice()) {
      if (!alive(e)) continue;
      if (e.hp <= 0) {
        kill(b, e);
        if (e.phase !== undefined) for (const m of b.enemies) if (m.minion && alive(m)) kill(b, m);
        continue;
      }
      while (e.phase && e.phase <= TUNING.BOSS_PHASES.length && e.hp <= e.maxHp * TUNING.BOSS_PHASES[e.phase - 1]) {
        e.phase += 1;
        // the roar cancels any attack in progress
        e.roarUntil = b.time + TUNING.BOSS_ROAR_TIME;
        e.state = 'idle';
        e.attack = null;
        e.y = 0; // a beast roaring mid-pounce comes down
        emit(b, 'phase', e.x, body(e.type).h);
        bosses.onPhase(b, e, bossApi);
      }
    }
  }

  function kill(b, e) {
    e.hp = 0;
    e.state = 'dead';
    e.vx = 0;
    emit(b, 'enemyDead', e.x, body(e.type).h / 2);
  }

  function checkEnd(b) {
    const h = b.hero;
    if (h.hp <= 0) {
      b.status = 'lost'; // takes precedence over a win in the same step
      emit(b, 'lose', h.x, h.y);
      return;
    }
    if (b.enemies.some(alive)) return;
    if (b.wave >= b.waveCount) {
      b.status = 'won';
      b.coinsEarned = rules.levelCoins(b.stage, b.world);
      emit(b, 'win', h.x, h.y);
    } else if (b.waveTimer < 0) {
      b.waveTimer = TUNING.WAVE_DELAY;
    }
  }

  function substep(b, input, dt, first) {
    const h = b.hero;
    h.attackCd = Math.max(0, h.attackCd - dt);
    h.dashCd = Math.max(0, h.dashCd - dt);
    h.specialCd = Math.max(0, h.specialCd - dt);
    if (first) heroActions(b, input);
    moveHero(b, input, dt);
    moveProjectiles(b, dt);
    for (const e of b.enemies) if (alive(e) && !e.dummy) updateEnemy(b, e, dt);
    finalizeEnemies(b);
    b.time += dt;
    if (b.waveTimer >= 0) {
      b.waveTimer -= dt;
      if (b.waveTimer < 0) {
        b.wave += 1;
        spawnWave(b);
      }
    }
    checkEnd(b);
  }

  function stepBattle(b, input, dt) {
    b.events = [];
    if (b.status !== 'running') return;
    if (!(dt > 0)) return; // NaN, 0 and negative frames do nothing
    dt = Math.min(dt, TUNING.MAX_DT);
    const n = Math.max(1, Math.ceil(dt / TUNING.SUBSTEP - 1e-9));
    const h = dt / n;
    const inp = input || {};
    for (let i = 0; i < n && b.status === 'running'; i++) substep(b, inp, h, i === 0);
  }

  SH.combat = { TUNING, mulberry32, mulberryNext, createBattle, stepBattle, spawnEnemy };
  if (typeof module !== 'undefined') module.exports = SH.combat;
})(typeof globalThis !== 'undefined' ? globalThis : this);
