# Platform levels, 15 distinct bosses, 15 backgrounds

Date: 2026-12-26. Status: the owner asked for this and has opted out of design questions; the decisions below are
the builder's and are open to correction.

## The request (owner's words, translated)

"Make platforms, with creatures on them that try to kill you. Keep 15 levels, each harder. You jump on platforms,
some can fall (the harder ones), you must climb to the very top and press a button, or ride a lift down to open a
door, or find 3 crystals and put them in the door to open the next level. Make other bosses, all different. And
different backgrounds."

Audience: a young child playing with a parent. Fun and fairness matter more than tight balance.

## Goals

- 15 levels (one per world). The 75-level wave structure goes away.
- Each level: a platform climb (scrolls sideways and up) ending at a door, then that world's boss fight.
- Three door puzzles: button at the top; lift down to a lever; 3 crystals placed in the door.
- Difficulty rises level by level.
- 15 bosses that look and fight differently. 15 backgrounds that look different.
- Heroes, weapons, rarities, stones, coins, chests, specials keep working.
- Still opens by double-clicking `index.html` (plain JS, no modules, no dependencies, no assets).

Non-goals: level editor, multiplayer, mobile controls, new heroes or weapons.

## Approaches

1. **Platform mode inside the existing combat engine (chosen).** The battle gets an optional tile map; floor
   collision, hazards and objects come from a new `js/platform.js`. Attacks, specials, enemies and bosses are
   reused. The boss fight stays the existing flat arena, entered through the door. Least new code; old combat
   tests keep their meaning.
2. A separate platformer engine. Cleaner physics, but heroes, weapons and specials would be written twice.
3. One continuous map with the boss at the top. Nicer flow, but every boss move would have to cope with platforms
   and the camera; far more bugs for little gain.

## Level maps

`js/levels.js`: 15 maps as arrays of equal-length strings, TILE = 64 px, 24-40 columns, 16-40 rows.
World coordinates as in combat: x to the right, y = height above the map's bottom (up is +).

| char | meaning |
| --- | --- |
| `.` | air |
| `#` | solid ground or wall (blocks from all sides) |
| `=` | one-way platform (jump up through it, stand on it, Down+Jump drops) |
| `~` | falling platform: shakes 0.6 s after being stood on, falls, returns after 3 s |
| `-` | moving platform, horizontal (a run of `-` is one platform; its track is the run of `_` next to it) |
| `_` | track of a moving platform (air) |
| `E` / `:` | lift car / its vertical shaft; carries a hero who boards it to the other end; empty, it goes to the end nearer in height to the hero |
| `i` | ice (solid, slippery) |
| `S` | spring: launches the hero about 5 tiles up |
| `^` | spikes (hazard) |
| `w` | deadly liquid (water, lava, void; hazard) |
| `H` | hero start | 
| `F` | checkpoint flag |
| `B` | button (stand on it) |
| `L` | lever (attack it) |
| `C` | crystal |
| `D` | door (2 tiles tall; the char marks its lower tile) |
| `$` | coin |
| `m` `f` `r` `b` | enemy from the world's roster: melee, fast, ranged; `b` = bat (flying) |

Objective per level: exactly one of `button` (one `B`), `lever` (one `L`, reached by lift), `crystals`
(three `C`). Door opens when it is met; with crystals the hero must then touch the door to place them.
Walking into the open door starts the boss fight.

## Physics and rules

- Existing numbers: gravity 2400, jump velocity 860 (peak 154 px: a 2-tile step is comfortable, 3 is not),
  dash 180 px, hero speed 185-275. Jumping gets coyote time 0.1 s and a 0.1 s jump buffer (kid-friendly).
- A level must be completable by the slowest hero (speed 185) without specials and without dash.
- Falling to a lower platform costs nothing. Spikes and liquid cost 15 % of max hp and put the hero back at
  the last checkpoint with 1 s invulnerability.
- Losing all hp returns to the last checkpoint with full hp; collected crystals, pressed button/lever and dead
  enemies stay. Losing to the boss retries the boss only, not the climb.
- Enemies stand on platforms, patrol their own platform, never walk off; ranged enemies shoot only at a hero
  within 1.5 tiles of their height; bats fly and chase within 6 tiles. Melee and projectile hits require
  vertical overlap. Enemy stats scale with the world as before (stage 1 scaling).

## Difficulty curve

| level | objective | new idea | enemies (about) |
| --- | --- | --- | --- |
| 1 Dark Forest | button | jumping, one-way platforms | 5 |
| 2 Sunken Marsh | crystals | deadly water | 7 |
| 3 Ember Caves | lever + lift | falling platforms, lava | 8 |
| 4 Frost Peaks | button | ice | 9 |
| 5 Golden Dunes | crystals | moving platforms, spikes | 10 |
| 6 Crystal Mines | lever + lift | springs | 11 |
| 7 Storm Cliffs | button | moving + falling together | 12 |
| 8 Moonlit Graveyard | crystals | longer falling chains | 13 |
| 9 Jungle Ruins | lever + lift | two branches | 13 |
| 10 Coral Depths | crystals | narrow ledges over spikes | 14 |
| 11 Cloud Kingdom | button | mostly one-way and moving over void | 14 |
| 12 Clockwork Tower | lever + lift | several moving platforms in a row | 15 |
| 13 Bramble Keep | crystals | spikes everywhere | 16 |
| 14 Volcano Heart | button | falling platforms over lava | 17 |
| 15 Shadow Citadel | crystals | everything | 18 |

Maps grow from about 24x16 tiles to about 40x40. Every level has at least one checkpoint from level 2, two from
level 6.

## Bosses

Each has its own body shape, its own pair of signature attacks, and at least one attack that asks for jumping or
moving. Every attack is telegraphed at least 0.4 s. Boss arenas may have up to 3 one-way platforms.

| # | boss | signature attacks |
| --- | --- | --- |
| 1 | Ancient Troll | club slam with ground shockwave (jump it); thrown rock |
| 2 | Swamp Crocodile | jaw lunge; dives, then bursts up under the hero (bubbles warn) |
| 3 | Magma Golem | lava geysers on marked spots; lava blob leaving a puddle |
| 4 | Frost Witch | falling icicles; freezes the floor slippery for a while |
| 5 | Sand Scorpion | burrows and pops up; arcing tail-sting rain |
| 6 | Crystal Spider | jumps to the ceiling and drops on the hero; webs that slow |
| 7 | Storm Eagle | swoop across the arena; lightning columns |
| 8 | Bone Reaper | teleports behind the hero; travelling scythe wave; raises a skeleton |
| 9 | Temple Ape | great leaps between platforms; rolling boulders |
| 10 | Deep Kraken | tentacles rising from the floor; ink blobs |
| 11 | Sky Dragon | flies over and breathes a sweeping fire strip; wing gust push |
| 12 | Clockwork Titan | rolling saw gears; laser at head or foot height (jump or stay) |
| 13 | Bramble Queen | rooted; vine spikes marching along the floor; seed pods hatching minions |
| 14 | Three-headed Hound | three fireballs in a fan; double charge |
| 15 | Shadow Lord | shadow copies (one real); dark orbs raining; changes pattern at half hp |

Boss hp and damage scale with the world with the existing formulas. A player with the expected gear should
usually win within a couple of tries; after deaths the mercy rule applies as before.

## Backgrounds

One hand-written procedural painter per world (not a recoloured template): pine forest with fireflies, misty swamp
with dead trees and frogs' eyes, lava cave with stalactites, snowy mountains with aurora, desert with pyramids and
sun, crystal mine with beams and glowing clusters, storm sea cliffs with rain and lightning, graveyard with big
moon, jungle temple with waterfalls, underwater reef with fish, floating islands in clouds, gears and pipes,
thorn castle, erupting volcano, shadow citadel with floating runes. Two parallax depths that follow the camera in
x and y. 60 fps on a laptop.

## Progression, economy, save

- Level w unlocks when level w-1's boss is beaten. Hub shows 15 level tiles.
- Hero level, weapon level, scaling formulas and cost bases stay. One level pays what a whole world paid before
  (boss reward includes it); coins picked up in the level are a small extra. A chest (item) for the climb and the
  boss weapon for the boss. Replaying a level pays again.
- Save version 3. Migration from v2: unlocked level = world of the old `highestLevel`; `complete` kept; deaths
  reset. From v1: level 1. Coins, items, heroes, skins kept. The raw old string is backed up first, and a damaged
  save is never overwritten without a backup (as now).

## Verification

- Unit tests for platform physics, objects, objectives, enemy patrol, every boss attack, save v3.
- A reachability test simulates jumps with the real physics and proves, for all 15 maps, that the start reaches
  the checkpoints, the objective pieces, the door, and returns from every place a crystal or lever sits.
- A bot fights every boss with expected gear and wins at least half of 20 seeded tries (kid-level reaction).
- Browser smoke test: play level 1 by script to the button, open the door, beat the boss, reach level 2; load a
  v2 save.
- The old 75-level balance bands and `sim:balance` are removed with the arena levels; the new sim only checks
  boss fights.
