'use strict';
// Pure game-flow helpers shared by main.js and the screens: save repair, safe battle options,
// item names, level unlocking. No DOM, no clock, no Math.random: loadable in Node and unit-tested.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const data = typeof require !== 'undefined' ? require('./data.js') : SH.data;
  const rules = typeof require !== 'undefined' ? require('./rules.js') : SH.rules;
  const economy = typeof require !== 'undefined' ? require('./economy.js') : SH.economy;
  const { RARITIES, HEROES, WEAPONS, STONE_STATS, WORLDS, BOSSES, LEVELS } = data;

  const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const clampInt = (v, lo, hi, fallback) =>
    Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : fallback;
  const validRarity = (r) => isInt(r, 0, RARITIES.length - 1);
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  function heroDef(id) {
    return HEROES.find((h) => h.id === id);
  }

  function weaponDef(type) {
    return WEAPONS.find((w) => w.type === type);
  }

  // ---------- save repair ----------

  // save.js already replaces whole top-level fields of the wrong kind; this drops the junk INSIDE
  // them (a null weapon, a stone with an unknown stat, ...) so no screen has to defend against it.
  // Mutates and returns the save; `repaired` says whether anything had to change.
  function repairSave(save) {
    const before = JSON.stringify(save);
    const goodWeapon = (w) =>
      isObj(w) && typeof w.uid === 'string' && weaponDef(w.type) && validRarity(w.rarity);
    const goodStone = (s) =>
      isObj(s) && typeof s.uid === 'string' && STONE_STATS.some((x) => x.stat === s.stat) && validRarity(s.rarity);
    const goodSkin = (k) => isObj(k) && typeof k.uid === 'string' && validRarity(k.rarity);

    save.weapons = save.weapons.filter(goodWeapon);
    save.stones = save.stones.filter(goodStone);
    save.skins = save.skins.filter(goodSkin);
    for (const w of save.weapons) {
      w.level = clampInt(w.level, 0, rules.MAX_LEVEL, 0);
      w.stones = Array.isArray(w.stones)
        ? w.stones.filter((uid) => save.stones.some((s) => s.uid === uid)).slice(0, rules.socketCount(w.rarity))
        : [];
    }
    save.coins = Math.max(0, Math.floor(save.coins));
    // Every hero is unlocked from the start (v2); a v1 save only knew the first three.
    save.unlocked = save.unlocked.filter((id) => heroDef(id));
    for (const h of HEROES) if (!save.unlocked.includes(h.id)) save.unlocked.push(h.id);
    for (const h of HEROES) {
      const entry = save.heroes[h.id];
      save.heroes[h.id] = { level: clampInt(isObj(entry) ? entry.level : 0, 0, rules.MAX_LEVEL, 0) };
    }
    // At least one weapon of every type, so a hero is never without his own (and a v1 save gains the new types).
    for (const w of WEAPONS) {
      if (!save.weapons.some((x) => x.type === w.type)) {
        save.weapons.push({ uid: economy.freshUid(save, 'w'), type: w.type, rarity: 0, level: 0, stones: [] });
      }
    }
    if (!save.unlocked.includes(save.selectedHero)) save.selectedHero = save.unlocked[0];
    if (!save.weapons.some((w) => w.uid === save.equippedWeapon)) {
      const own = heroDef(save.selectedHero).ownWeapon;
      const pick = save.weapons.find((w) => w.type === own) || save.weapons[0];
      save.equippedWeapon = pick ? pick.uid : null;
    }
    if (save.equippedSkin !== null && !save.skins.some((k) => k.uid === save.equippedSkin)) save.equippedSkin = null;
    if (!isObj(save.progress)) save.progress = { highestLevel: 1, deaths: {}, complete: false };
    save.progress.highestLevel = clampInt(save.progress.highestLevel, 1, LEVELS.length, 1);
    if (!isObj(save.progress.deaths)) save.progress.deaths = {};
    // Only real levels with whole, non-negative counts: a stray key or a "x" / -50 would turn into NaN or a damage bonus.
    for (const [key, count] of Object.entries(save.progress.deaths)) {
      const index = Number(key);
      if (!(Number.isInteger(index) && index >= 1 && index <= LEVELS.length && String(index) === key && Number.isInteger(count) && count >= 0)) {
        delete save.progress.deaths[key];
      }
    }
    save.progress.complete = save.progress.complete === true;
    return { save, repaired: JSON.stringify(save) !== before };
  }

  // The title-screen notice for a save that was just upgraded from v1. A v1 save at level 5 sits right at the World 1
  // boss, so World 2 stays locked until the Ancient Troll falls (the migration keeps progress as it was): say so.
  function migrationNotice(save) {
    const text = 'Your saved game was updated for the 15 worlds.';
    const boss = bossName(rules.levelIndexOf(1, rules.STAGES_PER_WORLD));
    const stuck = save.progress.highestLevel === rules.levelIndexOf(1, rules.STAGES_PER_WORLD) && boss;
    return { text: stuck ? `${text} Beat the ${boss} to open World 2!` : text, good: true };
  }

  // Reads and parses the stored save: { raw } on success, { error } when storage throws or the text is not JSON,
  // { empty } when there is nothing stored.
  function readStored(storage, key) {
    if (!storage) return { empty: true };
    let raw;
    try {
      raw = storage.getItem(key);
    } catch (e) {
      return { error: true };
    }
    if (raw === null || raw === undefined) return { empty: true };
    try {
      return { parsed: JSON.parse(raw) };
    } catch (e) {
      return { error: true };
    }
  }

  // Why a stored save will be replaced by a fresh one: null when there is nothing wrong. `okVersions` are the
  // versions the game can read (main passes [1, SH.save.VERSION]: v1 is migrated, not replaced).
  function saveProblem(storage, key, okVersions) {
    const r = readStored(storage, key);
    if (r.empty) return null;
    if (r.error || !isObj(r.parsed)) return 'unreadable';
    return okVersions.includes(r.parsed.version) ? null : 'unreadable';
  }

  // The `version` of the stored save, or null when nothing usable is stored (empty, junk, throwing storage).
  function storedVersion(storage, key) {
    const r = readStored(storage, key);
    if (r.empty || r.error || !isObj(r.parsed)) return null;
    return Number.isFinite(r.parsed.version) ? r.parsed.version : null;
  }

  // ---------- error recovery ----------

  // What main.js does after the Nth consecutive frame error. The first sends the player to a clean hub
  // (view state reset so the same broken tab is not drawn again). Repeated errors start a fresh game IN
  // MEMORY ONLY: `persist: false` means the stored save is never touched by the fallback itself.
  function recoveryPlan(consecutiveErrors) {
    return { screen: 'hub', fresh: consecutiveErrors > 1, resetView: true, persist: false };
  }

  // Copies the raw stored save under a backup key before a fallback game is first written over it.
  // An existing backup is never replaced (it holds the original progress; what is in storage by the
  // time of a second fallback may already be a fresh game). Returns 'written', 'kept' (a backup was
  // already there) or 'failed' (the caller must then not overwrite the stored save).
  function backupStored(storage, key, raw) {
    if (!storage || typeof raw !== 'string') return 'failed';
    try {
      if (storage.getItem(key) !== null) return 'kept';
      storage.setItem(key, raw);
      return 'written';
    } catch (e) {
      return 'failed';
    }
  }

  // The raw stored string to back up when loading: only a damaged (problem) or repaired save, never
  // a clean one, and never nothing. Returns the string or null.
  function backupCandidate(problem, repaired, raw) {
    return (problem || repaired) && typeof raw === 'string' && raw.length > 0 ? raw : null;
  }

  // Keyboard Enter/Space on the reward screens is ignored for a moment after they appear (or after the
  // chest animation ends), so a player still mashing Space from the fight cannot skip the reward or
  // start the next level by accident. Mouse clicks are not delayed.
  const CONFIRM_DELAY = 0.7;
  const CARD_TIME = 1.8; // seconds the world title card stays before the battle starts by itself
  function confirmReady(screen, enteredAt, now) {
    if (screen !== 'result' && screen !== 'reveal' && screen !== 'card') return true;
    return now - enteredAt >= CONFIRM_DELAY - 1e-9; // epsilon: 10.7 - 10 is 0.69999...9
  }

  // ---------- levels ----------

  // A level is addressed by its global index 1..75 (see rules.worldOf / stageOf).
  const levelDef = (index) => LEVELS.find((l) => l.index === index);
  const isLevelUnlocked = (save, index) => !!levelDef(index) && index <= save.progress.highestLevel;
  const lastLevel = () => LEVELS[LEVELS.length - 1].index;
  // The level after `index`, across world boundaries (level 5 -> 6), or null after the last one.
  function nextLevel(index) {
    const next = LEVELS.find((l) => l.index === index + 1);
    return next ? next.index : null;
  }
  const deathsOn = (save, index) => (save.progress.deaths && save.progress.deaths[index]) || 0;

  // A world is open once its first level is unlocked, i.e. after the previous world's boss fell.
  function isWorldUnlocked(save, world) {
    const first = rules.levelIndexOf(world, 1);
    return first !== null && first <= save.progress.highestLevel;
  }
  const worldLevels = (world) => LEVELS.filter((l) => l.world === world);
  const worldName = (world) => {
    const w = WORLDS.find((x) => x.id === world);
    return w ? w.name : null;
  };
  // The boss's name for a boss level, null for every other level.
  function bossName(index) {
    const level = levelDef(index);
    const boss = level && level.boss ? BOSSES.find((b) => b.id === level.boss) : null;
    return boss ? boss.name : null;
  }

  // The level a win may lead to: the next one, but only when it exists and is unlocked.
  function nextPlayable(save, index) {
    const next = nextLevel(index);
    return next !== null && isLevelUnlocked(save, next) ? next : null;
  }
  // May this level be started right now (exists and is unlocked)? Re-checked on every start.
  const canStart = (save, index) => isLevelUnlocked(save, index);

  // Selecting a world on the map: { ok, world, level } with `level` the highest unlocked level of that world.
  function worldSelection(save, world) {
    const first = rules.levelIndexOf(world, 1);
    if (first === null) return { ok: false, reason: 'missing' };
    if (!isWorldUnlocked(save, world)) return { ok: false, reason: 'locked' };
    const last = rules.levelIndexOf(world, rules.STAGES_PER_WORLD);
    return { ok: true, world, level: Math.min(last, save.progress.highestLevel) };
  }

  // 'level' | 'world' (a boss level) | 'end' (the last level), by index only.
  function resultKind(index) {
    if (index === lastLevel()) return 'end';
    return rules.stageOf(index) === rules.STAGES_PER_WORLD ? 'world' : 'level';
  }
  // What the result screen celebrates: the world-complete screen only on the FIRST clear of that boss
  // (`firstClear` comes from economy.grantLevelReward); a replay is an ordinary level result.
  function celebration(index, firstClear) {
    const kind = resultKind(index);
    return kind === 'world' && !firstClear ? 'level' : kind;
  }
  // Stage 1 of every world opens with the world title card.
  const needsCard = (index) => rules.stageOf(index) === 1;

  // Is the selected hero under the level the world is tuned for?
  function belowRecommended(save, world) {
    if (rules.worldOf(world * rules.STAGES_PER_WORLD) === null) return false;
    const entry = save.heroes && save.heroes[save.selectedHero];
    const level = entry && Number.isFinite(entry.level) ? entry.level : 0;
    return level < rules.recommendedHeroLevel(world);
  }

  // ---------- battle options ----------

  // economy.battleLoadout on a hand-edited save can name an unknown hero/weapon or carry a bad level;
  // createBattle would throw on those. Clamp everything to values combat accepts.
  function sanitizeLoadout(loadout) {
    const l = isObj(loadout) ? loadout : {};
    const hero = heroDef(l.heroId) || HEROES[0];
    const w = isObj(l.weapon) ? l.weapon : {};
    const type = weaponDef(w.type) ? w.type : hero.ownWeapon;
    const rarity = validRarity(w.rarity) ? w.rarity : 0;
    const stones = (Array.isArray(w.stones) ? w.stones : [])
      .filter((s) => isObj(s) && STONE_STATS.some((x) => x.stat === s.stat) && validRarity(s.rarity))
      .slice(0, rules.socketCount(rarity))
      .map((s) => ({ stat: s.stat, rarity: s.rarity }));
    return {
      heroId: hero.id,
      heroLevel: clampInt(l.heroLevel, 0, rules.MAX_LEVEL, 0),
      weapon: { type, rarity, level: clampInt(w.level, 0, rules.MAX_LEVEL, 0), stones },
      skinRarity: validRarity(l.skinRarity) ? l.skinRarity : null,
    };
  }

  // Options for combat.createBattle, or { ok: false, reason } for a level that does not exist / is locked.
  function battleOptions(save, levelIndex, seed) {
    if (!levelDef(levelIndex)) return { ok: false, reason: 'missing' };
    if (!isLevelUnlocked(save, levelIndex)) return { ok: false, reason: 'locked' };
    let raw = null;
    try {
      raw = economy.battleLoadout(save);
    } catch (e) {
      raw = null; // a dangling/odd save: fall back to the hero's default kit below
    }
    const opts = sanitizeLoadout(raw || { heroId: save.selectedHero });
    opts.levelIndex = levelIndex;
    opts.deaths = deathsOn(save, levelIndex);
    opts.seed = seed >>> 0;
    return { ok: true, opts };
  }

  // ---------- gear ----------

  // Equipping a weapon is not an economy action (it costs nothing and is only a pointer in the save).
  function equipWeapon(save, uid) {
    if (!save.weapons.some((w) => w.uid === uid)) return { ok: false, reason: 'missing' };
    save.equippedWeapon = uid;
    return { ok: true };
  }

  // After switching hero, equip the best weapon of that hero's own type (it gets a damage bonus).
  // No such weapon: the current choice stays.
  function equipOwnWeapon(save) {
    const hero = heroDef(save.selectedHero);
    if (!hero) return { ok: false, reason: 'missing' };
    const own = save.weapons.filter((w) => w.type === hero.ownWeapon);
    if (!own.length) return { ok: false, reason: 'missing' };
    own.sort((a, b) => b.rarity - a.rarity || b.level - a.level);
    save.equippedWeapon = own[0].uid;
    return { ok: true };
  }

  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const rarityName = (r) => (validRarity(r) ? RARITIES[r].name : RARITIES[0].name);

  function weaponName(w) {
    const def = weaponDef(w.type);
    return `${rarityName(w.rarity)} ${def ? def.name : cap(String(w.type))}`;
  }

  function stoneName(s) {
    return `${rarityName(s.rarity)} ${cap(s.stat)} Stone`;
  }

  function stoneBonusText(s) {
    return `+${Math.round(rules.stoneBonus([s], s.stat) * 100)}% ${s.stat}`;
  }

  function skinName(k) {
    return `${rarityName(k.rarity)} Skin`;
  }

  // Title and detail line of a chest item ({ kind, ...item } as openChest returns it).
  function describeItem(item) {
    if (item.kind === 'weapon') {
      return { title: weaponName(item), detail: `${rules.socketCount(item.rarity)} socket(s)` };
    }
    if (item.kind === 'stone') return { title: stoneName(item), detail: stoneBonusText(item) };
    return { title: skinName(item), detail: 'Aura around your hero' };
  }

  // Index after moving by delta in a list of n entries, wrapping around.
  function wrapIndex(i, delta, n) {
    return n <= 0 ? 0 : (((i + delta) % n) + n) % n;
  }

  SH.flow = {
    repairSave,
    migrationNotice,
    saveProblem,
    storedVersion,
    recoveryPlan,
    backupCandidate,
    confirmReady,
    CONFIRM_DELAY,
    CARD_TIME,
    nextPlayable,
    canStart,
    worldSelection,
    resultKind,
    celebration,
    needsCard,
    belowRecommended,
    backupStored,
    levelDef,
    isLevelUnlocked,
    lastLevel,
    nextLevel,
    isWorldUnlocked,
    worldLevels,
    worldName,
    bossName,
    deathsOn,
    sanitizeLoadout,
    battleOptions,
    equipWeapon,
    equipOwnWeapon,
    rarityName,
    weaponName,
    stoneName,
    stoneBonusText,
    skinName,
    describeItem,
    wrapIndex,
  };
  if (typeof module !== 'undefined') module.exports = SH.flow;
})(typeof globalThis !== 'undefined' ? globalThis : this);
