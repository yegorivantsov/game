# Platform Levels Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use `- [ ]`.

**Goal:** 15 platform-climbing levels with three door puzzles, each ending in one of 15 distinct bosses, on 15
distinct backgrounds.

**Architecture:** the combat engine gets an optional tile map (`b.map`); floor collision, hazards, objects and
objectives live in `js/platform.js`. The boss fight stays the existing flat arena. Levels are ASCII maps.

**Tech Stack:** plain JS with `<script>` tags, Canvas 2D, `node --test`, Playwright (pre-installed).

**Spec:** `docs/superpowers/specs/2026-12-26-platform-levels-design.md` (binding; read it before any task).

## Global Constraints

- Runs by opening `index.html` (file://): no ES modules, no fetch, no dependencies, no asset files; every logic file
  keeps the `SH` namespace + UMD tail; every new script is added to `index.html` in dependency order.
- Logic is deterministic: no `Math.random`, no `Date.now`; dt clamped; substeps 1/120.
- TILE = 64 px; y is height above the map bottom (up is +); gravity 2400, jump velocity 860, unchanged.
- Every level completable by a hero with speed 185, without specials and without dash.
- Every enemy and boss attack telegraphed >= 0.4 s.
- Scaling formulas and growth constants in `ECONOMY` / `js/rules.js` unchanged.
- Never delete or overwrite a damaged or older save without first storing the raw string under
  `shardHeroes.save.backup`.
- Files stay under about 500 lines; split by responsibility.
- Gate for every task: `npm test && npm run e2e` exit 0 (and `npm run sim -- --check` until Task 3 replaces it).
  Never skip or weaken a test; a test of a removed feature is deleted with that feature.
- Implementers never push.

## Review Focus

- Hero wedged in a corner or inside a moving platform / lift (crushed, stuck, or tunnelling through).
- Objective softlock: crystal or lever on a falling platform that is gone, lift car on the wrong floor, death
  after picking up a crystal.
- Falling out of the map sideways or below; respawn onto a hazard or into an enemy.
- Held keys across pause/blur and at the climb-to-arena transition.
- An old v1/v2 save at any progress point, including a finished one.

---

### Task 1: Platform engine

**Files:** Create `js/platform.js`, `tests/platform.test.js`. Modify `js/combat.js`, `js/input.js` (add `down`),
`index.html`.

**Produces:**
- `platform.TILE = 64`; `platform.parse(rows: string[]) -> Level` (throws on unequal rows, unknown char, missing
  `H`/`D`, or anything other than exactly one objective: one `B`, or one `L`, or three `C`).
- `combat.createBattle({...opts, map: rows})`: `b.map` is plain cloneable data (tiles, dynamic platforms,
  objects, checkpoint); `b.objective = {type: 'button'|'lever'|'crystals', done, held}`; map chars `m f r b` become
  enemies via `opts.roster = {melee, fast, ranged}` (bat char spawns `bat`), stage-1 scaling.
- `b.status`: `'running' | 'through'` (hero entered the open door) `| 'won' | 'lost'`. With `b.map` a lost state
  never happens: at 0 hp the hero respawns at the checkpoint with full hp (event `respawn`).
- Events: `land, spring, crumble, button, lever, crystal, placed, doorOpen, checkpoint, coin, hazard, respawn`.
  `b.coinsPicked` counts coins.
- Without `opts.map`, behaviour is exactly as before (all existing tests stay green unchanged).

- [ ] Write failing tests on tiny inline maps, one per rule in the spec's "Level maps" table and "Physics and
      rules": landing on solid / one-way; jumping up through `=`; Down+Jump drops; wall and ceiling blocking;
      coyote 0.1 s and jump buffer 0.1 s; `~` shakes 0.6 s, falls, returns after 3 s (not into the hero); mover
      carries the hero; lift moves while stood on and returns when empty; ice keeps momentum; spring height; spikes
      and `w` cost 15 % and return to checkpoint; checkpoint updates; button, lever (by attack), crystals + door
      placing; door closed blocks nothing and does nothing; enemy patrols its platform and never walks off; ranged
      fires only within 1.5 tiles of height; melee and projectiles need vertical overlap; bat flies within 6 tiles.
- [ ] Implement `js/platform.js` (parse + per-substep update + collision) and the combat hooks. Run tests: pass.
- [ ] Full gate. Commit `feat: platform engine with door puzzles`.

### Task 2: The 15 maps and a reachability proof

**Files:** Create `js/levels.js`, `tools/reach.js`, `tests/levels.test.js`; `index.html`.

**Consumes:** `platform.parse`, `combat.createBattle({map})`, `combat.stepBattle`.
**Produces:** `levels.LEVELS15: [{index: 1..15, world: index, name, objective, map: string[]}]`;
`reach.check(level) -> {ok, missing: string[]}`.

- [ ] `tools/reach.js`: search over standing positions, expanding each by a fixed set of input scripts (walk
      either way, jump, jump+steer, drop, ride mover/lift, spring) executed with `stepBattle` on a copy with enemies
      removed, hero speed 185, no dash/special. `ok` only if every checkpoint, coin, the objective pieces, and the
      door are reachable from the start, and from each objective piece the door is still reachable.
- [ ] Failing test: `reach.check` passes for every level and fails for a deliberately broken map (gap of 3 tiles
      up); each map parses; objective type, size, checkpoint count, enemy count (+-2) and new mechanic per the
      spec's difficulty table (mechanic chars present from their level on).
- [ ] Author the 15 maps per the table; each must look like a designed place (several routes or floors, a reason to
      go up), not a ladder of identical steps. Run: pass in under 60 s. Commit `feat: fifteen platform levels`.

### Task 3: Play them: game integration

**Files:** Modify `js/main.js`, `js/actions.js`, `js/flow.js`, `js/hub.js`, `js/screens.js`, `js/save.js`,
`js/economy.js`, `js/worlds.js`, `js/data.js`, `js/art.js` (basic platform drawing), `tools/sim.js`, `tools/bot.js`,
`tools/grind.js`, `package.json`, `tests/**`, `tests/e2e/smoke.js`, `README.md`.

**Consumes:** `levels.LEVELS15`, `b.status === 'through'`, `b.objective`, `b.map`.
**Produces:** `data.LEVELS` = 15 entries `{index, world, boss, map}`; save `version: 3`,
`progress.highestLevel 1..15`, `progress.complete`.

- [ ] Failing tests: v2 -> v3 (`highestLevel L` -> `ceil(L/5)`, `complete` kept, deaths `{}`), v1 -> 3 (level 1),
      raw backup; a level pays `sum(levelCoins(stage, world), stage 1..5)` on boss win plus a chest item for the
      climb; flow: card -> climb -> door -> boss arena (hero hp full) -> result; losing to the boss retries the
      boss; level 15 win -> The End; hub unlock rule.
- [ ] Implement: 15 level tiles in the hub; camera follows in x and y; HUD shows the objective ("Find the
      crystals 1/3") and an arrow to the next objective piece; platforms, objects and door drawn plainly (art is
      Task 5); remove the 75-level wave data, the wave sim and `sim:balance`; `npm run sim -- --check` now fights
      only the 15 bosses (bot, expected gear, >= 10/20 wins).
- [ ] e2e: play level 1 by scripted keys (or drive `app.battle` along `reach`'s route) to the button, through the
      door, win the boss, reach level 2; load a v2 save; screenshots of hub, climb, boss. Look at them.
- [ ] README RU+EN updated. Gate. Commit `feat: play fifteen platform levels`.

### Task 4: Fifteen different bosses

**Files:** Create `js/boss_moves.js` (shared move library), `js/boss_list.js` (15 definitions); rewrite
`js/bosses.js`; modify `js/combat.js`, `js/worlds.js`, `js/data.js`, `tools/bot.js`, tests.

**Produces:** `b.hazards: [{kind, x, y, w, h, warn, until, damage}]` (arena hazards with telegraphs, drawn by
art); optional arena platforms per boss `arena: [{x, y, w}]` (one-way, via `b.map`-independent arena support);
boss ids and names exactly as the spec's boss table, one per world in order.

- [ ] Failing tests per boss: each signature attack telegraphs >= 0.4 s, hurts a hero who stays, spares one who
      does the intended dodge; every boss has a distinct pair of signature move ids (no two equal sets).
- [ ] Implement; teach the bot to leave warned areas and jump floor attacks. `npm run sim -- --check`: bot wins
      >= 10/20 against every boss with expected gear; tune boss numbers only.
- [ ] Simple but distinct placeholder shapes so the game stays playable. Gate. Commit `feat: fifteen distinct bosses`.

### Task 5: Level art and fifteen backgrounds

**Files:** Create `js/scenery.js` (15 painters), `js/art_platform.js` (tiles, platforms, objects, hazards);
modify `js/art.js`, `index.html`, tests.

- [ ] Failing tests with the mock canvas used in `tests/art.test.js`: each world's painter draws and no two
      produce the same call sequence; every map char has a visual; falling platforms shake before they fall; hazard
      warnings are drawn.
- [ ] Implement per the spec "Backgrounds"; tiles themed per world; draw only what the camera sees; cache static
      layers on an offscreen canvas where available. Screenshot every level and LOOK at all 15; fix what is
      unreadable (platform edges, hazards and items must stand out). Frame draw under 8 ms in headless Chromium.
- [ ] Gate. Commit `feat: level art and fifteen backgrounds`.

### Task 6: Boss art

**Files:** Create `js/sprites_bosses.js` (split in two files if over 500 lines); modify `js/art.js`, `index.html`,
tests.

- [ ] Failing test: each of the 15 boss ids has its own drawer, distinct call sequences, a telegraph pose per
      signature attack.
- [ ] Implement distinct silhouettes per the spec's boss table; screenshot each boss mid-telegraph and look at
      them. Gate. Commit `feat: fifteen boss sprites`.
