import { BattleUnit } from '../../types/game';
import { ASSETS, getLoadedImage } from '../../assets/AssetLoader';
import { WeaponsAndArmsArgs } from './types';
import { clamp, drawIKArm, smoothstep } from './kinematics';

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
  const startA = dir === 1 ? -0.92 : -0.58;
  const endA = startA + 1.48;
  for (let i = -1; i <= 1; i++) {
    const r = radius + i * (lineWidth * 1.9);
    const yOff = i * (lineWidth * 0.85);
    ctx.lineWidth = lineWidth * (i === 0 ? 1.15 : 0.78);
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
// CRAWLING DEAD (Smooth drop-to-crawl, alternating 2-arm drag, official wounds)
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
  const dropT =
    crawlDropP !== undefined
      ? clamp(crawlDropP, 0, 1)
      : u.crawlDropTimer && u.crawlDropTimer > 0
      ? clamp(1 - u.crawlDropTimer / 0.32, 0, 1)
      : 1;
  const k = smoothstep(dropT);
  const impactDip = dropT > 0.68 && dropT < 1 ? Math.sin(((dropT - 0.68) / 0.32) * Math.PI) * 2.2 : 0;

  const isMoving = u.state === 'move' || u.state === 'crawling';
  const isAttacking = u.state === 'attack';
  const phase = isMoving ? u.animTime * 8.4 + u.id : time * 2.0 + u.id;
  const pull1 = Math.sin(phase);
  const pull2 = Math.sin(phase + Math.PI);
  const lunge = Math.abs(Math.sin(phase)) * 2.4 * k;

  // Interpolate smoothly from hunched-standing collapse (k=0) to flat ground crawl (k=1)
  const hipX = -6 - 10 * k;
  const hipY = -20 + 15 * k;
  const shoulderX = 3 + 6 * k;
  const shoulderY = -36 + 26.5 * k - lunge * 0.32 + impactDip;
  const headX = shoulderX + 3.5 + 4.8 * k;
  const headY = shoulderY - 8.5 + 5.5 * k;
  const torsoAngle = Math.atan2(shoulderY - hipY, shoulderX - hipX) + Math.PI * 0.5;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Far pulling / clawing arm (behind torso)
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 5.4;
  if (isAttacking) {
    const ap = u.attackAnimProgress;
    const clawRise =
      ap < 0.30
        ? -14 * smoothstep(ap / 0.30)
        : ap < 0.50
        ? -14 + 22 * ((ap - 0.30) / 0.20)
        : 8 * (1 - (ap - 0.50) / 0.50);
    drawIKArm(ctx, shoulderX - 1, shoulderY + 0.5, shoulderX + 15, shoulderY + 4 + clawRise * 0.65, 12, 11, -1);
  } else {
    const h2x = shoulderX + 4 + pull2 * 9.5 * k;
    const h2y = -2.6 - Math.max(0, pull2) * 6.5 * k;
    drawIKArm(ctx, shoulderX - 2, shoulderY + 0.5, h2x, h2y, 12, 11, -1);
  }

  // Hunched low torso (tapers cleanly at torn waist — zero hand-drawn stick spine)
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 7.6;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.quadraticCurveTo(
    (hipX + shoulderX) * 0.5,
    (hipY + shoulderY) * 0.5 - 3.6 - lunge * 0.25,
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
      ap < 0.30
        ? -16 * smoothstep(ap / 0.30)
        : ap < 0.50
        ? -16 + 25 * ((ap - 0.30) / 0.20)
        : 9 * (1 - (ap - 0.50) / 0.50);
    drawIKArm(
      ctx,
      shoulderX,
      shoulderY + 1,
      shoulderX + 16 + (ap >= 0.30 && ap <= 0.56 ? 4 : 0),
      shoulderY + 3 + swipe * 0.65,
      12,
      11,
      -1
    );
    if (ap >= 0.32 && ap <= 0.60) {
      drawClawScratchSmear(
        ctx,
        shoulderX + 14,
        shoulderY + 2,
        13,
        lead,
        getZombieScratchColor(u.type, 0.52),
        (ap - 0.32) / 0.28,
        1.7
      );
    }
  } else {
    const h1x = shoulderX + 5 + pull1 * 9.8 * k;
    const h1y = -2.6 - Math.max(0, pull1) * 7.0 * k;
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
  const flutter = Math.sin(time * 5.0) * 0.045 + walkCycle * 0.04 - summonFlare * 0.16;
  const dh = 31 + summonFlare * 3;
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
  const { u, sx, sy, walkCycle, upperArm, foreArm, armW } = args;
  const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
  const w = Math.max(armW, 9.0);
  const ua = Math.max(upperArm, 17.5);
  const fa = Math.max(foreArm, 17.0);
  const scratchCol = getZombieScratchColor('giant_dead', 0.48);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = w;

  if (u.state === 'attack') {
    const isOverheadSlam = u.attackVariant % 2 === 0;
    if (isOverheadSlam) {
      // Variant 0: Heavy bare-handed double-arm overhead smash (windup 0..0.38, slam 0.38..0.62, hold 0.62..0.74)
      let reachX: number;
      let reachY: number;
      if (ap < 0.38) {
        const t = smoothstep(ap / 0.38);
        reachX = sx + 14 - 16 * t;
        reachY = sy + 2 - 26 * t;
      } else if (ap < 0.62) {
        const t = (ap - 0.38) / 0.24;
        const accel = t * t;
        reachX = sx - 2 + 24 * accel;
        reachY = sy - 24 + 52 * accel;
      } else if (ap < 0.74) {
        const shudder = Math.sin((ap - 0.62) * 70) * 1.4;
        reachX = sx + 22;
        reachY = sy + 28 + shudder;
      } else {
        const t = smoothstep((ap - 0.74) / 0.26);
        reachX = sx + 22 - 4 * t;
        reachY = sy + 28 - 24 * t;
      }

      // Ground impact dust/ichor ring synced to bare-hand touchdown (0.59..0.88)
      if (ap >= 0.59 && ap <= 0.88) {
        const gt = (ap - 0.59) / 0.29;
        ctx.save();
        ctx.strokeStyle = `rgba(54, 128, 62, ${Math.max(0, 0.72 * (1 - gt))})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(sx + 28, -2, 10 + gt * 32, 3.2 + gt * 7.2, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.lineWidth = w;
      drawIKArm(ctx, sx - 2, sy + 2, reachX - 5, reachY - 2, ua, fa, 1);
      drawIKArm(ctx, sx + 2, sy + 3, reachX + 2, reachY, ua, fa, 1);
      if (ap >= 0.40 && ap <= 0.66) {
        drawClawScratchSmear(ctx, sx + 14, sy + 4, 24, 1, scratchCol, (ap - 0.40) / 0.26, 2.8);
      }
      return;
    }

    // Variant 1: Lumbering single-arm diagonal claw swipe (synced to hitFrame = 0.62)
    const lunge =
      ap < 0.36
        ? -10 * smoothstep(ap / 0.36)
        : ap < 0.62
        ? -10 + 36 * ((ap - 0.36) / 0.26)
        : 26 * (1 - smoothstep((ap - 0.62) / 0.38));
    const swipeY =
      ap < 0.36
        ? -16 * smoothstep(ap / 0.36)
        : ap < 0.62
        ? -16 + 34 * ((ap - 0.36) / 0.26)
        : 18 * (1 - smoothstep((ap - 0.62) / 0.38));

    drawIKArm(ctx, sx - 2, sy + 3, sx + 10 - lunge * 0.2, sy + 14, ua, fa, 1);
    drawIKArm(ctx, sx + 2, sy + 2, sx + 16 + lunge, sy - 1 + swipeY, ua, fa, 1);
    if (ap >= 0.38 && ap <= 0.68) {
      drawClawScratchSmear(ctx, sx + 18, sy + 4, 23, -1, scratchCol, (ap - 0.38) / 0.30, 2.8);
    }
    return;
  }

  // Idle / Walk: heavy hunched shambling forward reach synced to walkCycle
  const sway1 = walkCycle * 4.2;
  const sway2 = -walkCycle * 3.6;
  drawIKArm(ctx, sx - 2, sy + 3, sx + 20 + sway2, sy + 9 - Math.abs(walkCycle) * 1.4, ua, fa, 1);
  drawIKArm(ctx, sx + 2, sy + 2, sx + 23 + sway1, sy + 1 + sway1 * 0.25, ua, fa, 1);
}

// ============================================================================
// SPEARTON DEAD & GIANT SPEARTON DEAD (Low-hanging wooden shield + claw arc)
// ============================================================================

export function drawSpeartonDeadArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const { u, sx, sy, walkCycle, upperArm, foreArm, isGiantClass } = args;
  const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
  const sc = isGiantClass ? 10.2 / 7.6 : 1.0; // Proportional scaling for Giant Spearton Dead
  const recoilP = (u.shieldRecoilTimer || 0) > 0 ? clamp((u.shieldRecoilTimer || 0) / 0.16, 0, 1) : 0;
  const recoilX = -4.6 * recoilP * sc;
  const recoilY = -1.4 * recoilP * sc;
  const scratchCol = getZombieScratchColor(u.type, 0.45);
  const hitP = isGiantClass ? 0.62 : 0.50; // Synced to engine-fixer getUnitAttackHitFrame!

  const isAttacking = u.state === 'attack';
  const isShieldShove = isAttacking && u.attackVariant % 2 === 1;

  // Back / lead clawing arm (diagonal vertical claw rake, NOT rigid horizontal slide)
  if (isAttacking && !isShieldShove) {
    const wEnd = hitP - 0.22;
    const reachX =
      ap < wEnd
        ? -8 * smoothstep(ap / wEnd)
        : ap < hitP
        ? -8 + 20 * ((ap - wEnd) / 0.22)
        : 12 * (1 - smoothstep((ap - hitP) / (1 - hitP)));
    const swipeY =
      ap < wEnd
        ? -14 * smoothstep(ap / wEnd)
        : ap < hitP
        ? -14 + 28 * ((ap - wEnd) / 0.22)
        : 14 * (1 - smoothstep((ap - hitP) / (1 - hitP)));
    drawIKArm(
      ctx,
      sx,
      sy + 2,
      sx + (19 + reachX) * sc,
      sy + (-2 + swipeY) * sc,
      upperArm,
      foreArm,
      1
    );
    if (ap >= wEnd + 0.02 && ap <= hitP + 0.08) {
      drawClawScratchSmear(
        ctx,
        sx + 16 * sc,
        sy + 2 * sc,
        15 * sc,
        1,
        scratchCol,
        (ap - (wEnd + 0.02)) / 0.28,
        2.0 * sc
      );
    }
  } else if (isShieldShove) {
    const backPull = Math.sin(ap * Math.PI) * 5 * sc;
    drawIKArm(ctx, sx, sy + 2, sx + 18 * sc - backPull, sy - 4 * sc, upperArm, foreArm, 1);
  } else {
    drawIKArm(
      ctx,
      sx,
      sy + 2,
      sx + (21 + walkCycle * 3.2) * sc,
      sy + (-2 + Math.sin(walkCycle * Math.PI * 0.5) * 2.2) * sc,
      upperArm,
      foreArm,
      1
    );
  }

  // Front shield arm hangs LOW below helm so face stays completely visible (SW:L spec!)
  const wShoveEnd = hitP - 0.22;
  const shoveX = isShieldShove
    ? ap < wShoveEnd
      ? -4 * smoothstep(ap / wShoveEnd)
      : ap < hitP
      ? -4 + 17 * ((ap - wShoveEnd) / 0.22)
      : 13 * (1 - smoothstep((ap - hitP) / (1 - hitP)))
    : 0;
  const shX = sx + (2 + walkCycle * 2.4 + shoveX) * sc + recoilX;
  const shY = sy + (17 + Math.abs(walkCycle) * 1.4 - shoveX * 0.22) * sc + recoilY;
  drawIKArm(ctx, sx - 2, sy + 3, shX - 2 * sc, shY - 2 * sc, upperArm, foreArm, 1);
  drawSpeartonDeadShield(ctx, shX, shY, sc, recoilP * -0.18 + (shoveX > 4 ? 0.1 : 0));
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
  const { u, sx, sy, walkCycle, isSummoning, summonP, time, upperArm, foreArm } = args;
  if (u.type !== 'deadkai') return;

  const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
  const summonArc = isSummoning ? Math.sin(clamp(summonP, 0, 1) * Math.PI) : 0;

  let handX = sx + 13 + walkCycle * 2.8;
  let handY = sy + 4 + Math.abs(walkCycle) * 1.2;
  let scytheAngle = -0.06 + walkCycle * 0.055; // gently forward upright during walk/idle
  let backHandX = sx + 10 + walkCycle * 2.0;
  let backHandY = sy + 14;

  if (isSummoning) {
    // Kneeling ritual: raise both arms high overhead, tilting scythe dramatically backward!
    handX = sx + 10 + summonArc * 3;
    handY = sy + 2 - summonArc * 19;
    scytheAngle = -0.58 * summonArc;
    backHandX = sx - 4 - summonArc * 5;
    backHandY = sy + 4 - summonArc * 20;
  } else if (u.state === 'attack') {
    // Reaper cast: pull scythe high back (0..0.34), sweep forward (0.34..0.60), hold (0.60..0.72), recover
    if (ap < 0.34) {
      const t = smoothstep(ap / 0.34);
      handX = sx + 13 - 5 * t;
      handY = sy + 4 - 16 * t;
      scytheAngle = -0.06 - 0.44 * t;
      backHandX = sx + 10 - 6 * t;
      backHandY = sy + 14 - 10 * t;
    } else if (ap < 0.60) {
      const t = (ap - 0.34) / 0.26;
      const accel = smoothstep(t);
      handX = sx + 8 + 16 * accel;
      handY = sy - 12 + 16 * accel;
      scytheAngle = -0.50 + 1.04 * accel;
      backHandX = sx + 4 - 7 * accel;
      backHandY = sy + 4 + 8 * accel;
    } else if (ap < 0.72) {
      handX = sx + 24;
      handY = sy + 4;
      scytheAngle = 0.54;
      backHandX = sx - 3;
      backHandY = sy + 12;
    } else {
      const t = smoothstep((ap - 0.72) / 0.28);
      handX = sx + 24 - 11 * t;
      handY = sy + 4;
      scytheAngle = 0.54 - 0.60 * t;
      backHandX = sx - 3 + 13 * t;
      backHandY = sy + 12 + 2 * t;
    }
  }

  // Back support / ritual arm
  drawIKArm(ctx, sx - 2, sy + 3, backHandX, backHandY, upperArm, foreArm, 1);

  // Official extracted Deadkai bone/gold scythe (`eq_deadkai_scythe.png`, 141×156):
  // Measured PIL shaft center at y=0.50 is x=0.121; shaft tilts +0.172 rad CW natively.
  const dkScytheImg = getLoadedImage(ASSETS.equip.deadkaiScythe);
  if (dkScytheImg) {
    const sh = 62;
    const sw = sh * (dkScytheImg.naturalWidth / dkScytheImg.naturalHeight);
    const gripX = sw * 0.121;
    const gripY = sh * 0.50;
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(scytheAngle - 0.172);
    ctx.drawImage(dkScytheImg, -gripX, -gripY, sw, sh);

    // Soft radial necromantic bloom at scythe blade collar during summon / cast (NO flat stroked ring!)
    if (isSummoning || (u.state === 'attack' && ap >= 0.18 && ap <= 0.74)) {
      const pulse = isSummoning
        ? summonArc
        : Math.sin(((ap - 0.18) / 0.56) * Math.PI);
      const bx = sw * 0.08;
      const by = -sh * 0.30;
      const rad = (13 + Math.sin(time * 16) * 2.5) * Math.max(0.45, pulse);
      const bloom = ctx.createRadialGradient(bx, by, 1, bx, by, rad);
      bloom.addColorStop(0, `rgba(244, 214, 255, ${(0.82 * pulse).toFixed(3)})`);
      bloom.addColorStop(0.42, `rgba(176, 82, 255, ${(0.56 * pulse).toFixed(3)})`);
      bloom.addColorStop(1, 'rgba(92, 24, 160, 0)');
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Front hand gripping scythe shaft directly at (handX, handY)
  drawIKArm(ctx, sx, sy + 2, handX, handY, upperArm, foreArm, 1);
}

// ============================================================================
// BASIC DEADS (Dead, Riser Dead, Toxic Dead, Pouncer Dead; routes giant_dead safely)
// ============================================================================

export function drawBasicDeadArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const { u, sx, sy, walkCycle, upperArm, foreArm, landingP = 0 } = args;

  // Safety fallback if drawUnit.ts routes giant_dead here before calling drawGiantDeadArms directly
  if (u.type === 'giant_dead') {
    drawGiantDeadArms(ctx, args);
    return;
  }

  const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
  const scratchCol = getZombieScratchColor(u.type, 0.48);

  // RISER DEAD: alternating claw-and-hoist climb emerging out of dirt mound
  if (u.state === 'rising') {
    const rp = clamp(u.riseProgress, 0, 1);
    if (rp < 0.45) {
      // Phase 1: clawing skyward/forward breaking through the turf
      const t = rp / 0.45;
      const alt = Math.sin(t * Math.PI * 3.0) * 5;
      drawIKArm(ctx, sx - 1, sy + 2, sx + 10 + alt * 0.5, sy - 14 - t * 4 - alt, upperArm, foreArm, -1);
      drawIKArm(ctx, sx + 1, sy + 3, sx + 15 - alt * 0.4, sy - 10 - t * 5 + alt, upperArm, foreArm, 1);
    } else if (rp < 0.85) {
      // Phase 2: planting both hands firmly on mound rim to hoist torso up
      const braceY = -4 - rp * 4;
      drawIKArm(ctx, sx, sy + 2, sx + 13, braceY, upperArm, foreArm, -1);
      drawIKArm(ctx, sx - 2, sy + 3, sx - 9, braceY + 1, upperArm, foreArm, 1);
    } else {
      // Phase 3: pulling hands up into shambling zombie lunge
      const t = smoothstep((rp - 0.85) / 0.15);
      drawIKArm(ctx, sx, sy + 2, sx + 13 + 7 * t, (-7.4) * (1 - t) + (sy - 1) * t, upperArm, foreArm, -1);
      drawIKArm(ctx, sx - 2, sy + 3, sx - 9 + 26 * t, (-6.4) * (1 - t) + (sy + 6) * t, upperArm, foreArm, 1);
    }
    return;
  }

  // POUNCER / RISER DEAD: explosive midair frog-stretch pounce lunge!
  if (u.state === 'pouncing') {
    drawIKArm(ctx, sx - 1, sy + 2, sx + 24, sy - 7, upperArm, foreArm, 1);
    drawIKArm(ctx, sx + 1, sy + 5, sx + 18, sy + 5, upperArm, foreArm, 1);
    if (u.jumpZ > 8) {
      ctx.save();
      ctx.strokeStyle = scratchCol;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha *= 0.45;
      ctx.beginPath();
      ctx.moveTo(sx + 6, sy - 8);
      ctx.lineTo(sx - 12, sy - 11);
      ctx.moveTo(sx + 4, sy + 4);
      ctx.lineTo(sx - 14, sy + 6);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  // POUNCER DEAD landing crouch recovery (brief low ground brace after touchdown)
  if (landingP > 0 && u.state !== 'attack') {
    const brace = Math.sin(clamp(landingP, 0, 1) * Math.PI);
    drawIKArm(ctx, sx, sy + 2, sx + 16, sy + 11 * brace + 3, upperArm, foreArm, -1);
    drawIKArm(ctx, sx - 1, sy + 4, sx + 10, sy + 14 * brace + 5, upperArm, foreArm, 1);
    return;
  }

  // TOXIC DEAD ATTACK: reach into rotting chest -> draw back -> hurl toxic flesh chunk at ap = 0.44!
  if (u.type === 'toxic_dead' && u.state === 'attack') {
    if (ap < 0.34) {
      // Phase 1: reach into own chest cavity to tear out rotting flesh chunk
      const t = smoothstep(ap / 0.34);
      const cx = sx + 10 - t * 8;
      const cy = sy + 2 + t * 8;
      drawIKArm(ctx, sx - 1, sy + 4, sx + 11, sy + 6 + t * 3, upperArm, foreArm, 1);
      drawIKArm(ctx, sx + 1, sy + 2, cx, cy, upperArm, foreArm, 1);
      if (t > 0.55) {
        drawToxicFleshChunk(ctx, cx + 1, cy, -0.3, 0.72 + (t - 0.55) * 0.45);
      }
    } else if (ap < 0.44) {
      // Phase 2: wind arm high-back behind shoulder holding toxic flesh chunk
      const t = smoothstep((ap - 0.34) / 0.10);
      const hx = sx + 2 - t * 11;
      const hy = sy + 10 - t * 21;
      drawIKArm(ctx, sx - 1, sy + 4, sx + 11 + t * 4, sy + 9 - t * 2, upperArm, foreArm, 1);
      drawIKArm(ctx, sx + 1, sy + 2, hx, hy, upperArm, foreArm, 1);
      drawToxicFleshChunk(ctx, hx, hy - 2, -0.6 - t * 0.4, 0.96);
    } else {
      // Phase 3 & 4: whip arm forward-down releasing projectile at ap=0.44 -> follow-through -> recover
      const releaseT = clamp((ap - 0.44) / 0.56, 0, 1);
      const whip = Math.sin(releaseT * Math.PI);
      const hx = sx - 9 + Math.min(1, releaseT * 2.5) * 30;
      const hy = sy - 11 + releaseT * 14 - whip * 3;
      drawIKArm(ctx, sx - 1, sy + 4, sx + 15 - whip * 22, sy + 7 + whip * 5, upperArm, foreArm, -1);
      drawIKArm(ctx, sx + 1, sy + 2, hx, hy, upperArm, foreArm, 1);
      if (ap <= 0.62) {
        // Brief toxic ooze flick trail from hand (zero giant neon circle!)
        const tp = (ap - 0.44) / 0.18;
        ctx.save();
        ctx.strokeStyle = `rgba(111, 217, 46, ${(0.58 * (1 - tp)).toFixed(3)})`;
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(sx + 8, sy + 1, 14 + tp * 4, -1.05, -0.25);
        ctx.stroke();
        ctx.restore();
      }
    }
    return;
  }

  // STANDARD ZOMBIE CLAW SWIPE (Dead, Riser Dead, Pouncer Dead — peaks right at ap = 0.48!)
  if (u.state === 'attack') {
    const lead: 1 | -1 = u.attackVariant % 2 === 0 ? 1 : -1;
    const swipeY =
      ap < 0.28
        ? -13 * smoothstep(ap / 0.28)
        : ap < 0.50
        ? -13 + 26 * ((ap - 0.28) / 0.22)
        : 13 * (1 - smoothstep((ap - 0.50) / 0.50));
    const reachX =
      ap < 0.28
        ? -3 * (ap / 0.28)
        : ap < 0.52
        ? -3 + 12 * ((ap - 0.28) / 0.24)
        : 9 * (1 - smoothstep((ap - 0.52) / 0.48));
    const topY = lead === 1 ? swipeY : -swipeY * 0.42;
    const botY = lead === 1 ? -swipeY * 0.42 : swipeY;
    drawIKArm(ctx, sx - 1, sy + 5, sx + 15 + reachX * 0.78, sy + 5 + botY, upperArm, foreArm, 1);
    drawIKArm(ctx, sx + 1, sy + 2, sx + 18 + reachX, sy - 2 + topY, upperArm, foreArm, 1);
    if (ap >= 0.30 && ap <= 0.60) {
      drawClawScratchSmear(
        ctx,
        sx + 14,
        sy + 2,
        15,
        lead,
        scratchCol,
        (ap - 0.30) / 0.30,
        1.85
      );
    }
    return;
  }

  // IDLE / WALK: synced directly to walkCycle (zero desync during slow/stun/freeze!)
  if (u.type === 'pouncer_dead') {
    // Deep frog-like crouched bounding run arms
    const b = u.state === 'move' ? walkCycle * 6.2 : Math.sin(u.animTime * 4.5 + u.id) * 1.4;
    const lift = u.state === 'move' ? Math.abs(walkCycle) * 4.0 : 0;
    drawIKArm(ctx, sx - 1, sy + 4, sx + 15 - b * 0.7, sy + 8 - lift * 0.6, upperArm, foreArm, -1);
    drawIKArm(ctx, sx + 1, sy + 2, sx + 20 + b, sy + 1 - lift, upperArm, foreArm, 1);
    return;
  }

  const r1 = u.state === 'move' ? walkCycle * 3.6 : Math.sin(u.animTime * 3.4 + u.id) * 1.4;
  const r2 = u.state === 'move' ? -walkCycle * 3.1 : Math.sin(u.animTime * 3.4 + u.id + 1.4) * 1.4;
  drawIKArm(ctx, sx - 1, sy + 5, sx + 16 + r2, sy + 6 + r2 * 0.35, upperArm, foreArm, 1);
  drawIKArm(ctx, sx + 1, sy + 2, sx + 18 + r1, sy - 2 + r1 * 0.4, upperArm, foreArm, 1);
}
