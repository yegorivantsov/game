# Shard Heroes: Boss Rush Demo

## По-русски

Это небольшая 2D-игра в жанре фэнтезийного экшена с видом сбоку (Canvas 2D, обычный JavaScript, без зависимостей и без сборки).
Это демо большой игры: 15 уровней-платформеров, 15 боссов, 6 героев, 6 видов оружия.

Что есть в игре:

- 15 уровней, каждый в своём мире: 1 Тёмный лес (Dark Forest), 2 Болотная топь (Sunken Marsh),
  3 Огненные пещеры (Ember Caves), 4 Ледяные пики (Frost Peaks), 5 Золотые дюны (Golden Dunes), 6 Кристальные шахты (Crystal Mines),
  7 Штормовые утёсы (Storm Cliffs), 8 Лунное кладбище (Moonlit Graveyard), 9 Руины в джунглях (Jungle Ruins),
  10 Коралловые глубины (Coral Depths), 11 Облачное королевство (Cloud Kingdom), 12 Заводская башня (Clockwork Tower),
  13 Терновая крепость (Bramble Keep), 14 Сердце вулкана (Volcano Heart), 15 Цитадель теней (Shadow Citadel).
  Названия в самой игре английские.
- 15 боссов, по одному в каждом мире, и все разные: Ancient Troll, Swamp Crocodile, Magma Golem, Frost Witch, Sand Scorpion,
  Crystal Spider, Storm Eagle, Bone Reaper, Temple Ape, Deep Kraken, Sky Dragon, Clockwork Titan, Bramble Queen, Three-headed Hound,
  Shadow Lord. У каждого свой вид, своя манера двигаться и две свои атаки. Атака всегда сначала отмечена красным: из красного
  пятна нужно выйти, а полосу, по которой что-то катится, перепрыгнуть.
- 6 героев, у каждого своё оружие и спецприём: Лирел (лук, «Дождь стрел»), Мерлон (посох, «Огненный шар»), Бронн (меч, «Рывок со щитом»),
  Рикс (кинжалы, «Шаг в тень»), Алда (копьё, «Вихрь»), Грок (топор, «Удар о землю»). Все шестеро открыты с самого начала.
- Камни и гнёзда: чем выше редкость оружия, тем больше гнёзд для камней (урон, крит, здоровье, скорость).
- 8 редкостей: Normal, Medium, Rare, Super Rare, Epic, Legendary, Mythic, Special.
- Магазин с сундуками, облики героев (аура вокруг героя), прокачка героев и оружия.

### Ход игры

- Уровень состоит из двух частей: сначала подъём по платформам к двери, потом бой с боссом на арене.
- Чтобы открыть дверь, нужно выполнить задание уровня: встать на кнопку, ударить по рычагу (J) или собрать три кристалла.
  Что делать, написано вверху экрана; жёлтая стрелка показывает, куда идти.
- По пути есть сквозные платформы (снизу запрыгнуть, вниз + пробел спрыгнуть), осыпающиеся и движущиеся платформы, лифт, лёд, пружины,
  шипы, вода и лава, монеты и флажки. Проиграть на подъёме нельзя: герой возвращается к последнему флажку.
- За дверью ждёт босс; герой начинает бой с полным здоровьем. После поражения кнопка «Try again» начинает сразу с босса,
  и кнопка на карте («Back to the boss») тоже: можно сначала улучшить героя в хабе. Это помнится, пока открыта страница игры;
  после перезагрузки уровень нужно пройти заново. После поражений босс бьёт слабее.
- Уровень N+1 открывается, когда побеждён босс уровня N. За победу: монеты, сундук с вещью за подъём и оружие своего типа за босса, не хуже
  гарантированной редкости (Rare на уровнях 1-3, дальше на ступень выше каждые 3 уровня, не выше Mythic). Монеты, собранные на уровне,
  добавляются, когда герой входит в дверь.
- Победа над Shadow Lord на уровне 15 показывает финал «The End». Любой открытый уровень можно переигрывать за монеты и вещи,
  чтобы улучшать героя и оружие. Рекомендуемый уровень героя для уровня N: 3 x (N - 1).

### Как играть на Mac

Установка не нужна, интернет не нужен: дважды щёлкните `index.html` или выполните в Терминале `open index.html`.
Игра откроется в браузере по умолчанию (лучше всего Chrome, Safari или Firefox).

### Управление

| Клавиша | Действие |
| --- | --- |
| Стрелки или A / D | Движение |
| Пробел | Прыжок |
| Вниз (стрелка или S) + пробел | Спрыгнуть со сквозной платформы |
| J | Атака (комбо из 3 ударов) |
| K | Рывок |
| L | Спецприём героя |
| M | Звук вкл/выкл |
| Esc | Пауза (в меню: назад) |

В меню: стрелки + Enter или щелчок мышью. Раскладка клавиатуры не важна (русская тоже подходит).

### Сохранение

Прогресс хранится в браузере (`localStorage`, ключ `shardHeroes.save`). Если очистить данные сайта, прогресс сбросится.
Формат сохранения: версия 3. Старое сохранение открывается с сообщением об обновлении: монеты, герои, оружие, камни и облики сохраняются.
Из версии 2 (75 уровней) открыт уровень того мира, до которого вы дошли; из версии 1 (демо) игра начинается с уровня 1. Исходная строка
старого сохранения кладётся в `shardHeroes.save.backup` (а если там уже лежит другая копия, то в `shardHeroes.save.backup.v1` или `.v2`, дальше `.v2.2`, `.v2.3`).
Так же поступают с повреждённым или нечитаемым сохранением (его заменяет новое): старая копия сначала кладётся в `shardHeroes.save.backup`
(существующая копия не затирается). Запись начинается только после первого действия игрока.

### Тесты

Нужен свежий Node.js (проверено на 22). Для `npm run e2e` (необязательно, играть можно и без него) ещё нужен Playwright с Chromium:
`npm i --no-save playwright && npx playwright install chromium`.

```
npm test                                # юнит-тесты (node --test)
npm run sim -- --check                  # баланс боссов: меньше минуты
npm run e2e                             # тест в браузере (Playwright), около минуты
```

Симулятор (`node tools/sim.js ...`, те же параметры принимает `npm run sim -- ...`) проводит бои каждого героя с каждым из 15 боссов: играет
бот уровня ребёнка со снаряжением, которое есть у игрока, дошедшего до этого уровня. `--check` завершается с кодом 1, если какой-то герой
выигрывает меньше половины боёв с каким-то боссом. `--world N` один уровень (1-15), `--runs R` число боёв на клетку (по умолчанию 20),
`--seed-offset K` другие зёрна (K+1..K+R).

`node tools/reach.js [уровень] [--show]` проверяет, что уровень можно пройти и взять в нём всё (движения героя настоящим движком, без врагов).

Тест в браузере проходит уровень 1 целиком (кнопка, дверь, босс, уровень 2), главные экраны, повреждённые сохранения, переход с v1 и v2
на v3 и финал на уровне 15. Скриншоты сохраняются в папку из `SMOKE_SHOTS` (по умолчанию во временную папку системы).

### Файлы

| Файл | Что внутри |
| --- | --- |
| `js/worlds.js` | таблица `WORLDS` (название, палитра, состав врагов, босс) |
| `js/boss_list.js` | 15 боссов: размер, здоровье, урон, как двигается, атаки и их числа |
| `js/levels.js` | карты 15 уровней, нарисованные текстом |
| `js/data.js` | герои, оружие, враги, редкости, экономика; список уровней |
| `js/rules.js`, `js/economy.js`, `js/save.js` | числа и формулы, сундуки, награды, сохранение v3 и перенос со старых версий |
| `js/platform.js`, `js/platform_goals.js` | движение по платформам; задания уровня, опасности, флажки, дверь |
| `js/level_view.js`, `js/art_platform.js` | камера, строка задания и стрелка; рисование карты |
| `js/combat.js` | бой (шаги симуляции, `TUNING`); обычные враги |
| `js/bosses.js`, `js/boss_moves.js`, `js/hazards.js` | поведение боссов, виды атак, отмеченные красным зоны |
| `js/specials.js` | спецприёмы героев и их названия |
| `js/draw.js`, `js/art.js` | рисование: перо, сцена, герои, враги, эффекты |
| `js/sprites.js`, `js/sprites_bosses.js`, `js/sprites_bosses_2.js`, `js/boss_kit.js`, `js/art_hazards.js` | спрайты новых врагов и пятнадцати боссов, рисование атак |
| `js/sprites_heroes.js` | снаряжение шести героев, шесть видов оружия, эффекты спецприёмов |
| `js/flow.js`, `js/actions.js`, `js/hub.js`, `js/screens.js`, `js/ui.js`, `js/main.js` | экраны, действия меню, цикл игры |
| `tools/sim.js`, `tools/bot.js`, `tools/reach.js` | баланс боссов, бот, проверка проходимости уровней |
| `tests/` | юнит-тесты и `tests/e2e/smoke.js` |

### Как изменить уровень, добавить героя или оружие

Все числа и таблицы лежат в `js/data.js` (герои, оружие, враги, редкости, экономика), `js/worlds.js` (миры), `js/boss_list.js` (боссы) и `js/levels.js` (карты).

- Уровень: поправьте карту в `js/levels.js` (значки описаны в `docs/superpowers/specs/2026-12-26-platform-levels-design.md`) и проверьте
  `node tools/reach.js N --show`. Враги уровня берутся из `roster` его мира в `WORLDS`, босс из поля `boss` мира (запись с тем же `id` в `js/boss_list.js`).
- Герой: добавьте запись в `HEROES` (`id`, `name`, `cls` (`light`, `medium` или `heavy`: два героя каждого класса, hp растёт от лёгкого к тяжёлому, скорость наоборот), `hp`, `speed`, `armor`, `ownWeapon`, `special`, `colors`).
  Обязательно добавьте рисунок в таблицу `GEAR` в `js/sprites_heroes.js` с тем же `id`; без неё отрисовка упадёт
  (тест в `tests/art.test.js` это поймает).
  Новый `special` нужно реализовать в `js/specials.js` (функция `use` и имя в `NAMES`) и нарисовать в `SPECIAL_ART` (`js/sprites_heroes.js`).
- Оружие: добавьте запись в `WEAPONS` (`type`, `name`, `baseDamage`, `reach`, `ranged`, `cooldown`) и рисунок в `WEAPON_ART` в `js/sprites_heroes.js`.
- Враг: запись в `ENEMIES` (роль `melee`, `fast` или `ranged`), плюс `ENEMY_ART` в `js/sprites.js` (или `js/art.js`) и `ENEMY_BODY`, `ENEMY_REACH`, `ENEMY_COOLDOWN` в `TUNING` (`js/combat.js`);
  без них тесты и бой упадут сразу. Новый босс: запись в `js/boss_list.js` и рисунок в `js/sprites_bosses.js` или `js/sprites_bosses_2.js`; новый вид атаки: в `TYPES` (`js/boss_moves.js`).
- После правок запустите `npm test`, `npm run sim -- --check` и `npm run e2e`.

## English

Shard Heroes: Boss Rush Demo is a small side-view fantasy action game (Canvas 2D, plain JavaScript, no dependencies,
no build step). It is a demo of a bigger game: 15 platform levels, 15 bosses, 6 heroes, 6 weapon types.

**What is in it**

- 15 levels, each in its own world: 1 Dark Forest, 2 Sunken Marsh, 3 Ember Caves, 4 Frost Peaks,
  5 Golden Dunes, 6 Crystal Mines, 7 Storm Cliffs, 8 Moonlit Graveyard, 9 Jungle Ruins, 10 Coral Depths, 11 Cloud Kingdom,
  12 Clockwork Tower, 13 Bramble Keep, 14 Volcano Heart, 15 Shadow Citadel.
- 15 bosses, one per world, all different: Ancient Troll, Swamp Crocodile, Magma Golem, Frost Witch, Sand Scorpion, Crystal Spider,
  Storm Eagle, Bone Reaper, Temple Ape, Deep Kraken, Sky Dragon, Clockwork Titan, Bramble Queen, Three-headed Hound, Shadow Lord. Each
  has its own shape, way of moving and two attacks of its own. Every attack is marked in red first: walk out of a red spot, jump a red
  lane that something rolls along.
- 6 heroes, each with their own weapon and special: Lirel (bow, Arrow Rain), Merlon (staff, Fireball), Bronn (sword, Shield Charge),
  Rix (daggers, Shadow Step), Alda (spear, Whirlwind), Grokh (axe, Ground Quake). All six are unlocked from the start.
- Stones and sockets (higher weapon rarity = more sockets; damage, crit, health, speed), 8 rarities (Normal to Special), a chest shop,
  skins, hero and weapon upgrades.

**A level** has two parts: a climb over platforms to a door, then the boss in an arena. To open the door you stand on a button, hit a
lever (J) or collect three crystals; the top of the screen says which, and a yellow arrow shows the way. On the way there are one-way
platforms (jump up through them, Down + Space or Up to drop), crumbling and moving platforms, lifts, ice, springs, spikes, water and lava, coins and
flags. The climb cannot be lost: the hero goes back to the last flag. The boss fight starts at full health; after a defeat "Try again" starts
right at the boss, and so does the map's button ("Back to the boss"), so you can upgrade in the hub first; this is remembered while the page
stays open (after a reload the level is climbed again). The boss hits softer after each defeat. Beating the boss of level N opens level
N+1 and pays coins, a chest item for the climb and a weapon of the selected hero's own type, at least the level's rarity floor (Rare on levels
1-3, one step up every 3 levels, capped at Mythic). Coins picked up on the way are added when the hero goes through the door. Beating the
Shadow Lord on level 15 shows "The End". **Replaying open levels** is the way to keep up: buy chests and upgrade the hero and weapon
(recommended hero level for level N is 3 x (N - 1)).

**Play (Mac):** double-click `index.html`, or run `open index.html`. No install, works offline.

**Controls:**

| Key | Action |
| --- | --- |
| Arrows or A / D | Move |
| Space or Up (arrow or W) | Jump |
| Down (arrow or S) + Space or Up | Drop through a one-way platform |
| J | Attack (3-hit combo) |
| K | Dash |
| L | Hero special |
| M | Sound on / off |
| Esc | Pause (in menus: back) |

Menus: arrows + Enter, or click. Key codes are used, so any keyboard layout works.

**Progress** is saved in the browser (`localStorage`, key `shardHeroes.save`, save version 3); clearing site data resets it. An older
save is upgraded when the game opens, with a notice: coins, heroes, weapons, stones and skins are kept. A version 2 save (75 levels) opens
the level of the world you had reached; a version 1 demo save starts at level 1. The original string is kept under
`shardHeroes.save.backup` (or `.backup.v1` / `.backup.v2`, then `.v2.2`, `.v2.3`, when other copies are already there). A damaged or unreadable save that gets
replaced is backed up the same way. Nothing is written until the first player action.

**Tests:** `npm test` (unit tests), `npm run sim -- --check` (boss balance, under a minute) and `npm run e2e` (optional, not needed to play;
about a minute; setup: `npm i --no-save playwright && npx playwright install chromium`; screenshots go to `$SMOKE_SHOTS` or a temp folder).
The e2e run plays level 1 through (button, door, boss, level 2) and covers the main screens, damaged saves, the v1 and v2 upgrades with their
backups and The End on level 15.

`node tools/sim.js` (also `npm run sim -- ...`) fights every hero against each of the 15 bosses with a kid-level bot and the gear a player has
on reaching that level. `--check` exits 1 when a hero wins fewer than half of its fights against any boss; `--world N` (one level, 1-15),
`--runs R` (fights per cell, 20 by default), `--seed-offset K` (seeds K+1..K+R). `node tools/reach.js [level] [--show]` checks that a level can
be finished and everything on it reached (real engine moves, no enemies).

**Files:** `js/worlds.js` (the `WORLDS` table), `js/boss_list.js` (the 15 bosses and their numbers), `js/levels.js` (the 15 maps drawn as text), `js/data.js` (heroes, weapons,
enemies, rarities, economy), `js/rules.js` / `js/economy.js` / `js/save.js` (formulas, chests and rewards, save v3 and the older upgrades),
`js/platform.js` / `js/platform_goals.js` (platform movement; objectives, hazards, flags, the door), `js/level_view.js` /
`js/art_platform.js` (camera, objective line and arrow; drawing the map), `js/combat.js` (the battle and regular enemies), `js/bosses.js` (how a boss
behaves), `js/boss_moves.js` (the attack types), `js/hazards.js` (the marked red boxes), `js/specials.js` (hero specials), `js/draw.js` and `js/art.js` (drawing), `js/sprites.js` (newer enemy
sprites, projectiles), `js/sprites_bosses.js` / `js/sprites_bosses_2.js` / `js/boss_kit.js` (the fifteen bosses), `js/art_hazards.js` (drawing the attacks), `js/sprites_heroes.js` (hero gear, the six weapons, special effects), `js/flow.js` / `js/actions.js` / `js/hub.js` /
`js/screens.js` / `js/ui.js` / `js/main.js` (screens, menu actions, the loop), `tools/` (boss check, bot, reachability check) and `tests/`.

**Extending:**

- *A level:* edit its map in `js/levels.js` (the legend is in `docs/superpowers/specs/2026-12-26-platform-levels-design.md`) and check it
  with `node tools/reach.js N --show`. Its enemies come from the world's `roster` in `WORLDS`, its boss from the world's `boss` field (the row with that id in `js/boss_list.js`).
- *A hero:* a `HEROES` row (`id`, `name`, `cls` = `light` | `medium` | `heavy`: two heroes per class, hp rises and speed falls from light to heavy, `hp`, `speed`, `armor`, `ownWeapon`, `special`, `colors`), a `GEAR` entry in `js/sprites_heroes.js` with the same id, and for a new special move code in `js/specials.js` (`use` and `NAMES`)
  plus a `SPECIAL_ART` entry.
- *A weapon type:* a `WEAPONS` row and a `WEAPON_ART` entry in `js/sprites_heroes.js`.
- *An enemy:* an `ENEMIES` row, an `ENEMY_ART` entry in `js/sprites.js` (or `js/art.js`) and `TUNING` entries (`ENEMY_BODY`, `ENEMY_REACH`,
  `ENEMY_COOLDOWN` in `js/combat.js`). A new boss is a row in `js/boss_list.js` and a sprite in `js/sprites_bosses.js` or `js/sprites_bosses_2.js`; a new kind of attack goes into `TYPES`
  (`js/boss_moves.js`).
- After a change run `npm test`, `npm run sim -- --check` and `npm run e2e`.
