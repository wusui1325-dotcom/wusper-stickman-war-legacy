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
import { saveManager } from '../state/SaveManager';

interface ArmoryTrack {
  key: keyof ArmoryUpgrades;
  label: { 'zh-TW': string; en: string };
  desc: { 'zh-TW': string; en: string };
}

const ARMORY_GROUPS: Array<{
  unit: OrderUnitType | 'statue';
  title: { 'zh-TW': string; en: string };
  icon: string;
  tracks: ArmoryTrack[];
}> = [
  {
    unit: 'miner',
    title: { 'zh-TW': '礦工', en: 'Miner' },
    icon: '⛏️',
    tracks: [
      { key: 'minerPickaxe', label: { 'zh-TW': '十字鎬 (採礦速度)', en: 'Pickaxe (Mining Speed)' }, desc: { 'zh-TW': '每級提升 +30% 採礦速度', en: '+30% mining speed per level' } },
      { key: 'minerBag', label: { 'zh-TW': '金礦袋 (負重容量)', en: 'Miner Bag (Capacity)' }, desc: { 'zh-TW': '40 → 55 → 75 → 100 黃金', en: '40 → 55 → 75 → 100 Gold' } },
    ],
  },
  {
    unit: 'swordwrath',
    title: { 'zh-TW': '劍士', en: 'Swordwrath' },
    icon: '⚔️',
    tracks: [
      { key: 'swordwrathSword', label: { 'zh-TW': '利劍 (攻擊傷害)', en: 'Sword (Damage)' }, desc: { 'zh-TW': '12 → 14.4 → 16.8 → 19.2', en: '12 → 14.4 → 16.8 → 19.2' } },
      { key: 'swordwrathHelmet', label: { 'zh-TW': '頭盔 (生命 & 移速)', en: 'Helmet (HP & Speed)' }, desc: { 'zh-TW': '80 → 96 → 112 → 128 HP + 移速', en: '80 → 96 → 112 → 128 HP + Speed' } },
    ],
  },
  {
    unit: 'archidon',
    title: { 'zh-TW': '弓箭手', en: 'Archidon' },
    icon: '🏹',
    tracks: [
      { key: 'archidonBow', label: { 'zh-TW': '長弓 (傷害 & 火焰箭)', en: 'Bow (Damage & Fire Arrows)' }, desc: { 'zh-TW': '10 → 12.5 → 15 → 18 (3級火焰箭!)', en: '10 → 12.5 → 15 → 18 (Fire Arrows Lv3!)' } },
      { key: 'archidonHelmet', label: { 'zh-TW': '箭袋與頭盔 (生命 & 射速)', en: 'Helm & Quiver (HP & Rate)' }, desc: { 'zh-TW': '提升生命與拉弓射速', en: 'Increases HP & fire rate' } },
    ],
  },
  {
    unit: 'spearton',
    title: { 'zh-TW': '矛士', en: 'Spearton' },
    icon: '🛡️',
    tracks: [
      { key: 'speartonSpear', label: { 'zh-TW': '長矛 (傷害)', en: 'Spear (Damage)' }, desc: { 'zh-TW': '15 → 18.75 → 22.5 → 26.25', en: '15 → 18.75 → 22.5 → 26.25' } },
      { key: 'speartonShield', label: { 'zh-TW': '圓盾 (格擋率 & 生命)', en: 'Shield (Block & HP)' }, desc: { 'zh-TW': '提升被動格擋率與 +10% HP', en: 'Passive block chance & +10% HP' } },
      { key: 'speartonHelmet', label: { 'zh-TW': '斯巴達頭盔 (生命)', en: 'Helmet (HP)' }, desc: { 'zh-TW': '每級大幅提升 +20% 生命值', en: '+20% HP per level' } },
    ],
  },
  {
    unit: 'magikill',
    title: { 'zh-TW': '巫師', en: 'Magikill' },
    icon: '🧙',
    tracks: [
      { key: 'magikillStaff', label: { 'zh-TW': '法杖 (爆裂傷害 & 移速)', en: 'Staff (Blast Damage & Speed)' }, desc: { 'zh-TW': '50 → 57.5 → 65 → 72.5 AoE', en: '50 → 57.5 → 65 → 72.5 AoE' } },
      { key: 'magikillMinions', label: { 'zh-TW': '僕從上限 (2→5名)', en: 'Minions (2 → 5 Max)' }, desc: { 'zh-TW': '每名巫師可召喚更多更強的僕從', en: 'More & tougher summoned Minions' } },
    ],
  },
  {
    unit: 'giant',
    title: { 'zh-TW': '巨人', en: 'Giant' },
    icon: '👹',
    tracks: [
      { key: 'giantClub', label: { 'zh-TW': '巨棒 (範圍重擊)', en: 'Club (AoE Smash)' }, desc: { 'zh-TW': '25 → 31 → 38 → 46 範圍傷害', en: '25 → 31 → 38 → 46 AoE' } },
      { key: 'giantGrowth', label: { 'zh-TW': '巨人成長 (生命 & 體型)', en: 'Giant Growth (HP & Size)' }, desc: { 'zh-TW': '1000 → 1300 → 1600 → 1900 HP', en: '1000 → 1300 → 1600 → 1900 HP' } },
    ],
  },
  {
    unit: 'statue',
    title: { 'zh-TW': '秩序雕像 & 城堡', en: 'Statue & Castle' },
    icon: '🗿',
    tracks: [
      { key: 'statueHealth', label: { 'zh-TW': '雕像生命與體積', en: 'Statue Health / Size' }, desc: { 'zh-TW': '大幅提升雕像耐久度', en: 'Massively boosts Statue HP' } },
      { key: 'statueCrown', label: { 'zh-TW': '雕像皇冠 (被動黃金)', en: 'Statue Crown (Passive Gold)' }, desc: { 'zh-TW': '自動穩定產出黃金', en: 'Boosts automatic Gold income' } },
      { key: 'castleArchidon', label: { 'zh-TW': '城堡弓箭手', en: 'Castle Archidons' }, desc: { 'zh-TW': '增加城牆守軍與傷害 (3級火箭!)', en: 'More castle archers (Fire Arrows Lv3!)' } },
    ],
  },
];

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
          <div style="border-top:1px solid rgba(180,140,80,0.22); padding-top:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <strong style="font-size:15px; color:#f7e4b4;">${t(tr.label, lang)}</strong>
              <button class="sw-btn sw-btn-sm ${lv >= 3 ? '' : 'sw-btn-gold'}"
                      data-upgrade-key="${tr.key}" data-upgrade-target="${target}"
                      ${canBuy ? '' : 'disabled'}>
                ${lv >= 3 ? t(UI_TEXT.maxed, lang) : `+1`}
              </button>
            </div>
            <div style="font-size:12px; color:#cbb997; margin:3px 0 6px;">${t(tr.desc, lang)}</div>
            <div class="upgrade-pips">${pips}</div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="meta-card" style="${isLocked ? 'opacity:0.74;' : ''}">
        <div style="display:flex; align-items:center; justify-content:space-between;">
          <div style="display:flex; align-items:center; gap:10px;">
            ${
              grp.unit !== 'statue'
                ? `<canvas class="skin-preview-canvas" data-unit="${grp.unit}" data-skin="${save.equippedSkins[grp.unit]}" data-tier="${Math.max(1, holder.upgrades[grp.tracks[0].key])}" width="64" height="68" style="background:radial-gradient(circle, rgba(214,168,84,0.28), rgba(0,0,0,0.45)); border:1px solid rgba(196,154,78,0.45); border-radius:6px;"></canvas>`
                : `<canvas class="statue-preview-canvas" data-model="${save.equippedStatueModel}" data-tex="${save.equippedStatueTexture}" width="64" height="68" style="background:radial-gradient(circle, rgba(214,168,84,0.28), rgba(0,0,0,0.45)); border:1px solid rgba(196,154,78,0.45); border-radius:6px;"></canvas>`
            }
            <div>
              <h3 style="font-family:var(--font-display); color:#f5ce6b; font-size:19px;">${t(grp.title, lang)}</h3>
              ${isLocked ? `<span style="font-size:12px; color:#ff948a;">🔒 ${t(UI_TEXT.locked, lang)}</span>` : ''}
            </div>
          </div>
        </div>
        ${tracksHtml}
      </div>
    `;
  }).join('');

  return `
    <div class="meta-wrap">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:16px;">
        <div class="res-pill stars" style="font-size:19px; padding:7px 16px;">
          ⭐ ${t(UI_TEXT.upgradePoints, lang)}: <strong>${holder.upgradePoints}</strong>
        </div>
        <button class="sw-btn sw-btn-sm" id="btn-refund-upgrades" data-upgrade-target="${target}">
          ↺ ${t(UI_TEXT.resetPoints, lang)}
        </button>
      </div>
      <div class="card-grid">${cards}</div>
    </div>
  `;
}

export function renderSkinsHTML(
  save: GlobalSaveData,
  activeTab: 'units' | 'statues',
  selectedUnit: OrderUnitType
): string {
  const lang = save.language;
  const fullSet = saveManager.getMatchingFullSetSkin();

  if (activeTab === 'units') {
    const unitTabs = ORDER_UNIT_LIST.map(
      (u) => `
      <button class="tab-btn ${u === selectedUnit ? 'active' : ''}" data-skin-unit="${u}">
        ${t(UNIT_STATS[u].name, lang)}
      </button>
    `
    ).join('');

    const cards = SKIN_LIST.map((sid) => {
      const cfg = SKINS[sid];
      const owned = save.ownedSkins[selectedUnit].includes(sid);
      const eq = save.equippedSkins[selectedUnit] === sid;
      const canBuy = save.gems >= cfg.cost;
      const descText =
        sid === 'classic' && selectedUnit !== 'swordwrath'
          ? lang === 'zh-TW'
            ? '秩序帝國經典制式外觀，攻防均衡無額外加成。'
            : 'Classic Order Empire uniform with balanced stats.'
          : t(cfg.description, lang);
      return `
        <div class="meta-card ${eq ? 'equipped' : ''}">
          <div style="display:flex; gap:12px; align-items:center;">
            <canvas class="skin-preview-canvas" data-unit="${selectedUnit}" data-skin="${sid}" data-tier="3" width="72" height="78"
                    style="background:radial-gradient(circle, ${cfg.glowColor}, rgba(0,0,0,0.48)); border:1px solid ${cfg.secondaryColor}; border-radius:8px;"></canvas>
            <div style="flex:1;">
              <h3 style="font-family:var(--font-display); font-size:19px; color:${cfg.accentColor};">${t(cfg.name, lang)}</h3>
              <div style="font-size:13px; color:#d8c8a9; margin-top:4px; line-height:1.35;">${descText}</div>
            </div>
          </div>
          <div style="display:flex; gap:8px; justify-content:space-between; align-items:center; margin-top:auto;">
            ${
              owned
                ? `<button class="sw-btn sw-btn-sm ${eq ? 'sw-btn-green' : 'sw-btn-gold'}" data-buy-skin="${sid}" data-for-unit="${selectedUnit}">
                     ${eq ? `✓ ${t(UI_TEXT.equipped, lang)}` : t(UI_TEXT.equip, lang)}
                   </button>
                   <button class="sw-btn sw-btn-sm" data-equip-all-skin="${sid}">${t(UI_TEXT.equipAll, lang)}</button>`
                : `<button class="sw-btn sw-btn-sm sw-btn-crimson" data-buy-skin="${sid}" data-for-unit="${selectedUnit}" ${canBuy ? '' : 'disabled'}>
                     💎 ${cfg.cost} · ${t(UI_TEXT.buy, lang)}
                   </button>`
            }
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="meta-wrap">
        <div class="tabs-row">
          <button class="tab-btn active" data-skins-tab="units">${t(UI_TEXT.unitSkinsTab, lang)}</button>
          <button class="tab-btn" data-skins-tab="statues">${t(UI_TEXT.statueSkinsTab, lang)}</button>
          ${fullSet ? `<div class="res-pill stars">✨ ${t(UI_TEXT.fullSetActive, lang)} (${t(SKINS[fullSet].name, lang)})</div>` : ''}
        </div>
        <div class="tabs-row">${unitTabs}</div>
        <div class="card-grid">${cards}</div>
      </div>
    `;
  }

  // STATUE SKINS TAB (with real custom canvas statue sculptures!)
  const texCards = (Object.keys(STATUE_TEXTURES) as StatueTextureId[])
    .map((tid) => {
      const cfg = STATUE_TEXTURES[tid];
      const owned = save.ownedStatueTextures.includes(tid);
      const eq = save.equippedStatueTexture === tid;
      return `
        <div class="meta-card ${eq ? 'equipped' : ''}">
          <div style="display:flex; align-items:center; gap:12px;">
            <canvas class="statue-preview-canvas" data-model="${save.equippedStatueModel}" data-tex="${tid}" width="58" height="66"
                    style="background:radial-gradient(circle, ${cfg.glowColor}, rgba(0,0,0,0.45)); border:1.5px solid ${cfg.highlightColor}; border-radius:8px;"></canvas>
            <div style="flex:1;">
              <h3 style="font-family:var(--font-display); color:${cfg.highlightColor};">${t(cfg.name, lang)}</h3>
              <div style="font-size:13px; color:#d8c8a9; margin-top:3px;">${t(cfg.description, lang)}</div>
            </div>
          </div>
          <button class="sw-btn sw-btn-sm ${eq ? 'sw-btn-green' : owned ? 'sw-btn-gold' : 'sw-btn-crimson'}"
                  data-buy-statue-tex="${tid}" ${!owned && save.gems < cfg.cost ? 'disabled' : ''}>
            ${eq ? `✓ ${t(UI_TEXT.equipped, lang)}` : owned ? t(UI_TEXT.equip, lang) : `💎 ${cfg.cost} · ${t(UI_TEXT.buy, lang)}`}
          </button>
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
        <div class="meta-card ${eq ? 'equipped' : ''}">
          <div style="display:flex; align-items:center; gap:12px;">
            <canvas class="statue-preview-canvas" data-model="${mid}" data-tex="${save.equippedStatueTexture}" width="58" height="66"
                    style="background:rgba(0,0,0,0.38); border:1px solid rgba(201,154,69,0.45); border-radius:8px;"></canvas>
            <div style="flex:1;">
              <h3 style="font-family:var(--font-display); color:#f5ce6b; font-size:18px;">${t(cfg.name, lang)}</h3>
              <div style="font-size:13px; color:#d8c8a9; margin-top:3px;">${t(cfg.description, lang)}</div>
            </div>
          </div>
          <button class="sw-btn sw-btn-sm ${eq ? 'sw-btn-green' : owned ? 'sw-btn-gold' : 'sw-btn-crimson'}"
                  data-buy-statue-model="${mid}" ${!owned && save.gems < cfg.cost ? 'disabled' : ''}>
            ${eq ? `✓ ${t(UI_TEXT.equipped, lang)}` : owned ? t(UI_TEXT.equip, lang) : `💎 ${cfg.cost} · ${t(UI_TEXT.buy, lang)}`}
          </button>
        </div>
      `;
    })
    .join('');

  return `
    <div class="meta-wrap">
      <div class="tabs-row">
        <button class="tab-btn" data-skins-tab="units">${t(UI_TEXT.unitSkinsTab, lang)}</button>
        <button class="tab-btn active" data-skins-tab="statues">${t(UI_TEXT.statueSkinsTab, lang)}</button>
      </div>
      <h3 style="font-family:var(--font-display); color:#f4c642; margin:8px 0 10px;">
        ${lang === 'zh-TW' ? '雕像材質 (Textures)' : 'Statue Textures'}
      </h3>
      <div class="card-grid" style="margin-bottom:20px;">${texCards}</div>
      <h3 style="font-family:var(--font-display); color:#f4c642; margin:8px 0 10px;">
        ${lang === 'zh-TW' ? '雕像造型 (Models)' : 'Statue Models'}
      </h3>
      <div class="card-grid">${modelCards}</div>
    </div>
  `;
}

export function renderShopHTML(save: GlobalSaveData): string {
  const lang = save.language;
  const renderSection = (cat: 'order' | 'chaos') =>
    SPELL_LIST.filter((id) => SPELLS[id].category === cat)
      .map((id) => {
        const sp = SPELLS[id];
        const count = save.spellInventory[id] || 0;
        const canBuy = save.gems >= sp.cost;
        return `
          <div class="meta-card">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div style="display:flex; align-items:center; gap:9px;">
                <span style="font-size:28px;">${sp.icon}</span>
                <div>
                  <h3 style="font-family:var(--font-display); font-size:18px; color:${sp.color};">${t(sp.name, lang)}</h3>
                  <span style="font-size:12px; color:#f2d280;">${t(UI_TEXT.owned, lang)}: <strong>×${count}</strong></span>
                </div>
              </div>
            </div>
            <div style="font-size:13px; color:#d8c8a9; flex:1;">${t(sp.description, lang)}</div>
            <div style="display:flex; gap:8px;">
              <button class="sw-btn sw-btn-sm sw-btn-gold" data-buy-spell="${id}" data-qty="1" ${canBuy ? '' : 'disabled'}>
                💎 ${sp.cost} (+1)
              </button>
              <button class="sw-btn sw-btn-sm" data-buy-spell="${id}" data-qty="3" ${save.gems >= sp.cost * 3 ? '' : 'disabled'}>
                💎 ${sp.cost * 3} (+3)
              </button>
            </div>
          </div>
        `;
      })
      .join('');

  return `
    <div class="meta-wrap">
      <div class="iron-panel" style="padding:14px 18px; margin-bottom:18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
        <div>
          <h3 style="font-family:var(--font-display); color:#ffd84d; font-size:20px;">🎁 ${t(UI_TEXT.chests, lang)} (${save.chestsAvailable})</h3>
          <div style="font-size:14px; color:#d6c3a3;">
            ⭐ ${save.stars} / 5 ${lang === 'zh-TW' ? '顆星自動獲得免費戰利品寶箱（內含寶石、法術與隨機皮膚！）' : 'Stars for a free Loot Chest (Gems, Spells & random Skins!)'}
          </div>
        </div>
        <button class="sw-btn sw-btn-gold" id="btn-open-chest" ${save.chestsAvailable > 0 ? '' : 'disabled'}>
          🎁 ${t(UI_TEXT.openChest, lang)} (${save.chestsAvailable})
        </button>
      </div>
      <h3 style="font-family:var(--font-display); color:#f5ce6b; margin:8px 0 10px;">👑 ${t(UI_TEXT.orderSpells, lang)}</h3>
      <div class="card-grid" style="margin-bottom:20px;">${renderSection('order')}</div>
      <h3 style="font-family:var(--font-display); color:#ff7a5c; margin:8px 0 10px;">💀 ${t(UI_TEXT.chaosSpells, lang)}</h3>
      <div class="card-grid">${renderSection('chaos')}</div>
    </div>
  `;
}

export function renderEndlessHubHTML(save: GlobalSaveData): string {
  const lang = save.language;
  const es = save.endlessSave;
  const best = save.endlessBestNight;

  if (!es.active) {
    return `
      <div class="meta-wrap" style="max-width:760px;">
        <div class="iron-panel" style="padding:26px; text-align:center;">
          <div style="font-size:54px; margin-bottom:8px;">🧟‍♂️🌙</div>
          <h2 style="font-family:var(--font-display); font-size:30px; color:#9af57a; margin-bottom:10px;">${t(UI_TEXT.endlessDeads, lang)}</h2>
          <p style="font-size:16px; color:#d6ccb8; line-height:1.6; margin-bottom:18px;">
            ${t(UI_TEXT.endlessDesc, lang)}
          </p>
          <div style="display:flex; justify-content:center; gap:14px; flex-wrap:wrap; margin-bottom:22px;">
            <span class="res-pill">Normal Best: Night ${best.normal}</span>
            <span class="res-pill">Hard Best: Night ${best.hard}</span>
            <span class="res-pill">Insane Best: Night ${best.insane}</span>
          </div>
          <div style="display:flex; justify-content:center; gap:12px; flex-wrap:wrap;">
            <button class="sw-btn sw-btn-green" data-start-endless="normal">⚔️ ${t(UI_TEXT.normal, lang)}</button>
            <button class="sw-btn sw-btn-gold" data-start-endless="hard">🔥 ${t(UI_TEXT.hard, lang)}</button>
            <button class="sw-btn sw-btn-crimson" data-start-endless="insane">💀 ${t(UI_TEXT.insane, lang)}</button>
          </div>
        </div>
      </div>
    `;
  }

  const maxBar = [0, 700, 1400, 2400][es.barricadeLevel] || 700;
  return `
    <div class="meta-wrap">
      <div class="iron-panel" style="padding:20px; margin-bottom:16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:14px;">
        <div>
          <h2 style="font-family:var(--font-display); color:#a2f57a; font-size:28px;">
            🌙 ${t(UI_TEXT.nightLabel, lang).replace('{n}', String(es.night))} (${es.difficulty.toUpperCase()})
          </h2>
          <div style="display:flex; gap:14px; margin-top:8px; flex-wrap:wrap; font-size:15px; color:#e6d8bd;">
            <span>🪙 ${t(UI_TEXT.gold, lang)}: ${es.gold}</span>
            <span>🗿 HP: ${es.statueHp}</span>
            <span>🪵 ${t(UI_TEXT.barricade, lang)} Lv.${es.barricadeLevel}: ${es.barricadeHp}/${maxBar}</span>
            <span>👥 ${es.survivingArmy.length} ${lang === 'zh-TW' ? '名存活部隊' : 'survivors'}</span>
          </div>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button class="sw-btn sw-btn-gold" id="btn-upgrade-barricade" ${es.upgradePoints > 0 ? '' : 'disabled'}>
            🪵 ${t(UI_TEXT.repairBarricade, lang)} (-1 ⭐)
          </button>
          <button class="sw-btn sw-btn-crimson" id="btn-play-endless-night">
            ⚔️ ${t(UI_TEXT.nextNight, lang)}
          </button>
        </div>
      </div>
      ${renderArmoryHTML(save, 'endless')}
    </div>
  `;
}

export function renderTournamentHTML(save: GlobalSaveData): string {
  const lang = save.language;
  const ts = save.tournamentState;

  if (!ts.active) {
    return `
      <div class="meta-wrap" style="max-width:780px;">
        <div class="iron-panel" style="padding:26px; text-align:center;">
          <div style="font-size:54px; margin-bottom:8px;">👑🏆</div>
          <h2 style="font-family:var(--font-display); font-size:30px; color:#ffd84d; margin-bottom:10px;">${t(UI_TEXT.tournament, lang)}</h2>
          <p style="font-size:16px; color:#dfd2b8; line-height:1.6; margin-bottom:18px;">
            ${t(UI_TEXT.tournamentDesc, lang)}
          </p>
          <div style="display:flex; justify-content:center; gap:12px; flex-wrap:wrap; margin-bottom:22px;">
            <span class="res-pill">🔵 Normal Crowns: ${save.crownsWon.normal}</span>
            <span class="res-pill">🔴 Hard Crowns: ${save.crownsWon.hard}</span>
            <span class="res-pill">🟣 Insane Crowns: ${save.crownsWon.insane}</span>
          </div>
          <div style="display:flex; justify-content:center; gap:12px; flex-wrap:wrap;">
            <button class="sw-btn sw-btn-green" data-start-tournament="normal">🔵 ${t(UI_TEXT.normal, lang)}</button>
            <button class="sw-btn sw-btn-gold" data-start-tournament="hard">🔴 ${t(UI_TEXT.hard, lang)}</button>
            <button class="sw-btn sw-btn-crimson" data-start-tournament="insane">🟣 ${t(UI_TEXT.insane, lang)} (Hacker.exe!)</button>
          </div>
        </div>
      </div>
    `;
  }

  const oppId = saveManager.getCurrentTournamentOpponent();
  const opp = oppId ? getContestantById(oppId) : null;
  const matchType = ts.matchTypes[ts.round] || 'classic';
  const mtInfo = TOURNAMENT_MATCH_TYPES[matchType];
  const roundNames =
    lang === 'zh-TW'
      ? ['16 強初賽', '8 強複賽', '4 強準決賽', '總決賽']
      : ['Round of 16', 'Quarter-Finals', 'Semi-Finals', 'Grand Finals'];

  const expectedSlots = [8, 4, 2, 1];
  const colsHtml = [0, 1, 2, 3]
    .map((rIdx) => {
      const matches = ts.rounds[rIdx] || [];
      const slotCount = expectedSlots[rIdx];
      const cards = Array.from({ length: slotCount }, (_, mIdx) => {
        const m = matches[mIdx];
        if (!m) {
          return `
            <div class="bracket-match" style="opacity:0.48; border-style:dashed; ${rIdx === 3 ? 'border-color:#f4c642; opacity:0.8;' : ''}">
              <div class="bracket-row"><span>${rIdx === 3 ? '👑 Finalist 1' : 'TBD'}</span></div>
              <div class="bracket-row"><span>${rIdx === 3 ? '👑 Finalist 2' : 'TBD'}</span></div>
            </div>
          `;
        }
        const n1 = m.p1 === 'player' ? '👑 YOU (Order)' : getContestantById(m.p1).name;
        const n2 = m.p2 === 'player' ? '👑 YOU (Order)' : getContestantById(m.p2).name;
        const isPl = m.p1 === 'player' || m.p2 === 'player';
        return `
          <div class="bracket-match ${isPl ? 'player-match' : ''}">
            <div class="bracket-row ${m.winner === m.p1 ? 'winner' : ''}"><span>${n1}</span></div>
            <div class="bracket-row ${m.winner === m.p2 ? 'winner' : ''}"><span>${n2}</span></div>
          </div>
        `;
      }).join('');
      return `
        <div class="bracket-col">
          <div class="bracket-col-head">
            ${rIdx === 3 ? '🏆 ' : ''}${roundNames[rIdx]}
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
          ? `<div class="iron-panel" style="padding:16px 20px; margin-bottom:16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:14px;">
              <div>
                <div style="font-size:13px; color:#f4c642; font-weight:800;">${roundNames[ts.round]} · ${t(mtInfo.name, lang)}</div>
                <h2 style="font-family:var(--font-display); font-size:26px; color:${opp.accentColor};">VS ${opp.name} (${t(opp.title, lang)})</h2>
                <div style="font-size:14px; color:#d8c9ae;">"${opp.quotes.intro}" — ${t(mtInfo.desc, lang)}</div>
              </div>
              <div style="display:flex; gap:10px;">
                <button class="sw-btn sw-btn-crimson" id="btn-play-tournament-match">⚔️ ${t(UI_TEXT.attackBtn, lang)}</button>
                <button class="sw-btn sw-btn-sm" id="btn-forfeit-tournament">${t(UI_TEXT.surrender, lang)}</button>
              </div>
            </div>`
          : ''
      }
      <div class="bracket-grid">${colsHtml}</div>
      <div style="margin-top:16px;">${renderArmoryHTML(save, 'tournament')}</div>
    </div>
  `;
}

export function renderWeeklyMissionsHTML(save: GlobalSaveData): string {
  const lang = save.language;
  const cards = WEEKLY_MISSIONS.map((m) => {
    const done = save.completedWeeklyMissions.includes(m.id);
    return `
      <div class="meta-card ${done ? 'equipped' : ''}">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span style="font-size:13px; font-weight:800; color:#f4c642;">MISSION #${m.number}</span>
          ${done ? `<span style="color:#6ef084; font-weight:800;">✓ ${t(UI_TEXT.completed, lang)}</span>` : ''}
        </div>
        <h3 style="font-family:var(--font-display); font-size:20px; color:#fff0c4;">${t(m.name, lang)}</h3>
        <p style="font-size:14px; color:#d4c3a4; flex:1; line-height:1.45;">${t(m.description, lang)}</p>
        <div style="font-size:13px; color:#8ce6ff; font-weight:700;">💎 +${m.rewardGems} · ⭐ +${m.rewardStars}</div>
        <button class="sw-btn sw-btn-crimson sw-btn-sm" data-play-weekly="${m.id}">⚔️ ${t(UI_TEXT.attackBtn, lang)}</button>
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
      <div class="meta-card ${done ? 'equipped' : ''}" style="${done ? '' : 'opacity:0.75;'}">
        <div style="display:flex; gap:10px; align-items:center;">
          <span style="font-size:30px;">${a.icon}</span>
          <div>
            <h3 style="font-family:var(--font-display); font-size:18px; color:${done ? '#ffe269' : '#e0d3bc'};">${t(a.name, lang)}</h3>
            <div style="font-size:13px; color:#cbb99a;">${t(a.description, lang)}</div>
          </div>
        </div>
        <div style="font-size:13px; font-weight:800; color:${done ? '#63f082' : '#7ad7ff'};">
          ${done ? '✓ UNLOCKED' : `💎 +${a.rewardGems}`}
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="meta-wrap">
      <div class="iron-panel" style="padding:16px 20px; margin-bottom:18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
        <div>
          <h3 style="font-family:var(--font-display); color:#ffd84d; font-size:20px;">📅 ${t(UI_TEXT.dailyReward, lang)} (Day ${nextDaily.day})</h3>
          <div style="font-size:14px; color:#d8c8a9;">
            💎 +${nextDaily.gems} & ${SPELLS[nextDaily.spell].icon} ${t(SPELLS[nextDaily.spell].name, lang)} ×${nextDaily.count}
          </div>
        </div>
        <button class="sw-btn sw-btn-gold" id="btn-claim-daily" ${canDaily ? '' : 'disabled'}>
          ${canDaily ? t(UI_TEXT.claim, lang) : `✓ ${t(UI_TEXT.claimed, lang)}`}
        </button>
      </div>
      <div style="display:flex; gap:12px; margin-bottom:16px; flex-wrap:wrap;">
        <span class="res-pill">⚔️ Kills: ${save.totalKills}</span>
        <span class="res-pill">🎯 Headshots: ${save.totalHeadshots}</span>
        <span class="res-pill">🪙 Gold Mined: ${save.totalGoldMined}</span>
      </div>
      <div class="card-grid">${achCards}</div>
    </div>
  `;
}

export function renderSettingsModalHTML(save: GlobalSaveData): string {
  const lang = save.language;
  return `
    <div class="modal-backdrop" id="settings-backdrop">
      <div class="iron-panel scroll-modal" style="color:#f4e8cd;">
        <h2 style="font-family:var(--font-display); color:#ffd84d; margin-bottom:14px;">⚙️ ${t(UI_TEXT.settings, lang)}</h2>
        <div style="display:flex; flex-direction:column; gap:14px; margin-bottom:20px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span>${t(UI_TEXT.language, lang)}</span>
            <div style="display:flex; gap:8px;">
              <button class="sw-btn sw-btn-sm ${lang === 'zh-TW' ? 'sw-btn-gold' : ''}" data-set-lang="zh-TW">繁體中文</button>
              <button class="sw-btn sw-btn-sm ${lang === 'en' ? 'sw-btn-gold' : ''}" data-set-lang="en">English</button>
            </div>
          </div>
          <label style="display:flex; justify-content:space-between; align-items:center; gap:12px;">
            <span>🎵 ${t(UI_TEXT.musicVol, lang)}</span>
            <input type="range" id="rng-music" min="0" max="1" step="0.05" value="${save.musicVolume}" style="width:180px;" />
          </label>
          <label style="display:flex; justify-content:space-between; align-items:center; gap:12px;">
            <span>🔊 ${t(UI_TEXT.sfxVol, lang)}</span>
            <input type="range" id="rng-sfx" min="0" max="1" step="0.05" value="${save.sfxVolume}" style="width:180px;" />
          </label>
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span>🩸 ${t(UI_TEXT.bloodEffects, lang)}</span>
            <button class="sw-btn sw-btn-sm ${save.bloodEnabled ? 'sw-btn-crimson' : ''}" id="btn-toggle-blood">
              ${save.bloodEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <div style="border-top:1px solid rgba(201,154,69,0.3); padding-top:12px; font-size:13px; color:#d4c3a4; line-height:1.55;">
            <strong style="color:#ffd84d;">🎮 ${t(UI_TEXT.controlsGuide, lang)}:</strong><br/>
            • <strong>1–6</strong>: ${lang === 'zh-TW' ? '訓練兵種 (礦工/劍士/弓箭手/矛士/巫師/巨人)' : 'Train Units (Miner..Giant)'}<br/>
            • <strong>Q / W / E</strong>: ${lang === 'zh-TW' ? '撤退駐守 / 防禦陣型 / 全軍進攻' : 'Garrison / Defend / Attack'}<br/>
            • <strong>${lang === 'zh-TW' ? '點擊友軍 或 Tab' : 'Click Unit / Tab'}</strong>: ${lang === 'zh-TW' ? '進入手動操控模式 (ESC 退出)' : 'User Control (ESC exit)'}<br/>
            • <strong>A/D/W/S</strong>: ${lang === 'zh-TW' ? '移動 (未操控時左右捲動戰場視角)' : 'Move unit (or pan camera)'}<br/>
            • <strong>Space / ${lang === 'zh-TW' ? '滑鼠左鍵' : 'Click'}</strong>: ${lang === 'zh-TW' ? '攻擊 / 採礦 / 弓箭手蓄力瞄準' : 'Attack / Mine / Bow Aim'}<br/>
            • <strong>Shift</strong>: ${lang === 'zh-TW' ? '舉盾防禦' : 'Block / Shield Wall'} · <strong>F</strong>: ${lang === 'zh-TW' ? '劍士跳斬 / 矛士擲矛 / 巨人震地 / 巫師召喚' : 'Leap / Spear Throw / Earthquake / Summon'} · <strong>G</strong>: ${lang === 'zh-TW' ? '矛士頭錘' : 'Spearton Headbutt'}
          </div>
        </div>
        <div style="display:flex; justify-content:flex-end;">
          <button class="sw-btn sw-btn-gold" id="btn-close-settings">${t(UI_TEXT.close, lang)}</button>
        </div>
      </div>
    </div>
  `;
}

export function renderSaveSlotsModalHTML(save: GlobalSaveData): string {
  const lang = save.language;
  const slotsHtml = save.campaignSlots
    .map((slot) => {
      const done = slot.completedStages.filter((id) => id.startsWith('stage_')).length;
      if (!slot.created) {
        return `
          <div class="meta-card">
            <h3 style="font-family:var(--font-display); color:#f5ce6b;">Slot ${slot.slotIndex + 1} — ${t(UI_TEXT.newGame, lang)}</h3>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button class="sw-btn sw-btn-sm sw-btn-green" data-new-slot="${slot.slotIndex}" data-diff="normal">${t(UI_TEXT.normal, lang)}</button>
              <button class="sw-btn sw-btn-sm sw-btn-gold" data-new-slot="${slot.slotIndex}" data-diff="hard">${t(UI_TEXT.hard, lang)}</button>
              <button class="sw-btn sw-btn-sm sw-btn-crimson" data-new-slot="${slot.slotIndex}" data-diff="insane">${t(UI_TEXT.insane, lang)}</button>
            </div>
          </div>
        `;
      }
      return `
        <div class="meta-card equipped">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <h3 style="font-family:var(--font-display); color:#ffd84d;">Slot ${slot.slotIndex + 1} (${slot.difficulty.toUpperCase()})</h3>
            <span style="color:#a8f084; font-weight:800;">${done}/12 ${lang === 'zh-TW' ? '關' : 'Stages'}</span>
          </div>
          <div style="font-size:13px; color:#d8c8a9;">
            ⭐ ${t(UI_TEXT.upgradePoints, lang)}: ${slot.upgradePoints} · 🔓 ${slot.unlockedUnits.length}/6 ${lang === 'zh-TW' ? '兵種' : 'Units'}
          </div>
          <div style="display:flex; justify-content:space-between; gap:8px;">
            <button class="sw-btn sw-btn-sm sw-btn-crimson" data-load-slot="${slot.slotIndex}">⚔️ ${t(UI_TEXT.continue, lang)}</button>
            <button class="sw-btn sw-btn-sm" data-reset-slot="${slot.slotIndex}">🗑 ${t(UI_TEXT.deleteSave, lang)}</button>
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <div class="modal-backdrop" id="slots-backdrop">
      <div class="iron-panel scroll-modal" style="width:min(680px, 100%); color:#f4e8cd;">
        <h2 style="font-family:var(--font-display); color:#ffd84d; margin-bottom:14px;">📜 ${t(UI_TEXT.campaign, lang)}</h2>
        <div style="display:flex; flex-direction:column; gap:12px; margin-bottom:18px;">
          ${slotsHtml}
        </div>
        <div style="display:flex; justify-content:flex-end;">
          <button class="sw-btn" id="btn-close-slots">${t(UI_TEXT.back, lang)}</button>
        </div>
      </div>
    </div>
  `;
}

export function getDifficultyLabel(d: Difficulty, lang: 'zh-TW' | 'en'): string {
  return t(UI_TEXT[d], lang);
}

export function renderChestRewardModalHTML(
  reward: { gems: number; spell: SpellId; spellCount: number; unlockedSkin?: { unit: OrderUnitType; skin: SkinId } },
  lang: 'zh-TW' | 'en'
): string {
  const sp = SPELLS[reward.spell];
  const skinHtml = reward.unlockedSkin
    ? `<div style="margin-top:12px; padding:10px 14px; background:rgba(244,198,66,0.22); border:2px solid #d49b24; border-radius:8px; font-weight:900; color:#5e3404;">
         ✨ ${lang === 'zh-TW' ? '獲得限定皮膚：' : 'UNLOCKED SKIN: '}
         ${t(UNIT_STATS[reward.unlockedSkin.unit].name, lang)} — ${t(SKINS[reward.unlockedSkin.skin].name, lang)}!
       </div>`
    : '';

  return `
    <div class="modal-backdrop" id="chest-reward-backdrop">
      <div class="parchment-panel scroll-modal" style="max-width:460px; text-align:center;">
        <div style="font-size:64px; margin-bottom:6px; filter:drop-shadow(0 6px 14px rgba(212,158,36,0.65));">🎁✨</div>
        <h2 style="font-size:28px; color:#6b2a09;">${lang === 'zh-TW' ? '戰利品寶箱開啟！' : 'LOOT CHEST OPENED!'}</h2>
        <div style="display:flex; justify-content:center; gap:18px; margin:18px 0; flex-wrap:wrap;">
          <div style="background:rgba(20,12,6,0.88); color:#9ef0ff; border:2px solid #4cd4ff; border-radius:10px; padding:12px 18px; min-width:130px;">
            <div style="font-size:28px;">💎</div>
            <div style="font-size:22px; font-weight:900;">+${reward.gems}</div>
          </div>
          <div style="background:rgba(20,12,6,0.88); color:#ffe58f; border:2px solid #f4c642; border-radius:10px; padding:12px 18px; min-width:150px;">
            <div style="font-size:28px;">${sp.icon}</div>
            <div style="font-size:16px; font-weight:900;">${t(sp.name, lang)} ×${reward.spellCount}</div>
          </div>
        </div>
        ${skinHtml}
        <div style="margin-top:20px;">
          <button class="sw-btn sw-btn-crimson" id="btn-close-chest-modal">${t(UI_TEXT.claim, lang)} ▶</button>
        </div>
      </div>
    </div>
  `;
}
