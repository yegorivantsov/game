'use strict';
// What the menu items DO: the action handlers behind every item id, the battle start (through the world title
// card), the result of a finished battle and the per-frame screen timers. main.js owns the browser side
// (canvas, input, storage); it passes the few effects this file needs, so it also runs in Node (tests/actions.test.js).
//
//   const A = SH.actions.create({ app, go, toast, persist, freshStart, resume, audio, rng });
//   A.act(id) / A.activate(item) / A.back() / A.startBattle(i) / A.finishBattle() / A.tick() / A.select(i)
(function (root) {
  const SH = (root.SH = root.SH || {});
  const req = (name, file) => (typeof require !== 'undefined' ? require(file) : SH[name]);
  const rules = req('rules', './rules.js');
  const economy = req('economy', './economy.js');
  const flow = req('flow', './flow.js');
  const combat = req('combat', './combat.js');
  const ui = req('ui', './ui.js');
  const art = req('art', './art.js');
  const screens = req('screens', './screens.js');
  const levelView = req('levelView', './level_view.js');

  const WHY = {
    coins: 'Not enough coins',
    max: 'Already at the maximum level',
    sockets: 'No free socket',
    missing: 'Not available',
    locked: 'This level is locked',
  };

  function create(env) {
    const { app, go, toast, persist, freshStart, audio } = env;
    const rng = env.rng || Math.random;
    let away = false; // the window has no focus
    // The levels whose climb is done but whose boss still stands, for this session only: Play goes back to the boss.
    app.climbed = app.climbed || {};

    // ---------- selection ----------

    // Selects a level on the map. Only an existing, unlocked level can be selected.
    function select(levelIndex) {
      if (!flow.canStart(app.save, levelIndex)) return false;
      app.sel.level = levelIndex;
      return true;
    }

    // ---------- battle ----------

    // The one place a battle is created: the climb, or with `phase` 'boss' the arena fight that follows it. Locked or
    // non-existent levels never start, whoever asks.
    function beginBattle(levelIndex, phase) {
      const o = flow.battleOptions(app.save, levelIndex, Math.floor(rng() * 4294967296), phase);
      if (!o.ok) {
        if (app.screen === 'card') go('hub');
        return toast(WHY[o.reason] || WHY.missing, false);
      }
      let b;
      try {
        b = combat.createBattle(o.opts);
      } catch (e) {
        // battleOptions sanitises the loadout, so this means the save is beyond repair.
        return freshStart('The saved game could not be used, so a new one was started.');
      }
      art.resetEffects();
      app.battle = b;
      app.card = null;
      select(levelIndex);
      app.acc = 0;
      app.battleClock = 0;
      app.endTimer = 0;
      app.camera = levelView.snapCamera(b);
      go('battle');
    }

    // A card opened while the window is away (blurred during the door delay) starts out held.
    function showCard(card) {
      app.card = Object.assign(card, { t0: app.clock });
      if (away) app.card.held = app.clock;
      go('card');
    }

    // A level opens with its title card (it starts the climb by itself: see tick), or with the boss card when its climb
    // is already done. `phase` 'boss' (a retry) goes straight to the boss.
    function startBattle(levelIndex, phase) {
      if (!flow.canStart(app.save, levelIndex)) return toast(WHY.locked, false);
      if (phase === 'boss') return beginBattle(levelIndex, phase);
      showCard(app.climbed[levelIndex] ? { levelIndex, phase: 'boss', coins: 0, again: true } : { levelIndex, phase: 'climb' });
    }

    function finishBattle() {
      const b = app.battle;
      app.battle = null; // before the reward: a second call can never grant it twice
      const levelIndex = b.levelIndex;
      if (b.status === 'through') {
        // Through the door: the climb's coins are safe now, and the boss comes next.
        const r = economy.grantPickedCoins(app.save, levelIndex, b.coinsPicked);
        persist();
        app.climbed[levelIndex] = true;
        return showCard({ levelIndex, phase: 'boss', coins: r.ok ? r.coins : 0 });
      }
      if (b.status === 'won') {
        delete app.climbed[levelIndex]; // a replay climbs again
        const r = economy.grantLevelReward(app.save, levelIndex, rng);
        persist();
        if (!r.ok) {
          go('hub');
          return toast('Could not grant the reward', false);
        }
        app.result = {
          won: true,
          kind: flow.celebration(levelIndex, r.firstClear),
          levelIndex,
          coins: r.coins,
          chest: r.chest,
          item: r.item,
          firstClear: r.firstClear,
          complete: r.complete,
          t0: app.clock,
          chestSfx: false,
        };
        select(Math.min(flow.nextLevel(levelIndex) || levelIndex, app.save.progress.highestLevel));
        audio.sfx('coin');
      } else {
        const d = economy.recordDeath(app.save, levelIndex);
        persist();
        app.result = { won: false, levelIndex, deaths: d.ok ? d.deaths : 1, t0: app.clock };
      }
      go('result');
    }

    // ---------- actions (item ids come from the screens) ----------

    function report(r, okText) {
      if (r.ok) {
        audio.sfx('coin');
        toast(okText, true);
      } else {
        toast(WHY[r.reason] || WHY.missing, false);
      }
      persist();
    }

    function openReveal(item) {
      app.reveal = { item, t0: app.clock, chestSfx: false };
      go('reveal');
    }

    function skipReveal(holder) {
      const need = ui.SHAKE_TIME + ui.BURST_TIME + 0.5;
      holder.t0 = Math.min(holder.t0, app.clock - need);
      app.enteredAt = app.clock; // the buttons just appeared: give Space-mashing a moment to stop
    }

    function buyChest() {
      const r = economy.buyChest(app.save, rng);
      persist();
      if (!r.ok) return toast(WHY[r.reason] || WHY.missing, false);
      openReveal(r.item);
    }

    function act(id) {
      const s = app.save;
      const [kind, a, b] = String(id).split(':');
      switch (kind) {
        case 'titlehero':
          if (s.selectedHero !== a && economy.selectHero(s, a).ok) flow.equipOwnWeapon(s);
          persist();
          return go('hub');
        case 'tab':
          app.hubTab = a;
          app.focusId = id;
          return;
        case 'title':
          return go('title');
        case 'level':
          if (!select(Number(a))) return toast(WHY.locked, false);
          app.focusId = 'play';
          return;
        case 'play':
          return startBattle(app.sel.level);
        case 'cardgo':
          return app.card ? beginBattle(app.card.levelIndex, app.card.phase) : go('hub');
        case 'hero':
          if (s.selectedHero !== a && economy.selectHero(s, a).ok) flow.equipOwnWeapon(s);
          return persist();
        case 'upgradeHero': {
          const r = economy.upgradeHero(s, s.selectedHero);
          return report(r, `Upgraded to level ${r.level}`);
        }
        case 'weapon':
          app.sel.weapon = a;
          return;
        case 'equip': {
          const r = flow.equipWeapon(s, app.sel.weapon);
          persist();
          return toast(r.ok ? 'Weapon equipped' : WHY.missing, r.ok);
        }
        case 'upgradeWeapon': {
          const r = economy.upgradeWeapon(s, app.sel.weapon);
          return report(r, `Weapon upgraded to level ${r.level}`);
        }
        case 'socket':
          return report(economy.socketStone(s, app.sel.weapon, a), 'Stone socketed');
        case 'unsocket':
          return report(economy.unsocketStone(s, app.sel.weapon, a), 'Stone removed');
        case 'page':
          app.pages[a] = (app.pages[a] || 0) + Number(b);
          return;
        case 'skin': {
          const r = economy.equipSkin(s, a === 'none' ? null : a);
          persist();
          return toast(r.ok ? 'Skin changed' : WHY.missing, r.ok);
        }
        case 'buyChest':
        case 'again':
          return buyChest();
        case 'ok':
          app.hubTab = 'shop';
          return go('hub');
        case 'skip':
          return skipReveal(app.screen === 'result' ? app.result : app.reveal);
        case 'resume':
          return env.resume();
        case 'quit':
          app.battle = null;
          return go('hub');
        case 'retry':
          return startBattle(app.result.levelIndex, 'boss'); // the climb is done: only the boss again
        case 'next': {
          const next = flow.nextPlayable(s, app.result.levelIndex);
          return next === null ? go('hub') : startBattle(next);
        }
        case 'hub':
          return go('hub');
        default:
      }
    }

    function activate(item) {
      if (!item) return;
      if (item.enabled === false) return toast(item.why || WHY.missing, false);
      act(item.id);
    }

    // Escape / Backspace on the non-battle screens (main.js handles the battle pause itself).
    function back() {
      switch (app.screen) {
        case 'hub':
          return go('title');
        case 'card':
          // Right after the climb there is no way out of this card; opened from the map again, leaving loses nothing.
          if (app.card && app.card.phase === 'boss' && !app.card.again) return;
          app.card = null;
          return go('hub');
        case 'result':
          return app.result.won && !screens.revealDone(app.clock - app.result.t0) ? act('skip') : go('hub');
        case 'reveal':
          return screens.revealDone(app.clock - app.reveal.t0) ? act('ok') : act('skip');
        default:
      }
    }

    // Once per frame, after app.clock advanced: the title card runs out, the chest sound, the buttons appearing.
    function tick() {
      if (app.screen === 'card') {
        if (!app.card) return go('hub');
        if (app.card.held !== undefined) return; // the window lost focus: the card waits (a click or Enter still starts it)
        if (app.clock - app.card.t0 >= flow.CARD_TIME - 1e-9) beginBattle(app.card.levelIndex, app.card.phase);
      } else if (app.screen === 'result' || app.screen === 'reveal') {
        const holder = app.screen === 'result' ? app.result : app.reveal;
        if (holder && holder.item && !holder.doneSeen && screens.revealDone(app.clock - holder.t0)) {
          holder.doneSeen = true;
          app.enteredAt = app.clock; // the buttons appear now, not when the screen began
        }
        if (holder && holder.item && !holder.chestSfx && app.clock - holder.t0 >= ui.SHAKE_TIME) {
          holder.chestSfx = true;
          audio.sfx('chest');
        }
      }
    }

    // The window lost focus: freeze the title card's timer. On focus it continues with the time it had left.
    function holdCard() {
      away = true;
      if (app.card && app.card.held === undefined) app.card.held = app.clock;
    }

    function releaseCard() {
      away = false;
      if (app.card && app.card.held !== undefined) {
        app.card.t0 += app.clock - app.card.held;
        delete app.card.held;
      }
    }

    return { holdCard, releaseCard, act, activate, back, tick, select, startBattle, beginBattle, finishBattle };
  }

  SH.actions = { create, WHY };
  if (typeof module !== 'undefined') module.exports = SH.actions;
})(typeof globalThis !== 'undefined' ? globalThis : this);
