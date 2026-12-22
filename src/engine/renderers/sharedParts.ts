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
  if (!img) return;
  const w = h * (img.naturalWidth / Math.max(1, img.naturalHeight));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.drawImage(img, -w * 0.5, -h * 0.5, w, h);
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
  const meltP = smoothstep(clamp(elapsed / 0.55, 0, 1));
  const settleP = clamp(elapsed / Math.max(0.6, totalDur * 0.8), 0, 1);
  const startCrawling = Boolean(u.isCrawling);
  const bodyScale = isGiantClass ? 1.28 : 1.0;

  ctx.save();
  ctx.scale(u.facing * s, s);

  // Expanding canonical per-type blood/ichor pool on the ground
  if (bloodEnabled) {
    const poolRx = (12 + meltP * 26 + settleP * 6) * bodyScale;
    const poolRy = (3.5 + meltP * 6.5) * bodyScale;
    ctx.save();
    ctx.globalAlpha = 0.86;
    ctx.fillStyle = bloodColor;
    ctx.beginPath();
    ctx.ellipse(2, -1.5, poolRx, poolRy, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wet highlight crescent inside pool
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-poolRx * 0.22, -2.5, poolRx * 0.36, poolRy * 0.28, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Dissolving slumping zombie silhouette melting into the pool
  if (meltP < 0.96) {
    const meltAlpha = clamp(1 - meltP * 1.05, 0, 1);
    ctx.save();
    ctx.globalAlpha = meltAlpha;
    ctx.strokeStyle = bodyColor;
    ctx.fillStyle = bodyColor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (startCrawling) {
      // Keep crawling dead LEGLESS while dissolving!
      const hy = -10 * (1 - meltP) - 2.5 * meltP;
      ctx.lineWidth = 7.4;
      ctx.beginPath();
      ctx.moveTo(-14, -3);
      ctx.quadraticCurveTo(-2, hy - 2, 10, hy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(17, hy - 2, 7.0 * (1 - meltP * 0.35), 0, Math.PI * 2);
      ctx.fill();
    } else {
      const hipY = (isGiantClass ? -29 : -27) * (1 - meltP * 0.86) - 2 * meltP;
      const shY = hipY - (isGiantClass ? 21 : 20) * (1 - meltP * 0.82);
      const hdY = shY - (isGiantClass ? 9 : 8) * (1 - meltP * 0.72);
      ctx.lineWidth = isGiantClass ? 9.5 : 6.0;
      drawIKLeg(ctx, -2, hipY, -9, -2.5, isGiantClass ? 15 : 14.5, isGiantClass ? 15 : 14.5, 6, 0.25);
      drawIKLeg(ctx, -2, hipY, 7, -2.5, isGiantClass ? 15 : 14.5, isGiantClass ? 15 : 14.5, 6, 0.15);
      ctx.lineWidth = isGiantClass ? 12.2 : 8.0;
      drawCurvedSpine(ctx, -2, hipY, 5 + meltP * 6, shY, 4.5);
      ctx.beginPath();
      ctx.arc(8 + meltP * 8, hdY, (isGiantClass ? 10 : 7.4) * (1 - meltP * 0.25), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Scattered bones dropping out onto the ground (official eq_dead_bones if present, clean stylized fallback!)
  const boneDrop = smoothstep(clamp((elapsed - 0.1) / 0.42, 0, 1));
  if (boneDrop > 0) {
    const bonesUrl = (ASSETS.equip as Record<string, string | undefined>).deadBones;
    const bonesImg = bonesUrl ? getLoadedImage(bonesUrl) : null;
    const dropY = -(1 - boneDrop) * (isGiantClass ? 22 : 16);
    ctx.save();
    ctx.globalAlpha = clamp(boneDrop * 1.15, 0, 1);
    if (bonesImg) {
      const bw = 46 * bodyScale;
      const bh = bw * (bonesImg.naturalHeight / Math.max(1, bonesImg.naturalWidth));
      ctx.drawImage(bonesImg, -bw * 0.45, -bh * 0.78 + dropY, bw, bh);
    } else {
      ctx.translate(0, dropY);
      ctx.scale(bodyScale, bodyScale);
      ctx.strokeStyle = '#e5dcc2';
      ctx.fillStyle = '#e5dcc2';
      ctx.lineCap = 'round';
      // Rib & femur shards
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-14, -4);
      ctx.lineTo(-2, -6.5);
      ctx.moveTo(2, -3.5);
      ctx.lineTo(15, -6);
      ctx.moveTo(-7, -2.5);
      ctx.lineTo(8, -2);
      ctx.stroke();
      // Skull resting cleanly on turf
      ctx.beginPath();
      ctx.arc(12, -8, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#181410';
      ctx.beginPath();
      ctx.arc(14, -8.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Keep iconic zombie headgear/weapon resting beside the bone pile
  if (u.type === 'spearton_dead' || u.type === 'giant_spearton_dead') {
    drawSpeartonDeadShield(ctx, 18 * bodyScale, -12 * bodyScale);
  } else if (u.type === 'deadkai') {
    drawRestingUnitWeapon(ctx, u, visualSkinFallback(u), 20, -10, 1.25);
  }

  ctx.restore();
}

function visualSkinFallback(u: BattleUnit): SkinId {
  return u.cosmeticSkin || u.skin;
}

// ============================================================================
// ALL 6 AUTHENTIC STICK WAR: LEGACY DEATH ANIMATIONS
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

  const totalDur = u.deathDuration ?? (kind === 'smoke' ? 0.65 : isGiantClass ? 3.2 : 2.6);
  const elapsed = Math.max(0, totalDur - u.deathTimer);
  const dp = clamp(elapsed / 0.52, 0, 1);
  const bloodColor = getUnitBloodColor(u.type);

  // 1. MERIC SMOKE-PUFF DEATH (instant billowing dark & pearl-white arcane smoke cloud!)
  if (kind === 'smoke') {
    const smokeP = clamp(elapsed / Math.max(0.2, totalDur), 0, 1);
    if (elapsed < 0.16) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - elapsed / 0.16);
      ctx.translate(screenX, baseY);
      ctx.scale(u.facing * s, s);
      drawMericClericRobe(ctx, 0, -28, 2, -51, 0, u.team === 'player', time);
      ctx.restore();
    }
    ctx.save();
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + u.id;
      const rad = (6 + smokeP * 28) * s;
      const px = screenX + Math.cos(ang) * rad * 0.85;
      const py = baseY - (28 + smokeP * 34) * s + Math.sin(ang) * rad * 0.65;
      const pr = (9 + smokeP * 16 + (i % 3) * 3) * s;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(235, 240, 248, 0.82)' : 'rgba(58, 64, 78, 0.72)';
      ctx.globalAlpha = Math.max(0, (1 - smokeP) * 0.9);
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // SW:L ZOMBIE LIQUEFY + BONES DEATH (for Endless Deads zombies except stone_giant/kai_rider mount!)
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

  // 2. KNEELING DEATH (All Giants/Bosses/Stone Giant/Kai Rider + occasional Swordwrath/Archidon!)
  if (kind === 'kneel') {
    ctx.scale(u.facing * s, s);
    const k = smoothstep(dp);
    const hipX = -2;
    const hipY = -28 + k * 14.5;
    const shoulderX = hipX + 6 + k * 11;
    const shoulderY = hipY - 22 + k * 11.5;
    const headX = shoulderX + 4 + k * 5;
    const headY = shoulderY - 9 + k * 12;

    // Dropped giant dragged corpse resting behind kneeling Giant/Griffon/Final Boss!
    if (u.type === 'giant' || u.type === 'griffon' || u.type === 'final_boss') {
      drawRestingGiantCorpseProp(ctx, u.type === 'giant' ? '#121212' : bodyColor, -34, -2);
    }

    // Legs folded onto knees on the ground
    ctx.lineWidth = legW;
    drawIKLeg(ctx, hipX, hipY, hipX - 10 * k - 5 * (1 - k), -2.8, femurLen, tibiaLen, footLen, 0.4 * k);
    drawIKLeg(ctx, hipX, hipY, hipX + 4, -2.8, femurLen, tibiaLen, footLen, 0.25 * k);

    if (u.type === 'deadkai') {
      drawDeadkaiMantle(ctx, shoulderX, shoulderY, hipX, hipY, time);
    } else if (u.type === 'magikill' && visualSkin !== 'classic') {
      drawMagikillElderRobe(ctx, visualSkin, shoulderX, shoulderY, hipX, hipY, 0, time);
    }

    // Curved slumped torso
    ctx.lineWidth = torsoW;
    drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, 5 + k * 4);

    if (u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon') {
      drawArchidonQuiver(ctx, u, visualSkin, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit);
    }

    // Head hanging heavily forward over knees
    ctx.beginPath();
    ctx.arc(headX, headY, headR, 0, Math.PI * 2);
    ctx.fill();

    // Keep iconic Boss/Giant mask & Kai visor on during kneeling death!
    if (u.type === 'kai_rider') {
      const kv = getLoadedImage(ASSETS.equip.kaiVisor);
      if (kv) {
        const dh = headR * 2.55;
        const dw = dh * (kv.naturalWidth / Math.max(1, kv.naturalHeight));
        ctx.drawImage(kv, headX - dw * 0.48, headY - dh * 0.46, dw, dh);
      }
    }
    drawHeadgear(ctx, u, visualSkin, headX, headY, headR, gearColor, accentColor, isGoldUnit);

    // Both arms clutching chest/torso in agony
    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = armW;
    drawIKArm(ctx, shoulderX, shoulderY + 2, hipX + 8, hipY - 4, 13, 12, 1);
    drawIKArm(ctx, shoulderX - 2, shoulderY + 3, hipX + 4, hipY - 1, 13, 12, 1);

    // Keep dropped club / shield / weapon resting on turf beside kneeling body!
    if (u.type === 'stone_giant') {
      drawStoneGiantShield(ctx, 24, -10, false);
    } else if (isGiantClass) {
      drawDroppedUnitClub(ctx, u, visualSkin, 26, -8, 1.32);
    } else {
      drawRestingUnitWeapon(ctx, u, visualSkin, 18, -5, 1.48);
    }

    drawStuckBodyArrows(ctx, u, s, headX, headY, isSpeartonClass);
    ctx.restore();
    return;
  }

  // 3. STANDARD COLLAPSE (Drop to knees 0..0.42 -> Slump face-first forward 0.42..1.0 + helmet pops off!)
  if (kind === 'collapse') {
    ctx.scale(u.facing * s, s);
    const phase1 = smoothstep(clamp(dp / 0.42, 0, 1));
    const phase2 = smoothstep(clamp((dp - 0.42) / 0.58, 0, 1));

    const hipX = -3 + phase2 * 4;
    const hipY = -28 + phase1 * 14 + phase2 * 9.5;
    const shoulderX = hipX + 4 + phase1 * 8 + phase2 * 13;
    const shoulderY = hipY - 22 * (1 - phase2 * 0.85) + phase1 * 6;
    const headX = shoulderX + 2 + phase2 * 9.5;
    const headY = Math.min(-headR + 1, shoulderY - 9 * (1 - phase2 * 0.88));

    if (u.type === 'miner') {
      drawMinerGroundSack(ctx, u, visualSkin, 0, gearColor, accentColor, true, 0);
    }

    // Never regrow standing legs on a crawling dead!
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

    // Limp arms splaying forward onto ground
    ctx.lineWidth = armW;
    drawIKArm(ctx, shoulderX, shoulderY + 1, shoulderX + 10 + phase2 * 8, -2.6, 13, 12, 1);
    drawIKArm(ctx, shoulderX - 2, shoulderY + 2, shoulderX + 4 + phase2 * 6, -2.4, 13, 12, 1);

    // Pop helmet/hat slightly forward onto the ground as unit collapses face-first!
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

    // Rest dropped weapon cleanly on turf beside collapsing unit
    drawRestingUnitWeapon(ctx, u, visualSkin, shoulderX + 14 + phase2 * 8, -4.5, 1.52);

    drawStuckBodyArrows(ctx, u, s, headX, headY, isSpeartonClass);
    ctx.restore();
    return;
  }

  // 4. HEADSHOT FRONT / HEADSHOT BACK (Flung backward/forward clutching embedded arrow!)
  if (kind === 'headshot_front' || kind === 'headshot_back') {
    const backFall = kind === 'headshot_front';
    const fallRot = (backFall ? -1 : 1) * smoothstep(dp) * (Math.PI * 0.48);
    ctx.scale(u.facing * s, s);
    ctx.rotate(fallRot);

    const hipX = 0;
    const hipY = -27;
    const shoulderX = backFall ? -2 : 4;
    const shoulderY = -50;
    const headX = shoulderX + (backFall ? -3 : 4);
    const headY = shoulderY - 10;

    if (!u.isCrawling) {
      ctx.lineWidth = legW;
      drawIKLeg(ctx, hipX, hipY, -6, -2.8, femurLen, tibiaLen, footLen, 0.25);
      drawIKLeg(ctx, hipX, hipY, 7, -2.8, femurLen, tibiaLen, footLen, 0.15);
    }
    ctx.lineWidth = torsoW;
    drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, backFall ? -3.5 : 4.5);

    if (u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon') {
      drawArchidonQuiver(ctx, u, visualSkin, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit);
    }

    ctx.beginPath();
    ctx.arc(headX, headY, headR, 0, Math.PI * 2);
    ctx.fill();
    drawHeadgear(ctx, u, visualSkin, headX, headY, headR, gearColor, accentColor, isGoldUnit);

    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = armW;
    const clutchX = headX + (backFall ? 7 : -6);
    const clutchY = headY - 2;
    drawIKArm(ctx, shoulderX, shoulderY + 2, clutchX, clutchY, 13, 12, backFall ? 1 : -1);
    drawIKArm(ctx, shoulderX - 1, shoulderY + 3, clutchX - 1, clutchY + 3, 13, 12, backFall ? 1 : -1);

    drawStuckBodyArrows(ctx, u, s, headX, headY, isSpeartonClass);
    if (bloodEnabled && elapsed < 0.4) {
      ctx.fillStyle = bloodColor;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(headX + (backFall ? 4 : -4), headY - 2, 3.5 + dp * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // 5. EXPLOSION / HEAVY KNOCKBACK RAGDOLL TUMBLE (spins airborne respecting u.deathDir, keeps headgear!)
  const ragDir = -(u.deathDir ?? u.facing);
  const airborne = u.jumpZ > 3;
  const ragRot = airborne
    ? elapsed * 8.2 * ragDir
    : ragDir * (Math.PI * 0.49);

  if (airborne) {
    ctx.translate(0, -28 * s);
    ctx.rotate(ragRot);
    ctx.translate(0, 28 * s);
  } else {
    ctx.rotate(ragRot);
  }
  ctx.scale(u.facing * s, s);

  const flail = airborne ? Math.sin(elapsed * 22 + u.id) * 9 : 0;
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
