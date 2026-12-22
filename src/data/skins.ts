import {
  SkinConfig,
  SkinId,
  StatueModelConfig,
  StatueModelId,
  StatueTextureConfig,
  StatueTextureId,
} from '../types/game';

export const SKIN_LIST: SkinId[] = [
  'classic',
  'leaf',
  'ice',
  'savage',
  'lava',
  'salvage',
  'undead',
  'voltaic',
  'vamp',
  'pyroblaze',
];

export const SKINS: Record<SkinId, SkinConfig> = {
  classic: {
    id: 'classic',
    name: { 'zh-TW': '經典', en: 'Classic' },
    description: {
      'zh-TW': '秩序帝國經典外觀。手動操控劍士時移動與攻速略微提升。',
      en: 'Classic Order look. User-controlled Swordwrath moves and attacks faster.',
    },
    cost: 0,
    primaryColor: '#1b1b1e',
    secondaryColor: '#b7bdc8',
    accentColor: '#d9a441',
    glowColor: 'rgba(217, 164, 65, 0.35)',
    hpBonusPct: 0,
    costMultiplier: 1.0,
    trainTimeMultiplier: 1.0,
    speedBonusPct: 0,
  },
  leaf: {
    id: 'leaf',
    name: { 'zh-TW': '樹葉', en: 'Leaf' },
    description: {
      'zh-TW': '輕盈高性價比！降低10%訓練費用、縮短50%訓練時間，手控移速提升且礦工獲得+30額外生命。',
      en: 'Lightweight & fast: -10% gold cost, -50% training time, faster user-control speed & +30 Miner HP.',
    },
    cost: 100,
    primaryColor: '#163d1b',
    secondaryColor: '#1f8a2c',
    accentColor: '#ff571a',
    glowColor: 'rgba(62, 196, 74, 0.45)',
    hpBonusPct: 0,
    costMultiplier: 0.9,
    trainTimeMultiplier: 0.5,
    speedBonusPct: 0,
  },
  ice: {
    id: 'ice',
    name: { 'zh-TW': '寒冰', en: 'Ice' },
    description: {
      'zh-TW': '攻擊附帶寒霜減速（移動、攻速、採礦全面變慢）；手動操控時短暫冰凍敵人約1秒！',
      en: 'Attacks chill and slow movement, attack & mining. User-controlled hits freeze enemies (~1s)!',
    },
    cost: 500,
    primaryColor: '#1c2459',
    secondaryColor: '#4c58d4',
    accentColor: '#c9f6ff',
    glowColor: 'rgba(110, 175, 255, 0.55)',
    hpBonusPct: 0.15,
    costMultiplier: 1.0,
    trainTimeMultiplier: 1.0,
    speedBonusPct: 0,
  },
  savage: {
    id: 'savage',
    name: { 'zh-TW': '野蠻', en: 'Savage' },
    description: {
      'zh-TW': '獸骨與毛皮製成！縮短暈眩時間、對殭屍額外造成1.3倍傷害、手控攻速與移速提升！',
      en: 'Bone & fur armor. Stun reduction, 1.3x damage vs Deads, faster speed & attack speed under User Control.',
    },
    cost: 1000,
    primaryColor: '#4a230b',
    secondaryColor: '#c95d12',
    accentColor: '#36f254',
    glowColor: 'rgba(218, 128, 42, 0.48)',
    hpBonusPct: 0.15,
    costMultiplier: 1.0,
    trainTimeMultiplier: 1.0,
    speedBonusPct: 0,
  },
  lava: {
    id: 'lava',
    name: { 'zh-TW': '熔岩', en: 'Lava' },
    description: {
      'zh-TW': '火山鍛造！反彈25%所受傷害（含遠程箭矢）給攻擊者；手控攻擊附帶持續灼燒（13秒）！',
      en: 'Volcanic forged. Reflects 25% of all damage taken (including ranged); user-control inflicts 13s Burn DoT.',
    },
    cost: 1500,
    primaryColor: '#3b0e08',
    secondaryColor: '#7a190d',
    accentColor: '#ffaa1d',
    glowColor: 'rgba(255, 118, 22, 0.58)',
    hpBonusPct: 0.15,
    costMultiplier: 1.0,
    trainTimeMultiplier: 1.0,
    speedBonusPct: 0,
  },
  salvage: {
    id: 'salvage',
    name: { 'zh-TW': '廢鐵', en: 'Salvage' },
    description: {
      'zh-TW': '訓練費降低15%（巨人僅1275金），生命值降低15%；陣亡與手控擊殺掉落可拾取的20黃金廢料！',
      en: '-15% build cost (Giant 1275g), -15% HP. Deaths & UC kills drop scrap worth 20 Gold each!',
    },
    cost: 2000,
    primaryColor: '#33271e',
    secondaryColor: '#7d4e21',
    accentColor: '#9aa4b2',
    glowColor: 'rgba(186, 148, 92, 0.45)',
    hpBonusPct: -0.15,
    costMultiplier: 0.85,
    trainTimeMultiplier: 1.0,
    speedBonusPct: 0,
  },
  undead: {
    id: 'undead',
    name: { 'zh-TW': '亡靈', en: 'Undead' },
    description: {
      'zh-TW': '顛覆死亡！陣亡時依兵種復活為對應殭屍；手動操控擊殺敵人亦會轉化為友軍殭屍！',
      en: 'Defies death! Revives as a Dead on death; user-control kills convert slain foes into friendly Deads!',
    },
    cost: 2000,
    primaryColor: '#292720',
    secondaryColor: '#dcd4bc',
    accentColor: '#6ef2ff',
    glowColor: 'rgba(110, 242, 255, 0.5)',
    hpBonusPct: 0,
    costMultiplier: 1.0,
    trainTimeMultiplier: 1.0,
    speedBonusPct: 0,
  },
  voltaic: {
    id: 'voltaic',
    name: { 'zh-TW': '雷霆', en: 'Voltaic' },
    description: {
      'zh-TW': '+20%生命值並累積雷電充能；手控攻擊召喚天雷造成60~90點傷害與10%濺射！',
      en: '+20% HP & builds Voltaic Charge; user-control attacks call lightning bolts (60-90 dmg + 10% splash)!',
    },
    cost: 2500,
    primaryColor: '#362d1f',
    secondaryColor: '#bda06d',
    accentColor: '#4de6ff',
    glowColor: 'rgba(77, 230, 255, 0.6)',
    hpBonusPct: 0.2,
    costMultiplier: 1.0,
    trainTimeMultiplier: 1.0,
    speedBonusPct: 0,
  },
  vamp: {
    id: 'vamp',
    name: { 'zh-TW': '吸血鬼', en: 'Vamp' },
    description: {
      'zh-TW': '+20%生命值、免疫劇毒、攻擊吸血20%；手控單體近戰附帶20%範圍順劈！',
      en: '+20% HP, Poison immune, 20% Life Drain on hit, and 20% splash damage on user-control melee!',
    },
    cost: 3000,
    primaryColor: '#2d0820',
    secondaryColor: '#6e114c',
    accentColor: '#35f3ff',
    glowColor: 'rgba(53, 243, 255, 0.55)',
    hpBonusPct: 0.2,
    costMultiplier: 1.0,
    trainTimeMultiplier: 1.0,
    speedBonusPct: 0,
  },
  pyroblaze: {
    id: 'pyroblaze',
    name: { 'zh-TW': '烈焰爆破', en: 'Pyroblaze' },
    description: {
      'zh-TW': '陣亡時引發猛烈爆炸！手控攻擊疊加最多5層爆破標記，目標死亡引發連鎖大爆炸！',
      en: 'Explodes violently on death! User-control stacks up to 5 explosive tags causing chain explosions!',
    },
    cost: 3500,
    primaryColor: '#1c1816',
    secondaryColor: '#ff7b14',
    accentColor: '#fff04d',
    glowColor: 'rgba(255, 132, 20, 0.65)',
    hpBonusPct: 0.15,
    costMultiplier: 1.0,
    trainTimeMultiplier: 1.0,
    speedBonusPct: 0,
  },
};

export const STATUE_MODELS: Record<StatueModelId, StatueModelConfig> = {
  classic: {
    id: 'classic',
    name: { 'zh-TW': '秩序雕像', en: 'Classic Order' },
    description: { 'zh-TW': '經典秩序指路雕像。', en: 'The classic Order pointing statue.' },
    cost: 0,
  },
  swordwrath: {
    id: 'swordwrath',
    name: { 'zh-TW': '劍士雕像', en: 'Swordwrath Statue' },
    description: {
      'zh-TW': '劍士之怒持續時間加倍，施放時額外免費召喚1名劍士。',
      en: 'Doubles Swordwrath Rage duration and spawns a free Swordwrath when cast.',
    },
    cost: 250,
  },
  archidon: {
    id: 'archidon',
    name: { 'zh-TW': '弓箭手雕像', en: 'Archidon Statue' },
    description: {
      'zh-TW': '箭雨持續時間與箭量加倍，施放時免費召喚1名弓箭手。',
      en: 'Doubles Archidon Rain duration & arrows and spawns a free Archidon.',
    },
    cost: 300,
  },
  spearton: {
    id: 'spearton',
    name: { 'zh-TW': '矛士雕像', en: 'Spearton Statue' },
    description: {
      'zh-TW': '矛士狂怒持續時間加倍，施放時免費召喚1名矛士。',
      en: 'Doubles Spearton Madness duration and spawns a free Spearton.',
    },
    cost: 350,
  },
  swords: {
    id: 'swords',
    name: { 'zh-TW': '雙劍雕像', en: 'Crossed Swords' },
    description: {
      'zh-TW': '礦工加速與訓練加速持續時間加倍！',
      en: 'Doubles duration of Miner Hustle and Training Haste!',
    },
    cost: 650,
  },
  meric: {
    id: 'meric',
    name: { 'zh-TW': '祭司雕像', en: 'Meric Statue' },
    description: {
      'zh-TW': '召喚祭司法術額外多召喚1名祭司。',
      en: 'Meric spell summons an additional Meric.',
    },
    cost: 725,
  },
  magikill: {
    id: 'magikill',
    name: { 'zh-TW': '巫師雕像', en: 'Magikill Statue' },
    description: {
      'zh-TW': '雕像雷射砲塔持續時間加倍，全體治癒效果翻倍。',
      en: 'Doubles Statue Turret duration and Heal All power.',
    },
    cost: 750,
  },
  king: {
    id: 'king',
    name: { 'zh-TW': '國王雕像', en: 'King Statue' },
    description: {
      'zh-TW': '黃金矛士與黃金弓箭手法術直接召喚兩名！（純金國王雕像需 3,000 寶石）',
      en: 'Golden Spearton & Golden Archidon spells summon two units! (Golden King: 3,000 Gems)',
    },
    cost: 850,
  },
  giant: {
    id: 'giant',
    name: { 'zh-TW': '巨人雕像', en: 'Giant Statue' },
    description: {
      'zh-TW': '所有己方巨人獲得 +20% 生命值、體型與傷害！',
      en: 'All Giants gain +20% Health, Size, and Damage!',
    },
    cost: 1250,
  },
  kai: {
    id: 'kai',
    name: { 'zh-TW': '凱統領雕像', en: 'Kai Statue' },
    description: {
      'zh-TW': '飛撲殭屍、劇毒殭屍與石像巨人法術一次召喚兩名！',
      en: 'Pouncer Dead, Toxic Dead, and Stone Giant spells summon two units!',
    },
    cost: 1500,
  },
};

export const STATUE_TEXTURES: Record<StatueTextureId, StatueTextureConfig> = {
  classic: {
    id: 'classic',
    name: { 'zh-TW': '經典石材', en: 'Classic Stone' },
    description: { 'zh-TW': '雕像最大生命值 +25%。', en: '+25% Statue maximum health.' },
    cost: 0,
    stoneColor: '#8d8c86',
    highlightColor: '#c7c5bc',
    glowColor: 'rgba(200, 198, 190, 0.25)',
  },
  glacial: {
    id: 'glacial',
    name: { 'zh-TW': '冰川寒晶', en: 'Glacial' },
    description: {
      'zh-TW': '雕像週期性寒氣冰緩周圍敵軍的攻速與移速。',
      en: 'Periodically chills nearby enemies, slowing movement and attack speed.',
    },
    cost: 400,
    stoneColor: '#5da6cf',
    highlightColor: '#c9f1ff',
    glowColor: 'rgba(110, 212, 255, 0.45)',
  },
  burning: {
    id: 'burning',
    name: { 'zh-TW': '烈焰熔岩', en: 'Burning' },
    description: {
      'zh-TW': '雕像週期性灼燒靠近的敵軍，每次造成 27 點火焰傷害！',
      en: 'Periodically scorches nearby enemies for 27 fire damage per tick!',
    },
    cost: 600,
    stoneColor: '#8f2c1b',
    highlightColor: '#ff963b',
    glowColor: 'rgba(255, 96, 30, 0.5)',
  },
  golden: {
    id: 'golden',
    name: { 'zh-TW': '純金帝王', en: 'Golden' },
    description: {
      'zh-TW': '礦工採礦黃金收益永久提升 +10%！',
      en: 'Increases Gold income from Miners by +10%!',
    },
    cost: 1200,
    stoneColor: '#c79726',
    highlightColor: '#fff099',
    glowColor: 'rgba(255, 216, 77, 0.5)',
  },
};

/**
 * Official Stick War: Legacy rule: Classic Order statue can only use Classic stone texture.
 * Glacial, Burning, and Golden textures require a non-Classic statue model.
 */
export function isStatueComboAllowed(
  model: StatueModelId,
  texture: StatueTextureId
): boolean {
  return model !== 'classic' || texture === 'classic';
}

/**
 * Official Stick War: Legacy statue skin pricing:
 * - Swordwrath 250, Archidon 300, Spearton 350, Swords 650, Meric 725,
 *   Magikill 750, King 850 (Golden King 3000!), Giant 1250, Kai 1500.
 */
export function getStatueSkinPrice(
  model: StatueModelId,
  texture: StatueTextureId
): number {
  if (!isStatueComboAllowed(model, texture)) return 0;
  if (model === 'king' && texture === 'golden') return 3000;
  return STATUE_MODELS[model]?.cost ?? 0;
}
