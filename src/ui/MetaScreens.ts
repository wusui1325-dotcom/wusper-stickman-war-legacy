import {
  ArmoryUpgrades,
  Difficulty,
  GlobalSaveData,
  OrderUnitType,
  SkinId,
  SpellId,
  StatueModelId,
  StatueTextureId,
  TournamentAvatarId,
} from '../types/game';
import { ORDER_UNIT_LIST, UNIT_STATS } from '../data/units';
import { SKIN_LIST, SKINS, STATUE_MODELS, STATUE_TEXTURES } from '../data/skins';
import { SPELL_LIST, SPELLS } from '../data/spells';
import { ACHIEVEMENTS, DAILY_REWARDS, WEEKLY_MISSIONS } from '../data/missions';
import {
  getContestantById,
  getTournamentAvatar,
  TOURNAMENT_AVATARS,
  TOURNAMENT_CONTESTANTS,
  TOURNAMENT_MATCH_TYPES,
} from '../data/tournament';
import { t, UI_TEXT } from '../data/i18n';
import { EndlessSkipEvaluation } from '../engine/endlessSkip';
import { ASSETS, getPortraitUrl } from '../assets/AssetLoader';
import { saveManager } from '../state/SaveManager';
import {
  countBlessingStacks,
  ENDLESS_BLESSINGS,
  ENDLESS_CAMP_CONTRACTS,
  ENDLESS_CAMP_LIST,
  ENDLESS_MUTATORS,
  EndlessBlessingId,
  getEndlessAlliedScalingMult,
  getEndlessNightMutator,
} from '../data/endlessExtras';

export type ArmorySelectionKey = keyof ArmoryUpgrades | 'endlessBarricade';

interface ArmoryTrack {
  key: ArmorySelectionKey;
  shortTag: { 'zh-TW': string; en: string };
  label: { 'zh-TW': string; en: string };
  desc: { 'zh-TW': string; en: string };
  // Hotspot box position relative to the pedestal container (%)
  boxLeft: number;
  boxTop: number;
}

const ENDLESS_BARRICADE_TRACK: ArmoryTrack = {
  key: 'endlessBarricade',
  shortTag: { 'zh-TW': '路障', en: 'Wall' },
  label: { 'zh-TW': '防禦路障 (本夜限定)', en: 'Barricade (Tonight)' },
  desc: {
    'zh-TW': '消耗 1 點升級點數：本夜於戰場中央架設防禦路障、立即獲得 +500 黃金，並完全治癒雕像與所有存活部隊。',
    en: 'Costs 1 Upgrade Point: builds a battlefield Barricade for tonight, grants +500 Gold, and fully heals your Statue & surviving army.',
  },
  boxLeft: -4,
  boxTop: 76,
};

const ARMORY_GROUPS: Array<{
  unit: OrderUnitType | 'statue';
  title: { 'zh-TW': string; en: string };
  tracks: ArmoryTrack[];
}> = [
  {
    unit: 'statue',
    title: { 'zh-TW': '秩序雕像 & 城堡', en: 'Statue & Castle' },
    tracks: [
      {
        key: 'statueCrown',
        shortTag: { 'zh-TW': '皇冠', en: 'Crown' },
        label: { 'zh-TW': '雕像皇冠 (被動黃金)', en: 'Statue Crown' },
        desc: { 'zh-TW': '每級自動產出 +2 黃金/秒', en: '+2 gold/second per level.' },
        boxLeft: -4,
        boxTop: 6,
      },
      {
        key: 'castleArchidon',
        shortTag: { 'zh-TW': '城弓', en: 'Castle' },
        label: { 'zh-TW': '城堡弓箭手', en: 'Castle Archer' },
        desc: { 'zh-TW': '每級提升 +25% 城堡弓手傷害與數量 (Lv3 火焰箭)', en: '+25% Castle Archidon damage & volley per level (Fire Arrows Lv3).' },
        boxLeft: -4,
        boxTop: 38,
      },
      {
        key: 'statueHealth',
        shortTag: { 'zh-TW': '雕像', en: 'Size' },
        label: { 'zh-TW': '雕像體積與生命', en: 'Statue Size' },
        desc: { 'zh-TW': '每級大幅提升 +100% 雕像最大生命值', en: '+100% hitpoints to Statue per level.' },
        boxLeft: -4,
        boxTop: 70,
      },
    ],
  },
  {
    unit: 'miner',
    title: { 'zh-TW': '礦工', en: 'Miner' },
    tracks: [
      {
        key: 'minerPickaxe',
        shortTag: { 'zh-TW': '鎬', en: 'Pick' },
        label: { 'zh-TW': '礦工十字鎬', en: 'Miner Pick Axe' },
        desc: { 'zh-TW': '每級提升 +20% 採礦速度與揮鎬效率', en: '+20% mining rate per level.' },
        boxLeft: 68,
        boxTop: 4,
      },
      {
        key: 'minerBag',
        shortTag: { 'zh-TW': '袋', en: 'Bag' },
        label: { 'zh-TW': '礦工金礦袋', en: 'Miner Bag' },
        desc: { 'zh-TW': '每級提升 +20% 金礦負重上限 (100 → 120 → 140 → 160)', en: '+20% Miner bag size per level (100 → 160 Gold).' },
        boxLeft: 2,
        boxTop: 46,
      },
    ],
  },
  {
    unit: 'swordwrath',
    title: { 'zh-TW': '劍士', en: 'Swordwrath' },
    tracks: [
      {
        key: 'swordwrathHelmet',
        shortTag: { 'zh-TW': '盔', en: 'Helm' },
        label: { 'zh-TW': '劍士頭盔', en: 'Swordwrath Helmet' },
        desc: { 'zh-TW': '每級 +20% 生命值與 +10% 移動速度', en: '+20% health & +10% footspeed per level.' },
        boxLeft: 2,
        boxTop: 4,
      },
      {
        key: 'swordwrathSword',
        shortTag: { 'zh-TW': '劍', en: 'Sword' },
        label: { 'zh-TW': '劍士利劍', en: 'Swordwrath Sword' },
        desc: { 'zh-TW': '每級提升 +20% 劍士攻擊傷害與連擊威力', en: '+20% Swordwrath damage per level.' },
        boxLeft: 70,
        boxTop: 14,
      },
    ],
  },
  {
    unit: 'archidon',
    title: { 'zh-TW': '弓箭手', en: 'Archidon' },
    tracks: [
      {
        key: 'archidonBow',
        shortTag: { 'zh-TW': '弓', en: 'Bow' },
        label: { 'zh-TW': '弓箭手長弓與箭袋', en: 'Archidon Bow & Quiver' },
        desc: { 'zh-TW': '每級 +20% 弓箭傷害 (Lv3 解鎖熾熱火焰箭!)', en: '+20% Archidon damage per level (Lv3 unlocks Fire Arrows!).' },
        boxLeft: 68,
        boxTop: 8,
      },
    ],
  },
  {
    unit: 'spearton',
    title: { 'zh-TW': '矛士', en: 'Spearton' },
    tracks: [
      {
        key: 'speartonHelmet',
        shortTag: { 'zh-TW': '盔', en: 'Helm' },
        label: { 'zh-TW': '矛士斯巴達頭盔', en: 'Spearton Helmet' },
        desc: { 'zh-TW': '每級大幅提升 +20% 矛士最大生命值', en: '+20% Spearton health per level.' },
        boxLeft: 32,
        boxTop: -4,
      },
      {
        key: 'speartonShield',
        shortTag: { 'zh-TW': '盾', en: 'Shield' },
        label: { 'zh-TW': '矛士大圓盾', en: 'Spearton Shield' },
        desc: { 'zh-TW': '每級 +10% 生命值與 +10% 自動舉盾格擋機率', en: '+10% health & +10% block chance per level.' },
        boxLeft: 0,
        boxTop: 48,
      },
      {
        key: 'speartonSpear',
        shortTag: { 'zh-TW': '矛', en: 'Spear' },
        label: { 'zh-TW': '矛士戰矛', en: 'Spearton Spear' },
        desc: { 'zh-TW': '每級提升 +25% 矛刺與擲矛傷害', en: '+25% Spearton melee & spear throw damage per level.' },
        boxLeft: 72,
        boxTop: 22,
      },
    ],
  },
  {
    unit: 'magikill',
    title: { 'zh-TW': '巫師', en: 'Magikill' },
    tracks: [
      {
        key: 'magikillMinions',
        shortTag: { 'zh-TW': '帽', en: 'Hat' },
        label: { 'zh-TW': '巫師尖帽 (僕從上限)', en: 'Magikill Hat (Minions)' },
        desc: { 'zh-TW': '每級 +1 名召喚僕從上限 (2 → 3 → 4 → 5 名)', en: '+1 max summoned Minions per level (2 → 5).' },
        boxLeft: 2,
        boxTop: 4,
      },
      {
        key: 'magikillStaff',
        shortTag: { 'zh-TW': '杖', en: 'Staff' },
        label: { 'zh-TW': '巫師魔杖 (爆裂法術)', en: 'Magikill Staff' },
        desc: { 'zh-TW': '每級 +15% 爆裂衝擊傷害與眩暈時間', en: '+15% Magikill Blast damage & stun time per level.' },
        boxLeft: 70,
        boxTop: 10,
      },
    ],
  },
  {
    unit: 'giant',
    title: { 'zh-TW': '巨人', en: 'Giant' },
    tracks: [
      {
        key: 'giantGrowth',
        shortTag: { 'zh-TW': '體', en: 'Size' },
        label: { 'zh-TW': '巨人成長', en: 'Giant Growth' },
        desc: { 'zh-TW': '每級 +30% 巨人生命值與體型成長 (1000 → 1900 HP)', en: '+30% Giant health & size per level (1000 → 1900 HP).' },
        boxLeft: 2,
        boxTop: 28,
      },
    ],
  },
];

function armoryTrackIconSVG(key: ArmorySelectionKey): string {
  switch (key) {
    case 'endlessBarricade':
      return `<svg viewBox="0 0 24 24" class="arm-ico-svg"><path d="M3 19h18M5 19V7l2-2 2 2v12M11 19V6l2-2 2 2v13M17 19V7l2-2 2 2v12M4 11h16M4 15h16" stroke="#e0a96d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`;
    case 'statueCrown':
      return `<svg viewBox="0 0 32 32" class="arm-ico-svg"><path d="M4 23L7 10l6 6 3-8 3 8 6-6 3 13z" fill="#ffd836" stroke="#241304" stroke-width="2" stroke-linejoin="round"/><rect x="5" y="23" width="22" height="4" rx="1.5" fill="#e6a817" stroke="#241304" stroke-width="1.8"/></svg>`;
    case 'castleArchidon':
      return `<svg viewBox="0 0 32 32" class="arm-ico-svg"><path d="M10 6C20 9 20 23 10 26" fill="none" stroke="#c88a3c" stroke-width="3" stroke-linecap="round"/><line x1="10" y1="6" x2="10" y2="26" stroke="#f0e6d2" stroke-width="1.5"/><line x1="6" y1="16" x2="26" y2="16" stroke="#fff" stroke-width="2.2"/><polygon points="27,16 21,12.5 21,19.5" fill="#ff5522"/></svg>`;
    case 'statueHealth':
      return `<svg viewBox="0 0 32 32" class="arm-ico-svg"><circle cx="16" cy="9" r="4.5" fill="#d8c8a8" stroke="#241304" stroke-width="1.8"/><path d="M9 26l2-11h10l2 11z" fill="#b7a482" stroke="#241304" stroke-width="1.8"/><rect x="6" y="25" width="20" height="4" rx="1" fill="#8b7d65" stroke="#241304" stroke-width="1.6"/></svg>`;
    case 'minerPickaxe':
      return `<svg viewBox="0 0 32 32" class="arm-ico-svg"><line x1="7" y1="26" x2="21" y2="12" stroke="#b97a3c" stroke-width="3.2" stroke-linecap="round"/><path d="M13 6c6-1 11 4 13 10l-4 1c-2-4-5-6-9-6z" fill="#cfd8e0" stroke="#1e242a" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
    case 'minerBag':
      return `<svg viewBox="0 0 32 32" class="arm-ico-svg"><path d="M11 8l2 4h6l2-4-3 1-2-2-2 2z" fill="#c99552" stroke="#261504" stroke-width="1.6"/><path d="M12 12c-5 2-7 8-5 13 1.5 3 16.5 3 18 0 2-5 0-11-5-13z" fill="#d6a35e" stroke="#261504" stroke-width="1.8"/><circle cx="16" cy="19.5" r="3.6" fill="#ffd92e" stroke="#6b4300" stroke-width="1.3"/></svg>`;
    case 'swordwrathHelmet':
    case 'archidonHelmet':
    case 'speartonHelmet':
      return `<svg viewBox="0 0 32 32" class="arm-ico-svg"><path d="M13 4c5 0 10 3 11 7-4-1-8-1-12 0z" fill="#d9251b" stroke="#220906" stroke-width="1.5"/><path d="M7 22c0-7 4-12 9-12s9 5 9 12v4h-6v-5h-6v5H7z" fill="#d8c362" stroke="#261905" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
    case 'swordwrathSword':
      return `<svg viewBox="0 0 32 32" class="arm-ico-svg"><path d="M25 5l2 2-13 13-3-3z" fill="#e5edf5" stroke="#1d242c" stroke-width="1.8" stroke-linejoin="round"/><line x1="9" y1="16" x2="16" y2="23" stroke="#e0ad2b" stroke-width="3" stroke-linecap="round"/><line x1="7" y1="25" x2="12" y2="20" stroke="#7d4a1e" stroke-width="3.2" stroke-linecap="round"/></svg>`;
    case 'archidonBow':
      return `<svg viewBox="0 0 32 32" class="arm-ico-svg"><path d="M10 5c12 4 12 18 0 22" fill="none" stroke="#c98532" stroke-width="3.2" stroke-linecap="round"/><line x1="10" y1="5" x2="10" y2="27" stroke="#f5ebd6" stroke-width="1.4"/><line x1="6" y1="16" x2="26" y2="16" stroke="#f0d9a8" stroke-width="2.2"/><polygon points="27,16 21,12.5 21,19.5" fill="#e3edf7"/></svg>`;
    case 'speartonShield':
      return `<svg viewBox="0 0 32 32" class="arm-ico-svg"><circle cx="16" cy="16" r="11" fill="#e0b23c" stroke="#291704" stroke-width="2"/><circle cx="16" cy="16" r="7.5" fill="#b8231a" stroke="#ffe169" stroke-width="1.4"/><circle cx="16" cy="16" r="2.6" fill="#ffe478"/></svg>`;
    case 'speartonSpear':
      return `<svg viewBox="0 0 32 32" class="arm-ico-svg"><line x1="6" y1="26" x2="22" y2="10" stroke="#a6692b" stroke-width="2.8" stroke-linecap="round"/><polygon points="27,5 19,8 24,13" fill="#e6eff7" stroke="#1d252e" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
    case 'magikillMinions':
      return `<svg viewBox="0 0 32 32" class="arm-ico-svg"><path d="M6 23l10-18 10 18z" fill="#3a2c7a" stroke="#150e33" stroke-width="1.8" stroke-linejoin="round"/><ellipse cx="16" cy="23.5" rx="12" ry="3.2" fill="#5240a8" stroke="#150e33" stroke-width="1.6"/><path d="M11 19h10" stroke="#ffd836" stroke-width="2.2"/></svg>`;
    case 'magikillStaff':
      return `<svg viewBox="0 0 32 32" class="arm-ico-svg"><line x1="9" y1="27" x2="21" y2="11" stroke="#854f22" stroke-width="3" stroke-linecap="round"/><circle cx="22" cy="9" r="5" fill="#53d8ff" stroke="#142d4c" stroke-width="1.8"/><circle cx="20.5" cy="7.5" r="1.6" fill="#ffffff"/></svg>`;
    case 'giantGrowth':
      return `<svg viewBox="0 0 32 32" class="arm-ico-svg"><path d="M16 5l9 9h-5v13h-8V14H7z" fill="#c855ff" stroke="#240836" stroke-width="2" stroke-linejoin="round"/></svg>`;
    case 'giantClub':
    default:
      return `<svg viewBox="0 0 32 32" class="arm-ico-svg"><path d="M8 25l3-5 8-13c2-2 6 0 6 3l-9 12-4 5z" fill="#8f5b28" stroke="#241305" stroke-width="1.9" stroke-linejoin="round"/><circle cx="21" cy="10" r="1.4" fill="#d9e2ea"/><circle cx="17" cy="14" r="1.4" fill="#d9e2ea"/></svg>`;
  }
}

// 1:1 OFFICIAL INTERACTIVE STONE-PEDESTAL ARMORY
export function renderArmoryHTML(
  save: GlobalSaveData,
  target: 'campaign' | 'endless' | 'tournament',
  selectedKey: ArmorySelectionKey = 'minerPickaxe',
  lastUpgradedKey: ArmorySelectionKey | null = null,
  readyNav: 'campaign_map' | 'endless_hub' | 'endless_launch' | 'tournament_hub' | 'tournament_launch' = 'campaign_map'
): string {
  const lang = save.language;
  const es = save.endlessSave;
  const holder =
    target === 'campaign'
      ? saveManager.activeSlot
      : target === 'endless'
      ? es
      : save.tournamentState;
  const unlocked =
    target === 'campaign' ? saveManager.activeSlot.unlockedUnits : ORDER_UNIT_LIST;

  // Find selected track & group
  let selGroup = ARMORY_GROUPS[1];
  let selTrack: ArmoryTrack = selGroup.tracks[0];
  if (target === 'endless' && selectedKey === 'endlessBarricade') {
    selGroup = ARMORY_GROUPS[0];
    selTrack = ENDLESS_BARRICADE_TRACK;
  } else {
    for (const g of ARMORY_GROUPS) {
      const f = g.tracks.find((tr) => tr.key === selectedKey);
      if (f) {
        selGroup = g;
        selTrack = f;
        break;
      }
    }
  }
  const isBarricadeSel = selTrack.key === 'endlessBarricade';
  const selLocked = selGroup.unit !== 'statue' && !unlocked.includes(selGroup.unit);
  const selLv = isBarricadeSel
    ? es.barricadeActiveTonight
      ? 1
      : 0
    : holder.upgrades[selTrack.key as keyof ArmoryUpgrades];
  const selMaxLv = isBarricadeSel ? 1 : 3;
  const selCanBuy = !selLocked && selLv < selMaxLv && holder.upgradePoints > 0;
  const selCanMax = !isBarricadeSel && !selLocked && selLv < 2 && holder.upgradePoints >= 2;
  const selCanUndo = !isBarricadeSel && !selLocked && selLv > 0;

  const renderHotspot = (tr: ArmoryTrack, isLocked: boolean) => {
    const isBar = tr.key === 'endlessBarricade';
    const lv = isBar
      ? es.barricadeActiveTonight
        ? 1
        : 0
      : holder.upgrades[tr.key as keyof ArmoryUpgrades];
    const maxLv = isBar ? 1 : 3;
    const isSel = tr.key === selTrack.key;
    const isFlash = tr.key === lastUpgradedKey;
    const canUp = !isLocked && lv < maxLv && holder.upgradePoints > 0;
    const pips = isBar
      ? `<span class="arm-box-pip ${lv > 0 ? 'on' : ''}"></span>`
      : [0, 1, 2]
          .map((i) => `<span class="arm-box-pip ${i < lv ? 'on' : ''}"></span>`)
          .join('');
    return `
      <button
        type="button"
        class="swl-arm-hotspot ${isSel ? 'selected' : ''} ${lv >= maxLv ? 'maxed' : ''} ${isLocked ? 'locked' : ''} ${isFlash ? 'just-upgraded' : ''}"
        style="left:${tr.boxLeft}%; top:${tr.boxTop}%;"
        data-select-upgrade="${tr.key}"
        data-upgrade-target="${target}"
        title="${t(tr.label, lang)} (${isBar ? (lv > 0 ? 'ACTIVE' : '1 PT') : `Lv ${lv}/3`})${isSel && canUp ? (lang === 'zh-TW' ? ' — 再次點擊直接升級' : ' — Tap again to upgrade') : ''}"
      >
        ${canUp ? `<img src="${ASSETS.ui.upgradePoint}" class="arm-up-badge" alt="+" />` : ''}
        <span class="arm-box-ico">${armoryTrackIconSVG(tr.key)}</span>
        <span class="arm-box-tag">${t(tr.shortTag, lang)}</span>
        <span class="arm-box-pips">${pips}</span>
      </button>
    `;
  };

  const statueGroup = ARMORY_GROUPS[0];
  const unitGroups = ARMORY_GROUPS.slice(1);

  const statueTracks =
    target === 'endless'
      ? [...statueGroup.tracks, ENDLESS_BARRICADE_TRACK]
      : statueGroup.tracks;
  const statueHotspots = statueTracks.map((tr) => renderHotspot(tr, false)).join('');

  // Exact per-part tier lookup so upgrading 1 part NEVER alters any other part's visual model!
  const getUnitPartTiers = (u: OrderUnitType): { w: number; a: number; s: number } => {
    const up = holder.upgrades;
    switch (u) {
      case 'miner':
        return { w: up.minerPickaxe, a: up.minerBag, s: 0 };
      case 'swordwrath':
        return { w: up.swordwrathSword, a: up.swordwrathHelmet, s: 0 };
      case 'archidon':
        return { w: up.archidonBow, a: 0, s: 0 };
      case 'spearton':
        return { w: up.speartonSpear, a: up.speartonHelmet, s: up.speartonShield };
      case 'magikill':
        return { w: up.magikillStaff, a: up.magikillMinions, s: 0 };
      case 'giant':
        return { w: 0, a: up.giantGrowth, s: 0 };
    }
  };

  const pedestalsHtml = unitGroups
    .map((grp) => {
      const unitType = grp.unit as OrderUnitType;
      const isLocked = !unlocked.includes(unitType);
      const pt = getUnitPartTiers(unitType);
      const hasFlash = grp.tracks.some((tr) => tr.key === lastUpgradedKey);
      const hotspots = grp.tracks.map((tr) => renderHotspot(tr, isLocked)).join('');
      const isGiant = unitType === 'giant';
      return `
        <div class="swl-arm-pedestal ${isLocked ? 'is-locked' : ''} ${selGroup.unit === grp.unit ? 'is-active-unit' : ''} ${hasFlash ? 'pedestal-pop' : ''}">
          <div class="swl-arm-unit-stage">
            <canvas
              class="skin-preview-canvas swl-arm-unit-canvas ${isGiant ? 'is-giant' : ''}"
              data-unit="${unitType}"
              data-skin="${save.equippedSkins[unitType]}"
              data-weapon-tier="${pt.w}"
              data-armor-tier="${pt.a}"
              data-shield-tier="${pt.s}"
              width="${isGiant ? 168 : 148}"
              height="${isGiant ? 188 : 170}"
            ></canvas>
            ${hotspots}
            ${isLocked ? `<div class="arm-lock-pill">🔒</div>` : ''}
          </div>
          <div class="swl-stone-slab">
            <span>${t(grp.title, lang)}</span>
          </div>
        </div>
      `;
    })
    .join('');

  const detailPips = isBarricadeSel
    ? `<span class="pip ${selLv > 0 ? 'filled' : ''}"></span>`
    : [0, 1, 2]
        .map((i) => `<span class="pip ${i < selLv ? 'filled' : ''}"></span>`)
        .join('');

  const nextMut = ENDLESS_MUTATORS[getEndlessNightMutator(es.night)];
  const bStacks = countBlessingStacks(es.blessings);
  const bChipsHtml = Object.entries(bStacks)
    .map(([id, cnt]) => {
      const b = ENDLESS_BLESSINGS[id as EndlessBlessingId];
      if (!b) return '';
      return `<span class="swl-blessing-chip" title="${b.name[lang]}: ${b.desc[lang]}" style="border-color:${b.color};">${b.icon}${cnt > 1 ? `×${cnt}` : ''}</span>`;
    })
    .join('');

  const aScale = getEndlessAlliedScalingMult(es.night, es.veteranRank || 0, bStacks);
  const vetBonusPct = Math.round((aScale.dmgMult - 1) * 100);
  const endlessStatusBarHtml =
    target === 'endless'
      ? `
        <div class="swl-endless-armory-pill">
          <span class="eap-night">Night ${es.night} · ${es.difficulty.toUpperCase()}</span>
          <span class="swl-endless-mut-chip" style="border-color:${nextMut.accent}; color:${nextMut.accent};" title="${nextMut.riskText[lang]}｜${nextMut.rewardText[lang]}">${nextMut.icon} ${nextMut.name[lang]}</span>
          <span>🪙 ${es.gold}</span>
          <span>🗿 ${es.statueHp}</span>
          <span>👥 ${es.survivingArmy.length}</span>
          ${vetBonusPct > 0 ? `<span class="swl-vet-chip" title="${lang === 'zh-TW' ? '黎明淬鍊／老兵階級／神恩疊加增幅' : 'Dawn Temper + Veteran + Blessing scaling'}">🎖️ +${vetBonusPct}%</span>` : ''}
          ${es.barricadeActiveTonight ? `<span class="eap-wall-on">🪵 ${lang === 'zh-TW' ? '路障已備' : 'Wall Ready'}</span>` : ''}
          ${es.silverCoatingTonight ? `<span class="swl-buff-chip">🥈 ${lang === 'zh-TW' ? '白銀' : 'Silver'}</span>` : ''}
          ${es.griffonTonight ? `<span class="swl-buff-chip">🦁 ${lang === 'zh-TW' ? '獅鷲' : 'Griffon'}</span>` : ''}
          ${bChipsHtml}
          <button type="button" class="swl-warcamp-open-btn" id="btn-toggle-war-camp">🏕️ ${lang === 'zh-TW' ? '軍需支援' : 'War Camp'}</button>
        </div>
      `
      : '';

  return `
    <div class="swl-armory-stage ${target === 'endless' ? 'is-endless-armory' : ''}">
      ${endlessStatusBarHtml}
      <!-- UPPER HALF: Statue + Upgrade Boxes (left) & Hanging Wooden Detail Board (right) -->
      <div class="swl-armory-upper">
        <div class="swl-armory-statue-zone">
          <div class="swl-arm-statue-hotspots">${statueHotspots}</div>
          <div class="swl-arm-statue-figure">
            <canvas
              class="statue-preview-canvas swl-arm-statue-canvas"
              data-model="${save.equippedStatueModel}"
              data-tex="${save.equippedStatueTexture}"
              data-crown="${holder.upgrades.statueCrown}"
              data-health="${holder.upgrades.statueHealth}"
              width="160"
              height="200"
            ></canvas>
            <div class="swl-stone-slab statue-slab">${t(statueGroup.title, lang)}</div>
          </div>
        </div>

        <!-- 1:1 OFFICIAL STICK WAR: LEGACY HANGING WOODEN ARMORY BOARD -->
        <div class="swl-armory-board-col">
          <div class="swl-native-armory-board ${lastUpgradedKey === selTrack.key ? 'plank-flash' : ''}">
            <div class="swl-board-ring ring-l" aria-hidden="true"></div>
            <div class="swl-board-ring ring-r" aria-hidden="true"></div>

            <!-- Top Plank: Info scroll badge + Upgrade Points + Big Red READY button -->
            <div class="swl-nab-top-row">
              <div class="swl-nab-info-badge" title="${lang === 'zh-TW' ? '點擊兵種旁槽位選擇升級項目' : 'Select any upgrade slot beside a unit'}">
                <span class="swl-nab-info-i">i</span>
              </div>
              <div class="swl-nab-points-box" title="${lang === 'zh-TW' ? '可用升級點數' : 'Available Upgrade Points'}">
                <img src="${ASSETS.ui.upgradePoint}" class="swl-nab-up-ico" alt="+" />
                <span class="swl-nab-points-num">${holder.upgradePoints}</span>
              </div>
              <button
                type="button"
                class="swl-nab-btn swl-nab-ready"
                data-nav="${readyNav}"
                title="${readyNav === 'tournament_launch' ? (lang === 'zh-TW' ? '就緒並開打！' : 'Ready — Start Match!') : readyNav === 'endless_launch' ? (lang === 'zh-TW' ? '就緒並進入下一夜！' : 'Ready — Next Night!') : (lang === 'zh-TW' ? '準備完成' : 'Ready')}"
              >
                ${lang === 'zh-TW' ? '就緒' : 'READY'}
              </button>
            </div>

            <!-- Middle Recessed Dark-Brown Wooden Info Panel -->
            <div class="swl-nab-body-panel">
              <div class="swl-ap-info-head">
                <div class="arm-detail-head-left">
                  <div class="arm-detail-ico-box swl-ap-ico-box">${armoryTrackIconSVG(selTrack.key)}</div>
                  <div style="min-width:0;">
                    <div class="arm-detail-unit">${t(selGroup.title, lang)}</div>
                    <h3 class="arm-detail-title swl-ap-title">${t(selTrack.label, lang)}</h3>
                  </div>
                </div>
                <div class="arm-detail-lv">${
                  isBarricadeSel
                    ? selLv > 0
                      ? lang === 'zh-TW'
                        ? '本夜已備'
                        : 'ACTIVE'
                      : lang === 'zh-TW'
                      ? '花費 1 點'
                      : '1 PT'
                    : selLv < 3
                    ? `Lv ${selLv} → ${selLv + 1}`
                    : 'MAX'
                }</div>
              </div>
              <p class="arm-detail-desc swl-ap-desc">${t(selTrack.desc, lang)}</p>
              <div class="swl-ap-info-foot">
                <div class="upgrade-pips">${detailPips}</div>
                <div class="swl-ap-mini-actions">
                  ${
                    selCanUndo
                      ? `<button type="button" class="swl-ap-mini-btn" data-downgrade-key="${selTrack.key}" data-upgrade-target="${target}" title="${lang === 'zh-TW' ? '退回 1 點' : 'Refund 1 point'}">-1</button>`
                      : ''
                  }
                  ${
                    selCanMax
                      ? `<button type="button" class="swl-ap-mini-btn gold" data-max-upgrade-key="${selTrack.key}" data-upgrade-target="${target}">MAX</button>`
                      : ''
                  }
                  <button type="button" class="swl-ap-mini-btn" id="btn-refund-upgrades" data-upgrade-target="${target}" title="${t(UI_TEXT.resetPoints, lang)}">↺ ${lang === 'zh-TW' ? '重置' : 'Reset'}</button>
                </div>
              </div>
            </div>

            <!-- Bottom Row: Orange SHOP + Yellow SKINS + Green UPGRADE -->
            <div class="swl-nab-foot-row">
              <div class="swl-nab-foot-left">
                <button type="button" class="swl-nab-btn swl-nab-shop" data-nav="shop">
                  ${lang === 'zh-TW' ? '商店' : 'SHOP'}
                </button>
                <button type="button" class="swl-nab-btn swl-nab-skins" data-nav="skins">
                  ${lang === 'zh-TW' ? '造型' : 'SKINS'}
                </button>
              </div>
              <button
                type="button"
                class="swl-nab-btn swl-nab-upgrade ${selCanBuy ? 'can-buy' : 'is-disabled'}"
                data-upgrade-key="${selTrack.key}"
                data-upgrade-target="${target}"
                ${selCanBuy ? '' : 'disabled'}
              >
                ${
                  selLocked
                    ? `🔒 ${lang === 'zh-TW' ? '未解鎖' : 'LOCKED'}`
                    : selLv >= selMaxLv
                    ? isBarricadeSel
                      ? `✓ ${lang === 'zh-TW' ? '已啟用' : 'ACTIVE'}`
                      : 'MAX'
                    : lang === 'zh-TW'
                    ? '升級'
                    : 'UPGRADE'
                }
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- BOTTOM ROW: 6 Official Stone Pedestals standing on emerald hill (exact SWL_Armory_Official.png!) -->
      <div class="swl-armory-pedestals-row">
        ${pedestalsHtml}
      </div>
    </div>
  `;
}

// 1:1 OFFICIAL SKINS MENU (exact match to SkinMenuSWL.png: Army Parade on green hill + Double-Decker Wooden Cabinet Showcase & Horizontal 10-Skin Carousel!)
export function renderSkinsHTML(
  save: GlobalSaveData,
  activeTab: 'units' | 'statues',
  selectedUnit: OrderUnitType,
  previewSkinId?: SkinId
): string {
  const lang = save.language;
  const fullSet = saveManager.getMatchingFullSetSkin();
  const activeSkin: SkinId = previewSkinId || save.equippedSkins[selectedUnit] || 'classic';

  // Live Interactive Army Parade on Green Hill (Statue + 6 Order Units side by side!)
  const paradeHTML = `
    <div class="swl-parade-stage">
      <button class="swl-parade-slot ${activeTab === 'statues' ? 'selected' : ''}" data-skins-tab="statues" type="button">
        <canvas class="statue-preview-canvas" data-model="${save.equippedStatueModel}" data-tex="${save.equippedStatueTexture}" width="114" height="134"></canvas>
        <span class="swl-parade-lbl">${lang === 'zh-TW' ? '雕像' : 'STATUE'}</span>
      </button>
      ${ORDER_UNIT_LIST.map((u) => {
        const isSel = activeTab === 'units' && u === selectedUnit;
        const cw = u === 'giant' ? 120 : u === 'miner' ? 94 : 86;
        const ch = u === 'giant' ? 132 : 114;
        const dispSkin = isSel ? activeSkin : save.equippedSkins[u];
        return `
          <button class="swl-parade-slot ${isSel ? 'selected' : ''}" data-skin-unit="${u}" type="button">
            <canvas class="skin-preview-canvas" data-unit="${u}" data-skin="${dispSkin}" data-tier="3" data-selected="${isSel ? '1' : '0'}" width="${cw}" height="${ch}"></canvas>
            <span class="swl-parade-lbl">${t(UNIT_STATS[u].name, lang)}</span>
          </button>
        `;
      }).join('')}
    </div>
  `;

  if (activeTab === 'units') {
    const cfg = SKINS[activeSkin];
    const owned = save.ownedSkins[selectedUnit].includes(activeSkin);
    const eq = save.equippedSkins[selectedUnit] === activeSkin;
    const canBuy = save.gems >= cfg.cost;
    const descText =
      activeSkin === 'classic' && selectedUnit !== 'swordwrath'
        ? lang === 'zh-TW'
          ? '秩序帝國經典制式外觀，攻防均衡。'
          : 'The classic Order unit look'
        : t(cfg.description, lang);

    const carouselItems = SKIN_LIST.map((sid) => {
      const scfg = SKINS[sid];
      const sOwned = save.ownedSkins[selectedUnit].includes(sid);
      const sEq = save.equippedSkins[selectedUnit] === sid;
      const isPrev = sid === activeSkin;
      return `
        <button type="button" class="swl-skin-thumb-slot ${isPrev ? 'previewing' : ''} ${sEq ? 'is-eq' : ''}" data-preview-skin="${sid}">
          <img src="${ASSETS.skins[sid]}" alt="${t(scfg.name, lang)}" class="swl-skin-thumb-img" />
          ${
            sOwned
              ? `<span class="swl-skin-check-box ${sEq ? 'checked' : ''}">${sEq ? '✓' : ''}</span>`
              : `<span class="swl-skin-price-tag"><img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" />${scfg.cost}</span>`
          }
        </button>
      `;
    }).join('');

    return `
      <div class="swl-skins-cabinet-wrap">
        ${paradeHTML}

        <!-- Exact Official Double-Decker Wooden Cabinet (SkinMenuSWL.png!) -->
        <div class="swl-wooden-cabinet">
          <!-- UPPER BAY: Unit Title/Emblem | Official Skin Showcase Card | Name + Green Perk + Equip/Buy -->
          <div class="swl-cabinet-upper-bay">
            <div class="swl-cab-unit-col">
              <div class="swl-cab-unit-name">${t(UNIT_STATS[selectedUnit].name, lang).toUpperCase()}</div>
              <canvas class="skin-preview-canvas swl-cab-mini-emblem" data-unit="${selectedUnit}" data-skin="${activeSkin}" data-tier="3" width="76" height="84"></canvas>
              <button class="swl-btn-sm swl-btn-wood" data-skins-tab="statues" style="font-size:12px;">🗿 ${lang === 'zh-TW' ? '雕像皮膚' : 'Statues'}</button>
            </div>

            <div class="swl-cab-art-frame">
              <img src="${ASSETS.skins[activeSkin]}" alt="${t(cfg.name, lang)}" class="swl-cab-art-img" />
            </div>

            <div class="swl-cab-info-col">
              <div class="swl-cab-title-row">
                <h2 class="swl-cab-skin-title" style="color:${cfg.accentColor};">${t(cfg.name, lang)}</h2>
                ${fullSet ? `<span class="swl-pill-gold" style="font-size:11px; padding:2px 8px;">✨ ${t(UI_TEXT.fullSetActive, lang)}</span>` : ''}
              </div>
              <div class="swl-cab-perk-line">+ ${descText}</div>
              <div class="swl-cab-actions">
                ${
                  owned
                    ? `<button class="${eq ? 'swl-btn-green' : 'swl-btn-gold'}" data-buy-skin="${activeSkin}" data-for-unit="${selectedUnit}">
                         ${eq ? `✓ ${t(UI_TEXT.equipped, lang)}` : t(UI_TEXT.equip, lang)}
                       </button>
                       <button class="swl-btn-blue swl-btn-sm" data-equip-all-skin="${activeSkin}">${t(UI_TEXT.equipAll, lang)}</button>`
                    : `<button class="swl-btn-purple" data-buy-skin="${activeSkin}" data-for-unit="${selectedUnit}" ${canBuy ? '' : 'disabled'}>
                         <img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" /> ${cfg.cost} · ${t(UI_TEXT.buy, lang)}
                       </button>`
                }
              </div>
            </div>
          </div>

          <!-- LOWER BAY: Recessed Wooden Horizontal 10-Skin Carousel Shelf -->
          <div class="swl-cabinet-shelf-bay">
            <div class="swl-skin-carousel-track">
              ${carouselItems}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // STATUE SKINS VIEW inside the same Wooden Cabinet!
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

// 1:1 OFFICIAL SPELLS SHOP & MERCHANT CHEST TENT (exact match to SWL_Order_Spells.png & Stick-war-legacy-shop.png!)
export function renderShopHTML(
  save: GlobalSaveData,
  shopTab: 'spells' | 'chests' = 'spells',
  spellPage: 'order' | 'chaos' = 'order',
  selectedSpellId?: SpellId
): string {
  const lang = save.language;

  if (shopTab === 'chests') {
    const pct = Math.min(100, (save.stars / 5) * 100);
    return `
      <div class="swl-chest-tent-full">
        <img src="${ASSETS.ui.chestTent}" alt="Merchant Chest Tent" class="swl-chest-tent-bg" />
        <div class="swl-chest-tent-overlay-foot">
          <div class="swl-official-star-bar">
            <div class="swl-star-bar-left">
              <div class="swl-star-bar-txt">
                <span>${lang === 'zh-TW' ? '獲勝累積星星' : 'WIN GAMES TO EARN STARS'}</span>
                <strong>${save.stars}/5</strong>
              </div>
              <div class="swl-star-bar-rail">
                <span class="swl-star-glyph">★</span>
                <div class="swl-star-rail-track">
                  <div class="swl-star-rail-fill" style="width:${pct}%;"></div>
                </div>
              </div>
            </div>
            <img src="${ASSETS.ui.chestIcon}" class="swl-star-chest-ico" alt="Chest" />
          </div>

          <div class="swl-chest-open-group">
            <button class="swl-official-open-chest-btn" id="btn-open-chest" ${save.chestsAvailable > 0 ? '' : 'disabled'}>
              <span class="swl-chest-count-pill">${save.chestsAvailable}</span>
              <span>${t(UI_TEXT.openChest, lang)}</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  const pageSpells = SPELL_LIST.filter((id) => SPELLS[id].category === spellPage);
  const activeSpell: SpellId =
    selectedSpellId && SPELLS[selectedSpellId]?.category === spellPage
      ? selectedSpellId
      : pageSpells[0];
  const spObj = SPELLS[activeSpell];
  const spOwned = save.spellInventory[activeSpell] || 0;
  const spCanBuy = save.gems >= spObj.cost;

  const renderCounterOrb = (id: SpellId) => {
    const sp = SPELLS[id];
    const count = save.spellInventory[id] || 0;
    const isSel = id === activeSpell;
    return `
      <button type="button" class="swl-counter-orb-btn ${isSel ? 'selected' : ''}" data-select-spell="${id}" title="${t(sp.name, lang)}">
        <span class="swl-counter-qty-tag">${count}</span>
        <div class="swl-counter-orb-shell">
          <div class="swl-counter-crystal ${spellPage}">
            <img src="${ASSETS.spells[id]}" alt="${t(sp.name, lang)}" class="swl-counter-orb-img" />
          </div>
          <div class="swl-counter-bowl"></div>
        </div>
        <span class="swl-counter-price-tag">
          <img src="${ASSETS.ui.gemIcon}" class="swl-counter-gem-ico" alt="" />
          <span>${sp.cost}</span>
        </span>
      </button>
    `;
  };

  const splitIdx = Math.ceil(pageSpells.length / 2);
  const topRowOrbs = pageSpells.slice(0, splitIdx).map(renderCounterOrb).join('');
  const botRowOrbs = pageSpells.slice(splitIdx).map(renderCounterOrb).join('');

  return `
    <div class="swl-spells-storefront swl-official-shop ${spellPage}">
      <div class="swl-storefront-backdrop" style="background-image:url('${spellPage === 'order' ? ASSETS.ui.orderSpellsShop : ASSETS.ui.chaosSpellsShop}');"></div>
      <div class="swl-official-shop-stage">
        <!-- Left/Center Counter: 2 Staggered Rows of Cyan Crystal Orbs + Big Green Page Flip Arrow -->
        <div class="swl-shop-counter-area">
          <div class="swl-shop-orb-row row-back">${topRowOrbs}</div>
          <div class="swl-shop-orb-row row-front">${botRowOrbs}</div>
          <button
            type="button"
            class="swl-shop-green-circle-arrow"
            data-shop-page="${spellPage === 'order' ? 'chaos' : 'order'}"
            title="${lang === 'zh-TW' ? (spellPage === 'order' ? '切換至混沌咒語' : '切換至秩序咒語') : (spellPage === 'order' ? 'Chaos Spells' : 'Order Spells')}"
          >
            <span>${spellPage === 'order' ? '❯' : '❮'}</span>
          </button>
        </div>

        <!-- Bottom-Right: Official Torn Cream Parchment Scroll Detail Card -->
        <div class="swl-shop-parchment-card">
          <div class="swl-parchment-head">
            <h3 class="swl-parchment-title">${t(spObj.name, lang)}</h3>
            <span class="swl-parchment-owned">${lang === 'zh-TW' ? '持有' : 'Owned'}: ${spOwned}</span>
          </div>
          <div class="swl-parchment-body">
            <img src="${ASSETS.spells[activeSpell]}" class="swl-parchment-icon" alt="${t(spObj.name, lang)}" />
            <p class="swl-parchment-desc">${t(spObj.description, lang)}</p>
          </div>
          <div class="swl-parchment-actions">
            <button type="button" class="swl-parchment-buy-btn" data-buy-spell="${activeSpell}" data-qty="1" ${spCanBuy ? '' : 'disabled'}>
              <span class="swl-parchment-buy-lbl">${t(UI_TEXT.buy, lang)}</span>
              <span class="swl-parchment-buy-price">
                <img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" alt="" />
                <span>${spObj.cost}</span>
              </span>
            </button>
            <button type="button" class="swl-parchment-buy-x3" data-buy-spell="${activeSpell}" data-qty="3" ${save.gems >= spObj.cost * 3 ? '' : 'disabled'}>
              ×3
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

// 1:1 OFFICIAL ENDLESS DEADS HUB (exact match to Endless_Deads_2020.png!)
export function renderEndlessHubHTML(
  save: GlobalSaveData,
  selectedArmoryKey: ArmorySelectionKey = 'minerPickaxe',
  lastUpgradedKey: ArmorySelectionKey | null = null,
  warCampOpen = false
): string {
  const lang = save.language;
  const es = save.endlessSave;
  const best = save.endlessBestNight;
  const bestOverall = Math.max(best.normal, best.hard, best.insane);

  if (!es.active) {
    return `
      <div class="swl-endless-stage">
        <div class="swl-endless-hero-header">
          <div class="swl-endless-title-block">
            <h1 class="swl-endless-big-title">${lang === 'zh-TW' ? '無盡殭屍' : 'Endless Deads'}</h1>
            <div class="swl-endless-stat-line">${lang === 'zh-TW' ? '累計擊殺殭屍：' : 'Total Deads Killed: '}<strong>${save.endlessKills || 0}</strong></div>
            <div class="swl-endless-stat-line">${lang === 'zh-TW' ? '個人最高紀錄：' : 'Personal Best: '}<strong>${bestOverall} ${lang === 'zh-TW' ? '夜' : 'Nights'}</strong></div>
          </div>
        </div>

        <div class="swl-endless-bottom-dock">
          <div class="swl-endless-records-col">
            <div class="swl-endless-records-title">${lang === 'zh-TW' ? '各難度最佳存活夜數' : 'Best Survival Records'}</div>
            <div class="swl-endless-rec-row"><span>${t(UI_TEXT.normal, lang)}</span><strong>Night ${best.normal}</strong></div>
            <div class="swl-endless-rec-row"><span>${t(UI_TEXT.hard, lang)}</span><strong>Night ${best.hard}</strong></div>
            <div class="swl-endless-rec-row"><span>${t(UI_TEXT.insane, lang)}</span><strong>Night ${best.insane}</strong></div>
          </div>

          <div class="swl-endless-launch-col">
            <div class="swl-diff-row compact-diff">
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
      </div>
    `;
  }

  // 1:1 Official Stick War: Legacy Endless Deads Between-Nights Armory!
  // Clicking the big red READY button launches the next Night directly.
  const pendingChoices = es.pendingBlessingChoices || [];
  const ownedStacks = countBlessingStacks(es.blessings);
  const blessingModalHtml =
    pendingChoices.length > 0
      ? `
        <div class="modal-backdrop" id="blessing-picker-backdrop">
          <div class="swl-wood-modal swl-blessing-modal">
            <h2 style="font-family:var(--font-display); color:#ffe866; text-shadow:0 2px 4px #000; margin-bottom:6px;">
              ✨ ${lang === 'zh-TW' ? '黎明神恩 — 擇一強化' : 'Dawn Blessing — Choose One'}
            </h2>
            <p style="font-size:13px; color:#eedcb5; margin:0;">
              ${lang === 'zh-TW' ? '恭喜守住暗夜！選擇一項永久陪伴本局無盡挑戰的強化神恩：' : 'Night survived! Pick a blessing to empower the rest of this Endless run:'}
            </p>
            <div class="swl-blessing-grid">
              ${pendingChoices
                .map((bid) => {
                  const b = ENDLESS_BLESSINGS[bid as EndlessBlessingId];
                  if (!b) return '';
                  const st = ownedStacks[bid] || 0;
                  return `
                    <button type="button" class="swl-blessing-card" data-pick-blessing="${b.id}" style="border-color:${b.color};">
                      <span class="swl-blessing-card-ico">${b.icon}</span>
                      <strong class="swl-blessing-card-name" style="color:${b.color};">${b.name[lang]}${st > 0 ? ` (${st + 1})` : ''}</strong>
                      <span class="swl-blessing-card-desc">${b.desc[lang]}</span>
                    </button>
                  `;
                })
                .join('')}
            </div>
          </div>
        </div>
      `
      : '';
  const maxStatueHp = saveManager.getEndlessStatueMaxHp();
  const aScale = getEndlessAlliedScalingMult(es.night, es.veteranRank || 0, ownedStacks);
  const warCampModalHtml =
    warCampOpen && pendingChoices.length === 0
      ? `
        <div class="modal-backdrop" id="war-camp-backdrop">
          <div class="swl-wood-modal swl-warcamp-modal">
            <div class="swl-warcamp-head">
              <h2>🏕️ ${lang === 'zh-TW' ? '遠征軍需站 — 夜間戰略支援' : 'War Camp — Tactical Aid'}</h2>
              <button type="button" class="swl-warcamp-close" id="btn-close-war-camp" aria-label="Close">✕</button>
            </div>
            <div class="swl-warcamp-bal">
              <span>🪙 <strong>${es.gold}</strong></span>
              <span>⬆️ <strong>${es.upgradePoints}</strong> ${lang === 'zh-TW' ? '強化點' : 'Pts'}</span>
              <span>🗿 <strong>${es.statueHp}</strong>/${maxStatueHp}</span>
              <span>🎖️ ${lang === 'zh-TW' ? `老兵 Lv.${es.veteranRank || 0}（全軍傷害 +${Math.round((aScale.dmgMult - 1) * 100)}%）` : `Veteran Lv.${es.veteranRank || 0} (+${Math.round((aScale.dmgMult - 1) * 100)}% DMG)`}</span>
            </div>
            <div class="swl-warcamp-grid">
              ${ENDLESS_CAMP_LIST.map((cid) => {
                const c = ENDLESS_CAMP_CONTRACTS[cid];
                const locked = Boolean(c.minNight && es.night < c.minNight);
                const owned =
                  (cid === 'silver_coating' && Boolean(es.silverCoatingTonight)) ||
                  (cid === 'summon_griffon' && Boolean(es.griffonTonight)) ||
                  (cid === 'field_spell' && Boolean(es.fieldSpellBoughtTonight));
                const fullHp = cid === 'repair_statue' && es.statueHp >= maxStatueHp;
                const canAfford = c.currency === 'gold' ? es.gold >= c.cost : es.upgradePoints >= c.cost;
                const disabled = locked || owned || fullHp || !canAfford;
                const costTxt = c.currency === 'gold' ? `🪙 ${c.cost}` : `⬆️ ${c.cost} ${lang === 'zh-TW' ? '點' : 'Pt'}`;
                const statusTxt = locked
                  ? lang === 'zh-TW'
                    ? `第 ${c.minNight} 夜解鎖`
                    : `Night ${c.minNight}+`
                  : owned
                  ? lang === 'zh-TW'
                    ? '✓ 已備妥'
                    : '✓ Ready'
                  : fullHp
                  ? lang === 'zh-TW'
                    ? '生命已滿'
                    : 'Full HP'
                  : costTxt;
                return `
                  <button type="button" class="swl-warcamp-card ${owned ? 'is-ready' : ''}" data-buy-camp="${c.id}" style="border-color:${c.accent};" ${disabled ? 'disabled' : ''}>
                    <span class="swl-warcamp-ico">${c.icon}</span>
                    <div class="swl-warcamp-info">
                      <strong style="color:${c.accent};">${c.name[lang]}</strong>
                      <span>${c.desc[lang]}</span>
                    </div>
                    <span class="swl-warcamp-price">${statusTxt}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `
      : '';
  return renderArmoryHTML(save, 'endless', selectedArmoryKey, lastUpgradedKey, 'endless_launch') + blessingModalHtml + warCampModalHtml;
}

// 1:1 OFFICIAL CROWN OF INAMORTA TOURNAMENT (6 Official Avatars + 24 Contestants 1★-10★ + 5 Official Rule Sets + Crown Ceremony!)
export function renderTournamentHTML(
  save: GlobalSaveData,
  selectedContestantId?: string,
  _selectedArmoryKey: ArmorySelectionKey = 'minerPickaxe',
  selectedAvatarId: TournamentAvatarId = 'miner'
): string {
  const lang = save.language;
  const ts = save.tournamentState;

  // Crown Victory Ceremony Modal!
  const ceremonyModal = ts.justWonCrown
    ? (() => {
        const crownImg =
          ts.justWonCrown === 'insane'
            ? ASSETS.ui.crownInsane
            : ts.justWonCrown === 'hard'
            ? ASSETS.ui.crownHard
            : ASSETS.ui.crownNormal;
        const crownLabel =
          ts.justWonCrown === 'insane'
            ? lang === 'zh-TW'
              ? '紫寶石瘋狂皇冠'
              : 'INSANE PURPLE CROWN'
            : ts.justWonCrown === 'hard'
            ? lang === 'zh-TW'
              ? '紅寶石困難皇冠'
              : 'HARD RED CROWN'
            : lang === 'zh-TW'
            ? '藍寶石普通皇冠'
            : 'NORMAL BLUE CROWN';
        return `
          <div class="modal-backdrop" id="coi-ceremony-backdrop">
            <div class="coi-ceremony-modal">
              <div class="coi-ceremony-rays"></div>
              <img src="${crownImg}" alt="Crown of Inamorta" class="coi-ceremony-crown" />
              <div class="coi-ceremony-kicker">${lang === 'zh-TW' ? '伊納莫塔新王登基！' : 'HAIL THE CHAMPION OF INAMORTA!'}</div>
              <h2 class="coi-ceremony-title">${crownLabel}</h2>
              <p class="coi-ceremony-desc">
                ${
                  lang === 'zh-TW'
                    ? '你已擊敗全部 4 輪對手，贏得伊納莫塔皇冠、1 個戰利品寶箱，並解鎖下一個錦標賽化身！'
                    : 'You conquered all 4 rounds to claim the Crown of Inamorta, +1 Reward Chest, and unlocked the next Tournament Avatar!'
                }
              </p>
              <button class="swl-btn-gold" id="btn-close-coi-ceremony" style="min-width:190px; font-size:18px;">
                👑 ${lang === 'zh-TW' ? '領取皇冠' : 'CLAIM CROWN'}
              </button>
            </div>
          </div>
        `;
      })()
    : '';

  if (!ts.active) {
    const activeCont =
      TOURNAMENT_CONTESTANTS.find((c) => c.id === selectedContestantId) || TOURNAMENT_CONTESTANTS[0];
    const activePortrait = getPortraitUrl(activeCont.id) || getPortraitUrl(activeCont.name);
    const activeAvatar = getTournamentAvatar(selectedAvatarId);
    const totalCrowns = save.crownsWon.normal + save.crownsWon.hard + save.crownsWon.insane;

    const avatarCards = TOURNAMENT_AVATARS.map((av) => {
      const unlocked = saveManager.isAvatarUnlocked(av.id);
      const isSel = av.id === selectedAvatarId;
      return `
        <button type="button"
          class="coi-avatar-card ${isSel ? 'selected' : ''} ${unlocked ? '' : 'locked'}"
          data-select-avatar="${av.id}"
          title="${t(av.perkDesc, lang)}">
          <div class="coi-avatar-canvas-wrap">
            <img src="${ASSETS.avatars[av.id]}" alt="${t(av.name, lang)}" class="coi-avatar-art" />
            ${unlocked ? '' : `<span class="coi-avatar-lock">🔒 ${av.unlockCrowns}👑</span>`}
          </div>
          <div class="coi-avatar-name">${t(av.name, lang)}</div>
          <div class="coi-avatar-perk">${t(av.perkTitle, lang)}</div>
        </button>
      `;
    }).join('');

    const gridTiles = TOURNAMENT_CONTESTANTS.map((c) => {
      const pUrl = getPortraitUrl(c.id) || getPortraitUrl(c.name);
      const isSel = c.id === activeCont.id;
      return `
        <button type="button" class="coi-roster-tile ${isSel ? 'selected' : ''} ${c.insaneOnly ? 'insane-boss' : ''}"
          data-select-contestant="${c.id}" title="${c.name} (${c.stars}★)">
          ${pUrl ? `<img src="${pUrl}" alt="${c.name}" class="coi-roster-img" />` : `<span>⚔️</span>`}
          <span class="coi-tile-stars">${c.stars}★</span>
        </button>
      `;
    }).join('');

    const eliminatedBanner = ts.eliminated
      ? `<div class="coi-eliminated-strip">
           <span>⚔️ ${lang === 'zh-TW' ? '上輪錦標賽止步淘汰！無限鑽石已為你免除冷卻，隨時可立即重開新賽季。' : 'Eliminated in last Tournament! Infinite Gems skip wait time — re-enter immediately!'}</span>
           <button type="button" class="swl-btn-sm swl-btn-wood" id="btn-close-coi-ceremony">✕</button>
         </div>`
      : '';

    const avatarUnlocked = saveManager.isAvatarUnlocked(activeAvatar.id);

    return `
      <div class="meta-wrap" style="max-width:1100px;">
        ${eliminatedBanner}
        <div class="coi-lobby-top">
          <div style="display:flex; align-items:center; gap:10px;">
            <img src="${ASSETS.ui.coiBanner}" alt="Crown of Inamorta" class="coi-lobby-banner" />
            <div style="font-family:var(--font-title); font-size:clamp(16px,2.2vw,22px); color:#ffe484; text-shadow:0 2px 4px #000; letter-spacing:0.6px;">
              ${lang === 'zh-TW' ? '伊納莫塔皇冠錦標賽 · 16強淘汰制' : 'CROWN OF INAMORTA · 16-PLAYER TOURNAMENT'}
            </div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <span class="swl-pill-gold" title="${lang === 'zh-TW' ? '普通難度藍寶石皇冠' : 'Normal Blue Crowns'}"><img src="${ASSETS.ui.crownNormal}" style="width:20px; height:20px;" /> ${save.crownsWon.normal}</span>
            <span class="swl-pill-gold" title="${lang === 'zh-TW' ? '困難難度紅寶石皇冠' : 'Hard Red Crowns'}"><img src="${ASSETS.ui.crownHard}" style="width:20px; height:20px;" /> ${save.crownsWon.hard}</span>
            <span class="swl-pill-gold" title="${lang === 'zh-TW' ? '瘋狂難度紫寶石皇冠' : 'Insane Purple Crowns'}"><img src="${ASSETS.ui.crownInsane}" style="width:20px; height:20px;" /> ${save.crownsWon.insane}</span>
          </div>
        </div>

        <!-- 1:1 Official 6 Tournament Avatars Selector Strip -->
        <div class="coi-avatars-bar">
          <div class="coi-avatars-head">
            <span class="coi-avatars-title">🛡️ ${lang === 'zh-TW' ? '選擇參賽化身（戰場專屬被動加成）' : 'SELECT TOURNAMENT AVATAR (PASSIVE PERK)'}</span>
            <span class="coi-avatars-active-desc">
              <strong>${t(activeAvatar.name, lang)}：</strong>${t(activeAvatar.perkDesc, lang)}
              ${
                !avatarUnlocked
                  ? `<button type="button" class="swl-btn-purple swl-btn-sm" data-unlock-avatar="${activeAvatar.id}" style="margin-left:8px;">
                       <img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" /> ${lang === 'zh-TW' ? '無限鑽石解鎖' : 'Unlock Free'}
                     </button>`
                  : ''
              }
            </span>
          </div>
          <div class="coi-avatars-grid">${avatarCards}</div>
        </div>

        <!-- Exact Official Wooden 24-Contestant Showcase Board + Launch Difficulty Deck -->
        <div class="coi-contestants-board">
          <div class="coi-roster-wrap">
            <div class="coi-roster-caption">
              <span>${lang === 'zh-TW' ? '24 位官方錦標賽選手 (1★ → 10★)' : '24 Official Contestants (1★ → 10★)'}</span>
              <span>👑 ${totalCrowns} ${lang === 'zh-TW' ? '頂皇冠' : 'Crowns'}</span>
            </div>
            <div class="coi-roster-grid coi-roster-24">${gridTiles}</div>
          </div>
          <div class="coi-bio-panel">
            <div class="coi-bio-portrait-frame">
              ${activePortrait ? `<img src="${activePortrait}" alt="${activeCont.name}" class="coi-bio-portrait-img" />` : ''}
              ${activeCont.insaneOnly ? `<span class="coi-insane-tag">INSANE BOSS</span>` : ''}
            </div>
            <div class="coi-bio-head">
              <h3>${activeCont.name}</h3>
              <span class="coi-bio-stars">${activeCont.stars} ★</span>
            </div>
            <div class="coi-bio-subtitle">${t(activeCont.title, lang)} · ${t(SKINS[activeCont.preferredSkin].name, lang)}</div>
            <div class="coi-bio-desc">${t(activeCont.bio, lang)}</div>
            <p class="coi-bio-quote">"${activeCont.quotes.intro}"</p>
            <div class="coi-bio-diffs">
              <button class="swl-diff-card mini-diff" data-start-tournament="normal">
                <img src="${ASSETS.ui.diffNormal}" alt="Normal" />
                <span>${t(UI_TEXT.normal, lang)}</span>
                <small style="color:#63c5ff;">👑 Blue</small>
              </button>
              <button class="swl-diff-card mini-diff" data-start-tournament="hard">
                <img src="${ASSETS.ui.diffHard}" alt="Hard" />
                <span>${t(UI_TEXT.hard, lang)}</span>
                <small style="color:#ff786b;">👑 Red</small>
              </button>
              <button class="swl-diff-card mini-diff" data-start-tournament="insane">
                <img src="${ASSETS.ui.diffInsane}" alt="Insane" />
                <span>${t(UI_TEXT.insane, lang)}</span>
                <small style="color:#d28eff;">👑 Purple</small>
              </button>
            </div>
          </div>
        </div>
      </div>
      ${ceremonyModal}
    `;
  }

  const oppId = saveManager.getCurrentTournamentOpponent();
  const opp = oppId ? getContestantById(oppId) : null;
  const oppPortrait = opp ? getPortraitUrl(opp.id) || getPortraitUrl(opp.name) : null;
  const matchType = ts.matchTypes[ts.round] || 'classic';
  const mtInfo = TOURNAMENT_MATCH_TYPES[matchType];
  const curAvatar = getTournamentAvatar(ts.avatar || 'miner');
  const roundNames =
    lang === 'zh-TW'
      ? ['16 強初賽', '8 強複賽', '4 強準決賽', '總決賽']
      : ['First Round', 'Quarter-Finals', 'Semi-Finals', 'Finals'];
  const diffCrown =
    ts.difficulty === 'insane'
      ? ASSETS.ui.crownInsane
      : ts.difficulty === 'hard'
      ? ASSETS.ui.crownHard
      : ASSETS.ui.crownNormal;

  const renderOfficialSlot = (
    pid: string | null,
    xPct: number,
    yPct: number,
    opts: {
      isEliminated?: boolean;
      isWinner?: boolean;
      isChampion?: boolean;
      isActiveRound?: boolean;
      side: 'left' | 'right' | 'center';
    }
  ) => {
    const isPlayer = pid === 'player';
    const c = pid && !isPlayer ? getContestantById(pid) : null;
    const pUrl = isPlayer
      ? ASSETS.avatars[curAvatar.id]
      : c
      ? getPortraitUrl(c.id) || getPortraitUrl(c.name)
      : null;
    const titleStr = isPlayer
      ? `${t(curAvatar.name, lang)} (${lang === 'zh-TW' ? '玩家' : 'YOU'})`
      : c
      ? `${c.name} (${c.stars}★ · ${t(c.title, lang)})`
      : 'TBD';
    const shortName = isPlayer
      ? `★ ${lang === 'zh-TW' ? '你' : 'YOU'}`
      : c
      ? c.name
      : '';

    return `
      <div
        class="coi-map-slot side-${opts.side} ${opts.isChampion ? 'is-champion' : ''} ${isPlayer ? 'is-player' : ''} ${opts.isEliminated ? 'is-eliminated' : ''} ${opts.isWinner ? 'is-winner' : ''} ${opts.isActiveRound && isPlayer ? 'is-player-active' : ''}"
        style="left:${xPct}%; top:${yPct}%;"
        title="${titleStr}"
      >
        <div class="coi-map-shield-face">
          ${
            pUrl
              ? `<img src="${pUrl}" alt="${titleStr}" class="coi-map-portrait" />`
              : `<span class="coi-map-tbd">?</span>`
          }
          ${
            opts.isEliminated
              ? `<img src="${ASSETS.ui.coiCross}" alt="Eliminated" class="coi-map-cross" />`
              : ''
          }
        </div>
        ${shortName ? `<div class="coi-map-label">${shortName}</div>` : ''}
      </div>
    `;
  };

  // Exact 31 golden shield coordinates detected from official SWL_empty_CoI_tournament_bracket.png (1280x1131)
  const leftR1Y = [11.67, 22.46, 33.24, 44.03, 54.82, 65.61, 76.30, 87.09];
  const rightR1Y = [11.67, 22.46, 33.16, 44.03, 54.82, 65.61, 76.39, 87.18];
  const qfY = [20.25, 35.37, 63.40, 78.51];
  const sfY = [40.23, 57.56];

  const r0 = ts.rounds[0] || [];
  const r1 = ts.rounds[1] || [];
  const r2 = ts.rounds[2] || [];
  const r3 = ts.rounds[3] || [];

  const bracketNodes: string[] = [];

  // Left Round 1 (matches 0..3 -> 8 shields)
  for (let mIdx = 0; mIdx < 4; mIdx++) {
    const m = r0[mIdx];
    const p1 = m?.p1 ?? null;
    const p2 = m?.p2 ?? null;
    bracketNodes.push(
      renderOfficialSlot(p1, 7.66, leftR1Y[mIdx * 2], {
        isEliminated: Boolean(m?.winner && m.winner !== p1),
        isWinner: Boolean(m?.winner && m.winner === p1),
        isActiveRound: ts.round === 0,
        side: 'left',
      }),
      renderOfficialSlot(p2, 7.66, leftR1Y[mIdx * 2 + 1], {
        isEliminated: Boolean(m?.winner && m.winner !== p2),
        isWinner: Boolean(m?.winner && m.winner === p2),
        isActiveRound: ts.round === 0,
        side: 'left',
      })
    );
  }

  // Right Round 1 (matches 4..7 -> 8 shields)
  for (let mIdx = 0; mIdx < 4; mIdx++) {
    const m = r0[mIdx + 4];
    const p1 = m?.p1 ?? null;
    const p2 = m?.p2 ?? null;
    bracketNodes.push(
      renderOfficialSlot(p1, 93.44, rightR1Y[mIdx * 2], {
        isEliminated: Boolean(m?.winner && m.winner !== p1),
        isWinner: Boolean(m?.winner && m.winner === p1),
        isActiveRound: ts.round === 0,
        side: 'right',
      }),
      renderOfficialSlot(p2, 93.44, rightR1Y[mIdx * 2 + 1], {
        isEliminated: Boolean(m?.winner && m.winner !== p2),
        isWinner: Boolean(m?.winner && m.winner === p2),
        isActiveRound: ts.round === 0,
        side: 'right',
      })
    );
  }

  // Left QF (matches 0..1 -> 4 shields)
  for (let mIdx = 0; mIdx < 2; mIdx++) {
    const m = r1[mIdx];
    const p1 = m?.p1 ?? null;
    const p2 = m?.p2 ?? null;
    bracketNodes.push(
      renderOfficialSlot(p1, 19.53, qfY[mIdx * 2], {
        isEliminated: Boolean(m?.winner && m.winner !== p1),
        isWinner: Boolean(m?.winner && m.winner === p1),
        isActiveRound: ts.round === 1,
        side: 'left',
      }),
      renderOfficialSlot(p2, 19.53, qfY[mIdx * 2 + 1], {
        isEliminated: Boolean(m?.winner && m.winner !== p2),
        isWinner: Boolean(m?.winner && m.winner === p2),
        isActiveRound: ts.round === 1,
        side: 'left',
      })
    );
  }

  // Right QF (matches 2..3 -> 4 shields)
  for (let mIdx = 0; mIdx < 2; mIdx++) {
    const m = r1[mIdx + 2];
    const p1 = m?.p1 ?? null;
    const p2 = m?.p2 ?? null;
    bracketNodes.push(
      renderOfficialSlot(p1, 81.48, qfY[mIdx * 2], {
        isEliminated: Boolean(m?.winner && m.winner !== p1),
        isWinner: Boolean(m?.winner && m.winner === p1),
        isActiveRound: ts.round === 1,
        side: 'right',
      }),
      renderOfficialSlot(p2, 81.48, qfY[mIdx * 2 + 1], {
        isEliminated: Boolean(m?.winner && m.winner !== p2),
        isWinner: Boolean(m?.winner && m.winner === p2),
        isActiveRound: ts.round === 1,
        side: 'right',
      })
    );
  }

  // Left SF (match 0 -> 2 shields) & Right SF (match 1 -> 2 shields)
  const sfL = r2[0];
  const sfR = r2[1];
  bracketNodes.push(
    renderOfficialSlot(sfL?.p1 ?? null, 32.42, sfY[0], {
      isEliminated: Boolean(sfL?.winner && sfL.winner !== sfL.p1),
      isWinner: Boolean(sfL?.winner && sfL.winner === sfL.p1),
      isActiveRound: ts.round === 2,
      side: 'left',
    }),
    renderOfficialSlot(sfL?.p2 ?? null, 32.42, sfY[1], {
      isEliminated: Boolean(sfL?.winner && sfL.winner !== sfL.p2),
      isWinner: Boolean(sfL?.winner && sfL.winner === sfL.p2),
      isActiveRound: ts.round === 2,
      side: 'left',
    }),
    renderOfficialSlot(sfR?.p1 ?? null, 68.59, sfY[0], {
      isEliminated: Boolean(sfR?.winner && sfR.winner !== sfR.p1),
      isWinner: Boolean(sfR?.winner && sfR.winner === sfR.p1),
      isActiveRound: ts.round === 2,
      side: 'right',
    }),
    renderOfficialSlot(sfR?.p2 ?? null, 68.59, sfY[1], {
      isEliminated: Boolean(sfR?.winner && sfR.winner !== sfR.p2),
      isWinner: Boolean(sfR?.winner && sfR.winner === sfR.p2),
      isActiveRound: ts.round === 2,
      side: 'right',
    })
  );

  // Finals (Left Finalist, Right Finalist, Center Champion under Crown)
  const fin = r3[0];
  bracketNodes.push(
    renderOfficialSlot(fin?.p1 ?? null, 41.02, 51.02, {
      isEliminated: Boolean(fin?.winner && fin.winner !== fin.p1),
      isWinner: Boolean(fin?.winner && fin.winner === fin.p1),
      isActiveRound: ts.round === 3,
      side: 'left',
    }),
    renderOfficialSlot(fin?.p2 ?? null, 60.08, 51.02, {
      isEliminated: Boolean(fin?.winner && fin.winner !== fin.p2),
      isWinner: Boolean(fin?.winner && fin.winner === fin.p2),
      isActiveRound: ts.round === 3,
      side: 'right',
    }),
    renderOfficialSlot(fin?.winner ?? null, 50.55, 38.55, {
      isChampion: true,
      isWinner: Boolean(fin?.winner),
      side: 'center',
    })
  );

  const roundStripHtml = [0, 1, 2, 3]
    .map((rIdx) => {
      const rMode = ts.matchTypes[rIdx];
      const rModeName = rMode ? t(TOURNAMENT_MATCH_TYPES[rMode].name, lang) : '';
      const isDone = rIdx < ts.round;
      const isNow = rIdx === ts.round;
      return `
        <div class="coi-round-step ${isNow ? 'active' : ''} ${isDone ? 'done' : ''}">
          <span class="coi-round-step-name">${rIdx === 3 ? `<img src="${diffCrown}" class="mini-gem-ico" /> ` : ''}${roundNames[rIdx]}</span>
          <span class="coi-round-step-mode">${rModeName}</span>
        </div>
      `;
    })
    .join('');

  return `
    <div class="meta-wrap" style="max-width:1120px;">
      ${
        opp
          ? `<div class="swl-wood-plank-panel coi-match-header">
              <div style="display:flex; align-items:center; gap:14px; flex:1; min-width:260px;">
                <div class="coi-shield" style="width:68px; height:74px; flex-shrink:0;">
                  ${oppPortrait ? `<img src="${oppPortrait}" alt="${opp.name}" class="coi-portrait-img" />` : '⚔️'}
                </div>
                <div>
                  <div class="coi-match-meta-row">
                    <span class="coi-round-pill">${roundNames[ts.round]} · ${ts.difficulty.toUpperCase()}</span>
                    <span class="coi-mode-pill">📜 ${t(mtInfo.name, lang)} (${t(mtInfo.rulesSummary, lang)})</span>
                    <span class="coi-avatar-pill">🛡️ ${t(curAvatar.name, lang)}: ${t(curAvatar.perkTitle, lang)}</span>
                  </div>
                  <h2 style="font-family:var(--font-display); font-size:24px; color:#fff; text-shadow:0 2px 3px #000; margin:2px 0;">
                    VS ${opp.name} <span style="color:#ffe429; font-size:18px;">${opp.stars}★</span> · ${t(opp.title, lang)}
                  </h2>
                  <div style="font-size:13px; color:#f4e3be;">"${opp.quotes.intro}" — ${t(mtInfo.desc, lang)}</div>
                  <div style="font-size:12px; color:#ffd77a; margin-top:2px;">
                    ${
                      lang === 'zh-TW'
                        ? `※ 原版錦標賽規則：每輪開戰前軍械庫重置，本輪規則提供 ${mtInfo.upgradePoints} 點升級點可自由分配！`
                        : `※ Official Rule: Armory resets each round — allocate your ${mtInfo.upgradePoints} Upgrade Points before battle!`
                    }
                  </div>
                </div>
              </div>
              <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
                <button class="swl-btn-gold swl-pulse-cta" id="btn-open-tournament-armory" type="button">
                  <img src="${ASSETS.ui.upgradePoint}" class="mini-gem-ico" />
                  ${lang === 'zh-TW' ? '確認對手 · 前往軍械庫' : 'CONFIRM OPPONENT · ARMORY'} ${ts.upgradePoints > 0 ? `(+${ts.upgradePoints})` : ''}
                </button>
                <button class="swl-btn-sm swl-btn-wood" id="btn-forfeit-tournament">${t(UI_TEXT.surrender, lang)}</button>
              </div>
            </div>`
          : ''
      }
      <div class="coi-round-strip">${roundStripHtml}</div>
      <div class="coi-official-bracket-wrap">
        <div class="coi-official-bracket-stage" style="background-image:url('${ASSETS.ui.coiBracket}');">
          ${bracketNodes.join('')}
        </div>
      </div>
    </div>
  `;
}

// 1:1 OFFICIAL WEEKLY MISSIONS SAGA TRAIL MAP (exact weekly.png background: green winding trail, wooden borders, circular red mission buttons inside golden stars, THIS WEEK parchment ribbon!)
export function renderWeeklyMissionsHTML(
  save: GlobalSaveData,
  selectedMissionId?: string
): string {
  const lang = save.language;
  const activeMission =
    WEEKLY_MISSIONS.find((m) => m.id === selectedMissionId) || WEEKLY_MISSIONS[0];
  const activeDone = save.completedWeeklyMissions.includes(activeMission.id);

  // Winding horizontal/vertical saga nodes (Zig-Zag trail matching official Weekly Missions map!)
  const offsets = [0, -56, 52, -48, 56, -42, 46, -54, 48, 0];
  const trailNodes = WEEKLY_MISSIONS.map((m, idx) => {
    const done = save.completedWeeklyMissions.includes(m.id);
    const isSel = m.id === activeMission.id;
    const isLatest = idx === 0;
    const dx = offsets[idx % offsets.length];
    return `
      <div class="wm-trail-step" style="transform:translateX(${dx}px);">
        ${isLatest ? `<div class="wm-week-ribbon">${lang === 'zh-TW' ? '本週挑戰 · THIS WEEK' : 'THIS WEEK'}</div>` : ''}
        <button type="button" class="wm-star-disc-btn ${done ? 'done' : ''} ${isSel ? 'selected' : ''}" data-select-weekly="${m.id}">
          <span class="wm-disc-num">#${m.number}</span>
          <span class="wm-disc-check">${done ? '★' : '⚔'}</span>
        </button>
        <div class="wm-node-caption">${t(m.name, lang)}</div>
      </div>
    `;
  }).join('');

  return `
    <div class="wm-saga-layout">
      <!-- LEFT: Official Green Winding Saga Trail with Wooden Diamond Rails -->
      <div class="wm-saga-trail-board">
        <div class="wm-trail-path-col">
          ${trailNodes}
        </div>
      </div>

      <!-- RIGHT: Official Parchment Scout Report Scroll for Selected Weekly Mission -->
      <div class="wm-scout-scroll-panel">
        <div class="swl-scroll-modal wm-inline-scroll">
          <div class="scroll-nation-sub">MISSION #${activeMission.number} ${activeDone ? `· ★ ${t(UI_TEXT.completed, lang)}` : ''}</div>
          <h2>${t(activeMission.name, lang)}</h2>
          <p>${t(activeMission.description, lang)}</p>
          <div class="scroll-rewards-row">
            <span class="scroll-reward-chip"><img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" /> +${activeMission.rewardGems}</span>
            <span class="scroll-reward-chip" style="color:#784500;">★ +${activeMission.rewardStars}</span>
          </div>
          <div style="display:flex; justify-content:center;">
            <button class="swl-scroll-splat-btn" data-play-weekly="${activeMission.id}">
              <svg class="scroll-blood-splat" viewBox="0 0 64 64" width="40" height="40">
                <path d="M32 6l4 15 11-11-6 15 17-3-14 9 13 9-16-2 6 16-12-11-5 15-4-15-13 10 6-15-16 1 13-9-14-10 17 3-6-15 11 11z" fill="#b80d06"/>
              </svg>
              <span>${t(UI_TEXT.attackBtn, lang)}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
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

export function renderSettingsModalHTML(save: GlobalSaveData, endlessSkip?: EndlessSkipEvaluation | null): string {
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
          ${endlessSkip ? (() => {
            const pct = endlessSkip.requiredPower > 0
              ? Math.min(999, Math.round((endlessSkip.playerPower / endlessSkip.requiredPower) * 100))
              : 100;
            const barPct = Math.min(100, pct);
            const statusMsg = endlessSkip.reasonKey === 'ready'
              ? t(UI_TEXT.skipTonightReady, lang)
              : endlessSkip.reasonKey === 'no_army'
              ? t(UI_TEXT.skipTonightNoArmy, lang).replace('{n}', String(endlessSkip.minCombatUnits))
              : t(UI_TEXT.skipTonightLowPower, lang);
            return `
          <div class="swl-skip-night-box ${endlessSkip.canSkip ? 'is-ready' : 'is-locked'}">
            <div class="swl-skip-night-meta">
              <span>🌙 ${lang === 'zh-TW' ? `無盡殭屍 · 第 ${endlessSkip.night} 夜戰力檢測` : `Endless Deads · Night ${endlessSkip.night} Power`}</span>
              <strong>${endlessSkip.playerPower} / ${endlessSkip.requiredPower} (${pct}%)</strong>
            </div>
            <div class="swl-skip-night-bar"><div class="swl-skip-night-fill" style="width:${barPct}%"></div></div>
            <button class="${endlessSkip.canSkip ? 'swl-btn-gold' : 'swl-btn-wood'} swl-skip-night-btn" id="btn-skip-endless-night" ${endlessSkip.canSkip ? '' : 'disabled'} style="width:100%;">
              ⏭ ${t(UI_TEXT.skipTonight, lang)}（${lang === 'zh-TW' ? `第 ${endlessSkip.night} 夜` : `Night ${endlessSkip.night}`}）
            </button>
            <div class="swl-skip-night-hint">${statusMsg}</div>
            <button class="swl-btn-red swl-release-all-btn" id="btn-release-all-endless-enemies" ${endlessSkip.allWavesSpawned ? 'disabled' : ''} style="width:100%;">
              💀 ${t(UI_TEXT.releaseAllEnemies, lang)}
            </button>
          </div>`;
          })() : ''}
          <div style="border-top:1px solid rgba(245,206,107,0.3); padding-top:10px; font-size:12.5px; color:#eedcb5; line-height:1.55;">
            <strong style="color:#ffe552;">🎮 ${t(UI_TEXT.controlsGuide, lang)}:</strong><br/>
            • <strong>${lang === 'zh-TW' ? '觸控／行動端' : 'Mobile Touch'}</strong>: ${lang === 'zh-TW' ? '滑動畫面平移視角；點擊友軍顯示左下虛擬搖桿與右下攻擊／格擋／技能鈕（弓箭手可長按拖曳瞄準！）' : 'Swipe to pan; tap friendly unit for left joystick & right attack/block/skill buttons (drag Archidon attack to aim!)'}<br/>
            • <strong>${lang === 'zh-TW' ? '鍵盤 (PC)' : 'Keyboard (PC)'}</strong>: <strong>1–6</strong> ${lang === 'zh-TW' ? '訓練' : 'Train'} · <strong>Q/W/E</strong> ${lang === 'zh-TW' ? '軍隊指令' : 'Commands'} · <strong>${lang === 'zh-TW' ? 'Tab/點擊' : 'Tab/Click'}</strong> ${lang === 'zh-TW' ? '手動操控' : 'Control'} · <strong>WASD</strong> ${lang === 'zh-TW' ? '移動' : 'Move'} · <strong>Space/Shift/F/G</strong> ${lang === 'zh-TW' ? '攻擊／格擋／技能／頭錘' : 'Atk/Blk/Skill/Bash'}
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
    ? `<div class="swl-chest-card-pop" style="animation-delay:0.52s; margin-top:12px; padding:12px; background:rgba(255,220,82,0.18); border:2px solid #ffe148; border-radius:10px; display:flex; align-items:center; justify-content:center; gap:14px;">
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
      <div class="swl-wood-modal swl-chest-reward-modal" style="max-width:460px; text-align:center;">
        <div class="swl-chest-burst-stage">
          <div class="swl-chest-sunburst"></div>
          <img src="${ASSETS.ui.chestIcon}" class="swl-chest-pop-icon" />
        </div>
        <h2 class="swl-chest-card-pop" style="animation-delay:0.12s; font-family:var(--font-display); color:#ffe552; font-size:28px; margin-bottom:14px; text-shadow:0 2px 3px #000;">
          ${lang === 'zh-TW' ? '戰利品寶箱開啟！' : 'CHEST REWARD!'}
        </h2>
        <div style="display:flex; justify-content:center; gap:12px; flex-wrap:wrap; margin-bottom:8px;">
          <div class="swl-pill-gold swl-chest-card-pop" style="animation-delay:0.24s; font-size:18px; padding:8px 16px;">
            <img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" style="width:22px; height:22px;" /> +${reward.gems}
          </div>
          <div class="swl-pill-gold swl-chest-card-pop" style="animation-delay:0.38s; font-size:16px; padding:8px 16px;">
            <img src="${ASSETS.spells[reward.spell]}" style="width:24px; height:24px; border-radius:50%;" /> ${t(sp.name, lang)} ×${reward.spellCount}
          </div>
        </div>
        ${skinHtml}
        <button class="swl-btn-green swl-chest-card-pop" id="btn-close-chest-reward" style="animation-delay:0.62s; width:100%; margin-top:18px;">
          ✓ ${t(UI_TEXT.claim, lang)}
        </button>
      </div>
    </div>
  `;
}

export function diffLabel(d: Difficulty, lang: 'zh-TW' | 'en'): string {
  return d === 'normal' ? t(UI_TEXT.normal, lang) : d === 'hard' ? t(UI_TEXT.hard, lang) : t(UI_TEXT.insane, lang);
}
