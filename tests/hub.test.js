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
    sel: { world: 1, level },
    pages: { weapons: 0, stones: 0, skins: 0 },
    clock: 10,
    card: null,
    result: null,
    toast: null,
  };
}

test('the map: 15 chips and 5 level nodes stay on screen and clear of the play button, in every world', () => {
  for (let world = 1; world <= 15; world++) {
    const app = appFor(75, (world - 1) * 5 + 1);
    const items = hub.build(app).items;
    const chips = items.filter((it) => /^world:\d+$/.test(it.id));
    const nodes = items.filter((it) => /^level:\d+$/.test(it.id));
    assert.equal(chips.length, 15);
    assert.equal(nodes.length, 5);
    for (const it of [...chips, ...nodes]) {
      assert.ok(inside(it.rect), `${it.id} inside the screen`);
      assert.equal(overlap(it.rect, PLAY), false, `${it.id} clear of the play button`);
    }
    const play = items.find((it) => it.id === 'play');
    assert.deepEqual(play.rect, PLAY);
    for (const a of [...chips, ...nodes]) {
      for (const b of [...chips, ...nodes]) assert.ok(a === b || !overlap(a.rect, b.rect), `${a.id} / ${b.id}`);
    }
    for (const it of items) assert.equal(overlap(it.rect, PLAY) && it.id !== 'play', false, it.id);
  }
});

test('world chips: enabled iff unlocked, locked ones carry the why text and the keyboard can reach them', () => {
  const app = appFor(7, 7);
  const items = hub.build(app).items;
  for (let w = 1; w <= 15; w++) {
    const chip = items.find((it) => it.id === `world:${w}`);
    assert.equal(chip.enabled, flow.isWorldUnlocked(app.save, w));
    assert.equal(ui.isFocusable(chip), true);
    if (!chip.enabled) assert.equal(chip.why, `Beat the World ${w - 1} boss first`);
  }
  assert.equal(ui.navigate(items, 'world:2', 'right'), 'world:3'); // onto the locked chip
});

test('the card screen is one full-screen item and the result of The End offers only the map', () => {
  const app = appFor(75, 75);
  app.screen = 'card';
  app.card = { levelIndex: 71, t0: 9 };
  const card = screens.build(app);
  assert.deepEqual(card.items.map((it) => it.id), ['cardgo']);
  assert.deepEqual(card.items[0].rect, { x: 0, y: 0, w: ui.W, h: ui.H });
  app.screen = 'result';
  app.result = { won: true, kind: 'end', levelIndex: 75, coins: 1, item: null, t0: 0 };
  app.clock = 20;
  const end = screens.build(app);
  assert.deepEqual(end.items.map((it) => [it.id, it.label]), [['hub', 'Back to the map']]);
  app.result.kind = 'world';
  app.result.levelIndex = 70;
  app.save.progress.highestLevel = 75;
  assert.equal(screens.build(app).items[0].label, 'Next world');
});

test('backdropWorld follows the card, the result or the selected level', () => {
  const app = appFor(75, 12);
  assert.equal(screens.backdropWorld(app), 3);
  app.screen = 'card';
  app.card = { levelIndex: 71, t0: 0 };
  assert.equal(screens.backdropWorld(app), 15);
});
