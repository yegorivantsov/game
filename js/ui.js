'use strict';
// Canvas widgets and pure UI helpers: theme, text, panels, buttons, hit-testing, keyboard navigation,
// paging and the chest-reveal timeline. Draws only through the ctx it is given; no DOM, no clock,
// so the pure parts are unit-tested in Node (tests/ui.test.js).
//
// A screen layout is a list of items: { id, rect:{x,y,w,h}, label, enabled, passive, why, draw }.
// Keyboard focus, mouse hit-testing and drawing all read the same list.
(function (root) {
  const SH = (root.SH = root.SH || {});

  const W = 1280;
  const H = 720;
  const FONT = "'Trebuchet MS', 'Segoe UI', Verdana, sans-serif";
  const C = {
    ink: '#1b1420',
    text: '#f3ead3',
    dim: '#a89fb5',
    gold: '#f0c040',
    good: '#7ee09a',
    bad: '#ff7a70',
    panel: 'rgba(22, 16, 36, 0.88)',
    edge: '#8a7448',
    btn: '#40335f',
    btnHot: '#5e4a8f',
    btnOff: '#2b2639',
  };

  // ---------- pure helpers ----------

  const inRect = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  const center = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
  // `reach`: a disabled item the keyboard can still land on (a locked world chip), so Enter explains why.
  const isFocusable = (it) => !it.passive && (it.enabled !== false || !!it.reach);
  const findItem = (items, id) => items.find((it) => it.id === id) || null;

  // The topmost clickable item under the pointer (later items draw on top). Disabled items are
  // returned too, so a click on them can explain why nothing happened.
  function hitTest(items, x, y) {
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (!it.passive && it.rect && inRect(it.rect, x, y)) return it;
    }
    return null;
  }

  // Next focusable item id when moving dir ('up'|'down'|'left'|'right') from `fromId`: the nearest item
  // in that half-plane (off-axis distance counts double); with none there, wraps to the far side.
  function navigate(items, fromId, dir) {
    const cands = items.filter(isFocusable);
    if (!cands.length) return null;
    const from = findItem(items, fromId);
    if (!from || !isFocusable(from)) return cands[0].id;
    const c0 = center(from.rect);
    const axis = dir === 'left' || dir === 'right' ? 'x' : 'y';
    const sign = dir === 'right' || dir === 'down' ? 1 : -1;
    const prim = (it) => (axis === 'x' ? center(it.rect).x : center(it.rect).y) * sign;
    const perp = (it) => Math.abs(axis === 'x' ? center(it.rect).y - c0.y : center(it.rect).x - c0.x);
    const others = cands.filter((it) => it.id !== from.id);
    const ahead = others.filter((it) => prim(it) - (axis === 'x' ? c0.x : c0.y) * sign > 1);
    let best = null;
    let bestScore = Infinity;
    for (const it of ahead) {
      const score = prim(it) - (axis === 'x' ? c0.x : c0.y) * sign + 2 * perp(it);
      if (score < bestScore) {
        bestScore = score;
        best = it;
      }
    }
    if (best) return best.id;
    // Wrap: the item furthest back on the opposite side, closest to our row/column.
    for (const it of others) {
      const score = prim(it) + 2 * perp(it);
      if (score < bestScore) {
        bestScore = score;
        best = it;
      }
    }
    return best ? best.id : from.id;
  }

  // A page of a list: { items, page, pages } with `page` clamped to the valid range.
  function pageSlice(list, page, size) {
    const pages = Math.max(1, Math.ceil(list.length / size));
    const p = Math.min(Math.max(0, Math.floor(page) || 0), pages - 1);
    return { items: list.slice(p * size, p * size + size), page: p, pages };
  }

  // Chest opening timeline: it shakes, bursts open, then shows the item. `k` is 0..1 progress in the stage.
  const SHAKE_TIME = 1.3;
  const BURST_TIME = 0.6;
  function revealStage(elapsed) {
    if (elapsed < SHAKE_TIME) return { stage: 'shake', k: Math.max(0, elapsed) / SHAKE_TIME };
    if (elapsed < SHAKE_TIME + BURST_TIME) return { stage: 'burst', k: (elapsed - SHAKE_TIME) / BURST_TIME };
    return { stage: 'shown', k: Math.min(1, (elapsed - SHAKE_TIME - BURST_TIME) / 0.4) };
  }

  // ---------- drawing ----------

  function text(ctx, s, x, y, o) {
    const opt = o || {};
    ctx.save();
    ctx.font = `${opt.bold === false ? '' : 'bold '}${opt.size || 20}px ${FONT}`;
    ctx.textAlign = opt.align || 'left';
    ctx.textBaseline = opt.baseline || 'middle';
    ctx.lineJoin = 'round';
    if (opt.outline !== false) {
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = Math.max(3, (opt.size || 20) / 5);
      ctx.strokeText(s, x, y, opt.maxW);
    }
    ctx.fillStyle = opt.color || C.text;
    ctx.fillText(s, x, y, opt.maxW);
    ctx.restore();
  }

  function roundRect(ctx, r, rad) {
    ctx.beginPath();
    ctx.moveTo(r.x + rad, r.y);
    ctx.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, rad);
    ctx.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, rad);
    ctx.arcTo(r.x, r.y + r.h, r.x, r.y, rad);
    ctx.arcTo(r.x, r.y, r.x + r.w, r.y, rad);
    ctx.closePath();
  }

  function panel(ctx, r, o) {
    const opt = o || {};
    ctx.save();
    roundRect(ctx, r, 14);
    ctx.fillStyle = opt.fill || C.panel;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = opt.edge || C.edge;
    ctx.stroke();
    ctx.restore();
  }

  function bar(ctx, r, frac, fill, back) {
    const f = Math.max(0, Math.min(1, frac));
    ctx.save();
    roundRect(ctx, r, r.h / 2);
    ctx.fillStyle = back || 'rgba(10, 6, 18, 0.75)';
    ctx.fill();
    if (f > 0) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = fill;
      ctx.fillRect(r.x, r.y, r.w * f, r.h);
      ctx.restore();
    }
    roundRect(ctx, r, r.h / 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = C.ink;
    ctx.stroke();
    ctx.restore();
  }

  function focusRing(ctx, r, t) {
    ctx.save();
    ctx.strokeStyle = C.gold;
    ctx.lineWidth = 3 + Math.sin(t * 8) * 1;
    ctx.shadowColor = C.gold;
    ctx.shadowBlur = 10;
    roundRect(ctx, { x: r.x - 3, y: r.y - 3, w: r.w + 6, h: r.h + 6 }, 12);
    ctx.stroke();
    ctx.restore();
  }

  // Default look of an item: a labelled button. Items with their own `draw` paint themselves.
  function drawItem(ctx, it, focused, t) {
    if (it.draw) {
      it.draw(ctx, it, focused, t);
    } else {
      const off = it.enabled === false;
      ctx.save();
      roundRect(ctx, it.rect, 10);
      ctx.fillStyle = off ? C.btnOff : focused ? C.btnHot : C.btn;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = off ? '#3d3750' : C.edge;
      ctx.stroke();
      ctx.restore();
      const c = center(it.rect);
      text(ctx, it.label, c.x, c.y, {
        size: it.size || 22,
        align: 'center',
        color: off ? '#9189a8' : C.text,
        outline: !off,
        maxW: it.rect.w - 16,
      });
    }
    if (focused && it.enabled !== false && !it.noRing) focusRing(ctx, it.rect, t);
  }


  // A treasure chest centred at (cx, cy), `s` = scale (1 = ~120 px wide). open: 0 closed .. 1 lid wide open.
  function drawChest(ctx, cx, cy, s, open, tilt) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt || 0);
    ctx.scale(s, s);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = C.ink;
    ctx.fillStyle = '#7a4a22'; // base
    ctx.fillRect(-60, -10, 120, 60);
    ctx.strokeRect(-60, -10, 120, 60);
    ctx.fillStyle = '#c9a03c'; // bands
    ctx.fillRect(-60, 14, 120, 10);
    ctx.strokeRect(-60, 14, 120, 10);
    if (open > 0) {
      ctx.fillStyle = '#2a1a10'; // dark inside, visible once the lid lifts
      ctx.beginPath();
      ctx.ellipse(0, -10, 56, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.save(); // the lid hinges on the left edge and swings up
    ctx.translate(-60, -10);
    ctx.rotate(-open * 1.15);
    ctx.fillStyle = '#93602c';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(0, -52, 60, -52);
    ctx.quadraticCurveTo(120, -52, 120, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c9a03c';
    ctx.fillRect(51, -4, 18, 14); // lock
    ctx.strokeRect(51, -4, 18, 14);
    ctx.restore();
    ctx.restore();
  }

  // A small hand-drawn hero figure for cards: colours come from data.js HEROES[].colors.
  function drawFigure(ctx, cx, groundY, scale, colors) {
    ctx.save();
    ctx.translate(cx, groundY);
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = C.ink;
    ctx.fillStyle = colors.cape; // cape behind
    ctx.beginPath();
    ctx.moveTo(-14, -60);
    ctx.lineTo(-30, -6);
    ctx.lineTo(8, -4);
    ctx.lineTo(6, -60);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2e2a3a'; // legs
    ctx.fillRect(-12, -22, 9, 22);
    ctx.fillRect(3, -22, 9, 22);
    ctx.strokeRect(-12, -22, 9, 22);
    ctx.strokeRect(3, -22, 9, 22);
    ctx.fillStyle = colors.body; // torso
    roundRect(ctx, { x: -16, y: -64, w: 32, h: 46 }, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = colors.head; // head
    ctx.beginPath();
    ctx.arc(0, -78, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = C.ink; // eye
    ctx.fillRect(5, -81, 4, 5);
    ctx.restore();
  }

  function button(id, x, y, w, h, label, enabled, why) {
    return { id, rect: { x, y, w, h }, label, enabled: enabled !== false, why: why || null };
  }

  SH.ui = {
    W,
    H,
    FONT,
    C,
    inRect,
    center,
    isFocusable,
    hitTest,
    navigate,
    pageSlice,
    revealStage,
    SHAKE_TIME,
    BURST_TIME,
    text,
    roundRect,
    panel,
    bar,
    focusRing,
    drawItem,
    drawChest,
    drawFigure,
    button,
  };
  if (typeof module !== 'undefined') module.exports = SH.ui;
})(typeof globalThis !== 'undefined' ? globalThis : this);
