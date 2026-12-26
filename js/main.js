'use strict';
// Browser entry point: state machine (title -> hub -> card -> battle -> result / reveal), the game loop,
// pointer and keyboard wiring, localStorage and audio hookup. Everything else is in the other files.
(function () {
  const SH = window.SH;
  const { combat, input, flow, ui, screens, levelView } = SH;

  const STEP = 1 / 60; // fixed simulation step
  const MAX_FRAME = 1 / 30; // a longer frame (slow device, tab switch) is clamped: no teleporting
  const MAX_STEPS = 4;
  const END_DELAY = 1.4; // seconds the finished battle stays on screen before the result screen
  const DOOR_DELAY = 0.9; // ... and the climb, once through the door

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
    camera: { x: 0, y: 0 }, // the world point at the bottom left of the battle view
    endTimer: 0,
    result: null,
    reveal: null,
    card: null, // a title card: { levelIndex, t0, phase: 'climb' | 'boss', coins }
    muted: false,
  };
  SH.app = app; // handy for debugging and browser tests

  const down = new Set(); // codes currently held
  const pressed = new Set(); // codes pressed since the last simulation step
  let saveWarned = false;

  // A fallback game (see freshStart) lives in memory only. The stored save is backed up under its own
  // key right before the first real write over it, so a code bug can never silently wipe progress.
  let backupRaw = null;
  let backupKey = BACKUP_KEY;

  function persist() {
    if (backupRaw !== null) {
      // Overwrite the stored save only once its backup is confirmed (written now or already there).
      if (flow.backupStored(storage, backupKey, backupRaw) === 'failed') {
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
    app.card = null;
    app.paused = false;
  }

  // Fallback for a save/code problem: a default save in memory, NOT written to storage. Only the first
  // player action persists it, after the previous raw save has been copied to the backup key.
  function freshStart(notice) {
    app.climbed = {}; // another save: its levels have not been climbed
    if (backupRaw === null) {
      try {
        const raw = storage && storage.getItem(SH.save.KEY);
        if (typeof raw === 'string') {
          backupRaw = raw;
          backupKey = flow.backupSlot(storage, BACKUP_KEY, raw, flow.storedVersion(storage, SH.save.KEY));
        }
      } catch (e) {
        backupRaw = null;
      }
    }
    app.save = SH.save.defaultSave();
    resetView();
    app.notice = { text: notice, good: false };
    go('title');
  }

  function loadGame() {
    const problem = flow.saveProblem(storage, SH.save.KEY, [1, 2, SH.save.VERSION]);
    const version = flow.storedVersion(storage, SH.save.KEY);
    const migrated = !problem && version !== null && version < SH.save.VERSION;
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
    if (backupRaw !== null) backupKey = flow.backupSlot(storage, BACKUP_KEY, backupRaw, version);
    if (problem) app.notice = { text: 'The saved game was unreadable, so a new one was started.', good: false };
    else if (migrated) app.notice = flow.migrationNotice(app.save);
    else if (r.repaired) app.notice = { text: 'Some damaged save data was repaired.', good: false };
    audio.setMuted(app.save.muted);
    app.muted = audio.muted;
    A.select(Math.min(app.save.progress.highestLevel, flow.lastLevel()));
  }

  // ---------- helpers ----------

  // keep: survive the next screen change (go() clears toasts otherwise).
  function toast(textMsg, good, keep) {
    app.toast = { text: textMsg, good: !!good, keep: !!keep, until: app.clock + (keep ? 4 : 2.2) };
  }

  function clearKeys() {
    down.clear();
    pressed.clear();
  }

  function musicFor(screen) {
    if (screen === 'battle') return app.battle && !app.battle.map ? 'boss' : 'battle';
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
    const focusable = ui.isFocusable;
    const cur = v.items.find((it) => it.id === app.focusId);
    if (!cur || !focusable(cur)) {
      const def = v.items.find((it) => it.id === v.def && focusable(it)) || v.items.find(focusable);
      app.focusId = def ? def.id : null;
    }
    return v;
  }

  // ---------- battle ----------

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
      if (app.endTimer >= (b.status === 'through' ? DOOR_DELAY : END_DELAY)) return A.finishBattle();
    }
    app.camera = levelView.followCamera(app.camera, b, dt);
  }

  const A = SH.actions.create({ app, go, toast, persist, freshStart, resume: resumeBattle, audio, rng: Math.random });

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
        A.activate(v.items.find((it) => it.id === app.focusId));
      }
    } else if (action === 'back') {
      if (!ev.repeat) (app.screen === 'battle' ? (app.paused ? resumeBattle() : pauseBattle()) : A.back());
    } else {
      app.focusId = ui.navigate(v.items, app.focusId, action) || app.focusId;
    }
  });

  window.addEventListener('keyup', (ev) => {
    down.delete(ev.code);
  });

  // A blurred or hidden page never sees the key releases: pause and forget every held key.
  // The title card also waits while the window is away (it would start a battle nobody sees).
  function onLeave() {
    pauseBattle();
    A.holdCard();
    clearKeys();
  }
  window.addEventListener('blur', onLeave);
  window.addEventListener('focus', () => A.releaseCard());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) onLeave();
    else if (document.hasFocus()) A.releaseCard();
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
      A.activate(hit);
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
      A.tick();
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
