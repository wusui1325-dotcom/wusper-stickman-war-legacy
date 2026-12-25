import { BattleUnit, SkinId } from '../../types/game';
import { SKINS } from '../../data/skins';
import { UNIT_STATS } from '../../data/units';
import { ASSETS, getLoadedImage } from '../../assets/AssetLoader';
import { WeaponsAndArmsArgs } from './types';
import {
  clamp,
  drawCurvedSpine,
  drawIKLeg,
  easeInQuad,
  easeOutCubic,
  lerp,
  smoothstep,
  solveSpineEndpoint,
} from './kinematics';
import { getBackLimbColor } from './perfCache';
import {
  GaitConfig,
  SkeletonPose,
  UnitPoseState,
  commitSmoothedSkeleton,
  drawRigFootDust,
  sampleBipedalGait,
  updateUnitRig,
} from './poseRig';
import {
  drawArcaneGroundPortal,
  drawRiserDirtMound,
  drawStuckBodyArrows,
  drawUCGroundMarker,
  drawUnitOverlays,
  drawWorldSpacePostBodyFX,
  drawWorldSpacePreBodyFX,
} from './vfx';
import {
  drawDeadStickman,
  drawHeadgear,
  drawPushupFlourish,
  drawTorsoSkinAndWounds,
} from './sharedParts';
import {
  drawArchidonArms,
  drawArchidonQuiver,
  drawMagikillArms,
  drawMagikillElderRobe,
  drawMericArms,
  drawMericClericRobe,
  drawMinerArms,
  drawMinerGroundSack,
  drawSpeartonArms,
  drawSwordFamilyArms,
} from './orderUnits';
import {
  drawGiantClassArms,
  drawGiantDraggedCorpse,
  drawMountedDeadkai,
  drawStoneGiantArms,
} from './giantBossUnits';
import {
  drawBasicDeadArms,
  drawCrawlingDead,
  drawDeadkaiArms,
  drawDeadkaiMantle,
  drawGiantDeadArms,
  drawSpeartonDeadArms,
} from './zombieUnits';

// ============================================================================
// MAIN UNIT ENTRY POINT (WITH PERSISTENT POSE RIG & BIOMECHANICAL GAIT!)
// ============================================================================

export function drawStickmanUnit(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  screenX: number,
  groundY: number,
  time: number,
  flipColors = false,
  bloodEnabled = true
): void {
  if (u.state === 'garrisoned') return;

  const stats = UNIT_STATS[u.type];
  const visualSkin: SkinId = u.cosmeticSkin || u.skin;
  const skinCfg = SKINS[visualSkin] || SKINS.classic;
  const s = u.sizeScale * (u.unitScaleOverride ?? 1);
  const isDeadUnit = !!stats.isDead;
  const isGoldUnit = u.type === 'golden_spearton' || u.type === 'golden_archidon';

  const isGiantClass =
    u.type === 'giant' ||
    u.type === 'giant_dead' ||
    u.type === 'giant_spearton_dead' ||
    u.type === 'stone_giant' ||
    u.type === 'griffon' ||
    u.type === 'final_boss' ||
    u.type === 'kai_rider';

  const isSpeartonClass =
    u.type === 'spearton' ||
    u.type === 'golden_spearton' ||
    u.type === 'elite_spearton' ||
    u.type === 'spearton_dead' ||
    u.type === 'giant_spearton_dead' ||
    u.type === 'stone_giant';

  const isOrderSpearton =
    u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton';

  const isSwordClass =
    u.type === 'swordwrath' || u.type === 'elite_swordwrath' || u.type === 'clubman' || u.type === 'minion';

  const isPureSwordwrath = u.type === 'swordwrath' || u.type === 'elite_swordwrath';

  const isArchidonClass =
    u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon';

  const isMageClass = u.type === 'magikill' || u.type === 'meric' || u.type === 'deadkai';

  const isZombieClass =
    u.type === 'dead' ||
    u.type === 'riser_dead' ||
    u.type === 'toxic_dead' ||
    u.type === 'pouncer_dead' ||
    u.type === 'spearton_dead' ||
    u.type === 'giant_dead' ||
    u.type === 'giant_spearton_dead' ||
    u.type === 'deadkai';

  const walking = u.state === 'move' || u.state === 'return_gold';
  const isMinerRetreating =
    u.type === 'miner' &&
    u.state === 'move' &&
    u.goldCarried === 0 &&
    ((u.team === 'player' && u.facing === -1) || (u.team === 'enemy' && u.facing === 1));
  const isMinion = u.type === 'minion';

  // Step persistent procedural pose rig BEFORE dead check so exact death-frame posture is captured!
  const rig = updateUnitRig(u, time, {
    walking,
    isGiantClass,
    isZombieClass,
    isSwordClass,
    isSpeartonClass,
    isArchidonClass,
    isMageClass,
    isMinerRetreating,
  });

  // Authentic SW:L team body colors (ally = pure jet black, opponent = crimson red)
  const isAlly = flipColors ? u.team === 'enemy' : u.team === 'player';
  let bodyColor = isAlly ? '#070707' : '#6d2224';
  let gearColor = skinCfg.secondaryColor;
  let accentColor =
    isAlly
      ? visualSkin === 'classic'
        ? '#d12420'
        : skinCfg.accentColor
      : u.customColor || '#b52222';

  if (u.type === 'kai_rider') {
    bodyColor = isAlly ? '#7e1a1a' : '#8c1b1b';
    gearColor = '#8f8b82';
    accentColor = '#b45cff';
  } else if (u.type === 'final_boss') {
    bodyColor = isAlly ? '#09090b' : '#180c0d';
    gearColor = '#c8bfb0';
    accentColor = '#ff4028';
  } else if (u.type === 'griffon') {
    bodyColor = isAlly ? '#080809' : '#2a0d0e';
    gearColor = '#6b655c';
    accentColor = '#ff7b14';
  } else if (u.type === 'stone_giant') {
    bodyColor = '#1c1d18';
    gearColor = '#8d949c';
    accentColor = '#d44234';
  } else if (isDeadUnit) {
    bodyColor =
      u.type === 'toxic_dead'
        ? '#686424'
        : u.type === 'pouncer_dead'
        ? '#265224'
        : u.type === 'riser_dead'
        ? '#3b2c1e'
        : u.type === 'giant_dead'
        ? '#1f261b'
        : u.type === 'spearton_dead' || u.type === 'giant_spearton_dead'
        ? '#121310'
        : u.type === 'deadkai'
        ? '#163342'
        : '#0d0e0d';
    gearColor = '#737d68';
    accentColor = u.type === 'deadkai' ? '#b366ff' : '#7ae835';
  } else if (isGoldUnit) {
    bodyColor = '#080808';
    gearColor = '#ffcf33';
    accentColor = '#fff39e';
  } else if (u.type === 'meric') {
    bodyColor = isAlly ? '#0b0e14' : '#3d121c';
    gearColor = '#f4f0e4';
    accentColor = '#ffe44d';
  } else if (visualSkin !== 'classic') {
    if (visualSkin === 'vamp') bodyColor = isAlly ? '#0a070c' : '#5e1424';
    gearColor = skinCfg.secondaryColor;
    accentColor = skinCfg.accentColor;
  }

  // Subtle freeze tint (crisp ice crystals rendered separately in world space)
  if (u.freezeTimer > 0) {
    bodyColor = '#2a6f96';
    gearColor = '#ccf4ff';
  }

  // Smooth spawn walk-out & death fade alpha
  let alpha = u.spawnFade !== undefined ? u.spawnFade : 1;
  if (u.state === 'dead') {
    if (u.deathTimer < 0.85) alpha = Math.max(0, u.deathTimer / 0.85);
  }

  ctx.save();

  // ---- PRE-BODY WORLD-SPACE GROUND EFFECTS (Shadow, UC Star, Portals, Riser Dirt Mound) ----
  const riseOffset = u.state === 'rising' ? (1 - u.riseProgress) * 66 * s : 0;
  const baseY = groundY - u.jumpZ + riseOffset;

  // Ground shadow ellipse (scales cleanly with jump altitude & unit class)
  if (u.state !== 'dead' || u.deathKind !== 'smoke') {
    const shadowScale = Math.max(0.36, 1 - u.jumpZ / 250);
    const deadWide = u.state === 'dead' ? 1.24 : 1.0;
    const shadowRx = (isGiantClass ? 28 : 20) * s * shadowScale * deadWide;
    const shadowRy = (isGiantClass ? 7.8 : 5.8) * s * shadowScale;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    ctx.ellipse(screenX, groundY + 3, shadowRx, shadowRy, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Official SW:L User-Control Ground Control Star (`ASSETS.ui.controlIcon`) + Selection Burst Ring!
  if (u.isUserControlled && u.state !== 'dead') {
    drawUCGroundMarker(ctx, u, screenX, groundY, s, time);
  }

  // Meric UC transparent green heal-range circle on ground!
  if (u.type === 'meric' && u.isUserControlled && u.state !== 'dead') {
    ctx.save();
    const rPulse = 1 + Math.sin(time * 3.5) * 0.03;
    ctx.fillStyle = 'rgba(72, 232, 134, 0.09)';
    ctx.strokeStyle = 'rgba(104, 245, 160, 0.42)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.ellipse(screenX, groundY + 2, 135 * rPulse, 32 * rPulse, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Arcane Summon Ground Rune Portal (Magikill, Deadkai, Kai Rider casting OR Minion emerging!)
  if (
    u.state !== 'dead' &&
    (((u.type === 'magikill' || u.type === 'deadkai' || u.type === 'kai_rider') && (u.summonAnim || 0) > 0) ||
      (u.type === 'minion' && u.state === 'rising'))
  ) {
    const portalX =
      u.type === 'minion' ? screenX : screenX + u.facing * (u.type === 'kai_rider' ? 18 : 42) * s;
    const portalColor =
      u.type === 'deadkai' || u.type === 'kai_rider' ? '#b354ff' : visualSkin === 'voltaic' ? '#4de6ff' : '#c86bff';
    const sp = clamp(u.summonAnim || 0, 0, 1);
    const portalAlpha =
      u.type === 'minion'
        ? Math.sin(clamp(u.riseProgress, 0, 1) * Math.PI)
        : sp < 0.2
        ? sp / 0.2
        : sp < 0.75
        ? 1
        : clamp((1 - sp) / 0.25, 0, 1);
    drawArcaneGroundPortal(ctx, portalX, groundY + 2, (u.type === 'kai_rider' ? 46 : 26) * s, portalColor, portalAlpha, time);
  }

  // Rising unit ground clip (Riser Dead & Summoned Minion emerge cleanly through the turf!)
  if (u.state === 'rising') {
    ctx.save();
    ctx.beginPath();
    ctx.rect(screenX - 130 * s, groundY - 290 * s, 260 * s, 294 * s);
    ctx.clip();
  }

  ctx.globalAlpha = alpha;

  // ---- REALISTIC ARTICULATED DEATH ANIMATIONS (WITH SEAMLESS START-POSE TRANSITION!) ----
  if (u.state === 'dead') {
    drawDeadStickman(
      ctx,
      u,
      screenX,
      baseY,
      s,
      time,
      visualSkin,
      bodyColor,
      gearColor,
      accentColor,
      isGoldUnit,
      isGiantClass,
      isSpeartonClass,
      isMageClass,
      isZombieClass,
      bloodEnabled
    );
    ctx.restore();
    return;
  }

  // ---- WORLD-SPACE PRE-BODY AURAS (Rage afterimages & Crimson Madness Halo) ----
  drawWorldSpacePreBodyFX(ctx, u, screenX, baseY, s, time, visualSkin, isGiantClass);

  const landingDur = isPureSwordwrath ? 0.16 : 0.22;
  const landingP = (u.landingTimer || 0) > 0 ? clamp(1 - (u.landingTimer || 0) / landingDur, 0, 1) : 0;
  const crawlDropP = (u.crawlDropTimer || 0) > 0 ? clamp(1 - (u.crawlDropTimer || 0) / 0.34, 0, 1) : 1;
  const roarP = (u.roarTimer || 0) > 0 ? clamp(1 - (u.roarTimer || 0) / 0.9, 0, 1) : 0;

  // ---- CRAWLING DEAD (Persistent `u.isCrawling` or `state === 'crawling'`!) ----
  if (u.isCrawling || u.state === 'crawling') {
    ctx.save();
    ctx.translate(screenX, baseY);
    ctx.scale(u.facing * s, s);
    drawCrawlingDead(ctx, u, bodyColor, accentColor, time, bloodEnabled, crawlDropP);
    ctx.restore();
    if (u.state === 'rising') ctx.restore();
    drawWorldSpacePostBodyFX(ctx, u, screenX, baseY, s, time, visualSkin, isGiantClass);
    ctx.restore();
    drawUnitOverlays(ctx, u, screenX, baseY, s, time);
    return;
  }

  // ---- SMOOTHLY BLENDED ATHLETIC PUSH-UP FLOURISH (Drop down <-> Reps <-> Stand back up!) ----
  if (
    rig.pushupBlend > 0.12 &&
    (isPureSwordwrath || isOrderSpearton) &&
    u.state === 'idle' &&
    !u.isBlocking
  ) {
    ctx.save();
    ctx.translate(screenX, baseY);
    ctx.scale(u.facing * s, s);
    drawPushupFlourish(ctx, u, visualSkin, bodyColor, gearColor, accentColor, isGoldUnit, time, rig.pushupBlend);
    ctx.restore();
    drawWorldSpacePostBodyFX(ctx, u, screenX, baseY, s, time, visualSkin, isGiantClass);
    ctx.restore();
    drawUnitOverlays(ctx, u, screenX, baseY, s, time);
    return;
  }

  // ---- AUTHENTIC STICK WAR: LEGACY 70px PROPORTIONS & FLUID KINEMATICS ----
  ctx.save();
  ctx.translate(screenX, baseY);

  const isLeaping = u.state === 'leap';
  const isPouncing = u.state === 'pouncing';
  const leapP = isLeaping ? u.attackAnimProgress : 0;

  // Dynamic aerial body pitch on Pouncer/Riser leap & Swordwrath Leap Slash!
  if (isPouncing && u.jumpZ > 3) {
    const pitch = clamp(Math.atan2(-u.jumpVz, Math.max(55, Math.abs(u.vx))), -0.82, 0.82);
    ctx.translate(0, -28 * s);
    ctx.rotate(pitch * u.facing);
    ctx.translate(0, 28 * s);
  } else if (isLeaping) {
    // Athletic jump arc: lean back on takeoff -> tuck forward at apex -> plunge strike -> smooth upright absorb!
    const rawPitch =
      leapP < 0.22
        ? -0.26 * easeOutCubic(leapP / 0.22)
        : leapP < 0.56
        ? lerp(-0.26, 0.34, smoothstep((leapP - 0.22) / 0.34))
        : leapP < 0.84
        ? lerp(0.34, 0.52, easeInQuad((leapP - 0.56) / 0.28))
        : 0.52 * (1 - smoothstep((leapP - 0.84) / 0.16));
    const leapPitch = u.jumpZ > 3 || leapP >= 0.84 ? rawPitch : 0;
    if (Math.abs(leapPitch) > 0.001) {
      ctx.translate(0, -30 * s);
      ctx.rotate(leapPitch * u.facing);
      ctx.translate(0, 30 * s);
    }
  }

  ctx.scale(u.facing * s, s);

  const isStunned = u.state === 'stunned';
  const isFrozen = u.freezeTimer > 0;
  const atkP = u.state === 'attack' || isLeaping ? u.attackAnimProgress : 0;
  const isGiantStomp = isGiantClass && (u.earthquakeAnimTimer || 0) > 0;
  const giantStompP = isGiantStomp ? clamp(1 - (u.earthquakeAnimTimer || 0) / 0.72, 0, 1) : 0;

  // Dedicated Spearton Headbutt state (decoupled from spear attack!)
  const hasHeadbuttTimer = (u.headbuttAnimTimer || 0) > 0;
  const isHeadbutt = isSpeartonClass && (hasHeadbuttTimer || u.headbuttCooldown > 3.55);
  const hbP = hasHeadbuttTimer
    ? clamp(1 - (u.headbuttAnimTimer || 0) / 0.45, 0, 1)
    : isHeadbutt
    ? clamp((4.0 - u.headbuttCooldown) / 0.45, 0, 1)
    : 0;

  // Spearton Spear Throw windup & hurl (0..1)
  const spearThrowActive = isSpeartonClass && (u.spearThrowAnim || 0) > 0;
  const spearThrowP = spearThrowActive ? clamp(u.spearThrowAnim || 0, 0, 1) : 0;

  // Killer impale-lift & violent whip-fling follow-through (0..1 over 0.46s!)
  const flingActive = (u.flingAnimTimer || 0) > 0 && (isOrderSpearton || u.type === 'native_spearman') && u.hasSpear;
  const flingP = flingActive ? clamp(1 - (u.flingAnimTimer || 0) / 0.46, 0, 1) : 0;

  // Summon ritual timer (0..1)
  const isSummoning =
    (u.type === 'magikill' || u.type === 'deadkai' || u.type === 'kai_rider') && (u.summonAnim || 0) > 0;
  const summonP = isSummoning ? clamp(u.summonAnim || 0, 0, 1) : 0;

  // Miner deposit heave timer
  const isDepositing = u.type === 'miner' && (u.depositAnimTimer || 0) > 0;
  const depositP = isDepositing ? clamp(1 - (u.depositAnimTimer || 0) / 0.35, 0, 1) : 0;

  // UC Selection Salute
  const ucSaluteP =
    u.ucSelectTimer && u.ucSelectTimer > 0 && (u.state === 'idle' || walking) && !u.isBlocking
      ? Math.sin(clamp(u.ucSelectTimer / 0.48, 0, 1) * Math.PI)
      : 0;

  // Organic breathing & low-HP fatigue heave
  const safeHp = Number.isFinite(u.hp) ? u.hp : 100;
  const safeMaxHp = Number.isFinite(u.maxHp) && u.maxHp > 0 ? u.maxHp : 100;
  const hpRatio = clamp(safeHp / safeMaxHp, 0, 1);
  const breathAmp = (isGiantClass ? 1.55 : 1.05) * (1 + (1 - hpRatio) * 0.45);
  const breathe = isFrozen ? 0 : Math.sin(rig.breathPhase) * breathAmp;
  const idleSwayX = isFrozen || walking ? 0 : Math.sin(rig.breathPhase * 0.5) * (isGiantClass ? 1.1 : 0.65);

  // Stun dizzy sway + spring-damped directional hit flinch!
  const stunWobble = isStunned ? Math.sin(time * 13.5 + u.id) * 4.2 : 0;
  const flinchSpringX = clamp(rig.hitSpring, -1.8, 1.8) * 5.2;
  const flinchKneeDrop = Math.min(4.2, Math.abs(rig.hitSpring) * 2.4);
  const shieldKickX = clamp(rig.shieldSpring, -1.4, 0.4) * 3.8;

  // Miner pickaxe chop cycle
  const isMinerActivelyMining =
    u.type === 'miner' && (u.state === 'mine' || (u.mineAnimTimer || 0) > 0);
  let mineCycle = 0;
  if (u.type === 'miner') {
    if ((u.mineAnimTimer || 0) > 0) {
      const swingDur = Math.max(0.08, u.mineSwingDur ?? 0.45);
      mineCycle = clamp(1 - (u.mineAnimTimer || 0) / swingDur, 0, 1);
    } else if (u.state === 'mine') {
      mineCycle = clamp(u.mineProgress, 0, 1);
    }
  }

  // ---- BIOMECHANICAL GAIT CONFIGURATION PER UNIT CLASS ----
  const loco = rig.locoBlend;
  const run = rig.runBlend;
  const blk = rig.blockBlend;
  const backpedal = rig.backpedalBlend;

  const gaitCfg: GaitConfig = isGiantClass
    ? {
        strideFwd: 13.5,
        strideBack: 12.2,
        liftAmp: 7.0,
        hipBobWalk: 2.2,
        hipBobRun: 3.1,
        asymmetry: isZombieClass ? 0.30 : 0,
        heavyWeight: 1.0,
        stanceWidth: 9.2,
      }
    : isPureSwordwrath
    ? {
        strideFwd: lerp(11.6, 13.8, run),
        strideBack: lerp(10.8, 13.2, run),
        liftAmp: lerp(4.6, 7.6, run),
        hipBobWalk: 1.1,
        hipBobRun: 1.8,
        asymmetry: 0,
        heavyWeight: 0.15,
        stanceWidth: lerp(8.0, 9.8, blk),
      }
    : isMinion
    ? {
        strideFwd: 11.8,
        strideBack: 11.0,
        liftAmp: 6.8,
        hipBobWalk: 1.8,
        hipBobRun: 2.8,
        asymmetry: 0.10,
        heavyWeight: 0,
        stanceWidth: 7.4,
      }
    : u.type === 'pouncer_dead'
    ? {
        strideFwd: 13.4,
        strideBack: 12.6,
        liftAmp: 8.2,
        hipBobWalk: 2.4,
        hipBobRun: 3.8,
        asymmetry: 0,
        heavyWeight: 0.1,
        stanceWidth: 8.2,
      }
    : isOrderSpearton
    ? {
        strideFwd: lerp(lerp(10.6, 13.2, run), 7.6, blk),
        strideBack: lerp(lerp(9.8, 12.4, run), 6.8, blk),
        liftAmp: lerp(lerp(4.4, 6.8, run), 2.8, blk),
        hipBobWalk: lerp(1.3, 0.8, blk),
        hipBobRun: 2.4,
        asymmetry: 0,
        heavyWeight: lerp(0.42, 0.62, blk),
        stanceWidth: lerp(7.8, 10.6, blk),
      }
    : isMageClass
    ? {
        strideFwd: 8.6,
        strideBack: 8.0,
        liftAmp: 2.8,
        hipBobWalk: 0.9,
        hipBobRun: 1.4,
        asymmetry: 0,
        heavyWeight: 0.1,
        stanceWidth: 6.6,
      }
    : isZombieClass
    ? {
        strideFwd: u.type === 'riser_dead' ? 11.2 : 9.8,
        strideBack: u.type === 'riser_dead' ? 10.2 : 9.0,
        liftAmp: u.type === 'riser_dead' ? 4.5 : 3.5,
        hipBobWalk: 1.5,
        hipBobRun: 2.2,
        asymmetry: u.type === 'riser_dead' ? 0.24 : 0.42,
        heavyWeight: u.type === 'spearton_dead' ? 0.45 : 0.18,
        stanceWidth: 7.4,
      }
    : u.type === 'miner'
    ? {
        strideFwd: isMinerRetreating ? 13.2 : u.state === 'return_gold' ? 10.4 : 11.2,
        strideBack: isMinerRetreating ? 12.4 : u.state === 'return_gold' ? 9.6 : 10.4,
        liftAmp: isMinerRetreating ? 6.8 : u.state === 'return_gold' ? 3.8 : 4.5,
        hipBobWalk: 1.3,
        hipBobRun: 2.2,
        asymmetry: 0,
        heavyWeight: u.goldCarried > 0 ? 0.32 : 0.1,
        stanceWidth: 7.4,
      }
    : {
        strideFwd: 11.6,
        strideBack: 10.8,
        liftAmp: 5.0,
        hipBobWalk: 1.3,
        hipBobRun: 2.2,
        asymmetry: 0,
        heavyWeight: 0.12,
        stanceWidth: isArchidonClass ? 7.6 : 7.6,
      };

  // Sample realistic gait cycle!
  const baseHipX = -1.2 + flinchSpringX * 0.42 + shieldKickX * 0.35 + idleSwayX;
  const gait = sampleBipedalGait(rig, baseHipX, gaitCfg);
  const walkCycle = gait.armSwing; // -1..+1 smooth locomotion arm/prop cycle (0 when idle!)

  // ---- EXPRESSIVE PER-CLASS TORSO LEAN, HEAD PITCH & CROUCH ----
  // 1. Miner lean (heavy overhead hoist -> crisp chop -> deposit heave -> hauling/fleeing)
  const minerTorsoLean =
    isMinerActivelyMining
      ? mineCycle < 0.36
        ? -4.8 * smoothstep(mineCycle / 0.36)
        : mineCycle < 0.52
        ? lerp(-4.8, 9.6, easeInQuad((mineCycle - 0.36) / 0.16))
        : mineCycle < 0.66
        ? 9.6 - Math.sin((mineCycle - 0.52) * 45) * 0.8
        : 9.6 * (1 - smoothstep((mineCycle - 0.66) / 0.34))
      : isDepositing
      ? Math.sin(depositP * Math.PI) * 10.2
      : u.type === 'miner'
      ? lerp(u.state === 'return_gold' ? 6.6 : 0, 9.6, isMinerRetreating ? loco : 0) +
        (u.state === 'return_gold' ? gait.torsoTwistBob * 0.7 : 0)
      : 0;

  // 2. Giant / Boss Smash, Corpse Slam, Stomp & Roar torso arc
  const giantAtkLean =
    isGiantClass && u.state === 'attack'
      ? atkP < 0.38
        ? (u.type === 'giant_dead' ? -4.2 : -6.8) * smoothstep(atkP / 0.38)
        : atkP < 0.62
        ? lerp(u.type === 'giant_dead' ? -4.2 : -6.8, 11.8, easeInQuad((atkP - 0.38) / 0.24))
        : atkP < 0.74
        ? 11.8 + Math.sin((atkP - 0.62) * 80) * 1.1
        : 11.8 * (1 - smoothstep((atkP - 0.74) / 0.26))
      : isGiantStomp
      ? giantStompP < 0.42
        ? -6.8 * smoothstep(giantStompP / 0.42)
        : giantStompP < 0.56
        ? lerp(-6.8, 7.6, easeInQuad((giantStompP - 0.42) / 0.14))
        : 7.6 * (1 - smoothstep((giantStompP - 0.56) / 0.44))
      : isGiantClass && roarP > 0
      ? -7.5 * Math.sin(roarP * Math.PI)
      : u.type === 'kai_rider' && isSummoning
      ? 8.2 * Math.sin(summonP * Math.PI)
      : 0;

  // 3. Spearton / Native Spearman lean across ALL actions (including Impale-Fling!)
  const speartonBlockAttacking = isOrderSpearton && u.isBlocking && u.state === 'attack' && !isHeadbutt && !spearThrowActive;
  const speartonFlingLean = flingActive
    ? flingP < 0.52
      ? lerp(6.8, 9.2, smoothstep(flingP / 0.52)) // leaning into lifted impaled enemy
      : flingP < 0.76
      ? lerp(9.2, -5.8, easeOutCubic((flingP - 0.52) / 0.24)) // violent heave-back whip fling!
      : lerp(-5.8, 0, smoothstep((flingP - 0.76) / 0.24))
    : 0;

  const speartonLean = isHeadbutt
    ? hbP < 0.26
      ? -8.6 * smoothstep(hbP / 0.26)
      : hbP < 0.50
      ? lerp(-8.6, 18.2, easeInQuad((hbP - 0.26) / 0.24))
      : 18.2 * (1 - smoothstep((hbP - 0.50) / 0.50))
    : spearThrowActive
    ? spearThrowP < 0.44
      ? -10.5 * smoothstep(spearThrowP / 0.44)
      : spearThrowP < 0.58
      ? lerp(-10.5, 13.6, easeInQuad((spearThrowP - 0.44) / 0.14))
      : 13.6 * (1 - smoothstep((spearThrowP - 0.58) / 0.42))
    : flingActive
    ? speartonFlingLean
    : speartonBlockAttacking
    ? atkP < 0.28
      ? lerp(3.4, 0.4, smoothstep(atkP / 0.28))
      : atkP < 0.52
      ? lerp(0.4, 8.0, easeInQuad((atkP - 0.28) / 0.24))
      : lerp(8.0, 3.4, smoothstep((atkP - 0.52) / 0.48))
    : (isSpeartonClass || u.type === 'native_spearman') && u.state === 'attack'
    ? atkP < 0.28
      ? -5.4 * smoothstep(atkP / 0.28)
      : atkP < 0.50
      ? lerp(-5.4, u.attackVariant === 1 ? 12.0 : 9.2, easeInQuad((atkP - 0.28) / 0.22))
      : (u.attackVariant === 1 ? 12.0 : 9.2) * (1 - smoothstep((atkP - 0.50) / 0.50))
    : isOrderSpearton
    ? lerp(0, lerp(2.2, 8.2, run), loco * (1 - blk)) + blk * (3.4 + loco * 1.4) + gait.torsoTwistBob * 0.55
    : 0;

  // 4. Swordwrath / Clubman / Minion smooth walk <-> athletic sprint <-> block <-> 3-hit combo <-> leap lean
  const swordMoveLean = isMinion
    ? lerp(2.8, 7.4, loco) + gait.torsoTwistBob * 0.7
    : isPureSwordwrath
    ? lerp(0.6, lerp(3.6, 8.4, run), loco) + gait.torsoTwistBob * 0.55
    : lerp(1.0, lerp(4.2, 7.6, run), loco) + gait.torsoTwistBob * 0.55;

  const swordLean =
    isPureSwordwrath && isLeaping
      ? atkP < 0.46
        ? lerp(3.5, 7.5, smoothstep(atkP / 0.46))
        : atkP < 0.80
        ? lerp(7.5, 11.5, easeInQuad((atkP - 0.46) / 0.34))
        : lerp(11.5, 1.5, smoothstep((atkP - 0.80) / 0.20))
      : isSwordClass && u.state === 'attack'
      ? u.attackVariant === 1
        ? atkP < 0.28
          ? 3.8 * smoothstep(atkP / 0.28)
          : atkP < 0.54
          ? lerp(3.8, 8.6, easeInQuad((atkP - 0.28) / 0.26))
          : lerp(8.6, 1.0, smoothstep((atkP - 0.54) / 0.46))
        : u.attackVariant === 2
        ? atkP < 0.30
          ? -5.4 * smoothstep(atkP / 0.30)
          : atkP < 0.56
          ? lerp(-5.4, 12.2, easeInQuad((atkP - 0.30) / 0.26))
          : lerp(12.2, 1.0, smoothstep((atkP - 0.56) / 0.44))
        : atkP < 0.28
        ? -4.4 * smoothstep(atkP / 0.28)
        : atkP < 0.54
        ? lerp(-4.4, 10.2, easeInQuad((atkP - 0.28) / 0.26))
        : lerp(10.2, 1.0, smoothstep((atkP - 0.54) / 0.46))
      : isSwordClass
      ? lerp(swordMoveLean, -1.6 + shieldKickX * 0.8, blk)
      : 0;

  // 5. Magikill / Meric / Deadkai elder cast lean
  const mageLean =
    isMageClass && u.state === 'attack'
      ? atkP < 0.38
        ? -6.2 * smoothstep(atkP / 0.38)
        : atkP < 0.54
        ? lerp(-6.2, 8.2, easeInQuad((atkP - 0.38) / 0.16))
        : 8.2 * (1 - smoothstep((atkP - 0.54) / 0.46))
      : isMageClass && isSummoning
      ? -4.2 * Math.sin(summonP * Math.PI)
      : isMageClass
      ? loco * 2.4 + gait.torsoTwistBob * 0.4
      : 0;

  // 6. Zombie shamble & Toxic Dead chest-rip + spit whip lean
  const zombieLean =
    u.type === 'toxic_dead' && u.state === 'attack'
      ? atkP < 0.28
        ? 4.2 * smoothstep(atkP / 0.28) // hunch inward ripping chest
        : atkP < 0.36
        ? lerp(4.2, -5.2, smoothstep((atkP - 0.28) / 0.08)) // quick cock back
        : atkP < 0.50
        ? lerp(-5.2, 9.8, easeInQuad((atkP - 0.36) / 0.14)) // whip forward through release at ap=0.44!
        : 9.8 * (1 - smoothstep((atkP - 0.50) / 0.50))
      : isZombieClass && u.state === 'attack'
      ? atkP < 0.30
        ? -2.8 * smoothstep(atkP / 0.30)
        : atkP < 0.56
        ? lerp(-2.8, 7.6, easeInQuad((atkP - 0.30) / 0.26))
        : 7.6 * (1 - smoothstep((atkP - 0.56) / 0.44))
      : isZombieClass
      ? loco * (u.type === 'pouncer_dead' ? 5.2 : 3.2) + gait.torsoTwistBob * 0.85
      : 0;

  // 7. Archidon smooth aim brace, draw lean, shot recoil & cautious backpedal lean
  const archAimAngle = isArchidonClass ? u.aimAngle ?? 0.12 : 0;
  const archidonLean =
    isArchidonClass && u.state === 'attack'
      ? atkP < 0.44
        ? -2.8 * smoothstep(atkP / 0.34)
        : atkP < 0.58
        ? lerp(-2.8, 1.8, easeOutCubic((atkP - 0.44) / 0.14))
        : 1.8 * (1 - smoothstep((atkP - 0.58) / 0.42))
      : isArchidonClass
      ? lerp(loco * (3.2 + run * 2.8), -3.2, backpedal) - (u.bowDraw || 0) * 2.2
      : 0;

  const baseHunch =
    u.type === 'magikill'
      ? 3.4
      : u.type === 'deadkai'
      ? 3.2
      : u.type === 'meric'
      ? 1.5
      : isGiantClass
      ? 4.4
      : isMinion
      ? 4.8
      : u.type === 'pouncer_dead'
      ? isPouncing
        ? 11.5
        : 6.2
      : isZombieClass
      ? 3.8
      : isLeaping
      ? leapP < 0.50
        ? 5.0
        : 9.2
      : 1.6;

  // Dampen excessive backward/forward whip leans so torso reads powerful & grounded (never wormy!)
  const hunch =
    baseHunch +
    giantAtkLean * 0.78 +
    minerTorsoLean * 0.85 +
    speartonLean * 0.82 +
    swordLean * 0.80 +
    mageLean * 0.75 +
    zombieLean * 0.72 +
    archidonLean * 0.75 +
    stunWobble * 0.75 +
    flinchSpringX * 0.92 +
    shieldKickX * 0.55 -
    ucSaluteP * 1.6;

  const isKneelingSummon = (u.type === 'deadkai' || u.type === 'kai_rider') && isSummoning;
  const kneelDrop = isKneelingSummon ? Math.sin(summonP * Math.PI) * 10.5 : 0;
  const landingCrouch = landingP > 0 ? Math.sin(landingP * Math.PI) * 8.4 : 0;

  const speartonActionCrouch = isHeadbutt
    ? hbP < 0.26
      ? 3.6 * smoothstep(hbP / 0.26)
      : hbP < 0.52
      ? lerp(3.6, 8.2, smoothstep((hbP - 0.26) / 0.26))
      : 8.2 * (1 - smoothstep((hbP - 0.52) / 0.48))
    : spearThrowActive
    ? 4.0 * Math.sin(spearThrowP * Math.PI)
    : flingActive
    ? flingP < 0.52
      ? 2.8 * smoothstep(flingP / 0.52)
      : 2.8 * (1 - smoothstep((flingP - 0.52) / 0.48))
    : isOrderSpearton && u.state === 'attack' && !u.isBlocking
    ? (u.attackVariant === 1 ? 4.2 : 2.2) * Math.sin(atkP * Math.PI)
    : isOrderSpearton
    ? run * (1 - blk) * 2.0
    : 0;

  const swordAttackCrouch =
    isSwordClass && u.state === 'attack'
      ? u.attackVariant === 1
        ? atkP < 0.34
          ? 3.8 * smoothstep(atkP / 0.34) // athletic coil before rising uppercut!
          : 3.8 * (1 - smoothstep((atkP - 0.34) / 0.30))
        : (u.attackVariant === 2 ? 2.6 : 1.3) * Math.sin(atkP * Math.PI)
      : 0;

  const crouch =
    (u.type === 'pouncer_dead' ? (isPouncing ? 6.5 : 3.2 + loco * 1.4) : 0) +
    blk * (isSpeartonClass ? lerp(4.2, 3.6, loco) : isPureSwordwrath ? 1.4 : 2.0) +
    speartonActionCrouch +
    swordAttackCrouch +
    (isSwordClass && !isMinion ? lerp(0, lerp(0.3, 1.2, run), loco) : 0) +
    (isMinion ? 1.6 : 0) +
    (isMinerActivelyMining && mineCycle >= 0.42 && mineCycle <= 0.68 ? 3.4 * Math.sin(((mineCycle - 0.42) / 0.26) * Math.PI) : 0) +
    (isMinerRetreating ? loco * 2.4 : 0) +
    (u.type === 'miner' && u.state === 'return_gold' ? 1.6 * loco : 0) +
    (isLeaping && leapP > 0.76 ? 4.4 * smoothstep((leapP - 0.76) / 0.24) : 0) +
    (isGiantClass && u.state === 'attack' && atkP >= 0.44 && atkP <= 0.78 ? 3.6 * Math.sin(((atkP - 0.44) / 0.34) * Math.PI) : 0) +
    (isGiantStomp && giantStompP >= 0.46 && giantStompP <= 0.74 ? (u.type === 'stone_giant' ? 5.8 : 4.0) * Math.sin(((giantStompP - 0.46) / 0.28) * Math.PI) : 0) +
    (isStunned ? 3.6 : 0) +
    flinchKneeDrop +
    landingCrouch +
    kneelDrop;

  // Authentic tall, athletic SW:L proportions with rigid fixed-length FK spine & neck!
  const baseHipY = isGiantClass ? -33.6 : isSwordClass && !isMinion ? -31.8 : -31.8;
  const targetHipX = baseHipX + gait.hipShiftX;
  const targetHipY = baseHipY + crouch + gait.hipBobY;

  const torsoLen = isGiantClass ? 24.5 : 23.0;
  let targetTorsoAngle = clamp(Math.atan2(hunch, torsoLen), -0.58, 0.78);
  // Subtle organic breathing torso lift/expansion
  const breathTilt = isFrozen ? 0 : Math.sin(rig.breathPhase) * 0.018 * (1 + (1 - hpRatio) * 0.4);
  targetTorsoAngle -= breathTilt;

  // Smooth Archidon upper-torso elevation tracking blended by `rig.aimBlend`!
  if (isArchidonClass && rig.aimBlend > 0.01) {
    targetTorsoAngle -= archAimAngle * 0.26 * rig.aimBlend;
  }

  const shTarget = solveSpineEndpoint(targetHipX, targetHipY, torsoLen, targetTorsoAngle);
  const targetShX = shTarget.x;
  const targetShY = shTarget.y + breathe * 0.4;

  const headR = isGiantClass ? 10.2 : 7.6;
  const neckDist = headR + 3.0;
  let targetNeckAngle =
    targetTorsoAngle * 0.58 +
    flinchSpringX * 0.032 +
    (u.type === 'magikill'
      ? 0.22
      : isGiantClass
      ? 0.24
      : isHeadbutt && hbP >= 0.28 && hbP <= 0.62
      ? 0.62
      : isMinion
      ? 0.22
      : 0.04);

  let targetHeadRot =
    clamp(flinchSpringX * -0.055, -0.35, 0.35) +
    (isStunned ? Math.sin(time * 13.5 + u.id + 0.8) * 0.22 : 0) +
    (isGiantClass && roarP > 0 ? -0.32 * Math.sin(roarP * Math.PI) : 0) +
    (run * loco * 0.10) -
    (backpedal * loco * 0.08);

  if (isArchidonClass && rig.aimBlend > 0.01) {
    const headAimTilt = -archAimAngle * 0.55 * rig.aimBlend;
    targetNeckAngle = lerp(targetNeckAngle, targetTorsoAngle * 0.35 + headAimTilt * 0.65, rig.aimBlend);
    targetHeadRot += headAimTilt;
  } else if (isOrderSpearton && isHeadbutt) {
    targetHeadRot +=
      hbP < 0.26
        ? -0.26 * smoothstep(hbP / 0.26)
        : hbP < 0.52
        ? lerp(-0.26, 0.52, easeInQuad((hbP - 0.26) / 0.26))
        : 0.52 * (1 - smoothstep((hbP - 0.52) / 0.48));
  }
  targetNeckAngle = clamp(targetNeckAngle, -0.75, 0.88);
  const hdTarget = solveSpineEndpoint(targetShX, targetShY, neckDist, targetNeckAngle);
  const targetHeadX = hdTarget.x;
  const targetHeadY = hdTarget.y;

  // Natural subtle spine curvature (eliminates ugly banana/shrimp C-backs!)
  const targetSpineArch =
    u.type === 'magikill'
      ? 2.6
      : isGiantClass
      ? 2.5 + (roarP > 0 ? -2.2 * Math.sin(roarP * Math.PI) : 0)
      : u.type === 'deadkai'
      ? 2.2
      : isZombieClass || isMinion
      ? 2.3
      : isPureSwordwrath
      ? lerp(1.0, 2.2, run * loco)
      : isOrderSpearton
      ? lerp(0.9, 1.8, blk + run * loco * 0.5)
      : 1.0;

  // ---- COMPUTE TARGET FOOT POSITIONS FOR ALL SPECIAL STANCES + GAIT ----
  let targetBackFootX = gait.backFootX;
  let targetBackFootY = gait.backFootY;
  let targetBackFootAngle = gait.backFootAngle;
  let targetFrontFootX = gait.frontFootX;
  let targetFrontFootY = gait.frontFootY;
  let targetFrontFootAngle = gait.frontFootAngle;

  if (u.state === 'rising' && u.type === 'riser_dead') {
    targetBackFootX = targetHipX - 8;
    targetBackFootY = -2;
    targetBackFootAngle = 0.1;
    targetFrontFootX = targetHipX + 9;
    targetFrontFootY = -6 - u.riseProgress * 3;
    targetFrontFootAngle = 0.2;
  } else if (isPouncing && u.jumpZ > 4) {
    targetBackFootX = targetHipX - 18;
    targetBackFootY = targetHipY + 12;
    targetBackFootAngle = 0.54;
    targetFrontFootX = targetHipX - 9;
    targetFrontFootY = targetHipY + 18;
    targetFrontFootAngle = 0.42;
  } else if (isLeaping && u.jumpZ > 4) {
    targetBackFootX = targetHipX - 14;
    targetBackFootY = targetHipY + 19;
    targetBackFootAngle = 0.45;
    targetFrontFootX = targetHipX + 9;
    targetFrontFootY = targetHipY + 15;
    targetFrontFootAngle = 0.18;
  } else if (isKneelingSummon) {
    const kt = Math.sin(summonP * Math.PI);
    targetBackFootX = targetHipX - 11 * kt - 6 * (1 - kt);
    targetBackFootY = -2.8;
    targetBackFootAngle = 0.38 * kt;
    targetFrontFootX = targetHipX + 10.5;
    targetFrontFootY = -2.8;
    targetFrontFootAngle = 0;
  } else if (isGiantStomp && u.type === 'stone_giant') {
    targetBackFootX = targetHipX - 10.5;
    targetBackFootY = -2.8;
    targetBackFootAngle = 0;
    targetFrontFootX = targetHipX + 12.5;
    targetFrontFootY = -2.8;
    targetFrontFootAngle = 0;
  } else if (isGiantStomp) {
    const stompLift =
      giantStompP < 0.42
        ? Math.sin((giantStompP / 0.42) * Math.PI * 0.5) * 23.0
        : giantStompP < 0.56
        ? 23.0 * (1 - easeInQuad((giantStompP - 0.42) / 0.14))
        : 0;
    const stompFwd = giantStompP < 0.42 ? 11.5 : 15;
    targetBackFootX = targetHipX - 9.8;
    targetBackFootY = -2.8;
    targetBackFootAngle = 0;
    targetFrontFootX = targetHipX + stompFwd;
    targetFrontFootY = -2.8 - stompLift;
    targetFrontFootAngle = stompLift > 2 ? 0.18 : 0;
  } else if (isOrderSpearton && isHeadbutt) {
    const ramT =
      hbP < 0.26
        ? -0.35 * smoothstep(hbP / 0.26)
        : hbP < 0.52
        ? lerp(-0.35, 1.0, easeInQuad((hbP - 0.26) / 0.26))
        : 1.0 * (1 - smoothstep((hbP - 0.52) / 0.48));
    const frontLift = hbP < 0.28 ? Math.sin((hbP / 0.28) * Math.PI) * 5.2 : 0;
    targetBackFootX = targetHipX - 9.0 - Math.max(0, ramT) * 7.2;
    targetBackFootY = -2.8;
    targetBackFootAngle = Math.max(0, ramT) * 0.36;
    targetFrontFootX = targetHipX + 8.0 + Math.max(0, ramT) * 7.5;
    targetFrontFootY = -2.8 - frontLift;
    targetFrontFootAngle = 0;
  } else if (isOrderSpearton && spearThrowActive) {
    const brace = Math.sin(clamp(spearThrowP, 0, 1) * Math.PI);
    const releaseHeel = spearThrowP > 0.44 && spearThrowP < 0.78 ? Math.sin(((spearThrowP - 0.44) / 0.34) * Math.PI) : 0;
    targetBackFootX = targetHipX - 9.2 - brace * 4.2;
    targetBackFootY = -2.8 - releaseHeel * 3.2;
    targetBackFootAngle = releaseHeel * 0.40;
    targetFrontFootX = targetHipX + 9.0 + brace * 6.0;
    targetFrontFootY = -2.8;
    targetFrontFootAngle = 0;
  } else if (flingActive) {
    // Plant wide to wrench & fling impaled enemy off the spear!
    const fBrace = Math.sin(flingP * Math.PI);
    const whipStep = flingP > 0.5 ? Math.sin(clamp((flingP - 0.5) / 0.35, 0, 1) * Math.PI) : 0;
    targetBackFootX = targetHipX - 10.0 - whipStep * 3.8;
    targetBackFootY = -2.8;
    targetBackFootAngle = 0.22 * fBrace;
    targetFrontFootX = targetHipX + 10.0 + fBrace * 3.6;
    targetFrontFootY = -2.8;
    targetFrontFootAngle = 0;
  } else if (u.state === 'attack' && !walking) {
    // Dynamic combat attack footwork lunge (front foot plants forward into every strike!)
    const atkLunge =
      isOrderSpearton && !u.isBlocking
        ? (u.attackVariant === 1 ? 6.8 : 4.2) * Math.sin(atkP * Math.PI)
        : isPureSwordwrath
        ? (u.attackVariant === 2 ? 6.8 : 4.0) * Math.sin(atkP * Math.PI)
        : isGiantClass
        ? 4.4 * Math.sin(atkP * Math.PI)
        : 2.0 * Math.sin(atkP * Math.PI);
    targetBackFootX -= atkLunge * 0.4;
    targetFrontFootX += atkLunge;
    if (atkLunge > 2.4) targetBackFootAngle = Math.max(targetBackFootAngle, 0.22 * Math.sin(atkP * Math.PI));
  }

  // ---- COMMIT SMOOTHED SKELETON (HIERARCHICAL RIGID-LENGTH FK!) ----
  const inExplosiveAction =
    u.state === 'attack' ||
    isLeaping ||
    isPouncing ||
    isHeadbutt ||
    spearThrowActive ||
    flingActive ||
    isGiantStomp;
  const skeletonCrispness = inExplosiveAction ? 36 : 18;

  const targetSkeleton: SkeletonPose = {
    hipX: targetHipX,
    hipY: targetHipY,
    shoulderX: targetShX,
    shoulderY: targetShY,
    headX: targetHeadX,
    headY: targetHeadY,
    headRot: targetHeadRot,
    spineArch: targetSpineArch,
    backFootX: targetBackFootX,
    backFootY: targetBackFootY,
    backFootAngle: targetBackFootAngle,
    frontFootX: targetFrontFootX,
    frontFootY: targetFrontFootY,
    frontFootAngle: targetFrontFootAngle,
    torsoLen,
    torsoAngle: targetTorsoAngle,
    neckLen: neckDist,
    neckAngle: targetNeckAngle,
  };

  const pose = commitSmoothedSkeleton(rig, targetSkeleton, rig.dt, skeletonCrispness);
  const { hipX, hipY, shoulderX, shoulderY, headX, headY } = pose;

  // Shared melee swing angle curve (with crisp anticipation + quartic snap + follow-through!)
  let swingAngle = 0;
  if (isLeaping) {
    if (atkP < 0.50) {
      swingAngle = -2.18 * smoothstep(atkP / 0.50);
    } else if (atkP < 0.82) {
      const t = (atkP - 0.50) / 0.32;
      swingAngle = lerp(-2.18, 1.58, easeInQuad(t));
    } else {
      const t = smoothstep((atkP - 0.82) / 0.18);
      swingAngle = lerp(1.58, 0.92, t);
    }
  } else if (u.state === 'attack') {
    if (atkP < 0.30) {
      swingAngle = -1.72 * smoothstep(atkP / 0.30);
    } else if (atkP < 0.58) {
      const t = (atkP - 0.30) / 0.28;
      swingAngle = lerp(-1.72, 1.28, easeOutCubic(Math.min(1, t * 1.12)));
    } else {
      swingAngle = 1.28 * (1 - smoothstep((atkP - 0.58) / 0.42));
    }
  } else if (isMinerActivelyMining) {
    if (mineCycle < 0.36) {
      swingAngle = lerp(-0.35, -1.72, smoothstep(mineCycle / 0.36));
    } else if (mineCycle < 0.52) {
      swingAngle = lerp(-1.72, 0.98, easeInQuad((mineCycle - 0.36) / 0.16));
    } else if (mineCycle < 0.66) {
      swingAngle = 0.98 - Math.sin((mineCycle - 0.52) * 52) * 0.06;
    } else {
      swingAngle = lerp(0.98, -0.35, smoothstep((mineCycle - 0.66) / 0.34));
    }
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // ---- 0. PROCEDURAL FOOTSTEP TURF DUST PUFFS ----
  drawRigFootDust(ctx, rig);

  // ---- 1. MINER BULGING GOLD SACK (drops onto ground during mine/attack!) ----
  if (u.type === 'miner') {
    const sackDropped = isMinerActivelyMining || u.state === 'attack';
    drawMinerGroundSack(
      ctx,
      u,
      visualSkin,
      walkCycle,
      gearColor,
      accentColor,
      sackDropped,
      isDepositing ? depositP : 0
    );
  }

  // ---- 2. GIANT / GRIFFON / FINAL BOSS DRAGGED CORPSE ----
  const hasDraggedCorpse = u.type === 'giant' || u.type === 'griffon' || u.type === 'final_boss';
  const isCorpseSlamFg = hasDraggedCorpse && u.state === 'attack' && u.attackVariant === 1 && atkP >= 0.25;
  if (hasDraggedCorpse && !isCorpseSlamFg) {
    drawGiantDraggedCorpse(
      ctx,
      u,
      hipX,
      hipY,
      shoulderX,
      shoulderY,
      walkCycle,
      u.type === 'giant' && !isAlly ? '#121212' : bodyColor
    );
  }

  // ---- 3. KAI RIDER BACK HARNESS & MOUNTED DEADKAI RIDER ----
  if (u.type === 'kai_rider') {
    drawMountedDeadkai(ctx, u, hipX, hipY, shoulderX, shoulderY, time, isSummoning ? summonP : 0);
  }

  // ---- 4. ANALYTICAL 2-BONE IK LEGS + ANKLE-ROLLED FEET (with rear-limb depth contrast!) ----
  const backBodyColor = getBackLimbColor(bodyColor);
  const legW = isGiantClass ? 9.8 : 6.2;
  const footLen = isGiantClass ? 9.2 : 6.4;
  const femurLen = isGiantClass ? 17.8 : isSwordClass && !isMinion ? 16.2 : 16.0;
  const tibiaLen = isGiantClass ? 17.8 : isSwordClass && !isMinion ? 16.2 : 16.0;

  ctx.lineWidth = legW;

  if (u.type !== 'meric') {
    ctx.strokeStyle = backBodyColor;
    drawIKLeg(
      ctx,
      hipX,
      hipY,
      pose.backFootX,
      pose.backFootY,
      femurLen,
      tibiaLen,
      footLen,
      pose.backFootAngle
    );
    ctx.strokeStyle = bodyColor;
    drawIKLeg(
      ctx,
      hipX,
      hipY,
      pose.frontFootX,
      pose.frontFootY,
      femurLen,
      tibiaLen,
      footLen,
      pose.frontFootAngle
    );

    // Synchronized Giant Earthquake ground shockwave ring at touchdown p = 0.56!
    if (isGiantStomp && giantStompP >= 0.54 && giantStompP <= 0.88) {
      const ringT = (giantStompP - 0.54) / 0.34;
      ctx.save();
      ctx.strokeStyle =
        u.type === 'stone_giant'
          ? `rgba(215, 224, 236, ${Math.max(0, 0.9 - ringT * 0.9)})`
          : `rgba(255, 198, 76, ${Math.max(0, 0.9 - ringT * 0.9)})`;
      ctx.lineWidth = u.type === 'stone_giant' ? 3.6 : 3.4;
      ctx.beginPath();
      ctx.ellipse(
        pose.frontFootX + 4,
        -2,
        12 + ringT * (u.type === 'stone_giant' ? 46 : 42),
        4 + ringT * 9.5,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---- 5. FLOWING CAPES, MAGIKILL ELDER ROBE, DEADKAI MANTLE & MERIC HOODED CLERIC ROBE ----
  if (u.type === 'meric') {
    drawMericClericRobe(ctx, hipX, hipY, shoulderX, shoulderY, walkCycle, isAlly, time);
  } else if (u.type === 'deadkai') {
    drawDeadkaiMantle(ctx, shoulderX, shoulderY, hipX, hipY, time, walkCycle + rig.clothSway * 0.14, isSummoning ? summonP : 0);
  } else if (u.type === 'magikill') {
    drawMagikillElderRobe(ctx, visualSkin, shoulderX, shoulderY, hipX, hipY, walkCycle + rig.clothSway * 0.16, time);
  } else if (visualSkin === 'vamp' || u.isChampion) {
    const capeFlow = rig.clothSway * 1.45 + Math.sin(time * 7 + u.id) * 2.6;
    ctx.save();
    ctx.fillStyle = visualSkin === 'vamp' ? '#4a0933' : '#851018';
    ctx.strokeStyle = visualSkin === 'vamp' ? '#35f3ff' : '#d4a12a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 3, shoulderY + 1);
    ctx.quadraticCurveTo(
      shoulderX - 13 - Math.max(0, capeFlow) * 0.6,
      (shoulderY + hipY) * 0.5 + 4,
      shoulderX - 18 - capeFlow,
      hipY + 17 - Math.abs(capeFlow) * 0.4
    );
    ctx.lineTo(hipX - 2, hipY + 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // ---- 6. ORGANIC QUADRATIC-BEZIER CURVED SPINE + NECK CLEARANCE ----
  if (u.type !== 'meric') {
    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = isGiantClass ? 12.6 : 8.4;
    drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, pose.spineArch);

    // Subtle neck taper giving clean 2px clearance into head!
    ctx.lineWidth = isGiantClass ? 7.4 : 4.6;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(headX, headY + headR * 0.55);
    ctx.stroke();
  }

  // ---- 7. SKIN TORSO DETAILS & ZOMBIE GORE / RIBCAGE WOUNDS ----
  drawTorsoSkinAndWounds(
    ctx,
    u,
    visualSkin,
    hipX,
    hipY,
    shoulderX,
    shoulderY,
    isDeadUnit,
    isGiantClass,
    bloodEnabled,
    time
  );

  // ---- 8. ARCHIDON QUIVER ----
  if (isArchidonClass) {
    drawArchidonQuiver(ctx, u, visualSkin, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit);
  }

  // ---- 9. CRISP PROPORTIONAL HEAD + EXPRESSIVE EYES / WOUNDS / SKULL FACES + HEAD PITCH ----
  ctx.save();
  if (Math.abs(pose.headRot) > 0.002 && u.type !== 'meric') {
    ctx.translate(headX, headY);
    ctx.rotate(pose.headRot);
    ctx.translate(-headX, -headY);
  }

  if (u.type !== 'meric') {
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.arc(headX, headY, headR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Official extracted zombie skull/brain wounds
  if (
    bloodEnabled &&
    (u.type === 'dead' ||
      u.type === 'riser_dead' ||
      u.type === 'toxic_dead' ||
      u.type === 'pouncer_dead' ||
      u.type === 'giant_dead')
  ) {
    const brainUrl =
      u.type === 'riser_dead'
        ? ASSETS.equip.riserBrain
        : u.type === 'pouncer_dead'
        ? ASSETS.equip.pouncerBrain
        : ASSETS.equip.deadBrain;
    const brainImg = getLoadedImage(brainUrl);
    if (brainImg) {
      const dh =
        u.type === 'dead' || u.type === 'giant_dead'
          ? headR * 0.96
          : u.type === 'riser_dead'
          ? headR * 1.42
          : headR * 1.32;
      const dw = dh * (brainImg.naturalWidth / Math.max(1, brainImg.naturalHeight));
      const bx = u.type === 'riser_dead' ? headX - dw * 0.54 : headX - dw * 0.48;
      const by = u.type === 'dead' || u.type === 'giant_dead' ? headY - headR * 1.06 : headY - headR * 1.08;
      ctx.drawImage(brainImg, bx, by, dw, dh);
    }
  }

  // Deadkai grinning skull face
  if (u.type === 'deadkai') {
    const dkSkull = getLoadedImage(ASSETS.equip.deadkaiSkull);
    if (dkSkull) {
      const dh = headR * 2.45;
      const dw = dh * (dkSkull.naturalWidth / Math.max(1, dkSkull.naturalHeight));
      ctx.drawImage(dkSkull, headX - dw * 0.45, headY - dh * 0.5, dw, dh);
    }
  }

  // Kai Rider (Giantlord Sightless) visor
  if (u.type === 'kai_rider') {
    const kv = getLoadedImage(ASSETS.equip.kaiVisor);
    if (kv) {
      const dh = headR * 2.4;
      const dw = dh * (kv.naturalWidth / Math.max(1, kv.naturalHeight));
      ctx.drawImage(kv, headX + headR * 0.28 - dw * 0.5, headY - headR * 0.18 - dh * 0.48, dw, dh);
    }
  }

  // Expressive glowing eyes for Order skins & Madness
  if (
    u.madnessTimer > 0 ||
    (!isDeadUnit &&
      (visualSkin === 'vamp' ||
        visualSkin === 'voltaic' ||
        visualSkin === 'lava' ||
        visualSkin === 'pyroblaze' ||
        visualSkin === 'undead'))
  ) {
    ctx.fillStyle =
      u.madnessTimer > 0
        ? '#ff2a18'
        : visualSkin === 'vamp'
        ? '#35f3ff'
        : visualSkin === 'voltaic'
        ? '#5eeeff'
        : visualSkin === 'undead'
        ? '#6ef2ff'
        : '#ffaa1d';
    ctx.beginPath();
    ctx.ellipse(headX + headR * 0.46, headY - 0.8, 2.2, 1.45, -0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- 10. OFFICIAL HELMETS / HATS / MASKS / HOODS ----
  drawHeadgear(ctx, u, visualSkin, headX, headY, headR, gearColor, accentColor, isGoldUnit);
  ctx.restore();

  // ---- 11. ANALYTICAL 2-BONE IK ARMS, OFFICIAL WEAPONS, SHIELDS & SHIELD-STUCK ARROWS ----
  drawWeaponsAndArms(
    ctx,
    u,
    rig,
    visualSkin,
    shoulderX,
    shoulderY,
    headX,
    headY,
    swingAngle,
    walkCycle,
    bodyColor,
    gearColor,
    accentColor,
    isGoldUnit,
    isGiantClass,
    isSpeartonClass,
    isMinerActivelyMining,
    mineCycle,
    isDepositing ? depositP : 0,
    isHeadbutt,
    hbP,
    spearThrowActive,
    spearThrowP,
    flingP,
    isSummoning,
    summonP,
    ucSaluteP,
    time,
    hipX,
    hipY,
    bloodEnabled,
    isAlly,
    landingP,
    crawlDropP,
    roarP
  );

  // Foreground Giant/Griffon/Final Boss Corpse Slam pass
  if (isCorpseSlamFg) {
    drawGiantDraggedCorpse(
      ctx,
      u,
      hipX,
      hipY,
      shoulderX,
      shoulderY,
      walkCycle,
      u.type === 'giant' && !isAlly ? '#121212' : bodyColor
    );
  }

  // ---- 12. STUCK ARROWS / SPEARS ----
  drawStuckBodyArrows(ctx, u, s, headX, headY, isSpeartonClass);

  // Crisp directional hit impact flash rim + radial kinetic lines!
  if (u.hitFlashTimer > 0) {
    const flP = clamp(u.hitFlashTimer / 0.16, 0, 1);
    const impactSide = -rig.hitLocalDir; // side struck from
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * flP * 0.88;
    ctx.strokeStyle = flP > 0.65 ? '#ffffff' : bloodEnabled ? '#ff7c66' : '#fff2c8';
    ctx.lineWidth = flP > 0.65 ? 3.2 : 2.6;
    ctx.beginPath();
    const arcBase = impactSide > 0 ? 0 : Math.PI;
    ctx.arc(shoulderX + impactSide * 3, shoulderY + 6, isGiantClass ? 18 : 12.5, arcBase - 1.15, arcBase + 1.15);
    ctx.stroke();
    if (flP > 0.38 && rig.hitPower > 0.72) {
      ctx.strokeStyle = '#fff9de';
      ctx.lineWidth = flP > 0.65 ? 2.2 : 1.7;
      for (let k = -1; k <= 1; k++) {
        const a = arcBase + k * 0.50;
        const r0 = isGiantClass ? 12 : 8;
        const r1 = (isGiantClass ? 26 : 19) + (1 - flP) * 9;
        ctx.beginPath();
        ctx.moveTo(shoulderX + Math.cos(a) * r0, shoulderY + 6 + Math.sin(a) * r0);
        ctx.lineTo(shoulderX + Math.cos(a) * r1, shoulderY + 6 + Math.sin(a) * r1);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = prevAlpha;
  }

  ctx.restore(); // end local facing*s unit transform

  // End rising ground clip BEFORE drawing Riser Dead's foreground dirt mound!
  if (u.state === 'rising') {
    ctx.restore();
    if (u.type === 'riser_dead') {
      drawRiserDirtMound(ctx, screenX, groundY, s, u.riseProgress, time);
    }
  }

  // ---- 13. WORLD-SPACE POST-BODY VFX ----
  drawWorldSpacePostBodyFX(ctx, u, screenX, baseY, s, time, visualSkin, isGiantClass);

  ctx.restore();

  // ---- 14. HUD OVERLAYS ----
  drawUnitOverlays(ctx, u, screenX, baseY, s, time);
}

// ============================================================================
// WEAPONS & ARMS DISPATCHER
// ============================================================================

function drawWeaponsAndArms(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  rig: UnitPoseState,
  visualSkin: SkinId,
  sx: number,
  sy: number,
  headX: number,
  headY: number,
  swingAngle: number,
  walkCycle: number,
  bodyColor: string,
  gearColor: string,
  accentColor: string,
  isGoldUnit: boolean,
  isGiantClass: boolean,
  isSpeartonClass: boolean,
  isMinerActivelyMining: boolean,
  mineCycle: number,
  depositP: number,
  isHeadbutt: boolean,
  hbP: number,
  spearThrowActive: boolean,
  spearThrowP: number,
  flingP: number,
  isSummoning: boolean,
  summonP: number,
  ucSaluteP: number,
  time: number,
  hipX: number,
  hipY: number,
  bloodEnabled: boolean,
  isAlly: boolean,
  landingP: number,
  crawlDropP: number,
  roarP: number
): void {
  const armW = isGiantClass ? 9.0 : 5.5;
  const upperArm = isGiantClass ? 16.5 : 11.4;
  const foreArm = isGiantClass ? 16.0 : 11.0;
  const backBodyColor = getBackLimbColor(bodyColor);
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = armW;

  const args: WeaponsAndArmsArgs = {
    u,
    rig,
    visualSkin,
    sx,
    sy,
    headX,
    headY,
    swingAngle,
    walkCycle,
    bodyColor,
    gearColor,
    accentColor,
    isGoldUnit,
    isGiantClass,
    isSpeartonClass,
    isMinerActivelyMining,
    mineCycle,
    depositP,
    isHeadbutt,
    hbP,
    spearThrowActive,
    spearThrowP,
    flingP,
    isSummoning,
    summonP,
    ucSaluteP,
    time,
    armW,
    upperArm,
    foreArm,
    hipX,
    hipY,
    bloodEnabled,
    isAlly,
    landingP,
    crawlDropP,
    roarP,
    backBodyColor,
  };

  if (u.type === 'miner') {
    drawMinerArms(ctx, args);
    return;
  }
  if (u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon') {
    drawArchidonArms(ctx, args);
    return;
  }
  if (u.type === 'giant_dead') {
    drawGiantDeadArms(ctx, args);
    return;
  }
  if (isSpeartonClass) {
    if (u.type === 'stone_giant') {
      drawStoneGiantArms(ctx, args);
      return;
    }
    if (u.type === 'spearton_dead' || u.type === 'giant_spearton_dead') {
      drawSpeartonDeadArms(ctx, args);
      return;
    }
    drawSpeartonArms(ctx, args);
    return;
  }
  if (u.type === 'magikill' || u.type === 'meric' || u.type === 'deadkai') {
    if (u.type === 'meric') {
      drawMericArms(ctx, args);
      return;
    }
    if (u.type === 'deadkai') {
      drawDeadkaiArms(ctx, args);
      return;
    }
    drawMagikillArms(ctx, args);
    return;
  }
  if (isGiantClass) {
    drawGiantClassArms(ctx, args);
    return;
  }
  if (u.type === 'dead' || u.type === 'riser_dead' || u.type === 'toxic_dead' || u.type === 'pouncer_dead') {
    drawBasicDeadArms(ctx, args);
    return;
  }
  drawSwordFamilyArms(ctx, args);
}
