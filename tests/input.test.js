'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const input = require('../js/input.js');

const set = (...codes) => new Set(codes);
const NONE = { left: false, right: false, jump: false, attack: false, dash: false, special: false };

test('empty sets give an all-false Input', () => {
  assert.deepEqual(input.inputFromKeys(set(), set()), NONE);
});

test('KeyA and ArrowLeft both -> left; KeyD and ArrowRight both -> right', () => {
  assert.equal(input.inputFromKeys(set('KeyA'), set()).left, true);
  assert.equal(input.inputFromKeys(set('ArrowLeft'), set()).left, true);
  assert.equal(input.inputFromKeys(set('KeyD'), set()).right, true);
  assert.equal(input.inputFromKeys(set('ArrowRight'), set()).right, true);
});

test('Arrow and WASD held together still move one way', () => {
  const i = input.inputFromKeys(set('ArrowLeft', 'KeyA'), set());
  assert.equal(i.left, true);
  assert.equal(i.right, false);
});

test('left and right held together -> neither (any mix of keys)', () => {
  for (const codes of [
    ['ArrowLeft', 'ArrowRight'],
    ['KeyA', 'KeyD'],
    ['KeyA', 'ArrowRight'],
    ['ArrowLeft', 'KeyD'],
    ['ArrowLeft', 'KeyA', 'ArrowRight'],
  ]) {
    const i = input.inputFromKeys(set(...codes), set());
    assert.equal(i.left, false, codes.join('+'));
    assert.equal(i.right, false, codes.join('+'));
  }
});

test('jump needs a fresh press: pressed Space -> true, merely held Space -> false', () => {
  assert.equal(input.inputFromKeys(set('Space'), set('Space')).jump, true);
  assert.equal(input.inputFromKeys(set('Space'), set()).jump, false);
  assert.equal(input.inputFromKeys(set(), set()).jump, false);
});

test('ArrowUp and KeyW jump on a fresh press only, also with Down held (drop through)', () => {
  for (const code of ['ArrowUp', 'KeyW']) {
    assert.equal(input.inputFromKeys(set(code), set(code)).jump, true, code);
    assert.equal(input.inputFromKeys(set(code), set()).jump, false, code);
    const drop = input.inputFromKeys(set('ArrowDown', code), set(code));
    assert.deepEqual([drop.down, drop.jump], [true, true], code);
  }
});

test('attack, dash and special fire from KeyJ, KeyK and KeyL', () => {
  const i = input.inputFromKeys(set('KeyJ', 'KeyK', 'KeyL'), set());
  assert.equal(i.attack, true);
  assert.equal(i.dash, true);
  assert.equal(i.special, true);
  assert.equal(input.inputFromKeys(set(), set('KeyJ')).attack, true); // a tap between two steps still counts
});

test('unmapped codes are ignored', () => {
  assert.deepEqual(input.inputFromKeys(set('KeyQ', 'Enter', 'F5', 'Digit1'), set('KeyQ', 'Escape')), NONE);
});

test('Cyrillic layout: only codes matter, so KeyJ (typed as "о") still attacks', () => {
  // A keydown on a Russian layout has {code:'KeyJ', key:'о'}; main.js stores ev.code only.
  const ev = { code: 'KeyJ', key: 'о' };
  assert.equal(input.inputFromKeys(set(ev.code), set()).attack, true);
  assert.equal(input.isGameCode(ev.code), true);
});

test('does not mutate its arguments', () => {
  const down = set('KeyA', 'Space');
  const pressed = set('Space');
  input.inputFromKeys(down, pressed);
  assert.deepEqual([...down], ['KeyA', 'Space']);
  assert.deepEqual([...pressed], ['Space']);
});

test('isGameCode covers exactly the battle keys', () => {
  for (const c of ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'Space', 'ArrowUp', 'KeyW', 'KeyJ', 'KeyK', 'KeyL']) {
    assert.equal(input.isGameCode(c), true, c);
  }
  for (const c of ['KeyM', 'Enter', 'Escape', 'KeyQ']) assert.equal(input.isGameCode(c), false, c);
});

test('menuAction maps keys to menu moves', () => {
  assert.equal(input.menuAction('ArrowUp'), 'up');
  assert.equal(input.menuAction('KeyW'), 'up');
  assert.equal(input.menuAction('ArrowDown'), 'down');
  assert.equal(input.menuAction('KeyS'), 'down');
  assert.equal(input.menuAction('ArrowLeft'), 'left');
  assert.equal(input.menuAction('KeyA'), 'left');
  assert.equal(input.menuAction('ArrowRight'), 'right');
  assert.equal(input.menuAction('KeyD'), 'right');
  assert.equal(input.menuAction('Enter'), 'confirm');
  assert.equal(input.menuAction('NumpadEnter'), 'confirm');
  assert.equal(input.menuAction('Space'), 'confirm');
  assert.equal(input.menuAction('Escape'), 'back');
  assert.equal(input.menuAction('KeyQ'), null);
});
