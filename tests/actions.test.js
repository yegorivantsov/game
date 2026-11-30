'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const actions = require('../js/actions.js');
const flow = require('../js/flow.js');
const save = require('../js/save.js');

// A headless app: the same fields main.js keeps, with recording stand-ins for its effects.
function setup(highest, extra) {
  const s = save.defaultSave();
  s.progress.highestLevel = highest;
  const app = {
    screen: 'hub',
    save: s,
    focusId: null,
    hubTab: 'map',
    sel: { world: 1, level: 1, weapon: null },
    pages: { weapons: 0, stones: 0, skins: 0 },
    toast: null,
    battle: null,
    paused: false,
    acc: 0,
    clock: 0,
    enteredAt: 0,
    battleClock: 0,
    cameraX: 0,
    endTimer: 0,
    result: null,
    reveal: null,
    card: null,
  };
  const log = { toasts: [], persists: 0, sfx: [], fresh: [] };
  const env = {
    app,
    go: (screen) => {
      app.screen = screen;
      app.enteredAt = app.clock;
      app.focusId = null;
    },
    toast: (text, good) => {
      app.toast = { text, good };
      log.toasts.push(text);
    },
    persist: () => (log.persists += 1),
    freshStart: (n) => log.fresh.push(n),
    resume: () => (app.paused = false),
    cameraTarget: () => 0,
    audio: { sfx: (n) => log.sfx.push(n) },
    rng: () => 0.5,
  };
  Object.assign(app, extra);
  return { app, log, A: actions.create(env) };
}

test('world:N selects the highest unlocked level of an unlocked world; a locked world changes nothing', () => {
  const { app, log, A } = setup(7);
  A.act('world:2');
  assert.deepEqual([app.sel.world, app.sel.level], [2, 7]);
  A.act('world:1');
  assert.deepEqual([app.sel.world, app.sel.level], [1, 5]);
  A.act('world:3');
  assert.deepEqual([app.sel.world, app.sel.level], [1, 5]);
  assert.equal(log.toasts.at(-1), 'Beat the World 2 boss first');
  for (const id of ['world:prev', 'world:next', 'world:0', 'world:16', 'world:x']) A.act(id);
  assert.deepEqual([app.sel.world, app.sel.level], [1, 5]);
});

test('Enter on a locked chip toasts its why and changes nothing (activate)', () => {
  const { app, log, A } = setup(7);
  app.sel.level = 7;
  A.activate({ id: 'world:3', enabled: false, why: 'Beat the World 2 boss first' });
  assert.equal(app.sel.level, 7);
  assert.equal(app.screen, 'hub');
  assert.equal(log.toasts.at(-1), 'Beat the World 2 boss first');
});

test('level:i selects an unlocked level only', () => {
  const { app, log, A } = setup(7);
  A.act('level:6');
  assert.equal(app.sel.level, 6);
  A.act('level:8');
  assert.equal(app.sel.level, 6);
  assert.equal(log.toasts.at(-1), 'This level is locked');
  A.act('level:999');
  assert.equal(app.sel.level, 6);
});

test('a hand-edited highestLevel can never start a locked or missing level', () => {
  for (const highest of [999, 0, 'x', -1, NaN]) {
    const { app, A } = setup(highest);
    for (const i of [0, 76, 77, 999, -1, 'x', 1.5, null, undefined]) {
      A.startBattle(i);
      A.startBattle(i, true);
      A.beginBattle(i);
      assert.equal(app.battle, null, `highest ${highest}, level ${i}`);
    }
    app.sel.level = 12;
    A.act('play');
    if (highest === 999) assert.equal(app.screen, 'battle');
    else assert.equal(app.battle, null, `highest ${highest}`);
  }
  const { app, A } = setup(7);
  A.startBattle(8);
  A.beginBattle(8);
  assert.equal(app.battle, null);
  assert.equal(app.screen, 'hub');
});

test('stage 1 goes through the title card, which starts the battle by itself after CARD_TIME', () => {
  const { app, A } = setup(12);
  app.clock = 5;
  A.startBattle(6);
  assert.equal(app.screen, 'card');
  assert.deepEqual(app.card, { levelIndex: 6, t0: 5 });
  app.clock = 5 + flow.CARD_TIME - 0.05;
  A.tick();
  assert.equal(app.screen, 'card');
  app.clock = 5 + flow.CARD_TIME;
  A.tick();
  assert.equal(app.screen, 'battle');
  assert.equal(app.battle.levelIndex, 6);
  assert.equal(app.card, null);
});

test('cardgo starts at once, Escape leaves the card, a mid-world level has no card', () => {
  const { app, A } = setup(12);
  A.startBattle(11);
  A.act('cardgo');
  assert.equal(app.screen, 'battle');
  app.battle = null;
  A.startBattle(11);
  A.back();
  assert.equal(app.screen, 'hub');
  assert.equal(app.card, null);
  A.startBattle(8);
  assert.equal(app.screen, 'battle');
});

test('a card for a level that became locked does not start', () => {
  const { app, A } = setup(12);
  A.startBattle(11);
  app.save.progress.highestLevel = 3;
  A.act('cardgo');
  assert.equal(app.battle, null);
});

test('boss win on the first clear: world result, next level unlocked, Next world goes through the card', () => {
  const { app, log, A } = setup(10);
  app.battle = { status: 'won', levelIndex: 10 };
  A.finishBattle();
  assert.equal(app.battle, null);
  assert.equal(app.screen, 'result');
  assert.equal(app.result.kind, 'world');
  assert.equal(app.save.progress.highestLevel, 11);
  assert.equal(app.sel.level, 11);
  assert.equal(log.persists, 1);
  const coins = app.save.coins;
  A.act('next');
  assert.equal(app.screen, 'card');
  assert.equal(app.card.levelIndex, 11);
  assert.equal(app.save.coins, coins); // the reward was paid once
});

test('replaying an old boss is a normal level result; Next level only when the level is unlocked', () => {
  const { app, A } = setup(12);
  app.battle = { status: 'won', levelIndex: 10 };
  A.finishBattle();
  assert.equal(app.result.kind, 'level');
  assert.equal(app.save.progress.highestLevel, 12); // never lowered
  A.act('next');
  assert.equal(app.card.levelIndex, 11);
});

test('Next never starts a locked level', () => {
  const { app, A } = setup(12);
  app.screen = 'result';
  app.result = { won: true, kind: 'level', levelIndex: 12, t0: 0 };
  A.act('next');
  assert.equal(app.screen, 'hub');
  assert.equal(app.battle, null);
});

test('level 75: The End, progress.complete, no Next, every level replayable afterwards', () => {
  const { app, A } = setup(75);
  app.battle = { status: 'won', levelIndex: 75 };
  A.finishBattle();
  assert.equal(app.result.kind, 'end');
  assert.equal(app.save.progress.complete, true);
  assert.equal(app.save.progress.highestLevel, 75);
  A.act('next');
  assert.equal(app.screen, 'hub');
  A.startBattle(1);
  assert.equal(app.screen, 'card');
  assert.equal(flow.nextPlayable(app.save, 75), null);
});

test('a defeat records the death and retry skips the title card', () => {
  const { app, A } = setup(12);
  app.battle = { status: 'lost', levelIndex: 11 };
  A.finishBattle();
  assert.equal(app.result.won, false);
  assert.equal(app.result.deaths, 1);
  A.act('retry');
  assert.equal(app.screen, 'battle');
  assert.equal(app.battle.levelIndex, 11);
});

test('the reward chest sound and the confirm guard restart when the chest opens', () => {
  const { app, log, A } = setup(1);
  app.battle = { status: 'won', levelIndex: 1 };
  A.finishBattle();
  app.clock = 10;
  A.tick();
  assert.ok(log.sfx.includes('chest'));
  assert.equal(app.result.doneSeen, true);
  assert.equal(app.enteredAt, 10);
});

test('a blurred window holds the title card; focus resumes its timer; a click still starts it', () => {
  const { app, A } = setup(12);
  app.clock = 5;
  A.startBattle(6);
  app.clock = 6;
  A.holdCard(); // window lost focus
  app.clock = 5 + flow.CARD_TIME + 10;
  A.tick();
  assert.equal(app.screen, 'card', 'no auto-start while held');
  A.releaseCard(); // focus is back: the card gets the time it still had (0.8 s)
  app.clock += 0.5;
  A.tick();
  assert.equal(app.screen, 'card');
  app.clock += 0.4;
  A.tick();
  assert.equal(app.screen, 'battle');
  assert.equal(app.battle.levelIndex, 6);

  const b = setup(12);
  b.app.clock = 1;
  b.A.startBattle(6);
  b.A.holdCard();
  b.A.act('cardgo'); // a click starts it even while held
  assert.equal(b.app.screen, 'battle');
  b.A.holdCard(); // no card: harmless
  b.A.releaseCard();
});
