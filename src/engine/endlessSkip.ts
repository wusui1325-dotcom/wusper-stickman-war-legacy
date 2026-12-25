import {
  ArmoryUpgrades,
  BattleUnit,
  Difficulty,
  EnemyWaveEvent,
  GlobalSaveData,
  SkinId,
  UnitType,
} from '../types/game';
import {
  generateEndlessDeadsWaves,
  getEndlessDifficultyMultipliers,
  getEndlessSpeartonDeadBaseHp,
} from '../data/missions';
import { computeUnitEffectiveStats, createUpgradesAtTier } from '../data/units';

export interface EndlessSkipEvaluation {
  canSkip: boolean;
  night: number;
  playerPower: number;
  requiredPower: number;
  enemyPower: number;
  ratio: number;
  combatUnitCount: number;
  minCombatUnits: number;
  remainingEnemies: number;
  allWavesSpawned?: boolean;
  reasonKey: 'ready' | 'no_army' | 'low_power';
}

export const SKIP_POWER_RATIO_THRESHOLD = 1.15;
export const SKIP_MIN_COMBAT_UNITS = 3;

const SKIN_COMBAT_MULT: Partial<Record<SkinId, number>> = {
  salvage: 1.0,
  classic: 1.0,
  leaf: 1.0,
  ice: 1.18,
  savage: 1.32,
  lava: 1.2,
  vamp: 1.25,
  undead: 1.18,
  voltaic: 1.26,
  pyroblaze: 1.25,
};

function getPlayerRoleFactor(type: UnitType, upgrades: ArmoryUpgrades): number {
  switch (type) {
    case 'miner':
      return 0.15;
    case 'swordwrath':
    case 'elite_swordwrath':
    case 'clubman':
      return 1.25;
    case 'archidon':
    case 'golden_archidon':
    case 'elite_archidon':
      return 2.5;
    case 'spearton':
    case 'golden_spearton':
    case 'elite_spearton':
    case 'native_spearman':
      return 1.85;
    case 'magikill':
      return 3.8 + (upgrades.magikillMinions || 0) * 0.4;
    case 'giant':
    case 'stone_giant':
    case 'griffon':
      return 2.8;
    case 'meric':
      return 2.0;
    case 'kai_rider':
      return 3.2;
    case 'minion':
      return 0.45;
    default:
      return 1.2;
  }
}

function computePlayerUnitScore(
  type: UnitType,
  currentHp: number,
  damage: number,
  attackCooldown: number,
  blockChance: number,
  skin: SkinId,
  upgrades: ArmoryUpgrades
): number {
  const ehp = Math.max(1, currentHp) / Math.max(0.35, 1 - blockChance * 0.7);
  const dps = Math.max(4, damage / Math.max(0.25, attackCooldown));
  const role = getPlayerRoleFactor(type, upgrades);
  const skinMult = SKIN_COMBAT_MULT[skin] ?? 1.0;
  return Math.sqrt(ehp * dps) * role * skinMult;
}

function computeEnemyUnitThreat(
  type: UnitType,
  hp: number,
  damage: number,
  attackCooldown: number
): number {
  let dps = damage / Math.max(0.25, attackCooldown);
  if (type === 'deadkai') {
    dps = 22.0;
  } else if (type === 'toxic_dead') {
    dps = Math.max(dps, 4.0) * 1.8;
  }
  let factor = 0.6;
  switch (type) {
    case 'dead':
      factor = 0.55;
      break;
    case 'riser_dead':
      factor = 0.62;
      break;
    case 'pouncer_dead':
      factor = 0.65;
      break;
    case 'toxic_dead':
      factor = 0.85;
      break;
    case 'spearton_dead':
      factor = 0.58;
      break;
    case 'giant_dead':
      factor = 0.92;
      break;
    case 'giant_spearton_dead':
      factor = 0.95;
      break;
    case 'deadkai':
      factor = 0.95;
      break;
    default:
      factor = 0.65;
  }
  return Math.sqrt(Math.max(1, hp) * Math.max(3.0, dps)) * factor;
}

function computeScaledEnemyWaveStats(
  type: UnitType,
  night: number,
  difficulty: Difficulty,
  enemyUpgrades: ArmoryUpgrades
): { hp: number; damage: number; attackCooldown: number } {
  const eff = computeUnitEffectiveStats(type, enemyUpgrades, 'classic', false);
  const baseHp = type === 'spearton_dead' ? getEndlessSpeartonDeadBaseHp(night) : eff.hp;
  const { hpMult, dmgMult } = getEndlessDifficultyMultipliers(difficulty);
  const nightHpMult = 1 + (night - 1) * 0.12;
  const nightDmgMult = 1 + (night - 1) * 0.08;
  return {
    hp: Math.round(baseHp * hpMult * nightHpMult),
    damage: eff.damage * dmgMult * nightDmgMult,
    attackCooldown: eff.attackCooldown,
  };
}

function computeWavesThreat(
  waves: (EnemyWaveEvent & { spawned?: boolean })[],
  night: number,
  difficulty: Difficulty,
  liveEnemies: BattleUnit[] = []
): { enemyPower: number; remainingEnemies: number } {
  const enemyUpgrades = createUpgradesAtTier(Math.min(3, Math.floor(night / 3)));
  const waveScores: number[] = [];
  let remainingEnemies = 0;

  // Live enemies currently on the battlefield count as an active wave
  if (liveEnemies.length > 0) {
    let liveScore = 0;
    for (const u of liveEnemies) {
      remainingEnemies += 1;
      liveScore += computeEnemyUnitThreat(u.type, u.hp, u.damage, u.attackCooldown);
    }
    waveScores.push(liveScore);
  }

  // Unspawned waves
  for (const w of waves) {
    if (w.spawned) continue;
    let wScore = 0;
    for (const [rawType, count] of Object.entries(w.units)) {
      const cnt = count || 0;
      if (cnt <= 0) continue;
      const type = rawType as UnitType;
      remainingEnemies += cnt;
      const scaled = computeScaledEnemyWaveStats(type, night, difficulty, enemyUpgrades);
      wScore += computeEnemyUnitThreat(type, scaled.hp, scaled.damage, scaled.attackCooldown) * cnt;
    }
    if (wScore > 0) waveScores.push(wScore);
  }

  if (waveScores.length === 0) {
    return { enemyPower: 0, remainingEnemies: 0 };
  }
  const peak = Math.max(...waveScores);
  const total = waveScores.reduce((a, b) => a + b, 0);
  // Staggered waves arrive sequentially rather than all simultaneously
  const enemyPower = peak + 0.38 * (total - peak);
  return { enemyPower, remainingEnemies };
}

function finalizeEvaluation(
  night: number,
  rawArmyPower: number,
  hasFrontline: boolean,
  hasBackline: boolean,
  combatUnitCount: number,
  statueHp: number,
  barricadeHp: number,
  castleArchidonLevel: number,
  enemyPower: number,
  remainingEnemies: number
): EndlessSkipEvaluation {
  let armyPower = rawArmyPower;
  if (hasFrontline && hasBackline) {
    armyPower *= 1.15;
  }
  const defenseBonus =
    Math.max(0, statueHp) * 0.05 +
    Math.max(0, barricadeHp) * 0.12 +
    (castleArchidonLevel || 0) * 55;
  const playerPower = Math.round(armyPower + Math.min(defenseBonus, armyPower * 0.35));
  const roundedEnemyPower = Math.round(enemyPower);
  const requiredPower = Math.round(enemyPower * SKIP_POWER_RATIO_THRESHOLD);
  const ratio = enemyPower > 0 ? playerPower / enemyPower : 99;

  // If no enemies remain at all, allow instant skip
  if (remainingEnemies <= 0 || enemyPower <= 0) {
    return {
      canSkip: true,
      night,
      playerPower,
      requiredPower: 0,
      enemyPower: 0,
      ratio: 99,
      combatUnitCount,
      minCombatUnits: SKIP_MIN_COMBAT_UNITS,
      remainingEnemies: 0,
      reasonKey: 'ready',
    };
  }

  if (combatUnitCount < SKIP_MIN_COMBAT_UNITS) {
    return {
      canSkip: false,
      night,
      playerPower,
      requiredPower,
      enemyPower: roundedEnemyPower,
      ratio,
      combatUnitCount,
      minCombatUnits: SKIP_MIN_COMBAT_UNITS,
      remainingEnemies,
      reasonKey: 'no_army',
    };
  }

  const canSkip = ratio >= SKIP_POWER_RATIO_THRESHOLD;
  return {
    canSkip,
    night,
    playerPower,
    requiredPower,
    enemyPower: roundedEnemyPower,
    ratio,
    combatUnitCount,
    minCombatUnits: SKIP_MIN_COMBAT_UNITS,
    remainingEnemies,
    reasonKey: canSkip ? 'ready' : 'low_power',
  };
}

export function evaluateEndlessSkipFromBattle(params: {
  night: number;
  difficulty: Difficulty;
  units: BattleUnit[];
  playerQueue: { type: UnitType }[];
  waves: (EnemyWaveEvent & { spawned?: boolean })[];
  playerUpgrades: ArmoryUpgrades;
  playerEquippedSkins: Partial<Record<UnitType, SkinId>>;
  playerStatueModel: string;
  playerStatueHp: number;
  playerBarricadeHp: number;
  queuedEnemies?: { type: UnitType; isChampion?: boolean }[];
}): EndlessSkipEvaluation {
  const {
    night,
    difficulty,
    units,
    playerQueue,
    waves,
    playerUpgrades,
    playerEquippedSkins,
    playerStatueModel,
    playerStatueHp,
    playerBarricadeHp,
    queuedEnemies,
  } = params;

  const isGiantStatue = playerStatueModel === 'giant';
  let rawArmyPower = 0;
  let combatUnitCount = 0;
  let hasFrontline = false;
  let hasBackline = false;

  const liveEnemies: BattleUnit[] = [];

  for (const u of units) {
    if (u.state === 'dead' || u.hp <= 0) continue;
    if (u.team === 'enemy') {
      liveEnemies.push(u);
      continue;
    }
    if (u.type !== 'miner' && u.type !== 'minion') {
      combatUnitCount += 1;
    }
    if (
      u.type === 'spearton' ||
      u.type === 'giant' ||
      u.type === 'swordwrath' ||
      u.type === 'golden_spearton' ||
      u.type === 'elite_spearton' ||
      u.type === 'elite_swordwrath' ||
      u.type === 'griffon' ||
      u.type === 'stone_giant'
    ) {
      hasFrontline = true;
    }
    if (
      u.type === 'archidon' ||
      u.type === 'magikill' ||
      u.type === 'golden_archidon' ||
      u.type === 'elite_archidon'
    ) {
      hasBackline = true;
    }
    rawArmyPower += computePlayerUnitScore(
      u.type,
      u.hp,
      u.damage,
      u.attackCooldown,
      u.blockChance || 0,
      u.skin,
      playerUpgrades
    );
  }

  for (const q of playerQueue) {
    const skin = playerEquippedSkins[q.type] || 'classic';
    const eff = computeUnitEffectiveStats(q.type, playerUpgrades, skin, isGiantStatue);
    if (q.type !== 'miner' && q.type !== 'minion') {
      combatUnitCount += 1;
    }
    if (q.type === 'spearton' || q.type === 'giant' || q.type === 'swordwrath') {
      hasFrontline = true;
    }
    if (q.type === 'archidon' || q.type === 'magikill') {
      hasBackline = true;
    }
    rawArmyPower += computePlayerUnitScore(
      q.type,
      eff.hp,
      eff.damage,
      eff.attackCooldown,
      eff.blockChance,
      skin,
      playerUpgrades
    );
  }

  const allWaves = queuedEnemies && queuedEnemies.length > 0
    ? [
        ...waves,
        {
          time: 0,
          spawned: false,
          units: queuedEnemies.reduce<Partial<Record<UnitType, number>>>((acc, item) => {
            acc[item.type] = (acc[item.type] || 0) + 1;
            return acc;
          }, {}),
        },
      ]
    : waves;
  const { enemyPower, remainingEnemies } = computeWavesThreat(allWaves, night, difficulty, liveEnemies);
  const res = finalizeEvaluation(
    night,
    rawArmyPower,
    hasFrontline,
    hasBackline,
    combatUnitCount,
    playerStatueHp,
    playerBarricadeHp,
    playerUpgrades.castleArchidon,
    enemyPower,
    remainingEnemies
  );
  res.allWavesSpawned = waves.every((w) => w.spawned);
  return res;
}

export function evaluateEndlessSkipFromSave(save: GlobalSaveData): EndlessSkipEvaluation {
  const es = save.endlessSave;
  const night = es.night || 1;
  const isGiantStatue = save.equippedStatueModel === 'giant';

  let rawArmyPower = 0;
  let combatUnitCount = 0;
  let hasFrontline = false;
  let hasBackline = false;

  for (const savedUnit of es.survivingArmy || []) {
    const type = savedUnit.type;
    const skin = savedUnit.skin || (save.equippedSkins as Partial<Record<UnitType, SkinId>>)[type] || 'classic';
    const eff = computeUnitEffectiveStats(type, es.upgrades, skin, isGiantStatue);
    const hpRatio = es.barricadeActiveTonight ? 1 : Math.min(1, Math.max(0.05, savedUnit.hpRatio ?? 1));
    if (type !== 'miner' && type !== 'minion') {
      combatUnitCount += 1;
    }
    if (
      type === 'spearton' ||
      type === 'giant' ||
      type === 'swordwrath' ||
      type === 'golden_spearton' ||
      type === 'elite_spearton' ||
      type === 'elite_swordwrath' ||
      type === 'griffon' ||
      type === 'stone_giant'
    ) {
      hasFrontline = true;
    }
    if (
      type === 'archidon' ||
      type === 'magikill' ||
      type === 'golden_archidon' ||
      type === 'elite_archidon'
    ) {
      hasBackline = true;
    }
    rawArmyPower += computePlayerUnitScore(
      type,
      eff.hp * hpRatio,
      eff.damage,
      eff.attackCooldown,
      eff.blockChance,
      skin,
      es.upgrades
    );
  }

  const waves = generateEndlessDeadsWaves(night, es.difficulty);
  const { enemyPower, remainingEnemies } = computeWavesThreat(waves, night, es.difficulty);
  const barricadeHp = es.barricadeActiveTonight ? es.barricadeHp || 0 : 0;

  const res = finalizeEvaluation(
    night,
    rawArmyPower,
    hasFrontline,
    hasBackline,
    combatUnitCount,
    es.statueHp || 0,
    barricadeHp,
    es.upgrades.castleArchidon,
    enemyPower,
    remainingEnemies
  );
  res.allWavesSpawned = false;
  return res;
}
