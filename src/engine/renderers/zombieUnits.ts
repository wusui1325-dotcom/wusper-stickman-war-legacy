import { BattleUnit } from '../../types/game';
import { ASSETS, getLoadedImage } from '../../assets/AssetLoader';
import { WeaponsAndArmsArgs } from './types';
import { clamp, drawIKArm, easeInCubic, easeInQuad, easeOutCubic, lerp, smoothstep } from './kinematics';
import { drawRadialGlow } from './perfCache';
import { getUnitRig, smoothArmsPose } from './poseRig';

// ============================================================================
// HOSTILE ZOMBIES & UNDEAD HORDE
// (Crawling, Deadkai, Spearton Dead, Giant Spearton Dead, Giant Dead, Basic Deads)
// ============================================================================

/** Canonical SW:L zombie swipe / scratch smear tint (matches per-type blood color). */
function getZombieScratchColor(type: BattleUnit['type'], alpha = 0.48): string {
  switch (type) {
    case 'dead':
      return `rgba(42, 128, 52, ${alpha})`; // dark green
    case 'giant_dead':
      return `rgba(36, 108, 46, ${alpha})`; // dark green
    case 'riser_dead':
      return `rgba(107, 217, 58, ${alpha})`; // light green
    case 'toxic_dead':
      return `rgba(138, 56, 158, ${alpha})`; // purple
    case 'pouncer_dead':
      return `rgba(44, 98, 196, ${alpha})`; // dark blue
    case 'spearton_dead':
    case 'giant_spearton_dead':
      return `rgba(217, 184, 32, ${alpha})`; // yellow
    case 'deadkai':
      return `rgba(28, 118, 146, ${alpha})`; // deep blue-cyan / black
    default:
      return `rgba(42, 128, 52, ${alpha})`;
  }
}

/** Shared SW:L 3-line parallel claw scratch smear (Dead/Riser/Toxic/Pouncer/Spearton Dead). */
function drawClawScratchSmear(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  dir: 1 | -1,
  color: string,
  progress: number,
  lineWidth = 2.0
): void {
  const fade = Math.sin(clamp(progress, 0, 1) * Math.PI);
  if (fade <= 0.04) return;
  ctx.save();
  ctx.globalAlpha *= fade;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  const startA = dir === 1 ? -0.96 : -0.62;
  const endA = startA + 1.54;
  for (let i = -1; i <= 1; i++) {
    const r = radius + i * (lineWidth * 1.9);
    const yOff = i * (lineWidth * 0.85);
    ctx.lineWidth = lineWidth * (i === 0 ? 1.2 : 0.78);
    ctx.beginPath();
    ctx.arc(cx, cy + yOff, r, startA, endA);
    ctx.stroke();
  }
  ctx.restore();
}

/** Pick official brain cutout URL (never SWS helmet on Toxic Dead). */
function getZombieBrainUrl(type: BattleUnit['type']): string {
  if (type === 'riser_dead') return ASSETS.equip.riserBrain;
  if (type === 'pouncer_dead') return ASSETS.equip.pouncerBrain;
  return ASSETS.equip.deadBrain;
}

/** Pick official torso ribcage wound cutout URL. */
function getZombieRibUrl(type: BattleUnit['type']): string {
  if (type === 'riser_dead') return ASSETS.equip.riserRibs;
  if (type === 'toxic_dead') return ASSETS.equip.toxicDeadRibs;
  if (type === 'pouncer_dead') return ASSETS.equip.pouncerRibs;
  if (type === 'spearton_dead' || type === 'giant_spearton_dead') {
    return ASSETS.equip.speartonDeadRibs;
  }
  return ASSETS.equip.deadRibs;
}

/**
 * Fallback organic toxic flesh chunk dripping poison (used only while official
 * `eq_toxic_flesh_glob` image is absent or still loading — zero plain neon circle).
 */
function drawToxicFleshChunk(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rot: number,
  scale = 1
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  // Rotting brownish-red meat lump
  ctx.fillStyle = '#7d3420';
  ctx.strokeStyle = '#2d120a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-5.5, -1);
  ctx.quadraticCurveTo(-4, -5.5, 1.5, -4.5);
  ctx.quadraticCurveTo(6.2, -3.2, 5.2, 1.8);
  ctx.quadraticCurveTo(2.5, 5.0, -2.5, 3.8);
  ctx.quadraticCurveTo(-6.0, 2.5, -5.5, -1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Toxic green highlight & trailing ooze drip
  ctx.fillStyle = '#6fd92e';
  ctx.beginPath();
  ctx.moveTo(-2, 2.2);
  ctx.quadraticCurveTo(0.5, 7.8, 2.2, 2.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a86442';
  ctx.beginPath();
  ctx.ellipse(0.5, -1.5, 2.4, 1.4, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ============================================================================
// CRAWLING DEAD (Painful drop-to-crawl, labored hand-over-hand drag, ankle swipe)
// ============================================================================

export function drawCrawlingDead(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  bodyColor: string,
  _accentColor: string,
  time: number,
  bloodEnabled: boolean,
  crawlDropP?: number
): void {
  const rig = getUnitRig(u);
  const flinchX = rig ? clamp(rig.hitSpring, -1.5, 1.5) * 3.8 : 0;

  const dropT =
    crawlDropP !== undefined
      ? clamp(crawlDropP, 0, 1)
      : u.crawlDropTimer && u.crawlDropTimer > 0
      ? clamp(1 - u.crawlDropTimer / 0.32, 0, 1)
      : 1;
  // Gravity-accelerated drop into turf with visceral thud-bounce!
  const k = dropT < 0.72 ? easeInQuad(dropT / 0.72) : 1;
  const impactDip =
    dropT >= 0.68 && dropT < 1
      ? Math.sin(((dropT - 0.68) / 0.32) * Math.PI) * 2.8
      : 0;

  const isMoving = u.state === 'move' || u.state === 'crawling';
  const isAttacking = u.state === 'attack';
  const phase = isMoving ? u.animTime * 7.8 + u.id : time * 2.0 + u.id;
  // Labored asymmetric pull: forward reach lifts slightly, dragging pull grips turf and heaves shoulders up!
  const p1 = ((phase / (Math.PI * 2)) % 1 + 1) % 1;
  const p2 = (p1 + 0.5) % 1;
  const sampleCrawlHand = (t: number): { dx: number; lift: number; heave: number } => {
    if (t < 0.44) {
      // Reaching forward through air to claw the dirt
      const s = smoothstep(t / 0.44);
      return { dx: lerp(-4.5, 13.5, s), lift: Math.sin(s * Math.PI) * 7.8, heave: 0 };
    }
    // Anchored in dirt pulling severed torso forward!
    const s = (t - 0.44) / 0.56;
    return { dx: lerp(13.5, -4.5, smoothstep(s)), lift: 0, heave: Math.sin(s * Math.PI) };
  };
  const c1 = isMoving ? sampleCrawlHand(p1) : { dx: 8.5, lift: 0, heave: 0 };
  const c2 = isMoving ? sampleCrawlHand(p2) : { dx: 1.5, lift: 0, heave: 0 };
  const heave = (c1.heave + c2.heave) * 2.4 * k;

  // Interpolate smoothly from severed collapse (k=0) to dragging ground crawl (k=1)
  const hipX = -6 - 10 * k + flinchX * 0.4;
  const hipY = -20 + 15.2 * k;
  const shoulderX = 3 + 6 * k + heave * 0.45 + flinchX;
  const shoulderY = -36 + 26.5 * k - heave * 0.65 + impactDip;
  const headX = shoulderX + 3.5 + 4.8 * k + (isAttacking ? 1.5 : 0);
  const headY = shoulderY - 8.5 + 5.5 * k + Math.sin(phase) * 0.6 * k;
  const torsoAngle = Math.atan2(shoulderY - hipY, shoulderX - hipX) + Math.PI * 0.5;

  // Subtle trailing ichor drag smear behind severed waist when moving (bloodEnabled only)
  if (bloodEnabled && k > 0.85) {
    ctx.save();
    ctx.fillStyle = getZombieScratchColor(u.type, 0.36);
    ctx.beginPath();
    ctx.ellipse(hipX - 7, -1.6, 11 + (isMoving ? 4 : 0), 2.0, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Impact dust puff right on drop-to-crawl turf slam
  if (dropT > 0.66 && dropT < 0.98) {
    const dtP = (dropT - 0.66) / 0.32;
    ctx.save();
    ctx.globalAlpha *= (1 - dtP) * 0.45;
    ctx.fillStyle = '#a39278';
    ctx.beginPath();
    ctx.ellipse(shoulderX + 2, -2, 8 + dtP * 14, 2.5 + dtP * 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Far pulling / clawing arm (behind torso)
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 5.4;
  if (isAttacking) {
    const ap = u.attackAnimProgress;
    const clawRise =
      ap < 0.28
        ? -14 * smoothstep(ap / 0.28)
        : ap < 0.48
        ? lerp(-14, 9, easeInQuad((ap - 0.28) / 0.20))
        : 9 * (1 - smoothstep((ap - 0.48) / 0.52));
    drawIKArm(ctx, shoulderX - 1, shoulderY + 0.5, shoulderX + 15.5, shoulderY + 4 + clawRise * 0.65, 12, 11, -1);
  } else {
    const h2x = shoulderX + 2 + c2.dx * k;
    const h2y = -2.4 - c2.lift * k;
    drawIKArm(ctx, shoulderX - 2, shoulderY + 0.5, h2x, h2y, 12, 11, -1);
  }

  // Hunched low torso (tapers cleanly at torn waist)
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 7.6;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.quadraticCurveTo(
    (hipX + shoulderX) * 0.5,
    (hipY + shoulderY) * 0.5 - 3.6 - heave * 0.35,
    shoulderX,
    shoulderY
  );
  ctx.stroke();

  // Official extracted ribcage wound aligned to crawling torso tangent (gated by bloodEnabled)
  if (bloodEnabled) {
    const ribImg = getLoadedImage(getZombieRibUrl(u.type));
    if (ribImg) {
      const midX = (hipX + shoulderX) * 0.5;
      const midY = (hipY + shoulderY) * 0.5 - 1.5;
      const dh = 13.5;
      const dw = dh * (ribImg.naturalWidth / ribImg.naturalHeight);
      ctx.save();
      ctx.translate(midX, midY);
      ctx.rotate(torsoAngle);
      ctx.drawImage(ribImg, -dw * 0.5, -dh * 0.5, dw, dh);
      ctx.restore();
    }
  }

  // Head
  const headR = 7.2;
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.arc(headX, headY, headR, 0, Math.PI * 2);
  ctx.fill();

  // Exposed brain wound on ALL crawling zombies including Toxic Dead (NO SWS helmet!)
  if (bloodEnabled) {
    const bImg = getLoadedImage(getZombieBrainUrl(u.type));
    if (bImg) {
      const dh = u.type === 'dead' || u.type === 'toxic_dead' ? headR * 1.05 : headR * 1.4;
      const dw = dh * (bImg.naturalWidth / bImg.naturalHeight);
      ctx.save();
      ctx.translate(headX, headY);
      ctx.rotate(0.28 * k);
      ctx.drawImage(bImg, -dw * 0.5, -headR * 1.02, dw, dh);
      ctx.restore();
    }
  }

  // Near pulling / slashing arm (in front)
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 5.6;
  if (isAttacking) {
    const ap = u.attackAnimProgress;
    const lead = u.attackVariant % 2 === 0 ? 1 : -1;
    const swipe =
      ap < 0.28
        ? -17 * smoothstep(ap / 0.28)
        : ap < 0.48
        ? lerp(-17, 10, easeInQuad((ap - 0.28) / 0.20))
        : 10 * (1 - smoothstep((ap - 0.48) / 0.52));
    drawIKArm(
      ctx,
      shoulderX,
      shoulderY + 1,
      shoulderX + 16.5 + (ap >= 0.28 && ap <= 0.56 ? 4.5 : 0),
      shoulderY + 3 + swipe * 0.65,
      12,
      11,
      -1
    );
    if (ap >= 0.30 && ap <= 0.58) {
      drawClawScratchSmear(
        ctx,
        shoulderX + 14.5,
        shoulderY + 2,
        13.5,
        lead,
        getZombieScratchColor(u.type, 0.55),
        (ap - 0.30) / 0.28,
        1.8
      );
    }
  } else {
    const h1x = shoulderX + 3 + c1.dx * k;
    const h1y = -2.4 - c1.lift * k;
    drawIKArm(ctx, shoulderX, shoulderY + 1, h1x, h1y, 12, 11, -1);
  }
}

// ============================================================================
// DEADKAI MANTLE (Bone-wing shoulder mantle behind hunched shoulders)
// ============================================================================

export function drawDeadkaiMantle(
  ctx: CanvasRenderingContext2D,
  shoulderX: number,
  shoulderY: number,
  _hipX: number,
  _hipY: number,
  time: number,
  walkCycle = 0,
  summonP = 0
): void {
  const mantleImg = getLoadedImage(ASSETS.equip.deadkaiMantle);
  if (!mantleImg) return;
  const summonFlare = summonP > 0 ? Math.sin(clamp(summonP, 0, 1) * Math.PI) : 0;
  const flutter = Math.sin(time * 5.0) * 0.045 + walkCycle * 0.045 - summonFlare * 0.18;
  const dh = 31 + summonFlare * 3.5;
  const dw = dh * (mantleImg.naturalWidth / mantleImg.naturalHeight);
  ctx.save();
  ctx.translate(shoulderX - 2.5, shoulderY + 3.5);
  ctx.rotate(flutter);
  ctx.drawImage(mantleImg, -dw * 0.88, -dh * 0.54, dw, dh);
  ctx.restore();
}

// ============================================================================
// GIANT DEAD (100% bare-handed — NO club, NO neon spikes, NO dragged corpse!)
// ============================================================================

export function drawGiantDeadArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const { u, rig, sx, sy, walkCycle, upperArm, foreArm, armW, bodyColor, backBodyColor } = args;
  const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
  const w = Math.max(armW, 9.2);
  const ua = Math.max(upperArm, 18.5);
  const fa = Math.max(foreArm, 18.0);
  const scratchCol = getZombieScratchColor('giant_dead', 0.54);

  const loco = rig.locoBlend;
  const thud = clamp(rig.stepThudSpring, -1.5, 4.0);
  const atkShudder = clamp(rig.attackImpactSpring, -0.8, 1.5);
  const idleSway = Math.sin(rig.breathPhase) * 2.0;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = w;

  // Hulking undead brute: heavy low-hanging gorilla arms that lumber forward-down (NOT T-Rex boxer elbows!)
  let tBackX = sx + 14.5 - walkCycle * 7.8 * loco;
  let tBackY = sy + 27.5 + (-Math.abs(walkCycle) * 2.4 + thud * 0.8) * loco + idleSway * (1 - loco);
  let tFrontX = sx + 18.5 + walkCycle * 8.4 * loco;
  let tFrontY = sy + 24.5 + (walkCycle * 2.2 + thud * 0.7) * loco - idleSway * 0.7 * (1 - loco);

  const isAttacking = u.state === 'attack';
  const isOverheadSlam = isAttacking && u.attackVariant % 2 === 0;
  const isClawSwipe = isAttacking && u.attackVariant % 2 === 1;

  if (isOverheadSlam) {
    let reachX: number;
    let reachY: number;
    if (ap < 0.38) {
      const t = smoothstep(ap / 0.38);
      reachX = lerp(sx + 16, sx + 2, t);
      reachY = lerp(sy + 24, sy - 24, t);
    } else if (ap < 0.62) {
      const t = (ap - 0.38) / 0.24;
      const accel = easeInCubic(t);
      reachX = lerp(sx + 2, sx + 26, accel);
      reachY = lerp(sy - 24, sy + 28, accel);
    } else if (ap < 0.74) {
      const st = (ap - 0.62) / 0.12;
      const shudder = Math.sin(st * Math.PI * 3.0) * (1 - st) * 1.8;
      reachX = sx + 26 - atkShudder * 2.0;
      reachY = sy + 28 + shudder - atkShudder * 1.2;
    } else {
      const t = smoothstep((ap - 0.74) / 0.26);
      reachX = lerp(sx + 26, sx + 18, t);
      reachY = lerp(sy + 28, sy + 25, t);
    }
    tBackX = reachX - 6;
    tBackY = reachY - 3;
    tFrontX = reachX + 2;
    tFrontY = reachY;
  } else if (isClawSwipe) {
    const lunge =
      ap < 0.36
        ? -13 * smoothstep(ap / 0.36)
        : ap < 0.62
        ? lerp(-13, 30, easeInQuad((ap - 0.36) / 0.26))
        : 30 * (1 - smoothstep((ap - 0.62) / 0.38));
    const swipeY =
      ap < 0.36
        ? -18 * smoothstep(ap / 0.36)
        : ap < 0.62
        ? lerp(-18, 22, easeInQuad((ap - 0.36) / 0.26))
        : 22 * (1 - smoothstep((ap - 0.62) / 0.38));

    tBackX = sx + 10 - lunge * 0.25;
    tBackY = sy + 22;
    tFrontX = sx + 16 + lunge - atkShudder * 2.4;
    tFrontY = sy + 6 + swipeY;
  }

  const arms = smoothArmsPose(
    rig,
    {
      backHandX: tBackX,
      backHandY: tBackY,
      frontHandX: tFrontX,
      frontHandY: tFrontY,
    },
    isAttacking ? 34 : 14
  );

  // Double ground impact ichor/dust ring synced to bare-hand touchdown (0.59..0.89)
  if (isOverheadSlam && ap >= 0.59 && ap <= 0.89) {
    const gt = (ap - 0.59) / 0.30;
    ctx.save();
    ctx.strokeStyle = `rgba(54, 134, 62, ${Math.max(0, 0.78 * (1 - gt))})`;
    ctx.lineWidth = 3.6 * (1 - gt * 0.35);
    ctx.beginPath();
    ctx.ellipse(sx + 28, -2, 10 + gt * 36, 3.2 + gt * 8.0, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(148, 208, 128, ${Math.max(0, 0.48 * (1 - gt))})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(sx + 28, -2, 6 + gt * 22, 2.0 + gt * 4.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.lineWidth = w;
  ctx.strokeStyle = backBodyColor || bodyColor;
  drawIKArm(ctx, sx - 2, sy + 3, arms.backHandX, arms.backHandY, ua, fa, 1);
  ctx.strokeStyle = bodyColor;
  drawIKArm(ctx, sx + 2, sy + 2, arms.frontHandX, arms.frontHandY, ua, fa, 1);

  if (isOverheadSlam && ap >= 0.40 && ap <= 0.67) {
    drawClawScratchSmear(ctx, sx + 14, sy + 4, 27, 1, scratchCol, (ap - 0.40) / 0.27, 3.0);
  } else if (isClawSwipe && ap >= 0.38 && ap <= 0.68) {
    drawClawScratchSmear(ctx, sx + 18, sy + 4, 26, -1, scratchCol, (ap - 0.38) / 0.30, 3.0);
  }
}

// ============================================================================
// SPEARTON DEAD & GIANT SPEARTON DEAD (Low-hanging wooden shield + claw arc)
// ============================================================================

export function drawSpeartonDeadArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const { u, rig, sx, sy, walkCycle, upperArm, foreArm, isGiantClass, bodyColor, backBodyColor } = args;
  const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
  const sc = isGiantClass ? 10.2 / 7.6 : 1.0;
  const loco = rig.locoBlend;
  const shieldKick = clamp(rig.shieldSpring, -1.6, 1.6);
  const atkShudder = clamp(rig.attackImpactSpring, -0.8, 1.5);
  const recoilP = (u.shieldRecoilTimer || 0) > 0 ? clamp((u.shieldRecoilTimer || 0) / 0.16, 0, 1) : 0;
  const recoilX = (-4.6 * recoilP + shieldKick * 4.0) * sc;
  const recoilY = (-1.4 * recoilP + Math.abs(shieldKick) * -1.2) * sc;
  const scratchCol = getZombieScratchColor(u.type, 0.50);
  const hitP = isGiantClass ? 0.62 : 0.50;

  const isAttacking = u.state === 'attack';
  const isShieldShove = isAttacking && u.attackVariant % 2 === 1;
  const idleSway = Math.sin(rig.breathPhase) * 1.2 * sc;

  // Back / lead clawing arm (reaches forward-out cleanly below helm line — never pokes into plume!)
  let tBackX = sx + (19.5 + walkCycle * 4.2 * loco) * sc;
  let tBackY = sy + (5 + Math.sin(rig.stridePhase) * 2.6 * loco) * sc + idleSway * (1 - loco);

  if (isAttacking && !isShieldShove) {
    const wEnd = hitP - 0.22;
    const reachX =
      ap < wEnd
        ? -7.5 * smoothstep(ap / wEnd)
        : ap < hitP
        ? lerp(-7.5, 13.5, easeInQuad((ap - wEnd) / 0.22))
        : 13.5 * (1 - smoothstep((ap - hitP) / (1 - hitP)));
    const swipeY =
      ap < wEnd
        ? -8.5 * smoothstep(ap / wEnd)
        : ap < hitP
        ? lerp(-8.5, 14.5, easeInQuad((ap - wEnd) / 0.22))
        : 14.5 * (1 - smoothstep((ap - hitP) / (1 - hitP)));
    tBackX = sx + (18 + reachX) * sc - atkShudder * 2.2 * sc;
    tBackY = sy + (2 + swipeY) * sc;
  } else if (isShieldShove) {
    const backPull = Math.sin(ap * Math.PI) * 5.0 * sc;
    tBackX = sx + 15 * sc - backPull;
    tBackY = sy + 6 * sc;
  }

  // Front shield arm hangs LOW below helm so face stays completely visible
  const wShoveEnd = hitP - 0.22;
  const shoveX = isShieldShove
    ? ap < wShoveEnd
      ? -5.0 * smoothstep(ap / wShoveEnd)
      : ap < hitP
      ? lerp(-5.0, 14.5, easeOutCubic((ap - wShoveEnd) / 0.22))
      : 14.5 * (1 - smoothstep((ap - hitP) / (1 - hitP)))
    : 0;
  const tShX = sx + (3 + walkCycle * 2.8 * loco + shoveX) * sc + recoilX - (isShieldShove ? atkShudder * 2.5 * sc : 0);
  const tShY = sy + (17 + Math.abs(walkCycle) * 1.6 * loco - shoveX * 0.24) * sc + recoilY + idleSway * 0.4 * (1 - loco);
  const tShTilt = recoilP * -0.18 + shieldKick * 0.16 + (shoveX > 4 ? 0.14 : walkCycle * 0.05 * loco);

  const arms = smoothArmsPose(
    rig,
    {
      backHandX: tBackX,
      backHandY: tBackY,
      shieldX: tShX,
      shieldY: tShY,
      shieldRot: tShTilt,
    },
    isAttacking ? 34 : 16
  );

  ctx.strokeStyle = backBodyColor || bodyColor;
  drawIKArm(ctx, sx, sy + 2, arms.backHandX, arms.backHandY, upperArm, foreArm, 1);

  if (isAttacking && !isShieldShove) {
    const wEnd = hitP - 0.22;
    if (ap >= wEnd + 0.02 && ap <= hitP + 0.08) {
      drawClawScratchSmear(
        ctx,
        sx + 16 * sc,
        sy + 4 * sc,
        15.5 * sc,
        1,
        scratchCol,
        (ap - (wEnd + 0.02)) / 0.28,
        2.1 * sc
      );
    }
  }

  ctx.strokeStyle = bodyColor;
  drawIKArm(ctx, sx - 2, sy + 3, arms.shieldX - 2 * sc, arms.shieldY - 2 * sc, upperArm, foreArm, 1);
  drawSpeartonDeadShield(ctx, arms.shieldX, arms.shieldY, sc, arms.shieldRot);

  // Shield shove impact wave
  if (isShieldShove && ap >= hitP - 0.04 && ap <= hitP + 0.24) {
    const bt = (ap - (hitP - 0.04)) / 0.28;
    ctx.save();
    ctx.strokeStyle = `rgba(235, 212, 112, ${Math.max(0, 0.78 * (1 - bt)).toFixed(3)})`;
    ctx.lineWidth = 2.8 * sc * (1 - bt * 0.4);
    ctx.beginPath();
    ctx.arc(arms.shieldX + (6 + bt * 10) * sc, arms.shieldY, (13 + bt * 10) * sc, -0.88, 0.88);
    ctx.stroke();
    ctx.restore();
  }
}

export function drawSpeartonDeadShield(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  scale = 1,
  tilt = 0
): void {
  const shImg = getLoadedImage(ASSETS.equip.speartonDeadShield);
  if (!shImg) return;
  const sh = 36 * scale;
  const sw = sh * (shImg.naturalWidth / shImg.naturalHeight);
  ctx.save();
  ctx.translate(sx, sy);
  if (tilt !== 0) ctx.rotate(tilt);
  ctx.drawImage(shImg, -sw * 0.5, -sh * 0.46, sw, sh);
  ctx.restore();
}

// ============================================================================
// DEADKAI (Scythe anchored cleanly to hand grip + kneel summon + Reaper sweep)
// ============================================================================

export function drawDeadkaiArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const { u, rig, sx, sy, walkCycle, isSummoning, summonP, time, upperArm, foreArm, bodyColor, backBodyColor } = args;
  if (u.type !== 'deadkai') return;

  const loco = rig.locoBlend;
  const atkShudder = clamp(rig.attackImpactSpring, -0.8, 1.5);
  const idleSway = Math.sin(rig.breathPhase) * 1.1;

  const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
  const summonArc = isSummoning ? Math.sin(clamp(summonP, 0, 1) * Math.PI) : 0;
  const summonTremor = isSummoning ? Math.sin(time * 24 + u.id) * 0.8 * summonArc : 0;

  let tHandX = sx + 12 + walkCycle * 3.0 * loco;
  let tHandY = sy + 6 + Math.abs(walkCycle) * 1.2 * loco + idleSway * (1 - loco);
  let tScytheAngle = -0.05 + walkCycle * 0.055 * loco + idleSway * 0.02;
  let tBackHandX = sx + 9 + walkCycle * 2.2 * loco;
  let tBackHandY = sy + 14.5 + idleSway * 0.6 * (1 - loco);

  if (isSummoning) {
    tHandX = sx + 10 + summonArc * 3.5 + summonTremor;
    tHandY = sy + 2 - summonArc * 20.5;
    tScytheAngle = -0.64 * summonArc + summonTremor * 0.05;
    tBackHandX = sx - 4 - summonArc * 5.5 - summonTremor;
    tBackHandY = sy + 4 - summonArc * 21.5;
  } else if (u.state === 'attack') {
    if (ap < 0.34) {
      const t = smoothstep(ap / 0.34);
      tHandX = lerp(sx + 12, sx + 7, t);
      tHandY = lerp(sy + 6, sy - 13, t);
      tScytheAngle = lerp(-0.05, -0.58, t);
      tBackHandX = lerp(sx + 9, sx + 3, t);
      tBackHandY = lerp(sy + 14.5, sy + 3, t);
    } else if (ap < 0.60) {
      const t = (ap - 0.34) / 0.26;
      const accel = easeInQuad(t);
      tHandX = lerp(sx + 7, sx + 22, accel);
      tHandY = lerp(sy - 13, sy + 5.5, accel);
      tScytheAngle = lerp(-0.58, 0.58, accel);
      tBackHandX = lerp(sx + 3, sx - 4.5, easeOutCubic(t));
      tBackHandY = lerp(sy + 3, sy + 12.5, t);
    } else if (ap < 0.72) {
      tHandX = sx + 22 - atkShudder * 2.0;
      tHandY = sy + 5.5;
      tScytheAngle = 0.58 - atkShudder * 0.08;
      tBackHandX = sx - 4.5;
      tBackHandY = sy + 12.5;
    } else {
      const t = smoothstep((ap - 0.72) / 0.28);
      tHandX = lerp(sx + 22, sx + 12, t);
      tHandY = lerp(sy + 5.5, sy + 6, t);
      tScytheAngle = lerp(0.58, -0.05, t);
      tBackHandX = lerp(sx - 4.5, sx + 9, t);
      tBackHandY = lerp(sy + 12.5, sy + 14.5, t);
    }
  }

  const arms = smoothArmsPose(
    rig,
    {
      frontHandX: tHandX,
      frontHandY: tHandY,
      weaponRot: tScytheAngle,
      backHandX: tBackHandX,
      backHandY: tBackHandY,
    },
    u.state === 'attack' ? 32 : 16
  );

  // Back support / ritual arm
  ctx.strokeStyle = backBodyColor || bodyColor;
  drawIKArm(ctx, sx - 2, sy + 3, arms.backHandX, arms.backHandY, upperArm, foreArm, 1);

  // Reaper scythe crescent trail during harvest sweep
  if (u.state === 'attack' && ap >= 0.38 && ap <= 0.66) {
    const fade = Math.sin(clamp((ap - 0.38) / 0.28, 0, 1) * Math.PI);
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * fade;
    ctx.strokeStyle = 'rgba(176, 86, 255, 0.58)';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(sx + 10, sy - 4, 34, -1.25, 0.55);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(242, 212, 255, 0.74)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(sx + 10, sy - 4, 36.5, -1.0, 0.55);
    ctx.stroke();
    ctx.globalAlpha = prevAlpha;
  }

  // Official extracted Deadkai bone/gold scythe (`eq_deadkai_scythe.png`) + dark reinforcing shaft
  const dkScytheImg = getLoadedImage(ASSETS.equip.deadkaiScythe);
  if (dkScytheImg) {
    const sh = 62;
    const sw = sh * (dkScytheImg.naturalWidth / dkScytheImg.naturalHeight);
    const gripX = sw * 0.121;
    const gripY = sh * 0.50;
    ctx.save();
    ctx.translate(arms.frontHandX, arms.frontHandY);
    ctx.rotate(arms.weaponRot - 0.172);
    // Subtle dark spine backing keeps pale bone shaft crisp against bright desert/sky backgrounds
    ctx.strokeStyle = 'rgba(24, 14, 38, 0.72)';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(0, -sh * 0.32);
    ctx.lineTo(0, sh * 0.46);
    ctx.stroke();
    ctx.drawImage(dkScytheImg, -gripX, -gripY, sw, sh);

    // Cached radial necromantic bloom at scythe blade collar during summon / cast
    if (isSummoning || (u.state === 'attack' && ap >= 0.18 && ap <= 0.74)) {
      const pulse = isSummoning
        ? summonArc
        : Math.sin(((ap - 0.18) / 0.56) * Math.PI);
      const bx = sw * 0.08;
      const by = -sh * 0.30;
      const rad = (14.5 + Math.sin(time * 16) * 2.8) * Math.max(0.45, pulse);
      drawRadialGlow(
        ctx,
        bx,
        by,
        rad,
        'rgba(248, 222, 255, 0.90)',
        'rgba(176, 82, 255, 0.58)',
        'rgba(92, 24, 160, 0)',
        0.42,
        pulse
      );
    }
    ctx.restore();
  }

  // Front hand gripping scythe shaft directly at (arms.frontHandX, arms.frontHandY)
  ctx.strokeStyle = bodyColor;
  drawIKArm(ctx, sx, sy + 2, arms.frontHandX, arms.frontHandY, upperArm, foreArm, 1);
}

// ============================================================================
// BASIC DEADS (Dead, Riser Dead, Toxic Dead, Pouncer Dead; routes giant_dead safely)
// ============================================================================

export function drawBasicDeadArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const { u, rig, sx, sy, walkCycle, upperArm, foreArm, landingP = 0 } = args;

  // Safety fallback if drawUnit.ts routes giant_dead here before calling drawGiantDeadArms directly
  if (u.type === 'giant_dead') {
    drawGiantDeadArms(ctx, args);
    return;
  }

  const loco = rig.locoBlend;
  const run = rig.runBlend;
  const atkShudder = clamp(rig.attackImpactSpring, -0.8, 1.5);
  const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
  const scratchCol = getZombieScratchColor(u.type, 0.50);

  // RISER DEAD: alternating claw-and-hoist climb emerging out of dirt mound
  if (u.state === 'rising') {
    const rp = clamp(u.riseProgress, 0, 1);
    let tBackX: number;
    let tBackY: number;
    let tFrontX: number;
    let tFrontY: number;
    let backBend: 1 | -1 = -1;
    let frontBend: 1 | -1 = 1;
    if (rp < 0.45) {
      // Phase 1: clawing skyward/forward breaking through the turf
      const t = rp / 0.45;
      const alt = Math.sin(t * Math.PI * 3.0) * 5.2;
      tBackX = sx + 10 + alt * 0.5;
      tBackY = sy - 14 - t * 4.5 - alt;
      tFrontX = sx + 15.5 - alt * 0.4;
      tFrontY = sy - 10 - t * 5 + alt;
    } else if (rp < 0.85) {
      // Phase 2: planting both hands firmly on mound rim to hoist torso up
      const braceY = -4 - rp * 4;
      tBackX = sx + 13;
      tBackY = braceY;
      tFrontX = sx - 9;
      tFrontY = braceY + 1;
    } else {
      // Phase 3: pulling hands smoothly into shambling zombie lunge
      const t = smoothstep((rp - 0.85) / 0.15);
      tBackX = lerp(sx + 13, sx + 20, t);
      tBackY = lerp(-7.4, sy - 1, t);
      tFrontX = lerp(sx - 9, sx + 17, t);
      tFrontY = lerp(-6.4, sy + 6, t);
    }
    const arms = smoothArmsPose(
      rig,
      { backHandX: tBackX, backHandY: tBackY, frontHandX: tFrontX, frontHandY: tFrontY },
      28
    );
    drawIKArm(ctx, sx - 1, sy + 2, arms.backHandX, arms.backHandY, upperArm, foreArm, backBend);
    drawIKArm(ctx, sx + 1, sy + 3, arms.frontHandX, arms.frontHandY, upperArm, foreArm, frontBend);
    return;
  }

  // POUNCER / RISER DEAD: explosive midair frog-stretch pounce lunge!
  if (u.state === 'pouncing') {
    const arms = smoothArmsPose(
      rig,
      {
        backHandX: sx + 25,
        backHandY: sy - 7.5,
        frontHandX: sx + 19,
        frontHandY: sy + 5.5,
      },
      36
    );
    drawIKArm(ctx, sx - 1, sy + 2, arms.backHandX, arms.backHandY, upperArm, foreArm, 1);
    drawIKArm(ctx, sx + 1, sy + 5, arms.frontHandX, arms.frontHandY, upperArm, foreArm, 1);
    if (u.jumpZ > 8) {
      ctx.save();
      ctx.strokeStyle = scratchCol;
      ctx.lineWidth = 1.8;
      ctx.globalAlpha *= 0.52;
      ctx.beginPath();
      ctx.moveTo(sx + 6, sy - 8);
      ctx.lineTo(sx - 14, sy - 11);
      ctx.moveTo(sx + 4, sy + 4);
      ctx.lineTo(sx - 16, sy + 6);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  // POUNCER DEAD landing crouch recovery (brief low ground brace after touchdown)
  if (landingP > 0 && u.state !== 'attack') {
    const brace = Math.sin(clamp(landingP, 0, 1) * Math.PI);
    const arms = smoothArmsPose(
      rig,
      {
        backHandX: sx + 16.5,
        backHandY: sy + 12 * brace + 3,
        frontHandX: sx + 10.5,
        frontHandY: sy + 15 * brace + 5,
      },
      26
    );
    drawIKArm(ctx, sx, sy + 2, arms.backHandX, arms.backHandY, upperArm, foreArm, -1);
    drawIKArm(ctx, sx - 1, sy + 4, arms.frontHandX, arms.frontHandY, upperArm, foreArm, 1);
    return;
  }

  // TOXIC DEAD ATTACK: reach into rotting chest -> draw high back -> whip-hurl toxic flesh chunk at ap = 0.44!
  if (u.type === 'toxic_dead' && u.state === 'attack') {
    let tBackX = sx + 11;
    let tBackY = sy + 6;
    let tFrontX = sx + 10;
    let tFrontY = sy + 2;
    let backBend: 1 | -1 = 1;
    let showChunk = false;
    let chunkRot = -0.3;
    let chunkScale = 0.85;

    if (ap < 0.34) {
      // Phase 1: reach deep into own chest cavity to tear out rotting flesh chunk
      const t = smoothstep(ap / 0.34);
      const tugJitter = t > 0.55 ? Math.sin(t * 42) * 1.1 : 0;
      tBackX = sx + 11;
      tBackY = sy + 6 + t * 3.5;
      tFrontX = sx + 10 - t * 8.5 + tugJitter;
      tFrontY = sy + 2 + t * 8.5;
      if (t > 0.55) {
        showChunk = true;
        chunkRot = -0.3;
        chunkScale = 0.72 + (t - 0.55) * 0.48;
      }
    } else if (ap < 0.44) {
      // Phase 2: whip arm high-back behind shoulder holding toxic flesh chunk
      const t = smoothstep((ap - 0.34) / 0.10);
      tBackX = sx + 11 + t * 4.5;
      tBackY = sy + 9.5 - t * 2.5;
      tFrontX = sx + 1.5 - t * 11.5;
      tFrontY = sy + 10.5 - t * 22;
      showChunk = true;
      chunkRot = -0.6 - t * 0.45;
      chunkScale = 0.98;
    } else {
      // Phase 3 & 4: explosive whip forward-down releasing projectile at ap=0.44 -> follow-through -> recover
      const releaseT = clamp((ap - 0.44) / 0.56, 0, 1);
      const whip = Math.sin(releaseT * Math.PI);
      const snap = easeOutCubic(Math.min(1, releaseT * 2.8));
      tBackX = sx + 15.5 - whip * 23;
      tBackY = sy + 7 + whip * 5;
      backBend = -1;
      tFrontX = lerp(sx - 10, sx + 22, snap);
      tFrontY = lerp(sy - 11.5, sy + 4.5, releaseT) - whip * 3.2;
    }

    const arms = smoothArmsPose(
      rig,
      { backHandX: tBackX, backHandY: tBackY, frontHandX: tFrontX, frontHandY: tFrontY },
      38
    );

    drawIKArm(ctx, sx - 1, sy + 4, arms.backHandX, arms.backHandY, upperArm, foreArm, backBend);
    drawIKArm(ctx, sx + 1, sy + 2, arms.frontHandX, arms.frontHandY, upperArm, foreArm, 1);

    if (showChunk) {
      drawToxicFleshChunk(ctx, arms.frontHandX + 1, arms.frontHandY - 1.5, chunkRot, chunkScale);
    }

    if (ap >= 0.44 && ap <= 0.64) {
      const tp = (ap - 0.44) / 0.20;
      ctx.save();
      ctx.strokeStyle = `rgba(111, 217, 46, ${(0.64 * (1 - tp)).toFixed(3)})`;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(sx + 8, sy + 1, 15 + tp * 5, -1.12, -0.20);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  // STANDARD ZOMBIE CLAW SWIPE (Dead, Riser Dead, Pouncer Dead — peaks right at ap = 0.50!)
  const { bodyColor, backBodyColor } = args;
  if (u.state === 'attack') {
    const isPouncer = u.type === 'pouncer_dead';
    const lead: 1 | -1 = u.attackVariant % 2 === 0 ? 1 : -1;
    const swipeY =
      ap < 0.26
        ? (isPouncer ? -15 : -13.5) * smoothstep(ap / 0.26)
        : ap < 0.50
        ? lerp(isPouncer ? -15 : -13.5, isPouncer ? 15 : 13.5, easeInQuad((ap - 0.26) / 0.24))
        : (isPouncer ? 15 : 13.5) * (1 - smoothstep((ap - 0.50) / 0.50));
    const reachX =
      ap < 0.26
        ? -2.5 * smoothstep(ap / 0.26)
        : ap < 0.52
        ? lerp(-2.5, isPouncer ? 13 : 11, easeInQuad((ap - 0.26) / 0.26))
        : (isPouncer ? 13 : 11) * (1 - smoothstep((ap - 0.52) / 0.48));
    const topY = lead === 1 ? swipeY : -swipeY * (isPouncer ? 0.68 : 0.42);
    const botY = lead === 1 ? -swipeY * (isPouncer ? 0.68 : 0.42) : swipeY;

    const arms = smoothArmsPose(
      rig,
      {
        backHandX: sx + 17 + reachX * 0.82 - atkShudder * 1.6,
        backHandY: sy + 6 + botY,
        frontHandX: sx + 20 + reachX - atkShudder * 2.2,
        frontHandY: sy + 1 + topY,
      },
      36
    );
    ctx.strokeStyle = backBodyColor || bodyColor;
    drawIKArm(ctx, sx - 1, sy + 5, arms.backHandX, arms.backHandY, upperArm, foreArm, 1);
    ctx.strokeStyle = bodyColor;
    drawIKArm(ctx, sx + 1, sy + 2, arms.frontHandX, arms.frontHandY, upperArm, foreArm, 1);
    if (ap >= 0.28 && ap <= 0.60) {
      drawClawScratchSmear(
        ctx,
        sx + 15.5,
        sy + 3,
        isPouncer ? 16.5 : 15,
        lead,
        scratchCol,
        (ap - 0.28) / 0.32,
        isPouncer ? 2.0 : 1.85
      );
    }
    return;
  }

  // IDLE / WALK / BOUNDING RUN: eerie outstretched zombie reach (NOT tucked T-Rex boxer arms!)
  const idle1 = Math.sin(rig.breathPhase + 0.3) * 1.5;
  const idle2 = Math.sin(rig.breathPhase + 1.8) * 1.5;

  if (u.type === 'pouncer_dead') {
    const b = walkCycle * lerp(5.0, 7.2, run) * loco + idle1 * (1 - loco);
    const lift = Math.abs(walkCycle) * lerp(3.0, 4.6, run) * loco;
    const arms = smoothArmsPose(
      rig,
      {
        backHandX: sx + 17.5 - b * 0.65,
        backHandY: sy + 11.5 - lift * 0.6,
        frontHandX: sx + 22.0 + b * 0.85,
        frontHandY: sy + 5.0 - lift * 0.9,
      },
      18
    );
    ctx.strokeStyle = backBodyColor || bodyColor;
    drawIKArm(ctx, sx - 1, sy + 4, arms.backHandX, arms.backHandY, upperArm, foreArm, 1);
    ctx.strokeStyle = bodyColor;
    drawIKArm(ctx, sx + 1, sy + 2, arms.frontHandX, arms.frontHandY, upperArm, foreArm, 1);
    return;
  }

  // Classic Stick War outstretched shambling zombie arms reaching eagerly forward
  const r1 = walkCycle * 4.0 * loco + idle1 * (1 - loco);
  const r2 = -walkCycle * 3.4 * loco + idle2 * (1 - loco);
  const arms = smoothArmsPose(
    rig,
    {
      backHandX: sx + 19.5 + r2,
      backHandY: sy + 10.5 + r2 * 0.42,
      frontHandX: sx + 21.8 + r1,
      frontHandY: sy + 4.0 + r1 * 0.46,
    },
    15
  );
  ctx.strokeStyle = backBodyColor || bodyColor;
  drawIKArm(ctx, sx - 1, sy + 4, arms.backHandX, arms.backHandY, upperArm, foreArm, 1);
  ctx.strokeStyle = bodyColor;
  drawIKArm(ctx, sx + 1, sy + 2, arms.frontHandX, arms.frontHandY, upperArm, foreArm, 1);
}

