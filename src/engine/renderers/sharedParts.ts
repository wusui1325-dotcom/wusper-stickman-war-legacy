import { BattleUnit, DeathKind, SkinId } from '../../types/game';
import { ASSETS, getLoadedImage } from '../../assets/AssetLoader';
import { getUnitBloodColor } from '../Combat';
import { clamp, drawCurvedSpine, drawIKArm, drawIKLeg, smoothstep } from './kinematics';
import { drawStuckBodyArrows } from './vfx';
import {
  drawArchidonQuiver,
  drawMagikillElderRobe,
  drawMericClericRobe,
  drawMinerGroundSack,
} from './orderUnits';
import { drawStoneGiantShield } from './giantBossUnits';
import { drawDeadkaiMantle, drawSpeartonDeadShield } from './zombieUnits';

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

/** Subtle, realistic dark-crimson / ichor seep tucked beneath a fallen unit (tasteful, never overly gory). */
function drawSubtleBloodPool(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  progress: number,
  alphaMax = 0.42
): void {
  const p = clamp(progress, 0, 1);
  if (p <= 0.01) return;
  const curRx = rx * (0.35 + 0.65 * smoothstep(p));
  const curRy = ry * (0.35 + 0.65 * smoothstep(p));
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

/** Soft expanding dust puff when a falling body or knee strikes the turf. */
function drawGroundImpactDust(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  progress: number,
  scale = 1
): void {
  const p = clamp(progress, 0, 1);
  if (p <= 0 || p >= 1) return;
  const fade = (1 - p) * (1 - p) * 0.42;
  ctx.save();
  ctx.globalAlpha *= fade;
  ctx.fillStyle = '#9c8c76';
  for (let i = -1; i <= 1; i += 2) {
    const dx = i * (6 + p * 18) * scale;
    const dy = -2 - p * 7 * scale;
    const rx = (5.5 + p * 9) * scale;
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
  // Phase 1 (0..0.34s): Realistic knee-buckle & slump forward onto turf
  // Phase 2 (0.28..0.88s): Body settles & dissolves into muted dark ichor + scattered bones
  const fallP = clamp(elapsed / 0.34, 0, 1);
  const fallCurve = fallP * fallP; // gravity acceleration
  const meltP = smoothstep(clamp((elapsed - 0.24) / 0.62, 0, 1));
  const settleP = clamp(elapsed / Math.max(0.7, totalDur * 0.78), 0, 1);
  const startCrawling = Boolean(u.isCrawling);
  const bodyScale = isGiantClass ? 1.28 : 1.0;

  ctx.save();
  ctx.scale(u.facing * s, s);

  // Subtle muted dark-ichor pool expanding gently under the fallen zombie
  if (bloodEnabled) {
    drawSubtleBloodPool(
      ctx,
      4 * bodyScale,
      -1.5,
      (16 + settleP * 14) * bodyScale,
      (4.2 + settleP * 3.0) * bodyScale,
      bloodColor,
      clamp((elapsed - 0.14) / 0.75, 0, 1),
      0.48
    );
  }

  // Ground impact dust when zombie crumples onto turf
  drawGroundImpactDust(ctx, 6 * bodyScale, -1, (elapsed - 0.28) / 0.45, bodyScale * 0.9);

  // Articulated collapsing zombie silhouette melting down naturally
  if (meltP < 0.96) {
    const meltAlpha = clamp(1 - meltP * 1.04, 0, 1);
    ctx.save();
    ctx.globalAlpha *= meltAlpha;
    ctx.strokeStyle = bodyColor;
    ctx.fillStyle = bodyColor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (startCrawling) {
      // Crawling dead collapses flat & dissolves without regrowing legs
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
      const hipY = (isGiantClass ? -29 : -27) * (1 - fallCurve * 0.72) * (1 - meltP * 0.65) - 2.5;
      const shX = 4 + fallCurve * 14 + meltP * 4;
      const shY = hipY - (isGiantClass ? 21 : 20) * (1 - fallCurve * 0.78) * (1 - meltP * 0.6);
      const hdX = shX + 4 + fallCurve * 7;
      const hdY = Math.min(-5, shY - (isGiantClass ? 9 : 8) * (1 - fallCurve * 0.72));
      ctx.lineWidth = isGiantClass ? 9.5 : 6.0;
      drawIKLeg(ctx, -2, hipY, -10 - fallCurve * 6, -2.5, isGiantClass ? 15 : 14.5, isGiantClass ? 15 : 14.5, 6, 0.35);
      drawIKLeg(ctx, -2, hipY, 4 - fallCurve * 4, -2.5, isGiantClass ? 15 : 14.5, isGiantClass ? 15 : 14.5, 6, 0.2);
      ctx.lineWidth = isGiantClass ? 12.2 : 8.0;
      drawCurvedSpine(ctx, -2, hipY, shX, shY, 4.5 * (1 - fallCurve * 0.4));
      ctx.lineWidth = isGiantClass ? 8.6 : 5.2;
      drawIKArm(ctx, shX, shY + 1, shX + 10 + fallCurve * 6, -2.6, 13, 12, 1);
      ctx.beginPath();
      ctx.arc(hdX, hdY, (isGiantClass ? 10 : 7.4) * (1 - meltP * 0.25), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Scattered bones dropping & bouncing onto the turf as the body dissolves
  const boneP = clamp((elapsed - 0.26) / 0.45, 0, 1);
  if (boneP > 0) {
    const boneDrop = smoothstep(boneP);
    const bounce = Math.abs(Math.sin(boneP * Math.PI * 1.6)) * (1 - boneP) * 5 * bodyScale;
    const bonesUrl = (ASSETS.equip as Record<string, string | undefined>).deadBones;
    const bonesImg = bonesUrl ? getLoadedImage(bonesUrl) : null;
    const dropY = -(1 - boneDrop) * (isGiantClass ? 18 : 13) - bounce;
    ctx.save();
    ctx.globalAlpha *= clamp(boneDrop * 1.15, 0, 1);
    if (bonesImg) {
      const bw = 44 * bodyScale;
      const bh = bw * (bonesImg.naturalHeight / Math.max(1, bonesImg.naturalWidth));
      ctx.drawImage(bonesImg, -bw * 0.45 + 3, -bh * 0.78 + dropY, bw, bh);
    } else {
      ctx.translate(2, dropY);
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
  }

  // Keep iconic zombie headgear/weapon resting beside the bone pile with drop bounce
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

// ============================================================================
// REALISTIC ARTICULATED DEATH ANIMATIONS FOR ALL UNIT CLASSES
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

  const totalDur = u.deathDuration ?? (kind === 'smoke' ? 0.95 : isGiantClass ? 3.6 : 2.85);
  const elapsed = Math.max(0, totalDur - u.deathTimer);
  const dp = clamp(elapsed / 0.56, 0, 1);
  // Muted, realistic crimson for living units; canonical dark ichor for undead
  const rawBlood = getUnitBloodColor(u.type);
  const bloodColor = isZombieClass ? rawBlood : '#6e1216';

  // 1. MERIC REALISTIC ARCANE DISSOLUTION (Brief stagger/kneel + dropped staff -> swirling mist)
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
    ctx.globalAlpha *= clamp(1 - Math.max(0, smokeP - 0.45) * 1.8, 0, 1);
    drawRestingUnitWeapon(ctx, u, visualSkin, 10 + staffDrop * 12, -20 * (1 - staffDrop) - 3.5 - staffBounce, 0.25 + staffDrop * 1.28);
    ctx.restore();

    // Brief stagger & cloak collapse before dissolving
    if (elapsed < 0.34) {
      ctx.save();
      ctx.globalAlpha *= Math.max(0, 1 - clamp((elapsed - 0.14) / 0.2, 0, 1));
      const hipY = -28 + staggerP * 11;
      const shY = hipY - 21 + staggerP * 6;
      drawMericClericRobe(ctx, -staggerP * 3, hipY, 2 + staggerP * 5, shY, 0, u.team === 'player', time);
      ctx.restore();
    }

    // Layered billowing arcane smoke + subtle crimson/gold wisps
    if (smokeP > 0) {
      for (let i = 0; i < 9; i++) {
        const ang = (i / 9) * Math.PI * 2 + u.id * 0.7;
        const rad = (5 + smokeP * 26) * (0.75 + (i % 3) * 0.14);
        const px = Math.cos(ang) * rad * 0.9;
        const py = -(22 + smokeP * 32) + Math.sin(ang) * rad * 0.55;
        const pr = (7 + smokeP * 14 + (i % 3) * 2.5);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(232, 238, 246, 0.76)' : 'rgba(54, 60, 74, 0.66)';
        ctx.globalAlpha = Math.max(0, (1 - smokeP) * 0.82);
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

  // SW:L ZOMBIE REALISTIC CRUMPLE + LIQUEFY DEATH (for Endless Deads zombies except stone_giant/kai_rider mount!)
  if (
    isZombieClass &&
    u.type !== 'stone_giant' &&
    u.type !== 'kai_rider'
  ) {
    ctx.save();
    ctx.translate(screenX, baseY);
    drawZombieLiquefyDeath(ctx, u, elapsed, totalDur, s, bodyColor, bloodColor, isGiantClass, bloodEnabled);
    ctx.restore();
    return;
  }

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

  // 2. REALISTIC TWO-STAGE KNEEL & TOPPLE DEATH (All Giants/Bosses + dramatic Swordwrath/Archidon)
  if (kind === 'kneel') {
    ctx.scale(u.facing * s, s);
    // Stage 1: Heavy drop to knees; Stage 2: Gravity-accelerated topple face-first onto turf with bounce!
    const kneelDur = isGiantClass ? 0.62 : 0.44;
    const toppleStart = isGiantClass ? 0.66 : 0.48;
    const toppleDur = isGiantClass ? 0.68 : 0.46;

    const k1 = smoothstep(clamp(elapsed / kneelDur, 0, 1));
    const rawT2 = clamp((elapsed - toppleStart) / toppleDur, 0, 1);
    const t2 = rawT2 * rawT2; // accelerating gravity fall
    const landElapsed = Math.max(0, elapsed - (toppleStart + toppleDur));
    const bounce = landElapsed > 0 && landElapsed < 0.34
      ? Math.abs(Math.sin(landElapsed * 19)) * Math.exp(-landElapsed * 8.5) * (isGiantClass ? 4.2 : 3.0)
      : 0;

    // Subtle blood seep appearing once the body hits the ground
    if (bloodEnabled) {
      drawSubtleBloodPool(
        ctx,
        16,
        -1.5,
        isGiantClass ? 26 : 16,
        isGiantClass ? 6.5 : 4.0,
        bloodColor,
        (elapsed - (toppleStart + toppleDur * 0.5)) / 1.0,
        isGiantClass ? 0.42 : 0.38
      );
    }

    // Knee touchdown dust + full-body crash dust!
    drawGroundImpactDust(ctx, 0, -1, (elapsed - kneelDur * 0.85) / 0.42, isGiantClass ? 1.15 : 0.72);
    drawGroundImpactDust(ctx, 22, -1, (elapsed - (toppleStart + toppleDur * 0.92)) / 0.55, isGiantClass ? 1.85 : 0.95);

    const hipX = -2 + t2 * 5;
    const hipY = -28 + k1 * 13.5 + t2 * 9.5 - bounce * 0.45;
    const shoulderX = hipX + 5 + k1 * 9 + t2 * 15;
    const shoulderY = hipY - 22 * (1 - t2 * 0.86) + k1 * 6 - bounce * 0.8;
    const headX = shoulderX + 4 + k1 * 4 + t2 * 8;
    const headY = Math.min(-headR + 1.5, shoulderY - 9 * (1 - t2 * 0.9) + k1 * 4 - bounce);

    if (u.type === 'giant' || u.type === 'griffon' || u.type === 'final_boss') {
      drawRestingGiantCorpseProp(ctx, u.type === 'giant' ? '#121212' : bodyColor, -34, -2);
    }

    // Legs fold to knees then trail behind the toppled torso
    ctx.lineWidth = legW;
    drawIKLeg(ctx, hipX, hipY, hipX - 10 * k1 - 5 * (1 - k1) - t2 * 10, -2.8, femurLen, tibiaLen, footLen, 0.4 * k1);
    drawIKLeg(ctx, hipX, hipY, hipX + 3 - t2 * 8, -2.8, femurLen, tibiaLen, footLen, 0.25 * k1);

    if (u.type === 'deadkai') {
      drawDeadkaiMantle(ctx, shoulderX, shoulderY, hipX, hipY, time);
    } else if (u.type === 'magikill' && visualSkin !== 'classic') {
      drawMagikillElderRobe(ctx, visualSkin, shoulderX, shoulderY, hipX, hipY, 0, time);
    }

    ctx.lineWidth = torsoW;
    drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, (5 + k1 * 4) * (1 - t2 * 0.55));

    if (u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon') {
      drawArchidonQuiver(ctx, u, visualSkin, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit);
    }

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

    // Arms clutch chest while kneeling, then splay forward onto the turf upon toppling
    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = armW;
    const arm1X = (hipX + 8) * (1 - t2) + (shoulderX + 12) * t2;
    const arm1Y = (hipY - 4) * (1 - t2) + (-2.8 - bounce * 0.3) * t2;
    const arm2X = (hipX + 4) * (1 - t2) + (shoulderX + 5) * t2;
    const arm2Y = (hipY - 1) * (1 - t2) + (-2.4 - bounce * 0.2) * t2;
    drawIKArm(ctx, shoulderX, shoulderY + 2, arm1X, arm1Y, 13, 12, 1);
    drawIKArm(ctx, shoulderX - 2, shoulderY + 3, arm2X, arm2Y, 13, 12, 1);

    // Dropped club / shield / weapon clattering forward with natural bounce
    const wDrop = smoothstep(clamp(elapsed / (isGiantClass ? 0.72 : 0.52), 0, 1));
    const wBounce = Math.abs(Math.sin(wDrop * Math.PI * 1.5)) * (1 - wDrop) * (isGiantClass ? 8 : 6);
    if (u.type === 'stone_giant') {
      drawStoneGiantShield(ctx, 20 + wDrop * 12, -10 - wBounce, false);
      // Small stone rubble chips shedding from fallen Stone Giant
      if (wDrop > 0.35) {
        ctx.fillStyle = '#6c6f73';
        for (let r = 0; r < 4; r++) {
          const rx = -14 + r * 14 + wDrop * (r - 1.5) * 6;
          const ry = -2.5 - Math.max(0, (1 - wDrop) * 9);
          ctx.beginPath();
          ctx.arc(rx, ry, 2.2 + (r % 2), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (isGiantClass) {
      drawDroppedUnitClub(ctx, u, visualSkin, 22 + wDrop * 12, -8 - wBounce, 0.75 + wDrop * 0.75);
    } else {
      drawRestingUnitWeapon(ctx, u, visualSkin, 15 + wDrop * 11, -4.5 - wBounce, 0.65 + wDrop * 0.88);
    }

    drawStuckBodyArrows(ctx, u, s, headX, headY, isSpeartonClass);
    ctx.restore();
    return;
  }

  // 3. STANDARD COLLAPSE (Directional! Struck from front -> stagger back supine; else -> knee-drop & face-first slump)
  if (kind === 'collapse') {
    ctx.scale(u.facing * s, s);
    const fallBack = (u.deathDir ?? -u.facing) === -u.facing;
    const recoilP = smoothstep(clamp(elapsed / 0.14, 0, 1));
    const fallP = clamp((elapsed - 0.08) / 0.48, 0, 1);
    const fallEase = fallP * fallP; // gravity acceleration
    const landElapsed = Math.max(0, elapsed - 0.56);
    const bounce = landElapsed > 0 && landElapsed < 0.3
      ? Math.abs(Math.sin(landElapsed * 21)) * Math.exp(-landElapsed * 9.5) * 3.2
      : 0;
    // Tiny involuntary settle twitch right after landing
    const twitch = landElapsed > 0.05 && landElapsed < 0.28
      ? Math.sin(landElapsed * 28 + u.id) * (1 - landElapsed / 0.28) * 1.6
      : 0;

    if (fallBack) {
      // BACKWARD SUPINE COLLAPSE (hit from front: chest jerks back, knees buckle, falls onto back)
      if (bloodEnabled) {
        drawSubtleBloodPool(ctx, -14, -1.5, 16, 4.1, bloodColor, (elapsed - 0.38) / 0.95, 0.40);
      }
      drawGroundImpactDust(ctx, -18, -1, (elapsed - 0.50) / 0.45, 0.92);

      const hipX = -recoilP * 3 - fallEase * 5;
      const hipY = -28 + fallEase * 23.2 - bounce * 0.45;
      const shoulderX = hipX - 2 - recoilP * 4 - fallEase * 17;
      const shoulderY = hipY - 22 * (1 - fallEase * 0.88) - bounce * 0.8;
      const headX = shoulderX - 1 - recoilP * 2 - fallEase * 9;
      const headY = Math.min(-headR + 1.2, shoulderY - 9 * (1 - fallEase * 0.92) - bounce);

      if (u.type === 'miner') {
        drawMinerGroundSack(ctx, u, visualSkin, 0, gearColor, accentColor, true, 0);
      }

      if (!u.isCrawling) {
        ctx.lineWidth = legW;
        // One knee slightly bent, one leg extended naturally
        drawIKLeg(ctx, hipX, hipY, hipX + 12 + fallEase * 10, -2.6, femurLen, tibiaLen, footLen, 0.18 + fallEase * 0.22);
        drawIKLeg(ctx, hipX, hipY, hipX + 4 + fallEase * 7, -2.6, femurLen, tibiaLen, footLen, 0.35);
      }

      if (u.type === 'magikill' && visualSkin !== 'classic') {
        drawMagikillElderRobe(ctx, visualSkin, shoulderX, shoulderY, hipX, hipY, 0, time);
      }

      ctx.lineWidth = torsoW;
      drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, -3 * (1 - fallEase * 0.6));

      if (u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon') {
        drawArchidonQuiver(ctx, u, visualSkin, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit);
      }

      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.fill();

      // Arms flail slightly then splay out loosely on the turf
      ctx.lineWidth = armW;
      drawIKArm(ctx, shoulderX, shoulderY + 1, shoulderX - 6 - fallEase * 8 + twitch, -2.6 - (1 - fallEase) * 14, 13, 12, -1);
      drawIKArm(ctx, shoulderX + 2, shoulderY + 2, shoulderX + 9 + fallEase * 5 - twitch, -2.4 - (1 - fallEase) * 10, 13, 12, 1);

      // Helmet pops backward with small bounce on impact
      const hasPopHelm = isSpeartonClass || u.type === 'magikill' || u.type === 'swordwrath' || u.type === 'elite_swordwrath' || u.type === 'minion';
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

      // Dropped weapon & Spearton shield clattering beside the fallen warrior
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

    // FORWARD COLLAPSE (Drop to knees 0..0.40 -> Gravity slump face-first 0.40..1.0 + bounce + dust + subtle blood)
    const phase1 = smoothstep(clamp(dp / 0.40, 0, 1));
    const rawP2 = clamp((dp - 0.40) / 0.60, 0, 1);
    const phase2 = rawP2 * rawP2;

    if (bloodEnabled) {
      drawSubtleBloodPool(ctx, 14, -1.5, 16, 4.0, bloodColor, (elapsed - 0.40) / 0.95, 0.40);
    }
    drawGroundImpactDust(ctx, 18, -1, (elapsed - 0.52) / 0.45, 0.90);

    const hipX = -3 + phase2 * 4;
    const hipY = -28 + phase1 * 14 + phase2 * 9.5 - bounce * 0.4;
    const shoulderX = hipX + 4 + phase1 * 8 + phase2 * 13;
    const shoulderY = hipY - 22 * (1 - phase2 * 0.85) + phase1 * 6 - bounce * 0.75;
    const headX = shoulderX + 2 + phase2 * 9.5;
    const headY = Math.min(-headR + 1, shoulderY - 9 * (1 - phase2 * 0.88) - bounce);

    if (u.type === 'miner') {
      drawMinerGroundSack(ctx, u, visualSkin, 0, gearColor, accentColor, true, 0);
    }

    if (!u.isCrawling) {
      ctx.lineWidth = legW;
      drawIKLeg(ctx, hipX, hipY, hipX - 11 - phase2 * 10, -2.8, femurLen, tibiaLen, footLen, 0.45 * phase1);
      drawIKLeg(ctx, hipX, hipY, hipX - 3 - phase2 * 7, -2.8, femurLen, tibiaLen, footLen, 0.3 * phase1);
    }

    if (u.type === 'magikill' && visualSkin !== 'classic') {
      drawMagikillElderRobe(ctx, visualSkin, shoulderX, shoulderY, hipX, hipY, 0, time);
    }

    ctx.lineWidth = torsoW;
    drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, 4 * (1 - phase2 * 0.5));

    if (u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon') {
      drawArchidonQuiver(ctx, u, visualSkin, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit);
    }

    ctx.beginPath();
    ctx.arc(headX, headY, headR, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = armW;
    drawIKArm(ctx, shoulderX, shoulderY + 1, shoulderX + 10 + phase2 * 8 + twitch, -2.6, 13, 12, 1);
    drawIKArm(ctx, shoulderX - 2, shoulderY + 2, shoulderX + 4 + phase2 * 6 - twitch, -2.4, 13, 12, 1);

    const hasPopHelm = isSpeartonClass || u.type === 'magikill' || u.type === 'swordwrath' || u.type === 'elite_swordwrath' || u.type === 'minion';
    if (hasPopHelm && phase2 > 0.15) {
      const popX = headX + 8 + phase2 * 11;
      const popBounce = Math.abs(Math.sin(phase2 * Math.PI * 1.5)) * (1 - phase2) * 9;
      const popY = -headR * 0.85 - popBounce;
      ctx.save();
      ctx.translate(popX, popY);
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

  // 4. REALISTIC ARTICULATED HEADSHOT DEATH (Head whips back/forward, knees buckle, crumples with bounce!)
  if (kind === 'headshot_front' || kind === 'headshot_back') {
    const backFall = kind === 'headshot_front';
    const dir = backFall ? -1 : 1;
    ctx.scale(u.facing * s, s);

    const snapP = smoothstep(clamp(elapsed / 0.12, 0, 1));
    const fallP = clamp((elapsed - 0.06) / 0.48, 0, 1);
    const f2 = fallP * fallP; // accelerating gravity fall
    const landElapsed = Math.max(0, elapsed - 0.54);
    const bounce = landElapsed > 0 && landElapsed < 0.32
      ? Math.abs(Math.sin(landElapsed * 20)) * Math.exp(-landElapsed * 9) * 3.5
      : 0;

    if (bloodEnabled) {
      drawSubtleBloodPool(ctx, dir * 18, -1.5, 16, 4.2, bloodColor, (elapsed - 0.32) / 0.9, 0.44);
    }
    drawGroundImpactDust(ctx, dir * 18, -1, (elapsed - 0.48) / 0.45, 0.95);

    const hipX = dir * (2 + f2 * 6);
    const hipY = -28 + f2 * 23.4 - bounce * 0.45;
    const shoulderX = hipX + dir * (3 * snapP + f2 * 17);
    const shoulderY = hipY - 22 * (1 - f2 * 0.87) - bounce * 0.8;
    const headX = shoulderX + dir * (4 * snapP + f2 * 9.5);
    const headY = Math.min(-headR + 1.2, shoulderY - 9.5 * (1 - f2 * 0.9) - bounce);

    if (!u.isCrawling) {
      ctx.lineWidth = legW;
      drawIKLeg(ctx, hipX, hipY, hipX - dir * (9 + f2 * 11), -2.8, femurLen, tibiaLen, footLen, 0.35);
      drawIKLeg(ctx, hipX, hipY, hipX - dir * (2 + f2 * 6), -2.8, femurLen, tibiaLen, footLen, 0.2);
    }

    if (u.type === 'magikill' && visualSkin !== 'classic') {
      drawMagikillElderRobe(ctx, visualSkin, shoulderX, shoulderY, hipX, hipY, 0, time);
    }

    ctx.lineWidth = torsoW;
    drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, dir * (3.5 * (1 - f2 * 0.6)));

    if (u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon') {
      drawArchidonQuiver(ctx, u, visualSkin, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit);
    }

    ctx.beginPath();
    ctx.arc(headX, headY, headR, 0, Math.PI * 2);
    ctx.fill();
    drawHeadgear(ctx, u, visualSkin, headX, headY, headR, gearColor, accentColor, isGoldUnit);

    // Hands jerk briefly toward fatal wound while falling, then relax limp onto the turf
    const relaxP = smoothstep(clamp((elapsed - 0.42) / 0.34, 0, 1));
    const clutchX = headX - dir * 5;
    const clutchY = headY + 1;
    const limp1X = shoulderX + dir * 8;
    const limp1Y = -2.5;
    const limp2X = shoulderX - dir * 6;
    const limp2Y = -2.4;
    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = armW;
    drawIKArm(
      ctx,
      shoulderX,
      shoulderY + 2,
      clutchX * (1 - relaxP) + limp1X * relaxP,
      clutchY * (1 - relaxP) + limp1Y * relaxP,
      13,
      12,
      backFall ? 1 : -1
    );
    drawIKArm(
      ctx,
      shoulderX - 1,
      shoulderY + 3,
      (clutchX - dir * 2) * (1 - relaxP) + limp2X * relaxP,
      (clutchY + 3) * (1 - relaxP) + limp2Y * relaxP,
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
    // Restrained crimson mist puff right at headshot impact (subtle & brief)
    if (bloodEnabled && elapsed < 0.36) {
      const mp = elapsed / 0.36;
      ctx.save();
      ctx.fillStyle = bloodColor;
      ctx.globalAlpha *= (1 - mp) * 0.58;
      ctx.beginPath();
      ctx.arc(headX - dir * (3 + mp * 5), headY - 2, 2.4 + mp * 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // 5. EXPLOSION / HEAVY KNOCKBACK RAGDOLL TUMBLE (Airborne flail -> Realistic crumpled ground landing + skid dust)
  const ragDir = -(u.deathDir ?? u.facing);
  const airborne = u.jumpZ > 3;

  if (airborne) {
    const ragRot = elapsed * 8.2 * ragDir;
    ctx.translate(0, -28 * s);
    ctx.rotate(ragRot);
    ctx.translate(0, 28 * s);
    ctx.scale(u.facing * s, s);

    const flail = Math.sin(elapsed * 22 + u.id) * 9;
    if (!u.isCrawling) {
      ctx.lineWidth = legW;
      drawIKLeg(ctx, 0, -26, -12 + flail * 0.5, -5, femurLen, tibiaLen, footLen, 0.4);
      drawIKLeg(ctx, 0, -26, 11 - flail * 0.5, -6, femurLen, tibiaLen, footLen, -0.2);
    }
    ctx.lineWidth = torsoW;
    drawCurvedSpine(ctx, 0, -26, 2, -49, -2.5);
    ctx.beginPath();
    ctx.arc(2, -59, headR, 0, Math.PI * 2);
    ctx.fill();
    drawHeadgear(ctx, u, visualSkin, 2, -59, headR, gearColor, accentColor, isGoldUnit);
    ctx.lineWidth = armW;
    ctx.strokeStyle = bodyColor;
    drawIKArm(ctx, 2, -47, -14, -56 + flail, 13, 12, -1);
    drawIKArm(ctx, 2, -47, 15, -54 - flail, 13, 12, 1);
    drawStuckBodyArrows(ctx, u, s, 2, -59, isSpeartonClass);
  } else {
    // Landed crumpled pose with bent limbs, subtle blood seep, dust, and dropped gear
    ctx.scale(u.facing * s, s);
    const dir: 1 | -1 = (u.deathDir ?? -u.facing) === -u.facing ? -1 : 1;
    const oppDir: 1 | -1 = dir === 1 ? -1 : 1;
    if (bloodEnabled) {
      drawSubtleBloodPool(ctx, dir * 10, -1.5, 16, 4.0, bloodColor, clamp((elapsed - 0.25) / 0.85, 0, 1), 0.38);
    }
    drawGroundImpactDust(ctx, dir * 8, -1, (elapsed - 0.35) / 0.45, 0.95);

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
    if (u.type === 'magikill' && visualSkin !== 'classic') {
      drawMagikillElderRobe(ctx, visualSkin, shoulderX, shoulderY, hipX, hipY, 0, time);
    }
    ctx.lineWidth = torsoW;
    drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, dir * 2.5);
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
  }
  void isMageClass;
  ctx.restore();
}

// ============================================================================
// IDLE FLOURISH: SWORDWRATH / SPEARTON / GOLDEN SPEARTON ATHLETIC PUSH-UPS!
// ============================================================================

export function drawPushupFlourish(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  visualSkin: SkinId,
  bodyColor: string,
  gearColor: string,
  accentColor: string,
  isGoldUnit: boolean,
  time: number
): void {
  const isOneArm = (u.type === 'swordwrath' || u.type === 'elite_swordwrath') && u.id % 4 === 0;
  const rep = Math.sin(time * (isOneArm ? 3.8 : 4.4) + u.id) * 0.5 + 0.5;
  const chestLift = 7 + rep * 11;
  const hipY = -5 - rep * 4.5;
  const hipX = -10;
  const shoulderX = 14;
  const shoulderY = -chestLift;
  const headX = 24;
  const headY = shoulderY - 3;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Weapon / shield resting neatly on turf beside the training soldier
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
    ctx.translate(-32, -8);
    ctx.rotate(-0.25);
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
      ctx.translate(-17, -4);
      ctx.rotate(Math.PI * 0.48);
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

  ctx.strokeStyle = bodyColor;
  ctx.fillStyle = bodyColor;
  // Straight plank legs with toes resting naturally on turf (ball-of-foot pitch 0.22 rad)
  ctx.lineWidth = 6.2;
  drawIKLeg(ctx, hipX, hipY, -34, -2.8, 15.6, 15.6, 5.5, 0.22, 1);
  // Rigid torso plank
  ctx.lineWidth = 8.4;
  drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, 1.0);
  // Head
  ctx.beginPath();
  ctx.arc(headX, headY, 7.6, 0, Math.PI * 2);
  ctx.fill();
  drawHeadgear(ctx, u, visualSkin, headX, headY, 7.6, gearColor, accentColor, isGoldUnit);
  // Pumping 2-bone IK push-up arm(s) (1-arm showoff pose for select Swordwrath!)
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 5.5;
  drawIKArm(ctx, shoulderX, shoulderY + 1, shoulderX + 2, -2.6, 11.5, 11.5, -1);
  if (isOneArm) {
    drawIKArm(ctx, shoulderX - 2, shoulderY + 2, hipX + 2, hipY - 5, 11.5, 11.5, 1);
  } else {
    drawIKArm(ctx, shoulderX - 2, shoulderY + 2, shoulderX - 1, -2.6, 11.5, 11.5, -1);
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
