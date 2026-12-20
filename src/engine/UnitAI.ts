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
  onGoldMined: (team: Team, amount: number) => void;
}

export const FORMATION_LANES = [0.16, 0.39, 0.62, 0.85] as const;

function getFormationTier(type: UnitType): number {
  const st = UNIT_STATS[type];
  if (st.role === 'heavy' || st.role === 'giant' || st.role === 'boss') return 0;
  if (st.isRanged || st.role === 'mage' || st.role === 'healer') return 2;
  return 1;
}

/**
 * Authentic Stick War: Legacy formation:
 * Strictly 4 units per vertical column (豎4個為一排), expanding horizontally infinitely (橫無限地站).
 */
export function computeFormationSlot(
  ctx: AIUpdateContext,
  unit: BattleUnit,
  ownStatue: StatueEntity,
  forwardDir: number
): { x: number; y: number; row: number; col: number } {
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
  const colSpacing = 46;
  const rawX = frontLineX - forwardDir * col * colSpacing;
  const x = Math.max(70, Math.min(ctx.worldWidth - 70, rawX));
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

  let dmg = shooter.damage;
  if (kind === 'spear') {
    // Official SW:L: Spearton Spear Throw deals massive 400 flat damage (200 pre-UC -> 400 under UC, or 400 flat for AI Madness)!
    dmg = shooter.isUserControlled ? 200 : 400;
    if (shooter.type === 'golden_spearton') dmg *= 1.5;
    if (shooter.madnessTimer > 0) dmg *= 2;
  } else if (kind === 'fire_arrow') {
    dmg *= 1.15;
  }

  ctx.projectiles.push({
    id: ctx.nextProjectileId(),
    team: shooter.team,
    shooterId: shooter.id,
    shooterType: shooter.type,
    skin: shooter.skin,
    kind,
    x: shooter.x + shooter.facing * 15,
    y: shooter.y,
    z: 36 * shooter.sizeScale,
    vx,
    vy: (targetY - shooter.y) * 0.4,
    vz,
    damage: dmg,
    userControlled: shooter.isUserControlled,
    active: true,
    trail: [],
  });

  if (kind === 'spear') soundEngine.playSpearThrow();
  else soundEngine.playBowShoot();
}

export function executeUnitAttackHit(ctx: AIUpdateContext, unit: BattleUnit, target: BattleUnit | null, enemyStatue: StatueEntity, enemyBarricade: BarricadeEntity | null): void {
  const stats = UNIT_STATS[unit.type];
  const dmgMult =
    (unit.rageTimer > 0 ? 1.2 : 1) *
    (unit.madnessTimer > 0 ? 2.0 : 1) *
    (unit.state === 'leap' ? 2.5 : 1);
  const dmg = unit.damage * dmgMult;

  // Healer (Meric) — Official SW:L doubles healing when User Controlled!
  if (unit.type === 'meric') {
    let bestAlly: BattleUnit | null = null;
    let lowestRatio = 0.99;
    for (const a of ctx.units) {
      if (a.team === unit.team && a.state !== 'dead' && a.state !== 'garrisoned' && a.id !== unit.id) {
        if (Math.abs(a.x - unit.x) <= unit.attackRange) {
          const r = a.hp / a.maxHp;
          if (r < lowestRatio) {
            lowestRatio = r;
            bestAlly = a;
          }
        }
      }
    }
    if (bestAlly) {
      const baseHeal = 35 + bestAlly.maxHp * 0.08;
      const heal = Math.round(baseHeal * (unit.isUserControlled ? 2.0 : 1.0));
      bestAlly.hp = Math.min(bestAlly.maxHp, bestAlly.hp + heal);
      bestAlly.poisonTimer = 0;
      bestAlly.burnTimer = 0;
      soundEngine.playMericHeal();
      spawnParticles(ctx, bestAlly.x, bestAlly.y, 26, 6, 'circle', '#72f0a8', 65, 4, 0.55);
      addFloatingText(ctx, bestAlly.x, bestAlly.y, 48, `+${heal}`, '#66ff9e', 0.9, 0.7);
    }
    return;
  }

  // Ranged units
  if (stats.isRanged) {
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

  // Magikill Blast! (Official SW:L: hits max 3 enemy units per blast, ignores shield guard!)
  if (unit.type === 'magikill') {
    const blastX = target ? target.x : unit.x + unit.facing * 160;
    soundEngine.playMagicBlast();
    ctx.shakeCamera(5);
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
    const stunDur = 1.0;
    for (const u of ctx.units) {
      if (u.team !== unit.team && u.state !== 'dead' && u.state !== 'garrisoned') {
        if (Math.abs(u.x - blastX) <= 115 && hits < 3) {
          applyDamageToUnit(ctx, unit, u, dmg, { isMagic: true, knockback: 185, stunDuration: stunDur });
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

  // Deadkai dark orb / Reaper burst
  if (unit.type === 'deadkai') {
    if (target) {
      soundEngine.playMagicBlast();
      spawnParticles(ctx, target.x, target.y, 28, 10, 'smoke', '#6d30a6', 110, 5, 0.5);
      applyDamageToUnit(ctx, unit, target, dmg, { isMagic: true, knockback: -130, stunDuration: 0.7 });
    }
    return;
  }

  // Giants / Boss / Griffon / Kai Rider AoE smash!
  if (stats.isSplash) {
    soundEngine.playGiantSmash();
    ctx.shakeCamera(unit.type === 'final_boss' || unit.type === 'griffon' ? 11 : 6);
    const smashX = unit.x + unit.facing * (unit.attackRange * 0.75);
    spawnParticles(ctx, smashX, unit.y, 8, 12, 'smoke', '#9c8671', 125, 6, 0.5);
    let count = 0;
    const maxT = stats.maxSplashTargets || 3;
    for (const u of ctx.units) {
      if (u.team !== unit.team && u.state !== 'dead' && u.state !== 'garrisoned') {
        if (Math.abs(u.x - smashX) <= 95 && count < maxT) {
          applyDamageToUnit(ctx, unit, u, dmg, { knockback: 210, stunDuration: 1.05 });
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

  // Standard Melee (Swordwrath, Spearton, Clubman, Dead, Pouncer, Minion, Miner)
  soundEngine.playSwordSlash();
  const isVampCleave = unit.skin === 'vamp' && unit.isUserControlled;
  const maxMeleeHits = isVampCleave ? 3 : 1;
  let meleeHits = 0;

  if (target && Math.abs(target.x - unit.x) <= unit.attackRange + 26) {
    applyDamageToUnit(ctx, unit, target, dmg, {
      knockback: unit.state === 'leap' ? 110 : 35,
      stunDuration: unit.type === 'pouncer_dead' ? 0.5 : 0,
    });
    if (unit.type === 'pouncer_dead' && target.skin !== 'vamp') {
      target.poisonTimer = Math.max(target.poisonTimer, 4.0);
    }
    meleeHits++;
  }

  // Official SW:L Vamp UC: single-target melee gains 20% splash damage to nearby enemies!
  if (isVampCleave) {
    for (const u of ctx.units) {
      if (meleeHits >= maxMeleeHits) break;
      if (u.team !== unit.team && u !== target && u.state !== 'dead' && u.state !== 'garrisoned') {
        if (Math.abs(u.x - unit.x) <= unit.attackRange + 32) {
          applyDamageToUnit(ctx, unit, u, dmg * 0.2, { knockback: 25 });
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
  if (unit.state === 'dead' || unit.isUserControlled) return;

  // Riser Dead rising out of earth
  if (unit.state === 'rising') {
    unit.riseProgress += dt * 1.1;
    if (unit.riseProgress >= 1) {
      unit.riseProgress = 1;
      unit.state = 'idle';
    }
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
  const speedMult =
    (unit.slowTimer > 0 ? 0.55 : 1.0) *
    (unit.rageTimer > 0 ? 1.55 : 1.0) *
    (unit.type === 'miner' && ctx.minerHustleTimer[unit.team] > 0 ? 1.5 : 1.0);
  const effectiveSpeed = unit.moveSpeed * speedMult;

  // Summoned Undead-skin deads always march forward!
  const effectiveCommand: ArmyCommand =
    stats.isDead && unit.team === 'player' && unit.isSummonedSpell && unit.type !== 'kai_rider' && unit.type !== 'stone_giant'
      ? 'attack'
      : command;

  // GARRISON COMMAND
  if (effectiveCommand === 'garrison' && !stats.isDead && unit.type !== 'giant' && unit.type !== 'griffon') {
    const castleX = unit.team === 'player' ? 140 : ctx.worldWidth - 140;
    const dx = castleX - unit.x;
    if (Math.abs(dx) < 30) {
      unit.state = 'garrisoned';
      unit.hasSpear = true; // Speartons rearm spears in Garrison!
      unit.spearRegenTimer = 0;
      unit.isBlocking = false;
      return;
    }
    unit.state = 'move';
    unit.facing = dx >= 0 ? 1 : -1;
    unit.x += Math.sign(dx) * effectiveSpeed * 1.15 * dt;
    return;
  } else if (unit.state === 'garrisoned') {
    // Exit garrison!
    unit.state = 'idle';
    unit.x = unit.team === 'player' ? ownStatue.x + 30 : ownStatue.x - 30;
  }

  // MINER ECONOMY AI (with authentic danger fleeing when enemies get close!)
  if (unit.type === 'miner') {
    const closeThreat = findNearestEnemy(ctx, unit, 115);
    if (closeThreat && Math.abs(unit.x - ownStatue.x) > 85) {
      const dx = ownStatue.x - unit.x;
      unit.state = 'move';
      unit.facing = dx >= 0 ? 1 : -1;
      unit.x += Math.sign(dx) * effectiveSpeed * 1.15 * dt;
      return;
    }

    const cap = unit.goldCapacity * (ctx.minerHustleTimer[unit.team] > 0 ? 2 : 1);
    const mineSpeed =
      (unit.team === 'player' ? ctx.playerUpgradesMinerSpeed : ctx.enemyUpgradesMinerSpeed) *
      (ctx.minerHustleTimer[unit.team] > 0 ? 2 : 1);

    if (unit.goldCarried >= cap) {
      unit.state = 'return_gold';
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
        if (unit.team === 'player') {
          soundEngine.playGoldClink();
          addFloatingText(ctx, ownStatue.x, 0.5, 90, `+${deposited}g`, '#ffd84d', 1.05, 1.0);
        }
        unit.goldCarried = 0;
        unit.state = 'move';
      } else {
        unit.facing = dx >= 0 ? 1 : -1;
        unit.x += Math.sign(dx) * effectiveSpeed * dt;
      }
      return;
    }

    const mine = assignMineToMiner(ctx, unit);
    if (!mine) {
      const idleX = ownStatue.x + forwardDir * 90;
      const dx = idleX - unit.x;
      if (Math.abs(dx) > 25) {
        unit.state = 'move';
        unit.facing = dx >= 0 ? 1 : -1;
        unit.x += Math.sign(dx) * effectiveSpeed * dt;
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
      unit.facing = dx >= 0 ? 1 : -1;
      unit.x += Math.sign(dx) * effectiveSpeed * dt;
      unit.y += Math.sign(dy) * Math.min(Math.abs(dy), 0.35 * dt);
    } else {
      unit.state = 'mine';
      unit.facing = mine.x >= unit.x ? 1 : -1;
      unit.mineProgress += dt * mineSpeed;
      // Official SW:L: Miner yields 15 gold per pickaxe cycle (~2.0s base, faster with Pickaxe Lv1-3 +20%/lv!)
      if (unit.mineProgress >= 2.0) {
        unit.mineProgress = 0;
        const chunk = Math.min(15, cap - unit.goldCarried, mine.infinite ? 15 : mine.gold);
        if (chunk > 0) {
          unit.goldCarried += chunk;
          if (!mine.infinite) mine.gold = Math.max(0, mine.gold - chunk);
          spawnParticles(ctx, mine.x, mine.y, 18, 4, 'gold', '#ffd942', 85, 3, 0.45);
          if (unit.team === 'player' && Math.random() < 0.45) soundEngine.playPickaxe();
        }
        if (unit.goldCarried >= cap || (!mine.infinite && mine.gold <= 0)) {
          if (unit.goldCarried > 0) unit.state = 'return_gold';
        }
      }
    }
    return;
  }

  // MAGIKILL / DEADKAI / KAI RIDER SUMMONING
  if (unit.type === 'magikill' && unit.summonCooldown <= 0 && unit.state !== 'attack') {
    const activeMinions = ctx.units.filter(
      (u) => u.team === unit.team && u.type === 'minion' && u.summonerId === unit.id && u.state !== 'dead'
    ).length;
    const cap = ctx.maxMinionsPerMagikill[unit.team];
    if (activeMinions < cap) {
      unit.summonCooldown = 6.5;
      // Official Tournament Magikill Avatar: summons 2 Minions at once!
      const summonCount = unit.team === 'player' && ctx.tournamentAvatar === 'magikill' ? Math.min(2, cap - activeMinions) : 1;
      for (let s = 0; s < summonCount; s++) {
        ctx.spawnUnit(
          'minion',
          unit.team,
          unit.x + unit.facing * (24 + s * 14),
          Math.max(0.15, Math.min(0.85, unit.y + (Math.random() - 0.5) * 0.22)),
          {
            skin: unit.skin,
            summonerId: unit.id,
          }
        );
      }
      spawnParticles(ctx, unit.x + unit.facing * 26, unit.y, 16, 10, 'smoke', '#9d6bff', 80, 5, 0.5);
    }
  }
  if ((unit.type === 'deadkai' || unit.type === 'kai_rider') && unit.summonCooldown <= 0) {
    const ownRisers = ctx.units.filter((u) => u.team === unit.team && u.type === 'riser_dead' && u.state !== 'dead').length;
    if (ownRisers < 6) {
      unit.summonCooldown = unit.type === 'kai_rider' ? 7.0 : 9.0;
      const targetEnemy = findNearestEnemy(ctx, unit, 900);
      const spawnX = targetEnemy
        ? Math.max(260, Math.min(ctx.worldWidth - 260, targetEnemy.x - forwardDir * 110))
        : unit.x + forwardDir * 120;
      const riser = ctx.spawnUnit('riser_dead', unit.team, spawnX, 0.25 + Math.random() * 0.5, { isSummonedSpell: true });
      riser.state = 'rising';
      riser.riseProgress = 0;
      spawnParticles(ctx, spawnX, riser.y, 6, 10, 'smoke', '#4b3b2f', 90, 5, 0.55);
    }
  }

  // MERIC HEALER AI
  if (unit.type === 'meric') {
    let wounded: BattleUnit | null = null;
    let lowestRatio = 0.96;
    for (const a of ctx.units) {
      if (a.team === unit.team && a.id !== unit.id && a.state !== 'dead' && a.state !== 'garrisoned' && a.type !== 'miner') {
        const r = a.hp / a.maxHp;
        if (r < lowestRatio) {
          lowestRatio = r;
          wounded = a;
        }
      }
    }
    const anchorX = wounded
      ? wounded.x - forwardDir * 110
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
    } else {
      unit.state = 'idle';
    }
    return;
  }

  // COMBAT AI (Defend vs Attack)

  const searchRange = effectiveCommand === 'defend' ? (stats.isRanged ? 650 : 360) : 2600;
  const enemy = findNearestEnemy(ctx, unit, searchRange);
  const enemyBarricade = findNearestEnemyBarricade(ctx, unit);

  // Authentic Swordwrath AI Leap Attack when closing into melee (target-calibrated landing!)
  if (
    (unit.type === 'swordwrath' || unit.type === 'elite_swordwrath') &&
    effectiveCommand === 'attack' &&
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
    unit.leapCooldown = 5.5;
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
    soundEngine.playSwordSlash();
    return;
  }

  // Spearton Madness auto Spear Throw!
  if (
    unit.madnessTimer > 0 &&
    unit.hasSpear &&
    (unit.type === 'spearton' || unit.type === 'golden_spearton' || unit.type === 'elite_spearton') &&
    enemy &&
    Math.abs(enemy.x - unit.x) <= 460 &&
    Math.abs(enemy.x - unit.x) >= 90
  ) {
    unit.hasSpear = false;
    fireProjectileFromUnit(ctx, unit, enemy.x, enemy.y, 'spear');
  }

  // Official SW:L: Griffon, Final Boss, and Skinned Giants perform Earthquake Stomp!
  if (
    (unit.type === 'griffon' || unit.type === 'final_boss' || (unit.type === 'giant' && unit.skin !== 'classic')) &&
    unit.earthquakeCooldown <= 0 &&
    enemy &&
    Math.abs(enemy.x - unit.x) <= 360 &&
    Math.abs(enemy.x - unit.x) >= 75
  ) {
    unit.facing = enemy.x >= unit.x ? 1 : -1;
    unit.earthquakeCooldown = unit.type === 'final_boss' ? 8.5 : 10.0;
    performEarthquake(ctx, unit);
    unit.attackTimer = 1.2;
    return;
  }

  // Pouncer Dead leap onto backline!
  if (
    unit.type === 'pouncer_dead' &&
    unit.pounceCooldown <= 0 &&
    enemy &&
    Math.abs(enemy.x - unit.x) > 80 &&
    Math.abs(enemy.x - unit.x) < 280
  ) {
    unit.pounceCooldown = 5.0;
    unit.state = 'pouncing';
    unit.facing = enemy.x >= unit.x ? 1 : -1;
    unit.vx = unit.facing * 420;
    unit.jumpVz = 280;
    return;
  }

  // Synced AI Swordwrath Leap state (lands cleanly before finishing!)
  if (unit.state === 'leap') {
    unit.leapElapsed = (unit.leapElapsed || 0) + dt;
    const total = unit.leapTotalTime || 0.64;
    unit.attackAnimProgress = Math.min(1, unit.leapElapsed / total);
    if (!unit.attackDealtHit && ((unit.jumpVz < 0 && unit.jumpZ <= 18) || unit.attackAnimProgress >= 0.78)) {
      unit.attackDealtHit = true;
      executeUnitAttackHit(ctx, unit, enemy, enemyStatue, enemyBarricade);
    }
    if (unit.attackAnimProgress >= 1 && unit.jumpZ <= 0) {
      unit.state = 'idle';
      unit.attackAnimProgress = 0;
    }
    return;
  }

  // Currently playing standard attack animation?
  if (unit.state === 'attack') {
    const asMult = (unit.rageTimer > 0 ? 1.85 : 1.0) * (unit.slowTimer > 0 ? 0.65 : 1.0);
    const animSpeed =
      stats.role === 'giant' || stats.role === 'boss'
        ? 1.1
        : stats.isRanged
        ? 1.45
        : 2.55;
    unit.attackAnimProgress += dt * animSpeed * asMult;
    if (!unit.attackDealtHit && unit.attackAnimProgress >= 0.48) {
      unit.attackDealtHit = true;
      executeUnitAttackHit(ctx, unit, enemy, enemyStatue, enemyBarricade);
    }
    if (unit.attackAnimProgress >= 1) {
      unit.state = 'idle';
      unit.attackAnimProgress = 0;
    }
    return;
  }

  // Check if enemy/barricade/statue is in attack range
  const enemyInRange = enemy && Math.abs(enemy.x - unit.x) <= unit.attackRange;
  const barricadeInRange =
    effectiveCommand === 'attack' &&
    enemyBarricade &&
    Math.abs(enemyBarricade.x - unit.x) <= unit.attackRange + 26;
  const statueInRange =
    effectiveCommand === 'attack' &&
    enemyStatue.hp > 0 &&
    Math.abs(enemyStatue.x - unit.x) <= unit.attackRange + 55;

  if (enemyInRange || barricadeInRange || statueInRange) {
    const targetX = enemyInRange
      ? enemy!.x
      : barricadeInRange
      ? enemyBarricade!.x
      : enemyStatue.x;
    unit.facing = targetX >= unit.x ? 1 : -1;

    // Archidon AI slight back-step kiting when melee enemies press close during reload!
    if (
      stats.isRanged &&
      enemy &&
      !UNIT_STATS[enemy.type].isRanged &&
      Math.abs(enemy.x - unit.x) < 135 &&
      unit.attackTimer > 0.35 &&
      Math.abs(unit.x - ownStatue.x) > 95
    ) {
      unit.state = 'move';
      unit.x -= forwardDir * effectiveSpeed * 0.72 * dt;
      return;
    }

    // Spearton raises shield between attacks; Swordwrath briefly guards if cooling down vs heavy melee
    unit.isBlocking =
      ((unit.type === 'spearton' || unit.type === 'golden_spearton' || unit.type === 'elite_spearton') &&
        unit.attackTimer > 0.25) ||
      ((unit.type === 'swordwrath' || unit.type === 'elite_swordwrath') &&
        unit.attackTimer > 0.35 &&
        !!enemy &&
        UNIT_STATS[enemy.type].role === 'heavy');

    if (unit.attackTimer <= 0) {
      unit.isBlocking = false;
      unit.state = 'attack';
      unit.attackAnimProgress = 0;
      unit.attackDealtHit = false;
      unit.attackVariant = unit.type === 'giant' || unit.type === 'giant_dead' ? (unit.attackVariant + 1) % 2 : (unit.attackVariant + 1) % 3;
      const cdMult = (unit.rageTimer > 0 ? 0.52 : 1.0) * (unit.slowTimer > 0 ? 1.45 : 1.0);
      unit.attackTimer = unit.attackCooldown * cdMult;
    }
    return;
  }

  const formSlot = computeFormationSlot(ctx, unit, ownStatue, forwardDir);

  // Movement: Defend vs Attack
  if (effectiveCommand === 'defend') {
    const threatClose = enemy && Math.abs(enemy.x - ownStatue.x) < 760;
    if (threatClose && enemy) {
      const dx = enemy.x - unit.x;
      unit.state = 'move';
      unit.facing = dx >= 0 ? 1 : -1;
      unit.x += Math.sign(dx) * effectiveSpeed * dt;
      // Keep 4-row phalanx spread while engaging threats
      const targetY = Math.abs(dx) < 110 ? formSlot.y * 0.65 + enemy.y * 0.35 : formSlot.y;
      const dy = targetY - unit.y;
      if (Math.abs(dy) > 0.015) {
        unit.y += Math.sign(dy) * Math.min(Math.abs(dy), 0.48 * dt);
      }
      unit.isBlocking =
        unit.type === 'spearton' || unit.type === 'golden_spearton' || unit.type === 'elite_spearton';
    } else {
      const dx = formSlot.x - unit.x;
      const dy = formSlot.y - unit.y;
      const needMoveX = Math.abs(dx) > 10;
      const needMoveY = Math.abs(dy) > 0.018;
      if (needMoveX || needMoveY) {
        unit.state = 'move';
        if (needMoveX) {
          unit.facing = dx >= 0 ? 1 : -1;
          unit.x += Math.sign(dx) * Math.min(Math.abs(dx), effectiveSpeed * dt);
        } else {
          unit.facing = forwardDir;
        }
        if (needMoveY) {
          unit.y += Math.sign(dy) * Math.min(Math.abs(dy), 0.55 * dt);
        }
      } else {
        unit.x = formSlot.x;
        unit.y = formSlot.y;
        unit.state = 'idle';
        unit.facing = forwardDir;
        unit.isBlocking =
          unit.type === 'spearton' || unit.type === 'golden_spearton' || unit.type === 'elite_spearton';
      }
    }
    return;
  }

  // ATTACK COMMAND: march in authentic 4-vertical-row phalanx toward enemy/barricade/statue
  let goalX = enemyStatue.hp > 0 ? enemyStatue.x - forwardDir * 40 : ctx.worldWidth * 0.5;
  let goalY = formSlot.y;
  if (enemy) {
    goalX = enemy.x;
    // Preserve 4-row vertical formation so army never collapses into a single horizontal line
    goalY = Math.abs(enemy.x - unit.x) < 120 ? formSlot.y * 0.72 + enemy.y * 0.28 : formSlot.y;
  } else if (enemyBarricade) {
    goalX = enemyBarricade.x;
  }

  // Stop before enemy barricade if melee
  if (enemyBarricade && !stats.isRanged) {
    const distToBar = (enemyBarricade.x - unit.x) * forwardDir;
    const distToGoal = (goalX - unit.x) * forwardDir;
    if (distToBar > 0 && distToBar < distToGoal) {
      goalX = enemyBarricade.x;
    }
  }

  // Swordwrath & Minions raise sword block when marching under incoming arrow fire!
  if (unit.type === 'swordwrath' || unit.type === 'elite_swordwrath' || unit.type === 'minion') {
    const incomingArrow = ctx.projectiles.some(
      (p) => p.active && p.team !== unit.team && Math.abs(p.x - unit.x) < 160 && p.z < 95
    );
    unit.isBlocking = incomingArrow;
  } else if (unit.type === 'spearton' || unit.type === 'golden_spearton' || unit.type === 'elite_spearton') {
    const incomingProj = ctx.projectiles.some(
      (p) => p.active && p.team !== unit.team && Math.abs(p.x - unit.x) < 220 && p.z < 115
    );
    unit.isBlocking = incomingProj;
  }

  const dx = goalX - unit.x;
  if (Math.abs(dx) > 12) {
    unit.state = 'move';
    unit.facing = dx >= 0 ? 1 : -1;
    unit.x += Math.sign(dx) * effectiveSpeed * dt;
    const dy = goalY - unit.y;
    if (Math.abs(dy) > 0.04) {
      unit.y += Math.sign(dy) * Math.min(Math.abs(dy), 0.28 * dt);
    }
  } else {
    unit.state = 'idle';
  }
}
