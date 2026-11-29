'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ui = require('../js/ui.js');

const btn = (id, x, y, enabled) => ({ id, rect: { x, y, w: 100, h: 50 }, label: id, enabled: enabled !== false });

// a 3-wide row on top, one wide button below
const grid = () => [btn('a', 0, 0), btn('b', 200, 0), btn('c', 400, 0), btn('d', 200, 200)];

test('hitTest finds the topmost item under the pointer, none outside', () => {
  const items = [btn('under', 0, 0), btn('over', 50, 0)];
  assert.equal(ui.hitTest(items, 75, 25).id, 'over');
  assert.equal(ui.hitTest(items, 10, 25).id, 'under');
  assert.equal(ui.hitTest(items, 500, 500), null);
});

test('hitTest still returns disabled items but skips passive ones', () => {
  const items = [btn('off', 0, 0, false), Object.assign(btn('label', 0, 100), { passive: true })];
  assert.equal(ui.hitTest(items, 10, 10).id, 'off');
  assert.equal(ui.hitTest(items, 10, 110), null);
});

test('navigate moves to the nearest item in each direction', () => {
  const items = grid();
  assert.equal(ui.navigate(items, 'a', 'right'), 'b');
  assert.equal(ui.navigate(items, 'b', 'right'), 'c');
  assert.equal(ui.navigate(items, 'c', 'left'), 'b');
  assert.equal(ui.navigate(items, 'b', 'down'), 'd');
  assert.equal(ui.navigate(items, 'd', 'up'), 'b');
});

test('navigate wraps around at the edges', () => {
  const items = grid();
  assert.equal(ui.navigate(items, 'c', 'right'), 'a');
  assert.equal(ui.navigate(items, 'a', 'left'), 'c');
  assert.equal(ui.navigate(items, 'd', 'down'), 'b');
});

test('navigate skips disabled and passive items and recovers from a bad focus id', () => {
  const items = [btn('a', 0, 0), btn('b', 200, 0, false), btn('c', 400, 0), Object.assign(btn('p', 600, 0), { passive: true })];
  assert.equal(ui.navigate(items, 'a', 'right'), 'c');
  assert.equal(ui.navigate(items, 'gone', 'right'), 'a');
  assert.equal(ui.navigate(items, 'b', 'right'), 'a'); // focus on a disabled item snaps to the first focusable
  assert.equal(ui.navigate([btn('x', 0, 0, false)], 'x', 'down'), null);
  assert.equal(ui.navigate([btn('only', 0, 0)], 'only', 'down'), 'only');
});

test('pageSlice clamps the page and reports the page count', () => {
  const list = [1, 2, 3, 4, 5];
  assert.deepEqual(ui.pageSlice(list, 0, 2), { items: [1, 2], page: 0, pages: 3 });
  assert.deepEqual(ui.pageSlice(list, 2, 2), { items: [5], page: 2, pages: 3 });
  assert.deepEqual(ui.pageSlice(list, 9, 2), { items: [5], page: 2, pages: 3 });
  assert.deepEqual(ui.pageSlice(list, -3, 2).items, [1, 2]);
  assert.deepEqual(ui.pageSlice([], 4, 2), { items: [], page: 0, pages: 1 });
});

test('revealStage runs shake -> burst -> shown', () => {
  assert.equal(ui.revealStage(0).stage, 'shake');
  assert.equal(ui.revealStage(ui.SHAKE_TIME - 0.01).stage, 'shake');
  assert.equal(ui.revealStage(ui.SHAKE_TIME + 0.01).stage, 'burst');
  assert.equal(ui.revealStage(ui.SHAKE_TIME + ui.BURST_TIME + 0.01).stage, 'shown');
  assert.equal(ui.revealStage(99).k, 1);
});
