'use strict';
// Deterministic side-view battle simulation. No DOM, no Math.random, no clock:
// all randomness comes from a mulberry32 state stored in the battle (b.rng).
// Coordinates: x in [0, ARENA_W] left to right; y = height above the ground (ground y = 0, up is +).
(function (root) {
  const SH = (root.SH = root.SH || {});
  const data = typeof require !== 'undefined' ? require('./data.js') : SH.data;
  const rules = typeof require !== 'undefined' ? require('./rules.js') : SH.rules;
  const bosses = typeof require !== 'undefined' ? require('./bosses.js') : SH.bosses;
  const bossMoves = typeof require !== 'undefined' ? require('./boss_moves.js') : SH.bossMoves;
  const bossList = typeof require !== 'undefined' ? require('./boss_list.js') : SH.bossList;
  const specials = typeof require !== 'undefined' ? require('./specials.js') : SH.specials;
  const platform = typeof require !== 'undefined' ? require('./platform.js') : SH.platform;
  const goals = typeof require !== 'undefined' ? require('./platform_goals.js') : SH.platformGoals;
  const enemies = typeof require !== 'undefined' ? require('./enemies.js') : SH.enemies;
  const { HEROES, WEAPONS, ENEMIES, LEVELS } = data;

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
    PROJ_RADIUS: 8,
    PROJ_Y: 40, // projectiles fly at hero.y + PROJ_Y
    PROJ_SPEED: { bow: 950, staff: 800 },
    ENEMY_BODY: {
      goblin: { hw: 22, h: 60 },
      wolf: { hw: 28, h: 45 },
      mushroom: { hw: 22, h: 55 },
      skeleton: { hw: 24, h: 66 },
      imp: { hw: 18, h: 60 },
      bat: { hw: 24, h: 78 }, // hovers (art), but its box covers the drawn bat and reaches the ground: swords hit it
    },
    ENEMY_REACH: { goblin: 70, wolf: 75, mushroom: 450, skeleton: 92, imp: 450, bat: 70 }, // centre-to-centre
    ENEMY_COOLDOWN: { goblin: 1.0, wolf: 1.0, mushroom: 2.0, skeleton: 1.3, imp: 2.4, bat: 1.0 },
    ENEMY_COOLDOWN_JITTER: 0.4,
    ENEMY_SPEED_JITTER: 0.15, // each enemy walks at speed x(1 +- jitter)
    ENEMY_RECOVER: 0.35, // 'attack' state duration after the blow
    SPAWN_DELAY: 0.6, // seconds before a fresh enemy may start its first attack
    SPAWN_MIN_GAP: 300, // enemies never spawn closer than this to the hero
    RANGED_KEEP: 240,
    RANGED_BAND: 40,
    // a ranged enemy's attack name is its projectile kind
    ENEMY_SHOT: { spore: { speed: 380, range: 650, y: 30 }, ember: { speed: 460, range: 650, y: 34 } },
    BLINK_TRIGGER: 120, // an imp this close to the hero blinks away ...
    BLINK_COOLDOWN: 10, // ... at most this often
  };
  Object.assign(TUNING, bosses.TUNING, specials.TUNING, platform.TUNING); // constants that live in their own files
  for (const d of bossList.BOSSES) {
    TUNING.ENEMY_BODY[d.id] = d.body;
    TUNING.ENEMY_REACH[d.id] = d.movement.stand || d.body.hw + 60; // a boss's own reach is in his moves
    TUNING.ENEMY_COOLDOWN[d.id] = d.cooldown;
  }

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

  // The width of the place fought in: the level's map, or the arena.
  function width(b) {
    return b.map ? b.map.width : TUNING.ARENA_W;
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
    const onMap = opts.map !== undefined; // a platform climb (platform.js) instead of the boss arena
    if (rules.worldOf(levelIndex) === null) throw new Error(`combat: unknown levelIndex ${levelIndex}`);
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
      world: (onMap && opts.world) || rules.worldOf(levelIndex),
      stage: onMap ? 1 : rules.BOSS_STAGE, // what enemies are scaled by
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
        cooldown: wdef.cooldown,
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
        slowUntil: 0, // a web or ink slows him until then
        iceUntil: 0, // a frozen floor keeps him sliding until then
      },
      enemies: [],
      projectiles: [],
      coinsEarned: 0,
      events: [],
      hazards: [], // what a boss's attacks have marked (boss_moves.js)
      arena: null, // the boss arena's platforms, when it has some
    };
    if (onMap) goals.setup(b, opts.map, opts.roster || {}, api);
    else spawnBoss(b);
    return b;
  }

  // `stage` defaults to the battle's own; summoned minions pass 1 (scaled by the world, not by the boss stage).
  // `_` is unused (a boss's id is its type).
  function spawnEnemy(b, type, x, _, stage) {
    const def = enemyDef(type);
    // fail at spawn, not mid-fight, if this enemy is missing from any per-enemy TUNING table
    for (const table of ['ENEMY_BODY', 'ENEMY_REACH', 'ENEMY_COOLDOWN']) tuned(table, type);
    const s = rules.enemyStats(def, stage === undefined ? b.stage : stage, b.world);
    const e = {
      id: b.nextId++,
      type,
      x: clamp(x, body(type).hw, width(b) - body(type).hw),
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
      bosses.init(e);
      e.bossId = type;
      e.hp = e.maxHp = s.hp * bossList.byId(type).hp;
    }
    b.enemies.push(e);
    return e;
  }

  // The arena fight: the level's boss comes in at the far end from the hero, who starts near the left.
  function spawnBoss(b) {
    const boss = bossList.byId(LEVELS[b.levelIndex - 1].boss);
    if (boss.arena) {
      const platforms = boss.arena.map((p, i) => ({ id: i + 1, kind: 'static', x: p.x, y: p.y, w: p.w }));
      b.arena = { width: TUNING.ARENA_W, floor: 0, platforms };
    }
    const x = boss.spawnX || TUNING.ARENA_W - boss.body.hw - 40 - rand(b) * 120;
    spawnEnemy(b, boss.id, x);
  }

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
    if (e.hidden || (boss && b.time < e.roarUntil)) return; // out of sight, or roaring: takes no damage
    let dmg = b.stats.baseDamage * mult;
    if (rand(b) < b.stats.critChance) dmg *= TUNING.CRIT_MULT;
    if (boss) dmg *= TUNING.BOSS_DAMAGE_TAKEN[e.phase - 1];
    e.hp -= dmg;
    if (boss) e.hitAt = b.time; // the art flashes him
    if (!e.dummy && knock) {
      const rooted = boss && bossList.byId(e.type).movement.style === 'rooted';
      const scale = rooted ? 0 : boss ? TUNING.BOSS_KNOCKBACK_SCALE : 1;
      e.vx = dir * knock * scale;
    }
    emit(b, 'hit', e.x, (b.map ? e.y : 0) + body(e.type).h / 2);
  }

  function alive(e) {
    return e.state !== 'dead';
  }

  // Can a blow or a shot find it at all? (A burrowed or vanished boss is alive but out of sight.)
  const targetable = (e) => alive(e) && !e.hidden;

  // ---------- hero ----------

  function heroActions(b, input) {
    const h = b.hero;
    const t = b.time;
    const busy = t < h.dashUntil || t < h.chargeUntil;
    if (b.map || b.arena) {
      platform.press(h, input, t); // the jump itself, buffered, happens in platform.moveHero / moveBody
    } else if (input.jump && h.onGround && !busy) {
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
    h.attackCd = b.stats.cooldown;
    const mult = TUNING.COMBO_MULTS[h.combo];
    if (b.stats.ranged) {
      fireHeroProjectile(b, b.stats.weaponType === 'bow' ? 'arrow' : 'bolt', mult, 0, b.stats.reach);
      return;
    }
    if (b.map) goals.swing(b, b.stats.reach, TUNING);
    for (const e of b.enemies) {
      if (!targetable(e)) continue;
      const bd = body(e.type);
      const front = (e.x - h.x) * h.facing;
      // in the arena the ground is shared: only one who is up in the air has to be met at his height
      const level = b.map || e.y > 0 ? platform.overlaps(h, e, bd.h, TUNING) : h.y <= bd.h;
      if (front >= -bd.hw && front <= b.stats.reach + bd.hw && level) {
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
    b.hero.specialCd = TUNING.SPECIAL_COOLDOWN;
    specials.use(b, Object.assign({}, api, { alive: targetable }));
  }

  function moveInArena(h, dx, dt) {
    h.x += dx;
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
      const speed = b.stats.speed * (t < h.slowUntil ? TUNING.SLOW_FACTOR : 1);
      const icy = h.surface === 'ice' || (h.onGround && t < h.iceUntil); // a level's ice, or a frozen arena floor
      h.vx = icy ? platform.iceSpeed(h.vx, dir * speed, speed, dt) : dir * speed;
      if (dir) h.facing = dir;
    }
    // A charge ending mid-substep only travels for the remaining time, so it covers exactly its distance.
    const moveDt = charging ? Math.min(dt, h.chargeUntil - t) : dt;
    const dx = h.vx * moveDt + h.kbVx * dt;
    h.kbVx *= Math.exp(-TUNING.KNOCKBACK_DECAY * dt);
    if (b.map) platform.moveHero(b, dx, dt, TUNING);
    else if (b.arena) platform.moveBody(h, b.arena, dx, dt, t, TUNING);
    else moveInArena(h, dx, dt);

    const moved = h.x;
    for (const e of b.enemies) {
      if (!targetable(e)) continue;
      const bd = body(e.type);
      const reach = TUNING.HERO_HALF_W + bd.hw;
      const level = b.map || e.y > 0 ? platform.overlaps(h, e, bd.h, TUNING) : h.y < bd.h;
      if (b.map && !level) continue; // another floor
      if (charging) {
        if (Math.abs(h.x - e.x) <= reach && !h.chargeHits.includes(e.id)) {
          h.chargeHits.push(e.id);
          hitEnemy(b, e, TUNING.SHIELD_CHARGE_MULT, TUNING.SHIELD_CHARGE_KNOCKBACK, h.facing);
        }
        continue; // the charge goes through bodies
      }
      if (e.phase !== undefined || e.decoy) continue; // you can run past a boss: his body never traps you in a corner
      // Bodies block: the hero may never move deeper into a grounded enemy (no passing through).
      if (!level) continue;
      const before = Math.abs(prevX - e.x);
      const after = Math.abs(h.x - e.x);
      if (after < reach && after < before) {
        if (before >= reach) h.x = e.x + (prevX < e.x ? -reach : reach);
        else h.x = prevX;
      }
    }
    if (b.map && platform.blocked(b.map, h.x, h.y, TUNING)) h.x = moved; // never back into a wall or a ledge
  }

  // ---------- projectiles ----------

  function explode(b, p) {
    for (const e of b.enemies) {
      if (targetable(e) && Math.abs(e.x - p.x) <= p.radius && atHeight(b, e, p.y, p.radius)) {
        hitEnemy(b, e, p.mult, TUNING.KNOCKBACK, e.x >= p.x ? 1 : -1);
      }
    }
  }

  // Is height y within `slack` of the enemy's box? The arena's shots and grounded enemies share the ground, so always
  // there.
  function atHeight(b, e, y, slack) {
    return (!b.map && e.y <= 0) || (y >= e.y - slack && y <= e.y + body(e.type).h + slack);
  }

  function moveProjectiles(b, dt) {
    const keep = [];
    const h = b.hero;
    for (const p of b.projectiles) {
      const step = p.vx * dt;
      p.x += step;
      p.traveled += Math.abs(step);
      const wall = !!b.map && platform.solidAt(b.map, p.x, p.y);
      let done = wall || p.traveled >= p.range || p.x < 0 || p.x > width(b);
      if (p.owner === 'hero') {
        const reaches = (e) => Math.abs(p.x - e.x) <= body(e.type).hw + TUNING.PROJ_RADIUS && atHeight(b, e, p.y, TUNING.PROJ_RADIUS);
        const target = wall ? undefined : b.enemies.find((e) => targetable(e) && reaches(e));
        if (b.map && !wall && goals.shot(b, p, TUNING.PROJ_RADIUS)) done = true;
        if (target) {
          if (p.radius > 0) explode(b, p);
          else hitEnemy(b, target, p.mult, TUNING.KNOCKBACK, Math.sign(p.vx));
          done = true;
        } else if (done && p.radius > 0) {
          explode(b, p);
        }
      } else if (
        !wall &&
        Math.abs(p.x - h.x) <= TUNING.HERO_HALF_W + TUNING.PROJ_RADIUS &&
        h.y <= p.y + TUNING.PROJ_RADIUS &&
        (!b.map || h.y + TUNING.HERO_H >= p.y - TUNING.PROJ_RADIUS) &&
        h.hp > 0
      ) {
        hurtHero(b, p.damage, p.x - p.vx);
        done = true; // a dodged (invulnerable) hit still consumes the spore
      }
      if (!done) keep.push(p);
    }
    b.projectiles = keep;
  }

  // What the boss, special and enemy modules may use of combat (they never require this file).
  const api = { TUNING, rand, emit, hurtHero, spawnEnemy, alive, body, clamp, hitEnemy, fireHeroProjectile, tuned, enemyDef, width, platform };
  const ai = enemies.create(api);
  Object.assign(api, { startAttack: ai.startAttack, pushEnemyProjectile: ai.pushEnemyProjectile, blink: ai.blink });

  // Makes boss `e` start its move `id` now (tests; in a fight he chooses himself).
  const startMove = (b, e, id) => bosses.startMove(b, e, id, api);

  function checkEnd(b) {
    if (b.map) return goals.tick(b, TUNING); // a level: objects, hazards, the door; never won or lost
    const h = b.hero;
    if (h.hp <= 0) {
      b.status = 'lost'; // takes precedence over a win in the same step
      emit(b, 'lose', h.x, h.y);
      return;
    }
    if (b.enemies.some(alive)) return;
    b.status = 'won';
    b.coinsEarned = rules.worldReward(b.world);
    emit(b, 'win', h.x, h.y);
  }

  function substep(b, input, dt, first) {
    const h = b.hero;
    h.attackCd = Math.max(0, h.attackCd - dt);
    h.dashCd = Math.max(0, h.dashCd - dt);
    h.specialCd = Math.max(0, h.specialCd - dt);
    if (first) heroActions(b, input);
    moveHero(b, input, dt);
    moveProjectiles(b, dt);
    for (const e of b.enemies) if (alive(e) && !e.dummy) ai.update(b, e, dt);
    ai.finalize(b);
    if (!b.map) bossMoves.tick(b, dt, api);
    b.time += dt;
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

  SH.combat = { TUNING, mulberry32, mulberryNext, createBattle, stepBattle, spawnEnemy, startMove };
  if (typeof module !== 'undefined') module.exports = SH.combat;
})(typeof globalThis !== 'undefined' ? globalThis : this);
