(function (root) {
  const SH = (root.SH = root.SH || {});

  const KEY = 'shardHeroes.save';
  const VERSION = 1;

  function defaultSave() {
    return {
      version: VERSION,
      coins: 0,
      heroes: { lirel: { level: 0 }, merlon: { level: 0 }, bronn: { level: 0 } },
      unlocked: ['lirel', 'merlon', 'bronn'],
      selectedHero: 'lirel',
      weapons: [
        { uid: 'w1', type: 'sword', rarity: 0, level: 0, stones: [] },
        { uid: 'w2', type: 'bow', rarity: 0, level: 0, stones: [] },
        { uid: 'w3', type: 'staff', rarity: 0, level: 0, stones: [] },
      ],
      stones: [],
      skins: [],
      equippedSkin: null,
      equippedWeapon: 'w2', // Lirel's own weapon (bow)
      progress: { highestLevel: 1, deaths: {} },
      pity: 0,
      muted: false,
      nextUid: 4,
    };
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
    if (stored === null || typeof stored !== 'object' || Array.isArray(stored)) return base;
    if (stored.version !== VERSION) return base;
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

  SH.save = { KEY, VERSION, defaultSave, createStore };
  if (typeof module !== 'undefined') module.exports = SH.save;
})(typeof globalThis !== 'undefined' ? globalThis : this);
