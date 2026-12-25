import {
  AchievementConfig,
  Difficulty,
  EnemyWaveEvent,
  UnitType,
  WeeklyMissionConfig,
} from '../types/game';
import { getEndlessNightMutator } from './endlessExtras';

export const WEEKLY_MISSIONS: WeeklyMissionConfig[] = [
  {
    id: 'weekly_1',
    number: 1,
    name: { 'zh-TW': '凱騎士的復仇', en: "Kai Rider's Vengeance" },
    description: {
      'zh-TW': '死靈統領凱騎士率領亡靈大軍突襲！你只有精銳弓箭手、矛士與巫師可迎戰！',
      en: 'Kai Rider marches with the Undead Horde! Defend and shatter the Chaos monument using Speartons, Archidons & Magikill!',
    },
    biome: 'dead_forest',
    objective: 'destroy_statue',
    playerStartingGold: 1200,
    enemyStartingGold: 1200,
    enemyStatueHp: 3000,
    enemySkin: 'undead',
    enemyUpgradeTier: 2,
    enemyAllowedUnits: ['miner', 'dead', 'toxic_dead', 'pouncer_dead', 'deadkai'],
    enemyInitialUnits: { miner: 4, dead: 6, toxic_dead: 3 },
    enemyReinforcements: { kai_rider: 1, pouncer_dead: 4, riser_dead: 5 },
    aiStyle: 'rush',
    allowedPlayerUnits: ['miner', 'archidon', 'spearton', 'magikill'],
    upgradeBudget: 12,
    rewardGems: 200,
    rewardStars: 3,
  },
  {
    id: 'weekly_2',
    number: 2,
    name: { 'zh-TW': '巨人峽谷之戰', en: 'Clash of the Titans' },
    description: {
      'zh-TW': '開局擁有 3500 黃金！組建你的巨人與巫師軍團正面對抗敵方巨人王！',
      en: 'Start with 3500 Gold! Build Giants and Magikill to clash head-on with enemy Titans!',
    },
    biome: 'dark_barrens',
    objective: 'destroy_statue',
    playerStartingGold: 3500,
    enemyStartingGold: 3500,
    enemyStatueHp: 4200,
    enemySkin: 'voltaic',
    enemyUpgradeTier: 3,
    enemyAllowedUnits: ['miner', 'giant', 'magikill', 'archidon'],
    enemyInitialUnits: { miner: 4, giant: 2, archidon: 4 },
    enemyReinforcements: { griffon: 1, giant: 2 },
    aiStyle: 'giant_push',
    allowedPlayerUnits: ['miner', 'swordwrath', 'archidon', 'spearton', 'magikill', 'giant'],
    upgradeBudget: 18,
    rewardGems: 280,
    rewardStars: 4,
  },
  {
    id: 'weekly_3',
    number: 3,
    name: { 'zh-TW': '血月劍刃狂潮', en: 'Vampiric Blade Storm' },
    description: {
      'zh-TW': '吸血鬼劍士在黑夜降臨前源源不絕來襲！構築防線撐過 110 秒！',
      en: 'Vamp-skinned Swordwrath swarm under a crimson sky! Hold your statue for 110 seconds!',
    },
    biome: 'volcanic',
    objective: 'survive_sunset',
    surviveDuration: 110,
    playerStartingGold: 1100,
    enemyStartingGold: 0,
    enemyStatueHp: 0,
    enemySkin: 'vamp',
    enemyUpgradeTier: 3,
    enemyAllowedUnits: ['swordwrath', 'spearton'],
    enemyInitialUnits: {},
    enemyReinforcements: {},
    enemyWaves: [
      { time: 8, units: { swordwrath: 5 }, skin: 'vamp' },
      { time: 28, units: { swordwrath: 7, spearton: 2 }, skin: 'vamp' },
      { time: 52, units: { swordwrath: 10, spearton: 3 }, skin: 'vamp', champion: true },
      { time: 78, units: { swordwrath: 12, giant: 1 }, skin: 'vamp' },
    ],
    aiStyle: 'ambush',
    allowedPlayerUnits: ['miner', 'swordwrath', 'archidon', 'spearton', 'magikill', 'giant'],
    upgradeBudget: 14,
    rewardGems: 250,
    rewardStars: 3,
    hasBarricades: true,
  },
  {
    id: 'weekly_4',
    number: 4,
    name: { 'zh-TW': '爆破淘金大亂鬥', en: 'Pyroblaze Gold Rush' },
    description: {
      'zh-TW': '中央金礦爭奪戰！敵軍全體穿戴烈焰爆破皮膚，陣亡時會引發猛烈爆炸！',
      en: 'Center Gold Rush against Pyroblaze armies that violently detonate on death!',
    },
    biome: 'desert',
    objective: 'destroy_statue',
    playerStartingGold: 900,
    enemyStartingGold: 900,
    enemyStatueHp: 3200,
    enemySkin: 'pyroblaze',
    enemyUpgradeTier: 3,
    enemyAllowedUnits: ['miner', 'swordwrath', 'archidon', 'spearton', 'giant'],
    enemyInitialUnits: { miner: 6, swordwrath: 4, archidon: 3 },
    enemyReinforcements: { giant: 2, swordwrath: 8 },
    aiStyle: 'rush',
    allowedPlayerUnits: ['miner', 'swordwrath', 'archidon', 'spearton', 'magikill', 'giant'],
    upgradeBudget: 16,
    rewardGems: 300,
    rewardStars: 4,
    goldRushCenter: true,
  },
  {
    id: 'weekly_5',
    number: 5,
    name: { 'zh-TW': '末日巨神降臨', en: 'Wrath of the Final Boss' },
    description: {
      'zh-TW': '終極挑戰！攻破重重防線並與最終首領展開決死一戰！',
      en: 'Ultimate challenge: breach the elite fortress and slay the Final Boss!',
    },
    biome: 'ice_hills',
    objective: 'destroy_statue',
    playerStartingGold: 1800,
    enemyStartingGold: 1800,
    enemyStatueHp: 4500,
    enemySkin: 'lava',
    enemyUpgradeTier: 3,
    enemyAllowedUnits: ['miner', 'swordwrath', 'archidon', 'spearton', 'magikill', 'giant'],
    enemyInitialUnits: { miner: 6, spearton: 4, archidon: 5, magikill: 1 },
    enemyReinforcements: { giant: 2, magikill: 2, spearton: 4 },
    aiStyle: 'boss',
    allowedPlayerUnits: ['miner', 'swordwrath', 'archidon', 'spearton', 'magikill', 'giant'],
    upgradeBudget: 20,
    rewardGems: 450,
    rewardStars: 5,
    hasFinalBoss: true,
  },
];

export interface EndlessDifficultyMultipliers {
  countMult: number;
  hpMult: number;
  dmgMult: number;
}

/**
 * Balanced Endless Deads difficulty multipliers avoiding the legacy count*stat double-dip
 * (previous Insane was 1.45 * 1.6 = 2.32x HP & DPS).
 */
export function getEndlessDifficultyMultipliers(difficulty: Difficulty): EndlessDifficultyMultipliers {
  if (difficulty === 'insane') {
    return { countMult: 1.25, hpMult: 1.4, dmgMult: 1.32 };
  }
  if (difficulty === 'hard') {
    return { countMult: 1.12, hpMult: 1.2, dmgMult: 1.18 };
  }
  return { countMult: 1.0, hpMult: 1.0, dmgMult: 1.0 };
}

/**
 * Smooth Spearton Dead HP ramp eliminating the abrupt Night 4 14.6x HP cliff (straight to 2000).
 */
export function getEndlessSpeartonDeadBaseHp(night: number): number {
  if (night <= 4) return 750;
  if (night === 5) return 1050;
  if (night === 6) return 1350;
  if (night === 7) return 1650;
  return 2000;
}

/**
 * Tiered Endless Deads kill bounty rewarding tougher specials & bosses fairly.
 */
export function getEndlessKillBounty(type: UnitType, isChampion = false): number {
  let base = 28;
  switch (type) {
    case 'dead':
    case 'riser_dead':
      base = 28;
      break;
    case 'pouncer_dead':
      base = 38;
      break;
    case 'toxic_dead':
      base = 42;
      break;
    case 'spearton_dead':
      base = 65;
      break;
    case 'deadkai':
      base = 95;
      break;
    case 'giant_dead':
      base = 140;
      break;
    case 'giant_spearton_dead':
      base = 180;
      break;
    default:
      base = 32;
      break;
  }
  return isChampion ? Math.round(base * 1.6) : base;
}

export type EndlessNightTheme =
  | 'blood_moon'
  | 'swarm'
  | 'ambush'
  | 'blight'
  | 'iron_wall'
  | 'predator'
  | 'necromancer';

export function getEndlessNightTheme(night: number): EndlessNightTheme {
  if (night >= 5 && night % 5 === 0) return 'blood_moon';
  if (night === 1) return 'swarm';
  if (night === 2) return 'ambush';
  if (night === 3) return 'blight';
  if (night === 4) return 'iron_wall';
  const mod = night % 6;
  if (mod === 0) return 'swarm';
  if (mod === 1) return 'predator';
  if (mod === 2) return 'ambush';
  if (mod === 3) return 'blight';
  if (mod === 4) return 'iron_wall';
  return night >= 10 ? 'necromancer' : 'swarm';
}

const ENDLESS_THEME_LABELS: Record<EndlessNightTheme, { 'zh-TW': string; en: string }> = {
  blood_moon: { 'zh-TW': '血月狂潮', en: 'Blood Moon Surge' },
  swarm: { 'zh-TW': '屍海奔湧', en: 'Swarm Tide' },
  ambush: { 'zh-TW': '破土伏擊', en: 'Rising Ambush' },
  blight: { 'zh-TW': '毒霧齊射', en: 'Blight Volley' },
  iron_wall: { 'zh-TW': '鐵壁軍團', en: 'Iron Wall Legion' },
  predator: { 'zh-TW': '獵犬夜襲', en: 'Predator Pack' },
  necromancer: { 'zh-TW': '死靈浪潮', en: 'Necromancer Tide' },
};

/**
 * Reworked Endless Deads wave progression:
 * - Preserves canonical SW:L unlock nights (N1 Dead, N2 Riser, N3 Toxic, N4 Spearton,
 *   N5 Pouncer, N6 Giant, N9 Giant Spearton, N10 Deadkai; NO Kai Riders).
 * - Starts wave 0 at t=2.5s (no 10s dead air) with organic pacing & dynamic pull-forward.
 * - Rotating themed nights + Blood Moon Champion boss milestones every 5th night.
 * - Applies countMult consistently across ALL zombie types (including Giants & Deadkais)
 *   and scales smoothly beyond Night 14 instead of freezing at 274 enemies.
 */
export function generateEndlessDeadsWaves(night: number, difficulty: Difficulty): EnemyWaveEvent[] {
  const safeNight = Math.max(1, Math.floor(night));
  const { countMult } = getEndlessDifficultyMultipliers(difficulty);
  const theme = getEndlessNightTheme(safeNight);
  const mutator = getEndlessNightMutator(safeNight);
  const isBloodMoon = theme === 'blood_moon';
  const lateOver = Math.max(0, safeNight - 12);
  const lateScale = safeNight > 12 ? 1 + lateOver * 0.035 : 1;
  const totalWaves = Math.min(8, 3 + Math.floor(safeNight / 2) + (safeNight >= 16 ? Math.floor((safeNight - 14) / 6) : 0));
  const gapSec = Math.max(11, 17 - Math.floor(safeNight * 0.35));

  const scaleCount = (raw: number, cap: number, min = 0): number => {
    const val = Math.round(raw * countMult * lateScale);
    return Math.min(cap, Math.max(min, val));
  };

  const themeLabel = ENDLESS_THEME_LABELS[theme];
  const waves: EnemyWaveEvent[] = [];

  // Smooth progressive per-wave caps (zero step cliff at Night 14 -> 15!)
  const deadCap = Math.min(30, 18 + Math.floor(lateOver * 0.65));
  const specialCap = Math.min(11, 7 + Math.floor(lateOver * 0.28));
  const giantCap = Math.min(6, 4 + Math.floor(lateOver * 0.14));
  const eliteCap = Math.min(5, 3 + Math.floor(lateOver * 0.12));

  for (let w = 0; w < totalWaves; w++) {
    const time = w === 0 ? 2.5 : +(2.5 + w * gapSec).toFixed(1);
    const isFinal = w === totalWaves - 1;
    const isLateWave = w >= Math.max(1, totalWaves - 2);
    const waveFrac = (w + 1) / totalWaves;
    const units: Partial<Record<UnitType, number>> = {};

    // Core shambler backbone
    const swarmBoost =
      (theme === 'swarm' ? 1.24 : theme === 'blood_moon' ? 1.12 : 1.0) *
      (mutator === 'flesh_tide' ? 1.15 : 1.0);
    units.dead = scaleCount((3.0 + safeNight * 1.12 + w * 1.35) * swarmBoost, deadCap, 2);

    // Night 2+: Riser Deads (ambushers, kept fair & telegraphed)
    if (safeNight >= 2 && (w >= 1 || theme === 'ambush')) {
      const ambushBoost = (theme === 'ambush' ? 1.32 : 1.0) * (mutator === 'flesh_tide' ? 1.15 : 1.0);
      units.riser_dead = scaleCount((0.95 + safeNight * 0.36 + waveFrac * 0.7) * ambushBoost, specialCap, 1);
    }

    // Night 3+: Toxic Deads
    if (safeNight >= 3 && (w >= 0 || theme === 'blight')) {
      const blightBoost = (theme === 'blight' ? 1.34 : 1.0) * (mutator === 'toxic_fog' ? 1.22 : 1.0);
      units.toxic_dead = scaleCount((0.75 + (safeNight - 2) * 0.45 + (isFinal ? 0.9 : 0)) * blightBoost, specialCap, w === 0 && theme !== 'blight' ? 0 : 1);
      if (units.toxic_dead === 0) delete units.toxic_dead;
    }

    // Night 4+: Spearton Deads (smooth HP ramp in getEndlessSpeartonDeadBaseHp!)
    if (safeNight >= 4 && (w >= 1 || theme === 'iron_wall' || isBloodMoon)) {
      const wallBoost = theme === 'iron_wall' ? 1.36 : isBloodMoon ? 1.18 : 1.0;
      units.spearton_dead = scaleCount((0.85 + (safeNight - 3) * 0.36 + (isFinal ? 0.7 : 0)) * wallBoost, Math.min(9, 6 + Math.floor(lateOver * 0.22)), 1);
    }

    // Night 5+: Pouncer Deads
    if (safeNight >= 5 && (w >= 1 || theme === 'predator')) {
      const predBoost = theme === 'predator' ? 1.36 : 1.0;
      units.pouncer_dead = scaleCount((0.9 + (safeNight - 4) * 0.42 + waveFrac * 0.65) * predBoost, specialCap, 1);
    }

    // Night 6+: Giant Deads (scales with countMult consistently!)
    if (safeNight >= 6 && (isFinal || (safeNight >= 12 && isLateWave && theme === 'iron_wall'))) {
      const gRaw = (0.75 + (safeNight - 5) * 0.3) * (isFinal ? 1.0 : 0.6) * (theme === 'iron_wall' || isBloodMoon ? 1.2 : 1.0);
      units.giant_dead = scaleCount(gRaw, giantCap, isFinal ? 1 : 0);
      if (units.giant_dead === 0) delete units.giant_dead;
    }

    // Night 9+: Giant Spearton Deads (scales with countMult consistently!)
    if (safeNight >= 9 && (isFinal || (safeNight >= 15 && isLateWave && isBloodMoon))) {
      const gsRaw = (0.72 + (safeNight - 8) * 0.25) * (isFinal ? 1.0 : 0.6) * (theme === 'iron_wall' || isBloodMoon ? 1.22 : 1.0);
      units.giant_spearton_dead = scaleCount(gsRaw, eliteCap, isFinal ? 1 : 0);
      if (units.giant_spearton_dead === 0) delete units.giant_spearton_dead;
    }

    // Night 10+: Deadkais (scales with countMult consistently; never enemy Kai Riders!)
    if (safeNight >= 10 && (isLateWave || theme === 'necromancer')) {
      const dkRaw = (0.68 + (safeNight - 9) * 0.22) * (theme === 'necromancer' ? 1.32 : 1.0) * (isFinal ? 1.12 : 0.68);
      units.deadkai = scaleCount(dkRaw, eliteCap, isFinal ? 1 : 0);
      if (units.deadkai === 0) delete units.deadkai;
    }

    // Blood Moon Champion milestone on every 5th night's final wave!
    const champion = isBloodMoon && isFinal;
    if (champion) {
      if (safeNight >= 10 && (units.giant_spearton_dead || 0) < 1) {
        units.giant_spearton_dead = 1;
      } else if (safeNight >= 6 && (units.giant_dead || 0) < 1) {
        units.giant_dead = 1;
      } else if (safeNight === 5 && (units.spearton_dead || 0) < 1) {
        units.spearton_dead = 1;
      }
    }

    let announce: { 'zh-TW': string; en: string } | undefined;
    if (isFinal) {
      announce = isBloodMoon
        ? {
            'zh-TW': `第 ${safeNight} 夜 — 血月首領屍潮降臨！`,
            en: `Night ${safeNight} — Blood Moon Champion Horde!`,
          }
        : {
            'zh-TW': `第 ${safeNight} 夜 — 最終屍潮來襲！`,
            en: `Night ${safeNight} — Final Horde Wave!`,
          };
    } else if (w === 0 && safeNight >= 2) {
      announce = {
        'zh-TW': `第 ${safeNight} 夜 · ${themeLabel['zh-TW']}`,
        en: `Night ${safeNight} · ${themeLabel.en}`,
      };
    }

    waves.push({
      time,
      units,
      champion: champion || undefined,
      announce,
    });
  }

  return waves;
}

export const ACHIEVEMENTS: AchievementConfig[] = [
  {
    id: 'first_victory',
    name: { 'zh-TW': '秩序初勝', en: 'First Blood of Order' },
    description: { 'zh-TW': '贏得你的第一場戰役勝利。', en: 'Win your very first Campaign battle.' },
    rewardGems: 100,
    icon: '⚔️',
  },
  {
    id: 'headshot_master',
    name: { 'zh-TW': '百步穿楊', en: 'Headshot Master' },
    description: { 'zh-TW': '累計達成 25 次爆頭擊中。', en: 'Land 25 Headshots across battles.' },
    rewardGems: 150,
    icon: '🎯',
  },
  {
    id: 'gold_tycoon',
    name: { 'zh-TW': '黃金帝國', en: 'Gold Tycoon' },
    description: { 'zh-TW': '累計開採 20,000 黃金。', en: 'Mine a total of 20,000 Gold.' },
    rewardGems: 150,
    icon: '🪙',
  },
  {
    id: 'conqueror',
    name: { 'zh-TW': '伊納莫塔征服者', en: 'Conqueror of Inamorta' },
    description: { 'zh-TW': '擊敗最終首領並通關全部 12 關主線戰役！', en: 'Defeat the Final Boss and complete all 12 Campaign stages!' },
    rewardGems: 500,
    icon: '👑',
  },
  {
    id: 'dead_survivor_5',
    name: { 'zh-TW': '長夜守望者', en: 'Night Watcher' },
    description: { 'zh-TW': '在無盡殭屍模式存活至第 5 夜。', en: 'Survive to Night 5 in Endless Deads.' },
    rewardGems: 200,
    icon: '🌙',
  },
  {
    id: 'dead_survivor_10',
    name: { 'zh-TW': '亡靈剋星', en: 'Undead Slayer' },
    description: { 'zh-TW': '在無盡殭屍模式存活至第 10 夜！', en: 'Survive to Night 10 in Endless Deads!' },
    rewardGems: 450,
    icon: '💀',
  },
  {
    id: 'crown_champion',
    name: { 'zh-TW': '伊納莫塔之冠', en: 'Crown of Inamorta' },
    description: { 'zh-TW': '贏得一次錦標賽總冠軍！', en: 'Win the Crown of Inamorta Tournament!' },
    rewardGems: 400,
    icon: '🏆',
  },
  {
    id: 'skin_collector',
    name: { 'zh-TW': '軍備收藏家', en: 'Skin Collector' },
    description: { 'zh-TW': '解鎖 6 件兵種或雕像皮膚。', en: 'Unlock 6 unit or statue skins.' },
    rewardGems: 250,
    icon: '🎨',
  },
  {
    id: 'slayer_500',
    name: { 'zh-TW': '千軍斬將', en: 'Warlord' },
    description: { 'zh-TW': '累計擊殺 300 名敵軍單位。', en: 'Defeat 300 enemy units.' },
    rewardGems: 300,
    icon: '🔥',
  },
];

export const DAILY_REWARDS = [
  { day: 1, gems: 120, spell: 'miner_hustle' as const, count: 2 },
  { day: 2, gems: 180, spell: 'swordwrath_rage' as const, count: 2 },
  { day: 3, gems: 250, spell: 'archidon_rain' as const, count: 2 },
  { day: 4, gems: 320, spell: 'spearton_madness' as const, count: 2 },
  { day: 5, gems: 450, spell: 'golden_spearton' as const, count: 1 },
  { day: 6, gems: 600, spell: 'lightning_storm' as const, count: 1 },
  { day: 7, gems: 1000, spell: 'griffon' as const, count: 1 },
];
