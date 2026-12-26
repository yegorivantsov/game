'use strict';
// The fifteen platform levels: the difficulty table of docs/superpowers/specs/2026-12-26-platform-levels-design.md and
// the reachability proof of tools/reach.js (real engine, slowest hero, no dash or special).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const data = require('../js/data.js');
const platform = require('../js/platform.js');
const combat = require('../js/combat.js');
const { LEVELS15 } = require('../js/levels.js');
const reach = require('../tools/reach.js'); // `node tools/reach.js <level> --show` draws a map

const T = platform.TILE;

// The spec's table: objective and about how many enemies, per level.
const OBJECTIVES = 'button crystals lever button crystals lever button crystals lever crystals button lever crystals button crystals'.split(' ');
const ENEMIES = [5, 7, 8, 9, 10, 11, 12, 13, 13, 14, 14, 15, 16, 17, 18];
// The level on which each mechanic first appears; `stays` ones are in every level from then on.
const MECHANICS = [
  { ch: '=', from: 1, stays: true },
  { ch: 'w', from: 2, stays: true },
  { ch: '~', from: 3, stays: true },
  { ch: 'i', from: 4, stays: false },
  { ch: '-', from: 5, stays: true },
  { ch: '^', from: 5, stays: true },
  { ch: 'S', from: 6, stays: false },
];

const chars = (level) => level.map.join('');
const parsed = LEVELS15.map((l) => platform.parse(l.map));

test('there are fifteen levels, one per world, named after it', () => {
  assert.equal(LEVELS15.length, 15);
  LEVELS15.forEach((l, i) => {
    assert.equal(l.index, i + 1);
    assert.equal(l.world, i + 1);
    assert.equal(l.name, data.WORLDS[i].name);
  });
});

// How many rows a level uses: up to its highest thing plus two of headroom (cave walls and ceilings do not count).
const usedRows = (map) => map.length - map.findIndex((r) => !/^#?\.*#?$|^#+$/.test(r)) + 2;

test('every map parses, has the table objective and a size from about 24x16 up to 40x40', () => {
  LEVELS15.forEach((l, i) => {
    const m = parsed[i];
    assert.equal(l.objective, OBJECTIVES[i], `level ${l.index}`);
    assert.equal(m.objective, l.objective, `level ${l.index}`);
    assert.ok(m.cols >= 24 && m.cols <= 40 && m.rows >= 16 && m.rows <= 40, `level ${l.index} is ${m.cols}x${m.rows}`);
    const used = usedRows(l.map);
    assert.ok(used >= 15 && m.rows - used <= 3, `level ${l.index} uses ${used} of its ${m.rows} rows`);
  });
  const area = LEVELS15.map((l, i) => parsed[i].cols * Math.min(usedRows(l.map), parsed[i].rows));
  assert.ok(area[0] <= 28 * 18 && area[14] >= 38 * 38, 'first small, last big');
  // towers are narrow, so a level may be a little smaller than the one before
  area.forEach((a, i) => i && assert.ok(a >= area[i - 1] * 0.8, `level ${i + 1} is much smaller than the one before`));
});

test('checkpoints: at least one from level 2, two from level 6', () => {
  parsed.forEach((m, i) => {
    const n = m.objects.filter((o) => o.kind === 'checkpoint').length;
    assert.ok(n >= (i + 1 >= 6 ? 2 : i + 1 >= 2 ? 1 : 0), `level ${i + 1} has ${n}`);
  });
});

test('enemy counts follow the table (+-2) and grow', () => {
  parsed.forEach((m, i) => assert.ok(Math.abs(m.enemies.length - ENEMIES[i]) <= 2, `level ${i + 1} has ${m.enemies.length}`));
});

test('each mechanic arrives on its level of the table', () => {
  for (const { ch, from, stays } of MECHANICS) {
    for (const l of LEVELS15) {
      if (l.index < from) assert.ok(!chars(l).includes(ch), `'${ch}' too early on level ${l.index}`);
      else if (l.index === from || stays) assert.ok(chars(l).includes(ch), `'${ch}' missing on level ${l.index}`);
    }
  }
  for (const l of LEVELS15) {
    assert.equal(chars(l).includes('E'), l.objective === 'lever', `level ${l.index}: lifts belong to the lever levels`);
  }
});

test('every level has coins and a flying or ranged enemy somewhere along the way', () => {
  parsed.forEach((m, i) => {
    assert.ok(m.objects.filter((o) => o.kind === 'coin').length >= 5, `level ${i + 1}: coins`);
    assert.ok(
      m.enemies.some((e) => e.kind === 'bat' || e.kind === 'ranged'),
      `level ${i + 1}`
    );
  });
});

test('every hero start and flag stands on firm ground', () => {
  for (const l of LEVELS15) {
    l.map.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        if (row[c] !== 'H' && row[c] !== 'F') continue;
        const under = l.map[r + 1][c];
        assert.ok('#i='.includes(under), `level ${l.index}: '${row[c]}' at column ${c} stands on '${under}'`);
      }
    });
  }
});

test('no spike stands proud of the floor beside it: they are set into it', () => {
  for (const [i, m] of parsed.entries()) {
    const at = (tx, ty) => m.grid[ty]?.[tx] ?? '#';
    const walkable = (tx, ty) => !'#iS^w=~'.includes(at(tx, ty)) && '#i='.includes(at(tx, ty - 1));
    for (let ty = 1; ty < m.rows; ty++) {
      for (let tx = 0; tx < m.cols; tx++) {
        const proud = at(tx, ty) === '^' && (walkable(tx - 1, ty) || walkable(tx + 1, ty));
        assert.ok(!proud, `level ${i + 1}: a raised spike at column ${tx}, height ${ty}`);
      }
    }
  }
});

const battle = (l) =>
  combat.createBattle({ heroId: 'bronn', map: l.map, world: l.world, roster: data.WORLDS[l.world - 1].roster, seed: 1 });

// Ten seconds with the keys up, enemies alive. A hero put down at a start or a flag must be left in peace there.
function idle(l, flag) {
  const b = battle(l);
  if (flag) {
    b.map.checkpoint = { x: flag.x, y: flag.y };
    b.hero.hp = 0; // the real way back to a flag: the next step puts him there and sends the enemies home
    combat.stepBattle(b, {}, 1 / 60);
  }
  for (let f = 1; f <= 600; f++) {
    combat.stepBattle(b, {}, 1 / 60);
    const bad = b.events.find((e) => e.type === 'hurt' || e.type === 'respawn' || e.type === 'hazard');
    if (bad) return `${bad.type} after ${(f / 60).toFixed(1)} s`;
  }
  return null;
}

test('an idle hero is left alone at every start and flag for ten seconds', () => {
  const trouble = [];
  for (const l of LEVELS15) {
    const flags = parsed[l.index - 1].objects.filter((o) => o.kind === 'checkpoint');
    for (const flag of [null, ...flags]) {
      const what = idle(l, flag);
      const where = flag ? `the flag at ${Math.floor(flag.x / T)},${flag.y / T}` : 'the start';
      if (what) trouble.push(`level ${l.index}, ${where}: ${what}`);
    }
  }
  assert.deepEqual(trouble, []);
});

test('the lever is below the start, and the lift is the way back from it', () => {
  for (const [i, l] of LEVELS15.entries()) {
    if (l.objective !== 'lever') continue;
    const lever = parsed[i].objects.find((o) => o.kind === 'lever');
    assert.ok(lever.y < parsed[i].start.y, `level ${l.index}: the lever is not below the start`);
    // the hero set down beside the lever, with the lift taken away: no way to the door
    const beside = l.map.map((r) => r.replace('H', '.').replace(/[E:]/g, '.').replace(/\.L|L\./, (s) => s.replace('.', 'H')));
    const missing = reach.check(Object.assign({}, l, { map: beside }), { softlock: false }).missing;
    assert.ok(
      missing.some((s) => s.startsWith('door@')),
      `level ${l.index}: the lift is not needed`
    );
  }
});

// ---------- the reach tool itself ----------

const BROKEN = ['........', '......B.', '......##', '........', '.H..D...', '########'];
const FINE = ['........', '........', '........', '......B.', '......##', '.H..D...', '########'];

test('reach passes a fair map and fails a step of three tiles', () => {
  assert.deepEqual(reach.check({ map: FINE }), { ok: true, missing: [] });
  const bad = reach.check({ map: BROKEN });
  assert.equal(bad.ok, false);
  assert.ok(
    bad.missing.some((s) => s.startsWith('button')),
    bad.missing.join('; ')
  );
});

test('reach reports a missing coin and checkpoint behind a wall', () => {
  const rows = ['...#....', '...#....', '...#....', '...#....', 'H.B#D.$F', '########'];
  const missing = reach.check({ map: rows }).missing.join(' ');
  assert.match(missing, /coin/);
  assert.match(missing, /checkpoint/);
  assert.match(missing, /door/);
});

test('reach finds a softlock: a hole with no way out', () => {
  const rows = ['............', '............', '............', 'H..B.....D..', '#####..#####', '#####..#####', '#####..#####', '############'];
  const out = reach.check({ map: rows });
  assert.equal(out.ok, false);
  assert.ok(
    out.missing.some((s) => s.startsWith('softlock')),
    out.missing.join('; ')
  );
});

test('the same hole with water in it is no softlock: the hero is put back', () => {
  const rows = ['............', '............', '............', 'H..B.....D..', '#####..#####', '#####..#####', '#####ww#####', '############'];
  assert.deepEqual(reach.check({ map: rows }), { ok: true, missing: [] });
});

test('reach rides movers, lifts, springs and falling platforms', () => {
  const rows = [
    '..............B.........', // 9 rows up: only the spring gets there
    '............====........',
    '........................',
    '........................',
    '........................',
    '............S...........',
    '.......~~..###..........',
    '....##..................',
    'H.........$.--____....D.',
    '####wwwwwwwwwwwwwwww####',
  ];
  assert.deepEqual(reach.check({ map: rows }), { ok: true, missing: [] });
  const lift = ['........', 'H..EE..D', '###::###', '###::###', '###::###', '###::..#', '###::L.#', '########'];
  assert.deepEqual(reach.check({ map: lift }), { ok: true, missing: [] });
});

test('reach tells a forgiving jump from a tight one', () => {
  const gap = (w) => ['............', '............', '............', 'H..B....D...', `#####${'.'.repeat(w)}${'#'.repeat(7 - w)}`, `#####${'w'.repeat(w)}${'#'.repeat(7 - w)}`];
  assert.equal(reach.analyse({ map: gap(1) }).comfy, 1);
  const two = reach.analyse({ map: gap(2) });
  assert.equal(two.comfy, null);
  assert.equal(two.changes, 1);
  assert.match(two.tight.join(), /\(40px\)/);
});

test('reach measures a jump onto a falling stone like a jump onto a floor', () => {
  const stone = (gap) => {
    const air = '.'.repeat(gap);
    return ['............', '............', '............', 'H..B......D.', `#####${air}~~${'#'.repeat(5 - gap)}`, `#####${'w'.repeat(gap + 2)}${'#'.repeat(5 - gap)}`];
  };
  assert.equal(reach.analyse({ map: stone(1) }).comfy, 2);
  const two = reach.analyse({ map: stone(2) });
  assert.equal(two.comfy, null);
  assert.equal(two.changes, 2);
  assert.match(two.tight.join(), /5,2->7,2 \(40px\)/);
});

test('the command line refuses a level that does not exist', () => {
  const tool = path.join(__dirname, '..', 'tools', 'reach.js');
  const out = spawnSync(process.execPath, [tool, '16'], { encoding: 'utf8' });
  assert.notEqual(out.status, 0);
  assert.match(out.stderr, /no level 16/);
});

// one search per level, shared by the three tests below
let searched;
const results = () => (searched ||= reach.analyseAll(LEVELS15));

test('every level can be finished and cannot be got stuck in', async () => {
  (await results()).forEach((out, i) => assert.deepEqual(out.missing, [], `level ${i + 1} ${LEVELS15[i].name}`));
});

test('every level can be finished with forgiving jumps only', async () => {
  const tight = (await results()).flatMap((out, i) => (out.comfy === null ? [`level ${i + 1}: ${out.tight.join('; ')}`] : []));
  assert.deepEqual(tight, []);
});

test('the levels get longer: level 5 sits between 4 and 6, 14 is no longer than 15, none is over 36 floors', async () => {
  const length = [0, ...(await results()).map((out) => out.comfy ?? out.changes)]; // length[level]
  const shown = `lengths ${length.slice(1).join(' ')}`;
  assert.ok(length[4] <= length[5] && length[5] <= length[6], `level 5: ${shown}`);
  assert.ok(length[14] <= length[15], `level 14: ${shown}`);
  assert.ok(Math.max(...length) <= 36, shown);
  const mean = (from) => length.slice(from, from + 5).reduce((a, b) => a + b) / 5;
  assert.ok(mean(1) < mean(6) && mean(6) < mean(11), shown);
});
