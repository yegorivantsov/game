'use strict';
// The hub screen: a tab bar (Map, Heroes, Gear, Skins, Shop) and one builder per tab.
// build(app) returns { items, def, decor }: the clickable items, the id focused by default, and a
// function that paints the non-clickable parts. It only reads the app state; main.js acts on item ids.
(function (root) {
  const SH = (root.SH = root.SH || {});
  const data = typeof require !== 'undefined' ? require('./data.js') : SH.data;
  const rules = typeof require !== 'undefined' ? require('./rules.js') : SH.rules;
  const economy = typeof require !== 'undefined' ? require('./economy.js') : SH.economy;
  const flow = typeof require !== 'undefined' ? require('./flow.js') : SH.flow;
  const ui = typeof require !== 'undefined' ? require('./ui.js') : SH.ui;
  const art = typeof require !== 'undefined' ? require('./art.js') : SH.art;
  const specials = typeof require !== 'undefined' ? require('./specials.js') : SH.specials;
  const { HEROES, WEAPONS, ECONOMY, RARITIES, WORLDS } = data;
  const { C, text, panel, button, drawItem } = ui;

  const TABS = [
    ['map', 'Map'],
    ['heroes', 'Heroes'],
    ['gear', 'Gear'],
    ['skins', 'Skins'],
    ['shop', 'Shop'],
  ];
  const SPECIAL_NAMES = specials.NAMES;
  const CLASS_NAMES = { light: 'Light', medium: 'Medium', heavy: 'Heavy' };
  const BODY = { x: 40, y: 148, w: 1200, h: 520 };
  const WEAPON_PAGE = 6;
  const STONE_PAGE = 8;
  const SKIN_PAGE = 12;

  const heroLevel = (s, id) => (s.heroes[id] && s.heroes[id].level) || 0;
  const heroDef = (id) => HEROES.find((h) => h.id === id);
  const weaponDef = (type) => WEAPONS.find((w) => w.type === type);
  const coinsText = (n) => `${n} coin${n === 1 ? '' : 's'}`;

  // A rounded card used by rows, chips and hero cards.
  function card(ctx, r, o) {
    ctx.save();
    ui.roundRect(ctx, r, 10);
    ctx.fillStyle = o.off ? '#231f30' : o.hot ? '#3f3260' : '#2c2442';
    ctx.fill();
    ctx.lineWidth = o.selected ? 4 : 2;
    ctx.strokeStyle = o.selected ? C.gold : o.off ? '#3d3750' : C.edge;
    ctx.stroke();
    if (o.stripe) {
      ctx.fillStyle = o.stripe;
      ctx.fillRect(r.x + 6, r.y + 8, 7, r.h - 16);
    }
    ctx.restore();
  }

  function tabItem(app, id, label, i) {
    const it = button(`tab:${id}`, 40 + i * 160, 84, 150, 46, label);
    it.draw = (ctx, item, focused) => {
      const active = app.hubTab === id;
      ui.roundRect(ctx, item.rect, 10);
      ctx.fillStyle = active ? '#5e4a8f' : focused ? '#4d3d78' : C.btn;
      ctx.fill();
      ctx.lineWidth = active ? 3 : 2;
      ctx.strokeStyle = active ? C.gold : C.edge;
      ctx.stroke();
      text(ctx, label, item.rect.x + item.rect.w / 2, item.rect.y + item.rect.h / 2, { size: 22, align: 'center' });
    };
    return it;
  }

  // ---------- Map ----------

  const NODE_Y = 340; // centre line of the five level nodes

  function levelNode(app, lv, x) {
    const s = app.save;
    const unlocked = flow.isLevelUnlocked(s, lv.index);
    const why = lv.stage === 1 ? 'Beat the previous boss first' : `Win level ${lv.stage - 1} first`;
    const it = button(`level:${lv.index}`, x - 56, NODE_Y - 56, 112, 112, String(lv.stage), unlocked, why);
    it.draw = (ctx, item, focused, t) => {
      const sel = app.sel.level === lv.index;
      const r = sel ? 52 : 46;
      const cx = x;
      const cy = NODE_Y;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = !unlocked ? '#3a3548' : lv.boss ? '#7a2a2a' : '#2f6b44';
      ctx.fill();
      ctx.lineWidth = sel ? 6 : 3;
      ctx.strokeStyle = sel ? C.gold : unlocked ? '#d9cfae' : '#57506a';
      ctx.stroke();
      ctx.restore();
      text(ctx, lv.boss ? 'BOSS' : String(lv.stage), cx, cy - 2, { size: lv.boss ? 26 : 40, align: 'center', color: unlocked ? C.text : '#9189a8', outline: unlocked });
      text(ctx, !unlocked ? 'Locked' : lv.boss ? flow.bossName(lv.index) : `Level ${lv.stage}`, cx, cy + 74, { size: 18, align: 'center', color: unlocked ? C.text : '#9189a8', outline: unlocked });
      if (focused && unlocked) ui.focusRing(ctx, { x: cx - r, y: cy - r, w: r * 2, h: r * 2 }, t);
    };
    it.noRing = true;
    return it;
  }

  // The 15 world chips in one row. A locked chip is greyed but the keyboard can still land on it (`reach`),
  // so Enter explains why it is locked instead of silently skipping it.
  const CHIP = { x0: 58, y: 160, w: 72, h: 44, gap: 6 };

  function worldChip(app, world) {
    const open = flow.isWorldUnlocked(app.save, world);
    const r = { x: CHIP.x0 + (world - 1) * (CHIP.w + CHIP.gap), y: CHIP.y, w: CHIP.w, h: CHIP.h };
    const it = button(`world:${world}`, r.x, r.y, r.w, r.h, String(world), open, `Beat the World ${world - 1} boss first`);
    it.reach = true;
    it.noRing = true;
    it.draw = (ctx, item, focused, t) => {
      const cur = (flow.levelDef(app.sel.level) || flow.levelDef(1)).world === world;
      ui.roundRect(ctx, item.rect, 10);
      ctx.fillStyle = !open ? '#231f30' : cur ? '#5e4a8f' : focused ? '#4d3d78' : C.btn;
      ctx.fill();
      ctx.lineWidth = cur ? 4 : 2;
      ctx.strokeStyle = cur ? C.gold : open ? C.edge : '#3d3750';
      ctx.stroke();
      text(ctx, String(world), r.x + r.w / 2, r.y + r.h / 2, { size: 24, align: 'center', color: open ? C.text : '#8a82a3', outline: open });
      if (focused) ui.focusRing(ctx, item.rect, t);
    };
    return it;
  }

  // World chips, the five levels of the selected world, its details and the play button.
  function buildMap(app, items) {
    const s = app.save;
    const lv = flow.levelDef(app.sel.level) || flow.levelDef(1);
    const levels = flow.worldLevels(lv.world);
    for (let w = 1; w <= WORLDS.length; w++) items.push(worldChip(app, w));
    levels.forEach((l, i) => items.push(levelNode(app, l, 150 + i * 245)));
    const playWhy = lv.stage === 1 ? 'Beat the previous boss first' : `Win level ${lv.stage - 1} first`;
    items.push(button('play', 940, 536, 260, 84, `Play level ${lv.stage}`, flow.isLevelUnlocked(s, lv.index), playWhy));
    const deaths = flow.deathsOn(s, lv.index);
    const mercy = Math.round((1 - rules.mercyMultiplier(deaths)) * 100);
    const recommended = rules.recommendedHeroLevel(lv.world);
    const below = flow.belowRecommended(s, lv.world);
    const bossOfWorld = flow.bossName(rules.levelIndexOf(lv.world, rules.STAGES_PER_WORLD));
    const decor = (ctx) => {
      ctx.save();
      ctx.strokeStyle = '#6b5a3a';
      ctx.lineWidth = 6;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.moveTo(150, NODE_Y);
      ctx.lineTo(150 + (levels.length - 1) * 245, NODE_Y);
      ctx.stroke();
      ctx.restore();
      text(ctx, `World ${lv.world}: ${flow.worldName(lv.world)}`, 80, 234, { size: 28, color: C.gold, maxW: 700 });
      text(ctx, `Boss: ${bossOfWorld}`, 1200, 234, { size: 22, align: 'right', maxW: 360 });
      if (s.progress.complete) text(ctx, 'Crown: you cleared all 15 worlds!', 80, 262, { size: 20, color: C.gold, outline: false });
      const label = `Level ${lv.world}-${lv.stage}`;
      text(ctx, lv.boss ? `${label}: ${flow.bossName(lv.index)}` : label, 80, 462, { size: 34, maxW: 840 });
      const waves = lv.boss ? 'A single, very tough boss with three phases' : `${lv.waves.length} waves of enemies`;
      text(ctx, waves, 80, 498, { size: 22, color: C.dim });
      const reward = rules.levelCoins(lv.stage, lv.world);
      const prize = lv.boss ? `a weapon (${RARITIES[rules.bossMinRarity(lv.world)].name} or better)` : 'a chest';
      text(ctx, `Reward: ${coinsText(reward)} and ${prize}`, 80, 530, { size: 22, color: C.good, maxW: 840 });
      const heroNow = heroLevel(s, s.selectedHero);
      const rec = below ? `Recommended hero level: ${recommended}  -  yours is ${heroNow}, so train first` : `Recommended hero level: ${recommended}`;
      text(ctx, rec, 80, 562, { size: 22, color: below ? C.gold : C.dim, maxW: 840 });
      if (deaths > 0) text(ctx, `Defeated ${deaths}x here: enemies hit ${mercy}% softer`, 80, 592, { size: 20, color: C.gold });
      if (lv.boss) text(ctx, 'Tip: replay earlier levels for coins and chests, then upgrade in the hub.', 80, 624, { size: 20, color: C.good, maxW: 840 });
    };
    return { def: 'play', decor };
  }

  // ---------- Heroes ----------

  // Six cards side by side (184 wide, 8 px apart) with the upgrade button below them.
  function heroCard(app, h, x) {
    const it = button(`hero:${h.id}`, x, 170, 184, 372, h.name);
    it.draw = (ctx, item, focused) => {
      const s = app.save;
      const sel = s.selectedHero === h.id;
      const lvl = heroLevel(s, h.id);
      const cx = x + 92;
      card(ctx, item.rect, { selected: sel, hot: focused });
      ui.drawFigure(ctx, cx, 276, 1.2, h.colors);
      text(ctx, h.name, cx, 308, { size: 28, align: 'center', maxW: 166 });
      text(ctx, `${CLASS_NAMES[h.cls] || h.cls}  -  Level ${lvl}/${rules.MAX_LEVEL}`, cx, 336, { size: 15, align: 'center', color: C.dim, maxW: 166 });
      const lines = [
        `Health ${Math.round(h.hp * rules.heroLevelMult(lvl))}`,
        `Speed ${h.speed}`,
        `Armor ${Math.round(h.armor * 100)}%`,
        `Bonus: ${weaponDef(h.ownWeapon).name}`,
        `Special: ${SPECIAL_NAMES[h.special] || h.special}`,
      ];
      lines.forEach((ln, i) => text(ctx, ln, x + 14, 372 + i * 28, { size: 18, outline: false, maxW: 156 }));
      if (sel) text(ctx, 'SELECTED', cx, 516, { size: 20, align: 'center', color: C.gold });
    };
    return it;
  }

  function buildHeroes(app, items) {
    const s = app.save;
    HEROES.forEach((h, i) => items.push(heroCard(app, h, 68 + i * 192)));
    const h = heroDef(s.selectedHero) || HEROES[0];
    const lvl = heroLevel(s, h.id);
    const max = lvl >= rules.MAX_LEVEL;
    const cost = max ? 0 : rules.upgradeCost(lvl, 'hero');
    const label = max ? `${h.name} is at max level` : `Upgrade ${h.name} to level ${lvl + 1}  -  ${coinsText(cost)}`;
    items.push(button('upgradeHero', 68, 572, 560, 64, label, !max && s.coins >= cost, max ? 'Max level' : 'Not enough coins'));
    const decor = (ctx) => {
      text(ctx, `+${Math.round((ECONOMY.HERO_LEVEL_GROWTH - 1) * 100)}% health and damage per level`, 658, 604, { size: 20, color: C.dim, outline: false });
    };
    return { def: `hero:${s.selectedHero}`, decor };
  }

  // ---------- Gear (weapons, sockets, stones) ----------

  function selectedWeapon(app) {
    const s = app.save;
    const w = s.weapons.find((x) => x.uid === app.sel.weapon) || s.weapons.find((x) => x.uid === s.equippedWeapon) || s.weapons[0] || null;
    app.sel.weapon = w ? w.uid : null;
    return w;
  }

  function stoneChip(app, st, rect, id, enabled, why) {
    const it = { id, rect, label: flow.stoneName(st), enabled, why };
    it.draw = (ctx, item, focused, t) => {
      card(ctx, item.rect, { hot: focused, off: !enabled, stripe: art.rarityColor(st.rarity, t) });
      text(ctx, `${flow.rarityName(st.rarity)} ${st.stat}`, item.rect.x + 24, item.rect.y + 22, { size: 17, color: enabled ? C.text : '#8b84a0', outline: false, maxW: item.rect.w - 30 });
      text(ctx, flow.stoneBonusText(st), item.rect.x + 24, item.rect.y + 44, { size: 16, color: enabled ? C.good : '#6c8a74', outline: false, maxW: item.rect.w - 30 });
    };
    return it;
  }

  function pager(items, key, page, pages, x, y, w) {
    if (pages <= 1) return;
    items.push(button(`page:${key}:-1`, x, y, 100, 40, '< Prev', page > 0));
    items.push(button(`page:${key}:1`, x + w - 100, y, 100, 40, 'Next >', page < pages - 1));
  }

  function buildGear(app, items) {
    const s = app.save;
    const sel = selectedWeapon(app);
    const wp = ui.pageSlice(s.weapons, app.pages.weapons, WEAPON_PAGE);
    app.pages.weapons = wp.page;
    wp.items.forEach((w, i) => {
      const it = button(`weapon:${w.uid}`, 56, 208 + i * 62, 508, 56, flow.weaponName(w));
      it.draw = (ctx, item, focused, t) => {
        card(ctx, item.rect, { selected: sel && sel.uid === w.uid, hot: focused, stripe: art.rarityColor(w.rarity, t) });
        text(ctx, flow.weaponName(w), item.rect.x + 26, item.rect.y + 20, { size: 21 });
        text(ctx, `Level ${w.level}   Sockets ${w.stones.length}/${rules.socketCount(w.rarity)}`, item.rect.x + 26, item.rect.y + 42, { size: 16, color: C.dim, outline: false });
        if (s.equippedWeapon === w.uid) text(ctx, 'EQUIPPED', item.rect.x + item.rect.w - 16, item.rect.y + 28, { size: 16, align: 'right', color: C.gold });
      };
      items.push(it);
    });
    pager(items, 'weapons', wp.page, wp.pages, 56, 604, 508);

    const def = sel ? `weapon:${sel.uid}` : 'tab:gear';
    const bag = economy.inventoryStones(s);
    const sp = ui.pageSlice(bag, app.pages.stones, STONE_PAGE);
    app.pages.stones = sp.page;
    let detail = null;
    if (sel) {
      const wd = weaponDef(sel.type);
      const free = rules.socketCount(sel.rarity) - sel.stones.length;
      const socketed = sel.stones.map((uid) => s.stones.find((x) => x.uid === uid)).filter(Boolean);
      const dmg = rules.attackDamage(wd.baseDamage, sel.rarity, sel.level, rules.stoneBonus(socketed, 'damage'));
      const equipped = s.equippedWeapon === sel.uid;
      const max = sel.level >= rules.MAX_LEVEL;
      const cost = max ? 0 : rules.upgradeCost(sel.level, 'weapon');
      items.push(button('equip', 624, 248, 190, 52, equipped ? 'Equipped' : 'Equip', !equipped));
      items.push(button('upgradeWeapon', 830, 248, 390, 52, max ? 'Max level' : `Upgrade to level ${sel.level + 1}  -  ${coinsText(cost)}`, !max && s.coins >= cost, max ? 'Max level' : 'Not enough coins'));
      for (let i = 0; i < rules.socketCount(sel.rarity); i++) {
        const st = socketed[i];
        const r = { x: 624 + i * 150, y: 346, w: 140, h: 66 };
        if (st) {
          const it = stoneChip(app, st, r, `unsocket:${st.uid}`, true, null);
          it.label = `Remove ${flow.stoneName(st)}`;
          items.push(it);
        }
      }
      for (const [i, st] of sp.items.entries()) {
        const r = { x: 624 + (i % 4) * 150, y: 466 + Math.floor(i / 4) * 70, w: 142, h: 62 };
        items.push(stoneChip(app, st, r, `socket:${st.uid}`, free > 0, 'No free socket'));
      }
      pager(items, 'stones', sp.page, sp.pages, 624, 612, 590);
      detail = { sel, wd, dmg, free, socketed };
    }
    const decor = (ctx, t) => {
      panel(ctx, { x: 40, y: 148, w: 540, h: 520 });
      panel(ctx, { x: 600, y: 148, w: 640, h: 520 });
      text(ctx, 'Weapons', 56, 180, { size: 26, color: C.gold });
      if (!detail) return text(ctx, 'No weapons', 920, 400, { size: 26, align: 'center', color: C.dim });
      const { sel: w, wd, dmg, free, socketed } = detail;
      text(ctx, flow.weaponName(w), 624, 188, { size: 28, color: art.rarityColor(w.rarity, t), maxW: 380 });
      text(ctx, `Level ${w.level}/${rules.MAX_LEVEL}   Damage ${dmg.toFixed(1)}   ${wd.ranged ? 'Ranged' : 'Melee'}`, 624, 224, { size: 19, color: C.dim, outline: false });
      text(ctx, `Sockets (${socketed.length}/${rules.socketCount(w.rarity)}): click a stone to remove it`, 624, 328, { size: 19, color: C.gold });
      for (let i = socketed.length; i < rules.socketCount(w.rarity); i++) {
        const r = { x: 624 + i * 150, y: 346, w: 140, h: 66 };
        ctx.save();
        ctx.setLineDash([8, 6]);
        ctx.strokeStyle = '#6b5a3a';
        ctx.lineWidth = 2;
        ui.roundRect(ctx, r, 10);
        ctx.stroke();
        ctx.restore();
        text(ctx, 'empty', r.x + 70, r.y + 33, { size: 16, align: 'center', color: C.dim, outline: false });
      }
      text(ctx, free > 0 ? 'Stones in bag: click one to socket it' : 'Stones in bag (all sockets are full)', 624, 446, { size: 19, color: C.gold });
      if (!sp.items.length) text(ctx, 'No spare stones. Win levels or open chests to find some.', 624, 500, { size: 19, color: C.dim, outline: false });
    };
    return { def, decor };
  }

  // ---------- Skins ----------

  function buildSkins(app, items) {
    const s = app.save;
    const list = [null].concat(s.skins);
    const sp = ui.pageSlice(list, app.pages.skins, SKIN_PAGE);
    app.pages.skins = sp.page;
    sp.items.forEach((k, i) => {
      const r = { x: 72 + (i % 6) * 192, y: 196 + Math.floor(i / 6) * 118, w: 180, h: 104 };
      const it = { id: k ? `skin:${k.uid}` : 'skin:none', rect: r, label: k ? flow.skinName(k) : 'No skin', enabled: true };
      it.draw = (ctx, item, focused, t) => {
        const on = (s.equippedSkin || null) === (k ? k.uid : null);
        card(ctx, item.rect, { selected: on, hot: focused });
        const col = k ? art.rarityColor(k.rarity, t) : '#555';
        ctx.save();
        ctx.beginPath();
        ctx.arc(r.x + 44, r.y + 52, 24, 0, Math.PI * 2);
        ctx.fillStyle = k ? col : '#2a2636';
        if (k) {
          ctx.shadowColor = col;
          ctx.shadowBlur = 18;
        }
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = C.ink;
        ctx.stroke();
        ctx.restore();
        text(ctx, k ? flow.rarityName(k.rarity) : 'No skin', r.x + 80, r.y + 40, { size: 18, outline: false, maxW: 92 });
        text(ctx, k ? 'Skin' : 'Plain hero', r.x + 80, r.y + 62, { size: 15, color: C.dim, outline: false, maxW: 92 });
        if (on) text(ctx, 'EQUIPPED', r.x + 90, r.y + 88, { size: 14, align: 'center', color: C.gold });
      };
      items.push(it);
    });
    pager(items, 'skins', sp.page, sp.pages, 72, 456, 1140);
    const decor = (ctx) => {
      text(ctx, 'Skins', 72, 176, { size: 26, color: C.gold });
      text(ctx, 'A skin wraps your hero in a glowing aura in the colour of its rarity.', 72, 530, { size: 20, color: C.dim, outline: false });
      if (!s.skins.length) text(ctx, 'You have no skins yet. Chests can contain them.', 72, 566, { size: 20, color: C.dim, outline: false });
    };
    return { def: `skin:${s.equippedSkin || 'none'}`, decor };
  }

  // ---------- Shop ----------

  function buildShop(app, items) {
    const s = app.save;
    const price = economy.chestPrice(s);
    items.push(button('buyChest', 640, 574, 400, 64, `Buy a chest  -  ${coinsText(price)}`, s.coins >= price, 'Not enough coins'));
    const left = Math.max(0, ECONOMY.PITY_THRESHOLD - (Number.isFinite(s.pity) ? s.pity : 0)) + 1;
    const decor = (ctx, t) => {
      ui.drawChest(ctx, 290, 400, 2.2, 0, Math.sin(t * 2) * 0.03);
      text(ctx, 'Treasure Chest', 640, 190, { size: 36, color: C.gold });
      text(ctx, 'Holds a weapon (40%), a stone (45%) or a skin (15%).', 640, 232, { size: 20, color: C.dim, outline: false });
      RARITIES.forEach((r, i) => {
        const y = 276 + i * 31;
        ctx.fillStyle = art.rarityColor(i, t);
        ctx.fillRect(640, y - 9, 18, 18);
        text(ctx, r.name, 672, y, { size: 19, outline: false });
        text(ctx, `${r.weight}%`, 900, y, { size: 19, align: 'right', color: C.dim, outline: false });
      });
      const pityText =
        s.pity >= ECONOMY.PITY_THRESHOLD ? 'Your next chest is Epic or better!' : `An Epic or better chest is guaranteed within ${left} chest${left === 1 ? '' : 's'}.`;
      text(ctx, pityText, 640, 540, { size: 19, color: C.good, outline: false });
    };
    return { def: 'buyChest', decor };
  }

  const BUILDERS = { map: buildMap, heroes: buildHeroes, gear: buildGear, skins: buildSkins, shop: buildShop };

  function build(app) {
    const items = TABS.map(([id, label], i) => tabItem(app, id, label, i));
    items.push(button('title', 1060, 84, 180, 46, 'Change hero'));
    const body = (BUILDERS[app.hubTab] || buildMap)(app, items);
    const decor = (ctx, t) => {
      const s = app.save;
      text(ctx, `Coins: ${s.coins}`, 40, 40, { size: 32, color: C.gold });
      const h = heroDef(s.selectedHero) || HEROES[0];
      text(ctx, `${h.name}  Level ${heroLevel(s, h.id)}`, 640, 40, { size: 28, align: 'center' });
      text(ctx, `Sound: ${app.muted ? 'off' : 'on'} (M)`, 1240, 40, { size: 20, align: 'right', color: C.dim });
      if (app.hubTab !== 'gear') panel(ctx, BODY);
      body.decor(ctx, t);
    };
    return { items, def: body.def, decor };
  }

  SH.hub = { build, TABS, drawItem };
  if (typeof module !== 'undefined') module.exports = SH.hub;
})(typeof globalThis !== 'undefined' ? globalThis : this);
