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
    sel: { level: 1, weapon: null },
    pages: { weapons: 0, stones: 0, skins: 0 },
    toast: null,
    battle: null,
    paused: false,
    acc: 0,
    clock: 0,
    enteredAt: 0,
    battleClock: 0,
    camera: null,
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
    audio: { sfx: (n) => log.sfx.push(n) },
    rng: () => 0.5,
  };
  Object.assign(app, extra);
  return { app, log, A: actions.create(env) };
}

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

test('Enter on a locked tile toasts its why and changes nothing (activate)', () => {
  const { app, log, A } = setup(7);
  app.sel.level = 7;
  A.activate({ id: 'level:9', enabled: false, why: 'Beat level 8 first' });
  assert.equal(app.sel.level, 7);
  assert.equal(app.screen, 'hub');
  assert.equal(log.toasts.at(-1), 'Beat level 8 first');
});

test('a hand-edited highestLevel can never start a locked or missing level', () => {
  for (const highest of [999, 0, 'x', -1, NaN]) {
    const { app, A } = setup(highest);
    for (const i of [0, 16, 77, 999, -1, 'x', 1.5, null, undefined]) {
      A.startBattle(i);
      A.startBattle(i, 'boss');
      A.beginBattle(i);
      assert.equal(app.battle, null, `highest ${highest}, level ${i}`);
    }
    app.sel.level = 12;
    A.act('play');
    assert.equal(app.screen, highest === 999 ? 'card' : 'hub', `highest ${highest}`);
    assert.equal(app.battle, null);
  }
  const { app, A } = setup(7);
  A.startBattle(8);
  A.beginBattle(8);
  A.beginBattle(8, 'boss');
  assert.equal(app.battle, null);
  assert.equal(app.screen, 'hub');
});

test('a level opens with its title card, which starts the climb by itself after CARD_TIME', () => {
  const { app, A } = setup(12);
  app.clock = 5;
  A.startBattle(6);
  assert.equal(app.screen, 'card');
  assert.deepEqual(app.card, { levelIndex: 6, phase: 'climb', t0: 5 });
  app.clock = 5 + flow.CARD_TIME - 0.05;
  A.tick();
  assert.equal(app.screen, 'card');
  app.clock = 5 + flow.CARD_TIME;
  A.tick();
  assert.equal(app.screen, 'battle');
  assert.equal(app.battle.levelIndex, 6);
  assert.ok(app.battle.map, 'the climb comes first');
  assert.ok(app.camera.x >= 0 && app.camera.y >= 0, 'the camera starts on the hero');
  assert.equal(app.card, null);
});

test('cardgo starts at once, Escape leaves the level card', () => {
  const { app, A } = setup(12);
  A.startBattle(11);
  A.act('cardgo');
  assert.equal(app.screen, 'battle');
  app.battle = null;
  A.startBattle(11);
  A.back();
  assert.equal(app.screen, 'hub');
  assert.equal(app.card, null);
});

test('a card for a level that became locked does not start', () => {
  const { app, A } = setup(12);
  A.startBattle(11);
  app.save.progress.highestLevel = 3;
  A.act('cardgo');
  assert.equal(app.battle, null);
});

// Plays the climb of the selected level to the door: the flag combat would set, with some coins found.
function throughTheDoor(app, A, level, coins) {
  A.startBattle(level);
  A.act('cardgo');
  app.battle.coinsPicked = coins;
  app.battle.status = 'through';
  A.finishBattle();
}

test('through the door: the coins are paid, the boss card shows, then a fresh arena fight at full health', () => {
  const { app, log, A } = setup(3);
  A.startBattle(3);
  A.act('cardgo');
  app.battle.hero.hp = 1; // hurt on the climb
  app.battle.coinsPicked = 5;
  app.battle.status = 'through';
  app.clock = 40;
  A.finishBattle();
  assert.equal(app.screen, 'card');
  const coins = app.save.coins;
  assert.ok(coins > 0);
  assert.deepEqual(app.card, { levelIndex: 3, phase: 'boss', coins, t0: 40 });
  assert.equal(log.persists, 1);
  assert.equal(app.save.progress.highestLevel, 3, 'nothing is unlocked before the boss falls');
  A.back();
  assert.equal(app.screen, 'card', 'Escape does not throw the climb away');
  app.clock = 40 + flow.CARD_TIME;
  A.tick();
  assert.equal(app.screen, 'battle');
  assert.equal(app.battle.map, undefined);
  assert.equal(app.battle.enemies[0].bossId, 'magmaGolem');
  assert.equal(app.battle.hero.hp, app.battle.hero.maxHp);
});

test('boss win on the first clear: world result with both rewards, next level unlocked, Next opens its card', () => {
  const { app, log, A } = setup(10);
  app.battle = { status: 'won', levelIndex: 10 };
  A.finishBattle();
  assert.equal(app.battle, null);
  assert.equal(app.screen, 'result');
  assert.equal(app.result.kind, 'world');
  assert.ok(app.result.item && app.result.chest);
  assert.equal(app.save.progress.highestLevel, 11);
  assert.equal(app.sel.level, 11);
  assert.equal(log.persists, 1);
  const coins = app.save.coins;
  A.act('next');
  assert.equal(app.screen, 'card');
  assert.deepEqual([app.card.levelIndex, app.card.phase], [11, 'climb']);
  assert.equal(app.save.coins, coins); // the reward was paid once
});

test('replaying an old level is a normal level result; Next level only when the level is unlocked', () => {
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

test('level 15: The End, progress.complete, no Next, every level replayable afterwards', () => {
  const { app, A } = setup(15);
  app.battle = { status: 'won', levelIndex: 15 };
  A.finishBattle();
  assert.equal(app.result.kind, 'end');
  assert.equal(app.save.progress.complete, true);
  assert.equal(app.save.progress.highestLevel, 15);
  A.act('next');
  assert.equal(app.screen, 'hub');
  A.startBattle(1);
  assert.equal(app.screen, 'card');
  assert.equal(flow.nextPlayable(app.save, 15), null);
});

test('losing to the boss records the death and Try again goes straight back to the boss', () => {
  const { app, A } = setup(12);
  throughTheDoor(app, A, 11, 0);
  A.act('cardgo');
  app.battle.status = 'lost';
  A.finishBattle();
  assert.equal(app.result.won, false);
  assert.equal(app.result.deaths, 1);
  A.act('retry');
  assert.equal(app.screen, 'battle');
  assert.equal(app.battle.levelIndex, 11);
  assert.equal(app.battle.map, undefined, 'the boss only, not the climb');
  assert.equal(app.battle.hero.hp, app.battle.hero.maxHp);
  assert.equal(app.battle.deaths, 1, 'with mercy');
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
  A.releaseCard(); // focus is back: the card gets the time it still had
  app.clock += flow.CARD_TIME - 1 - 0.2;
  A.tick();
  assert.equal(app.screen, 'card');
  app.clock += 0.3;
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

test('a beaten climb is remembered: after a defeat and the hub, Play goes back to the boss, not up the level again', () => {
  const { app, A } = setup(3);
  app.sel.level = 3;
  throughTheDoor(app, A, 3, 5);
  A.act('cardgo');
  app.battle.status = 'lost';
  A.finishBattle();
  A.act('hub');
  const coins = app.save.coins;
  const owned = JSON.stringify([app.save.weapons, app.save.stones, app.save.skins]);
  A.act('play');
  assert.deepEqual([app.screen, app.card.levelIndex, app.card.phase, app.card.again], ['card', 3, 'boss', true]);
  A.back();
  assert.equal(app.screen, 'hub', 'nothing is lost by leaving this card, so Escape works');
  A.act('play');
  A.act('cardgo');
  assert.equal(app.battle.map, undefined, 'the arena, not the climb');
  A.act('quit'); // from the boss pause
  A.act('play');
  assert.deepEqual([app.card.phase, app.card.again], ['boss', true], 'quitting the boss keeps the climb too');
  assert.equal(app.save.coins, coins, 'nothing is paid twice');
  assert.equal(JSON.stringify([app.save.weapons, app.save.stones, app.save.skins]), owned, 'no chest without a win');

  A.act('cardgo');
  app.battle.status = 'won';
  A.finishBattle();
  A.act('hub');
  app.sel.level = 3;
  A.act('play');
  assert.equal(app.card.phase, 'climb', 'after the win a replay climbs again');
});

test('only the level whose climb is done is skipped', () => {
  const { app, A } = setup(3);
  throughTheDoor(app, A, 3, 0);
  app.screen = 'hub';
  A.startBattle(2);
  assert.equal(app.card.phase, 'climb');
});

test('a card opened while the window is away waits for focus, however it was opened', () => {
  const { app, A } = setup(3);
  A.startBattle(3);
  A.act('cardgo');
  A.holdCard(); // focus lost during the door delay, when there is no card yet
  app.battle.status = 'through';
  app.clock = 20;
  A.finishBattle();
  app.clock = 20 + flow.CARD_TIME + 30;
  A.tick();
  assert.equal(app.screen, 'card', 'the boss fight does not start unseen');
  A.releaseCard();
  app.clock += flow.CARD_TIME - 0.1;
  A.tick();
  assert.equal(app.screen, 'card', 'the whole card time is still to come');
  app.clock += 0.2;
  A.tick();
  assert.equal(app.screen, 'battle');
  // and once the window is back, later cards are not held
  app.battle = null;
  app.screen = 'hub';
  A.startBattle(2);
  app.clock += flow.CARD_TIME;
  A.tick();
  assert.equal(app.screen, 'battle');
});
