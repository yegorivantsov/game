'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const audio = require('../js/audio.js');

function fakeParam() {
  return {
    value: 0,
    setValueAtTime() {},
    exponentialRampToValueAtTime() {},
    linearRampToValueAtTime() {},
  };
}

// A context that records everything created from it.
function fakeContext(opts) {
  const o = opts || {};
  const ctx = {
    state: o.state || 'running',
    currentTime: 0,
    sampleRate: 8000,
    destination: { name: 'destination' },
    oscillators: [],
    gains: [],
    sources: [],
    resumed: 0,
    resume() {
      ctx.resumed += 1;
      if (o.resumeThrows) throw new Error('resume blocked');
      ctx.state = 'running';
      return undefined;
    },
    createOscillator() {
      if (o.oscThrows) throw new Error('no oscillator');
      const osc = {
        type: 'sine',
        frequency: fakeParam(),
        started: 0,
        stopped: 0,
        connect() {},
        start() {
          if (o.startThrows) throw new Error('start failed');
          osc.started += 1;
        },
        stop() {
          osc.stopped += 1;
        },
      };
      ctx.oscillators.push(osc);
      return osc;
    },
    createGain() {
      const g = { gain: fakeParam(), connect() {} };
      ctx.gains.push(g);
      return g;
    },
    createBuffer(channels, length) {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    },
    createBufferSource() {
      const s = {
        buffer: null,
        started: 0,
        connect() {},
        start() {
          s.started += 1;
        },
        stop() {},
      };
      ctx.sources.push(s);
      return s;
    },
  };
  return ctx;
}

function fakeTimers() {
  let nextId = 1;
  const pending = new Map();
  return {
    setTimeout(fn) {
      const id = nextId++;
      pending.set(id, fn);
      return id;
    },
    clearTimeout(id) {
      pending.delete(id);
    },
    pending: () => pending.size,
    // Fire every currently pending timer once (timers they schedule stay pending).
    fire() {
      const fns = [...pending.values()];
      pending.clear();
      for (const fn of fns) fn();
    },
  };
}

function setup(ctxOpts) {
  const ctx = fakeContext(ctxOpts);
  const timers = fakeTimers();
  let made = 0;
  const a = audio.createAudio(
    () => {
      made += 1;
      return ctx;
    },
    timers,
  );
  return { a, ctx, timers, made: () => made };
}

const nodes = (ctx) => ctx.oscillators.length + ctx.gains.length + ctx.sources.length;

test('sfx before unlock creates no context and no nodes', () => {
  const { a, ctx, made } = setup();
  a.sfx('hit');
  a.music('battle');
  a.handleEvents([{ type: 'hit' }]);
  assert.equal(made(), 0);
  assert.equal(nodes(ctx), 0);
});

test('unlock then sfx("hit") creates and starts an oscillator', () => {
  const { a, ctx } = setup();
  a.unlock();
  a.sfx('hit');
  assert.ok(ctx.oscillators.length >= 1);
  assert.ok(ctx.oscillators.every((o) => o.started === 1));
});

test('unlock only creates the context once', () => {
  const { a, made } = setup();
  a.unlock();
  a.unlock();
  assert.equal(made(), 1);
});

test('unlock resumes a suspended context', () => {
  const { a, ctx } = setup({ state: 'suspended' });
  a.unlock();
  assert.equal(ctx.resumed, 1);
  assert.equal(ctx.state, 'running');
});

test('unlock resumes a context that became suspended again', () => {
  const { a, ctx } = setup();
  a.unlock();
  ctx.state = 'suspended';
  a.unlock();
  assert.equal(ctx.resumed, 1);
});

test('a throwing resume does not propagate', () => {
  const { a } = setup({ state: 'suspended', resumeThrows: true });
  assert.doesNotThrow(() => a.unlock());
  assert.doesNotThrow(() => a.sfx('hit'));
});

test('a context without resume does not throw', () => {
  const ctx = fakeContext({ state: 'suspended' });
  delete ctx.resume;
  const a = audio.createAudio(() => ctx, fakeTimers());
  assert.doesNotThrow(() => a.unlock());
});

test('every sfx type plays at least one sound after unlock', () => {
  const types = [
    'hit',
    'hurt',
    'dash',
    'special',
    'telegraph',
    'enemyDead',
    'coin',
    'chest',
    'win',
    'lose',
    'phase',
    'crystal',
    'button',
    'lever',
    'placed',
    'doorOpen',
    'checkpoint',
    'spring',
    'crumble',
    'hazard',
    'respawn',
  ];
  for (const type of types) {
    const { a, ctx } = setup();
    a.unlock();
    a.sfx(type);
    assert.ok(ctx.oscillators.length + ctx.sources.length >= 1, type);
  }
});

test('unknown sfx type is ignored', () => {
  const { a, ctx } = setup();
  a.unlock();
  const before = nodes(ctx);
  assert.doesNotThrow(() => a.sfx('nope'));
  assert.equal(nodes(ctx), before);
});

test('muted creates no nodes for sfx', () => {
  const { a, ctx } = setup();
  a.unlock();
  a.setMuted(true);
  assert.equal(a.muted, true);
  const before = nodes(ctx);
  a.sfx('hit');
  a.handleEvents([{ type: 'win' }]);
  assert.equal(nodes(ctx), before);
  a.setMuted(false);
  assert.equal(a.muted, false);
  a.sfx('hit');
  assert.ok(nodes(ctx) > before);
});

test('makeContext throwing or returning null makes everything a silent no-op', () => {
  for (const make of [
    () => {
      throw new Error('no audio');
    },
    () => null,
  ]) {
    const timers = fakeTimers();
    const a = audio.createAudio(make, timers);
    assert.doesNotThrow(() => {
      a.unlock();
      a.sfx('hit');
      a.music('boss');
      a.music(null);
      a.setMuted(true);
      a.setMuted(false);
      a.handleEvents([{ type: 'hit' }, { type: 'win' }]);
    });
    assert.equal(timers.pending(), 0);
  }
});

test('handleEvents maps combat events to the sfx of the same name', () => {
  const { a, ctx } = setup();
  a.unlock();
  const seen = [];
  for (const type of ['hit', 'hurt', 'dash', 'special', 'telegraph', 'enemyDead', 'phase', 'win', 'lose']) {
    const before = ctx.oscillators.length + ctx.sources.length;
    a.handleEvents([{ type, x: 1, y: 2 }]);
    seen.push(ctx.oscillators.length + ctx.sources.length > before);
  }
  assert.ok(seen.every(Boolean));
});

test('handleEvents ignores unknown event types and bad input', () => {
  const { a, ctx } = setup();
  a.unlock();
  const before = nodes(ctx);
  assert.doesNotThrow(() => a.handleEvents([{ type: 'mystery' }, null, {}]));
  assert.doesNotThrow(() => a.handleEvents(undefined));
  assert.equal(nodes(ctx), before);
});

test('errors thrown while scheduling never propagate', () => {
  for (const opts of [{ startThrows: true }, { oscThrows: true }]) {
    const { a } = setup(opts);
    a.unlock();
    assert.doesNotThrow(() => {
      a.sfx('hit');
      a.sfx('win');
      a.music('boss');
    });
  }
});

test('music schedules notes ahead and keeps a single loop timer', () => {
  const { a, ctx, timers } = setup();
  a.unlock();
  a.music('battle');
  assert.ok(ctx.oscillators.length > 0);
  assert.equal(timers.pending(), 1);
  ctx.currentTime += 0.3;
  timers.fire();
  assert.equal(timers.pending(), 1);
});

test('music(sameTrack) twice does not start a second loop', () => {
  const { a, ctx, timers } = setup();
  a.unlock();
  a.music('battle');
  const count = ctx.oscillators.length;
  a.music('battle');
  assert.equal(timers.pending(), 1);
  assert.equal(ctx.oscillators.length, count);
});

test('music before unlock starts once unlocked', () => {
  const { a, ctx, timers } = setup();
  a.music('menu');
  assert.equal(timers.pending(), 0);
  a.unlock();
  assert.ok(ctx.oscillators.length > 0);
  assert.equal(timers.pending(), 1);
});

test('music("boss") after music("battle") stops the previous loop', () => {
  const { a, ctx, timers } = setup();
  a.unlock();
  a.music('battle');
  const battleTimer = timers.pending();
  a.music('boss');
  assert.equal(battleTimer, 1);
  assert.equal(timers.pending(), 1); // old timer cleared, new one armed
  // The old loop must not keep scheduling: firing only drives the boss loop.
  const before = ctx.oscillators.length;
  ctx.currentTime += 0.3;
  timers.fire();
  assert.ok(ctx.oscillators.length >= before);
  assert.equal(timers.pending(), 1);
});

test('boss track is faster than battle track', () => {
  const run = (track) => {
    const { a, ctx, timers } = setup();
    a.unlock();
    a.music(track);
    for (let i = 0; i < 20; i++) {
      ctx.currentTime += 0.1;
      timers.fire();
    }
    return ctx.oscillators.length;
  };
  assert.ok(run('boss') > run('battle'));
});

test('music(null) stops the loop and clears the timer', () => {
  const { a, ctx, timers } = setup();
  a.unlock();
  a.music('menu');
  a.music(null);
  assert.equal(timers.pending(), 0);
  const before = ctx.oscillators.length;
  ctx.currentTime += 5;
  timers.fire();
  assert.equal(ctx.oscillators.length, before);
});

test('setMuted(true) silences playing music; setMuted(false) resumes the track', () => {
  const { a, ctx, timers } = setup();
  a.unlock();
  a.music('battle');
  a.setMuted(true);
  assert.equal(timers.pending(), 0);
  const before = ctx.oscillators.length;
  ctx.currentTime += 5;
  timers.fire();
  assert.equal(ctx.oscillators.length, before);
  a.setMuted(false);
  assert.equal(timers.pending(), 1);
  assert.ok(ctx.oscillators.length > before);
});

test('music(track) while muted does not schedule, but plays after unmuting', () => {
  const { a, ctx, timers } = setup();
  a.unlock();
  a.setMuted(true);
  a.music('menu');
  assert.equal(timers.pending(), 0);
  assert.equal(ctx.oscillators.length, 0);
  a.setMuted(false);
  assert.equal(timers.pending(), 1);
  assert.ok(ctx.oscillators.length > 0);
});

test('master volume stays modest', () => {
  const { a, ctx } = setup();
  a.unlock();
  const masters = ctx.gains.filter((g) => g.gain.value > 0);
  assert.ok(masters.length >= 1);
  assert.ok(masters.every((g) => g.gain.value <= 0.35));
});

test('a long gap between ticks does not flood the scheduler', () => {
  const { a, ctx, timers } = setup();
  a.unlock();
  a.music('battle');
  const before = ctx.oscillators.length;
  ctx.currentTime += 600; // tab was hidden for ten minutes
  timers.fire();
  assert.ok(ctx.oscillators.length - before < 40);
});
