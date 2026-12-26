'use strict';
// Browser smoke test: opens index.html in headless Chromium (Playwright) and plays through the main
// screens. Fails (exit 1) on any console error / page error and on any broken check.
// Screenshots go to $SMOKE_SHOTS (default: a temp folder), never into the repo.
const path = require('path');
const os = require('os');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const flow = require('../../js/flow.js');
const save = require('../../js/save.js');
const { climbRoute } = require('./route.js');

const URL = pathToFileURL(path.join(__dirname, '..', '..', 'index.html')).href;
const SHOTS = process.env.SMOKE_SHOTS || path.join(os.tmpdir(), 'boss-rush-smoke');
const KEY = 'shardHeroes.save';
const MIN_FPS = 30; // coarse perf guard for headless Chromium
const problems = []; // console errors and page errors from every page of every scenario
const summary = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function check(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function openPage(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`console.error: ${m.text()}`));
  // Count animation frames so the battle scenarios can measure the frame rate.
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.__frames = 0;
    window.requestAnimationFrame = (cb) => raf((t) => ((window.__frames += 1), cb(t)));
  });
  await page.goto(URL);
  await page.waitForFunction(() => window.SH && window.SH.app);
  return page;
}

const state = (page) =>
  page.evaluate(() => {
    const a = window.SH.app;
    const b = a.battle;
    return {
      screen: a.screen,
      paused: a.paused,
      coins: a.save.coins,
      unlocked: a.save.unlocked.length,
      notice: a.notice,
      time: b ? b.time : null,
      heroX: b ? b.hero.x : null,
      skin: b ? b.skinRarity : null,
    };
  });

// Sampled pixels must not all be the same colour.
async function checkNotBlank(page, what) {
  const colors = await page.evaluate(() => {
    const c = document.getElementById('game');
    const ctx = c.getContext('2d');
    const seen = new Set();
    for (let x = 20; x < c.width; x += 80) {
      for (let y = 20; y < c.height; y += 60) seen.add(Array.from(ctx.getImageData(x, y, 1, 1).data).join(','));
    }
    return seen.size;
  });
  check(colors > 3, `canvas looks blank on ${what} (${colors} distinct sampled colours)`);
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
}

// Click at game coordinates (the canvas is 1280x720 in game space).
async function clickGame(page, x, y) {
  const box = await page.locator('#game').boundingBox();
  await page.mouse.click(box.x + (x * box.width) / 1280, box.y + (y * box.height) / 720);
}

const waitScreen = (page, screen, timeout = 8000) =>
  page.waitForFunction((s) => window.SH.app.screen === s && (s !== 'battle' || window.SH.app.battle), screen, { timeout });

// From the map: Play, then skip the level card into the climb.
async function playSelected(page) {
  await clickItem(page, 'play');
  await waitScreen(page, 'card');
  await clickItem(page, 'cardgo');
  await waitScreen(page, 'battle');
}

async function startLevel1(page, heroIndex) {
  await clickGame(page, 140 + heroIndex * 200, 420); // hero card on the title screen (six across)
  await waitScreen(page, 'hub');
  await playSelected(page);
}

// Frames per second over `ms` of real time.
async function measureFps(page, ms) {
  const f0 = await page.evaluate(() => window.__frames);
  await sleep(ms);
  const f1 = await page.evaluate(() => window.__frames);
  return ((f1 - f0) * 1000) / ms;
}

async function scenarioPlay(browser) {
  const page = await openPage(browser);
  await sleep(300);
  check((await state(page)).screen === 'title', 'game should open on the title screen');
  await checkNotBlank(page, 'the title screen');
  await shot(page, '1-title');

  await clickGame(page, 140 + 200, 420);
  await waitScreen(page, 'hub');
  await sleep(300);
  await shot(page, '2-hub-map');
  await clickItem(page, 'play');
  await waitScreen(page, 'card');
  await sleep(600);
  await shot(page, '3-level-card');
  await waitScreen(page, 'battle'); // the card runs out by itself

  // Hold D, hop with Space and tap J for ~4 s of real time.
  const start = await state(page);
  const frames0 = await page.evaluate(() => window.__frames);
  const t0 = Date.now();
  let maxX = start.heroX;
  let maxY = 0;
  let maxTime = 0;
  await page.keyboard.down('KeyD');
  for (let i = 0; Date.now() - t0 < 4000; i++) {
    await page.keyboard.press('KeyJ');
    await page.keyboard.press('Space');
    await sleep(200);
    const s = await state(page);
    maxX = Math.max(maxX, s.heroX);
    maxTime = Math.max(maxTime, s.time);
    maxY = Math.max(maxY, await page.evaluate(() => window.SH.app.battle.hero.y));
  }
  await page.keyboard.up('KeyD');
  const fps = (((await page.evaluate(() => window.__frames)) - frames0) * 1000) / (Date.now() - t0);
  check(maxTime > 2, `battle time did not advance (max ${maxTime.toFixed(2)} s)`);
  check(maxX > start.heroX + 100, `hero did not move right (x ${start.heroX} -> ${maxX})`);
  check(maxY > 200, `Space did not jump (highest y ${maxY})`);
  check(fps >= MIN_FPS, `frame rate on a level is only ${fps.toFixed(1)} fps (need >= ${MIN_FPS})`);
  summary.push(`climb ran ${maxTime.toFixed(1)} s, hero x ${Math.round(start.heroX)} -> ${Math.round(maxX)}, ${fps.toFixed(0)} fps`);

  // Down + Space drops through a one-way platform.
  await page.evaluate(() => {
    const b = window.SH.app.battle;
    b.enemies = [];
    Object.assign(b.hero, { x: 160, y: 384, vx: 0, vy: 0, kbVx: 0 }); // on the low left ledge of level 1
  });
  await sleep(300);
  check((await page.evaluate(() => window.SH.app.battle.hero.y)) === 384, 'the hero should stand on the ledge');
  await page.keyboard.down('ArrowDown');
  await page.keyboard.press('Space');
  await sleep(500);
  await page.keyboard.up('ArrowDown');
  const below = await page.evaluate(() => window.SH.app.battle.hero.y);
  check(below < 330, `Down + Space should drop through the ledge (y ${below})`);
  summary.push('Down + Space drops through a ledge');

  // Pause, then quit to the map.
  await page.keyboard.press('Escape');
  await sleep(200);
  check((await state(page)).paused, 'Esc should pause the battle');
  await shot(page, '4-pause');
  await clickItem(page, 'quit');
  await waitScreen(page, 'hub');

  // Progress is written to storage; edit it the way a user could: load JSON, set coins, reload.
  await page.evaluate((key) => {
    const s = JSON.parse(localStorage.getItem(key));
    s.coins = 500;
    localStorage.setItem(key, JSON.stringify(s));
  }, KEY);
  await page.reload();
  await page.waitForFunction(() => window.SH && window.SH.app);
  check((await state(page)).coins === 500, 'the 500 coins written to localStorage were not loaded');
  summary.push('save with 500 coins loads');
  await page.context().close();
}

// Level 1 from the card to level 2: the whole climb is played through the game loop by feeding it, step by step, the
// inputs of a route found with the engine (tests/e2e/route.js; enemies removed), then the boss is felled.
async function scenarioLevelOne(browser) {
  const route = climbRoute(flow.battleOptions(save.defaultSave(), 1, 1).opts);
  check(route, 'no route through level 1');
  const page = await openPage(browser);
  await startLevel1(page, 0);
  await sleep(100);
  await shot(page, '20-climb-start');
  // stop before these moves to look around
  const shots = new Map([
    [3, '21-climb-middle'],
    [6, '22-climb-below-button'],
    [7, '23-button-pressed'],
    [route.length - 1, '24-before-door'],
  ]);
  await page.evaluate(
    ([moves, stops]) => {
      const inputs = [];
      const holdAt = new Set();
      moves.forEach((m, i) => {
        if (stops.includes(i)) holdAt.add(inputs.length);
        inputs.push(...m.inputs);
      });
      const real = window.SH.input.inputFromKeys;
      const r = (window.__route = { step: 0, held: false, resume: false, total: inputs.length });
      window.SH.input.inputFromKeys = (down, pressed) => {
        const b = window.SH.app.battle;
        if (!b || !b.map || r.step >= inputs.length) return real(down, pressed);
        if (holdAt.has(r.step) && !r.resume) {
          r.held = true;
          return {};
        }
        r.held = false;
        r.resume = false;
        return inputs[r.step++];
      };
      window.SH.app.battle.enemies = [];
    },
    [route, [...shots.keys()]],
  );
  for (const name of shots.values()) {
    await page.waitForFunction(() => window.__route.held, null, { timeout: 15000 });
    await sleep(700); // let the camera settle
    await shot(page, name);
    await page.evaluate(() => {
      window.__route.resume = true;
      window.__route.held = false;
    });
  }
  await page.waitForFunction(() => window.SH.app.battle && window.SH.app.battle.status === 'through', null, { timeout: 15000 });
  await shot(page, '25-through-the-door');
  const climb = await page.evaluate(() => ({ done: window.SH.app.battle.objective.done, picked: window.SH.app.battle.coinsPicked }));
  check(climb.done, 'the button should have opened the door');
  await waitScreen(page, 'card');
  await sleep(600);
  await shot(page, '26-boss-card');
  const card = await page.evaluate(() => ({ phase: window.SH.app.card.phase, coins: window.SH.app.card.coins, saved: window.SH.app.save.coins }));
  check(card.phase === 'boss' && card.coins === climb.picked * 4 && card.saved === card.coins, `boss card ${JSON.stringify(card)}`);
  await waitScreen(page, 'battle');
  await sleep(900);
  await shot(page, '27-boss');
  const arena = await page.evaluate(() => {
    const b = window.SH.app.battle;
    return { map: !!b.map, boss: b.enemies[0].bossId, full: b.hero.hp === b.hero.maxHp };
  });
  check(!arena.map && arena.boss === 'troll' && arena.full, `the boss fight should be the arena at full health ${JSON.stringify(arena)}`);
  // Lose once, go to the map: the climb is kept and Play goes back to the boss.
  await page.evaluate(() => (window.SH.app.battle.status = 'lost'));
  await waitScreen(page, 'result');
  await sleep(1000);
  await shot(page, '27b-boss-defeat');
  await clickItem(page, 'hub');
  await waitScreen(page, 'hub');
  await sleep(300);
  await shot(page, '27c-back-to-the-boss');
  const label = await page.evaluate(() => window.SH.screens.build(window.SH.app).items.find((i) => i.id === 'play').label);
  check(label === 'Back to the boss', `the map should offer the boss again, not "${label}"`);
  await clickItem(page, 'play');
  await waitScreen(page, 'card');
  await sleep(600);
  await shot(page, '27d-boss-card-again');
  await waitScreen(page, 'battle');
  check(await page.evaluate(() => !window.SH.app.battle.map), 'Play should go back to the arena, not the climb');
  await page.evaluate(() => (window.SH.app.battle.enemies[0].hp = 0)); // fell it: the engine wins the fight itself
  await waitScreen(page, 'result');
  await waitItem(page, 'next');
  await sleep(300);
  await shot(page, '28-level-won');
  const won = await page.evaluate(() => {
    const a = window.SH.app;
    return { kind: a.result.kind, coins: a.result.coins, highest: a.save.progress.highestLevel, weapons: a.save.weapons.length };
  });
  check(won.kind === 'world' && won.coins === 524 && won.highest === 2, `level 1 win ${JSON.stringify(won)}`);
  await clickItem(page, 'next');
  await waitScreen(page, 'card');
  await sleep(600);
  // A blurred window holds the card (it would start a battle nobody sees); focus lets it run out.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await sleep(3000); // longer than the card's own 2.6 s
  check((await state(page)).screen === 'card', 'the title card must wait while the window is blurred');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await waitScreen(page, 'battle');
  check((await page.evaluate(() => window.SH.app.battle.levelIndex)) === 2, 'Next level should start level 2');
  await sleep(500);
  await shot(page, '29-level-2');
  const stored = JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEY));
  check(stored.progress.highestLevel === 2 && stored.coins >= 524, 'level 2 should be unlocked in storage');
  summary.push(`level 1 played through: button, door, boss, level 2 (${climb.picked} coins picked on the way)`);
  await page.context().close();
}

async function scenarioHeroSelect(browser) {
  const page = await openPage(browser);
  await sleep(300);
  await page.keyboard.press('ArrowRight');
  await sleep(200);
  await shot(page, '0-hero-select');
  await page.context().close();
}

// A damaged save (unreadable JSON, or a wrong version) is replaced by a default game; after the first
// player action the original raw string must be under shardHeroes.save.backup.
async function scenarioBadSave(browser) {
  const BACKUP = `${KEY}.backup`;
  const cases = [
    ['{bad json', 'unreadable JSON'],
    [JSON.stringify({ version: 99, coins: 777, heroes: {} }), 'wrong-version save'],
  ];
  for (const [raw, label] of cases) {
    const page = await openPage(browser);
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [KEY, raw]);
    await page.reload();
    await page.waitForFunction(() => window.SH && window.SH.app);
    await sleep(300);
    const s = await state(page);
    check(s.screen === 'title', `${label} should land on the title screen, got ${s.screen}`);
    check(s.coins === 0 && s.unlocked === 6, `${label} should give a default save (coins ${s.coins}, heroes ${s.unlocked})`);
    check(Boolean(s.notice), `${label} should show a notice`);
    await checkNotBlank(page, `the title screen after a ${label}`);
    if (raw === cases[0][0]) await shot(page, '6-corrupt-save');
    await clickGame(page, 140, 420); // first player action: pick a hero -> the save is written
    await page.waitForFunction(() => window.SH.app.screen === 'hub');
    const stored = await page.evaluate(([k, b]) => ({ save: localStorage.getItem(k), backup: localStorage.getItem(b) }), [KEY, BACKUP]);
    check(stored.backup === raw, `${label}: ${BACKUP} should hold the original string, got ${JSON.stringify(stored.backup)}`);
    check(stored.save !== raw && JSON.parse(stored.save).version === 3, `${label}: the stored save should now be a valid fresh one`);
    summary.push(`${label} falls back to a default game and is backed up`);
    await page.context().close();
  }
}

// A stays physically held through blur and resume (the browser would never deliver the release of a key
// let go while the window is in the background), so only the game's own key clearing can stop the hero.
async function scenarioBlur(browser) {
  const page = await openPage(browser);
  await startLevel1(page, 0);
  const s0 = await state(page);
  await page.keyboard.down('KeyA');
  await sleep(300);
  const s1 = await state(page);
  check(s1.heroX < s0.heroX - 20, `positive control: holding A should move the hero (x ${s0.heroX} -> ${s1.heroX})`);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await sleep(100);
  const p1 = await state(page);
  check(p1.paused, 'losing window focus should pause the battle');
  await sleep(400);
  check((await state(page)).time === p1.time, 'battle time must not advance while paused');
  await page.keyboard.press('Escape'); // resume, with D still held down
  await sleep(100);
  const p2 = await state(page);
  check(!p2.paused, 'Esc should resume the battle');
  await sleep(600);
  const p3 = await state(page);
  check(p3.time > p2.time, 'battle should run again after resume');
  check(Math.abs(p3.heroX - p2.heroX) < 25, `a key stayed stuck after resume (hero walked ${Math.round(p3.heroX - p2.heroX)} px)`);
  await page.keyboard.up('KeyA');
  summary.push('blur pauses, held A does not stay stuck after resume');
  await page.context().close();
}

async function scenarioSkinFps(browser) {
  const page = await openPage(browser);
  await page.evaluate(
    (key) => {
      const s = window.SH.save.defaultSave();
      s.skins = [{ uid: 'k1', rarity: 7 }];
      s.equippedSkin = 'k1';
      localStorage.setItem(key, JSON.stringify(s));
    },
    KEY,
  );
  await page.reload();
  await page.waitForFunction(() => window.SH && window.SH.app);
  await startLevel1(page, 0);
  check((await state(page)).skin === 7, 'the equipped Special skin should reach the battle');
  const fps = await measureFps(page, 3000);
  check(fps >= MIN_FPS, `frame rate with a Special skin is only ${fps.toFixed(1)} fps (need >= ${MIN_FPS})`);
  await shot(page, '7-battle-special-skin');
  summary.push(`Special skin battle ${fps.toFixed(0)} fps`);
  await page.context().close();
}

// The Task 2 v1 save (one world, 3 heroes), same literal as tests/save.test.js.
const V1_SAVE = {
  version: 1,
  coins: 345,
  heroes: { lirel: { level: 4 }, merlon: { level: 0 }, bronn: { level: 2 } },
  unlocked: ['lirel', 'merlon', 'bronn'],
  selectedHero: 'bronn',
  weapons: [
    { uid: 'w1', type: 'sword', rarity: 0, level: 0, stones: [] },
    { uid: 'w2', type: 'bow', rarity: 0, level: 0, stones: [] },
    { uid: 'w3', type: 'staff', rarity: 0, level: 0, stones: [] },
    { uid: 'w7', type: 'bow', rarity: 4, level: 5, stones: ['s8'] },
  ],
  stones: [{ uid: 's8', stat: 'damage', rarity: 3 }],
  skins: [{ uid: 'k9', rarity: 2 }],
  equippedSkin: 'k9',
  equippedWeapon: 'w7',
  progress: { highestLevel: 5, deaths: { 5: 2 } },
  pity: 4,
  muted: true,
  nextUid: 10,
};

// An older save: a v1 from the demo (starts again at level 1) or a v2 from the 75-level game (level 12 -> level 3). Gear
// and coins survive, and the raw old string is kept as a backup from the first player action on.
const V2_SAVE = Object.assign({}, V1_SAVE, { version: 2, progress: { highestLevel: 12, deaths: { 12: 3 }, complete: false } });

async function scenarioMigration(browser) {
  const BACKUP = `${KEY}.backup`;
  const NOTICE = 'New: 15 platform levels! Your coins, weapons and heroes are kept.';
  for (const [old, level] of [[V1_SAVE, 1], [V2_SAVE, 3]]) {
    const label = `v${old.version} save`;
    const raw = JSON.stringify(old);
    const page = await openPage(browser);
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [KEY, raw]);
    await page.reload();
    await page.waitForFunction(() => window.SH && window.SH.app);
    await sleep(300);
    const m = await page.evaluate(() => {
      const a = window.SH.app;
      return {
        screen: a.screen,
        notice: a.notice,
        coins: a.save.coins,
        unlocked: a.save.unlocked.length,
        version: a.save.version,
        highest: a.save.progress.highestLevel,
        deaths: Object.keys(a.save.progress.deaths).length,
        weapon: a.save.equippedWeapon,
      };
    });
    check(m.screen === 'title', `a ${label} should land on the title screen, got ${m.screen}`);
    check(m.coins === 345, `${label}: coins should survive (got ${m.coins})`);
    check(m.unlocked === 6, `${label}: all 6 heroes should be unlocked (got ${m.unlocked})`);
    check(m.version === 3, `${label}: should load as version 3 (got ${m.version})`);
    check(m.highest === level && m.deaths === 0, `${label}: should unlock level ${level} (got ${m.highest}, ${m.deaths} death entries)`);
    check(m.weapon === 'w7', `${label}: the equipped weapon should survive (got ${m.weapon})`);
    check(m.notice && m.notice.text === NOTICE && m.notice.good === true, `${label}: notice ${JSON.stringify(m.notice)}`);
    await shot(page, `8-migrated-v${old.version}`);
    // Nothing is written until the first player action ...
    const before = await page.evaluate((k) => localStorage.getItem(k), KEY);
    check(before === raw, `the stored ${label} must stay untouched until the first action`);
    await clickGame(page, 140, 420); // pick a hero -> persist
    await waitScreen(page, 'hub');
    const after = await page.evaluate(([k, b]) => ({ save: localStorage.getItem(k), backup: localStorage.getItem(b) }), [KEY, BACKUP]);
    check(after.backup === raw, `${BACKUP} should hold the original ${label}, got ${JSON.stringify(after.backup)}`);
    const saved = JSON.parse(after.save);
    check(saved.version === 3 && saved.coins === 345 && saved.unlocked.length === 6, 'the stored save should now be v3');
    summary.push(`${label} upgrades to v3 at level ${level} and the old string is backed up`);
    await page.context().close();
  }
}

// A current save at the given highest level, stored before reload.
async function openWithProgress(browser, highestLevel) {
  const page = await openPage(browser);
  await page.evaluate(
    ([key, h]) => {
      const s = window.SH.save.defaultSave();
      s.progress.highestLevel = h;
      localStorage.setItem(key, JSON.stringify(s));
    },
    [KEY, highestLevel],
  );
  await page.reload();
  await page.waitForFunction(() => window.SH && window.SH.app);
  return page;
}

// Click the centre of a menu item (by id) of the current screen, so layout changes do not break the test.
async function clickItem(page, id) {
  const r = await page.evaluate((itemId) => {
    const it = window.SH.screens.build(window.SH.app).items.find((x) => x.id === itemId);
    return it ? it.rect : null;
  }, id);
  check(r, `screen has no item "${id}"`);
  await clickGame(page, r.x + r.w / 2, r.y + r.h / 2);
}

const waitItem = (page, id) =>
  page.waitForFunction((itemId) => window.SH.screens.build(window.SH.app).items.some((x) => x.id === itemId), id, { timeout: 8000 });

// Force the running battle to a win and wait for the result screen with its buttons.
async function winBattle(page, buttonId) {
  await page.evaluate(() => (window.SH.app.battle.status = 'won'));
  await page.waitForFunction(() => window.SH.app.screen === 'result', null, { timeout: 8000 });
  await waitItem(page, buttonId);
}

// The first sight of some later levels (the largest map is level 15), and its frame rate.
async function scenarioLaterLevels(browser) {
  for (const level of [3, 8, 15]) {
    const page = await openWithProgress(browser, level);
    await clickGame(page, 140, 420);
    await waitScreen(page, 'hub');
    await sleep(300);
    if (level === 15) await shot(page, '30-hub-all-open');
    await playSelected(page);
    check((await page.evaluate(() => window.SH.app.battle.levelIndex)) === level, `Play should start level ${level}`);
    await sleep(700);
    await checkNotBlank(page, `level ${level}`);
    await shot(page, `31-level-${level}-start`);
    if (level === 15) {
      const fps = await measureFps(page, 2000);
      check(fps >= MIN_FPS, `frame rate on level 15 is only ${fps.toFixed(1)} fps (need >= ${MIN_FPS})`);
      summary.push(`level 15 climb ${fps.toFixed(0)} fps`);
    }
    await page.context().close();
  }
}

// The last level: through the door, fell the boss: The End, the game is complete, back to the hub.
async function scenarioTheEnd(browser) {
  const page = await openWithProgress(browser, 15);
  await clickGame(page, 140, 420);
  await waitScreen(page, 'hub');
  await playSelected(page);
  await page.evaluate(() => (window.SH.app.battle.status = 'through'));
  await waitScreen(page, 'card');
  await clickItem(page, 'cardgo');
  await waitScreen(page, 'battle');
  await winBattle(page, 'hub');
  const e = await page.evaluate(() => ({ kind: window.SH.app.result.kind, complete: window.SH.app.save.progress.complete }));
  check(e.kind === 'end', `the last level should give The End (kind ${e.kind})`);
  check(e.complete === true, 'progress.complete should be true after the last level');
  await sleep(500);
  await shot(page, '13-the-end');
  await clickItem(page, 'hub');
  await waitScreen(page, 'hub');
  await sleep(300);
  await checkNotBlank(page, 'the hub after The End');
  await shot(page, '14-hub-after-end');
  const stored = JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEY));
  check(stored.progress.complete === true, 'the completed game should be stored');
  summary.push('level 15 win -> The End, progress.complete stored, back at the hub');
  await page.context().close();
}

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const watchdog = setTimeout(() => {
    console.error('FAIL: smoke test took longer than 150 s');
    process.exit(1);
  }, 150000);
  const browser = await chromium.launch();
  try {
    const scenarios = [scenarioHeroSelect, scenarioPlay, scenarioLevelOne, scenarioBadSave, scenarioMigration, scenarioLaterLevels, scenarioTheEnd, scenarioBlur, scenarioSkinFps];
    for (const scenario of scenarios) {
      await scenario(browser);
    }
    check(problems.length === 0, `browser errors:\n  ${problems.join('\n  ')}`);
  } finally {
    await browser.close();
    clearTimeout(watchdog);
  }
}

main().then(
  () => {
    console.log(`smoke test PASS\n  ${summary.join('\n  ')}\n  screenshots: ${SHOTS}`);
  },
  (e) => {
    console.error(`smoke test FAIL: ${e.message}`);
    if (problems.length) console.error(`browser errors so far:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  },
);
