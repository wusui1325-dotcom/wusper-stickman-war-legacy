import { BattleUnit, SkinId } from '../../types/game';
import { ASSETS, getLoadedImage } from '../../assets/AssetLoader';
import { WeaponsAndArmsArgs } from './types';
import { clamp, drawIKArm, easeInCubic, easeInQuad, easeOutCubic, lerp, smoothstep } from './kinematics';
import { getUnitRig, smoothArmsPose } from './poseRig';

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
  const rig = getUnitRig(u);
  const loco = rig ? rig.locoBlend : u.state === 'move' ? 1 : 0;
  const thud = rig ? clamp(rig.stepThudSpring, -1.5, 4.5) : 0;
  const hitRecoil = rig ? clamp(rig.hitSpring, -1.5, 1.5) : 0;
  const atkShudder = rig ? clamp(rig.attackImpactSpring, -1, 1.6) : 0;

  const isAttacking = u.state === 'attack';
  const ap = isAttacking ? u.attackAnimProgress : 0;
  // Rider leans smoothly with the Giant's tree smash, bounces on heavy strides, and arches up during Summon!
  const smashLean = isAttacking
    ? ap < 0.38
      ? -0.14 * smoothstep(ap / 0.38)
      : ap < 0.62
      ? lerp(-0.14, 0.28, easeInQuad((ap - 0.38) / 0.24))
      : ap < 0.74
      ? 0.28 - atkShudder * 0.08 + Math.sin((ap - 0.62) * 70) * 0.025
      : 0.28 * (1 - smoothstep((ap - 0.74) / 0.26))
    : 0;
  const strideLean = rig ? Math.sin(rig.stridePhase) * 0.055 * loco : 0;
  const summonArc = summonP > 0 ? Math.sin(clamp(summonP, 0, 1) * Math.PI) : 0;
  const breath = Math.sin(time * 3.4 + u.id) * 0.9;
  const bob =
    summonArc > 0
      ? -summonArc * 6.2 + Math.sin(time * 14 + u.id) * 0.7 * summonArc
      : breath + thud * 1.35 + (isAttacking && ap >= 0.58 && ap <= 0.76 ? atkShudder * 2.2 : 0);

  const saddleUrl = getOptionalEquipUrl('kaiSaddle');
  const riderBodyUrl = getOptionalEquipUrl('kaiRiderBody');
  const saddleImg = saddleUrl ? getLoadedImage(saddleUrl) : null;
  const riderBodyImg = riderBodyUrl ? getLoadedImage(riderBodyUrl) : null;
  const topFallbackImg = getLoadedImage(ASSETS.equip.kaiRiderTop);

  ctx.save();
  ctx.translate(shoulderX - 10 + hitRecoil * 1.8, shoulderY + 12 + bob);

  if (saddleImg && riderBodyImg) {
    // Split saddle + animated Deadkai rider silhouette (zero chroma-keyed torso holes!)
    const sh = 38;
    const sw = sh * (saddleImg.naturalWidth / Math.max(1, saddleImg.naturalHeight));
    ctx.drawImage(saddleImg, -sw * 0.56, -sh * 0.56, sw, sh);

    ctx.save();
    ctx.translate(0, -10);
    ctx.rotate(smashLean + strideLean - summonArc * 0.18 + hitRecoil * 0.08);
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
    ctx.rotate((smashLean + strideLean) * 0.65 - summonArc * 0.1 + hitRecoil * 0.06);
    ctx.drawImage(topFallbackImg, -dw * 0.55, -dh * 0.78, dw, dh);
    drawDeadkaiRiderSummonHands(ctx, summonArc, time, u.id);
    ctx.restore();
  }

  // Necromantic purple cast aura radiating from the mounted Deadkai during Deads Rise kneel ritual
  if (summonArc > 0.04) {
    ctx.save();
    ctx.globalAlpha = summonArc * 0.9;
    const glow = ctx.createRadialGradient(2, -33, 3, 2, -33, 28 + Math.sin(time * 12) * 3);
    glow.addColorStop(0, 'rgba(248, 224, 255, 0.94)');
    glow.addColorStop(0.42, 'rgba(182, 86, 255, 0.66)');
    glow.addColorStop(1, 'rgba(120, 32, 198, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(2, -33, 30, 0, Math.PI * 2);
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
  const raise = summonArc * 12;
  const sway = Math.sin(time * 11 + unitId) * 1.6 * summonArc;
  const pulse = 1 + Math.sin(time * 18 + unitId) * 0.2;
  ctx.save();
  ctx.strokeStyle = '#0f1820';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Left & right raised necromancer arms invoking Riser Deads
  drawIKArm(ctx, -4, -18, -11.5 - sway * 0.5, -29 - raise + sway * 0.4, 9, 8.5, -1);
  drawIKArm(ctx, 4, -18, 12.5 + sway * 0.5, -30 - raise - sway * 0.4, 9, 8.5, 1);

  for (const [ox, oy] of [
    [-11.5 - sway * 0.5, -29 - raise + sway * 0.4],
    [12.5 + sway * 0.5, -30 - raise - sway * 0.4],
  ]) {
    ctx.fillStyle = '#efd2ff';
    ctx.shadowColor = '#b44cff';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(ox, oy, 2.9 * pulse, 0, Math.PI * 2);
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

  const rig = getUnitRig(u);
  const loco = rig ? rig.locoBlend : u.state === 'move' ? 1 : 0;
  const thud = rig ? clamp(rig.stepThudSpring, -1, 3.6) : 0;
  const atkShudder = rig ? clamp(rig.attackImpactSpring, -0.8, 1.5) : 0;

  ctx.save();
  ctx.strokeStyle = bodyColor;
  ctx.fillStyle = bodyColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const isCorpseSlam = u.state === 'attack' && u.attackVariant === 1;
  if (isCorpseSlam) {
    // Synchronized Corpse Slam: heavy heave back (0..0.38) -> explosive whip slam hitting y=0 at EXACT p=0.62 -> bounce hold -> sluggish recover!
    const p = u.attackAnimProgress;
    let armAngle: number;
    let whipLag: number;
    let limbWhip: number;
    if (p < 0.38) {
      const t = smoothstep(p / 0.38);
      armAngle = lerp(2.35, -2.02, t); // high heave behind head
      whipLag = 0.42 * Math.sin(t * Math.PI);
      limbWhip = 1;
    } else if (p < 0.62) {
      const t = (p - 0.38) / 0.24;
      const accel = easeInCubic(t);
      armAngle = lerp(-2.02, 0.92, accel); // violent whip acceleration into turf at p = 0.62!
      whipLag = -0.46 * Math.sin(t * Math.PI);
      limbWhip = -1;
    } else if (p < 0.74) {
      const st = (p - 0.62) / 0.12;
      const rebound = Math.sin(st * Math.PI * 2.2) * (1 - st) * 0.065;
      armAngle = 0.92 - rebound - atkShudder * 0.03;
      whipLag = 0.14 * (1 - st);
      limbWhip = 0.2;
    } else {
      const t = smoothstep((p - 0.74) / 0.26);
      armAngle = lerp(0.92, 2.35, t); // sluggish drag back to rear ankle grip
      whipLag = 0.22 * Math.sin(t * Math.PI);
      limbWhip = 0.65;
    }

    const shOriginX = shoulderX - 3;
    const shOriginY = shoulderY + 3;
    const handX = shOriginX + Math.cos(armAngle) * 26.5;
    const handY = shOriginY + Math.sin(armAngle) * 26.5;

    // Giant's taut slamming arm reaching wrist -> corpse ankle
    ctx.lineWidth = 8.8;
    ctx.beginPath();
    ctx.moveTo(shOriginX, shOriginY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Articulated limp corpse whipping behind held ankle with trailing inertia (NEVER jutting past skull!)
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(armAngle + whipLag);

    ctx.lineWidth = 6.0;
    // Held leg (ankle at 0,0 -> hip at 11,0) & floppy second leg trailing whip momentum
    const freeKneeY = -10 + limbWhip * 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(11, 0);
    ctx.moveTo(11, 0);
    ctx.lineTo(15, freeKneeY);
    ctx.lineTo(21.5, freeKneeY + 6.5);
    ctx.stroke();

    // Torso (hip -> shoulder) with secondary whip lag on upper body & head
    ctx.save();
    ctx.translate(11, 0);
    ctx.rotate(whipLag * 0.78);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(17, 2);
    // Trailing limp arms dragging BEHIND shoulder along swing trail
    const trailDir = p >= 0.38 && p < 0.65 ? -1 : 1;
    ctx.moveTo(15, 2);
    ctx.lineTo(4.5, 2 + trailDir * 11.5);
    ctx.moveTo(16, 2);
    ctx.lineTo(7.5, 2 + trailDir * 14.5);
    ctx.stroke();
    // Corpse head slammed forward into turf at local (21, 2) -> world y ≈ 0 at p=0.62!
    ctx.beginPath();
    ctx.arc(21, 2, 5.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();

    // Multi-layered overhead whip motion smear
    if (p >= 0.40 && p <= 0.67) {
      const sp = (p - 0.40) / 0.27;
      const fade = Math.sin(clamp(sp, 0, 1) * Math.PI);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 238, 198, ${(0.52 * fade).toFixed(3)})`;
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.arc(shOriginX + 8, shOriginY + 4, 52, -1.82, 0.88);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 252, 238, ${(0.64 * fade).toFixed(3)})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(shOriginX + 8, shOriginY + 4, 56, -1.55, 0.88);
      ctx.stroke();
      ctx.restore();
    }
    // Double ground impact shockwave + turf dust puffs synced right under slammed corpse skull!
    if (p >= 0.59 && p <= 0.89) {
      const gt = (p - 0.59) / 0.30;
      const impX = shOriginX + 34;
      ctx.save();
      ctx.strokeStyle = `rgba(238, 204, 134, ${Math.max(0, 0.9 - gt * 0.9)})`;
      ctx.lineWidth = 3.8 * (1 - gt * 0.4);
      ctx.beginPath();
      ctx.ellipse(impX, -2, 11 + gt * 40, 3.6 + gt * 9.0, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 240, 205, ${Math.max(0, 0.55 - gt * 0.6)})`;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(impX, -2, 6 + gt * 24, 2.2 + gt * 5.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // Idle / Walk / Club-Smash: velocity-lagged limp dragging inertia (matches giant_3_full.png silhouette!)
  const dragStretch = lerp(0, 4.8, loco);
  const bump = (Math.abs(walkCycle) * 2.1 + thud * 0.65) * loco;
  const idleSway = Math.sin(u.animTime * 2.1 + u.id) * 0.8 * (1 - loco);

  const ankleX = hipX - 19.5 - dragStretch * 0.35 + idleSway;
  const ankleY = lerp(-12.5, -14.8, loco) - bump * 0.35;
  const corpseHipX = hipX - 29.5 - dragStretch * 0.72;
  const corpseHipY = lerp(-6.2, -7.4, loco) - bump * 0.25;
  const corpseShoulderX = hipX - 42.5 - dragStretch;
  const corpseShoulderY = -3.8 - bump * 0.14;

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
  ctx.lineTo(corpseHipX + 8.5 - dragStretch * 0.25, corpseHipY - 8.5 + bump * 0.3);
  ctx.lineTo(corpseHipX + 7.5 - dragStretch * 0.3, -2.4);
  ctx.moveTo(corpseShoulderX, corpseShoulderY);
  ctx.lineTo(corpseShoulderX - 12.5 - dragStretch * 0.25, -6.4 + bump * 0.25);
  ctx.moveTo(corpseShoulderX, corpseShoulderY);
  ctx.lineTo(corpseShoulderX - 14.5 - dragStretch * 0.3, -2.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(corpseShoulderX - 4.2, -5.2 - bump * 0.12, 5.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ============================================================================
// STONE GIANT (Distinct Heavy Smash vs Shield Push + Ground-Slam Earthquake!)
// ============================================================================

export function drawStoneGiantArms(ctx: CanvasRenderingContext2D, args: WeaponsAndArmsArgs): void {
  const { u, rig, sx, sy, walkCycle, upperArm, foreArm, layerPass } = args;
  const drawBack = !layerPass || layerPass === 'all' || layerPass === 'back';
  const drawFront = !layerPass || layerPass === 'all' || layerPass === 'front';

  const loco = rig.locoBlend;
  const thud = clamp(rig.stepThudSpring, -1.5, 4.0);
  const shieldKick = clamp(rig.shieldSpring, -1.5, 1.5);
  const atkShudder = clamp(rig.attackImpactSpring, -0.8, 1.5);

  const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
  const isEarthquake = (u.earthquakeAnimTimer || 0) > 0;
  const eqP = isEarthquake ? clamp(1 - (u.earthquakeAnimTimer || 0) / 0.72, 0, 1) : 0;
  const isShieldPush = u.state === 'attack' && u.attackVariant === 1;
  const isOverheadSmash = u.state === 'attack' && u.attackVariant !== 1;
  const idleBreath = Math.sin(rig.breathPhase) * 1.4;

  // Target synchronized shield center (shX, shY) & tilt for every Stone Giant state
  let tShX = sx + 8.5 + walkCycle * 3.0 * loco + shieldKick * 4.5;
  let tShY = sy + 14.0 + (Math.abs(walkCycle) * 1.6 + thud * 0.9) * loco + idleBreath * 0.55;
  let tShTilt = -0.04 * (1 - loco) + walkCycle * 0.05 * loco + shieldKick * 0.14;
  let bashGlow = false;
  let pushBurstT = 0;

  // Back arm position (heavy marching counterbalance vs 2-hand shield hoist/shove)
  let tBackHandX = sx + 15.5 - walkCycle * 4.2 * loco;
  let tBackHandY = sy + 3.0 + Math.abs(walkCycle) * 2.2 * loco + idleBreath * 0.8;

  if (isEarthquake) {
    // SW:L Stone Giant Earthquake: hoist colossal stone shield high (0..0.42) ->
    // VIOLENT SLAM straight into groundY at p=0.56 -> ground shudder hold (0.56..0.72) -> heavy heave up!
    if (eqP < 0.42) {
      const t = smoothstep(eqP / 0.42);
      tShX = sx + 8 - 5.5 * t;
      tShY = sy + 14 - 33 * t;
      tShTilt = -0.40 * t;
      tBackHandX = tShX - 6.5;
      tBackHandY = tShY + 4;
    } else if (eqP < 0.56) {
      const t = (eqP - 0.42) / 0.14;
      const slam = easeInCubic(t);
      const groundShieldY = -20; // sh=44 -> bottom edge kisses y=+2/0!
      tShX = sx + 2.5 + 12.5 * slam;
      tShY = lerp(sy - 19, groundShieldY, slam);
      tShTilt = lerp(-0.40, 0.15, slam);
      tBackHandX = tShX - 6;
      tBackHandY = tShY - 2;
    } else if (eqP < 0.72) {
      const shudder = Math.sin((eqP - 0.56) * 105) * 1.8;
      tShX = sx + 15;
      tShY = -20 + shudder;
      tShTilt = 0.15;
      bashGlow = true;
      tBackHandX = tShX - 6;
      tBackHandY = tShY - 2;
    } else {
      const t = smoothstep((eqP - 0.72) / 0.28);
      tShX = lerp(sx + 15, sx + 8.5, t);
      tShY = lerp(-20, sy + 14, t);
      tShTilt = 0.15 * (1 - t);
      tBackHandX = lerp(tShX - 6, sx + 15.5, t);
      tBackHandY = lerp(tShY - 2, sy + 3, t);
    }
  } else if (isShieldPush) {
    // Variant 1: Two-beat braced forward Tectonic Shield Push (pierces Savage stun resist!)
    if (ap < 0.28) {
      const t = smoothstep(ap / 0.28);
      tShX = sx + 8.5 - 12.5 * t;
      tShY = sy + 14 - 4.5 * t;
      tShTilt = -0.18 * t;
      tBackHandX = tShX - 6;
      tBackHandY = tShY + 1;
    } else if (ap < 0.58) {
      const t = (ap - 0.28) / 0.30;
      const shove = easeOutCubic(t);
      tShX = lerp(sx - 4, sx + 24, shove);
      tShY = lerp(sy + 9.5, sy + 11.5, shove);
      tShTilt = lerp(-0.18, 0.14, shove);
      tBackHandX = tShX - 8;
      tBackHandY = tShY + 1.5;
    } else if (ap < 0.74) {
      tShX = sx + 24 - atkShudder * 3.0;
      tShY = sy + 11.5;
      tShTilt = 0.14 - atkShudder * 0.06;
      bashGlow = true;
      pushBurstT = (ap - 0.58) / 0.16;
      tBackHandX = tShX - 8;
      tBackHandY = tShY + 1.5;
    } else {
      const t = smoothstep((ap - 0.74) / 0.26);
      tShX = lerp(sx + 24, sx + 8.5, t);
      tShY = lerp(sy + 11.5, sy + 14, t);
      tShTilt = 0.14 * (1 - t);
      tBackHandX = lerp(tShX - 8, sx + 15.5, t);
      tBackHandY = lerp(tShY + 1.5, sy + 3, t);
    }
  } else if (isOverheadSmash) {
    // Variant 0: Colossal overhead shield-edge crush onto frontline enemies
    if (ap < 0.36) {
      const t = smoothstep(ap / 0.36);
      tShX = sx + 8.5 - 12 * t;
      tShY = sy + 14 - 27 * t;
      tShTilt = -0.52 * t;
      tBackHandX = sx + 13 - 15 * t;
      tBackHandY = sy + 3 - 12 * t;
    } else if (ap < 0.60) {
      const t = (ap - 0.36) / 0.24;
      const slam = easeInCubic(t);
      tShX = lerp(sx - 3.5, sx + 19.5, slam);
      tShY = lerp(sy - 13, sy + 21, slam);
      tShTilt = lerp(-0.52, 0.32, slam);
      tBackHandX = lerp(sx - 2, sx + 18.5, slam);
      tBackHandY = lerp(sy - 9, sy + 7, slam);
    } else if (ap < 0.74) {
      const st = (ap - 0.60) / 0.14;
      const shudder = Math.sin(st * Math.PI * 3) * (1 - st) * 1.4;
      tShX = sx + 19.5 - atkShudder * 2.0;
      tShY = sy + 21 + shudder;
      tShTilt = 0.32 - atkShudder * 0.05;
      bashGlow = true;
      tBackHandX = sx + 18.5;
      tBackHandY = sy + 7 + shudder * 0.5;
    } else {
      const t = smoothstep((ap - 0.74) / 0.26);
      tShX = lerp(sx + 19.5, sx + 8.5, t);
      tShY = lerp(sy + 21, sy + 14, t);
      tShTilt = 0.32 * (1 - t);
      tBackHandX = lerp(sx + 18.5, sx + 15.5, t);
      tBackHandY = lerp(sy + 7, sy + 3, t);
    }
  }

  const smoothLam = isEarthquake || u.state === 'attack' ? 32 : 14;
  const arms =
    !layerPass || layerPass !== 'front'
      ? smoothArmsPose(
          rig,
          {
            backHandX: tBackHandX,
            backHandY: tBackHandY,
            shieldX: tShX,
            shieldY: tShY,
            shieldRot: tShTilt,
          },
          smoothLam
        )
      : rig.arms;

  const shX = arms.shieldX;
  const shY = arms.shieldY;
  const shTilt = arms.shieldRot;

  if (drawBack) {
    drawIKArm(
      ctx,
      sx - 2,
      sy + 2,
      arms.backHandX,
      arms.backHandY,
      upperArm,
      foreArm,
      isEarthquake || isShieldPush ? -1 : 1
    );
  }

  if (drawFront) {
    // Overhead Stone Smash motion arc
    if (isOverheadSmash && ap >= 0.38 && ap <= 0.64) {
      const fade = Math.sin(clamp((ap - 0.38) / 0.26, 0, 1) * Math.PI);
      ctx.save();
      ctx.strokeStyle = `rgba(215, 228, 244, ${(0.52 * fade).toFixed(3)})`;
      ctx.lineWidth = 7.2;
      ctx.beginPath();
      ctx.arc(sx + 6, sy + 2, 34, -1.6, 0.78);
      ctx.stroke();
      ctx.restore();
    }

    drawIKArm(ctx, sx + 1, sy + 3, shX - 4, shY, upperArm, foreArm, 1);

    ctx.save();
    ctx.translate(shX, shY);
    ctx.rotate(shTilt);
    drawStoneGiantShield(ctx, 0, 0, bashGlow);
    ctx.restore();

    // Wider tectonic shockwave arcs & horizontal force streaks on Shield Push!
    if (isShieldPush && ap >= 0.54 && ap <= 0.85) {
      const pt = (ap - 0.54) / 0.31;
      ctx.save();
      ctx.strokeStyle = `rgba(224, 236, 250, ${Math.max(0, 0.92 - pt * 0.92)})`;
      ctx.lineWidth = 4.6 * (1 - pt * 0.42);
      ctx.beginPath();
      ctx.arc(shX + 6 + pt * 15, shY, 22 + pt * 20, -1.08, 1.08);
      ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(shX + 13 + pt * 24, shY, 16 + pt * 26, -0.82, 0.82);
      ctx.stroke();
      if (pushBurstT > 0) {
        ctx.strokeStyle = `rgba(210, 222, 235, ${0.78 * (1 - pushBurstT * 0.5)})`;
        for (const dy of [-11, 0, 12]) {
          ctx.beginPath();
          ctx.moveTo(shX + 14, shY + dy);
          ctx.lineTo(shX + 28 + pushBurstT * 16, shY + dy);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Double ground fissure slam ring synced right under shield impact during Earthquake (p = 0.56)!
    if (isEarthquake && eqP >= 0.54 && eqP <= 0.91) {
      const rt = (eqP - 0.54) / 0.37;
      ctx.save();
      ctx.strokeStyle = `rgba(222, 234, 248, ${Math.max(0, 0.94 - rt * 0.94)})`;
      ctx.lineWidth = 4.4 * (1 - rt * 0.45);
      ctx.beginPath();
      ctx.ellipse(shX + 6, -2, 14 + rt * 48, 4.5 + rt * 11, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(182, 198, 218, ${Math.max(0, 0.6 - rt * 0.65)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(shX + 6, -2, 8 + rt * 30, 2.5 + rt * 6.5, 0, 0, Math.PI * 2);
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
    u, rig, visualSkin, sx, sy, walkCycle,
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
        ? -14 + 34 * easeInQuad((ap - 0.35) / 0.23)
        : 20 * (1 - smoothstep((ap - 0.58) / 0.42))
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

  const loco = rig.locoBlend;
  const thud = clamp(rig.stepThudSpring, -1.5, 4.0);
  const atkShudder = clamp(rig.attackImpactSpring, -0.8, 1.5);

  const isClubSmash = u.state === 'attack' && (u.attackVariant === 0 || u.type === 'kai_rider');
  const isCorpseSlam = u.state === 'attack' && u.attackVariant === 1 && u.type !== 'kai_rider';
  const isStomping = (u.earthquakeAnimTimer || 0) > 0;
  const isKaiRider = u.type === 'kai_rider';
  const idleSway = Math.sin(rig.breathPhase) * 0.032;
  const walkBob = walkCycle * 0.11 * loco + idleSway * (1 - loco);
  const roarLift = roarP && roarP > 0 ? Math.sin(clamp(roarP, 0, 1) * Math.PI) : 0;
  const roarShake = roarLift > 0.2 ? Math.sin(time * 36 + u.id) * 0.045 * roarLift : 0;

  // Idle/Walk: heavy shoulder-carried club with stride-synced weight & footfall thud inertia!
  // Club Smash: high coiled windup -> explosive easeInCubic crush at p=0.62 -> contact shudder -> heavy lift recovery!
  let tHandX = sx + 12 + walkCycle * 2.8 * loco - roarLift * 5.0;
  let tHandY = sy + 11 + walkBob * 12 + thud * 0.9 * loco - ucSaluteP * 9.5 - roarLift * 14.5;
  let tClubAngle = isKaiRider
    ? -2.42 + walkBob * 0.78 - ucSaluteP * 0.25 + roarLift * 0.42 + roarShake
    : -2.32 + walkBob * 0.92 - ucSaluteP * 0.34 + roarLift * 0.52 + roarShake;

  let tBackHandX = sx - 9 - walkCycle * 7.5 * loco + (isClubSmash ? -4 : 0);
  let tBackHandY = sy + 23.5 - Math.abs(walkCycle) * 3.0 * loco - roarLift * 14;

  if (isClubSmash) {
    const p = u.attackAnimProgress;
    // Keep Kai Rider's uprooted pine tree sweeping forward overhead (-2.42 -> -1.62 -> +0.36) so it NEVER flips upside-down!
    const idleA = isKaiRider ? -2.42 : -2.32;
    const peakA = isKaiRider ? -1.60 : -1.72;
    const slamA = isKaiRider ? 0.36 : u.type === 'griffon' || u.type === 'final_boss' ? 0.74 : 0.78;
    const slamHandX = isKaiRider ? sx + 18.5 : sx + 19.5;
    const slamHandY = isKaiRider ? sy + 20 : sy + 24;

    if (p < 0.38) {
      const t = smoothstep(p / 0.38);
      tHandX = lerp(sx + 12, sx - 5.5, t);
      tHandY = lerp(sy + 11, sy - 19, t);
      tClubAngle = lerp(idleA, peakA, t);
      tBackHandX = lerp(sx - 9, sx + 8, t);
      tBackHandY = lerp(sy + 23.5, sy + 12, t);
    } else if (p < 0.62) {
      const t = (p - 0.38) / 0.24;
      const accel = easeInCubic(t);
      tHandX = lerp(sx - 5.5, slamHandX, accel);
      tHandY = lerp(sy - 19, slamHandY, accel);
      tClubAngle = lerp(peakA, slamA, accel);
      tBackHandX = lerp(sx + 8, sx - 16, easeOutCubic(t));
      tBackHandY = lerp(sy + 12, sy + 18, t);
    } else if (p < 0.74) {
      const st = (p - 0.62) / 0.12;
      const shudder = Math.sin(st * Math.PI * 3.0) * (1 - st) * 0.055;
      tHandX = slamHandX - atkShudder * 1.8;
      tHandY = slamHandY - atkShudder * 1.4;
      tClubAngle = slamA + shudder - atkShudder * 0.06;
      tBackHandX = sx - 16;
      tBackHandY = sy + 18;
    } else {
      const t = smoothstep((p - 0.74) / 0.26);
      tHandX = lerp(slamHandX, sx + 12, t);
      tHandY = lerp(slamHandY, sy + 11, t);
      tClubAngle = lerp(slamA, idleA, t);
      tBackHandX = lerp(sx - 16, sx - 9, t);
      tBackHandY = lerp(sy + 18, sy + 23.5, t);
    }
  } else if (isCorpseSlam) {
    // Brace club firmly on shoulder while back arm whips corpse overhead
    const p = u.attackAnimProgress;
    const counterBrace = Math.sin(clamp(p, 0, 1) * Math.PI);
    tHandX = sx + 11 - counterBrace * 2.5;
    tHandY = sy + 10.5 + counterBrace * 2.0;
    tClubAngle = -2.38 - counterBrace * 0.12;
  } else if (isStomping) {
    const sp = clamp(1 - (u.earthquakeAnimTimer || 0) / 0.72, 0, 1);
    const lift = sp < 0.42 ? smoothstep(sp / 0.42) : 1 - smoothstep((sp - 0.42) / 0.58);
    tHandX = sx + 12 - 6 * lift;
    tHandY = sy + 11 - 14 * lift;
    tClubAngle = -2.32 + 0.52 * lift;
    tBackHandX = sx - 9 - 8 * lift;
    tBackHandY = sy + 23.5 - 10 * lift;
  }

  const smoothLam = isClubSmash || isStomping ? 34 : 15;
  const arms =
    !layerPass || layerPass !== 'front'
      ? smoothArmsPose(
          rig,
          {
            frontHandX: tHandX,
            frontHandY: tHandY,
            weaponRot: tClubAngle,
            backHandX: tBackHandX,
            backHandY: tBackHandY,
          },
          smoothLam
        )
      : rig.arms;

  const handX = arms.frontHandX;
  const handY = arms.frontHandY;
  const clubWorldAngle = arms.weaponRot;

  // Kai Rider back arm swings naturally & counterbalances pine tree smashes (no dragged corpse)
  if (drawBack && isKaiRider) {
    drawIKArm(ctx, sx - 4, sy + 4, arms.backHandX, arms.backHandY, upperArm, foreArm, 1);
  }

  if (!drawFront) return;

  // Double concentric ground impact shockwave ring synced to Club Smash impact at p = 0.62!
  if (isClubSmash && u.attackAnimProgress >= 0.59 && u.attackAnimProgress <= 0.89) {
    const gt = (u.attackAnimProgress - 0.59) / 0.30;
    const ringX = isKaiRider ? sx + 74 : sx + 46;
    ctx.save();
    ctx.strokeStyle =
      u.type === 'griffon'
        ? `rgba(255, 132, 32, ${Math.max(0, 0.92 - gt * 0.92)})`
        : isKaiRider
        ? `rgba(195, 224, 212, ${Math.max(0, 0.82 - gt * 0.82)})`
        : `rgba(235, 200, 130, ${Math.max(0, 0.9 - gt * 0.9)})`;
    ctx.lineWidth = (isKaiRider ? 3.2 : 4.2) * (1 - gt * 0.4);
    ctx.beginPath();
    ctx.ellipse(ringX, -2, (isKaiRider ? 10 : 12) + gt * (isKaiRider ? 32 : 42), 3.6 + gt * 8.6, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Inner bright shock core
    ctx.strokeStyle =
      u.type === 'griffon'
        ? `rgba(255, 232, 110, ${Math.max(0, 0.72 - gt * 0.8)})`
        : `rgba(255, 246, 218, ${Math.max(0, 0.58 - gt * 0.65)})`;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(ringX, -2, 6 + gt * (isKaiRider ? 18 : 24), 2.2 + gt * 4.8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Multi-layered overhead smash crescent motion-blur arc
  if (isClubSmash && u.attackAnimProgress >= 0.40 && u.attackAnimProgress <= 0.67) {
    const sp = (u.attackAnimProgress - 0.40) / 0.27;
    const fade = Math.sin(clamp(sp, 0, 1) * Math.PI);
    const arcR = isKaiRider ? 56 : 48;
    const aStart = isKaiRider ? -1.8 : -1.85;
    const aEnd = isKaiRider ? 0.38 : 0.76;
    ctx.save();
    ctx.strokeStyle =
      u.type === 'griffon'
        ? `rgba(255, 138, 32, ${(0.68 * fade).toFixed(3)})`
        : u.type === 'final_boss'
        ? `rgba(255, 86, 62, ${(0.60 * fade).toFixed(3)})`
        : isKaiRider
        ? `rgba(130, 218, 214, ${(0.48 * fade).toFixed(3)})`
        : `rgba(255, 230, 172, ${(0.58 * fade).toFixed(3)})`;
    ctx.lineWidth = 9.2;
    ctx.beginPath();
    ctx.arc(sx + 10, sy + 2, arcR, aStart, aEnd);
    ctx.stroke();

    ctx.strokeStyle =
      u.type === 'griffon'
        ? `rgba(255, 242, 130, ${(0.76 * fade).toFixed(3)})`
        : `rgba(255, 252, 236, ${(0.64 * fade).toFixed(3)})`;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.arc(sx + 10, sy + 2, arcR + 4.5, aStart + 0.28, aEnd);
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
    const flameBoost = isClubSmash ? 1.38 : isStomping ? 1.25 : roarLift > 0.2 ? 1.3 : 1.0;

    // Warm magma radial underglow & flickering flame tongues around the club blade head
    ctx.save();
    ctx.rotate(clubWorldAngle + 2.356);
    const headCx = -cw * 0.34;
    const headCy = -ch * 0.56;
    const glowR = 24 * flameBoost * (0.94 + Math.sin(time * 13 + u.id) * 0.08);
    const magmaGlow = ctx.createRadialGradient(headCx, headCy, 3, headCx, headCy, glowR);
    magmaGlow.addColorStop(0, 'rgba(255, 232, 92, 0.54)');
    magmaGlow.addColorStop(0.5, 'rgba(255, 108, 16, 0.30)');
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
