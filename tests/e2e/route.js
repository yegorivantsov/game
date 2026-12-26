'use strict';
// A play-through of a level's climb as the key inputs of every simulation step, found with the real engine: a breadth-first
// search over tools/reach.js's everyday moves until the hero walks through the open door. Each move starts exactly where
// the one before it ended, so feeding these inputs to the game replays the climb frame by frame. Enemies are left out.
// Only for maps without lifts or other moving state: it has no move that waits for a platform, and it tells places apart
// by the hero's position and the objective alone. It returns null for levels that need a lift or a mover.
const combat = require('../../js/combat.js');
const reach = require('../../tools/reach.js');

const copy = (b) => structuredClone(b);

// Runs `script` on b and returns how it ended, recording the inputs given to the engine.
function record(b, script) {
  const step = combat.stepBattle;
  const inputs = [];
  combat.stepBattle = (battle, input, dt) => {
    inputs.push({ left: !!input.left, right: !!input.right, jump: !!input.jump, down: !!input.down });
    step(battle, input, dt);
  };
  try {
    const doorX = b.map.objects.find((o) => o.kind === 'door').x;
    return { end: reach.run(b, script, doorX, () => {}), inputs };
  } finally {
    combat.stepBattle = step;
  }
}

// opts = createBattle options with a map. -> [{inputs: [...], at: {x, y, done}}] one entry per move, or null.
function climbRoute(opts) {
  const start = combat.createBattle(opts);
  start.enemies = [];
  const key = (b) => `${Math.floor(b.hero.x / 16)},${Math.round(b.hero.y)},${b.objective.done},${b.objective.held}`;
  const seen = new Set([key(start)]);
  const queue = [{ b: start, path: [] }];
  for (let head = 0; head < queue.length; head++) {
    const { b, path } = queue[head];
    for (const script of reach.SCRIPTS) {
      const next = copy(b);
      const { end, inputs } = record(next, script);
      const through = next.status === 'through';
      if (!through && end !== 'stand') continue;
      const move = { inputs, at: { x: next.hero.x, y: next.hero.y, done: next.objective.done } };
      if (through) return [...path, move];
      if (!seen.has(key(next))) {
        seen.add(key(next));
        queue.push({ b: next, path: [...path, move] });
      }
    }
  }
  return null;
}

module.exports = { climbRoute };
