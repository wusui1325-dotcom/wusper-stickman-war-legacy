import {
  ArmoryUpgrades,
  Difficulty,
  GlobalSaveData,
  OrderUnitType,
  SkinId,
  SpellId,
  StatueModelId,
  StatueTextureId,
} from '../types/game';
import { ORDER_UNIT_LIST, UNIT_STATS } from '../data/units';
import { SKIN_LIST, SKINS, STATUE_MODELS, STATUE_TEXTURES } from '../data/skins';
import { SPELL_LIST, SPELLS } from '../data/spells';
import { ACHIEVEMENTS, DAILY_REWARDS, WEEKLY_MISSIONS } from '../data/missions';
import { getContestantById, TOURNAMENT_MATCH_TYPES } from '../data/tournament';
import { t, UI_TEXT } from '../data/i18n';
import { ASSETS, getPortraitUrl } from '../assets/AssetLoader';
import { saveManager } from '../state/SaveManager';

interface ArmoryTrack {
  key: keyof ArmoryUpgrades;
  label: { 'zh-TW': string; en: string };
  desc: { 'zh-TW': string; en: string };
}

const ARMORY_GROUPS: Array<{
  unit: OrderUnitType | 'statue';
  title: { 'zh-TW': string; en: string };
  tracks: ArmoryTrack[];
}> = [
  {
    unit: 'miner',
    title: { 'zh-TW': '礦工', en: 'Miner' },
    tracks: [
      { key: 'minerPickaxe', label: { 'zh-TW': '十字鎬 (採礦速度)', en: 'Pickaxe (Mining Speed)' }, desc: { 'zh-TW': '每級提升 +30% 採礦速度', en: '+30% mining speed per level' } },
      { key: 'minerBag', label: { 'zh-TW': '金礦袋 (負重容量)', en: 'Miner Bag (Capacity)' }, desc: { 'zh-TW': '40 → 55 → 75 → 100 黃金', en: '40 → 55 → 75 → 100 Gold' } },
    ],
  },
  {
    unit: 'swordwrath',
    title: { 'zh-TW': '劍士', en: 'Swordwrath' },
    tracks: [
      { key: 'swordwrathSword', label: { 'zh-TW': '利劍 (攻擊傷害)', en: 'Sword (Damage)' }, desc: { 'zh-TW': '12 → 14.4 → 16.8 → 19.2', en: '12 → 14.4 → 16.8 → 19.2' } },
      { key: 'swordwrathHelmet', label: { 'zh-TW': '頭盔 (生命 & 移速)', en: 'Helmet (HP & Speed)' }, desc: { 'zh-TW': '80 → 96 → 112 → 128 HP + 移速', en: '80 → 96 → 112 → 128 HP + Speed' } },
    ],
  },
  {
    unit: 'archidon',
    title: { 'zh-TW': '弓箭手', en: 'Archidon' },
    tracks: [
      { key: 'archidonBow', label: { 'zh-TW': '長弓 (傷害 & 火焰箭)', en: 'Bow (Damage & Fire Arrows)' }, desc: { 'zh-TW': '10 → 12.5 → 15 → 18 (3級火焰箭!)', en: '10 → 12.5 → 15 → 18 (Fire Arrows Lv3!)' } },
      { key: 'archidonHelmet', label: { 'zh-TW': '箭袋與頭盔 (生命 & 射速)', en: 'Helm & Quiver (HP & Rate)' }, desc: { 'zh-TW': '提升生命與拉弓射速', en: 'Increases HP & fire rate' } },
    ],
  },
  {
    unit: 'spearton',
    title: { 'zh-TW': '矛士', en: 'Spearton' },
    tracks: [
      { key: 'speartonSpear', label: { 'zh-TW': '長矛 (傷害)', en: 'Spear (Damage)' }, desc: { 'zh-TW': '15 → 18.75 → 22.5 → 26.25', en: '15 → 18.75 → 22.5 → 26.25' } },
      { key: 'speartonShield', label: { 'zh-TW': '圓盾 (格擋率 & 生命)', en: 'Shield (Block & HP)' }, desc: { 'zh-TW': '提升被動格擋率與 +10% HP', en: 'Passive block chance & +10% HP' } },
      { key: 'speartonHelmet', label: { 'zh-TW': '斯巴達頭盔 (生命)', en: 'Helmet (HP)' }, desc: { 'zh-TW': '每級大幅提升 +20% 生命值', en: '+20% HP per level' } },
    ],
  },
  {
    unit: 'magikill',
    title: { 'zh-TW': '巫師', en: 'Magikill' },
    tracks: [
      { key: 'magikillStaff', label: { 'zh-TW': '法杖 (爆裂傷害 & 移速)', en: 'Staff (Blast Damage & Speed)' }, desc: { 'zh-TW': '50 → 57.5 → 65 → 72.5 AoE', en: '50 → 57.5 → 65 → 72.5 AoE' } },
      { key: 'magikillMinions', label: { 'zh-TW': '僕從上限 (2→5名)', en: 'Minions (2 → 5 Max)' }, desc: { 'zh-TW': '每名巫師可召喚更多更強的僕從', en: 'More & tougher summoned Minions' } },
    ],
  },
  {
    unit: 'giant',
    title: { 'zh-TW': '巨人', en: 'Giant' },
    tracks: [
      { key: 'giantClub', label: { 'zh-TW': '巨棒 (範圍重擊)', en: 'Club (AoE Smash)' }, desc: { 'zh-TW': '25 → 31 → 38 → 46 範圍傷害', en: '25 → 31 → 38 → 46 AoE' } },
      { key: 'giantGrowth', label: { 'zh-TW': '巨人成長 (生命 & 體型)', en: 'Giant Growth (HP & Size)' }, desc: { 'zh-TW': '1000 → 1300 → 1600 → 1900 HP', en: '1000 → 1300 → 1600 → 1900 HP' } },
    ],
  },
  {
    unit: 'statue',
    title: { 'zh-TW': '秩序雕像 & 城堡', en: 'Statue & Castle' },
    tracks: [
      { key: 'statueHealth', label: { 'zh-TW': '雕像生命與體積', en: 'Statue Health / Size' }, desc: { 'zh-TW': '大幅提升雕像耐久度', en: 'Massively boosts Statue HP' } },
      { key: 'statueCrown', label: { 'zh-TW': '雕像皇冠 (被動黃金)', en: 'Statue Crown (Passive Gold)' }, desc: { 'zh-TW': '自動穩定產出黃金', en: 'Boosts automatic Gold income' } },
      { key: 'castleArchidon', label: { 'zh-TW': '城堡弓箭手', en: 'Castle Archidons' }, desc: { 'zh-TW': '增加城牆守軍與傷害 (3級火箭!)', en: 'More castle archers (Fire Arrows Lv3!)' } },
    ],
  },
];

// 1:1 OFFICIAL ARMORY HALL (with Armory Preview stone hall backdrop!)
export function renderArmoryHTML(
  save: GlobalSaveData,
  target: 'campaign' | 'endless' | 'tournament'
): string {
  const lang = save.language;
  const holder =
    target === 'campaign'
      ? saveManager.activeSlot
      : target === 'endless'
      ? save.endlessSave
      : save.tournamentState;
  const unlocked =
    target === 'campaign' ? saveManager.activeSlot.unlockedUnits : ORDER_UNIT_LIST;

  const cards = ARMORY_GROUPS.map((grp) => {
    const isLocked = grp.unit !== 'statue' && !unlocked.includes(grp.unit);
    const tracksHtml = grp.tracks
      .map((tr) => {
        const lv = holder.upgrades[tr.key];
        const pips = [0, 1, 2]
          .map((i) => `<span class="pip ${i < lv ? 'filled' : ''}"></span>`)
          .join('');
        const canBuy = !isLocked && lv < 3 && holder.upgradePoints > 0;
        return `
          <div style="border-top:1px solid rgba(240,196,98,0.28); padding-top:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <strong style="font-size:15px; color:#fff2cc;">${t(tr.label, lang)}</strong>
              <button class="swl-btn-sm ${lv >= 3 ? 'swl-btn-wood' : 'swl-btn-gold'}"
                      data-upgrade-key="${tr.key}" data-upgrade-target="${target}"
                      ${canBuy ? '' : 'disabled'}>
                ${lv >= 3 ? t(UI_TEXT.maxed, lang) : '+1'}
              </button>
            </div>
            <div style="font-size:12px; color:#e5cfa0; margin:2px 0 6px;">${t(tr.desc, lang)}</div>
            <div class="upgrade-pips">${pips}</div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="swl-wood-card" style="${isLocked ? 'opacity:0.74;' : ''}">
        <div style="display:flex; align-items:center; gap:10px;">
          ${
            grp.unit !== 'statue'
              ? `<canvas class="skin-preview-canvas" data-unit="${grp.unit}" data-skin="${save.equippedSkins[grp.unit]}" data-tier="${Math.max(1, holder.upgrades[grp.tracks[0].key])}" width="66" height="72" style="background:radial-gradient(circle, rgba(255,220,120,0.25), rgba(20,12,4,0.45)); border:2px solid #c48832; border-radius:8px;"></canvas>`
              : `<canvas class="statue-preview-canvas" data-model="${save.equippedStatueModel}" data-tex="${save.equippedStatueTexture}" width="66" height="72" style="background:radial-gradient(circle, rgba(255,220,120,0.25), rgba(20,12,4,0.45)); border:2px solid #c48832; border-radius:8px;"></canvas>`
          }
          <div>
            <h3 style="font-family:var(--font-display); color:#ffe552; font-size:19px; text-shadow:0 2px 3px #000;">${t(grp.title, lang)}</h3>
            ${isLocked ? `<span style="font-size:12px; color:#ff948a; font-weight:800;">🔒 ${t(UI_TEXT.locked, lang)}</span>` : ''}
          </div>
        </div>
        ${tracksHtml}
      </div>
    `;
  }).join('');

  return `
    <div class="meta-wrap">
      <div class="swl-wood-bar-strip">
        <div class="swl-pill-gold">
          ⭐ ${t(UI_TEXT.upgradePoints, lang)}: <strong>${holder.upgradePoints}</strong>
        </div>
        <button class="swl-btn-sm swl-btn-wood" id="btn-refund-upgrades" data-upgrade-target="${target}">
          ↺ ${t(UI_TEXT.resetPoints, lang)}
        </button>
      </div>
      <div class="card-grid">${cards}</div>
    </div>
  `;
}

// 1:1 OFFICIAL SKINS MENU (exact match to skin_menu.png! Live Army Parade on the Green Hill + Wooden Skin Selector!)
export function renderSkinsHTML(
  save: GlobalSaveData,
  activeTab: 'units' | 'statues',
  selectedUnit: OrderUnitType
): string {
  const lang = save.language;
  const fullSet = saveManager.getMatchingFullSetSkin();

  // Live Interactive Army Parade on Green Hill (Statue + 6 Order Units side by side!)
  const paradeHTML = `
    <div class="swl-parade-stage">
      <button class="swl-parade-slot ${activeTab === 'statues' ? 'selected' : ''}" data-skins-tab="statues" type="button">
        <canvas class="statue-preview-canvas" data-model="${save.equippedStatueModel}" data-tex="${save.equippedStatueTexture}" width="110" height="128"></canvas>
        <span class="swl-parade-lbl">${lang === 'zh-TW' ? '雕像' : 'STATUE'}</span>
      </button>
      ${ORDER_UNIT_LIST.map((u) => {
        const isSel = activeTab === 'units' && u === selectedUnit;
        const cw = u === 'giant' ? 116 : u === 'miner' ? 92 : 84;
        const ch = u === 'giant' ? 128 : 112;
        return `
          <button class="swl-parade-slot ${isSel ? 'selected' : ''}" data-skin-unit="${u}" type="button">
            <canvas class="skin-preview-canvas" data-unit="${u}" data-skin="${save.equippedSkins[u]}" data-tier="3" data-selected="${isSel ? '1' : '0'}" width="${cw}" height="${ch}"></canvas>
            <span class="swl-parade-lbl">${t(UNIT_STATS[u].name, lang)}</span>
          </button>
        `;
      }).join('')}
    </div>
  `;

  if (activeTab === 'units') {
    const cards = SKIN_LIST.map((sid) => {
      const cfg = SKINS[sid];
      const owned = save.ownedSkins[selectedUnit].includes(sid);
      const eq = save.equippedSkins[selectedUnit] === sid;
      const canBuy = save.gems >= cfg.cost;
      const descText =
        sid === 'classic' && selectedUnit !== 'swordwrath'
          ? lang === 'zh-TW'
            ? '秩序帝國經典制式外觀，攻防均衡。'
            : 'The classic Order unit look.'
          : t(cfg.description, lang);

      return `
        <div class="swl-skin-item-card ${eq ? 'equipped' : ''}">
          <div class="swl-skin-art-col">
            <img src="${ASSETS.skins[sid]}" alt="${t(cfg.name, lang)}" class="swl-official-skin-img" loading="lazy" />
          </div>
          <div style="flex:1; display:flex; flex-direction:column; gap:5px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
              <h3 style="font-family:var(--font-display); font-size:19px; color:${cfg.accentColor}; text-shadow:0 2px 2px #000;">${t(cfg.name, lang)}</h3>
              ${eq ? `<span style="color:#69f062; font-weight:900; font-size:12px;">✓ ${t(UI_TEXT.equipped, lang)}</span>` : ''}
            </div>
            <div style="font-size:13px; color:#f2e2be; line-height:1.35; flex:1;">${descText}</div>
            <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:4px;">
              ${
                owned
                  ? `<button class="swl-btn-sm ${eq ? 'swl-btn-green' : 'swl-btn-gold'}" data-buy-skin="${sid}" data-for-unit="${selectedUnit}">
                       ${eq ? `✓ ${t(UI_TEXT.equipped, lang)}` : t(UI_TEXT.equip, lang)}
                     </button>
                     <button class="swl-btn-sm swl-btn-blue" data-equip-all-skin="${sid}">${t(UI_TEXT.equipAll, lang)}</button>`
                  : `<button class="swl-btn-sm swl-btn-purple" data-buy-skin="${sid}" data-for-unit="${selectedUnit}" ${canBuy ? '' : 'disabled'}>
                       <img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" /> ${cfg.cost} · ${t(UI_TEXT.buy, lang)}
                     </button>`
              }
            </div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="meta-wrap">
        ${paradeHTML}
        <div class="swl-wood-plank-panel">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
            <div style="display:flex; align-items:center; gap:10px;">
              <h2 style="font-family:var(--font-display); color:#ffe552; font-size:24px; text-shadow:0 2px 3px #000;">
                ${t(UNIT_STATS[selectedUnit].name, lang)} · ${t(UI_TEXT.unitSkinsTab, lang)}
              </h2>
              ${fullSet ? `<span class="swl-pill-gold" style="font-size:12px;">✨ ${t(UI_TEXT.fullSetActive, lang)} (${t(SKINS[fullSet].name, lang)})</span>` : ''}
            </div>
            <button class="swl-btn-sm swl-btn-gold" data-skins-tab="statues">🗿 ${t(UI_TEXT.statueSkinsTab, lang)}</button>
          </div>
          <div class="skin-cards-grid">${cards}</div>
        </div>
      </div>
    `;
  }

  // STATUE SKINS VIEW (inside the same Wooden Plank Panel below the live Army Parade!)
  const texCards = (Object.keys(STATUE_TEXTURES) as StatueTextureId[])
    .map((tid) => {
      const cfg = STATUE_TEXTURES[tid];
      const owned = save.ownedStatueTextures.includes(tid);
      const eq = save.equippedStatueTexture === tid;
      return `
        <div class="swl-skin-item-card ${eq ? 'equipped' : ''}">
          <canvas class="statue-preview-canvas" data-model="${save.equippedStatueModel}" data-tex="${tid}" width="64" height="82"
                  style="background:radial-gradient(circle, ${cfg.glowColor}, rgba(0,0,0,0.4)); border:2px solid ${cfg.highlightColor}; border-radius:8px; flex-shrink:0;"></canvas>
          <div style="flex:1; display:flex; flex-direction:column; gap:5px;">
            <h3 style="font-family:var(--font-display); color:${cfg.highlightColor}; font-size:18px; text-shadow:0 2px 2px #000;">${t(cfg.name, lang)}</h3>
            <div style="font-size:12px; color:#f2e2be; flex:1;">${t(cfg.description, lang)}</div>
            <button class="swl-btn-sm ${eq ? 'swl-btn-green' : owned ? 'swl-btn-gold' : 'swl-btn-purple'}"
                    data-buy-statue-tex="${tid}" ${!owned && save.gems < cfg.cost ? 'disabled' : ''}>
              ${eq ? `✓ ${t(UI_TEXT.equipped, lang)}` : owned ? t(UI_TEXT.equip, lang) : `<img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" /> ${cfg.cost}`}
            </button>
          </div>
        </div>
      `;
    })
    .join('');

  const modelCards = (Object.keys(STATUE_MODELS) as StatueModelId[])
    .map((mid) => {
      const cfg = STATUE_MODELS[mid];
      const owned = save.ownedStatueModels.includes(mid);
      const eq = save.equippedStatueModel === mid;
      return `
        <div class="swl-skin-item-card ${eq ? 'equipped' : ''}">
          <canvas class="statue-preview-canvas" data-model="${mid}" data-tex="${save.equippedStatueTexture}" width="64" height="82"
                  style="background:rgba(0,0,0,0.34); border:2px solid #c48832; border-radius:8px; flex-shrink:0;"></canvas>
          <div style="flex:1; display:flex; flex-direction:column; gap:5px;">
            <h3 style="font-family:var(--font-display); color:#ffe552; font-size:17px; text-shadow:0 2px 2px #000;">${t(cfg.name, lang)}</h3>
            <div style="font-size:12px; color:#f2e2be; flex:1;">${t(cfg.description, lang)}</div>
            <button class="swl-btn-sm ${eq ? 'swl-btn-green' : owned ? 'swl-btn-gold' : 'swl-btn-purple'}"
                    data-buy-statue-model="${mid}" ${!owned && save.gems < cfg.cost ? 'disabled' : ''}>
              ${eq ? `✓ ${t(UI_TEXT.equipped, lang)}` : owned ? t(UI_TEXT.equip, lang) : `<img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" /> ${cfg.cost}`}
            </button>
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <div class="meta-wrap">
      ${paradeHTML}
      <div class="swl-wood-plank-panel">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:10px;">
          <h2 style="font-family:var(--font-display); color:#ffe552; font-size:22px; text-shadow:0 2px 3px #000;">
            🗿 ${t(UI_TEXT.statueSkinsTab, lang)}
          </h2>
          <button class="swl-btn-sm swl-btn-gold" data-skins-tab="units">⚔️ ${t(UI_TEXT.unitSkinsTab, lang)}</button>
        </div>
        <h3 style="color:#ffd866; font-size:15px; margin:6px 0 8px;">${lang === 'zh-TW' ? '雕像材質 (Textures)' : 'Statue Textures'}</h3>
        <div class="skin-cards-grid" style="margin-bottom:16px;">${texCards}</div>
        <h3 style="color:#ffd866; font-size:15px; margin:6px 0 8px;">${lang === 'zh-TW' ? '雕像造型 (Models)' : 'Statue Models'}</h3>
        <div class="skin-cards-grid">${modelCards}</div>
      </div>
    </div>
  `;
}

// 1:1 OFFICIAL SPELLS SHOP & MERCHANT CHEST TENT (exact match to order_spells.jpg, chaos_spells.jpg & shop_swl.jpg!)
export function renderShopHTML(save: GlobalSaveData, shopTab: 'spells' | 'chests' = 'spells'): string {
  const lang = save.language;

  if (shopTab === 'chests') {
    const pct = Math.min(100, (save.stars / 5) * 100);
    return `
      <div class="meta-wrap" style="max-width:920px;">
        <div class="swl-chest-tent-stage">
          <img src="${ASSETS.ui.chestTent}" alt="Merchant Chest Tent" class="swl-chest-tent-img" />
          <div class="swl-chest-tent-footer">
            <div class="swl-star-meter-box">
              <div style="display:flex; justify-content:space-between; font-size:12px; font-weight:900; color:#2b1804; margin-bottom:4px;">
                <span>${lang === 'zh-TW' ? '獲勝累積星星開啟免費寶箱' : 'WIN GAMES TO EARN STARS'}</span>
                <span>${save.stars} / 5 ⭐</span>
              </div>
              <div class="swl-star-bar-track">
                <div class="swl-star-bar-fill" style="width:${pct}%;"></div>
              </div>
            </div>
            <button class="swl-btn-green swl-open-chest-btn" id="btn-open-chest" ${save.chestsAvailable > 0 ? '' : 'disabled'}>
              <img src="${ASSETS.ui.chestIcon}" style="width:28px; height:28px;" />
              <span>${t(UI_TEXT.openChest, lang)} (${save.chestsAvailable})</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  const renderSection = (cat: 'order' | 'chaos') =>
    SPELL_LIST.filter((id) => SPELLS[id].category === cat)
      .map((id) => {
        const sp = SPELLS[id];
        const count = save.spellInventory[id] || 0;
        const canBuy = save.gems >= sp.cost;
        return `
          <div class="swl-shop-orb-card ${cat}">
            <div class="swl-orb-pedestal">
              <span class="swl-orb-inv-tag">${count}</span>
              <img src="${ASSETS.spells[id]}" alt="${t(sp.name, lang)}" class="swl-shop-orb-img" loading="lazy" />
            </div>
            <h3 style="font-family:var(--font-display); font-size:16px; color:#fff5d6; text-shadow:0 2px 2px #000; text-align:center;">
              ${t(sp.name, lang)}
            </h3>
            <div style="font-size:12px; color:#e6d5b2; text-align:center; line-height:1.3; flex:1;">${t(sp.description, lang)}</div>
            <div style="display:flex; gap:6px; justify-content:center; width:100%;">
              <button class="swl-btn-sm swl-btn-purple" data-buy-spell="${id}" data-qty="1" ${canBuy ? '' : 'disabled'} style="flex:1;">
                <img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" /> ${sp.cost}
              </button>
              <button class="swl-btn-sm swl-btn-wood" data-buy-spell="${id}" data-qty="3" ${save.gems >= sp.cost * 3 ? '' : 'disabled'}>
                ×3
              </button>
            </div>
          </div>
        `;
      })
      .join('');

  return `
    <div class="meta-wrap">
      <div class="swl-shop-hero-banner">
        <div class="swl-shop-table-col order-cloth">
          <h3 style="font-family:var(--font-display); color:#fff4c2; font-size:21px; text-shadow:0 2px 3px #000; margin-bottom:10px;">
            👑 ${t(UI_TEXT.orderSpells, lang)}
          </h3>
          <div class="swl-orb-grid">${renderSection('order')}</div>
        </div>
        <div class="swl-shop-table-col chaos-cloth">
          <h3 style="font-family:var(--font-display); color:#b9ff99; font-size:21px; text-shadow:0 2px 3px #000; margin-bottom:10px;">
            💀 ${t(UI_TEXT.chaosSpells, lang)}
          </h3>
          <div class="swl-orb-grid">${renderSection('chaos')}</div>
        </div>
      </div>
    </div>
  `;
}

export function renderEndlessHubHTML(save: GlobalSaveData): string {
  const lang = save.language;
  const es = save.endlessSave;
  const best = save.endlessBestNight;

  if (!es.active) {
    return `
      <div class="meta-wrap" style="max-width:780px;">
        <div class="swl-wood-plank-panel" style="text-align:center;">
          <img src="${ASSETS.modes.endless}" alt="Endless Deads" style="height:140px; border-radius:10px; border:3px solid #1a1208; margin-bottom:10px;" />
          <h2 style="font-family:var(--font-display); font-size:30px; color:#8ef567; text-shadow:0 2px 4px #000; margin-bottom:8px;">${t(UI_TEXT.endlessDeads, lang)}</h2>
          <p style="font-size:15px; color:#f2e2be; line-height:1.55; margin-bottom:16px;">
            ${t(UI_TEXT.endlessDesc, lang)}
          </p>
          <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap; margin-bottom:18px;">
            <span class="swl-pill-gold">Normal: Night ${best.normal}</span>
            <span class="swl-pill-gold">Hard: Night ${best.hard}</span>
            <span class="swl-pill-gold">Insane: Night ${best.insane}</span>
          </div>
          <div class="swl-diff-row">
            <button class="swl-diff-card" data-start-endless="normal">
              <img src="${ASSETS.ui.diffNormal}" alt="Normal" />
              <span>${t(UI_TEXT.normal, lang)}</span>
            </button>
            <button class="swl-diff-card" data-start-endless="hard">
              <img src="${ASSETS.ui.diffHard}" alt="Hard" />
              <span>${t(UI_TEXT.hard, lang)}</span>
            </button>
            <button class="swl-diff-card" data-start-endless="insane">
              <img src="${ASSETS.ui.diffInsane}" alt="Insane" />
              <span>${t(UI_TEXT.insane, lang)}</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  const maxBar = [0, 700, 1400, 2400][es.barricadeLevel] || 700;
  return `
    <div class="meta-wrap">
      <div class="swl-wood-plank-panel" style="margin-bottom:16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:14px;">
        <div>
          <h2 style="font-family:var(--font-display); color:#96f772; font-size:26px; text-shadow:0 2px 3px #000;">
            🌙 ${t(UI_TEXT.nightLabel, lang).replace('{n}', String(es.night))} (${es.difficulty.toUpperCase()})
          </h2>
          <div style="display:flex; gap:14px; margin-top:6px; flex-wrap:wrap; font-size:14px; color:#f5e4bc; font-weight:700;">
            <span>🪙 ${t(UI_TEXT.gold, lang)}: ${es.gold}</span>
            <span>🗿 HP: ${es.statueHp}</span>
            <span>🪵 ${t(UI_TEXT.barricade, lang)} Lv.${es.barricadeLevel}: ${es.barricadeHp}/${maxBar}</span>
            <span>👥 ${es.survivingArmy.length} ${lang === 'zh-TW' ? '名存活部隊' : 'survivors'}</span>
          </div>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button class="swl-btn-gold" id="btn-upgrade-barricade" ${es.upgradePoints > 0 ? '' : 'disabled'}>
            🪵 ${t(UI_TEXT.repairBarricade, lang)} (-1 ⭐)
          </button>
          <button class="swl-btn-red" id="btn-play-endless-night">
            ⚔️ ${t(UI_TEXT.nextNight, lang)}
          </button>
        </div>
      </div>
      ${renderArmoryHTML(save, 'endless')}
    </div>
  `;
}

// 1:1 OFFICIAL CROWN OF INAMORTA TOURNAMENT BRACKET (exact match to ss_1.png! Wooden frame, slate-blue board, Golden Shield Medallions with official contestant portraits & blue oval nameplates!)
export function renderTournamentHTML(save: GlobalSaveData): string {
  const lang = save.language;
  const ts = save.tournamentState;

  if (!ts.active) {
    return `
      <div class="meta-wrap" style="max-width:780px;">
        <div class="swl-wood-plank-panel" style="text-align:center;">
          <img src="${ASSETS.ui.coiBanner}" alt="Crown of Inamorta" style="max-width:320px; width:82%; margin-bottom:10px;" />
          <p style="font-size:15px; color:#f2e2be; line-height:1.55; margin-bottom:14px;">
            ${t(UI_TEXT.tournamentDesc, lang)}
          </p>
          <div style="display:flex; justify-content:center; gap:14px; flex-wrap:wrap; margin-bottom:18px;">
            <span class="swl-pill-gold"><img src="${ASSETS.ui.crownNormal}" style="width:20px; height:20px;" /> ${save.crownsWon.normal}</span>
            <span class="swl-pill-gold"><img src="${ASSETS.ui.crownHard}" style="width:20px; height:20px;" /> ${save.crownsWon.hard}</span>
            <span class="swl-pill-gold"><img src="${ASSETS.ui.crownInsane}" style="width:20px; height:20px;" /> ${save.crownsWon.insane}</span>
          </div>
          <div class="swl-diff-row">
            <button class="swl-diff-card" data-start-tournament="normal">
              <img src="${ASSETS.ui.diffNormal}" alt="Normal" />
              <span>${t(UI_TEXT.normal, lang)}</span>
            </button>
            <button class="swl-diff-card" data-start-tournament="hard">
              <img src="${ASSETS.ui.diffHard}" alt="Hard" />
              <span>${t(UI_TEXT.hard, lang)}</span>
            </button>
            <button class="swl-diff-card" data-start-tournament="insane">
              <img src="${ASSETS.ui.diffInsane}" alt="Insane" />
              <span>${t(UI_TEXT.insane, lang)} (Hacker.exe!)</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  const oppId = saveManager.getCurrentTournamentOpponent();
  const opp = oppId ? getContestantById(oppId) : null;
  const oppPortrait = opp ? getPortraitUrl(opp.id) || getPortraitUrl(opp.name) : null;
  const matchType = ts.matchTypes[ts.round] || 'classic';
  const mtInfo = TOURNAMENT_MATCH_TYPES[matchType];
  const roundNames =
    lang === 'zh-TW'
      ? ['16 強初賽', '8 強複賽', '4 強準決賽', '總決賽']
      : ['Round of 16', 'Quarter-Finals', 'Semi-Finals', 'Grand Finals'];

  const renderShield = (pid: string | null, isWinner: boolean, isFinal = false) => {
    if (!pid) {
      return `
        <div class="coi-slot">
          <div class="coi-shield empty ${isFinal ? 'final-shield' : ''}"></div>
          <div class="coi-nameplate">TBD</div>
        </div>
      `;
    }
    const isPlayer = pid === 'player';
    const c = isPlayer ? null : getContestantById(pid);
    const name = isPlayer ? '★ You ★' : c!.name;
    const pUrl = isPlayer ? ASSETS.ui.controlIcon : getPortraitUrl(c!.id) || getPortraitUrl(c!.name);
    return `
      <div class="coi-slot ${isWinner ? 'winner' : ''} ${isPlayer ? 'is-player' : ''}">
        <div class="coi-shield ${isFinal ? 'final-shield' : ''}">
          ${pUrl ? `<img src="${pUrl}" alt="${name}" class="coi-portrait-img" />` : `<span style="font-size:20px;">⚔️</span>`}
        </div>
        <div class="coi-nameplate">${name}</div>
      </div>
    `;
  };

  const expectedSlots = [8, 4, 2, 1];
  const colsHtml = [0, 1, 2, 3]
    .map((rIdx) => {
      const matches = ts.rounds[rIdx] || [];
      const slotCount = expectedSlots[rIdx];
      const cards = Array.from({ length: slotCount }, (_, mIdx) => {
        const m = matches[mIdx];
        if (!m) {
          return `
            <div class="coi-match-pair">
              ${renderShield(null, false, rIdx === 3)}
              ${renderShield(null, false, rIdx === 3)}
            </div>
          `;
        }
        const isPl = m.p1 === 'player' || m.p2 === 'player';
        return `
          <div class="coi-match-pair ${isPl ? 'player-match' : ''}">
            ${renderShield(m.p1, m.winner === m.p1, rIdx === 3)}
            ${renderShield(m.p2, m.winner === m.p2, rIdx === 3)}
          </div>
        `;
      }).join('');

      return `
        <div class="bracket-col">
          <div class="bracket-col-head">
            ${rIdx === 3 ? `<img src="${ASSETS.ui.crownHard}" style="width:20px; height:20px; vertical-align:middle; margin-right:4px;" />` : ''}${roundNames[rIdx]}
          </div>
          <div class="bracket-col-matches">${cards}</div>
        </div>
      `;
    })
    .join('');

  return `
    <div class="meta-wrap">
      ${
        opp
          ? `<div class="swl-wood-plank-panel" style="margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:14px;">
              <div style="display:flex; align-items:center; gap:14px;">
                <div class="coi-shield" style="width:62px; height:68px; flex-shrink:0;">
                  ${oppPortrait ? `<img src="${oppPortrait}" alt="${opp.name}" class="coi-portrait-img" />` : '⚔️'}
                </div>
                <div>
                  <div style="font-size:13px; color:#ffe552; font-weight:800;">${roundNames[ts.round]} · ${t(mtInfo.name, lang)}</div>
                  <h2 style="font-family:var(--font-display); font-size:24px; color:#fff; text-shadow:0 2px 3px #000;">VS ${opp.name} (${t(opp.title, lang)})</h2>
                  <div style="font-size:13px; color:#f0deb8;">"${opp.quotes.intro}" — ${t(mtInfo.desc, lang)}</div>
                </div>
              </div>
              <div style="display:flex; gap:10px; flex-wrap:wrap;">
                <button class="swl-btn-blue" id="btn-play-tournament-match">⚔️ ${lang === 'zh-TW' ? '開始下一輪' : 'PLAY NEXT ROUND'}</button>
                <button class="swl-btn-sm swl-btn-wood" id="btn-forfeit-tournament">${t(UI_TEXT.surrender, lang)}</button>
              </div>
            </div>`
          : ''
      }
      <div class="coi-slate-board">
        <div class="bracket-grid">${colsHtml}</div>
      </div>
      <div style="margin-top:16px;">${renderArmoryHTML(save, 'tournament')}</div>
    </div>
  `;
}

export function renderWeeklyMissionsHTML(save: GlobalSaveData): string {
  const lang = save.language;
  const cards = WEEKLY_MISSIONS.map((m) => {
    const done = save.completedWeeklyMissions.includes(m.id);
    return `
      <div class="swl-wood-card ${done ? 'equipped' : ''}">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span style="font-size:13px; font-weight:900; color:#ffe552;">MISSION #${m.number}</span>
          ${done ? `<span style="color:#6ef068; font-weight:900;">✓ ${t(UI_TEXT.completed, lang)}</span>` : ''}
        </div>
        <h3 style="font-family:var(--font-display); font-size:20px; color:#fff5d6; text-shadow:0 2px 2px #000;">${t(m.name, lang)}</h3>
        <p style="font-size:14px; color:#eddab4; flex:1; line-height:1.45;">${t(m.description, lang)}</p>
        <div style="font-size:13px; color:#ffa6f5; font-weight:800; display:flex; align-items:center; gap:8px;">
          <span><img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" /> +${m.rewardGems}</span>
          <span style="color:#ffe552;">⭐ +${m.rewardStars}</span>
        </div>
        <button class="swl-btn-red swl-btn-sm" data-play-weekly="${m.id}">⚔️ ${t(UI_TEXT.attackBtn, lang)}</button>
      </div>
    `;
  }).join('');

  return `<div class="meta-wrap"><div class="card-grid">${cards}</div></div>`;
}

export function renderAchievementsHTML(save: GlobalSaveData): string {
  const lang = save.language;
  const canDaily = saveManager.canClaimDailyReward();
  const dayIdx = save.dailyRewardStreak % DAILY_REWARDS.length;
  const nextDaily = DAILY_REWARDS[dayIdx];

  const achCards = ACHIEVEMENTS.map((a) => {
    const done = save.unlockedAchievements.includes(a.id);
    return `
      <div class="swl-wood-card ${done ? 'equipped' : ''}" style="${done ? '' : 'opacity:0.82;'}">
        <div style="display:flex; gap:10px; align-items:center;">
          <span style="font-size:28px;">${a.icon}</span>
          <div>
            <h3 style="font-family:var(--font-display); font-size:17px; color:${done ? '#ffe552' : '#f5e8cc'};">${t(a.name, lang)}</h3>
            <div style="font-size:13px; color:#e2cda5;">${t(a.description, lang)}</div>
          </div>
        </div>
        <div style="font-size:13px; font-weight:900; color:${done ? '#69f062' : '#ffa6f5'};">
          ${done ? '✓ UNLOCKED' : `<img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" /> +${a.rewardGems}`}
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="meta-wrap">
      <div class="swl-wood-plank-panel" style="margin-bottom:16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
        <div>
          <h3 style="font-family:var(--font-display); color:#ffe552; font-size:20px; text-shadow:0 2px 2px #000;">📅 ${t(UI_TEXT.dailyReward, lang)} (Day ${nextDaily.day})</h3>
          <div style="font-size:14px; color:#f2e2be; display:flex; align-items:center; gap:8px; margin-top:4px;">
            <span><img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" /> +${nextDaily.gems}</span>
            <span>&amp;</span>
            <img src="${ASSETS.spells[nextDaily.spell]}" style="width:24px; height:24px; border-radius:50%;" />
            <span>${t(SPELLS[nextDaily.spell].name, lang)} ×${nextDaily.count}</span>
          </div>
        </div>
        <button class="swl-btn-green" id="btn-claim-daily" ${canDaily ? '' : 'disabled'}>
          ${canDaily ? t(UI_TEXT.claim, lang) : `✓ ${t(UI_TEXT.claimed, lang)}`}
        </button>
      </div>
      <div style="display:flex; gap:10px; margin-bottom:14px; flex-wrap:wrap;">
        <span class="swl-pill-gold">⚔️ Kills: ${save.totalKills}</span>
        <span class="swl-pill-gold">🎯 Headshots: ${save.totalHeadshots}</span>
        <span class="swl-pill-gold">🪙 Gold Mined: ${save.totalGoldMined}</span>
      </div>
      <div class="card-grid">${achCards}</div>
    </div>
  `;
}

export function renderSettingsModalHTML(save: GlobalSaveData): string {
  const lang = save.language;
  return `
    <div class="modal-backdrop" id="settings-backdrop">
      <div class="swl-wood-modal" style="color:#fff2d1;">
        <h2 style="font-family:var(--font-display); color:#ffe552; margin-bottom:14px; text-shadow:0 2px 3px #000;">⚙️ ${t(UI_TEXT.settings, lang)}</h2>
        <div style="display:flex; flex-direction:column; gap:14px; margin-bottom:18px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong>${t(UI_TEXT.language, lang)}</strong>
            <div style="display:flex; gap:8px;">
              <button class="swl-btn-sm ${lang === 'zh-TW' ? 'swl-btn-gold' : 'swl-btn-wood'}" data-set-lang="zh-TW">繁體中文</button>
              <button class="swl-btn-sm ${lang === 'en' ? 'swl-btn-gold' : 'swl-btn-wood'}" data-set-lang="en">English</button>
            </div>
          </div>
          <label style="display:flex; justify-content:space-between; align-items:center; gap:12px;">
            <strong>🎵 ${t(UI_TEXT.musicVol, lang)}</strong>
            <input type="range" id="rng-music" min="0" max="1" step="0.05" value="${save.musicVolume}" style="width:165px;" />
          </label>
          <label style="display:flex; justify-content:space-between; align-items:center; gap:12px;">
            <strong>🔊 ${t(UI_TEXT.sfxVol, lang)}</strong>
            <input type="range" id="rng-sfx" min="0" max="1" step="0.05" value="${save.sfxVolume}" style="width:165px;" />
          </label>
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong>🩸 ${t(UI_TEXT.bloodEffects, lang)}</strong>
            <button class="swl-btn-sm ${save.bloodEnabled ? 'swl-btn-red' : 'swl-btn-wood'}" id="btn-toggle-blood">
              ${save.bloodEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <div style="border-top:1px solid rgba(245,206,107,0.3); padding-top:10px; font-size:12.5px; color:#eedcb5; line-height:1.55;">
            <strong style="color:#ffe552;">🎮 ${t(UI_TEXT.controlsGuide, lang)}:</strong><br/>
            • <strong>${lang === 'zh-TW' ? '觸控／行動端' : 'Mobile Touch'}</strong>: ${lang === 'zh-TW' ? '滑動畫面平移視角；點擊友軍顯示左下虛擬搖桿與右下攻擊／格擋／技能鈕（弓箭手可長按拖曳瞄準！）' : 'Swipe to pan; tap friendly unit for left joystick & right attack/block/skill buttons (drag Archidon attack to aim!)'}<br/>
            • <strong>${lang === 'zh-TW' ? '鍵盤 (PC)' : 'Keyboard (PC)'}</strong>: <strong>1–6</strong> ${lang === 'zh-TW' ? '訓練' : 'Train'} · <strong>Q/W/E</strong> ${lang === 'zh-TW' ? '軍隊指令' : 'Commands'} · <strong>Tab/點擊</strong> ${lang === 'zh-TW' ? '手動操控' : 'Control'} · <strong>WASD</strong> ${lang === 'zh-TW' ? '移動' : 'Move'} · <strong>Space/Shift/F/G</strong> ${lang === 'zh-TW' ? '攻擊／格擋／技能／頭錘' : 'Atk/Blk/Skill/Bash'}
          </div>
        </div>
        <button class="swl-btn-green" id="btn-close-settings" style="width:100%;">${t(UI_TEXT.continue, lang)}</button>
      </div>
    </div>
  `;
}

export function renderSaveSlotsModalHTML(save: GlobalSaveData): string {
  const lang = save.language;
  const rows = save.campaignSlots
    .map((slot, idx) => {
      const done = slot.completedStages.filter((id) => id.startsWith('stage_')).length;
      const diffImg =
        slot.difficulty === 'insane'
          ? ASSETS.ui.diffInsane
          : slot.difficulty === 'hard'
          ? ASSETS.ui.diffHard
          : ASSETS.ui.diffNormal;
      return `
        <div class="swl-wood-card" style="flex-direction:row; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <img src="${diffImg}" style="width:42px; height:42px; object-fit:contain;" />
            <div>
              <strong style="font-size:18px; color:#ffe552;">${lang === 'zh-TW' ? '存檔槽' : 'Save Slot'} ${idx + 1}</strong>
              <span style="margin-left:8px; font-size:12px; color:#fff2cc; font-weight:800;">(${slot.difficulty.toUpperCase()})</span>
              <div style="font-size:13px; color:#e8d4ac;">
                ⚔️ ${done}/12 · ⭐ ${slot.upgradePoints} ${t(UI_TEXT.upgradePoints, lang)}
              </div>
            </div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button class="swl-btn-sm swl-btn-green" data-load-slot="${idx}">▶ ${t(UI_TEXT.continue, lang)}</button>
            <button class="swl-btn-sm swl-btn-wood" data-new-slot="${idx}" data-diff="normal">${t(UI_TEXT.normal, lang)}</button>
            <button class="swl-btn-sm swl-btn-gold" data-new-slot="${idx}" data-diff="hard">${t(UI_TEXT.hard, lang)}</button>
            <button class="swl-btn-sm swl-btn-red" data-new-slot="${idx}" data-diff="insane">${t(UI_TEXT.insane, lang)}</button>
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <div class="modal-backdrop" id="slots-backdrop">
      <div class="swl-wood-modal" style="max-width:660px;">
        <h2 style="font-family:var(--font-display); color:#ffe552; margin-bottom:14px; text-shadow:0 2px 3px #000;">${lang === 'zh-TW' ? '選擇戰役存檔' : 'Select Campaign Slot'}</h2>
        <div style="display:flex; flex-direction:column; gap:12px; margin-bottom:16px;">${rows}</div>
        <button class="swl-btn-wood" id="btn-close-slots" style="width:100%;">${t(UI_TEXT.back, lang)}</button>
      </div>
    </div>
  `;
}

export function renderChestRewardModalHTML(
  reward: {
    gems: number;
    spell: SpellId;
    spellCount: number;
    unlockedSkin?: { unit: OrderUnitType; skin: SkinId };
  },
  lang: 'zh-TW' | 'en'
): string {
  const sp = SPELLS[reward.spell];
  const skinHtml = reward.unlockedSkin
    ? `<div style="margin-top:12px; padding:12px; background:rgba(255,220,82,0.18); border:2px solid #ffe148; border-radius:10px; display:flex; align-items:center; justify-content:center; gap:14px;">
         <img src="${ASSETS.skins[reward.unlockedSkin.skin]}" style="height:82px; border-radius:6px; border:2px solid #ffe148;" />
         <div style="text-align:left;">
           <div style="font-size:12px; color:#ffe552; font-weight:900; letter-spacing:1px;">✨ ${lang === 'zh-TW' ? '獲得限定皮膚！' : 'NEW SKIN UNLOCKED!'}</div>
           <div style="font-family:var(--font-display); font-size:20px; color:#fff;">
             ${t(UNIT_STATS[reward.unlockedSkin.unit].name, lang)} · ${t(SKINS[reward.unlockedSkin.skin].name, lang)}
           </div>
         </div>
       </div>`
    : '';

  return `
    <div class="modal-backdrop" id="chest-reward-backdrop">
      <div class="swl-wood-modal" style="max-width:460px; text-align:center;">
        <img src="${ASSETS.ui.chestIcon}" style="width:74px; height:74px; margin-bottom:6px; filter:drop-shadow(0 0 18px rgba(255,224,70,0.85));" />
        <h2 style="font-family:var(--font-display); color:#ffe552; font-size:28px; margin-bottom:14px; text-shadow:0 2px 3px #000;">
          ${lang === 'zh-TW' ? '戰利品寶箱開啟！' : 'CHEST REWARD!'}
        </h2>
        <div style="display:flex; justify-content:center; gap:12px; flex-wrap:wrap; margin-bottom:8px;">
          <div class="swl-pill-gold" style="font-size:18px; padding:8px 16px;">
            <img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" style="width:22px; height:22px;" /> +${reward.gems}
          </div>
          <div class="swl-pill-gold" style="font-size:16px; padding:8px 16px;">
            <img src="${ASSETS.spells[reward.spell]}" style="width:24px; height:24px; border-radius:50%;" /> ${t(sp.name, lang)} ×${reward.spellCount}
          </div>
        </div>
        ${skinHtml}
        <button class="swl-btn-green" id="btn-close-chest-reward" style="width:100%; margin-top:18px;">
          ✓ ${t(UI_TEXT.claim, lang)}
        </button>
      </div>
    </div>
  `;
}

export function diffLabel(d: Difficulty, lang: 'zh-TW' | 'en'): string {
  return d === 'normal' ? t(UI_TEXT.normal, lang) : d === 'hard' ? t(UI_TEXT.hard, lang) : t(UI_TEXT.insane, lang);
}
