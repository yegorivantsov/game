# Fifteen Worlds Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Grow the one-world demo into 15 worlds x 5 levels with world-to-world flow, 3 new enemy and 3 new boss archetypes, 3 new heroes with 3 new weapon types, a log-linear scaling/economy, a v2 save with v1 migration, and a simulator that proves balance for every world and hero.

**Architecture:** Same plain-script `SH` namespace and UMD tail as the demo. Worlds, bosses and the 75 levels are data (`js/worlds.js`); a level is addressed everywhere by its global index 1..75. Boss AI, hero specials and drawing primitives move into their own files so no file passes ~500 lines. Balance is tuned in data only, verified by `tools/sim.js` + `tools/grind.js`.

**Tech Stack:** Vanilla JS, Canvas 2D, WebAudio, `localStorage`; Node 22 `node:test`; Playwright for `npm run e2e`.

**Spec:** `docs/superpowers/specs/2026-11-29-fifteen-worlds-design.md` (builds on `docs/superpowers/specs/2026-11-28-boss-rush-demo-design.md`)

## Global Constraints

- Runs from `file://`; no dependencies, no ES modules, no asset files; logic files keep the UMD tail and load in Node.
- No file grows past ~500 lines; `js/art.js` and `js/combat.js` may only shrink. New code goes to the files in File Structure.
- A level is its global index `1..75`: `world = ceil(i/5)`, `stage = (i-1)%5+1`; stage 5 is the boss. World 1 = indices 1-5 (v1 progress stays valid).
- Formulas (constants in `ECONOMY`, never repeated as literals): hero level x`1.08^L` (hp and damage); weapon level x`1.10^L`; `MAX_LEVEL = 60`; `upgradeCost = round(base * 1.12^L)`, base hero 70, weapon 60; `levelCoins(s,w) = round(40 * 1.25^(s-1) * 1.12^(3(w-1)) * (s===5 ? 3 : 1))`; `chestPrice(w) = round(120 * 1.12^(3(w-1)))` with w = highest unlocked world; `bossMinRarity(w) = min(6, 2 + floor((w-1)/3))`; enemy hp `base * 1.25^(s-1) * (1.08*1.10)^E * rarityMult(R)`, damage `base * 1.25^(s-1) * 1.08^E`, `E = w===1 ? 0 : 3(w-1) + WORLD_LEVEL_OFFSET` (default 1), `R = w===1 ? 0 : bossMinRarity(w-1)`.
- Every enemy and boss attack telegraphs >= 0.4 s; boss `ENEMY_COOLDOWN x cooldownMult >= 0.8`; boss hp `hpMult` within 0.8-1.25; troll hp stays exactly 6x goblin.
- Mercy unchanged (x(1 - 0.1 x deaths), floor 0.7); death restarts the same level; deaths keyed by global index.
- Hero class order: every light hero's hp < every medium's < every heavy's; speed the reverse; armor light <= medium <= heavy; two heroes per class.
- All 6 heroes unlocked from the start. New weapons (chest or boss) arrive at the level of the best owned weapon of the same type.
- Balance bands (sim, expected gear, casual bot): first-try win 60-90% (aim median ~75%), normal enemies 3-5 hits, boss 60-90 s; kid bot at mercy floor reaches 40% boss wins within 3 replays.
- Original names and designs only; code style 2-space indent, `const`/`let`, semicolons; `npm test` green after every task.

## Review Focus

- A v1 save mid-world-1 (socketed stones, equipped skin, deaths on level 5), a future-version save (3, 99) and a corrupt save -> v1 loads with nothing lost and its raw text backed up; the others start fresh with a backup; an existing backup is never overwritten (Tasks 2, 12).
- World boundaries: winning level 5/10/.../70 unlocks exactly the next world's level 1, deaths on level 5 never show on level 6, winning level 75 sets `complete` and never unlocks a level 76 or crashes the result screen (Tasks 1, 9).
- Locked worlds and levels cannot be started by keyboard, click, or a hand-edited save (`highestLevel` 999, 0, "x") (Tasks 1, 9).
- Replaying an old world at high power pays that world's coins, never lowers progress, does not make chests cheaper, and its boss weapon never replaces a rarer equipped weapon (Task 1).
- Every enemy, boss, hero and weapon id and every archetype attack has tuning, art and a red >= 0.4 s telegraph; twists and summons keep combat deterministic (Tasks 5-8).

---

## File Structure

```
index.html          script order: worlds, data, rules, economy, save, specials, bosses, combat,
                    draw, sprites, art, audio, input, flow, ui, hub, screens, main
js/worlds.js        NEW  WORLDS (15), BOSSES (15), WAVE_TEMPLATE, buildLevels -> LEVELS (75); data only
js/data.js          re-exports WORLDS/BOSSES/LEVELS; ENEMIES (+role, attacks), HEROES (6), WEAPONS (6, +cooldown), ECONOMY
js/rules.js         level index math, log-linear formulas
js/economy.js       rewards (boss weapon, level inheritance), chest price
js/save.js          v2 shape built from the data tables, v1 migration
js/specials.js      NEW  hero specials + NAMES (moved from combat.js, plus 3 new)
js/bosses.js        NEW  boss AI for troll (moved), golem, sorcerer, beast; twists, summons
js/combat.js        battle core: hero, normal enemies, projectiles, waves (delegates to specials/bosses)
js/draw.js          NEW  drawing primitives moved out of art.js (pen, shape, ell, limb, glow, mix, ...)
js/sprites.js       NEW  art for new enemies, bosses, hero gear and weapons
js/art.js           scenery from world palettes, hero/enemy/projectile/FX drawing, merges sprites
js/flow.js          save repair/roster, level and world helpers for the screens
js/hub.js, js/screens.js, js/main.js   world select, title card, next world, The End
tools/bot.js        skill profiles (casual, kid), dodges for new attacks, new specials
tools/sim.js        per-world and all-world balance check
tools/grind.js      NEW  kid-bot grind check
tests/*             as named per task; tests/e2e/smoke.js gains migration + world transition
```

---

### Task 1: Worlds table, level index math, log-linear scaling and economy

**Files:**
- Create: `js/worlds.js`
- Modify: `js/data.js`, `js/rules.js`, `js/economy.js`, `js/combat.js` (`createBattle`, `levelWaves`, `spawnWave`, `spawnEnemy`, `checkEnd`), `js/flow.js` (levels section, `battleOptions`), `js/hub.js` (`buildMap`, hero-level text), `js/screens.js` (boss name, level label), `js/main.js` (`finishBattle`), `tools/sim.js` (call sites only), `index.html` (`js/worlds.js` first)
- Test: `tests/rules.test.js`, `tests/data.test.js`, `tests/economy.test.js`, `tests/flow.test.js`, `tests/combat.test.js`

**Interfaces:**
- Produces `SH.worlds = { WORLDS, BOSSES, WAVE_TEMPLATE, LEVELS, buildLevels(worlds) }` (no dependencies):
  - `WORLDS[i] = {id:1..15, name, roster:{melee, fast, ranged, extra:string|null}, boss:string}` in spec order (names and boss names from the spec table). Until Tasks 5-7 land, rosters use only existing archetypes: write the spec roster with skeleton->goblin, bat->wolf, imp->mushroom.
  - `BOSSES[i] = {id, name, archetype}`; ids `troll, marshSnapper, magmaGolem, frostWitch, duneLion, crystalGolem, stormCaller, graveTroll, thunderApe, coralColossus, skyQueen, clockworkTitan, brambleKing, lavaHound, shadowLord`; every `archetype: 'troll'` for now.
  - `WAVE_TEMPLATE[stage-1]` = world 1's current waves (stages 1-4) with enemies replaced by slots `'melee'|'fast'|'ranged'` (goblin/wolf/mushroom).
  - `LEVELS[i] = {index:i+1, world, stage, waves:{enemy,count}[][], boss?:string}`; extra rule: stages 3-4, last wave, the melee group's count -1 and `{enemy: extra, count: 1}` appended.
- Produces `SH.data`: `WORLDS, BOSSES, LEVELS` (re-exported from worlds); ENEMIES rows gain `role:'melee'|'fast'|'ranged'|'boss'` and `attacks:string[]` (goblin `['melee']`, wolf `['melee']`, mushroom `['spore']`, troll `['melee','slam','charge']`); `ECONOMY` = `{CHEST_PRICE:120, MAX_LEVEL:60, HERO_LEVEL_GROWTH:1.08, WEAPON_LEVEL_GROWTH:1.10, HERO_COST_BASE:70, WEAPON_COST_BASE:60, COST_GROWTH:1.12, LEVELS_PER_WORLD:3, WORLD_LEVEL_OFFSET:1, COIN_BASE:40, ENEMY_LEVEL_GROWTH:1.25, BOSS_COIN_MULT:3, BOSS_MIN_RARITY:2, BOSS_RARITY_STEP:3, BOSS_RARITY_CAP:6, PITY_THRESHOLD:10, PITY_MIN_RARITY:4, MERCY_STEP:0.1, MERCY_FLOOR:0.7}` (`HERO_LEVEL_SCALE` and `WORLD2_MULT` removed).
- Produces `SH.rules` (add/replace): `STAGES_PER_WORLD=5`, `MAX_LEVEL=60`, `worldOf(i):number|null`, `stageOf(i):number|null`, `levelIndexOf(world, stage):number|null` (null for anything out of range or non-integer), `heroLevelMult(L)`, `attackDamage(base, rarity, weaponLevel, stoneBonus)` (= base x rarityMult x 1.10^wl x (1+stone)), `coinWorldMult(w)`, `levelCoins(stage, world)`, `upgradeCost(level, kind)`, `chestPrice(world)`, `bossMinRarity(world)`, `expectedRarity(world)`, `enemyWorldLevels(world)`, `enemyStats(def, stage, world):{hp,damage}`, `recommendedHeroLevel(world)` (= 3(w-1)).
- Produces `SH.economy`: `grantLevelReward(save, levelIndex, rng) -> {ok, coins, item, worldCleared:boolean, complete:boolean}` (unlocks `min(i+1, 75)`; on 75 sets `save.progress.complete = true`); `grantBossWeapon(save, world, rng) -> item` (own type of `save.selectedHero`, rarity from `rollChest(rng, pity, bossMinRarity(world))`, level = best owned level of that type; auto-equips only if rarer than the equipped weapon, moving the old weapon's stones into it); `chestPrice(save)` (by `worldOf(progress.highestLevel)`); `buyChest` charges it; `openChest` weapons get the best owned level of their type; `freshUid(save, prefix)` exported (the existing `nextUid`).
- Produces `SH.flow`: `levelDef(i)`, `isLevelUnlocked`, `lastLevel()` (75), `nextLevel(i)` (i+1 across worlds, null after 75), `isWorldUnlocked(save, w)` (`highestLevel >= levelIndexOf(w,1)`), `worldLevels(w)`, `worldName(w)`, `bossName(i):string|null`. `battleOptions` stops setting `opts.world`.
- Produces `SH.combat`: `createBattle` reads only global `opts.levelIndex` and sets `b.world`, `b.stage`; a boss level spawns `BOSSES[boss].archetype`; `spawnEnemy(b, type, x, bossId?)` makes an enemy a boss iff its ENEMIES `role === 'boss'` (sets `phase`, `roarUntil`, `bossId`); `checkEnd` pays `levelCoins(b.stage, b.world)`.
- Hub map (interim, Task 9 replaces it): shows the 5 levels of `worldOf(app.sel.level)` with the world name and boss name; levels labelled by stage.

- [ ] **Step 1: Write failing tests** (update the existing ones named here, add the rest):
  - rules `level index math`: `worldOf` 1->1, 5->1, 6->2, 75->15, 0/76/2.5/'5' -> null; `stageOf` 5->5, 6->1, 75->5; `levelIndexOf(2,1)===6`, `(15,5)===75`, `(16,1)` and `(1,6)` -> null.
  - rules `attackDamage`: `(10,7,0,0)===30`, `(10,0,5,0)` close to `16.1051`, `(10,2,0,0.2)` close to `15`; `heroLevelMult(0)===1`, `heroLevelMult(10)` close to `2.158925`.
  - rules `upgrade cost and level coins`: `upgradeCost(0,'hero')===70`, `upgradeCost(1,'weapon')===67`, `upgradeCost(10,'hero')===217`, `MAX_LEVEL===60===ECONOMY.MAX_LEVEL`; `levelCoins(1,1)===40`, `(5,1)===293`, `(1,2)===56`, `(5,15)===34196`; `chestPrice(1)===120`, `(2)===169`, `(15)===14007`.
  - rules `boss rarity floors`: `bossMinRarity` 1,2,3 -> 2; 4 -> 3; 7 -> 4; 10 -> 5; 13,15 -> 6; `expectedRarity` 1 -> 0, 2 -> 2, 5 -> 3; `recommendedHeroLevel` 1 -> 0, 2 -> 3, 15 -> 42.
  - rules `enemyStats`: world 1 stage 3 hp `def.hp*1.5625` (unchanged); world 2 stage 1 hp close to `def.hp*2.48986`, damage close to `def.damage*1.36049`; world 15 stage 5 hp close to `def.hp * 1.25**4 * (1.188)**43 * 2.4`.
  - rules `data tables shape` / data `levels`: 15 WORLDS with distinct names and distinct boss ids; 75 LEVELS with `index === position+1`, consistent world/stage; stages 1-4 have 3 waves and no boss; stage 5 has no waves and `boss === WORLDS[w-1].boss`; every wave enemy is a non-boss ENEMIES id; every BOSSES archetype has `role 'boss'`; world 1's five levels deep-equal a literal copy of today's `LEVELS` waves (goblin/wolf/mushroom counts); world 6 stage 3 wave 3 contains its extra enemy once and one melee fewer than world 1's.
  - data: `the boss never attacks back to back` iterates BOSSES archetypes.
  - economy `grantLevelReward(save,5,...)`: adds 293 coins, `highestLevel` becomes 6 (was capped at 5; update the old assertion), `worldCleared === true`, item is a weapon of the selected hero's own type with rarity >= 2; again on a save at highestLevel 9 leaves 9.
  - economy `winning level 75 sets complete and keeps highestLevel 75`; `grantLevelReward(save, 76)` -> `{ok:false, reason:'missing'}`, save unchanged.
  - economy `boss weapon floors by world`: with `rng=()=>0`, level 10 -> rarity 2, level 20 -> rarity 3, level 75 -> rarity 6.
  - economy `boss weapon is equipped only when rarer and takes the stones along`: equipped Rare bow with one stone, boss gives Super Rare -> new bow equipped, stone moved, old bow has none; equipped Mythic bow -> not replaced.
  - economy `new weapons inherit the best level of their type`: own bow level 7, chest bow -> level 7; a chest weapon of a type the save does not own -> 0.
  - economy `chest price follows the highest unlocked world`: highestLevel 6 -> buyChest costs 169, refused at 168 with save unchanged; replaying level 1 there pays 40.
  - economy `recordDeath(save, 6)` sets `deaths[6]` and leaves `deaths[5]` alone.
  - flow `levels`: `nextLevel(5)===6`, `nextLevel(75)===null`, `lastLevel()===75`, `isWorldUnlocked(s,2)` false at highestLevel 5, true at 6; `bossName(5)==='Ancient Troll'`, `bossName(4)===null`; repairSave clamps highestLevel 99 -> 75 (update the old 5), 0 -> 1 and 'x' -> 1; `battleOptions(s, 6)` -> locked; `opts` has no `world`.
  - combat `a world 2 battle scales enemies`: `createBattle({levelIndex: 6, ...})` has `b.world===2`, `b.stage===1`, each first-wave enemy's `maxHp` equals `enemyStats(def, 1, 2).hp`; `level 10 spawns its boss row's archetype with phase 1 and bossId 'marshSnapper'`.
- [ ] **Step 2: Run** `npm test` — expect the new/updated tests to FAIL.
- [ ] **Step 3: Implement** `js/worlds.js`, then the data/rules/economy/flow/combat changes to the signatures above, then the call sites (hub, screens, main, sim: `levelCoins(stage, world)`, `enemyStats(def, stage, world)`, sim's `LEVEL_IDS` = world 1 indices until Task 3). Hub hero text reads `+8% health and damage per level` from `HERO_LEVEL_GROWTH`.
- [ ] **Step 4: Run** `npm test` — PASS. `npm run sim -- --runs 50` prints a table (world 1 is out of band now: costs changed; Task 10 retunes).
- [ ] **Step 5: Commit** `git add -A && git commit -m "feat: 15-world table, global level index, log-linear scaling"`

### Task 2: Save v2 with v1 migration

**Files:**
- Modify: `js/save.js`, `js/flow.js` (`repairSave`, `saveProblem`, new `storedVersion`), `js/main.js` (`loadGame`), `tests/e2e/smoke.js` (the bad-save case uses `version: 99`, a valid v2 save is no longer "wrong"; the stored fresh save must have `version === 2`)
- Test: `tests/save.test.js`, `tests/flow.test.js`

**Interfaces:**
- Consumes: `data.HEROES`, `data.WEAPONS`, `economy.freshUid` (Task 1).
- Produces `SH.save`: `VERSION = 2`; `defaultSave()` built from the tables: every hero level 0 and unlocked (table order), one Normal level-0 weapon per WEAPONS type with uids `w1..wN` in table order, `equippedWeapon` = uid of `HEROES[0].ownWeapon`, `progress = {highestLevel:1, deaths:{}, complete:false}`, `nextUid = N+1`; `migrate(stored):object|null` (version 1 -> same data with `version:2`; version 2 -> as is; anything else -> null); `createStore().load()` migrates before merging.
- Produces `SH.flow`: `repairSave` also guarantees every HEROES id in `heroes` and `unlocked`, at least one weapon of every WEAPONS type (Normal, level 0, `freshUid(save,'w')`), and `progress.complete === true || false`; `saveProblem(storage, key, okVersions:number[])` (main passes `[1, SH.save.VERSION]`); `storedVersion(storage, key):number|null`.
- main `loadGame`: `migrated = storedVersion(...) === 1`; backup with `backupCandidate(problem, repaired || migrated, raw)`; notice `Your saved game was updated for the 15 worlds.` when migrated (instead of the "repaired" notice).

- [ ] **Step 1: Write failing tests:**
  - save `default unlocks every hero and owns one Normal weapon per type` (replaces the 3-hero test): `unlocked` deep-equals HEROES ids, weapons length === WEAPONS length with uids `w1..wN`, `VERSION === 2`, `progress.complete === false`, equipped weapon is lirel's bow.
  - save `a v1 save loads as v2 and keeps everything`: stored literal `{version:1, coins:345, heroes:{lirel:{level:4}, merlon:{level:0}, bronn:{level:2}}, unlocked:['lirel','merlon','bronn'], selectedHero:'bronn', weapons:[w1..w3 starters, {uid:'w7',type:'bow',rarity:4,level:5,stones:['s8']}], stones:[{uid:'s8',stat:'damage',rarity:3}], skins:[{uid:'k9',rarity:2}], equippedSkin:'k9', equippedWeapon:'w7', progress:{highestLevel:5, deaths:{5:2}}, pity:4, muted:true, nextUid:10}` -> loads with `version 2` and every one of those fields deep-equal, `progress.deaths[5] === 2`.
  - save `future, zero, string and missing versions load the default` (3, 99, 0, '1', absent); update `wrong version -> default` to use version 99.
  - flow `repairSave adds missing heroes and a starter weapon per missing type` (save with only lirel and a bow -> all heroes unlocked, one weapon per type, unique uids, `repaired === true`); a migrated v1 literal from above passes `repairSave` keeping its items and getting the missing types (none until Task 8, so assert "every type owned").
  - flow `saveProblem accepts listed versions only`: v1 and v2 -> null, v3 / junk / non-object -> 'unreadable'; `storedVersion` returns 1, 2, null (empty, junk, throwing storage).
- [ ] **Step 2: Run** `node --test tests/save.test.js tests/flow.test.js` — FAIL.
- [ ] **Step 3: Implement** `js/save.js` (requires `./data.js`), the flow changes, then `loadGame`.
- [ ] **Step 4: Run** `npm test` — PASS; `npm run e2e` — PASS (if Playwright is installed).
- [ ] **Step 5: Commit** `feat: save v2 with v1 migration and roster repair`

### Task 3: Simulator over 15 worlds, kid bot and grind check

**Files:**
- Modify: `tools/sim.js`, `tools/bot.js`
- Create: `tools/grind.js`
- Test: `tests/sim.test.js`

**Interfaces:**
- Consumes: `economy.grantBossWeapon`, `rules.levelCoins`, `rules.worldOf/stageOf/levelIndexOf` (Task 1).
- Produces `tools/bot.js`: `PROFILES = {casual:{reaction:0.25, misplay:0.15}, kid:{reaction:0.35, misplay:0.25}}`; `botInput(b, rng, profile = PROFILES.casual)` (every use of the delay/misplay constants reads the profile); `REACTION_DELAY`, `MISPLAY_CHANCE` stay exported (casual values).
- Produces `tools/sim.js`: `expectedSave(heroId, levelIndex):SaveData` (default save, hero selected, own weapon equipped; for every level below `levelIndex` in order: add `levelCoins(stage, world)`, on a boss level call `grantBossWeapon(s, world, () => 0)`, then `spendAll`); `spendAll(save, heroId)` (today's alternating rule, hero first); `gearOf(save):{heroLevel, weapon}`; `expectedGear(heroId, levelIndex) = gearOf(expectedSave(...))`; `simulate(heroId, levelIndex, gear, seed, opts?:{profile?, deaths?}) -> {result, time}`; `runFight(heroId, levelIndex, gear, seed)`; `hitsToKill(heroId, levelIndex, gear, enemyId)` (uses the level's stage and world); `parseArgs(argv) -> {worlds:number[], runsFor(world):number, check:boolean} | {error:string}`; `main(argv)`.
- Produces `tools/grind.js`: `KID_DEATHS = 3`, `MAX_GRIND_REPLAYS = 3`, `GRIND_TARGET = 0.4`; `replayCoins(world)` (= sum of `levelCoins(s, world)` for s 1-4); `grindReplays(heroId, world, opts?:{runs=12, maxReplays=6, save?}) -> {replays, winRate}` (boss of `world`, kid profile, `deaths: KID_DEATHS`, start from `opts.save` or else `expectedSave(heroId, bossIndex)`, add `replayCoins` + `spendAll` per replay until win rate >= target or maxReplays); `grindTable(worlds, heroIds) -> {rows, problems:string[]}`.
- CLI: `node tools/sim.js [--world N] [--runs R] [--check]`. No `--world`: worlds 1-15, 150 runs for world 1 and 30 for the others; `--world N`: 200 runs; `--runs R` overrides all. Per world it prints the hero x stage table (win rate, avg won time), boss average per hero and hits-to-kill; `--check` adds the grind table and exits 1 on any out-of-band value (win 60-90%, boss 60-90 s, hits 3-5, replays <= 3); always prints `elapsed N s`. Bad arguments print usage and exit 2.

- [ ] **Step 1: Write failing tests** in `tests/sim.test.js`:
  - `parseArgs defaults and overrides`: `[]` -> 15 worlds, `runsFor(1)===150`, `runsFor(2)===30`; `['--world','3']` -> `[3]`, `runsFor(3)===200`; `['--runs','40']` -> `runsFor(1)===40`, `runsFor(9)===40`; `['--world','16']`, `['--world','x']`, `['--runs','0']` -> `error`.
  - `expectedGear crosses worlds`: for every hero, level 6 gear has own weapon type, rarity >= 2 and more upgrade levels than level 5; level 5 rarity 0 (keep the old level-1/level-5 test).
  - `expectedGear at level 75 stays below MAX_LEVEL` (hero and weapon level < 60, every hero).
  - `replayCoins(1) === 231`.
  - `the kid bot wins level 1 less often than the casual bot` (30 seeds, same expected gear, lirel).
  - `grindReplays is deterministic and a max-gear hero needs 0 replays in world 1` (`opts.save`: hero level 60, equipped own weapon Special level 60).
- [ ] **Step 2: Run** `node --test tests/sim.test.js` — FAIL.
- [ ] **Step 3: Implement** bot profiles, sim, grind.
- [ ] **Step 4: Run** `npm test` — PASS (sim tests must stay under ~60 s total). Then `time npm run sim -- --check`: it may exit 1 (balance comes in Tasks 10-11) but must finish; if it takes over 120 s, lower the non-world-1 default runs (not below 20) and say so in the commit message.
- [ ] **Step 5: Commit** `feat: simulator covers all worlds; kid bot grind check`

### Task 4: Drawing primitives split and per-world palettes

**Files:**
- Create: `js/draw.js`
- Modify: `js/art.js` (primitives move out; layers read the palette), `js/worlds.js` (`palette`, `enemyTint` per world, `tint` per boss), `index.html` (`js/draw.js` before `js/art.js`)
- Test: `tests/art.test.js`

**Interfaces:**
- Produces `SH.draw = {INK, RED, hash, mix, lerp, clamp, ellPts, tracePath, pen(ctx, seed, t, tint, hue?), shape, ell, limb, glow}` — moved unchanged from `art.js`; `hue:{color,k}|null` mixes every fill toward `color` by `k` (<= 0.35) BEFORE the red telegraph tint.
- Produces WORLDS `palette = {sky:[top,mid,low], sunGlow, sun, cloud, mountain, peak, haze, hill, treeDark, treeLight, trunk, dirt:[top,bottom], grass, pebble, flowers:[a,b]}` and `enemyTint:{color,k}|null`; BOSSES gain `tint:{color,k}|null`. World 1 palette is exactly today's colours: sky `['#2b2760','#8a5c9e','#f2b07a']`, sunGlow `'#ffe2a0'`, sun `'#fff1c4'`, cloud `'rgba(255,230,230,0.55)'`, mountain `'#7566ad'`, peak `'#f4ecff'`, haze `'#f4b07a'`, hill `'#183230'`, treeDark `'#1f4440'`, treeLight `'#285550'`, trunk `'#4a3328'`, dirt `['#6d4a32','#2e1d17']`, grass `'#55a645'`, pebble `'#8a7f78'`, flowers `['#f0d25a','#e87aa0']`, enemyTint null, troll tint null. Other worlds follow the spec's palette hints.
- Produces `SH.art`: `drawBackdrop(ctx, t, world = 1)`, `drawBattle(ctx, b, t, opts)` uses `b.world`; `paletteOf(world)` (unknown -> world 1); enemies drawn with hue = their boss row's `tint` (bosses) or the world's `enemyTint`.

- [ ] **Step 1: Write failing tests** in `tests/art.test.js`:
  - `every world has a complete palette of colours` (every key present, every colour parses with the test's `parseColor`, accepting `rgba(...)`).
  - `world 1 palette is the demo's colours` (literal above); `no two worlds share a sky`.
  - `drawBackdrop draws every world without a DOM` (1..15, log length > 100).
  - `a battle is drawn with its world's palette`: a level-11 battle's draw log sets world 3's `grass` and not world 1's; a level-1 battle the reverse.
  - `world enemy tint changes the sprite`: a goblin in world 4 vs world 1 records different fill colours; the red-telegraph tests still pass for a world-14 battle (add world 14 to the windup test loop).
- [ ] **Step 2: Run** `node --test tests/art.test.js` — FAIL.
- [ ] **Step 3: Implement** `js/draw.js`, move primitives, palette-driven layers, palettes and tints.
- [ ] **Step 4: Run** `npm test` — PASS; `wc -l js/art.js` is below 779.
- [ ] **Step 5: Look at it:** a throwaway Playwright script in the scratchpad screenshots `drawBackdrop` for all 15 worlds into the scratchpad; view them; fix any world whose layers or ground blend into each other.
- [ ] **Step 6: Commit** `feat: per-world palettes; drawing primitives in draw.js`

### Task 5: New enemies — skeleton, imp, bat

**Files:**
- Modify: `js/data.js` (ENEMIES), `js/combat.js` (TUNING entries, imp blink, ranged projectile kind), `js/art.js` (merge sprites, `ember` projectile, `blink` FX, hover offset for `flying`), `js/worlds.js` (final rosters from the spec table), `index.html` (`js/sprites.js` after `js/draw.js`)
- Create: `js/sprites.js`
- Test: `tests/combat.test.js`, `tests/data.test.js`, `tests/art.test.js`

**Interfaces:**
- Consumes: `SH.draw` (Task 4).
- Produces ENEMIES rows: `skeleton {role:'melee', attacks:['melee']}` (more hp, slower and longer reach than goblin), `imp {role:'ranged', ranged:true, blink:true, attacks:['ember']}`, `bat {role:'fast', flying:true, attacks:['melee']}`; `TUNING.ENEMY_BODY/REACH/COOLDOWN` entries for each; `TUNING.BLINK_TRIGGER` (160), `TUNING.BLINK_COOLDOWN` (3); a ranged enemy's attack name is its projectile `kind` (`'spore'`, `'ember'`); blink teleports to `RANGED_KEEP` away on the side with more room, clamped to the arena, emits event `'blink'`.
- Produces `SH.sprites = {ENEMY_ART:{skeleton, imp, bat}, GEAR:{}, WEAPON_ART:{}}`, each art fn `(P, e, a)` like `art.js`'s; `art.js` merges `ENEMY_ART` from sprites. Art falls back to `def.windup` where it needs a windup length.

- [ ] **Step 1: Write failing tests:**
  - combat `imp fires embers that jumping avoids` (mirror of the mushroom test); `imp blinks away when the hero comes within BLINK_TRIGGER, at most once per BLINK_COOLDOWN, inside the arena, emitting 'blink'` (hero walked to the imp in a corner as well); `skeleton and bat telegraph their melee >= 0.4 s and deal no damage before it` (extend the telegraph test to every non-boss ENEMIES id).
  - data `every world's roster matches the spec table and each slot's archetype has that role` (literal rosters); `every ENEMIES row has role and non-empty attacks`.
  - art: the windup test iterates `def.attacks` for every ENEMIES id (drop the hard-coded `ATTACKS` map); `a flying enemy is drawn at least 40 px above the ground` (its sprite translate y <= `GROUND_Y - 40`).
- [ ] **Step 2: Run** `npm test` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` — PASS.
- [ ] **Step 5: Look at it:** scratchpad Playwright screenshots of each new enemy idle and winding up (worlds 3, 6); fix unreadable sprites.
- [ ] **Step 6: Commit** `feat: skeleton, imp and bat enemies`

### Task 6: Boss module, twists and the golem

**Files:**
- Create: `js/bosses.js`
- Modify: `js/combat.js` (boss logic delegated, twists, summons, `windupTotal`), `js/data.js` (golem row), `js/sprites.js` (golem art), `js/art.js` (shockwave warning and projectile, read `e.windupTotal`), `js/worlds.js` (golem archetype for worlds 3, 6, 10, 12; twist fields on every boss row per the spec table, `hpMult: 1`), `tools/bot.js` (no dash for `shockwave` windups: jump it like a spore), `index.html` (`js/bosses.js` before `js/combat.js`)
- Test: `tests/combat.test.js`, `tests/data.test.js`, `tests/art.test.js`

**Interfaces:**
- Produces `SH.bosses = {TUNING, ARCHETYPES, windupFor(def, attack):number, choose(b, e, def, dist, api), resolve(b, e, api), update(b, e, dt, api):boolean, onPhase(b, e, api)}`. `api = {TUNING, rand, emit, hurtHero, startAttack, spawnEnemy, pushEnemyProjectile(b, e, kind, {y, speed, range, damage, dir}), alive, body, clamp}`. `bosses.TUNING` holds the boss constants moved from combat (BOSS_*, SLAM_*, CHARGE_*) plus golem's (`SHOCKWAVE_SPEED`, `SHOCKWAVE_RANGE`, `SHOCKWAVE_Y`, `SHOCKWAVE_MULT`); `combat.js` merges it into `combat.TUNING`, so `combat.TUNING.SLAM_RADIUS` etc. keep working. `bosses.js` never requires `combat.js`.
- Produces in combat: `startAttack` stores `e.windupTotal`; boss spawn applies its row's `speedMult` (walking speed), `cooldownMult` (cooldowns) and `hpMult`; `onPhase` spawns `summon.count` x `summon.enemy` (world-scaled, `minion: true`, at the arena edge farthest from the hero, never within `SPAWN_MIN_GAP`); when the boss dies, every living minion dies too (with `'enemyDead'`).
- BOSSES rows: `{id, name, archetype, tint, speedMult, cooldownMult, hpMult, summon:{enemy,count}|null}`; until Task 7, beast/sorcerer rows stay `archetype: 'troll'` but carry their twists.
- Golem `attacks: ['melee','slam','shockwave']`: slam from phase 1 (within `SLAM_TRIGGER`), shockwave from phase 2 when farther: two ground projectiles (`kind 'shockwave'`), one each way.

- [ ] **Step 1: Write failing tests:**
  - combat: all existing troll tests pass unchanged (refactor proof); `golem slams from phase 1 and sends shockwaves both ways from phase 2; a jump clears a shockwave, standing still does not`; `bosses.windupFor(def, attack) >= 0.4 for every boss archetype and each of its attacks`; `twists scale speed, cooldown and hp` (same seed, boss with `speedMult 1.2` walks 1.2x as far in 1 s; `cooldownMult 0.85` -> next `cd` x0.85; `hpMult 1.1` -> maxHp x1.1); `summons arrive at each phase change, die with the boss, and the level is then won`; `a boss level with summons is deterministic` (same seed + inputs -> deep-equal, level 40).
  - data: `boss rows`: `ENEMY_COOLDOWN[archetype] * cooldownMult >= 0.8`, `0.8 <= hpMult <= 1.25`, `summon` is null or a non-boss ENEMIES id with count 1-3; twists equal the spec table.
  - art: the boss windup/attack/roar test iterates every `role 'boss'` archetype and its `attacks`, phases 1-3.
- [ ] **Step 2: Run** `npm test` — FAIL.
- [ ] **Step 3: Implement** — move the troll first and run the troll tests green before adding the golem.
- [ ] **Step 4: Run** `npm test` — PASS; `wc -l js/combat.js` below 656.
- [ ] **Step 5: Commit** `feat: boss module with twists and summons; golem boss`

### Task 7: Sorcerer and beast bosses

**Files:**
- Modify: `js/bosses.js`, `js/data.js` (rows), `js/sprites.js` (art), `js/art.js` (warnings for volley, meteor, pounce), `js/worlds.js` (final archetypes: beast 2, 5, 9, 14; sorcerer 4, 7, 11, 15), `tools/bot.js` (`threatReach`: meteor and pounce use `e.targetX` with their radius + margin; volley handled by the projectile-jump rule)
- Test: `tests/combat.test.js`, `tests/data.test.js`, `tests/sim.test.js` (bot)

**Interfaces:**
- Consumes: `SH.bosses` api (Task 6).
- Sorcerer `attacks: ['volley','meteor']`: keeps `RANGED_KEEP` like the imp; volley = one windup then `VOLLEY_COUNT` (3) jumpable bolts `VOLLEY_GAP` apart; meteor from phase 2: `e.targetX` = hero x when the windup starts, hits within `METEOR_RADIUS` of it whatever the hero's height; blinks away from phase 2 (imp rule).
- Beast `attacks: ['melee','pounce','charge']`: pounce between `POUNCE_MIN` and `POUNCE_MAX`: `e.targetX` at windup start, leaps there over `POUNCE_TIME`, hits within `POUNCE_RADIUS` on landing; charge (troll rule) from phase 2; phase 3 follows a charge with a second charge back, which has its own windup.

- [ ] **Step 1: Write failing tests:**
  - combat `sorcerer keeps its distance and fires a 3-bolt volley that jumping avoids`; `meteor lands where the hero stood: staying hurts, walking 200 px away does not`; `sorcerer blinks away from phase 2 when the hero is close`; `beast pounces onto the hero's spot; dashing out avoids it`; `beast charges from phase 2 and twice in phase 3, each charge preceded by a 'telegraph' >= 0.4 s earlier`.
  - data `BOSSES archetypes equal the spec table` (literal list of 15).
  - sim/bot `the bot dashes away from a meteor or pounce it notices`: hand-built battle, windup with `targetX = hero.x`, `timer = REACTION_DELAY + 0.1`, rng `() => 0.99` (never a misplay); within 0.4 s of `botInput` calls an input has `dash: true`.
  - existing generic tests (windup >= 0.4, art per attack, boss rows) now cover both archetypes.
- [ ] **Step 2: Run** `npm test` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` — PASS.
- [ ] **Step 5: Look at it:** scratchpad screenshots of golem, sorcerer and beast in each phase winding up each attack; fix unreadable telegraphs.
- [ ] **Step 6: Commit** `feat: sorcerer and beast bosses`

### Task 8: Three new heroes and weapon types

**Files:**
- Create: `js/specials.js`
- Modify: `js/data.js` (HEROES, WEAPONS), `js/combat.js` (specials delegated, per-weapon attack cooldown), `js/sprites.js` (`GEAR` rix/alda/grokh, `WEAPON_ART` dagger/spear/axe), `js/art.js` (merge GEAR/WEAPON_ART), `js/screens.js` + `js/hub.js` (use `specials.NAMES`, 6-hero layouts), `tools/bot.js` (special triggers), `tests/e2e/smoke.js` (hero-card click positions, 6 heroes), `index.html` (`js/specials.js` before `js/bosses.js`)
- Test: `tests/rules.test.js`, `tests/data.test.js`, `tests/combat.test.js`, `tests/art.test.js`

**Interfaces:**
- Produces WEAPONS: every row gains `cooldown` (sword/bow/staff 0.28, dagger 0.2, spear 0.32, axe 0.42); new rows `dagger {name:'Daggers', reach:50, ranged:false}`, `spear {reach:105, ranged:false}`, `axe {reach:65, ranged:false}`; order sword, bow, staff, dagger, spear, axe.
- Produces HEROES (order lirel, merlon, bronn, rix, alda, grokh): `rix {cls:'light', ownWeapon:'dagger', special:'shadowStep'}`, `alda {cls:'medium', ownWeapon:'spear', special:'whirlwind'}`, `grokh {cls:'heavy', ownWeapon:'axe', special:'groundQuake'}` with stats inside the class-order rule.
- Produces `SH.specials = {NAMES, use(b, api)}`; `NAMES` = `{arrowRain:'Arrow Rain', fireball:'Fireball', shieldCharge:'Shield Charge', shadowStep:'Shadow Step', whirlwind:'Whirlwind', groundQuake:'Ground Quake'}`; api = Task 6's plus `hitEnemy, fireHeroProjectile`. TUNING: `SHADOW_STEP_RANGE` 450, `SHADOW_STEP_MULT`, `SHADOW_STEP_INVULN` 0.3, `WHIRLWIND_RADIUS` 150, `WHIRLWIND_MULT`, `QUAKE_RADIUS` 300, `QUAKE_MULT`, `QUAKE_KNOCKBACK`. Shadow step: lands just behind the nearest living enemy within range, facing it, hits it once; no enemy in range -> a 200 px dash forward with the same invulnerability.
- Title screen: hero card i at rect `(50 + i*200, 250, 180, 340)`; smoke clicks `(140 + i*200, 420)`. Hub heroes tab shows all 6 cards on one screen with the upgrade button.

- [ ] **Step 1: Write failing tests:**
  - rules `data tables shape`: heroes `[id, cls, ownWeapon, special]` literal for all 6; weapons types literal.
  - data `hero class identity` rewritten for two heroes per class (max light hp < min medium hp < ...; speed reversed; armor <=); `every hero special has a name in specials.NAMES`.
  - combat `SPECIAL_TEST` gains rix (inside: the nearest enemy at 200; outside: one at 380 behind it, the hero ends behind the first), alda (inside 100 and -120; outside 300), grokh (inside 200 and -250; outside 450); `shadow step with no enemy in range dashes 200 px and is invulnerable 0.3 s`; `daggers attack more often than the axe in 2 s of held attack (counted 'hit' events on a dummy)`.
  - art: the existing every-hero-every-weapon test now covers 6x6; `each weapon type draws a different shape` (draw logs of the 6 types are pairwise different).
  - sim tests (`Special gear beats level 5`, `no upgrades loses level 5`) now include the new heroes and must pass.
- [ ] **Step 2: Run** `npm test` — FAIL.
- [ ] **Step 3: Implement** (move the three existing specials into `specials.js` first, tests green, then add the new ones).
- [ ] **Step 4: Run** `npm test` — PASS; `npm run e2e` — PASS (if Playwright is installed).
- [ ] **Step 5: Look at it:** screenshots of the title screen and each new hero swinging and using its special.
- [ ] **Step 6: Commit** `feat: Rix, Alda and Grokh with daggers, spear and axe`

### Task 9: World flow UI — world select, title card, next world, The End

**Files:**
- Modify: `js/flow.js`, `js/hub.js` (`buildMap`), `js/screens.js` (card screen, result, title subtitle, defeat tip), `js/main.js` (selection, card flow, actions)
- Test: `tests/flow.test.js`

**Interfaces:**
- Produces `SH.flow`: `worldSelection(save, world) -> {ok:true, world, level} | {ok:false, reason:'locked'|'missing'}` (`level` = highest unlocked index in that world); `resultKind(levelIndex) -> 'level'|'world'|'end'`; `needsCard(levelIndex):boolean` (stage 1); `belowRecommended(save, world):boolean` (selected hero level < `recommendedHeroLevel(world)`); `confirmReady` also delays keyboard confirm on screen `'card'`; `CARD_TIME = 1.8`.
- Produces in main/screens: `app.sel = {world, level, weapon}`; item ids `world:N` (enabled iff `isWorldUnlocked`, why `Beat the World N-1 boss first`) and `level:<global index>`; the play button keeps rect `(940, 536, 260, 84)`; `startBattle(levelIndex)` goes through screen `'card'` (`app.card = {levelIndex, t0}`, full-screen item `cardgo`, auto-continues after `CARD_TIME`) when `needsCard`; `app.result.kind`; result buttons: `'level'` -> `Next level`, `'world'` -> `Next world` (same `next` id), `'end'` -> only `hub` labelled `Back to the map` with "THE END" art; defeat screen shows the replay tip when `belowRecommended` or on a boss; hub map shows world name, boss name, `Recommended hero level: N` (gold warning when below) and a crown line when `progress.complete`; the title says `15 worlds`; act(`world:N`) and act(`level:i`) ignore locked targets.

- [ ] **Step 1: Write failing tests** in `tests/flow.test.js`:
  - `worldSelection`: highestLevel 7 -> world 2 gives level 7, world 1 gives 5, world 3 `locked`, worlds 0 / 16 / 'x' `missing`; highestLevel 75 -> world 15 gives 75.
  - `resultKind`: 4 -> level, 5 -> world, 70 -> world, 74 -> level, 75 -> end.
  - `needsCard`: 1, 6, 71 true; 2, 5, 75 false.
  - `confirmReady ignores keyboard confirm for 0.7 s on the card screen`.
  - `belowRecommended`: lirel level 2 in world 2 true, level 3 false; world 1 never.
- [ ] **Step 2: Run** `node --test tests/flow.test.js` — FAIL.
- [ ] **Step 3: Implement** flow helpers, then hub, screens and main.
- [ ] **Step 4: Run** `npm test` — PASS.
- [ ] **Step 5: Look at it:** scratchpad Playwright run with a save at highestLevel 12: screenshot the hub on worlds 1, 2 and 3 (locked chip greyed), the card for world 3, a forced boss win on level 10 (Next world), and a forced win on level 75 with highestLevel 75 (The End, then back to the map); keyboard: arrows reach the world chips, Enter on a locked chip toasts and changes nothing.
- [ ] **Step 6: Commit** `feat: world select, world title card, next world and The End`

### Task 10: Balance worlds 1-5 and every archetype

**Files:**
- Modify (numbers only): `js/data.js` (HEROES, WEAPONS, ENEMIES stats, `ECONOMY.HERO_COST_BASE`, `WEAPON_COST_BASE`, `WORLD_LEVEL_OFFSET`), `js/worlds.js` (WAVE_TEMPLATE counts, boss `hpMult`), TUNING values in `js/combat.js`, `js/bosses.js`, `js/specials.js`; the world-1 waves literal in `tests/rules.test.js` only if WAVE_TEMPLATE changed; pinned cost values in `tests/rules.test.js` only if the cost bases changed

All four boss archetypes and all six normal archetypes appear in worlds 1-5, so this task calibrates them.
Never change formulas, growth constants (1.08, 1.10, 1.12, 1.25, 3 levels per world), bands, bot profiles, the >= 0.4 s / >= 0.8 s rules, the troll = 6x goblin rule or the class order.

- [ ] **Step 1: Run** `npm run sim -- --world N --runs 300 --check` for N = 1..5; note every failing cell.
- [ ] **Step 2: Tune** until all five exit 0: hero/weapon stats for win rates per hero, archetype hp for hits-to-kill, boss hp/armor/`hpMult` for the 60-90 s band, `WORLD_LEVEL_OFFSET` if whole worlds sit high or low. Prefer archetype stats over per-boss `hpMult`.
- [ ] **Step 3: Run** `npm test` — PASS (data guards still hold).
- [ ] **Step 4: Commit** `feat: balance worlds 1-5` with the five world tables (win rate median, boss averages) in the message.

### Task 11: Balance worlds 6-15 and the grind check

**Files:** as Task 10 (numbers only; world 1-5 results must stay in band).

- [ ] **Step 1: Run** `time npm run sim -- --check`; note failing worlds and grind cells.
- [ ] **Step 2: Tune** worlds 6-15 through their bosses' `hpMult` / twists within the spec limits and, if the drift is systematic, `WORLD_LEVEL_OFFSET` (then re-run worlds 1-5). A grind cell over 3 replays while the casual band holds means that boss is too spiky for slow reactions: lengthen its windups or cooldown before touching hp.
- [ ] **Step 3: Run** `npm test && npm run sim -- --check` — both exit 0, sim `elapsed` under 120 s.
- [ ] **Step 4: Commit** `feat: balance all 15 worlds; grind check passes` with the summary (median win rate per world, boss range, worst grind cell, elapsed) in the message.

### Task 12: Browser smoke test and README

**Files:**
- Modify: `tests/e2e/smoke.js`, `README.md`

- [ ] **Step 1: Extend `tests/e2e/smoke.js`:** new `scenarioMigration`: store the Task 2 v1 literal, reload -> title, no errors, coins 345, 6 heroes unlocked, `progress.highestLevel === 5`, `deaths[5] === 2`, a notice; after the first action the backup key holds the v1 string; new `scenarioWorlds`: save at highestLevel 5, click world 1 level 5 then Play, force `status = 'won'`, wait for the result, assert `app.result.kind === 'world'`, click `Next world` -> screen `card`, then battle with `levelIndex === 6` and `world === 2`; then a save at highestLevel 75, start level 75, force a win -> `app.result.kind === 'end'`, `progress.complete === true`, back to the hub without errors; screenshot hub, card, world-complete and The End. Raise the watchdog to 150 s.
- [ ] **Step 2: Run** `npm run e2e` — PASS; view the screenshots and fix visible problems.
- [ ] **Step 3: Update `README.md`** (RU and EN): 15 worlds and their names, 6 heroes and weapons, the world flow, replaying for coins, save v2 (old saves are upgraded and backed up), sim commands (`--world N`, `--check` takes about 2 min), how to add a world (a `WORLDS` row with palette and roster + a `BOSSES` row) and the updated file list for heroes, enemies, bosses and weapons (`sprites.js`, `bosses.js`, `specials.js`).
- [ ] **Step 4: Run the full gate:** `npm test && npm run sim -- --check && npm run e2e` — all PASS; show the output.
- [ ] **Step 5: Commit** `feat: smoke test covers migration and world flow; README for 15 worlds` (do not push unless asked).
