# Shard Heroes: Boss Rush Demo

## По-русски

Это небольшая 2D-игра в жанре фэнтезийного экшена с видом сбоку (Canvas 2D, обычный JavaScript, без зависимостей).
Это демо большой игры.

Что есть в демо:

- 3 героя: Лирел (лук, «Дождь стрел»), Мерлон (посох, «Огненный шар»), Бронн (меч, «Рывок со щитом»).
- 3 типа оружия: меч, лук, посох.
- Камни и гнёзда: чем выше редкость оружия, тем больше гнёзд для камней (урон, крит, здоровье, скорость).
- 8 редкостей: Normal, Medium, Rare, Super Rare, Epic, Legendary, Mythic, Special.
- Магазин с сундуками, облики героев (аура вокруг героя), прокачка героев и оружия.
- Мир 1 «Тёмный лес»: 4 уровня и босс, Древний Тролль.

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
Когда повреждённое или нечитаемое сохранение заменяется новым, старая копия сначала кладётся в ключ `shardHeroes.save.backup` (существующая копия не затирается).

### Тесты

Нужен свежий Node.js (проверено на 22). Для `npm run e2e` (необязательно, играть можно и без него) ещё нужен Playwright с Chromium:
`npm i --no-save playwright && npx playwright install chromium`.

```
npm test                                # юнит-тесты (node --test)
npm run sim -- --check                  # быстрый баланс (меньше 120 с): допуск считается из числа прогонов, он печатается в итоговой строке
npm run sim:balance                     # строгий баланс: миры 1-15 по 300 прогонов, границы точные (около 7 минут), приёмка правок чисел
npm run e2e                             # дымовой тест в браузере (Playwright)
```

Скриншоты e2e-теста сохраняются в папку из `SMOKE_SHOTS` (по умолчанию во временную папку системы).

### Как добавить героя или оружие

Все числа и таблицы лежат в `js/data.js`: `HEROES`, `WEAPONS`, `ENEMIES`, `LEVELS`, `RARITIES`, `ECONOMY`.

- Герой: добавьте запись в `HEROES` (`id`, `name`, `hp`, `speed`, `armor`, `ownWeapon`, `special`, `colors`).
  Обязательно добавьте рисунок в таблицу `GEAR` в `js/art.js` с тем же `id`; без неё отрисовка упадёт
  (тест в `tests/art.test.js` это поймает).
  Новый `special` нужно реализовать в `heroSpecial` в `js/combat.js` и назвать в `SPECIAL_NAMES` (`js/screens.js` и `js/hub.js`).
- Оружие: добавьте запись в `WEAPONS` (`type`, `name`, `baseDamage`, `reach`, `ranged`) и ветку в `drawWeapon` в `js/art.js`
  (неизвестный тип рисуется как посох).
- Враг: запись в `ENEMIES`, плюс `ENEMY_ART` в `js/art.js` и `ENEMY_BODY`, `ENEMY_REACH`, `ENEMY_COOLDOWN` в `TUNING` (`js/combat.js`);
  без них тесты и бой упадут сразу.
- После правок запустите `npm test` и `npm run sim -- --check` (быстрый уровень, допуск в итоговой строке); после правок баланса — `npm run sim:balance` (строгий уровень).

## English

Shard Heroes: Boss Rush Demo is a small side-view fantasy action game (Canvas 2D, plain JavaScript, no dependencies,
no build step). It is a demo of a bigger game: 3 heroes, 3 weapon types (sword, bow, staff), stones and sockets,
8 rarities (Normal to Special), a chest shop, skins, and World 1 with 4 levels plus the boss Ancient Troll.

**Play (Mac):** double-click `index.html`, or run `open index.html`. No install, works offline.

**Controls:** arrows or A/D move, Space jump, J attack (3-hit combo), K dash, L special, M mute, Esc pause.
Menus: arrows + Enter, or click. Key codes are used, so any keyboard layout works.

**Progress** is saved in the browser (`localStorage`, key `shardHeroes.save`); clearing site data resets it.
When a damaged or unreadable save is replaced, the old copy is first stored under `shardHeroes.save.backup` (an existing backup is never overwritten).

**Tests:** `npm test`; balance in two tiers: `npm run sim -- --check` (quick, under 120 s, tolerance derived from the runs per cell and printed in the verdict line) and `npm run sim:balance` (strict, worlds 1-15 at 300 runs with exact bands, about 7 minutes, the gate for number changes); `npm run e2e` (optional, not needed to play; setup:
`npm i --no-save playwright && npx playwright install chromium`; screenshots go to `$SMOKE_SHOTS` or a temp folder).

**Extending:** edit the tables in `js/data.js`. A new hero also needs a `GEAR` entry in `js/art.js` and, for a new
special move, code in `heroSpecial` (`js/combat.js`). A new enemy needs an `ENEMY_ART` entry and `TUNING` entries
(`ENEMY_BODY`, `ENEMY_REACH`, `ENEMY_COOLDOWN`). A new weapon type needs a branch in `drawWeapon`.
