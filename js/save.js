(function (root) {
  const SH = (root.SH = root.SH || {});
  const data = typeof require !== 'undefined' ? require('./data.js') : SH.data;
  const { HEROES, WEAPONS } = data;

  const KEY = 'shardHeroes.save';
  const VERSION = 2;

  // Built from the data tables, so adding a hero or weapon type there needs no change here: every hero is
  // unlocked from the start and the player owns one Normal level-0 weapon of every type (uids w1..wN).
  function defaultSave() {
    const heroes = {};
    for (const h of HEROES) heroes[h.id] = { level: 0 };
    const weapons = WEAPONS.map((w, i) => ({ uid: `w${i + 1}`, type: w.type, rarity: 0, level: 0, stones: [] }));
    const own = weapons.find((w) => w.type === HEROES[0].ownWeapon);
    return {
      version: VERSION,
      coins: 0,
      heroes,
      unlocked: HEROES.map((h) => h.id),
      selectedHero: HEROES[0].id,
      weapons,
      stones: [],
      skins: [],
      equippedSkin: null,
      equippedWeapon: own ? own.uid : weapons[0].uid, // the first hero's own weapon
      progress: { highestLevel: 1, deaths: {}, complete: false },
      pity: 0,
      muted: false,
      nextUid: weapons.length + 1,
    };
  }

  // Brings a stored object up to the current version without losing anything: v1 (one world, 3 heroes)
  // is the same data with a new version number (flow.repairSave then adds the new heroes and weapon types);
  // v2 is returned as is; any other version (future, 0, "1", missing) is not ours to read -> null.
  function migrate(stored) {
    if (stored === null || typeof stored !== 'object' || Array.isArray(stored)) return null;
    if (stored.version === 1) return { ...stored, version: VERSION };
    if (stored.version === VERSION) return stored;
    return null;
  }

  // True when a loaded value has the same kind as the default one, so a hand-edited or
  // damaged field (e.g. weapons: "x") cannot break the game. equippedSkin may be null or a string.
  function sameKind(value, fallback) {
    if (Array.isArray(fallback)) return Array.isArray(value);
    if (fallback === null) return value === null || typeof value === 'string';
    if (typeof fallback === 'object') {
      return value !== null && typeof value === 'object' && !Array.isArray(value);
    }
    if (typeof fallback === 'number') return typeof value === 'number' && Number.isFinite(value);
    return typeof value === typeof fallback;
  }

  // Shallow merge per top-level key: stored values win, anything missing or malformed is default.
  function merge(stored) {
    const base = defaultSave();
    stored = migrate(stored);
    if (stored === null) return base;
    for (const k of Object.keys(base)) {
      if (k !== 'version' && k in stored && sameKind(stored[k], base[k])) base[k] = stored[k];
    }
    return base;
  }

  function createStore(storage) {
    function load() {
      if (!storage) return defaultSave();
      try {
        const raw = storage.getItem(KEY);
        if (raw === null || raw === undefined) return defaultSave();
        return merge(JSON.parse(raw));
      } catch (e) {
        return defaultSave();
      }
    }

    function write(s) {
      if (!storage) return false;
      try {
        storage.setItem(KEY, JSON.stringify(s));
        return true;
      } catch (e) {
        return false;
      }
    }

    return { load, write };
  }

  SH.save = { KEY, VERSION, defaultSave, migrate, createStore };
  if (typeof module !== 'undefined') module.exports = SH.save;
})(typeof globalThis !== 'undefined' ? globalThis : this);
