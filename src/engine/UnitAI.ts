import {
  ArmyCommand,
  BarricadeEntity,
  BattleUnit,
  GoldMine,
  StatueEntity,
  Team,
  UnitType,
} from '../types/game';
import { UNIT_STATS } from '../data/units';
import {
  addFloatingText,
  applyDamageToStatue,
  applyDamageToUnit,
  CombatContext,
  performEarthquake,
  spawnParticles,
  unitHasSkin,
} from './Combat';
import { soundEngine } from '../audio/SoundEngine';

export interface AIUpdateContext extends CombatContext {
  worldWidth: number;
  mines: GoldMine[];
  barricades: BarricadeEntity[];
  playerCommand: ArmyCommand;
  enemyCommand: ArmyCommand;
  minerHustleTimer: Record<Team, number>;
  goldenStatueBonus: Record<Team, boolean>;
  playerUpgradesMinerSpeed: number;
  enemyUpgradesMinerSpeed: number;
  maxMinionsPerMagikill: Record<Team, number>;
  humanControlledUnitId: number | null;
  onGoldMined: (team: Team, amount: number) => void;
  startSpearThrow: (unit: BattleUnit, tx: number, ty: number) => void;
  startSummonRitual: (unit: BattleUnit) => void;
  getMagikillMeleeCd: (unitId: number) => number;
  setMagikillMeleeCd: (unitId: number, cd: number) => void;
  tryActivateMericBarrier: (unit: BattleUnit) => boolean;
  onRiserEmergenceHit?: (riser: BattleUnit) => void;
  scheduleNockAnim?: (unit: BattleUnit, delaySec: number) => void;
  formationSlots?: Map<number, { x: number; y: number; row: number; col: number }>;
}

export const FORMATION_LANES = [0.20, 0.40, 0.60, 0.80] as const;

/** Canonical SW:L contact progress frame shared identically by AI and User Control. */
export function getUnitAttackHitFrame(unit: BattleUnit): number {
  const stats = UNIT_STATS[unit.type];
  if (stats.role === 'giant' || stats.role === 'boss') return 0.62;
  if (stats.isRanged && !unit.isCrawling) return 0.44;
  if (unit.type === 'magikill') return unit.attackVariant === 2 ? 0.48 : 0.52;
  if (unit.type === 'swordwrath' || unit.type === 'elite_swordwrath') {
    if (unit.attackVariant === 0) return 0.52; // overhead chop
    if (unit.attackVariant === 1) return 0.48; // upward slash
    return 0.54; // heavy cleave
  }
  return 0.50;
}

/** Canonical SW:L attack animation speed shared by AI and User Control. */
export function getUnitAttackAnimSpeed(unit: BattleUnit, isUserControl = false): number {
  const stats = UNIT_STATS[unit.type];
  if (unit.type === 'giant' || unit.type === 'griffon' || unit.type === 'final_boss') {
    // Differentiate slow heavy Club Smash (v=0) vs faster Corpse Slam (v=1)
    return unit.attackVariant === 1 ? 1.1 : 0.75;
  }
  if (stats.role === 'giant' || stats.role === 'boss') {
    return isUserControl ? 1.15 : 1.05;
  }
  if (unit.type === 'magikill') {
    // Slow dramatic Blast raise -> slam (0.52) vs snappy 5-dmg close melee whack (v=2)
    return unit.attackVariant === 2 ? 2.3 : 1.5;
  }
  if (stats.isRanged && !unit.isCrawling) return 1.45;
  return isUserControl ? 2.75 : 2.55;
}

function getFormationTier(type: UnitType): number {
  const st = UNIT_STATS[type];
  if (st.role === 'heavy' || st.role === 'giant' || st.role === 'boss') return 0;
  if (st.isRanged || st.role === 'mage' || st.role === 'healer') return 2;
  return 1;
}

/** Deterministic per-unit organic hash (0..1) so idle stances & timings feel organic. */
function unitHash(id: number, salt = 0): number {
  const h = (((id + salt * 31) * 2654435761) >>> 0) % 1000;
  return h / 1000;
}

/** Pre-computes formation slots for a team in O(N log N) once per tick instead of O(N^2 log N). */
export function buildFormationSlots(
  units: BattleUnit[],
  worldWidth: number,
  team: Team,
  ownStatue: StatueEntity,
  forwardDir: number,
  outMap?: Map<number, { x: number; y: number; row: number; col: number }>
): Map<number, { x: number; y: number; row: number; col: number }> {
  const map = outMap ?? new Map<number, { x: number; y: number; row: number; col: number }>();
  const tierBuckets: [BattleUnit[], BattleUnit[], BattleUnit[]] = [[], [], []];
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u.team !== team || u.state === 'dead' || u.state === 'garrisoned' || u.type === 'miner') continue;
    tierBuckets[getFormationTier(u.type)].push(u);
  }
  const frontLineX = ownStatue.x + forwardDir * 480;
  const colSpacing = 48;
  let colOffset = 0;
  for (let t = 0; t < 3; t++) {
    const bucket = tierBuckets[t];
    if (bucket.length === 0) continue;
    bucket.sort((a, b) => a.id - b.id);
    for (let idx = 0; idx < bucket.length; idx++) {
      const row = idx % 4;
      const col = colOffset + Math.floor(idx / 4);
      const rawX = frontLineX - forwardDir * col * colSpacing;
      const x = Math.max(85, Math.min(worldWidth - 85, rawX));
      const y = FORMATION_LANES[row];
      map.set(bucket[idx].id, { x, y, row, col });
    }
    colOffset += Math.ceil(bucket.length / 4);
  }
  return map;
}

/**
 * Authentic Stick War: Legacy formation:
 * 4 depth rows with clean horizontal spacing. Reads from `ctx.formationSlots` when cached.
 */
export function computeFormationSlot(
  ctx: AIUpdateContext,
  unit: BattleUnit,
  ownStatue: StatueEntity,
  forwardDir: number
): { x: number; y: number; row: number; col: number } {
  const cached = ctx.formationSlots?.get(unit.id);
  if (cached) return cached;

  const tierBuckets: [BattleUnit[], BattleUnit[], BattleUnit[]] = [[], [], []];
  for (const u of ctx.units) {
    if (u.team !== unit.team || u.state === 'dead' || u.state === 'garrisoned' || u.type === 'miner') continue;
    tierBuckets[getFormationTier(u.type)].push(u);
  }
  const myTier = getFormationTier(unit.type);
  let colOffset = 0;
  for (let t = 0; t < myTier; t++) {
    colOffset += Math.ceil(tierBuckets[t].length / 4);
  }
  const myBucket = tierBuckets[myTier];
  myBucket.sort((a, b) => a.id - b.id);
  const idx = Math.max(0, myBucket.findIndex((u) => u.id === unit.id));
  const row = idx % 4;
  const col = colOffset + Math.floor(idx / 4);
  const frontLineX = ownStatue.x + forwardDir * 480;
  const colSpacing = 48;
  const rawX = frontLineX - forwardDir * col * colSpacing;

  // Authentic SW:L orderly formation: exact 4 units per vertical column, clean horizontal spacing
  const x = Math.max(85, Math.min(ctx.worldWidth - 85, rawX));
  const y = FORMATION_LANES[row];
  return { x, y, row, col };
}

export function findNearestEnemy(
  ctx: AIUpdateContext,
  unit: BattleUnit,
  maxDist = Infinity
): BattleUnit | null {
  let best: BattleUnit | null = null;
  let bestD = maxDist;
  for (const other of ctx.units) {
    if (other.team === unit.team || other.state === 'dead' || other.state === 'garrisoned' || other.state === 'rising') {
      continue;
    }
    const d = Math.abs(other.x - unit.x);
    // Prioritize combat units over miners slightly unless close
    const priorityPenalty = other.type === 'miner' && d > 130 ? 90 : 0;
    if (d + priorityPenalty < bestD) {
      bestD = d + priorityPenalty;
      best = other;
    }
  }
  return best;
}

/** Deadkai Reaper target priority: Archidons -> Miners -> frontline enemies. */
export function findDeadkaiReaperTarget(
  ctx: AIUpdateContext,
  unit: BattleUnit,
  maxDist: number
): BattleUnit | null {
  let bestArchidon: BattleUnit | null = null;
  let bestArchD = maxDist;
  let bestMiner: BattleUnit | null = null;
  let bestMinerD = maxDist;
  let bestAny: BattleUnit | null = null;
  let bestAnyD = maxDist;

  for (const other of ctx.units) {
    if (other.team === unit.team || other.state === 'dead' || other.state === 'garrisoned' || other.state === 'rising') {
      continue;
    }
    const d = Math.abs(other.x - unit.x);
    if (d > maxDist) continue;
    if (
      (other.type === 'archidon' || other.type === 'golden_archidon' || other.type === 'elite_archidon') &&
      d < bestArchD
    ) {
      bestArchD = d;
      bestArchidon = other;
    } else if (other.type === 'miner' && d < bestMinerD) {
      bestMinerD = d;
      bestMiner = other;
    }
    if (d < bestAnyD) {
      bestAnyD = d;
      bestAny = other;
    }
  }
  return bestArchidon || bestMiner || bestAny;
}

export function findNearestEnemyBarricade(
  ctx: AIUpdateContext,
  unit: BattleUnit
): BarricadeEntity | null {
  let best: BarricadeEntity | null = null;
  let bestD = Infinity;
  for (const b of ctx.barricades) {
    if ((b.team === 'neutral' || b.team !== unit.team) && b.hp > 0) {
      const d = Math.abs(b.x - unit.x);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
  }
  return best;
}

/** Returns the nearest active enemy/neutral barricade strictly between unit.x and targetX. */
export function findBlockingBarricadeBetween(
  ctx: AIUpdateContext,
  unit: BattleUnit,
  targetX: number
): BarricadeEntity | null {
  const dir = targetX - unit.x;
  if (Math.abs(dir) < 1) return null;
  let best: BarricadeEntity | null = null;
  let bestD = Infinity;
  for (const b of ctx.barricades) {
    if ((b.team === 'neutral' || b.team !== unit.team) && b.hp > 0) {
      const toB = b.x - unit.x;
      if (toB * dir > 0 && Math.abs(toB) < Math.abs(dir) - 18) {
        const d = Math.abs(toB);
        if (d < bestD) {
          bestD = d;
          best = b;
        }
      }
    }
  }
  return best;
}

/** Finds nearest enemy that is NOT obscured behind an active barricade (used by Archers). */
export function findNearestUnblockedEnemy(
  ctx: AIUpdateContext,
  unit: BattleUnit,
  maxDist = Infinity
): BattleUnit | null {
  let best: BattleUnit | null = null;
  let bestD = maxDist;
  for (const other of ctx.units) {
    if (other.team === unit.team || other.state === 'dead' || other.state === 'garrisoned' || other.state === 'rising') {
      continue;
    }
    if (findBlockingBarricadeBetween(ctx, unit, other.x)) continue;
    const d = Math.abs(other.x - unit.x);
    const priorityPenalty = other.type === 'miner' && d > 130 ? 90 : 0;
    if (d + priorityPenalty < bestD) {
      bestD = d + priorityPenalty;
      best = other;
    }
  }
  return best;
}

export function assignMineToMiner(ctx: AIUpdateContext, miner: BattleUnit): GoldMine | null {
  // Check if currently assigned mine still has gold
  if (miner.assignedMineId !== null) {
    const existing = ctx.mines.find((m) => m.id === miner.assignedMineId);
    if (existing && (existing.infinite || existing.gold > 0)) {
      if (!existing.minerIds.includes(miner.id)) existing.minerIds.push(miner.id);
      return existing;
    }
    if (existing) {
      existing.minerIds = existing.minerIds.filter((id) => id !== miner.id);
    }
    miner.assignedMineId = null;
  }

  // Prefer nearest mine on own side (or neutral) with < 2 miners
  const statueX = miner.team === 'player' ? ctx.playerStatue.x : ctx.enemyStatue.x;
  const available = ctx.mines
    .filter((m) => (m.infinite || m.gold > 0) && m.minerIds.length < 2)
    .sort((a, b) => Math.abs(a.x - statueX) - Math.abs(b.x - statueX));

  if (available.length > 0) {
    const pick = available[0];
    miner.assignedMineId = pick.id;
    pick.minerIds.push(miner.id);
    return pick;
  }

  // Fallback: any mine with gold
  const anyGold = ctx.mines
    .filter((m) => m.infinite || m.gold > 0)
    .sort((a, b) => Math.abs(a.x - statueX) - Math.abs(b.x - statueX));
  if (anyGold.length > 0) {
    miner.assignedMineId = anyGold[0].id;
    return anyGold[0];
  }
  return null;
}

/**
 * Shared Swordwrath Leap Slam impact handler used identically by BOTH AI Leap AND User-Controlled Leap!
 * Calibrated to authentic ~2.2x total damage including UC (NOT 2.5 x 2.0 = 5.0x!).
 */
export function executeSwordwrathLeapSlam(
  ctx: AIUpdateContext,
  u: BattleUnit,
  enemyStatue: StatueEntity,
  enemyBarricade: BarricadeEntity | null
): void {
  const rageMult = u.rageTimer > 0 ? 1.2 : 1.0;
  // UC units get 2.0x in applyDamageToUnit, so pass 1.1x pre-UC -> 2.2x total! AI passes 2.2x directly!
  const unitHitDmg = u.isUserControlled ? u.damage * 1.1 * rageMult : u.damage * 2.2 * rageMult;
  const structHitDmg = u.damage * 2.2 * rageMult;
  const maxTargets = unitHasSkin(u, 'vamp') ? 3 : 2;
  let hits = 0;

  const candidates = ctx.units
    .filter((e) => {
      if (e.team === u.team || e.state === 'dead' || e.state === 'garrisoned' || e.state === 'rising') return false;
      const relX = (e.x - u.x) * u.facing;
      return relX >= -36 && relX <= 96;
    })
    .sort((a, b) => Math.abs(a.x - u.x) - Math.abs(b.x - u.x));

  for (const t of candidates) {
    if (hits >= maxTargets) break;
    applyDamageToUnit(ctx, u, t, unitHitDmg, {
      knockback: 135,
      stunDuration: 0.45,
      deathCause: 'melee',
    });
    hits++;
  }

  if (hits === 0) {
    if (enemyBarricade && Math.abs(enemyBarricade.x - u.x) <= 105) {
      enemyBarricade.hp = Math.max(0, enemyBarricade.hp - Math.round(structHitDmg));
    } else if (enemyStatue.hp > 0 && Math.abs(enemyStatue.x - u.x) <= 125) {
      applyDamageToStatue(ctx, enemyStatue, structHitDmg, false);
    }
  }

  soundEngine.playSwordSlash();
  const slamX = u.x + u.facing * 26;
  ctx.particles.push({
    x: slamX,
    y: u.y,
    z: 6,
    vx: 0,
    vy: 0,
    vz: 0,
    size: 62,
    color: '#ffe548',
    alpha: 0.9,
    life: 0.28,
    maxLife: 0.28,
    gravity: 0,
    kind: 'ring',
  });
  spawnParticles(ctx, slamX, u.y, 16, 10, 'spark', '#ffe252', 145, 4, 0.36);
  if (u.id === ctx.humanControlledUnitId) {
    ctx.shakeCamera(4.8);
    if (hits > 0) ctx.onHitStop?.(0.032);
  }
}

export function fireProjectileFromUnit(
  ctx: AIUpdateContext,
  shooter: BattleUnit,
  targetX: number,
  targetY: number,
  kind: 'arrow' | 'fire_arrow' | 'spear' | 'toxic_glob',
  customAngle?: number,
  chargePower = 1
): void {
  const dir = Math.sign(targetX - shooter.x) || shooter.facing;
  shooter.facing = dir >= 0 ? 1 : -1;
  const dx = targetX - shooter.x;
  const dist = Math.max(40, Math.abs(dx));

  let vx: number;
  let vz: number;
  const speed = kind === 'spear' ? 760 : kind === 'toxic_glob' ? 460 : 760 * chargePower;

  if (customAngle !== undefined) {
    vx = Math.cos(customAngle) * speed;
    vz = Math.sin(customAngle) * speed;
  } else {
    const flightTime = Math.max(0.18, Math.min(1.15, dist / speed));
    const gravity = kind === 'toxic_glob' ? 540 : 480;
    vx = dx / flightTime;
    vz = 0.5 * gravity * flightTime + (Math.random() - 0.5) * 18;
  }

  // Store real launch angle on BOTH AI and UC Archidons; delay quiver-reach nock by 0.14s so string twang plays cleanly!
  if (kind === 'arrow' || kind === 'fire_arrow') {
    shooter.aimAngle = Math.max(-0.22, Math.min(1.18, Math.atan2(vz, Math.max(1, Math.abs(vx)))));
    if (ctx.scheduleNockAnim) {
      ctx.scheduleNockAnim(shooter, 0.14);
    } else {
      shooter.nockAnimTimer = 0.28;
    }
  }

  let dmg = shooter.damage;
  if (kind === 'spear') {
    // Official SW:L: Spearton Spear Throw deals 400 flat damage (200 pre-UC -> 400 UC, 400 flat AI — NEVER double-multiplied by Madness!)
    dmg = shooter.isUserControlled ? 200 : 400;
    if (shooter.type === 'golden_spearton') dmg *= 1.5;
  }

  const scale = shooter.sizeScale * (shooter.unitScaleOverride ?? 1);
  const launchZ = (kind === 'arrow' || kind === 'fire_arrow' ? 50 : kind === 'spear' ? 44 : 34) * scale;
  ctx.projectiles.push({
    id: ctx.nextProjectileId(),
    team: shooter.team,
    shooterId: shooter.id,
    shooterType: shooter.type,
    skin: shooter.skin,
    kind,
    x: shooter.x + shooter.facing * 15,
    y: shooter.y,
    z: launchZ,
    vx,
    vy: kind === 'arrow' || kind === 'fire_arrow' ? 0 : (targetY - shooter.y) * 0.4,
    vz,
    damage: dmg,
    userControlled: shooter.isUserControlled,
    active: true,
    trail: [],
  });

  if (kind === 'spear') soundEngine.playSpearThrow();
  else soundEngine.playBowShoot();
}

export function executeUnitAttackHit(
  ctx: AIUpdateContext,
  unit: BattleUnit,
  target: BattleUnit | null,
  enemyStatue: StatueEntity,
  enemyBarricade: BarricadeEntity | null
): void {
  const stats = UNIT_STATS[unit.type];
  const dmgMult =
    (unit.rageTimer > 0 ? 1.2 : 1) *
    (unit.madnessTimer > 0 ? 2.0 : 1);
  const dmg = unit.damage * dmgMult;

  // Healer (Meric) — Official SW:L flat 30 HP (45 UC) & cures Poison (NOT Burn)!
  if (unit.type === 'meric') {
    let bestAlly: BattleUnit | null = null;
    let bestScore = Infinity;
    for (const a of ctx.units) {
      if (a.team === unit.team && a.state !== 'dead' && a.state !== 'garrisoned' && a.id !== unit.id) {
        if (Math.abs(a.x - unit.x) <= unit.attackRange) {
          const hpRatio = a.hp / a.maxHp;
          const poisoned = a.poisonTimer > 0;
          if (hpRatio < 0.99 || poisoned) {
            const score = hpRatio - (poisoned ? 0.25 : 0);
            if (score < bestScore) {
              bestScore = score;
              bestAlly = a;
            }
          }
        }
      }
    }
    if (bestAlly) {
      const heal = unit.isUserControlled ? 45 : 30;
      const before = bestAlly.hp;
      bestAlly.hp = Math.min(bestAlly.maxHp, bestAlly.hp + heal);
      const curedPoison = bestAlly.poisonTimer > 0;
      bestAlly.poisonTimer = 0; // Cures Poison ONLY, NOT Burn!
      soundEngine.playMericHeal();
      const plusColor = curedPoison ? '#ffe866' : '#4dff7f';
      spawnParticles(ctx, bestAlly.x, bestAlly.y, 26, 6, 'circle', curedPoison ? '#ffe866' : '#72f0a8', 65, 4, 0.55);
      addFloatingText(ctx, bestAlly.x - 10, bestAlly.y, 40, '+', plusColor, 0.95, 0.72);
      addFloatingText(ctx, bestAlly.x + 12, bestAlly.y, 52, '+', plusColor, 0.78, 0.62);
      const actualHeal = Math.round(bestAlly.hp - before);
      if (actualHeal > 0) {
        addFloatingText(ctx, bestAlly.x, bestAlly.y, 48, `+${actualHeal}`, '#66ff9e', 0.9, 0.7);
      } else if (curedPoison) {
        addFloatingText(ctx, bestAlly.x, bestAlly.y, 48, 'CURED!', '#ffe866', 0.85, 0.65);
      }
    }
    return;
  }

  // Ranged units (crawling toxic_dead switches to melee without Poison!)
  if (stats.isRanged && !unit.isCrawling) {
    const kind =
      unit.type === 'toxic_dead'
        ? 'toxic_glob'
        : unit.weaponTier >= 3 || unit.type === 'golden_archidon'
        ? 'fire_arrow'
        : 'arrow';
    if (target) {
      fireProjectileFromUnit(ctx, unit, target.x + target.vx * 0.25, target.y, kind);
    } else if (enemyBarricade && Math.abs(enemyBarricade.x - unit.x) <= unit.attackRange + 30) {
      fireProjectileFromUnit(ctx, unit, enemyBarricade.x, 0.5, kind);
    } else if (enemyStatue.hp > 0 && Math.abs(enemyStatue.x - unit.x) <= unit.attackRange + 50) {
      fireProjectileFromUnit(ctx, unit, enemyStatue.x, 0.5, kind);
    }
    return;
  }

  // Magikill: close-range 5 dmg melee attack when Blast is on cooldown (attackVariant === 2) vs Explosive Blast!
  if (unit.type === 'magikill') {
    if (unit.attackVariant === 2) {
      soundEngine.playSwordSlash();
      if (target && Math.abs(target.x - unit.x) <= 72) {
        applyDamageToUnit(ctx, unit, target, 5, { knockback: 28, deathCause: 'melee' });
      }
      return;
    }

    const blastX = target ? target.x : unit.x + unit.facing * 160;
    soundEngine.playMagicBlast();
    ctx.shakeCamera(5);
    ctx.addGroundDecal({
      kind: 'scorch',
      x: blastX,
      y: unit.y,
      angle: Math.random() * Math.PI * 2,
      scale: 1.15,
      life: 14,
      maxLife: 14,
    });
    ctx.particles.push({
      x: blastX,
      y: unit.y,
      z: 18,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 115,
      color: '#ff9029',
      alpha: 0.9,
      life: 0.36,
      maxLife: 0.36,
      gravity: 0,
      kind: 'ring',
    });
    spawnParticles(ctx, blastX, unit.y, 20, 14, 'spark', '#ffad33', 165, 4.5, 0.5);
    let hits = 0;
    // Scale Blast stun duration with magikillStaff (1.0 + staffLv * 0.35s, including stunning Giants longer!)
    const staffLv = Math.max(0, Math.min(3, unit.weaponTier || 0));
    const stunDur = 1.0 + staffLv * 0.35;
    for (const u of ctx.units) {
      if (u.team !== unit.team && u.state !== 'dead' && u.state !== 'garrisoned') {
        if (Math.abs(u.x - blastX) <= 115 && hits < 3) {
          // Launch blasted enemies radially BOTH horizontally AND vertically!
          const radialDir = u.x === blastX ? unit.facing : Math.sign(u.x - blastX);
          if ((UNIT_STATS[u.type].knockbackResist ?? 0) < 1) {
            u.jumpVz = Math.max(u.jumpVz, 230 + Math.random() * 90);
            u.jumpZ = Math.max(u.jumpZ, 4);
          }
          applyDamageToUnit(ctx, unit, u, dmg, {
            isMagic: true,
            knockback: 215,
            knockbackDir: radialDir,
            stunDuration: stunDur,
            canStunGiants: true,
            deathCause: 'magic_blast',
          });
          hits++;
        }
      }
    }
    if (enemyBarricade && Math.abs(enemyBarricade.x - blastX) <= 110) {
      enemyBarricade.hp = Math.max(0, enemyBarricade.hp - Math.round(dmg));
    }
    if (enemyStatue.hp > 0 && Math.abs(enemyStatue.x - blastX) <= 125) {
      applyDamageToStatue(ctx, enemyStatue, dmg * 0.7, false);
    }
    return;
  }

  // Deadkai Reaper: 0 damage! Prioritizes Archidons -> Miners -> frontline and pulls them forward!
  if (unit.type === 'deadkai') {
    const reaperTarget = findDeadkaiReaperTarget(ctx, unit, unit.attackRange + 80) || target;
    if (reaperTarget) {
      soundEngine.playDeadkaiReaper();
      spawnParticles(ctx, reaperTarget.x, reaperTarget.y, 28, 10, 'smoke', '#6d30a6', 110, 5, 0.55);
      const pullDir = Math.sign(unit.x - reaperTarget.x) || -unit.facing;
      applyDamageToUnit(ctx, unit, reaperTarget, 0, {
        isMagic: true,
        knockback: 245,
        knockbackDir: pullDir,
        stunDuration: 0.7,
      });
      addFloatingText(ctx, reaperTarget.x, reaperTarget.y, 54, 'REAPED!', '#b066ff', 0.9, 0.65);
    }
    return;
  }

  // Stone Giant Shield Push (80 dmg + Savage-piercing stun on alternating attackVariant === 1!)
  if (unit.type === 'stone_giant' && unit.attackVariant === 1) {
    soundEngine.playShieldBlock();
    soundEngine.playGiantSmash();
    ctx.shakeCamera(8);
    const pushX = unit.x + unit.facing * (unit.attackRange * 0.8);
    const pushDmg = unit.isUserControlled ? 40 : 80; // 80 total dmg!
    spawnParticles(ctx, pushX, unit.y, 28, 12, 'spark', '#c8d6e5', 150, 4.5, 0.45);
    let count = 0;
    for (const u of ctx.units) {
      if (u.team !== unit.team && u.state !== 'dead' && u.state !== 'garrisoned') {
        if (Math.abs(u.x - pushX) <= 105 && count < 4) {
          if ((UNIT_STATS[u.type].knockbackResist ?? 0) < 1) {
            u.jumpVz = Math.max(u.jumpVz, 170);
          }
          applyDamageToUnit(ctx, unit, u, pushDmg, {
            knockback: 270,
            knockbackDir: unit.facing,
            stunDuration: 1.6,
            pierceSavageStun: true,
            deathCause: 'giant_smash',
          });
          count++;
        }
      }
    }
    if (count > 0) {
      addFloatingText(ctx, pushX, unit.y, 68, 'SHIELD PUSH!', '#d5e2f0', 1.05, 0.75);
    }
    if (enemyBarricade && Math.abs(enemyBarricade.x - pushX) <= 105) {
      enemyBarricade.hp = Math.max(0, enemyBarricade.hp - Math.round(pushDmg * 1.5));
    }
    if (enemyStatue.hp > 0 && Math.abs(enemyStatue.x - pushX) <= 125) {
      applyDamageToStatue(ctx, enemyStatue, pushDmg * 1.5, false);
    }
    return;
  }

  // Giants / Boss / Griffon / Kai Rider smash!
  if (stats.isSplash || unit.type === 'kai_rider') {
    const isKaiSingle = unit.type === 'kai_rider';
    if (isKaiSingle) {
      soundEngine.playKaiAttack();
    } else {
      soundEngine.playGiantAttack();
      soundEngine.playGiantSmash();
    }
    ctx.shakeCamera(
      unit.type === 'final_boss' || unit.type === 'griffon' ? 11 : isKaiSingle ? 4.2 : 6.5
    );
    const smashX = unit.x + unit.facing * (unit.attackRange * 0.75);
    spawnParticles(
      ctx,
      smashX,
      unit.y,
      8,
      isKaiSingle ? 6 : 12,
      'smoke',
      '#9c8671',
      isKaiSingle ? 85 : 125,
      isKaiSingle ? 4.8 : 6,
      0.5
    );
    ctx.addGroundDecal({
      kind: 'crater',
      x: smashX,
      y: unit.y,
      angle: 0,
      scale: unit.type === 'final_boss' || unit.type === 'griffon' ? 1.45 : isKaiSingle ? 0.78 : 1.15,
      life: isKaiSingle ? 9 : 14,
      maxLife: isKaiSingle ? 9 : 14,
    });
    let count = 0;
    const maxT = stats.maxSplashTargets || (unit.type === 'kai_rider' ? 1 : 3);
    for (const u of ctx.units) {
      if (u.team !== unit.team && u.state !== 'dead' && u.state !== 'garrisoned') {
        if (Math.abs(u.x - smashX) <= 95 && count < maxT) {
          if ((UNIT_STATS[u.type].knockbackResist ?? 0) < 1) {
            u.jumpVz = Math.max(u.jumpVz, 180 + Math.random() * 70);
            u.jumpZ = Math.max(u.jumpZ, 3);
          }
          applyDamageToUnit(ctx, unit, u, dmg, {
            knockback: 210,
            stunDuration: 1.05,
            deathCause: 'giant_smash',
          });
          count++;
        }
      }
    }
    if (enemyBarricade && Math.abs(enemyBarricade.x - smashX) <= 105) {
      enemyBarricade.hp = Math.max(0, enemyBarricade.hp - Math.round(dmg * 1.8));
    }
    if (enemyStatue.hp > 0 && Math.abs(enemyStatue.x - smashX) <= 125) {
      // Official SW:L: Giants deal 2.0x damage vs Statues!
      applyDamageToStatue(ctx, enemyStatue, dmg * 2.0, false);
    }
    return;
  }

  // Standard Melee (Swordwrath, Spearton, Clubman, Dead, Crawling Dead, Pouncer, Minion, Miner)
  soundEngine.playSwordSlash();
  const isVampCleave = unitHasSkin(unit, 'vamp') && unit.isUserControlled;
  const maxMeleeHits = isVampCleave ? 3 : 1;
  let meleeHits = 0;

  const targetAhead = target ? (target.x - unit.x) * unit.facing >= -18 : false;
  const targetSameBand = target ? Math.abs(target.y - unit.y) <= 0.45 : false;
  if (target && targetAhead && targetSameBand && Math.abs(target.x - unit.x) <= unit.attackRange + 26) {
    applyDamageToUnit(ctx, unit, target, dmg, {
      knockback: 35,
      stunDuration: unit.type === 'pouncer_dead' ? 0.5 : 0,
      deathCause: 'melee',
    });
    // Pouncer Dead inflicts Poison (NOT crawling toxic_dead!); Vamp skin is immune!
    if (unit.type === 'pouncer_dead' && !unitHasSkin(target, 'vamp')) {
      target.poisonTimer = Math.max(target.poisonTimer, 4.0);
    }
    meleeHits++;
  }

  // Official SW:L Vamp UC: single-target melee gains 20% splash damage to nearby enemies!
  // Pass fromSkinProc: true so splash NEVER lifesteals, NEVER double-multiplies by 2x UC, and NEVER triggers Lava reflect!
  if (isVampCleave) {
    for (const u of ctx.units) {
      if (meleeHits >= maxMeleeHits) break;
      if (u.team !== unit.team && u !== target && u.state !== 'dead' && u.state !== 'garrisoned') {
        if (Math.abs(u.x - unit.x) <= unit.attackRange + 32) {
          applyDamageToUnit(ctx, unit, u, dmg * 0.2, { knockback: 25, fromSkinProc: true, deathCause: 'melee' });
          meleeHits++;
        }
      }
    }
  }

  if (meleeHits === 0) {
    if (enemyBarricade && Math.abs(enemyBarricade.x - unit.x) <= unit.attackRange + 36) {
      enemyBarricade.hp = Math.max(0, enemyBarricade.hp - Math.round(dmg));
      spawnParticles(ctx, enemyBarricade.x, 0.5, 24, 4, 'spark', '#c49862', 70, 3, 0.3);
    } else if (enemyStatue.hp > 0 && Math.abs(enemyStatue.x - unit.x) <= unit.attackRange + 68) {
      applyDamageToStatue(ctx, enemyStatue, dmg, false);
    }
  }
}

export function updateUnitAI(ctx: AIUpdateContext, unit: BattleUnit, dt: number): void {
  if (unit.state === 'dead' || unit.id === ctx.humanControlledUnitId) return;
  unit.effectiveMoveSpeed = 0;

  // Riser Dead / Summoned Minion rising out of earth or arcane portal
  if (unit.state === 'rising') {
    const prevP = unit.riseProgress;
    const isRiser = unit.type === 'riser_dead';
    unit.riseProgress += dt * (isRiser ? 0.78 : 1.15);
    const hitPoint = isRiser ? 0.72 : 0.55;
    if (isRiser && prevP < hitPoint && unit.riseProgress >= hitPoint) {
      ctx.onRiserEmergenceHit?.(unit);
    }
    if (unit.riseProgress >= 1) {
      unit.riseProgress = 1;
      unit.state = unit.isCrawling ? 'crawling' : 'idle';
    }
    return;
  }

  // Pause normal AI movement/attack during active windup animations (Spear Throw, Summon Ritual, Headbutt, Stomp)
  if (
    (unit.spearThrowAnim && unit.spearThrowAnim > 0) ||
    (unit.summonAnim && unit.summonAnim > 0) ||
    (unit.headbuttAnimTimer && unit.headbuttAnimTimer > 0) ||
    (unit.earthquakeAnimTimer && unit.earthquakeAnimTimer > 0)
  ) {
    unit.isBlocking = false;
    return;
  }

  // Frozen or stunned
  if (unit.freezeTimer > 0 || unit.stunTimer > 0) {
    unit.isBlocking = false;
    return;
  }

  const stats = UNIT_STATS[unit.type];
  const ownStatue = unit.team === 'player' ? ctx.playerStatue : ctx.enemyStatue;
  const enemyStatue = unit.team === 'player' ? ctx.enemyStatue : ctx.playerStatue;
  const command = unit.team === 'player' ? ctx.playerCommand : ctx.enemyCommand;
  const forwardDir: 1 | -1 = unit.team === 'player' ? 1 : -1;
  const isEnemyUc = unit.isUserControlled && unit.team === 'enemy';
  const ucSpeedBoost = isEnemyUc
    ? (unitHasSkin(unit, 'classic') && unit.type === 'swordwrath' ? 1.2 : 1.0) *
      (unitHasSkin(unit, 'leaf') && unit.type !== 'giant' ? 1.2 : 1.0) *
      (unitHasSkin(unit, 'savage') ? 1.25 : 1.0)
    : 1.0;

  const speedMult =
    (unit.slowTimer > 0 ? 0.55 : 1.0) *
    (unit.rageTimer > 0 ? 1.18 : 1.0) *
    (unit.isCrawling ? 0.42 : 1.0) *
    (unit.type === 'miner' && ctx.minerHustleTimer[unit.team] > 0 ? 1.5 : 1.0) *
    ucSpeedBoost;
  const effectiveSpeed = unit.moveSpeed * speedMult;

  // Summoned Undead-skin deads (BOTH player AND enemy!) always march forward!
  const effectiveCommand: ArmyCommand =
    (stats.isDead && unit.isSummonedSpell && unit.type !== 'kai_rider' && unit.type !== 'stone_giant') || unit.isCrawling
      ? 'attack'
      : command;

  // GARRISON COMMAND
  if (effectiveCommand === 'garrison' && !stats.isDead && unit.type !== 'giant' && unit.type !== 'griffon') {
    const castleX = unit.team === 'player' ? 140 : ctx.worldWidth - 140;
    const dx = castleX - unit.x;
    if (Math.abs(dx) < 30) {
      unit.state = 'garrisoned';
      unit.spawnFade = 0;
      unit.hasSpear = true; // Speartons rearm spears in Garrison!
      unit.spearRegenTimer = 0;
      unit.isBlocking = false;
      return;
    }
    unit.state = 'move';
    unit.facing = dx >= 0 ? 1 : -1;
    const retreatSpeed = effectiveSpeed * 1.15;
    unit.x += Math.sign(dx) * retreatSpeed * dt;
    unit.effectiveMoveSpeed = retreatSpeed;
    // Smooth doorway fade as unit walks into castle archway
    if (Math.abs(dx) < 85) {
      unit.spawnFade = Math.max(0.12, Math.min(1, (Math.abs(dx) - 20) / 65));
    }
    return;
  } else if (unit.state === 'garrisoned') {
    // Exit garrison smoothly out from behind statue doorway!
    unit.state = 'idle';
    unit.spawnFade = 0.15;
    unit.x = unit.team === 'player' ? ownStatue.x + 30 : ownStatue.x - 30;
  }

  // MINER ECONOMY AI (with danger fleeing, Ice slow on mining, normalized 0..1 swing cycle, and gold deposit sparkle!)
  if (unit.type === 'miner') {
    const closeThreat = findNearestEnemy(ctx, unit, 115);
    if (closeThreat && Math.abs(unit.x - ownStatue.x) > 85) {
      const dx = ownStatue.x - unit.x;
      unit.state = 'move';
      unit.mineProgress = 0;
      unit.facing = dx >= 0 ? 1 : -1;
      const fleeSpeed = effectiveSpeed * 1.15;
      unit.x += Math.sign(dx) * fleeSpeed * dt;
      unit.effectiveMoveSpeed = fleeSpeed;
      return;
    }

    const cap = unit.goldCapacity * (ctx.minerHustleTimer[unit.team] > 0 ? 2 : 1);
    const iceSlowMult = unit.slowTimer > 0 ? 0.55 : 1.0;
    const mineSpeed =
      (unit.team === 'player' ? ctx.playerUpgradesMinerSpeed : ctx.enemyUpgradesMinerSpeed) *
      (ctx.minerHustleTimer[unit.team] > 0 ? 2 : 1) *
      iceSlowMult;

    if (unit.goldCarried >= cap) {
      unit.state = 'return_gold';
      unit.mineProgress = 0;
    }

    if (unit.state === 'return_gold') {
      const dx = ownStatue.x - unit.x;
      if (Math.abs(dx) < 55) {
        const isFullBag = unit.goldCarried >= cap;
        const avatarBonus = unit.team === 'player' && ctx.tournamentAvatar === 'miner' && isFullBag ? 1.1 : 1.0;
        const bonusMult = (ctx.goldenStatueBonus[unit.team] ? 1.1 : 1.0) * avatarBonus;
        const deposited = Math.round(unit.goldCarried * bonusMult);
        ctx.addGold(unit.team, deposited);
        ctx.onGoldMined(unit.team, deposited);
        unit.depositAnimTimer = 0.35;
        spawnParticles(ctx, ownStatue.x + forwardDir * 18, unit.y, 34, 9, 'gold', '#ffe14d', 105, 3.8, 0.5);
        if (unit.team === 'player') {
          soundEngine.playGoldClink();
          addFloatingText(ctx, ownStatue.x, 0.5, 90, `+${deposited}g`, '#ffd84d', 1.05, 1.0);
        }
        unit.goldCarried = 0;
        unit.state = 'move';
      } else {
        unit.facing = dx >= 0 ? 1 : -1;
        unit.x += Math.sign(dx) * effectiveSpeed * dt;
        unit.effectiveMoveSpeed = effectiveSpeed;
      }
      return;
    }

    const mine = assignMineToMiner(ctx, unit);
    if (!mine) {
      unit.mineProgress = 0;
      const idleX = ownStatue.x + forwardDir * 90;
      const dx = idleX - unit.x;
      if (Math.abs(dx) > 25) {
        unit.state = 'move';
        unit.facing = dx >= 0 ? 1 : -1;
        unit.x += Math.sign(dx) * effectiveSpeed * dt;
        unit.effectiveMoveSpeed = effectiveSpeed;
      } else {
        unit.state = 'idle';
      }
      return;
    }

    const slotIdx = mine.minerIds.indexOf(unit.id);
    const targetX = mine.x + (slotIdx === 1 ? 26 : -26);
    const dx = targetX - unit.x;
    const dy = mine.y - unit.y;
    if (Math.abs(dx) > 16 || Math.abs(dy) > 0.14) {
      unit.state = 'move';
      unit.mineProgress = 0;
      unit.facing = dx >= 0 ? 1 : -1;
      unit.x += Math.sign(dx) * effectiveSpeed * dt;
      unit.y += Math.sign(dy) * Math.min(Math.abs(dy), 0.35 * dt);
      unit.effectiveMoveSpeed = effectiveSpeed;
    } else {
      unit.state = 'mine';
      unit.facing = mine.x >= unit.x ? 1 : -1;
      // Official SW:L: Miner yields 15 gold per pickaxe cycle (~1.6s base, normalized 0..1 with strike impact at 0.52!)
      const cycleDur = Math.max(0.18, 1.6 / Math.max(0.1, mineSpeed));
      unit.mineSwingDur = cycleDur;
      const prevP = unit.mineProgress;
      unit.mineProgress += dt / cycleDur;
      if (prevP < 0.52 && unit.mineProgress >= 0.52) {
        const chunk = Math.min(15, cap - unit.goldCarried, mine.infinite ? 15 : mine.gold);
        if (chunk > 0) {
          unit.goldCarried += chunk;
          if (!mine.infinite) mine.gold = Math.max(0, mine.gold - chunk);
          spawnParticles(ctx, mine.x, mine.y, 18, 4, 'gold', '#ffd942', 85, 3, 0.45);
          if (unit.team === 'player' && Math.random() < 0.45) soundEngine.playPickaxe();
        }
      }
      if (unit.mineProgress >= 1.0) {
        unit.mineProgress = 0;
        if (unit.goldCarried >= cap || (!mine.infinite && mine.gold <= 0)) {
          if (unit.goldCarried > 0) unit.state = 'return_gold';
        }
      }
    }
    return;
  }

  // MAGIKILL / DEADKAI / KAI RIDER SUMMON RITUALS (0.75s / 0.90s summonAnim + rising emergence!)
  if (unit.type === 'magikill' && unit.summonCooldown <= 0 && unit.state !== 'attack') {
    const activeMinions = ctx.units.filter(
      (u) => u.team === unit.team && u.type === 'minion' && u.summonerId === unit.id && u.state !== 'dead'
    ).length;
    const cap = ctx.maxMinionsPerMagikill[unit.team];
    if (activeMinions < cap) {
      unit.summonCooldown = 6.5;
      ctx.startSummonRitual(unit);
      return;
    }
  }
  if (unit.type === 'deadkai' && unit.summonCooldown <= 0 && unit.state !== 'attack') {
    let ownSummoned = 0;
    let totalSummoned = 0;
    for (let i = 0; i < ctx.units.length; i++) {
      const u = ctx.units[i];
      if (u.team === unit.team && u.type === 'riser_dead' && u.state !== 'dead' && u.summonerId !== undefined) {
        totalSummoned += 1;
        if (u.summonerId === unit.id) ownSummoned += 1;
      }
    }
    if (ownSummoned < 3 && totalSummoned < 8) {
      unit.summonCooldown = 9.0;
      ctx.startSummonRitual(unit);
      return;
    }
  }
  // KAI RIDER DEDICATED AI:
  // Holds position just outside own camp territory, never charges directly into frontline combat,
  // attacks enemies that approach close, and intermittently summons Riser Deads.
  if (unit.type === 'kai_rider') {
    const enemyBarricadeKai = findNearestEnemyBarricade(ctx, unit);
    if (unit.state === 'attack') {
      const asMult = (unit.rageTimer > 0 ? 2.0 : 1.0) * (unit.slowTimer > 0 ? 0.65 : 1.0);
      const animSpeed = getUnitAttackAnimSpeed(unit, false);
      unit.attackAnimProgress += dt * animSpeed * asMult;
      const hitFrame = getUnitAttackHitFrame(unit);
      if (!unit.attackDealtHit && unit.attackAnimProgress >= hitFrame) {
        unit.attackDealtHit = true;
        const hitTarget = findNearestEnemy(ctx, unit, unit.attackRange + 50);
        executeUnitAttackHit(ctx, unit, hitTarget, enemyStatue, enemyBarricadeKai);
      }
      if (unit.attackAnimProgress >= 1) {
        unit.state = 'idle';
        unit.attackAnimProgress = 0;
      }
      return;
    }

    if (unit.summonCooldown <= 0) {
      unit.summonCooldown = 11.5;
      ctx.startSummonRitual(unit);
      return;
    }

    // Stand just outside own camp defense line (camp frontline is ~480px from own statue)
    const anchorX = Math.max(120, Math.min(ctx.worldWidth - 120, ownStatue.x + forwardDir * 560));
    const anchorY = 0.5;
    const closeEnemy = findNearestEnemy(ctx, unit, 235);

    if (closeEnemy && Math.abs(closeEnemy.x - unit.x) <= unit.attackRange) {
      unit.facing = closeEnemy.x >= unit.x ? 1 : -1;
      const dyE = closeEnemy.y - unit.y;
      if (Math.abs(dyE) > 0.03) {
        unit.y += Math.sign(dyE) * Math.min(Math.abs(dyE), 0.55 * dt);
      }
      if (unit.attackTimer <= 0) {
        unit.state = 'attack';
        unit.attackAnimProgress = 0;
        unit.attackDealtHit = false;
        unit.attackVariant = (unit.attackVariant + 1) % 2;
        const cdMult = (unit.rageTimer > 0 ? 0.5 : 1.0) * (unit.slowTimer > 0 ? 1.45 : 1.0);
        unit.attackTimer = unit.attackCooldown * cdMult * (0.94 + Math.random() * 0.12);
      } else {
        unit.state = 'idle';
      }
      return;
    }

    // Intercept enemies approaching near Kai Rider's guard post without marching to the frontline
    if (closeEnemy && Math.abs(closeEnemy.x - anchorX) <= 280) {
      const dx = closeEnemy.x - unit.x;
      const dy = closeEnemy.y - unit.y;
      unit.state = 'move';
      unit.facing = dx >= 0 ? 1 : -1;
      unit.x += Math.sign(dx) * effectiveSpeed * dt;
      unit.effectiveMoveSpeed = effectiveSpeed;
      if (Math.abs(dy) > 0.02) {
        unit.y += Math.sign(dy) * Math.min(Math.abs(dy), 0.5 * dt);
      }
      return;
    }

    // Return to and hold anchor post outside own camp
    const dxAnchor = anchorX - unit.x;
    const dyAnchor = anchorY - unit.y;
    if (Math.abs(dxAnchor) > 10 || Math.abs(dyAnchor) > 0.025) {
      unit.state = 'move';
      if (Math.abs(dxAnchor) > 10) {
        unit.facing = dxAnchor >= 0 ? 1 : -1;
        const stepX = Math.min(Math.abs(dxAnchor), effectiveSpeed * dt);
        unit.x += Math.sign(dxAnchor) * stepX;
        unit.effectiveMoveSpeed = stepX / Math.max(dt, 1e-4);
      } else {
        unit.facing = forwardDir;
        unit.effectiveMoveSpeed = effectiveSpeed * 0.4;
      }
      if (Math.abs(dyAnchor) > 0.025) {
        unit.y += Math.sign(dyAnchor) * Math.min(Math.abs(dyAnchor), 0.45 * dt);
      }
    } else {
      unit.state = 'idle';
      unit.facing = forwardDir;
    }
    return;
  }

  // MERIC HEALER AI (with Projectile Barrier activation & reliable auto-heal!)
  if (unit.type === 'meric') {
    const incomingProj = ctx.projectiles.some(
      (p) => p.active && p.team !== unit.team && p.kind !== 'turret_laser' && Math.abs(p.x - unit.x) < 220 && p.z < 120
    );
    if (incomingProj) {
      ctx.tryActivateMericBarrier(unit);
    }

    // Do NOT interrupt an in-progress heal cast animation before its hit frame resolves!
    if (unit.state === 'attack') {
      return;
    }

    let wounded: BattleUnit | null = null;
    let bestScore = Infinity;
    for (const a of ctx.units) {
      if (a.team === unit.team && a.id !== unit.id && a.state !== 'dead' && a.state !== 'garrisoned') {
        const r = a.hp / a.maxHp;
        const poisoned = a.poisonTimer > 0;
        if (r < 0.99 || poisoned) {
          const minerBias = a.type === 'miner' ? 0.15 : 0;
          const score = r - (poisoned ? 0.25 : 0) + minerBias;
          if (score < bestScore) {
            bestScore = score;
            wounded = a;
          }
        }
      }
    }
    const anchorX = wounded
      ? wounded.x - forwardDir * 105
      : ownStatue.x + forwardDir * (effectiveCommand === 'attack' ? 700 : 320);
    const dx = anchorX - unit.x;
    if (wounded && Math.abs(wounded.x - unit.x) <= unit.attackRange && unit.attackTimer <= 0) {
      unit.state = 'attack';
      unit.attackAnimProgress = 0;
      unit.attackDealtHit = false;
      unit.attackTimer = unit.attackCooldown;
      unit.facing = wounded.x >= unit.x ? 1 : -1;
      return;
    }
    if (Math.abs(dx) > 25) {
      unit.state = 'move';
      unit.facing = dx >= 0 ? 1 : -1;
      unit.x += Math.sign(dx) * effectiveSpeed * dt;
      unit.effectiveMoveSpeed = effectiveSpeed;
    } else {
      unit.state = 'idle';
    }
    return;
  }

  // COMBAT AI (Defend vs Attack)
  const isArcher =
    unit.type === 'archidon' || unit.type === 'golden_archidon' || unit.type === 'elite_archidon';
  const searchRange = effectiveCommand === 'defend' ? (stats.isRanged && !unit.isCrawling ? 650 : 360) : 2600;
  const enemy =
    unit.type === 'deadkai'
      ? findDeadkaiReaperTarget(ctx, unit, searchRange)
      : isArcher
      ? findNearestUnblockedEnemy(ctx, unit, searchRange)
      : findNearestEnemy(ctx, unit, searchRange);
  const enemyBarricade = findNearestEnemyBarricade(ctx, unit);

  // Authentic Swordwrath AI Leap Attack when closing into melee (with takeoff dust & unified slam!)
  if (
    (unit.type === 'swordwrath' || unit.type === 'elite_swordwrath') &&
    (effectiveCommand === 'attack' || isEnemyUc) &&
    unit.leapCooldown <= 0 &&
    unit.state !== 'attack' &&
    unit.state !== 'leap' &&
    enemy &&
    Math.abs(enemy.x - unit.x) >= 85 &&
    Math.abs(enemy.x - unit.x) <= 205
  ) {
    const airTime = (2 * 350) / 1240;
    const dist = Math.abs(enemy.x - unit.x);
    const travel = Math.max(18, Math.min(175, dist - 26));
    unit.leapCooldown = isEnemyUc ? 4.8 : 5.5;
    unit.state = 'leap';
    unit.isBlocking = false;
    unit.attackAnimProgress = 0;
    unit.attackDealtHit = false;
    unit.leapElapsed = 0;
    unit.leapTotalTime = 0.64;
    unit.facing = enemy.x >= unit.x ? 1 : -1;
    unit.vx = unit.facing * (travel / airTime) * 1.05;
    unit.jumpVz = 350;
    unit.jumpZ = 2;
    spawnParticles(ctx, unit.x - unit.facing * 10, unit.y, 2, 6, 'smoke', '#b8a890', 85, 4, 0.35);
    soundEngine.playSwordSlash();
    return;
  }

  // Spearton Madness (or Enemy UC Spearton micro) Spear Throw with 0.42s windup!
  if (
    (unit.madnessTimer > 0 || isEnemyUc) &&
    unit.hasSpear &&
    (unit.type === 'spearton' || unit.type === 'golden_spearton' || unit.type === 'elite_spearton') &&
    enemy &&
    Math.abs(enemy.x - unit.x) <= 460 &&
    Math.abs(enemy.x - unit.x) >= 110
  ) {
    unit.facing = enemy.x >= unit.x ? 1 : -1;
    ctx.startSpearThrow(unit, enemy.x, enemy.y);
    return;
  }

  // Official SW:L Earthquake Stomp AI:
  // ONLY Griffon, Stone Giant, and Final Boss cast AI Earthquake (plus Enemy UC skinned Giant)!
  // Normal AI-controlled skinned Giants NEVER cast Earthquake!
  const canAiEarthquake =
    unit.type === 'griffon' ||
    unit.type === 'stone_giant' ||
    unit.type === 'final_boss' ||
    (isEnemyUc && unit.type === 'giant' && unit.skin !== 'classic');
  if (
    canAiEarthquake &&
    unit.earthquakeCooldown <= 0 &&
    enemy &&
    Math.abs(enemy.x - unit.x) <= (unit.type === 'final_boss' ? 620 : 420) &&
    Math.abs(enemy.x - unit.x) >= 75
  ) {
    unit.facing = enemy.x >= unit.x ? 1 : -1;
    unit.earthquakeCooldown = unit.type === 'final_boss' ? 8.5 : 10.0;
    performEarthquake(ctx, unit);
    unit.attackTimer = 1.2;
    return;
  }

  // Pouncer Dead calibrated parabolic leap onto target (preferring backline within 80..280px!)
  if (
    unit.type === 'pouncer_dead' &&
    unit.pounceCooldown <= 0 &&
    unit.state !== 'pouncing' &&
    enemy
  ) {
    let leapTarget: BattleUnit | null = null;
    for (const other of ctx.units) {
      if (other.team === unit.team || other.state === 'dead' || other.state === 'garrisoned' || other.state === 'rising') {
        continue;
      }
      const d = Math.abs(other.x - unit.x);
      if (d > 80 && d < 280) {
        const ost = UNIT_STATS[other.type];
        if (ost.isRanged || ost.role === 'mage' || ost.role === 'healer') {
          leapTarget = other;
          break;
        }
        if (!leapTarget) leapTarget = other;
      }
    }
    if (leapTarget) {
      const airTime = (2 * 280) / 980; // exact parabolic hang time (~0.571s)
      const rawVx = (leapTarget.x - unit.x) / airTime;
      const clampedVx = Math.max(-460, Math.min(460, rawVx));
      unit.pounceCooldown = 5.0;
      unit.state = 'pouncing';
      unit.facing = leapTarget.x >= unit.x ? 1 : -1;
      unit.vx = Math.abs(clampedVx) < 110 ? unit.facing * 110 : clampedVx;
      unit.jumpVz = 280;
      unit.jumpZ = 2;
      spawnParticles(ctx, unit.x, unit.y, 2, 5, 'smoke', '#5a6e4c', 70, 3.5, 0.35);
      return;
    }
  }

  // Riser Dead rush/pounce toward nearby enemy from distance (shorter hop than Pouncer Dead, deals stun + dmg, no poison)
  if (
    unit.type === 'riser_dead' &&
    !unit.isCrawling &&
    unit.pounceCooldown <= 0 &&
    unit.state !== 'pouncing' &&
    enemy
  ) {
    const d = Math.abs(enemy.x - unit.x);
    if (d >= 85 && d <= 220) {
      const airTime = (2 * 210) / 980; // ~0.429s low lunge hop
      const rawVx = (enemy.x - unit.x) / airTime;
      const clampedVx = Math.max(-390, Math.min(390, rawVx));
      unit.pounceCooldown = 6.5;
      unit.state = 'pouncing';
      unit.facing = enemy.x >= unit.x ? 1 : -1;
      unit.vx = Math.abs(clampedVx) < 120 ? unit.facing * 120 : clampedVx;
      unit.jumpVz = 210;
      unit.jumpZ = 2;
      spawnParticles(ctx, unit.x, unit.y, 2, 5, 'smoke', '#6b5742', 75, 3.5, 0.35);
      return;
    }
  }

  // Synced AI Swordwrath Leap state (uses unified executeSwordwrathLeapSlam!)
  if (unit.state === 'leap') {
    unit.leapElapsed = (unit.leapElapsed || 0) + dt;
    const total = unit.leapTotalTime || 0.64;
    unit.attackAnimProgress = Math.min(1, unit.leapElapsed / total);
    if (!unit.attackDealtHit && ((unit.jumpVz < 0 && unit.jumpZ <= 18) || unit.attackAnimProgress >= 0.78)) {
      unit.attackDealtHit = true;
      executeSwordwrathLeapSlam(ctx, unit, enemyStatue, enemyBarricade);
    }
    if (unit.attackAnimProgress >= 1 && unit.jumpZ <= 0) {
      unit.state = 'idle';
      unit.attackAnimProgress = 0;
    }
    return;
  }

  // Currently playing standard attack animation?
  if (unit.state === 'attack') {
    const asMult = (unit.rageTimer > 0 ? 2.0 : 1.0) * (unit.slowTimer > 0 ? 0.65 : 1.0);
    const isEffectiveRanged = Boolean(stats.isRanged && !unit.isCrawling);
    const animSpeed = getUnitAttackAnimSpeed(unit, false);
    unit.attackAnimProgress += dt * animSpeed * asMult;

    // Smooth AI Archidon bow draw & aim angle preview during windup!
    if (isEffectiveRanged && unit.type !== 'toxic_dead') {
      unit.bowDraw =
        unit.attackAnimProgress < 0.44
          ? Math.min(1, unit.attackAnimProgress / 0.44)
          : Math.max(0, 1 - (unit.attackAnimProgress - 0.44) * 3.5);
      if (enemy) {
        const dist = Math.max(40, Math.abs(enemy.x - unit.x));
        const flightTime = Math.max(0.18, Math.min(1.15, dist / 760));
        const vzEst = 0.5 * 480 * flightTime;
        const targetAngle = Math.max(-0.22, Math.min(1.18, Math.atan2(vzEst, dist / flightTime)));
        unit.aimAngle = (unit.aimAngle ?? targetAngle) + (targetAngle - (unit.aimAngle ?? targetAngle)) * Math.min(1, dt * 12);
      }
    }

    // Shared canonical SW:L contact timing (Giants 0.62, Ranged 0.44, Magikill Blast 0.52, Swordwrath 0.52/0.48/0.54, Melee 0.50)
    const hitFrame = getUnitAttackHitFrame(unit);
    if (!unit.attackDealtHit && unit.attackAnimProgress >= hitFrame) {
      unit.attackDealtHit = true;
      executeUnitAttackHit(ctx, unit, enemy, enemyStatue, enemyBarricade);
    }
    if (unit.attackAnimProgress >= 1) {
      unit.state = unit.isCrawling ? 'crawling' : 'idle';
      unit.attackAnimProgress = 0;
      unit.bowDraw = 0;
    }
    return;
  }

  // Check if enemy/barricade/statue is in attack range
  const rangeJitter = isArcher ? (unitHash(unit.id, 3) - 0.5) * 10 : 0;
  const effRange = Math.max(36, unit.attackRange + rangeJitter);
  const enemyInRange = enemy && Math.abs(enemy.x - unit.x) <= effRange;
  const barricadeInRange =
    effectiveCommand === 'attack' &&
    enemyBarricade &&
    Math.abs(enemyBarricade.x - unit.x) <= effRange + 26;
  const statueBlockedForArcher =
    isArcher && Boolean(findBlockingBarricadeBetween(ctx, unit, enemyStatue.x));
  const statueInRange =
    effectiveCommand === 'attack' &&
    !statueBlockedForArcher &&
    enemyStatue.hp > 0 &&
    Math.abs(enemyStatue.x - unit.x) <= effRange + 55;

  if (enemyInRange || barricadeInRange || statueInRange) {
    const targetX = enemyInRange
      ? enemy!.x
      : barricadeInRange
      ? enemyBarricade!.x
      : enemyStatue.x;
    const targetY = enemyInRange && enemy ? enemy.y : 0.5;
    unit.facing = targetX >= unit.x ? 1 : -1;

    // Archers MUST align on the exact same horizontal line (Y lane) as their shooting target before firing!
    if (isArcher) {
      const dyAim = targetY - unit.y;
      if (Math.abs(dyAim) > 0.012) {
        unit.y += Math.sign(dyAim) * Math.min(Math.abs(dyAim), 0.95 * dt);
      }
      if (Math.abs(targetY - unit.y) > 0.045) {
        unit.state = 'move';
        unit.effectiveMoveSpeed = effectiveSpeed * 0.55;
        return;
      }
    } else if (enemyInRange && enemy && (!stats.isRanged || unit.isCrawling)) {
      // Smoothly align melee units to their engaged target's depth lane so strikes match visually!
      const dyCombat = enemy.y - unit.y;
      if (Math.abs(dyCombat) > 0.03) {
        unit.y += Math.sign(dyCombat) * Math.min(Math.abs(dyCombat), 0.65 * dt);
      }
    }

    // Archidon AI slight back-step kiting when melee enemies press close during reload!
    if (
      stats.isRanged &&
      !unit.isCrawling &&
      enemy &&
      !UNIT_STATS[enemy.type].isRanged &&
      Math.abs(enemy.x - unit.x) < (isEnemyUc ? 175 : 135) &&
      unit.attackTimer > 0.35 &&
      Math.abs(unit.x - ownStatue.x) > 95
    ) {
      unit.state = 'move';
      const kiteSpeed = effectiveSpeed * (isEnemyUc ? 0.88 : 0.72);
      unit.x -= forwardDir * kiteSpeed * dt;
      unit.effectiveMoveSpeed = kiteSpeed;
      return;
    }

    // Magikill close-range 5 dmg melee attack when enemy is right in front and Blast is on cooldown!
    if (
      unit.type === 'magikill' &&
      enemy &&
      Math.abs(enemy.x - unit.x) <= 64 &&
      unit.attackTimer > 0.35 &&
      ctx.getMagikillMeleeCd(unit.id) <= 0
    ) {
      unit.isBlocking = false;
      unit.state = 'attack';
      unit.attackAnimProgress = 0;
      unit.attackDealtHit = false;
      unit.attackVariant = 2; // Close-range 5 dmg staff whack!
      ctx.setMagikillMeleeCd(unit.id, 1.15);
      return;
    }

    const isSpeartonUnit =
      unit.type === 'spearton' || unit.type === 'golden_spearton' || unit.type === 'elite_spearton';
    const keepShieldWall = isSpeartonUnit && effectiveCommand === 'defend';

    // Spearton / Native Spearman raise shield between attacks (and hold Shield Wall continuously in Defend!)
    unit.isBlocking =
      keepShieldWall ||
      (isSpeartonUnit && unit.attackTimer > 0.25) ||
      (unit.type === 'native_spearman' && unit.attackTimer > 0.4) ||
      ((unit.type === 'swordwrath' || unit.type === 'elite_swordwrath') &&
        unit.attackTimer > 0.35 &&
        Boolean(enemy) &&
        UNIT_STATS[enemy!.type].role === 'heavy');

    if (unit.attackTimer <= 0) {
      // 20% chance for Speartons to trigger Headbutt in melee combat!
      if (
        isSpeartonUnit &&
        enemyInRange &&
        enemy &&
        Math.abs(enemy.x - unit.x) <= 95 &&
        unit.headbuttCooldown <= 0 &&
        Math.random() < 0.2
      ) {
        unit.headbuttCooldown = 4.0;
        unit.headbuttAnimTimer = 0.45;
        unit.headbuttHitApplied = false;
        unit.isBlocking = false;
        unit.attackTimer = Math.max(0.65, unit.attackCooldown * 0.65);
        return;
      }
      unit.isBlocking = keepShieldWall;
      unit.state = 'attack';
      unit.attackAnimProgress = 0;
      unit.attackDealtHit = false;
      if (unit.type === 'magikill') {
        unit.attackVariant = 0; // Explosive Blast
      } else if (
        unit.type === 'giant' ||
        unit.type === 'giant_dead' ||
        unit.type === 'stone_giant' ||
        unit.type === 'griffon' ||
        unit.type === 'final_boss' ||
        isSpeartonUnit
      ) {
        unit.attackVariant = (unit.attackVariant + 1) % 2;
      } else {
        unit.attackVariant = (unit.attackVariant + 1) % 3;
      }
      const blockAtkPenalty = keepShieldWall ? 1.2 : 1.0;
      const cdMult = (unit.rageTimer > 0 ? 0.5 : 1.0) * (unit.slowTimer > 0 ? 1.45 : 1.0) * blockAtkPenalty;
      const phaseJitter = 0.94 + Math.random() * 0.12;
      unit.attackTimer = unit.attackCooldown * cdMult * phaseJitter;
    }
    return;
  }

  const formSlot = computeFormationSlot(ctx, unit, ownStatue, forwardDir);

  // Movement: Defend vs Attack
  if (effectiveCommand === 'defend') {
    const threatClose = enemy && Math.abs(enemy.x - ownStatue.x) < 760;
    if (threatClose && enemy) {
      const dx = enemy.x - unit.x;
      unit.state = unit.isCrawling ? 'crawling' : 'move';
      unit.facing = dx >= 0 ? 1 : -1;
      unit.x += Math.sign(dx) * effectiveSpeed * dt;
      unit.effectiveMoveSpeed = effectiveSpeed;
      const targetY = Math.abs(dx) < 140 ? formSlot.y * 0.28 + enemy.y * 0.72 : formSlot.y;
      const dy = targetY - unit.y;
      if (Math.abs(dy) > 0.015) {
        unit.y += Math.sign(dy) * Math.min(Math.abs(dy), 0.48 * dt);
      }
      unit.isBlocking =
        unit.type === 'spearton' ||
        unit.type === 'golden_spearton' ||
        unit.type === 'elite_spearton' ||
        unit.type === 'native_spearman';
    } else {
      const dx = formSlot.x - unit.x;
      const dy = formSlot.y - unit.y;
      const needMoveX = Math.abs(dx) > 4;
      const needMoveY = Math.abs(dy) > 0.008;
      if (needMoveX || needMoveY) {
        unit.state = unit.isCrawling ? 'crawling' : 'move';
        if (needMoveX) {
          unit.facing = dx >= 0 ? 1 : -1;
          const stepX = Math.min(Math.abs(dx), effectiveSpeed * dt);
          unit.x += Math.sign(dx) * stepX;
          unit.effectiveMoveSpeed = stepX / Math.max(dt, 1e-4);
        } else {
          unit.facing = forwardDir;
          unit.effectiveMoveSpeed = effectiveSpeed * 0.45;
        }
        if (needMoveY) {
          unit.y += Math.sign(dy) * Math.min(Math.abs(dy), 0.55 * dt);
        }
      } else {
        unit.x += dx * Math.min(1, dt * 10);
        unit.y += dy * Math.min(1, dt * 10);
        unit.state = unit.isCrawling ? 'crawling' : 'idle';
        unit.facing = forwardDir;
        unit.isBlocking =
          unit.type === 'spearton' ||
          unit.type === 'golden_spearton' ||
          unit.type === 'elite_spearton' ||
          unit.type === 'native_spearman';
      }
    }
    return;
  }

  // ATTACK COMMAND: march in orderly 4-row formation toward enemy/barricade/statue
  let goalX = enemyStatue.hp > 0 ? enemyStatue.x - forwardDir * 40 : ctx.worldWidth * 0.5;
  let goalY = formSlot.y;
  if (enemy) {
    goalX = enemy.x;
    goalY = isArcher
      ? enemy.y
      : Math.abs(enemy.x - unit.x) < 150
      ? formSlot.y * 0.25 + enemy.y * 0.75
      : formSlot.y;
  } else if (enemyBarricade) {
    goalX = enemyBarricade.x;
    if (isArcher) goalY = 0.5;
  } else if (isArcher) {
    goalY = 0.5;
  }

  // Stop before enemy barricade for both melee AND archers (archers cannot shoot over barricades!)
  if (enemyBarricade && (!stats.isRanged || unit.isCrawling || isArcher)) {
    const distToBar = (enemyBarricade.x - unit.x) * forwardDir;
    const distToGoal = (goalX - unit.x) * forwardDir;
    if (distToBar > 0 && distToBar < distToGoal) {
      goalX = enemyBarricade.x;
      if (isArcher) goalY = 0.5;
    }
  }

  // Swordwrath raise sword block when marching under incoming arrow fire (NEVER Minions!)
  if (unit.type === 'swordwrath' || unit.type === 'elite_swordwrath') {
    const incomingArrow = ctx.projectiles.some(
      (p) => p.active && p.team !== unit.team && Math.abs(p.x - unit.x) < 160 && p.z < 95
    );
    unit.isBlocking = incomingArrow;
  } else if (
    unit.type === 'spearton' ||
    unit.type === 'golden_spearton' ||
    unit.type === 'elite_spearton' ||
    unit.type === 'native_spearman'
  ) {
    const incomingProj = ctx.projectiles.some(
      (p) => p.active && p.team !== unit.team && Math.abs(p.x - unit.x) < 220 && p.z < 115
    );
    unit.isBlocking = incomingProj;
  }

  const dx = goalX - unit.x;
  if (Math.abs(dx) > 12) {
    unit.state = unit.isCrawling ? 'crawling' : 'move';
    unit.facing = dx >= 0 ? 1 : -1;
    unit.x += Math.sign(dx) * effectiveSpeed * dt;
    unit.effectiveMoveSpeed = effectiveSpeed;
    const dy = goalY - unit.y;
    if (Math.abs(dy) > 0.04) {
      unit.y += Math.sign(dy) * Math.min(Math.abs(dy), 0.28 * dt);
    }
  } else {
    unit.state = unit.isCrawling ? 'crawling' : 'idle';
  }
}
