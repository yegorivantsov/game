# Fantasy action game — demo design

Status: agreed in conversation with the owner and his son (2026-11-28). Working title: "Shard Heroes" (placeholder).

## Intent
A light, good-looking 2D action game that runs locally on a Mac by double-clicking `index.html`.
The demo exists to **try the core mechanics before building the full game**.
The family is the audience (a kid plays it); fun and feel matter more than depth.

## Goals
- Real-time side-view combat: run, jump, dash-dodge, hit with keys.
- Progression loop: win levels -> coins -> upgrade hero, weapon, stones.
- Eight rarities (Normal, Medium, Rare, Super Rare, Epic, Legendary, Mythic, Special) that scale power.
- Hand-drawn look with parallax depth, sound effects and music, saved progress.
- Light on code and tokens: data-driven, no asset files, no dependencies.

## Non-goals (for the demo)
- World 2, the other 12 heroes, the other 3 weapons (all are planned; data tables must make adding them easy).
- Multiplayer, accounts, mobile/touch controls, an installer or app store build.

## Anti-goals
- A copy of an existing game's characters, art, music or levels (no Pikachu etc.; original designs only).
- A game that needs internet, a server or an install step to play.
- Frustrating difficulty for a kid: no getting stuck.

## Story (proposal, owner may change)
The Heart-Crystal shattered and its shards scattered; monsters went wild. Heroes unite to recover the shards.
Shards are the weapon stones; rarer shard = stronger. World 1: Dark Forest, boss Ancient Troll.
World 2 (later): Ashen Ruins, boss Shadow Lord.

## Game structure
- 2 worlds x 5 levels = 10 levels in the full game; **demo = world 1 only** (levels 1-4 enemies, level 5 boss).
- Level = side-view arena, 3 waves of enemies, then exit + chest. Boss level = one boss with 3 phases.
- Dying restarts the **same level**; coins and upgrades are kept. After each death on a level enemies deal
  10% less damage (stacking to -30%); resets on a win.
- Enemies telegraph attacks (red flash) before they hit.

## Heroes (demo: 3 of 15)
Three classes: Light (fast, mobile, low armor), Medium (balanced), Heavy (armored, slow).
Each hero has a unique special move on `L` with a cooldown.
Demo heroes: Lirel (Light elf archer, arrow rain), Merlon (Medium mage, fireball area), Bronn (Heavy knight, shield charge).
Planned later (data only): Kitsune, Sparky, Snitch, Lily, Alda, Morvena, Ember, Rix, Grokh, Golem, Torbin, Mortis.
Start with these 3 unlocked; in the full game the other 12 are bought with coins.
Heroes are built from recolourable parts (body, head, weapon, cape) sharing one animation set.

## Controls
Arrows/A-D move, Space jump, J attack (3-hit combo), K dash with brief invulnerability, L special.

## Weapons, stones, skins
- Demo weapons: sword, bow, staff (planned: axe, daggers, spear). Heroes can use any weapon; a hero's own weapon type gets a bonus.
- Weapons have 1-4 stone sockets depending on rarity. Stones give a bonus (+damage, +crit, +health, +speed) scaled by rarity.
- Skins are cosmetic (rarer skins glow and emit particles) and do not change power. (Proposal.)
- Rarity multipliers: Normal 1.0, Medium 1.1, Rare 1.25, Super Rare 1.45, Epic 1.7, Legendary 2.0, Mythic 2.4, Special 3.0.
- Chest odds: 55 / 25 / 10 / 5 / 3 / 1.5 / 0.45 / 0.05 %. Boss always drops Rare or better.
  Pity: after 10 chests without Epic+, the next chest is Epic or better.
- Items come from three sources: shop (coins), random chests, boss rewards.

## Balance
- Single damage formula: `base * rarityMult * (1 + 0.1 * weaponLevel) * stoneBonuses`.
- All numbers live in one data file; balance is tuned by editing data only.
- Enemy HP and damage grow ~25% per level; world 2 is x2.2; boss HP ~6x a normal enemy.
- Targets: normal enemy dies in 3-5 hits; boss fight 60-90 s; coins per level afford about one meaningful upgrade.
- A headless Node simulator runs thousands of fights per hero/gear/level and prints win rates;
  target: a hero with expected gear wins a level on the first try about 70-80% of the time.

## Approaches considered (how to build)
1. **Plain JS + Canvas 2D, no dependencies, several `<script>` files (chosen, my call).** Works by double-click
   (`file://`); ES modules are blocked on `file://` in Chrome, so plain scripts are used. Sound via WebAudio synth
   (no audio files); art drawn in code (vector shapes, gradients, parallax layers). Save in `localStorage`.
2. Phaser (or another engine) from CDN: more built-ins, but needs internet or vendored files and is heavier to read.
3. Electron/native app: real Mac app, but large install and overkill for a demo.

Code is written so the pure logic (data, damage, enemy stats) loads in both browser and Node, so the simulator
and tests reuse it.

## Left to the builder
Exact numbers for base stats, enemy AI details, art and colour choices, music melodies, UI layout.
