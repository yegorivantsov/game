'use strict';
// ASCII level maps -> plain level data (the map table is in docs/superpowers/specs/2026-12-26-platform-levels-design.md).
// World coordinates: x to the right, y = height above the bottom of the map.
(function (root) {
  const SH = (root.SH = root.SH || {});

  const TILE = 64;
  const CHARS = '.#=~-_E:iS^wHFBLCD$mfrb';
  const STATIC = '#iS=^w'; // what stays in the grid; everything else becomes a platform, an object or an enemy
  const OBJECTS = { B: 'button', L: 'lever', C: 'crystal', D: 'door', F: 'checkpoint', $: 'coin' };
  const ENEMY_KINDS = { m: 'melee', f: 'fast', r: 'ranged', b: 'bat' };

  function fail(msg) {
    throw new Error(`platform: ${msg}`);
  }

  // [start, end] column pairs of the maximal runs of `chars` in a row
  function runs(row, chars) {
    const out = [];
    for (let c = 0; c < row.length; c++) {
      if (!chars.includes(row[c])) continue;
      const start = c;
      while (c + 1 < row.length && chars.includes(row[c + 1])) c++;
      out.push([start, c]);
    }
    return out;
  }

  function platformsOf(lines) {
    const list = [];
    const add = (kind, c0, c1, ty, extra) => {
      const p = { id: list.length + 1, kind, x: c0 * TILE, y: (ty + 1) * TILE, w: (c1 - c0 + 1) * TILE, dx: 0, dy: 0 };
      list.push(Object.assign(p, extra));
      return p;
    };
    lines.forEach((row, ty) => {
      for (const [c0, c1] of runs(row, '~')) add('fall', c0, c1, ty, { homeY: (ty + 1) * TILE, state: 'idle', timer: 0, vy: 0 });

      for (const [s0, s1] of runs(row, '-_')) {
        const seg = row.slice(s0, s1 + 1);
        const cars = runs(seg, '-');
        if (cars.length !== 1 || !seg.includes('_')) fail(`a moving platform needs one run of '-' and a '_' track: '${seg}'`);
        const [c0, c1] = [s0 + cars[0][0], s0 + cars[0][1]];
        const p = add('mover', c0, c1, ty, { minX: s0 * TILE, dir: s1 - c1 >= c0 - s0 ? 1 : -1 });
        p.maxX = (s1 + 1) * TILE - p.w;
      }

      for (const [c0, c1] of runs(row, 'E')) {
        const shaftAt = (y) => lines[y] !== undefined && lines[y].slice(c0, c1 + 1).includes(':');
        let down = 0;
        let up = 0;
        while (shaftAt(ty - down - 1)) down++;
        while (shaftAt(ty + up + 1)) up++;
        if (down > 0 === up > 0) fail("a lift car needs a ':' shaft either below or above it");
        const endY = (ty + 1 + up - down) * TILE;
        add('lift', c0, c1, ty, { homeY: (ty + 1) * TILE, endY, to: endY, ridden: false, stuck: false });
      }
    });
    return list;
  }

  // rows: equal-length strings, top row first. Returns the level as plain data (see the map table in the spec).
  function parse(rows) {
    if (!Array.isArray(rows) || !rows.length || rows.some((r) => typeof r !== 'string' || !r)) fail('map rows must be strings');
    const cols = rows[0].length;
    if (rows.some((r) => r.length !== cols)) fail('all rows must have the same length');
    const lines = rows.slice().reverse(); // lines[ty], ty counted from the bottom
    const grid = [];
    const objects = [];
    const enemies = [];
    const starts = [];
    lines.forEach((row, ty) => {
      let tiles = '';
      for (let c = 0; c < cols; c++) {
        const ch = row[c];
        if (!CHARS.includes(ch)) fail(`unknown map char '${ch}'`);
        const at = { x: c * TILE + TILE / 2, y: ty * TILE };
        tiles += STATIC.includes(ch) ? ch : '.';
        if (ch === 'H') starts.push(at);
        else if (OBJECTS[ch]) objects.push(Object.assign({ kind: OBJECTS[ch] }, at));
        else if (ENEMY_KINDS[ch]) enemies.push(Object.assign({ kind: ENEMY_KINDS[ch] }, at));
      }
      grid.push(tiles);
    });
    for (const o of objects) {
      if (o.kind === 'door') o.open = false;
      else if (o.kind === 'checkpoint') o.active = false;
      else o.used = false; // button pressed, lever pulled, crystal or coin taken
    }
    const n = (kind) => objects.filter((o) => o.kind === kind).length;
    if (starts.length !== 1) fail('exactly one H (start) is needed');
    if (n('door') !== 1) fail('exactly one D (door) is needed');
    const [buttons, levers, crystals] = [n('button'), n('lever'), n('crystal')];
    let objective = null;
    if (buttons === 1 && !levers && !crystals) objective = 'button';
    else if (levers === 1 && !buttons && !crystals) objective = 'lever';
    else if (crystals === 3 && !buttons && !levers) objective = 'crystals';
    else fail('exactly one objective is needed: one B, one L or three C');
    return {
      cols,
      rows: rows.length,
      width: cols * TILE,
      height: rows.length * TILE,
      grid,
      platforms: platformsOf(lines),
      objects,
      enemies,
      start: starts[0],
      objective,
    };
  }

  SH.platformParse = { TILE, parse };
  if (typeof module !== 'undefined') module.exports = SH.platformParse;
})(typeof globalThis !== 'undefined' ? globalThis : this);
