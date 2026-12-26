'use strict';
// What the player is shown of a level besides its drawing: where the camera is, what the objective line says and where
// the arrow points. Pure functions of the battle. World coordinates as in combat (y = height above the map bottom);
// the camera {x, y} is the world point at the bottom left corner of the screen.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const combat = typeof require !== 'undefined' ? require('./combat.js') : SH.combat;

  const TILE = 64;
  const W = 1280;
  const H = 720;
  const FEET = 260; // where the hero's feet rest, up from the bottom of the screen
  const FOLLOW = 6; // per second: how fast the camera closes on its target
  // In the air the camera stays still while the feet are between these screen heights, so a jump does not bob it.
  const AIR_LOW = 140;
  const AIR_HIGH = 460;
  // The hero is never let past these, however fast he moves (a teleport, much farther, is panned to instead).
  const EDGE_LOW = 60;
  const EDGE_HIGH = 600;
  const TELEPORT = 300;

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  const limits = (b) =>
    b.map ? { x: Math.max(0, b.map.width - W), y: Math.max(0, b.map.height - H) } : { x: combat.TUNING.ARENA_W - W, y: 0 };

  function snapCamera(b) {
    const max = limits(b);
    return { x: clamp(b.hero.x - W / 2, 0, max.x), y: clamp(b.hero.y - FEET, 0, max.y) };
  }

  function followCamera(cam, b, dt) {
    const h = b.hero;
    const max = limits(b);
    const k = Math.min(1, dt * FOLLOW);
    let ty = h.y - FEET;
    if (b.map && !h.onGround) ty = clamp(cam.y, h.y - AIR_HIGH, h.y - AIR_LOW);
    const x = clamp(cam.x + (clamp(h.x - W / 2, 0, max.x) - cam.x) * k, 0, max.x);
    let y = cam.y + (clamp(ty, 0, max.y) - cam.y) * k;
    const off = h.y - y;
    if (off < EDGE_LOW && off > -TELEPORT) y = h.y - EDGE_LOW;
    else if (off > EDGE_HIGH && off < H + TELEPORT) y = h.y - EDGE_HIGH;
    return { x, y: clamp(y, 0, max.y) };
  }

  // ---------- objective ----------

  // What to do, in one sentence (the level card).
  const GOALS = {
    button: 'Find the button and stand on it to open the door.',
    lever: 'Ride the lift down and hit the lever with J to open the door.',
    crystals: 'Collect all three crystals and take them to the door.',
  };

  // The line under the level's name while climbing.
  function objectiveText(b) {
    const o = b.objective;
    if (o.done) return 'The door is open: go in!';
    if (o.type === 'button') return 'Find the button and stand on it  0/1';
    if (o.type === 'lever') return 'Find the lever and hit it with J  0/1';
    return o.held < 3 ? `Find the crystals  ${o.held}/3` : 'Take the crystals to the door  3/3';
  }

  // A lever lies below a lift: the way into its chamber, and out again, is the lift, not the rock in between. -> where
  // to point meanwhile, or null when the thing itself will do.
  function liftWay(b, lever) {
    const h = b.hero;
    for (const p of b.map.platforms) {
      if (p.kind !== 'lift') continue;
      const low = Math.min(p.homeY, p.endY);
      const high = Math.max(p.homeY, p.endY);
      if (Math.abs(low - lever.y) >= TILE) continue;
      const x = p.x + p.w / 2;
      const aboard = h.ride === p.id;
      if (!lever.used) {
        // from higher than any jump off the chamber floor: to the car, or (aboard) down the shaft
        if (h.y > low + 3 * TILE) return { x, y: (aboard ? low : p.y) + 32 };
      } else if (h.y < high - TILE / 2 && (aboard || h.y < low + 3 * TILE)) {
        // pulled, and still down there: to the foot of the shaft, or (aboard) up it
        return { x, y: (aboard ? high : low) + 32 };
      }
    }
    return null;
  }

  // The thing to go to next -> {x, y}: its middle. The button or lever (or the lift down to it), the nearest crystal
  // left, then the door (by the lift, from the lever's chamber).
  function objectiveTarget(b) {
    const { objects } = b.map;
    const o = b.objective;
    const distance = (p) => Math.hypot(p.x - b.hero.x, p.y - b.hero.y);
    let goal = null;
    if (!o.done) {
      const kind = o.type === 'crystals' ? 'crystal' : o.type;
      const left = objects.filter((p) => p.kind === kind && !p.used);
      goal = left.sort((p, q) => distance(p) - distance(q))[0] || null;
    }
    const lever = o.type === 'lever' ? objects.find((p) => p.kind === 'lever') : null;
    const way = lever ? liftWay(b, lever) : null;
    if (way) return way;
    const at = goal || objects.find((p) => p.kind === 'door');
    return { x: at.x, y: at.y + (at.kind === 'door' ? 64 : 32) };
  }

  // Where to draw the arrow -> {x, y, angle, onScreen} in screen pixels: hanging over a target in view, else at the
  // edge of the view (below the HUD), pointing the way. angle 0 = right, PI/2 = down.
  function arrow(target, cam) {
    const sx = target.x - cam.x;
    const sy = H - (target.y - cam.y);
    if (sx >= 40 && sx <= W - 40 && sy >= 130 && sy <= H - 40) {
      return { x: sx, y: Math.max(130, sy - 90), angle: Math.PI / 2, onScreen: true };
    }
    const box = { x0: 60, x1: W - 60, y0: 150, y1: H - 90 }; // below the HUD, above the keys hint
    const cx = (box.x0 + box.x1) / 2;
    const cy = (box.y0 + box.y1) / 2;
    const dx = sx - cx;
    const dy = sy - cy;
    const t = Math.min((box.x1 - cx) / Math.abs(dx || 1e-9), (box.y1 - cy) / Math.abs(dy || 1e-9));
    return { x: cx + dx * t, y: cy + dy * t, angle: Math.atan2(dy, dx), onScreen: false };
  }

  // ---------- the HUD ----------

  // The hero on the top ledge of a map is behind the text at the top of the screen: which parts to draw see-through.
  function behindHud(b, cam) {
    const sx = b.hero.x - cam.x;
    const feet = H - (b.hero.y - cam.y);
    const over = (x0, x1, bottom) => sx + 30 > x0 && sx - 30 < x1 && feet - 100 < bottom && feet > 0;
    return { panel: over(16, 424, 112), title: over(340, 940, 85) };
  }

  SH.levelView = { FEET, GOALS, snapCamera, followCamera, objectiveText, objectiveTarget, arrow, behindHud };
  if (typeof module !== 'undefined') module.exports = SH.levelView;
})(typeof globalThis !== 'undefined' ? globalThis : this);
