import { BattleUnit, SkinId } from '../../types/game';
import { ASSETS, getLoadedImage } from '../../assets/AssetLoader';
import { SwordSpriteMeta, WeaponsAndArmsArgs } from './types';
import {
  SWORD_SPRITE_META,
  clamp,
  drawIKArm,
  drawPlusCross,
  smoothstep,
} from './kinematics';
import { drawSingleStuckArrow } from './vfx';

// ============================================================================
// ORDER & ALLIED ROBES, SACK & QUIVER
// ============================================================================

export function drawMericClericRobe(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  _hipY: number,
  shoulderX: number,
  _shoulderY: number,
  walkCycle: number,
  _isAlly: boolean,
  time: number
): void {
  // Official intact Meric hooded cleric robe (eq_meric_robe.png, 175x270 — full hood + pale face + yellow/blue robe!)
  const robeImg = getLoadedImage(ASSETS.equip.mericRobe);
  const glideBob = Math.abs(walkCycle) * 1.4 + Math.sin(time * 3.0) * 0.5;
  const leanTilt = clamp((shoulderX - hipX - 2.2) * 0.012, -0.08, 0.12) + walkCycle * 0.032;
  ctx.save();
  if (robeImg) {
    const dh = 62;
    const dw = dh * (robeImg.naturalWidth / robeImg.naturalHeight);
    // Anchor at feet (y = 0) so hem glides cleanly along the ground without floating or clipping!
    ctx.translate(hipX + 2, -glideBob);
    ctx.rotate(leanTilt);
    ctx.drawImage(robeImg, -dw * 0.68, -dh, dw, dh);
  }
  ctx.restore();
}

export function drawMagikillElderRobe(
  ctx: CanvasRenderingContext2D,
  visualSkin: SkinId,
  shoulderX: number,
  shoulderY: number,
  hipX: number,
  hipY: number,
  walkCycle: number,
  time: number
): void {
  // Official classic SW:L Magikill (magikill_3_full.png) is a bare hunched stickman with cone hat & staff (no cape).
  if (visualSkin === 'classic') return;

  const sway = walkCycle * 3.5 + Math.sin(time * 4.2) * 2.0;
  const robeFill =
    visualSkin === 'vamp'
      ? '#3d082b'
      : visualSkin === 'ice'
      ? '#1d275c'
      : visualSkin === 'leaf'
      ? '#143d1b'
      : visualSkin === 'lava' || visualSkin === 'pyroblaze'
      ? '#260d08'
      : visualSkin === 'undead'
      ? '#26241f'
      : '#101015';
  const robeTrim =
    visualSkin === 'vamp'
      ? '#35f3ff'
      : visualSkin === 'voltaic'
      ? '#4de6ff'
      : visualSkin === 'ice'
      ? '#9ceeff'
      : visualSkin === 'lava' || visualSkin === 'pyroblaze'
      ? '#ff8519'
      : '#3b3248';
  ctx.save();
  ctx.fillStyle = robeFill;
  ctx.strokeStyle = robeTrim;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(shoulderX - 4, shoulderY + 2);
  ctx.quadraticCurveTo(hipX - 11, hipY + 4, hipX - 17 - sway * 0.5, hipY + 19);
  ctx.lineTo(hipX - 9 - sway * 0.3, hipY + 15);
  ctx.lineTo(hipX - 2, hipY + 18);
  ctx.lineTo(hipX + 2, hipY + 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// ============================================================================
// MINER GROUND SACK (NO ARM DRAWN HERE — 3-ARM BUG ELIMINATED!)
// ============================================================================

export function drawMinerGroundSack(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  visualSkin: SkinId,
  walkCycle: number,
  gearColor: string,
  accentColor: string,
  droppedOnGround: boolean,
  depositP: number
): void {
  const fillRatio = Math.min(1, u.goldCarried / Math.max(1, u.goldCapacity));
  const isEmpty = u.goldCarried <= 0 && depositP <= 0;
  const drag = droppedOnGround ? 0 : walkCycle * 2.8;

  // Shrink empty sack into a limp tucked cloth pouch; bulge naturally as gold accumulates!
  const sackW = isEmpty ? 15 + u.armorTier * 1.8 : 26 + u.armorTier * 3.5 + fillRatio * 7.5;
  const sackH = isEmpty ? 6.8 + u.armorTier * 0.8 : 13 + u.armorTier * 1.6 + fillRatio * 3.8;

  const isRetreatingEmpty =
    u.state === 'move' &&
    u.goldCarried === 0 &&
    ((u.team === 'player' && u.facing === -1) || (u.team === 'enemy' && u.facing === 1));

  // Position sack low behind legs; during deposit heave, swing forward-up toward Statue!
  let sx = -18 - sackW * 0.28 + drag * 0.35;
  let sy = -sackH * (isEmpty ? 0.65 : 0.72);
  let sackRot = isEmpty ? -0.32 : -0.18;
  if (depositP > 0) {
    const heave = Math.sin(depositP * Math.PI);
    sx = -14 + heave * 30;
    sy = -sackH * 0.72 - heave * 22;
    sackRot = -0.18 + heave * 0.95;
  } else if (droppedOnGround) {
    // Resting safely on the turf beside the Miner while both hands swing the pickaxe!
    sx = -22 - sackW * 0.16;
    sy = -sackH * 0.56;
    sackRot = -0.05;
  }

  // Draw taut double-loop strap connecting sack neck directly to Miner's lowered back hand (zero floating gap!)
  if (!droppedOnGround && depositP <= 0) {
    const neckX = sx + Math.cos(sackRot) * (sackW * 0.44);
    const neckY = sy + Math.sin(sackRot) * (sackW * 0.44) - 1;
    const gripShiftX = u.state === 'return_gold' ? 5.2 : isRetreatingEmpty ? 7.8 : 0;
    const gripX = -9.5 + gripShiftX + walkCycle * 2.0;
    const gripY = -33.2 + Math.abs(walkCycle) * 1.2;
    ctx.save();
    ctx.strokeStyle = visualSkin === 'classic' ? '#1c150c' : '#2a1d0f';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(neckX, neckY);
    ctx.quadraticCurveTo((neckX + gripX) * 0.5 - 2.2, (neckY + gripY) * 0.5 - 1.5, gripX, gripY);
    ctx.quadraticCurveTo((neckX + gripX) * 0.5 + 2.2, (neckY + gripY) * 0.5 + 1.5, neckX, neckY + 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(sackRot);

  // Small sack tie collar at neck
  if (!droppedOnGround && depositP > 0) {
    ctx.strokeStyle = visualSkin === 'classic' ? '#1c150c' : '#2a1d0f';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(sackW * 0.52, -2, 4.2, 2.2, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (visualSkin === 'leaf') {
    ctx.fillStyle = '#5c3c18';
    ctx.strokeStyle = '#2b1b0a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, sackW * 0.62, sackH * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1f9e31';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.arc(i * 6, -4 + (i % 2) * 3, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ff571a';
    ctx.beginPath();
    ctx.arc(-6, -4, 2.4, 0, Math.PI * 2);
    ctx.arc(5, -2, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (visualSkin === 'salvage') {
    const rw = sackW * 1.1;
    const rh = sackH * 1.45;
    ctx.fillStyle = '#7d4e21';
    ctx.strokeStyle = '#2b1808';
    ctx.lineWidth = 1.8;
    ctx.fillRect(-rw * 0.5, -rh * 0.5, rw, rh);
    ctx.strokeRect(-rw * 0.5, -rh * 0.5, rw, rh);
    ctx.fillStyle = '#545a64';
    ctx.fillRect(-rw * 0.52, -rh * 0.16, rw * 1.04, rh * 0.34);
    ctx.strokeRect(-rw * 0.52, -rh * 0.16, rw * 1.04, rh * 0.34);
    ctx.fillStyle = '#9aa4b2';
    ctx.beginPath();
    ctx.arc(-rw * 0.35, 0, 1.5, 0, Math.PI * 2);
    ctx.arc(rw * 0.35, 0, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (visualSkin === 'undead') {
    ctx.fillStyle = '#332d25';
    ctx.strokeStyle = '#dcd4bc';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, sackW * 0.56, sackH * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ece6d4';
    ctx.lineWidth = 2;
    for (let rx = -8; rx <= 8; rx += 5.3) {
      ctx.beginPath();
      ctx.moveTo(rx, -sackH * 0.65);
      ctx.quadraticCurveTo(rx + 2, 0, rx, sackH * 0.65);
      ctx.stroke();
    }
    ctx.fillStyle = '#6ef2ff';
    ctx.beginPath();
    ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const sackColor =
      visualSkin === 'classic'
        ? u.armorTier >= 2
          ? '#e8c125'
          : '#b88f46'
        : visualSkin === 'ice'
        ? '#4c58d4'
        : visualSkin === 'savage'
        ? '#c95d12'
        : visualSkin === 'lava'
        ? '#591008'
        : visualSkin === 'pyroblaze'
        ? '#1a1715'
        : visualSkin === 'voltaic'
        ? '#bda06d'
        : visualSkin === 'vamp'
        ? '#6e114c'
        : gearColor;

    ctx.fillStyle = sackColor;
    ctx.strokeStyle =
      visualSkin === 'vamp'
        ? '#35f3ff'
        : visualSkin === 'ice'
        ? '#9ceeff'
        : visualSkin === 'pyroblaze'
        ? '#ff7b14'
        : '#2a1a08';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(sackW * 0.55, -2);
    ctx.quadraticCurveTo(sackW * 0.25, -sackH * 0.95, -sackW * 0.45, -sackH * 0.55);
    ctx.quadraticCurveTo(-sackW * 0.72, 0, -sackW * 0.48, sackH * 0.75);
    ctx.quadraticCurveTo(sackW * 0.15, sackH * 0.9, sackW * 0.55, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (visualSkin === 'vamp') {
      ctx.strokeStyle = '#35f3ff';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(-sackW * 0.35, -2);
      ctx.lineTo(-2, -4);
      ctx.lineTo(5, 3);
      ctx.lineTo(sackW * 0.3, -1);
      ctx.stroke();
    } else if (visualSkin === 'voltaic') {
      ctx.strokeStyle = '#78623e';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-5, -sackH * 0.7);
      ctx.lineTo(-5, sackH * 0.7);
      ctx.stroke();
      ctx.fillStyle = '#4de6ff';
      ctx.beginPath();
      ctx.arc(3, 0, 3.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (visualSkin === 'lava' || visualSkin === 'pyroblaze') {
      ctx.strokeStyle = visualSkin === 'pyroblaze' ? '#fff04d' : '#ffaa1d';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-sackW * 0.3, -4);
      ctx.lineTo(2, 1);
      ctx.lineTo(sackW * 0.25, -3);
      ctx.moveTo(2, 1);
      ctx.lineTo(-4, 5);
      ctx.stroke();
    } else if (visualSkin === 'savage') {
      ctx.fillStyle = '#eee3c8';
      for (let f = -8; f <= 6; f += 7) {
        ctx.beginPath();
        ctx.moveTo(f - 2, -sackH * 0.55);
        ctx.lineTo(f, -sackH * 0.95);
        ctx.lineTo(f + 2, -sackH * 0.55);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#36f254';
      ctx.beginPath();
      ctx.arc(2, 0, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (visualSkin === 'ice') {
      ctx.fillStyle = '#e5fbff';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(1.8, -1.8);
      ctx.lineTo(6, 0);
      ctx.lineTo(1.8, 1.8);
      ctx.lineTo(0, 6);
      ctx.lineTo(-1.8, 1.8);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-1.8, -1.8);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-sackW * 0.2, -sackH * 0.2);
      ctx.quadraticCurveTo(sackW * 0.1, 0, sackW * 0.35, -1);
      ctx.stroke();
      if (fillRatio > 0.15) {
        ctx.fillStyle = accentColor === '#d12420' ? '#ffea54' : accentColor;
        ctx.beginPath();
        ctx.arc(sackW * 0.2, -sackH * 0.35, 3 + fillRatio * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Golden coin glints spilling forward during deposit heave!
  if (depositP > 0.2 && depositP < 0.85) {
    ctx.fillStyle = '#ffe53b';
    for (let c = 0; c < 3; c++) {
      ctx.beginPath();
      ctx.arc(sackW * 0.55 + c * 5, -4 - c * 4, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// ============================================================================
// ARCHIDON QUIVER (100% OFFICIAL PNGs — Classic Lv0 Bug Fixed + Golden Archidon!)
// ============================================================================

export function drawArchidonQuiver(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  visualSkin: SkinId,
  shoulderX: number,
  shoulderY: number,
  gearColor: string,
  accentColor: string,
  isGoldUnit: boolean
): void {
  ctx.save();
  ctx.translate(shoulderX - 8, shoulderY + 6);
  ctx.rotate(isGoldUnit ? -0.28 : -0.36);

  const quiverUrl = isGoldUnit
    ? ASSETS.equip.goldArchidonQuiver
    : visualSkin === 'classic'
    ? u.weaponTier >= 3
      ? ASSETS.equip.classicQuiverT3
      : u.weaponTier === 2
      ? ASSETS.equip.classicQuiverT2
      : u.weaponTier === 1
      ? ASSETS.equip.classicQuiverT1
      : ASSETS.skinQuivers.classic
    : ASSETS.skinQuivers[visualSkin];
  const qImg = quiverUrl ? getLoadedImage(quiverUrl) : null;

  const hasBakedArrows =
    visualSkin === 'salvage' ||
    isGoldUnit ||
    (visualSkin === 'classic' && u.weaponTier >= 1);

  if (!hasBakedArrows || !qImg) {
    ctx.strokeStyle = '#141414';
    ctx.lineWidth = 2.0;
    for (let a = -3.5; a <= 3.5; a += 3.5) {
      ctx.beginPath();
      ctx.moveTo(a, -11);
      ctx.lineTo(a, -21);
      ctx.stroke();
      ctx.fillStyle = isGoldUnit ? '#2b2408' : '#1a1a1a';
      ctx.beginPath();
      ctx.moveTo(a - 2.4, -18);
      ctx.lineTo(a, -22);
      ctx.lineTo(a + 2.4, -18);
      ctx.closePath();
      ctx.fill();
    }
  }

  // FIXED L1218 bug: Classic Lv0 now ALWAYS uses official `ASSETS.skinQuivers.classic` (`classic_quiver.png`)!
  if (qImg) {
    const aspect = qImg.naturalWidth / qImg.naturalHeight;
    const qH = isGoldUnit
      ? 37
      : visualSkin === 'salvage'
      ? 33
      : visualSkin === 'classic' && u.weaponTier >= 1
      ? 35
      : 29;
    const qW = clamp(qH * aspect, 10, 22);
    const offsetY = hasBakedArrows ? -qH * 0.58 : -qH * 0.46;
    ctx.drawImage(qImg, -qW * 0.5, offsetY, qW, qH);
    ctx.restore();
    return;
  }

  // Loading fallback only
  const qCol = isGoldUnit || u.weaponTier >= 2 ? '#f5c218' : visualSkin === 'classic' ? '#7a4a1e' : gearColor;
  ctx.fillStyle = qCol;
  ctx.strokeStyle = '#241608';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-6, -12);
  ctx.lineTo(6, -12);
  ctx.lineTo(4, 13);
  ctx.lineTo(-4, 13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isGoldUnit || u.weaponTier >= 2 ? '#fff4a6' : accentColor;
  ctx.fillRect(-5.5, -12.5, 11, 2.5);
  ctx.restore();
}

// ============================================================================
// ORDER & ALLIED ARMS & WEAPONS
// ============================================================================

export function drawMinerArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const {
    u, visualSkin, sx, sy, swingAngle, walkCycle,
    isMinerActivelyMining, mineCycle, depositP, ucSaluteP, upperArm, foreArm,
  } = args;
  // --------------------------------------------------------------------------
  // 1. MINER — 2 ARMS ONLY! Official 10-Skin Pickaxes, Shoulder Carry, Deposit Heave & Synced Mining!
  // --------------------------------------------------------------------------
  if (u.type === 'miner') {
    const mWalk = u.state === 'move' || u.state === 'return_gold';
    const isChopping = isMinerActivelyMining || u.state === 'attack';

    // Back arm: grips taut sack strap directly at hip level (zero 16px floating gap!)
    if (!isChopping) {
      if (depositP > 0) {
        const heave = Math.sin(depositP * Math.PI);
        drawIKArm(ctx, sx - 1, sy + 2, sx + 10 + heave * 12, sy + 10 - heave * 12, upperArm, foreArm, 1);
      } else {
        const gripX = sx - 10 + walkCycle * 2.0;
        const gripY = sy + 18 + Math.abs(walkCycle) * 1.2;
        drawIKArm(ctx, sx - 1, sy + 2, gripX, gripY, upperArm, foreArm, -1);
      }
    }

    // Official Max Games Skin Pickaxes (`ASSETS.skinPicks[visualSkin]`) — ALL 9 skins + Classic Lv3!
    const pickUrl =
      visualSkin !== 'classic'
        ? ASSETS.skinPicks[visualSkin]
        : u.weaponTier >= 3
        ? ASSETS.skinPicks.classic
        : undefined;
    const pickImg = pickUrl ? getLoadedImage(pickUrl) : null;

    const drawPickaxeAtHand = (hx: number, hy: number, rot: number, chopImpact: boolean) => {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(rot);
      if (pickImg) {
        const ph = 35;
        const pw = ph * (pickImg.naturalWidth / pickImg.naturalHeight);
        ctx.drawImage(pickImg, -pw * 0.5, -ph * 0.72, pw, ph);
      } else {
        // Classic Lv0/1/2 progression wooden-shaft iron/steel pickaxe (or loading fallback)
        ctx.strokeStyle = u.weaponTier >= 2 ? '#8f5d2b' : '#633f1c';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(-3.5, 7.5);
        ctx.lineTo(2.5, -20.5);
        ctx.stroke();

        ctx.fillStyle = u.weaponTier >= 2 ? '#d9e0e8' : u.weaponTier === 1 ? '#b2bac4' : '#78808a';
        ctx.strokeStyle = '#241c12';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-10.5, -17.5);
        ctx.quadraticCurveTo(2.5, -25.5, 16.5, -12.5);
        ctx.quadraticCurveTo(2.5, -17.5, -7.5, -13.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      if (chopImpact) {
        const sp = (mineCycle - 0.46) / 0.2;
        ctx.strokeStyle = `rgba(255, 232, 92, ${Math.max(0, 1 - sp)})`;
        ctx.lineWidth = 2.0;
        for (let k = 0; k < 4; k++) {
          const a = -0.7 + k * 0.55;
          ctx.beginPath();
          ctx.moveTo(11.5 + Math.cos(a) * (2 + sp * 4), -14.5 + Math.sin(a) * (2 + sp * 4));
          ctx.lineTo(11.5 + Math.cos(a) * (7 + sp * 10), -14.5 + Math.sin(a) * (7 + sp * 10));
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    if (isChopping) {
      ctx.save();
      ctx.translate(sx + 2, sy + 2);
      ctx.rotate(swingAngle);
      // Two-handed pickaxe grip during active mining or combat swing!
      drawIKArm(ctx, -2, 2, 12.5, 4.5, upperArm, foreArm, 1);
      drawIKArm(ctx, 0, 0, 15.5, 1.5, upperArm, foreArm, 1);
      drawPickaxeAtHand(
        15.5,
        1.5,
        0.14,
        isMinerActivelyMining && mineCycle >= 0.46 && mineCycle <= 0.66
      );
      ctx.restore();
      return;
    }

    // Idle / Walk: hand lowered cleanly onto chest/shoulder height (matching miner_full.png, never by forehead!)
    const handX = sx + 11.5 + (mWalk ? walkCycle * 1.4 : 0);
    const handY = sy + 11.5 - ucSaluteP * 11 + Math.sin(u.animTime * 2.5 + u.id) * 0.6;
    const pickAngle = -0.78 - ucSaluteP * 0.42 + (mWalk ? walkCycle * 0.1 : Math.sin(u.animTime * 2.5 + u.id) * 0.03);
    drawIKArm(ctx, sx + 2, sy + 2, handX, handY, upperArm, foreArm, 1);
    drawPickaxeAtHand(handX, handY, pickAngle, false);
    return;
  }
}

export function drawArchidonArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const {
    u, visualSkin, sx, sy, walkCycle,
    gearColor, accentColor, isGoldUnit, ucSaluteP, time, upperArm, foreArm,
  } = args;
  // --------------------------------------------------------------------------
  // 2. ARCHIDON / GOLDEN ARCHIDON — Exact Bow Grip Anchor, AI+UC Aim, Twang & Quiver Nock!
  // --------------------------------------------------------------------------
  if (u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon') {
    const isDrawing = u.state === 'attack' || u.isUserControlled;
    const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
    const aiDraw = ap < 0.34 ? (ap / 0.34) * 12.5 : ap < 0.44 ? 12.5 : 0;
    const drawBack = u.isUserControlled ? (u.bowDraw || 0) * 13 : u.state === 'attack' ? aiDraw : 0;

    // Separate string-twang recoil from quiver-reach nock (engine-fixer delays nockAnimTimer = 0.28s by 0.14s post-release!)
    const rawNockRem = u.nockAnimTimer || 0;
    const ucQuiver = u.isUserControlled && rawNockRem > 0;
    const ucQuiverP = ucQuiver ? clamp(1 - rawNockRem / 0.28, 0, 1) : 0;

    const isStringTwang = !u.isUserControlled && u.state === 'attack' && ap >= 0.44 && ap < 0.6;
    const isReachingQuiver =
      ucQuiver || (!u.isUserControlled && u.state === 'attack' && ap >= 0.6 && ap <= 0.94);
    const quiverCurve = ucQuiver
      ? Math.sin(ucQuiverP * Math.PI)
      : isReachingQuiver
      ? Math.sin(((ap - 0.6) / 0.34) * Math.PI)
      : 0;

    const recoilKick = isStringTwang ? -0.09 * (1 - (ap - 0.44) / 0.16) : 0;

    const bowStroke =
      isGoldUnit
        ? '#141414'
        : visualSkin === 'classic'
        ? '#0e0e0e'
        : visualSkin === 'vamp'
        ? '#6e114c'
        : visualSkin === 'voltaic'
        ? '#bda06d'
        : visualSkin === 'ice'
        ? '#4c58d4'
        : visualSkin === 'pyroblaze'
        ? '#1a1715'
        : visualSkin === 'undead'
        ? '#dcd4bc'
        : gearColor;
    const arrowCol =
      visualSkin === 'vamp'
        ? '#35f3ff'
        : visualSkin === 'voltaic'
        ? '#4de6ff'
        : visualSkin === 'ice'
        ? '#9ceeff'
        : visualSkin === 'undead'
        ? '#6ef2ff'
        : visualSkin === 'savage'
        ? '#36f254'
        : visualSkin === 'lava' || visualSkin === 'pyroblaze' || u.weaponTier >= 3 || isGoldUnit
        ? '#ff7b1a'
        : '#101010';

    if (!isDrawing) {
      // SW:L Idle / Walk: upright tall curved bow held calmly at chest/side; NO horizontal arrow across thigh!
      const carrySway = walkCycle * 0.06;
      drawIKArm(ctx, sx - 2, sy + 2, sx - 4 - walkCycle * 3.5, sy + 16, upperArm, foreArm, -1);
      const bowHandX = sx + 9.5 + walkCycle * 1.4;
      const bowHandY = sy + 9.5 - ucSaluteP * 9;
      drawIKArm(ctx, sx, sy + 2, bowHandX, bowHandY, upperArm, foreArm, 1);

      ctx.save();
      ctx.translate(bowHandX, bowHandY);
      ctx.rotate(0.16 + carrySway - ucSaluteP * 0.3);
      // Tall deep curved bow matching archidon_full.png / golden_archidon_full.png (~50px tip-to-tip)
      ctx.strokeStyle = bowStroke;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(-11, -25);
      ctx.quadraticCurveTo(3.5, -13, 0, 0);
      ctx.quadraticCurveTo(3.5, 13, -11, 25);
      ctx.stroke();
      if (isGoldUnit || visualSkin !== 'classic' || u.weaponTier >= 2) {
        ctx.strokeStyle = isGoldUnit ? '#ffd933' : visualSkin === 'classic' ? '#d4a62a' : accentColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-7.5, -17);
        ctx.quadraticCurveTo(2.0, -8.5, 0, 0);
        ctx.quadraticCurveTo(2.0, 8.5, -7.5, 17);
        ctx.stroke();
      }
      ctx.strokeStyle = '#141414';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-11, -25);
      ctx.lineTo(-11, 25);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Active Aiming & Shooting — BOTH UC & AI use `u.aimAngle`!
    const aimRot = -(u.aimAngle ?? 0.12) + recoilKick;
    const flex = drawBack * 0.36;
    ctx.save();
    ctx.translate(sx, sy + 2);
    ctx.rotate(aimRot);

    // Front bow arm rigidly gripping bow handle at (18, -1)
    drawIKArm(ctx, 0, 0, 18, -1, upperArm, foreArm, 1);

    // Back arm: reach behind shoulder to quiver (bendDir = -1 so elbow drops back/down, NEVER over face!)
    if (isReachingQuiver) {
      const qx = -11 * quiverCurve + 6 * (1 - quiverCurve);
      const qy = -11 * quiverCurve - 1 * (1 - quiverCurve);
      drawIKArm(ctx, 0, 0, qx, qy, upperArm, foreArm, -1);
    } else if (isStringTwang) {
      drawIKArm(ctx, 0, 0, 4, -2, upperArm, foreArm, 1);
    } else {
      drawIKArm(ctx, 0, 0, 8 - drawBack, -1, upperArm, foreArm, 1);
    }

    // Deep curved SW:L bow matching archidon_full.png / golden_archidon_full.png (~52px tip-to-tip)
    const gripX = 18;
    const gripY = -1;
    const tipX = 6.5 - flex;
    const tipY = 26 - flex * 0.25;
    ctx.strokeStyle = bowStroke;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(tipX, gripY - tipY);
    ctx.quadraticCurveTo(gripX + 3.4, gripY - tipY * 0.48, gripX, gripY);
    ctx.quadraticCurveTo(gripX + 3.4, gripY + tipY * 0.48, tipX, gripY + tipY);
    ctx.stroke();

    if (isGoldUnit || u.weaponTier >= 2 || visualSkin !== 'classic') {
      ctx.strokeStyle = isGoldUnit ? '#ffd933' : visualSkin === 'classic' ? '#e5b92e' : accentColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(tipX + 4.0, gripY - tipY * 0.66);
      ctx.quadraticCurveTo(gripX + 2.0, gripY - tipY * 0.32, gripX, gripY);
      ctx.quadraticCurveTo(gripX + 2.0, gripY + tipY * 0.32, tipX + 4.0, gripY + tipY * 0.66);
      ctx.stroke();
    }

    // Bowstring pulled into crisp V (vibrates audibly/visually during release twang!)
    const stringMidX = isStringTwang
      ? tipX + Math.sin(ap * 115) * 2.8
      : isReachingQuiver
      ? tipX
      : 8 - drawBack;
    void time;
    ctx.strokeStyle = '#1c1c1c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tipX, gripY - tipY);
    ctx.lineTo(stringMidX, gripY);
    ctx.lineTo(tipX, gripY + tipY);
    ctx.stroke();

    // Drawn arrow (disappears on release at ap >= 0.44 and reappears once nocked!)
    const arrowLoaded = (u.isUserControlled && rawNockRem <= 0) || (!u.isUserControlled && (ap < 0.44 || ap > 0.9));
    if (arrowLoaded) {
      const isFireArrow = u.weaponTier >= 3 || isGoldUnit || visualSkin === 'lava' || visualSkin === 'pyroblaze';
      const ax0 = 7 - drawBack;
      const ax1 = 36 - drawBack * 0.55;
      ctx.strokeStyle = arrowCol;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(ax0, -1);
      ctx.lineTo(ax1, -1);
      ctx.stroke();
      ctx.fillStyle = arrowCol;
      ctx.beginPath();
      ctx.moveTo(ax1 - 2, -4.4);
      ctx.lineTo(ax1 + 7, -1);
      ctx.lineTo(ax1 - 2, 2.4);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(ax0 - 3, -3.5);
      ctx.lineTo(ax0 + 2, -1);
      ctx.lineTo(ax0 - 3, 1.5);
      ctx.lineTo(ax0 - 1, -1);
      ctx.closePath();
      ctx.fill();
      if (isFireArrow && drawBack > 2.5) {
        ctx.fillStyle = '#ff6b14';
        ctx.beginPath();
        ctx.arc(ax1 + 2, -1, 5.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff04d';
        ctx.beginPath();
        ctx.arc(ax1 + 2, -1, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }
}

export function drawSpeartonArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const {
    u, visualSkin, sx, sy, headX, headY, swingAngle, walkCycle,
    gearColor, accentColor, isGoldUnit, isHeadbutt, hbP,
    spearThrowActive, ucSaluteP, time, upperArm, foreArm,
  } = args;
  const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
  // Monotonic 0..1 spearThrowAnim (launch at 0.52)
  const safeThrowP = spearThrowActive ? clamp(u.spearThrowAnim || 0, 0, 1) : 0;
  // Halt spear-against-shield clang flourish
  const haltP = (u.haltClangTimer || 0) > 0 ? clamp(1 - (u.haltClangTimer || 0) / 0.25, 0, 1) : 0;
  const haltTap = haltP > 0 ? Math.sin(haltP * Math.PI) : 0;
  // Shield recoil kick when deflecting an arrow/strike
  const recoilP = (u.shieldRecoilTimer || 0) > 0 ? clamp((u.shieldRecoilTimer || 0) / 0.16, 0, 1) : 0;
  const recoilX = -5.2 * recoilP;

  // Distinguish all 9 canonical SW:L Spearton action states:
  const isWalking = u.state === 'move';
  const moveSpd = u.effectiveMoveSpeed ?? u.moveSpeed;
  const isRunning = isWalking && !u.isBlocking && !isHeadbutt && !spearThrowActive && moveSpd > 96;
  const isBlockWalking = isWalking && u.isBlocking && !isHeadbutt && !spearThrowActive;
  const isBlockAttacking = u.isBlocking && u.state === 'attack' && !isHeadbutt && !spearThrowActive;
  const isNormalAttacking = !u.isBlocking && u.state === 'attack' && !isHeadbutt && !spearThrowActive;
  const isThrusting = u.state === 'attack' && !isHeadbutt && !spearThrowActive;
  const shieldRollActive = u.state === 'idle' && u.idleFlourish === 'shield_roll' && !u.isBlocking;
  const rollCycle = shieldRollActive ? Math.sin(time * 3.8 + u.id) * 0.5 + 0.5 : 0;

  // Smooth Overhead High Shield Raise (高舉盾 / Testudo) blend 0..1
  const overheadBlend =
    u.isBlocking && !isHeadbutt && !spearThrowActive && !isBlockAttacking
      ? clamp(
          u.overheadBlockBlend ??
            (u.isOverheadBlock || (!u.isUserControlled && u.state !== 'move' && u.id % 3 === 1) ? 1 : 0),
          0,
          1
        )
      : 0;

  // ---- 1. SPEAR THRUST / BLOCK-JAB KINEMATICS ----
  let jab = 0;
  let thrustTilt = 0;
  let thrustHandYOff = 0;
  const isLowLunge = isNormalAttacking && u.attackVariant === 1;
  if (isThrusting && u.hasSpear) {
    if (isBlockAttacking) {
      // Tight, disciplined over-the-shield jab while keeping Shield Wall locked!
      if (ap < 0.28) {
        const t = smoothstep(ap / 0.28);
        jab = -6.5 * t;
        thrustTilt = -0.06 * t;
        thrustHandYOff = -1.5 * t;
      } else if (ap < 0.52) {
        const t = (ap - 0.28) / 0.24;
        jab = -6.5 + 24.5 * (t * t);
        thrustTilt = -0.06 + 0.12 * t;
        thrustHandYOff = -1.5 + 1.5 * t;
      } else {
        const t = smoothstep((ap - 0.52) / 0.48);
        jab = 18.0 * (1 - t);
        thrustTilt = 0.06 * (1 - t);
      }
    } else if (isLowLunge) {
      // Variant 1: Underhand hip-level rising power thrust
      if (ap < 0.28) {
        const t = smoothstep(ap / 0.28);
        jab = -11.0 * t;
        thrustTilt = -0.22 * t;
        thrustHandYOff = 9.5 * t;
      } else if (ap < 0.50) {
        const t = (ap - 0.28) / 0.22;
        jab = -11.0 + 34.5 * (t * t);
        thrustTilt = -0.22 + 0.24 * t;
        thrustHandYOff = 9.5 - 6.5 * t;
      } else {
        const t = smoothstep((ap - 0.50) / 0.50);
        jab = 23.5 * (1 - t);
        thrustTilt = 0.02 * (1 - t);
        thrustHandYOff = 3.0 * (1 - t);
      }
    } else {
      // Variant 0: Classic SW:L overhand high Spartan spear thrust
      if (ap < 0.28) {
        const t = smoothstep(ap / 0.28);
        jab = -10.5 * t;
        thrustTilt = -0.16 * t;
        thrustHandYOff = -3.0 * t;
      } else if (ap < 0.50) {
        const t = (ap - 0.28) / 0.22;
        jab = -10.5 + 33.5 * (t * t);
        thrustTilt = -0.16 + 0.22 * t;
        thrustHandYOff = -3.0 + 2.5 * t;
      } else {
        const t = smoothstep((ap - 0.50) / 0.50);
        jab = 23.0 * (1 - t);
        thrustTilt = 0.06 * (1 - t);
        thrustHandYOff = -0.5 * (1 - t);
      }
    }
  }

  // ---- 2. SHIELD POSITION, ROTATION & SHIELD-ARM IK ----
  const sh = u.isBlocking ? 39 : 40;
  let shieldX: number;
  let shieldY: number;
  let shieldRot = 0;

  if (shieldRollActive) {
    shieldX = sx + 10 + rollCycle * 18;
    shieldY = -sh * 0.5;
    shieldRot = rollCycle * Math.PI * 2;
  } else if (isHeadbutt) {
    // Headbutt: pull shield sharply back & low behind hip to expose Corinthian helmet ram!
    const flare =
      hbP < 0.26
        ? smoothstep(hbP / 0.26)
        : hbP < 0.54
        ? 1.0
        : 1.0 - smoothstep((hbP - 0.54) / 0.46);
    shieldX = sx + 4 - flare * 13 + recoilX;
    shieldY = sy + 11 + flare * 6;
    shieldRot = -flare * 0.34;
  } else if (spearThrowActive) {
    // Spear Throw: counterweight shield pulls back during windup, snaps steady on release!
    const pull =
      safeThrowP < 0.44
        ? smoothstep(safeThrowP / 0.44)
        : safeThrowP < 0.62
        ? 1 - (safeThrowP - 0.44) / 0.18
        : 0;
    shieldX = sx + 5 - pull * 9 + recoilX;
    shieldY = sy + 11 + pull * 4;
    shieldRot = -pull * 0.22;
  } else if (u.isBlocking) {
    // Shield Wall (防禦), Overhead Raise (高舉盾), Walk-While-Defending (防禦時行走), Attack-While-Defending (防禦時攻擊)
    const blockStepBob = isBlockWalking ? Math.abs(walkCycle) * 1.8 : 0;
    const blockAtkBrace = isBlockAttacking ? Math.sin(ap * Math.PI) * 1.6 : 0;
    const wallX = sx + 16.5 - blockAtkBrace + recoilX;
    const wallY = sy + 4.5 + blockStepBob;
    const roofX = headX + 3.5 + recoilX * 0.5;
    const roofY = headY - 17.5 + blockStepBob * 0.5;
    shieldX = wallX + (roofX - wallX) * overheadBlend;
    shieldY = wallY + (roofY - wallY) * overheadBlend;
    shieldRot = (isBlockWalking ? 0.06 : 0) * (1 - overheadBlend) + -0.82 * overheadBlend;
  } else if (isNormalAttacking) {
    // Open shoulder slightly to the flank during full spear thrust / kopis slash
    const open = Math.sin(ap * Math.PI);
    shieldX = sx + 4 - open * 6.5 + recoilX;
    shieldY = sy + 11 + open * 2.5;
    shieldRot = -open * 0.14;
  } else if (isRunning) {
    // Running / Charging: shield angled forward-low on the leading side with rhythmic sprint pump
    shieldX = sx + 8.5 + walkCycle * 2.4 + recoilX;
    shieldY = sy + 10.5 + Math.abs(walkCycle) * 1.6;
    shieldRot = 0.16 + walkCycle * 0.06;
  } else {
    // Disciplined upright Walk / Idle guard
    shieldX = sx + 4.5 + walkCycle * 0.9 + recoilX;
    shieldY = sy + 11.0 + Math.abs(walkCycle) * 0.8;
    shieldRot = walkCycle * 0.03;
  }

  // Shield-gripping back arm
  if (shieldRollActive) {
    const relaxHandX = sx + 5 + Math.sin(rollCycle * Math.PI) * 5;
    const relaxHandY = sy + 18;
    drawIKArm(ctx, sx - 2, sy + 3, relaxHandX, relaxHandY, upperArm, foreArm, 1);
  } else if (overheadBlend > 0.35) {
    // Arm reaches up overhead to brace the underside of the high-raised shield!
    drawIKArm(ctx, sx - 2, sy + 2, shieldX - 2, shieldY + 6, upperArm, foreArm, -1);
  } else {
    drawIKArm(ctx, sx - 2, sy + 3, shieldX - 3, shieldY, upperArm, foreArm, 1);
  }

  // ---- 3. WEAPON ARM (SPEAR THROW / SPEAR / GREEK KOPIS) ----
  ctx.save();
  ctx.translate(sx, sy + 2);

  if (spearThrowActive) {
    // 1:1 SW:L Olympic Javelin Spear Throw (0..0.44 deep cock-back -> 0.44..0.58 explosive hurl -> 0.58..1.0 Kopis draw)
    let handX: number;
    let handY: number;
    let spearAngle: number;
    if (safeThrowP < 0.44) {
      const t = smoothstep(safeThrowP / 0.44);
      handX = 15 - 30 * t;
      handY = 1 - 16 * t;
      spearAngle = Math.PI * 0.44 * t;
    } else if (safeThrowP < 0.58) {
      const t = (safeThrowP - 0.44) / 0.14;
      handX = -15 + 37 * t;
      handY = -15 + 10 * t;
      spearAngle = Math.PI * 0.44 + Math.PI * 0.09 * t;
    } else {
      // Follow-through arm sweeps forward-down toward hip to draw the Kopis
      const t = smoothstep((safeThrowP - 0.58) / 0.42);
      handX = 22 - 14 * t;
      handY = -5 + 17 * t;
      spearAngle = Math.PI * 0.53;
    }
    drawIKArm(ctx, 0, 0, handX, handY, upperArm, foreArm, -1);
    if (u.hasSpear && safeThrowP < 0.52) {
      drawSpeartonSpearWeapon(ctx, u, visualSkin, handX, handY, spearAngle, isGoldUnit, accentColor);
    }
    // Crisp air-snap release streak at launch moment
    if (safeThrowP >= 0.48 && safeThrowP <= 0.64) {
      const st = (safeThrowP - 0.48) / 0.16;
      ctx.strokeStyle = isGoldUnit
        ? `rgba(255, 232, 110, ${Math.max(0, 0.85 - st * 0.85)})`
        : `rgba(255, 255, 255, ${Math.max(0, 0.72 - st * 0.72)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(14 + st * 12, -8);
      ctx.lineTo(44 + st * 22, -12);
      ctx.stroke();
    }
  } else if (u.hasSpear) {
    let handX: number;
    let handY: number;
    let spearRot: number;
    let elbowBend: 1 | -1 = 1;

    if (isHeadbutt) {
      // Headbutt: spear arm sweeps backward-low behind hip to clear helmet & add ram momentum!
      const flare =
        hbP < 0.26
          ? smoothstep(hbP / 0.26)
          : hbP < 0.54
          ? 1.0
          : 1.0 - smoothstep((hbP - 0.54) / 0.46);
      handX = 15 - flare * 23;
      handY = 4 + flare * 8;
      spearRot = -0.32 - flare * 0.42;
      elbowBend = 1;
    } else if (isThrusting) {
      // Attacking (Normal 2-variant OR Attack-While-Blocking over the shield rim!)
      handX = (isBlockAttacking ? 15 : 17) + jab;
      handY = (isBlockAttacking ? -8.5 : -5) + thrustHandYOff;
      spearRot = Math.PI * 0.48 + thrustTilt;
      elbowBend = isLowLunge ? 1 : -1;
    } else if (u.isBlocking) {
      // Shield Wall / Walk-While-Defending / High Shield Raise:
      // Braced high-overhand over the shield rim (or lowered ready when shield is raised overhead)
      const stepBob = isBlockWalking ? walkCycle * 1.4 : 0;
      handX = 13.5 - overheadBlend * 2.5 + stepBob * 0.5;
      handY = -7.5 + overheadBlend * 9.5 + Math.abs(stepBob) * 0.6;
      spearRot = Math.PI * 0.46 * (1 - overheadBlend) + 0.16 * overheadBlend + (isBlockWalking ? walkCycle * 0.04 : 0);
      elbowBend = overheadBlend > 0.4 ? 1 : -1;
    } else if (isRunning) {
      // Running / Charging: athletic couched/diagonal-forward spear carry!
      handX = 14.5 - walkCycle * 3.8;
      handY = 6.0 + Math.abs(walkCycle) * 1.8;
      spearRot = 0.58 + walkCycle * 0.08;
      elbowBend = 1;
    } else {
      // Disciplined SW:L Walk & Idle: DEAD VERTICAL spear (0 rad ± 0.03 cadence)!
      handX = 16.5 - haltTap * 5.2;
      handY = 4.0 - ucSaluteP * 11 - haltTap * 2 + walkCycle * 1.1;
      spearRot = walkCycle * 0.035 - haltTap * 0.18;
      elbowBend = 1;
    }

    drawIKArm(ctx, 0, 0, handX, handY, upperArm, foreArm, elbowBend);
    drawSpeartonSpearWeapon(ctx, u, visualSkin, handX, handY, spearRot, isGoldUnit, accentColor);

    if (isThrusting && ap >= 0.30 && ap <= 0.56) {
      ctx.strokeStyle = isGoldUnit ? 'rgba(255, 232, 110, 0.85)' : 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = isBlockAttacking ? 2.2 : 2.8;
      ctx.beginPath();
      ctx.moveTo(26 + jab * 0.45, handY);
      ctx.lineTo((isBlockAttacking ? 48 : 56) + jab, handY);
      ctx.stroke();
    }
    // Halt spear-against-shield clang glint
    if (haltP > 0.25 && haltP < 0.78) {
      ctx.strokeStyle = '#fff3a8';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.4;
        ctx.beginPath();
        ctx.moveTo(11 + Math.cos(a) * 3, 2 + Math.sin(a) * 3);
        ctx.lineTo(11 + Math.cos(a) * 9, 2 + Math.sin(a) * 9);
        ctx.stroke();
      }
    }
  } else {
    // CURVED GREEK KOPIS SHORT-SWORD (post-throw) — full support for all 9 actions!
    let kopisRot: number;
    let khX = 15 - haltTap * 3.5;
    let khY = 2 - haltTap * 1.5;
    if (isHeadbutt) {
      const flare =
        hbP < 0.26 ? smoothstep(hbP / 0.26) : hbP < 0.54 ? 1.0 : 1.0 - smoothstep((hbP - 0.54) / 0.46);
      kopisRot = 0.85 * flare;
      khX = 14 - flare * 18;
      khY = 3 + flare * 8;
    } else if (isBlockAttacking) {
      // Quick, tight slash from behind the shield wall!
      const slash = ap < 0.30 ? -0.85 * smoothstep(ap / 0.30) : ap < 0.56 ? -0.85 + 1.45 * ((ap - 0.30) / 0.26) : 0.60 * (1 - smoothstep((ap - 0.56) / 0.44));
      kopisRot = slash;
      khX = 16;
      khY = -3;
    } else if (isThrusting) {
      kopisRot = swingAngle;
    } else if (u.isBlocking) {
      kopisRot = -0.52 + (isBlockWalking ? walkCycle * 0.06 : 0);
      khX = 14;
      khY = -2;
    } else if (isRunning) {
      kopisRot = 0.42 + walkCycle * 0.18;
      khX = 14 - walkCycle * 3.2;
      khY = 5;
    } else {
      kopisRot = 0.18 - ucSaluteP * 0.75 - haltTap * 0.28 + walkCycle * 0.12;
    }
    ctx.rotate(kopisRot);
    drawIKArm(ctx, 0, 0, khX, khY, upperArm, foreArm, 1);
    drawGreekKopisSword(ctx, visualSkin, isGoldUnit, accentColor);
    if (isThrusting && ap >= 0.30 && ap <= 0.66) {
      ctx.strokeStyle = isGoldUnit ? 'rgba(255, 224, 96, 0.84)' : 'rgba(255, 250, 220, 0.72)';
      ctx.lineWidth = isBlockAttacking ? 3.0 : 3.8;
      ctx.beginPath();
      ctx.arc(13, 1, isBlockAttacking ? 22 : 26, -1.25, 0.48);
      ctx.stroke();
    }
    if (haltP > 0.25 && haltP < 0.78) {
      ctx.strokeStyle = '#fff3a8';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.4;
        ctx.beginPath();
        ctx.moveTo(10 + Math.cos(a) * 3, 1 + Math.sin(a) * 3);
        ctx.lineTo(10 + Math.cos(a) * 8.5, 1 + Math.sin(a) * 8.5);
        ctx.stroke();
      }
    }
  }
  ctx.restore();

  // ---- 4. HEADBUTT CORINTHIAN HELMET IMPACT SHOCK-ARC & SPARKS ----
  if (isHeadbutt && hbP >= 0.34 && hbP <= 0.68) {
    const ht = (hbP - 0.34) / 0.34;
    const alpha = Math.max(0, 0.94 - ht * 0.94);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 234, 132, ${alpha})`;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(headX + 12 + ht * 10, headY + 1, 10 + ht * 10, -0.9, 0.9);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 255, 235, ${alpha * 0.85})`;
    ctx.lineWidth = 2.0;
    for (let i = -1; i <= 1; i++) {
      const a = i * 0.42;
      ctx.beginPath();
      ctx.moveTo(headX + 13 + Math.cos(a) * (6 + ht * 5), headY + 1 + Math.sin(a) * (6 + ht * 5));
      ctx.lineTo(headX + 13 + Math.cos(a) * (15 + ht * 11), headY + 1 + Math.sin(a) * (15 + ht * 11));
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- 5. ICONIC HOPLITE SHIELD + OVERHEAD TESTUDO + DEFLECT SPARKS + STUCK ARROWS ----
  ctx.save();
  ctx.translate(shieldX, shieldY);
  if (shieldRot !== 0) ctx.rotate(shieldRot);

  const skinShieldUrl = visualSkin !== 'classic' ? ASSETS.skinSpShields[visualSkin] : undefined;
  const shieldImg =
    u.type === 'golden_spearton'
      ? getLoadedImage(ASSETS.equip.goldSpeartonShield)
      : skinShieldUrl
      ? getLoadedImage(skinShieldUrl)
      : visualSkin === 'classic' && (u.shieldTier ?? u.armorTier) >= 1
      ? getLoadedImage(ASSETS.equip.speartonShield)
      : null;

  if (shieldImg) {
    const aspect = shieldImg.naturalWidth / shieldImg.naturalHeight;
    const sw = clamp(sh * aspect, 29, 38);
    ctx.drawImage(shieldImg, -sw * 0.5, -sh * 0.5, sw, sh);
  } else {
    drawCustomSkinShield(ctx, u, visualSkin, 0, 0, gearColor, accentColor, isGoldUnit);
  }

  // Shield deflect spark burst when arrow/strike bounces off shield
  if (recoilP > 0.35) {
    ctx.strokeStyle = '#fff5b8';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = -0.9 + i * 0.6;
      ctx.beginPath();
      ctx.moveTo(8, -2);
      ctx.lineTo(8 + Math.cos(a) * 11, -2 + Math.sin(a) * 11);
      ctx.stroke();
    }
  }

  // Attach shield-stuck arrows directly onto shield surface
  for (let i = 0; i < u.stuckArrows.length; i++) {
    const sa = u.stuckArrows[i];
    if (!sa.onShield) continue;
    const sxOff = clamp(((i * 7) % 13) - 6, -9, 9);
    const syOff = clamp(((i * 11) % 21) - 10, -12, 12);
    const localAngle = u.facing === 1 ? sa.angle : Math.PI - sa.angle;
    ctx.save();
    ctx.translate(sxOff + 4, syOff);
    ctx.rotate(localAngle);
    drawSingleStuckArrow(ctx, sa.isFire, !!sa.isSpear);
    ctx.restore();
  }
  ctx.restore();
  return;
}

export function drawMericArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const { u, sx, walkCycle, ucSaluteP, time } = args;
  const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
    // MERIC: Official silver crescent-prong staff (eq_meric_staff.png) + connected sleeve + white gloved hand + green/gold `+` heal wave!
    if (u.type === 'meric') {
      const waveSin = u.state === 'attack' ? Math.sin(ap * Math.PI) : 0;
      const waveRaise = waveSin * 14 + ucSaluteP * 8;
      const waveFwd = waveSin * 6 + walkCycle * 1.4;
      const staffTilt = waveSin * 0.15 + walkCycle * 0.025;
      const mStaffImg = getLoadedImage(ASSETS.equip.mericStaff);
      const sh = 68;
      const sw = mStaffImg ? sh * (mStaffImg.naturalWidth / mStaffImg.naturalHeight) : 14.5;
      const gripRatioY = 0.49; // Shaft grip sits 49% down from top of eq_meric_staff.png (exact meric.png!)
      const orbOffsetY = -sh * (gripRatioY - 0.14);
      // Butt rests cleanly at y = 0 on idle/walk (-34.7 + 68 * 0.51 = 0.0, NEVER underground!)
      const handX = sx + 12 + waveFwd;
      const handY = -34.7 - waveRaise + Math.sin(time * 3.0) * 0.5;

      // Connecting black cleric sleeve with yellow hem trim (prevents floating detached white hand during cast!)
      const sleeveStartX = sx + 3.5;
      const sleeveStartY = -41;
      ctx.save();
      ctx.strokeStyle = '#d4d92b';
      ctx.lineWidth = 7.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sleeveStartX, sleeveStartY);
      ctx.quadraticCurveTo((sleeveStartX + handX) * 0.5 - 1, sleeveStartY + 5, handX - 1.5, handY);
      ctx.stroke();
      ctx.strokeStyle = '#09090d';
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.moveTo(sleeveStartX, sleeveStartY);
      ctx.quadraticCurveTo((sleeveStartX + handX) * 0.5 - 1, sleeveStartY + 5, handX - 1.5, handY);
      ctx.stroke();
      ctx.restore();

      if (mStaffImg) {
        ctx.save();
        ctx.translate(handX, handY);
        ctx.rotate(staffTilt);
        ctx.drawImage(mStaffImg, -sw * 0.5, -sh * gripRatioY, sw, sh);
        ctx.restore();
      }

      // Crisp white gloved hand wrapping around the staff shaft (exact meric.png!)
      ctx.save();
      ctx.fillStyle = '#f2efe9';
      ctx.strokeStyle = '#7e7b74';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(handX - 0.5, handY, 4.4, 3.4, staffTilt, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const orbX = handX + Math.sin(staffTilt) * (-orbOffsetY);
      const orbY = handY + Math.cos(staffTilt) * orbOffsetY;

      // Green & gold `+` healing cross sparkles on heal staff wave (NEVER purple necromancer ring!)
      if (u.state === 'attack' && ap >= 0.16 && ap <= 0.88) {
        const ht = (ap - 0.16) / 0.72;
        ctx.save();
        ctx.globalAlpha = Math.sin(ht * Math.PI);
        const bloom = ctx.createRadialGradient(orbX, orbY, 2, orbX, orbY, 22);
        bloom.addColorStop(0, 'rgba(255, 248, 160, 0.88)');
        bloom.addColorStop(0.5, 'rgba(82, 242, 146, 0.5)');
        bloom.addColorStop(1, 'rgba(82, 242, 146, 0)');
        ctx.fillStyle = bloom;
        ctx.beginPath();
        ctx.arc(orbX, orbY, 22, 0, Math.PI * 2);
        ctx.fill();
        drawPlusCross(ctx, orbX + 9 + ht * 10, orbY - 7 - ht * 10, 5.2, '#42f584', '#105428');
        drawPlusCross(ctx, orbX - 7 - ht * 6, orbY - 11 - ht * 8, 4.2, '#ffe44d', '#735406');
        drawPlusCross(ctx, orbX + 14 + ht * 14, orbY + 5 - ht * 6, 3.8, '#5ef59b', '#105428');
        ctx.restore();
      }
      return;
    }
}

export function drawMagikillArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const {
    u, visualSkin, sx, sy, walkCycle, gearColor,
    isSummoning, ucSaluteP, time, upperArm, foreArm,
  } = args;
  const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
  // Use monotonic 0..1 summonAnim directly (matches GameEngine.ts:2659; avoids inverted timer discontinuity!)
  const safeSummonP = isSummoning ? clamp(u.summonAnim || 0, 0, 1) : 0;
  const isMeleeWhack = !isSummoning && u.state === 'attack' && u.attackVariant === 2;

  // MAGIKILL: Classic hunched 2-hand grip, step-lift walk, Blast raise->slam, distinct Melee Whack, Summon Ritual!
  const stepLift = u.state === 'move' ? Math.max(0, walkCycle) * 3.5 : 0;
  let raise = ucSaluteP * 12 + stepLift;
  let plantX = sx + 15 + walkCycle * 4.0;
  let staffTilt = 0;
  let groundSlamRingP = 0;

  if (isSummoning) {
    // Raised-staff ritual!
    raise = Math.sin(safeSummonP * Math.PI) * 24;
    plantX = sx + 15;
  } else if (isMeleeWhack) {
    // Distinct quick close-range 5-dmg staff whack (NO Blast charge aura or ground slam shockwave!)
    if (ap < 0.32) {
      const t = smoothstep(ap / 0.32);
      plantX = sx + 15 - 5 * t;
      raise = 3 * t;
      staffTilt = -0.38 * t;
    } else if (ap < 0.56) {
      const t = (ap - 0.32) / 0.24;
      plantX = sx + 10 + 14 * t;
      raise = 3 * (1 - t);
      staffTilt = -0.38 + 1.06 * t;
    } else {
      const t = smoothstep((ap - 0.56) / 0.44);
      plantX = sx + 24 - 9 * t;
      raise = 0;
      staffTilt = 0.68 * (1 - t);
    }
  } else if (u.state === 'attack') {
    if (ap < 0.38) {
      // Phase 1: dramatic high overhead raise while orb charges!
      const t = smoothstep(ap / 0.38);
      raise = 24 * t;
      plantX = sx + 15 - 3 * t;
    } else if (ap < 0.52) {
      // Phase 2: violent FIRM GROUND SLAM straight down into y = 0!
      const t = (ap - 0.38) / 0.14;
      raise = 24 * (1 - t * t);
      plantX = sx + 12 + 8 * t;
    } else {
      // Phase 3: planted impact hold -> elder recovery
      raise = 0;
      const t = (ap - 0.52) / 0.48;
      plantX = sx + 20 - 4 * t;
      groundSlamRingP = clamp((ap - 0.48) / 0.32, 0, 1);
    }
  }

  // Classic magikill_3_full.png hunched 2-hand grip: front/upper hand HIGH near guard (sy-5), back/lower hand at chest (sy+8)!
  const upperHandX = plantX;
  const upperHandY = sy - 5 - raise;
  const lowerHandX = plantX - 1;
  const lowerHandY = sy + 8 - raise;
  drawIKArm(ctx, sx, sy + 1, upperHandX, upperHandY, upperArm, foreArm, 1);
  drawIKArm(ctx, sx - 2, sy + 4, lowerHandX, lowerHandY, upperArm, foreArm, 1);

  const staffButtY = -1 - raise; // Plants firmly at y = -1 on step contact & slams back to y = -1 on Blast!
  const staffTopX = upperHandX + 1;
  const staffTopY = staffButtY - 70;

  const castColor =
    visualSkin === 'voltaic'
      ? '#4de6ff'
      : visualSkin === 'vamp'
      ? '#35f3ff'
      : visualSkin === 'ice'
      ? '#9ceeff'
      : isSummoning
      ? '#c86bff'
      : '#ffaa24';

  // Staff rendering: ALL 9 official `ASSETS.skinMkStaffs` + spotless `ASSETS.equip.magikillStaff` for Classic Lv2-3!
  const skinStaffUrl = visualSkin !== 'classic' ? ASSETS.skinMkStaffs[visualSkin] : undefined;
  const skinStaffImg = skinStaffUrl ? getLoadedImage(skinStaffUrl) : null;
  const classicStaffImg =
    visualSkin === 'classic' && u.weaponTier >= 2 ? getLoadedImage(ASSETS.equip.magikillStaff) : null;

  const shaftCol =
    visualSkin === 'classic'
      ? u.weaponTier >= 1
        ? '#c91a1a'
        : '#0e0e0e'
      : visualSkin === 'voltaic'
      ? '#bda06d'
      : visualSkin === 'vamp'
      ? '#6e114c'
      : visualSkin === 'pyroblaze'
      ? '#1a1715'
      : visualSkin === 'lava'
      ? '#591008'
      : visualSkin === 'undead'
      ? '#dcd4bc'
      : visualSkin === 'salvage'
      ? '#7d4e21'
      : visualSkin === 'ice'
      ? '#4c58d4'
      : visualSkin === 'leaf'
      ? '#5c3c18'
      : gearColor;

  ctx.save();
  ctx.translate(upperHandX, upperHandY);
  ctx.rotate(staffTilt);
  const localTopX = 1;
  const localButtY = staffButtY - upperHandY;
  const localTopY = staffTopY - upperHandY;

  if (classicStaffImg) {
    const sh = 74;
    const sw = clamp(sh * (classicStaffImg.naturalWidth / classicStaffImg.naturalHeight), 12, 18);
    ctx.drawImage(classicStaffImg, localTopX - sw * 0.5, localButtY - sh, sw, sh);
  } else if (skinStaffImg) {
    // Draw full-length grounded lower staff pole down to y = -1, topped cleanly with the official Max Games skin staff sprite!
    ctx.strokeStyle = shaftCol;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(localTopX, localButtY);
    ctx.lineTo(localTopX, localButtY - 46);
    ctx.stroke();

    const headH = 44;
    const headW = clamp(headH * (skinStaffImg.naturalWidth / skinStaffImg.naturalHeight), 14, 24);
    ctx.drawImage(skinStaffImg, localTopX - headW * 0.5, localButtY - 74, headW, headH);
  } else {
    // Classic Lv0-1 starter Magikill staff (or loading fallback)
    ctx.strokeStyle = shaftCol;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(localTopX, localButtY);
    ctx.lineTo(localTopX, localTopY + 8);
    ctx.stroke();
    if (u.weaponTier === 0 && visualSkin === 'classic') {
      ctx.fillStyle = '#0e0e0e';
      ctx.fillRect(localTopX - 3.5, localTopY + 6, 7, 4.5);
    } else {
      ctx.fillStyle = castColor;
      ctx.beginPath();
      ctx.arc(localTopX, localTopY + 4, 5.2 + Math.sin(time * 9) * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Melee whack crisp kinetic arc (NEVER Blast orb/shockwave!)
  if (isMeleeWhack && ap >= 0.36 && ap <= 0.62) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 244, 200, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(upperHandX + 10, upperHandY - 4, 18, -0.7, 0.65);
    ctx.stroke();
    ctx.restore();
  }

  // Explosive Blast charge aura & FIRM GROUND SLAM shockwave ring!
  if (!isMeleeWhack && u.state === 'attack' && ap >= 0.08 && ap < 0.44) {
    const cT = (ap - 0.08) / 0.36;
    ctx.save();
    ctx.globalAlpha = 0.35 + cT * 0.55;
    ctx.strokeStyle = castColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(staffTopX, staffTopY + 4, 5 + cT * 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(staffTopX, staffTopY + 4, 2 + cT * 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (!isMeleeWhack && groundSlamRingP > 0 && groundSlamRingP < 1) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 0.92 - groundSlamRingP * 0.92);
    ctx.strokeStyle = castColor;
    ctx.lineWidth = 3.4 * (1 - groundSlamRingP * 0.5);
    ctx.beginPath();
    ctx.ellipse(staffTopX, -1, 8 + groundSlamRingP * 32, 3 + groundSlamRingP * 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  // Summon ritual swirling arcane crown at raised staff tip!
  if (isSummoning) {
    ctx.save();
    ctx.strokeStyle = '#d988ff';
    ctx.lineWidth = 2.4;
    ctx.globalAlpha = Math.sin(safeSummonP * Math.PI) * 0.9;
    ctx.beginPath();
    ctx.arc(staffTopX, staffTopY + 4, 11 + Math.sin(time * 16) * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  return;
}

export function drawSwordFamilyArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const {
    u, visualSkin, sx, sy, swingAngle, walkCycle,
    accentColor, ucSaluteP, time, upperArm, foreArm,
  } = args;
  // --------------------------------------------------------------------------
  // 7. SWORDWRATH / CLUBMAN / NATIVE SPEARMAN / MINION
  //    ALL 9/9 Skin Swords + ALL 4 Classic Swords + Official Minion Blade + Native Spear/Shield + Studded Club!
  // --------------------------------------------------------------------------
  const isSwordwrath = u.type === 'swordwrath' || u.type === 'elite_swordwrath';
  const isClubman = u.type === 'clubman';
  const isNative = u.type === 'native_spearman';
  const isMinion = u.type === 'minion';

  const drawClubmanClub = (hx: number, hy: number, rot: number) => {
    // Textured knobbly studded wooden club matching clubman.png (zero flat trapezoid!)
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(rot);
    ctx.fillStyle = '#5c3818';
    ctx.strokeStyle = '#241406';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-2.4, 7.5);
    ctx.quadraticCurveTo(-2.8, -4, -5.6, -15);
    ctx.quadraticCurveTo(-7.2, -23.5, -1.2, -25.8);
    ctx.quadraticCurveTo(5.8, -26.2, 6.4, -18.5);
    ctx.quadraticCurveTo(6.0, -11, 2.2, -2);
    ctx.lineTo(2.4, 7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Grip leather wrap
    ctx.strokeStyle = '#8a6236';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-2.5, 4.5);
    ctx.lineTo(2.5, 2.5);
    ctx.moveTo(-2.5, 1.0);
    ctx.lineTo(2.4, -1.0);
    ctx.stroke();

    // Woodgrain highlight along upper club face
    ctx.strokeStyle = 'rgba(214, 158, 92, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-1.0, -6);
    ctx.quadraticCurveTo(-2.5, -14, 0.2, -21);
    ctx.stroke();

    // Flint / iron studs embedded near club head (matching clubman.png silhouette!)
    ctx.fillStyle = '#d4c9b2';
    const studs = [
      { x: -3.2, y: -18.5 },
      { x: 2.2, y: -21.2 },
      { x: 3.4, y: -15.5 },
    ];
    for (const st of studs) {
      ctx.beginPath();
      ctx.arc(st.x, st.y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  const classicSwordUrl =
    isSwordwrath && visualSkin === 'classic'
      ? u.weaponTier >= 3
        ? ASSETS.equip.classicSwordT3
        : u.weaponTier === 2
        ? ASSETS.equip.classicSwordT2
        : u.weaponTier === 1
        ? ASSETS.equip.classicSwordT1
        : ASSETS.equip.classicSwordT0
      : undefined;
  const skinSwordUrl = isSwordwrath
    ? (visualSkin !== 'classic' ? ASSETS.skinSwords[visualSkin] : undefined) || classicSwordUrl
    : undefined;
  const skinSwordImg = skinSwordUrl ? getLoadedImage(skinSwordUrl) : null;
  const swordMeta: SwordSpriteMeta = (skinSwordUrl && SWORD_SPRITE_META[skinSwordUrl]) || {
    naturalAngle: 0.785,
    pivotX: 0.21,
    pivotY: 0.8,
    heightBase: 39,
  };

  const ap = u.state === 'attack' || u.state === 'leap' ? u.attackAnimProgress : 0;

  ctx.save();
  ctx.translate(sx + 1, sy + 2);

  // NATIVE SPEARMAN: official curved feather spear + vertical carry + tribal oval shield + passive block recoil!
  if (isNative) {
    const recoilP = (u.shieldRecoilTimer || 0) > 0 ? clamp((u.shieldRecoilTimer || 0) / 0.16, 0, 1) : 0;
    const recoilX = -4.8 * recoilP;
    const isThrusting = u.state === 'attack';
    let nsJab = 0;
    let thrustTilt = 0;
    if (isThrusting) {
      if (ap < 0.28) {
        const t = smoothstep(ap / 0.28);
        nsJab = -8.5 * t;
        thrustTilt = -0.1 * t;
      } else if (ap < 0.52) {
        const t = (ap - 0.28) / 0.24;
        nsJab = -8.5 + 31 * (t * t);
        thrustTilt = -0.1 + 0.14 * t;
      } else {
        const t = (ap - 0.52) / 0.48;
        nsJab = 22.5 * (1 - t);
        thrustTilt = 0.04 * (1 - t);
      }
    }

    const shieldX = (u.isBlocking ? 10 : 1) + recoilX;
    const shieldY = (u.isBlocking ? 4 : 11) + walkCycle * 0.8;
    // Shield-gripping back arm
    drawIKArm(ctx, -3, 1, shieldX - 2, shieldY, upperArm, foreArm, 1);

    // Front spear arm & official eq_native_spear.png (tip up = 0 rad!)
    const handX = isThrusting ? 16 + nsJab : u.isBlocking ? 14 : 16;
    const handY = isThrusting ? -3 : u.isBlocking ? -5 : 2 + walkCycle * 1.1;
    const spearRot = isThrusting
      ? Math.PI * 0.48 + thrustTilt
      : u.isBlocking
      ? Math.PI * 0.46
      : walkCycle * 0.035;
    drawIKArm(ctx, 0, 0, handX, handY, upperArm, foreArm, isThrusting || u.isBlocking ? -1 : 1);

    const nSpearImg = getLoadedImage(ASSETS.equip.nativeSpear);
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(spearRot);
    if (nSpearImg) {
      const nsh = 76;
      const nsw = clamp(nsh * (nSpearImg.naturalWidth / nSpearImg.naturalHeight), 9, 18);
      ctx.drawImage(nSpearImg, -nsw * 0.55, -nsh * 0.62, nsw, nsh);
    } else {
      // Fallback matching native_spearman.png (red/black shaft, 3 red-tipped feathers, curved black blade)
      ctx.strokeStyle = '#141212';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(0, 29);
      ctx.lineTo(0, -14);
      ctx.stroke();
      ctx.strokeStyle = '#b52222';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(0, -34);
      ctx.stroke();
      ctx.fillStyle = '#0e0e0e';
      ctx.beginPath();
      ctx.moveTo(-2, -33);
      ctx.quadraticCurveTo(-8, -43, 4, -50);
      ctx.quadraticCurveTo(-2, -41, 2, -33);
      ctx.closePath();
      ctx.fill();
      for (let f = 0; f < 3; f++) {
        ctx.strokeStyle = '#f2ede6';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(-1, -26 + f * 3);
        ctx.lineTo(-8, -24 + f * 5);
        ctx.stroke();
        ctx.fillStyle = '#c41d1d';
        ctx.beginPath();
        ctx.arc(-8, -24 + f * 5, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    if (isThrusting && ap >= 0.3 && ap <= 0.56) {
      ctx.strokeStyle = 'rgba(255, 245, 210, 0.68)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(26 + nsJab * 0.5, -3);
      ctx.lineTo(50 + nsJab, -3);
      ctx.stroke();
    }

    // Native grey/red tribal shield (eq_native_shield.png, drawn over torso & arm matching native_spearman.png!)
    const nShieldImg = getLoadedImage(ASSETS.equip.nativeShield);
    ctx.save();
    ctx.translate(shieldX, shieldY);
    if (nShieldImg) {
      const nsh = 40;
      const nsw = clamp(nsh * (nShieldImg.naturalWidth / nShieldImg.naturalHeight), 18, 28);
      ctx.drawImage(nShieldImg, -nsw * 0.5, -nsh * 0.5, nsw, nsh);
    } else {
      ctx.fillStyle = '#737474';
      ctx.strokeStyle = '#5c1414';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -19);
      ctx.quadraticCurveTo(13, -7, 11, 10);
      ctx.lineTo(0, 19);
      ctx.lineTo(-11, 10);
      ctx.quadraticCurveTo(-13, -7, 0, -19);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Central red diamond boss & vertical spine dots
      ctx.fillStyle = '#363636';
      for (let d = -13; d <= 13; d += 5) {
        if (Math.abs(d) < 4) continue;
        ctx.beginPath();
        ctx.arc(0, d, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#5c1414';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.2, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#737474';
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (recoilP > 0.35) {
      ctx.strokeStyle = '#fff5b8';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = -0.9 + i * 0.6;
        ctx.beginPath();
        ctx.moveTo(8, -2);
        ctx.lineTo(8 + Math.cos(a) * 10, -2 + Math.sin(a) * 10);
        ctx.stroke();
      }
    }
    ctx.restore();

    ctx.restore();
    return;
  }

  // BLOCK / PARRY STANCE (Two-handed crisp upright guard with impact recoil & deflection sparks!)
  if (u.isBlocking && !isMinion) {
    const recoilP = (u.shieldRecoilTimer || 0) > 0 ? clamp((u.shieldRecoilTimer || 0) / 0.16, 0, 1) : 0;
    const guardX = 12.5 - recoilP * 4.2;
    const guardY = 0.5 + recoilP * 1.5;
    const guardTilt = -0.10 - recoilP * 0.22;

    drawIKArm(ctx, 0, 0, guardX, guardY - 1.5, upperArm, foreArm, 1);
    drawIKArm(ctx, -2, 1.5, guardX - 1.0, guardY + 3.2, upperArm, foreArm, 1);

    if (isClubman) {
      drawClubmanClub(guardX, guardY, 0.14 + guardTilt);
    } else if (skinSwordImg) {
      const sh = swordMeta.heightBase + u.weaponTier * 1.4;
      const sw = sh * (skinSwordImg.naturalWidth / skinSwordImg.naturalHeight);
      ctx.save();
      ctx.translate(guardX, guardY);
      ctx.rotate(-swordMeta.naturalAngle + guardTilt);
      ctx.drawImage(skinSwordImg, -sw * swordMeta.pivotX, -sh * swordMeta.pivotY, sw, sh);
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(guardX, guardY);
      ctx.rotate(guardTilt);
      ctx.strokeStyle = '#140f08';
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.moveTo(0, 7);
      ctx.lineTo(0, -25);
      ctx.stroke();
      ctx.strokeStyle = visualSkin === 'classic' ? '#e0e6ed' : accentColor;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(0, -24);
      ctx.stroke();
      ctx.fillStyle = '#c99b18';
      ctx.fillRect(-5, 0, 10, 3.4);
      ctx.restore();
    }

    // Crisp metallic parry arc + deflection sparks on hit
    ctx.strokeStyle = recoilP > 0.25 ? 'rgba(255, 250, 180, 0.95)' : 'rgba(255, 248, 200, 0.65)';
    ctx.lineWidth = recoilP > 0.25 ? 2.8 : 1.8;
    ctx.beginPath();
    ctx.arc(guardX + 2.5, guardY - 8, 12.5, -0.88, 0.88);
    ctx.stroke();
    if (recoilP > 0.3) {
      ctx.strokeStyle = '#fff8bd';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = -0.85 + i * 0.55;
        ctx.beginPath();
        ctx.moveTo(guardX + 4, guardY - 8);
        ctx.lineTo(guardX + 4 + Math.cos(a) * 11, guardY - 8 + Math.sin(a) * 11);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  // Counterbalance back arm (Clubman keeps slight tucked back brace matching clubman.png)
  if (!isClubman) {
    const backX =
      u.state === 'move'
        ? -10 - walkCycle * 5.5
        : u.state === 'attack'
        ? -9 - Math.sin(ap * Math.PI) * 5
        : -7;
    const backY = u.state === 'move' ? 8 - walkCycle * 2 : u.state === 'attack' ? 4 : 11;
    drawIKArm(ctx, -2, 1, backX, backY, upperArm, foreArm, 1);
  } else {
    drawIKArm(ctx, -2, 1, -4 - walkCycle * 2, 12, upperArm, foreArm, 1);
  }

  // Swordwrath / Clubman / Minion desired blade angle (relative to straight-up = 0, clockwise positive!)
  const flourish = u.idleFlourish as string | undefined;
  const isInspecting = u.state === 'idle' && flourish === 'inspect';
  const isWristSpin = u.state === 'idle' && flourish === 'wrist_spin';
  const isArmShake = u.state === 'idle' && flourish === 'arm_shake';
  let desiredBladeAngle = isClubman
    ? 0.88 + Math.sin(u.animTime * 3.1 + u.id) * 0.04
    : 0.72 - ucSaluteP * 0.92 + Math.sin(u.animTime * 3.1 + u.id) * 0.035;
  let armRot = isClubman ? 0.56 : 0.16 - ucSaluteP * 0.88;
  let isUpwardSlash = false;

  if (isInspecting) {
    const tilt = Math.sin(time * 3.2 + u.id) * 0.24;
    desiredBladeAngle = -0.1 + tilt;
    armRot = -0.55 + tilt * 0.5;
  } else if (isWristSpin) {
    // Authentic SW:L Swordwrath wrist-spin flourish!
    armRot = -0.18 + Math.sin(time * 3.5 + u.id) * 0.1;
    desiredBladeAngle = (time * 9.5 + u.id) % (Math.PI * 2);
  } else if (isArmShake) {
    // Authentic SW:L Swordwrath sword-arm tension shake!
    const shVib = Math.sin(time * 26 + u.id) * 0.18;
    armRot = 0.28 + Math.sin(time * 6 + u.id) * 0.14;
    desiredBladeAngle = 0.95 + shVib;
  } else if (u.state === 'leap') {
    // 1:1 SW:L Swordwrath Leap Slam: high 2-hand overhead windup -> explosive dive slam -> crouched absorb
    if (ap < 0.48) {
      const t = smoothstep(ap / 0.48);
      armRot = 0.16 - 2.44 * t;
      desiredBladeAngle = armRot + 0.56 - 0.24 * t;
    } else if (ap < 0.80) {
      const t = (ap - 0.48) / 0.32;
      const snap = t * t;
      armRot = -2.28 + 3.76 * snap;
      desiredBladeAngle = armRot + 0.32 + 0.74 * snap;
    } else {
      const t = smoothstep((ap - 0.80) / 0.20);
      armRot = 1.48 - 1.32 * t;
      desiredBladeAngle = armRot + 1.06 - 0.50 * t;
    }
  } else if (u.state === 'attack') {
    if (isMinion) {
      // 3 distinct frantic erratic Minion hack variants!
      const mv = u.attackVariant % 3;
      if (mv === 1) {
        isUpwardSlash = true;
        armRot =
          ap < 0.3
            ? 1.05 * (ap / 0.3)
            : ap < 0.58
            ? 1.05 - 2.6 * ((ap - 0.3) / 0.28)
            : -1.55 * (1 - (ap - 0.58) / 0.42);
        desiredBladeAngle = armRot + 0.78 - (ap >= 0.3 && ap <= 0.6 ? 0.22 : 0);
      } else if (mv === 2) {
        armRot =
          ap < 0.26
            ? -1.45 * (ap / 0.26)
            : ap < 0.54
            ? -1.45 + 2.7 * ((ap - 0.26) / 0.28)
            : 1.25 * (1 - (ap - 0.54) / 0.46);
        desiredBladeAngle = armRot + 0.88;
      } else {
        armRot =
          ap < 0.28
            ? -1.95 * (ap / 0.28)
            : ap < 0.56
            ? -1.95 + 3.4 * ((ap - 0.28) / 0.28)
            : 1.45 * (1 - (ap - 0.56) / 0.44);
        desiredBladeAngle = armRot + 0.78 + (ap >= 0.28 && ap <= 0.6 ? 0.24 : 0);
      }
    } else if (u.attackVariant === 1) {
      // Combo Hit 2: Fast Low-to-High Rising Uppercut Slash!
      isUpwardSlash = true;
      if (ap < 0.28) {
        const t = smoothstep(ap / 0.28);
        armRot = 0.16 + 0.98 * t;
        desiredBladeAngle = armRot + 0.58 + 0.32 * t;
      } else if (ap < 0.56) {
        const t = (ap - 0.28) / 0.28;
        const whip = Math.min(1, t * 1.15);
        armRot = 1.14 - 2.72 * whip;
        desiredBladeAngle = armRot + 0.90 - 0.62 * whip;
      } else {
        const t = smoothstep((ap - 0.56) / 0.44);
        armRot = -1.58 + 1.74 * t;
        desiredBladeAngle = armRot + 0.28 + 0.28 * t;
      }
    } else if (u.attackVariant === 2) {
      // Combo Hit 3: Deep Backswing -> Lunging Heavy Horizontal/Diagonal Cleave!
      if (ap < 0.30) {
        const t = smoothstep(ap / 0.30);
        armRot = 0.16 - 1.92 * t;
        desiredBladeAngle = armRot + 0.56 - 0.32 * t;
      } else if (ap < 0.58) {
        const t = (ap - 0.30) / 0.28;
        const snap = Math.min(1, t * 1.18);
        armRot = -1.76 + 3.18 * snap;
        desiredBladeAngle = armRot + 0.24 + 0.84 * snap;
      } else {
        const t = smoothstep((ap - 0.58) / 0.42);
        armRot = 1.42 - 1.26 * t;
        desiredBladeAngle = armRot + 1.08 - 0.52 * t;
      }
    } else {
      // Combo Hit 1: Crisp Overhead Downward Chop with athletic wrist snap!
      if (ap < 0.28) {
        const t = smoothstep(ap / 0.28);
        armRot = 0.16 - 2.18 * t;
        desiredBladeAngle = armRot + 0.56 - 0.28 * t;
      } else if (ap < 0.56) {
        const t = (ap - 0.28) / 0.28;
        const snap = Math.min(1, t * 1.18);
        armRot = -2.02 + 3.28 * snap;
        desiredBladeAngle = armRot + 0.28 + 0.74 * snap;
      } else {
        const t = smoothstep((ap - 0.56) / 0.44);
        armRot = 1.26 - 1.10 * t;
        desiredBladeAngle = armRot + 1.02 - 0.46 * t;
      }
    }
  } else if (u.state === 'move') {
    if (isClubman) {
      // Clubman walks with low-forward diagonal club carry (matching clubman.png!)
      armRot = 0.56 + walkCycle * 0.14;
      desiredBladeAngle = 0.92 + walkCycle * 0.12;
    } else if (isMinion) {
      // Swept cleanly back-low behind hip (never poking horizontally forward!)
      armRot = 0.78 + walkCycle * 0.22;
      desiredBladeAngle = 2.02 + walkCycle * 0.22;
    } else {
      // 1:1 SW:L Crouched Assassin Sprint: sword swept cleanly back-low behind hip with springy stride!
      armRot = 1.08 + walkCycle * 0.24;
      desiredBladeAngle = 2.34 + walkCycle * 0.20;
    }
  }

  // ---- SINGLE CRISP TAPERED CRESCENT MOTION SMEAR IN SHOULDER-SPACE (OUTSIDE arm rotation!) ----
  if (
    (isSwordwrath && ((u.state === 'attack' && ap >= 0.31 && ap <= 0.66) || (u.state === 'leap' && ap >= 0.52 && ap <= 0.88))) ||
    (isMinion && u.state === 'attack' && ap >= 0.3 && ap <= 0.65) ||
    (isClubman && u.state === 'attack' && ap >= 0.31 && ap <= 0.64)
  ) {
    const smearR = isMinion ? 29 : isClubman ? 31 : 39 + u.weaponTier * 2.2;
    const leadAngle = desiredBladeAngle - Math.PI / 2;
    const sweepSpan = u.state === 'leap' ? 1.55 : isMinion ? 1.12 : 1.18;
    const trailAngle = isUpwardSlash ? leadAngle + sweepSpan : leadAngle - sweepSpan;
    const smearColor = isMinion
      ? 'rgba(220, 226, 236, 0.62)'
      : isClubman
      ? 'rgba(215, 185, 138, 0.45)'
      : u.state === 'leap'
      ? 'rgba(255, 232, 76, 0.88)'
      : visualSkin === 'vamp'
      ? 'rgba(53, 243, 255, 0.82)'
      : visualSkin === 'voltaic'
      ? 'rgba(77, 230, 255, 0.85)'
      : visualSkin === 'pyroblaze' || visualSkin === 'lava'
      ? 'rgba(255, 134, 28, 0.84)'
      : u.rageTimer > 0
      ? 'rgba(255, 48, 28, 0.85)'
      : u.weaponTier >= 3
      ? 'rgba(255, 224, 96, 0.8)'
      : 'rgba(255, 252, 236, 0.72)';

    drawTaperedCrescentSmear(ctx, 4, 1, smearR, smearR * 0.56, trailAngle, leadAngle, !isUpwardSlash, smearColor);
  }

  // Rotate arm & weapon cleanly
  ctx.save();
  ctx.rotate(armRot);
  // Two-handed grip on Clubman attacks, Minion attacks, & Swordwrath Leap Slam!
  if ((isClubman && u.state === 'attack') || (isMinion && u.state === 'attack') || (u.state === 'leap' && ap < 0.85)) {
    drawIKArm(ctx, -2, 2, 14, 5.5, upperArm, foreArm, 1);
  }
  const grip = drawIKArm(ctx, 0, 0, 15.5, 3.5, upperArm, foreArm, 1);

  if (isClubman) {
    drawClubmanClub(grip.ex, grip.ey, desiredBladeAngle - armRot);
  } else if (isMinion) {
    // OFFICIAL MINION BLADE (`eq_minion_blade.png`, NEVER Swordwrath broadsword!)
    const mbImg = getLoadedImage(ASSETS.equip.minionBlade);
    if (mbImg) {
      const mh = 34;
      const mw = mh * (mbImg.naturalWidth / mbImg.naturalHeight);
      ctx.save();
      ctx.translate(grip.ex, grip.ey);
      ctx.rotate(desiredBladeAngle - armRot - 0.785);
      ctx.drawImage(mbImg, -mw * 0.16, -mh * 0.84, mw, mh);
      ctx.restore();
    } else {
      ctx.strokeStyle = '#8a6220';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(10, 8);
      ctx.lineTo(17, 2);
      ctx.stroke();
      ctx.fillStyle = '#c4c7cc';
      ctx.beginPath();
      ctx.moveTo(16, 2);
      ctx.lineTo(36, -18);
      ctx.lineTo(32, -6);
      ctx.lineTo(18, 4);
      ctx.closePath();
      ctx.fill();
    }
  } else if (skinSwordImg) {
    // 100% OFFICIAL SWORD PNGs (ALL 9/9 Skins + Classic Lv0/1/2/3 calibrated cleanly via SWORD_SPRITE_META!)
    const sh = swordMeta.heightBase + (visualSkin === 'classic' ? 0 : u.weaponTier * 1.4);
    const sw = sh * (skinSwordImg.naturalWidth / skinSwordImg.naturalHeight);
    ctx.save();
    ctx.translate(grip.ex, grip.ey);
    ctx.rotate(desiredBladeAngle - armRot - swordMeta.naturalAngle);
    ctx.drawImage(skinSwordImg, -sw * swordMeta.pivotX, -sh * swordMeta.pivotY, sw, sh);
    // Subtle metallic gleam during sword inspect flourish
    if (isInspecting && Math.sin(time * 5 + u.id) > 0.6) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(4, -sh * 0.45, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else {
    // Loading fallback only
    const bladeLen = 24 + u.weaponTier * 2.5;
    ctx.strokeStyle = '#c99b18';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(12, 1);
    ctx.lineTo(19, 6);
    ctx.stroke();
    ctx.fillStyle = u.weaponTier >= 3 ? '#e5be24' : '#d9e0e8';
    ctx.beginPath();
    ctx.moveTo(15, 2);
    ctx.lineTo(16 + bladeLen * 0.9, -bladeLen * 0.85);
    ctx.lineTo(18, 5);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}

// ============================================================================
// WEAPON & SHIELD SUB-HELPERS
// ============================================================================

export function drawTaperedCrescentSmear(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number,
  clockwise: boolean,
  color: string
): void {
  const steps = 10;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  // Outer edge from trailing tip (startAngle) to leading blade tip (endAngle)
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = startAngle + (endAngle - startAngle) * t;
    const r = outerR - (1 - t) * 4;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  // Inner tapered edge returning from leading blade tip back to sharp trailing tail!
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const a = startAngle + (endAngle - startAngle) * t;
    const thickness = (outerR - innerR) * Math.pow(t, 0.72);
    const r = outerR - (1 - t) * 4 - thickness;
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  void clockwise;
  ctx.restore();
}

export function drawSpeartonSpearWeapon(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  visualSkin: SkinId,
  handX: number,
  handY: number,
  spearRot: number,
  isGoldUnit: boolean,
  accentColor: string
): void {
  const skinSpearUrl = visualSkin !== 'classic' ? ASSETS.skinSpSpears[visualSkin] : undefined;
  const spearImg =
    u.type === 'golden_spearton'
      ? getLoadedImage(ASSETS.equip.goldSpeartonSpear)
      : skinSpearUrl
      ? getLoadedImage(skinSpearUrl)
      : visualSkin === 'classic' && u.weaponTier >= 1
      ? getLoadedImage(ASSETS.equip.speartonSpear)
      : null;

  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(spearRot);

  if (spearImg) {
    const aspect = spearImg.naturalWidth / spearImg.naturalHeight;
    const spearH = 74;
    const spearW = clamp(spearH * aspect, 8, 16);
    ctx.drawImage(spearImg, -spearW * 0.5, -spearH * 0.62, spearW, spearH);
  } else {
    // Vertical custom spears (0 rad = straight up, matching official spear PNGs 1:1!)
    ctx.strokeStyle =
      visualSkin === 'pyroblaze'
        ? '#1a1715'
        : visualSkin === 'voltaic'
        ? '#9e8253'
        : visualSkin === 'lava'
        ? '#591008'
        : visualSkin === 'undead'
        ? '#dcd4bc'
        : visualSkin === 'ice'
        ? '#4c58d4'
        : '#5a3a1c';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(0, 28);
    ctx.lineTo(0, -34);
    ctx.stroke();

    if (visualSkin === 'pyroblaze') {
      ctx.fillStyle = '#ff6b0a';
      ctx.beginPath();
      ctx.moveTo(-5.5, -31);
      ctx.lineTo(0, -50);
      ctx.lineTo(5.5, -31);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff04d';
      ctx.beginPath();
      ctx.moveTo(-3, -33);
      ctx.lineTo(0, -44);
      ctx.lineTo(3, -33);
      ctx.closePath();
      ctx.fill();
    } else if (visualSkin === 'voltaic') {
      ctx.fillStyle = '#bda06d';
      ctx.fillRect(-4.5, -33, 9, 4);
      ctx.fillStyle = '#4de6ff';
      ctx.strokeStyle = '#11587a';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-5, -33);
      ctx.lineTo(0, -50);
      ctx.lineTo(5, -33);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle =
        isGoldUnit
          ? '#ffe24d'
          : visualSkin === 'lava'
          ? '#ffaa1d'
          : visualSkin === 'salvage'
          ? '#8e98a6'
          : visualSkin === 'undead'
          ? '#ece4d0'
          : visualSkin !== 'classic'
          ? accentColor
          : '#dce4ed';
      ctx.strokeStyle = visualSkin === 'lava' ? '#591008' : '#1c1814';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-4.5, -31);
      ctx.lineTo(0, -47);
      ctx.lineTo(4.5, -31);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (visualSkin === 'undead') {
        ctx.fillStyle = '#6ef2ff';
        ctx.beginPath();
        ctx.arc(0, -35, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

export function drawGreekKopisSword(
  ctx: CanvasRenderingContext2D,
  visualSkin: SkinId,
  isGoldUnit: boolean,
  accentColor: string
): void {
  // Authentic forward-curving hooked Greek Kopis (~28px blade + hooked grip + pommel) supporting ALL 10 skins + Golden!
  const hiltCol = isGoldUnit
    ? '#c99714'
    : visualSkin === 'voltaic'
    ? '#9e8253'
    : visualSkin === 'vamp'
    ? '#6e114c'
    : visualSkin === 'pyroblaze'
    ? '#1a1715'
    : visualSkin === 'lava'
    ? '#591008'
    : visualSkin === 'leaf'
    ? '#5c3c18'
    : '#593b18';

  const bladeCol = isGoldUnit
    ? '#ffd942'
    : visualSkin === 'leaf'
    ? '#28b33c'
    : visualSkin === 'ice'
    ? '#9ceeff'
    : visualSkin === 'savage'
    ? '#ece3cc'
    : visualSkin === 'lava'
    ? '#ff8519'
    : visualSkin === 'salvage'
    ? '#7e8896'
    : visualSkin === 'undead'
    ? '#e6dec9'
    : visualSkin === 'voltaic'
    ? '#4de6ff'
    : visualSkin === 'vamp'
    ? '#35f3ff'
    : visualSkin === 'pyroblaze'
    ? '#ff6b0a'
    : '#d6dde6';

  const strokeCol = visualSkin === 'lava' ? '#591008' : visualSkin === 'vamp' ? '#4a0933' : '#1b1815';

  // Curved Greek hook-handle + knuckle guard
  ctx.strokeStyle = hiltCol;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(10, 5);
  ctx.lineTo(16, 1);
  ctx.stroke();
  ctx.fillStyle = isGoldUnit ? '#ffe266' : accentColor;
  ctx.beginPath();
  ctx.arc(10, 5.5, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Iconic forward-bellied Greek Kopis blade!
  ctx.fillStyle = bladeCol;
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.quadraticCurveTo(25, -13, 39, -11); // upper spine curves forward-out
  ctx.quadraticCurveTo(42, -5, 36, 0); // hooked cutting point
  ctx.quadraticCurveTo(27, -2, 17, 4); // recurved belly back to hilt
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (visualSkin === 'pyroblaze') {
    ctx.fillStyle = '#fff04d';
    ctx.beginPath();
    ctx.moveTo(19, 0);
    ctx.quadraticCurveTo(28, -9, 36, -8);
    ctx.quadraticCurveTo(28, -3, 19, 2);
    ctx.closePath();
    ctx.fill();
  } else if (visualSkin === 'savage' || visualSkin === 'undead') {
    ctx.fillStyle = visualSkin === 'savage' ? '#36f254' : '#6ef2ff';
    ctx.beginPath();
    ctx.arc(21, -2, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawCustomSkinShield(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  visualSkin: SkinId,
  sx: number,
  sy: number,
  gearColor: string,
  accentColor: string,
  isGoldUnit: boolean
): void {
  const rx = u.isBlocking ? 13 : 14;
  const ry = u.isBlocking ? 17 : 18;
  ctx.save();
  ctx.translate(sx, sy);

  // Classic Lv0 Base Wooden Plank Shield with 2 horizontal bolted bars!
  if (visualSkin === 'classic' && !isGoldUnit && (u.shieldTier ?? u.armorTier) <= 0) {
    ctx.fillStyle = '#733e06';
    ctx.strokeStyle = '#381c02';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx + 1, ry + 1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(40, 18, 2, 0.55)';
    ctx.lineWidth = 1.4;
    for (let px = -9; px <= 9; px += 4.5) {
      ctx.beginPath();
      ctx.moveTo(px, -ry);
      ctx.lineTo(px, ry);
      ctx.stroke();
    }
    ctx.fillStyle = '#9e5c12';
    ctx.strokeStyle = '#472504';
    ctx.lineWidth = 1.2;
    for (const by of [-7, 5]) {
      ctx.fillRect(-rx, by, rx * 2, 4.5);
      ctx.strokeRect(-rx, by, rx * 2, 4.5);
      ctx.fillStyle = '#301402';
      ctx.beginPath();
      ctx.arc(-rx + 4, by + 2.2, 1.3, 0, Math.PI * 2);
      ctx.arc(rx - 4, by + 2.2, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9e5c12';
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  // Loading fallback while official skin shield PNG streams in
  ctx.fillStyle = isGoldUnit ? '#f5c22e' : visualSkin === 'classic' ? '#858a91' : gearColor;
  ctx.strokeStyle = visualSkin === 'classic' ? '#c21b17' : accentColor;
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#e0b828';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-rx * 0.72, 5);
  ctx.lineTo(0, -6);
  ctx.lineTo(rx * 0.72, 5);
  ctx.stroke();
  ctx.restore();
}
