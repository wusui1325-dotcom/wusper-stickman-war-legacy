import { ArmoryUpgrades, OrderUnitType, SkinId, UnitStatsConfig, UnitType } from '../types/game';
import { SKINS } from './skins';

export const ORDER_UNIT_LIST: OrderUnitType[] = [
  'miner',
  'swordwrath',
  'archidon',
  'spearton',
  'magikill',
  'giant',
];

export const UNIT_STATS: Record<UnitType, UnitStatsConfig> = {
  miner: {
    id: 'miner',
    name: { 'zh-TW': '礦工', en: 'Miner' },
    tagline: { 'zh-TW': '請給我黃金。', en: 'Gold please.' },
    role: 'economy',
    cost: 150,
    population: 1,
    trainTime: 5,
    baseHp: 100,
    baseDamage: 5,
    attackRange: 42,
    attackCooldown: 1.0,
    moveSpeed: 96,
    sizeScale: 0.96,
    canUserControl: true,
    isOrderUnit: true,
    headshotVulnerable: true,
  },
  clubman: {
    id: 'clubman',
    name: { 'zh-TW': '棍棒兵', en: 'Clubman' },
    tagline: { 'zh-TW': '簡陋木棍，秩序之始。', en: 'Simple clubs to begin the Order.' },
    role: 'melee',
    cost: 125,
    population: 1,
    trainTime: 4.5,
    baseHp: 68,
    baseDamage: 9,
    attackRange: 46,
    attackCooldown: 0.85,
    moveSpeed: 125,
    sizeScale: 0.98,
    canUserControl: true,
    headshotVulnerable: true,
  },
  swordwrath: {
    id: 'swordwrath',
    name: { 'zh-TW': '劍士', en: 'Swordwrath' },
    tagline: { 'zh-TW': '見刃斷肢！', en: 'Limbs will sever at mere sight!' },
    role: 'melee',
    cost: 125,
    population: 1,
    trainTime: 5,
    baseHp: 80,
    baseDamage: 12,
    attackRange: 50,
    attackCooldown: 0.72,
    moveSpeed: 142,
    sizeScale: 1.0,
    canUserControl: true,
    isOrderUnit: true,
    headshotVulnerable: true,
  },
  archidon: {
    id: 'archidon',
    name: { 'zh-TW': '弓箭手', en: 'Archidon' },
    tagline: { 'zh-TW': '我們的箭雨將遮蔽太陽！', en: 'Our arrows will block out the sun!' },
    role: 'ranged',
    cost: 300,
    population: 1,
    trainTime: 10,
    baseHp: 70,
    baseDamage: 10,
    attackRange: 560,
    attackCooldown: 1.45,
    moveSpeed: 112,
    sizeScale: 0.98,
    isRanged: true,
    canUserControl: true,
    isOrderUnit: true,
    headshotVulnerable: true,
  },
  spearton: {
    id: 'spearton',
    name: { 'zh-TW': '矛士', en: 'Spearton' },
    tagline: { 'zh-TW': '生而赴死，但敵必先亡！', en: 'Born to die, but not before them!' },
    role: 'heavy',
    cost: 500,
    population: 2,
    trainTime: 12,
    baseHp: 400,
    baseDamage: 15,
    attackRange: 64,
    attackCooldown: 1.25,
    moveSpeed: 98,
    sizeScale: 1.08,
    isArmored: true,
    knockbackResist: 0.5,
    canUserControl: true,
    isOrderUnit: true,
    headshotVulnerable: true,
  },
  magikill: {
    id: 'magikill',
    name: { 'zh-TW': '巫師', en: 'Magikill' },
    tagline: { 'zh-TW': '今日吾等召喚團結！', en: 'Today we summon unity!' },
    role: 'mage',
    cost: 1200,
    population: 5,
    trainTime: 20,
    baseHp: 144,
    baseDamage: 50,
    attackRange: 300,
    attackCooldown: 2.8,
    moveSpeed: 76,
    sizeScale: 1.05,
    isSplash: true,
    maxSplashTargets: 6,
    canUserControl: true,
    isOrderUnit: true,
    headshotVulnerable: true,
  },
  giant: {
    id: 'giant',
    name: { 'zh-TW': '巨人', en: 'Giant' },
    tagline: { 'zh-TW': '我揮大棒！', en: 'I big club swing!' },
    role: 'giant',
    cost: 1500,
    population: 4,
    trainTime: 20,
    baseHp: 1000,
    baseDamage: 25,
    attackRange: 96,
    attackCooldown: 2.35,
    moveSpeed: 64,
    sizeScale: 1.85,
    isSplash: true,
    maxSplashTargets: 3,
    isArmored: true,
    stunImmune: true,
    knockbackResist: 1.0,
    canUserControl: true,
    isOrderUnit: true,
    headshotVulnerable: false,
  },
  native_spearman: {
    id: 'native_spearman',
    name: { 'zh-TW': '原住民矛兵', en: 'Native Spearman' },
    tagline: { 'zh-TW': '沙漠伏擊者。', en: 'Desert ambushers.' },
    role: 'melee',
    cost: 150,
    population: 1,
    trainTime: 6,
    baseHp: 110,
    baseDamage: 12,
    attackRange: 56,
    attackCooldown: 1.05,
    moveSpeed: 120,
    sizeScale: 1.0,
    headshotVulnerable: true,
  },
  minion: {
    id: 'minion',
    name: { 'zh-TW': '法師僕從', en: 'Minion' },
    tagline: { 'zh-TW': '巫師召喚的小兵。', en: 'Summoned by Magikill.' },
    role: 'melee',
    cost: 0,
    population: 0,
    trainTime: 0,
    baseHp: 65,
    baseDamage: 9,
    attackRange: 42,
    attackCooldown: 0.78,
    moveSpeed: 138,
    sizeScale: 0.78,
    headshotVulnerable: true,
  },
  meric: {
    id: 'meric',
    name: { 'zh-TW': '祭司', en: 'Meric' },
    tagline: { 'zh-TW': '治癒並淨化友軍。', en: 'Heals and cures allies.' },
    role: 'healer',
    cost: 0,
    population: 2,
    trainTime: 0,
    baseHp: 220,
    baseDamage: 0,
    attackRange: 260,
    attackCooldown: 1.5,
    moveSpeed: 98,
    sizeScale: 1.0,
    canUserControl: true,
    headshotVulnerable: true,
  },
  golden_archidon: {
    id: 'golden_archidon',
    name: { 'zh-TW': '黃金弓箭手', en: 'Golden Archidon' },
    tagline: { 'zh-TW': '傳奇黃金神射手！', en: 'Legendary Golden Archidon!' },
    role: 'ranged',
    cost: 0,
    population: 1,
    trainTime: 0,
    baseHp: 240,
    baseDamage: 24,
    attackRange: 640,
    attackCooldown: 0.85,
    moveSpeed: 125,
    sizeScale: 1.06,
    isRanged: true,
    canUserControl: true,
    headshotVulnerable: true,
  },
  golden_spearton: {
    id: 'golden_spearton',
    name: { 'zh-TW': '黃金矛士', en: 'Golden Spearton' },
    tagline: { 'zh-TW': '還有誰能一戰！', en: 'Is there no one else!' },
    role: 'heavy',
    cost: 0,
    population: 2,
    trainTime: 0,
    baseHp: 1100,
    baseDamage: 38,
    attackRange: 72,
    attackCooldown: 0.95,
    moveSpeed: 112,
    sizeScale: 1.2,
    isArmored: true,
    knockbackResist: 0.85,
    canUserControl: true,
    headshotVulnerable: false,
  },
  elite_swordwrath: {
    id: 'elite_swordwrath',
    name: { 'zh-TW': '精英劍士', en: 'Elite Swordwrath' },
    tagline: { 'zh-TW': '西風平原精銳。', en: 'Elite soldier of Westwind.' },
    role: 'melee',
    cost: 0,
    population: 1,
    trainTime: 0,
    baseHp: 160,
    baseDamage: 20,
    attackRange: 54,
    attackCooldown: 0.56,
    moveSpeed: 156,
    sizeScale: 1.05,
    canUserControl: true,
    headshotVulnerable: true,
  },
  elite_spearton: {
    id: 'elite_spearton',
    name: { 'zh-TW': '精英矛士', en: 'Elite Spearton' },
    tagline: { 'zh-TW': '西風平原精銳盾牆。', en: 'Elite Spearton of Westwind.' },
    role: 'heavy',
    cost: 0,
    population: 2,
    trainTime: 0,
    baseHp: 620,
    baseDamage: 25,
    attackRange: 66,
    attackCooldown: 1.05,
    moveSpeed: 108,
    sizeScale: 1.12,
    isArmored: true,
    knockbackResist: 0.7,
    canUserControl: true,
    headshotVulnerable: true,
  },
  elite_archidon: {
    id: 'elite_archidon',
    name: { 'zh-TW': '精英弓箭手', en: 'Elite Archidon' },
    tagline: { 'zh-TW': '西風平原百步穿楊。', en: 'Elite Archidon of Westwind.' },
    role: 'ranged',
    cost: 0,
    population: 1,
    trainTime: 0,
    baseHp: 140,
    baseDamage: 18,
    attackRange: 610,
    attackCooldown: 1.0,
    moveSpeed: 120,
    sizeScale: 1.04,
    isRanged: true,
    canUserControl: true,
    headshotVulnerable: true,
  },
  dead: {
    id: 'dead',
    name: { 'zh-TW': '殭屍', en: 'Dead' },
    tagline: { 'zh-TW': '無盡亡靈。', en: 'Mindless undead.' },
    role: 'melee',
    cost: 0,
    population: 1,
    trainTime: 0,
    baseHp: 95,
    baseDamage: 10,
    attackRange: 44,
    attackCooldown: 0.95,
    moveSpeed: 88,
    sizeScale: 1.0,
    isDead: true,
    headshotVulnerable: true,
  },
  riser_dead: {
    id: 'riser_dead',
    name: { 'zh-TW': '掘地殭屍', en: 'Riser Dead' },
    tagline: { 'zh-TW': '從陣線後方破土而出！', en: 'Rises from underground behind your lines!' },
    role: 'melee',
    cost: 0,
    population: 1,
    trainTime: 0,
    baseHp: 110,
    baseDamage: 12,
    attackRange: 44,
    attackCooldown: 0.85,
    moveSpeed: 112,
    sizeScale: 1.0,
    isDead: true,
    headshotVulnerable: true,
  },
  toxic_dead: {
    id: 'toxic_dead',
    name: { 'zh-TW': '劇毒殭屍', en: 'Toxic Dead' },
    tagline: { 'zh-TW': '投擲劇毒腐肉！', en: 'Hurls toxic guts inflicting Poison!' },
    role: 'ranged',
    cost: 0,
    population: 1,
    trainTime: 0,
    baseHp: 140,
    baseDamage: 8,
    attackRange: 440,
    attackCooldown: 1.75,
    moveSpeed: 74,
    sizeScale: 1.0,
    isRanged: true,
    isDead: true,
    headshotVulnerable: true,
  },
  pouncer_dead: {
    id: 'pouncer_dead',
    name: { 'zh-TW': '飛撲殭屍', en: 'Pouncer Dead' },
    tagline: { 'zh-TW': '極速飛撲暈眩後排！', en: 'Leaps onto backline units to stun and poison!' },
    role: 'melee',
    cost: 0,
    population: 1,
    trainTime: 0,
    baseHp: 125,
    baseDamage: 13,
    attackRange: 44,
    attackCooldown: 0.55,
    moveSpeed: 176,
    sizeScale: 0.95,
    isDead: true,
    headshotVulnerable: true,
  },
  spearton_dead: {
    id: 'spearton_dead',
    name: { 'zh-TW': '矛士殭屍', en: 'Spearton Dead' },
    tagline: { 'zh-TW': '重甲亡靈前鋒。', en: 'Armored undead frontline.' },
    role: 'heavy',
    cost: 0,
    population: 2,
    trainTime: 0,
    baseHp: 460,
    baseDamage: 16,
    attackRange: 58,
    attackCooldown: 1.2,
    moveSpeed: 78,
    sizeScale: 1.08,
    isArmored: true,
    isDead: true,
    knockbackResist: 0.6,
    headshotVulnerable: true,
  },
  giant_dead: {
    id: 'giant_dead',
    name: { 'zh-TW': '巨人殭屍', en: 'Giant Dead' },
    tagline: { 'zh-TW': '巨型亡靈，免疫暈眩！', en: 'Colossal undead immune to stun!' },
    role: 'giant',
    cost: 0,
    population: 4,
    trainTime: 0,
    baseHp: 1350,
    baseDamage: 42,
    attackRange: 92,
    attackCooldown: 2.1,
    moveSpeed: 74,
    sizeScale: 1.78,
    isSplash: true,
    maxSplashTargets: 3,
    isArmored: true,
    isDead: true,
    stunImmune: true,
    knockbackResist: 1.0,
    headshotVulnerable: false,
  },
  giant_spearton_dead: {
    id: 'giant_spearton_dead',
    name: { 'zh-TW': '重甲巨人殭屍', en: 'Giant Spearton Dead' },
    tagline: { 'zh-TW': '身披巨盾的亡靈泰坦。', en: 'Massive shielded undead giant.' },
    role: 'giant',
    cost: 0,
    population: 4,
    trainTime: 0,
    baseHp: 1900,
    baseDamage: 48,
    attackRange: 98,
    attackCooldown: 2.0,
    moveSpeed: 68,
    sizeScale: 1.88,
    isSplash: true,
    maxSplashTargets: 4,
    isArmored: true,
    isDead: true,
    stunImmune: true,
    knockbackResist: 1.0,
    headshotVulnerable: false,
  },
  deadkai: {
    id: 'deadkai',
    name: { 'zh-TW': '死靈法師', en: 'Deadkai' },
    tagline: { 'zh-TW': '召喚亡靈大軍！', en: 'Necromancer summoning Riser Deads!' },
    role: 'mage',
    cost: 0,
    population: 4,
    trainTime: 0,
    baseHp: 576,
    baseDamage: 22,
    attackRange: 340,
    attackCooldown: 2.5,
    moveSpeed: 74,
    sizeScale: 1.12,
    isDead: true,
    headshotVulnerable: true,
  },
  stone_giant: {
    id: 'stone_giant',
    name: { 'zh-TW': '石像巨人', en: 'Stone Giant' },
    tagline: { 'zh-TW': '身披古矛士雕像石甲的亡靈巨人！', en: 'Undead Giant clad in Spearton Statue stone!' },
    role: 'giant',
    cost: 0,
    population: 4,
    trainTime: 0,
    baseHp: 2100,
    baseDamage: 42,
    attackRange: 96,
    attackCooldown: 2.15,
    moveSpeed: 66,
    sizeScale: 1.9,
    isSplash: true,
    maxSplashTargets: 4,
    isArmored: true,
    isDead: true,
    stunImmune: true,
    knockbackResist: 1.0,
    canUserControl: true,
    headshotVulnerable: false,
  },
  kai_rider: {
    id: 'kai_rider',
    name: { 'zh-TW': '凱騎士', en: 'Kai Rider' },
    tagline: { 'zh-TW': '騎乘亡靈巨人的死靈統領！', en: 'Necromantic leader mounted on a Giant Dead!' },
    role: 'boss',
    cost: 0,
    population: 5,
    trainTime: 0,
    baseHp: 2800,
    baseDamage: 56,
    attackRange: 112,
    attackCooldown: 2.1,
    moveSpeed: 72,
    sizeScale: 2.05,
    isSplash: true,
    maxSplashTargets: 4,
    isArmored: true,
    isDead: true,
    stunImmune: true,
    knockbackResist: 1.0,
    canUserControl: true,
    headshotVulnerable: false,
  },
  griffon: {
    id: 'griffon',
    name: { 'zh-TW': '獅鷲大帝', en: 'Griffon the Great' },
    tagline: { 'zh-TW': '無人之地巨人之王！', en: 'Leader of all Giants from No Man\'s Land!' },
    role: 'boss',
    cost: 0,
    population: 5,
    trainTime: 0,
    baseHp: 4976,
    baseDamage: 72,
    attackRange: 122,
    attackCooldown: 2.25,
    moveSpeed: 66,
    sizeScale: 2.35,
    isSplash: true,
    maxSplashTargets: 5,
    isArmored: true,
    stunImmune: true,
    knockbackResist: 1.0,
    canUserControl: true,
    headshotVulnerable: false,
  },
  final_boss: {
    id: 'final_boss',
    name: { 'zh-TW': '最終首領', en: 'Final Boss' },
    tagline: { 'zh-TW': '伊納莫塔的遠古巨神！', en: 'The Colossus of Inamorta!' },
    role: 'boss',
    cost: 0,
    population: 0,
    trainTime: 0,
    baseHp: 4500,
    baseDamage: 75,
    attackRange: 132,
    attackCooldown: 2.3,
    moveSpeed: 58,
    sizeScale: 2.55,
    isSplash: true,
    maxSplashTargets: 6,
    isArmored: true,
    stunImmune: true,
    knockbackResist: 1.0,
    headshotVulnerable: false,
  },
};

export function createDefaultUpgrades(): ArmoryUpgrades {
  return {
    minerPickaxe: 0,
    minerBag: 0,
    swordwrathSword: 0,
    swordwrathHelmet: 0,
    archidonBow: 0,
    archidonHelmet: 0,
    speartonSpear: 0,
    speartonShield: 0,
    speartonHelmet: 0,
    magikillStaff: 0,
    magikillMinions: 0,
    giantClub: 0,
    giantGrowth: 0,
    statueHealth: 0,
    statueCrown: 0,
    castleArchidon: 0,
  };
}

export function createUpgradesAtTier(tier: number): ArmoryUpgrades {
  const t = Math.max(0, Math.min(3, Math.floor(tier)));
  return {
    minerPickaxe: t,
    minerBag: t,
    swordwrathSword: t,
    swordwrathHelmet: t,
    archidonBow: t,
    archidonHelmet: t,
    speartonSpear: t,
    speartonShield: t,
    speartonHelmet: t,
    magikillStaff: t,
    magikillMinions: t,
    giantClub: t,
    giantGrowth: t,
    statueHealth: t,
    statueCrown: t,
    castleArchidon: t,
  };
}

export function computeUnitEffectiveStats(
  type: UnitType,
  upgrades: ArmoryUpgrades,
  skin: SkinId,
  statueGiantBonus = false
) {
  const base = UNIT_STATS[type];
  const skinCfg = SKINS[skin] || SKINS.classic;

  let hp = base.baseHp;
  let damage = base.baseDamage;
  let speed = base.moveSpeed;
  let attackCooldown = base.attackCooldown;
  let sizeScale = base.sizeScale;
  let blockChance = 0;
  let goldCapacity = 40;
  let mineSpeedMult = 1;
  let weaponTier = 0;
  let armorTier = 0;
  let maxMinions = 2;

  switch (type) {
    case 'miner': {
      mineSpeedMult = 1 + upgrades.minerPickaxe * 0.3;
      goldCapacity = [40, 55, 75, 100][upgrades.minerBag] ?? 40;
      weaponTier = upgrades.minerPickaxe;
      armorTier = upgrades.minerBag;
      if (skin !== 'classic' && skin !== 'vamp') hp += 30;
      break;
    }
    case 'clubman': {
      damage = base.baseDamage * (1 + upgrades.swordwrathSword * 0.15);
      hp = base.baseHp + upgrades.swordwrathHelmet * 12;
      break;
    }
    case 'swordwrath': {
      // Exact SW:L progression: 12 / 14.4 / 16.8 / 19.2
      damage = [12, 14.4, 16.8, 19.2][upgrades.swordwrathSword] ?? 12;
      // Exact SW:L progression: 80 / 96 / 112 / 128
      hp = [80, 96, 112, 128][upgrades.swordwrathHelmet] ?? 80;
      speed *= 1 + upgrades.swordwrathHelmet * 0.08;
      weaponTier = upgrades.swordwrathSword;
      armorTier = upgrades.swordwrathHelmet;
      break;
    }
    case 'archidon': {
      damage = [10, 12.5, 15, 18][upgrades.archidonBow] ?? 10;
      hp = [70, 84, 98, 115][upgrades.archidonHelmet] ?? 70;
      attackCooldown = base.attackCooldown * (1 - upgrades.archidonHelmet * 0.08);
      weaponTier = upgrades.archidonBow;
      armorTier = upgrades.archidonHelmet;
      break;
    }
    case 'spearton': {
      // Exact SW:L progression: 15 / 18.75 / 22.5 / 26.25
      damage = [15, 18.75, 22.5, 26.25][upgrades.speartonSpear] ?? 15;
      // Exact SW:L progression: 400 base, +20% per helmet level, +10% per shield level
      hp = 400 * (1 + upgrades.speartonHelmet * 0.2) * (1 + upgrades.speartonShield * 0.1);
      blockChance = [0.05, 0.16, 0.28, 0.42][upgrades.speartonShield] ?? 0.05;
      weaponTier = upgrades.speartonSpear;
      armorTier = Math.max(upgrades.speartonHelmet, upgrades.speartonShield);
      break;
    }
    case 'magikill': {
      // Exact SW:L progression: 50 / 57.5 / 65 / 72.5
      damage = [50, 57.5, 65, 72.5][upgrades.magikillStaff] ?? 50;
      hp = 144 + upgrades.magikillStaff * 20;
      speed *= 1 + upgrades.magikillStaff * 0.07;
      maxMinions = 2 + upgrades.magikillMinions; // 2..5
      weaponTier = upgrades.magikillStaff;
      armorTier = upgrades.magikillMinions;
      break;
    }
    case 'giant': {
      damage = [25, 31, 38, 46][upgrades.giantClub] ?? 25;
      // Exact SW:L progression: 1000 / 1300 / 1600 / 1900
      hp = [1000, 1300, 1600, 1900][upgrades.giantGrowth] ?? 1000;
      sizeScale = base.sizeScale * (1 + upgrades.giantGrowth * 0.08);
      weaponTier = upgrades.giantClub;
      armorTier = upgrades.giantGrowth;
      if (statueGiantBonus) {
        hp *= 1.2;
        damage *= 1.2;
        sizeScale *= 1.12;
      }
      break;
    }
    case 'griffon': {
      hp = base.baseHp * (1 + upgrades.giantGrowth * 0.1);
      if (statueGiantBonus) {
        hp *= 1.2;
        damage *= 1.2;
      }
      break;
    }
    case 'golden_spearton': {
      blockChance = 0.45;
      weaponTier = 3;
      armorTier = 3;
      break;
    }
    case 'golden_archidon': {
      weaponTier = 3;
      armorTier = 3;
      break;
    }
    case 'elite_swordwrath':
    case 'elite_spearton':
    case 'elite_archidon': {
      weaponTier = 3;
      armorTier = 3;
      if (type === 'elite_spearton') blockChance = 0.35;
      break;
    }
    case 'minion': {
      hp = 65 + upgrades.magikillMinions * 18;
      damage = 9 + upgrades.magikillMinions * 2.5;
      break;
    }
    default:
      break;
  }

  // Skin multipliers (only apply to standard/order units or skinned enemies)
  hp = Math.round(hp * (1 + skinCfg.hpBonusPct));
  speed = speed * (1 + skinCfg.speedBonusPct);

  const cost = Math.max(25, Math.round(base.cost * skinCfg.costMultiplier));
  const trainTime = Math.max(1.2, +(base.trainTime * skinCfg.trainTimeMultiplier).toFixed(2));

  return {
    hp,
    damage,
    speed,
    attackCooldown,
    sizeScale,
    blockChance,
    goldCapacity,
    mineSpeedMult,
    weaponTier,
    armorTier,
    maxMinions,
    cost,
    trainTime,
  };
}

export function computeStatueMaxHp(
  healthLevel: number,
  texture: 'classic' | 'glacial' | 'burning' | 'golden',
  baseHp = 1600
): number {
  const mult = [1, 1.5, 2.25, 3.125][healthLevel] ?? 1;
  const texMult = texture === 'classic' ? 1.25 : 1.0;
  return Math.round(baseHp * mult * texMult);
}

export function computePassiveGoldPerSec(crownLevel: number, fullSkinSet: boolean): number {
  // Base passive gold + crown upgrades + full matching skin set (+0.5/s = +4 per 8s)
  const base = [1.5, 3.2, 5.2, 7.8][crownLevel] ?? 1.5;
  return base + (fullSkinSet ? 1.0 : 0);
}
