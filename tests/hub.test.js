'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const hub = require('../js/hub.js');
const screens = require('../js/screens.js');
const ui = require('../js/ui.js');
const save = require('../js/save.js');
const flow = require('../js/flow.js');

const PLAY = { x: 940, y: 536, w: 260, h: 84 };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (r) => r.x >= 0 && r.y >= 0 && r.x + r.w <= ui.W && r.y + r.h <= ui.H;

function appFor(highest, level) {
  const s = save.defaultSave();
  s.progress.highestLevel = highest;
  return {
    screen: 'hub',
    save: s,
    hubTab: 'map',
    sel: { level },
    pages: { weapons: 0, stones: 0, skins: 0 },
    clock: 10,
    card: null,
    result: null,
    toast: null,
  };
}

test('the map: 15 level tiles stay on screen and clear of each other and of the play button', () => {
  for (let level = 1; level <= 15; level++) {
    const items = hub.build(appFor(15, level)).items;
    const tiles = items.filter((it) => /^level:\d+$/.test(it.id));
    assert.equal(tiles.length, 15);
    assert.equal(items.filter((it) => /^world:/.test(it.id)).length, 0);
    for (const it of tiles) {
      assert.ok(inside(it.rect), `${it.id} inside the screen`);
      assert.equal(overlap(it.rect, PLAY), false, `${it.id} clear of the play button`);
      for (const other of tiles) assert.ok(it === other || !overlap(it.rect, other.rect), `${it.id} / ${other.id}`);
    }
    const play = items.find((it) => it.id === 'play');
    assert.deepEqual(play.rect, PLAY);
    assert.equal(play.label, `Play level ${level}`);
  }
});

test('level tiles: enabled iff unlocked, locked ones say why and the keyboard can reach them', () => {
  const items = hub.build(appFor(7, 7)).items;
  for (let n = 1; n <= 15; n++) {
    const tile = items.find((it) => it.id === `level:${n}`);
    assert.equal(tile.enabled, n <= 7);
    assert.equal(ui.isFocusable(tile), true);
    if (!tile.enabled) assert.equal(tile.why, `Beat level ${n - 1} first`);
  }
  assert.equal(ui.navigate(items, 'level:7', 'right'), 'level:8'); // onto the locked tile
  assert.equal(ui.navigate(items, 'level:2', 'down'), 'level:7');
});

test('the card screen is one full-screen item and the result of The End offers only the map', () => {
  const app = appFor(15, 15);
  app.screen = 'card';
  app.card = { levelIndex: 15, t0: 9, phase: 'climb' };
  const card = screens.build(app);
  assert.deepEqual(card.items.map((it) => it.id), ['cardgo']);
  assert.deepEqual(card.items[0].rect, { x: 0, y: 0, w: ui.W, h: ui.H });
  app.screen = 'result';
  app.result = { won: true, kind: 'end', levelIndex: 15, coins: 1, item: null, t0: 0 };
  app.clock = 20;
  const end = screens.build(app);
  assert.deepEqual(end.items.map((it) => [it.id, it.label]), [['hub', 'Back to the map']]);
  app.result.kind = 'world';
  app.result.levelIndex = 14;
  assert.equal(screens.build(app).items[0].label, 'Next level');
});

test('backdropWorld follows the card, the result or the selected level', () => {
  const app = appFor(15, 3);
  assert.equal(screens.backdropWorld(app), 3);
  app.screen = 'card';
  app.card = { levelIndex: 12, t0: 0 };
  assert.equal(screens.backdropWorld(app), 12);
});

// What a screen writes: every fillText of its decor.
function words(app) {
  const out = [];
  const ctx = new Proxy(
    {},
    {
      get(t, name) {
        if (name === 'createLinearGradient' || name === 'createRadialGradient') return () => ({ addColorStop() {} });
        if (name in t) return t[name];
        return (...args) => name === 'fillText' && out.push(args[0]);
      },
      set(t, name, v) {
        t[name] = v;
        return true;
      },
    }
  );
  screens.build(app).decor(ctx, 1);
  return out.join(' | ');
}

test('the level card says what to do, the boss card names the boss', () => {
  const app = appFor(15, 3);
  app.screen = 'card';
  app.card = { levelIndex: 3, t0: 9, phase: 'climb' };
  const climb = words(app);
  assert.match(climb, /LEVEL 3/);
  assert.match(climb, /Ember Caves/);
  assert.match(climb, /lift down and hit the lever/);
  app.card = { levelIndex: 3, t0: 9, phase: 'boss', coins: 12 };
  const boss = words(app);
  assert.match(boss, /The door is open!/);
  assert.match(boss, /Magma Golem/);
  assert.match(boss, /\+12 coins/);
});

test('a level whose climb is done says "Back to the boss" on the map and on its card', () => {
  const app = appFor(7, 3);
  app.climbed = { 3: true };
  const map = hub.build(app);
  assert.equal(map.items.find((it) => it.id === 'play').label, 'Back to the boss');
  assert.match(words(app), /climb is done/i);
  app.sel.level = 4;
  assert.equal(hub.build(app).items.find((it) => it.id === 'play').label, 'Play level 4');
  app.screen = 'card';
  app.card = { levelIndex: 3, t0: 9, phase: 'boss', coins: 0, again: true };
  const card = words(app);
  assert.match(card, /Back to the boss!/);
  assert.doesNotMatch(card, /door is open|coins from the climb/);
});

test('the defeat screen: the way back to the boss, and a tip that fits what the player has', () => {
  const app = appFor(1, 1);
  app.screen = 'result';
  app.result = { won: false, levelIndex: 1, deaths: 1, t0: 0 };
  const fresh = words(app);
  assert.match(fresh, /Play on the map goes right back to the boss/);
  assert.doesNotMatch(fresh, /replay|spend your coins/i, 'nothing to replay or buy yet');
  assert.match(fresh, /flashes red/);
  app.save.coins = 5000;
  assert.match(words(app), /spend your coins/i);
  assert.doesNotMatch(words(app), /replay/i);
  app.save.progress.highestLevel = 2;
  assert.match(words(app), /replay levels/i);
});

test('pausing a climb warns that quitting starts it over; the boss pause does not', () => {
  const app = appFor(15, 1);
  app.screen = 'battle';
  app.paused = true;
  const quit = () => screens.build(app).items.find((it) => it.id === 'quit').label;
  app.battle = { map: {} };
  assert.equal(quit(), 'Quit (climb starts over)');
  app.battle = { map: null };
  assert.equal(quit(), 'Quit to hub');
});
