import { BattleUnit, SkinId } from '../../types/game';
import { ASSETS, getLoadedImage } from '../../assets/AssetLoader';
import { WeaponsAndArmsArgs } from './types';
import { clamp, drawIKArm, smoothstep } from './kinematics';

// Safe optional lookup for upcoming split Kai Rider sub-sprites from asset-fixer
// (`eq_kai_saddle.png` / `eq_kai_rider_body.png`) without requiring AssetLoader edits here.
function getOptionalEquipUrl(key: string): string | undefined {
  return (ASSETS.equip as Record<string, string | undefined>)[key];
}

// ============================================================================
// GIANT / BOSS / KAI RIDER MOUNTED & DRAGGED PROPS
// ============================================================================

export function drawMountedDeadkai(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  _hipX: number,
  _hipY: number,
  shoulderX: number,
  shoulderY: number,
  time: number,
  summonP: number
): void {
  const isAttacking = u.state === 'attack';
  const ap = isAttacking ? u.attackAnimProgress : 0;
  // Rider leans forward slightly with the Giant's tree smash, or arches upright raising hands during Summon!
  const smashLean = isAttacking
    ? ap < 0.38
      ? -0.09 * smoothstep(ap / 0.38)
      : ap < 0.62
      ? -0.09 + 0.24 * ((ap - 0.38) / 0.24)
      : 0.15 * (1 - (ap - 0.62) / 0.38)
    : 0;
  const summonArc = summonP > 0 ? Math.sin(clamp(summonP, 0, 1) * Math.PI) : 0;
  const bob = summonArc > 0 ? -summonArc * 5.2 : Math.sin(time * 4 + u.id) * 1.1;

  const saddleUrl = getOptionalEquipUrl('kaiSaddle');
  const riderBodyUrl = getOptionalEquipUrl('kaiRiderBody');
  const saddleImg = saddleUrl ? getLoadedImage(saddleUrl) : null;
  const riderBodyImg = riderBodyUrl ? getLoadedImage(riderBodyUrl) : null;
  const topFallbackImg = getLoadedImage(ASSETS.equip.kaiRiderTop);

  ctx.save();
  ctx.translate(shoulderX - 10, shoulderY + 12 + bob);

  if (saddleImg && riderBodyImg) {
    // Split saddle + animated Deadkai rider silhouette (zero chroma-keyed torso holes!)
    const sh = 38;
    const sw = sh * (saddleImg.naturalWidth / Math.max(1, saddleImg.naturalHeight));
    ctx.drawImage(saddleImg, -sw * 0.56, -sh * 0.56, sw, sh);

    ctx.save();
    ctx.translate(0, -10);
    ctx.rotate(smashLean - summonArc * 0.16);
    const rh = 40;
    const rw = rh * (riderBodyImg.naturalWidth / Math.max(1, riderBodyImg.naturalHeight));
    ctx.drawImage(riderBodyImg, -rw * 0.52, -rh * 0.88, rw, rh);
    drawDeadkaiRiderSummonHands(ctx, summonArc, time, u.id);
    ctx.restore();
  } else if (topFallbackImg) {
    // Fallback to single composite eq_kai_rider_top.png while split assets load/exist
    const dh = 54;
    const dw = dh * (topFallbackImg.naturalWidth / Math.max(1, topFallbackImg.naturalHeight));
    ctx.save();
    ctx.rotate(smashLean * 0.65);
    ctx.drawImage(topFallbackImg, -dw * 0.55, -dh * 0.78, dw, dh);
    drawDeadkaiRiderSummonHands(ctx, summonArc, time, u.id);
    ctx.restore();
  }

  // Necromantic purple cast aura radiating from the mounted Deadkai during Deads Rise kneel ritual
  if (summonArc > 0.04) {
    ctx.save();
    ctx.globalAlpha = summonArc * 0.88;
    const glow = ctx.createRadialGradient(2, -32, 3, 2, -32, 26);
    glow.addColorStop(0, 'rgba(244, 214, 255, 0.92)');
    glow.addColorStop(0.42, 'rgba(182, 86, 255, 0.62)');
    glow.addColorStop(1, 'rgba(120, 32, 198, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(2, -32, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawDeadkaiRiderSummonHands(
  ctx: CanvasRenderingContext2D,
  summonArc: number,
  time: number,
  unitId: number
): void {
  if (summonArc <= 0.04) return;
  const raise = summonArc * 11;
  const pulse = 1 + Math.sin(time * 16 + unitId) * 0.18;
  ctx.save();
  ctx.strokeStyle = '#0f1820';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Left & right raised necromancer arms invoking Riser Deads
  drawIKArm(ctx, -4, -18, -11, -29 - raise, 9, 8.5, -1);
  drawIKArm(ctx, 4, -18, 12, -30 - raise, 9, 8.5, 1);

  for (const [ox, oy] of [
    [-11, -29 - raise],
    [12, -30 - raise],
  ]) {
    ctx.fillStyle = '#e7b8ff';
    ctx.shadowColor = '#b44cff';
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(ox, oy, 2.8 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ============================================================================
// GIANT / GRIFFON / FINAL BOSS DRAGGED CORPSE & OVERHEAD CORPSE SLAM (p = 0.62!)
// ============================================================================

export function drawGiantDraggedCorpse(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  hipX: number,
  hipY: number,
  shoulderX: number,
  shoulderY: number,
  walkCycle: number,
  bodyColor: string
): void {
  // SW:L Giant Dead is strictly bare-handed — NEVER drags a corpse!
  if (u.type === 'giant_dead') return;

  ctx.save();
  ctx.strokeStyle = bodyColor;
  ctx.fillStyle = bodyColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const isCorpseSlam = u.state === 'attack' && u.attackVariant === 1;
  if (isCorpseSlam) {
    // Synchronized Corpse Slam: windup 0..0.38 -> whip slam hitting y=0 at EXACT p=0.62 -> hold -> recover!
    const p = u.attackAnimProgress;
    let armAngle: number;
    let whipLag: number;
    if (p < 0.38) {
      const t = smoothstep(p / 0.38);
      armAngle = 2.35 - 4.30 * t; // +2.35 -> -1.95 rad (high behind head)
      whipLag = 0.32 * Math.sin(t * Math.PI);
    } else if (p < 0.62) {
      const t = (p - 0.38) / 0.24;
      const accel = t * t;
      armAngle = -1.95 + 2.87 * accel; // -1.95 -> +0.92 rad (corpse head slams right at y = 0!)
      whipLag = -0.34 * Math.sin(t * Math.PI);
    } else if (p < 0.72) {
      armAngle = 0.92 + Math.sin((p - 0.62) * 75) * 0.03;
      whipLag = 0.08 * (1 - (p - 0.62) / 0.1);
    } else {
      const t = smoothstep((p - 0.72) / 0.28);
      armAngle = 0.92 + 1.43 * t; // +0.92 -> +2.35 rad
      whipLag = 0.16 * Math.sin(t * Math.PI);
    }

    const shOriginX = shoulderX - 3;
    const shOriginY = shoulderY + 3;
    const handX = shOriginX + Math.cos(armAngle) * 26;
    const handY = shOriginY + Math.sin(armAngle) * 26;

    // Giant's taut slamming arm reaching wrist -> corpse ankle
    ctx.lineWidth = 8.8;
    ctx.beginPath();
    ctx.moveTo(shOriginX, shOriginY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Articulated limp corpse whipping behind the held ankle with trailing arms (NEVER jutting past head!)
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(armAngle + whipLag);

    ctx.lineWidth = 6.0;
    // Held leg (ankle at 0,0 -> hip at 11,0) & bent second leg from hip
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(11, 0);
    ctx.moveTo(11, 0);
    ctx.lineTo(15, -10);
    ctx.lineTo(22, -4);
    ctx.stroke();

    // Torso (hip -> shoulder) with secondary whip lag on upper body & head
    ctx.save();
    ctx.translate(11, 0);
    ctx.rotate(whipLag * 0.7);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(17, 2);
    // Trailing limp arms dragging BEHIND shoulder (along swing trail, never past skull!)
    const trailDir = p >= 0.38 && p < 0.65 ? -1 : 1;
    ctx.moveTo(15, 2);
    ctx.lineTo(5, 2 + trailDir * 11);
    ctx.moveTo(16, 2);
    ctx.lineTo(8, 2 + trailDir * 14);
    ctx.stroke();
    // Corpse head slammed forward into turf at local (21, 2) -> world y ≈ 0 at p=0.62!
    ctx.beginPath();
    ctx.arc(21, 2, 5.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();

    // Motion swoosh & ground impact ring synced right under slammed corpse head!
    if (p >= 0.42 && p <= 0.68) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 240, 200, 0.50)';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.arc(shOriginX + 8, shOriginY + 4, 52, -1.75, 0.88);
      ctx.stroke();
      ctx.restore();
    }
    if (p >= 0.59 && p <= 0.88) {
      const gt = (p - 0.59) / 0.29;
      ctx.save();
      ctx.strokeStyle = `rgba(235, 200, 130, ${Math.max(0, 0.88 - gt * 0.88)})`;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.ellipse(shOriginX + 34, -2, 11 + gt * 38, 3.6 + gt * 8.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // Idle / Walk / Club-Smash: taut back arm dragging limp corpse by the ankle (exact giant_3_full.png silhouette!)
  const dragBob = Math.abs(walkCycle) * 1.8;
  const ankleX = hipX - 20;
  const ankleY = -14 - dragBob * 0.4;
  const corpseHipX = hipX - 30;
  const corpseHipY = -7 - dragBob * 0.2;
  const corpseShoulderX = hipX - 43;
  const corpseShoulderY = -4;

  // Giant's back dragging arm reaching straight down-back to corpse's ankle
  ctx.lineWidth = 8.4;
  drawIKArm(ctx, shoulderX - 3, shoulderY + 5, ankleX, ankleY, 24, 24, -1);

  // Connected corpse body (dragged leg -> hip -> bent second leg -> torso -> head & trailing arms)
  ctx.lineWidth = 5.8;
  ctx.beginPath();
  ctx.moveTo(ankleX, ankleY);
  ctx.lineTo(corpseHipX, corpseHipY);
  ctx.lineTo(corpseShoulderX, corpseShoulderY);
  ctx.moveTo(corpseHipX, corpseHipY);
  ctx.lineTo(corpseHipX + 9, corpseHipY - 9);
  ctx.lineTo(corpseHipX + 8, -2.5);
  ctx.moveTo(corpseShoulderX, corpseShoulderY);
  ctx.lineTo(corpseShoulderX - 13, -6.5);
  ctx.moveTo(corpseShoulderX, corpseShoulderY);
  ctx.lineTo(corpseShoulderX - 15, -2.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(corpseShoulderX - 4, -5.2, 5.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ============================================================================
// STONE GIANT (Distinct Heavy Smash vs Shield Push + Ground-Slam Earthquake!)
// ============================================================================

export function drawStoneGiantArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const { u, sx, sy, walkCycle, upperArm, foreArm, layerPass } = args;
  const drawBack = !layerPass || layerPass === 'all' || layerPass === 'back';
  const drawFront = !layerPass || layerPass === 'all' || layerPass === 'front';

  const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
  const isEarthquake = (u.earthquakeAnimTimer || 0) > 0;
  const eqP = isEarthquake ? clamp(1 - (u.earthquakeAnimTimer || 0) / 0.72, 0, 1) : 0;
  const isShieldPush = u.state === 'attack' && u.attackVariant === 1;
  const isOverheadSmash = u.state === 'attack' && u.attackVariant !== 1;

  // Compute synchronized shield center (shX, shY) & tilt for every Stone Giant state
  let shX = sx + 8 + (u.state === 'move' ? walkCycle * 2.5 : 0);
  let shY = sy + 14 + (u.state === 'move' ? Math.abs(walkCycle) * 1.4 : 0);
  let shTilt = 0;
  let bashGlow = false;
  let pushBurstT = 0;

  // Back arm position (roaring/balance vs 2-hand shield hoist/shove)
  let backHandX = sx + 16 + walkCycle * 3;
  let backHandY = sy + 2;

  if (isEarthquake) {
    // SW:L Stone Giant Earthquake: hoist colossal stone shield high (0..0.42) ->
    // VIOLENT SLAM straight into groundY at p=0.56 (0.42..0.56) -> ground shudder hold (0.56..0.72) -> heave up!
    if (eqP < 0.42) {
      const t = smoothstep(eqP / 0.42);
      shX = sx + 8 - 4 * t;
      shY = sy + 14 - 30 * t; // raises high up to sy - 16
      shTilt = -0.35 * t;
      backHandX = shX - 6;
      backHandY = shY + 4;
    } else if (eqP < 0.56) {
      const t = (eqP - 0.42) / 0.14;
      const slam = t * t;
      const groundShieldY = -20; // sh=44 -> bottom edge kisses y=+2/0!
      shX = sx + 4 + 10 * slam;
      shY = (sy - 16) + (groundShieldY - (sy - 16)) * slam;
      shTilt = -0.35 + 0.48 * slam;
      backHandX = shX - 6;
      backHandY = shY - 2;
    } else if (eqP < 0.72) {
      const shudder = Math.sin((eqP - 0.56) * 95) * 1.6;
      shX = sx + 14;
      shY = -20 + shudder;
      shTilt = 0.13;
      bashGlow = true;
      backHandX = shX - 6;
      backHandY = shY - 2;
    } else {
      const t = smoothstep((eqP - 0.72) / 0.28);
      shX = sx + 14 - 6 * t;
      shY = -20 + (sy + 14 - -20) * t;
      shTilt = 0.13 * (1 - t);
      backHandX = sx + 16 * t + (shX - 6) * (1 - t);
      backHandY = (sy + 2) * t + (shY - 2) * (1 - t);
    }
  } else if (isShieldPush) {
    // Variant 1: Two-beat braced forward Shield Push (pierces Savage stun resist!)
    if (ap < 0.28) {
      const t = smoothstep(ap / 0.28);
      shX = sx + 8 - 11 * t;
      shY = sy + 14 - 4 * t;
      shTilt = -0.14 * t;
      backHandX = shX - 6;
      backHandY = shY;
    } else if (ap < 0.58) {
      const t = (ap - 0.28) / 0.3;
      const shove = t * t * (2 - t);
      shX = sx - 3 + 25 * shove;
      shY = sy + 10 + 2 * shove;
      shTilt = -0.14 + 0.24 * shove;
      backHandX = shX - 8;
      backHandY = shY + 1;
    } else if (ap < 0.74) {
      shX = sx + 22;
      shY = sy + 12;
      shTilt = 0.1;
      bashGlow = true;
      pushBurstT = (ap - 0.58) / 0.16;
      backHandX = shX - 8;
      backHandY = shY + 1;
    } else {
      const t = smoothstep((ap - 0.74) / 0.26);
      shX = sx + 22 - 14 * t;
      shY = sy + 12 + 2 * t;
      shTilt = 0.1 * (1 - t);
      backHandX = sx + 14 * t + (shX - 8) * (1 - t);
      backHandY = (sy + 2) * t + (shY + 1) * (1 - t);
    }
  } else if (isOverheadSmash) {
    // Variant 0: Heavy forearm/shield overhead slam down onto frontline enemies
    if (ap < 0.36) {
      const t = smoothstep(ap / 0.36);
      shX = sx + 8 - 10 * t;
      shY = sy + 14 - 24 * t;
      shTilt = -0.45 * t;
      backHandX = sx + 12 - 14 * t;
      backHandY = sy + 2 - 10 * t;
    } else if (ap < 0.6) {
      const t = (ap - 0.36) / 0.24;
      const slam = t * t;
      shX = sx - 2 + 20 * slam;
      shY = sy - 10 + 30 * slam;
      shTilt = -0.45 + 0.72 * slam;
      backHandX = sx - 2 + 20 * slam;
      backHandY = sy - 8 + 14 * slam;
    } else if (ap < 0.74) {
      shX = sx + 18;
      shY = sy + 20;
      shTilt = 0.27;
      bashGlow = true;
      backHandX = sx + 18;
      backHandY = sy + 6;
    } else {
      const t = smoothstep((ap - 0.74) / 0.26);
      shX = sx + 18 - 10 * t;
      shY = sy + 20 - 6 * t;
      shTilt = 0.27 * (1 - t);
      backHandX = sx + 16;
      backHandY = sy + 2;
    }
  }

  if (drawBack) {
    drawIKArm(ctx, sx - 2, sy + 2, backHandX, backHandY, upperArm, foreArm, isEarthquake || isShieldPush ? -1 : 1);
  }

  if (drawFront) {
    drawIKArm(ctx, sx + 1, sy + 3, shX - 4, shY, upperArm, foreArm, 1);

    ctx.save();
    ctx.translate(shX, shY);
    ctx.rotate(shTilt);
    drawStoneGiantShield(ctx, 0, 0, bashGlow);
    ctx.restore();

    // Wider stone shockwave arc & horizontal dust lines on Shield Push!
    if (isShieldPush && ap >= 0.54 && ap <= 0.84) {
      const pt = (ap - 0.54) / 0.3;
      ctx.save();
      ctx.strokeStyle = `rgba(220, 232, 246, ${Math.max(0, 0.9 - pt * 0.9)})`;
      ctx.lineWidth = 4.2 * (1 - pt * 0.4);
      ctx.beginPath();
      ctx.arc(shX + 6 + pt * 14, shY, 22 + pt * 18, -1.05, 1.05);
      ctx.stroke();
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(shX + 12 + pt * 22, shY, 16 + pt * 24, -0.78, 0.78);
      ctx.stroke();
      if (pushBurstT > 0) {
        ctx.strokeStyle = `rgba(205, 214, 224, ${0.75 * (1 - pushBurstT * 0.5)})`;
        for (const dy of [-10, 0, 12]) {
          ctx.beginPath();
          ctx.moveTo(shX + 14, shY + dy);
          ctx.lineTo(shX + 26 + pushBurstT * 14, shY + dy);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Ground fissure slam ring synced right under shield impact during Earthquake (p = 0.56)!
    if (isEarthquake && eqP >= 0.54 && eqP <= 0.9) {
      const rt = (eqP - 0.54) / 0.36;
      ctx.save();
      ctx.strokeStyle = `rgba(218, 228, 240, ${Math.max(0, 0.92 - rt * 0.92)})`;
      ctx.lineWidth = 4.0 * (1 - rt * 0.45);
      ctx.beginPath();
      ctx.ellipse(shX + 6, -2, 14 + rt * 44, 4.5 + rt * 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}

// ============================================================================
// GIANT / GRIFFON / FINAL BOSS / KAI RIDER ARMS & WEAPONS
// ============================================================================

export function drawGiantClassArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const {
    u, visualSkin, sx, sy, walkCycle,
    gearColor, accentColor, ucSaluteP, upperArm, foreArm, time, roarP, layerPass,
  } = args;

  // Guard: SW:L Giant Dead is strictly bare-handed — never draws a club or dragged corpse!
  if (u.type === 'giant_dead') {
    const drawBackDead = !layerPass || layerPass === 'all' || layerPass === 'back';
    const drawFrontDead = !layerPass || layerPass === 'all' || layerPass === 'front';
    const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
    const slam = u.state === 'attack'
      ? ap < 0.35
        ? -14 * smoothstep(ap / 0.35)
        : ap < 0.58
        ? -14 + 34 * ((ap - 0.35) / 0.23)
        : 20 * (1 - (ap - 0.58) / 0.42)
      : walkCycle * 4;
    if (drawBackDead) {
      drawIKArm(ctx, sx - 2, sy + 3, sx + 22 - walkCycle * 4, sy + 6 + slam * 0.65, upperArm, foreArm, 1);
    }
    if (drawFrontDead) {
      drawIKArm(ctx, sx + 2, sy + 2, sx + 24 + walkCycle * 4, sy - 2 + slam, upperArm, foreArm, 1);
    }
    return;
  }

  const drawBack = !layerPass || layerPass === 'all' || layerPass === 'back';
  const drawFront = !layerPass || layerPass === 'all' || layerPass === 'front';

  const isClubSmash = u.state === 'attack' && (u.attackVariant === 0 || u.type === 'kai_rider');
  const isCorpseSlam = u.state === 'attack' && u.attackVariant === 1 && u.type !== 'kai_rider';
  const isStomping = (u.earthquakeAnimTimer || 0) > 0;
  const isKaiRider = u.type === 'kai_rider';
  const walkBob = u.state === 'move' ? walkCycle * 0.09 : Math.sin(u.animTime * 2.4 + u.id) * 0.025;
  const roarLift = roarP && roarP > 0 ? Math.sin(clamp(roarP, 0, 1) * Math.PI) : 0;

  // Idle/Walk: hand lowered to (sx + 12, sy + 11) with natural downward elbow bend matching giant_3_full.png!
  // Club Smash: windup high behind head -> explosive ground strike at p=0.62 with handY = sy + 24 so club hits y = 0!
  let handX = sx + 12 + (u.state === 'move' ? walkCycle * 2.2 : 0);
  let handY = sy + 11 + walkBob * 12 - ucSaluteP * 9 - roarLift * 8;
  let clubWorldAngle = isKaiRider
    ? -2.42 + walkBob * 0.72 - ucSaluteP * 0.25
    : -2.32 + walkBob * 0.85 - ucSaluteP * 0.32 + roarLift * 0.28;

  if (isClubSmash) {
    const p = u.attackAnimProgress;
    // Keep Kai Rider's uprooted pine tree sweeping forward overhead (-2.42 -> -1.65 -> +0.36) so it NEVER flips upside-down!
    const idleA = isKaiRider ? -2.42 : -2.32;
    const peakA = isKaiRider ? -1.65 : -1.78;
    const slamA = isKaiRider ? 0.36 : u.type === 'griffon' || u.type === 'final_boss' ? 0.74 : 0.78;
    const slamHandX = isKaiRider ? sx + 18 : sx + 19;
    const slamHandY = isKaiRider ? sy + 20 : sy + 24;

    if (p < 0.38) {
      const t = smoothstep(p / 0.38);
      handX = sx + 12 - 16 * t;
      handY = sy + 11 - 28 * t;
      clubWorldAngle = idleA + (peakA - idleA) * t;
    } else if (p < 0.62) {
      const t = (p - 0.38) / 0.24;
      const accel = t * t;
      handX = sx - 4 + (slamHandX - (sx - 4)) * accel;
      handY = sy - 17 + (slamHandY - (sy - 17)) * accel;
      clubWorldAngle = peakA + (slamA - peakA) * accel;
    } else if (p < 0.74) {
      const shudder = Math.sin((p - 0.62) * 85) * 0.04;
      handX = slamHandX;
      handY = slamHandY;
      clubWorldAngle = slamA + shudder;
    } else {
      const t = smoothstep((p - 0.74) / 0.26);
      handX = slamHandX + (sx + 12 - slamHandX) * t;
      handY = slamHandY + (sy + 11 - slamHandY) * t;
      clubWorldAngle = slamA + (idleA - slamA) * t;
    }
  } else if (isCorpseSlam) {
    // Brace club steadily on shoulder while back arm whips corpse overhead
    handX = sx + 11;
    handY = sy + 10;
    clubWorldAngle = -2.38;
  } else if (isStomping) {
    const sp = clamp(1 - (u.earthquakeAnimTimer || 0) / 0.72, 0, 1);
    const lift = sp < 0.42 ? smoothstep(sp / 0.42) : 1 - smoothstep((sp - 0.42) / 0.58);
    handX = sx + 12 - 5 * lift;
    handY = sy + 11 - 12 * lift;
    clubWorldAngle = -2.32 + 0.45 * lift;
  }

  // Kai Rider back arm swings naturally (no dragged corpse)
  if (drawBack && isKaiRider) {
    drawIKArm(ctx, sx - 4, sy + 4, sx - 10 - walkCycle * 6, sy + 24, upperArm, foreArm, 1);
  }

  if (!drawFront) return;

  // Ground impact shockwave ring synced to Club Smash impact at p = 0.62!
  if (isClubSmash && u.attackAnimProgress >= 0.59 && u.attackAnimProgress <= 0.88) {
    const gt = (u.attackAnimProgress - 0.59) / 0.29;
    const ringX = isKaiRider ? sx + 74 : sx + 46;
    ctx.save();
    ctx.strokeStyle =
      u.type === 'griffon'
        ? `rgba(255, 132, 32, ${Math.max(0, 0.9 - gt * 0.9)})`
        : isKaiRider
        ? `rgba(195, 224, 212, ${Math.max(0, 0.8 - gt * 0.8)})`
        : `rgba(235, 200, 130, ${Math.max(0, 0.88 - gt * 0.88)})`;
    ctx.lineWidth = isKaiRider ? 3.0 : 3.8;
    ctx.beginPath();
    ctx.ellipse(ringX, -2, (isKaiRider ? 9 : 11) + gt * (isKaiRider ? 28 : 38), 3.6 + gt * 8.0, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Overhead smash crescent motion-blur arc
  if (isClubSmash && u.attackAnimProgress >= 0.4 && u.attackAnimProgress <= 0.66) {
    ctx.save();
    ctx.strokeStyle =
      u.type === 'griffon'
        ? 'rgba(255, 145, 36, 0.66)'
        : u.type === 'final_boss'
        ? 'rgba(255, 86, 62, 0.56)'
        : isKaiRider
        ? 'rgba(130, 218, 214, 0.46)'
        : 'rgba(255, 232, 175, 0.56)';
    ctx.lineWidth = 8.0;
    ctx.beginPath();
    ctx.arc(sx + 10, sy + 2, isKaiRider ? 56 : 48, isKaiRider ? -1.8 : -1.85, isKaiRider ? 0.38 : 0.76);
    ctx.stroke();
    ctx.restore();
  }

  // Articulated 2-bone IK front arm (elbow bends cleanly downward like giant_3_full.png!)
  drawIKArm(ctx, sx + 3, sy + 2, handX, handY, upperArm, foreArm, 1);

  ctx.save();
  ctx.translate(handX, handY);

  // 5A. KAI RIDER — Full-span Uprooted Pine Tree (`eq_kai_tree.png`)
  // Native root-grip sits at bottom-right (0.84, 0.72), canopy tip at top-left (0.05, 0.05) -> -2.667 rad.
  if (isKaiRider) {
    const kTree = getLoadedImage(ASSETS.equip.kaiTree);
    if (kTree) {
      const ch = 58;
      const cw = ch * (kTree.naturalWidth / Math.max(1, kTree.naturalHeight));
      ctx.save();
      ctx.rotate(clubWorldAngle + 2.667);
      ctx.drawImage(kTree, -cw * 0.84, -ch * 0.72, cw, ch);
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // 5B. GRIFFON THE GREAT — Flaming Volcanic Magma Club (`eq_griffon_club.png`) + Live Magma Flames!
  if (u.type === 'griffon') {
    const gClub = getLoadedImage(ASSETS.equip.griffonClub);
    const ch = 48;
    const cw = gClub ? ch * (gClub.naturalWidth / Math.max(1, gClub.naturalHeight)) : 38;
    const flameBoost = isClubSmash ? 1.35 : isStomping ? 1.25 : 1.0;

    // Warm magma radial underglow & flickering flame tongues around the club blade head
    ctx.save();
    ctx.rotate(clubWorldAngle + 2.356);
    const headCx = -cw * 0.34;
    const headCy = -ch * 0.56;
    const glowR = 24 * flameBoost * (0.94 + Math.sin(time * 13 + u.id) * 0.08);
    const magmaGlow = ctx.createRadialGradient(headCx, headCy, 3, headCx, headCy, glowR);
    magmaGlow.addColorStop(0, 'rgba(255, 232, 92, 0.52)');
    magmaGlow.addColorStop(0.5, 'rgba(255, 108, 16, 0.28)');
    magmaGlow.addColorStop(1, 'rgba(255, 52, 0, 0)');
    ctx.fillStyle = magmaGlow;
    ctx.beginPath();
    ctx.arc(headCx, headCy, glowR, 0, Math.PI * 2);
    ctx.fill();

    if (gClub) {
      ctx.drawImage(gClub, -cw * 0.82, -ch * 0.85, cw, ch);
    }

    // Animated flame tongues licking off the volcanic club crest
    for (let f = 0; f < 3; f++) {
      const ph = time * (9.5 + f * 1.8) + f * 2.1 + u.id;
      const fx = headCx + (f - 1) * 7;
      const fy = headCy - 6 - (f === 1 ? 4 : 0);
      const fh = (8.5 + Math.sin(ph) * 3.5) * flameBoost;
      const fw = 4.2 + (f === 1 ? 1.2 : 0);
      ctx.fillStyle = 'rgba(255, 96, 12, 0.78)';
      ctx.beginPath();
      ctx.moveTo(fx - fw, fy + 2);
      ctx.quadraticCurveTo(fx - fw * 0.4, fy - fh * 0.6, fx + Math.sin(ph * 1.2) * 3, fy - fh);
      ctx.quadraticCurveTo(fx + fw * 0.5, fy - fh * 0.55, fx + fw, fy + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 240, 104, 0.88)';
      ctx.beginPath();
      ctx.moveTo(fx - fw * 0.45, fy + 1);
      ctx.quadraticCurveTo(fx, fy - fh * 0.65, fx + fw * 0.45, fy + 1);
      ctx.closePath();
      ctx.fill();
    }

    // Floating magma embers drifting outward from the blazing club head
    for (let e = 0; e < 3; e++) {
      const ep = (time * 1.7 + e * 0.33 + u.id * 0.21) % 1;
      const ex = headCx + Math.sin(time * 5.2 + e * 2.4) * 11;
      const ey = headCy - 8 - ep * 20;
      ctx.globalAlpha = (1 - ep) * 0.9;
      ctx.fillStyle = ep < 0.45 ? '#fff36e' : '#ff7714';
      ctx.beginPath();
      ctx.arc(ex, ey, (1.9 - ep * 0.7) * flameBoost, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  // 5C. FINAL BOSS — Studded War Club (`eq_final_boss_club.png`)
  if (u.type === 'final_boss') {
    const fbClub = getLoadedImage(ASSETS.equip.finalBossClub);
    if (fbClub) {
      const ch = 48;
      const cw = ch * (fbClub.naturalWidth / Math.max(1, fbClub.naturalHeight));
      ctx.save();
      ctx.rotate(clubWorldAngle + 2.356);
      ctx.drawImage(fbClub, -cw * 0.82, -ch * 0.86, cw, ch);
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // 5D. OFFICIAL EXTRACTED GIANT CLUB PNGs (`eq_giant_club.png` + `skinGiantClubs` for leaf/ice/savage/undead/voltaic)
  const giantClubUrl =
    u.type === 'giant'
      ? visualSkin === 'classic'
        ? ASSETS.equip.giantClub
        : ASSETS.skinGiantClubs[visualSkin]
      : undefined;
  const clubImg = giantClubUrl ? getLoadedImage(giantClubUrl) : null;

  if (clubImg) {
    const tierGrow = 1 + u.armorTier * 0.045;
    const ch = 42 * tierGrow;
    const cw = ch * (clubImg.naturalWidth / Math.max(1, clubImg.naturalHeight));
    ctx.save();
    ctx.rotate(clubWorldAngle + 2.356);
    ctx.drawImage(clubImg, -cw * 0.84, -ch * 0.84, cw, ch);
    ctx.restore();
    ctx.restore();
    return;
  }

  // 5E. DETAILED MULTI-LAYERED CLUBS FOR LAVA, SALVAGE, VAMP, PYROBLAZE (no official PNGs in repo)
  ctx.save();
  ctx.rotate(clubWorldAngle + Math.PI / 2);
  drawDetailedSkinGiantClub(ctx, visualSkin, gearColor, accentColor, time, u.id);
  ctx.restore();
  ctx.restore();
}

function drawDetailedSkinGiantClub(
  ctx: CanvasRenderingContext2D,
  visualSkin: SkinId,
  gearColor: string,
  accentColor: string,
  time: number,
  unitId: number
): void {
  if (visualSkin === 'vamp') {
    // Ornate obsidian-plum winged war mace with glowing cyan crystal veins & bevelled spikes
    const grad = ctx.createLinearGradient(-11, -36, 11, 6);
    grad.addColorStop(0, '#991a68');
    grad.addColorStop(0.5, '#590d3c');
    grad.addColorStop(1, '#26061c');
    // Wrapped grip & pommel spike
    ctx.strokeStyle = '#380929';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, -10);
    ctx.stroke();
    ctx.fillStyle = '#35f3ff';
    ctx.beginPath();
    ctx.moveTo(-3.5, 7);
    ctx.lineTo(0, 14);
    ctx.lineTo(3.5, 7);
    ctx.closePath();
    ctx.fill();
    // Flared flanged club body
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#1f0416';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-4, 2);
    ctx.lineTo(-6, -14);
    ctx.lineTo(-12, -28);
    ctx.lineTo(-7, -37);
    ctx.lineTo(0, -35);
    ctx.lineTo(8, -36);
    ctx.lineTo(12, -26);
    ctx.lineTo(6, -14);
    ctx.lineTo(4, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Bevelled cyan fang spikes on both flanks
    for (const k of [0, 1, 2]) {
      const sy = -31 + k * 7.5;
      ctx.fillStyle = '#35f3ff';
      ctx.strokeStyle = '#0c4e63';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(9, sy - 2.6);
      ctx.lineTo(18 - k * 1.4, sy);
      ctx.lineTo(8, sy + 2.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-9, sy - 1.5);
      ctx.lineTo(-15 + k * 1.2, sy + 1);
      ctx.lineTo(-8, sy + 3);
      ctx.closePath();
      ctx.fill();
    }
    // Glowing cyan rune core vein
    ctx.strokeStyle = '#9cfbff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(-3, -23);
    ctx.lineTo(2, -31);
    ctx.stroke();
    return;
  }

  if (visualSkin === 'pyroblaze') {
    // Charred iron furnace-cage maul with blazing solar brazier core & rising fire tongues!
    const pulse = 0.92 + Math.sin(time * 15 + unitId) * 0.1;
    const shaftGrad = ctx.createLinearGradient(-4, 0, 4, 0);
    shaftGrad.addColorStop(0, '#3a2e28');
    shaftGrad.addColorStop(0.5, '#191412');
    shaftGrad.addColorStop(1, '#4a3529');
    ctx.fillStyle = shaftGrad;
    ctx.strokeStyle = '#0e0b0a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-3.5, 9);
    ctx.lineTo(-5.5, -20);
    ctx.lineTo(5.5, -20);
    ctx.lineTo(3.5, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing furnace outer halo
    const aura = ctx.createRadialGradient(0, -30, 3, 0, -30, 19 * pulse);
    aura.addColorStop(0, 'rgba(255, 244, 112, 0.85)');
    aura.addColorStop(0.55, 'rgba(255, 98, 12, 0.45)');
    aura.addColorStop(1, 'rgba(255, 48, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -30, 19 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Blazing core sphere
    ctx.fillStyle = '#ff6b0a';
    ctx.beginPath();
    ctx.arc(0, -30, 11.5 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff054';
    ctx.beginPath();
    ctx.arc(0, -30, 6.2 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Iron brazier ribs clasping the molten core
    ctx.strokeStyle = '#1f1a18';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-6, -19);
    ctx.quadraticCurveTo(-13, -30, -5, -40);
    ctx.moveTo(6, -19);
    ctx.quadraticCurveTo(13, -30, 5, -40);
    ctx.moveTo(-9, -22);
    ctx.lineTo(9, -22);
    ctx.stroke();
    return;
  }

  if (visualSkin === 'salvage') {
    // Timber plank battering club banded with bolted scrap iron plates & forged spikes
    const woodGrad = ctx.createLinearGradient(-10, -24, 10, -24);
    woodGrad.addColorStop(0, '#5a3614');
    woodGrad.addColorStop(0.45, '#8c5a29');
    woodGrad.addColorStop(1, '#4c2c10');
    ctx.fillStyle = woodGrad;
    ctx.strokeStyle = '#241407';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-3.5, 8);
    ctx.lineTo(-9.5, -35);
    ctx.lineTo(9.5, -31);
    ctx.lineTo(4.2, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Bolted steel strap bands + rivets
    for (const [by, bw] of [
      [-28, 18.5],
      [-17, 15.5],
      [-6, 12.2],
    ]) {
      ctx.fillStyle = '#5c6470';
      ctx.strokeStyle = '#1f2329';
      ctx.lineWidth = 1.2;
      ctx.fillRect(-bw * 0.5, by, bw, 5.2);
      ctx.strokeRect(-bw * 0.5, by, bw, 5.2);
      ctx.fillStyle = '#cad2dc';
      ctx.beginPath();
      ctx.arc(-bw * 0.34, by + 2.6, 1.15, 0, Math.PI * 2);
      ctx.arc(bw * 0.34, by + 2.6, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
    // Forged steel wedge spikes
    for (const k of [0, 1, 2]) {
      const sy = -27 + k * 9.5;
      ctx.fillStyle = '#b4bdc9';
      ctx.strokeStyle = '#282d34';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(8 - k * 1.1, sy - 2.6);
      ctx.lineTo(16.5 - k * 1.2, sy);
      ctx.lineTo(7.5 - k * 1.1, sy + 2.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    return;
  }

  // Lava Giant: cracked obsidian war club with incandescent magma fissures & jagged volcanic teeth
  const obsidianGrad = ctx.createLinearGradient(-11, -24, 11, -24);
  obsidianGrad.addColorStop(0, visualSkin === 'lava' ? '#360904' : gearColor);
  obsidianGrad.addColorStop(0.5, visualSkin === 'lava' ? '#631409' : '#4a4a52');
  obsidianGrad.addColorStop(1, '#1a0604');
  ctx.fillStyle = obsidianGrad;
  ctx.strokeStyle = visualSkin === 'lava' ? '#ff9b19' : '#141212';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-3.6, 8);
  ctx.lineTo(-10.5, -35);
  ctx.lineTo(-2, -39);
  ctx.lineTo(10.5, -31);
  ctx.lineTo(4.2, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (visualSkin === 'lava') {
    ctx.strokeStyle = '#ffdf4d';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-5, -31);
    ctx.lineTo(1, -24);
    ctx.lineTo(-3, -15);
    ctx.moveTo(1, -24);
    ctx.lineTo(6, -19);
    ctx.stroke();
  }
  ctx.fillStyle = visualSkin === 'lava' ? '#ffaa1d' : accentColor;
  ctx.strokeStyle = visualSkin === 'lava' ? '#701b06' : '#141212';
  ctx.lineWidth = 1.0;
  for (let k = 0; k < 3; k++) {
    const sy = -27 + k * 8.5;
    ctx.beginPath();
    ctx.moveTo(8 - k * 1.1, sy - 2.8);
    ctx.lineTo(17 - k * 1.2, sy);
    ctx.lineTo(7.5 - k * 1.1, sy + 2.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

export function drawStoneGiantShield(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  bashGlow: boolean
): void {
  // Official cracked stone shield (`eq_stone_giant_shield.png`)
  ctx.save();
  ctx.translate(sx, sy);
  const shImg = getLoadedImage(ASSETS.equip.stoneGiantShield);
  if (shImg) {
    const sh = 44;
    const sw = sh * (shImg.naturalWidth / Math.max(1, shImg.naturalHeight));
    ctx.drawImage(shImg, -sw * 0.5, -sh * 0.5, sw, sh);
  }
  if (bashGlow) {
    ctx.strokeStyle = 'rgba(225, 240, 255, 0.85)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(6, 0, 24, -0.95, 0.95);
    ctx.stroke();
  }
  ctx.restore();
}
