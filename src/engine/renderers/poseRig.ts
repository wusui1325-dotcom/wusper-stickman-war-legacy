import { BattleUnit } from '../../types/game';
import { clamp, damp, dampAngle, lerp, smoothstep, solveSpineEndpoint } from './kinematics';

// ============================================================================
// PERSISTENT PROCEDURAL POSE RIG, BIOMECHANICAL GAIT & IMPACT SPRING ENGINE
// ============================================================================

export interface SkeletonPose {
  hipX: number;
  hipY: number;
  shoulderX: number;
  shoulderY: number;
  headX: number;
  headY: number;
  headRot: number;
  spineArch: number;
  backFootX: number;
  backFootY: number;
  backFootAngle: number;
  frontFootX: number;
  frontFootY: number;
  frontFootAngle: number;
  // Rigid-length hierarchical FK channels (guarantee ZERO torso/neck stretching during transitions!)
  torsoLen: number;
  torsoAngle: number;
  neckLen: number;
  neckAngle: number;
}

export interface ArmPoseChannels {
  initialized: boolean;
  backHandX: number;
  backHandY: number;
  frontHandX: number;
  frontHandY: number;
  weaponRot: number;
  armRot: number;
  shieldX: number;
  shieldY: number;
  shieldRot: number;
}

export interface FootDustPuff {
  active: boolean;
  x: number;
  age: number;
  maxAge: number;
  scale: number;
}

export interface UnitPoseState {
  initialized: boolean;
  lastTime: number;
  dt: number;
  prevX: number;
  prevState: BattleUnit['state'];
  prevHitFlash: number;
  prevShieldRecoil: number;
  prevAttackImpact: number;
  prevStrideHalf: number;

  // Smooth continuous locomotion & stance weights (0..1)
  smoothSpeed: number;
  stridePhase: number;
  breathPhase: number;
  locoBlend: number;
  runBlend: number;
  backpedalBlend: number;
  blockBlend: number;
  overheadBlend: number;
  aimBlend: number;
  pushupBlend: number;
  crouchBlend: number;
  stealthBlend: number;

  // Damped secondary-motion & impact springs
  hitSpring: number;
  hitVel: number;
  hitLocalDir: 1 | -1; // +1 = pushed forward (hit from behind), -1 = pushed back (hit from front)
  hitPower: number;

  shieldSpring: number;
  shieldVel: number;

  attackImpactSpring: number;
  attackImpactVel: number;

  stepThudSpring: number;
  stepThudVel: number;

  clothSway: number;
  clothVel: number;

  // Lightweight procedural footstep dust puffs (rendered in unit local space)
  dustPuffs: [FootDustPuff, FootDustPuff];
  nextDustIdx: 0 | 1;

  // Persistent smoothed skeleton & arm/weapon channels
  pose: SkeletonPose;
  arms: ArmPoseChannels;

  // Captured snapshot of the exact live skeleton at the instant of death (for 0-snap death transitions!)
  deathCaptured: boolean;
  deathSnap: SkeletonPose;
  deathStartTime: number;
}

export interface GaitConfig {
  strideFwd: number;
  strideBack: number;
  liftAmp: number;
  hipBobWalk: number;
  hipBobRun: number;
  asymmetry: number; // 0 = symmetric, >0 = zombie dragging rear leg (0..0.7)
  heavyWeight: number; // 0 = light/nimble, 1 = colossal Giant thud
  stanceWidth: number;
}

export interface GaitSample {
  backFootX: number;
  backFootY: number;
  backFootAngle: number;
  frontFootX: number;
  frontFootY: number;
  frontFootAngle: number;
  hipBobY: number;
  hipShiftX: number;
  torsoTwistBob: number;
  armSwing: number; // -1..+1 smooth sinusoidal swing synced to stride
  armLift: number; // 0..1 pump lift
  stepPlantHit: boolean;
  plantedFootX: number;
}

const unitRigs = new WeakMap<BattleUnit, UnitPoseState>();

function createEmptyPose(): SkeletonPose {
  return {
    hipX: -1.0,
    hipY: -31.0,
    shoulderX: 0.8,
    shoulderY: -53.9,
    headX: 1.5,
    headY: -64.5,
    headRot: 0,
    spineArch: 1.4,
    backFootX: -7.5,
    backFootY: -2.8,
    backFootAngle: 0,
    frontFootX: 6.5,
    frontFootY: -2.8,
    frontFootAngle: 0,
    torsoLen: 23.0,
    torsoAngle: 0.08,
    neckLen: 10.6,
    neckAngle: 0.05,
  };
}

function createRig(u: BattleUnit, time: number): UnitPoseState {
  return {
    initialized: false,
    lastTime: time,
    dt: 0,
    prevX: u.x,
    prevState: u.state,
    prevHitFlash: u.hitFlashTimer || 0,
    prevShieldRecoil: u.shieldRecoilTimer || 0,
    prevAttackImpact: u.attackHitImpactTimer || 0,
    prevStrideHalf: 0,

    smoothSpeed: 0,
    stridePhase: (u.id * 1.37) % (Math.PI * 2),
    breathPhase: (u.id * 0.91) % (Math.PI * 2),
    locoBlend: 0,
    runBlend: 0,
    backpedalBlend: 0,
    blockBlend: u.isBlocking ? 1 : 0,
    overheadBlend: u.overheadBlockBlend ?? (u.isOverheadBlock ? 1 : 0),
    aimBlend: u.isUserControlled ? 1 : 0,
    pushupBlend: u.idleFlourish === 'pushup' ? 1 : 0,
    crouchBlend: 0,
    stealthBlend: 0,

    hitSpring: 0,
    hitVel: 0,
    hitLocalDir: -1,
    hitPower: 0.7,

    shieldSpring: 0,
    shieldVel: 0,

    attackImpactSpring: 0,
    attackImpactVel: 0,

    stepThudSpring: 0,
    stepThudVel: 0,

    clothSway: 0,
    clothVel: 0,

    dustPuffs: [
      { active: false, x: 0, age: 0, maxAge: 0.34, scale: 1 },
      { active: false, x: 0, age: 0, maxAge: 0.34, scale: 1 },
    ],
    nextDustIdx: 0,

    pose: createEmptyPose(),
    arms: {
      initialized: false,
      backHandX: 0,
      backHandY: 0,
      frontHandX: 12,
      frontHandY: 4,
      weaponRot: 0,
      armRot: 0,
      shieldX: 6,
      shieldY: 10,
      shieldRot: 0,
    },

    deathCaptured: false,
    deathSnap: createEmptyPose(),
    deathStartTime: time,
  };
}

/**
 * Retrieve (or create) and step the persistent procedural pose rig for a unit.
 * Automatically handles previews (u.id === 0) with instant snap and dead-state pose capture.
 */
export function updateUnitRig(
  u: BattleUnit,
  time: number,
  flags: {
    walking: boolean;
    isGiantClass: boolean;
    isZombieClass: boolean;
    isSwordClass: boolean;
    isSpeartonClass: boolean;
    isArchidonClass: boolean;
    isMageClass: boolean;
    isMinerRetreating: boolean;
  }
): UnitPoseState {
  let rig = unitRigs.get(u);
  if (!rig) {
    rig = createRig(u, time);
    unitRigs.set(u, rig);
  }

  const isPreview = u.id === 0;
  const rawDt = time - rig.lastTime;
  const dt = isPreview || !rig.initialized || rawDt <= 0 || rawDt > 0.25 ? 0 : Math.min(rawDt, 0.05);
  rig.lastTime = time;
  rig.dt = dt;

  // Capture exact live skeleton at the instant unit transitions into 'dead'
  if (u.state === 'dead') {
    if (!rig.deathCaptured) {
      rig.deathCaptured = true;
      rig.deathStartTime = time;
      rig.deathSnap = { ...rig.pose };
    }
    return rig;
  } else if (rig.deathCaptured) {
    rig.deathCaptured = false;
  }

  const isFrozen = u.freezeTimer > 0;
  const isStunned = u.state === 'stunned';

  // Compute true horizontal displacement speed (handles Host, Guest, UC & AI uniformly!)
  const dxWorld = dt > 0.0005 ? (u.x - rig.prevX) / dt : 0;
  rig.prevX = u.x;
  const reportedSpeed =
    !flags.walking || isFrozen || isStunned
      ? 0
      : u.effectiveMoveSpeed !== undefined
      ? u.effectiveMoveSpeed
      : u.moveSpeed;
  const measuredAbsSpeed = flags.walking && !isFrozen && !isStunned ? Math.max(reportedSpeed, Math.min(260, Math.abs(dxWorld))) : 0;

  if (!rig.initialized || isPreview) {
    rig.smoothSpeed = measuredAbsSpeed;
  } else {
    rig.smoothSpeed = damp(rig.smoothSpeed, measuredAbsSpeed, 14, dt);
  }

  // Detect true backpedaling (moving opposite to facing direction, e.g. Archidon kiting backwards!)
  const isBackpedaling = flags.walking && !isFrozen && !isStunned && dxWorld * u.facing < -14;
  const dirSign = isBackpedaling ? -1 : 1;

  // Smooth continuous Idle <-> Move locomotion weight
  const targetLoco = flags.walking && !isFrozen && !isStunned && measuredAbsSpeed > 2 ? 1 : 0;
  const baseSpeed = Math.max(40, Number.isFinite(u.moveSpeed) ? u.moveSpeed : 90);
  const speedRatio = clamp(rig.smoothSpeed / baseSpeed, 0, 1.8);

  // Determine how strongly this unit is "sprinting/charging" vs "walking" (0..1)
  let targetRun = 0;
  if (targetLoco > 0.5 && !u.isBlocking && !isBackpedaling) {
    if (u.type === 'swordwrath' || u.type === 'elite_swordwrath') {
      targetRun = clamp((speedRatio - 0.55) / 0.45 + (u.rageTimer > 0 ? 0.35 : 0), 0, 1);
    } else if (u.type === 'pouncer_dead' || u.type === 'minion') {
      targetRun = clamp((speedRatio - 0.5) / 0.45, 0, 1);
    } else if (u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton') {
      targetRun =
        u.madnessTimer > 0 || rig.smoothSpeed > 100
          ? clamp((rig.smoothSpeed - 84) / 28 + (u.madnessTimer > 0 ? 0.45 : 0), 0, 1)
          : 0;
    } else if (u.type === 'miner') {
      targetRun = flags.isMinerRetreating ? 1 : clamp((speedRatio - 0.98) / 0.35, 0, 1);
    } else if (flags.isArchidonClass || u.type === 'clubman' || u.type === 'native_spearman') {
      targetRun = clamp((speedRatio - 0.72) / 0.4, 0, 1);
    } else if (u.type === 'riser_dead') {
      targetRun = clamp((speedRatio - 0.7) / 0.35, 0, 1);
    }
  }

  const targetBlock = u.isBlocking && u.type !== 'minion' ? 1 : 0;
  const targetOverhead =
    u.isBlocking && flags.isSpeartonClass
      ? clamp(
          u.overheadBlockBlend ??
            (u.isOverheadBlock || (!u.isUserControlled && u.state !== 'move' && u.state !== 'attack' && u.id % 3 === 1) ? 1 : 0),
          0,
          1
        )
      : 0;
  const targetAim = flags.isArchidonClass && (u.state === 'attack' || u.isUserControlled || (u.bowDraw || 0) > 0.03) ? 1 : 0;
  const targetPushup =
    u.state === 'idle' &&
    u.idleFlourish === 'pushup' &&
    (u.type === 'swordwrath' ||
      u.type === 'elite_swordwrath' ||
      u.type === 'spearton' ||
      u.type === 'elite_spearton' ||
      u.type === 'golden_spearton')
      ? 1
      : 0;

  if (!rig.initialized || isPreview) {
    rig.locoBlend = targetLoco;
    rig.runBlend = targetRun;
    rig.backpedalBlend = isBackpedaling ? 1 : 0;
    rig.blockBlend = targetBlock;
    rig.overheadBlend = targetOverhead;
    rig.aimBlend = targetAim;
    rig.pushupBlend = targetPushup;
  } else {
    rig.locoBlend = damp(rig.locoBlend, targetLoco, targetLoco > rig.locoBlend ? 15 : 12, dt);
    rig.runBlend = damp(rig.runBlend, targetRun, 8.5, dt);
    rig.backpedalBlend = damp(rig.backpedalBlend, isBackpedaling ? 1 : 0, 12, dt);
    rig.blockBlend = damp(rig.blockBlend, targetBlock, 18, dt);
    rig.overheadBlend = damp(rig.overheadBlend, targetOverhead, 14, dt);
    rig.aimBlend = damp(rig.aimBlend, targetAim, targetAim > rig.aimBlend ? 16 : 10, dt);
    rig.pushupBlend = damp(rig.pushupBlend, targetPushup, 7.5, dt);
  }

  // Continuous monotonic stride phase integrator (ZERO jumps when slowed/hasted/blocking!)
  const strideFreqFactor = flags.isGiantClass
    ? 0.062
    : u.type === 'minion'
    ? 0.132
    : u.type === 'pouncer_dead'
    ? 0.114
    : flags.isZombieClass
    ? 0.076
    : flags.isMinerRetreating
    ? 0.122
    : flags.isSwordClass
    ? 0.102
    : flags.isSpeartonClass
    ? u.isBlocking
      ? 0.088
      : 0.090
    : flags.isMageClass
    ? 0.082
    : 0.090;

  if (!isFrozen && !isStunned && dt > 0) {
    const angularSpeed = rig.smoothSpeed * strideFreqFactor * lerp(1.0, 1.08, rig.runBlend);
    rig.stridePhase += dt * angularSpeed * dirSign;
    // Keep stridePhase bounded cleanly for float precision
    if (rig.stridePhase > 6283) rig.stridePhase -= 6283;
    if (rig.stridePhase < -6283) rig.stridePhase += 6283;

    // Breathing rhythm (slightly faster & deeper when enraged, low HP, or sprinting)
    const safeHp = Number.isFinite(u.hp) ? u.hp : 100;
    const safeMaxHp = Number.isFinite(u.maxHp) && u.maxHp > 0 ? u.maxHp : 100;
    const hpRatio = clamp(safeHp / safeMaxHp, 0, 1);
    const breathRate = (flags.isGiantClass ? 2.1 : 3.0) + (1 - hpRatio) * 1.4 + (u.rageTimer > 0 || u.madnessTimer > 0 ? 1.8 : 0);
    rig.breathPhase += dt * breathRate;
  }

  // ---- REACTIVE SECONDARY-MOTION & IMPACT SPRINGS ----
  // 1. Directional Hit Flinch Spring (fires on fresh damage hit!)
  if (u.hitFlashTimer > rig.prevHitFlash + 0.02) {
    const worldPush = u.lastHitDir ?? (u.facing === 1 ? -1 : 1);
    rig.hitLocalDir = worldPush * u.facing >= 0 ? 1 : -1;
    rig.hitPower = clamp(u.lastHitStrength ?? 0.85, 0.4, 1.75);
    rig.hitVel += rig.hitLocalDir * (17.5 * rig.hitPower);
  }
  rig.prevHitFlash = u.hitFlashTimer;

  // 2. Shield / Sword Parry Impact Recoil Spring
  const curShieldRec = u.shieldRecoilTimer || 0;
  if (curShieldRec > rig.prevShieldRecoil + 0.02) {
    rig.shieldVel -= 21.0;
  }
  rig.prevShieldRecoil = curShieldRec;

  // 3. Attacker Melee Contact Weight / Hit-Resistance Shudder
  const curAtkImp = u.attackHitImpactTimer || 0;
  if (curAtkImp > rig.prevAttackImpact + 0.018) {
    rig.attackImpactVel += 18.5;
  }
  rig.prevAttackImpact = curAtkImp;

  if (dt > 0) {
    const cDt = dt > 0.033 ? 0.033 : dt;
    // Inline semi-implicit Euler springs (zero heap array allocation per unit per frame!)
    rig.hitVel += (-rig.hitSpring * 340 - rig.hitVel * 21) * cDt;
    rig.hitSpring += rig.hitVel * cDt;

    rig.shieldVel += (-rig.shieldSpring * 440 - rig.shieldVel * 23) * cDt;
    rig.shieldSpring += rig.shieldVel * cDt;

    rig.attackImpactVel += (-rig.attackImpactSpring * 520 - rig.attackImpactVel * 25) * cDt;
    rig.attackImpactSpring += rig.attackImpactVel * cDt;

    rig.stepThudVel += (-rig.stepThudSpring * 260 - rig.stepThudVel * 19) * cDt;
    rig.stepThudSpring += rig.stepThudVel * cDt;

    // Cloth / plume / cape velocity-lagged secondary sway
    const clothTarget = clamp(-dxWorld * u.facing * 0.032, -5.5, 5.5) + Math.sin(time * 4.4 + u.id) * 1.1;
    rig.clothVel += ((clothTarget - rig.clothSway) * 65 - rig.clothVel * 9.5) * cDt;
    rig.clothSway += rig.clothVel * cDt;

    // Advance lightweight local footstep dust puffs
    for (let i = 0; i < 2; i++) {
      const p = rig.dustPuffs[i];
      if (p.active) {
        p.age += dt;
        if (p.age >= p.maxAge) p.active = false;
      }
    }
  }

  rig.prevState = u.state;
  return rig;
}

/**
 * Evaluate a single foot along an anatomically accurate stance + swing gait cycle.
 * phaseNorm in [0, 1):
 *   [0, stanceFrac) -> firmly planted on turf, gliding backward relative to hip, ankle rolling heel->flat->toe-off
 *   [stanceFrac, 1) -> lifted in high knee-drive swing arc, extending forward to heel strike
 */
function sampleSingleLeg(
  phaseNorm: number,
  stanceFrac: number,
  strideFwd: number,
  strideBack: number,
  liftAmp: number,
  dragFactor: number
): { x: number; y: number; angle: number; planted: boolean } {
  const u = ((phaseNorm % 1) + 1) % 1;
  const effLift = liftAmp * (1 - dragFactor * 0.68);
  const effFwd = strideFwd * (1 - dragFactor * 0.28);

  if (u < stanceFrac) {
    // STANCE PHASE: foot planted firmly on ground (-2.8), rolling from heel-strike -> flat -> toe-off push!
    const s = u / stanceFrac;
    const x = lerp(effFwd, -strideBack, s);
    let angle = 0;
    if (s < 0.16) {
      // Heel strike landing -> rolling flat
      angle = -0.22 * (1 - s / 0.16);
    } else if (s > 0.66) {
      // Toe-off propulsion (heel lifts cleanly off turf!)
      angle = 0.46 * smoothstep((s - 0.66) / 0.34);
    }
    return { x, y: -2.8, angle, planted: true };
  }

  // SWING PHASE: knee drives forward while foot clears turf in a natural asymmetric curve
  const w = (u - stanceFrac) / Math.max(0.05, 1 - stanceFrac);
  // Slight forward whip overshoot around w=0.88 before heel plant
  const xCurve = smoothstep(w) + Math.sin(w * Math.PI) * 0.06;
  const x = lerp(-strideBack, effFwd, clamp(xCurve, 0, 1.04));
  const warpedW = w * (1.22 - 0.22 * w);
  const liftCurve = Math.sin(warpedW * Math.PI);
  const y = -2.8 - liftCurve * effLift;
  // Ankle pitch: trailing toe-down at toe-off -> relaxed passing -> toes-up preparing heel-strike
  let angle: number;
  if (w < 0.35) {
    angle = lerp(0.46, 0.18, w / 0.35);
  } else if (w < 0.72) {
    angle = lerp(0.18, -0.05, (w - 0.35) / 0.37);
  } else {
    angle = lerp(-0.05, -0.22, (w - 0.72) / 0.28);
  }
  return { x, y, angle, planted: false };
}

/**
 * Full biomechanical bipedal gait solver with idle<->walk<->run<->backpedal blending,
 * realistic hip vault/absorption bob, heavy Giant thud, and zombie limp asymmetry.
 */
export function sampleBipedalGait(
  rig: UnitPoseState,
  hipX: number,
  cfg: GaitConfig
): GaitSample {
  const loco = rig.locoBlend;
  const run = rig.runBlend;

  // Walking has ~58% stance (double-support); running shortens stance to ~42% (athletic spring phase!)
  const stanceFrac = lerp(0.58, 0.42, run);
  const strideFwd = cfg.strideFwd * lerp(0.86, 1.18, run);
  const strideBack = cfg.strideBack * lerp(0.84, 1.20, run);
  const liftAmp = cfg.liftAmp * lerp(0.78, 1.32, run);

  const normA = rig.stridePhase / (Math.PI * 2);
  const normB = normA + 0.5;

  const legA = sampleSingleLeg(normA, stanceFrac, strideFwd, strideBack, liftAmp, 0);
  const legB = sampleSingleLeg(normB, stanceFrac, strideFwd, strideBack, liftAmp, cfg.asymmetry);

  // Detect fresh foot plant event (crossing half-cycle boundary while moving!)
  const curHalf = Math.floor(rig.stridePhase / Math.PI);
  let stepPlantHit = false;
  let plantedFootX = hipX;
  if (curHalf !== rig.prevStrideHalf && loco > 0.45 && rig.dt > 0) {
    stepPlantHit = true;
    plantedFootX = hipX + (curHalf % 2 === 0 ? legA.x : legB.x);
    if (cfg.heavyWeight > 0.3 || run > 0.45) {
      rig.stepThudVel += (cfg.heavyWeight > 0.5 ? 24 : 11) * (0.5 + run * 0.5);
      // Spawn lightweight procedural heel-dust puff in local space
      const puff = rig.dustPuffs[rig.nextDustIdx];
      puff.active = true;
      puff.x = plantedFootX - 3;
      puff.age = 0;
      puff.maxAge = cfg.heavyWeight > 0.5 ? 0.42 : 0.28;
      puff.scale = cfg.heavyWeight > 0.5 ? 1.35 : 0.72 + run * 0.35;
      rig.nextDustIdx = rig.nextDustIdx === 0 ? 1 : 0;
    }
  }
  rig.prevStrideHalf = curHalf;

  // Idle stance positions (natural athletic offset!)
  const idleBackX = hipX - cfg.stanceWidth;
  const idleFrontX = hipX + cfg.stanceWidth + 1.0;

  const backFootX = lerp(idleBackX, hipX + legB.x, loco);
  const backFootY = lerp(-2.8, legB.y, loco);
  const backFootAngle = lerp(0, legB.angle, loco);

  const frontFootX = lerp(idleFrontX, hipX + legA.x, loco);
  const frontFootY = lerp(-2.8, legA.y, loco);
  const frontFootAngle = lerp(0, legA.angle, loco);

  // Biomechanically accurate vertical CoM wave:
  // - Walking: hip vaults UP at mid-stance & drops slightly at heel-strike
  // - Running: hip drops deeply on stance impact absorption, then springs HIGH during push-off!
  const walkVault = Math.cos(rig.stridePhase * 2) * cfg.hipBobWalk;
  const runSpring = -Math.sin(rig.stridePhase * 2 - 0.55) * cfg.hipBobRun;
  const heavyThud = clamp(rig.stepThudSpring, -1.5, 4.2) * (0.45 + cfg.heavyWeight * 0.65);
  const hipBobY = lerp(walkVault, runSpring, run) * loco + heavyThud;

  const hipShiftX = Math.sin(rig.stridePhase * 2) * (0.7 + run * 1.0) * loco;
  const torsoTwistBob = Math.sin(rig.stridePhase) * (0.65 + run * 1.3 + cfg.asymmetry * 1.8) * loco;
  const armSwing = Math.sin(rig.stridePhase) * loco;
  const armLift = Math.abs(Math.cos(rig.stridePhase)) * loco;

  return {
    backFootX,
    backFootY,
    backFootAngle,
    frontFootX,
    frontFootY,
    frontFootAngle,
    hipBobY,
    hipShiftX,
    torsoTwistBob,
    armSwing,
    armLift,
    stepPlantHit,
    plantedFootX,
  };
}

/**
 * Smoothly blend the live skeletal pose using hierarchical FK angle damping for torso & neck.
 * Guarantees fixed segment lengths so spine & neck NEVER squash or stretch during fast leans,
 * hits, slams, or idle<->sprint transitions!
 */
export function commitSmoothedSkeleton(
  rig: UnitPoseState,
  target: SkeletonPose,
  dt: number,
  crispness: number
): SkeletonPose {
  if (!rig.initialized || dt <= 0) {
    rig.pose = { ...target };
    const sh = solveSpineEndpoint(rig.pose.hipX, rig.pose.hipY, rig.pose.torsoLen, rig.pose.torsoAngle);
    rig.pose.shoulderX = sh.x;
    rig.pose.shoulderY = sh.y;
    const hd = solveSpineEndpoint(sh.x, sh.y, rig.pose.neckLen, rig.pose.neckAngle);
    rig.pose.headX = hd.x;
    rig.pose.headY = hd.y;
    rig.initialized = true;
    return rig.pose;
  }
  const p = rig.pose;
  const footLam = crispness * 1.25;
  p.hipX = damp(p.hipX, target.hipX, crispness, dt);
  p.hipY = damp(p.hipY, target.hipY, crispness, dt);
  p.torsoLen = target.torsoLen;
  p.neckLen = target.neckLen;
  p.torsoAngle = dampAngle(p.torsoAngle, target.torsoAngle, crispness, dt);
  p.neckAngle = dampAngle(p.neckAngle, target.neckAngle, crispness * 1.08, dt);
  p.headRot = dampAngle(p.headRot, target.headRot, crispness * 1.05, dt);
  p.spineArch = damp(p.spineArch, target.spineArch, crispness * 0.88, dt);

  // Reconstruct rigid-length shoulder & head joints straight from damped FK chain
  const sh = solveSpineEndpoint(p.hipX, p.hipY, p.torsoLen, p.torsoAngle);
  p.shoulderX = sh.x;
  p.shoulderY = sh.y;
  const hd = solveSpineEndpoint(sh.x, sh.y, p.neckLen, p.neckAngle);
  p.headX = hd.x;
  p.headY = hd.y;

  p.backFootX = damp(p.backFootX, target.backFootX, footLam, dt);
  p.backFootY = damp(p.backFootY, target.backFootY, footLam, dt);
  p.backFootAngle = dampAngle(p.backFootAngle, target.backFootAngle, footLam, dt);
  p.frontFootX = damp(p.frontFootX, target.frontFootX, footLam, dt);
  p.frontFootY = damp(p.frontFootY, target.frontFootY, footLam, dt);
  p.frontFootAngle = dampAngle(p.frontFootAngle, target.frontFootAngle, footLam, dt);
  return p;
}

/**
 * Smoothly damp hand / weapon / shield coordinates stored on the unit's persistent rig.
 * Used by weapon renderers (Spearton, Swordwrath, Miner, Archidon, Magikill, Giants, Zombies)
 * so transitions between idle, walk, run, block, attack, and specials NEVER snap!
 */
export function smoothArmsPose(
  rig: UnitPoseState,
  target: Partial<Omit<ArmPoseChannels, 'initialized'>>,
  lambda: number
): ArmPoseChannels {
  const a = rig.arms;
  const dt = rig.dt;
  if (!a.initialized || dt <= 0) {
    if (target.backHandX !== undefined) a.backHandX = target.backHandX;
    if (target.backHandY !== undefined) a.backHandY = target.backHandY;
    if (target.frontHandX !== undefined) a.frontHandX = target.frontHandX;
    if (target.frontHandY !== undefined) a.frontHandY = target.frontHandY;
    if (target.weaponRot !== undefined) a.weaponRot = target.weaponRot;
    if (target.armRot !== undefined) a.armRot = target.armRot;
    if (target.shieldX !== undefined) a.shieldX = target.shieldX;
    if (target.shieldY !== undefined) a.shieldY = target.shieldY;
    if (target.shieldRot !== undefined) a.shieldRot = target.shieldRot;
    a.initialized = true;
    return a;
  }
  if (target.backHandX !== undefined) a.backHandX = damp(a.backHandX, target.backHandX, lambda, dt);
  if (target.backHandY !== undefined) a.backHandY = damp(a.backHandY, target.backHandY, lambda, dt);
  if (target.frontHandX !== undefined) a.frontHandX = damp(a.frontHandX, target.frontHandX, lambda, dt);
  if (target.frontHandY !== undefined) a.frontHandY = damp(a.frontHandY, target.frontHandY, lambda, dt);
  if (target.weaponRot !== undefined) a.weaponRot = dampAngle(a.weaponRot, target.weaponRot, lambda, dt);
  if (target.armRot !== undefined) a.armRot = dampAngle(a.armRot, target.armRot, lambda, dt);
  if (target.shieldX !== undefined) a.shieldX = damp(a.shieldX, target.shieldX, lambda, dt);
  if (target.shieldY !== undefined) a.shieldY = damp(a.shieldY, target.shieldY, lambda, dt);
  if (target.shieldRot !== undefined) a.shieldRot = dampAngle(a.shieldRot, target.shieldRot, lambda, dt);
  return a;
}

/** Draw lightweight procedural footstep dust puffs emitted during heavy strides / sprints. */
export function drawRigFootDust(ctx: CanvasRenderingContext2D, rig: UnitPoseState): void {
  const prevAlpha = ctx.globalAlpha;
  ctx.fillStyle = '#a39278';
  for (let i = 0; i < 2; i++) {
    const p = rig.dustPuffs[i];
    if (!p.active) continue;
    const t = clamp(p.age / p.maxAge, 0, 1);
    const fade = (1 - t) * (1 - t) * 0.36;
    if (fade <= 0.01) continue;
    ctx.globalAlpha = prevAlpha * fade;
    const px = p.x - t * 9 * p.scale;
    const py = -2.2 - t * 5.5 * p.scale;
    const rx = (3.5 + t * 6.5) * p.scale;
    const ry = (1.8 + t * 2.6) * p.scale;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, -0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = prevAlpha;
}

/** Retrieve an existing unit's pose rig (used by death renderer for seamless start pose). */
export function getUnitRig(u: BattleUnit): UnitPoseState | undefined {
  return unitRigs.get(u);
}
