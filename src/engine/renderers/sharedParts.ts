import { BattleUnit, DeathKind, SkinId } from '../../types/game';
import { ASSETS, getLoadedImage } from '../../assets/AssetLoader';
import { getUnitBloodColor } from '../Combat';
import {
  clamp,
  drawCurvedSpine,
  drawIKArm,
  drawIKLeg,
  easeInQuad,
  easeOutCubic,
  lerp,
  smoothstep,
} from './kinematics';
import { getUnitRig, SkeletonPose } from './poseRig';
import { drawStuckBodyArrows } from './vfx';
import {
  drawArchidonQuiver,
  drawMagikillElderRobe,
  drawMericClericRobe,
  drawMinerGroundSack,
} from './orderUnits';
import { drawStoneGiantShield } from './giantBossUnits';
import { drawDeadkaiMantle, drawSpeartonDeadShield } from './zombieUnits';

// ============================================================================
// BALLISTIC & REALISTIC DEATH VFX HELPERS
// ============================================================================

interface BounceArcResult {
  x: number;
  y: number;
  rot: number;
  bounced: boolean;
  settled: boolean;
  firstBounceT: number;
}

/**
 * Deterministic multi-bounce ballistic trajectory for severed heads, popped helmets,
 * cleaved upper torsos, and ejected riders. Canvas coords (+y down, floorY <= 0).
 */
function simulateBounceArc(
  t: number,
  x0: number,
  y0: number,
  vx: number,
  vyUp: number,
  g: number,
  floorY: number,
  spinSpeed: number,
  bounce1 = 0.44,
  bounce2 = 0.48
): BounceArcResult {
  const ct = Math.max(0, t);
  const h0 = Math.max(0, floorY - y0);
  const disc = Math.max(0, vyUp * vyUp + 2 * g * h0);
  const sqrtDisc = Math.sqrt(disc);
  const t1 = (vyUp + sqrtDisc) / g;

  if (ct <= t1) {
    const h = h0 + vyUp * ct - 0.5 * g * ct * ct;
    return {
      x: x0 + vx * ct,
      y: floorY - Math.max(0, h),
      rot: spinSpeed * ct,
      bounced: false,
      settled: false,
      firstBounceT: t1,
    };
  }

  const x1 = x0 + vx * t1;
  const r1 = spinSpeed * t1;
  const vImp1 = sqrtDisc;
  const v1 = vImp1 * bounce1;
  const vx1 = vx * 0.62;
  const spin1 = spinSpeed * 0.66;
  const t2 = (2 * v1) / g;
  const dt1 = ct - t1;

  if (dt1 <= t2) {
    const h = v1 * dt1 - 0.5 * g * dt1 * dt1;
    return {
      x: x1 + vx1 * dt1,
      y: floorY - Math.max(0, h),
      rot: r1 + spin1 * dt1,
      bounced: true,
      settled: false,
      firstBounceT: t1,
    };
  }

  const x2 = x1 + vx1 * t2;
  const r2 = r1 + spin1 * t2;
  const v2 = v1 * bounce2;
  const vx2 = vx1 * 0.52;
  const spin2 = spin1 * 0.55;
  const t3 = (2 * v2) / g;
  const dt2 = dt1 - t2;

  if (dt2 <= t3) {
    const h = v2 * dt2 - 0.5 * g * dt2 * dt2;
    return {
      x: x2 + vx2 * dt2,
      y: floorY - Math.max(0, h),
      rot: r2 + spin2 * dt2,
      bounced: true,
      settled: false,
      firstBounceT: t1,
    };
  }

  // Final roll-out decelerating gently on turf
  const x3 = x2 + vx2 * t3;
  const r3 = r2 + spin2 * t3;
  const rollDur = 0.36;
  const rollP = easeOutCubic(clamp((dt2 - t3) / rollDur, 0, 1));
  const rollDist = vx2 * 0.22 * rollP;
  return {
    x: x3 + rollDist,
    y: floorY,
    rot: r3 + (rollDist / Math.max(4, Math.abs(floorY))) * 0.85,
    bounced: true,
    settled: dt2 - t3 >= rollDur,
    firstBounceT: t1,
  };
}

function getDeathStartPose(u: BattleUnit, isGiantClass: boolean): SkeletonPose {
  const rig = getUnitRig(u);
  if (rig && rig.deathCaptured) {
    return rig.deathSnap;
  }
  const hipY = isGiantClass ? -33.6 : -31.8;
  const torsoLen = isGiantClass ? 24.5 : 23.0;
  const shY = hipY - torsoLen;
  const headR = isGiantClass ? 10.2 : 7.6;
  const neckLen = headR + 3.0;
  return {
    hipX: -1.0,
    hipY,
    shoulderX: 1.8,
    shoulderY: shY,
    headX: 2.6,
    headY: shY - neckLen,
    headRot: 0,
    spineArch: isGiantClass ? 2.5 : 1.4,
    backFootX: -7.5,
    backFootY: -2.8,
    backFootAngle: 0,
    frontFootX: 7.0,
    frontFootY: -2.8,
    frontFootAngle: 0,
    torsoLen,
    torsoAngle: 0.12,
    neckLen,
    neckAngle: 0.08,
  };
}

/** Bright brief razor-slash line right along a decapitation or cleave cut plane. */
function drawLethalSlashFlash(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  angle: number,
  length: number,
  elapsed: number,
  tint = '#fff5d4'
): void {
  if (elapsed < 0 || elapsed > 0.22) return;
  const p = elapsed / 0.22;
  const fade = (1 - p) * (1 - p);
  const half = length * (0.65 + p * 0.55);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.globalAlpha *= fade * 0.95;
  ctx.strokeStyle = tint;
  ctx.lineWidth = 3.2 * (1 - p * 0.65);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-half, 0);
  ctx.lineTo(half, 0);
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4 * (1 - p * 0.65);
  ctx.beginPath();
  ctx.moveTo(-half * 0.72, 0);
  ctx.lineTo(half * 0.72, 0);
  ctx.stroke();
  ctx.restore();
}

/** Pulsing pressurized arterial blood fountain spraying from a severed neck/waist/exit wound. */
function drawArterialSpray(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  baseAngle: number,
  elapsed: number,
  duration: number,
  bloodColor: string,
  intensity = 1.0,
  seed = 0
): void {
  if (elapsed < 0 || elapsed > duration) return;
  const lifeP = clamp(elapsed / duration, 0, 1);
  const pressure = (1 - lifeP) * (0.48 + 0.52 * Math.abs(Math.sin(elapsed * 20 + seed)));
  if (pressure <= 0.04) return;

  ctx.save();
  ctx.fillStyle = bloodColor;
  ctx.strokeStyle = bloodColor;
  ctx.lineCap = 'round';

  // Continuous pulsing jet arc
  const jetLen = (24 + pressure * 24) * intensity;
  const jx = Math.cos(baseAngle) * jetLen;
  const jy = Math.sin(baseAngle) * jetLen;
  ctx.globalAlpha *= clamp(pressure * 0.85, 0, 0.85);
  ctx.lineWidth = (2.6 + pressure * 2.0) * intensity;
  ctx.beginPath();
  ctx.moveTo(ox, oy);
  ctx.quadraticCurveTo(ox + jx * 0.55, oy + jy * 0.55 - 4 * intensity, ox + jx, oy + jy + 12 * intensity);
  ctx.stroke();

  // Streaming airborne crimson droplets along ballistic jet
  for (let i = 0; i < 6; i++) {
    const dt = ((elapsed * 2.9 + i * 0.17 + seed * 0.11) % 0.42) / 0.42;
    const spread = ((i % 3) - 1) * 0.24;
    const spd = (58 + (i % 4) * 18) * intensity * (0.45 + 0.55 * (1 - lifeP));
    const a = baseAngle + spread;
    const px = ox + Math.cos(a) * spd * dt;
    const py = oy + Math.sin(a) * spd * dt + 190 * dt * dt * 0.5;
    if (py > -1) continue;
    const r = (2.2 - dt * 1.1) * intensity * (0.5 + 0.5 * pressure);
    ctx.globalAlpha = clamp((1 - dt) * (1 - lifeP * 0.7) * 0.9, 0, 0.9);
    ctx.beginPath();
    ctx.ellipse(px, py, r * 1.55, r * 0.75, Math.atan2(Math.sin(a) * spd + 190 * dt, Math.cos(a) * spd), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Embedded spear/javelin pinning a skewered corpse firmly into the battlefield turf. */
function drawEmbeddedPinningSpear(
  ctx: CanvasRenderingContext2D,
  chestX: number,
  chestY: number,
  dir: 1 | -1,
  u: BattleUnit,
  vibration: number
): void {
  const spearUrl =
    u.deathWeaponType === 'native_spearman' ? ASSETS.equip.nativeSpear : ASSETS.equip.speartonSpear;
  const img = getLoadedImage(spearUrl);
  // Shaft enters chest from upper-front (-dir) and plunges diagonally down into dirt (+dir, y=0)
  const angle = (dir === -1 ? 0.58 : -0.58) + vibration;
  ctx.save();
  ctx.translate(chestX, chestY);
  ctx.rotate(angle);
  if (img) {
    const sh = 66;
    const sw = sh * (img.naturalWidth / Math.max(1, img.naturalHeight));
    // Flip so spearhead points down into the ground
    ctx.scale(1, -1);
    ctx.drawImage(img, -sw * 0.5, -sh * 0.52, sw, sh);
  } else {
    ctx.strokeStyle = '#6c451d';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(0, 20);
    ctx.stroke();
    ctx.fillStyle = '#c8d2dc';
    ctx.beginPath();
    ctx.moveTo(-3.8, 16);
    ctx.lineTo(0, 28);
    ctx.lineTo(3.8, 16);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawDroppedUnitClub(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  visualSkin: SkinId,
  x: number,
  y: number,
  rot: number
): void {
  const clubUrl =
    u.type === 'kai_rider'
      ? ASSETS.equip.kaiTree
      : u.type === 'griffon'
      ? ASSETS.equip.griffonClub
      : u.type === 'final_boss'
      ? ASSETS.equip.finalBossClub
      : u.type === 'giant'
      ? visualSkin === 'classic'
        ? ASSETS.equip.giantClub
        : ASSETS.skinGiantClubs[visualSkin]
      : undefined;
  const img = clubUrl ? getLoadedImage(clubUrl) : null;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  if (img) {
    const ch = u.type === 'kai_rider' ? 42 : 38;
    const cw = ch * (img.naturalWidth / Math.max(1, img.naturalHeight));
    ctx.drawImage(img, -cw * 0.5, -ch * 0.5, cw, ch);
  }
  ctx.restore();
}

function drawRestingUnitWeapon(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  visualSkin: SkinId,
  x: number,
  y: number,
  rot: number
): void {
  const eq = ASSETS.equip;
  let url: string | undefined;
  let h = 34;
  if (u.type === 'swordwrath' || u.type === 'elite_swordwrath') {
    url =
      visualSkin !== 'classic'
        ? ASSETS.skinSwords[visualSkin]
        : u.weaponTier >= 3
        ? eq.classicSwordT3
        : u.weaponTier === 2
        ? eq.classicSwordT2
        : u.weaponTier === 1
        ? eq.classicSwordT1
        : eq.classicSwordT0;
    h = 34;
  } else if (u.type === 'spearton' || u.type === 'elite_spearton' || u.type === 'golden_spearton') {
    if (u.hasSpear) {
      url =
        u.type === 'golden_spearton'
          ? eq.goldSpeartonSpear
          : visualSkin !== 'classic'
          ? ASSETS.skinSpSpears[visualSkin]
          : eq.speartonSpear;
      h = 56;
    }
  } else if (u.type === 'magikill') {
    url = visualSkin !== 'classic' ? ASSETS.skinMkStaffs[visualSkin] : eq.magikillStaff;
    h = 46;
  } else if (u.type === 'miner') {
    url = visualSkin !== 'classic' ? ASSETS.skinPicks[visualSkin] : u.weaponTier >= 3 ? eq.classicPickT3 : undefined;
    h = 28;
  } else if (u.type === 'minion') {
    url = eq.minionBlade;
    h = 28;
  } else if (u.type === 'deadkai') {
    url = eq.deadkaiScythe;
    h = 46;
  } else if (u.type === 'native_spearman') {
    url = eq.nativeSpear;
    h = 50;
  }

  const img = url ? getLoadedImage(url) : null;
  if (img) {
    const w = h * (img.naturalWidth / Math.max(1, img.naturalHeight));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.drawImage(img, -w * 0.5, -h * 0.5, w, h);
    ctx.restore();
    return;
  }

  // Clean vector fallbacks for weapons without resting PNGs (Archidon bow, Clubman club, Classic Miner pick, Meric staff)
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon') {
    ctx.strokeStyle = u.type === 'golden_archidon' ? '#e5b93b' : '#5e3c1b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 12, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(235, 228, 210, 0.72)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(3, -11.5);
    ctx.lineTo(3, 11.5);
    ctx.stroke();
  } else if (u.type === 'clubman') {
    ctx.strokeStyle = '#5c3c1e';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(0, 11);
    ctx.lineTo(0, -10);
    ctx.stroke();
    ctx.fillStyle = '#4a2f15';
    ctx.beginPath();
    ctx.ellipse(0, -10, 4.2, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (u.type === 'miner') {
    ctx.strokeStyle = '#634121';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, 11);
    ctx.lineTo(0, -9);
    ctx.stroke();
    ctx.strokeStyle = '#7e8792';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(-8, -7);
    ctx.quadraticCurveTo(0, -11, 8, -7);
    ctx.stroke();
  } else if (u.type === 'meric') {
    ctx.strokeStyle = '#c8a653';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 16);
    ctx.lineTo(0, -14);
    ctx.stroke();
    ctx.fillStyle = '#8ef0c0';
    ctx.beginPath();
    ctx.arc(0, -16, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawDroppedSpeartonShield(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  visualSkin: SkinId,
  x: number,
  y: number,
  rot: number
): void {
  if (
    u.type !== 'spearton' &&
    u.type !== 'elite_spearton' &&
    u.type !== 'golden_spearton' &&
    u.type !== 'native_spearman'
  ) {
    return;
  }
  const shTier = u.shieldTier ?? u.armorTier;
  const shieldUrl =
    u.type === 'golden_spearton'
      ? ASSETS.equip.goldSpeartonShield
      : visualSkin !== 'classic'
      ? ASSETS.skinSpShields[visualSkin]
      : shTier >= 1
      ? ASSETS.equip.speartonShield
      : undefined;
  const sImg = shieldUrl ? getLoadedImage(shieldUrl) : null;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1, 0.56); // foreshortened lying flat on turf
  if (sImg) {
    ctx.drawImage(sImg, -12, -13, 24, 26);
  } else {
    ctx.fillStyle = u.type === 'golden_spearton' ? '#e6ba2e' : '#703d0c';
    ctx.strokeStyle = '#2a1808';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Realistic dark-crimson / ichor seep tucked beneath a fallen unit. */
function drawSubtleBloodPool(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  progress: number,
  alphaMax = 0.48
): void {
  const p = clamp(progress, 0, 1);
  if (p <= 0.01) return;
  const curRx = rx * (0.32 + 0.68 * smoothstep(p));
  const curRy = ry * (0.32 + 0.68 * smoothstep(p));
  ctx.save();
  ctx.globalAlpha *= alphaMax * smoothstep(clamp(p * 1.4, 0, 1));
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, curRx, curRy, 0.04, 0, Math.PI * 2);
  ctx.ellipse(x + curRx * 0.45, y + curRy * 0.18, curRx * 0.46, curRy * 0.48, -0.1, 0, Math.PI * 2);
  ctx.ellipse(x - curRx * 0.42, y - curRy * 0.14, curRx * 0.38, curRy * 0.42, 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Soft expanding dust puff when a falling body, severed head, or knee strikes the turf. */
function drawGroundImpactDust(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  progress: number,
  scale = 1
): void {
  const p = clamp(progress, 0, 1);
  if (p <= 0 || p >= 1) return;
  const fade = (1 - p) * (1 - p) * 0.46;
  ctx.save();
  ctx.globalAlpha *= fade;
  ctx.fillStyle = '#9c8c76';
  for (let i = -1; i <= 1; i += 2) {
    const dx = i * (6 + p * 18) * scale;
    const dy = -2 - p * 7 * scale;
    const rx = (5.5 + p * 9.5) * scale;
    const ry = (2.8 + p * 3.8) * scale;
    ctx.beginPath();
    ctx.ellipse(x + dx, y + dy, rx, ry, i * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRestingGiantCorpseProp(
  ctx: CanvasRenderingContext2D,
  bodyColor: string,
  x: number,
  y: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = bodyColor;
  ctx.fillStyle = bodyColor;
  ctx.lineWidth = 5.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(14, -4);
  ctx.lineTo(-4, -3);
  ctx.lineTo(-18, -3);
  ctx.moveTo(-4, -3);
  ctx.lineTo(6, -10);
  ctx.lineTo(12, -3);
  ctx.moveTo(-18, -3);
  ctx.lineTo(-28, -5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-22, -5.5, 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Draws the canonical SW:L undead bone-pile dissolution overlay in local facing space. */
function drawZombieBonePileOverlay(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  cx: number,
  boneP: number,
  bodyScale: number
): void {
  if (boneP <= 0.01) return;
  const boneDrop = smoothstep(clamp(boneP, 0, 1));
  const bounce = Math.abs(Math.sin(boneP * Math.PI * 1.6)) * (1 - clamp(boneP, 0, 1)) * 4.5 * bodyScale;
  const bonesUrl = (ASSETS.equip as Record<string, string | undefined>).deadBones;
  const bonesImg = bonesUrl ? getLoadedImage(bonesUrl) : null;
  const dropY = -(1 - boneDrop) * (12 * bodyScale) - bounce;
  ctx.save();
  ctx.globalAlpha *= clamp(boneDrop * 1.15, 0, 1);
  if (bonesImg) {
    const bw = 44 * bodyScale;
    const bh = bw * (bonesImg.naturalHeight / Math.max(1, bonesImg.naturalWidth));
    ctx.drawImage(bonesImg, cx - bw * 0.45, -bh * 0.78 + dropY, bw, bh);
  } else {
    ctx.translate(cx, dropY);
    ctx.scale(bodyScale, bodyScale);
    ctx.strokeStyle = '#dfd5bc';
    ctx.fillStyle = '#dfd5bc';
    ctx.lineCap = 'round';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(-14, -4);
    ctx.lineTo(-2, -6.5);
    ctx.moveTo(2, -3.5);
    ctx.lineTo(15, -6);
    ctx.moveTo(-7, -2.5);
    ctx.lineTo(8, -2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(12, -7.8, 5.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#181410';
    ctx.beginPath();
    ctx.arc(14, -8.3, 1.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  void u;
}

function drawZombieLiquefyDeath(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  elapsed: number,
  totalDur: number,
  s: number,
  bodyColor: string,
  bloodColor: string,
  isGiantClass: boolean,
  bloodEnabled: boolean
): void {
  // Phase 1 (0..0.34s): Seamless snap-blended knee-buckle & slump onto turf
  // Phase 2 (0.28..0.92s): Body dissolves into canonical undead ichor + scattered bones
  const snap = getDeathStartPose(u, isGiantClass);
  const entry = smoothstep(clamp(elapsed / 0.09, 0, 1));
  const fallP = clamp(elapsed / 0.36, 0, 1);
  const fallCurve = easeInQuad(fallP);
  const meltP = smoothstep(clamp((elapsed - 0.28) / 0.64, 0, 1));
  const settleP = clamp(elapsed / Math.max(0.7, totalDur * 0.78), 0, 1);
  const startCrawling = Boolean(u.isCrawling);
  const bodyScale = isGiantClass ? 1.28 : 1.0;

  ctx.save();
  ctx.scale(u.facing * s, s);

  if (bloodEnabled) {
    drawSubtleBloodPool(
      ctx,
      4 * bodyScale,
      -1.5,
      (16 + settleP * 14) * bodyScale,
      (4.2 + settleP * 3.0) * bodyScale,
      bloodColor,
      clamp((elapsed - 0.14) / 0.75, 0, 1),
      0.52
    );
  }

  drawGroundImpactDust(ctx, 6 * bodyScale, -1, (elapsed - 0.28) / 0.45, bodyScale * 0.92);

  if (meltP < 0.96) {
    const meltAlpha = clamp(1 - meltP * 1.04, 0, 1);
    ctx.save();
    ctx.globalAlpha *= meltAlpha;
    ctx.strokeStyle = bodyColor;
    ctx.fillStyle = bodyColor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (startCrawling) {
      const hy = -10 * (1 - fallCurve * 0.65) * (1 - meltP * 0.7) - 2.4 * meltP;
      ctx.lineWidth = 7.4;
      ctx.beginPath();
      ctx.moveTo(-14, -3);
      ctx.quadraticCurveTo(-2, hy - 2, 10 + fallCurve * 4, hy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(17 + fallCurve * 5, hy - 1.5, 6.8 * (1 - meltP * 0.3), 0, Math.PI * 2);
      ctx.fill();
    } else {
      const hipX = lerp(snap.hipX, -2, entry);
      const hipY = lerp(
        snap.hipY,
        (isGiantClass ? -29 : -27) * (1 - fallCurve * 0.72) * (1 - meltP * 0.65) - 2.5,
        entry
      );
      const shX = lerp(snap.shoulderX, 4 + fallCurve * 15 + meltP * 4, entry);
      const shY = lerp(
        snap.shoulderY,
        hipY - (isGiantClass ? 21 : 20) * (1 - fallCurve * 0.78) * (1 - meltP * 0.6),
        entry
      );
      const hdX = lerp(snap.headX, shX + 4 + fallCurve * 7, entry);
      const hdY = lerp(snap.headY, Math.min(-5, shY - (isGiantClass ? 9 : 8) * (1 - fallCurve * 0.72)), entry);
      ctx.lineWidth = isGiantClass ? 9.5 : 6.0;
      drawIKLeg(ctx, hipX, hipY, -10 - fallCurve * 6, -2.5, isGiantClass ? 15 : 14.5, isGiantClass ? 15 : 14.5, 6, 0.35);
      drawIKLeg(ctx, hipX, hipY, 4 - fallCurve * 4, -2.5, isGiantClass ? 15 : 14.5, isGiantClass ? 15 : 14.5, 6, 0.2);
      ctx.lineWidth = isGiantClass ? 12.2 : 8.0;
      drawCurvedSpine(ctx, hipX, hipY, shX, shY, 4.5 * (1 - fallCurve * 0.4));
      ctx.lineWidth = isGiantClass ? 8.6 : 5.2;
      drawIKArm(ctx, shX, shY + 1, shX + 10 + fallCurve * 6, -2.6, 13, 12, 1);
      ctx.beginPath();
      ctx.arc(hdX, hdY, (isGiantClass ? 10 : 7.4) * (1 - meltP * 0.25), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const boneP = clamp((elapsed - 0.28) / 0.45, 0, 1);
  drawZombieBonePileOverlay(ctx, u, 3 * bodyScale, boneP, bodyScale);

  const gearDrop = smoothstep(clamp(elapsed / 0.48, 0, 1));
  const gearBounce = Math.abs(Math.sin(gearDrop * Math.PI * 1.4)) * (1 - gearDrop) * 6;
  if (u.type === 'spearton_dead' || u.type === 'giant_spearton_dead') {
    drawSpeartonDeadShield(ctx, (14 + gearDrop * 8) * bodyScale, (-11 - gearBounce) * bodyScale);
  } else if (u.type === 'deadkai') {
    drawRestingUnitWeapon(ctx, u, visualSkinFallback(u), 16 + gearDrop * 8, -8 - gearBounce, 0.8 + gearDrop * 0.62);
  }

  ctx.restore();
}

function visualSkinFallback(u: BattleUnit): SkinId {
  return u.cosmeticSkin || u.skin;
}

/** Shared helper for drawing torso robe/mantle/quiver on corpses cleanly. */
function drawCorpseTorsoAccessories(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  visualSkin: SkinId,
  hipX: number,
  hipY: number,
  shoulderX: number,
  shoulderY: number,
  gearColor: string,
  accentColor: string,
  isGoldUnit: boolean,
  time: number,
  beforeSpine: boolean
): void {
  if (beforeSpine) {
    if (u.type === 'deadkai') {
      drawDeadkaiMantle(ctx, shoulderX, shoulderY, hipX, hipY, time);
    } else if (u.type === 'magikill' && visualSkin !== 'classic') {
      drawMagikillElderRobe(ctx, visualSkin, shoulderX, shoulderY, hipX, hipY, 0, time);
    }
  } else if (u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon') {
    drawArchidonQuiver(ctx, u, visualSkin, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit);
  }
}

// ============================================================================
// REALISTIC ARTICULATED DEATH ANIMATIONS FOR ALL 27 UNIT CLASSES & 12 KINDS
// ============================================================================

export function drawDeadStickman(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  screenX: number,
  baseY: number,
  s: number,
  time: number,
  visualSkin: SkinId,
  bodyColor: string,
  gearColor: string,
  accentColor: string,
  isGoldUnit: boolean,
  isGiantClass: boolean,
  isSpeartonClass: boolean,
  isMageClass: boolean,
  isZombieClass: boolean,
  bloodEnabled: boolean
): void {
  const kind: DeathKind =
    u.deathKind ||
    (u.type === 'meric' ? 'smoke' : isGiantClass ? 'kneel' : 'collapse');

  const totalDur = u.deathDuration ?? (kind === 'smoke' ? 1.05 : isGiantClass ? 4.0 : 2.95);
  const elapsed = Math.max(0, totalDur - u.deathTimer);
  const dp = clamp(elapsed / 0.56, 0, 1);
  // Muted realistic crimson for living units; canonical dark/green/purple/yellow ichor for undead!
  const rawBlood = getUnitBloodColor(u.type);
  const bloodColor = isZombieClass ? rawBlood : '#7a1217';
  const snap = getDeathStartPose(u, isGiantClass);
  const entry = smoothstep(clamp(elapsed / 0.095, 0, 1));

  // Local knock/cut direction (+1 = forward along unit facing, -1 = backward opposite facing)
  const localDir: 1 | -1 = (u.deathDir ?? -u.facing) === u.facing ? 1 : -1;

  // 1. MERIC REALISTIC ARCANE DISSOLUTION (Stagger + bouncing staff -> swirling arcane mist)
  if (kind === 'smoke') {
    const staggerP = smoothstep(clamp(elapsed / 0.28, 0, 1));
    const smokeP = clamp((elapsed - 0.12) / Math.max(0.25, totalDur - 0.12), 0, 1);

    ctx.save();
    ctx.translate(screenX, baseY);
    ctx.scale(u.facing * s, s);

    // Cleric staff drops and bounces onto turf
    const staffDrop = smoothstep(clamp(elapsed / 0.44, 0, 1));
    const staffBounce = Math.abs(Math.sin(staffDrop * Math.PI * 1.5)) * (1 - staffDrop) * 7;
    ctx.save();
    ctx.globalAlpha *= clamp(1 - Math.max(0, smokeP - 0.48) * 1.9, 0, 1);
    drawRestingUnitWeapon(
      ctx,
      u,
      visualSkin,
      10 + staffDrop * 12,
      -20 * (1 - staffDrop) - 3.5 - staffBounce,
      0.25 + staffDrop * 1.28
    );
    ctx.restore();

    if (elapsed < 0.36) {
      ctx.save();
      ctx.globalAlpha *= Math.max(0, 1 - clamp((elapsed - 0.14) / 0.22, 0, 1));
      const hipY = lerp(snap.hipY, -17, staggerP);
      const shY = hipY - 21 + staggerP * 6;
      drawMericClericRobe(ctx, -staggerP * 3, hipY, 2 + staggerP * 5, shY, 0, u.team === 'player', time);
      ctx.restore();
    }

    if (smokeP > 0) {
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2 + u.id * 0.7 + smokeP * 0.9;
        const rad = (5 + smokeP * 28) * (0.75 + (i % 3) * 0.14);
        const px = Math.cos(ang) * rad * 0.9;
        const py = -(22 + smokeP * 36) + Math.sin(ang) * rad * 0.55;
        const pr = 7 + smokeP * 14 + (i % 3) * 2.5;
        ctx.fillStyle =
          i % 3 === 0
            ? 'rgba(236, 244, 252, 0.78)'
            : i % 3 === 1
            ? 'rgba(182, 240, 212, 0.55)'
            : 'rgba(54, 60, 74, 0.62)';
        ctx.globalAlpha = Math.max(0, (1 - smokeP) * 0.84);
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      if (bloodEnabled && smokeP < 0.45) {
        ctx.fillStyle = bloodColor;
        ctx.globalAlpha = (1 - smokeP / 0.45) * 0.32;
        ctx.beginPath();
        ctx.ellipse(2, -2, 8 + smokeP * 10, 2.6 + smokeP * 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  // Standard collapse / kneel for Endless Deads zombies uses canonical crumple + liquefy dissolution
  // (Visceral deaths like decapitate / impale_fling / cleave / crushed / skewer_pin / headshot / ragdoll / burn_shock
  //  play their FULL choreography in zombie ichor first, then dissolve into bones after landing!)
  const isDissolvingZombie = isZombieClass && u.type !== 'stone_giant' && u.type !== 'kai_rider';
  if (isDissolvingZombie && (kind === 'collapse' || kind === 'kneel')) {
    ctx.save();
    ctx.translate(screenX, baseY);
    drawZombieLiquefyDeath(ctx, u, elapsed, totalDur, s, bodyColor, bloodColor, isGiantClass, bloodEnabled);
    ctx.restore();
    return;
  }

  // For visceral zombie deaths, softly transition fallen corpse into bone pile after landing (> 0.98s)!
  const zombieDissolveP = isDissolvingZombie ? smoothstep(clamp((elapsed - 0.98) / 0.68, 0, 1)) : 0;
  const corpseVisAlpha = isDissolvingZombie ? clamp(1 - zombieDissolveP * 1.05, 0, 1) : 1;
  const zombieBoneScale = isGiantClass ? 1.28 : 1.0;

  ctx.save();
  ctx.translate(screenX, baseY);

  const legW = isGiantClass ? 9.8 : 6.2;
  const torsoW = isGiantClass ? 12.6 : 8.4;
  const armW = isGiantClass ? 9.0 : 5.5;
  const headR = isGiantClass ? 10.2 : 7.6;
  const footLen = isGiantClass ? 9.0 : 6.4;
  const femurLen = isGiantClass ? 15.8 : 15.6;
  const tibiaLen = isGiantClass ? 15.8 : 15.6;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = bodyColor;
  ctx.fillStyle = bodyColor;

  // ==========================================================================
  // 2. DECAPITATION (頭被砍下: 斬擊閃光 -> 頭顱噴飛旋轉彈跳滾地 + 頸動脈噴血 + 無頭僵立跪倒!)
  // ==========================================================================
  if (kind === 'decapitate') {
    ctx.scale(u.facing * s, s);
    const dir = localDir;

    // Headless body stagger (0..0.24s) -> knee buckle (0.24..0.50s) -> heavy gravity fall (0.50..0.76s)
    const shockTwitch = elapsed < 0.26 ? Math.sin(elapsed * 46 + u.id) * 1.4 : 0;
    const kneeP = smoothstep(clamp((elapsed - 0.20) / 0.30, 0, 1));
    const fallP = clamp((elapsed - 0.44) / 0.32, 0, 1);
    const f2 = easeInQuad(fallP);
    const landElapsed = Math.max(0, elapsed - 0.76);
    const bounce =
      landElapsed > 0 && landElapsed < 0.32
        ? Math.abs(Math.sin(landElapsed * 20)) * Math.exp(-landElapsed * 9) * 3.2
        : 0;

    // Severed head ballistic flight + 2 turf bounces + roll to rest!
    const headArc = simulateBounceArc(
      elapsed,
      snap.headX,
      snap.headY,
      dir * (54 + (u.id % 4) * 14),
      138 + (u.id % 3) * 20,
      540,
      -headR + 0.8,
      dir * (10.5 + (u.id % 3) * 2.2),
      0.44,
      0.46
    );

    // Blood pools under headless torso AND beneath severed rolling head!
    if (bloodEnabled) {
      drawSubtleBloodPool(ctx, dir * 12, -1.5, 18, 4.4, bloodColor, (elapsed - 0.26) / 0.85, 0.56);
      if (headArc.bounced) {
        drawSubtleBloodPool(
          ctx,
          headArc.x,
          -1.4,
          9.5,
          2.6,
          bloodColor,
          (elapsed - headArc.firstBounceT) / 0.55,
          0.46
        );
      }
    }

    drawGroundImpactDust(ctx, headArc.x, -1, (elapsed - headArc.firstBounceT) / 0.36, 0.55);
    drawGroundImpactDust(ctx, dir * 16, -1, (elapsed - 0.72) / 0.46, 0.96);

    // Compute seamless snap-blended headless torso coordinates
    const hipX = lerp(snap.hipX, dir * (2 + f2 * 5), entry);
    const hipY = lerp(snap.hipY, -28 + kneeP * 13.5 + f2 * 9.8 - bounce * 0.4, entry);
    const shoulderX = lerp(snap.shoulderX, hipX + shockTwitch + dir * (3 + kneeP * 6 + f2 * 16), entry);
    const shoulderY = lerp(snap.shoulderY, hipY - 22 * (1 - f2 * 0.86) + kneeP * 5 - bounce * 0.75, entry);
    const neckAngle = Math.atan2(shoulderY - hipY, shoulderX - hipX);
    const neckX = shoulderX + Math.cos(neckAngle) * 3.8;
    const neckY = shoulderY + Math.sin(neckAngle) * 3.8;

    if (corpseVisAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha *= corpseVisAlpha;

      if (u.type === 'miner') {
        drawMinerGroundSack(ctx, u, visualSkin, 0, gearColor, accentColor, true, 0);
      }

      if (!u.isCrawling) {
        ctx.lineWidth = legW;
        drawIKLeg(ctx, hipX, hipY, hipX - dir * (9 + f2 * 10), -2.8, femurLen, tibiaLen, footLen, 0.35 * kneeP);
        drawIKLeg(ctx, hipX, hipY, hipX + dir * (5 - f2 * 7), -2.8, femurLen, tibiaLen, footLen, 0.25 * kneeP);
      }

      drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, true);

      ctx.lineWidth = torsoW;
      drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, dir * (3.5 * (1 - f2 * 0.55)));

      // Clean dark red/ichor severed neck stump ring
      if (bloodEnabled) {
        ctx.fillStyle = bloodColor;
        ctx.beginPath();
        ctx.arc(neckX, neckY, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }

      drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, false);

      // Arms: front arm weakly reaches up toward severed neck in shock, then collapses slack onto turf!
      const reachP = smoothstep(clamp(elapsed / 0.18, 0, 1)) * (1 - smoothstep(clamp((elapsed - 0.36) / 0.34, 0, 1)));
      const arm1X = lerp(shoulderX + dir * 11, neckX - dir * 2, reachP);
      const arm1Y = lerp(-2.6 - (1 - f2) * 14, neckY + 2, reachP);
      const arm2X = shoulderX - dir * (5 + f2 * 5);
      const arm2Y = -2.5 - (1 - f2) * 10;
      ctx.strokeStyle = bodyColor;
      ctx.lineWidth = armW;
      drawIKArm(ctx, shoulderX, shoulderY + 1, arm1X, arm1Y, 13, 12, dir);
      drawIKArm(ctx, shoulderX - dir * 1.5, shoulderY + 2, arm2X, arm2Y, 13, 12, -dir as 1 | -1);

      // Pulsing arterial blood spray erupting from the open neck stump!
      if (bloodEnabled) {
        drawArterialSpray(ctx, neckX, neckY, neckAngle - dir * 0.25, elapsed, 0.88, bloodColor, 1.15, u.id);
      }

      // Severed Head flying, spinning, bouncing & rolling!
      ctx.save();
      ctx.translate(headArc.x, headArc.y);
      ctx.rotate(headArc.rot);
      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.arc(0, 0, headR, 0, Math.PI * 2);
      ctx.fill();
      if (bloodEnabled) {
        ctx.fillStyle = bloodColor;
        ctx.beginPath();
        ctx.arc(0, headR * 0.82, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      // Keep headgear attached to the severed head (or pop slightly on bounce!)
      const popHelmOff =
        (isSpeartonClass || u.type === 'magikill' || u.type === 'swordwrath' || u.type === 'elite_swordwrath') &&
        headArc.bounced;
      if (!popHelmOff) {
        drawHeadgear(ctx, u, visualSkin, 0, 0, headR, gearColor, accentColor, isGoldUnit);
      }
      ctx.restore();

      if (
        (isSpeartonClass || u.type === 'magikill' || u.type === 'swordwrath' || u.type === 'elite_swordwrath') &&
        headArc.bounced
      ) {
        const helmArc = simulateBounceArc(
          elapsed - headArc.firstBounceT,
          headArc.x,
          headArc.y - 4,
          dir * 38,
          75,
          520,
          -headR * 0.75,
          dir * 8.2,
          0.42,
          0.4
        );
        ctx.save();
        ctx.translate(helmArc.x, helmArc.y);
        ctx.rotate(helmArc.rot);
        drawHeadgear(ctx, u, visualSkin, 0, 0, headR, gearColor, accentColor, isGoldUnit);
        ctx.restore();
      }

      // Dropped weapon & shield clattering with bounce
      const wDrop = smoothstep(clamp(elapsed / 0.50, 0, 1));
      const wBounce = Math.abs(Math.sin(wDrop * Math.PI * 1.5)) * (1 - wDrop) * 7;
      drawRestingUnitWeapon(ctx, u, visualSkin, -dir * (10 + wDrop * 12), -4.2 - wBounce, 0.5 + wDrop * 1.15);
      if (isSpeartonClass) {
        drawDroppedSpeartonShield(ctx, u, visualSkin, -dir * (5 + wDrop * 10), -4.2 - wBounce * 0.6, 0.3 + wDrop * 0.4);
      }

      // Razor slash flash right across neck at instant of decapitation!
      drawLethalSlashFlash(ctx, snap.shoulderX, snap.shoulderY - 4, -0.22 * dir, 30, elapsed);
      drawStuckBodyArrows(ctx, u, s, headArc.x, headArc.y, isSpeartonClass);
      ctx.restore();
    }

    if (isDissolvingZombie && zombieDissolveP > 0.02) {
      drawZombieBonePileOverlay(ctx, u, dir * 10, zombieDissolveP, zombieBoneScale);
    }
    ctx.restore();
    return;
  }

  // ==========================================================================
  // 3. IMPALE & VIOLENT FLING (被捅穿挑起 -> 用力甩飛旋轉拖血 -> 重摔滑地揚塵!)
  // ==========================================================================
  if (kind === 'impale_fling') {
    const dir = localDir; // +1 = flung forward in local space, -1 = flung backward (typical frontal stab!)
    const skeweredPhase = elapsed < 0.27 && !u.deathFlingDone;
    const airborne = !skeweredPhase && u.jumpZ > 3;

    if (skeweredPhase) {
      // PHASE 1 (0..0.27s): Skewered straight through torso on killer's spear tip, feet dangling off ground!
      ctx.scale(u.facing * s, s);
      const liftP = clamp(elapsed / 0.27, 0, 1);
      const agonyTwitch = Math.sin(elapsed * 42 + u.id) * 1.8;
      const footKick = Math.sin(elapsed * 30 + u.id) * 5.2;

      // Arched-back agonized suspended skeleton pivoted around chest impale wound!
      const chestX = lerp(snap.shoulderX, 2, entry);
      const chestY = lerp((snap.hipY + snap.shoulderY) * 0.5, -36 - liftP * 4, entry);
      const hipX = chestX - dir * (6 + liftP * 4);
      const hipY = chestY + 13.5;
      const shoulderX = chestX + dir * (4 + liftP * 4.5);
      const shoulderY = chestY - 11.5;
      const headX = shoulderX + dir * (5.5 + liftP * 3.5);
      const headY = shoulderY - 7.5 + agonyTwitch * 0.35;

      // Dangling helpless kicking legs hanging off the turf!
      if (!u.isCrawling) {
        ctx.lineWidth = legW;
        drawIKLeg(ctx, hipX, hipY, hipX - dir * 8 + footKick, hipY + 22, femurLen, tibiaLen, footLen, 0.55);
        drawIKLeg(ctx, hipX, hipY, hipX - dir * 2 - footKick * 0.85, hipY + 24, femurLen, tibiaLen, footLen, 0.45);
      }

      drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, true);

      // Spine arched violently backward around impaled chest!
      ctx.lineWidth = torsoW;
      drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, -dir * (6.5 + liftP * 2.5));

      drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, false);

      // Head snapped back in agony
      ctx.save();
      ctx.translate(headX, headY);
      ctx.rotate(dir * (0.48 + liftP * 0.25));
      ctx.beginPath();
      ctx.arc(0, 0, headR, 0, Math.PI * 2);
      ctx.fill();
      drawHeadgear(ctx, u, visualSkin, 0, 0, headR, gearColor, accentColor, isGoldUnit);
      ctx.restore();

      // Visible spear tip poking cleanly OUT the exit side of the torso!
      ctx.save();
      ctx.strokeStyle = '#6c451d';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(chestX - dir * 4, chestY + 2);
      ctx.lineTo(chestX + dir * 13, chestY - 5);
      ctx.stroke();
      ctx.fillStyle = '#dce4ee';
      ctx.beginPath();
      ctx.moveTo(chestX + dir * 10, chestY - 7);
      ctx.lineTo(chestX + dir * 21, chestY - 8.5);
      ctx.lineTo(chestX + dir * 12, chestY - 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Hands desperately clutching the chest wound where spear pierces through!
      ctx.strokeStyle = bodyColor;
      ctx.lineWidth = armW;
      drawIKArm(ctx, shoulderX, shoulderY + 1, chestX - dir * 5 + agonyTwitch * 0.5, chestY + 1, 13, 12, -dir as 1 | -1);
      drawIKArm(ctx, shoulderX - dir * 2, shoulderY + 2, chestX - dir * 2 - agonyTwitch * 0.4, chestY + 4, 13, 12, -dir as 1 | -1);

      // Exit-wound blood spray shooting out the back of the pierced chest!
      if (bloodEnabled) {
        drawArterialSpray(ctx, chestX + dir * 7, chestY - 2, dir > 0 ? -0.35 : Math.PI + 0.35, elapsed, 0.32, bloodColor, 1.05, u.id);
      }

      // Weapon immediately slips out of dying hands toward ground
      const wDrop = easeInQuad(liftP);
      drawRestingUnitWeapon(ctx, u, visualSkin, -dir * (10 + wDrop * 8), hipY + 6 + wDrop * 12, 0.6 + wDrop * 1.1);
      ctx.restore();
      return;
    }

    if (airborne) {
      // PHASE 2 (elapsed >= 0.27s, airborne): Violently whipped & spinning through the air!
      const airT = Math.max(0, elapsed - 0.27);
      const spinRot = airT * 10.8 * (dir === -1 ? -1 : 1);

      ctx.save();
      ctx.translate(0, -28 * s);
      ctx.rotate(spinRot);
      ctx.translate(0, 28 * s);
      ctx.scale(u.facing * s, s);

      // Whip-trailing articulated limbs lagging behind angular momentum (alive ragdoll feel!)
      const whip = Math.sin(airT * 24 + u.id) * 6.5;
      const lag = dir * 7.5;
      if (!u.isCrawling) {
        ctx.lineWidth = legW;
        drawIKLeg(ctx, 0, -27, -11 - lag + whip * 0.6, -6, femurLen, tibiaLen, footLen, 0.55);
        drawIKLeg(ctx, 0, -27, 9 - lag * 0.6 - whip * 0.5, -8, femurLen, tibiaLen, footLen, 0.25);
      }
      ctx.lineWidth = torsoW;
      drawCurvedSpine(ctx, 0, -27, 2 + lag * 0.25, -49, -dir * 4.5);
      ctx.beginPath();
      ctx.arc(3 + lag * 0.35, -59, headR, 0, Math.PI * 2);
      ctx.fill();
      drawHeadgear(ctx, u, visualSkin, 3 + lag * 0.35, -59, headR, gearColor, accentColor, isGoldUnit);

      ctx.lineWidth = armW;
      ctx.strokeStyle = bodyColor;
      drawIKArm(ctx, 2, -47, -16 - lag * 0.4, -55 + whip, 13, 12, -1);
      drawIKArm(ctx, 2, -47, 16 - lag * 0.4, -52 - whip, 13, 12, 1);

      // Centrifugal trailing blood arc whipping off chest wound mid-fling!
      if (bloodEnabled && airT < 0.42) {
        const wFade = 1 - airT / 0.42;
        ctx.save();
        ctx.strokeStyle = bloodColor;
        ctx.globalAlpha *= wFade * 0.72;
        ctx.lineWidth = 3.2 * wFade;
        ctx.beginPath();
        ctx.arc(1, -38, 18 + airT * 14, -1.6, 0.9);
        ctx.stroke();
        ctx.restore();
      }
      drawStuckBodyArrows(ctx, u, s, 3, -59, isSpeartonClass);
      ctx.restore();
      ctx.restore();
      return;
    }

    // PHASE 3: Heavy turf crash, skid smear & sprawled impact settle!
    ctx.scale(u.facing * s, s);
    const oppDir: 1 | -1 = dir === 1 ? -1 : 1;
    const skidSpeed = Math.abs(u.vx || 0);
    const isSkidding = skidSpeed > 20;
    const landAgo = Math.max(0, elapsed - 0.68);
    const settleTwitch =
      !isSkidding && landAgo > 0.05 && landAgo < 0.35
        ? Math.sin(landAgo * 28 + u.id) * (1 - landAgo / 0.35) * 2.0
        : 0;

    // Elongated blood skid trail + dark chest pool on turf!
    if (bloodEnabled) {
      drawSubtleBloodPool(ctx, -dir * 4, -1.5, 22, 4.2, bloodColor, clamp((elapsed - 0.45) / 0.65, 0, 1), 0.54);
      ctx.save();
      ctx.fillStyle = bloodColor;
      ctx.globalAlpha *= 0.34;
      ctx.beginPath();
      ctx.ellipse(-dir * 20, -1.5, 16, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Skid turf dust kicked up while sliding across the ground
    if (isSkidding) {
      drawGroundImpactDust(ctx, -dir * 10, -1, (time * 3.4 + u.id * 0.2) % 1, 0.95);
    } else {
      drawGroundImpactDust(ctx, dir * 6, -1, (elapsed - 0.62) / 0.45, 1.15);
    }

    if (corpseVisAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha *= corpseVisAlpha;
      const hipX = -dir * 7;
      const hipY = -5.2;
      const shoulderX = hipX + dir * 22;
      const shoulderY = -5.8;
      const headX = shoulderX + dir * 9.5;
      const headY = -headR + 1.2;

      if (!u.isCrawling) {
        ctx.lineWidth = legW;
        drawIKLeg(ctx, hipX, hipY, hipX - dir * 16, -2.6, femurLen, tibiaLen, footLen, 0.42);
        drawIKLeg(ctx, hipX, hipY, hipX - dir * 9, -2.8, femurLen, tibiaLen, footLen, 0.18);
      }
      drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, true);
      ctx.lineWidth = torsoW;
      drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, dir * 2.2);
      drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, false);

      // Visible dark puncture mark on chest
      if (bloodEnabled) {
        ctx.fillStyle = bloodColor;
        ctx.beginPath();
        ctx.arc((hipX + shoulderX) * 0.5, -6.2, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.fill();
      drawHeadgear(ctx, u, visualSkin, headX, headY, headR, gearColor, accentColor, isGoldUnit);

      ctx.strokeStyle = bodyColor;
      ctx.lineWidth = armW;
      drawIKArm(ctx, shoulderX, shoulderY + 1, shoulderX + dir * 12 + settleTwitch, -2.5, 13, 12, dir);
      drawIKArm(ctx, shoulderX - dir * 2, shoulderY + 2, (hipX + shoulderX) * 0.5 - settleTwitch, -3.5, 13, 12, oppDir);

      drawRestingUnitWeapon(ctx, u, visualSkin, headX + dir * 14, -4.2, 1.52);
      if (isSpeartonClass) {
        drawDroppedSpeartonShield(ctx, u, visualSkin, hipX - dir * 15, -4.2, 0.4);
      }
      drawStuckBodyArrows(ctx, u, s, headX, headY, isSpeartonClass);
      ctx.restore();
    }

    if (isDissolvingZombie && zombieDissolveP > 0.02) {
      drawZombieBonePileOverlay(ctx, u, dir * 4, zombieDissolveP, zombieBoneScale);
    }
    ctx.restore();
    return;
  }

  // ==========================================================================
  // 4. CLEAVE (重劈／腰斬: 斜斬刀光 -> 上半身沿切面錯位飛出翻滾，下半身原地跪倒!)
  // ==========================================================================
  if (kind === 'cleave') {
    ctx.scale(u.facing * s, s);
    const dir = localDir;

    if (!bloodEnabled) {
      // Non-gore clean heavy folded stagger collapse when blood is disabled
      const fP = easeInQuad(clamp((elapsed - 0.06) / 0.46, 0, 1));
      const hipX = lerp(snap.hipX, dir * 5 * fP, entry);
      const hipY = lerp(snap.hipY, -28 + fP * 23, entry);
      const shX = lerp(snap.shoulderX, hipX + dir * (4 + fP * 18), entry);
      const shY = lerp(snap.shoulderY, hipY - 22 * (1 - fP * 0.88), entry);
      const hdX = lerp(snap.headX, shX + dir * (3 + fP * 9), entry);
      const hdY = lerp(snap.headY, Math.min(-headR + 1.2, shY - 9 * (1 - fP * 0.9)), entry);

      drawGroundImpactDust(ctx, dir * 16, -1, (elapsed - 0.48) / 0.45, 0.95);
      if (!u.isCrawling) {
        ctx.lineWidth = legW;
        drawIKLeg(ctx, hipX, hipY, hipX - dir * (10 + fP * 9), -2.8, femurLen, tibiaLen, footLen, 0.35);
        drawIKLeg(ctx, hipX, hipY, hipX - dir * (2 + fP * 6), -2.8, femurLen, tibiaLen, footLen, 0.2);
      }
      ctx.lineWidth = torsoW;
      drawCurvedSpine(ctx, hipX, hipY, shX, shY, dir * 3);
      ctx.beginPath();
      ctx.arc(hdX, hdY, headR, 0, Math.PI * 2);
      ctx.fill();
      drawHeadgear(ctx, u, visualSkin, hdX, hdY, headR, gearColor, accentColor, isGoldUnit);
      ctx.strokeStyle = bodyColor;
      ctx.lineWidth = armW;
      drawIKArm(ctx, shX, shY + 1, shX + dir * 10, -2.6, 13, 12, dir);
      drawIKArm(ctx, shX - dir * 2, shY + 2, shX - dir * 7, -2.5, 13, 12, -dir as 1 | -1);
      drawLethalSlashFlash(ctx, snap.hipX + 1, snap.hipY - 5, -0.35 * dir, 36, elapsed);
      drawRestingUnitWeapon(ctx, u, visualSkin, hdX + dir * 8, -4.2, 1.35);
      ctx.restore();
      return;
    }

    // GORE-ON TRUE BISECTION:
    // Beat 1 (0..0.14s): dramatic samurai-cut slide offset along diagonal waist plane
    // Beat 2 (0.14..0.68s): upper torso tumbles away on ballistic bounce arc while lower legs drop to knees!
    const slipP = smoothstep(clamp(elapsed / 0.14, 0, 1));
    const lowerDrop = easeInQuad(clamp((elapsed - 0.12) / 0.38, 0, 1));
    const upperT = Math.max(0, elapsed - 0.11);
    const upperArc = simulateBounceArc(
      upperT,
      snap.hipX + dir * 3 * slipP,
      snap.hipY - 6,
      dir * (68 + (u.id % 3) * 14),
      84,
      540,
      -headR + 1.2,
      dir * 6.8,
      0.34,
      0.32
    );

    drawSubtleBloodPool(ctx, snap.hipX, -1.5, 15, 3.8, bloodColor, (elapsed - 0.14) / 0.72, 0.56);
    if (upperArc.bounced) {
      drawSubtleBloodPool(ctx, upperArc.x, -1.5, 16, 4.0, bloodColor, (upperT - upperArc.firstBounceT) / 0.65, 0.52);
    }
    drawGroundImpactDust(ctx, upperArc.x, -1, (upperT - upperArc.firstBounceT) / 0.42, 0.92);
    drawGroundImpactDust(ctx, snap.hipX - dir * 6, -1, (elapsed - 0.44) / 0.4, 0.72);

    if (corpseVisAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha *= corpseVisAlpha;

      // LOWER HALF: waist stump + legs buckling straight onto knees!
      const lHipX = snap.hipX - dir * lowerDrop * 5;
      const lHipY = lerp(snap.hipY, -6.5, lowerDrop);
      if (!u.isCrawling) {
        ctx.lineWidth = legW;
        drawIKLeg(ctx, lHipX, lHipY, lHipX - dir * 10, -2.8, femurLen, tibiaLen, footLen, 0.42 * lowerDrop);
        drawIKLeg(ctx, lHipX, lHipY, lHipX + dir * 4, -2.8, femurLen, tibiaLen, footLen, 0.28 * lowerDrop);
      }
      ctx.lineWidth = torsoW;
      ctx.beginPath();
      ctx.moveTo(lHipX, lHipY);
      ctx.lineTo(lHipX + dir * 2, lHipY - 6.5 * (1 - lowerDrop * 0.45));
      ctx.stroke();
      ctx.fillStyle = bloodColor;
      ctx.beginPath();
      ctx.arc(lHipX + dir * 2, lHipY - 6.5 * (1 - lowerDrop * 0.45), 4.0, 0, Math.PI * 2);
      ctx.fill();
      drawArterialSpray(ctx, lHipX + dir * 2, lHipY - 6.5, -Math.PI * 0.5 + dir * 0.2, elapsed, 0.72, bloodColor, 0.95, u.id + 3);

      // UPPER HALF: torso, head & flailing arms tumbling off the cut!
      ctx.save();
      ctx.translate(upperArc.x, upperArc.y);
      ctx.rotate(clamp(upperArc.rot, -Math.PI * 0.58, Math.PI * 0.58) * (dir > 0 ? 1 : 1));
      ctx.strokeStyle = bodyColor;
      ctx.fillStyle = bodyColor;
      ctx.lineWidth = torsoW;
      drawCurvedSpine(ctx, 0, 0, dir * 2.5, -17.5, dir * 2.5);
      // Red/ichor severed waist base
      ctx.fillStyle = bloodColor;
      ctx.beginPath();
      ctx.arc(0, 0, 4.0, 0, Math.PI * 2);
      ctx.fill();
      // Head
      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.arc(dir * 3.2, -26.5, headR, 0, Math.PI * 2);
      ctx.fill();
      drawHeadgear(ctx, u, visualSkin, dir * 3.2, -26.5, headR, gearColor, accentColor, isGoldUnit);
      // Flailing arms
      const fl = upperArc.bounced ? 0 : Math.sin(upperT * 26) * 5;
      ctx.strokeStyle = bodyColor;
      ctx.lineWidth = armW;
      drawIKArm(ctx, dir * 2.5, -16, dir * 14, -10 + fl, 12, 11, dir);
      drawIKArm(ctx, dir * 1.5, -15, -dir * 10, -8 - fl, 12, 11, -dir as 1 | -1);
      ctx.restore();

      const wDrop = smoothstep(clamp(elapsed / 0.52, 0, 1));
      const wBounce = Math.abs(Math.sin(wDrop * Math.PI * 1.5)) * (1 - wDrop) * 7;
      drawRestingUnitWeapon(ctx, u, visualSkin, upperArc.x + dir * 12, -4.2 - wBounce, 0.6 + wDrop * 1.1);
      if (isSpeartonClass) {
        drawDroppedSpeartonShield(ctx, u, visualSkin, lHipX - dir * 10, -4.2 - wBounce * 0.6, 0.3);
      }

      drawLethalSlashFlash(ctx, snap.hipX + 1, snap.hipY - 5, -0.35 * dir, 38, elapsed);
      drawStuckBodyArrows(ctx, u, s, upperArc.x, upperArc.y - 6, isSpeartonClass);
      ctx.restore();
    }

    if (isDissolvingZombie && zombieDissolveP > 0.02) {
      drawZombieBonePileOverlay(ctx, u, (snap.hipX + upperArc.x) * 0.5, zombieDissolveP, zombieBoneScale);
    }
    ctx.restore();
    return;
  }

  // ==========================================================================
  // 5. CRUSHED (巨人重砸拍扁: 瞬間垂直壓扁 + 地面裂紋揚塵 + 頭盔彈飛!)
  // ==========================================================================
  if (kind === 'crushed') {
    ctx.scale(u.facing * s, s);
    const squashP = easeOutCubic(clamp(elapsed / 0.11, 0, 1));
    const rebound =
      elapsed > 0.11 && elapsed < 0.32
        ? Math.sin(((elapsed - 0.11) / 0.21) * Math.PI) * 2.6
        : 0;

    // Wide radial blood splat & turf cracks under flattened body
    if (bloodEnabled) {
      drawSubtleBloodPool(ctx, 2, -1.4, 24, 5.2, bloodColor, elapsed / 0.35, 0.60);
    }
    // Turf compression cracks radiating out from smash point
    if (elapsed < 1.8) {
      const cFade = clamp(1 - elapsed / 1.8, 0, 1);
      ctx.save();
      ctx.strokeStyle = `rgba(42, 34, 26, ${(0.55 * cFade).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-22, -1.5);
      ctx.lineTo(-9, -3.2);
      ctx.lineTo(4, -1.2);
      ctx.lineTo(19, -3.0);
      ctx.lineTo(28, -1.2);
      ctx.stroke();
      ctx.restore();
    }
    drawGroundImpactDust(ctx, 2, -1, elapsed / 0.48, 1.38);

    if (corpseVisAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha *= corpseVisAlpha;

      const hipX = lerp(snap.hipX, -6, squashP);
      const hipY = lerp(snap.hipY, -4.0 - rebound * 0.4, squashP);
      const shoulderX = lerp(snap.shoulderX, 11, squashP);
      const shoulderY = lerp(snap.shoulderY, -4.4 - rebound * 0.6, squashP);
      const headX = lerp(snap.headX, 20, squashP);
      const headY = lerp(snap.headY, -4.6 - rebound * 0.8, squashP);

      // Splayed flattened limbs
      if (!u.isCrawling) {
        ctx.lineWidth = legW * (1 + squashP * 0.16);
        drawIKLeg(ctx, hipX, hipY, hipX - 20, -2.5, femurLen, tibiaLen, footLen, 0.1);
        drawIKLeg(ctx, hipX, hipY, hipX - 11, -2.8, femurLen, tibiaLen, footLen, 0.45);
      }
      ctx.lineWidth = torsoW * (1 + squashP * 0.22);
      drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, 0.8);

      // Flattened oval skull
      ctx.save();
      ctx.translate(headX, headY);
      ctx.scale(1 + squashP * 0.24, 1 - squashP * 0.34);
      ctx.beginPath();
      ctx.arc(0, 0, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = bodyColor;
      ctx.lineWidth = armW;
      drawIKArm(ctx, shoulderX, shoulderY, shoulderX + 16, -2.2, 13, 12, 1);
      drawIKArm(ctx, shoulderX - 2, shoulderY, shoulderX - 15, -2.2, 13, 12, -1);

      // Helmet pops straight UP and tumbles off the crushed skull!
      const helmArc = simulateBounceArc(elapsed, snap.headX, snap.headY, localDir * 32, 145, 540, -headR * 0.78, localDir * 9.5, 0.48, 0.42);
      ctx.save();
      ctx.translate(helmArc.x, helmArc.y);
      ctx.rotate(helmArc.rot);
      drawHeadgear(ctx, u, visualSkin, 0, 0, headR, gearColor, accentColor, isGoldUnit);
      ctx.restore();

      drawRestingUnitWeapon(ctx, u, visualSkin, -18, -3.5, 1.54);
      if (isSpeartonClass) {
        drawDroppedSpeartonShield(ctx, u, visualSkin, 24, -3.5, 0.15);
      }
      drawStuckBodyArrows(ctx, u, s, headX, headY, isSpeartonClass);
      ctx.restore();
    }

    if (isDissolvingZombie && zombieDissolveP > 0.02) {
      drawZombieBonePileOverlay(ctx, u, 4, zombieDissolveP, zombieBoneScale);
    }
    ctx.restore();
    return;
  }

  // ==========================================================================
  // 6. SKEWER PIN (投矛貫穿釘地: 被長矛擊飛仰躺 -> 矛身貫穿胸口釘入大地震顫 -> 雙手徒勞抓住矛桿後滑落!)
  // ==========================================================================
  if (kind === 'skewer_pin') {
    ctx.scale(u.facing * s, s);
    const dir = localDir; // direction knocked toward
    const slamP = easeInQuad(clamp(elapsed / 0.30, 0, 1));
    const landAgo = Math.max(0, elapsed - 0.30);
    const shaftVib = landAgo > 0 && landAgo < 0.45 ? Math.sin(landAgo * 58) * Math.exp(-landAgo * 8.5) * 0.08 : 0;

    if (bloodEnabled) {
      drawSubtleBloodPool(ctx, dir * 10, -1.5, 17, 4.2, bloodColor, (elapsed - 0.24) / 0.78, 0.54);
    }
    drawGroundImpactDust(ctx, dir * 12, -1, (elapsed - 0.26) / 0.45, 1.0);

    if (corpseVisAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha *= corpseVisAlpha;

      const hipX = lerp(snap.hipX, dir * 3, slamP);
      const hipY = lerp(snap.hipY, -5.0, slamP);
      const shoulderX = lerp(snap.shoulderX, hipX + dir * 20, slamP);
      const shoulderY = lerp(snap.shoulderY, -7.8, slamP);
      const headX = lerp(snap.headX, shoulderX + dir * 9.0, slamP);
      const headY = lerp(snap.headY, -headR + 1.0, slamP);
      const chestX = (hipX + shoulderX) * 0.5 + dir * 2;
      const chestY = (hipY + shoulderY) * 0.5 - 1;

      if (!u.isCrawling) {
        ctx.lineWidth = legW;
        drawIKLeg(ctx, hipX, hipY, hipX - dir * 14, -2.6, femurLen, tibiaLen, footLen, 0.22);
        drawIKLeg(ctx, hipX, hipY, hipX - dir * 7, -2.6, femurLen, tibiaLen, footLen, 0.48);
      }

      drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, true);
      ctx.lineWidth = torsoW;
      drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, -dir * 3.0);
      drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, false);

      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.fill();
      drawHeadgear(ctx, u, visualSkin, headX, headY, headR, gearColor, accentColor, isGoldUnit);

      // Visible pinning spear skewering straight through the chest into the dirt!
      drawEmbeddedPinningSpear(ctx, chestX, chestY, dir, u, shaftVib);

      // Hands desperately grasp & twitch around the spear shaft (0.18..0.85s), then slide limp onto turf!
      const graspP =
        smoothstep(clamp((elapsed - 0.14) / 0.16, 0, 1)) *
        (1 - smoothstep(clamp((elapsed - 0.88) / 0.46, 0, 1)));
      const twitch = graspP > 0.2 ? Math.sin(elapsed * 26 + u.id) * 1.4 * graspP : 0;
      const shaftGripX = chestX - dir * 3 + twitch;
      const shaftGripY = chestY - 7;
      ctx.strokeStyle = bodyColor;
      ctx.lineWidth = armW;
      drawIKArm(ctx, shoulderX, shoulderY + 1, lerp(shoulderX + dir * 11, shaftGripX, graspP), lerp(-2.5, shaftGripY, graspP), 13, 12, dir);
      drawIKArm(
        ctx,
        shoulderX - dir * 2,
        shoulderY + 2,
        lerp(shoulderX - dir * 8, shaftGripX + dir * 2, graspP),
        lerp(-2.4, shaftGripY + 3.5, graspP),
        13,
        12,
        -dir as 1 | -1
      );

      if (bloodEnabled && elapsed < 0.65) {
        drawArterialSpray(ctx, chestX, chestY - 2, -Math.PI * 0.5 - dir * 0.35, elapsed, 0.62, bloodColor, 0.78, u.id + 7);
      }

      const wDrop = smoothstep(clamp(elapsed / 0.5, 0, 1));
      const wBounce = Math.abs(Math.sin(wDrop * Math.PI * 1.5)) * (1 - wDrop) * 6;
      drawRestingUnitWeapon(ctx, u, visualSkin, -dir * (12 + wDrop * 10), -4.2 - wBounce, 0.65 + wDrop * 0.9);
      if (isSpeartonClass) {
        drawDroppedSpeartonShield(ctx, u, visualSkin, -dir * (6 + wDrop * 8), -4.2 - wBounce * 0.5, 0.25);
      }
      drawStuckBodyArrows(ctx, u, s, headX, headY, isSpeartonClass);
      ctx.restore();
    }

    if (isDissolvingZombie && zombieDissolveP > 0.02) {
      drawZombieBonePileOverlay(ctx, u, dir * 10, zombieDissolveP, zombieBoneScale);
    }
    ctx.restore();
    return;
  }

  // ==========================================================================
  // 7. BURN / SHOCK / POISON (電擊抽搐僵直倒地 / 烈焰掙扎焦枯 / 劇毒摀喉蜷縮!)
  // ==========================================================================
  if (kind === 'burn_shock') {
    ctx.scale(u.facing * s, s);
    const variant = u.deathVariant ?? 0; // 0=electro shock, 1=burn flames, 2=poison clutch
    const dir = localDir;
    const convulseDur = variant === 0 ? 0.36 : 0.38;
    const isConvulsing = elapsed < convulseDur;
    const fallP = easeInQuad(clamp((elapsed - convulseDur) / 0.42, 0, 1));
    const charP = smoothstep(clamp(elapsed / 0.55, 0, 1));
    const jitter = isConvulsing ? Math.sin(elapsed * 78 + u.id) * (variant === 0 ? 2.6 : 1.5) : 0;

    // Charred/darkened silhouette for electrocution & fire
    const effColor =
      variant === 0 && isConvulsing && Math.sin(elapsed * 55) > 0.35
        ? '#e8fbff'
        : variant <= 1 && charP > 0.3
        ? '#141212'
        : bodyColor;

    drawGroundImpactDust(ctx, dir * 14, -1, (elapsed - (convulseDur + 0.38)) / 0.45, 0.9);

    if (corpseVisAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha *= corpseVisAlpha;
      ctx.strokeStyle = effColor;
      ctx.fillStyle = effColor;

      let hipX: number;
      let hipY: number;
      let shX: number;
      let shY: number;
      let hdX: number;
      let hdY: number;

      if (variant === 0) {
        // Stiff board-like electrocution convulsion -> rigid timber topple!
        const tilt = fallP * (Math.PI * 0.47) * dir;
        ctx.save();
        ctx.translate(jitter, 0);
        ctx.rotate(tilt);
        hipX = -1;
        hipY = -28;
        shX = 1 - dir * (isConvulsing ? 3.5 : 0);
        shY = -51;
        hdX = shX - dir * (isConvulsing ? 3 : 0);
        hdY = -61.5;

        if (!u.isCrawling) {
          ctx.lineWidth = legW;
          drawIKLeg(ctx, hipX, hipY, -6, -2.8, femurLen, tibiaLen, footLen, 0);
          drawIKLeg(ctx, hipX, hipY, 6, -2.8, femurLen, tibiaLen, footLen, 0);
        }
        ctx.lineWidth = torsoW;
        drawCurvedSpine(ctx, hipX, hipY, shX, shY, isConvulsing ? -4.2 : 0.8);
        ctx.beginPath();
        ctx.arc(hdX, hdY, headR, 0, Math.PI * 2);
        ctx.fill();
        drawHeadgear(ctx, u, visualSkin, hdX, hdY, headR, gearColor, accentColor, isGoldUnit);
        ctx.strokeStyle = effColor;
        ctx.lineWidth = armW;
        const spasm = isConvulsing ? Math.sin(elapsed * 64) * 5 : 0;
        drawIKArm(ctx, shX, shY + 2, shX + 14, shY - 6 + spasm, 13, 12, 1);
        drawIKArm(ctx, shX - 2, shY + 2, shX - 13, shY - 4 - spasm, 13, 12, -1);

        // Crackling electric cyan arcs around spasming skeleton!
        if (elapsed < 0.72) {
          const arcFade = clamp(1 - elapsed / 0.72, 0, 1);
          ctx.strokeStyle = `rgba(124, 244, 255, ${(0.92 * arcFade).toFixed(3)})`;
          ctx.lineWidth = 2.0;
          for (let a = 0; a < 3; a++) {
            const ph = Math.floor(elapsed * 32) + a * 17 + u.id;
            const ox = ((ph * 13) % 18) - 9;
            const oy = -14 - ((ph * 19) % 44);
            ctx.beginPath();
            ctx.moveTo(ox - 8, oy - 4);
            ctx.lineTo(ox + 2, oy + 3);
            ctx.lineTo(ox - 3, oy + 10);
            ctx.lineTo(ox + 9, oy + 15);
            ctx.stroke();
          }
        }
        ctx.restore();
      } else {
        // Variant 1 (Fire) or Variant 2 (Poison): flail/clutch -> curl onto knees -> charred/curled collapse!
        const cP = smoothstep(clamp(elapsed / convulseDur, 0, 1));
        hipX = lerp(snap.hipX, dir * 3 * fallP, entry);
        hipY = lerp(snap.hipY, -28 + cP * 9 + fallP * 14.5, entry);
        shX = lerp(snap.shoulderX, hipX + jitter + dir * (4 + fallP * 14), entry);
        shY = lerp(snap.shoulderY, hipY - 21 * (1 - fallP * 0.82), entry);
        hdX = lerp(snap.headX, shX + dir * (3 + fallP * 8), entry);
        hdY = lerp(snap.headY, Math.min(-headR + 1.2, shY - 8.5 * (1 - fallP * 0.86)), entry);

        if (!u.isCrawling) {
          ctx.lineWidth = legW;
          drawIKLeg(ctx, hipX, hipY, hipX - dir * (9 + fallP * 6), -2.8, femurLen, tibiaLen, footLen, 0.42);
          drawIKLeg(ctx, hipX, hipY, hipX - dir * (2 + fallP * 3), -2.8, femurLen, tibiaLen, footLen, 0.3);
        }
        ctx.lineWidth = torsoW;
        drawCurvedSpine(ctx, hipX, hipY, shX, shY, dir * (5.5 + cP * 2));
        ctx.beginPath();
        ctx.arc(hdX, hdY, headR, 0, Math.PI * 2);
        ctx.fill();
        drawHeadgear(ctx, u, visualSkin, hdX, hdY, headR, gearColor, accentColor, isGoldUnit);

        ctx.strokeStyle = effColor;
        ctx.lineWidth = armW;
        if (variant === 1 && isConvulsing) {
          // Swatting frantically at flames!
          const fl = Math.sin(elapsed * 28 + u.id) * 11;
          drawIKArm(ctx, shX, shY + 1, shX + 12, shY - 12 + fl, 13, 12, 1);
          drawIKArm(ctx, shX - 2, shY + 2, shX - 8, shY - 10 - fl, 13, 12, -1);
        } else if (variant === 2 && isConvulsing) {
          // Clutching throat / stomach in poison agony!
          drawIKArm(ctx, shX, shY + 1, hdX - 2, hdY + 6, 13, 12, 1);
          drawIKArm(ctx, shX - 2, shY + 2, (hipX + shX) * 0.5 + 3, (hipY + shY) * 0.5, 13, 12, 1);
        } else {
          drawIKArm(ctx, shX, shY + 1, shX + dir * 9, -2.6, 13, 12, dir);
          drawIKArm(ctx, shX - dir * 2, shY + 2, shX + dir * 2, -2.5, 13, 12, dir);
        }

        // Licking flames (variant 1) or toxic fumes (variant 2)
        if (elapsed < 1.3) {
          const fxFade = clamp(1 - elapsed / 1.3, 0, 1);
          for (let f = 0; f < 4; f++) {
            const fp = (time * 2.4 + f * 0.25 + u.id * 0.13) % 1;
            const fx = lerp(hipX, shX, f / 3) + Math.sin(time * 8 + f * 2) * 4;
            const fy = lerp(hipY, shY, f / 3) - fp * 22;
            ctx.save();
            ctx.globalAlpha *= (1 - fp) * fxFade * 0.78;
            ctx.fillStyle =
              variant === 1
                ? fp < 0.4 ? '#ffe052' : fp < 0.72 ? '#ff6e14' : '#3a3432'
                : '#72e342';
            ctx.beginPath();
            ctx.arc(fx, fy, (variant === 1 ? 4.2 : 3.6) * (0.6 + fp * 0.8), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      // Lingering dark smoke curling upward off electrocuted/charred body
      if (variant <= 1 && elapsed > 0.25 && elapsed < 2.2) {
        const sFade = clamp(1 - (elapsed - 0.25) / 1.95, 0, 1);
        for (let k = 0; k < 3; k++) {
          const sp = (time * 1.1 + k * 0.33 + u.id * 0.17) % 1;
          ctx.save();
          ctx.globalAlpha *= (1 - sp) * sFade * 0.42;
          ctx.fillStyle = '#38383c';
          ctx.beginPath();
          ctx.arc(dir * (8 + k * 4) + Math.sin(time * 4 + k) * 4, -8 - sp * 32, 3.5 + sp * 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      drawRestingUnitWeapon(ctx, u, visualSkin, -dir * 14, -4.0, 1.48);
      ctx.restore();
    }

    if (isDissolvingZombie && zombieDissolveP > 0.02) {
      drawZombieBonePileOverlay(ctx, u, dir * 8, zombieDissolveP, zombieBoneScale);
    }
    ctx.restore();
    return;
  }

  // ==========================================================================
  // 8. REALISTIC MULTI-STAGE KNEEL & COLOSSAL TOPPLE (Giants/Bosses + dramatic soldiers)
  // ==========================================================================
  if (kind === 'kneel') {
    ctx.scale(u.facing * s, s);
    const kneelDur = isGiantClass ? 0.64 : 0.44;
    const toppleStart = isGiantClass ? 0.68 : 0.48;
    const toppleDur = isGiantClass ? 0.68 : 0.46;

    const k1 = smoothstep(clamp(elapsed / kneelDur, 0, 1));
    const rawT2 = clamp((elapsed - toppleStart) / toppleDur, 0, 1);
    const t2 = easeInQuad(rawT2);
    const landElapsed = Math.max(0, elapsed - (toppleStart + toppleDur));
    const bounce =
      landElapsed > 0 && landElapsed < 0.36
        ? Math.abs(Math.sin(landElapsed * 18)) * Math.exp(-landElapsed * 8.2) * (isGiantClass ? 4.8 : 3.0)
        : 0;

    if (bloodEnabled) {
      drawSubtleBloodPool(
        ctx,
        16,
        -1.5,
        isGiantClass ? 28 : 16,
        isGiantClass ? 6.8 : 4.0,
        bloodColor,
        (elapsed - (toppleStart + toppleDur * 0.45)) / 1.0,
        isGiantClass ? 0.46 : 0.42
      );
    }

    // Weapon clatter dust + knee drop dust + colossal faceplant dust!
    drawGroundImpactDust(ctx, 26, -1, (elapsed - (isGiantClass ? 0.48 : 0.36)) / 0.42, isGiantClass ? 1.15 : 0.62);
    drawGroundImpactDust(ctx, 0, -1, (elapsed - kneelDur * 0.85) / 0.42, isGiantClass ? 1.25 : 0.72);
    drawGroundImpactDust(ctx, 24, -1, (elapsed - (toppleStart + toppleDur * 0.92)) / 0.58, isGiantClass ? 2.05 : 0.98);

    const hipX = lerp(snap.hipX, -2 + t2 * 5, entry);
    const hipY = lerp(snap.hipY, -28 + k1 * 13.5 + t2 * 9.5 - bounce * 0.45, entry);
    const shoulderX = lerp(snap.shoulderX, hipX + 5 + k1 * 9 + t2 * 16, entry);
    const shoulderY = lerp(snap.shoulderY, hipY - 22 * (1 - t2 * 0.86) + k1 * 6 - bounce * 0.8, entry);
    const headX = lerp(snap.headX, shoulderX + 4 + k1 * 4 + t2 * 8, entry);
    const headY = lerp(snap.headY, Math.min(-headR + 1.5, shoulderY - 9 * (1 - t2 * 0.9) + k1 * 4 - bounce), entry);

    if (u.type === 'giant' || u.type === 'griffon' || u.type === 'final_boss') {
      drawRestingGiantCorpseProp(ctx, u.type === 'giant' ? '#121212' : bodyColor, -34, -2);
    }

    // KAI RIDER SPECIAL: Ejected Deadkai rider flies off the collapsing Giant's shoulders and tumbles onto the turf!
    if (u.type === 'kai_rider') {
      const ejectT = Math.max(0, elapsed - 0.16);
      const riderArc = simulateBounceArc(ejectT, snap.shoulderX - 10, snap.shoulderY - 10, 62, 118, 520, -12, 6.2, 0.42, 0.38);
      const riderImg =
        getLoadedImage((ASSETS.equip as Record<string, string | undefined>).kaiRiderBody || '') ||
        getLoadedImage(ASSETS.equip.kaiRiderTop);
      if (riderImg) {
        const rh = 36;
        const rw = rh * (riderImg.naturalWidth / Math.max(1, riderImg.naturalHeight));
        ctx.save();
        ctx.translate(riderArc.x, riderArc.y);
        ctx.rotate(clamp(riderArc.rot, -2.4, 2.4));
        ctx.drawImage(riderImg, -rw * 0.5, -rh * 0.5, rw, rh);
        ctx.restore();
      }
      drawGroundImpactDust(ctx, riderArc.x, -1, (ejectT - riderArc.firstBounceT) / 0.38, 0.8);
    }

    // Legs fold to knees then trail behind the toppled torso
    ctx.lineWidth = legW;
    drawIKLeg(ctx, hipX, hipY, hipX - 10 * k1 - 5 * (1 - k1) - t2 * 10, -2.8, femurLen, tibiaLen, footLen, 0.4 * k1);
    drawIKLeg(ctx, hipX, hipY, hipX + 3 - t2 * 8, -2.8, femurLen, tibiaLen, footLen, 0.25 * k1);

    drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, true);

    ctx.lineWidth = torsoW;
    drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, (5 + k1 * 4) * (1 - t2 * 0.55));

    drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, false);

    ctx.beginPath();
    ctx.arc(headX, headY, headR, 0, Math.PI * 2);
    ctx.fill();

    if (u.type === 'kai_rider') {
      const kv = getLoadedImage(ASSETS.equip.kaiVisor);
      if (kv) {
        const dh = headR * 2.55;
        const dw = dh * (kv.naturalWidth / Math.max(1, kv.naturalHeight));
        ctx.save();
        ctx.translate(headX, headY);
        ctx.rotate(t2 * 0.55);
        ctx.drawImage(kv, -dw * 0.48, -dh * 0.46, dw, dh);
        ctx.restore();
      }
    }
    drawHeadgear(ctx, u, visualSkin, headX, headY, headR, gearColor, accentColor, isGoldUnit);

    // Arms: one hand clutches chest while other tries weakly to catch the fall before collapsing flat!
    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = armW;
    const arm1X = lerp(hipX + 12, shoulderX + 13, t2);
    const arm1Y = lerp(-3.5, -2.8 - bounce * 0.3, t2);
    const arm2X = lerp(hipX + 5, shoulderX + 5, t2);
    const arm2Y = lerp(hipY - 3, -2.4 - bounce * 0.2, t2);
    drawIKArm(ctx, shoulderX, shoulderY + 2, arm1X, arm1Y, isGiantClass ? 15.5 : 13, isGiantClass ? 15 : 12, 1);
    drawIKArm(ctx, shoulderX - 2, shoulderY + 3, arm2X, arm2Y, isGiantClass ? 15.5 : 13, isGiantClass ? 15 : 12, 1);

    // Weapon / club / stone shield slips early and clatters heavily with bounce
    const wDrop = smoothstep(clamp(elapsed / (isGiantClass ? 0.58 : 0.48), 0, 1));
    const wBounce = Math.abs(Math.sin(wDrop * Math.PI * 1.5)) * (1 - wDrop) * (isGiantClass ? 9 : 6);
    if (u.type === 'stone_giant') {
      drawStoneGiantShield(ctx, 20 + wDrop * 13, -10 - wBounce, false);
      if (wDrop > 0.30) {
        ctx.fillStyle = '#6c6f73';
        for (let r = 0; r < 5; r++) {
          const rx = -14 + r * 12 + wDrop * (r - 2) * 7;
          const ry = -2.5 - Math.max(0, (1 - wDrop) * 11);
          ctx.beginPath();
          ctx.arc(rx, ry, 2.2 + (r % 2), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (isGiantClass) {
      drawDroppedUnitClub(ctx, u, visualSkin, 22 + wDrop * 14, -8 - wBounce, 0.75 + wDrop * 0.78);
    } else {
      drawRestingUnitWeapon(ctx, u, visualSkin, 15 + wDrop * 11, -4.5 - wBounce, 0.65 + wDrop * 0.88);
    }

    drawStuckBodyArrows(ctx, u, s, headX, headY, isSpeartonClass);
    ctx.restore();
    return;
  }

  // ==========================================================================
  // 9. STANDARD COLLAPSE (3 Natural Choreographed Variants: Supine Stagger / Gut-Clutch / Side-Crumple!)
  // ==========================================================================
  if (kind === 'collapse') {
    ctx.scale(u.facing * s, s);
    const variant = u.deathVariant ?? (u.id % 3);
    const fallBack = variant === 0 || (u.deathDir ?? -u.facing) === -u.facing;
    const recoilP = smoothstep(clamp(elapsed / 0.14, 0, 1));
    const fallP = clamp((elapsed - 0.08) / 0.48, 0, 1);
    const fallEase = easeInQuad(fallP);
    const landElapsed = Math.max(0, elapsed - 0.56);
    const bounce =
      landElapsed > 0 && landElapsed < 0.30
        ? Math.abs(Math.sin(landElapsed * 21)) * Math.exp(-landElapsed * 9.5) * 3.2
        : 0;
    const twitch =
      landElapsed > 0.05 && landElapsed < 0.28
        ? Math.sin(landElapsed * 28 + u.id) * (1 - landElapsed / 0.28) * 1.6
        : 0;

    if (fallBack && variant !== 2) {
      // VARIANT 0: BACKWARD SUPINE STAGGER COLLAPSE
      if (bloodEnabled) {
        drawSubtleBloodPool(ctx, -14, -1.5, 16, 4.1, bloodColor, (elapsed - 0.36) / 0.92, 0.44);
      }
      drawGroundImpactDust(ctx, -18, -1, (elapsed - 0.50) / 0.45, 0.94);

      const hipX = lerp(snap.hipX, -recoilP * 3 - fallEase * 5, entry);
      const hipY = lerp(snap.hipY, -28 + fallEase * 23.2 - bounce * 0.45, entry);
      const shoulderX = lerp(snap.shoulderX, hipX - 2 - recoilP * 4 - fallEase * 17, entry);
      const shoulderY = lerp(snap.shoulderY, hipY - 22 * (1 - fallEase * 0.88) - bounce * 0.8, entry);
      const headX = lerp(snap.headX, shoulderX - 1 - recoilP * 2 - fallEase * 9, entry);
      const headY = lerp(snap.headY, Math.min(-headR + 1.2, shoulderY - 9 * (1 - fallEase * 0.92) - bounce), entry);

      if (u.type === 'miner') {
        drawMinerGroundSack(ctx, u, visualSkin, 0, gearColor, accentColor, true, 0);
      }

      if (!u.isCrawling) {
        ctx.lineWidth = legW;
        drawIKLeg(ctx, hipX, hipY, hipX + 12 + fallEase * 10, -2.6, femurLen, tibiaLen, footLen, 0.18 + fallEase * 0.22);
        drawIKLeg(ctx, hipX, hipY, hipX + 4 + fallEase * 7, -2.6, femurLen, tibiaLen, footLen, 0.35);
      }

      drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, true);

      ctx.lineWidth = torsoW;
      drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, -3 * (1 - fallEase * 0.6));

      drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, false);

      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = armW;
      drawIKArm(ctx, shoulderX, shoulderY + 1, shoulderX - 6 - fallEase * 8 + twitch, -2.6 - (1 - fallEase) * 14, 13, 12, -1);
      drawIKArm(ctx, shoulderX + 2, shoulderY + 2, shoulderX + 9 + fallEase * 5 - twitch, -2.4 - (1 - fallEase) * 10, 13, 12, 1);

      const hasPopHelm =
        isSpeartonClass || u.type === 'magikill' || u.type === 'swordwrath' || u.type === 'elite_swordwrath' || u.type === 'minion';
      if (hasPopHelm && fallEase > 0.25) {
        const hpP = clamp((fallEase - 0.25) / 0.75, 0, 1);
        const popX = headX - 7 - hpP * 11;
        const popBounce = Math.abs(Math.sin(hpP * Math.PI * 1.5)) * (1 - hpP) * 8;
        ctx.save();
        ctx.translate(popX, -headR * 0.8 - popBounce);
        ctx.rotate(-hpP * 1.15);
        drawHeadgear(ctx, u, visualSkin, 0, 0, headR, gearColor, accentColor, isGoldUnit);
        ctx.restore();
      } else {
        drawHeadgear(ctx, u, visualSkin, headX, headY, headR, gearColor, accentColor, isGoldUnit);
      }

      const wDrop = smoothstep(clamp(elapsed / 0.54, 0, 1));
      const wBounce = Math.abs(Math.sin(wDrop * Math.PI * 1.6)) * (1 - wDrop) * 7;
      drawRestingUnitWeapon(ctx, u, visualSkin, 10 + wDrop * 12, -4.2 - wBounce, 0.5 + wDrop * 1.05);
      if (isSpeartonClass) {
        drawDroppedSpeartonShield(ctx, u, visualSkin, 6 + wDrop * 14, -4.5 - wBounce * 0.7, 0.2 + wDrop * 0.45);
      }

      drawStuckBodyArrows(ctx, u, s, headX, headY, isSpeartonClass);
      ctx.restore();
      return;
    }

    // VARIANT 1 (Gut-Clutch Knee-Drop -> Faceplant) & VARIANT 2 (Twisted Side-Crumple)
    const isSideCrumple = variant === 2;
    const phase1 = smoothstep(clamp(dp / 0.40, 0, 1));
    const phase2 = easeInQuad(clamp((dp - 0.40) / 0.60, 0, 1));

    if (bloodEnabled) {
      drawSubtleBloodPool(ctx, isSideCrumple ? 8 : 14, -1.5, 16, 4.0, bloodColor, (elapsed - 0.38) / 0.92, 0.44);
    }
    drawGroundImpactDust(ctx, isSideCrumple ? 11 : 18, -1, (elapsed - 0.52) / 0.45, 0.92);

    const hipX = lerp(snap.hipX, (isSideCrumple ? -5 : -3) + phase2 * 4, entry);
    const hipY = lerp(snap.hipY, -28 + phase1 * 14 + phase2 * 9.5 - bounce * 0.4, entry);
    const shoulderX = lerp(snap.shoulderX, hipX + 4 + phase1 * (isSideCrumple ? 5 : 8) + phase2 * (isSideCrumple ? 10 : 13), entry);
    const shoulderY = lerp(snap.shoulderY, hipY - 22 * (1 - phase2 * 0.85) + phase1 * 6 - bounce * 0.75, entry);
    const headX = lerp(snap.headX, shoulderX + 2 + phase2 * (isSideCrumple ? 7.5 : 9.5), entry);
    const headY = lerp(snap.headY, Math.min(-headR + 1, shoulderY - 9 * (1 - phase2 * 0.88) - bounce), entry);

    if (u.type === 'miner') {
      drawMinerGroundSack(ctx, u, visualSkin, 0, gearColor, accentColor, true, 0);
    }

    if (!u.isCrawling) {
      ctx.lineWidth = legW;
      if (isSideCrumple) {
        drawIKLeg(ctx, hipX, hipY, hipX - 10 - phase2 * 6, -2.8, femurLen, tibiaLen, footLen, 0.52 * phase1);
        drawIKLeg(ctx, hipX, hipY, hipX + 6 - phase2 * 4, -2.6, femurLen, tibiaLen, footLen, 0.22 * phase1);
      } else {
        drawIKLeg(ctx, hipX, hipY, hipX - 11 - phase2 * 10, -2.8, femurLen, tibiaLen, footLen, 0.45 * phase1);
        drawIKLeg(ctx, hipX, hipY, hipX - 3 - phase2 * 7, -2.8, femurLen, tibiaLen, footLen, 0.3 * phase1);
      }
    }

    drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, true);

    ctx.lineWidth = torsoW;
    drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, (isSideCrumple ? 5.8 : 4.2) * (1 - phase2 * 0.45));

    drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, false);

    ctx.beginPath();
    ctx.arc(headX, headY, headR, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = armW;
    if (isSideCrumple) {
      drawIKArm(ctx, shoulderX, shoulderY + 1, (hipX + shoulderX) * 0.5 + 4, -3.2, 13, 12, 1);
      drawIKArm(ctx, shoulderX - 2, shoulderY + 2, shoulderX + 9 + phase2 * 4 + twitch, -2.5, 13, 12, -1);
    } else {
      const clutch = (1 - phase2) * phase1;
      drawIKArm(
        ctx,
        shoulderX,
        shoulderY + 1,
        lerp(shoulderX + 10 + phase2 * 8 + twitch, hipX + 4, clutch),
        lerp(-2.6, hipY - 5, clutch),
        13,
        12,
        1
      );
      drawIKArm(ctx, shoulderX - 2, shoulderY + 2, shoulderX + 4 + phase2 * 6 - twitch, -2.4, 13, 12, 1);
    }

    const hasPopHelm =
      isSpeartonClass || u.type === 'magikill' || u.type === 'swordwrath' || u.type === 'elite_swordwrath' || u.type === 'minion';
    if (hasPopHelm && phase2 > 0.15) {
      const popX = headX + 8 + phase2 * 11;
      const popBounce = Math.abs(Math.sin(phase2 * Math.PI * 1.5)) * (1 - phase2) * 9;
      ctx.save();
      ctx.translate(popX, -headR * 0.85 - popBounce);
      ctx.rotate(phase2 * 0.95);
      drawHeadgear(ctx, u, visualSkin, 0, 0, headR, gearColor, accentColor, isGoldUnit);
      ctx.restore();
    } else {
      drawHeadgear(ctx, u, visualSkin, headX, headY, headR, gearColor, accentColor, isGoldUnit);
    }

    const wDrop = smoothstep(clamp(elapsed / 0.54, 0, 1));
    const wBounce = Math.abs(Math.sin(wDrop * Math.PI * 1.5)) * (1 - wDrop) * 6;
    drawRestingUnitWeapon(ctx, u, visualSkin, shoulderX + 12 + phase2 * 9, -4.5 - wBounce, 0.75 + phase2 * 0.78);
    if (isSpeartonClass) {
      drawDroppedSpeartonShield(ctx, u, visualSkin, shoulderX + 6 + phase2 * 10, -4.0 - wBounce * 0.6, -0.15 + phase2 * 0.5);
    }

    drawStuckBodyArrows(ctx, u, s, headX, headY, isSpeartonClass);
    ctx.restore();
    return;
  }

  // ==========================================================================
  // 10. REALISTIC ARTICULATED HEADSHOT DEATH (Skull whip + popping helm + arterial exit mist!)
  // ==========================================================================
  if (kind === 'headshot_front' || kind === 'headshot_back') {
    const backFall = kind === 'headshot_front';
    const dir: 1 | -1 = backFall ? -1 : 1;
    ctx.scale(u.facing * s, s);

    const snapP = smoothstep(clamp(elapsed / 0.11, 0, 1));
    const fallP = clamp((elapsed - 0.08) / 0.48, 0, 1);
    const f2 = easeInQuad(fallP);
    const landElapsed = Math.max(0, elapsed - 0.56);
    const bounce =
      landElapsed > 0 && landElapsed < 0.32
        ? Math.abs(Math.sin(landElapsed * 20)) * Math.exp(-landElapsed * 9) * 3.5
        : 0;

    if (bloodEnabled) {
      drawSubtleBloodPool(ctx, dir * 18, -1.5, 17, 4.3, bloodColor, (elapsed - 0.30) / 0.88, 0.48);
    }
    drawGroundImpactDust(ctx, dir * 18, -1, (elapsed - 0.50) / 0.45, 0.95);

    if (corpseVisAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha *= corpseVisAlpha;

      const hipX = lerp(snap.hipX, dir * (2 + f2 * 6), entry);
      const hipY = lerp(snap.hipY, -28 + f2 * 23.4 - bounce * 0.45, entry);
      const shoulderX = lerp(snap.shoulderX, hipX + dir * (3.5 * snapP + f2 * 17), entry);
      const shoulderY = lerp(snap.shoulderY, hipY - 22 * (1 - f2 * 0.87) - bounce * 0.8, entry);
      const headX = lerp(snap.headX, shoulderX + dir * (5 * snapP + f2 * 9.5), entry);
      const headY = lerp(snap.headY, Math.min(-headR + 1.2, shoulderY - 9.5 * (1 - f2 * 0.9) - bounce), entry);

      if (!u.isCrawling) {
        ctx.lineWidth = legW;
        drawIKLeg(ctx, hipX, hipY, hipX - dir * (9 + f2 * 11), -2.8, femurLen, tibiaLen, footLen, 0.35);
        drawIKLeg(ctx, hipX, hipY, hipX - dir * (2 + f2 * 6), -2.8, femurLen, tibiaLen, footLen, 0.2);
      }

      drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, true);

      ctx.lineWidth = torsoW;
      drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, dir * (4.0 * (1 - f2 * 0.6)));

      drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, false);

      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.fill();

      // Helmet pops violently off skull on headshot impact!
      const hasHelm =
        isSpeartonClass || u.type === 'magikill' || u.type === 'swordwrath' || u.type === 'elite_swordwrath' || u.type === 'minion' || u.type === 'golden_archidon';
      if (hasHelm) {
        const helmArc = simulateBounceArc(elapsed, snap.headX, snap.headY, dir * 56, 118, 520, -headR * 0.8, dir * 10.5, 0.45, 0.42);
        ctx.save();
        ctx.translate(helmArc.x, helmArc.y);
        ctx.rotate(helmArc.rot);
        drawHeadgear(ctx, u, visualSkin, 0, 0, headR, gearColor, accentColor, isGoldUnit);
        ctx.restore();
      } else {
        drawHeadgear(ctx, u, visualSkin, headX, headY, headR, gearColor, accentColor, isGoldUnit);
      }

      // Hands jerk briefly toward fatal skull wound then slide slack onto turf
      const relaxP = smoothstep(clamp((elapsed - 0.42) / 0.34, 0, 1));
      const clutchX = headX - dir * 5;
      const clutchY = headY + 1;
      ctx.strokeStyle = bodyColor;
      ctx.lineWidth = armW;
      drawIKArm(
        ctx,
        shoulderX,
        shoulderY + 2,
        lerp(clutchX, shoulderX + dir * 8, relaxP),
        lerp(clutchY, -2.5, relaxP),
        13,
        12,
        backFall ? 1 : -1
      );
      drawIKArm(
        ctx,
        shoulderX - 1,
        shoulderY + 3,
        lerp(clutchX - dir * 2, shoulderX - dir * 6, relaxP),
        lerp(clutchY + 3, -2.4, relaxP),
        13,
        12,
        backFall ? 1 : -1
      );

      const wDrop = smoothstep(clamp(elapsed / 0.5, 0, 1));
      const wBounce = Math.abs(Math.sin(wDrop * Math.PI * 1.5)) * (1 - wDrop) * 7;
      drawRestingUnitWeapon(ctx, u, visualSkin, -dir * (10 + wDrop * 12), -4.2 - wBounce, 0.5 + wDrop * 1.1);
      if (isSpeartonClass) {
        drawDroppedSpeartonShield(ctx, u, visualSkin, -dir * (6 + wDrop * 10), -4.2 - wBounce * 0.6, 0.25);
      }

      drawStuckBodyArrows(ctx, u, s, headX, headY, isSpeartonClass);

      // Directional headshot exit spray mist!
      if (bloodEnabled && elapsed < 0.48) {
        drawArterialSpray(ctx, headX + dir * 4, headY - 1, dir > 0 ? -0.18 : Math.PI + 0.18, elapsed, 0.46, bloodColor, 0.92, u.id + 5);
      }
      ctx.restore();
    }

    if (isDissolvingZombie && zombieDissolveP > 0.02) {
      drawZombieBonePileOverlay(ctx, u, dir * 16, zombieDissolveP, zombieBoneScale);
    }
    ctx.restore();
    return;
  }

  // ==========================================================================
  // 11. EXPLOSION / HEAVY KNOCKBACK ARTICULATED RAGDOLL TUMBLE
  // ==========================================================================
  const ragDir = -(u.deathDir ?? u.facing);
  const airborne = u.jumpZ > 3;

  if (airborne) {
    const ragRot = elapsed * 8.6 * ragDir;
    ctx.translate(0, -28 * s);
    ctx.rotate(ragRot);
    ctx.translate(0, 28 * s);
    ctx.scale(u.facing * s, s);

    // Articulated rotational-lag limbs (bend dynamically with tumble instead of rigid T-pose!)
    const flail = Math.sin(elapsed * 22 + u.id) * 9;
    const lagX = ragDir * u.facing * 6;
    if (!u.isCrawling) {
      ctx.lineWidth = legW;
      drawIKLeg(ctx, 0, -26, -12 + lagX + flail * 0.55, -5, femurLen, tibiaLen, footLen, 0.45);
      drawIKLeg(ctx, 0, -26, 11 + lagX * 0.6 - flail * 0.55, -7, femurLen, tibiaLen, footLen, -0.22);
    }
    ctx.lineWidth = torsoW;
    drawCurvedSpine(ctx, 0, -26, 2 - lagX * 0.25, -49, -3.2);
    ctx.beginPath();
    ctx.arc(2 - lagX * 0.3, -59, headR, 0, Math.PI * 2);
    ctx.fill();
    drawHeadgear(ctx, u, visualSkin, 2 - lagX * 0.3, -59, headR, gearColor, accentColor, isGoldUnit);
    ctx.lineWidth = armW;
    ctx.strokeStyle = bodyColor;
    drawIKArm(ctx, 2, -47, -15 + lagX * 0.4, -56 + flail, 13, 12, -1);
    drawIKArm(ctx, 2, -47, 15 + lagX * 0.4, -54 - flail, 13, 12, 1);
    drawStuckBodyArrows(ctx, u, s, 2, -59, isSpeartonClass);
  } else {
    // Landed crumpled ragdoll with skid dust, subtle blood seep, sprawled limbs & dropped gear
    ctx.scale(u.facing * s, s);
    const dir = localDir;
    const oppDir: 1 | -1 = dir === 1 ? -1 : 1;
    if (bloodEnabled) {
      drawSubtleBloodPool(ctx, dir * 10, -1.5, 16, 4.0, bloodColor, clamp((elapsed - 0.25) / 0.85, 0, 1), 0.42);
    }
    drawGroundImpactDust(ctx, dir * 8, -1, (elapsed - 0.35) / 0.45, 1.0);

    if (corpseVisAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha *= corpseVisAlpha;
      const hipX = -dir * 4;
      const hipY = -5.2;
      const shoulderX = hipX + dir * 21;
      const shoulderY = -6.2;
      const headX = shoulderX + dir * 9.5;
      const headY = -headR + 1.2;

      if (!u.isCrawling) {
        ctx.lineWidth = legW;
        drawIKLeg(ctx, hipX, hipY, hipX - dir * 15, -2.6, femurLen, tibiaLen, footLen, 0.38);
        drawIKLeg(ctx, hipX, hipY, hipX - dir * 8, -2.8, femurLen, tibiaLen, footLen, 0.22);
      }
      drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, true);
      ctx.lineWidth = torsoW;
      drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, dir * 2.5);
      drawCorpseTorsoAccessories(ctx, u, visualSkin, hipX, hipY, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit, time, false);
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.fill();
      drawHeadgear(ctx, u, visualSkin, headX, headY, headR, gearColor, accentColor, isGoldUnit);

      ctx.lineWidth = armW;
      ctx.strokeStyle = bodyColor;
      drawIKArm(ctx, shoulderX, shoulderY + 1, shoulderX + dir * 10, -2.5, 13, 12, dir);
      drawIKArm(ctx, shoulderX - dir * 2, shoulderY + 2, shoulderX - dir * 7, -2.4, 13, 12, oppDir);
      drawRestingUnitWeapon(ctx, u, visualSkin, headX + dir * 9, -4.2, 1.48);
      if (isSpeartonClass) {
        drawDroppedSpeartonShield(ctx, u, visualSkin, hipX - dir * 12, -4.2, 0.35);
      }
      drawStuckBodyArrows(ctx, u, s, headX, headY, isSpeartonClass);
      ctx.restore();
    }

    if (isDissolvingZombie && zombieDissolveP > 0.02) {
      drawZombieBonePileOverlay(ctx, u, dir * 8, zombieDissolveP, zombieBoneScale);
    }
  }
  void isMageClass;
  ctx.restore();
}

// ============================================================================
// IDLE FLOURISH: SWORDWRATH / SPEARTON / GOLDEN SPEARTON ATHLETIC PUSH-UPS!
// Smoothly blends standing <-> crouch-down <-> full plank push-up reps (`blend` 0..1)!
// ============================================================================

export function drawPushupFlourish(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  visualSkin: SkinId,
  bodyColor: string,
  gearColor: string,
  accentColor: string,
  isGoldUnit: boolean,
  time: number,
  blend = 1
): void {
  const b = smoothstep(clamp(blend, 0, 1));
  const isOneArm = (u.type === 'swordwrath' || u.type === 'elite_swordwrath') && u.id % 4 === 0;
  const rep = Math.sin(time * (isOneArm ? 3.8 : 4.4) + u.id) * 0.5 + 0.5;
  const chestLift = 7 + rep * 11;

  // Standing idle baseline (b = 0) -> Athletic plank push-up pose (b = 1)
  const plankHipX = -10;
  const plankHipY = -5 - rep * 4.5;
  const plankShX = 14;
  const plankShY = -chestLift;
  const plankHeadX = 24;
  const plankHeadY = plankShY - 3;

  const hipX = lerp(-1.2, plankHipX, b);
  const hipY = lerp(-28.5, plankHipY, b);
  const shoulderX = lerp(2.0, plankShX, b);
  const shoulderY = lerp(-51.5, plankShY, b);
  const headX = lerp(3.0, plankHeadX, b);
  const headY = lerp(-62.1, plankHeadY, b);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Weapon / shield smoothly set down on turf beside the training soldier
  ctx.save();
  ctx.globalAlpha *= clamp(b * 1.4, 0, 1);
  if (u.type === 'spearton' || u.type === 'elite_spearton' || u.type === 'golden_spearton') {
    const shTier = u.shieldTier ?? u.armorTier;
    const shieldUrl =
      u.type === 'golden_spearton'
        ? ASSETS.equip.goldSpeartonShield
        : visualSkin !== 'classic'
        ? ASSETS.skinSpShields[visualSkin]
        : shTier >= 1
        ? ASSETS.equip.speartonShield
        : undefined;
    const sImg = shieldUrl ? getLoadedImage(shieldUrl) : null;
    ctx.save();
    ctx.translate(lerp(-6, -32, b), lerp(-22, -8, b));
    ctx.rotate(-0.25 * b);
    if (sImg) {
      ctx.drawImage(sImg, -12, -14, 24, 28);
    } else {
      ctx.fillStyle = u.type === 'golden_spearton' ? '#f0c42a' : '#733e06';
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else {
    const swUrl =
      visualSkin !== 'classic'
        ? ASSETS.skinSwords[visualSkin]
        : u.weaponTier >= 3
        ? ASSETS.equip.classicSwordT3
        : u.weaponTier === 2
        ? ASSETS.equip.classicSwordT2
        : u.weaponTier === 1
        ? ASSETS.equip.classicSwordT1
        : ASSETS.equip.classicSwordT0;
    const swImg = swUrl ? getLoadedImage(swUrl) : null;
    if (swImg) {
      const sh = 30;
      const sw = sh * (swImg.naturalWidth / Math.max(1, swImg.naturalHeight));
      ctx.save();
      ctx.translate(lerp(4, -17, b), lerp(-20, -4, b));
      ctx.rotate(lerp(0.2, Math.PI * 0.48, b));
      ctx.drawImage(swImg, -sw * 0.5, -sh * 0.5, sw, sh);
      ctx.restore();
    } else {
      ctx.strokeStyle = '#9aa4b2';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-30, -3);
      ctx.lineTo(-4, -3);
      ctx.stroke();
    }
  }
  ctx.restore();

  ctx.strokeStyle = bodyColor;
  ctx.fillStyle = bodyColor;
  // Legs smoothly extend back from standing stance -> plank ball-of-foot support
  ctx.lineWidth = 6.2;
  drawIKLeg(ctx, hipX, hipY, lerp(-7.5, -34, b), -2.8, 15.6, 15.6, 5.5, 0.22 * b, b > 0.5 ? 1 : -1);
  if (b < 0.85) {
    drawIKLeg(ctx, hipX, hipY, lerp(6.8, -32, b), -2.8, 15.6, 15.6, 5.5, 0.22 * b, b > 0.5 ? 1 : -1);
  }
  // Rigid torso plank
  ctx.lineWidth = 8.4;
  drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, lerp(2.0, 1.0, b));
  // Head
  ctx.beginPath();
  ctx.arc(headX, headY, 7.6, 0, Math.PI * 2);
  ctx.fill();
  drawHeadgear(ctx, u, visualSkin, headX, headY, 7.6, gearColor, accentColor, isGoldUnit);
  // Pumping 2-bone IK push-up arm(s) (1-arm showoff pose for select Swordwrath!)
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 5.5;
  drawIKArm(
    ctx,
    shoulderX,
    shoulderY + 1,
    lerp(shoulderX + 8, shoulderX + 2, b),
    lerp(shoulderY + 12, -2.6, b),
    11.5,
    11.5,
    b > 0.45 ? -1 : 1
  );
  if (isOneArm && b > 0.65) {
    drawIKArm(ctx, shoulderX - 2, shoulderY + 2, hipX + 2, hipY - 5, 11.5, 11.5, 1);
  } else {
    drawIKArm(
      ctx,
      shoulderX - 2,
      shoulderY + 2,
      lerp(shoulderX - 5, shoulderX - 1, b),
      lerp(shoulderY + 14, -2.6, b),
      11.5,
      11.5,
      b > 0.45 ? -1 : 1
    );
  }
}

export function drawTorsoSkinAndWounds(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  visualSkin: SkinId,
  hipX: number,
  hipY: number,
  shoulderX: number,
  shoulderY: number,
  isDeadUnit: boolean,
  isGiantClass: boolean,
  bloodEnabled: boolean,
  time: number
): void {
  const midX = (hipX + shoulderX) * 0.5;
  const midY = (hipY + shoulderY) * 0.5;
  const torsoAngle = Math.atan2(shoulderY - hipY, shoulderX - hipX) + Math.PI * 0.5;

  // Official extracted SW:L Zombie torso ribcage wound PNGs rotated along torso vector (respecting bloodEnabled!)
  if (bloodEnabled && isDeadUnit && u.type !== 'kai_rider') {
    if (u.type === 'deadkai') {
      const cutImg = getLoadedImage(ASSETS.equip.deadkaiCut);
      if (cutImg) {
        const dh = 16;
        const dw = dh * (cutImg.naturalWidth / Math.max(1, cutImg.naturalHeight));
        ctx.save();
        ctx.translate(midX, midY);
        ctx.rotate(torsoAngle);
        ctx.drawImage(cutImg, -dw * 0.5, -dh * 0.5, dw, dh);
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(midX, midY);
        ctx.rotate(torsoAngle);
        ctx.strokeStyle = '#0c151c';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-4, -5);
        ctx.lineTo(4, -2);
        ctx.moveTo(-3, 2);
        ctx.lineTo(3, 5);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      const ribUrl =
        u.type === 'riser_dead'
          ? ASSETS.equip.riserRibs
          : u.type === 'toxic_dead'
          ? ASSETS.equip.toxicDeadRibs
          : u.type === 'pouncer_dead'
          ? ASSETS.equip.pouncerRibs
          : u.type === 'spearton_dead' || u.type === 'giant_spearton_dead' || u.type === 'stone_giant'
          ? ASSETS.equip.speartonDeadRibs
          : ASSETS.equip.deadRibs;
      const ribImg = getLoadedImage(ribUrl);
      if (ribImg) {
        const ribScale = isGiantClass ? (10.2 / 7.6) : 1.0;
        const dh = 16.5 * ribScale;
        const dw = dh * (ribImg.naturalWidth / Math.max(1, ribImg.naturalHeight));
        ctx.save();
        ctx.translate(midX, midY);
        ctx.rotate(torsoAngle);
        ctx.drawImage(ribImg, -dw * 0.48, -dh * 0.5, dw, dh);
        ctx.restore();
      }
    }
  }

  // Skin-specific torso markings (NEVER paint Order-Undead skin rib lines on real Deads!)
  if (!isDeadUnit && visualSkin === 'undead') {
    ctx.strokeStyle = '#e5dec6';
    ctx.lineWidth = 1.9;
    for (let r = 0; r < 3; r++) {
      const ry = shoulderY + 6 + r * 4.8;
      ctx.beginPath();
      ctx.moveTo(shoulderX - 4, ry);
      ctx.lineTo(shoulderX + 4, ry);
      ctx.stroke();
    }
    ctx.fillStyle = '#6ef2ff';
    ctx.beginPath();
    ctx.arc(shoulderX, shoulderY + 10, 2.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (visualSkin === 'savage') {
    ctx.strokeStyle = '#d96214';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 4, shoulderY + 3);
    ctx.lineTo(hipX + 4, hipY - 3);
    ctx.stroke();
    ctx.strokeStyle = '#eee3c8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 5, shoulderY + 1);
    ctx.lineTo(shoulderX - 9, shoulderY - 3);
    ctx.moveTo(hipX - 4, hipY - 1);
    ctx.lineTo(hipX + 4, hipY - 1);
    ctx.stroke();
  } else if (visualSkin === 'lava') {
    ctx.strokeStyle = '#ff9d1a';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 1, shoulderY + 3);
    ctx.lineTo(midX + 2, midY);
    ctx.lineTo(hipX - 1, hipY - 3);
    ctx.stroke();
  } else if (visualSkin === 'voltaic') {
    if (Math.sin(time * 18 + u.id) > 0.3) {
      ctx.strokeStyle = '#5eeeff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(shoulderX - 6, shoulderY + 4);
      ctx.lineTo(shoulderX - 1, shoulderY + 10);
      ctx.lineTo(shoulderX - 5, shoulderY + 16);
      ctx.stroke();
    }
  } else if (visualSkin === 'vamp') {
    ctx.strokeStyle = '#35f3ff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 2, shoulderY + 6);
    ctx.lineTo(shoulderX + 2, shoulderY + 13);
    ctx.stroke();
  }
}

// ============================================================================
// HEADGEAR (ALL 50+ OFFICIAL HELMETS, HATS & TITAN MASKS!)
// ============================================================================

export function drawHeadgear(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  visualSkin: SkinId,
  hx: number,
  hy: number,
  hr: number,
  gearColor: string,
  accentColor: string,
  isGoldUnit: boolean
): void {
  // 1. GOLDEN SPEARTON — Official HD Helmet Sprite!
  if (u.type === 'golden_spearton') {
    const img = getLoadedImage(ASSETS.equip.goldSpeartonHelm);
    if (img) {
      ctx.drawImage(img, hx - 19, hy - 25, 33, 37);
      return;
    }
  }

  // 2. GOLDEN ARCHIDON — Official HD Golden Archidon Helmet Sprite (`eq_gold_archidon_helm.png`)!
  if (u.type === 'golden_archidon') {
    const img = getLoadedImage(ASSETS.equip.goldArchidonHelm);
    if (img) {
      const aspect = img.naturalWidth / img.naturalHeight;
      const drawH = 26;
      const drawW = drawH * aspect;
      ctx.drawImage(img, hx - drawW * 0.52, hy - drawH * 0.56, drawW, drawH);
      return;
    }
  }

  // 3. MINION — Official Cracked Skull Helmet (`eq_minion_helm.png`)!
  if (u.type === 'minion') {
    const img = getLoadedImage(ASSETS.equip.minionHelm);
    if (img) {
      const aspect = img.naturalWidth / img.naturalHeight;
      const drawH = 26;
      const drawW = drawH * aspect;
      ctx.drawImage(img, hx - drawW * 0.45, hy - drawH * 0.62, drawW, drawH);
      return;
    }
  }

  // 4. TOXIC DEAD — Official SW:L Endless Deads Toxic Dead is HELMETLESS (no SWS Archidon helmet!)
  if (u.type === 'toxic_dead') {
    return;
  }

  // 5. FINAL BOSS — Official Extracted Bone-Grey Skull Mask (`eq_final_boss_mask.png` naturally faces LEFT -> flip!)
  if (u.type === 'final_boss') {
    const img = getLoadedImage(ASSETS.equip.finalBossMask) || getLoadedImage(ASSETS.equip.minionHelm);
    if (img) {
      const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const drawH = 34;
      const drawW = drawH * aspect;
      ctx.save();
      ctx.translate(hx, hy);
      ctx.scale(-1, 1);
      ctx.drawImage(img, -drawW * 0.46, -drawH * 0.62, drawW, drawH);
      ctx.restore();
      return;
    }
  }

  // 6. GRIFFON THE GREAT — Official Extracted Bronze-Steel Welded Titan Mask (`eq_griffon_mask.png`)
  if (u.type === 'griffon') {
    const img = getLoadedImage(ASSETS.equip.griffonMask);
    if (img) {
      const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const drawH = 27;
      const drawW = drawH * aspect;
      ctx.drawImage(img, hx - drawW * 0.48, hy - drawH * 0.5, drawW, drawH);
      return;
    }
  }

  // 7. STONE GIANT — Official Extracted Cracked Stone Corinthian Helmet (`eq_stone_giant_helm.png`)
  if (u.type === 'stone_giant') {
    const img = getLoadedImage(ASSETS.equip.stoneGiantHelm);
    if (img) {
      const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const drawH = 31;
      const drawW = drawH * aspect;
      ctx.drawImage(img, hx - drawW * 0.5, hy - drawH * 0.62, drawW, drawH);
      return;
    }
  }

  // 7B. SPEARTON DEAD & GIANT SPEARTON DEAD — Scale helmet proportionally by headR / 7.6!
  if (u.type === 'spearton_dead' || u.type === 'giant_spearton_dead') {
    const img = getLoadedImage(ASSETS.equip.speartonDeadHelm);
    if (img) {
      const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const helmScale = hr / 7.6;
      const drawH = 26 * helmScale;
      const drawW = drawH * aspect;
      ctx.drawImage(img, hx - drawW * 0.5, hy - drawH * 0.66, drawW, drawH);
      return;
    }
  }

  // 8. SKINNED SPEARTONS WITH OFFICIAL EXTRACTED HELMET PNGs (leaf, ice, savage, vamp, pyroblaze)!
  if ((u.type === 'spearton' || u.type === 'elite_spearton') && visualSkin !== 'classic') {
    const spHelmUrl = ASSETS.skinSpHelms[visualSkin];
    if (spHelmUrl) {
      const img = getLoadedImage(spHelmUrl);
      if (img) {
        const aspect = img.naturalWidth / img.naturalHeight;
        const drawH =
          visualSkin === 'savage'
            ? 28
            : visualSkin === 'pyroblaze'
            ? 27
            : visualSkin === 'ice'
            ? 26
            : visualSkin === 'vamp'
            ? 23
            : 25;
        const drawW = drawH * aspect;
        const ox = visualSkin === 'savage' ? -drawW * 0.46 : -drawW * 0.54;
        const oy = visualSkin === 'vamp' ? -drawH * 0.72 : -drawH * 0.64;
        ctx.drawImage(img, hx + ox, hy + oy, drawW, drawH);
        return;
      }
    }
  }

  // 9. SPEARTON CLASSIC LV2-3 — Official HD Gladiator Helmet Sprite!
  if ((u.type === 'spearton' || u.type === 'elite_spearton') && visualSkin === 'classic' && u.armorTier >= 2) {
    const img = getLoadedImage(ASSETS.equip.speartonHelm);
    if (img) {
      ctx.drawImage(img, hx - 19, hy - 25, 34, 37);
      return;
    }
  }

  // 10. OTHER SPEARTONS (Classic Lv0-1, Lava, Voltaic, Salvage, Undead, Spearton Dead, Giant Spearton Dead)
  if (
    u.type === 'spearton' ||
    u.type === 'golden_spearton' ||
    u.type === 'elite_spearton' ||
    u.type === 'spearton_dead' ||
    u.type === 'giant_spearton_dead'
  ) {
    if (visualSkin === 'voltaic') {
      ctx.fillStyle = '#4de6ff';
      ctx.beginPath();
      ctx.moveTo(hx - hr - 6, hy - 2);
      ctx.lineTo(hx - hr - 8, hy - hr - 8);
      ctx.lineTo(hx + 2, hy - hr - 11);
      ctx.lineTo(hx + hr + 4, hy - hr - 4);
      ctx.lineTo(hx + 2, hy - hr + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#bda06d';
      ctx.strokeStyle = '#3b2d18';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(hx, hy - 1, hr + 2.4, Math.PI * 0.85, Math.PI * 2.12);
      ctx.lineTo(hx + hr + 2, hy + 7);
      ctx.lineTo(hx + 2, hy + 4);
      ctx.lineTo(hx - hr - 2, hy + 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4de6ff';
      ctx.fillRect(hx + 1, hy - 3, 8, 3);
      return;
    }
    if (visualSkin === 'salvage') {
      ctx.fillStyle = '#7d4e21';
      ctx.strokeStyle = '#291708';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(hx - hr - 4, hy - 4);
      ctx.lineTo(hx - 2, hy - hr - 10);
      ctx.lineTo(hx + 6, hy - hr - 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#545a64';
      ctx.strokeStyle = '#1b1d22';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(hx - hr - 2, hy - hr - 1.5, (hr + 2) * 2, hr * 2 + 4, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#121212';
      ctx.fillRect(hx + 1, hy - 2.5, 8, 3.2);
      ctx.fillStyle = '#b4bdc9';
      ctx.beginPath();
      ctx.arc(hx - 5.5, hy - 4.5, 1.3, 0, Math.PI * 2);
      ctx.arc(hx - 5.5, hy + 3.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (visualSkin === 'undead') {
      ctx.fillStyle = '#dcd4bc';
      ctx.strokeStyle = '#332d22';
      ctx.lineWidth = 1.5;
      for (let i = -3; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(hx + i * 3.2, hy - hr);
        ctx.lineTo(hx + i * 4.4 - 2, hy - hr - 9 + Math.abs(i));
        ctx.lineTo(hx + i * 3.2 + 2.4, hy - hr);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(hx, hy - 1, hr + 2.2, Math.PI * 0.85, Math.PI * 2.15);
      ctx.lineTo(hx + hr + 2.5, hy + 6);
      ctx.lineTo(hx + 2, hy + 4);
      ctx.lineTo(hx - hr - 2, hy + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#120e0b';
      ctx.beginPath();
      ctx.ellipse(hx + 5, hy - 0.5, 3, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6ef2ff';
      ctx.beginPath();
      ctx.arc(hx + 2, hy - 6, 2.5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    const isDeadSp = u.type === 'spearton_dead' || u.type === 'giant_spearton_dead';
    const helmColor = isDeadSp
      ? '#6e6338'
      : isGoldUnit
      ? '#f5c22e'
      : visualSkin === 'lava'
      ? '#591008'
      : visualSkin === 'classic'
      ? u.armorTier >= 1
        ? '#a3a8b0'
        : '#8a7352'
      : gearColor;
    const plumeCol = isDeadSp
      ? '#9e1b18'
      : isGoldUnit
      ? '#f7e188'
      : visualSkin === 'lava'
      ? '#ffaa1d'
      : visualSkin === 'classic'
      ? '#d41b17'
      : accentColor;

    // Sweeping Spartan plume (tattered on Spearton Dead!)
    ctx.fillStyle = plumeCol;
    ctx.strokeStyle = '#260808';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(hx - hr - 7, hy + 4);
    ctx.quadraticCurveTo(hx - hr - 6, hy - hr - 11, hx + hr + 5, hy - hr - 8);
    ctx.quadraticCurveTo(hx + 4, hy - hr + 1, hx - hr - 2, hy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sculpted Corinthian Helmet
    ctx.fillStyle = helmColor;
    ctx.strokeStyle = '#1b1815';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(hx, hy - 1, hr + 2.2, Math.PI * 0.85, Math.PI * 2.12);
    ctx.lineTo(hx + hr + 2, hy + 7);
    ctx.lineTo(hx + 2, hy + 4);
    ctx.lineTo(hx - hr - 2, hy + 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (visualSkin === 'lava') {
      ctx.strokeStyle = '#ffaa1d';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(hx - 6, hy - 4);
      ctx.lineTo(hx, hy - 7);
      ctx.lineTo(hx + 4, hy - 3);
      ctx.stroke();
    }

    ctx.fillStyle =
      u.madnessTimer > 0
        ? '#ff2a18'
        : isDeadSp
        ? '#141210'
        : visualSkin === 'lava'
        ? '#ffea42'
        : visualSkin === 'ice'
        ? '#c7f7ff'
        : '#ffffff';
    ctx.beginPath();
    ctx.ellipse(hx + 4.5, hy - 1, 3.0, 1.7, -0.2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // 11. MAGIKILL — ALL 9 OFFICIAL SKIN HATS (`ASSETS.skinMkHats`) + SPOTLESS CLASSIC HAT (`ASSETS.equip.magikillHat`)!
  if (u.type === 'magikill') {
    if (visualSkin !== 'classic') {
      const mkHatUrl = ASSETS.skinMkHats[visualSkin];
      if (mkHatUrl) {
        const img = getLoadedImage(mkHatUrl);
        if (img) {
          const aspect = img.naturalWidth / img.naturalHeight;
          const drawH =
            visualSkin === 'salvage' || visualSkin === 'lava' || visualSkin === 'pyroblaze'
              ? 31
              : visualSkin === 'savage'
              ? 28
              : 27;
          const drawW = drawH * aspect;
          const oy =
            visualSkin === 'vamp' || visualSkin === 'undead' || visualSkin === 'savage'
              ? -drawH * 0.62
              : -drawH * 0.84;
          ctx.drawImage(img, hx - drawW * 0.5, hy + oy, drawW, drawH);
          return;
        }
      }
    } else if (u.armorTier >= 2) {
      const img = getLoadedImage(ASSETS.equip.magikillHat);
      if (img) {
        ctx.drawImage(img, hx - 16, hy - 27, 30, 29);
        return;
      }
    }

    // Classic Lv0-1 wizard cone (or loading fallback)
    ctx.fillStyle = visualSkin === 'classic' ? (u.armorTier >= 1 ? '#b8941c' : '#0a0a0a') : gearColor;
    ctx.strokeStyle = '#18141e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(hx, hy - hr + 3, hr + 9.2, 3.6, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hx - hr - 1.5, hy - hr + 2);
    ctx.quadraticCurveTo(hx - 5, hy - hr - 12, hx - 1, hy - hr - 23);
    ctx.lineTo(hx + hr + 1.5, hy - hr + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    return;
  }

  // 12. SWORDWRATH — Official Extracted Skin Helmets + Classic Lv1/2 PNGs + Lv3 Royal Jeweled Helm!
  if (u.type === 'swordwrath' || u.type === 'elite_swordwrath') {
    const swHelmUrl =
      visualSkin === 'pyroblaze' ? ASSETS.skinSpHelms.pyroblaze : ASSETS.skinSwHelms[visualSkin];
    if (swHelmUrl) {
      const img = getLoadedImage(swHelmUrl);
      if (img) {
        const aspect = img.naturalWidth / img.naturalHeight;
        const drawH = visualSkin === 'undead' ? 18 : visualSkin === 'pyroblaze' ? 23 : 21;
        const drawW = drawH * aspect;
        const ox = visualSkin === 'vamp' ? -drawW * 0.44 : -drawW * 0.5;
        const oy = visualSkin === 'undead' ? -drawH * 0.88 : -drawH * 0.66;
        ctx.drawImage(img, hx + ox, hy + oy, drawW, drawH);
        return;
      }
    }
    if (visualSkin === 'voltaic') {
      ctx.fillStyle = '#bda06d';
      ctx.strokeStyle = '#3b2d18';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(hx, hy - 1.5, hr + 2.2, Math.PI * 0.9, Math.PI * 2.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4de6ff';
      ctx.fillRect(hx - 4, hy - 4.5, 10, 2.6);
      ctx.beginPath();
      ctx.moveTo(hx - 3, hy - hr - 2);
      ctx.lineTo(hx + 2, hy - hr - 10);
      ctx.lineTo(hx + 5, hy - hr - 2);
      ctx.closePath();
      ctx.fill();
      return;
    }
    if (visualSkin === 'salvage') {
      ctx.fillStyle = '#545a64';
      ctx.strokeStyle = '#1b1d22';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(hx, hy - 1.5, hr + 2.2, Math.PI * 0.9, Math.PI * 2.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7d4e21';
      ctx.fillRect(hx - hr - 1, hy - 3.8, (hr + 1) * 2, 3.0);
      ctx.fillStyle = '#b4bdc9';
      ctx.beginPath();
      ctx.arc(hx - 4.5, hy - 2.2, 1.2, 0, Math.PI * 2);
      ctx.arc(hx + 4.5, hy - 2.2, 1.2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (visualSkin === 'classic' && u.armorTier >= 1) {
      if (u.armorTier === 1 || u.armorTier === 2) {
        const helmUrl = u.armorTier === 2 ? ASSETS.equip.classicSwHelmT2 : ASSETS.equip.classicSwHelmT1;
        const hImg = getLoadedImage(helmUrl);
        if (hImg) {
          const aspect = hImg.naturalWidth / hImg.naturalHeight;
          const drawH = u.armorTier === 2 ? 17 : 15.5;
          const drawW = drawH * aspect;
          ctx.drawImage(hImg, hx - drawW * 0.54, hy - drawH * 0.78, drawW, drawH);
          return;
        }
      }
      // Classic Lv3 Royal Gilded Jeweled Swordwrath Helmet
      const hCol = u.armorTier >= 3 ? '#e6be2e' : u.armorTier === 2 ? '#b8341c' : '#8a9199';
      ctx.fillStyle = hCol;
      ctx.strokeStyle = '#332506';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(hx, hy - 1.6, hr + 2.4, Math.PI * 0.9, Math.PI * 2.1);
      ctx.lineTo(hx + hr + 3.0, hy - 1);
      ctx.quadraticCurveTo(hx, hy + 2.0, hx - hr - 2.2, hy - 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (u.armorTier >= 3) {
        const gems = [
          { dx: -4.0, dy: -4.0, c: '#26c4ff' },
          { dx: 1.0, dy: -5.4, c: '#eb2f2f' },
          { dx: 5.8, dy: -4.0, c: '#a238ff' },
        ];
        for (const g of gems) {
          ctx.fillStyle = g.c;
          ctx.beginPath();
          ctx.arc(hx + g.dx, hy + g.dy, 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      return;
    }
  }

  // 13. GIANT SKIN HELMETS — ALL 5 OFFICIAL EXTRACTED GIANT HELM PNGs + 4 SCULPTED THEMATIC GIANT MASKS!
  if (u.type === 'giant' && visualSkin !== 'classic') {
    const giantHelmUrl = ASSETS.skinGiantHelms[visualSkin];
    if (giantHelmUrl) {
      const img = getLoadedImage(giantHelmUrl);
      if (img) {
        const aspect = img.naturalWidth / img.naturalHeight;
        const drawH =
          visualSkin === 'savage' || visualSkin === 'leaf'
            ? 33
            : visualSkin === 'voltaic'
            ? 30
            : 31;
        const drawW = drawH * aspect;
        ctx.drawImage(img, hx - drawW * 0.48, hy - drawH * 0.58, drawW, drawH);
        return;
      }
    }
    if (visualSkin === 'vamp') {
      const g = ctx.createRadialGradient(hx + 2, hy - 3, 2, hx, hy, hr + 4);
      g.addColorStop(0, '#9c1b6a');
      g.addColorStop(1, '#3b0728');
      ctx.fillStyle = g;
      ctx.strokeStyle = '#35f3ff';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(hx + 1, hy - 1, hr + 2.8, Math.PI * 0.72, Math.PI * 2.34);
      ctx.lineTo(hx + hr + 2, hy + 6);
      ctx.lineTo(hx + 1, hy + 3.5);
      ctx.lineTo(hx - hr - 1, hy + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Swept cyan vampire crest horns
      ctx.fillStyle = '#35f3ff';
      ctx.beginPath();
      ctx.moveTo(hx - 4, hy - hr);
      ctx.quadraticCurveTo(hx - 12, hy - hr - 11, hx - 16, hy - hr - 12);
      ctx.quadraticCurveTo(hx - 6, hy - hr - 4, hx + 2, hy - hr - 2);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(hx + 5.6, hy - 1.5, 3.6, 1.9, -0.22, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (visualSkin === 'pyroblaze') {
      // Layered flame crest
      ctx.fillStyle = '#ff5a05';
      ctx.beginPath();
      ctx.moveTo(hx - 9, hy - hr + 2);
      ctx.quadraticCurveTo(hx - 8, hy - hr - 12, hx - 3, hy - hr - 16);
      ctx.lineTo(hx + 2, hy - hr - 7);
      ctx.quadraticCurveTo(hx + 7, hy - hr - 17, hx + 10, hy - hr - 15);
      ctx.quadraticCurveTo(hx + 12, hy - hr - 5, hx + 10, hy - hr + 2);
      ctx.closePath();
      ctx.fill();
      const fg = ctx.createLinearGradient(hx - hr, hy - hr, hx + hr, hy + hr);
      fg.addColorStop(0, '#362c26');
      fg.addColorStop(1, '#130f0d');
      ctx.fillStyle = fg;
      ctx.strokeStyle = '#ff941a';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(hx + 1.5, hy, hr + 2.6, Math.PI * 0.72, Math.PI * 2.28);
      ctx.lineTo(hx + hr + 2.2, hy + 6);
      ctx.lineTo(hx - hr, hy + 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff04d';
      ctx.beginPath();
      ctx.ellipse(hx + 5.5, hy - 1.5, 3.5, 1.9, -0.2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (visualSkin === 'salvage') {
      const sg = ctx.createLinearGradient(hx - hr, hy - hr, hx + hr, hy + hr);
      sg.addColorStop(0, '#78808c');
      sg.addColorStop(0.55, '#4b5159');
      sg.addColorStop(1, '#26292e');
      ctx.fillStyle = sg;
      ctx.strokeStyle = '#181a1f';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(hx, hy - 0.5, hr + 2.8, Math.PI * 0.88, Math.PI * 2.12);
      ctx.lineTo(hx + hr + 2.5, hy + 6.5);
      ctx.lineTo(hx - hr - 2.5, hy + 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Rusted welded visor band + rivets
      ctx.fillStyle = '#825021';
      ctx.strokeStyle = '#291708';
      ctx.lineWidth = 1.2;
      ctx.fillRect(hx - hr - 2, hy - 3.5, (hr + 2) * 2, 4.4);
      ctx.strokeRect(hx - hr - 2, hy - 3.5, (hr + 2) * 2, 4.4);
      ctx.fillStyle = '#b9c2ce';
      for (const rx of [-7, -3.5, 7.5]) {
        ctx.beginPath();
        ctx.arc(hx + rx, hy - 1.3, 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffd670';
      ctx.fillRect(hx + 2.5, hy - 2.5, 6.4, 2.4);
      return;
    }
    // Lava Giant sculpted volcanic obsidian mask w/ magma fissures, horns & glowing eye
    const lg = ctx.createRadialGradient(hx + 2, hy - 2, 2, hx, hy, hr + 4);
    lg.addColorStop(0, '#7d180c');
    lg.addColorStop(1, '#2c0704');
    ctx.fillStyle = lg;
    ctx.strokeStyle = '#ffaa1d';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(hx + 1.5, hy, hr + 2.6, Math.PI * 0.72, Math.PI * 2.28);
    ctx.lineTo(hx + hr + 2, hy + 6);
    ctx.lineTo(hx - hr, hy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff7b14';
    ctx.beginPath();
    ctx.moveTo(hx - 4, hy - hr);
    ctx.quadraticCurveTo(hx - 10, hy - hr - 8, hx - 12, hy - hr - 12);
    ctx.quadraticCurveTo(hx - 4, hy - hr - 6, hx + 2, hy - hr - 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffaa1d';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(hx - 6, hy - 3);
    ctx.lineTo(hx - 1, hy - 7);
    ctx.lineTo(hx + 3, hy - 3);
    ctx.stroke();
    ctx.fillStyle = '#ffea42';
    ctx.beginPath();
    ctx.ellipse(hx + 5.5, hy - 1.5, 3.5, 2.0, -0.2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // 14. MERIC — Hood & pale face already rendered by official eq_meric_robe.png!
  if (u.type === 'meric') {
    return;
  }

  // 14B. NATIVE SPEARMAN — Authentic desert headband + crimson/ivory feather!
  if (u.type === 'native_spearman') {
    const hbUrl = (ASSETS.equip as Record<string, string | undefined>).nativeHeadband;
    const hbImg = hbUrl ? getLoadedImage(hbUrl) : null;
    if (hbImg) {
      const dh = 18;
      const dw = dh * (hbImg.naturalWidth / Math.max(1, hbImg.naturalHeight));
      ctx.drawImage(hbImg, hx - dw * 0.62, hy - dh * 0.85, dw, dh);
      return;
    }
    // Red-and-ivory headband wrap
    ctx.fillStyle = '#b8241c';
    ctx.strokeStyle = '#330806';
    ctx.lineWidth = 1.1;
    ctx.fillRect(hx - hr - 1, hy - hr * 0.42, (hr + 1) * 2, 3.2);
    ctx.strokeRect(hx - hr - 1, hy - hr * 0.42, (hr + 1) * 2, 3.2);
    // Curved feather plume trailing back
    ctx.fillStyle = '#f2ede0';
    ctx.strokeStyle = '#2b1b0e';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(hx - hr + 1, hy - hr * 0.3);
    ctx.quadraticCurveTo(hx - hr - 9, hy - hr - 5, hx - hr - 12, hy - hr - 10);
    ctx.quadraticCurveTo(hx - hr - 3, hy - hr - 7, hx - hr + 2, hy - hr * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#cc241c';
    ctx.beginPath();
    ctx.arc(hx - hr - 10, hy - hr - 8.5, 2.1, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // 14C. MINER CLASSIC BANDANA KNOT & TRAILING TAILS (matching miner_full.png!)
  if (u.type === 'miner' && visualSkin === 'classic') {
    ctx.save();
    ctx.strokeStyle = '#18181c';
    ctx.fillStyle = '#26262c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(hx - hr - 0.5, hy - 2.2);
    ctx.lineTo(hx + hr + 0.5, hy - 2.2);
    ctx.stroke();
    // Trailing bandana knot tails behind head
    ctx.beginPath();
    ctx.arc(hx - hr - 1.2, hy - 2.2, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1d1d22';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx - hr - 2, hy - 2.5);
    ctx.quadraticCurveTo(hx - hr - 7, hy - 5, hx - hr - 11, hy - 2);
    ctx.moveTo(hx - hr - 2, hy - 1.8);
    ctx.quadraticCurveTo(hx - hr - 7, hy + 2.5, hx - hr - 10, hy + 5.5);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // 15. ARCHIDON / OTHER SKINNED HELMETS & FLOURISHES
  // (Classic Miner Bag upgrades only affect the gold sack, never adding headgear!)

  if (
    (u.type === 'archidon' || u.type === 'elite_archidon') &&
    visualSkin !== 'classic' &&
    ASSETS.skinSwHelms[visualSkin]
  ) {
    const hImg = getLoadedImage(ASSETS.skinSwHelms[visualSkin]!);
    if (hImg) {
      const aspect = hImg.naturalWidth / hImg.naturalHeight;
      const drawH = visualSkin === 'undead' ? 16 : 19.5;
      const drawW = drawH * aspect;
      ctx.drawImage(hImg, hx - drawW * 0.5, hy - drawH * (visualSkin === 'undead' ? 0.88 : 0.68), drawW, drawH);
      return;
    }
  }

  if (visualSkin !== 'classic' || u.isChampion) {
    if (u.type === 'dead' || u.type === 'riser_dead' || u.type === 'pouncer_dead' || u.type === 'giant_dead' || u.type === 'deadkai' || u.type === 'kai_rider') {
      return;
    }
    ctx.fillStyle =
      visualSkin === 'vamp'
        ? '#6e114c'
        : visualSkin === 'voltaic'
        ? '#bda06d'
        : visualSkin === 'salvage'
        ? '#545a64'
        : visualSkin === 'pyroblaze'
        ? '#1a1715'
        : visualSkin === 'undead'
        ? '#dcd4bc'
        : gearColor;
    ctx.strokeStyle = visualSkin === 'vamp' ? '#35f3ff' : visualSkin === 'voltaic' ? '#4de6ff' : '#1a1510';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(hx, hy - 1, hr + 1.8, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();
    ctx.stroke();

    if (visualSkin === 'savage' || u.isChampion) {
      ctx.strokeStyle = '#efe5cf';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(hx - 4, hy - hr);
      ctx.lineTo(hx - 9, hy - hr - 8);
      ctx.moveTo(hx + 4, hy - hr);
      ctx.lineTo(hx + 9, hy - hr - 8);
      ctx.stroke();
    } else if (visualSkin === 'leaf') {
      ctx.fillStyle = '#24b838';
      ctx.beginPath();
      ctx.ellipse(hx - 3, hy - hr - 3, 6.2, 2.8, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff571a';
      ctx.beginPath();
      ctx.arc(hx + 2, hy - hr - 3, 1.9, 0, Math.PI * 2);
      ctx.fill();
    } else if (visualSkin === 'ice') {
      ctx.fillStyle = '#c9f6ff';
      ctx.beginPath();
      ctx.moveTo(hx - 4, hy - hr);
      ctx.lineTo(hx + 2, hy - hr - 9.5);
      ctx.lineTo(hx + 6, hy - hr);
      ctx.closePath();
      ctx.fill();
    } else if (visualSkin === 'lava' || visualSkin === 'pyroblaze') {
      ctx.fillStyle = visualSkin === 'pyroblaze' ? '#fff04d' : '#ff7b14';
      ctx.beginPath();
      ctx.moveTo(hx - 5, hy - hr);
      ctx.lineTo(hx - 1, hy - hr - 9.5);
      ctx.lineTo(hx + 4, hy - hr - 3);
      ctx.lineTo(hx + 8, hy - hr - 8.5);
      ctx.lineTo(hx + 6, hy - hr);
      ctx.closePath();
      ctx.fill();
    } else if (visualSkin === 'vamp') {
      ctx.fillStyle = '#35f3ff';
      ctx.beginPath();
      ctx.moveTo(hx - 3, hy - hr);
      ctx.lineTo(hx - 8, hy - hr - 8);
      ctx.lineTo(hx + 2, hy - hr - 2);
      ctx.closePath();
      ctx.fill();
    } else if (visualSkin === 'voltaic') {
      ctx.fillStyle = '#4de6ff';
      ctx.beginPath();
      ctx.moveTo(hx - 2, hy - hr);
      ctx.lineTo(hx + 2, hy - hr - 8.5);
      ctx.lineTo(hx + 5, hy - hr);
      ctx.closePath();
      ctx.fill();
    }
  }
}
