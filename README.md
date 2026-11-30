# Shard Heroes: Boss Rush Demo

## По-русски

Это небольшая 2D-игра в жанре фэнтезийного экшена с видом сбоку (Canvas 2D, обычный JavaScript, без зависимостей и без сборки).
Это демо большой игры: 15 миров, 6 героев, 6 видов оружия.

Что есть в игре:

- 15 миров по 5 уровней (4 обычных и босс), всего 75 уровней: 1 Тёмный лес (Dark Forest), 2 Болотная топь (Sunken Marsh),
  3 Огненные пещеры (Ember Caves), 4 Ледяные пики (Frost Peaks), 5 Золотые дюны (Golden Dunes), 6 Кристальные шахты (Crystal Mines),
  7 Штормовые утёсы (Storm Cliffs), 8 Лунное кладбище (Moonlit Graveyard), 9 Руины в джунглях (Jungle Ruins),
  10 Коралловые глубины (Coral Depths), 11 Облачное королевство (Cloud Kingdom), 12 Заводская башня (Clockwork Tower),
  13 Терновая крепость (Bramble Keep), 14 Сердце вулкана (Volcano Heart), 15 Цитадель теней (Shadow Citadel).
  Названия в самой игре английские.
- 15 боссов, по одному в каждом мире: Ancient Troll, Marsh Snapper, Magma Golem, Frost Witch, Dune Lion, Crystal Golem, Storm Caller,
  Grave Troll, Thunder Ape, Coral Colossus, Sky Queen, Clockwork Titan, Bramble King, Lava Hound, Shadow Lord.
- 6 героев, у каждого своё оружие и спецприём: Лирел (лук, «Дождь стрел»), Мерлон (посох, «Огненный шар»), Бронн (меч, «Рывок со щитом»),
  Рикс (кинжалы, «Шаг в тень»), Алда (копьё, «Вихрь»), Грок (топор, «Удар о землю»). Все шестеро открыты с самого начала.
- Камни и гнёзда: чем выше редкость оружия, тем больше гнёзд для камней (урон, крит, здоровье, скорость).
- 8 редкостей: Normal, Medium, Rare, Super Rare, Epic, Legendary, Mythic, Special.
- Магазин с сундуками, облики героев (аура вокруг героя), прокачка героев и оружия.

### Ход игры

- На карте в хабе выбирается мир (чипы 1-15) и уровень. Новый мир открывается, когда побеждён босс предыдущего.
- Первый уровень мира начинается с титульной карточки мира (название, босс, рекомендуемый уровень героя); она запускает бой сама
  через пару секунд; щелчок мышью запускает бой сразу, а Enter срабатывает через 0,7 с после появления карточки.
  Пока окно браузера не в фокусе, карточка ждёт.
- За победу на уровне 1-4 даётся сундук с вещью, за босса: оружие своего типа у выбранного героя, не хуже гарантированной редкости мира
  (Rare в мирах 1-3, дальше на ступень выше каждые 3 мира, не выше Mythic).
- Первая победа над боссом показывает экран «Мир пройден» с кнопкой «Next world», она ведёт на карточку следующего мира.
  Победа над Shadow Lord в мире 15 показывает финал «The End»; после него можно переигрывать любой уровень.
- Монеты за уровни растут от мира к миру. Чтобы не застрять, переигрывайте пройденные уровни за монеты, покупайте сундуки и улучшайте героя и оружие.
  Рекомендуемый уровень героя для мира N: 3 x (N - 1). После поражений враги бьют слабее (мягче с каждой попыткой).

### Как играть на Mac

Установка не нужна, интернет не нужен: дважды щёлкните `index.html` или выполните в Терминале `open index.html`.
Игра откроется в браузере по умолчанию (лучше всего Chrome, Safari или Firefox).

### Управление

| Клавиша | Действие |
| --- | --- |
| Стрелки или A / D | Движение |
| Пробел | Прыжок |
| J | Атака (комбо из 3 ударов) |
| K | Рывок |
| L | Спецприём героя |
| M | Звук вкл/выкл |
| Esc | Пауза (в меню: назад) |

В меню: стрелки + Enter или щелчок мышью. Раскладка клавиатуры не важна (русская тоже подходит).

### Сохранение

Прогресс хранится в браузере (`localStorage`, ключ `shardHeroes.save`). Если очистить данные сайта, прогресс сбросится.
Формат сохранения: версия 2. Старое сохранение демо (версия 1: один мир, 3 героя) открывается как есть: монеты, оружие, камни, облики и прогресс
сохраняются, добавляются новые герои и оружие, а в меню показывается сообщение об обновлении. Исходная строка версии 1 при этом кладётся
в ключ `shardHeroes.save.backup`.
Так же поступают с повреждённым или нечитаемым сохранением (его заменяет новое): старая копия сначала кладётся в `shardHeroes.save.backup`
(существующая копия не затирается). Запись начинается только после первого действия игрока.

### Тесты

Нужен свежий Node.js (проверено на 22). Для `npm run e2e` (необязательно, играть можно и без него) ещё нужен Playwright с Chromium:
`npm i --no-save playwright && npx playwright install chromium`.

```
npm test                                # юнит-тесты (node --test)
npm run sim -- --check                  # быстрый уровень баланса: около 70 с, допуск считается из числа прогонов и печатается в итоговой строке
npm run sim:balance                     # строгий уровень: миры 1-15 по 300 прогонов, границы точные (около 7 минут), приёмка правок чисел
npm run e2e                             # дымовой тест в браузере (Playwright), меньше минуты
```

Параметры симулятора (`node tools/sim.js ...`, их же принимает `npm run sim -- ...`):

- `--world N` один мир (1-15), по умолчанию 200 прогонов на клетку; без него считаются все 15 миров (300 прогонов для мира 1, по 30 для остальных).
- `--runs R` число прогонов на клетку (переопределяет значения по умолчанию).
- `--seed-offset K` сдвигает зёрна боёв на K (прогоны используют зёрна K+1..K+R), чтобы проверять на других зёрнах, например `--seed-offset 1000`.
- `--tolerance T` (0-10) расширяет полосу побед на T пунктов и полосу времени босса на T секунд с обеих сторон; 0 это строго даже для малого числа прогонов.
  Обычно используется для проверки на других зёрнах: `--seed-offset 1000 --tolerance 3`.
- `--check` проверяет полосы (победы 60-90%, босс 60-90 с, 3-5 ударов на обычного врага) и проверку «гринда» (не больше 3 повторов уровней); при нарушении код выхода 1.
  Строгий уровень: `--world N --runs 300 --check`, допуск 0 (его и запускает `npm run sim:balance` для всех миров).
  `npm run sim:balance` принимает те же дополнительные параметры (`--seed-offset`, `--tolerance`) и передаёт их каждому миру.

Дымовой тест проходит главные экраны, повреждённые сохранения, переход сохранения v1 на v2 (с резервной копией), путь «босс мира 1 ->
экран мира -> Next world -> карточка -> уровень 6» и финал на уровне 75. Скриншоты сохраняются в папку из `SMOKE_SHOTS`
(по умолчанию во временную папку системы).

### Файлы

| Файл | Что внутри |
| --- | --- |
| `js/worlds.js` | таблицы `WORLDS` (название, палитра, состав врагов, босс), `BOSSES` (тип босса, оттенок, особенности), шаблон волн; из них собираются 75 уровней |
| `js/data.js` | герои, оружие, враги, редкости, экономика; переэкспортирует `worlds.js` |
| `js/rules.js`, `js/economy.js`, `js/save.js` | числа и формулы (масштаб по мирам), сундуки, награды, сохранение v2 и перенос с v1 |
| `js/combat.js` | бой (шаги симуляции, `TUNING`); обычные враги |
| `js/bosses.js` | ИИ боссов: четыре типа (troll, golem, sorcerer, beast) |
| `js/specials.js` | спецприёмы героев и их названия |
| `js/draw.js`, `js/art.js` | рисование: перо, сцена, герои, враги, эффекты |
| `js/sprites.js` | спрайты новых врагов и боссов, снаряды |
| `js/sprites_heroes.js` | снаряжение шести героев, шесть видов оружия, эффекты спецприёмов |
| `js/flow.js`, `js/actions.js`, `js/hub.js`, `js/screens.js`, `js/ui.js`, `js/main.js` | экраны, действия меню, цикл игры |
| `tools/sim.js`, `tools/bot.js`, `tools/grind.js`, `tools/balance.js` | симулятор баланса, бот, проверка гринда, строгий запуск всех миров |
| `tests/` | юнит-тесты и `tests/e2e/smoke.js` |

### Как добавить мир, героя или оружие

Все числа и таблицы лежат в `js/data.js` (герои, оружие, враги, редкости, экономика) и `js/worlds.js` (миры и боссы).

- Мир: одна строка в `WORLDS` (`id`, `name`, `roster` из слотов `melee` / `fast` / `ranged` и необязательного `extra`, `boss`, `palette`, `enemyTint`)
  и одна строка в `BOSSES` в том же порядке (`bossRow(id, name, archetype, tint, twist)`; тип босса один из `troll`, `golem`, `sorcerer`, `beast`).
  Уровни генерируются сами. Затем проверьте `tests/data.test.js` (число миров и `TUNED_TWISTS` держат точные значения) и прогоните баланс:
  `npm run sim -- --world N --runs 300 --check`, потом `npm run sim:balance`.
- Герой: добавьте запись в `HEROES` (`id`, `name`, `cls` (`light`, `medium` или `heavy`: два героя каждого класса, hp растёт от лёгкого к тяжёлому, скорость наоборот), `hp`, `speed`, `armor`, `ownWeapon`, `special`, `colors`).
  Обязательно добавьте рисунок в таблицу `GEAR` в `js/sprites_heroes.js` с тем же `id`; без неё отрисовка упадёт
  (тест в `tests/art.test.js` это поймает).
  Новый `special` нужно реализовать в `js/specials.js` (функция `use` и имя в `NAMES`) и нарисовать в `SPECIAL_ART` (`js/sprites_heroes.js`).
- Оружие: добавьте запись в `WEAPONS` (`type`, `name`, `baseDamage`, `reach`, `ranged`, `cooldown`) и рисунок в `WEAPON_ART` в `js/sprites_heroes.js`.
- Враг: запись в `ENEMIES` (роль `melee`, `fast` или `ranged`), плюс `ENEMY_ART` в `js/sprites.js` (или `js/art.js`) и `ENEMY_BODY`, `ENEMY_REACH`, `ENEMY_COOLDOWN` в `TUNING` (`js/combat.js`);
  без них тесты и бой упадут сразу. Новый тип босса: запись в `ENEMIES` с ролью `boss`, ИИ в `ARCHETYPES` (`js/bosses.js`) и рисунок.
- После правок запустите `npm test` и `npm run sim -- --check` (быстрый уровень, допуск в итоговой строке); после правок баланса `npm run sim:balance` (строгий уровень).

## English

Shard Heroes: Boss Rush Demo is a small side-view fantasy action game (Canvas 2D, plain JavaScript, no dependencies,
no build step). It is a demo of a bigger game: 15 worlds, 6 heroes, 6 weapon types.

**What is in it**

- 15 worlds of 5 levels each (4 regular levels and a boss, 75 levels in all): 1 Dark Forest, 2 Sunken Marsh, 3 Ember Caves, 4 Frost Peaks,
  5 Golden Dunes, 6 Crystal Mines, 7 Storm Cliffs, 8 Moonlit Graveyard, 9 Jungle Ruins, 10 Coral Depths, 11 Cloud Kingdom,
  12 Clockwork Tower, 13 Bramble Keep, 14 Volcano Heart, 15 Shadow Citadel.
- 15 bosses, one per world: Ancient Troll, Marsh Snapper, Magma Golem, Frost Witch, Dune Lion, Crystal Golem, Storm Caller, Grave Troll,
  Thunder Ape, Coral Colossus, Sky Queen, Clockwork Titan, Bramble King, Lava Hound, Shadow Lord.
- 6 heroes, each with their own weapon and special: Lirel (bow, Arrow Rain), Merlon (staff, Fireball), Bronn (sword, Shield Charge),
  Rix (daggers, Shadow Step), Alda (spear, Whirlwind), Grokh (axe, Ground Quake). All six are unlocked from the start.
- Stones and sockets (higher weapon rarity = more sockets; damage, crit, health, speed), 8 rarities (Normal to Special), a chest shop,
  skins, hero and weapon upgrades.

**World flow:** pick a world (chips 1-15) and a level on the hub map; a world opens when the previous world's boss is beaten. Stage 1 of
a world opens with a world title card (name, boss, recommended hero level); it starts the battle by itself after a moment (and waits while the window is out of focus); a click starts it at once,
Enter works 0.7 s after the card appears. A regular win gives coins and a chest item; a boss gives a weapon of the selected hero's own type, at least the world's
rarity floor (Rare in worlds 1-3, one step up every 3 worlds, capped at Mythic). The first win over a boss shows the world-complete screen with
a "Next world" button that leads to the next world's title card; beating the Shadow Lord in world 15 shows "The End", after which every level can
be replayed. **Replaying levels for coins** is the way to keep up: coins grow with the world, so replay earlier levels, buy chests and upgrade
the hero and weapon (recommended hero level for world N is 3 x (N - 1)). After defeats enemies hit softer on the next try.

**Play (Mac):** double-click `index.html`, or run `open index.html`. No install, works offline.

**Controls:** arrows or A/D move, Space jump, J attack (3-hit combo), K dash, L special, M mute, Esc pause.
Menus: arrows + Enter, or click. Key codes are used, so any keyboard layout works.

**Progress** is saved in the browser (`localStorage`, key `shardHeroes.save`, save version 2); clearing site data resets it.
An old demo save (version 1: one world, 3 heroes) is upgraded when the game opens: coins, weapons, stones, skins and progress are kept, the
new heroes and weapon types are added and a notice is shown. The original version 1 string is kept under `shardHeroes.save.backup`.
A damaged or unreadable save that gets replaced is backed up the same way (an existing backup is never overwritten). Nothing is written
until the first player action.

**Tests:** `npm test` (unit tests) and `npm run e2e` (optional, not needed to play; under a minute; setup:
`npm i --no-save playwright && npx playwright install chromium`; screenshots go to `$SMOKE_SHOTS` or a temp folder). The e2e run covers the
main screens, damaged saves, the v1 -> v2 upgrade with its backup, the world 1 boss -> world-complete -> "Next world" -> title card -> level 6
path and The End on level 75. Balance has two tiers:

- Quick: `npm run sim -- --check` takes about 70 s (world 1 at 300 runs per cell, the others at 30). The tolerance is derived from the runs per cell and
  printed in the verdict line; hits-to-kill, the grind check and each world's median win rate stay exact.
- Strict: `npm run sim:balance` runs worlds 1-15 at 300 runs with exact bands (about 7 minutes); this is the acceptance gate for number changes.

`node tools/sim.js` options (also available as `npm run sim -- ...`): `--world N` (one world, 1-15, 200 runs by default), `--runs R` (runs per
cell, overrides the defaults), `--seed-offset K` (shifts every fight seed by K, so runs use seeds K+1..K+R; for held-out seeds such as
`--seed-offset 1000`), `--tolerance T` (0-10: widens the win band by T points and the boss-time band by T seconds on both edges; for held-out runs, e.g.
`--seed-offset 1000 --tolerance 3`; 0 is strict even for few runs), `--check` (exit 1 when a value leaves its band: win 60-90%, boss 60-90 s,
3-5 hits to kill a normal enemy, at most 3 grind replays). The strict command for one world is `--world N --runs 300 --check`;
`npm run sim:balance` takes the same extra arguments and passes them to every world.

**Files:** `js/worlds.js` (the `WORLDS` and `BOSSES` tables and the wave template; the 75 levels are generated from them), `js/data.js` (heroes,
weapons, enemies, rarities, economy), `js/rules.js` / `js/economy.js` / `js/save.js` (formulas and world scaling, chests and rewards, save v2 and
the v1 upgrade), `js/combat.js` (the battle and regular enemies), `js/bosses.js` (boss AI: troll, golem, sorcerer, beast), `js/specials.js` (hero
specials), `js/draw.js` and `js/art.js` (drawing), `js/sprites.js` (newer enemy and boss sprites, projectiles), `js/sprites_heroes.js` (hero gear,
the six weapons, special effects), `js/flow.js` / `js/actions.js` / `js/hub.js` / `js/screens.js` / `js/ui.js` / `js/main.js` (screens, menu actions,
the loop), `tools/` (simulator, bot, grind check, strict balance run) and `tests/`.

**Extending:**

- *A world:* one `WORLDS` row (`id`, `name`, `roster` with `melee` / `fast` / `ranged` and an optional `extra`, `boss`, `palette`, `enemyTint`) plus one
  `BOSSES` row in the same order (`bossRow(id, name, archetype, tint, twist)`, archetype one of `troll`, `golem`, `sorcerer`, `beast`). The levels are
  generated. Then update `tests/data.test.js` (the world count and `TUNED_TWISTS` hold exact values) and run
  `npm run sim -- --world N --runs 300 --check`, then `npm run sim:balance`.
- *A hero:* a `HEROES` row (`id`, `name`, `cls` = `light` | `medium` | `heavy`: two heroes per class, hp rises and speed falls from light to heavy, `hp`, `speed`, `armor`, `ownWeapon`, `special`, `colors`), a `GEAR` entry in `js/sprites_heroes.js` with the same id, and for a new special move code in `js/specials.js` (`use` and `NAMES`)
  plus a `SPECIAL_ART` entry.
- *A weapon type:* a `WEAPONS` row and a `WEAPON_ART` entry in `js/sprites_heroes.js`.
- *An enemy:* an `ENEMIES` row, an `ENEMY_ART` entry in `js/sprites.js` (or `js/art.js`) and `TUNING` entries (`ENEMY_BODY`, `ENEMY_REACH`,
  `ENEMY_COOLDOWN` in `js/combat.js`). A new boss type also needs an `ARCHETYPES` entry in `js/bosses.js`.
- After a change run `npm test` and `npm run sim -- --check`; after a balance change `npm run sim:balance`.
