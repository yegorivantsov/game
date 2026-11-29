'use strict';
// Browser smoke test: opens index.html in headless Chromium (Playwright) and plays through the main
// screens. Fails (exit 1) on any console error / page error and on any broken check.
// Screenshots go to $SMOKE_SHOTS (default: a temp folder), never into the repo.
const path = require('path');
const os = require('os');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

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

async function startLevel1(page, heroIndex) {
  await clickGame(page, 100 + heroIndex * 370 + 170, 420); // hero card on the title screen
  await page.waitForFunction(() => window.SH.app.screen === 'hub');
  await clickGame(page, 1070, 578); // "Play level 1"
  await page.waitForFunction(() => window.SH.app.screen === 'battle' && window.SH.app.battle);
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

  await clickGame(page, 100 + 370 + 170, 420);
  await page.waitForFunction(() => window.SH.app.screen === 'hub');
  await sleep(300);
  await shot(page, '2-hub-map');
  await clickGame(page, 1070, 578);
  await page.waitForFunction(() => window.SH.app.screen === 'battle' && window.SH.app.battle);

  // Hold D and tap J for ~5 s of real time.
  const start = await state(page);
  const frames0 = await page.evaluate(() => window.__frames);
  const t0 = Date.now();
  let maxX = start.heroX;
  let maxTime = 0;
  await page.keyboard.down('KeyD');
  for (let i = 0; Date.now() - t0 < 5000; i++) {
    await page.keyboard.press('KeyJ');
    await sleep(200);
    // Keep the hero alive so the 5 s run (and the pause / result steps after it) cannot be cut short.
    await page.evaluate(() => window.SH.app.battle && (window.SH.app.battle.hero.hp = window.SH.app.battle.hero.maxHp));
    const s = await state(page);
    if (s.time !== null) {
      maxX = Math.max(maxX, s.heroX);
      maxTime = Math.max(maxTime, s.time);
    }
    if (i === 8) {
      await checkNotBlank(page, 'the battle');
      await shot(page, '3-battle');
    }
  }
  await page.keyboard.up('KeyD');
  const fps = (((await page.evaluate(() => window.__frames)) - frames0) * 1000) / (Date.now() - t0);
  check(maxTime > 2, `battle time did not advance (max ${maxTime.toFixed(2)} s after 5 s)`);
  check(maxX > start.heroX + 100, `hero did not move right (x ${start.heroX} -> ${maxX})`);
  check(fps >= MIN_FPS, `frame rate in battle is only ${fps.toFixed(1)} fps (need >= ${MIN_FPS})`);
  summary.push(`battle ran ${maxTime.toFixed(1)} s, hero x ${Math.round(start.heroX)} -> ${Math.round(maxX)}, ${fps.toFixed(0)} fps`);

  // Pause screenshot (Esc), then resume.
  const s = await state(page);
  if (s.screen === 'battle' && !s.paused) {
    await page.keyboard.press('Escape');
    await sleep(200);
    check((await state(page)).paused, 'Esc should pause the battle');
    await shot(page, '4-pause');
  }

  // Result screen: force a win on a new battle and let the game finish it by itself.
  await page.evaluate(() => window.SH.app.screen === 'battle' && window.SH.app.battle && (window.SH.app.battle.status = 'won'));
  if ((await state(page)).screen === 'battle') {
    await page.keyboard.press('Escape'); // un-pause so the end delay can run
  }
  await page.waitForFunction(() => window.SH.app.screen === 'result', null, { timeout: 5000 });
  await sleep(2500);
  const r = await state(page);
  check(r.coins > 0, 'winning a level should grant coins');
  await shot(page, '5-result');
  summary.push(`result screen reached, reward ${r.coins} coins`);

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
    check(s.coins === 0 && s.unlocked === 3, `${label} should give a default save (coins ${s.coins}, heroes ${s.unlocked})`);
    check(Boolean(s.notice), `${label} should show a notice`);
    await checkNotBlank(page, `the title screen after a ${label}`);
    if (raw === cases[0][0]) await shot(page, '6-corrupt-save');
    await clickGame(page, 100 + 170, 420); // first player action: pick a hero -> the save is written
    await page.waitForFunction(() => window.SH.app.screen === 'hub');
    const stored = await page.evaluate(([k, b]) => ({ save: localStorage.getItem(k), backup: localStorage.getItem(b) }), [KEY, BACKUP]);
    check(stored.backup === raw, `${label}: ${BACKUP} should hold the original string, got ${JSON.stringify(stored.backup)}`);
    check(stored.save !== raw && JSON.parse(stored.save).version === 2, `${label}: the stored save should now be a valid fresh one`);
    summary.push(`${label} falls back to a default game and is backed up`);
    await page.context().close();
  }
}

// D stays physically held through blur and resume (the browser would never deliver the release of a key
// let go while the window is in the background), so only the game's own key clearing can stop the hero.
async function scenarioBlur(browser) {
  const page = await openPage(browser);
  await startLevel1(page, 0);
  const s0 = await state(page);
  await page.keyboard.down('KeyD');
  await sleep(300);
  const s1 = await state(page);
  check(s1.heroX > s0.heroX + 20, `positive control: holding D should move the hero (x ${s0.heroX} -> ${s1.heroX})`);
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
  await page.keyboard.up('KeyD');
  summary.push('blur pauses, held D does not stay stuck after resume');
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

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const watchdog = setTimeout(() => {
    console.error('FAIL: smoke test took longer than 90 s');
    process.exit(1);
  }, 90000);
  const browser = await chromium.launch();
  try {
    for (const scenario of [scenarioHeroSelect, scenarioPlay, scenarioBadSave, scenarioBlur, scenarioSkinFps]) {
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
