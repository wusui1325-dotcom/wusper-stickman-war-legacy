import { BattleUnit, SkinId } from '../../types/game';
import { ASSETS, getLoadedImage } from '../../assets/AssetLoader';
import { SwordSpriteMeta, WeaponsAndArmsArgs } from './types';
import {
  SWORD_SPRITE_META,
  clamp,
  drawIKArm,
  drawPlusCross,
  easeInQuad,
  easeOutCubic,
  lerp,
  smoothstep,
} from './kinematics';
import { smoothArmsPose } from './poseRig';
import { drawRadialGlow } from './perfCache';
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
    u, rig, visualSkin, sx, sy, swingAngle, walkCycle,
    isMinerActivelyMining, mineCycle, depositP, ucSaluteP, upperArm, foreArm,
  } = args;
  // --------------------------------------------------------------------------
  // 1. MINER — Smooth transitions across Idle / Walk / Haul / Flee Sprint / Mine / Combat / Deposit!
  // --------------------------------------------------------------------------
  if (u.type === 'miner') {
    const isChopping = isMinerActivelyMining || u.state === 'attack';
    const loco = rig.locoBlend;
    const run = rig.runBlend;
    const isReturning = u.state === 'return_gold';
    const impactShudder = clamp(rig.attackImpactSpring, -0.5, 1.2) * 0.08;

    const pickUrl =
      visualSkin !== 'classic'
        ? ASSETS.skinPicks[visualSkin]
        : u.weaponTier >= 3
        ? ASSETS.skinPicks.classic
        : undefined;
    const pickImg = pickUrl ? getLoadedImage(pickUrl) : null;

    const drawPickaxeAtHand = (hx: number, hy: number, rot: number, chopImpact: boolean, combatSwing: boolean) => {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(rot);
      if (pickImg) {
        const ph = 35;
        const pw = ph * (pickImg.naturalWidth / pickImg.naturalHeight);
        ctx.drawImage(pickImg, -pw * 0.5, -ph * 0.72, pw, ph);
      } else {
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
        const sp = clamp((mineCycle - 0.46) / 0.22, 0, 1);
        ctx.strokeStyle = `rgba(255, 234, 96, ${Math.max(0, 1 - sp)})`;
        ctx.lineWidth = 2.2;
        for (let k = 0; k < 5; k++) {
          const a = -0.9 + k * 0.45;
          ctx.beginPath();
          ctx.moveTo(11.5 + Math.cos(a) * (2 + sp * 4), -14.5 + Math.sin(a) * (2 + sp * 4));
          ctx.lineTo(11.5 + Math.cos(a) * (8 + sp * 12), -14.5 + Math.sin(a) * (8 + sp * 12));
          ctx.stroke();
        }
      } else if (combatSwing && u.attackAnimProgress >= 0.32 && u.attackAnimProgress <= 0.62) {
        const sp = (u.attackAnimProgress - 0.32) / 0.30;
        ctx.strokeStyle = `rgba(255, 242, 200, ${Math.sin(sp * Math.PI) * 0.65})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, -4, 24, -1.6, 0.2);
        ctx.stroke();
      }
      ctx.restore();
    };

    // Compute smooth local targets for BOTH hands and pickaxe angle (zero teleporting between mine/walk/idle/deposit!)
    let targetBackX: number;
    let targetBackY: number;
    let targetFrontX: number;
    let targetFrontY: number;
    let targetPickRot: number;
    let backBend: 1 | -1 = -1;

    if (isChopping) {
      // Two-handed heavy overhead pickaxe swing (hoists clear above & behind head on windup!)
      const rot = swingAngle - impactShudder;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      targetBackX = sx + 1 + (13.0 * cosR - 5.5 * sinR);
      targetBackY = sy - 1 + (13.0 * sinR + 5.5 * cosR);
      targetFrontX = sx + 2 + (16.5 * cosR - 2.5 * sinR);
      targetFrontY = sy - 1 + (16.5 * sinR + 2.5 * cosR);
      targetPickRot = rot + 0.08;
      backBend = 1;
    } else if (depositP > 0) {
      const heave = Math.sin(depositP * Math.PI);
      targetBackX = sx + 10 + heave * 13;
      targetBackY = sy + 10 - heave * 13;
      targetFrontX = sx + 12.5 + heave * 5;
      targetFrontY = sy + 9.5 - heave * 6;
      targetPickRot = -0.78 - heave * 0.35;
      backBend = 1;
    } else {
      // Smooth blend across Idle <-> Work Walk <-> Heavy Gold Haul <-> Fleeing Sprint!
      const breathDrift = Math.sin(rig.breathPhase) * 0.7;
      targetBackX = sx - 10 + walkCycle * (2.4 + run * 4.2) + (isReturning ? 2.5 : 0);
      targetBackY = sy + 18 - run * loco * 4.5 + Math.abs(walkCycle) * (1.2 + run * 2.0);
      targetFrontX = sx + 12.5 + walkCycle * (1.8 + run * 3.8);
      targetFrontY = sy + 11.5 - ucSaluteP * 11 - run * loco * 2.8 + breathDrift;
      targetPickRot =
        -0.68 -
        ucSaluteP * 0.42 +
        run * loco * 0.28 +
        walkCycle * (0.10 + run * 0.16) +
        Math.sin(rig.breathPhase) * 0.03 * (1 - loco);
      backBend = -1;
    }

    const arms = smoothArmsPose(
      rig,
      {
        backHandX: targetBackX,
        backHandY: targetBackY,
        frontHandX: targetFrontX,
        frontHandY: targetFrontY,
        weaponRot: targetPickRot,
      },
      isChopping ? 36 : 18
    );

    ctx.strokeStyle = args.backBodyColor || args.bodyColor;
    drawIKArm(ctx, sx - 1, sy + 2, arms.backHandX, arms.backHandY, upperArm, foreArm, backBend);
    ctx.strokeStyle = args.bodyColor;
    drawIKArm(ctx, sx + 2, sy + 2, arms.frontHandX, arms.frontHandY, upperArm, foreArm, 1);
    drawPickaxeAtHand(
      arms.frontHandX,
      arms.frontHandY,
      arms.weaponRot,
      isMinerActivelyMining && mineCycle >= 0.46 && mineCycle <= 0.68,
      u.state === 'attack'
    );
    return;
  }
}

export function drawArchidonArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const {
    u, rig, visualSkin, sx, sy, walkCycle,
    gearColor, accentColor, isGoldUnit, ucSaluteP, time, upperArm, foreArm,
  } = args;
  // --------------------------------------------------------------------------
  // 2. ARCHIDON / GOLDEN / ELITE ARCHIDON — Smooth Aim Raise, Bow Tension Flex, Twang & Quiver Nock!
  // --------------------------------------------------------------------------
  if (u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon') {
    const aimBlend = rig.aimBlend; // 0 = relaxed carry, 1 = raised aiming stance!
    const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
    const aiDraw =
      ap < 0.34 ? easeOutCubic(ap / 0.34) * 13.0 : ap < 0.44 ? 13.0 : 0;
    const drawBack = u.isUserControlled
      ? (u.bowDraw || 0) * 13.5
      : u.state === 'attack'
      ? aiDraw
      : 0;

    // Subtle full-draw bowstring muscle tension tremor!
    const fullTensionTremor =
      drawBack > 10.5 ? Math.sin(time * 42 + u.id) * 0.42 : 0;

    // Separate string-twang recoil from quiver-reach nock
    const rawNockRem = u.nockAnimTimer || 0;
    const ucQuiver = u.isUserControlled && rawNockRem > 0;
    const ucQuiverP = ucQuiver ? clamp(1 - rawNockRem / 0.28, 0, 1) : 0;

    const isStringTwang = !u.isUserControlled && u.state === 'attack' && ap >= 0.44 && ap < 0.60;
    const isReachingQuiver =
      ucQuiver || (!u.isUserControlled && u.state === 'attack' && ap >= 0.60 && ap <= 0.94);
    const quiverCurve = ucQuiver
      ? Math.sin(ucQuiverP * Math.PI)
      : isReachingQuiver
      ? Math.sin(((ap - 0.60) / 0.34) * Math.PI)
      : 0;

    const recoilKick = isStringTwang ? -0.11 * Math.pow(1 - (ap - 0.44) / 0.16, 1.4) : 0;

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

    // Blend seamlessly between poised upright carry (aimBlend = 0) and full aiming pose (aimBlend = 1)!
    const carrySway = walkCycle * (0.06 + rig.runBlend * 0.08);
    const carryBowX = 12.8 + walkCycle * (1.8 + rig.runBlend * 2.2);
    const carryBowY = 5.5 - ucSaluteP * 9 + Math.sin(rig.breathPhase) * 0.6;
    const carryBackX = -5.5 - walkCycle * (4.0 + rig.runBlend * 3.5);
    const carryBackY = 16.5 - rig.runBlend * rig.locoBlend * 2.8;
    const carryRot = 0.04 + carrySway - ucSaluteP * 0.32;

    const targetAimRot = -(u.aimAngle ?? 0.12) + recoilKick;
    const blendedRot = lerp(carryRot, targetAimRot, smoothstep(aimBlend));
    const bowLocalX = lerp(carryBowX, 18.8, smoothstep(aimBlend));
    const bowLocalY = lerp(carryBowY, -1.0 + fullTensionTremor, smoothstep(aimBlend));

    let aimBackX = 7.8 - drawBack;
    let aimBackY = -1.0 + fullTensionTremor;
    let backElbowBend: 1 | -1 = 1;
    if (isReachingQuiver) {
      aimBackX = lerp(5, -9.5, quiverCurve);
      aimBackY = lerp(-1, -10.5, quiverCurve);
      backElbowBend = -1;
    } else if (isStringTwang) {
      const twP = (ap - 0.44) / 0.16;
      aimBackX = lerp(-4.5, 4.5, easeOutCubic(twP));
      aimBackY = -2.0 - Math.sin(twP * Math.PI) * 1.8;
    }

    const backLocalX = lerp(carryBackX, aimBackX, smoothstep(aimBlend));
    const backLocalY = lerp(carryBackY, aimBackY, smoothstep(aimBlend));
    if (aimBlend < 0.35) backElbowBend = 1;

    const arms = smoothArmsPose(
      rig,
      {
        frontHandX: bowLocalX,
        frontHandY: bowLocalY,
        backHandX: backLocalX,
        backHandY: backLocalY,
        weaponRot: blendedRot,
      },
      isStringTwang ? 42 : 22
    );

    const flex = drawBack * 0.38 * aimBlend;
    ctx.save();
    ctx.translate(sx, sy + 2);
    ctx.rotate(arms.weaponRot);

    // Back drawing / nocking / counterbalance arm
    ctx.strokeStyle = args.backBodyColor || args.bodyColor;
    drawIKArm(ctx, 0, 0, arms.backHandX, arms.backHandY, upperArm, foreArm, backElbowBend);

    // Front bow arm gripping bow handle cleanly
    ctx.strokeStyle = args.bodyColor;
    drawIKArm(ctx, 0, 0, arms.frontHandX, arms.frontHandY, upperArm, foreArm, 1);

    // Deep curved SW:L bow matching archidon_full.png (~52px tip-to-tip) flexing realistically under draw!
    const gripX = arms.frontHandX;
    const gripY = arms.frontHandY;
    const tipX = gripX - 11.2 - flex;
    const tipY = 25.5 - flex * 0.28;
    ctx.strokeStyle = bowStroke;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(tipX, gripY - tipY);
    ctx.quadraticCurveTo(gripX + 3.5, gripY - tipY * 0.48, gripX, gripY);
    ctx.quadraticCurveTo(gripX + 3.5, gripY + tipY * 0.48, tipX, gripY + tipY);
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

    // Bowstring pulled into crisp V (vibrates visibly during release twang!)
    const stringMidX =
      aimBlend < 0.25
        ? tipX
        : isStringTwang
        ? tipX + Math.sin(ap * 128) * 3.1 * (1 - (ap - 0.44) / 0.16)
        : isReachingQuiver
        ? tipX
        : Math.min(tipX, arms.backHandX);
    ctx.strokeStyle = '#1c1c1c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tipX, gripY - tipY);
    ctx.lineTo(stringMidX, gripY);
    ctx.lineTo(tipX, gripY + tipY);
    ctx.stroke();

    // Drawn arrow (visible whenever aiming & loaded!)
    const arrowLoaded =
      aimBlend > 0.35 &&
      ((u.isUserControlled && rawNockRem <= 0) || (!u.isUserControlled && (ap < 0.44 || ap > 0.9)));
    if (arrowLoaded) {
      const isFireArrow = u.weaponTier >= 3 || isGoldUnit || visualSkin === 'lava' || visualSkin === 'pyroblaze';
      const ax0 = Math.min(gripX - 10, arms.backHandX - 1);
      const ax1 = ax0 + 29;
      ctx.strokeStyle = arrowCol;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(ax0, gripY);
      ctx.lineTo(ax1, gripY);
      ctx.stroke();
      ctx.fillStyle = arrowCol;
      ctx.beginPath();
      ctx.moveTo(ax1 - 2, gripY - 3.4);
      ctx.lineTo(ax1 + 7, gripY);
      ctx.lineTo(ax1 - 2, gripY + 3.4);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(ax0 - 3, gripY - 2.5);
      ctx.lineTo(ax0 + 2, gripY);
      ctx.lineTo(ax0 - 3, gripY + 2.5);
      ctx.lineTo(ax0 - 1, gripY);
      ctx.closePath();
      ctx.fill();
      if (isFireArrow && drawBack > 2.5) {
        const fp = 0.92 + Math.sin(time * 24 + u.id) * 0.12;
        ctx.fillStyle = '#ff6b14';
        ctx.beginPath();
        ctx.arc(ax1 + 2, gripY, 5.0 * fp, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff04d';
        ctx.beginPath();
        ctx.arc(ax1 + 2, gripY, 2.6 * fp, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }
}

export function drawSpeartonArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const {
    u, rig, visualSkin, sx, sy, headX, headY, swingAngle, walkCycle,
    gearColor, accentColor, isGoldUnit, isHeadbutt, hbP,
    spearThrowActive, flingP, ucSaluteP, time, upperArm, foreArm,
  } = args;
  const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
  const safeThrowP = spearThrowActive ? clamp(u.spearThrowAnim || 0, 0, 1) : 0;
  const haltP = (u.haltClangTimer || 0) > 0 ? clamp(1 - (u.haltClangTimer || 0) / 0.25, 0, 1) : 0;
  const haltTap = haltP > 0 ? Math.sin(haltP * Math.PI) : 0;

  // Damped metallic shield kickback spring + attack contact shudder
  const recoilP = (u.shieldRecoilTimer || 0) > 0 ? clamp((u.shieldRecoilTimer || 0) / 0.16, 0, 1) : 0;
  const recoilX = clamp(rig.shieldSpring, -1.6, 0.5) * 4.2 - recoilP * 2.2;
  const recoilRot = clamp(rig.shieldSpring, -1.6, 0.5) * 0.14;
  const impactShudder = clamp(rig.attackImpactSpring, -0.5, 1.2) * 2.2;

  const loco = rig.locoBlend;
  const run = rig.runBlend;
  const blk = rig.blockBlend;
  const overheadBlend = rig.overheadBlend;

  const isFlinging = flingP > 0 && u.hasSpear && !isHeadbutt && !spearThrowActive;
  const isBlockAttacking = u.isBlocking && u.state === 'attack' && !isHeadbutt && !spearThrowActive && !isFlinging;
  const isNormalAttacking = !u.isBlocking && u.state === 'attack' && !isHeadbutt && !spearThrowActive && !isFlinging;
  const isThrusting = u.state === 'attack' && !isHeadbutt && !spearThrowActive && !isFlinging;
  const shieldRollActive = u.state === 'idle' && u.idleFlourish === 'shield_roll' && blk < 0.2;
  const rollCycle = shieldRollActive ? Math.sin(time * 3.8 + u.id) * 0.5 + 0.5 : 0;

  // ---- 1. SPEAR THRUST / BLOCK-JAB KINEMATICS ----
  let jab = 0;
  let thrustTilt = 0;
  let thrustHandYOff = 0;
  const isLowLunge = isNormalAttacking && u.attackVariant === 1;
  if (isThrusting && u.hasSpear) {
    if (isBlockAttacking) {
      if (ap < 0.26) {
        const t = smoothstep(ap / 0.26);
        jab = -7.2 * t;
        thrustTilt = -0.07 * t;
        thrustHandYOff = -1.8 * t;
      } else if (ap < 0.50) {
        const t = (ap - 0.26) / 0.24;
        jab = lerp(-7.2, 19.5, easeInQuad(t)) - impactShudder;
        thrustTilt = lerp(-0.07, 0.08, t);
        thrustHandYOff = lerp(-1.8, 0.4, t);
      } else {
        const t = smoothstep((ap - 0.50) / 0.50);
        jab = 19.5 * (1 - t);
        thrustTilt = 0.08 * (1 - t);
        thrustHandYOff = 0.4 * (1 - t);
      }
    } else if (isLowLunge) {
      // Variant 1: Deep underhand gut-impaling rising thrust!
      if (ap < 0.28) {
        const t = smoothstep(ap / 0.28);
        jab = -12.0 * t;
        thrustTilt = -0.24 * t;
        thrustHandYOff = 10.2 * t;
      } else if (ap < 0.50) {
        const t = (ap - 0.28) / 0.22;
        jab = lerp(-12.0, 25.0, easeInQuad(t)) - impactShudder;
        thrustTilt = lerp(-0.24, 0.04, t);
        thrustHandYOff = lerp(10.2, 2.2, t);
      } else {
        const t = smoothstep((ap - 0.50) / 0.50);
        jab = 25.0 * (1 - t);
        thrustTilt = 0.04 * (1 - t);
        thrustHandYOff = 2.2 * (1 - t);
      }
    } else {
      // Variant 0: Classic high overhand Spartan spear drive
      if (ap < 0.28) {
        const t = smoothstep(ap / 0.28);
        jab = -11.4 * t;
        thrustTilt = -0.18 * t;
        thrustHandYOff = -3.4 * t;
      } else if (ap < 0.50) {
        const t = (ap - 0.28) / 0.22;
        jab = lerp(-11.4, 24.5, easeInQuad(t)) - impactShudder;
        thrustTilt = lerp(-0.18, 0.08, t);
        thrustHandYOff = lerp(-3.4, -0.4, t);
      } else {
        const t = smoothstep((ap - 0.50) / 0.50);
        jab = 24.5 * (1 - t);
        thrustTilt = 0.08 * (1 - t);
        thrustHandYOff = -0.4 * (1 - t);
      }
    }
  }

  // ---- 2. SMOOTH SHIELD TARGETS (Idle <-> Walk <-> Run <-> Block <-> Testudo <-> Headbutt <-> Fling!) ----
  const sh = lerp(40, 39, blk);
  let targetShieldX: number;
  let targetShieldY: number;
  let targetShieldRot: number;

  if (shieldRollActive) {
    targetShieldX = sx + 10 + rollCycle * 18;
    targetShieldY = -sh * 0.5;
    targetShieldRot = rollCycle * Math.PI * 2;
  } else if (isHeadbutt) {
    const flare =
      hbP < 0.26
        ? smoothstep(hbP / 0.26)
        : hbP < 0.54
        ? 1.0
        : 1.0 - smoothstep((hbP - 0.54) / 0.46);
    targetShieldX = sx + 4 - flare * 13.5 + recoilX;
    targetShieldY = sy + 11 + flare * 6.5;
    targetShieldRot = -flare * 0.38 + recoilRot;
  } else if (spearThrowActive) {
    const pull =
      safeThrowP < 0.44
        ? smoothstep(safeThrowP / 0.44)
        : safeThrowP < 0.62
        ? 1 - (safeThrowP - 0.44) / 0.18
        : 0;
    targetShieldX = sx + 5 - pull * 9.5 + recoilX;
    targetShieldY = sy + 11 + pull * 4;
    targetShieldRot = -pull * 0.24 + recoilRot;
  } else if (isFlinging) {
    // Brace shield back slightly for full torso torque while lifting & whipping corpse off spear!
    const fT = Math.sin(flingP * Math.PI);
    targetShieldX = sx + 3.5 - fT * 6.5 + recoilX;
    targetShieldY = sy + 11.5 + fT * 3.0;
    targetShieldRot = -fT * 0.20 + recoilRot;
  } else {
    // Continuous smooth blend across Idle <-> Walk <-> Charge Run <-> Shield Wall <-> Overhead Testudo!
    const idleWalkShX = sx + lerp(6.8 + walkCycle * 1.1, 10.2 + walkCycle * 2.4, run * loco);
    const idleWalkShY = sy + lerp(11.8 + Math.abs(walkCycle) * 0.9, 10.8 + Math.abs(walkCycle) * 1.6, run * loco);
    const idleWalkRot = lerp(walkCycle * 0.035, 0.16 + walkCycle * 0.06, run * loco);

    const openAtk = isNormalAttacking ? Math.sin(ap * Math.PI) : 0;
    const freeShX = idleWalkShX - openAtk * 7.0;
    const freeShY = idleWalkShY + openAtk * 2.6;
    const freeShRot = idleWalkRot - openAtk * 0.16;

    const blockStepBob = loco * Math.abs(walkCycle) * 1.7;
    const blockAtkBrace = isBlockAttacking ? Math.sin(ap * Math.PI) * 1.8 : 0;
    const wallX = sx + 16.5 - blockAtkBrace;
    const wallY = sy + 4.8 + blockStepBob;
    const roofX = headX + 3.5;
    const roofY = headY - 17.5 + blockStepBob * 0.5;
    const blkShX = lerp(wallX, roofX, overheadBlend);
    const blkShY = lerp(wallY, roofY, overheadBlend);
    const blkShRot = lerp(loco * 0.06, -0.84, overheadBlend);

    targetShieldX = lerp(freeShX, blkShX, blk) + recoilX;
    targetShieldY = lerp(freeShY, blkShY, blk);
    targetShieldRot = lerp(freeShRot, blkShRot, blk) + recoilRot;
  }

  // ---- 3. SMOOTH WEAPON HAND TARGETS (SPEAR / IMPALE-FLING / THROW / KOPIS) ----
  let targetHandX = 15.5;
  let targetHandY = 4.0;
  let targetWeaponRot = 0;
  let elbowBend: 1 | -1 = 1;
  let kopisMode = false;

  if (spearThrowActive) {
    if (safeThrowP < 0.44) {
      const t = smoothstep(safeThrowP / 0.44);
      targetHandX = lerp(15, -14.5, t);
      targetHandY = lerp(1, -14.5, t);
      targetWeaponRot = Math.PI * 0.44 * t;
    } else if (safeThrowP < 0.58) {
      const t = easeInQuad((safeThrowP - 0.44) / 0.14);
      targetHandX = lerp(-14.5, 20.5, t);
      targetHandY = lerp(-14.5, -4.5, t);
      targetWeaponRot = lerp(Math.PI * 0.44, Math.PI * 0.54, t);
    } else {
      const t = smoothstep((safeThrowP - 0.58) / 0.42);
      targetHandX = lerp(20.5, 8.0, t);
      targetHandY = lerp(-4.5, 12.5, t);
      targetWeaponRot = Math.PI * 0.54;
    }
    elbowBend = -1;
  } else if (u.hasSpear) {
    if (isHeadbutt) {
      const flare =
        hbP < 0.26 ? smoothstep(hbP / 0.26) : hbP < 0.54 ? 1.0 : 1.0 - smoothstep((hbP - 0.54) / 0.46);
      targetHandX = 15 - flare * 22.0;
      targetHandY = 4 + flare * 8.0;
      targetWeaponRot = -0.34 - flare * 0.42;
      elbowBend = 1;
    } else if (isFlinging) {
      if (flingP < 0.52) {
        const t = smoothstep(flingP / 0.52);
        targetHandX = lerp(19, 21.5, t);
        targetHandY = lerp(-2, -11.5, t);
        targetWeaponRot = lerp(Math.PI * 0.48, Math.PI * 0.34, t);
        elbowBend = -1;
      } else if (flingP < 0.78) {
        const t = (flingP - 0.52) / 0.26;
        const flick = Math.sin(t * Math.PI);
        targetHandX = lerp(21.5, 18.5, t) - flick * 5.5;
        targetHandY = lerp(-11.5, -2, easeOutCubic(t)) - flick * 5.5;
        targetWeaponRot = lerp(Math.PI * 0.34, Math.PI * 0.62, easeOutCubic(t)) - flick * 0.24;
        elbowBend = -1;
      } else {
        const t = smoothstep((flingP - 0.78) / 0.22);
        targetHandX = lerp(18.5, 15.5, t);
        targetHandY = lerp(-2, 4, t);
        targetWeaponRot = lerp(Math.PI * 0.62, 0.05, t);
        elbowBend = 1;
      }
    } else if (isThrusting) {
      // Keep spear hand within authentic arm envelope (max 21.5px from shoulder -> crisp elbow snap, zero noodle!)
      targetHandX = Math.min(21.5, (isBlockAttacking ? 12 : 12.5) + jab * 0.52);
      targetHandY = (isBlockAttacking ? -6.5 : -3.5) + thrustHandYOff * 0.72;
      targetWeaponRot = Math.PI * 0.48 + thrustTilt;
      elbowBend = isLowLunge ? 1 : -1;
    } else {
      const idleWalkX = 15.5 - haltTap * 4.8;
      const idleWalkY = 4.0 - ucSaluteP * 11 - haltTap * 2 + walkCycle * 1.2 + Math.sin(rig.breathPhase) * 0.45;
      const idleWalkRot = walkCycle * 0.038 - haltTap * 0.18;

      const runX = 14.2 - walkCycle * 3.8;
      const runY = 6.2 + Math.abs(walkCycle) * 1.8;
      const runRot = 0.60 + walkCycle * 0.08;

      const freeX = lerp(idleWalkX, runX, run * loco);
      const freeY = lerp(idleWalkY, runY, run * loco);
      const freeRot = lerp(idleWalkRot, runRot, run * loco);

      const stepBob = loco * walkCycle * 1.5;
      const blkX = 13.5 - overheadBlend * 2.5 + stepBob * 0.5;
      const blkY = -7.0 + overheadBlend * 9.0 + Math.abs(stepBob) * 0.6;
      const blkRot = lerp(Math.PI * 0.46, 0.16, overheadBlend) + loco * walkCycle * 0.04;

      targetHandX = lerp(freeX, blkX, blk);
      targetHandY = lerp(freeY, blkY, blk);
      targetWeaponRot = lerp(freeRot, blkRot, blk);
      elbowBend = blk > 0.45 && overheadBlend < 0.45 ? -1 : 1;
    }
  } else {
    // GREEK KOPIS SHORT-SWORD (post spear-throw) — silky transitions across all combat states!
    kopisMode = true;
    targetHandX = 14.8 - haltTap * 3.5;
    targetHandY = 2 - haltTap * 1.5;
    if (isHeadbutt) {
      const flare =
        hbP < 0.26 ? smoothstep(hbP / 0.26) : hbP < 0.54 ? 1.0 : 1.0 - smoothstep((hbP - 0.54) / 0.46);
      targetWeaponRot = 0.85 * flare;
      targetHandX = 14 - flare * 16;
      targetHandY = 3 + flare * 8;
    } else if (isBlockAttacking) {
      targetWeaponRot =
        ap < 0.28
          ? -0.92 * smoothstep(ap / 0.28)
          : ap < 0.54
          ? lerp(-0.92, 0.68, easeInQuad((ap - 0.28) / 0.26))
          : 0.68 * (1 - smoothstep((ap - 0.54) / 0.46));
      targetHandX = 15.8;
      targetHandY = -2.5;
    } else if (isThrusting) {
      if (u.attackVariant === 1) {
        targetWeaponRot =
          ap < 0.28
            ? lerp(0.18, 1.12, smoothstep(ap / 0.28))
            : ap < 0.54
            ? lerp(1.12, -1.35, easeOutCubic((ap - 0.28) / 0.26))
            : lerp(-1.35, 0.18, smoothstep((ap - 0.54) / 0.46));
      } else {
        targetWeaponRot = swingAngle - impactShudder * 0.05;
      }
    } else {
      const freeRot = lerp(
        0.18 - ucSaluteP * 0.75 - haltTap * 0.28 + walkCycle * 0.14,
        0.46 + walkCycle * 0.20,
        run * loco
      );
      const freeX = lerp(14.8 - haltTap * 3.5, 13.8 - walkCycle * 3.2, run * loco);
      const freeY = lerp(2 - haltTap * 1.5, 5.2, run * loco);
      const blkRot = -0.54 + loco * walkCycle * 0.06;
      targetWeaponRot = lerp(freeRot, blkRot, blk);
      targetHandX = lerp(freeX, 14, blk);
      targetHandY = lerp(freeY, -2, blk);
    }
  }

  // Smooth all arm/weapon/shield targets through the persistent pose rig!
  const crisp = isThrusting || isHeadbutt || spearThrowActive || isFlinging ? 36 : 20;
  const arms = smoothArmsPose(
    rig,
    {
      frontHandX: targetHandX,
      frontHandY: targetHandY,
      weaponRot: targetWeaponRot,
      shieldX: targetShieldX,
      shieldY: targetShieldY,
      shieldRot: targetShieldRot,
    },
    crisp
  );

  // Back shield-gripping arm (subtle rear-limb depth shading!)
  ctx.strokeStyle = args.backBodyColor || args.bodyColor;
  if (shieldRollActive) {
    const relaxHandX = sx + 5 + Math.sin(rollCycle * Math.PI) * 5;
    const relaxHandY = sy + 18;
    drawIKArm(ctx, sx - 2, sy + 3, relaxHandX, relaxHandY, upperArm, foreArm, 1);
  } else if (overheadBlend > 0.35) {
    drawIKArm(ctx, sx - 2, sy + 2, arms.shieldX - 2, arms.shieldY + 6, upperArm, foreArm, -1);
  } else {
    drawIKArm(ctx, sx - 2, sy + 3, arms.shieldX - 3, arms.shieldY, upperArm, foreArm, 1);
  }
  ctx.strokeStyle = args.bodyColor;

  // Front weapon arm & weapon rendering
  ctx.save();
  ctx.translate(sx, sy + 2);

  if (kopisMode) {
    const grip = drawIKArm(ctx, 0, 0, arms.frontHandX, arms.frontHandY, upperArm, foreArm, 1);
    ctx.save();
    ctx.translate(grip.ex, grip.ey);
    ctx.rotate(arms.weaponRot);
    ctx.translate(-14, -2);
    drawGreekKopisSword(ctx, visualSkin, isGoldUnit, accentColor);
    ctx.restore();
    if (isThrusting && ap >= 0.28 && ap <= 0.66) {
      drawTaperedCrescentSmear(
        ctx,
        grip.ex - 4,
        grip.ey,
        isBlockAttacking ? 26 : 31,
        15,
        arms.weaponRot - 1.35,
        arms.weaponRot + 0.15,
        true,
        isGoldUnit ? 'rgba(255, 224, 96, 0.86)' : 'rgba(255, 250, 220, 0.78)'
      );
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
  } else {
    drawIKArm(ctx, 0, 0, arms.frontHandX, arms.frontHandY, upperArm, foreArm, elbowBend);
    if (u.hasSpear && (!spearThrowActive || safeThrowP < 0.52)) {
      drawSpeartonSpearWeapon(ctx, u, visualSkin, arms.frontHandX, arms.frontHandY, arms.weaponRot, isGoldUnit, accentColor);
    }

    // Crisp velocity streaks on spear thrust!
    if (isThrusting && ap >= 0.28 && ap <= 0.58) {
      const strP = Math.sin(((ap - 0.28) / 0.30) * Math.PI);
      ctx.strokeStyle = isGoldUnit
        ? `rgba(255, 234, 118, ${(0.88 * strP).toFixed(3)})`
        : `rgba(255, 255, 255, ${(0.76 * strP).toFixed(3)})`;
      ctx.lineWidth = isBlockAttacking ? 2.4 : 3.0;
      ctx.beginPath();
      ctx.moveTo(arms.frontHandX + 12, arms.frontHandY);
      ctx.lineTo(arms.frontHandX + (isBlockAttacking ? 38 : 48), arms.frontHandY);
      ctx.stroke();
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(arms.frontHandX + 16, arms.frontHandY - 3.5);
      ctx.lineTo(arms.frontHandX + 40, arms.frontHandY - 3.5);
      ctx.stroke();
    }

    // Violent whip-flick arc streak when flinging an impaled victim off the spear!
    if (isFlinging && flingP >= 0.52 && flingP <= 0.80) {
      const ft = (flingP - 0.52) / 0.28;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 240, 200, ${(Math.sin(ft * Math.PI) * 0.82).toFixed(3)})`;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(arms.frontHandX + 12, arms.frontHandY + 4, 34, -1.15, 0.35);
      ctx.stroke();
      ctx.restore();
    }

    // Release air-snap streak on Olympic Spear Throw
    if (spearThrowActive && safeThrowP >= 0.48 && safeThrowP <= 0.64) {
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
  }
  ctx.restore();

  // ---- 4. HEADBUTT CORINTHIAN HELMET IMPACT SHOCK-ARC & SPARKS ----
  if (isHeadbutt && hbP >= 0.34 && hbP <= 0.68) {
    const ht = (hbP - 0.34) / 0.34;
    const alpha = Math.max(0, 0.94 - ht * 0.94);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 234, 132, ${alpha})`;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.arc(headX + 12 + ht * 10, headY + 1, 10 + ht * 11, -0.95, 0.95);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 255, 235, ${alpha * 0.88})`;
    ctx.lineWidth = 2.0;
    for (let i = -1; i <= 1; i++) {
      const a = i * 0.42;
      ctx.beginPath();
      ctx.moveTo(headX + 13 + Math.cos(a) * (6 + ht * 5), headY + 1 + Math.sin(a) * (6 + ht * 5));
      ctx.lineTo(headX + 13 + Math.cos(a) * (16 + ht * 12), headY + 1 + Math.sin(a) * (16 + ht * 12));
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- 5. ICONIC HOPLITE SHIELD + OVERHEAD TESTUDO + DEFLECT SPARKS + STUCK ARROWS ----
  ctx.save();
  ctx.translate(arms.shieldX, arms.shieldY);
  if (arms.shieldRot !== 0) ctx.rotate(arms.shieldRot);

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
  if (recoilP > 0.30) {
    ctx.strokeStyle = '#fff5b8';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 5; i++) {
      const a = -1.0 + i * 0.5;
      ctx.beginPath();
      ctx.moveTo(8, -2);
      ctx.lineTo(8 + Math.cos(a) * (10 + (1 - recoilP) * 6), -2 + Math.sin(a) * (10 + (1 - recoilP) * 6));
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
  const { u, rig, sx, walkCycle, ucSaluteP, time } = args;
  const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
  // MERIC: Smooth gliding clerical staff wave, barrier posture & luminous green/gold `+` heal bloom!
  if (u.type === 'meric') {
    const waveSin = u.state === 'attack' ? Math.sin(ap * Math.PI) : 0;
    const barrierLift = u.mericBarrierActive ? 5.5 + Math.sin(time * 5.2 + u.id) * 1.2 : 0;
    const waveRaise = waveSin * 15 + ucSaluteP * 8 + barrierLift;
    const waveFwd = waveSin * 6.5 + walkCycle * 2.2 + (u.mericBarrierActive ? 2.5 : 0);
    const targetTilt = waveSin * 0.17 + walkCycle * 0.048 + (u.mericBarrierActive ? 0.08 : 0);

    const targetHandX = sx + 12 + waveFwd;
    const targetHandY = -34.7 - waveRaise + Math.sin(rig.breathPhase) * 0.65;

    const arms = smoothArmsPose(
      rig,
      { frontHandX: targetHandX, frontHandY: targetHandY, weaponRot: targetTilt },
      18
    );

    const mStaffImg = getLoadedImage(ASSETS.equip.mericStaff);
    const sh = 68;
    const sw = mStaffImg ? sh * (mStaffImg.naturalWidth / mStaffImg.naturalHeight) : 14.5;
    const gripRatioY = 0.49;
    const orbOffsetY = -sh * (gripRatioY - 0.14);
    const handX = arms.frontHandX;
    const handY = arms.frontHandY;
    const staffTilt = arms.weaponRot;

    // Connecting black cleric sleeve with yellow hem trim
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

    // Crisp white gloved hand wrapping around the staff shaft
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

    // Cached green & gold `+` healing cross sparkles on heal staff wave
    if (u.state === 'attack' && ap >= 0.14 && ap <= 0.90) {
      const ht = (ap - 0.14) / 0.76;
      const prevAlpha = ctx.globalAlpha;
      const bloomAlpha = Math.sin(ht * Math.PI);
      drawRadialGlow(
        ctx,
        orbX,
        orbY,
        25,
        'rgba(255, 248, 160, 0.90)',
        'rgba(82, 242, 146, 0.52)',
        'rgba(82, 242, 146, 0)',
        0.5,
        bloomAlpha
      );
      ctx.globalAlpha = prevAlpha * bloomAlpha;
      drawPlusCross(ctx, orbX + 9 + ht * 10, orbY - 7 - ht * 10, 5.2, '#42f584', '#105428');
      drawPlusCross(ctx, orbX - 7 - ht * 6, orbY - 11 - ht * 8, 4.2, '#ffe44d', '#735406');
      drawPlusCross(ctx, orbX + 14 + ht * 14, orbY + 5 - ht * 6, 3.8, '#5ef59b', '#105428');
      ctx.globalAlpha = prevAlpha;
    }
    return;
  }
}

export function drawMagikillArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const {
    u, rig, visualSkin, sx, sy, walkCycle, gearColor,
    isSummoning, ucSaluteP, time, upperArm, foreArm,
  } = args;
  const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
  const safeSummonP = isSummoning ? clamp(u.summonAnim || 0, 0, 1) : 0;
  const isMeleeWhack = !isSummoning && u.state === 'attack' && u.attackVariant === 2;
  const impactShudder = clamp(rig.attackImpactSpring, -0.5, 1.2) * 0.08;

  // MAGIKILL: Smooth cane-tap elder walk, towering Blast overhead charge -> explosive ground slam,
  // crisp close melee staff whack, and arcane Summon Ritual!
  const stepLift = rig.locoBlend * Math.max(0, Math.sin(rig.stridePhase)) * 4.2;
  let targetRaise = ucSaluteP * 12 + stepLift + Math.sin(rig.breathPhase) * 0.4;
  let targetPlantX = sx + 15 + walkCycle * 4.4;
  let targetTilt = rig.locoBlend * walkCycle * 0.06;
  let groundSlamRingP = 0;

  if (isSummoning) {
    targetRaise = Math.sin(safeSummonP * Math.PI) * 25;
    targetPlantX = sx + 15 + Math.sin(safeSummonP * Math.PI * 4) * 1.2;
    targetTilt = Math.sin(safeSummonP * Math.PI * 2) * 0.06;
  } else if (isMeleeWhack) {
    if (ap < 0.30) {
      const t = smoothstep(ap / 0.30);
      targetPlantX = sx + 15 - 6 * t;
      targetRaise = 3.5 * t;
      targetTilt = -0.44 * t;
    } else if (ap < 0.54) {
      const t = easeInQuad((ap - 0.30) / 0.24);
      targetPlantX = sx + 9 + 16 * t;
      targetRaise = 3.5 * (1 - t);
      targetTilt = lerp(-0.44, 0.74, t) - impactShudder;
    } else {
      const t = smoothstep((ap - 0.54) / 0.46);
      targetPlantX = sx + 25 - 10 * t;
      targetRaise = 0;
      targetTilt = 0.74 * (1 - t);
    }
  } else if (u.state === 'attack') {
    if (ap < 0.38) {
      const t = smoothstep(ap / 0.38);
      targetRaise = 26 * t;
      targetPlantX = sx + 15 - 3.5 * t;
      targetTilt = -0.10 * t;
    } else if (ap < 0.52) {
      const t = easeInQuad((ap - 0.38) / 0.14);
      targetRaise = 26 * (1 - t);
      targetPlantX = sx + 11.5 + 9 * t;
      targetTilt = lerp(-0.10, 0.08, t);
    } else {
      const shudder = ap < 0.64 ? Math.sin((ap - 0.52) * 90) * 1.2 : 0;
      targetRaise = 0;
      const t = smoothstep((ap - 0.52) / 0.48);
      targetPlantX = sx + 20.5 - 5.5 * t + shudder;
      targetTilt = 0.08 * (1 - t);
      groundSlamRingP = clamp((ap - 0.48) / 0.34, 0, 1);
    }
  }

  const arms = smoothArmsPose(
    rig,
    {
      frontHandX: targetPlantX,
      frontHandY: sy - 5 - targetRaise,
      backHandX: targetPlantX - 1.2,
      backHandY: sy + 8 - targetRaise,
      weaponRot: targetTilt,
    },
    u.state === 'attack' || isSummoning ? 34 : 18
  );

  const upperHandX = arms.frontHandX;
  const upperHandY = arms.frontHandY;
  const lowerHandX = arms.backHandX;
  const lowerHandY = arms.backHandY;
  const staffTilt = arms.weaponRot;
  const effectiveRaise = Math.max(0, sy - 5 - upperHandY);

  ctx.strokeStyle = args.backBodyColor || args.bodyColor;
  drawIKArm(ctx, sx - 2, sy + 4, lowerHandX, lowerHandY, upperArm, foreArm, 1);
  ctx.strokeStyle = args.bodyColor;
  drawIKArm(ctx, sx, sy + 1, upperHandX, upperHandY, upperArm, foreArm, 1);

  const staffButtY = -1 - effectiveRaise;
  // Track true rotated staff tip along `staffTilt` so blast orbs stay locked onto the staff!
  const localTopOffset = staffButtY - 66 - upperHandY;
  const staffTopX = upperHandX - Math.sin(staffTilt) * localTopOffset + 1;
  const staffTopY = upperHandY + Math.cos(staffTilt) * localTopOffset;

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

  // Melee whack crisp kinetic arc
  if (isMeleeWhack && ap >= 0.34 && ap <= 0.62) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 244, 200, 0.78)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(upperHandX + 10, upperHandY - 4, 19, -0.78, 0.72);
    ctx.stroke();
    ctx.restore();
  }

  // Explosive Blast charge vortex pulling energy inward + FIRM GROUND SLAM shockwave ring!
  if (!isMeleeWhack && u.state === 'attack' && ap >= 0.06 && ap < 0.46) {
    const cT = clamp((ap - 0.06) / 0.40, 0, 1);
    ctx.save();
    ctx.globalAlpha = 0.35 + cT * 0.60;
    ctx.strokeStyle = castColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(staffTopX, staffTopY + 4, 5 + cT * 11, 0, Math.PI * 2);
    ctx.stroke();
    // Converging energy sparks pulled into the staff orb
    for (let k = 0; k < 4; k++) {
      const a = time * 8 + k * 1.57;
      const dist = (1 - cT) * 18 + 5;
      ctx.fillStyle = castColor;
      ctx.beginPath();
      ctx.arc(staffTopX + Math.cos(a) * dist, staffTopY + 4 + Math.sin(a) * dist, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(staffTopX, staffTopY + 4, 2.2 + cT * 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (!isMeleeWhack && groundSlamRingP > 0 && groundSlamRingP < 1) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 0.92 - groundSlamRingP * 0.92);
    ctx.strokeStyle = castColor;
    ctx.lineWidth = 3.6 * (1 - groundSlamRingP * 0.5);
    ctx.beginPath();
    ctx.ellipse(staffTopX, -1, 8 + groundSlamRingP * 34, 3 + groundSlamRingP * 8.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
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
    u, rig, visualSkin, sx, sy, walkCycle,
    accentColor, flingP, ucSaluteP, time, upperArm, foreArm,
  } = args;
  // --------------------------------------------------------------------------
  // 7. SWORDWRATH / CLUBMAN / NATIVE SPEARMAN / MINION
  //    Smooth Idle <-> Walk <-> Sprint <-> Parry Block <-> 3-Hit Combo <-> Leap Slam <-> Impale Fling!
  // --------------------------------------------------------------------------
  const isSwordwrath = u.type === 'swordwrath' || u.type === 'elite_swordwrath';
  const isClubman = u.type === 'clubman';
  const isNative = u.type === 'native_spearman';
  const isMinion = u.type === 'minion';

  const drawClubmanClub = (hx: number, hy: number, rot: number) => {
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

    ctx.strokeStyle = '#8a6236';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-2.5, 4.5);
    ctx.lineTo(2.5, 2.5);
    ctx.moveTo(-2.5, 1.0);
    ctx.lineTo(2.4, -1.0);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(214, 158, 92, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-1.0, -6);
    ctx.quadraticCurveTo(-2.5, -14, 0.2, -21);
    ctx.stroke();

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
  const loco = rig.locoBlend;
  const run = rig.runBlend;
  const blk = rig.blockBlend;
  const recoilP = (u.shieldRecoilTimer || 0) > 0 ? clamp((u.shieldRecoilTimer || 0) / 0.16, 0, 1) : 0;
  const shieldSpringX = clamp(rig.shieldSpring, -1.6, 0.5) * 3.8;
  const impactShudder = clamp(rig.attackImpactSpring, -0.5, 1.2) * 0.085;

  ctx.save();
  ctx.translate(sx + 1, sy + 2);

  // NATIVE SPEARMAN: Smooth Walk/Lope, High/Low Thrusts, Impale-Fling & Tribal Shield Block Recoil!
  if (isNative) {
    const recoilX = shieldSpringX - recoilP * 2.0;
    const isFlinging = flingP > 0;
    const isThrusting = u.state === 'attack' && !isFlinging;

    let targetHandX = lerp(16, 14 - walkCycle * 3.2, run * loco);
    let targetHandY = lerp(2 + walkCycle * 1.2, 5.2 + Math.abs(walkCycle) * 1.4, run * loco);
    let targetSpearRot = lerp(walkCycle * 0.04, 0.48 + walkCycle * 0.09, run * loco);
    let elbowBend: 1 | -1 = 1;

    if (isFlinging) {
      if (flingP < 0.52) {
        const t = smoothstep(flingP / 0.52);
        targetHandX = lerp(24, 28, t);
        targetHandY = lerp(-3, -12.5, t);
        targetSpearRot = lerp(Math.PI * 0.48, Math.PI * 0.34, t);
      } else if (flingP < 0.78) {
        const t = (flingP - 0.52) / 0.26;
        const flick = Math.sin(t * Math.PI);
        targetHandX = lerp(28, 22, t) - flick * 6.5;
        targetHandY = lerp(-12.5, -2, easeOutCubic(t)) - flick * 6.5;
        targetSpearRot = lerp(Math.PI * 0.34, Math.PI * 0.62, easeOutCubic(t)) - flick * 0.24;
      } else {
        const t = smoothstep((flingP - 0.78) / 0.22);
        targetHandX = lerp(22, 16, t);
        targetHandY = lerp(-2, 2, t);
        targetSpearRot = lerp(Math.PI * 0.62, 0.05, t);
      }
      elbowBend = -1;
    } else if (isThrusting) {
      const isLow = u.attackVariant === 1;
      let nsJab = 0;
      let thrustTilt = 0;
      if (ap < 0.28) {
        const t = smoothstep(ap / 0.28);
        nsJab = -9.5 * t;
        thrustTilt = (isLow ? -0.18 : -0.11) * t;
      } else if (ap < 0.52) {
        const t = easeInQuad((ap - 0.28) / 0.24);
        nsJab = lerp(-9.5, 24.0, t) - impactShudder * 18;
        thrustTilt = lerp(isLow ? -0.18 : -0.11, 0.06, t);
      } else {
        const t = smoothstep((ap - 0.52) / 0.48);
        nsJab = 24.0 * (1 - t);
        thrustTilt = 0.06 * (1 - t);
      }
      targetHandX = 16 + nsJab;
      targetHandY = isLow ? 3.5 - nsJab * 0.14 : -3.5;
      targetSpearRot = Math.PI * 0.48 + thrustTilt;
      elbowBend = isLow ? 1 : -1;
    } else {
      targetHandX = lerp(targetHandX, 14, blk);
      targetHandY = lerp(targetHandY, -5, blk);
      targetSpearRot = lerp(targetSpearRot, Math.PI * 0.46, blk);
      if (blk > 0.45) elbowBend = -1;
    }

    const targetShX = lerp(lerp(1, 4.5 + walkCycle * 1.8, run * loco), 10.5, blk) + recoilX;
    const targetShY = lerp(11 + walkCycle * 0.8, 4.2, blk);
    const targetShRot = recoilX * 0.04 + (run * loco * 0.12 * (1 - blk));

    const arms = smoothArmsPose(
      rig,
      {
        frontHandX: targetHandX,
        frontHandY: targetHandY,
        weaponRot: targetSpearRot,
        shieldX: targetShX,
        shieldY: targetShY,
        shieldRot: targetShRot,
      },
      isThrusting || isFlinging ? 36 : 20
    );

    ctx.strokeStyle = args.backBodyColor || args.bodyColor;
    drawIKArm(ctx, -3, 1, arms.shieldX - 2, arms.shieldY, upperArm, foreArm, 1);
    ctx.strokeStyle = args.bodyColor;
    drawIKArm(ctx, 0, 0, arms.frontHandX, arms.frontHandY, upperArm, foreArm, elbowBend);

    const nSpearImg = getLoadedImage(ASSETS.equip.nativeSpear);
    ctx.save();
    ctx.translate(arms.frontHandX, arms.frontHandY);
    ctx.rotate(arms.weaponRot);
    if (nSpearImg) {
      const nsh = 76;
      const nsw = clamp(nsh * (nSpearImg.naturalWidth / nSpearImg.naturalHeight), 9, 18);
      ctx.drawImage(nSpearImg, -nsw * 0.55, -nsh * 0.62, nsw, nsh);
    } else {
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

    if (isThrusting && ap >= 0.28 && ap <= 0.56) {
      ctx.strokeStyle = 'rgba(255, 245, 210, 0.74)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(arms.frontHandX + 10, arms.frontHandY);
      ctx.lineTo(arms.frontHandX + 38, arms.frontHandY);
      ctx.stroke();
    }
    if (isFlinging && flingP >= 0.52 && flingP <= 0.80) {
      const ft = (flingP - 0.52) / 0.28;
      ctx.strokeStyle = `rgba(255, 240, 200, ${(Math.sin(ft * Math.PI) * 0.78).toFixed(3)})`;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(arms.frontHandX + 10, arms.frontHandY + 4, 30, -1.1, 0.35);
      ctx.stroke();
    }

    const nShieldImg = getLoadedImage(ASSETS.equip.nativeShield);
    ctx.save();
    ctx.translate(arms.shieldX, arms.shieldY);
    ctx.rotate(arms.shieldRot);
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

    if (recoilP > 0.30) {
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
    ctx.restore();

    ctx.restore();
    return;
  }

  // ---- SWORDWRATH / ELITE SWORDWRATH / CLUBMAN / MINION ----
  // True direct shoulder-space 2-bone IK (zero rigid arm rotation, zero hand-on-hip, zero crotch-stabbing sprint!)
  // Blade angle convention: 0 = straight UP, +PI/2 = FORWARD (+x), -PI/2 = BACKWARD (-x).
  const flourish = u.idleFlourish as string | undefined;
  const isInspecting = u.state === 'idle' && flourish === 'inspect' && blk < 0.2;
  const isWristSpin = u.state === 'idle' && flourish === 'wrist_spin' && blk < 0.2;
  const isArmShake = u.state === 'idle' && flourish === 'arm_shake' && blk < 0.2;

  const breathDrift = Math.sin(rig.breathPhase) * 0.035;
  const breathY = Math.sin(rig.breathPhase) * 0.55;

  // Helper: convert shoulder polar arc (angle 0 = +x forward, -PI/2 = up, +PI/2 = down) -> (x, y)
  const arcPos = (ang: number, r: number): [number, number] => [Math.cos(ang) * r, Math.sin(ang) * r];
  const backArcPos = (ang: number, r: number): [number, number] => [-2 + Math.cos(ang) * r, 1.2 + Math.sin(ang) * r];

  // Default poised martial Idle Guard:
  // - Sword hand comfortably forward at waist/chest ready guard (+13.9, +5.6)
  // - Blade angled heroically up-forward (+0.50 rad)
  // - Empty off-hand hanging sleekly & naturally down-back (r = 21.6px -> ZERO 叉腰, ZERO elbow kink!)
  const idleFrontAng = isClubman ? 0.49 : isMinion ? 0.60 : 0.38;
  const idleFrontR = isClubman ? 14.8 : isMinion ? 14.4 : 15.0;
  let [targetFrontHandX, targetFrontHandY] = arcPos(idleFrontAng, idleFrontR);
  targetFrontHandX -= isSwordwrath ? ucSaluteP * 2.0 : 0;
  targetFrontHandY += breathY - (isSwordwrath ? ucSaluteP * 11.5 : 0);

  let targetBladeAngle = isClubman
    ? 0.56 + breathDrift
    : isMinion
    ? 0.85 + breathDrift
    : 0.50 - ucSaluteP * 0.72 + breathDrift;

  const idleBackAng = isClubman ? 1.86 : isMinion ? 1.94 : 1.88;
  const idleBackR = isMinion ? 20.6 : 21.6;
  let [targetBackHandX, targetBackHandY] = backArcPos(idleBackAng, idleBackR);
  targetBackHandY += breathY * 0.4;

  let frontElbowBend: 1 | -1 = 1;
  let backElbowBend: 1 | -1 = 1;
  let isUpwardSlash = false;
  let useTwoHands = false;

  if (isInspecting) {
    // Lift sword gracefully in front of eyes tilting blade to admire the edge
    const tilt = Math.sin(time * 3.0 + u.id) * 0.24;
    targetFrontHandX = 12.8;
    targetFrontHandY = -2.5 + Math.sin(time * 3.0 + u.id) * 1.2;
    targetBladeAngle = -0.14 + tilt;
    [targetBackHandX, targetBackHandY] = backArcPos(1.88, 21.6);
  } else if (isWristSpin) {
    // Crisp continuous 360° sword wrist-spin flourish
    targetFrontHandX = 14.8;
    targetFrontHandY = 2.0 + Math.sin(time * 4.0 + u.id) * 1.4;
    targetBladeAngle = (time * 9.5 + u.id) % (Math.PI * 2);
    [targetBackHandX, targetBackHandY] = backArcPos(1.88, 21.6);
  } else if (isArmShake) {
    // Athletic forearm tension shake before battle
    const shVib = Math.sin(time * 28 + u.id) * 0.16;
    targetFrontHandX = 14.2 + Math.sin(time * 16 + u.id) * 1.2;
    targetFrontHandY = 8.5 + Math.cos(time * 16 + u.id) * 1.0;
    targetBladeAngle = 0.86 + shVib;
    [targetBackHandX, targetBackHandY] = backArcPos(1.88, 21.6);
  } else if (u.state === 'leap') {
    // Heroic two-handed airborne Leap Slam: high overhead windup -> explosive full-arc dive smash -> absorb!
    useTwoHands = ap < 0.86;
    if (ap < 0.46) {
      const t = smoothstep(ap / 0.46);
      const a = lerp(0.38, -2.05, t);
      const r = lerp(15.0, 18.8, t);
      [targetFrontHandX, targetFrontHandY] = arcPos(a, r);
      targetBladeAngle = lerp(0.50, -0.82, t);
    } else if (ap < 0.78) {
      const t = easeInQuad((ap - 0.46) / 0.32);
      const a = lerp(-2.05, 0.72, t);
      const r = 20.4;
      [targetFrontHandX, targetFrontHandY] = arcPos(a, r);
      targetBladeAngle = lerp(-0.82, 2.08, t) - impactShudder;
    } else {
      const t = smoothstep((ap - 0.78) / 0.22);
      const a = lerp(0.72, 0.38, t);
      const r = lerp(20.4, 15.0, t);
      [targetFrontHandX, targetFrontHandY] = arcPos(a, r);
      targetBladeAngle = lerp(2.08, 0.50, t);
    }
    if (useTwoHands) {
      targetBackHandX = targetFrontHandX - 2.0;
      targetBackHandY = targetFrontHandY + 2.8;
    }
  } else if (u.state === 'attack') {
    if (isClubman || isMinion) useTwoHands = true;

    if (isMinion) {
      // 3 frantic two-handed Minion hack arcs!
      const mv = u.attackVariant % 3;
      if (mv === 1) {
        isUpwardSlash = true;
        const a =
          ap < 0.28
            ? lerp(0.60, 1.12, smoothstep(ap / 0.28))
            : ap < 0.56
            ? lerp(1.12, -1.10, easeOutCubic((ap - 0.28) / 0.28))
            : lerp(-1.10, 0.60, smoothstep((ap - 0.56) / 0.44));
        [targetFrontHandX, targetFrontHandY] = arcPos(a, 18.5);
        targetBladeAngle =
          ap < 0.28
            ? lerp(0.85, 2.05, smoothstep(ap / 0.28))
            : ap < 0.56
            ? lerp(2.05, -0.62, easeOutCubic((ap - 0.28) / 0.28))
            : lerp(-0.62, 0.85, smoothstep((ap - 0.56) / 0.44));
      } else {
        const peakA = mv === 2 ? -2.35 : -2.05;
        const endA = mv === 2 ? 0.42 : 0.66;
        const a =
          ap < 0.28
            ? lerp(0.60, peakA, smoothstep(ap / 0.28))
            : ap < 0.55
            ? lerp(peakA, endA, easeInQuad((ap - 0.28) / 0.27))
            : lerp(endA, 0.60, smoothstep((ap - 0.55) / 0.45));
        [targetFrontHandX, targetFrontHandY] = arcPos(a, 19.0);
        targetBladeAngle =
          ap < 0.28
            ? lerp(0.85, -0.95, smoothstep(ap / 0.28))
            : ap < 0.55
            ? lerp(-0.95, 1.98, easeInQuad((ap - 0.28) / 0.27))
            : lerp(1.98, 0.85, smoothstep((ap - 0.55) / 0.45));
      }
      targetBackHandX = targetFrontHandX - 1.8;
      targetBackHandY = targetFrontHandY + 2.5;
    } else if (u.attackVariant === 1) {
      // Combo Hit 2: Explosive Low-to-High Rising Uppercut Slash!
      isUpwardSlash = true;
      if (ap < 0.28) {
        const t = smoothstep(ap / 0.28);
        const a = lerp(0.38, 0.96, t);
        const r = lerp(15.0, 17.0, t);
        [targetFrontHandX, targetFrontHandY] = arcPos(a, r);
        targetBladeAngle = lerp(0.50, 1.95, t);
        [targetBackHandX, targetBackHandY] = backArcPos(lerp(1.88, 2.56, t), 21.65);
      } else if (ap < 0.54) {
        const t = easeOutCubic(Math.min(1, ((ap - 0.28) / 0.26) * 1.12));
        const a = lerp(0.96, -1.08, t);
        [targetFrontHandX, targetFrontHandY] = arcPos(a, 19.8);
        targetBladeAngle = lerp(1.95, -0.62, t) + impactShudder;
        // Full-extension sleek rear counterbalance arm (r = 21.65px -> ZERO elbow kink!)
        [targetBackHandX, targetBackHandY] = backArcPos(lerp(2.56, 2.66, t), 21.65);
      } else {
        const t = smoothstep((ap - 0.54) / 0.46);
        const a = lerp(-1.08, 0.38, t);
        const r = lerp(19.8, 15.0, t);
        [targetFrontHandX, targetFrontHandY] = arcPos(a, r);
        targetBladeAngle = lerp(-0.62, 0.50, t);
        [targetBackHandX, targetBackHandY] = backArcPos(lerp(2.66, 1.88, t), 21.6);
      }
    } else if (u.attackVariant === 2) {
      // Combo Hit 3: Deep Coiled Backswing -> Lunging Decapitating Execution Cleave!
      if (ap < 0.30) {
        const t = smoothstep(ap / 0.30);
        const a = lerp(0.38, -2.42, t);
        const r = lerp(15.0, 18.8, t);
        [targetFrontHandX, targetFrontHandY] = arcPos(a, r);
        targetBladeAngle = lerp(0.50, -1.12, t);
        [targetBackHandX, targetBackHandY] = backArcPos(lerp(1.88, 0.26, t), lerp(21.6, 15.2, t));
      } else if (ap < 0.56) {
        const t = easeInQuad(Math.min(1, ((ap - 0.30) / 0.26) * 1.12));
        const a = lerp(-2.42, 0.34, t);
        [targetFrontHandX, targetFrontHandY] = arcPos(a, 20.8);
        targetBladeAngle = lerp(-1.12, 1.82, t) - impactShudder;
        // Polar sweep to full-extension straight rear counterbalance (ZERO chest clip, ZERO kink!)
        const bt = easeOutCubic(t);
        [targetBackHandX, targetBackHandY] = backArcPos(lerp(0.26, 2.64, bt), lerp(15.2, 21.7, bt));
      } else {
        const t = smoothstep((ap - 0.56) / 0.44);
        const a = lerp(0.34, 0.38, t);
        const r = lerp(20.8, 15.0, t);
        [targetFrontHandX, targetFrontHandY] = arcPos(a, r);
        targetBladeAngle = lerp(1.82, 0.50, t);
        [targetBackHandX, targetBackHandY] = backArcPos(lerp(2.64, 1.88, t), 21.6);
      }
    } else {
      // Combo Hit 1: Crisp Overhead Diagonal Chop with explosive wrist snap!
      if (ap < 0.28) {
        const t = smoothstep(ap / 0.28);
        const a = lerp(0.38, -2.14, t);
        const r = lerp(15.0, 18.5, t);
        [targetFrontHandX, targetFrontHandY] = arcPos(a, r);
        targetBladeAngle = lerp(0.50, -0.85, t);
        [targetBackHandX, targetBackHandY] = backArcPos(lerp(1.88, 0.34, t), lerp(21.6, 14.6, t));
      } else if (ap < 0.54) {
        const t = easeInQuad(Math.min(1, ((ap - 0.28) / 0.26) * 1.14));
        const a = lerp(-2.14, 0.62, t);
        [targetFrontHandX, targetFrontHandY] = arcPos(a, 20.2);
        targetBladeAngle = lerp(-0.85, 2.05, t) - impactShudder;
        const bt = easeOutCubic(t);
        [targetBackHandX, targetBackHandY] = backArcPos(lerp(0.34, 2.60, bt), lerp(14.6, 21.65, bt));
      } else {
        const t = smoothstep((ap - 0.54) / 0.46);
        const a = lerp(0.62, 0.38, t);
        const r = lerp(20.2, 15.0, t);
        [targetFrontHandX, targetFrontHandY] = arcPos(a, r);
        targetBladeAngle = lerp(2.05, 0.50, t);
        [targetBackHandX, targetBackHandY] = backArcPos(lerp(2.60, 1.88, t), 21.6);
      }
    }

    if (useTwoHands) {
      targetBackHandX = targetFrontHandX - 1.8;
      targetBackHandY = targetFrontHandY + 2.6;
    }
  } else {
    // ---- SMOOTH POLAR-ARC LOCOMOTION & PARRY BLEND ----
    // Idle <-> Martial Walk <-> Iconic Heroic Trailing-Blade Sprint <-> Two-Handed Parry Block!
    // Polar interpolation guarantees arms swing cleanly around the side during transitions (ZERO torso clip!)
    let freeFrontX = targetFrontHandX;
    let freeFrontY = targetFrontHandY;
    let freeBladeA = targetBladeAngle;
    let freeBackX = targetBackHandX;
    let freeBackY = targetBackHandY;

    if (isClubman) {
      const moveFrontAng = 0.52 - walkCycle * 0.16;
      const moveFrontR = 15.0 + walkCycle * 1.6;
      [freeFrontX, freeFrontY] = arcPos(lerp(idleFrontAng, moveFrontAng, loco), lerp(idleFrontR, moveFrontR, loco));
      freeFrontY += breathY * (1 - loco);
      freeBladeA = lerp(0.56 + breathDrift, 0.72 + walkCycle * 0.16, loco);

      const moveBackAng = 1.66 + walkCycle * 0.42;
      const moveBackR = walkCycle > 0 ? lerp(21.2, 21.7, walkCycle) : lerp(21.2, 19.8, -walkCycle);
      [freeBackX, freeBackY] = backArcPos(lerp(idleBackAng, moveBackAng, loco), lerp(idleBackR, moveBackR, loco));
    } else if (isMinion) {
      // Minion sprints with dagger arm fully extended behind back & free arm clawing forward!
      const moveFrontAng = 2.74 + walkCycle * 0.10;
      const moveFrontR = 21.65;
      [freeFrontX, freeFrontY] = arcPos(lerp(idleFrontAng, moveFrontAng, loco), lerp(idleFrontR, moveFrontR, loco));
      freeBladeA = lerp(0.85 + breathDrift, -1.48 + walkCycle * 0.14, loco);

      const moveBackAng = 0.58 + walkCycle * 0.36;
      const moveBackR = 13.8 - walkCycle * 1.8;
      [freeBackX, freeBackY] = backArcPos(lerp(idleBackAng, moveBackAng, loco), lerp(idleBackR, moveBackR, loco));
    } else {
      // SWORDWRATH:
      // - Walk (run = 0): crisp poised ready march with natural pendulum off-arm swing
      // - Sprint (run = 1): heroic samurai sprint — sword arm FULLY EXTENDED behind back (r = 21.75px,
      //   ZERO elbow kink, ZERO hip overlap, ZERO ground poke!) with blade streaming sleekly back (-1.46 rad),
      //   while empty front arm pumps dynamically like a real sprinter!
      const walkFrontAng = 0.44 - walkCycle * 0.14;
      const walkFrontR = 15.2 + walkCycle * 1.4;
      const walkBladeA = 0.64 + walkCycle * 0.12;
      const walkBackAng = 1.66 + walkCycle * 0.42;
      const walkBackR = walkCycle > 0 ? lerp(21.1, 21.7, walkCycle) : lerp(21.1, 19.6, -walkCycle);

      const sprintFrontAng = 2.74 + walkCycle * 0.10;
      const sprintFrontR = 21.75;
      const sprintBladeA = -1.46 + walkCycle * 0.11;
      const sprintBackAng = 0.58 + walkCycle * 0.44;
      const sprintBackR = 13.4 - walkCycle * 2.2;

      const moveFrontAng = lerp(walkFrontAng, sprintFrontAng, run);
      const moveFrontR = lerp(walkFrontR, sprintFrontR, run);
      const moveBladeA = lerp(walkBladeA, sprintBladeA, run);
      const moveBackAng = lerp(walkBackAng, sprintBackAng, run);
      const moveBackR = lerp(walkBackR, sprintBackR, run);

      const fAng = lerp(idleFrontAng, moveFrontAng, loco);
      const fR = lerp(idleFrontR, moveFrontR, loco);
      [freeFrontX, freeFrontY] = arcPos(fAng, fR);
      freeFrontX -= ucSaluteP * 2.0 * (1 - loco);
      freeFrontY += (breathY - ucSaluteP * 11.5) * (1 - loco);
      freeBladeA = lerp(targetBladeAngle, moveBladeA, loco);

      const bAng = lerp(idleBackAng, moveBackAng, loco);
      const bR = lerp(idleBackR, moveBackR, loco);
      [freeBackX, freeBackY] = backArcPos(bAng, bR);
      freeBackY += breathY * 0.4 * (1 - loco);
    }

    // Two-handed crisp upright Parry Block stance smoothly blended by `blk` (0..1)!
    if (!isMinion && blk > 0.01) {
      const parryRec = shieldSpringX * 0.85 - recoilP * 2.8;
      const guardFrontX = 13.0 + parryRec;
      const guardFrontY = 3.2 - parryRec * 0.25;
      const guardBackX = 11.4 + parryRec;
      const guardBackY = 7.2 - parryRec * 0.25;
      const guardBladeA = (isClubman ? 0.08 : -0.16) + parryRec * 0.065;

      targetFrontHandX = lerp(freeFrontX, guardFrontX, blk);
      targetFrontHandY = lerp(freeFrontY, guardFrontY, blk);
      targetBackHandX = lerp(freeBackX, guardBackX, blk);
      targetBackHandY = lerp(freeBackY, guardBackY, blk);
      targetBladeAngle = lerp(freeBladeA, guardBladeA, blk);
    } else {
      targetFrontHandX = freeFrontX;
      targetFrontHandY = freeFrontY;
      targetBackHandX = freeBackX;
      targetBackHandY = freeBackY;
      targetBladeAngle = freeBladeA;
    }
  }

  // Smooth all hand & blade channels (note: wrist_spin bypasses angle damping so continuous spin stays crisp!)
  const crisp = u.state === 'attack' || u.state === 'leap' ? 42 : 18;
  const arms = smoothArmsPose(
    rig,
    {
      frontHandX: targetFrontHandX,
      frontHandY: targetFrontHandY,
      backHandX: targetBackHandX,
      backHandY: targetBackHandY,
      weaponRot: targetBladeAngle,
    },
    isWristSpin ? 120 : crisp
  );
  const drawBladeAngle = isWristSpin ? targetBladeAngle : arms.weaponRot;

  // Back arm (naturally hangs/pumps/counterbalances, or reinforces grip during Parry / Leap / Two-hand attacks!)
  ctx.strokeStyle = args.backBodyColor || args.bodyColor;
  drawIKArm(ctx, -2, 1.2, arms.backHandX, arms.backHandY, upperArm, foreArm, backElbowBend);
  ctx.strokeStyle = args.bodyColor;

  // Front sword-wielding 2-bone IK arm directly in shoulder space!
  const grip = drawIKArm(ctx, 0, 0, arms.frontHandX, arms.frontHandY, upperArm, foreArm, frontElbowBend);

  // ---- MULTI-LAYERED CRISP TAPERED CRESCENT SLASH SMEAR LOCKED TO ACTUAL BLADE TIP! ----
  if (
    (isSwordwrath && ((u.state === 'attack' && ap >= 0.28 && ap <= 0.62) || (u.state === 'leap' && ap >= 0.48 && ap <= 84 / 100))) ||
    (isMinion && u.state === 'attack' && ap >= 0.28 && ap <= 0.62) ||
    (isClubman && u.state === 'attack' && ap >= 0.30 && ap <= 0.62)
  ) {
    const bladeLen = isMinion ? 25 : isClubman ? 26 : 33 + u.weaponTier * 1.9;
    const tipX = grip.ex + Math.sin(drawBladeAngle) * bladeLen;
    const tipY = grip.ey - Math.cos(drawBladeAngle) * bladeLen;
    const pivotX = grip.ex * 0.42;
    const pivotY = grip.ey * 0.42;
    const smearR = Math.hypot(tipX - pivotX, tipY - pivotY) + 1.5;
    const leadAngle = Math.atan2(tipY - pivotY, tipX - pivotX);
    const sweepSpan = u.state === 'leap' ? 1.68 : u.attackVariant === 2 ? 1.42 : isMinion ? 1.15 : 1.24;
    const trailAngle = isUpwardSlash ? leadAngle + sweepSpan : leadAngle - sweepSpan;
    const smearColor = isMinion
      ? 'rgba(220, 226, 236, 0.64)'
      : isClubman
      ? 'rgba(215, 185, 138, 0.50)'
      : u.state === 'leap'
      ? 'rgba(255, 232, 76, 0.92)'
      : visualSkin === 'vamp'
      ? 'rgba(53, 243, 255, 0.86)'
      : visualSkin === 'voltaic'
      ? 'rgba(77, 230, 255, 0.90)'
      : visualSkin === 'pyroblaze' || visualSkin === 'lava'
      ? 'rgba(255, 134, 28, 0.88)'
      : u.rageTimer > 0
      ? 'rgba(255, 48, 28, 0.90)'
      : u.weaponTier >= 3
      ? 'rgba(255, 224, 96, 0.86)'
      : 'rgba(255, 252, 236, 0.78)';

    drawTaperedCrescentSmear(ctx, pivotX, pivotY, smearR, Math.max(14, smearR * 0.54), trailAngle, leadAngle, !isUpwardSlash, smearColor);
    if (isSwordwrath) {
      drawTaperedCrescentSmear(
        ctx,
        pivotX,
        pivotY,
        smearR + 1.2,
        Math.max(18, smearR * 0.84),
        isUpwardSlash ? leadAngle + sweepSpan * 0.52 : leadAngle - sweepSpan * 0.52,
        leadAngle,
        !isUpwardSlash,
        'rgba(255, 255, 255, 0.68)'
      );
    }
  }

  if (isClubman) {
    drawClubmanClub(grip.ex, grip.ey, drawBladeAngle);
  } else if (isMinion) {
    const mbImg = getLoadedImage(ASSETS.equip.minionBlade);
    ctx.save();
    ctx.translate(grip.ex, grip.ey);
    ctx.rotate(drawBladeAngle);
    if (mbImg) {
      const mh = 34;
      const mw = mh * (mbImg.naturalWidth / mbImg.naturalHeight);
      ctx.rotate(-0.785);
      ctx.drawImage(mbImg, -mw * 0.16, -mh * 0.84, mw, mh);
    } else {
      ctx.strokeStyle = '#8a6220';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(0, -3);
      ctx.stroke();
      ctx.fillStyle = '#c4c7cc';
      ctx.beginPath();
      ctx.moveTo(-2, -3);
      ctx.lineTo(0, -26);
      ctx.lineTo(4, -12);
      ctx.lineTo(2, -3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (skinSwordImg) {
    const sh = swordMeta.heightBase + (visualSkin === 'classic' ? 0 : u.weaponTier * 1.4);
    const sw = sh * (skinSwordImg.naturalWidth / skinSwordImg.naturalHeight);
    ctx.save();
    ctx.translate(grip.ex, grip.ey);
    ctx.rotate(drawBladeAngle - swordMeta.naturalAngle);
    ctx.drawImage(skinSwordImg, -sw * swordMeta.pivotX, -sh * swordMeta.pivotY, sw, sh);
    if (isInspecting && Math.sin(time * 5 + u.id) > 0.6) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(4, -sh * 0.45, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else {
    const bladeLen = 24 + u.weaponTier * 2.5;
    ctx.save();
    ctx.translate(grip.ex, grip.ey);
    ctx.rotate(drawBladeAngle);
    ctx.strokeStyle = '#c99b18';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(4, 0);
    ctx.stroke();
    ctx.fillStyle = u.weaponTier >= 3 ? '#e5be24' : '#d9e0e8';
    ctx.beginPath();
    ctx.moveTo(-2.2, 0);
    ctx.lineTo(0, -bladeLen);
    ctx.lineTo(2.4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Crisp metallic parry arc & deflection spark fan when blocking!
  if (!isMinion && blk > 0.55) {
    ctx.save();
    ctx.globalAlpha *= smoothstep((blk - 0.55) / 0.45);
    const gx = arms.frontHandX + 1.5;
    const gy = arms.frontHandY - 8;
    ctx.strokeStyle = recoilP > 0.25 ? 'rgba(255, 252, 184, 0.96)' : 'rgba(255, 248, 200, 0.62)';
    ctx.lineWidth = recoilP > 0.25 ? 2.8 : 1.8;
    ctx.beginPath();
    ctx.arc(gx + 1.5, gy, 12.5, -0.88, 0.88);
    ctx.stroke();
    if (recoilP > 0.28) {
      ctx.strokeStyle = '#fff8bd';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 5; i++) {
        const a = -0.95 + i * 0.48;
        ctx.beginPath();
        ctx.moveTo(gx + 3, gy);
        ctx.lineTo(gx + 3 + Math.cos(a) * (10 + (1 - recoilP) * 6), gy + Math.sin(a) * (10 + (1 - recoilP) * 6));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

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
