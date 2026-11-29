'use strict';
// Browser entry point: state machine (title -> hub -> battle -> result / reveal), the game loop,
// pointer and keyboard wiring, localStorage and audio hookup. Everything else is in the other files.
(function () {
  const SH = window.SH;
  const { economy, rules, combat, input, flow, ui, screens, art } = SH;

  const STEP = 1 / 60; // fixed simulation step
  const MAX_FRAME = 1 / 30; // a longer frame (slow device, tab switch) is clamped: no teleporting
  const MAX_STEPS = 4;
  const END_DELAY = 1.4; // seconds the finished battle stays on screen before the result screen

  const BACKUP_KEY = `${SH.save.KEY}.backup`;

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  // ---------- storage, audio ----------

  let storage = null;
  try {
    storage = window.localStorage; // reading the property itself can throw (blocked cookies, file:// in some browsers)
  } catch (e) {
    storage = null;
  }
  const store = SH.save.createStore(storage);
  const audio = SH.audio.createAudio(() => {
    const AC = window.AudioContext || window.webkitAudioContext;
    return AC ? new AC() : null;
  });

  // ---------- state ----------

  const app = {
    screen: 'title',
    save: null,
    focusId: null,
    hubTab: 'map',
    sel: { level: 1, weapon: null },
    pages: { weapons: 0, stones: 0, skins: 0 },
    toast: null,
    notice: null,
    battle: null,
    paused: false,
    acc: 0, // fixed-step accumulator
    clock: 0, // UI time, always runs
    enteredAt: 0, // app.clock when the current screen (or its chest animation end) began
    battleClock: 0, // art time, runs only while the simulation does
    cameraX: 0,
    endTimer: 0,
    result: null,
    reveal: null,
    muted: false,
  };
  SH.app = app; // handy for debugging and browser tests

  const down = new Set(); // codes currently held
  const pressed = new Set(); // codes pressed since the last simulation step
  let saveWarned = false;

  // A fallback game (see freshStart) lives in memory only. The stored save is backed up under its own
  // key right before the first real write over it, so a code bug can never silently wipe progress.
  let backupRaw = null;

  function persist() {
    if (backupRaw !== null) {
      // Overwrite the stored save only once its backup is confirmed (written now or already there).
      if (flow.backupStored(storage, BACKUP_KEY, backupRaw) === 'failed') {
        return toast('Could not back up the old save, so progress is not saved right now', false);
      }
      backupRaw = null;
    }
    if (!store.write(app.save) && !saveWarned) {
      saveWarned = true;
      toast('Progress cannot be saved in this browser', false, true);
    }
  }

  function resetView() {
    app.hubTab = 'map';
    app.sel = { level: 1, weapon: null };
    app.pages = { weapons: 0, stones: 0, skins: 0 };
    app.battle = null;
    app.result = null;
    app.reveal = null;
    app.paused = false;
  }

  // Fallback for a save/code problem: a default save in memory, NOT written to storage. Only the first
  // player action persists it, after the previous raw save has been copied to the backup key.
  function freshStart(notice) {
    if (backupRaw === null) {
      try {
        const raw = storage && storage.getItem(SH.save.KEY);
        if (typeof raw === 'string') backupRaw = raw;
      } catch (e) {
        backupRaw = null;
      }
    }
    app.save = SH.save.defaultSave();
    resetView();
    app.notice = notice;
    go('title');
  }

  function loadGame() {
    const problem = flow.saveProblem(storage, SH.save.KEY, [1, SH.save.VERSION]);
    const migrated = !problem && flow.storedVersion(storage, SH.save.KEY) === 1;
    let raw = null;
    try {
      raw = storage ? storage.getItem(SH.save.KEY) : null;
    } catch (e) {
      raw = null;
    }
    const r = flow.repairSave(store.load());
    app.save = r.save;
    // The first persist() replaces a damaged/repaired/migrated stored save: keep the original under the backup key.
    backupRaw = flow.backupCandidate(problem, r.repaired || migrated, raw);
    if (problem) app.notice = 'The saved game was unreadable, so a new one was started.';
    else if (migrated) app.notice = 'Your saved game was updated for the 15 worlds.';
    else if (r.repaired) app.notice = 'Some damaged save data was repaired.';
    audio.setMuted(app.save.muted);
    app.muted = audio.muted;
    app.sel.level = Math.min(app.save.progress.highestLevel, flow.lastLevel());
  }

  // ---------- helpers ----------

  // keep: survive the next screen change (go() clears toasts otherwise).
  function toast(textMsg, good, keep) {
    app.toast = { text: textMsg, good: !!good, keep: !!keep, until: app.clock + (keep ? 4 : 2.2) };
  }

  const WHY = {
    coins: 'Not enough coins',
    max: 'Already at the maximum level',
    sockets: 'No free socket',
    missing: 'Not available',
    locked: 'This level is locked',
  };

  function clearKeys() {
    down.clear();
    pressed.clear();
  }

  function musicFor(screen) {
    if (screen === 'battle') return app.battle && flow.levelDef(app.battle.levelIndex).boss ? 'boss' : 'battle';
    return 'menu';
  }

  function go(screen) {
    app.screen = screen;
    app.enteredAt = app.clock; // see flow.confirmReady
    app.focusId = null;
    app.paused = false;
    if (app.toast && !app.toast.keep) app.toast = null;
    if (screen !== 'title') app.notice = null;
    clearKeys();
    audio.music(musicFor(screen));
  }

  function view() {
    const v = screens.build(app);
    const focusable = (it) => !it.passive && it.enabled !== false;
    const cur = v.items.find((it) => it.id === app.focusId);
    if (!cur || !focusable(cur)) {
      const def = v.items.find((it) => it.id === v.def && focusable(it)) || v.items.find(focusable);
      app.focusId = def ? def.id : null;
    }
    return v;
  }

  // ---------- battle ----------

  function startBattle(levelIndex) {
    const o = flow.battleOptions(app.save, levelIndex, Math.floor(Math.random() * 4294967296));
    if (!o.ok) return toast(WHY[o.reason] || WHY.missing, false);
    let b;
    try {
      b = combat.createBattle(o.opts);
    } catch (e) {
      // battleOptions sanitises the loadout, so this means the save is beyond repair.
      return freshStart('The saved game could not be used, so a new one was started.');
    }
    art.resetEffects();
    app.battle = b;
    app.sel.level = levelIndex;
    app.acc = 0;
    app.battleClock = 0;
    app.endTimer = 0;
    app.cameraX = cameraTarget(b);
    go('battle');
  }

  function cameraTarget(b) {
    return Math.max(0, Math.min(combat.TUNING.ARENA_W - art.VIEW_W, b.hero.x - art.VIEW_W / 2));
  }

  function pauseBattle() {
    if (app.screen === 'battle' && app.battle && app.battle.status === 'running' && !app.paused) {
      app.paused = true;
    }
    clearKeys();
  }

  function resumeBattle() {
    app.paused = false;
    app.acc = 0;
    clearKeys();
  }

  // Runs the fixed-step simulation for one rendered frame.
  //
  // Events: stepBattle replaces b.events on every call, and art.js ingests b.events once per rendered
  // frame (it skips an array it has already seen, by identity). With several steps in one frame, earlier
  // steps' events would never reach art. So audio gets every step's events right after that step, and the
  // events of all steps in this frame are concatenated into ONE fresh array assigned to b.events before
  // drawing. A frame with no step leaves b.events alone, so art does not ingest the same events twice.
  function updateBattle(dt) {
    const b = app.battle;
    if (app.paused) return;
    app.battleClock += dt;
    if (b.status === 'running') {
      app.acc += dt;
      const frameEvents = [];
      let steps = 0;
      while (app.acc >= STEP && steps < MAX_STEPS && b.status === 'running') {
        combat.stepBattle(b, input.inputFromKeys(down, pressed), STEP);
        pressed.clear(); // a press is consumed by the first step that sees it
        audio.handleEvents(b.events);
        for (const ev of b.events) frameEvents.push(ev);
        app.acc -= STEP;
        steps++;
      }
      if (steps === MAX_STEPS) app.acc = 0;
      if (steps > 0) b.events = frameEvents;
    } else {
      app.endTimer += dt;
      if (app.endTimer >= END_DELAY) return finishBattle();
    }
    const target = cameraTarget(b);
    app.cameraX += (target - app.cameraX) * Math.min(1, dt * 6);
  }

  function finishBattle() {
    const b = app.battle;
    app.battle = null;
    const levelIndex = b.levelIndex;
    if (b.status === 'won') {
      const r = economy.grantLevelReward(app.save, levelIndex, Math.random);
      persist();
      if (!r.ok) {
        go('hub');
        return toast('Could not grant the reward', false);
      }
      app.result = {
        won: true,
        levelIndex,
        coins: r.coins,
        item: r.item,
        worldCleared: r.worldCleared,
        complete: r.complete,
        t0: app.clock,
        chestSfx: false,
      };
      app.sel.level = Math.min(flow.nextLevel(levelIndex) || levelIndex, app.save.progress.highestLevel);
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
    const r = economy.buyChest(app.save, Math.random);
    persist();
    if (!r.ok) return toast(WHY[r.reason] || WHY.missing, false);
    openReveal(r.item);
  }

  function act(id) {
    const s = app.save;
    const [kind, a, b] = id.split(':');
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
        app.sel.level = Number(a);
        app.focusId = 'play';
        return;
      case 'world': {
        const level = flow.levelDef(app.sel.level);
        const target = (level ? level.world : 1) + (a === 'next' ? 1 : -1);
        const first = rules.levelIndexOf(target, 1);
        if (first !== null && flow.isWorldUnlocked(s, target)) app.sel.level = Math.min(first, s.progress.highestLevel);
        return;
      }
      case 'play':
        return startBattle(app.sel.level);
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
        return buyChest();
      case 'again':
        return buyChest();
      case 'ok':
        app.hubTab = 'shop';
        return go('hub');
      case 'skip':
        return skipReveal(app.screen === 'result' ? app.result : app.reveal);
      case 'resume':
        return resumeBattle();
      case 'quit':
        app.battle = null;
        return go('hub');
      case 'retry':
        return startBattle(app.result.levelIndex);
      case 'next': {
        const next = flow.nextLevel(app.result.levelIndex);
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

  function back() {
    switch (app.screen) {
      case 'hub':
        return go('title');
      case 'battle':
        return app.paused ? resumeBattle() : pauseBattle();
      case 'result':
        return app.result.won && !screens.revealDone(app.clock - app.result.t0) ? act('skip') : go('hub');
      case 'reveal':
        return screens.revealDone(app.clock - app.reveal.t0) ? act('ok') : act('skip');
      default:
    }
  }

  // ---------- input ----------

  function toggleMute() {
    audio.setMuted(!audio.muted);
    app.muted = audio.muted;
    app.save.muted = app.muted;
    persist();
  }

  window.addEventListener('keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return; // leave browser shortcuts alone
    audio.unlock();
    const code = ev.code;
    if (code === 'KeyM') {
      if (!ev.repeat) toggleMute();
      return ev.preventDefault();
    }
    if (app.screen === 'battle' && !app.paused) {
      if (code === 'Escape') {
        ev.preventDefault();
        if (!ev.repeat) pauseBattle();
      } else if (input.isGameCode(code)) {
        ev.preventDefault();
        down.add(code);
        if (!ev.repeat) pressed.add(code);
      }
      return;
    }
    const action = input.menuAction(code);
    if (!action) return;
    ev.preventDefault();
    const v = view();
    if (action === 'confirm') {
      if (!ev.repeat && flow.confirmReady(app.screen, app.enteredAt, app.clock)) {
        activate(v.items.find((it) => it.id === app.focusId));
      }
    } else if (action === 'back') {
      if (!ev.repeat) back();
    } else {
      app.focusId = ui.navigate(v.items, app.focusId, action) || app.focusId;
    }
  });

  window.addEventListener('keyup', (ev) => {
    down.delete(ev.code);
  });

  // A blurred or hidden page never sees the key releases: pause and forget every held key.
  function onLeave() {
    pauseBattle();
    clearKeys();
  }
  window.addEventListener('blur', onLeave);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) onLeave();
    lastTs = null;
  });

  function pointerPos(ev) {
    const r = canvas.getBoundingClientRect();
    return { x: ((ev.clientX - r.left) * ui.W) / r.width, y: ((ev.clientY - r.top) * ui.H) / r.height };
  }

  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    audio.unlock();
    const p = pointerPos(ev);
    const hit = ui.hitTest(view().items, p.x, p.y);
    if (hit) {
      app.focusId = hit.id;
      activate(hit);
    }
  });

  canvas.addEventListener('pointermove', (ev) => {
    const p = pointerPos(ev);
    const hit = ui.hitTest(view().items, p.x, p.y);
    canvas.style.cursor = hit && hit.enabled !== false ? 'pointer' : 'default';
    if (hit && hit.enabled !== false) app.focusId = hit.id;
  });

  // ---------- loop ----------

  let lastTs = null;
  let errors = 0;

  function frame(ts) {
    requestAnimationFrame(frame);
    try {
      const dt = lastTs === null ? 0 : Math.min(MAX_FRAME, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      app.clock += dt;
      if (app.screen === 'battle' && app.battle) updateBattle(dt);
      if (app.screen === 'result' || app.screen === 'reveal') {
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
      screens.draw(ctx, app, app.clock, view());
      errors = 0;
    } catch (e) {
      errors++;
      console.error(e);
      recover();
    }
  }

  // A thrown error must never kill the loop: reset the view state (so the same broken tab is not drawn
  // again), repair the save, go back to the hub; repeated errors fall back to a memory-only fresh game.
  function recover() {
    const plan = flow.recoveryPlan(errors);
    if (plan.resetView) resetView();
    try {
      flow.repairSave(app.save);
    } catch (e) {
      app.save = null;
    }
    if (!app.save || plan.fresh) return freshStart('Something went wrong, so a fresh game was started.');
    go(plan.screen);
    toast('Something went wrong; back at the hub', false);
  }

  loadGame();
  audio.music('menu');
  requestAnimationFrame(frame);
})();
