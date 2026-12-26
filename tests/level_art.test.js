'use strict';
// The level art: every map char, falling platforms, per-world tiles and readability.
const test = require('node:test');
const assert = require('node:assert/strict');
const art = require('../js/art.js');
const combat = require('../js/combat.js');
const view = require('../js/level_view.js');
const { WORLDS, LEVELS } = require('../js/data.js');

const WORLD_IDS = WORLDS.map((w) => w.id);
const ROSTER = { melee: 'goblin', fast: 'wolf', ranged: 'mushroom' };

const GRADIENT = { addColorStop() {} };

function recordingCtx(log) {
  const target = {};
  return new Proxy(target, {
    get(_, name) {
      if (name === 'createLinearGradient' || name === 'createRadialGradient') return () => GRADIENT;
      if (name in target) return target[name];
      return (...args) => log.push([String(name), ...args]);
    },
    set(_, name, value) {
      target[name] = value;
      log.push(['set ' + String(name), value]);
      return true;
    },
  });
}

const record = (fn) => {
  const log = [];
  fn(recordingCtx(log));
  return log;
};

// The geometry alone: what is drawn where, whatever its colour.
const shapeOf = (log) => JSON.stringify(log.filter((c) => !c[0].startsWith('set ')).map((c) => c.map((v) => (typeof v === 'number' ? Math.round(v) : typeof v === 'object' ? 0 : v))));

const background = (world, cam = { x: 0, y: 0 }, t = 1) => record((ctx) => scenery.draw(ctx, world, cam, t));
const ground = (world, cameraX = 0, t = 1) => record((ctx) => scenery.drawGround(ctx, world, cameraX, t));

// ---------- level art ----------

// A 20 x 12 room with a floor; `put` writes a string into a row (row 0 is the top).
function room(put = []) {
  const rows = Array.from({ length: 10 }, () => '.'.repeat(20)).concat(['#'.repeat(20), '#'.repeat(20)]);
  for (const [row, col, s] of [[9, 1, 'H'], [9, 18, 'D'], [4, 10, 'B'], ...put]) rows[row] = rows[row].slice(0, col) + s + rows[row].slice(col + s.length);
  return rows;
}

const climb = (map, world = 1) => combat.createBattle({ heroId: 'lirel', levelIndex: world, world, seed: 1, map, roster: ROSTER });

const drawn = (b, t = 1) =>
  JSON.stringify(
    record((ctx) => {
      art.resetEffects();
      art.drawBattle(ctx, b, t, { cameraX: 0, cameraY: 0 });
    }),
  );

test('every map char has a visual', () => {
  const plain = drawn(climb(room()));
  // each char that is not air, in a place where it parses
  const cases = {
    '#': [[[8, 6, '#']]],
    '=': [[[7, 5, '==']]],
    '~': [[[7, 5, '~~']]],
    '-': [[[7, 5, '--__']]],
    E: [[[7, 5, ':'], [8, 5, 'E']]],
    i: [[[9, 6, 'i']]],
    S: [[[9, 6, 'S']]],
    '^': [[[9, 6, '^']]],
    w: [[[10, 6, 'w']]],
    F: [[[9, 6, 'F']]],
    $: [[[9, 6, '$']]],
    m: [[[9, 6, 'm']]],
    f: [[[9, 6, 'f']]],
    r: [[[9, 6, 'r']]],
    b: [[[6, 6, 'b']]],
  };
  for (const [ch, [put]] of Object.entries(cases)) assert.notEqual(drawn(climb(room(put))), plain, `'${ch}'`);
  // the track of a mover and the shaft of a lift show how far they go
  assert.notEqual(drawn(climb(room([[7, 5, '--__']]))), drawn(climb(room([[7, 5, '--____']]))), "'_'");
  assert.notEqual(drawn(climb(room([[7, 5, ':'], [8, 5, 'E']]))), drawn(climb(room([[6, 5, ':'], [7, 5, ':'], [8, 5, 'E']]))), "':'");
  // the lever and the crystals belong to the other two objectives
  const lever = climb(['..........', '.H.L.....D', '##########']);
  const gone = climb(['..........', '.H.L.....D', '##########']);
  gone.map.objects = gone.map.objects.filter((o) => o.kind !== 'lever');
  assert.notEqual(drawn(lever), drawn(gone), "'L'");
  const crystals = climb(['..........', '.H.CCC...D', '##########']);
  const taken = climb(['..........', '.H.CCC...D', '##########']);
  taken.map.objects.find((o) => o.kind === 'crystal').used = true;
  assert.notEqual(drawn(crystals), drawn(taken), "'C'");
});

test('a falling platform shakes before it falls, and stands still until then', () => {
  const b = climb(room([[7, 5, '~~']]));
  const p = b.map.platforms[0];
  const artPlatform = require('../js/art_platform.js');
  // where the platform is drawn, frame by frame
  const xs = (t) => {
    const log = record((ctx) => artPlatform.drawLevel(ctx, b, t, { x: 0, y: 0 }, 610));
    return log.filter((c) => c[0] === 'fillRect' && c[3] === p.w).map((c) => c[1]);
  };
  const times = [1, 1.02, 1.05, 1.09];
  assert.equal(new Set(times.map((t) => xs(t)[0])).size, 1, 'idle: it does not move');
  p.state = 'shake';
  assert.ok(new Set(times.map((t) => xs(t)[0])).size >= 3, 'shaking: it does');
});

test('every world has its own ground and ledges', () => {
  const artTiles = require('../js/art_tiles.js');
  const looks = (draw) => WORLD_IDS.map((w) => shapeOf(record((ctx) => draw(ctx, artTiles.themeOf(w), w))));
  const block = looks((ctx, th, world) => {
    for (let tx = 0; tx < 4; tx++) th.texture(ctx, tx * 64, 100, { tx, ty: 2, world, pal: WORLDS[world - 1].palette });
  });
  const ledge = looks((ctx, th) => th.ledge(ctx, 0, 100, 192, 18));
  assert.equal(new Set(block).size, 15);
  assert.equal(new Set(ledge).size, 15);
});

// ---------- readability ----------

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

test('on every world the exposed edges of the ground carry a light rim next to the ink, far brighter than the block', () => {
  const artTiles = require('../js/art_tiles.js');
  for (const world of WORLD_IDS) {
    const th = artTiles.themeOf(world);
    assert.ok(luminance(th.rim) - luminance(th.body) >= 45, `world ${world}: rim ${th.rim} on ${th.body}`);
    const log = drawn(climb(room(), world));
    assert.ok(log.includes(`"set strokeStyle","${th.rim}"`), `world ${world}: rim drawn`);
  }
});

test('on every world a red warning has an ink underlay and a bright dashed edge, in the arena and on a level', () => {
  const hazardArt = require('../js/art_hazards.js');
  const z = { id: 1, owner: 0, kind: 'slam', x: 500, y: 0, w: 200, h: 80, born: 0, warn: 1, until: 1.2, vx: 0, fromX: null };
  for (const world of WORLD_IDS) {
    const b = { world, time: 0.5, hazards: [z], arena: null, enemies: [], hero: { x: 0 } };
    const log = record((ctx) => hazardArt.drawHazards(ctx, b, 1, 610, 'under'));
    const strokes = [];
    let style = null;
    let width = 0;
    for (const c of log) {
      if (c[0] === 'set strokeStyle') style = c[1];
      if (c[0] === 'set lineWidth') width = c[1];
      if (c[0] === 'strokeRect') strokes.push([style, width]);
    }
    assert.equal(strokes.length, 2, `world ${world}`);
    assert.ok(luminance(strokes[0][0]) < 50 && strokes[0][1] >= 5, `ink underlay ${strokes[0]}`);
    assert.ok(luminance(strokes[1][0]) > 200, `bright edge ${strokes[1]}`);
  }
});

test('on dark worlds the fighters have a soft light behind them', () => {
  const artTiles = require('../js/art_tiles.js');
  const dark = WORLD_IDS.filter((w) => artTiles.themeOf(w).dark);
  for (const w of [3, 6, 8, 14, 15]) assert.ok(dark.includes(w), `world ${w} is dark`);
  assert.ok(!dark.includes(4) && !dark.includes(11));
  const halos = (world) => {
    const b = combat.createBattle({ heroId: 'lirel', levelIndex: world, seed: 1 });
    const log = record((ctx) => {
      art.resetEffects();
      art.drawBattle(ctx, b, 1, { cameraX: 0 });
    });
    return log.filter((c) => c[0] === 'ellipse' && c[1] === b.hero.x && c[3] > 40).length;
  };
  assert.ok(halos(15) > halos(4));
});

test('a whole level draws every frame on every level, from the bottom to the top of its map', () => {
  for (const level of LEVELS) {
    const b = climb(level.map, level.world);
    const top = view.snapCamera({ map: b.map, hero: { x: b.map.width, y: b.map.height } });
    for (const cam of [view.snapCamera(b), top]) {
      const log = record((ctx) => {
        art.resetEffects();
        art.drawBattle(ctx, b, 1.5, { cameraX: cam.x, cameraY: cam.y });
      });
      assert.ok(log.length > 1000, `level ${level.index}`);
    }
  }
});

test('enemies and shots outside the view are not drawn', () => {
  const rows = ['.'.repeat(60), '.H' + '.'.repeat(55) + '.BD', '#'.repeat(60)];
  const near = climb(rows);
  const far = climb(rows);
  far.enemies = [combat.spawnEnemy(far, 'goblin', 3000)];
  far.enemies[0].x = 3000;
  far.projectiles = [{ id: 99, owner: 'enemy', kind: 'spore', x: 3000, y: 40, vx: -1, damage: 1 }];
  far.events = near.events = [];
  assert.equal(drawn(far), drawn(near));
  far.enemies[0].x = 600;
  assert.notEqual(drawn(far), drawn(near), 'in view it is drawn');
});

test('the still tiles are painted once per map and then only blitted', () => {
  const scenery = require('../js/scenery.js');
  const artPlatform = require('../js/art_platform.js');
  const b = climb(room([[7, 5, '==']]));
  const made = [];
  scenery.setCanvasFactory((w, h) => {
    const log = [];
    const ctx = recordingCtx(log);
    const canvas = { width: w, height: h, log, getContext: () => ctx };
    made.push(canvas);
    return canvas;
  });
  try {
    const frame = () => record((ctx) => artPlatform.drawLevel(ctx, b, 1, { x: 0, y: 0 }, 610));
    frame();
    const count = made.length;
    assert.ok(count >= 1);
    const painted = made.map((c) => c.log.length);
    const second = frame();
    assert.equal(made.length, count);
    assert.deepEqual(made.map((c) => c.log.length), painted, 'nothing painted again');
    assert.ok(second.some((c) => c[0] === 'drawImage'));
    assert.ok(!second.some((c) => c[0] === 'fillRect' && c[3] === 64 && c[4] === 64), 'no block is filled on the screen');
  } finally {
    scenery.setCanvasFactory(null);
  }
});

test('a long ledge keeps its planks where they are while the camera scrolls past its end', () => {
  const artPlatform = require('../js/art_platform.js');
  const b = climb(['.'.repeat(40), '='.repeat(30) + '.'.repeat(10), '.'.repeat(40), '.H' + '.'.repeat(35) + '.BD', '#'.repeat(40)]);
  const slabs = (x) => record((ctx) => artPlatform.drawLevel(ctx, b, 1, { x, y: 0 }, 610)).filter((c) => c[0] === 'strokeRect' && c[4] === 18);
  assert.deepEqual(slabs(400), slabs(0));
});
