import {
  ArmoryUpgrades,
  OrderUnitType,
  SkinId,
  Team,
  UnitStatsConfig,
  UnitType,
} from '../types/game';
import { SKINS } from './skins';

export const ORDER_UNIT_LIST: OrderUnitType[] = [
  'miner',
  'swordwrath',
  'archidon',
  'spearton',
  'magikill',
  'giant',
];

/** Official SW:L Magikill staff melee bonk damage (separate from Blast damage). */
export const MAGIKILL_MELEE_DAMAGE = 5;

/** Official SW:L Magikill Blast stun duration scaling (+15%/lv on magikillStaff). */
export function getMagikillStunDuration(staffLevel: number): number {
  const lv = Math.max(0, Math.min(3, Math.floor(staffLevel)));
  return [1.0, 1.15, 1.3, 1.45][lv] ?? 1.0;
}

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
    moveSpeed: 98,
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
    trainTime: 5,
    baseHp: 85,
    baseDamage: 8,
    attackRange: 46,
    attackCooldown: 1.33,
    moveSpeed: 126,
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
    baseHp: 160,
    baseDamage: 28.8,
    attackRange: 50,
    attackCooldown: 1.33, // Restored attack speed & move speed; +20% further base damage (24 -> 28.8)
    moveSpeed: 145,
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
    trainTime: 7,
    baseHp: 70,
    baseDamage: 10,
    attackRange: 560,
    attackCooldown: 2.0,
    moveSpeed: 118,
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
    attackCooldown: 1.67,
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
    attackCooldown: 5.5,
    moveSpeed: 72,
    sizeScale: 1.05,
    isSplash: true,
    maxSplashTargets: 3,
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
    baseDamage: 50, // +100% base dmg (2.5x vs Giants, 2x vs Statues)
    attackRange: 115,
    attackCooldown: 2.5,
    moveSpeed: 64,
    sizeScale: 2.28,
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
    population: 2,
    trainTime: 6,
    baseHp: 116,
    baseDamage: 15,
    attackRange: 56,
    attackCooldown: 1.67,
    moveSpeed: 120,
    sizeScale: 1.0,
    isArmored: true,
    blockChance: 0.25,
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
    baseHp: 46,
    baseDamage: 14,
    attackRange: 44,
    attackCooldown: 1.0,
    moveSpeed: 124,
    sizeScale: 0.76,
    headshotVulnerable: true,
  },
  meric: {
    id: 'meric',
    name: { 'zh-TW': '祭司', en: 'Meric' },
    tagline: { 'zh-TW': '治癒並淨化友軍。', en: 'Heals and cures allies.' },
    role: 'healer',
    cost: 0,
    population: 1,
    trainTime: 0,
    baseHp: 150,
    baseDamage: 0,
    attackRange: 260,
    attackCooldown: 1.6,
    moveSpeed: 98,
    sizeScale: 1.02,
    canUserControl: true,
    headshotVulnerable: false,
  },
  golden_archidon: {
    id: 'golden_archidon',
    name: { 'zh-TW': '黃金弓箭手', en: 'Golden Archidon' },
    tagline: { 'zh-TW': '傳奇黃金神射手！', en: 'Legendary Golden Archidon!' },
    role: 'ranged',
    cost: 0,
    population: 1,
    trainTime: 0,
    baseHp: 336,
    baseDamage: 45, // +135% dmg (19 * 2.35 ≈ 45 base)
    attackRange: 640,
    attackCooldown: 1.15,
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
    baseHp: 880, // Lv0 base: scales with Spearton Armory to ~1870 HP at Lv3
    baseDamage: 35, // Lv0 base: scales with Spearton Spear to 56 dmg at Lv3
    attackRange: 72,
    attackCooldown: 1.11, // +50% attack speed (1.67 / 1.5)
    moveSpeed: 94,
    sizeScale: 1.22,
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
    baseHp: 320,
    baseDamage: 48,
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
    baseHp: 832,
    baseDamage: 28,
    attackRange: 66,
    attackCooldown: 1.67,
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
    attackCooldown: 1.6,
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
    baseHp: 56,
    baseDamage: 15,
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
    baseHp: 70,
    baseDamage: 20,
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
    baseHp: 150,
    baseDamage: 7,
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
    baseHp: 100,
    baseDamage: 8,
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
    population: 1,
    trainTime: 0,
    baseHp: 476,
    baseDamage: 6,
    attackRange: 58,
    attackCooldown: 1.3,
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
    population: 1,
    trainTime: 0,
    baseHp: 2363,
    baseDamage: 120,
    attackRange: 110,
    attackCooldown: 2.2,
    moveSpeed: 74,
    sizeScale: 2.22,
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
    population: 1,
    trainTime: 0,
    baseHp: 3788,
    baseDamage: 30,
    attackRange: 118,
    attackCooldown: 1.0,
    moveSpeed: 68,
    sizeScale: 2.32,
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
    population: 1,
    trainTime: 0,
    baseHp: 576,
    baseDamage: 0,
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
    baseHp: 3976,
    baseDamage: 80,
    attackRange: 118,
    attackCooldown: 2.2,
    moveSpeed: 66,
    sizeScale: 2.42,
    isSplash: true,
    maxSplashTargets: 4,
    isArmored: true,
    isDead: true,
    stunImmune: true,
    knockbackResist: 1.0,
    canUserControl: false,
    headshotVulnerable: false,
  },
  kai_rider: {
    id: 'kai_rider',
    name: { 'zh-TW': '凱騎士', en: 'Kai Rider' },
    tagline: { 'zh-TW': '騎乘亡靈巨人的死靈統領！', en: 'Necromantic leader mounted on a Giant Dead!' },
    role: 'boss',
    cost: 0,
    population: 1,
    trainTime: 0,
    baseHp: 1976,
    baseDamage: 150,
    attackRange: 128,
    attackCooldown: 2.2,
    moveSpeed: 72,
    sizeScale: 2.52,
    isSplash: false,
    maxSplashTargets: 1,
    isArmored: true,
    isDead: true,
    stunImmune: true,
    knockbackResist: 1.0,
    canUserControl: false,
    headshotVulnerable: false,
  },
  griffon: {
    id: 'griffon',
    name: { 'zh-TW': '獅鷲大帝', en: 'Griffon the Great' },
    tagline: { 'zh-TW': '無人之地巨人之王！', en: "Leader of all Giants from No Man's Land!" },
    role: 'boss',
    cost: 0,
    population: 4,
    trainTime: 0,
    baseHp: 4976,
    baseDamage: 100,
    attackRange: 150,
    attackCooldown: 2.5,
    moveSpeed: 64,
    sizeScale: 3.05,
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
    population: 3,
    trainTime: 0,
    baseHp: 5798,
    baseDamage: 180,
    attackRange: 165,
    attackCooldown: 2.0,
    moveSpeed: 58,
    sizeScale: 3.30,
    isSplash: true,
    maxSplashTargets: 5,
    isArmored: true,
    stunImmune: true,
    knockbackResist: 1.0,
    headshotVulnerable: false,
  },
};

/** Canonical 14-track Armory baseline (deprecated archidonHelmet & giantClub remain 0). */
export const DEFAULT_ARMORY: Readonly<ArmoryUpgrades> = Object.freeze({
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
});

export function createDefaultUpgrades(): ArmoryUpgrades {
  return { ...DEFAULT_ARMORY };
}

export function createUpgradesAtTier(tier: number): ArmoryUpgrades {
  const t = Math.max(0, Math.min(3, Math.floor(tier)));
  return {
    minerPickaxe: t,
    minerBag: t,
    swordwrathSword: t,
    swordwrathHelmet: t,
    archidonBow: t,
    archidonHelmet: 0, // Canonical 14-track Armory: Archidon has no helmet upgrade track
    speartonSpear: t,
    speartonShield: t,
    speartonHelmet: t,
    magikillStaff: t,
    magikillMinions: t,
    giantClub: 0, // Canonical 14-track Armory: Giant has no club damage track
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
  statueGiantBonus = false,
  team?: Team
) {
  const base = UNIT_STATS[type];
  const skinCfg = SKINS[skin] || SKINS.classic;

  let hp = base.baseHp;
  let damage = base.baseDamage;
  let meleeDamage = base.baseDamage;
  let blastStunDuration = 1.0;
  let speed = base.moveSpeed;
  const attackCooldown = base.attackCooldown;
  let sizeScale = base.sizeScale;
  let blockChance = base.blockChance ?? 0;
  let goldCapacity = 100;
  let mineSpeedMult = 1;
  let weaponTier = 0;
  let armorTier = 0;
  let shieldTier = 0;
  let maxMinions = 2;

  switch (type) {
    case 'miner': {
      // Official SW:L Armory: Pickaxe +20% mining speed/lv, Bag +20%/lv (100/120/140/160)
      mineSpeedMult = 1 + upgrades.minerPickaxe * 0.2;
      goldCapacity = [100, 120, 140, 160][upgrades.minerBag] ?? 100;
      weaponTier = upgrades.minerPickaxe;
      armorTier = upgrades.minerBag;
      // Non-Classic & non-Vamp skins grant Miner +30 HP bonus
      if (skin !== 'classic' && skin !== 'vamp') hp += 30;
      break;
    }
    case 'clubman': {
      // Weaker primitive Clubman (85 HP, 8 dmg); does not scale with Swordwrath Sword
      hp = base.baseHp;
      damage = base.baseDamage;
      meleeDamage = base.baseDamage;
      break;
    }
    case 'swordwrath': {
      // 2x base HP (160) & 2.4x base dmg (28.8), restored moveSpeed & attackCooldown (+20%/lv scaling)
      damage = [28.8, 34.56, 40.32, 46.08][upgrades.swordwrathSword] ?? 28.8;
      meleeDamage = damage;
      hp = [160, 192, 224, 256][upgrades.swordwrathHelmet] ?? 160;
      speed *= 1 + upgrades.swordwrathHelmet * 0.1;
      weaponTier = upgrades.swordwrathSword;
      armorTier = upgrades.swordwrathHelmet;
      break;
    }
    case 'archidon': {
      // Canonical 14-track Armory: Archidon HP fixed at 70 (archidonHelmet ignored); Quiver +20%/lv dmg (10/12/14/16)
      damage = [10, 12, 14, 16][upgrades.archidonBow] ?? 10;
      meleeDamage = damage;
      hp = 70;
      weaponTier = upgrades.archidonBow;
      armorTier = 0;
      break;
    }
    case 'spearton': {
      // Official SW:L Wiki: Spear +25% dmg/lv (15/18.75/22.5/26.25), Helmet (+20%/lv) x Shield (+10%/lv) => 400..832 HP
      damage = [15, 18.75, 22.5, 26.25][upgrades.speartonSpear] ?? 15;
      meleeDamage = damage;
      hp = Math.round(400 * (1 + upgrades.speartonHelmet * 0.2) * (1 + upgrades.speartonShield * 0.1));
      blockChance = upgrades.speartonShield * 0.1;
      weaponTier = upgrades.speartonSpear;
      armorTier = upgrades.speartonHelmet;
      shieldTier = upgrades.speartonShield;
      break;
    }
    case 'magikill': {
      // Official SW:L: Staff scales Blast dmg (50 / 57.5 / 65 / 72.5) & stun duration (NO moveSpeed bonus); melee bonk = 5
      // Hat +1 max Minions/lv (2..5)
      damage = [50, 57.5, 65, 72.5][upgrades.magikillStaff] ?? 50;
      meleeDamage = MAGIKILL_MELEE_DAMAGE;
      blastStunDuration = getMagikillStunDuration(upgrades.magikillStaff);
      hp = 144;
      maxMinions = 2 + upgrades.magikillMinions; // 2..5
      weaponTier = upgrades.magikillStaff;
      armorTier = upgrades.magikillMinions;
      break;
    }
    case 'giant': {
      // Canonical 14-track Armory: giantClub ignored; +100% Giant base dmg (50 base, 2.5x vs Giants, 2x vs Statues)
      // giantGrowth +30%/lv HP (1000 / 1300 / 1600 / 1900)
      damage = 50;
      meleeDamage = 50;
      hp = [1000, 1300, 1600, 1900][upgrades.giantGrowth] ?? 1000;
      sizeScale = base.sizeScale * (1 + upgrades.giantGrowth * 0.08);
      weaponTier = 0;
      armorTier = upgrades.giantGrowth;
      if (statueGiantBonus) {
        hp *= 1.2;
        damage *= 1.2;
        meleeDamage *= 1.2;
        sizeScale *= 1.2;
      }
      break;
    }
    case 'griffon': {
      // Official SW:L Wiki: Griffon gains +10% / +20% / +30% HP from Giant Growth & +20% HP/size/dmg from Giant Statue
      hp = base.baseHp * (1 + upgrades.giantGrowth * 0.1);
      if (statueGiantBonus) {
        hp *= 1.2;
        damage *= 1.2;
        meleeDamage *= 1.2;
        sizeScale *= 1.2;
      }
      break;
    }
    case 'stone_giant': {
      if (statueGiantBonus) {
        hp *= 1.2;
        damage *= 1.2;
        meleeDamage *= 1.2;
        sizeScale *= 1.2;
      }
      break;
    }
    case 'final_boss': {
      // Statue Giant Model bonus applies to friendly Final Boss only (never enemy Stage 12 Final Boss)
      if (statueGiantBonus && team === 'player') {
        hp *= 1.2;
        damage *= 1.2;
        meleeDamage *= 1.2;
        sizeScale *= 1.2;
      }
      break;
    }
    case 'native_spearman': {
      blockChance = base.blockChance ?? 0.25;
      break;
    }
    case 'golden_spearton': {
      // Official SW:L: Lv0 base 880 HP / 35 dmg scales with Spearton Armory to 1870 HP / 56 dmg at Lv3!
      hp = Math.round(
        base.baseHp * (1 + upgrades.speartonHelmet * 0.25 + upgrades.speartonShield * 0.125)
      );
      damage = +(base.baseDamage * (1 + upgrades.speartonSpear * 0.2)).toFixed(2);
      meleeDamage = damage;
      blockChance = 0.25 + upgrades.speartonShield * 0.1;
      weaponTier = 3;
      armorTier = 3;
      shieldTier = 3;
      break;
    }
    case 'golden_archidon': {
      // Official SW:L: Lv0 base 19 dmg -> Lv3 25 dmg (UC headshot ~57-75)
      damage = Math.round(base.baseDamage * (1 + upgrades.archidonBow * 0.1));
      meleeDamage = damage;
      weaponTier = 3;
      armorTier = 3;
      break;
    }
    case 'elite_swordwrath':
    case 'elite_spearton':
    case 'elite_archidon': {
      weaponTier = 3;
      armorTier = 3;
      if (type === 'elite_spearton') {
        shieldTier = 3;
        blockChance = 0.3;
      }
      break;
    }
    case 'minion': {
      // Official SW:L Wiki: Minion stats fixed at 46 HP, 14 damage
      hp = 46;
      damage = 14;
      meleeDamage = 14;
      break;
    }
    default:
      break;
  }

  // Skin multipliers
  hp = Math.round(hp * (1 + skinCfg.hpBonusPct));
  speed = speed * (1 + skinCfg.speedBonusPct);

  const cost = Math.max(25, Math.round(base.cost * skinCfg.costMultiplier));
  const trainTime = Math.max(0.8, +(base.trainTime * skinCfg.trainTimeMultiplier).toFixed(2));

  return {
    hp,
    damage,
    meleeDamage,
    blastStunDuration,
    speed,
    attackCooldown,
    sizeScale,
    blockChance,
    goldCapacity,
    mineSpeedMult,
    weaponTier,
    armorTier,
    shieldTier,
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
  // Official SW:L Armory: Statue Size gives +100% hitpoints per level (1x / 2x / 3x / 4x), Classic Stone +25%!
  const mult = 1 + Math.max(0, Math.min(3, healthLevel));
  const texMult = texture === 'classic' ? 1.25 : 1.0;
  return Math.round(baseHp * mult * texMult);
}

/**
 * Official SW:L Statue passive Gold/sec:
 * - Statue Crown Lv0 returns 0 base passive gold (only +0.5/s if Full Skin Set is active)
 * - Statue Crown Lv1..3 adds +2 / +4 / +6 gold/sec
 */
export function getStatuePassiveGold(crownLevel: number, fullSkinSet: boolean): number {
  const lv = Math.max(0, Math.min(3, Math.floor(crownLevel)));
  const base = lv === 0 ? 0 : lv * 2.0;
  return base + (fullSkinSet ? 0.5 : 0);
}

export const computePassiveGoldPerSec = getStatuePassiveGold;
