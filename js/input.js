'use strict';
// Pure key -> input mapping. Works on event.code only (never event.key), so a Russian or any other
// keyboard layout gives the same controls. No DOM, loadable in Node.
(function (root) {
  const SH = (root.SH = root.SH || {});

  const LEFT = ['ArrowLeft', 'KeyA'];
  const RIGHT = ['ArrowRight', 'KeyD'];
  const JUMP = ['Space', 'ArrowUp', 'KeyW'];
  const ATTACK = ['KeyJ'];
  const DASH = ['KeyK'];
  const SPECIAL = ['KeyL'];
  const DOWN = ['ArrowDown', 'KeyS']; // Down+Jump drops through a one-way platform
  const GAME_CODES = new Set([...LEFT, ...RIGHT, ...DOWN, ...JUMP, ...ATTACK, ...DASH, ...SPECIAL]);

  const MENU = {
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    Enter: 'confirm',
    NumpadEnter: 'confirm',
    Space: 'confirm',
    Escape: 'back',
  };

  const anyOf = (set, codes) => codes.some((c) => set.has(c));

  // down: codes currently held. pressed: codes that went down since the last simulation step.
  // Jump needs a fresh press (holding Space does not bunny-hop); the others also fire while held,
  // which is harmless because combat enforces their cooldowns. Opposing directions cancel out.
  // `down` is present (true) only while its key is held.
  function inputFromKeys(down, pressed) {
    const held = (codes) => anyOf(down, codes) || anyOf(pressed, codes);
    const l = anyOf(down, LEFT);
    const r = anyOf(down, RIGHT);
    const keys = {
      left: l && !r,
      right: r && !l,
      jump: anyOf(pressed, JUMP),
      attack: held(ATTACK),
      dash: held(DASH),
      special: held(SPECIAL),
    };
    if (held(DOWN)) keys.down = true;
    return keys;
  }

  function isGameCode(code) {
    return GAME_CODES.has(code);
  }

  function menuAction(code) {
    return Object.prototype.hasOwnProperty.call(MENU, code) ? MENU[code] : null;
  }

  SH.input = { inputFromKeys, isGameCode, menuAction };
  if (typeof module !== 'undefined') module.exports = SH.input;
})(typeof globalThis !== 'undefined' ? globalThis : this);
