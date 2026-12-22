import { BattleUnit, SkinId } from '../../types/game';
import { SKINS } from '../../data/skins';
import { UNIT_STATS } from '../../data/units';
import { ASSETS, getLoadedImage } from '../../assets/AssetLoader';
import { WeaponsAndArmsArgs } from './types';
import {
  clamp,
  drawCurvedSpine,
  drawIKLeg,
  smoothstep,
} from './kinematics';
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
// MAIN UNIT ENTRY POINT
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

  const isSwordClass =
    u.type === 'swordwrath' || u.type === 'elite_swordwrath' || u.type === 'clubman' || u.type === 'minion';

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
    if (u.deathTimer < 0.8) alpha = Math.max(0, u.deathTimer / 0.8);
  }

  ctx.save();

  // ---- PRE-BODY WORLD-SPACE GROUND EFFECTS (Shadow, UC Star, Portals, Riser Dirt Mound) ----
  const riseOffset = u.state === 'rising' ? (1 - u.riseProgress) * 66 * s : 0;
  const baseY = groundY - u.jumpZ + riseOffset;

  // Ground shadow ellipse (scales cleanly with jump altitude & unit class)
  if (u.state !== 'dead' || u.deathKind !== 'smoke') {
    const shadowScale = Math.max(0.42, 1 - u.jumpZ / 260);
    const shadowRx = (isGiantClass ? 28 : 20) * s * shadowScale;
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

  // ---- ALL 6 AUTHENTIC SW:L DEATH ANIMATIONS ----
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

  const landingDur = u.type === 'swordwrath' || u.type === 'elite_swordwrath' ? 0.16 : 0.22;
  const landingP = (u.landingTimer || 0) > 0 ? clamp(1 - (u.landingTimer || 0) / landingDur, 0, 1) : 0;
  const crawlDropP = (u.crawlDropTimer || 0) > 0 ? clamp(1 - (u.crawlDropTimer || 0) / 0.32, 0, 1) : 1;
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

  // ---- ICONIC IDLE FLOURISHES (Swordwrath / Spearton / Golden Spearton Push-ups!) ----
  if (
    u.state === 'idle' &&
    u.idleFlourish === 'pushup' &&
    (u.type === 'swordwrath' ||
      u.type === 'elite_swordwrath' ||
      u.type === 'spearton' ||
      u.type === 'elite_spearton' ||
      u.type === 'golden_spearton')
  ) {
    ctx.save();
    ctx.translate(screenX, baseY);
    ctx.scale(u.facing * s, s);
    drawPushupFlourish(ctx, u, visualSkin, bodyColor, gearColor, accentColor, isGoldUnit, time);
    ctx.restore();
    drawWorldSpacePostBodyFX(ctx, u, screenX, baseY, s, time, visualSkin, isGiantClass);
    ctx.restore();
    drawUnitOverlays(ctx, u, screenX, baseY, s, time);
    return;
  }

  // ---- AUTHENTIC STICK WAR: LEGACY 70px PROPORTIONS & KINEMATICS ----
  ctx.save();
  ctx.translate(screenX, baseY);

  // Dynamic aerial body pitch on Pouncer Dead leap & Swordwrath Leap Slash!
  const isLeaping = u.state === 'leap';
  const isPouncing = u.state === 'pouncing';
  const leapP = isLeaping ? u.attackAnimProgress : 0;

  if (isPouncing && u.jumpZ > 3) {
    const pitch = clamp(Math.atan2(-u.jumpVz, Math.max(55, Math.abs(u.vx))), -0.78, 0.78);
    ctx.translate(0, -28 * s);
    ctx.rotate(pitch * u.facing);
    ctx.translate(0, 28 * s);
  } else if (isLeaping) {
    // Smooth ease-out back to upright over leapP 0.85..1.0 instead of hard-snapping at jumpZ <= 3!
    const rawPitch =
      leapP < 0.25
        ? -0.22 * (leapP / 0.25)
        : leapP < 0.62
        ? -0.22 + 0.56 * ((leapP - 0.25) / 0.37)
        : leapP < 0.85
        ? 0.34 + 0.14 * ((leapP - 0.62) / 0.23)
        : 0.48 * (1 - smoothstep((leapP - 0.85) / 0.15));
    const leapPitch = u.jumpZ > 3 || leapP >= 0.85 ? rawPitch : 0;
    if (Math.abs(leapPitch) > 0.001) {
      ctx.translate(0, -30 * s);
      ctx.rotate(leapPitch * u.facing);
      ctx.translate(0, 30 * s);
    }
  }

  ctx.scale(u.facing * s, s);

  const walking = u.state === 'move' || u.state === 'return_gold';
  const isMinerRetreating =
    u.type === 'miner' &&
    u.state === 'move' &&
    u.goldCarried === 0 &&
    ((u.team === 'player' && u.facing === -1) || (u.team === 'enemy' && u.facing === 1));
  const isMinion = u.type === 'minion';

  const strideFreq = isGiantClass
    ? 0.064
    : isMinion
    ? 0.135
    : u.type === 'pouncer_dead'
    ? 0.118
    : isZombieClass
    ? 0.078
    : isMinerRetreating
    ? 0.125
    : isSwordClass
    ? 0.105
    : 0.088;
  const isStunned = u.state === 'stunned';
  const isFrozen = u.freezeTimer > 0;
  const effSpeed =
    !walking || isFrozen || isStunned
      ? 0
      : u.effectiveMoveSpeed !== undefined
      ? u.effectiveMoveSpeed
      : u.moveSpeed;
  const walkPhase = u.animTime * (effSpeed * strideFreq);
  const walkCycle = walking && effSpeed > 0.1 ? Math.sin(walkPhase) : 0;
  const breathe = isFrozen ? 0 : Math.sin(u.animTime * 3.1 + u.id) * 1.05;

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

  // Spearton Spear Throw windup & hurl — GameEngine increments UP 0.001 -> 1.0!
  const spearThrowActive = isSpeartonClass && (u.spearThrowAnim || 0) > 0;
  const spearThrowP = spearThrowActive ? clamp(u.spearThrowAnim || 0, 0, 1) : 0;

  // Summon ritual timer — GameEngine increments UP 0.001 -> 1.0!
  const isSummoning =
    (u.type === 'magikill' || u.type === 'deadkai' || u.type === 'kai_rider') && (u.summonAnim || 0) > 0;
  const summonP = isSummoning ? clamp(u.summonAnim || 0, 0, 1) : 0;

  // Miner deposit heave timer
  const isDepositing = u.type === 'miner' && (u.depositAnimTimer || 0) > 0;
  const depositP = isDepositing ? clamp(1 - (u.depositAnimTimer || 0) / 0.35, 0, 1) : 0;

  // UC Selection Salute (subtle chest lift & arm raise during ucSelectTimer > 0)
  const ucSaluteP =
    u.ucSelectTimer && u.ucSelectTimer > 0 && (u.state === 'idle' || walking) && !u.isBlocking
      ? Math.sin(clamp(u.ucSelectTimer / 0.48, 0, 1) * Math.PI)
      : 0;

  const stunWobble = isStunned ? Math.sin(time * 15 + u.id) * 3.4 : 0;
  // Crisp directional recoil stagger on hit instead of flat solid whiteout!
  const flinchIntensity = u.hitFlashTimer > 0 ? clamp(u.hitFlashTimer / 0.14, 0, 1) : 0;
  const flinchX = -4.2 * flinchIntensity;

  // Miner pickaxe chop cycle synced directly to `mineSwingDur` (UC) or normalized `mineProgress` 0..1 (AI)!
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

  const minerTorsoLean =
    isMinerActivelyMining
      ? mineCycle < 0.38
        ? -4.0 * (mineCycle / 0.38)
        : mineCycle < 0.52
        ? -4.0 + 12.5 * ((mineCycle - 0.38) / 0.14)
        : mineCycle < 0.66
        ? 8.5
        : 8.5 * (1 - (mineCycle - 0.66) / 0.34)
      : isDepositing
      ? Math.sin(depositP * Math.PI) * 9.5
      : isMinerRetreating
      ? 9.0
      : u.type === 'miner' && u.state === 'return_gold'
      ? 6.2
      : 0;

  // Giant / Boss Club Smash & Corpse Slam (synced to ground strike at ap = 0.62!) & Stomp (touchdown p = 0.56!)
  const giantAtkLean =
    isGiantClass && u.state === 'attack'
      ? atkP < 0.38
        ? -8.5 * smoothstep(atkP / 0.38)
        : atkP < 0.62
        ? -8.5 + 20.0 * ((atkP - 0.38) / 0.24)
        : atkP < 0.72
        ? 11.5
        : 11.5 * (1 - (atkP - 0.72) / 0.28)
      : isGiantStomp
      ? giantStompP < 0.42
        ? -7.5 * smoothstep(giantStompP / 0.42)
        : giantStompP < 0.56
        ? -7.5 + 14.0 * ((giantStompP - 0.42) / 0.14)
        : 6.5 * (1 - (giantStompP - 0.56) / 0.44)
      : u.type === 'kai_rider' && isSummoning
      ? 9.0 * Math.sin(summonP * Math.PI)
      : 0;

  // Order Spearton Running vs Walking vs Shield-Wall vs Block-Attack vs Headbutt vs Spear Throw!
  const isOrderSpearton =
    u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton';
  const speartonRunning =
    isOrderSpearton && walking && !u.isBlocking && !isHeadbutt && !spearThrowActive && (u.effectiveMoveSpeed ?? u.moveSpeed) > 96;
  const speartonBlockWalking = isOrderSpearton && walking && u.isBlocking && !isHeadbutt && !spearThrowActive;
  const speartonBlockAttacking = isOrderSpearton && u.isBlocking && u.state === 'attack' && !isHeadbutt && !spearThrowActive;

  // 1:1 SW:L Spearton torso lean across all 9 actions
  const speartonLean = isHeadbutt
    ? hbP < 0.26
      ? -7.8 * smoothstep(hbP / 0.26)
      : hbP < 0.50
      ? -7.8 + 25.0 * smoothstep((hbP - 0.26) / 0.24)
      : 17.2 * (1 - smoothstep((hbP - 0.50) / 0.50))
    : spearThrowActive
    ? spearThrowP < 0.44
      ? -9.5 * smoothstep(spearThrowP / 0.44)
      : spearThrowP < 0.58
      ? -9.5 + 22.0 * ((spearThrowP - 0.44) / 0.14)
      : 12.5 * (1 - smoothstep((spearThrowP - 0.58) / 0.42))
    : speartonBlockAttacking
    ? atkP < 0.28
      ? 2.2 - 1.8 * smoothstep(atkP / 0.28)
      : atkP < 0.52
      ? 0.4 + 6.4 * ((atkP - 0.28) / 0.24)
      : 6.8 - 4.6 * smoothstep((atkP - 0.52) / 0.48)
    : isSpeartonClass && u.state === 'attack'
    ? atkP < 0.28
      ? -4.6 * smoothstep(atkP / 0.28)
      : atkP < 0.50
      ? -4.6 + (u.attackVariant === 1 ? 15.2 : 12.4) * ((atkP - 0.28) / 0.22)
      : (u.attackVariant === 1 ? 10.6 : 7.8) * (1 - smoothstep((atkP - 0.50) / 0.50))
    : speartonRunning
    ? 6.8 + Math.sin(walkPhase * 2) * 1.1
    : speartonBlockWalking
    ? 3.8 + Math.sin(walkPhase * 2) * 0.7
    : isOrderSpearton && u.isBlocking
    ? 3.2
    : 0;

  // Swordwrath / Clubman / Minion 1:1 SW:L crouched sprint, block brace, leap dive & 3-hit combo lunge
  const isPureSwordwrath = u.type === 'swordwrath' || u.type === 'elite_swordwrath';
  const swordBlockRecoil =
    isPureSwordwrath && (u.shieldRecoilTimer || 0) > 0 ? clamp((u.shieldRecoilTimer || 0) / 0.16, 0, 1) : 0;
  const swordLean =
    isPureSwordwrath && u.state === 'leap'
      ? atkP < 0.48
        ? 5.5 + 4.0 * smoothstep(atkP / 0.48)
        : atkP < 0.80
        ? 9.5 + 3.2 * ((atkP - 0.48) / 0.32)
        : 12.7 * (1 - smoothstep((atkP - 0.80) / 0.20)) + 3.2 * smoothstep((atkP - 0.80) / 0.20)
      : isPureSwordwrath && u.isBlocking
      ? -1.6 - swordBlockRecoil * 4.0
      : isSwordClass && u.state === 'attack'
      ? u.attackVariant === 1
        ? atkP < 0.28
          ? 3.8 * smoothstep(atkP / 0.28)
          : atkP < 0.56
          ? 3.8 + 4.4 * ((atkP - 0.28) / 0.28)
          : 8.2 * (1 - smoothstep((atkP - 0.56) / 0.44)) + 2.8 * smoothstep((atkP - 0.56) / 0.44)
        : u.attackVariant === 2
        ? atkP < 0.30
          ? -5.0 * smoothstep(atkP / 0.30)
          : atkP < 0.58
          ? -5.0 + 17.6 * ((atkP - 0.30) / 0.28)
          : 12.6 * (1 - smoothstep((atkP - 0.58) / 0.42)) + 2.8 * smoothstep((atkP - 0.58) / 0.42)
        : atkP < 0.28
        ? -4.2 * smoothstep(atkP / 0.28)
        : atkP < 0.56
        ? -4.2 + 14.8 * ((atkP - 0.28) / 0.28)
        : 10.6 * (1 - smoothstep((atkP - 0.56) / 0.44)) + 2.8 * smoothstep((atkP - 0.56) / 0.44)
      : isSwordClass && walking
      ? isMinion
        ? 5.5 + Math.sin(walkPhase * 2) * 1.4
        : isPureSwordwrath && (u.rageTimer > 0 || (u.effectiveMoveSpeed ?? u.moveSpeed) >= 95)
        ? 11.4 + Math.sin(walkPhase * 2) * 1.4
        : 8.4 + Math.sin(walkPhase * 2) * 0.9
      : isSwordClass
      ? 3.2
      : 0;

  // Magikill / Meric / Deadkai elder cast lean (raise high -> firm ground slam!)
  const mageLean =
    isMageClass && u.state === 'attack'
      ? atkP < 0.38
        ? -5.5 * smoothstep(atkP / 0.38)
        : atkP < 0.54
        ? -5.5 + 12.5 * ((atkP - 0.38) / 0.16)
        : 7.0 * (1 - (atkP - 0.54) / 0.46)
      : isMageClass && isSummoning
      ? -3.5 * Math.sin(summonP * Math.PI)
      : 0;

  // Zombie shamble & Toxic Dead spit lean
  const zombieLean =
    u.type === 'toxic_dead' && u.state === 'attack'
      ? atkP < 0.4
        ? -9.5 * (atkP / 0.4)
        : atkP < 0.62
        ? -9.5 + 20.0 * ((atkP - 0.4) / 0.22)
        : 10.5 * (1 - (atkP - 0.62) / 0.38)
      : isZombieClass && u.state === 'attack'
      ? atkP < 0.3
        ? -2.8 * (atkP / 0.3)
        : atkP < 0.58
        ? -2.8 + 9.8 * ((atkP - 0.3) / 0.28)
        : 7.0 * (1 - (atkP - 0.58) / 0.42)
      : isZombieClass && walking
      ? 4.4 + Math.sin(walkPhase) * 2.4
      : 0;

  // Archidon draw brace & slight release recoil
  const archidonAiming = isArchidonClass && (u.state === 'attack' || u.isUserControlled);
  const archAimAngle = isArchidonClass ? u.aimAngle ?? 0.12 : 0;
  const archidonLean =
    isArchidonClass && u.state === 'attack'
      ? atkP < 0.44
        ? -2.2 * Math.min(1, atkP / 0.32)
        : atkP < 0.58
        ? -2.2 + 3.4 * ((atkP - 0.44) / 0.14)
        : 1.2 * (1 - (atkP - 0.58) / 0.42)
      : 0;

  const baseHunch =
    u.type === 'magikill'
      ? 8.5
      : u.type === 'deadkai'
      ? 7.0
      : u.type === 'meric'
      ? 2.2
      : isGiantClass
      ? 9.0
      : isMinion
      ? 11.5
      : u.type === 'pouncer_dead'
      ? isPouncing
        ? 16.0
        : 12.5
      : isZombieClass
      ? 6.5
      : isLeaping
      ? leapP < 0.52
        ? 8.5
        : 14.5
      : 2.5;

  const hunch =
    baseHunch +
    giantAtkLean +
    minerTorsoLean +
    speartonLean +
    swordLean +
    mageLean +
    zombieLean +
    archidonLean +
    stunWobble +
    flinchX -
    ucSaluteP * 2.0;

  const isKneelingSummon = (u.type === 'deadkai' || u.type === 'kai_rider') && isSummoning;
  const kneelDrop = isKneelingSummon ? Math.sin(summonP * Math.PI) * 12.5 : 0;

  const landingCrouch = landingP > 0 ? Math.sin(landingP * Math.PI) * 9.5 : 0;
  const speartonActionCrouch = isHeadbutt
    ? hbP < 0.26
      ? 4.2 * smoothstep(hbP / 0.26)
      : hbP < 0.52
      ? 4.2 + 5.8 * smoothstep((hbP - 0.26) / 0.26)
      : 10.0 * (1 - smoothstep((hbP - 0.52) / 0.48))
    : spearThrowActive
    ? 4.8 * Math.sin(spearThrowP * Math.PI)
    : speartonRunning
    ? 3.4
    : isOrderSpearton && u.state === 'attack' && !u.isBlocking
    ? (u.attackVariant === 1 ? 5.2 : 2.6) * Math.sin(atkP * Math.PI)
    : 0;
  const crouch =
    (u.type === 'pouncer_dead' ? (isPouncing ? 9 : walking ? 8.5 + Math.abs(walkCycle) * 2.5 : 7.5) : 0) +
    (u.isBlocking && !isMinion ? (isSpeartonClass ? (speartonBlockWalking ? 9.0 : 9.6) : 5.0) : 0) +
    speartonActionCrouch +
    (isSwordClass && !isMinion && walking ? 4.8 : isSwordClass && u.state === 'idle' ? 2.0 : 0) +
    (isMinion ? 4.0 : 0) +
    (isMinerActivelyMining && mineCycle >= 0.44 && mineCycle <= 0.66 ? 3.5 : 0) +
    (isMinerRetreating ? 3.2 : 0) +
    (isLeaping && leapP > 0.78 ? 6.0 : 0) +
    (isGiantClass && u.state === 'attack' && atkP >= 0.46 && atkP <= 0.74 ? 3.2 : 0) +
    (isGiantStomp && giantStompP >= 0.46 && giantStompP <= 0.7 ? (u.type === 'stone_giant' ? 6.8 : 4.2) : 0) +
    (isStunned ? 4.5 : 0) +
    landingCrouch +
    kneelDrop;

  // Authentic SW:L 70–72px skeletal coordinates
  const hipX = -1.2 + flinchX * 0.45;
  const walkBounceAmp = isGiantClass
    ? 2.6
    : u.type === 'pouncer_dead'
    ? 4.8
    : isSwordClass
    ? 3.2
    : isMageClass
    ? 1.4
    : 2.3;
  // Giants stand taller (-30.5) and rise during leg heave -> thud down on each foot plant!
  const baseHipY = isGiantClass ? -30.5 : -28.5;
  const walkHipDelta = walking
    ? isGiantClass
      ? (1 - Math.abs(walkCycle)) * walkBounceAmp
      : Math.abs(walkCycle) * walkBounceAmp
    : 0;
  const hipY = baseHipY + crouch + walkHipDelta;

  // Archidon upper torso tilts smoothly along `u.aimAngle` (0.35 * aimRot) + head (0.65 * aimRot)!
  const torsoLen = isGiantClass ? 23.5 : 23.0;
  let shoulderX = hipX + hunch;
  let shoulderY = hipY - torsoLen + breathe;
  if (archidonAiming) {
    const torsoAimTilt = -archAimAngle * 0.35;
    const baseDx = shoulderX - hipX;
    const baseDy = shoulderY - hipY;
    const c = Math.cos(torsoAimTilt);
    const sn = Math.sin(torsoAimTilt);
    shoulderX = hipX + baseDx * c - baseDy * sn;
    shoulderY = hipY + baseDx * sn + baseDy * c;
  }

  const headR = isGiantClass ? 10.2 : 7.6;
  const neckDist = headR + 3.0; // crisp 2–3px neck clearance!
  let headX =
    shoulderX +
    (u.type === 'magikill'
      ? 4.2
      : isGiantClass
      ? 4.4
      : isHeadbutt && hbP >= 0.28 && hbP <= 0.62
      ? 7.2
      : isMinion
      ? 3.2
      : 1.0);
  let headY = shoulderY - neckDist + (isHeadbutt && hbP >= 0.28 && hbP <= 0.62 ? 3.2 : 0);

  if (archidonAiming) {
    const headAimTilt = -archAimAngle * 0.65;
    headX = shoulderX + Math.sin(-headAimTilt) * neckDist * 0.55 + 1.0;
    headY = shoulderY - Math.cos(headAimTilt) * neckDist;
  }

  // Shared melee swing angle curve (for Miner, Swordwrath, Kopis, Clubman, Minion)
  let swingAngle = 0;
  if (isLeaping) {
    if (atkP < 0.54) {
      swingAngle = -2.1 * Math.sin((atkP / 0.54) * Math.PI * 0.5);
    } else if (atkP < 0.84) {
      const t = (atkP - 0.54) / 0.3;
      swingAngle = -2.1 + 3.65 * (t * t);
    } else {
      const t = (atkP - 0.84) / 0.16;
      swingAngle = 1.55 * (1 - t * 0.38);
    }
  } else if (u.state === 'attack') {
    if (atkP < 0.32) {
      const t = smoothstep(atkP / 0.32);
      swingAngle = -1.68 * t;
    } else if (atkP < 0.62) {
      const t = (atkP - 0.32) / 0.3;
      swingAngle = -1.68 + 2.9 * Math.min(1, t * 1.15);
    } else {
      const t = (atkP - 0.62) / 0.38;
      swingAngle = 1.22 * (1 - t);
    }
  } else if (isMinerActivelyMining) {
    if (mineCycle < 0.38) {
      const t = smoothstep(mineCycle / 0.38);
      swingAngle = -0.35 - 1.3 * t;
    } else if (mineCycle < 0.52) {
      const t = (mineCycle - 0.38) / 0.14;
      swingAngle = -1.65 + 2.58 * (t * t);
    } else if (mineCycle < 0.66) {
      swingAngle = 0.93;
    } else {
      const t = (mineCycle - 0.66) / 0.34;
      swingAngle = 0.93 - 1.28 * t;
    }
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // ---- 1. MINER BULGING GOLD SACK (NO ARM HERE — fixes 3-arm bug! Drops onto ground during mine/attack!) ----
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

  // ---- 2. GIANT / GRIFFON / FINAL BOSS DRAGGED CORPSE (NEVER giant_dead; foreground during slam p >= 0.25!) ----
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

  // ---- 4. ANALYTICAL 2-BONE IK LEGS + ANKLE-ROLLED FEET! ----
  const legW = isGiantClass ? 9.8 : 6.2;
  const footLen = isGiantClass ? 9.2 : 6.4;
  const femurLen = isGiantClass ? 16.8 : 15.6;
  const tibiaLen = isGiantClass ? 16.8 : 15.6;
  const strideAmp = isSwordClass
    ? isMinion
      ? 11.5
      : 14.5
    : isGiantClass
    ? 13.0
    : u.type === 'pouncer_dead'
    ? 13.5
    : isMageClass
    ? 8.5
    : isZombieClass
    ? 9.6
    : isMinerRetreating
    ? 14.0
    : speartonRunning
    ? 14.2
    : speartonBlockWalking
    ? 7.4
    : isOrderSpearton
    ? 10.2
    : 11.8;
  const legSwing = walking ? walkCycle * strideAmp : isArchidonClass || isSpeartonClass ? 7.2 : 5.8;

  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = legW;

  if (u.type === 'meric') {
    // Meric's floor-length hooded cleric robe (eq_meric_robe.png) covers the entire body — no stick legs poking out!
  } else if (u.state === 'rising' && u.type === 'riser_dead') {
    // Riser Dead hoisting bent knee up out of the dirt mound!
    drawIKLeg(ctx, hipX, hipY, hipX - 8, -2, femurLen, tibiaLen, footLen, 0.1);
    drawIKLeg(ctx, hipX, hipY, hipX + 9, -6 - u.riseProgress * 3, femurLen, tibiaLen, footLen, 0.2);
  } else if (isPouncing && u.jumpZ > 4) {
    drawIKLeg(ctx, hipX, hipY, hipX - 20, hipY + 11, femurLen, tibiaLen, footLen, 0.55);
    drawIKLeg(ctx, hipX, hipY, hipX - 13, hipY + 17, femurLen, tibiaLen, footLen, 0.45);
  } else if (isLeaping && u.jumpZ > 4) {
    drawIKLeg(ctx, hipX, hipY, hipX - 14, hipY + 18, femurLen, tibiaLen, footLen, 0.42);
    drawIKLeg(ctx, hipX, hipY, hipX + 7, hipY + 14, femurLen, tibiaLen, footLen, 0.2);
  } else if (isKneelingSummon) {
    // Deadkai / Kai Rider drops to one knee during Necromantic Summon!
    const kt = Math.sin(summonP * Math.PI);
    drawIKLeg(ctx, hipX, hipY, hipX - 11 * kt - 6 * (1 - kt), -2.8, femurLen, tibiaLen, footLen, 0.35 * kt);
    drawIKLeg(ctx, hipX, hipY, hipX + 10, -2.8, femurLen, tibiaLen, footLen, 0);
  } else if (isGiantStomp && u.type === 'stone_giant') {
    // Stone Giant keeps BOTH feet firmly planted on shield-slam Earthquake (no leg lift)!
    drawIKLeg(ctx, hipX, hipY, hipX - 10.5, -2.8, femurLen, tibiaLen, footLen, 0);
    drawIKLeg(ctx, hipX, hipY, hipX + 12.5, -2.8, femurLen, tibiaLen, footLen, 0);
    if (giantStompP >= 0.54 && giantStompP <= 0.88) {
      const ringT = (giantStompP - 0.54) / 0.34;
      ctx.save();
      ctx.strokeStyle = `rgba(215, 224, 236, ${Math.max(0, 0.9 - ringT * 0.9)})`;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.ellipse(hipX + 18, -2, 14 + ringT * 46, 4 + ringT * 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  } else if (isGiantStomp) {
    // Authentic SW:L Giant Earthquake Stomp: lift massive front leg high (0..0.42) -> violent stomp down (0.42..0.56)!
    const stompLift =
      giantStompP < 0.42
        ? Math.sin((giantStompP / 0.42) * Math.PI * 0.5) * 22
        : giantStompP < 0.56
        ? 22 * (1 - (giantStompP - 0.42) / 0.14)
        : 0;
    const stompFwd = giantStompP < 0.42 ? 12 : 15;
    drawIKLeg(ctx, hipX, hipY, hipX - 9.5, -2.8, femurLen, tibiaLen, footLen, 0);
    drawIKLeg(
      ctx,
      hipX,
      hipY,
      hipX + stompFwd,
      -2.8 - stompLift,
      femurLen,
      tibiaLen,
      footLen,
      stompLift > 2 ? 0.15 : 0
    );
    // Synchronized ground stomp shockwave ring at touchdown p = 0.56!
    if (giantStompP >= 0.54 && giantStompP <= 0.88) {
      const ringT = (giantStompP - 0.54) / 0.34;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 198, 76, ${Math.max(0, 0.9 - ringT * 0.9)})`;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.ellipse(hipX + stompFwd + 4, -2, 12 + ringT * 42, 4 + ringT * 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  } else if (isOrderSpearton && isHeadbutt) {
    // 1:1 SW:L Spearton Headbutt lunge: lift front foot on coil -> deep forward plant & trailing drive leg on ram!
    const ramT =
      hbP < 0.26
        ? -0.35 * smoothstep(hbP / 0.26)
        : hbP < 0.52
        ? -0.35 + 1.35 * smoothstep((hbP - 0.26) / 0.26)
        : 1.0 * (1 - smoothstep((hbP - 0.52) / 0.48));
    const backFootX = hipX - 8.5 - Math.max(0, ramT) * 7.5;
    const frontFootX = hipX + 7.5 + Math.max(0, ramT) * 8.0;
    const frontLift = hbP < 0.28 ? Math.sin((hbP / 0.28) * Math.PI) * 5.0 : 0;
    drawIKLeg(ctx, hipX, hipY, backFootX, -2.8, femurLen, tibiaLen, footLen, Math.max(0, ramT) * 0.34);
    drawIKLeg(ctx, hipX, hipY, frontFootX, -2.8 - frontLift, femurLen, tibiaLen, footLen, 0);
  } else if (isOrderSpearton && spearThrowActive) {
    // 1:1 SW:L Spearton Javelin Throw stance: wide braced front plant + back drive leg lifting heel on release!
    const brace = Math.sin(clamp(spearThrowP, 0, 1) * Math.PI);
    const releaseHeel = spearThrowP > 0.44 && spearThrowP < 0.78 ? Math.sin(((spearThrowP - 0.44) / 0.34) * Math.PI) : 0;
    drawIKLeg(ctx, hipX, hipY, hipX - 9.5 - brace * 4.5, -2.8 - releaseHeel * 3.2, femurLen, tibiaLen, footLen, releaseHeel * 0.38);
    drawIKLeg(ctx, hipX, hipY, hipX + 9.0 + brace * 6.5, -2.8, femurLen, tibiaLen, footLen, 0);
  } else {
    const atkLunge =
      isOrderSpearton && u.state === 'attack' && !u.isBlocking
        ? (u.attackVariant === 1 ? 6.5 : 3.8) * Math.sin(atkP * Math.PI)
        : 0;
    const stanceW = u.isBlocking && !isMinion
      ? isOrderSpearton
        ? 11.2
        : 9.5
      : isGiantClass
      ? 8.2
      : isSwordClass && u.state === 'idle'
      ? 7.8
      : 6.4;
    const zombieDrag = isZombieClass && !isGiantClass && walking ? -3.0 : 0;
    const backFootX = hipX - (walking ? legSwing : stanceW) + zombieDrag - atkLunge * 0.45;
    const frontFootX = hipX + (walking ? legSwing : stanceW + 1.2) + atkLunge;
    const liftAmp = isGiantClass
      ? 6.8
      : u.type === 'pouncer_dead'
      ? 8.0
      : isSwordClass
      ? 6.6
      : speartonRunning
      ? 6.8
      : speartonBlockWalking
      ? 3.0
      : isMageClass
      ? 2.6
      : isZombieClass
      ? 3.0
      : 4.4;
    const backLift = walking ? Math.max(0, -walkCycle) * (isZombieClass ? liftAmp * 0.45 : liftAmp) : 0;
    const frontLift = walking ? Math.max(0, walkCycle) * liftAmp : 0;
    // Ankle-roll pitch: planted = 0, trailing push-off heel lifts (+0.32), lifted swing foot pitches gently (+0.16)
    const backFootAngle = walking
      ? backLift > 0.6
        ? 0.16
        : backFootX < hipX - 3
        ? 0.32
        : 0
      : 0;
    const frontFootAngle = walking
      ? frontLift > 0.6
        ? 0.16
        : frontFootX < hipX - 3
        ? 0.32
        : 0
      : 0;

    drawIKLeg(ctx, hipX, hipY, backFootX, -2.8 - backLift, femurLen, tibiaLen, footLen, backFootAngle);
    drawIKLeg(ctx, hipX, hipY, frontFootX, -2.8 - frontLift, femurLen, tibiaLen, footLen, frontFootAngle);
  }

  // ---- 5. FLOWING CAPES, MAGIKILL ELDER ROBE, DEADKAI MANTLE & MERIC HOODED CLERIC ROBE ----
  if (u.type === 'meric') {
    drawMericClericRobe(ctx, hipX, hipY, shoulderX, shoulderY, walkCycle, isAlly, time);
  } else if (u.type === 'deadkai') {
    drawDeadkaiMantle(ctx, shoulderX, shoulderY, hipX, hipY, time, walkCycle, isSummoning ? summonP : 0);
  } else if (u.type === 'magikill') {
    drawMagikillElderRobe(ctx, visualSkin, shoulderX, shoulderY, hipX, hipY, walkCycle, time);
  } else if (visualSkin === 'vamp' || u.isChampion) {
    ctx.save();
    ctx.fillStyle = visualSkin === 'vamp' ? '#4a0933' : '#851018';
    ctx.strokeStyle = visualSkin === 'vamp' ? '#35f3ff' : '#d4a12a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 3, shoulderY + 1);
    ctx.quadraticCurveTo(
      shoulderX - 13,
      (shoulderY + hipY) * 0.5 + 4,
      shoulderX - 18 - Math.sin(time * 7 + u.id) * 3.5,
      hipY + 17
    );
    ctx.lineTo(hipX - 2, hipY + 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // ---- 6. ORGANIC QUADRATIC-BEZIER CURVED SPINE + NECK CLEARANCE ----
  const spineArch =
    u.type === 'magikill'
      ? 5.6
      : isGiantClass
      ? 5.2
      : u.type === 'deadkai' || isZombieClass || isMinion
      ? 4.4
      : isSwordClass && walking
      ? 3.4
      : 2.0;

  if (u.type !== 'meric') {
    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = isGiantClass ? 12.6 : 8.4;
    drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, spineArch);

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

  // ---- 8. ARCHIDON QUIVER (corrupted eq_toxic_dead_pack.png removed — SW:L Toxic Dead has no pack/quiver!) ----
  if (isArchidonClass) {
    drawArchidonQuiver(ctx, u, visualSkin, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit);
  }

  // ---- 9. CRISP PROPORTIONAL HEAD + EXPRESSIVE EYES / WOUNDS / SKULL FACES ----
  if (u.type !== 'meric') {
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.arc(headX, headY, headR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Official extracted zombie skull/brain wounds (including standing toxic_dead; giant_dead uses deadBrain!)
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

  // Deadkai grinning skull face (official extracted eq_deadkai_skull.png!)
  if (u.type === 'deadkai') {
    const dkSkull = getLoadedImage(ASSETS.equip.deadkaiSkull);
    if (dkSkull) {
      const dh = headR * 2.45;
      const dw = dh * (dkSkull.naturalWidth / Math.max(1, dkSkull.naturalHeight));
      ctx.drawImage(dkSkull, headX - dw * 0.45, headY - dh * 0.5, dw, dh);
    }
  }

  // Kai Rider (Giantlord Sightless): clean brow anchoring for eq_kai_visor.png!
  if (u.type === 'kai_rider') {
    const kv = getLoadedImage(ASSETS.equip.kaiVisor);
    if (kv) {
      const dh = headR * 2.4;
      const dw = dh * (kv.naturalWidth / Math.max(1, kv.naturalHeight));
      ctx.drawImage(kv, headX + headR * 0.28 - dw * 0.5, headY - headR * 0.18 - dh * 0.48, dw, dh);
    }
  }

  // Expressive glowing eyes for Order skins & Madness (NEVER paint Order-Undead cyan eyes onto real Deads!)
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
  ctx.save();
  if (archidonAiming) {
    ctx.translate(headX, headY);
    ctx.rotate(-archAimAngle * 0.65);
    ctx.translate(-headX, -headY);
  } else if (isOrderSpearton && isHeadbutt) {
    // Tilt Corinthian helmet forward into a battering-ram strike during Headbutt!
    const ramTilt =
      hbP < 0.26
        ? -0.26 * smoothstep(hbP / 0.26)
        : hbP < 0.52
        ? -0.26 + 0.78 * smoothstep((hbP - 0.26) / 0.26)
        : 0.52 * (1 - smoothstep((hbP - 0.52) / 0.48));
    ctx.translate(headX, headY);
    ctx.rotate(ramTilt);
    ctx.translate(-headX, -headY);
  }
  drawHeadgear(ctx, u, visualSkin, headX, headY, headR, gearColor, accentColor, isGoldUnit);
  ctx.restore();

  // ---- 11. ANALYTICAL 2-BONE IK ARMS, OFFICIAL WEAPONS, SHIELDS & SHIELD-STUCK ARROWS ----
  drawWeaponsAndArms(
    ctx,
    u,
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

  // Foreground Giant/Griffon/Final Boss Corpse Slam pass (overhead slam p >= 0.25 draws in front of torso/head!)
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

  // ---- 12. STUCK ARROWS / SPEARS (FIXED mirror rotation, clamped inside body/head height!) ----
  drawStuckBodyArrows(ctx, u, s, headX, headY, isSpeartonClass);

  // Hit recoil bright impact spark rim (replaces flat solid white-out!)
  if (u.hitFlashTimer > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(u.hitFlashTimer / 0.14, 0, 0.72);
    ctx.strokeStyle = bloodEnabled ? '#ff6a54' : '#fff0c4';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(shoulderX + 2, shoulderY + 6, isGiantClass ? 16 : 11, -1.1, 1.1);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore(); // end local facing*s unit transform

  // End rising ground clip BEFORE drawing Riser Dead's foreground dirt mound!
  if (u.state === 'rising') {
    ctx.restore();
    if (u.type === 'riser_dead') {
      drawRiserDirtMound(ctx, screenX, groundY, s, u.riseProgress, time);
    }
  }

  // ---- 13. WORLD-SPACE POST-BODY VFX (Voltaic Charge Ring, Ice Crystals, Burn, Poison, Pyroblaze Embers, Meric Barrier, Deadkai Reaper) ----
  drawWorldSpacePostBodyFX(ctx, u, screenX, baseY, s, time, visualSkin, isGiantClass);

  ctx.restore();

  // ---- 14. HUD OVERLAYS (Official control_icon.png, HP bar, 5-point Stun Stars, Pyroblaze Bomb Emblems) ----
  drawUnitOverlays(ctx, u, screenX, baseY, s, time);
}

// ============================================================================
// WEAPONS & ARMS DISPATCHER
// ============================================================================

function drawWeaponsAndArms(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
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
  const upperArm = isGiantClass ? 15.5 : 11.2;
  const foreArm = isGiantClass ? 15.0 : 10.8;
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = armW;

  const args: WeaponsAndArmsArgs = {
    u,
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
