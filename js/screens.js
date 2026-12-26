'use strict';
// Every screen except the hub: title/hero select, battle HUD and pause, result (win/loss) and the
// shop chest reveal. build(app) -> { items, def, decor } like hub.js; draw(ctx, app, t) paints a frame.
// Screens only read the app state; main.js acts on the item ids.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const data = typeof require !== 'undefined' ? require('./data.js') : SH.data;
  const rules = typeof require !== 'undefined' ? require('./rules.js') : SH.rules;
  const economy = typeof require !== 'undefined' ? require('./economy.js') : SH.economy;
  const flow = typeof require !== 'undefined' ? require('./flow.js') : SH.flow;
  const ui = typeof require !== 'undefined' ? require('./ui.js') : SH.ui;
  const hub = typeof require !== 'undefined' ? require('./hub.js') : SH.hub;
  const art = typeof require !== 'undefined' ? require('./art.js') : SH.art;
  const combat = typeof require !== 'undefined' ? require('./combat.js') : SH.combat;
  const specials = typeof require !== 'undefined' ? require('./specials.js') : SH.specials;
  const levelView = typeof require !== 'undefined' ? require('./level_view.js') : SH.levelView;
  const { HEROES, WEAPONS } = data;
  const { C, W, H, text, panel, bar, button, drawItem } = ui;
  const T = combat.TUNING;

  const SPECIAL_NAMES = specials.NAMES;
  const KIND_NAMES = { weapon: 'New weapon', stone: 'New stone', skin: 'New skin' };
  const heroLevel = (s, id) => (s.heroes[id] && s.heroes[id].level) || 0;
  const BOSS_TIP = 'Tip: replay levels for coins and chests, then upgrade your hero and weapon in the hub.';
  const SPEND_TIP = 'Tip: spend your coins on your hero or weapon in the hub.';
  const DODGE_TIP = 'Tip: when the boss flashes red, leave the red marks or jump over them.';
  const CHEST_SCALE = 1.35;
  const heroNow = (s) => heroLevel(s, s.selectedHero);
  const CHEST_Y = 510; // where the opening chest sits on the result / reveal screens
  const CELEBRATE_LIFT = 24; // a world / end result lifts the chest so its "complete" line below does not overlap it
  const ease = (k) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);

  // What helps against a boss, given what the player has: something to replay, something to buy, or only his own moves.
  function bossTip(s) {
    if (s.progress.highestLevel > 1 || s.progress.complete) return BOSS_TIP;
    const weapon = s.weapons.find((w) => w.uid === s.equippedWeapon);
    const buys = (level, kind) => level < rules.MAX_LEVEL && s.coins >= rules.upgradeCost(level, kind);
    return buys(heroNow(s), 'hero') || (weapon && buys(weapon.level || 0, 'weapon')) ? SPEND_TIP : DODGE_TIP;
  }

  // ---------- title / hero select ----------

  function buildTitle(app) {
    const items = HEROES.map((h, i) => {
      const it = button(`titlehero:${h.id}`, 50 + i * 200, 250, 180, 340, h.name); // six cards side by side
      it.draw = (ctx, item, focused) => {
        const lvl = heroLevel(app.save, h.id);
        ctx.save();
        ui.roundRect(ctx, item.rect, 14);
        ctx.fillStyle = focused ? 'rgba(70, 54, 110, 0.93)' : 'rgba(30, 22, 48, 0.88)';
        ctx.fill();
        ctx.lineWidth = app.save.selectedHero === h.id ? 4 : 2;
        ctx.strokeStyle = app.save.selectedHero === h.id ? C.gold : C.edge;
        ctx.stroke();
        ctx.restore();
        const x = item.rect.x + item.rect.w / 2;
        ui.drawFigure(ctx, x, 408, 1.7, h.colors);
        text(ctx, h.name, x, 446, { size: 28, align: 'center', maxW: 164 });
        const own = WEAPONS.find((w) => w.type === h.ownWeapon);
        text(ctx, own.name, x, 484, { size: 20, align: 'center', maxW: 164 });
        text(ctx, SPECIAL_NAMES[h.special] || h.special, x, 512, { size: 17, align: 'center', color: C.dim, outline: false, maxW: 164 });
        text(ctx, lvl > 0 ? `Level ${lvl}` : 'New hero', x, 556, { size: 20, align: 'center', color: C.gold });
      };
      return it;
    });
    const decor = (ctx) => {
      text(ctx, 'SHARD HEROES', W / 2, 96, { size: 82, align: 'center', color: C.gold });
      text(ctx, '15 levels to climb, 15 bosses to beat, 6 heroes', W / 2, 160, { size: 26, align: 'center' });
      text(ctx, 'Choose your hero', W / 2, 214, { size: 28, align: 'center', color: C.text });
      if (app.notice) text(ctx, app.notice.text, W / 2, 628, { size: 22, align: 'center', color: app.notice.good ? C.good : C.bad, maxW: W - 60 });
      text(ctx, 'Left / Right + Enter, or click a hero.   M: sound', W / 2, 686, { size: 20, align: 'center', color: C.dim });
    };
    return { items, def: `titlehero:${app.save.selectedHero}`, decor };
  }

  // ---------- battle HUD and pause ----------

  function cooldownPill(ctx, x, y, label, cd, total) {
    const ready = cd <= 0;
    text(ctx, label, x, y, { size: 16, color: ready ? C.good : C.dim });
    bar(ctx, { x: x + 92, y: y - 7, w: 96, h: 14 }, ready ? 1 : 1 - cd / total, ready ? '#7ee09a' : '#7a6fa0');
  }

  function drawHud(ctx, app, t) {
    const b = app.battle;
    const s = app.save;
    const h = b.hero;
    const hero = HEROES.find((x) => x.id === b.heroId) || HEROES[0];
    const behind = b.map ? levelView.behindHud(b, app.camera) : {};
    if (behind.panel) ctx.globalAlpha = 0.35;
    panel(ctx, { x: 16, y: 14, w: 408, h: 98 }, { fill: 'rgba(22, 16, 36, 0.72)' });
    text(ctx, `${hero.name}  Level ${heroLevel(s, hero.id)}`, 32, 36, { size: 20 });
    bar(ctx, { x: 32, y: 50, w: 376, h: 22 }, h.hp / h.maxHp, h.hp / h.maxHp < 0.3 ? '#e04848' : '#5fcf7a');
    text(ctx, `${Math.max(0, Math.ceil(h.hp))} / ${Math.ceil(h.maxHp)}`, 220, 61, { size: 15, align: 'center', outline: true });
    cooldownPill(ctx, 32, 92, 'K  Dash', h.dashCd, T.DASH_COOLDOWN);
    cooldownPill(ctx, 226, 92, 'L  Special', h.specialCd, T.SPECIAL_COOLDOWN);
    ctx.globalAlpha = 1;

    const boss = b.enemies.find((e) => e.phase !== undefined && e.state !== 'dead');
    if (b.map) {
      if (behind.title) ctx.globalAlpha = 0.35;
      text(ctx, `Level ${b.levelIndex}: ${flow.worldName(b.world)}`, W / 2, 34, { size: 26, align: 'center', maxW: 560 });
      text(ctx, levelView.objectiveText(b), W / 2, 70, { size: 24, align: 'center', color: C.gold, maxW: 600 });
      ctx.globalAlpha = 1;
      text(ctx, `Coins found: ${b.coinsPicked}`, W - 20, 60, { size: 20, align: 'right', color: C.gold });
      if (b.status === 'running') drawArrow(ctx, levelView.arrow(levelView.objectiveTarget(b), app.camera), t);
    } else {
      text(ctx, `BOSS: ${flow.bossName(b.levelIndex)}`, W / 2, 34, { size: 26, align: 'center', color: C.bad });
      if (boss) text(ctx, `Phase ${boss.phase} / ${T.BOSS_PHASES.length + 1}`, W / 2, 64, { size: 20, align: 'center', color: C.gold });
    }
    text(ctx, `Esc: pause   M: sound ${app.muted ? 'off' : 'on'}`, W - 20, 30, { size: 16, align: 'right', color: C.dim });
    if (b.time < 12) {
      ctx.globalAlpha = Math.min(1, (12 - b.time) / 2);
      const drop = b.map ? 'Down + Space or Up: drop down    ' : '';
      text(ctx, `A / D or arrows: move    Space or Up: jump    ${drop}J: attack    K: dash    L: special`, W / 2, 696, { size: 20, align: 'center', maxW: W - 40 });
      ctx.globalAlpha = 1;
    }
    if (b.status === 'through') {
      text(ctx, 'THROUGH THE DOOR!', W / 2, 300, { size: 76, align: 'center', color: C.gold });
    } else if (b.status !== 'running') {
      const won = b.status === 'won';
      text(ctx, won ? 'VICTORY!' : 'DEFEATED', W / 2, 300, { size: 96, align: 'center', color: won ? C.gold : C.bad });
    }
  }

  // The yellow arrow to the next thing to do: it bobs over it, or points at it from the edge of the screen.
  function drawArrow(ctx, a, t) {
    const bob = Math.sin(t * 6) * 7;
    ctx.save();
    ctx.translate(a.x + Math.cos(a.angle) * bob, a.y + Math.sin(a.angle) * bob);
    ctx.rotate(a.angle);
    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.lineTo(-2, -22);
    ctx.lineTo(-2, -9);
    ctx.lineTo(-24, -9);
    ctx.lineTo(-24, 9);
    ctx.lineTo(-2, 9);
    ctx.lineTo(-2, 22);
    ctx.closePath();
    ctx.fillStyle = C.gold;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = C.ink;
    ctx.stroke();
    ctx.restore();
  }

  function buildBattle(app) {
    // Quitting a climb loses it, so the button says so; a boss fight keeps the climb.
    const quit = app.battle && app.battle.map ? 'Quit (climb starts over)' : 'Quit to hub';
    const items = app.paused
      ? [button('resume', 490, 290, 300, 64, 'Resume'), button('quit', 490, 372, 300, 64, quit)]
      : [];
    const decor = (ctx, t) => {
      drawHud(ctx, app, t);
      if (!app.paused) return;
      ctx.fillStyle = 'rgba(8, 4, 16, 0.6)';
      ctx.fillRect(0, 0, W, H);
      panel(ctx, { x: 440, y: 190, w: 400, h: 270 });
      text(ctx, 'Paused', W / 2, 238, { size: 44, align: 'center', color: C.gold });
    };
    return { items, def: 'resume', decor };
  }

  // ---------- chest reveal (win reward and shop) ----------

  // Draws the chest opening at (cx, cy): it shakes while glowing in the item's colour, bursts open
  // with rays of that colour, then shows the item card above. elapsed = seconds since it began.
  function drawReveal(ctx, item, elapsed, cx, cy, t) {
    const st = ui.revealStage(elapsed);
    const col = art.rarityColor(item.rarity, t);
    const rays = 10 + item.rarity * 3;
    const glow = (r, a) => {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.restore();
    };
    const spokes = (len, a, spin, width) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(spin);
      ctx.strokeStyle = col;
      ctx.lineCap = 'round';
      ctx.lineWidth = width;
      ctx.globalAlpha = Math.max(0, a);
      for (let i = 0; i < rays; i++) {
        ctx.rotate((Math.PI * 2) / rays);
        ctx.beginPath();
        ctx.moveTo(60, 0);
        ctx.lineTo(60 + len, 0);
        ctx.stroke();
      }
      ctx.restore();
    };
    if (st.stage === 'shake') {
      glow(70 + st.k * 150, 0.15 + st.k * 0.45);
      ui.drawChest(ctx, cx + Math.sin(t * 55) * st.k * 6, cy, CHEST_SCALE, 0, Math.sin(t * 40) * 0.1 * st.k);
      return;
    }
    const open = st.stage === 'burst' ? Math.min(1, st.k * 3) : 1;
    if (st.stage === 'burst') {
      glow(260 + st.k * 380, 1 - st.k * 0.4);
      spokes(st.k * 640, 1 - st.k * 0.5, st.k * 0.6, 9);
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = 8 * (1 - st.k);
      ctx.beginPath();
      ctx.arc(cx, cy, 40 + st.k * 560, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      glow(300, 0.5);
      spokes(380, 0.45, t * 0.25, 6);
    }
    ui.drawChest(ctx, cx, cy, CHEST_SCALE, open, 0);
    if (st.stage === 'burst') return;
    const info = flow.describeItem(item);
    const k = ease(st.k);
    const r = { x: cx - 230, y: cy - 330 + (1 - k) * 60, w: 460, h: 150 };
    ctx.save();
    ctx.globalAlpha = k;
    panel(ctx, r, { edge: col, fill: 'rgba(20, 14, 32, 0.94)' });
    text(ctx, (KIND_NAMES[item.kind] || 'Item').toUpperCase(), cx, r.y + 26, { size: 16, align: 'center', color: C.dim, outline: false });
    text(ctx, info.title, cx, r.y + 68, { size: 34, align: 'center', color: col, maxW: 430 });
    text(ctx, info.detail, cx, r.y + 110, { size: 22, align: 'center', color: C.text, outline: false });
    ctx.restore();
  }

  const revealDone = (elapsed) => ui.revealStage(elapsed).stage === 'shown' && elapsed > ui.SHAKE_TIME + ui.BURST_TIME + 0.4;

  // A full-screen invisible item: any click or Enter during the animation skips to the end.
  const skipItem = () => Object.assign(button('skip', 0, 0, W, H, ''), { draw: () => {}, noRing: true });

  function buildResult(app) {
    const r = app.result;
    const elapsed = app.clock - r.t0;
    const items = [];
    let def = 'hub';
    if (r.won) {
      if (!revealDone(elapsed)) {
        items.push(skipItem());
        def = 'skip';
      } else if (r.kind === 'end') {
        items.push(button('hub', 500, 596, 280, 66, 'Back to the map'));
      } else if (flow.nextPlayable(app.save, r.levelIndex) !== null) {
        items.push(button('next', 340, 596, 280, 66, 'Next level'), button('hub', 660, 596, 280, 66, 'To hub'));
        def = 'next';
      } else {
        items.push(button('hub', 500, 596, 280, 66, 'To hub'));
      }
    } else {
      items.push(button('retry', 340, 540, 280, 66, 'Try again'), button('hub', 660, 540, 280, 66, 'To hub'));
      def = 'retry';
    }
    const decor = (ctx, t) => {
      ctx.fillStyle = 'rgba(8, 4, 16, 0.55)';
      ctx.fillRect(0, 0, W, H);
      const lv = flow.levelDef(r.levelIndex);
      if (r.won) {
        if (r.kind === 'end') drawTheEnd(ctx, t);
        else text(ctx, `${flow.bossName(r.levelIndex)} defeated!`, W / 2, 62, { size: 56, align: 'center', color: C.gold, maxW: W - 60 });
        text(ctx, `Level ${lv.index} cleared   +${r.coins} coins`, W / 2, 118, { size: 28, align: 'center', color: C.good });
        const chestY = r.kind === 'level' ? CHEST_Y : CHEST_Y - CELEBRATE_LIFT;
        if (r.item) drawReveal(ctx, r.item, elapsed, W / 2, chestY, t);
        if (r.chest && revealDone(elapsed)) {
          text(ctx, `And from the climb's chest: ${flow.describeItem(r.chest).title}`, W / 2, chestY - 140, { size: 22, align: 'center', maxW: 900 });
        }
        if (revealDone(elapsed) && r.kind !== 'level') {
          const done = r.kind === 'end' ? 'All 15 levels complete! You can replay any level.' : `Level ${lv.index} complete!`;
          text(ctx, done, W / 2, 568, { size: 26, align: 'center', color: C.gold });
        }
        if (!revealDone(elapsed)) text(ctx, 'Click or press Enter to skip', W / 2, 690, { size: 18, align: 'center', color: C.dim });
      } else {
        text(ctx, 'Defeated', W / 2, 150, { size: 80, align: 'center', color: C.bad });
        text(ctx, `Level ${lv.index}, the ${flow.bossName(lv.index)}: attempt ${r.deaths}`, W / 2, 230, { size: 28, align: 'center' });
        const soft = Math.round((1 - rules.mercyMultiplier(r.deaths)) * 100);
        text(ctx, soft > 0 ? `Next try: enemies hit ${soft}% softer.` : 'Enemies hit at full strength.', W / 2, 296, { size: 24, align: 'center', color: C.gold });
        text(ctx, 'Your coins and upgrades are kept. Try again, or Play on the map goes right back to the boss.', W / 2, 346, { size: 22, align: 'center', color: C.dim });
        text(ctx, `Coins: ${app.save.coins}`, W / 2, 410, { size: 28, align: 'center', color: C.gold });
        const tips = [];
        if (flow.belowRecommended(app.save, lv.world)) {
          tips.push(`Your hero is level ${heroNow(app.save)}; this boss is made for level ${rules.recommendedHeroLevel(lv.world)}. Upgrade in the hub first.`);
        }
        tips.push(bossTip(app.save));
        tips.forEach((tip, i) => text(ctx, tip, W / 2, 470 + i * 34, { size: 22, align: 'center', color: C.good, maxW: 1200 }));
      }
    };
    return { items, def, decor };
  }

  // ---------- title cards: before the climb, and between the door and the boss ----------

  // A full-screen invisible item: a click (or Enter once the guard has passed) starts the battle at once.
  function buildCard(app) {
    const c = app.card || { levelIndex: 1, t0: 0, phase: 'climb' };
    const lv = flow.levelDef(c.levelIndex) || flow.levelDef(1);
    const items = [Object.assign(button('cardgo', 0, 0, W, H, ''), { draw: () => {}, noRing: true })];
    const decor = (ctx) => {
      const k = ease((app.clock - c.t0) / 0.35);
      const line = (s, y, size, color, maxW = 1160) => text(ctx, s, W / 2, y, { size, align: 'center', color, maxW });
      ctx.fillStyle = `rgba(8, 4, 16, ${0.62 * k})`;
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.globalAlpha = k;
      if (c.phase === 'boss') {
        line(c.again ? 'Back to the boss!' : 'The door is open!', 190, 62, C.gold);
        if (c.again) line('Your climb is done.', 262, 28, C.good);
        else if (c.coins > 0) line(`+${c.coins} coins from the climb`, 262, 28, C.good);
        line('Now beat the boss:', 340, 30, C.dim);
        line(flow.bossName(lv.index), 420, 86, C.bad);
        line('J: attack    K: dash    L: special    Space or Up: jump', 510, 24, C.text);
      } else {
        line(`LEVEL ${lv.index}`, 160, 48, C.dim);
        line(flow.worldName(lv.world), 240, 88, C.gold);
        line(levelView.GOALS[lv.objective], 338, 32, C.text);
        line(`Behind the door waits the ${flow.bossName(lv.index)}.`, 390, 26, C.dim);
        line('Arrows: move    Space or Up: jump    Down + Space or Up: drop down    J: attack', 456, 24, C.text);
        const rec = `Recommended hero level: ${rules.recommendedHeroLevel(lv.world)}`;
        const below = flow.belowRecommended(app.save, lv.world);
        line(below ? `${rec}  -  yours is ${heroNow(app.save)}` : rec, 516, 24, below ? C.gold : C.dim);
      }
      line('Click or press Enter to start', 600, 20, C.dim);
      bar(ctx, { x: W / 2 - 160, y: 628, w: 320, h: 12 }, (app.clock - c.t0) / flow.CARD_TIME, C.gold);
      ctx.restore();
    };
    return { items, def: 'cardgo', decor };
  }

  // A small crown, centred at (cx, cy), width ~ 90 * s.
  function drawCrown(ctx, cx, cy, s) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = C.ink;
    ctx.fillStyle = C.gold;
    ctx.beginPath();
    ctx.moveTo(-45, 25);
    ctx.lineTo(-50, -25);
    ctx.lineTo(-25, -5);
    ctx.lineTo(0, -35);
    ctx.lineTo(25, -5);
    ctx.lineTo(50, -25);
    ctx.lineTo(45, 25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e04848';
    for (const x of [-25, 0, 25]) {
      ctx.beginPath();
      ctx.arc(x, 12, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // The "THE END" banner of the last level's result screen: two crowns around big gold letters.
  function drawTheEnd(ctx, t) {
    drawCrown(ctx, W / 2 - 270, 56, 0.9);
    drawCrown(ctx, W / 2 + 270, 56, 0.9);
    text(ctx, 'THE END', W / 2, 60, { size: 84, align: 'center', color: C.gold });
    ctx.save();
    ctx.fillStyle = '#fff1c4';
    // Three sparkles on each side of the item panel (x 410-870): none of them sits on the panel.
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const x = W / 2 + side * (290 + (i % 3) * 110) + Math.sin(t * 2 + i) * 6;
      const y = 152 + Math.cos(t * 3 + i * 2) * 4;
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 4 + i * 1.7);
      ctx.fillRect(x - 2, y - 8, 4, 16);
      ctx.fillRect(x - 8, y - 2, 16, 4);
    }
    ctx.restore();
  }

  function buildReveal(app) {
    const rv = app.reveal;
    const elapsed = app.clock - rv.t0;
    const items = [];
    let def = 'ok';
    if (!revealDone(elapsed)) {
      items.push(skipItem());
      def = 'skip';
    } else {
      const price = economy.chestPrice(app.save);
      const can = app.save.coins >= price;
      items.push(button('ok', 340, 596, 280, 66, 'OK'));
      items.push(button('again', 660, 596, 280, 66, `Buy another (${price})`, can, 'Not enough coins'));
    }
    const decor = (ctx, t) => {
      ctx.fillStyle = 'rgba(8, 4, 16, 0.6)';
      ctx.fillRect(0, 0, W, H);
      text(ctx, 'Treasure Chest', W / 2, 62, { size: 52, align: 'center', color: C.gold });
      text(ctx, `Coins: ${app.save.coins}`, W / 2, 118, { size: 26, align: 'center', color: C.gold });
      drawReveal(ctx, rv.item, elapsed, W / 2, CHEST_Y, t);
      if (!revealDone(elapsed)) text(ctx, 'Click or press Enter to skip', W / 2, 690, { size: 18, align: 'center', color: C.dim });
    };
    return { items, def, decor };
  }

  // ---------- dispatch ----------

  function build(app) {
    switch (app.screen) {
      case 'hub':
        return hub.build(app);
      case 'battle':
        return buildBattle(app);
      case 'result':
        return buildResult(app);
      case 'reveal':
        return buildReveal(app);
      case 'card':
        return buildCard(app);
      default:
        return buildTitle(app);
    }
  }

  // The world whose palette paints a menu backdrop: the card's, the result's, else the selected level's.
  function backdropWorld(app) {
    const index = app.screen === 'card' && app.card ? app.card.levelIndex : app.screen === 'result' && app.result ? app.result.levelIndex : app.sel.level;
    return rules.worldOf(index) || 1;
  }

  function draw(ctx, app, t, view) {
    if (app.screen === 'battle' && app.battle) {
      art.drawBattle(ctx, app.battle, app.battleClock, { cameraX: app.camera.x, cameraY: app.camera.y, skinRarity: app.battle.skinRarity });
    } else {
      art.drawBackdrop(ctx, t, backdropWorld(app));
    }
    view.decor(ctx, t);
    for (const it of view.items) drawItem(ctx, it, it.id === app.focusId, t);
    const toastNow = app.toast && t < app.toast.until;
    if (app.screen === 'hub' || toastNow) {
      // The scrolling ground passes under the footer text: keep it readable on a dark strip.
      ctx.fillStyle = 'rgba(10, 6, 20, 0.7)';
      ctx.fillRect(0, 676, W, H - 676);
    }
    if (app.screen === 'hub') {
      const now = app.toast && t < app.toast.until ? app.toast : null;
      text(ctx, now ? now.text : 'Arrows: move   Enter: select   Esc: back   M: sound', W / 2, 696, { size: 22, align: 'center', color: now ? (now.good ? C.good : C.bad) : C.dim });
    } else if (app.toast && t < app.toast.until) {
      text(ctx, app.toast.text, W / 2, 696, { size: 22, align: 'center', color: app.toast.good ? C.good : C.bad });
    }
  }

  SH.screens = { build, draw, drawReveal, revealDone, backdropWorld };
  if (typeof module !== 'undefined') module.exports = SH.screens;
})(typeof globalThis !== 'undefined' ? globalThis : this);
