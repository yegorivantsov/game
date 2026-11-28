# Shard Heroes Demo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A playable demo of the side-view fantasy action game (world 1: 4 levels + boss, 3 heroes, 3 weapons, stones, chests, shop, sound, save) that runs from `index.html` on a Mac.

**Architecture:** Plain `<script>` files (no ES modules, no dependencies, no asset files) sharing one global namespace `SH`. Pure logic (`data`, `rules`, `economy`, `save`, `combat`) is written so it also loads in Node via `require`; the browser-only parts (`art`, `audio`, `ui`, `main`) sit on top. Combat is a deterministic fixed-step simulation, so a headless Node bot can balance it.

**Tech Stack:** Vanilla JS, Canvas 2D, WebAudio, `localStorage`; Node 22 `node:test` for tests; Playwright (pre-installed) for the browser smoke test.

**Spec:** `docs/superpowers/specs/2026-11-28-boss-rush-demo-design.md`

## Global Constraints

- Runs by double-clicking `index.html` (`file://`); no server, no internet, no npm dependencies, no image/audio files.
- Plain scripts only (ES modules are blocked on `file://`). Every logic file ends with the UMD tail shown in Task 1 so `require()` works in Node.
- Rarities in order: Normal, Medium, Rare, Super Rare, Epic, Legendary, Mythic, Special; multipliers `[1.0, 1.1, 1.25, 1.45, 1.7, 2.0, 2.4, 3.0]`; chest odds `[55, 25, 10, 5, 3, 1.5, 0.45, 0.05]` %.
- Boss chest is Rare (index 2) or better; pity: after 10 chests without Epic+ (index >= 4) the next chest is Epic or better.
- Damage = `base * rarityMult * (1 + 0.1 * weaponLevel) * (1 + stoneBonus)`.
- Enemy HP and damage x1.25 per level; world 2 x2.2 (world 1 only in the demo, keep the parameter); boss HP = 6x a normal enemy.
- Death restarts the same level, coins and upgrades kept; enemy damage x(1 - 0.1 * deaths on that level), floor 0.7; deaths reset on a win.
- Controls (by `event.code`, so they work on any keyboard layout): arrows/`KeyA`/`KeyD` move, `Space` jump, `KeyJ` attack (3-hit combo), `KeyK` dash (0.25 s invulnerable, 0.8 s cooldown), `KeyL` special (8 s cooldown), `KeyM` mute.
- Enemies telegraph every attack for >= 0.4 s before damage.
- Hand-drawn look, 3 parallax layers (camera factors 0.2 / 0.5 / 1.0), original designs only (no characters from existing games).
- Code style: 2-space indent, `const`/`let`, semicolons; tests run with `npm test`.

## Review Focus

- Corrupt, missing, wrong-version or unwritable `localStorage` -> fresh save, game still starts (Task 2).
- Russian/other keyboard layout, opposing keys held, keys held across a pause -> controls still correct (Task 8).
- Tab hidden / window blurred / huge frame time -> game pauses, `dt` clamped to 1/30 s, no teleporting through enemies (Tasks 4, 8).
- Buying or upgrading with too few coins, at max level, or into a full socket -> refused, state unchanged, coins never negative (Task 3).
- Browsers block audio before a user gesture -> audio starts on the first key press and a muted/blocked context never throws (Task 7).

---

## File Structure

```
index.html            canvas + ordered <script> tags
package.json          scripts: test, sim, e2e (no dependencies)
README.md             how to play on a Mac
js/data.js            tables: RARITIES, HEROES, WEAPONS, STONE_STATS, ENEMIES, LEVELS, ECONOMY
js/rules.js           pure formulas + chest roll
js/economy.js         pure state-changing actions on a SaveData object
js/save.js            SaveData shape, load/write with injectable storage
js/combat.js          deterministic battle simulation
js/art.js             canvas drawing, parallax, particles
js/audio.js           WebAudio synth sfx + music
js/ui.js              screens (hero select, hub, battle HUD, chest, result)
js/main.js            input, game loop, screen state machine
tools/bot.js          bot controller for the simulator
tools/sim.js          headless balance simulator
tests/*.test.js       node:test unit tests
tests/e2e/smoke.js    Playwright browser smoke test
```

Namespace tail used by every logic file (copy exactly):

```js
(function (root) {
  const SH = (root.SH = root.SH || {});
  SH.NAME = { /* exports */ };
  if (typeof module !== 'undefined') module.exports = SH.NAME;
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

Inside Node, a file that needs another module uses `const x = (typeof require !== 'undefined') ? require('./x.js') : SH.x;` (inside the IIFE).

---

### Task 1: Data tables and rules

**Files:**
- Create: `package.json`, `js/data.js`, `js/rules.js`, `tests/rules.test.js`

**Interfaces:**
- Produces `SH.data`: `RARITIES: {id:string,name:string,mult:number,weight:number,color:string}[]` (8, ordered); `HEROES: {id,name,cls:'light'|'medium'|'heavy',hp,speed,armor,ownWeapon:'sword'|'bow'|'staff',special:'arrowRain'|'fireball'|'shieldCharge',colors:{body,head,cape}}[]` (lirel light/bow, merlon medium/staff, bronn heavy/sword); `WEAPONS: {type,name,baseDamage,reach,ranged:boolean}[]` (sword, bow, staff); `STONE_STATS: {stat:'damage'|'crit'|'health'|'speed',base:number}[]` — an array looked up with `.find(s => s.stat === stat)`; bases `damage 0.10, crit 0.05, health 0.10, speed 0.05` (each is multiplied by the stone's rarity mult); `ENEMIES: {id,name,hp,damage,speed,windup,ranged?:boolean}[]` (goblin, wolf, mushroom, troll boss); `LEVELS: {world:1,index:1|2|3|4|5,waves:{enemy:string,count:number}[][],boss?:string}[]`; `ECONOMY = {CHEST_PRICE:120, MAX_LEVEL:10, HERO_LEVEL_SCALE:0.08, PITY_THRESHOLD:10, PITY_MIN_RARITY:4, BOSS_MIN_RARITY:2, MERCY_STEP:0.1, MERCY_FLOOR:0.7, ENEMY_LEVEL_GROWTH:1.25, WORLD2_MULT:2.2, BOSS_COIN_MULT:3}`; all rules read these constants instead of repeating the numbers.
- Produces `SH.rules`:
  - `rarityMult(r:number):number`
  - `socketCount(r:number):number` — rarity 0-1 -> 1, 2-3 -> 2, 4-5 -> 3, 6-7 -> 4
  - `attackDamage(base:number, rarity:number, weaponLevel:number, stoneBonus:number):number`
  - `stoneBonus(stones:{stat:string,rarity:number}[], stat:string):number` = sum of `STONE_STATS[stat].base * rarityMult(rarity)`
  - `enemyStats(def, levelIndex:number, world:number):{hp:number,damage:number}`
  - `mercyMultiplier(deaths:number):number`
  - `rollChest(rng:()=>number, pity:number, minRarity?:number):{rarity:number,pity:number}`
  - `upgradeCost(level:number, kind:'hero'|'weapon'):number` = `round((kind==='hero'?30:25) * 1.35^level)`; `MAX_LEVEL = 10` (exported from `SH.rules`, equal to `ECONOMY.MAX_LEVEL`)
  - `levelCoins(levelIndex:number, world:number):number` = `round(40 * 1.25^(index-1) * (world===2?2.2:1) * (index===5?3:1))` (round once, after all factors)

- [ ] **Step 1: Write failing tests** in `tests/rules.test.js` (`node:test`, `node:assert/strict`), one test each:
  - `rarity table`: 8 entries, mults equal the Global Constraints array, weights sum to 100.
  - `attackDamage`: `(10,7,0,0)===30`, `(10,0,5,0)===15`, `(10,2,0,0.2)` close to `15`.
  - `socketCount`: `[0..7] -> [1,1,2,2,3,3,4,4]`.
  - `stoneBonus` of two damage stones sums with their rarity mults.
  - `enemyStats`: level 3 hp equals `def.hp*1.5625`; world 2 level 1 equals `def.hp*2.2`.
  - `mercyMultiplier`: `0->1`, `2->0.8`, `5->0.7`.
  - `rollChest`: `rng=()=>0` -> rarity 0; `()=>0.99999` -> 7; `minRarity=2` with `()=>0` -> 2; `pity=10` with `()=>0` -> rarity >= 4 and returned `pity===0`; `pity=3` with `()=>0` -> `pity===4`; any roll with rarity >= 4 returns `pity===0`.
  - `chest distribution`: 100k rolls with a seeded LCG (`mulberry32`) put 54-56% in Normal.
  - `upgradeCost(0,'hero')===30`, `upgradeCost(1,'weapon')===34`; `levelCoins(1,1)===40`, `levelCoins(5,1)===293`.
- [ ] **Step 2: Run** `node --test "tests/*.test.js"` — expect FAIL (modules missing).
- [ ] **Step 3: Implement** `package.json` (`"scripts": {"test": "node --test \"tests/*.test.js\"", "sim": "node tools/sim.js", "e2e": "node tests/e2e/smoke.js"}`), `js/data.js`, `js/rules.js` to the signatures above. Hero/enemy base numbers are placeholders that Task 5 tunes (start: hp 100/80/160, enemy goblin hp 30 dmg 8, wolf hp 22 dmg 10 fast, mushroom hp 26 dmg 9 ranged, troll hp 180 dmg 20). LEVELS: L1-L4 each have exactly 3 waves (L1 goblins only, L2 adds wolves, L3 adds mushrooms, L4 a mix with more of each), L5 has no waves and `boss:'troll'`.
- [ ] **Step 4: Run** `npm test` — expect all PASS.
- [ ] **Step 5: Commit** `git add -A && git commit -m "feat: data tables and rules"`

### Task 2: Save module

**Files:** Create `js/save.js`, `tests/save.test.js`

**Interfaces:**
- Produces `SH.save`: `defaultSave():SaveData`, `createStore(storage:{getItem,setItem}|null):{load():SaveData, write(s:SaveData):boolean}`, constant `KEY='shardHeroes.save'`, `VERSION=1`.
- `SaveData = {version:1, coins:number, heroes:{[id]:{level:number}}, unlocked:string[], selectedHero:string, weapons:{uid:string,type:string,rarity:number,level:number,stones:string[]}[], stones:{uid:string,stat:string,rarity:number}[], skins:{uid:string,rarity:number}[], equippedSkin:string|null, equippedWeapon:string, progress:{highestLevel:number,deaths:{[levelIndex]:number}}, pity:number, muted:boolean, nextUid:number}`. Default: 0 coins, unlocked `['lirel','merlon','bronn']`, one Normal level-0 weapon per demo type (uids `w1..w3`), highestLevel 1.

- [ ] **Step 1: Failing tests**: `default has 3 unlocked heroes and 3 Normal weapons`; `write then load round-trips`; `corrupt JSON -> default`; `wrong version -> default`; `missing fields are filled from default` (stored `{version:1,coins:5}` loads with coins 5 and all other defaults); `storage that throws on setItem -> write returns false, load still works`; `null storage -> in-memory only, write returns false`.
- [ ] **Step 2: Run** `node --test tests/save.test.js` — FAIL.
- [ ] **Step 3: Implement** `js/save.js`; wrap every storage call in `try/catch`; merge loaded data over `defaultSave()` shallowly per top-level key.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: save store`

### Task 3: Economy actions

**Files:** Create `js/economy.js`, `tests/economy.test.js`

**Interfaces:**
- Consumes: `SH.rules`, `SH.data`, `SaveData` (Task 2).
- Produces `SH.economy` — each returns `{ok:boolean, reason?:'coins'|'max'|'sockets'|'missing', ...}` and mutates the save **only when ok**:
  - `upgradeHero(save, heroId)`, `upgradeWeapon(save, weaponUid)` — cost via `upgradeCost`, cap `MAX_LEVEL`.
  - `socketStone(save, weaponUid, stoneUid)` / `unsocketStone(save, weaponUid, stoneUid)` — limited by `socketCount(weapon.rarity)`.
  - `buyChest(save, rng)` — price 120; returns `{ok, item}`; uses and updates `save.pity`.
  - `grantLevelReward(save, levelIndex, rng)` — adds `levelCoins`, rolls a chest on levels 1-4 (normal odds) and a chest with `minRarity=2` on level 5, bumps `progress.highestLevel`, clears that level's deaths.
  - `openChest(save, rng, minRarity?)` -> item: weapon 40% / stone 45% / skin 15%, with fresh `uid` from `nextUid`.
  - `recordDeath(save, levelIndex)`.
  - `equipSkin(save, uid|null)`, `selectHero(save, id)`.
  - `battleLoadout(save):{heroId:string, heroLevel:number, weapon:{type:string,rarity:number,level:number,stones:{stat:string,rarity:number}[]}, skinRarity:number|null}` — resolves `selectedHero`, `equippedWeapon` and socketed stone uids into the shape `createBattle` takes.
  - Item shape returned by `openChest`/`buyChest`: `{kind:'weapon', uid,type,rarity,level:0,stones:[]}` | `{kind:'stone', uid,stat,rarity}` | `{kind:'skin', uid,rarity}`; the item is also appended to `save.weapons` / `save.stones` / `save.skins`. A stone is "socketed" when its uid is in some weapon's `stones`; it stays in `save.stones`, and inventory = `save.stones` not socketed.

- [ ] **Step 1: Failing tests**: `upgradeHero spends coins and raises level`; `upgrade with too few coins -> {ok:false,reason:'coins'} and save deep-equals before`; `upgrade at level 10 -> reason 'max'`; `coins never negative after any refused action`; `socketStone fills up to socketCount then refuses with 'sockets'`; `unsocket returns stone to inventory`; `buyChest costs 120, adds item, refuses at 119 coins`; `pity counter increments over 10 non-Epic chests and the 11th is Epic+` (use `rng=()=>0`); `boss reward chest is >= Rare`; `grantLevelReward(save,5,...)` adds 293 coins, raises highestLevel only when higher; `recordDeath` increments, win clears.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** `js/economy.js`; copy-on-write is not needed, but check every precondition before the first mutation.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: economy actions`

### Task 4: Combat simulation

**Files:** Create `js/combat.js`, `tests/combat.test.js`

**Interfaces:**
- Consumes: `SH.data`, `SH.rules`.
- Produces `SH.combat`:
  - `createBattle({heroId:string, weapon:{type,rarity,level,stones:{stat,rarity}[]}, heroLevel:number, levelIndex:number, deaths:number, seed:number}):Battle`
  - `stepBattle(b:Battle, input:Input, dt:number):void` — clamps `dt` to `1/30`; fixed internal substeps.
  - `Input = {left,right,jump,attack,dash,special:boolean}` (`jump/attack/dash/special` are "pressed this step").
  - `Battle = {status:'running'|'won'|'lost', time, hero:{x,y,vx,vy,hp,maxHp,facing:1|-1,invulnUntil,dashCd,specialCd,combo:0|1|2}, enemies:{id,type,x,y,hp,maxHp,state:'idle'|'windup'|'attack'|'dead',phase?:1|2|3}[], projectiles:[], wave:number, coinsEarned:number, events:{type:'hit'|'hurt'|'dash'|'special'|'telegraph'|'enemyDead'|'phase'|'win'|'lose',x:number,y:number}[]}`; `events` is cleared at the start of every `stepBattle`. Arena width 1600, ground y 0.
- Specials: `arrowRain` (area damage 2.5x at 300 px ahead, radius 160), `fireball` (projectile, area radius 120, 2.0x), `shieldCharge` (dash 260 px, 1.5x damage, knockback). Special cooldown 8 s. Hero level scales max HP and damage by `1 + HERO_LEVEL_SCALE * heroLevel`. Stone stats: `damage` -> the `stoneBonus` argument of `attackDamage`; `crit` -> crit chance (hit deals x2); `health` -> max HP x(1+bonus); `speed` -> move speed x(1+bonus). Ranged weapons (`bow`, `staff`) fire a projectile on attack; melee (`sword`) hits within `reach`. Combo multipliers `[1, 1, 1.5]`, combo window 0.6 s. A hero hitting with its `ownWeapon` type deals x1.15.

- [ ] **Step 1: Failing tests** (use a fixed `seed`, a goblin dummy placed at a known x):
  - `holding right for 1 s moves hero speed*1 px and stops at arena bounds`.
  - `jump leaves the ground and lands; no mid-air jump`.
  - `three attacks in 0.6 s windows deal [1,1,1.5] x attackDamage to a dummy`.
  - `dash: hero takes 0 damage during 0.25 s, dash again before 0.8 s is ignored`.
  - `enemy emits 'telegraph' and deals no damage for the first 0.4 s of its attack`.
  - `each hero's special damages enemies in its area, emits 'special', and a second press within 8 s does nothing`.
  - `three waves: next wave spawns only when the current one is dead; status 'won' and coinsEarned === levelCoins after the last`.
  - `boss emits 'phase' exactly once at <=66% and once at <=33% hp`.
  - `hero hp <= 0 -> 'lost'; hero and last enemy dying in the same step -> 'lost'`.
  - `deaths:3 makes enemy damage x0.7`.
  - `stepBattle(b, input, 5) behaves like dt 1/30` (no tunneling: hero cannot cross an enemy in one call).
  - `same seed + same input sequence -> deep-equal state` (determinism).
- [ ] **Step 2: Run** `node --test tests/combat.test.js` — FAIL.
- [ ] **Step 3: Implement** `js/combat.js`; enemy AI: walk toward hero, within reach enter `windup` (enemy `windup` seconds, >= 0.4) then `attack`; ranged enemies (mushroom) stop at ~350 px and fire projectiles; troll boss adds a ground-slam (area) and a charge, switching pattern at each phase. Use `seed` with `mulberry32` for all randomness.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: combat simulation`

### Task 5: Balance simulator

**Files:** Create `tools/bot.js`, `tools/sim.js`, `tests/sim.test.js`; tune `js/data.js`

**Interfaces:**
- Consumes: `SH.combat`, `SH.rules`, `SH.economy`.
- Produces `tools/bot.js`: `botInput(b:Battle, rng:()=>number):Input` — walks toward the nearest enemy, attacks in range, dashes when an enemy is in `windup` within reach, uses special when off cooldown and enemies are close; add a 0.25 s reaction delay and 15% random misplay so it approximates a casual player.
- Produces `tools/sim.js`: `runFight(heroId, levelIndex, gear, seed):'won'|'lost'`; `expectedGear(heroId, levelIndex)` = starter Normal weapon, no stones, hero/weapon upgrades alternately bought with all coins from the previous levels (using `levelCoins`, no chests). CLI: `node tools/sim.js [--runs 500] [--check]` prints a table hero x level of first-try win rate, and with `--check` exits 1 if any value is outside 60-90%.

- [ ] **Step 1: Failing test** `tests/sim.test.js`: `runFight is deterministic for the same seed`; `expectedGear level 1 has no upgrades, level 5 has more total upgrade levels than level 2`; `a hero with Special-rarity max-level gear beats level 5 in >= 95% of 50 runs`; `a hero with no upgrades loses level 5 in >= 80% of 50 runs` (proves balance has a gradient).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** bot and simulator.
- [ ] **Step 4: Tune** `js/data.js` numbers only (never the formulas) until `node tools/sim.js --runs 500 --check` exits 0 and the table's median is about 75%; also confirm normal enemies die in 3-5 hits and the boss fight lasts 60-90 s (simulator prints average duration; add a `--check` assertion for the 60-90 s boss band). Paste the final table into the commit message.
- [ ] **Step 5: Run** `npm test && npm run sim -- --check` — PASS.
- [ ] **Step 6: Commit** `feat: balance simulator and tuned data`

### Task 6: Art, parallax, effects

**Files:** Create `js/art.js`, `tests/art.test.js`; create `index.html` (canvas 1280x720; script tags in this order, listing only files that exist so far: data, rules, economy, save, combat, art — Tasks 7 and 8 append `audio`, then `ui`, `input`, `main` before `</body>`)

**Interfaces:**
- Consumes: `Battle` (Task 4), `SH.data`.
- Produces `SH.art`:
  - `parallaxOffset(cameraX:number, layer:0|1|2):number` = `-cameraX * [0.2, 0.5, 1.0][layer]`
  - `drawBattle(ctx:CanvasRenderingContext2D, b:Battle, t:number, opts:{skinRarity:number|null, cameraX:number}):void` — three parallax layers (sky/mountains, trees, foreground ground and grass), heroes built from parts (body, head, weapon, cape) colored from `HEROES[].colors`, enemies, boss, telegraph flash (red), projectiles, hit sparks and screen shake from `b.events`.
  - `rarityColor(r:number):string`; skins render a glow aura and particles whose intensity grows with rarity (Special: animated rainbow).
  - `drawBackdrop(ctx, t)` for menus.
  - Hand-drawn feel: outlines drawn with seeded jitter (deterministic per entity id), thick dark strokes, paper-grain overlay; no external images.

- [ ] **Step 1: Failing test** `parallaxOffset`: `(100,0)===-20`, `(100,1)===-50`, `(100,2)===-100`; `rarityColor` returns 8 distinct strings.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** `js/art.js` and `index.html`.
- [ ] **Step 4: Run** `npm test` — PASS.
- [ ] **Step 5: Look at it:** write a throwaway Playwright script in the scratchpad that opens `file:///home/user/game/index.html`, calls `SH.art.drawBattle` on a hand-built battle for each hero and for the boss, and saves screenshots (deviceScaleFactor 1); view them with Read and fix anything unreadable (overlapping, same-colour-as-background, parallax layers indistinguishable).
- [ ] **Step 6: Commit** `feat: art and parallax`

### Task 7: Audio

**Files:** Create `js/audio.js`, `tests/audio.test.js`; modify `index.html` (add the `js/audio.js` script tag after `art.js`)

**Interfaces:**
- Produces `SH.audio`: `createAudio(makeContext:()=>AudioContext|null):{unlock():void, sfx(type:string):void, music(track:'menu'|'battle'|'boss'|null):void, setMuted(m:boolean):void, muted:boolean, handleEvents(events:Battle['events']):void}`.
- `sfx` types: `hit`, `hurt`, `dash`, `special`, `telegraph`, `enemyDead`, `coin`, `chest`, `win`, `lose`, `phase`. Each is a short oscillator/noise envelope (no files). Music: step-sequenced loop (bass + pentatonic-minor melody, ~100 bpm menu/battle, ~130 bpm boss) scheduled ahead with `setTimeout`.
- Nothing is created before `unlock()` (first key press / click); when `makeContext()` returns null or throws, every method is a silent no-op.

- [ ] **Step 1: Failing tests** with a fake context (records created oscillators/gains): `sfx before unlock creates no nodes`; `unlock then sfx('hit') creates >=1 oscillator and starts it`; `muted -> no nodes created`; `makeContext throwing -> all methods are no-ops without throwing`; `handleEvents maps 'hit' to sfx('hit')`; `music('boss') after music('battle') stops the previous loop`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** `js/audio.js`.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: synth audio`

### Task 8: Screens, input, main loop

**Files:** Create `js/ui.js`, `js/input.js`, `js/main.js`, `tests/input.test.js`; modify `index.html` (script tags `ui.js`, `input.js`, `main.js` after `audio.js`)

**Interfaces:**
- Consumes: everything above.
- Produces `SH.input` (in `js/input.js`, pure, loadable in Node): `inputFromKeys(down:Set<string>, pressed:Set<string>):Input` mapping `event.code` values from Global Constraints (`ArrowLeft/KeyA`, `ArrowRight/KeyD`, `Space`, `KeyJ`, `KeyK`, `KeyL`); `left && right` held together -> neither.
- Screens (state machine in `main.js`): `title/hero select` -> `hub` (level map showing 5 levels with locked ones greyed, hero upgrade, weapon upgrade, stone socketing, inventory incl. skins, shop with the 120-coin chest) -> `battle` -> `result` (win: coins + chest opening animation with rarity color burst, `Next level`; loss: `Try again`, same level). All screens work with keyboard (arrows/Enter/Esc) and mouse clicks.
- Loop: `requestAnimationFrame`, fixed step 1/60 accumulator, frame `dt` clamped to 1/30; `visibilitychange`/`blur` pauses and clears held keys; `Esc` pauses in battle; save is written after every economy action and every result.

- [ ] **Step 1: Failing tests** `tests/input.test.js`: `KeyA and ArrowLeft both -> left`; `left+right together -> neither`; `pressed Space -> jump true while merely held Space -> jump false`; `unmapped codes ignored`; `Cyrillic layout`: sending `code:'KeyJ'` with `key:'о'` still attacks (the function receives codes only).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** `js/ui.js`, `js/input.js`, `js/main.js`; screens draw on the same canvas (no DOM), using `SH.art.drawBackdrop`; call `audio.unlock()` on the first `keydown`/`pointerdown`; `KeyM` toggles mute and persists `save.muted`.
- [ ] **Step 4: Run** `npm test` — PASS.
- [ ] **Step 5: Commit** `feat: screens, input and game loop`

### Task 9: Browser smoke test, README, push

**Files:** Create `tests/e2e/smoke.js`, `README.md`

- [ ] **Step 1: Write `tests/e2e/smoke.js`** (Playwright chromium via `require('playwright')`, `--trace off` not applicable): open `file:///.../index.html`; fail on any `console.error`/`pageerror`; assert canvas is not blank (sample pixels differ); pick a hero, enter level 1, hold `KeyD` + press `KeyJ` for 5 s, assert `SH` battle exists and time advanced; set `localStorage` coins to 500 via `page.evaluate`, reload, assert `SH` save has 500 coins; set `localStorage` to `'{bad json'`, reload, assert no page error and default save; screenshot each screen to the scratchpad.
- [ ] **Step 2: Run** `npm run e2e` — expect PASS with no console errors; view the screenshots and fix visible problems.
- [ ] **Step 3: Write `README.md`** (Russian + short English): how to play on a Mac (double-click `index.html`, or `open index.html`), controls, how to run tests/sim, how to add a hero/weapon (edit `js/data.js`).
- [ ] **Step 4: Run the full gate:** `npm test && npm run sim -- --check && npm run e2e` — all PASS; show the output.
- [ ] **Step 5: Commit and push:** `git add -A && git commit -m "feat: smoke test and README"` then `git -c push.negotiate=true push -u origin claude/lucid-noether-qz2dri` (retry up to 4 times on network errors). Do not open a pull request unless asked.
