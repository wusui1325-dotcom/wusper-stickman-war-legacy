import {
  AchievementConfig,
  Difficulty,
  EnemyWaveEvent,
  UnitType,
  WeeklyMissionConfig,
} from '../types/game';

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

/**
 * Official Stick War: Legacy Endless Deads wave progression:
 * - Night 1+: Deads
 * - Night 2+: Riser Deads
 * - Night 3+: Toxic Deads
 * - Night 4+: Spearton Deads
 * - Night 5+: Pouncer Deads
 * - Night 6+: Giant Deads
 * - Night 9+: Giant Spearton Deads
 * - Night 10+: Deadkais (NOT Night 7, and NO enemy Kai Riders in Endless Deads!)
 */
export function generateEndlessDeadsWaves(night: number, difficulty: Difficulty): EnemyWaveEvent[] {
  const diffMult = difficulty === 'insane' ? 1.45 : difficulty === 'hard' ? 1.2 : 1.0;
  const waves: EnemyWaveEvent[] = [];
  const totalWaves = Math.min(6, 3 + Math.floor(night / 2));

  for (let w = 0; w < totalWaves; w++) {
    const time = 10 + w * Math.max(11, 18 - Math.floor(night * 0.4));
    const units: Partial<Record<UnitType, number>> = {};

    const baseDeads = Math.round((3 + night * 1.4 + w * 1.5) * diffMult);
    units.dead = Math.min(18, baseDeads);

    if (night >= 2 && w >= 1) {
      units.riser_dead = Math.min(8, Math.round((1 + night * 0.5) * diffMult));
    }
    if (night >= 3) {
      units.toxic_dead = Math.min(8, Math.round((1 + (night - 2) * 0.6) * diffMult));
    }
    if (night >= 4 && w >= 1) {
      units.spearton_dead = Math.min(6, Math.round((1 + (night - 3) * 0.45) * diffMult));
    }
    if (night >= 5 && w >= 1) {
      units.pouncer_dead = Math.min(7, Math.round((1 + (night - 4) * 0.55) * diffMult));
    }
    if (night >= 6 && w === totalWaves - 1) {
      units.giant_dead = Math.min(4, Math.max(1, Math.floor((night - 4) / 2)));
    }
    if (night >= 9 && w === totalWaves - 1) {
      units.giant_spearton_dead = Math.min(3, Math.max(1, Math.floor((night - 7) / 2)));
    }
    if (night >= 10 && w >= totalWaves - 2) {
      units.deadkai = Math.min(3, Math.max(1, Math.floor((night - 8) / 2)));
    }

    waves.push({
      time,
      units,
      announce:
        w === totalWaves - 1
          ? { 'zh-TW': `第 ${night} 夜 — 最終屍潮來襲！`, en: `Night ${night} — Final Horde Wave!` }
          : undefined,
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
