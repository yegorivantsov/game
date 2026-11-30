# Fifteen worlds, six heroes — design

Status: requested by the owner and his son (2026-11-29): "Make the game much longer; after beating a boss go straight
to another world. Make 15 worlds. Make even more weapons." They opted out of further questions; the calls below are
the planner's, on top of the controller's binding decisions. Builds on
`docs/superpowers/specs/2026-11-28-boss-rush-demo-design.md` (everything not changed here stays as it is).

## Intent
Turn the one-world demo into a full game of about two hours without fifteen times the art or balance work.
Worlds, enemies and bosses are rows in data tables built from a few parametrised archetypes; one scaling rule keeps
every world in the same balance band the demo was tuned to, and the simulator proves it for every world and hero.

## Goals
- 15 worlds x 5 levels = 75 levels; level 5 of every world is a boss. Beating a boss unlocks the next world and the
  result screen goes straight on to it ("Next world", then a short world-title card).
- Worlds look and play differently: own palette (sky, mountains, trees, ground), own enemy roster, own boss.
- 6 weapon types (sword, bow, staff + dagger, spear, axe), 6 heroes (two per class), each with its own special.
- Balance bands as today in every world: first-try win about 66-83% (check band 60-90%), normal enemies die in 3-5
  hits, boss fights last 60-90 s; a weaker player wins with mercy plus a few replays.
- Old saves keep everything; damaged saves are still backed up, never overwritten.

## Non-goals
- New controls, multiplayer, touch, story cut-scenes, voice, new music tracks (the audio is shared; boss levels use
  the existing boss track).
- Per-world hand-made level layouts (a level stays an arena with 3 waves).
- Buying heroes with coins (all 6 are unlocked from the start, see Decisions).
- Hero level shared between heroes or other economy redesigns beyond the scaling below.

## Constraints (unchanged from the demo)
Plain JS, no dependencies, no ES modules, no asset files, runs from `file://`; logic files load in Node via the UMD
tail; deterministic combat (seeded mulberry32); every enemy attack telegraphed >= 0.4 s; boss cooldown >= 0.8 s;
death restarts the same level with mercy (-10% enemy damage per death, floor 0.7); original designs only. New: no
file grows past ~500 lines (`art.js` 779 and `combat.js` 656 already do: new code goes to new files, see Files).

## Approaches considered

**Content.** (1) Hand-made enemies and bosses per world: best variety, 15x art and tuning — rejected.
(2) Same enemies everywhere, only recoloured — cheap but every world plays the same — rejected.
(3) **Chosen:** archetypes x roles x palettes. 6 normal archetypes fill 3 roles (melee, fast, ranged; two per role),
4 boss archetypes get per-world twists (speed, cooldown, hp, summons), every world has its own palette, enemy tint,
roster mix and boss name. A world is one table row.

**Scaling.** (1) Keep "x2.2 per world": 2.2^14 = 62 000 x, player power cannot follow — rejected.
(2) Linear growth (enemy and player +k per world): late upgrades become worth 2% each, so replaying stops helping a
stuck kid in world 12 — rejected. (3) **Chosen: log-linear.** Every player upgrade multiplies power by a fixed
factor, costs and coins grow by a fixed factor per world, and enemy stats grow by exactly the power an expected
player gains per world. Every world is then "world 1 again" in relative terms: tuning transfers, one replay is worth
the same share of an upgrade in world 2 and world 15, and the numbers stay readable (see the table below).

## Decisions

### Worlds and levels
- `js/worlds.js` holds `WORLDS` (15 rows), `BOSSES` (15 rows) and builds `LEVELS` (75 rows). A level is identified
  everywhere by its **global index** `1..75`: `world = ceil(i / 5)`, `stage = (i - 1) % 5 + 1`. World 1 keeps
  indices 1-5, so v1 progress and death counters stay valid as they are.
- Waves come from one template: world 1's tuned waves written with role slots (melee / fast / ranged). A world's
  roster fills the slots; worlds with an `extra` enemy swap one melee enemy for it in wave 3 of stages 3 and 4.
  The template is world 1's tuned waves: stage 1 has three waves of [4 melee], [6 melee, 2 fast, 2 ranged],
  [2 melee, 1 fast, 7 ranged]; stages 2-4 are thinner (see `WAVE_TEMPLATE` in `js/worlds.js`, the single source).

| # | World | Look (palette hint) | Melee / fast / ranged (+extra) | Boss (archetype, tuned twists: speed, cooldown, hp, summons) |
|---|---|---|---|---|
| 1 | Dark Forest | dusk purple-peach sky, teal pines (today's colours) | goblin / wolf / mushroom | Ancient Troll (troll, speed x1.4, hp x0.99) |
| 2 | Sunken Marsh | misty green-grey, olive trees, moss | goblin / bat / mushroom | Marsh Snapper (beast, hp x0.9) |
| 3 | Ember Caves | red-black, orange glow, basalt | skeleton / bat / imp | Magma Golem (golem) |
| 4 | Frost Peaks | pale blue, white peaks, snow | goblin / wolf / imp | Frost Witch (sorcerer, hp x0.95) |
| 5 | Golden Dunes | yellow-orange sky, sand | skeleton / wolf / mushroom | Dune Lion (beast, speed x1.075) |
| 6 | Crystal Mines | indigo, cyan crystals | skeleton / bat / mushroom (+imp) | Crystal Golem (golem, hp x0.95, summons 1 bat) |
| 7 | Storm Cliffs | slate blue-grey, dark cliffs | goblin / wolf / imp (+bat) | Storm Caller (sorcerer, hp x0.95) |
| 8 | Moonlit Graveyard | navy night, big moon | skeleton / bat / imp (+goblin) | Grave Troll (troll, speed x0.9, cooldown x1.3, summons 1 skeleton) |
| 9 | Jungle Ruins | humid green, ochre stone | goblin / wolf / mushroom (+skeleton) | Thunder Ape (beast, speed x1.2) |
| 10 | Coral Depths | underwater teal, pink coral | skeleton / bat / mushroom (+wolf) | Coral Colossus (golem, hp x0.95, summons 1 wolf) |
| 11 | Cloud Kingdom | sky white-blue, gold accents | goblin / bat / imp (+wolf) | Sky Queen (sorcerer, hp x0.85, summons 3 bats) |
| 12 | Clockwork Tower | brass and copper, dark metal | skeleton / wolf / imp (+mushroom) | Clockwork Titan (golem, cooldown x0.85, hp x0.95) |
| 13 | Bramble Keep | rose dusk, thorny dark green | goblin / wolf / mushroom (+imp) | Bramble King (troll, speed x0.9, hp x0.88, summons 1 goblin) |
| 14 | Volcano Heart | black-red, lava glow | skeleton / bat / imp (+wolf) | Lava Hound (beast, hp x0.95) |
| 15 | Shadow Citadel | black-purple, magenta | skeleton / wolf / imp (+bat) | Shadow Lord (sorcerer, cooldown x1.4, hp x0.9, summons 1 imp) |

### Enemies and bosses
- New normal archetypes: **skeleton** (melee role: slow, sturdy, long reach), **imp** (ranged role: throws embers
  like the mushroom's spores and blinks away when the hero gets close), **bat** (fast role: wolf-like melee, drawn
  hovering; its hitbox stays on the ground so no new hit rules).
- New boss archetypes, each with 3 phases (same thresholds, armor and roar as the troll):
  **golem** (slow; ground slam from phase 1, a jumpable shockwave along the ground from phase 2),
  **sorcerer** (keeps its distance; a volley of 3 jumpable bolts, from phase 2 a meteor on the spot the hero stood
  on (move or dash away) and blinks away when the hero is close; tuned: it walks 40 px/s because a faster retreat
  pushes melee heroes past the 90 s fight limit, the volley bolts do 0.15 x its damage and the meteor 2.2 x, windup
  0.8 s, so melee and ranged heroes win alike),
  **beast** (fast; bite, pounce onto the hero's spot from phase 1, troll-style charge from phase 2, a double charge in
  phase 3). The troll keeps its pattern.
- Twists per boss row: `speedMult`, `cooldownMult` (cooldown x mult stays >= 0.8 s), `hpMult` (0.8-1.25, set by
  tuning), `summon` (`{enemy, count}` spawned at each phase change; minions vanish when the boss dies).

### Heroes and weapons
New heroes use names from the family's original "planned" list: **Rix** (light, daggers, *Shadow Step*: blink
behind the nearest enemy within reach and strike hard), **Alda** (medium, spear, *Whirlwind*: hits everything around
her and knocks it back), **Grokh** (heavy, axe, *Ground Quake*: shockwave hitting grounded enemies on both sides).
Weapons gain a per-type attack cooldown (sword 0.25 s, bow 0.26 s, staff 0.28 s; dagger 0.21 s fastest, spear 0.29 s, axe 0.33 s slowest; the tuned values are in `WEAPONS`); spear has long melee reach.
**All 6 heroes are unlocked from the start** (the request is "more weapons", a coin gate would only delay it); old
saves get them and a Normal starter weapon of each new type on load. Class order holds: hp light < medium < heavy,
speed the reverse, two heroes per class.

### Scaling and economy (log-linear)
Constants live in `ECONOMY` (data); formulas in `rules.js`. With `LPW = 3` (levels per world), `w` = world, `s` = stage:
- Hero level L: hp and damage x `1.08^L`. Weapon level L: damage x `1.10^L`. Max level 60 (hero and weapon).
- Upgrade cost: `round(base x 1.12^L)`, base hero 83, weapon 71 (tuned from 70 / 60: with these one world's coins pay for
  exactly 3 upgrade pairs, so the expected gear is 3(w-1) hero and weapon levels in every world and nothing drifts).
- Coins: `levelCoins(s, w) = round(40 x 1.25^(s-1) x 1.12^(LPW(w-1)) x (s = 5 ? 3 : 1))` (world 1 unchanged: 40 ... 293).
- Chest price: `round(120 x 1.12^(LPW(h-1)))`, `h` = highest unlocked world (replaying old worlds cannot farm cheap chests).
- Boss reward: always a weapon of the winning hero's own type, rarity >= `min(6, 2 + floor((w-1)/3))` (Rare in worlds
  1-3 ... Mythic in 13-15), auto-equipped when rarer than the equipped one (stones move along).
  Every new weapon (boss or chest) arrives at the level of the best owned weapon of its type, so rarity never costs levels.
- Enemies: `hp = base x 1.25^(s-1) x (1.08 x 1.10)^E x rarityMult(R)`, `damage = base x 1.25^(s-1) x 1.08^E`, where
  `E = 0` in world 1 else `LPW(w-1) + WORLD_LEVEL_OFFSET` (tunable; 0.4 after balancing, a tenth of a level is about 2 win points) and `R` = the boss-reward rarity
  floor of the previous world (0 in world 1). Bosses multiply by their `hpMult`.
- Recommended hero level for world w: `LPW(w-1)`, shown on the map.

Expected gear (one pass, all coins spent alternately on hero and weapon, boss weapons at their floor rarity, no chests,
no stones; computed by the model the simulator reuses) and what one replay of a world's levels 1-4 pays (measured with
the cost bases above):

| World | 1 | 2 | 3 | 5 | 8 | 10 | 12 | 15 |
|---|---|---|---|---|---|---|---|---|
| Hero / weapon level at world start | 0/0 | 4/1 | 6/6 | 12/12 | 21/21 | 27/27 | 33/33 | 42/42 |
| Weapon rarity | Normal | Rare | Rare | Super Rare | Epic | Epic | Legendary | Mythic |
| Coins for one replay of levels 1-4 | 231 | 324 | 455 | 898 | 2 491 | 4 918 | 9 708 | 26 919 |

Player-vs-enemy power (hero level and weapon level factors against the enemy hp factor at the start of a world) is 1.00
in world 1, 0.83 in world 2 (the first boss coins buy hero levels first) and from world 3 on a constant 0.93, which is
1.188^-0.4 from `WORLD_LEVEL_OFFSET` (stones and lucky chests are the player's margin). Expected gear stays below the
level cap, leaving room for grinding.

### Simulator
`tools/sim.js` covers every world and hero: `--world N` for one world (200 runs), hits-to-kill for every world and a
**grind check** (`tools/grind.js`): a "kid" bot (slower reactions, more misplays) at the mercy floor must reach a 40%
boss win rate within 3 replays of that world's levels 1-4 for every hero and world. Two tiers of `--check`:
- **Quick**: the plain `npm run sim -- --check` (under 120 s, about a minute: world 1 at 300 runs, the others at 30;
  deterministic). Hits-to-kill, the grind check and each world's median win rate (60-90%) are exact; per-cell win rates
  and boss times use a tolerance derived from the runs per cell (about 3 standard errors: 24 win points and 5 s at 30
  runs), printed with every table and in the verdict line. It catches gross failures; one standard error is 8 points.
- **Strict**: `npm run sim:balance` runs worlds 1..15 one after another at `--world N --runs 300 --check`, tolerance 0,
  every band exact (about 7 minutes). It is the acceptance gate for number changes. `--seed-offset 1000 --tolerance 3`
  repeats it on held-out seeds with a 3-point tolerance (also accepted by `npm run sim:balance`).

### Save
Save version 2. A v1 save is migrated on load (progress and deaths keep their indices, all items kept, new heroes and
starter weapons added) and its raw text is copied to the backup key before the first write, with a notice. Future or
unknown versions and corrupt saves behave as today (fresh game, backup, notice). `progress.complete` records that the
last boss fell.

### UI and art
- Hub map: a row of 15 world chips (locked ones greyed and refused, the selected one highlighted), the selected
  world's name, its 5 levels and boss name, the recommended hero level.
- A world-title card (about 1.8 s, skippable) before every stage-1 battle; result screen after a boss: "World N
  complete!" and "Next world"; after world 15: "The End" and back to the map (all worlds stay replayable).
- Defeat screens point to replaying when the hero is below the recommended level (the boss tip already exists).
- `drawBackdrop` / `drawBattle` take the world's palette; enemies get the world tint, bosses their own tint.
- File split: `js/worlds.js` (data), `js/draw.js` (drawing primitives moved out of `art.js`), `js/sprites.js`
  (new enemy, boss, hero and weapon art), `js/bosses.js` (boss AI incl. the troll, moved out of `combat.js`),
  `js/specials.js` (hero specials and their names), `tools/grind.js`.
- README (RU + EN) describes worlds, heroes and how to add a world (one `WORLDS` row + one `BOSSES` row).

## Left to the builder
Exact palettes beyond world 1, sprite shapes, layout coordinates not pinned in the plan, base stats and TUNING values
(the balance tasks tune them in data only), the wording of hints.

## Risks
- **Balance load:** 6 heroes x 75 levels; the log-linear rule should make worlds 2-15 close to world 1, but the new
  archetypes and twists still need tuning. Two plan tasks are reserved for it; the sim is the referee.
- **Switching heroes late** starts that hero at level 0 (levels are per hero, as in the demo). Mitigation: new weapons
  inherit levels, the map shows the recommended level, old worlds can be replayed. Not solved by design.
- **Sim runtime**: the quick `--check` takes about a minute only with 30 runs per cell outside world 1, so its per-cell
  tolerance is derived from the sample size; the strict `npm run sim:balance` (300 runs per world) takes about 7 minutes.
  The sim is deterministic, so both are fixed samples, not flakiness.
- **Playtime** about 2 h (75 fights of ~30 s, 15 bosses of 60-90 s, retries and menus).
- Big numbers late (world 15 coins ~34 000 per boss, enemy hp ~1 600x world 1): fine for a kid, but hp is never shown
  as a number for enemies.
