import { BattleUnit, DeathKind, SkinId, StatueModelId, StatueTextureId } from '../types/game';
import { SKINS, STATUE_TEXTURES } from '../data/skins';
import { UNIT_STATS } from '../data/units';
import { ASSETS, getLoadedImage, getStatueAssetUrl } from '../assets/AssetLoader';

// ============================================================================
// MATH, ANALYTICAL 2-BONE IK & CORE SHAPE PRIMITIVES
// ============================================================================

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

interface IKJoint {
  x: number;
  y: number;
  ex: number;
  ey: number;
}

/**
 * Analytical 2-bone Inverse Kinematics solver.
 * Guarantees fixed segment lengths so stickman legs & arms NEVER stretch or shrink.
 * In Canvas coords (+x forward, +y down):
 * - bendDir = -1 bends knees FORWARD (+x)
 * - bendDir = +1 bends elbows DOWNWARD (+y)
 */
function solve2BoneIK(
  x0: number,
  y0: number,
  x2: number,
  y2: number,
  len1: number,
  len2: number,
  bendDir: 1 | -1
): IKJoint {
  const dx = x2 - x0;
  const dy = y2 - y0;
  const rawDist = Math.hypot(dx, dy);
  const minDist = Math.abs(len1 - len2) + 0.05;
  const maxDist = len1 + len2 - 0.05;
  const dist = clamp(rawDist, minDist, maxDist);
  const ux = rawDist > 0.001 ? dx / rawDist : 1;
  const uy = rawDist > 0.001 ? dy / rawDist : 0;
  const ex = x0 + ux * dist;
  const ey = y0 + uy * dist;
  const cosAngle = clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
  const baseAngle = Math.atan2(ey - y0, ex - x0);
  const offsetAngle = Math.acos(cosAngle) * bendDir;
  return {
    x: x0 + Math.cos(baseAngle + offsetAngle) * len1,
    y: y0 + Math.sin(baseAngle + offsetAngle) * len1,
    ex,
    ey,
  };
}

function drawIKLeg(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  fx: number,
  fy: number,
  femurLen: number,
  tibiaLen: number,
  footLen: number,
  footAngle = 0,
  bendDir: 1 | -1 = -1
): void {
  const j = solve2BoneIK(hx, hy, fx, fy, femurLen, tibiaLen, bendDir);
  const toeX = j.ex + Math.cos(footAngle) * footLen;
  const toeY = j.ey + Math.sin(footAngle) * footLen;
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(j.x, j.y);
  ctx.lineTo(j.ex, j.ey);
  ctx.lineTo(toeX, toeY);
  ctx.stroke();
}

function drawIKArm(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  handX: number,
  handY: number,
  upperLen: number,
  foreLen: number,
  bendDir: 1 | -1 = 1
): IKJoint {
  const j = solve2BoneIK(sx, sy, handX, handY, upperLen, foreLen, bendDir);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(j.x, j.y);
  ctx.lineTo(j.ex, j.ey);
  ctx.stroke();
  return j;
}

function drawCurvedSpine(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  shoulderX: number,
  shoulderY: number,
  arch: number
): void {
  const midX = (hipX + shoulderX) * 0.5 - arch;
  const midY = (hipY + shoulderY) * 0.5 - arch * 0.16;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.quadraticCurveTo(midX, midY, shoulderX, shoulderY);
  ctx.stroke();
}

function drawPlusCross(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  fill: string,
  stroke?: string
): void {
  const arm = size * 0.34;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(-arm, -size);
  ctx.lineTo(arm, -size);
  ctx.lineTo(arm, -arm);
  ctx.lineTo(size, -arm);
  ctx.lineTo(size, arm);
  ctx.lineTo(arm, arm);
  ctx.lineTo(arm, size);
  ctx.lineTo(-arm, size);
  ctx.lineTo(-arm, arm);
  ctx.lineTo(-size, arm);
  ctx.lineTo(-size, -arm);
  ctx.lineTo(-arm, -arm);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

// Helper: draw the iconic Stick War: Legacy 5-point golden star (stun stars & fallback when control_icon is loading)
export function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  scaleY = 1,
  fill?: string,
  stroke?: string,
  lineWidth = 2.5
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, scaleY);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

// Calibrated per-sword sprite alignment (verified directly against official PNG cutouts!)
// naturalAngle: clockwise rad from straight-up (0 = vertical up, +PI/4 = +45° up-right)
interface SwordSpriteMeta {
  naturalAngle: number;
  pivotX: number; // normalized hilt grip X (0..1)
  pivotY: number; // normalized hilt grip Y (0..1)
  heightBase: number;
}

const SWORD_SPRITE_META: Record<string, SwordSpriteMeta> = {
  [ASSETS.equip.classicSwordT0]: { naturalAngle: 0, pivotX: 0.5, pivotY: 0.8, heightBase: 36 },
  [ASSETS.equip.classicSwordT1]: { naturalAngle: 0.785, pivotX: 0.2, pivotY: 0.8, heightBase: 38 },
  [ASSETS.equip.classicSwordT2]: { naturalAngle: 0.785, pivotX: 0.2, pivotY: 0.8, heightBase: 40 },
  [ASSETS.equip.classicSwordT3]: { naturalAngle: 0.28, pivotX: 0.36, pivotY: 0.86, heightBase: 42 },
  [ASSETS.skinSwords.leaf!]: { naturalAngle: 0.785, pivotX: 0.21, pivotY: 0.8, heightBase: 39 },
  [ASSETS.skinSwords.ice!]: { naturalAngle: 0.785, pivotX: 0.21, pivotY: 0.8, heightBase: 39 },
  [ASSETS.skinSwords.savage!]: { naturalAngle: 0.785, pivotX: 0.21, pivotY: 0.8, heightBase: 39 },
  [ASSETS.skinSwords.lava!]: { naturalAngle: 0.785, pivotX: 0.21, pivotY: 0.8, heightBase: 39 },
  [ASSETS.skinSwords.undead!]: { naturalAngle: 0.785, pivotX: 0.22, pivotY: 0.79, heightBase: 39 },
  [ASSETS.skinSwords.vamp!]: { naturalAngle: 0.785, pivotX: 0.21, pivotY: 0.8, heightBase: 40 },
  [ASSETS.skinSwords.salvage!]: { naturalAngle: 0.5, pivotX: 0.26, pivotY: 0.83, heightBase: 40 },
  [ASSETS.skinSwords.voltaic!]: { naturalAngle: 0.36, pivotX: 0.32, pivotY: 0.84, heightBase: 41 },
  [ASSETS.skinSwords.pyroblaze!]: { naturalAngle: 0.44, pivotX: 0.26, pivotY: 0.83, heightBase: 41 },
};

// Per-model Statue Crown anchor (normalized from bottom-center of drawn statue image)
const STATUE_CROWN_ANCHORS: Record<string, { dx: number; dy: number; scale: number }> = {
  classic: { dx: 0.0, dy: 0.86, scale: 1.0 },
  swordwrath: { dx: -0.02, dy: 0.85, scale: 0.96 },
  archidon: { dx: -0.01, dy: 0.86, scale: 0.96 },
  spearton: { dx: 0.0, dy: 0.91, scale: 1.0 },
  swords: { dx: 0.0, dy: 0.92, scale: 1.04 },
  meric: { dx: 0.0, dy: 0.88, scale: 0.98 },
  magikill: { dx: 0.0, dy: 0.94, scale: 0.94 },
  king: { dx: 0.0, dy: 0.92, scale: 1.06 },
  giant: { dx: 0.02, dy: 0.9, scale: 1.08 },
  kai: { dx: -0.02, dy: 0.91, scale: 1.04 },
};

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
    u.type === 'dead' || u.type === 'riser_dead' || u.type === 'toxic_dead' || u.type === 'pouncer_dead';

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
    const portalAlpha =
      u.type === 'minion' ? Math.sin(clamp(u.riseProgress, 0, 1) * Math.PI) : clamp((u.summonAnim || 0) / 0.25, 0, 1);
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
    if (u.state === 'rising') ctx.restore();
    ctx.restore();
    return;
  }

  // ---- WORLD-SPACE PRE-BODY AURAS (Rage afterimages & Crimson Madness Halo) ----
  drawWorldSpacePreBodyFX(ctx, u, screenX, baseY, s, time, visualSkin, isGiantClass);

  // ---- CRAWLING DEAD (Persistent `u.isCrawling` or `state === 'crawling'`!) ----
  if (u.isCrawling || u.state === 'crawling') {
    ctx.save();
    ctx.translate(screenX, baseY);
    ctx.scale(u.facing * s, s);
    drawCrawlingDead(ctx, u, bodyColor, accentColor, time, bloodEnabled);
    ctx.restore();
    if (u.state === 'rising') ctx.restore();
    drawWorldSpacePostBodyFX(ctx, u, screenX, baseY, s, time, visualSkin, isGiantClass);
    ctx.restore();
    drawUnitOverlays(ctx, u, screenX, baseY, s, time);
    return;
  }

  // ---- ICONIC IDLE FLOURISHES (Swordwrath / Spearton Push-ups!) ----
  if (
    u.state === 'idle' &&
    u.idleFlourish === 'pushup' &&
    (u.type === 'swordwrath' || u.type === 'elite_swordwrath' || u.type === 'spearton' || u.type === 'elite_spearton')
  ) {
    ctx.save();
    ctx.translate(screenX, baseY);
    ctx.scale(u.facing * s, s);
    drawPushupFlourish(ctx, u, visualSkin, bodyColor, gearColor, accentColor, isGoldUnit, time);
    ctx.restore();
    if (u.state === 'rising') ctx.restore();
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
  } else if (isLeaping && u.jumpZ > 3) {
    // Takeoff upward lean -> tucked forward lunge at apex -> steep downward cleave on descent!
    const leapPitch =
      leapP < 0.25
        ? -0.22 * (leapP / 0.25)
        : leapP < 0.62
        ? -0.22 + 0.56 * ((leapP - 0.25) / 0.37)
        : 0.34 + 0.14 * ((leapP - 0.62) / 0.38);
    ctx.translate(0, -30 * s);
    ctx.rotate(leapPitch * u.facing);
    ctx.translate(0, 30 * s);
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
  const walkPhase = u.animTime * (u.moveSpeed * strideFreq);
  const walkCycle = walking ? Math.sin(walkPhase) : 0;
  const breathe = Math.sin(u.animTime * 3.1 + u.id) * 1.05;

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

  // Spearton Spear Throw windup & hurl (0.42s)
  const spearThrowActive = isSpeartonClass && (u.spearThrowAnim || 0) > 0;
  const spearThrowP = spearThrowActive
    ? clamp(1 - (u.spearThrowAnim || 0) / ((u.spearThrowAnim || 0) > 0.45 ? 1.0 : 0.42), 0, 1)
    : 0;

  // Summon ritual timer (Magikill / Deadkai / Kai Rider)
  const isSummoning =
    (u.type === 'magikill' || u.type === 'deadkai' || u.type === 'kai_rider') && (u.summonAnim || 0) > 0;
  const summonP = isSummoning
    ? clamp(1 - (u.summonAnim || 0) / ((u.summonAnim || 0) > 0.8 ? 1.0 : 0.75), 0, 1)
    : 0;

  // Miner deposit heave timer
  const isDepositing = u.type === 'miner' && (u.depositAnimTimer || 0) > 0;
  const depositP = isDepositing ? clamp(1 - (u.depositAnimTimer || 0) / 0.35, 0, 1) : 0;

  // UC Selection Salute (subtle chest lift & arm raise during ucSelectTimer > 0)
  const ucSaluteP =
    u.ucSelectTimer && u.ucSelectTimer > 0 && (u.state === 'idle' || walking) && !u.isBlocking
      ? Math.sin(clamp(u.ucSelectTimer / 0.48, 0, 1) * Math.PI)
      : 0;

  const isStunned = u.state === 'stunned';
  const stunWobble = isStunned ? Math.sin(time * 15 + u.id) * 3.4 : 0;
  // Crisp directional recoil stagger on hit instead of flat solid whiteout!
  const flinchIntensity = u.hitFlashTimer > 0 ? clamp(u.hitFlashTimer / 0.14, 0, 1) : 0;
  const flinchX = -4.2 * flinchIntensity;

  // Miner pickaxe chop cycle synced directly to `mineAnimTimer` (UC) or `mineProgress` (AI)!
  const isMinerActivelyMining =
    u.type === 'miner' && (u.state === 'mine' || (u.mineAnimTimer || 0) > 0);
  let mineCycle = 0;
  if (u.type === 'miner') {
    if ((u.mineAnimTimer || 0) > 0) {
      mineCycle = clamp(1 - (u.mineAnimTimer || 0) / 0.45, 0, 1);
    } else if (u.state === 'mine') {
      mineCycle = ((u.mineProgress % 1) + 1) % 1;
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

  // Spearton Headbutt, Spear Throw & Overhand Spear Thrust torso lunge
  const speartonLean = isHeadbutt
    ? hbP < 0.28
      ? -6.5 * smoothstep(hbP / 0.28)
      : hbP < 0.52
      ? -6.5 + 20.5 * ((hbP - 0.28) / 0.24)
      : 14.0 * (1 - (hbP - 0.52) / 0.48)
    : spearThrowActive
    ? spearThrowP < 0.45
      ? -7.5 * smoothstep(spearThrowP / 0.45)
      : spearThrowP < 0.6
      ? -7.5 + 17.5 * ((spearThrowP - 0.45) / 0.15)
      : 10.0 * (1 - (spearThrowP - 0.6) / 0.4)
    : isSpeartonClass && u.state === 'attack'
    ? atkP < 0.28
      ? -3.8 * smoothstep(atkP / 0.28)
      : atkP < 0.5
      ? -3.8 + 11.2 * ((atkP - 0.28) / 0.22)
      : 7.4 * (1 - (atkP - 0.5) / 0.5)
    : 0;

  // Swordwrath / Clubman / Minion aggressive crouched sprint & 3-hit combo lunge
  const swordLean =
    isSwordClass && u.state === 'attack'
      ? atkP < 0.3
        ? -3.2 * (atkP / 0.3)
        : atkP < 0.58
        ? -3.2 + 11.2 * ((atkP - 0.3) / 0.28)
        : 8.0 * (1 - (atkP - 0.58) / 0.42)
      : isSwordClass && walking
      ? isMinion
        ? 5.5 + Math.sin(walkPhase * 2) * 1.4
        : 9.2 // Aggressive ~26° crouched SW:L Swordwrath sprint!
      : isSwordClass
      ? 2.8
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
      ? 12.0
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

  const crouch =
    (u.type === 'pouncer_dead' ? (isPouncing ? 9 : walking ? 8.5 + Math.abs(walkCycle) * 2.5 : 7.5) : 0) +
    (u.isBlocking && !isMinion ? (isSpeartonClass ? 8.5 : 5.0) : 0) +
    (isSwordClass && !isMinion && walking ? 4.8 : isSwordClass && u.state === 'idle' ? 2.0 : 0) +
    (isMinion ? 4.0 : 0) +
    (isMinerActivelyMining && mineCycle >= 0.44 && mineCycle <= 0.66 ? 3.5 : 0) +
    (isMinerRetreating ? 3.2 : 0) +
    (isLeaping && leapP > 0.78 ? 6.0 : 0) +
    (isGiantClass && u.state === 'attack' && atkP >= 0.46 && atkP <= 0.74 ? 5.8 : 0) +
    (isGiantStomp && giantStompP >= 0.46 && giantStompP <= 0.7 ? 6.5 : 0) +
    (isStunned ? 4.5 : 0) +
    kneelDrop;

  // Authentic SW:L 70–72px skeletal coordinates
  const hipX = -1.2 + flinchX * 0.45;
  const walkBounceAmp = isGiantClass
    ? 4.0
    : u.type === 'pouncer_dead'
    ? 4.8
    : isSwordClass
    ? 3.2
    : isMageClass
    ? 1.4
    : 2.3;
  const hipY = -28.5 + crouch + (walking ? Math.abs(walkCycle) * walkBounceAmp : 0);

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

  // ---- 2. GIANT / GRIFFON / FINAL BOSS DRAGGED CORPSE & OVERHEAD CORPSE SLAM (synced to ap = 0.62!) ----
  if (u.type === 'giant' || u.type === 'giant_dead' || u.type === 'griffon' || u.type === 'final_boss') {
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
  const footLen = isGiantClass ? 9.0 : 6.4;
  const femurLen = isGiantClass ? 15.8 : 15.6;
  const tibiaLen = isGiantClass ? 15.8 : 15.6;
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
    : 11.8;
  const legSwing = walking ? walkCycle * strideAmp : isArchidonClass || isSpeartonClass ? 7.2 : 5.8;

  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = legW;

  if (u.state === 'rising' && u.type === 'riser_dead') {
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
      ctx.strokeStyle =
        u.type === 'stone_giant'
          ? `rgba(215, 224, 236, ${Math.max(0, 0.9 - ringT * 0.9)})`
          : `rgba(255, 198, 76, ${Math.max(0, 0.9 - ringT * 0.9)})`;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.ellipse(hipX + stompFwd + 4, -2, 12 + ringT * 42, 4 + ringT * 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    const stanceW = u.isBlocking && !isMinion ? 9.5 : isSwordClass && u.state === 'idle' ? 7.8 : 6.4;
    const zombieDrag = isZombieClass && walking ? -3.0 : 0;
    const backFootX = hipX - (walking ? legSwing : stanceW) + zombieDrag;
    const frontFootX = hipX + (walking ? legSwing : stanceW + 1.2);
    const liftAmp = isGiantClass
      ? 8.2
      : u.type === 'pouncer_dead'
      ? 8.0
      : isSwordClass
      ? 6.6
      : isMageClass
      ? 2.6
      : isZombieClass
      ? 3.0
      : 4.8;
    const backLift = walking ? Math.max(0, -walkCycle) * (isZombieClass ? liftAmp * 0.45 : liftAmp) : 0;
    const frontLift = walking ? Math.max(0, walkCycle) * liftAmp : 0;
    // Ankle-roll pitch: planted = 0, trailing push-off heel lifts (+0.34), lifted swing foot pitches gently (+0.16)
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
    drawDeadkaiMantle(ctx, shoulderX, shoulderY, hipX, hipY, time);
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

  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = isGiantClass ? 12.6 : 8.4;
  drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, spineArch);

  // Subtle neck taper giving clean 2px clearance into head!
  ctx.lineWidth = isGiantClass ? 7.4 : 4.6;
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY);
  ctx.lineTo(headX, headY + headR * 0.55);
  ctx.stroke();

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

  // ---- 8. ARCHIDON QUIVER SLUNG BEHIND BACK (100% OFFICIAL QUIVER PNGs FOR ALL 10 SKINS + CLASSIC LV0-3 + GOLDEN!) ----
  if (isArchidonClass) {
    drawArchidonQuiver(ctx, u, visualSkin, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit);
  }

  // ---- 9. CRISP PROPORTIONAL HEAD + EXPRESSIVE EYES / WOUNDS / SKULL FACES ----
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.arc(headX, headY, headR, 0, Math.PI * 2);
  ctx.fill();

  // Zombie brain bite wound at back-top of skull (matching dead.png / pouncer_dead.png / riser_dead.png!)
  if (
    bloodEnabled &&
    (u.type === 'dead' || u.type === 'riser_dead' || u.type === 'pouncer_dead' || u.type === 'giant_dead')
  ) {
    ctx.save();
    ctx.fillStyle = '#c42442';
    ctx.beginPath();
    ctx.arc(headX - headR * 0.22, headY - headR * 0.58, headR * 0.48, Math.PI * 0.85, Math.PI * 1.95);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff7d9e';
    ctx.beginPath();
    ctx.arc(headX - headR * 0.16, headY - headR * 0.65, headR * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Toxic Dead glowing green pustules
  if (u.type === 'toxic_dead') {
    ctx.fillStyle = '#90ff2e';
    ctx.beginPath();
    ctx.arc(headX + 3.5, headY + 1.5, 1.9, 0, Math.PI * 2);
    ctx.arc(shoulderX + 2.5, shoulderY + 6, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Deadkai grinning white skull face inside dark cyan head (exact deadkai.png!)
  if (u.type === 'deadkai') {
    ctx.fillStyle = '#efe9dc';
    ctx.beginPath();
    ctx.ellipse(headX + 2.2, headY + 0.5, headR * 0.62, headR * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0d151c';
    ctx.beginPath();
    ctx.ellipse(headX + 4.4, headY - 1.2, 1.9, 1.5, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0d151c';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(headX + 1.0, headY + 3.2);
    ctx.lineTo(headX + 6.4, headY + 2.4);
    ctx.stroke();
  }

  // Kai Rider (Giantlord Sightless): grey stone blindfold plate & jagged white bone teeth!
  if (u.type === 'kai_rider') {
    ctx.fillStyle = '#9aa0a6';
    ctx.strokeStyle = '#36393d';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(headX - 2, headY - 5.5, headR + 4.5, 6.2, 2.5);
    ctx.fill();
    ctx.stroke();
    // Jagged white bone teeth grin below blindfold
    ctx.fillStyle = '#f2ece0';
    for (let t = 0; t < 4; t++) {
      ctx.beginPath();
      ctx.moveTo(headX + 1 + t * 2.5, headY + 2.2);
      ctx.lineTo(headX + 2.2 + t * 2.5, headY + 5.6);
      ctx.lineTo(headX + 3.5 + t * 2.5, headY + 2.2);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Expressive glowing eyes for skins, Madness, & Pouncer Dead
  if (
    u.type === 'pouncer_dead' ||
    u.madnessTimer > 0 ||
    visualSkin === 'vamp' ||
    visualSkin === 'voltaic' ||
    visualSkin === 'lava' ||
    visualSkin === 'pyroblaze' ||
    visualSkin === 'undead'
  ) {
    ctx.fillStyle =
      u.madnessTimer > 0
        ? '#ff2a18'
        : u.type === 'pouncer_dead'
        ? '#ffe838'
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
    ctx.rotate(-archAimAngle * 0.45);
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
    time
  );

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
// WORLD-SPACE VFX (UC MARKER, PORTALS, DIRT MOUND, AURAS & STATUS EFFECTS)
// ============================================================================

function drawUCGroundMarker(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  screenX: number,
  groundY: number,
  s: number,
  time: number
): void {
  const pulse = 1 + Math.sin(time * 6) * 0.05;
  ctx.save();
  const ctrlImg = getLoadedImage(ASSETS.ui.controlIcon);
  if (ctrlImg) {
    ctx.translate(screenX, groundY + 2);
    ctx.scale(1, 0.34);
    ctx.shadowColor = 'rgba(255, 224, 32, 0.85)';
    ctx.shadowBlur = 12;
    ctx.globalAlpha = 0.78;
    const sz = 62 * s * pulse;
    ctx.drawImage(ctrlImg, -sz * 0.5, -sz * 0.5, sz, sz);
  } else {
    ctx.shadowColor = 'rgba(255, 224, 32, 0.85)';
    ctx.shadowBlur = 10;
    drawFivePointStar(
      ctx,
      screenX,
      groundY + 2,
      36 * s * pulse,
      15 * s * pulse,
      0.34,
      'rgba(255, 232, 48, 0.16)',
      '#ffe51c',
      3.5
    );
  }
  ctx.restore();

  if (u.ucSelectTimer && u.ucSelectTimer > 0) {
    const p = 1 - u.ucSelectTimer / 0.48;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - p);
    ctx.strokeStyle = '#fff066';
    ctx.lineWidth = 4 * (1 - p * 0.6);
    ctx.beginPath();
    ctx.ellipse(screenX, groundY + 2, (24 + p * 46) * s, (9 + p * 16) * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawArcaneGroundPortal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  color: string,
  alpha: number,
  time: number
): void {
  if (alpha <= 0.02) return;
  const ry = rx * 0.3;
  ctx.save();
  ctx.globalAlpha = alpha * 0.9;
  const grad = ctx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, rx);
  grad.addColorStop(0, 'rgba(255, 245, 255, 0.8)');
  grad.addColorStop(0.45, color);
  grad.addColorStop(1, 'rgba(20, 8, 40, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rotating arcane rune ring segments
  ctx.strokeStyle = '#f8e6ff';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 6; i++) {
    const a = time * 3.8 + (i * Math.PI) / 3;
    const px = cx + Math.cos(a) * rx * 0.78;
    const py = cy + Math.sin(a) * ry * 0.78;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRiserDirtMound(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  s: number,
  riseProgress: number,
  time: number
): void {
  ctx.save();
  // Layered dark-brown heaped dirt mound (exact riser_dead.png!)
  ctx.fillStyle = '#633c1b';
  ctx.strokeStyle = '#38200c';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 28 * s, groundY + 4);
  ctx.quadraticCurveTo(cx - 18 * s, groundY - 12 * s, cx - 4 * s, groundY - 14 * s);
  ctx.quadraticCurveTo(cx + 12 * s, groundY - 15 * s, cx + 29 * s, groundY + 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Lighter warm earth crest highlight
  ctx.fillStyle = '#8b572a';
  ctx.beginPath();
  ctx.ellipse(cx - 2 * s, groundY - 5 * s, 18 * s, 6 * s, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Scattered flying soil clods around base
  ctx.fillStyle = '#523015';
  for (let i = 0; i < 6; i++) {
    const t = (riseProgress * 1.4 + i * 0.21) % 1;
    const ang = -Math.PI * 0.15 - (i / 5) * Math.PI * 0.7;
    const dist = (14 + t * 18) * s;
    const bx = cx + Math.cos(ang) * dist;
    const by = groundY - Math.sin(-ang) * (8 + Math.sin(t * Math.PI) * 14) * s + 2;
    ctx.beginPath();
    ctx.arc(bx, by, (2.2 + (i % 2)) * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // Suppress unused warning if needed
  void time;
  ctx.restore();
}

function drawWorldSpacePreBodyFX(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  screenX: number,
  baseY: number,
  s: number,
  time: number,
  visualSkin: SkinId,
  isGiantClass: boolean
): void {
  // Swordwrath Rage translucent red speed afterimages + fierce crimson aura!
  if (u.rageTimer > 0) {
    const movingFast = u.state === 'move' || u.state === 'leap' || u.state === 'attack';
    if (movingFast) {
      for (let g = 1; g <= 3; g++) {
        const gx = screenX - u.facing * g * 11 * s;
        const gy = baseY + g * 0.8;
        ctx.save();
        ctx.globalAlpha = Math.max(0.08, 0.34 - g * 0.085);
        ctx.fillStyle = '#ff2816';
        ctx.strokeStyle = '#ff2816';
        ctx.lineCap = 'round';
        ctx.lineWidth = 7 * s;
        ctx.beginPath();
        ctx.moveTo(gx, gy - 26 * s);
        ctx.lineTo(gx + u.facing * 8 * s, gy - 49 * s);
        ctx.moveTo(gx, gy - 26 * s);
        ctx.lineTo(gx - u.facing * 9 * s, gy - 3 * s);
        ctx.moveTo(gx, gy - 26 * s);
        ctx.lineTo(gx + u.facing * 10 * s, gy - 5 * s);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(gx + u.facing * 9 * s, gy - 58 * s, 7.2 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.save();
    const rPulse = 1 + Math.sin(time * 18) * 0.09;
    const grad = ctx.createRadialGradient(screenX, baseY - 36 * s, 4 * s, screenX, baseY - 36 * s, 40 * s * rPulse);
    grad.addColorStop(0, 'rgba(255, 42, 18, 0.62)');
    grad.addColorStop(0.55, 'rgba(255, 22, 12, 0.28)');
    grad.addColorStop(1, 'rgba(255, 20, 10, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(screenX, baseY - 36 * s, 40 * s * rPulse, 0, Math.PI * 2);
    ctx.fill();
    // Rising fiery rage sparks
    for (let i = 0; i < 4; i++) {
      const p = (time * 2.4 + i * 0.25 + u.id * 0.13) % 1;
      const sx = screenX + Math.sin(time * 8 + i * 2.1) * 14 * s;
      const sy = baseY - (8 + p * 62) * s;
      ctx.fillStyle = p < 0.45 ? '#ffe852' : '#ff3218';
      ctx.globalAlpha = 1 - p;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.4 * s * (1 - p * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Fierce Spearton Madness crimson battle-aura!
  if (u.madnessTimer > 0) {
    ctx.save();
    const mPulse = 1 + Math.sin(time * 15) * 0.08;
    const grad = ctx.createRadialGradient(screenX, baseY - 38 * s, 6 * s, screenX, baseY - 38 * s, 46 * s * mPulse);
    grad.addColorStop(0, 'rgba(255, 28, 16, 0.68)');
    grad.addColorStop(0.55, 'rgba(210, 14, 14, 0.34)');
    grad.addColorStop(1, 'rgba(180, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(screenX, baseY - 38 * s, 46 * s * mPulse, 0, Math.PI * 2);
    ctx.fill();
    // Pulsing battle-cry shock ring
    const cryP = (time * 1.4 + u.id * 0.2) % 1;
    ctx.strokeStyle = `rgba(255, 52, 32, ${(1 - cryP) * 0.55})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(screenX, baseY - 2, (16 + cryP * 28) * s, (5 + cryP * 8) * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Subtle Lava warm magma underglow
  if (visualSkin === 'lava' && !u.isCrawling) {
    ctx.save();
    const grad = ctx.createRadialGradient(screenX, baseY - 34 * s, 4 * s, screenX, baseY - 34 * s, (isGiantClass ? 38 : 30) * s);
    grad.addColorStop(0, 'rgba(255, 118, 22, 0.28)');
    grad.addColorStop(1, 'rgba(255, 80, 10, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(screenX, baseY - 34 * s, (isGiantClass ? 38 : 30) * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawWorldSpacePostBodyFX(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  screenX: number,
  baseY: number,
  s: number,
  time: number,
  visualSkin: SkinId,
  isGiantClass: boolean
): void {
  // 1. VOLTAIC CHARGE RING (glowing cyan circular progress gauge, pulsing bright electric blue at 100%!)
  if (u.voltaicCharge > 0) {
    const pct = clamp(u.voltaicCharge / 100, 0, 1);
    const full = pct >= 0.995;
    const cy = baseY - (isGiantClass ? 40 : 38) * s;
    const r = (isGiantClass ? 28 : 22) * s;
    ctx.save();
    ctx.strokeStyle = 'rgba(20, 60, 90, 0.42)';
    ctx.lineWidth = 3.2 * Math.min(1.4, s);
    ctx.beginPath();
    ctx.arc(screenX, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.shadowColor = full ? '#7df7ff' : '#35dcff';
    ctx.shadowBlur = full ? 14 + Math.sin(time * 22) * 5 : 8;
    ctx.strokeStyle = full ? (Math.sin(time * 24) > 0 ? '#d6feff' : '#3de6ff') : '#46e2ff';
    ctx.lineWidth = (full ? 4.2 : 3.2) * Math.min(1.4, s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(screenX, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
    ctx.stroke();

    // Electric arcs crackling around ring at 100% charge!
    if (full) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        const a = time * 11 + i * 2.1 + u.id;
        const x1 = screenX + Math.cos(a) * (r - 2);
        const y1 = cy + Math.sin(a) * (r - 2);
        const x2 = screenX + Math.cos(a + 0.35) * (r + 5 * s);
        const y2 = cy + Math.sin(a + 0.35) * (r + 5 * s);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo((x1 + x2) * 0.5 + Math.sin(time * 40 + i) * 3, (y1 + y2) * 0.5);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 2. ICE FREEZE FACETED CRYSTALLINE ICE SHARDS (replaces flat fillRect box!)
  if (u.freezeTimer > 0) {
    ctx.save();
    ctx.translate(screenX, baseY);
    const w = (isGiantClass ? 28 : 20) * s;
    const h = (isGiantClass ? 74 : 68) * s;
    const grad = ctx.createLinearGradient(-w, -h, w, 0);
    grad.addColorStop(0, 'rgba(215, 248, 255, 0.72)');
    grad.addColorStop(0.45, 'rgba(98, 206, 255, 0.52)');
    grad.addColorStop(1, 'rgba(42, 134, 214, 0.65)');
    ctx.fillStyle = grad;
    ctx.strokeStyle = 'rgba(235, 252, 255, 0.94)';
    ctx.lineWidth = 2;
    // Main faceted crystal spire
    ctx.beginPath();
    ctx.moveTo(-w * 0.95, 2);
    ctx.lineTo(-w * 1.12, -h * 0.42);
    ctx.lineTo(-w * 0.52, -h * 0.92);
    ctx.lineTo(0, -h * 1.06);
    ctx.lineTo(w * 0.58, -h * 0.86);
    ctx.lineTo(w * 1.08, -h * 0.36);
    ctx.lineTo(w * 0.88, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Side jagged crystal shards
    ctx.beginPath();
    ctx.moveTo(-w * 0.82, 2);
    ctx.lineTo(-w * 1.38, -h * 0.28);
    ctx.lineTo(-w * 0.9, -h * 0.56);
    ctx.moveTo(w * 0.76, 2);
    ctx.lineTo(w * 1.32, -h * 0.24);
    ctx.lineTo(w * 0.86, -h * 0.52);
    ctx.stroke();

    // Inner specular refraction lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-w * 0.4, -h * 0.82);
    ctx.lineTo(-w * 0.08, -h * 0.35);
    ctx.lineTo(-w * 0.55, -2);
    ctx.moveTo(w * 0.36, -h * 0.74);
    ctx.lineTo(w * 0.14, -h * 0.24);
    ctx.stroke();
    ctx.restore();
  }

  // 3. ICE SKIN FROST MOTES (drifting pale-cyan diamond dust)
  if (visualSkin === 'ice') {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const p = (time * 1.1 + i * 0.33 + u.id * 0.19) % 1;
      const fx = screenX + Math.sin(time * 3.2 + i * 2.2 + u.id) * 16 * s;
      const fy = baseY - (12 + (1 - p) * 52) * s;
      const r = (2.6 * (1 - Math.abs(p - 0.5) * 1.5)) * Math.min(1.4, s);
      ctx.fillStyle = '#d4f9ff';
      ctx.globalAlpha = 0.75 * Math.sin(p * Math.PI);
      ctx.beginPath();
      ctx.moveTo(fx, fy - r);
      ctx.lineTo(fx + r * 0.7, fy);
      ctx.lineTo(fx, fy + r);
      ctx.lineTo(fx - r * 0.7, fy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 4. LAVA EMBER SPARKS & BURNING FLAME TONGUES (`u.burnTimer > 0`)
  if (visualSkin === 'lava') {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const p = (time * 1.55 + i * 0.33 + u.id * 0.23) % 1;
      const lx = screenX + Math.sin(time * 4.5 + i * 2.4 + u.id) * 14 * s;
      const ly = baseY - (10 + p * 54) * s;
      ctx.fillStyle = p < 0.4 ? '#ffe44d' : '#ff7b14';
      ctx.globalAlpha = (1 - p) * 0.85;
      ctx.beginPath();
      ctx.arc(lx, ly, 2.2 * s * (1 - p * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  if (u.burnTimer > 0) {
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const ph = time * 11 + i * 1.7 + u.id;
      const fx = screenX + (i - 1.5) * 8 * s + Math.sin(ph) * 2.5 * s;
      const fy = baseY - (14 + (i % 2) * 16) * s;
      const fh = (14 + Math.sin(ph * 1.4) * 5) * s;
      const fw = 5.2 * s;
      ctx.fillStyle = 'rgba(255, 92, 12, 0.82)';
      ctx.beginPath();
      ctx.moveTo(fx - fw, fy);
      ctx.quadraticCurveTo(fx - fw * 0.4, fy - fh * 0.6, fx + Math.sin(ph) * 3, fy - fh);
      ctx.quadraticCurveTo(fx + fw * 0.5, fy - fh * 0.5, fx + fw, fy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 240, 88, 0.9)';
      ctx.beginPath();
      ctx.moveTo(fx - fw * 0.5, fy);
      ctx.quadraticCurveTo(fx, fy - fh * 0.65, fx + fw * 0.5, fy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 5. PYROBLAZE WORLD-SPACE UPRIGHT RISING EMBERS (never rotates with tilted torso!)
  if (visualSkin === 'pyroblaze') {
    ctx.save();
    for (let e = 0; e < 4; e++) {
      const p = (time * 2.0 + e * 0.25 + u.id * 0.17) % 1;
      const ex = screenX + Math.sin(time * 5.2 + e * 2.1 + u.id) * 14 * s;
      const ey = baseY - (12 + p * 60) * s;
      ctx.fillStyle = p < 0.45 ? '#fff25c' : '#ff6b14';
      ctx.globalAlpha = (1 - p) * 0.92;
      ctx.beginPath();
      ctx.arc(ex, ey, (2.5 * (1 - p * 0.4)) * Math.min(1.5, s), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 6. VAMP DARK CRIMSON-PURPLE WISPS & POISON GREEN BUBBLES (`u.poisonTimer > 0`)
  if (visualSkin === 'vamp') {
    ctx.save();
    for (let w = 0; w < 3; w++) {
      const p = (time * 1.35 + w * 0.33 + u.id * 0.19) % 1;
      const wx = screenX + Math.sin(time * 4.2 + w * 2.5 + u.id) * 15 * s;
      const wy = baseY - (10 + p * 56) * s;
      ctx.fillStyle = w % 2 === 0 ? 'rgba(138, 16, 86, 0.72)' : 'rgba(66, 240, 255, 0.55)';
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.8;
      ctx.beginPath();
      ctx.ellipse(wx, wy, 3.2 * s, 5.2 * s, Math.sin(time * 3 + w) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  if (u.poisonTimer > 0) {
    ctx.save();
    const pGrad = ctx.createRadialGradient(screenX, baseY - 34 * s, 4 * s, screenX, baseY - 34 * s, 28 * s);
    pGrad.addColorStop(0, 'rgba(98, 232, 46, 0.24)');
    pGrad.addColorStop(1, 'rgba(72, 200, 30, 0)');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(screenX, baseY - 34 * s, 28 * s, 0, Math.PI * 2);
    ctx.fill();
    for (let b = 0; b < 4; b++) {
      const p = (time * 1.6 + b * 0.25 + u.id * 0.31) % 1;
      const bx = screenX + Math.sin(time * 4 + b * 1.9 + u.id) * 14 * s;
      const by = baseY - (12 + p * 54) * s;
      const br = (2.1 + Math.sin(p * Math.PI) * 2.2) * Math.min(1.4, s);
      ctx.fillStyle = 'rgba(130, 255, 64, 0.78)';
      ctx.strokeStyle = 'rgba(218, 255, 180, 0.85)';
      ctx.lineWidth = 1;
      ctx.globalAlpha = 1 - p * 0.85;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 7. MERIC PROJECTILE BARRIER SHIMMER (faint cyan-gold translucent dome shimmer!)
  if (u.type === 'meric') {
    const activePulse = u.isBlocking || u.state === 'attack' ? 1 : 0.45;
    const shimmer = (0.14 + Math.sin(time * 5 + u.id) * 0.04) * activePulse;
    ctx.save();
    const r = 46 * s;
    const grad = ctx.createRadialGradient(screenX, baseY - 36 * s, r * 0.55, screenX, baseY - 36 * s, r);
    grad.addColorStop(0, 'rgba(120, 230, 255, 0)');
    grad.addColorStop(0.75, `rgba(116, 224, 255, ${shimmer})`);
    grad.addColorStop(1, `rgba(255, 226, 118, ${shimmer * 1.45})`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(screenX, baseY - 36 * s, r, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();
    ctx.strokeStyle = `rgba(170, 240, 255, ${shimmer * 1.8})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(screenX, baseY - 36 * s, r, Math.PI * 0.98, Math.PI * 2.02);
    ctx.stroke();
    ctx.restore();
  }

  // 8. DEADKAI HOODED REAPER APPARITION (gliding ahead during Reaper Pull cast!)
  if (u.type === 'deadkai' && u.state === 'attack' && u.attackAnimProgress >= 0.34 && u.attackAnimProgress <= 0.94) {
    const rt = (u.attackAnimProgress - 0.34) / 0.6;
    const rx = screenX + u.facing * (34 + Math.sin(rt * Math.PI) * 95) * s;
    const ry = baseY - (34 + Math.sin(rt * Math.PI * 2) * 8) * s;
    const rAlpha = Math.sin(rt * Math.PI) * 0.82;
    ctx.save();
    ctx.globalAlpha = rAlpha;
    // Spectral violet tether back to Deadkai
    ctx.strokeStyle = 'rgba(182, 92, 255, 0.55)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(screenX + u.facing * 18 * s, baseY - 46 * s);
    ctx.quadraticCurveTo((screenX + rx) * 0.5, ry - 12 * s, rx, ry);
    ctx.stroke();
    // Hooded Reaper apparition silhouette
    ctx.translate(rx, ry);
    ctx.scale(u.facing * s, s);
    ctx.fillStyle = 'rgba(20, 10, 34, 0.86)';
    ctx.strokeStyle = '#c478ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-4, -18);
    ctx.quadraticCurveTo(8, -22, 10, -8);
    ctx.lineTo(13, 18);
    ctx.lineTo(3, 13);
    ctx.lineTo(-4, 20);
    ctx.lineTo(-12, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Glowing phantom eyes
    ctx.fillStyle = '#e5a8ff';
    ctx.beginPath();
    ctx.arc(4, -12, 1.8, 0, Math.PI * 2);
    ctx.fill();
    // Spectral scythe crescent
    ctx.strokeStyle = '#d99bff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-6, 10);
    ctx.lineTo(12, -16);
    ctx.quadraticCurveTo(22, -12, 18, -2);
    ctx.stroke();
    ctx.restore();
  }
}

// ============================================================================
// ALL 6 AUTHENTIC STICK WAR: LEGACY DEATH ANIMATIONS
// ============================================================================

function drawDeadStickman(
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

  const elapsed = Math.max(0, 2.6 - u.deathTimer);
  const dp = clamp(elapsed / 0.52, 0, 1);

  // 1. MERIC SMOKE-PUFF DEATH (instant billowing dark & pearl-white arcane smoke cloud!)
  if (kind === 'smoke') {
    const smokeP = clamp(elapsed / 0.65, 0, 1);
    if (elapsed < 0.16) {
      // Rapidly dissolving robed silhouette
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

  // 2. KNEELING DEATH (All Giants/Bosses ALWAYS + occasional Swordwrath/Archidon!)
  if (kind === 'kneel') {
    ctx.scale(u.facing * s, s);
    const k = smoothstep(dp);
    const hipX = -2;
    const hipY = -28 + k * 14.5; // drops heavily onto both knees!
    const shoulderX = hipX + 6 + k * 11;
    const shoulderY = hipY - 22 + k * 11.5;
    const headX = shoulderX + 4 + k * 5;
    const headY = shoulderY - 9 + k * 12;

    // Legs folded onto knees on the ground
    ctx.lineWidth = legW;
    drawIKLeg(ctx, hipX, hipY, hipX - 10 * k - 5 * (1 - k), -2.8, femurLen, tibiaLen, footLen, 0.4 * k);
    drawIKLeg(ctx, hipX, hipY, hipX + 4, -2.8, femurLen, tibiaLen, footLen, 0.25 * k);

    // Curved slumped torso
    ctx.lineWidth = torsoW;
    drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, 5 + k * 4);

    // Head hanging heavily forward over knees
    ctx.beginPath();
    ctx.arc(headX, headY, headR, 0, Math.PI * 2);
    ctx.fill();

    // Keep iconic Boss/Giant mask on during kneeling death
    drawHeadgear(ctx, u, visualSkin, headX, headY, headR, gearColor, accentColor, isGoldUnit);

    // Both arms clutching chest/torso in agony
    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = armW;
    drawIKArm(ctx, shoulderX, shoulderY + 2, hipX + 8, hipY - 4, 13, 12, 1);
    drawIKArm(ctx, shoulderX - 2, shoulderY + 3, hipX + 4, hipY - 1, 13, 12, 1);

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
    const hipY = -28 + phase1 * 14 + phase2 * 9.5; // -28 -> -14 -> -4.5
    const shoulderX = hipX + 4 + phase1 * 8 + phase2 * 13;
    const shoulderY = hipY - 22 * (1 - phase2 * 0.85) + phase1 * 6;
    const headX = shoulderX + 2 + phase2 * 9.5;
    const headY = Math.min(-headR + 1, shoulderY - 9 * (1 - phase2 * 0.88));

    // Legs buckling onto knees then trailing flat
    ctx.lineWidth = legW;
    drawIKLeg(ctx, hipX, hipY, hipX - 11 - phase2 * 10, -2.8, femurLen, tibiaLen, footLen, 0.45 * phase1);
    drawIKLeg(ctx, hipX, hipY, hipX - 3 - phase2 * 7, -2.8, femurLen, tibiaLen, footLen, 0.3 * phase1);

    ctx.lineWidth = torsoW;
    drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, 4 * (1 - phase2 * 0.5));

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

    ctx.lineWidth = legW;
    drawIKLeg(ctx, hipX, hipY, -6, -2.8, femurLen, tibiaLen, footLen, 0.25);
    drawIKLeg(ctx, hipX, hipY, 7, -2.8, femurLen, tibiaLen, footLen, 0.15);
    ctx.lineWidth = torsoW;
    drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, backFall ? -3.5 : 4.5);

    ctx.beginPath();
    ctx.arc(headX, headY, headR, 0, Math.PI * 2);
    ctx.fill();
    drawHeadgear(ctx, u, visualSkin, headX, headY, headR, gearColor, accentColor, isGoldUnit);

    // BOTH hands clutching forehead / back of skull around the fatal arrow!
    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = armW;
    const clutchX = headX + (backFall ? 7 : -6);
    const clutchY = headY - 2;
    drawIKArm(ctx, shoulderX, shoulderY + 2, clutchX, clutchY, 13, 12, backFall ? 1 : -1);
    drawIKArm(ctx, shoulderX - 1, shoulderY + 3, clutchX - 1, clutchY + 3, 13, 12, backFall ? 1 : -1);

    // Draw stuck arrows rotated with the falling head!
    drawStuckBodyArrows(ctx, u, s, headX, headY, isSpeartonClass);
    if (bloodEnabled && elapsed < 0.4) {
      ctx.fillStyle = 'rgba(195, 16, 22, 0.75)';
      ctx.beginPath();
      ctx.arc(headX + (backFall ? 4 : -4), headY - 2, 3.5 + dp * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // 5. EXPLOSION / HEAVY KNOCKBACK RAGDOLL TUMBLE (spins airborne, bounces & splays limp on landing!)
  const airborne = u.jumpZ > 3;
  const ragRot = airborne
    ? elapsed * 8.2 * -u.facing
    : -u.facing * (Math.PI * 0.49);

  if (airborne) {
    ctx.translate(0, -28 * s);
    ctx.rotate(ragRot);
    ctx.translate(0, 28 * s);
  } else {
    ctx.rotate(ragRot);
  }
  ctx.scale(u.facing * s, s);

  const flail = airborne ? Math.sin(elapsed * 22 + u.id) * 9 : 0;
  ctx.lineWidth = legW;
  drawIKLeg(ctx, 0, -26, -12 + flail * 0.5, -5, femurLen, tibiaLen, footLen, 0.4);
  drawIKLeg(ctx, 0, -26, 11 - flail * 0.5, -6, femurLen, tibiaLen, footLen, -0.2);
  ctx.lineWidth = torsoW;
  drawCurvedSpine(ctx, 0, -26, 2, -49, -2.5);
  ctx.beginPath();
  ctx.arc(2, -59, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = armW;
  drawIKArm(ctx, 2, -47, -14, -56 + flail, 13, 12, -1);
  drawIKArm(ctx, 2, -47, 15, -54 - flail, 13, 12, 1);
  drawStuckBodyArrows(ctx, u, s, 2, -59, isSpeartonClass);
  void isMageClass;
  void isZombieClass;
  ctx.restore();
}

// ============================================================================
// IDLE FLOURISH: SWORDWRATH / SPEARTON ATHLETIC PUSH-UPS!
// ============================================================================

function drawPushupFlourish(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  visualSkin: SkinId,
  bodyColor: string,
  gearColor: string,
  accentColor: string,
  isGoldUnit: boolean,
  time: number
): void {
  const rep = Math.sin(time * 4.4 + u.id) * 0.5 + 0.5; // 0 = low chest near ground, 1 = extended plank!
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
  if (u.type === 'spearton' || u.type === 'elite_spearton') {
    const shieldUrl =
      visualSkin !== 'classic' ? ASSETS.skinSpShields[visualSkin] : u.armorTier >= 1 ? ASSETS.equip.speartonShield : undefined;
    const sImg = shieldUrl ? getLoadedImage(shieldUrl) : null;
    ctx.save();
    ctx.translate(-32, -8);
    ctx.rotate(-0.25);
    if (sImg) {
      ctx.drawImage(sImg, -12, -14, 24, 28);
    } else {
      ctx.fillStyle = '#733e06';
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else {
    ctx.strokeStyle = '#9aa4b2';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-30, -3);
    ctx.lineTo(-4, -3);
    ctx.stroke();
  }

  ctx.strokeStyle = bodyColor;
  ctx.fillStyle = bodyColor;
  // Straight plank legs to planted toes
  ctx.lineWidth = 6.2;
  drawIKLeg(ctx, hipX, hipY, -34, -2.8, 15.6, 15.6, 5.5, -Math.PI * 0.45, 1);
  // Rigid torso plank
  ctx.lineWidth = 8.4;
  drawCurvedSpine(ctx, hipX, hipY, shoulderX, shoulderY, 1.0);
  // Head
  ctx.beginPath();
  ctx.arc(headX, headY, 7.6, 0, Math.PI * 2);
  ctx.fill();
  drawHeadgear(ctx, u, visualSkin, headX, headY, 7.6, gearColor, accentColor, isGoldUnit);
  // Pumping 2-bone IK push-up arms!
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 5.5;
  drawIKArm(ctx, shoulderX, shoulderY + 1, shoulderX + 2, -2.6, 11.5, 11.5, -1);
  drawIKArm(ctx, shoulderX - 2, shoulderY + 2, shoulderX - 1, -2.6, 11.5, 11.5, -1);
}

// ============================================================================
// CRAWLING DEAD (Alternating 2-arm drag, torn exposed-spine waist, feral claw!)
// ============================================================================

function drawCrawlingDead(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  bodyColor: string,
  accentColor: string,
  time: number,
  bloodEnabled: boolean
): void {
  const isMoving = u.state === 'move' || u.state === 'crawling';
  const isAttacking = u.state === 'attack';
  const phase = isMoving ? u.animTime * 8.5 + u.id : time * 2.2 + u.id;
  const pull1 = Math.sin(phase);
  const pull2 = Math.sin(phase + Math.PI);
  const lunge = Math.abs(Math.sin(phase)) * 2.6;

  // Subtle dark drag-scuffs behind torn waist
  ctx.save();
  ctx.fillStyle = bloodEnabled ? 'rgba(95, 14, 18, 0.34)' : 'rgba(20, 20, 20, 0.22)';
  ctx.beginPath();
  ctx.ellipse(-26, -1.5, 13, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Exposed trailing white spine bone & torn bloody waist!
  if (bloodEnabled) {
    ctx.strokeStyle = '#9e151f';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(-21, -4.5);
    ctx.lineTo(-14, -5.5);
    ctx.stroke();
    ctx.strokeStyle = '#dfd7c2';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-24, -4);
    ctx.lineTo(-15, -5.5);
    ctx.stroke();
  }

  // Far pulling arm (hand-over-hand crawling drag)
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 5.4;
  if (isAttacking) {
    const ap = u.attackAnimProgress;
    const clawY = ap < 0.35 ? -18 * (ap / 0.35) : -18 + 20 * ((ap - 0.35) / 0.65);
    drawIKArm(ctx, 8, -9, 24, -4 + clawY * 0.7, 12, 11, -1);
  } else {
    const h2x = 13 + pull2 * 9;
    const h2y = -2.6 - Math.max(0, pull2) * 6.5;
    drawIKArm(ctx, 6, -9, h2x, h2y, 12, 11, -1);
  }

  // Hunched low torso
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 7.6;
  ctx.beginPath();
  ctx.moveTo(-16, -5);
  ctx.quadraticCurveTo(-3, -11.5 - lunge * 0.3, 9, -9.5 - lunge * 0.35);
  ctx.stroke();

  // Head
  const hx = 17.5;
  const hy = -12.5 - lunge * 0.35;
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.arc(hx, hy, 7.2, 0, Math.PI * 2);
  ctx.fill();

  if (u.type === 'toxic_dead') {
    const tdHelm = getLoadedImage(ASSETS.equip.toxicDeadHelm);
    if (tdHelm) {
      const dh = 19;
      const dw = dh * (tdHelm.naturalWidth / tdHelm.naturalHeight);
      ctx.drawImage(tdHelm, hx - dw * 0.5, hy - dh * 0.58, dw, dh);
    }
  } else if (bloodEnabled) {
    ctx.fillStyle = '#c42442';
    ctx.beginPath();
    ctx.arc(hx - 2, hy - 4, 3.2, Math.PI * 0.9, Math.PI * 2);
    ctx.fill();
  }

  // Glowing undead eye
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(hx + 3.4, hy - 0.8, 1.9, 0, Math.PI * 2);
  ctx.fill();

  // Near pulling / slashing arm
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 5.6;
  if (isAttacking) {
    const ap = u.attackAnimProgress;
    const swipe = ap < 0.32 ? -16 * (ap / 0.32) : ap < 0.62 ? -16 + 24 * ((ap - 0.32) / 0.3) : 8 * (1 - (ap - 0.62) / 0.38);
    drawIKArm(ctx, 9, -8, 25, -5 + swipe * 0.65, 12, 11, -1);
  } else {
    const h1x = 14 + pull1 * 9.5;
    const h1y = -2.6 - Math.max(0, pull1) * 7.0;
    drawIKArm(ctx, 8, -8, h1x, h1y, 12, 11, -1);
  }
}

// ============================================================================
// ROBES, MANTLES, MOUNTED DEADKAI & TORSO SKIN/GORE DETAILS
// ============================================================================

function drawMericClericRobe(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  shoulderX: number,
  shoulderY: number,
  walkCycle: number,
  isAlly: boolean,
  time: number
): void {
  // Exact meric.png 1:1: flowing jet-black cloak, crisp golden yellow trim, royal-blue inner hem!
  const sway = walkCycle * 4.5 + Math.sin(time * 3.4) * 1.6;
  ctx.save();
  // Royal blue inner hem lining
  ctx.fillStyle = isAlly ? '#1e33a8' : '#7a1932';
  ctx.beginPath();
  ctx.moveTo(shoulderX - 2, shoulderY + 4);
  ctx.quadraticCurveTo(hipX - 4, hipY + 12, hipX - 18 - sway * 0.5, -1);
  ctx.lineTo(hipX + 11, -1);
  ctx.quadraticCurveTo(shoulderX + 7, hipY, shoulderX + 4, shoulderY + 4);
  ctx.closePath();
  ctx.fill();

  // Sweeping black outer cloak with crisp gold border
  ctx.fillStyle = isAlly ? '#0d0f14' : '#2e0e14';
  ctx.strokeStyle = '#f2cc3a';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(shoulderX - 4, shoulderY + 1);
  ctx.quadraticCurveTo(hipX - 9, hipY + 9, hipX - 21 - sway * 0.6, -1.5);
  ctx.lineTo(hipX - 4 - sway * 0.2, -1.5);
  ctx.quadraticCurveTo(hipX + 4, hipY + 6, shoulderX + 6, shoulderY + 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawMagikillElderRobe(
  ctx: CanvasRenderingContext2D,
  visualSkin: SkinId,
  shoulderX: number,
  shoulderY: number,
  hipX: number,
  hipY: number,
  walkCycle: number,
  time: number
): void {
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

function drawDeadkaiMantle(
  ctx: CanvasRenderingContext2D,
  shoulderX: number,
  shoulderY: number,
  hipX: number,
  hipY: number,
  time: number
): void {
  // Exact deadkai.png: spiked faded-bronze jagged dorsal mantle flaring behind back!
  const flutter = Math.sin(time * 5.2) * 2.2;
  ctx.save();
  ctx.fillStyle = '#806944';
  ctx.strokeStyle = '#332818';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(shoulderX - 3, shoulderY + 2);
  ctx.lineTo(shoulderX - 18, shoulderY - 12 + flutter);
  ctx.lineTo(shoulderX - 14, shoulderY - 1);
  ctx.lineTo(shoulderX - 23, shoulderY + 2 + flutter * 0.8);
  ctx.lineTo(shoulderX - 15, shoulderY + 9);
  ctx.lineTo(hipX - 18, hipY + 2 + flutter * 0.5);
  ctx.lineTo(hipX - 2, hipY + 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawMountedDeadkai(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  hipX: number,
  hipY: number,
  shoulderX: number,
  shoulderY: number,
  time: number,
  summonP: number
): void {
  // Exact kai_rider.png: leather-gold saddle harness strapped to Giantlord Sightless + miniature articulated Deadkai rider!
  const mountX = shoulderX - 10;
  const mountY = shoulderY + 2;
  ctx.save();
  // Saddle harness straps across Giantlord's back
  ctx.strokeStyle = '#997a3d';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(mountX - 2, mountY + 3);
  ctx.lineTo(shoulderX + 6, shoulderY + 8);
  ctx.moveTo(mountX - 4, mountY + 12);
  ctx.lineTo(hipX + 4, hipY - 2);
  ctx.stroke();

  // Saddle backrest quiver-chair
  ctx.fillStyle = '#8f723b';
  ctx.strokeStyle = '#362912';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(mountX - 9, mountY - 5, 12, 18, 3);
  ctx.fill();
  ctx.stroke();

  // Articulated miniature Deadkai rider perched in saddle!
  const rx = mountX - 2;
  const ry = mountY - 6;
  const raise = summonP > 0 ? Math.sin(summonP * Math.PI) * 9 : Math.sin(time * 4 + u.id) * 1.4;
  ctx.strokeStyle = '#153445';
  ctx.fillStyle = '#153445';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(rx - 2, ry + 5);
  ctx.lineTo(rx + 1, ry - 9);
  ctx.stroke();
  // Rider skull head
  ctx.beginPath();
  ctx.arc(rx + 2, ry - 14, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2ecdf';
  ctx.beginPath();
  ctx.arc(rx + 3.4, ry - 14, 2.7, 0, Math.PI * 2);
  ctx.fill();
  // Rider arm + copper-cyan scythe/spear banner
  ctx.strokeStyle = '#153445';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(rx + 1, ry - 7);
  ctx.lineTo(rx + 8, ry - 11 - raise);
  ctx.stroke();
  ctx.strokeStyle = '#d4b34a';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(rx + 5, ry + 2 - raise * 0.5);
  ctx.lineTo(rx + 11, ry - 25 - raise);
  ctx.stroke();
  // Glowing scythe blade + tattered cyan war-pennant
  ctx.fillStyle = '#53d1e6';
  ctx.beginPath();
  ctx.moveTo(rx - 8, ry - 4);
  ctx.lineTo(rx - 26, ry - 11 + Math.sin(time * 7) * 2.5);
  ctx.lineTo(rx - 18, ry + 1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e08e45';
  ctx.beginPath();
  ctx.moveTo(rx + 11, ry - 25 - raise);
  ctx.quadraticCurveTo(rx + 22, ry - 24 - raise, rx + 20, ry - 16 - raise);
  ctx.quadraticCurveTo(rx + 15, ry - 21 - raise, rx + 10, ry - 22 - raise);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTorsoSkinAndWounds(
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

  // Authentic SW:L Zombie bloody torso ribcage bite wound (respecting bloodEnabled!)
  if (
    bloodEnabled &&
    isDeadUnit &&
    u.type !== 'deadkai' &&
    u.type !== 'kai_rider'
  ) {
    ctx.save();
    ctx.fillStyle = '#a81828';
    ctx.beginPath();
    ctx.ellipse(midX + 1.5, midY, isGiantClass ? 5.2 : 3.8, isGiantClass ? 7.5 : 5.4, 0.12, 0, Math.PI * 2);
    ctx.fill();
    // White exposed rib notches
    ctx.strokeStyle = '#efe8d8';
    ctx.lineWidth = isGiantClass ? 1.8 : 1.3;
    for (let r = -1; r <= 1; r++) {
      ctx.beginPath();
      ctx.moveTo(midX - 1.5, midY + r * (isGiantClass ? 3.2 : 2.3));
      ctx.lineTo(midX + 4.2, midY + r * (isGiantClass ? 3.2 : 2.3));
      ctx.stroke();
    }
    ctx.restore();
  }

  // Skin-specific torso markings
  if (visualSkin === 'undead') {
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
    // Tribal warpaint sash bands + ivory bone shoulder & waist accents!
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
// MINER GROUND SACK (NO ARM DRAWN HERE — 3-ARM BUG ELIMINATED!)
// ============================================================================

function drawMinerGroundSack(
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
  const drag = droppedOnGround ? 0 : walkCycle * 3.5;

  const sackW = 26 + u.armorTier * 3.5 + fillRatio * 7.5;
  const sackH = 13 + u.armorTier * 1.6 + fillRatio * 3.8;

  // During deposit heave, swing sack forward-up toward Statue!
  let sx = -21 - sackW * 0.28 + drag * 0.35;
  let sy = -sackH * 0.72;
  let sackRot = -0.18;
  if (depositP > 0) {
    const heave = Math.sin(depositP * Math.PI);
    sx = -18 + heave * 34;
    sy = -sackH * 0.72 - heave * 22;
    sackRot = -0.18 + heave * 0.95;
  } else if (droppedOnGround) {
    // Resting safely on the turf beside the Miner while both hands swing the pickaxe!
    sx = -26 - sackW * 0.16;
    sy = -sackH * 0.56;
    sackRot = -0.05;
  }

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(sackRot);

  // Explicit double-loop sack strap at sack neck (matching miner_full.png!)
  if (!droppedOnGround) {
    ctx.strokeStyle = visualSkin === 'classic' ? '#1c150c' : '#2a1d0f';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(sackW * 0.54, -2, 4.5, 2.4, -0.35, 0, Math.PI * 2);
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
// GIANT / GRIFFON / FINAL BOSS DRAGGED CORPSE & OVERHEAD CORPSE SLAM (p = 0.62!)
// ============================================================================

function drawGiantDraggedCorpse(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  hipX: number,
  hipY: number,
  shoulderX: number,
  shoulderY: number,
  walkCycle: number,
  bodyColor: string
): void {
  ctx.save();
  ctx.strokeStyle = bodyColor;
  ctx.fillStyle = bodyColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const isCorpseSlam = u.state === 'attack' && u.attackVariant === 1;
  if (isCorpseSlam) {
    // Synchronized Corpse Slam: windup 0..0.38 -> explosive slam touching ground at EXACT p = 0.62 -> hold 0.62..0.72 -> recover!
    const p = u.attackAnimProgress;
    let armAngle: number;
    if (p < 0.38) {
      armAngle = 2.35 - 4.35 * smoothstep(p / 0.38);
    } else if (p < 0.62) {
      const t = (p - 0.38) / 0.24;
      armAngle = -2.0 + 2.65 * (t * t);
    } else if (p < 0.72) {
      armAngle = 0.65;
    } else {
      armAngle = 0.65 + 1.7 * ((p - 0.72) / 0.28);
    }

    ctx.save();
    ctx.translate(shoulderX - 3, shoulderY + 3);
    ctx.rotate(armAngle);
    ctx.lineWidth = 8.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(25, 0);
    ctx.stroke();
    // Corpse held by ankle at (25, 0)
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    ctx.moveTo(25, 0);
    ctx.lineTo(48, 3);
    ctx.moveTo(31, 1);
    ctx.lineTo(36, -11);
    ctx.lineTo(43, -4);
    ctx.moveTo(46, 3);
    ctx.lineTo(59, -4);
    ctx.moveTo(46, 3);
    ctx.lineTo(58, 9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(51, 3, 6.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Motion swoosh & ground impact ring synced to p = 0.62!
    if (p >= 0.42 && p <= 0.68) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 240, 200, 0.48)';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.arc(shoulderX + 6, shoulderY + 6, 48, -1.6, 0.58);
      ctx.stroke();
      ctx.restore();
    }
    if (p >= 0.59 && p <= 0.88) {
      const gt = (p - 0.59) / 0.29;
      ctx.save();
      ctx.strokeStyle = `rgba(235, 200, 130, ${Math.max(0, 0.85 - gt * 0.85)})`;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.ellipse(shoulderX + 34, -2, 10 + gt * 36, 3.5 + gt * 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // Idle / Walk / Club-Smash: long back arm dragging limp corpse behind heels!
  const dragBob = Math.abs(walkCycle) * 2.2;
  ctx.lineWidth = 8.4;
  drawIKArm(ctx, shoulderX - 4, shoulderY + 6, hipX - 24, -4 - dragBob * 0.5, 24, 24, -1);

  ctx.lineWidth = 6.2;
  ctx.beginPath();
  ctx.moveTo(hipX - 22, -4 - dragBob * 0.5);
  ctx.lineTo(hipX - 43, -3);
  // Iconic bent knee sticking up
  ctx.moveTo(hipX - 18, -14);
  ctx.lineTo(hipX - 10, -20);
  ctx.lineTo(hipX - 13, -5);
  // Trailing limp arms
  ctx.moveTo(hipX - 39, -4);
  ctx.lineTo(hipX - 53, -7);
  ctx.moveTo(hipX - 39, -3);
  ctx.lineTo(hipX - 55, -1);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(hipX - 38, -6.2, 6.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ============================================================================
// ARCHIDON QUIVER (100% OFFICIAL PNGs — Classic Lv0 Bug Fixed + Golden Archidon!)
// ============================================================================

function drawArchidonQuiver(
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
  ctx.rotate(-0.42);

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
  const qCol = isGoldUnit || u.armorTier >= 2 ? '#f5c218' : visualSkin === 'classic' ? '#7a4a1e' : gearColor;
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
  ctx.fillStyle = isGoldUnit || u.armorTier >= 2 ? '#fff4a6' : accentColor;
  ctx.fillRect(-5.5, -12.5, 11, 2.5);
  ctx.restore();
}

// ============================================================================
// HEADGEAR (ALL 50+ OFFICIAL HELMETS, HATS & TITAN MASKS!)
// ============================================================================

function drawHeadgear(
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

  // 4. TOXIC DEAD — Official Helmet (`eq_toxic_dead_helm.png`)!
  if (u.type === 'toxic_dead') {
    const img = getLoadedImage(ASSETS.equip.toxicDeadHelm);
    if (img) {
      const aspect = img.naturalWidth / img.naturalHeight;
      const drawH = 23;
      const drawW = drawH * aspect;
      ctx.drawImage(img, hx - drawW * 0.5, hy - drawH * 0.56, drawW, drawH);
      return;
    }
  }

  // 5. FINAL BOSS — Colossal Cracked Bone-Grey Minion Skull Mask (official `eq_minion_helm.png` scaled to titan!)
  if (u.type === 'final_boss') {
    const img = getLoadedImage(ASSETS.equip.minionHelm);
    if (img) {
      const aspect = img.naturalWidth / img.naturalHeight;
      const drawH = 35;
      const drawW = drawH * aspect;
      ctx.drawImage(img, hx - drawW * 0.44, hy - drawH * 0.62, drawW, drawH);
      // Faint fierce crimson glint inside hollow eye socket
      ctx.fillStyle = 'rgba(255, 58, 36, 0.88)';
      ctx.beginPath();
      ctx.arc(hx + 5.5, hy - 0.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
  }

  // 6. GRIFFON THE GREAT — Scarred Bronze-Steel Horned Titan Mask (matching griffon.png 1:1!)
  if (u.type === 'griffon') {
    ctx.save();
    ctx.fillStyle = '#5a534a';
    ctx.strokeStyle = '#1b1714';
    ctx.lineWidth = 1.8;
    // Curved dark steel brow-horns
    ctx.beginPath();
    ctx.moveTo(hx - 6, hy - hr + 2);
    ctx.quadraticCurveTo(hx - 13, hy - hr - 11, hx - 2, hy - hr - 10);
    ctx.lineTo(hx + 3, hy - hr + 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Heavy iron war mask covering face
    ctx.fillStyle = '#6f685e';
    ctx.beginPath();
    ctx.arc(hx + 1, hy, hr + 2.4, Math.PI * 0.68, Math.PI * 2.28);
    ctx.lineTo(hx + hr + 2, hy + 8);
    ctx.lineTo(hx + 2, hy + 10);
    ctx.lineTo(hx - hr, hy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Battle scar & bronze cheek rivets
    ctx.strokeStyle = '#241e19';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(hx - 2, hy - 7);
    ctx.lineTo(hx + 7, hy + 5);
    ctx.stroke();
    // Glowing golden-amber eyes
    ctx.fillStyle = '#ffbe32';
    ctx.beginPath();
    ctx.ellipse(hx + 5.5, hy - 1.5, 3.3, 1.9, -0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // 7. STONE GIANT — Cracked Monumental Stone Spearton Statue Helmet (matching stone_giant.png 1:1!)
  if (u.type === 'stone_giant') {
    ctx.save();
    // Chipped stone mohawk crest
    ctx.fillStyle = '#a2a8b0';
    ctx.strokeStyle = '#363a40';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(hx - hr - 7, hy + 3);
    ctx.quadraticCurveTo(hx - hr - 8, hy - hr - 12, hx + hr + 4, hy - hr - 9);
    ctx.lineTo(hx + hr + 1, hy - hr - 2);
    ctx.lineTo(hx + 3, hy - hr + 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cracked stone Corinthian helmet
    ctx.fillStyle = '#8b929c';
    ctx.beginPath();
    ctx.arc(hx, hy - 1, hr + 2.8, Math.PI * 0.82, Math.PI * 2.15);
    ctx.lineTo(hx + hr + 2.5, hy + 8.5);
    ctx.lineTo(hx + 2, hy + 5);
    ctx.lineTo(hx - hr - 2, hy + 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Deep weathered cracks + glowing red eye slit
    ctx.strokeStyle = '#2d3036';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(hx - 4, hy - 8);
    ctx.lineTo(hx + 1, hy - 3);
    ctx.lineTo(hx - 2, hy + 2);
    ctx.stroke();
    ctx.fillStyle = '#ff3824';
    ctx.beginPath();
    ctx.ellipse(hx + 5.5, hy - 1, 3.2, 1.8, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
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
      ctx.fillStyle = '#6e114c';
      ctx.strokeStyle = '#35f3ff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(hx + 1, hy - 1, hr + 2.5, Math.PI * 0.72, Math.PI * 2.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#35f3ff';
      ctx.beginPath();
      ctx.moveTo(hx - 4, hy - hr);
      ctx.lineTo(hx - 13, hy - hr - 12);
      ctx.lineTo(hx + 2, hy - hr - 3);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(hx + 5.5, hy - 1.5, 3.4, 2.0, -0.2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (visualSkin === 'pyroblaze') {
      ctx.fillStyle = '#ff6b0a';
      ctx.beginPath();
      ctx.moveTo(hx - 8, hy - hr + 1);
      ctx.lineTo(hx - 4, hy - hr - 14);
      ctx.lineTo(hx + 2, hy - hr - 6);
      ctx.lineTo(hx + 7, hy - hr - 15);
      ctx.lineTo(hx + 10, hy - hr + 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1a1715';
      ctx.strokeStyle = '#ff941a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(hx + 2, hy, hr + 2.2, -Math.PI * 0.72, Math.PI * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff04d';
      ctx.beginPath();
      ctx.ellipse(hx + 5.5, hy - 1.5, 3.4, 2.0, -0.2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (visualSkin === 'salvage') {
      ctx.fillStyle = '#545a64';
      ctx.strokeStyle = '#1b1d22';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(hx - hr - 2, hy - hr - 2, (hr + 2) * 2, hr * 2 + 4, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7d4e21';
      ctx.fillRect(hx - hr - 2, hy - 3, (hr + 2) * 2, 4);
      ctx.fillStyle = '#ffd670';
      ctx.fillRect(hx + 3, hy - 2.5, 6, 2.8);
      return;
    }
    // Lava Giant volcanic obsidian mask w/ magma horns & glowing eye
    ctx.fillStyle = '#591008';
    ctx.strokeStyle = '#ffaa1d';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(hx + 1.5, hy, hr + 2.2, Math.PI * 0.75, Math.PI * 2.28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff7b14';
    ctx.beginPath();
    ctx.moveTo(hx - 4, hy - hr);
    ctx.lineTo(hx - 10, hy - hr - 11);
    ctx.lineTo(hx + 2, hy - hr - 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffea42';
    ctx.beginPath();
    ctx.ellipse(hx + 5.5, hy - 1.5, 3.4, 2.0, -0.2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // 14. MERIC — Iconic Black Cleric Hood with Gold Trim & Pale Face Silhouette (exact meric.png!)
  if (u.type === 'meric') {
    ctx.save();
    ctx.fillStyle = '#0d0f14';
    ctx.strokeStyle = '#f2cc3a';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(hx - 1, hy, hr + 3.2, Math.PI * 0.58, Math.PI * 2.18);
    ctx.lineTo(hx + hr + 1, hy + 5);
    ctx.lineTo(hx - hr - 2, hy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Pale-white face crescent peeking cleanly inside hood!
    ctx.fillStyle = '#f2f0eb';
    ctx.beginPath();
    ctx.arc(hx + 4.4, hy + 0.5, hr * 0.52, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  // 15. MINER / ARCHIDON / OTHER SKINNED HELMETS & FLOURISHES
  if (u.type === 'miner' && visualSkin === 'classic' && u.armorTier >= 2) {
    ctx.fillStyle = '#f0c419';
    ctx.strokeStyle = '#473404';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(hx - hr - 3, hy - 2.5);
    ctx.lineTo(hx + hr + 4, hy - 6.5);
    ctx.lineTo(hx + hr + 1, hy - 1);
    ctx.lineTo(hx - hr - 2, hy + 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    return;
  }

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

// ============================================================================
// ANALYTICAL 2-BONE IK ARMS, ALL 10-SKIN WEAPONS, SHIELDS & COMBAT ACTIONS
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
  time: number
): void {
  const armW = isGiantClass ? 9.0 : 5.5;
  const upperArm = isGiantClass ? 15.5 : 11.2;
  const foreArm = isGiantClass ? 15.0 : 10.8;
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = armW;

  // --------------------------------------------------------------------------
  // 1. MINER — 2 ARMS ONLY! Official 10-Skin Pickaxes, Shoulder Carry, Deposit Heave & Synced Mining!
  // --------------------------------------------------------------------------
  if (u.type === 'miner') {
    const mWalk = u.state === 'move' || u.state === 'return_gold';
    const fillRatio = Math.min(1, u.goldCarried / Math.max(1, u.goldCapacity));
    const sackW = 26 + u.armorTier * 3.5 + fillRatio * 7.5;
    const sackH = 13 + u.armorTier * 1.6 + fillRatio * 3.8;

    // Back arm: grips sack strap ONLY when NOT mining/attacking (fixing the 3-arm bug permanently!)
    if (!isMinerActivelyMining && u.state !== 'attack') {
      if (depositP > 0) {
        const heave = Math.sin(depositP * Math.PI);
        drawIKArm(ctx, sx - 1, sy + 2, sx + 10 + heave * 12, sy + 10 - heave * 12, upperArm, foreArm, 1);
      } else {
        const strapX = -21 - sackW * 0.28 + walkCycle * 1.2 + sackW * 0.52;
        const strapY = -sackH * 0.72 - 2;
        drawIKArm(ctx, sx - 1, sy + 2, strapX, strapY, upperArm + 2, foreArm + 2, -1);
      }
    }

    // Front pickaxe arm (rests pickaxe BACK over shoulder on walk/idle just like miner_full.png!)
    const isChopping = isMinerActivelyMining || u.state === 'attack';
    const pickRot = isChopping
      ? swingAngle
      : -1.18 - ucSaluteP * 0.4 + (mWalk ? walkCycle * 0.14 : Math.sin(u.animTime * 2.5 + u.id) * 0.04);

    ctx.save();
    ctx.translate(sx + 2, sy + 2);
    ctx.rotate(pickRot);

    // Two-handed pickaxe grip ONLY during active mining or combat swing!
    if (isChopping) {
      drawIKArm(ctx, -2, 2, 12.5, 4.5, upperArm, foreArm, 1);
    }
    drawIKArm(ctx, 0, 0, 15.5, 1.5, upperArm, foreArm, 1);

    // Official Max Games Skin Pickaxes (`ASSETS.skinPicks[visualSkin]`) — ALL 9 skins + Classic Lv3!
    const pickUrl =
      visualSkin !== 'classic'
        ? ASSETS.skinPicks[visualSkin]
        : u.weaponTier >= 3
        ? ASSETS.skinPicks.classic
        : undefined;
    const pickImg = pickUrl ? getLoadedImage(pickUrl) : null;

    if (pickImg) {
      ctx.save();
      ctx.translate(15.5, 1.5);
      // In local hand space, rotate slightly forward so pick beak strikes cleanly downward on chop!
      ctx.rotate(isChopping ? 0.14 : -0.12);
      const ph = 35;
      const pw = ph * (pickImg.naturalWidth / pickImg.naturalHeight);
      ctx.drawImage(pickImg, -pw * 0.5, -ph * 0.72, pw, ph);
      ctx.restore();
    } else {
      // Classic Lv0/1/2 progression wooden-shaft iron/steel pickaxe (or loading fallback)
      ctx.strokeStyle = u.weaponTier >= 2 ? '#8f5d2b' : '#633f1c';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(12, 9);
      ctx.lineTo(18, -19);
      ctx.stroke();

      ctx.fillStyle = u.weaponTier >= 2 ? '#d9e0e8' : u.weaponTier === 1 ? '#b2bac4' : '#78808a';
      ctx.strokeStyle = '#241c12';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(5, -16);
      ctx.quadraticCurveTo(18, -24, 32, -11);
      ctx.quadraticCurveTo(18, -16, 8, -12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Crisp golden mining impact sparks synced right to chop strike hold!
    if (isMinerActivelyMining && mineCycle >= 0.46 && mineCycle <= 0.66) {
      const sp = (mineCycle - 0.46) / 0.2;
      ctx.strokeStyle = `rgba(255, 232, 92, ${Math.max(0, 1 - sp)})`;
      ctx.lineWidth = 2.0;
      for (let k = 0; k < 4; k++) {
        const a = -0.7 + k * 0.55;
        ctx.beginPath();
        ctx.moveTo(27 + Math.cos(a) * (2 + sp * 4), -13 + Math.sin(a) * (2 + sp * 4));
        ctx.lineTo(27 + Math.cos(a) * (7 + sp * 10), -13 + Math.sin(a) * (7 + sp * 10));
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  // --------------------------------------------------------------------------
  // 2. ARCHIDON / GOLDEN ARCHIDON — Exact Bow Grip Anchor, AI+UC Aim & Quiver Nock!
  // --------------------------------------------------------------------------
  if (u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon') {
    const isDrawing = u.state === 'attack' || u.isUserControlled;
    const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
    const aiDraw = ap < 0.34 ? (ap / 0.34) * 12.5 : ap < 0.44 ? 12.5 : 0;
    const drawBack = u.isUserControlled ? (u.bowDraw || 0) * 13 : u.state === 'attack' ? aiDraw : 0;

    // Quiver reach & arrow nock animation for BOTH UC (`u.nockAnimTimer > 0`) AND AI (`0.60..0.94`)!
    const hasNockTimer = (u.nockAnimTimer || 0) > 0;
    const nockP = hasNockTimer ? clamp(1 - (u.nockAnimTimer || 0) / 0.28, 0, 1) : 0;
    const isReachingQuiver =
      hasNockTimer || (!u.isUserControlled && u.state === 'attack' && ap >= 0.6 && ap <= 0.94);
    const quiverCurve = hasNockTimer
      ? Math.sin(nockP * Math.PI)
      : isReachingQuiver
      ? Math.sin(((ap - 0.6) / 0.34) * Math.PI)
      : 0;

    const isStringTwang = !u.isUserControlled && u.state === 'attack' && ap >= 0.44 && ap < 0.6;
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
      const carrySway = walkCycle * 0.09;
      drawIKArm(ctx, sx - 2, sy + 2, sx - 2 - walkCycle * 2, sy + 16, upperArm, foreArm, -1);
      drawIKArm(ctx, sx, sy + 2, sx + 7 + walkCycle * 1.5, sy + 16 - ucSaluteP * 9, upperArm, foreArm, 1);

      ctx.save();
      ctx.translate(sx + 7 + walkCycle * 1.5, sy + 14 - ucSaluteP * 9);
      ctx.rotate(0.88 + carrySway - ucSaluteP * 0.45);
      ctx.strokeStyle = bowStroke;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(-1, -23);
      ctx.quadraticCurveTo(13, 0, -1, 23);
      ctx.stroke();
      if (isGoldUnit || visualSkin !== 'classic' || u.weaponTier >= 2) {
        ctx.strokeStyle = isGoldUnit ? '#ffd933' : visualSkin === 'classic' ? '#d4a62a' : accentColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(4, -14);
        ctx.quadraticCurveTo(12, 0, 4, 14);
        ctx.stroke();
      }
      ctx.strokeStyle = '#141414';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-1, -23);
      ctx.lineTo(-1, 23);
      ctx.stroke();
      ctx.restore();

      // Horizontal ready arrow
      ctx.strokeStyle = arrowCol;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(sx - 9, sy + 16 - ucSaluteP * 9);
      ctx.lineTo(sx + 25, sy + 16 - ucSaluteP * 9);
      ctx.stroke();
      ctx.fillStyle = arrowCol;
      ctx.beginPath();
      ctx.moveTo(sx + 22, sy + 13 - ucSaluteP * 9);
      ctx.lineTo(sx + 31, sy + 16 - ucSaluteP * 9);
      ctx.lineTo(sx + 22, sy + 19 - ucSaluteP * 9);
      ctx.closePath();
      ctx.fill();
      return;
    }

    // Active Aiming & Shooting — BOTH UC & AI use `u.aimAngle`!
    const aimRot = -(u.aimAngle ?? 0.12) + recoilKick;
    const flex = drawBack * 0.34;
    ctx.save();
    ctx.translate(sx, sy + 2);
    ctx.rotate(aimRot);

    // Front bow arm rigidly gripping bow handle at (18, -1)
    drawIKArm(ctx, 0, 0, 18, -1, upperArm, foreArm, 1);

    // Back arm: either reaching back to quiver & nocking fresh arrow, OR drawing bowstring to cheek!
    if (isReachingQuiver) {
      const qx = -11 * quiverCurve + 6 * (1 - quiverCurve);
      const qy = -11 * quiverCurve - 1 * (1 - quiverCurve);
      drawIKArm(ctx, 0, 0, qx, qy, upperArm, foreArm, 1);
    } else {
      drawIKArm(ctx, 0, 0, 8 - drawBack, -1, upperArm, foreArm, 1);
    }

    // FIXED BOW GRIP ALIGNMENT: Anchor upper & lower bow limbs DIRECTLY at front fist (18, -1)!
    const gripX = 18;
    const gripY = -1;
    const tipX = 10.5 - flex;
    const tipY = 22.5 - flex * 0.3;
    ctx.strokeStyle = bowStroke;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(tipX, gripY - tipY);
    ctx.quadraticCurveTo(gripX + 2.2, gripY - tipY * 0.45, gripX, gripY);
    ctx.quadraticCurveTo(gripX + 2.2, gripY + tipY * 0.45, tipX, gripY + tipY);
    ctx.stroke();

    if (isGoldUnit || u.weaponTier >= 2 || visualSkin !== 'classic') {
      ctx.strokeStyle = isGoldUnit ? '#ffd933' : visualSkin === 'classic' ? '#e5b92e' : accentColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(tipX + 3.2, gripY - tipY * 0.66);
      ctx.quadraticCurveTo(gripX + 1.4, gripY - tipY * 0.3, gripX, gripY);
      ctx.quadraticCurveTo(gripX + 1.4, gripY + tipY * 0.3, tipX + 3.2, gripY + tipY * 0.66);
      ctx.stroke();
    }

    // Bowstring pulled into crisp V (vibrating on release twang)
    const stringMidX = isStringTwang ? tipX + Math.sin(ap * 115) * 2.4 : isReachingQuiver ? tipX : 8 - drawBack;
    ctx.strokeStyle = '#1c1c1c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tipX, gripY - tipY);
    ctx.lineTo(stringMidX, gripY);
    ctx.lineTo(tipX, gripY + tipY);
    ctx.stroke();

    // Drawn arrow (disappears on release at ap >= 0.44 and reappears once nocked!)
    const arrowLoaded = (u.isUserControlled && !hasNockTimer) || (!u.isUserControlled && (ap < 0.44 || ap > 0.9));
    if (arrowLoaded) {
      const isFireArrow = u.weaponTier >= 3 || isGoldUnit || visualSkin === 'lava' || visualSkin === 'pyroblaze';
      const ax0 = 7 - drawBack;
      const ax1 = 34 - drawBack * 0.55;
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

  // --------------------------------------------------------------------------
  // 3. SPEARTON / GOLDEN SPEARTON / SPEARTON DEAD / STONE GIANT
  //    Dead-Vertical Spear March, Halt Clang, Shield Wall + Phalanx Overhead, Spear Throw, 10-Skin Kopis, Headbutt!
  // --------------------------------------------------------------------------
  if (isSpeartonClass) {
    const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
    const isStoneGiant = u.type === 'stone_giant';
    const isDeadSp = u.type === 'spearton_dead' || u.type === 'giant_spearton_dead';

    // Halt spear-against-shield clang flourish!
    const haltP = (u.haltClangTimer || 0) > 0 ? clamp(1 - (u.haltClangTimer || 0) / 0.25, 0, 1) : 0;
    const haltTap = haltP > 0 ? Math.sin(haltP * Math.PI) : 0;

    // Shield recoil kick when deflecting an arrow!
    const recoilP = (u.shieldRecoilTimer || 0) > 0 ? clamp((u.shieldRecoilTimer || 0) / 0.16, 0, 1) : 0;
    const recoilX = -4.8 * recoilP;

    // Back-row phalanx overhead shield raise (testudo shield roof when blocking in formation!)
    const isPhalanxRoof =
      u.isBlocking && !u.isUserControlled && !isStoneGiant && !isDeadSp && u.state !== 'move' && u.id % 3 === 1;

    // Spear / Kopis / Stone Giant melee arm
    if (isStoneGiant) {
      // Stone Giant fights with colossal stone shield bash & overhead slam!
      const bashX =
        u.state === 'attack'
          ? ap < 0.36
            ? -8 * smoothstep(ap / 0.36)
            : ap < 0.62
            ? -8 + 26 * ((ap - 0.36) / 0.26)
            : 18 * (1 - (ap - 0.62) / 0.38)
          : 0;
      // Back roaring arm
      drawIKArm(ctx, sx - 2, sy + 2, sx + 16 + walkCycle * 3, sy + 2, upperArm, foreArm, 1);
      // Giant cracked stone Spearton shield on front arm!
      const stompLift = (u.earthquakeAnimTimer || 0) > 0
        ? Math.sin(clamp(1 - (u.earthquakeAnimTimer || 0) / 0.72, 0, 1) * Math.PI) * 18
        : 0;
      const shX = sx + 8 + bashX;
      const shY = sy + 14 - stompLift;
      drawIKArm(ctx, sx + 1, sy + 3, shX - 4, shY, upperArm, foreArm, 1);
      drawStoneGiantShield(ctx, shX, shY, u.state === 'attack' && ap >= 0.56 && ap <= 0.8);
      return;
    }

    if (isDeadSp) {
      // Spearton Dead / Giant Spearton Dead: shambling feral spearless shield-and-claw fighter (exact spearton_dead.png!)
      const swipe =
        u.state === 'attack'
          ? ap < 0.32
            ? -10 * (ap / 0.32)
            : ap < 0.6
            ? -10 + 26 * ((ap - 0.32) / 0.28)
            : 16 * (1 - (ap - 0.6) / 0.4)
          : walkCycle * 3;
      drawIKArm(ctx, sx, sy + 2, sx + 22 + swipe, sy - 2, upperArm, foreArm, 1);
      const shX = sx - 5 + recoilX;
      const shY = sy + 14;
      drawIKArm(ctx, sx - 2, sy + 3, shX, shY, upperArm, foreArm, 1);
      drawSpeartonDeadShield(ctx, shX, shY);
      return;
    }

    // Active Spearton (Order / Golden / Elite)
    let jab = 0;
    let thrustTilt = 0;
    if (u.state === 'attack' && u.hasSpear && !isHeadbutt && !spearThrowActive) {
      if (ap < 0.28) {
        const t = smoothstep(ap / 0.28);
        jab = -9.5 * t;
        thrustTilt = -0.14 * t;
      } else if (ap < 0.5) {
        const t = (ap - 0.28) / 0.22;
        jab = -9.5 + 31.5 * (t * t);
        thrustTilt = -0.14 + (u.attackVariant === 1 ? 0.22 : 0.12) * t;
      } else {
        const t = (ap - 0.5) / 0.5;
        jab = 22 * (1 - t);
        thrustTilt = (u.attackVariant === 1 ? 0.08 : -0.02) * (1 - t);
      }
    } else if (isHeadbutt) {
      jab = -7;
    }

    // Shield-gripping back arm behind shield
    const shieldRollActive = u.state === 'idle' && u.idleFlourish === 'shield_roll';
    const rollCycle = shieldRollActive ? Math.sin(time * 3.8 + u.id) * 0.5 + 0.5 : 0;
    const shieldX = shieldRollActive
      ? sx + 8 + rollCycle * 22
      : sx + (u.isBlocking ? (isPhalanxRoof ? 6 : 15) : isHeadbutt ? 10 : u.state === 'attack' ? 1 : 4) + recoilX;
    const shieldY = shieldRollActive
      ? -16
      : sy + (u.isBlocking ? (isPhalanxRoof ? -16 : 5) : 11 + walkCycle * 0.8);
    drawIKArm(ctx, sx - 2, sy + 3, shieldX - 3, shieldY, upperArm, foreArm, 1);

    ctx.save();
    ctx.translate(sx, sy + 2);

    // SPEAR THROW WINDUP & HURL (0.42s)!
    if (spearThrowActive) {
      const throwRot =
        spearThrowP < 0.45
          ? -1.45 * smoothstep(spearThrowP / 0.45) // rear spear way back over shoulder!
          : spearThrowP < 0.62
          ? -1.45 + 2.45 * ((spearThrowP - 0.45) / 0.17) // explosive forward hurl!
          : 1.0 * (1 - (spearThrowP - 0.62) / 0.38);
      const handX = 4 + Math.cos(throwRot) * 14;
      const handY = -4 + Math.sin(throwRot) * 14;
      drawIKArm(ctx, 0, 0, handX, handY, upperArm, foreArm, -1);
      // Spear remains in hand until launch frame p = 0.52 (or while u.hasSpear is true)
      if (u.hasSpear || spearThrowP < 0.52) {
        drawSpeartonSpearWeapon(
          ctx,
          u,
          visualSkin,
          handX,
          handY,
          Math.PI * 0.5 + throwRot * 0.45,
          isGoldUnit,
          accentColor
        );
      }
    } else if (u.hasSpear) {
      // Disciplined SW:L Spearton spear posture:
      // Idle / March: DEAD VERTICAL (0 rad ± 0.03 cadence, exact spearton_3_full.png!)
      // Shield Wall Block: braced forward horizontally over shield rim (Math.PI * 0.48)!
      // Attack: overhand horizontal spear thrust (Math.PI * 0.48 + thrustTilt)!
      const isThrusting = u.state === 'attack' && !isHeadbutt;
      const handX = isThrusting
        ? 17 + jab
        : u.isBlocking
        ? 15
        : 17 - haltTap * 5;
      const handY = isThrusting
        ? -4
        : u.isBlocking
        ? -6
        : 4 - ucSaluteP * 11 - haltTap * 2 + walkCycle * 1.1;
      drawIKArm(ctx, 0, 0, handX, handY, upperArm, foreArm, isThrusting || u.isBlocking ? -1 : 1);

      const spearRot = isThrusting
        ? Math.PI * 0.48 + thrustTilt
        : u.isBlocking
        ? Math.PI * 0.48
        : isHeadbutt
        ? -0.22
        : walkCycle * 0.035 - haltTap * 0.16; // DEAD VERTICAL 0 rad on disciplined march & idle!

      drawSpeartonSpearWeapon(ctx, u, visualSkin, handX, handY, spearRot, isGoldUnit, accentColor);

      if (isThrusting && ap >= 0.32 && ap <= 0.56) {
        ctx.strokeStyle = isGoldUnit ? 'rgba(255, 232, 110, 0.8)' : 'rgba(255, 255, 255, 0.68)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(28 + jab * 0.5, -4);
        ctx.lineTo(54 + jab, -4);
        ctx.stroke();
      }
      // Halt spear-against-shield clang glint!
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
      // CURVED GREEK KOPIS SHORT-SWORD (All 10 Skins + Golden!)
      const kopisRot =
        u.state === 'attack' && !isHeadbutt
          ? swingAngle
          : u.isBlocking
          ? -0.45
          : 0.18 - ucSaluteP * 0.75 + walkCycle * 0.12;
      ctx.rotate(kopisRot);
      drawIKArm(ctx, 0, 0, 15, 2, upperArm, foreArm, 1);
      drawGreekKopisSword(ctx, visualSkin, isGoldUnit, accentColor);
      if (u.state === 'attack' && !isHeadbutt && ap >= 0.32 && ap <= 0.66) {
        ctx.strokeStyle = isGoldUnit ? 'rgba(255, 224, 96, 0.82)' : 'rgba(255, 250, 220, 0.7)';
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.arc(13, 1, 25, -1.25, 0.45);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Headbutt impact shock-arc directly in front of helmet crest!
    if (isHeadbutt && hbP >= 0.32 && hbP <= 0.66) {
      const ht = (hbP - 0.32) / 0.34;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 232, 128, ${Math.max(0, 0.92 - ht * 0.92)})`;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(headX + 12 + ht * 9, headY, 10 + ht * 8, -0.85, 0.85);
      ctx.stroke();
      ctx.restore();
    }

    // ICONIC HOPLITE SHIELD — ALL 9/9 OFFICIAL `skinSpShields` + Official Classic/Gold + Overhead Phalanx + Stuck Shield Arrows!
    ctx.save();
    ctx.translate(shieldX, shieldY);
    if (isPhalanxRoof) ctx.rotate(-0.68);
    else if (shieldRollActive) ctx.rotate(rollCycle * Math.PI * 2);

    const skinShieldUrl = visualSkin !== 'classic' ? ASSETS.skinSpShields[visualSkin] : undefined;
    const shieldImg =
      u.type === 'golden_spearton'
        ? getLoadedImage(ASSETS.equip.goldSpeartonShield)
        : skinShieldUrl
        ? getLoadedImage(skinShieldUrl)
        : visualSkin === 'classic' && u.armorTier >= 1
        ? getLoadedImage(ASSETS.equip.speartonShield)
        : null;

    if (shieldImg) {
      const aspect = shieldImg.naturalWidth / shieldImg.naturalHeight;
      const sh = u.isBlocking ? 35 : 37;
      const sw = clamp(sh * aspect, 24, 34);
      ctx.drawImage(shieldImg, -sw * 0.5, -sh * 0.5, sw, sh);
    } else {
      drawCustomSkinShield(ctx, u, visualSkin, 0, 0, gearColor, accentColor, isGoldUnit);
    }

    // Shield deflect spark burst when arrow bounces off shield!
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

    // ATTACH `sa.onShield` ARROWS DIRECTLY TO SPEARTON'S SHIELD!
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

  // --------------------------------------------------------------------------
  // 4. MAGIKILL / MERIC / DEADKAI — Elder Staff Plant, Ground Slam Blast, Summon Ritual, Meric Heal Wave, Deadkai Scythe!
  // --------------------------------------------------------------------------
  if (u.type === 'magikill' || u.type === 'meric' || u.type === 'deadkai') {
    const ap = u.state === 'attack' ? u.attackAnimProgress : 0;

    // MERIC: White gloved hands + tall silver crescent-prong staff with glowing purple orb + green/gold `+` heal wave!
    if (u.type === 'meric') {
      const waveRaise = u.state === 'attack' ? Math.sin(ap * Math.PI) * 15 : ucSaluteP * 9;
      const waveFwd = u.state === 'attack' ? Math.sin(ap * Math.PI) * 10 : walkCycle * 2.4;
      const handX = sx + 13 + waveFwd;
      const handY = sy + 2 - waveRaise;
      ctx.strokeStyle = '#f2efe9'; // White gloved clerical hands (exact meric.png!)
      ctx.lineWidth = 4.6;
      drawIKArm(ctx, sx + 2, sy + 3, handX, handY, upperArm, foreArm, 1);

      const staffTopX = handX + 1;
      const staffTopY = sy - 20 - waveRaise;
      // Tall silver shaft
      ctx.strokeStyle = '#c8d0dc';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(handX - 1, -1 - waveRaise * 0.45);
      ctx.lineTo(staffTopX, staffTopY);
      ctx.stroke();
      // Silver crescent prongs cradling glowing purple orb!
      ctx.fillStyle = '#aeb8c6';
      ctx.strokeStyle = '#3c4452';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(staffTopX, staffTopY - 6, 8.2, 0.25, Math.PI - 0.25);
      ctx.quadraticCurveTo(staffTopX, staffTopY - 1, staffTopX + 7.5, staffTopY - 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Radiant purple orb
      const orbR = 4.6 + Math.sin(time * 8) * 0.6 + (u.state === 'attack' ? 1.5 : 0);
      ctx.fillStyle = '#9b4dff';
      ctx.beginPath();
      ctx.arc(staffTopX, staffTopY - 7, orbR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e5ccff';
      ctx.beginPath();
      ctx.arc(staffTopX - 1.4, staffTopY - 8.4, orbR * 0.4, 0, Math.PI * 2);
      ctx.fill();

      // Green & gold `+` healing cross sparkles on heal staff wave (NEVER purple necromancer ring!)
      if (u.state === 'attack' && ap >= 0.16 && ap <= 0.88) {
        const ht = (ap - 0.16) / 0.72;
        ctx.save();
        ctx.globalAlpha = Math.sin(ht * Math.PI);
        const bloom = ctx.createRadialGradient(staffTopX, staffTopY - 7, 2, staffTopX, staffTopY - 7, 22);
        bloom.addColorStop(0, 'rgba(255, 248, 160, 0.85)');
        bloom.addColorStop(0.5, 'rgba(82, 242, 146, 0.48)');
        bloom.addColorStop(1, 'rgba(82, 242, 146, 0)');
        ctx.fillStyle = bloom;
        ctx.beginPath();
        ctx.arc(staffTopX, staffTopY - 7, 22, 0, Math.PI * 2);
        ctx.fill();
        drawPlusCross(ctx, staffTopX + 9 + ht * 10, staffTopY - 14 - ht * 10, 5.2, '#42f584', '#105428');
        drawPlusCross(ctx, staffTopX - 7 - ht * 6, staffTopY - 18 - ht * 8, 4.2, '#ffe44d', '#735406');
        drawPlusCross(ctx, staffTopX + 14 + ht * 14, staffTopY - 2 - ht * 6, 3.8, '#5ef59b', '#105428');
        ctx.restore();
      }
      return;
    }

    // DEADKAI: Gold-handled copper bone scythe + Kneeling Summon + Reaper Sweep!
    if (u.type === 'deadkai') {
      const raise = isSummoning
        ? Math.sin(summonP * Math.PI) * 20
        : u.state === 'attack'
        ? ap < 0.35
          ? 14 * (ap / 0.35)
          : 14 * (1 - (ap - 0.35) / 0.65)
        : 0;
      const sweep = u.state === 'attack' && ap >= 0.32 ? Math.sin(((ap - 0.32) / 0.68) * Math.PI) * 14 : walkCycle * 3;
      const handX = sx + 14 + sweep;
      const handY = sy + 2 - raise;
      drawIKArm(ctx, sx, sy + 2, handX, handY, upperArm, foreArm, 1);
      drawIKArm(
        ctx,
        sx - 2,
        sy + 3,
        isSummoning ? sx - 6 : sx + 10 + sweep * 0.7,
        isSummoning ? sy - 16 - raise * 0.5 : sy + 11 - raise * 0.5,
        upperArm,
        foreArm,
        1
      );

      // Gold-handled bone-pronged scythe (exact deadkai.png!)
      const topX = handX + 3;
      const topY = sy - 22 - raise;
      ctx.strokeStyle = '#d4b44c';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(handX - 4, -1 - raise * 0.4);
      ctx.lineTo(topX, topY);
      ctx.stroke();
      // Sweeping glowing copper-orange crescent scythe blade
      ctx.fillStyle = '#e38a46';
      ctx.strokeStyle = '#3b2110';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.quadraticCurveTo(topX - 18, topY - 8, topX - 24, topY + 6);
      ctx.quadraticCurveTo(topX - 13, topY - 1, topX + 2, topY + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Necromantic purple surge at scythe crest during attack / summon
      if (isSummoning || (u.state === 'attack' && ap >= 0.2 && ap <= 0.72)) {
        ctx.save();
        ctx.strokeStyle = 'rgba(190, 96, 255, 0.85)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(topX, topY, 9 + Math.sin(time * 18) * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    // MAGIKILL: Rhythmic ground-planted walking staff, Dramatic Overhead Raise -> FIRM GROUND SLAM Blast, & Summon Ritual!
    let raise = ucSaluteP * 12;
    let plantX = sx + 16 + walkCycle * 4.2;
    let groundSlamRingP = 0;

    if (isSummoning) {
      // Raised-staff ritual!
      raise = Math.sin(summonP * Math.PI) * 24;
      plantX = sx + 15;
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

    const handX = plantX;
    const handY = sy + 2 - raise;
    drawIKArm(ctx, sx, sy + 2, handX, handY, upperArm, foreArm, 1);
    drawIKArm(ctx, sx - 2, sy + 4, handX - 1, handY + 9, upperArm, foreArm, 1);

    const staffButtY = -1 - raise; // Plants firmly at y = -1 when walking/idle AND slams back to y = -1 on Blast!
    const staffTopX = handX + 1;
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

    if (classicStaffImg) {
      const sh = 74;
      const sw = clamp(sh * (classicStaffImg.naturalWidth / classicStaffImg.naturalHeight), 12, 18);
      ctx.drawImage(classicStaffImg, staffTopX - sw * 0.5, staffButtY - sh, sw, sh);
    } else if (skinStaffImg) {
      // Draw full-length grounded lower staff pole down to y = -1, topped cleanly with the official Max Games skin staff sprite!
      ctx.strokeStyle = shaftCol;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(staffTopX, staffButtY);
      ctx.lineTo(staffTopX, staffButtY - 46);
      ctx.stroke();

      const headH = 44;
      const headW = clamp(headH * (skinStaffImg.naturalWidth / skinStaffImg.naturalHeight), 14, 24);
      ctx.drawImage(skinStaffImg, staffTopX - headW * 0.5, staffButtY - 74, headW, headH);
    } else {
      // Classic Lv0-1 starter Magikill staff (or loading fallback)
      ctx.strokeStyle = shaftCol;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(staffTopX, staffButtY);
      ctx.lineTo(staffTopX, staffTopY + 8);
      ctx.stroke();
      if (u.weaponTier === 0 && visualSkin === 'classic') {
        ctx.fillStyle = '#0e0e0e';
        ctx.fillRect(staffTopX - 3.5, staffTopY + 6, 7, 4.5);
      } else {
        ctx.fillStyle = castColor;
        ctx.beginPath();
        ctx.arc(staffTopX, staffTopY + 4, 5.2 + Math.sin(time * 9) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Explosive Blast charge aura & FIRM GROUND SLAM shockwave ring!
    if (u.state === 'attack' && ap >= 0.08 && ap < 0.44) {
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
    if (groundSlamRingP > 0 && groundSlamRingP < 1) {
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
      ctx.globalAlpha = Math.sin(summonP * Math.PI) * 0.9;
      ctx.beginPath();
      ctx.arc(staffTopX, staffTopY + 4, 11 + Math.sin(time * 16) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  // --------------------------------------------------------------------------
  // 5. GIANT / GIANT DEAD / GRIFFON / FINAL BOSS / KAI RIDER
  //    Articulated Titan Club / Flaming Magma Club / Skull-Breaker / Uprooted Pine Tree (synced to p = 0.62!)
  // --------------------------------------------------------------------------
  if (isGiantClass) {
    const isClubSmash = u.state === 'attack' && (u.attackVariant === 0 || u.type === 'kai_rider');
    const isCorpseSlam = u.state === 'attack' && u.attackVariant === 1 && u.type !== 'kai_rider';
    const isStomping = (u.earthquakeAnimTimer || 0) > 0;
    const walkBob = u.state === 'move' ? walkCycle * 0.1 : Math.sin(u.animTime * 2.4 + u.id) * 0.03;

    // Club arm rotation synced EXACTLY to ground strike at ap = 0.62!
    let clubArmRot = -0.82 - ucSaluteP * 0.45 + walkBob;
    if (isClubSmash) {
      const p = u.attackAnimProgress;
      if (p < 0.38) {
        clubArmRot = -0.82 - 1.32 * smoothstep(p / 0.38);
      } else if (p < 0.62) {
        const t = (p - 0.38) / 0.24;
        clubArmRot = -2.14 + 3.56 * (t * t);
      } else if (p < 0.72) {
        clubArmRot = 1.42;
      } else {
        const t = (p - 0.72) / 0.28;
        clubArmRot = 1.42 - 2.24 * t;
      }
    } else if (isCorpseSlam) {
      clubArmRot = -0.96;
    } else if (isStomping) {
      const sp = clamp(1 - (u.earthquakeAnimTimer || 0) / 0.72, 0, 1);
      clubArmRot = -0.82 - (sp < 0.42 ? 0.6 * (sp / 0.42) : 0.6 * (1 - (sp - 0.42) / 0.58));
    }

    // Kai Rider back arm swings naturally (no dragged corpse)
    if (u.type === 'kai_rider') {
      drawIKArm(ctx, sx - 4, sy + 4, sx - 10 - walkCycle * 6, sy + 24, upperArm, foreArm, 1);
    }

    // Ground impact crater/dust shockwave ring synced to Club Smash impact at p = 0.62!
    if (isClubSmash && u.attackAnimProgress >= 0.59 && u.attackAnimProgress <= 0.88) {
      const gt = (u.attackAnimProgress - 0.59) / 0.29;
      ctx.save();
      ctx.strokeStyle =
        u.type === 'griffon'
          ? `rgba(255, 132, 32, ${Math.max(0, 0.9 - gt * 0.9)})`
          : `rgba(235, 200, 130, ${Math.max(0, 0.88 - gt * 0.88)})`;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.ellipse(sx + 34, -2, 11 + gt * 38, 3.8 + gt * 8.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Overhead smash crescent motion-blur arc (drawn in shoulder space before rotating club!)
    if (isClubSmash && u.attackAnimProgress >= 0.4 && u.attackAnimProgress <= 0.66) {
      ctx.save();
      ctx.strokeStyle =
        u.type === 'griffon'
          ? 'rgba(255, 145, 36, 0.62)'
          : u.type === 'final_boss'
          ? 'rgba(255, 86, 62, 0.55)'
          : 'rgba(255, 232, 175, 0.56)';
      ctx.lineWidth = 8.0;
      ctx.beginPath();
      ctx.arc(sx + 8, sy + 2, 42, -2.2, 0.72);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(sx + 3, sy + 2);
    ctx.rotate(clubArmRot);
    drawIKArm(ctx, 0, 0, 18, 1, upperArm, foreArm, 1);

    // 5A. KAI RIDER — UPROOTED JAGGED PINE TREE TRUNK (matching kai_rider.png 1:1!)
    if (u.type === 'kai_rider') {
      ctx.save();
      ctx.translate(16, 0);
      ctx.rotate(-0.48);
      ctx.strokeStyle = '#3d2a1d';
      ctx.lineWidth = 6.2;
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(-4, -36);
      ctx.stroke();
      // Jagged dead pine branches & gnarled roots at club head
      ctx.strokeStyle = '#291c13';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-3, -18);
      ctx.lineTo(-16, -24);
      ctx.moveTo(-3, -24);
      ctx.lineTo(10, -30);
      ctx.moveTo(-4, -30);
      ctx.lineTo(-18, -38);
      ctx.moveTo(-4, -34);
      ctx.lineTo(8, -42);
      ctx.moveTo(-4, -36);
      ctx.lineTo(-9, -46);
      ctx.stroke();
      ctx.restore();
      ctx.restore();
      return;
    }

    // 5B. GRIFFON THE GREAT — FLAMING VOLCANIC MAGMA CLUB (matching griffon.png 1:1!)
    if (u.type === 'griffon') {
      ctx.save();
      ctx.translate(16, 1);
      ctx.rotate(-0.45);
      // Charred jagged obsidian club shaft
      ctx.fillStyle = '#2b1008';
      ctx.strokeStyle = '#ff6d14';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-3, 7);
      ctx.lineTo(-11, -34);
      ctx.lineTo(7, -38);
      ctx.lineTo(4, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Roaring molten magma flames erupting off club head!
      ctx.fillStyle = '#ff6a0a';
      ctx.beginPath();
      ctx.moveTo(-12, -22);
      ctx.lineTo(-22, -36);
      ctx.lineTo(-10, -34);
      ctx.lineTo(-6, -48 + Math.sin(time * 14) * 3);
      ctx.lineTo(3, -36);
      ctx.lineTo(14, -42);
      ctx.lineTo(8, -24);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff054';
      ctx.beginPath();
      ctx.moveTo(-7, -26);
      ctx.lineTo(-4, -40);
      ctx.lineTo(4, -28);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.restore();
      return;
    }

    // 5C. FINAL BOSS — COLOSSAL STUDDED OBSIDIAN SKULL-BREAKER WAR CLUB (matching final_boss.png 1:1!)
    if (u.type === 'final_boss') {
      ctx.save();
      ctx.translate(16, 1);
      ctx.rotate(-0.45);
      ctx.fillStyle = '#15151a';
      ctx.strokeStyle = '#6e737d';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-3.5, 8);
      ctx.lineTo(-10, -36);
      ctx.lineTo(9, -36);
      ctx.lineTo(4, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Gleaming steel bone-breaker studs lining both sides!
      ctx.fillStyle = '#dfe5ee';
      for (let i = 0; i < 4; i++) {
        const syOff = -14 - i * 6.5;
        ctx.beginPath();
        ctx.arc(-8.5, syOff, 2.3, 0, Math.PI * 2);
        ctx.arc(7.5, syOff, 2.3, 0, Math.PI * 2);
        ctx.arc(-0.5, syOff - 2, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.restore();
      return;
    }

    // 5D. OFFICIAL EXTRACTED GIANT CLUB PNGs (`skinGiantClubs` for leaf/ice/savage/undead/voltaic + spotless `eq_giant_club` for Classic!)
    // Verified on contact sheet: ALL 6 Giant club PNGs have handle at BOTTOM-RIGHT and head at TOP-LEFT (-45°)!
    const giantClubUrl =
      u.type === 'giant'
        ? visualSkin === 'classic'
          ? ASSETS.equip.giantClub
          : ASSETS.skinGiantClubs[visualSkin]
        : undefined;
    const clubImg = giantClubUrl ? getLoadedImage(giantClubUrl) : null;

    if (clubImg) {
      const tierGrow = 1 + u.armorTier * 0.045;
      const ch = 40 * tierGrow;
      const cw = ch * (clubImg.naturalWidth / clubImg.naturalHeight);
      ctx.save();
      ctx.translate(16, 0);
      // Handle sits at ~(0.84*w, 0.84*h), club head stretches naturally back-up (-45°) over Giant's shoulder!
      ctx.rotate(0.16);
      ctx.drawImage(clubImg, -cw * 0.84, -ch * 0.84, cw, ch);
      ctx.restore();
      ctx.restore();
      return;
    }

    // 5E. SCULPTED GIANT CLUBS FOR LAVA, SALVAGE, VAMP, PYROBLAZE & GIANT DEAD!
    ctx.save();
    ctx.translate(16, 1);
    ctx.rotate(-0.46);
    if (visualSkin === 'vamp') {
      ctx.fillStyle = '#6e114c';
      ctx.strokeStyle = '#35f3ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-3, 7);
      ctx.lineTo(-10, -34);
      ctx.lineTo(10, -30);
      ctx.lineTo(4, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#35f3ff';
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(8, -26 + k * 8);
        ctx.lineTo(17, -23 + k * 8);
        ctx.lineTo(7, -20 + k * 8);
        ctx.closePath();
        ctx.fill();
      }
    } else if (visualSkin === 'pyroblaze') {
      ctx.fillStyle = '#1a1715';
      ctx.strokeStyle = '#ff7b14';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-3, 7);
      ctx.lineTo(-7, -28);
      ctx.lineTo(7, -26);
      ctx.lineTo(4, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff6b0a';
      ctx.beginPath();
      ctx.arc(0, -30, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff04d';
      ctx.beginPath();
      ctx.arc(0, -30, 6.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (visualSkin === 'salvage') {
      ctx.fillStyle = '#7d4e21';
      ctx.strokeStyle = '#261708';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-3, 7);
      ctx.lineTo(-9, -34);
      ctx.lineTo(9, -30);
      ctx.lineTo(4, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#545a64';
      ctx.fillRect(-8, -25, 16, 5);
      ctx.fillRect(-6, -13, 12, 5);
      ctx.fillStyle = '#b4bdc9';
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(8, -25 + k * 8);
        ctx.lineTo(16, -22 + k * 8);
        ctx.lineTo(7, -19 + k * 8);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // Lava Giant obsidian-magma club & Giant Dead spiked war club
      ctx.fillStyle = visualSkin === 'lava' ? '#591008' : visualSkin !== 'classic' ? gearColor : '#4c4c52';
      ctx.strokeStyle = visualSkin === 'lava' ? '#ffaa1d' : '#141212';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-3, 7);
      ctx.lineTo(-10, -34);
      ctx.lineTo(10, -30);
      ctx.lineTo(4, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = visualSkin === 'lava' ? '#ffaa1d' : accentColor;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(8, -25 + k * 8);
        ctx.lineTo(16, -22 + k * 8);
        ctx.lineTo(7, -19 + k * 8);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  // --------------------------------------------------------------------------
  // 6. DEADS (Dead, Riser Dead, Toxic Dead, Pouncer Dead)
  // --------------------------------------------------------------------------
  if (u.type === 'dead' || u.type === 'riser_dead' || u.type === 'toxic_dead' || u.type === 'pouncer_dead') {
    const ap = u.state === 'attack' ? u.attackAnimProgress : 0;
    if (u.state === 'rising') {
      // Riser Dead bracing BOTH hands firmly on the heaped dirt mound to hoist itself up!
      const braceY = -4 - u.riseProgress * 3;
      drawIKArm(ctx, sx, sy + 2, sx + 12, braceY, upperArm, foreArm, -1);
      drawIKArm(ctx, sx - 2, sy + 3, sx - 8, braceY + 1, upperArm, foreArm, 1);
      return;
    }
    if (u.state === 'pouncing') {
      drawIKArm(ctx, sx, sy + 2, sx + 22, sy - 5, upperArm, foreArm, 1);
      drawIKArm(ctx, sx, sy + 5, sx + 20, sy + 2, upperArm, foreArm, 1);
      return;
    }
    if (u.type === 'toxic_dead' && u.state === 'attack') {
      if (ap < 0.4) {
        const t = ap / 0.4;
        drawIKArm(ctx, sx, sy + 2, sx + 10 - t * 6, sy + 4 - t * 2, upperArm, foreArm, 1);
        drawIKArm(ctx, sx, sy + 4, sx + 8 - t * 5, sy + 7, upperArm, foreArm, 1);
      } else {
        const t = Math.sin(((ap - 0.4) / 0.6) * Math.PI);
        drawIKArm(ctx, sx, sy + 2, sx + 18 + t * 5, sy - 7 * t, upperArm, foreArm, 1);
        drawIKArm(ctx, sx, sy + 4, sx - 9 - t * 4, sy + 11, upperArm, foreArm, -1);
        if (ap >= 0.42 && ap <= 0.68) {
          const sp = (ap - 0.42) / 0.26;
          ctx.save();
          ctx.fillStyle = `rgba(122, 232, 53, ${Math.max(0, 0.9 - sp * 0.9)})`;
          ctx.beginPath();
          ctx.arc(sx + 10 + sp * 15, sy - 9, 4.5 + sp * 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      return;
    }
    if (u.state === 'attack') {
      const lead = u.attackVariant % 2 === 0;
      const swipeY =
        ap < 0.3
          ? -12 * (ap / 0.3)
          : ap < 0.6
          ? -12 + 24 * ((ap - 0.3) / 0.3)
          : 12 * (1 - (ap - 0.6) / 0.4);
      const reachX = ap >= 0.3 && ap <= 0.64 ? 10 : 3;
      const topY = lead ? swipeY : -swipeY * 0.45;
      const botY = lead ? -swipeY * 0.45 : swipeY;
      drawIKArm(ctx, sx, sy + 2, sx + 17 + reachX, sy - 2 + topY, upperArm, foreArm, 1);
      drawIKArm(ctx, sx, sy + 5, sx + 15 + reachX * 0.8, sy + 5 + botY, upperArm, foreArm, 1);
      if (ap >= 0.34 && ap <= 0.62) {
        ctx.save();
        ctx.strokeStyle = 'rgba(180, 255, 130, 0.55)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(sx + 14, sy + 2, 16, -0.95, 0.85);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }
    const zWalk = u.state === 'move' ? u.animTime * u.moveSpeed * 0.078 : time * 4 + u.id;
    const r1 = Math.sin(zWalk) * 3.5;
    const r2 = Math.sin(zWalk + 1.5) * 3.5;
    drawIKArm(ctx, sx, sy + 2, sx + 18 + r1, sy - 2 + r1 * 0.5, upperArm, foreArm, 1);
    drawIKArm(ctx, sx, sy + 5, sx + 16 + r2, sy + 6 + r2 * 0.5, upperArm, foreArm, 1);
    return;
  }

  // --------------------------------------------------------------------------
  // 7. SWORDWRATH / CLUBMAN / NATIVE SPEARMAN / MINION
  //    ALL 9/9 Skin Swords + ALL 4 Classic Swords + Official Minion Blade + Single Tapered Crescent Motion Smear!
  // --------------------------------------------------------------------------
  const isSwordwrath = u.type === 'swordwrath' || u.type === 'elite_swordwrath';
  const isMinion = u.type === 'minion';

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

  ctx.save();
  ctx.translate(sx + 1, sy + 2);

  // SWORDWRATH BLOCK (Never triggers on Minion! Dead-vertical blade anchored cleanly inside BOTH hands at (13, 1)!)
  if (u.isBlocking && !isMinion) {
    drawIKArm(ctx, 0, 0, 13, -1, upperArm, foreArm, 1);
    drawIKArm(ctx, -2, 1, 13, 3, upperArm, foreArm, 1);

    if (skinSwordImg) {
      const sh = swordMeta.heightBase + u.weaponTier * 1.4;
      const sw = sh * (skinSwordImg.naturalWidth / skinSwordImg.naturalHeight);
      ctx.save();
      ctx.translate(13, 1);
      // Desired blade angle = 0 (strictly vertical up!) -> rotate by -naturalAngle!
      ctx.rotate(-swordMeta.naturalAngle);
      ctx.drawImage(skinSwordImg, -sw * swordMeta.pivotX, -sh * swordMeta.pivotY, sw, sh);
      ctx.restore();
    } else {
      ctx.strokeStyle = '#140f08';
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.moveTo(13, 8);
      ctx.lineTo(13, -24);
      ctx.stroke();
      ctx.strokeStyle = visualSkin === 'classic' ? '#e0e6ed' : accentColor;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(13, 7);
      ctx.lineTo(13, -23);
      ctx.stroke();
      ctx.fillStyle = '#c99b18';
      ctx.fillRect(8, 1, 10, 3.4);
    }

    ctx.strokeStyle = 'rgba(255, 248, 200, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(15, -7, 12, -0.9, 0.9);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const ap = u.state === 'attack' || u.state === 'leap' ? u.attackAnimProgress : 0;

  // Counterbalance back arm
  if (u.type !== 'clubman') {
    const backX =
      u.state === 'move'
        ? -10 - walkCycle * 5.5
        : u.state === 'attack'
        ? -9 - Math.sin(ap * Math.PI) * 5
        : -7;
    const backY = u.state === 'move' ? 8 - walkCycle * 2 : u.state === 'attack' ? 4 : 11;
    drawIKArm(ctx, -2, 1, backX, backY, upperArm, foreArm, 1);
  }

  // NATIVE SPEARMAN: authentic forward spear thrust
  if (u.type === 'native_spearman') {
    const nsJab =
      u.state === 'attack'
        ? ap < 0.28
          ? -8 * (ap / 0.28)
          : ap < 0.54
          ? -8 + 28 * ((ap - 0.28) / 0.26)
          : 20 * (1 - (ap - 0.54) / 0.46)
        : walkCycle * 2.5;
    drawIKArm(ctx, 0, 0, 16 + nsJab, 1, upperArm, foreArm, 1);
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10 + nsJab, 4);
    ctx.lineTo(31 + nsJab, -2);
    ctx.stroke();
    ctx.fillStyle = '#d4d0c7';
    ctx.beginPath();
    ctx.moveTo(29 + nsJab, -6);
    ctx.lineTo(40 + nsJab, -2);
    ctx.lineTo(29 + nsJab, 2);
    ctx.closePath();
    ctx.fill();
    if (u.state === 'attack' && ap >= 0.3 && ap <= 0.56) {
      ctx.strokeStyle = 'rgba(255, 245, 210, 0.65)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(26 + nsJab * 0.5, -2);
      ctx.lineTo(48 + nsJab, -2);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Swordwrath / Clubman / Minion desired blade angle (relative to straight-up = 0, clockwise positive!)
  // Idle poised ready: ~ +0.85 rad (+49° up-forward)
  // Crouched Sprint: swept aggressively BACK-LOW (+2.15 rad, trailing behind hip — NEVER poking forward!)
  // Idle Inspect flourish: held upright in front of face tilting gently (-0.15 ± 0.22 rad)
  const isInspecting = u.state === 'idle' && u.idleFlourish === 'inspect';
  let desiredBladeAngle = 0.85 - ucSaluteP * 0.95 + Math.sin(u.animTime * 3.1 + u.id) * 0.04;
  let armRot = 0.08 - ucSaluteP * 0.85;
  let isUpwardSlash = false;

  if (isInspecting) {
    const tilt = Math.sin(time * 3.2 + u.id) * 0.24;
    desiredBladeAngle = -0.1 + tilt;
    armRot = -0.55 + tilt * 0.5;
  } else if (u.state === 'leap') {
    armRot = swingAngle * 1.15 - 0.18;
    desiredBladeAngle = armRot + 0.78;
  } else if (u.state === 'attack') {
    if (isMinion) {
      // Frantic asymmetric erratic Minion hack!
      const hack =
        ap < 0.28
          ? -1.85 * (ap / 0.28)
          : ap < 0.56
          ? -1.85 + 3.25 * ((ap - 0.28) / 0.28)
          : 1.4 * (1 - (ap - 0.56) / 0.44);
      armRot = hack;
      desiredBladeAngle = armRot + 0.78;
    } else if (u.attackVariant === 1) {
      // Combo Hit 2: Reverse Upward Slash (dip low -> rip upward!)
      isUpwardSlash = true;
      armRot =
        ap < 0.3
          ? 0.98 * (ap / 0.3)
          : ap < 0.6
          ? 0.98 - 2.42 * ((ap - 0.3) / 0.3)
          : -1.44 * (1 - (ap - 0.6) / 0.4);
      desiredBladeAngle = armRot + 0.78;
    } else if (u.attackVariant === 2) {
      // Combo Hit 3: Heavy Lunging Cleave
      armRot = swingAngle * 1.16 - 0.16;
      desiredBladeAngle = armRot + 0.78;
    } else {
      // Combo Hit 1: Crisp Overhead Downward Chop
      armRot = swingAngle;
      desiredBladeAngle = armRot + 0.78;
    }
  } else if (u.state === 'move') {
    // FIXED Crouched Sprint Sword Carry: blade swept cleanly back-low behind hip!
    armRot = 0.95 + walkCycle * 0.22;
    desiredBladeAngle = isMinion ? 1.55 + walkCycle * 0.28 : 2.18 + walkCycle * 0.18;
  }

  // ---- SINGLE CRISP TAPERED CRESCENT MOTION SMEAR IN SHOULDER-SPACE (OUTSIDE arm rotation!) ----
  // Properly trails behind blade & flips sweep direction for upward vs downward slash!
  if (
    isSwordwrath &&
    ((u.state === 'attack' && ap >= 0.31 && ap <= 0.66) || (u.state === 'leap' && ap >= 0.52 && ap <= 0.88))
  ) {
    const smearR = 39 + u.weaponTier * 2.2;
    const leadAngle = desiredBladeAngle - Math.PI / 2; // convert from 0=up to standard canvas polar angle (0=right)
    const sweepSpan = u.state === 'leap' ? 1.55 : 1.18;
    // Downward slash sweeps clockwise (trailing behind = smaller angle); upward slash sweeps CCW (trailing = larger angle)!
    const trailAngle = isUpwardSlash ? leadAngle + sweepSpan : leadAngle - sweepSpan;
    const smearColor =
      u.state === 'leap'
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
  // Two-handed grip on Clubman, Minion attacks, & Swordwrath Leap Slam!
  if (u.type === 'clubman' || (isMinion && u.state === 'attack') || (u.state === 'leap' && ap < 0.85)) {
    drawIKArm(ctx, -2, 2, 14, 5.5, upperArm, foreArm, 1);
  }
  const grip = drawIKArm(ctx, 0, 0, 15.5, 3.5, upperArm, foreArm, 1);

  if (u.type === 'clubman') {
    ctx.fillStyle = '#754b22';
    ctx.strokeStyle = '#291707';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(13, 4);
    ctx.lineTo(21, -16);
    ctx.lineTo(27, -14);
    ctx.lineTo(17, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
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

function drawTaperedCrescentSmear(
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

function drawSpeartonSpearWeapon(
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

function drawGreekKopisSword(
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

function drawStoneGiantShield(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  bashGlow: boolean
): void {
  // Exact stone_giant.png: colossal cracked round stone Spearton shield with chipped bite!
  ctx.save();
  ctx.translate(sx, sy);
  ctx.fillStyle = '#8b929c';
  ctx.strokeStyle = '#383d44';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, 19, 0.25, Math.PI * 1.85);
  ctx.lineTo(10, -2);
  ctx.lineTo(16, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Carved Spearton lambda chevron & stone fissures
  ctx.strokeStyle = '#b4bbc4';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-10, 7);
  ctx.lineTo(0, -8);
  ctx.lineTo(9, 7);
  ctx.stroke();
  ctx.strokeStyle = '#2d3138';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-12, -9);
  ctx.lineTo(-2, -1);
  ctx.lineTo(5, 12);
  ctx.stroke();
  if (bashGlow) {
    ctx.strokeStyle = 'rgba(225, 240, 255, 0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(6, 0, 22, -0.9, 0.9);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSpeartonDeadShield(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  // Exact spearton_dead.png: battered circular wooden-plank hoplite shield w/ cracked rusted iron rim!
  ctx.save();
  ctx.translate(sx, sy);
  ctx.fillStyle = '#6e4214';
  ctx.strokeStyle = '#7c8288';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#301a06';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-8, -14);
  ctx.lineTo(-8, 14);
  ctx.moveTo(0, -16);
  ctx.lineTo(0, 16);
  ctx.moveTo(8, -14);
  ctx.lineTo(8, 14);
  ctx.stroke();
  ctx.fillStyle = '#a89652';
  ctx.beginPath();
  ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCustomSkinShield(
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
  if (visualSkin === 'classic' && !isGoldUnit && u.armorTier <= 0) {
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

// ============================================================================
// STUCK ARROWS / SPEARS (FIXED Mirror Angle, Head-Height Clamp & Shield Parenting!)
// ============================================================================

function drawSingleStuckArrow(ctx: CanvasRenderingContext2D, isFire: boolean, isSpear: boolean): void {
  ctx.strokeStyle = isSpear ? '#c9c2b2' : '#3a2410';
  ctx.lineWidth = isSpear ? 2.6 : 1.7;
  ctx.beginPath();
  ctx.moveTo(isSpear ? -22 : -15, 0);
  ctx.lineTo(2, 0);
  ctx.stroke();
  if (isSpear) {
    ctx.fillStyle = '#e8dec4';
    ctx.beginPath();
    ctx.moveTo(0, -2.5);
    ctx.lineTo(5, 0);
    ctx.lineTo(0, 2.5);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = isFire ? '#ff7b1a' : '#1a1a1a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-15, 0);
    ctx.lineTo(-19, -3);
    ctx.moveTo(-15, 0);
    ctx.lineTo(-19, 3);
    ctx.stroke();
  }
}

function drawStuckBodyArrows(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  s: number,
  headX: number,
  headY: number,
  isSpeartonClass: boolean
): void {
  for (const sa of u.stuckArrows) {
    // Shield-stuck arrows on Speartons are rendered directly on the shield surface!
    if (sa.onShield && isSpeartonClass && u.state !== 'dead') continue;

    // Clamp `offsetY` cleanly inside true body/head height `[6*s, 64*s]` (no floating above heads!)
    const clampedWorldY = clamp(sa.offsetY, 6 * s, 64 * s);
    const localY = -clampedWorldY / s;
    let localX = clamp((sa.offsetX * u.facing) / s, -12, 12);
    // Snap headshot arrows snugly into the head silhouette!
    if (localY < headY + 7) {
      localX = clamp(headX + localX * 0.45, headX - 6, headX + 6);
    }

    // FIXED MIRROR ROTATION: inside `scale(u.facing * s, s)`, left-facing units use `Math.PI - sa.angle`!
    const localAngle = u.facing === 1 ? sa.angle : Math.PI - sa.angle;

    ctx.save();
    ctx.translate(localX, localY);
    ctx.rotate(localAngle);
    drawSingleStuckArrow(ctx, sa.isFire, !!sa.isSpear);
    ctx.restore();
  }
}

// ============================================================================
// HUD OVERLAYS (Official `control_icon.png`, HP Bar, 5-Point Stun Stars, Pyroblaze Bomb Emblems)
// ============================================================================

function drawUnitOverlays(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  screenX: number,
  baseY: number,
  s: number,
  time: number
): void {
  if (u.state === 'dead' || u.id === 0) return;

  const topY = baseY - (u.type === 'final_boss' ? 86 : 78) * s;

  // ICONIC FLOATING USER-CONTROL STAR — Official Max Games `ASSETS.ui.controlIcon` (`control_icon.png`)!
  if (u.isUserControlled) {
    const bounce = Math.sin(time * 7) * 3.5;
    const ctrlImg = getLoadedImage(ASSETS.ui.controlIcon);
    if (ctrlImg) {
      ctx.save();
      ctx.shadowColor = 'rgba(255, 218, 42, 0.78)';
      ctx.shadowBlur = 8;
      const sz = 23;
      ctx.drawImage(ctrlImg, screenX - sz * 0.5, topY - 30 + bounce, sz, sz);
      ctx.restore();
    } else {
      drawFivePointStar(ctx, screenX, topY - 18 + bounce, 11, 4.8, 1, '#ffe12b', '#b86e00', 1.8);
    }
  }

  // AUTHENTIC CRISP STICK WAR: LEGACY HEALTH BAR (lime green allies, bright red enemies!)
  const showBar =
    u.hp < u.maxHp ||
    u.isUserControlled ||
    u.type === 'giant' ||
    u.type === 'stone_giant' ||
    u.type === 'griffon' ||
    u.type === 'final_boss' ||
    u.type === 'kai_rider' ||
    u.isChampion;

  if (showBar) {
    const barW = Math.min(82, 30 * s);
    const barH = s > 1.5 ? 7 : 5;
    const ratio = clamp(u.hp / u.maxHp, 0, 1);
    ctx.fillStyle = '#111111';
    ctx.fillRect(screenX - barW / 2 - 1.5, topY - 6, barW + 3, barH + 3);
    ctx.fillStyle = u.team === 'player' ? '#58e324' : '#f02424';
    ctx.fillRect(screenX - barW / 2, topY - 4.5, barW * ratio, barH);
  }

  // SPINNING 5-POINT GOLDEN STUN STARS (`drawFivePointStar` instead of plain circles!)
  if (u.stunTimer > 0) {
    for (let i = 0; i < 3; i++) {
      const a = time * 6.5 + (i * Math.PI * 2) / 3;
      const sx = screenX + Math.cos(a) * 14 * s;
      const sy = topY + 2 + Math.sin(a) * 3.8;
      const scale = 0.85 + Math.sin(a) * 0.2;
      drawFivePointStar(ctx, sx, sy, 5.2 * scale, 2.3 * scale, 1, '#ffe842', '#9c5a00', 1.1);
    }
  }

  // PYROBLAZE GLOWING PULSING FIERY BOMB EMBLEMS (`u.pyroTags`)
  if (u.pyroTags > 0) {
    const pulse = 1 + Math.sin(time * 14) * 0.14;
    for (let i = 0; i < u.pyroTags; i++) {
      const bx = screenX - (u.pyroTags - 1) * 5.5 + i * 11;
      const by = topY - 12;
      ctx.save();
      // Fiery outer halo
      ctx.fillStyle = 'rgba(255, 96, 12, 0.55)';
      ctx.beginPath();
      ctx.arc(bx, by, 5.2 * pulse, 0, Math.PI * 2);
      ctx.fill();
      // Charred bomb body
      ctx.fillStyle = '#1d1512';
      ctx.strokeStyle = '#ff8c1a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(bx, by + 0.5, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Blazing spark fuse tip!
      ctx.fillStyle = '#fff254';
      ctx.beginPath();
      ctx.arc(bx + 1.4, by - 3.6, 2.0 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

// ============================================================================
// ARMORY & SKINS PREVIEWS (Fixed Giant Scaling, Separate Weapon/Armor Tiers, HD Statues + Crowns!)
// ============================================================================

function getPreviewAssetUrls(unitType: BattleUnit['type'], skin: SkinId): string[] {
  const urls: string[] = [ASSETS.ui.controlIcon];
  if (unitType === 'giant') {
    if (skin === 'classic') urls.push(ASSETS.equip.giantClub);
    else {
      if (ASSETS.skinGiantHelms[skin]) urls.push(ASSETS.skinGiantHelms[skin]!);
      if (ASSETS.skinGiantClubs[skin]) urls.push(ASSETS.skinGiantClubs[skin]!);
    }
  } else if (unitType === 'archidon' || unitType === 'golden_archidon' || unitType === 'elite_archidon') {
    if (unitType === 'golden_archidon') {
      urls.push(ASSETS.equip.goldArchidonHelm, ASSETS.equip.goldArchidonQuiver);
    }
    if (skin === 'classic') {
      urls.push(
        ASSETS.skinQuivers.classic,
        ASSETS.equip.classicQuiverT1,
        ASSETS.equip.classicQuiverT2,
        ASSETS.equip.classicQuiverT3
      );
    } else if (ASSETS.skinQuivers[skin]) {
      urls.push(ASSETS.skinQuivers[skin]);
    }
    if (ASSETS.skinSwHelms[skin]) urls.push(ASSETS.skinSwHelms[skin]!);
  } else if (unitType === 'swordwrath' || unitType === 'elite_swordwrath') {
    if (skin === 'classic') {
      urls.push(
        ASSETS.equip.classicSwordT0,
        ASSETS.equip.classicSwordT1,
        ASSETS.equip.classicSwordT2,
        ASSETS.equip.classicSwordT3,
        ASSETS.equip.classicSwHelmT1,
        ASSETS.equip.classicSwHelmT2
      );
    } else {
      const h = skin === 'pyroblaze' ? ASSETS.skinSpHelms.pyroblaze : ASSETS.skinSwHelms[skin];
      const sw = ASSETS.skinSwords[skin];
      if (h) urls.push(h);
      if (sw) urls.push(sw);
    }
  } else if (unitType === 'spearton' || unitType === 'elite_spearton') {
    if (skin === 'classic') {
      urls.push(ASSETS.equip.speartonHelm, ASSETS.equip.speartonShield, ASSETS.equip.speartonSpear);
    } else {
      if (ASSETS.skinSpHelms[skin]) urls.push(ASSETS.skinSpHelms[skin]!);
      if (ASSETS.skinSpShields[skin]) urls.push(ASSETS.skinSpShields[skin]!);
      if (ASSETS.skinSpSpears[skin]) urls.push(ASSETS.skinSpSpears[skin]!);
    }
  } else if (unitType === 'golden_spearton') {
    urls.push(ASSETS.equip.goldSpeartonHelm, ASSETS.equip.goldSpeartonShield, ASSETS.equip.goldSpeartonSpear);
  } else if (unitType === 'magikill') {
    if (skin === 'classic') {
      urls.push(ASSETS.equip.magikillHat, ASSETS.equip.magikillStaff);
    } else {
      if (ASSETS.skinMkHats[skin]) urls.push(ASSETS.skinMkHats[skin]!);
      if (ASSETS.skinMkStaffs[skin]) urls.push(ASSETS.skinMkStaffs[skin]!);
    }
  } else if (unitType === 'miner') {
    if (ASSETS.skinPicks[skin]) urls.push(ASSETS.skinPicks[skin]);
  } else if (unitType === 'minion') {
    urls.push(ASSETS.equip.minionHelm, ASSETS.equip.minionBlade);
  } else if (unitType === 'toxic_dead') {
    urls.push(ASSETS.equip.toxicDeadHelm);
  } else if (unitType === 'final_boss') {
    urls.push(ASSETS.equip.minionHelm);
  }
  return urls;
}

export function drawSkinPreviewStickman(
  canvas: HTMLCanvasElement,
  unitType: BattleUnit['type'],
  skin: SkinId,
  tier = 3,
  selected = false,
  weaponTierArg?: number,
  armorTierArg?: number
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Resolve separate weaponTier & armorTier (from explicit args OR canvas data-weapon-tier / data-armor-tier!)
  const resolvedWeaponTier =
    weaponTierArg !== undefined
      ? weaponTierArg
      : canvas.dataset.weaponTier !== undefined
      ? Number(canvas.dataset.weaponTier)
      : tier;
  const resolvedArmorTier =
    armorTierArg !== undefined
      ? armorTierArg
      : canvas.dataset.armorTier !== undefined
      ? Number(canvas.dataset.armorTier)
      : tier;

  const redraw = () => {
    if (canvas.isConnected) {
      drawSkinPreviewStickman(canvas, unitType, skin, tier, selected, resolvedWeaponTier, resolvedArmorTier);
    }
  };
  for (const url of getPreviewAssetUrls(unitType, skin)) {
    getLoadedImage(url, redraw);
  }

  // FIXED PREVIEW SCALING: Giant now towers ~1.65–1.75x over Swordwrath in Armory & Skins parade!
  // Mini-emblems (w <= 82) scale cleanly to fill the badge.
  const isMiniBadge = w <= 82 && h <= 92;
  const isGiant =
    unitType === 'giant' ||
    unitType === 'giant_dead' ||
    unitType === 'giant_spearton_dead' ||
    unitType === 'stone_giant' ||
    unitType === 'griffon' ||
    unitType === 'final_boss' ||
    unitType === 'kai_rider';

  let scale: number;
  if (isMiniBadge) {
    scale = (isGiant ? 0.72 : 0.78) * (h / 76);
  } else if (isGiant) {
    // Giant fills ~84..90% of canvas height (scaling smoothly with Giant Growth Lv0..3!)
    const growthBonus = 1 + clamp(resolvedArmorTier, 0, 3) * 0.032;
    scale = Math.min((h * 0.82 * growthBonus) / 82, (w * 0.94) / 76);
  } else {
    // Normal units occupy ~50..54% of canvas height so Giant genuinely towers ~1.65-1.75x taller!
    const unitRatio: Partial<Record<BattleUnit['type'], number>> = {
      miner: 0.48,
      swordwrath: 0.5,
      archidon: 0.5,
      spearton: 0.53,
      magikill: 0.52,
    };
    const r = unitRatio[unitType] ?? 0.5;
    scale = Math.min((h * r) / 72, (w * 0.85) / 68);
  }

  const mock: BattleUnit = {
    id: 0,
    type: unitType,
    team: 'player',
    skin,
    x: 0,
    y: 0.5,
    vx: 0,
    vy: 0,
    facing: 1,
    hp: 100,
    maxHp: 100,
    damage: 10,
    attackRange: 50,
    attackCooldown: 1,
    attackTimer: 0,
    moveSpeed: 100,
    sizeScale: scale,
    state: 'idle',
    animTime: 0.4,
    attackAnimProgress: 0,
    attackDealtHit: false,
    attackVariant: 0,
    assignedMineId: null,
    goldCarried: 35,
    goldCapacity: 40,
    mineProgress: 0,
    isUserControlled: selected,
    hasSpear: true,
    leapCooldown: 0,
    headbuttCooldown: 0,
    earthquakeCooldown: 0,
    summonCooldown: 0,
    pounceCooldown: 0,
    isBlocking: false,
    blockChance: 0,
    weaponTier: resolvedWeaponTier,
    armorTier: resolvedArmorTier,
    stunTimer: 0,
    slowTimer: 0,
    freezeTimer: 0,
    burnTimer: 0,
    burnTickTimer: 0,
    poisonTimer: 0,
    poisonTickTimer: 0,
    rageTimer: 0,
    madnessTimer: 0,
    voltaicCharge: 0,
    pyroTags: 0,
    hitFlashTimer: 0,
    deathTimer: 0,
    riseProgress: 1,
    jumpZ: 0,
    jumpVz: 0,
    stuckArrows: [],
  };

  // Shift Giant slightly right-of-center so dragged corpse + over-shoulder club fit cleanly in canvas!
  const centerX = isGiant ? w * 0.6 : unitType === 'miner' ? w * 0.57 : w * 0.5;
  const footY = isGiant ? h * 0.91 : h * 0.9;
  drawStickmanUnit(ctx, mock, centerX, footY, performance.now() * 0.001);
}

// Alias for ergonomics
export const drawUnitPreview = drawSkinPreviewStickman;

function drawPreviewStatueCrown(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  crownLevel: number,
  scale: number
): void {
  if (crownLevel <= 0) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const fill = crownLevel >= 3 ? '#ffe038' : crownLevel === 2 ? '#ebb824' : '#c98842';
  const stroke = crownLevel >= 2 ? '#5c3c04' : '#4a2b0d';
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-12, 4);
  ctx.lineTo(-14, -7);
  ctx.lineTo(-6, -1);
  ctx.lineTo(0, crownLevel >= 3 ? -12 : -9);
  ctx.lineTo(6, -1);
  ctx.lineTo(14, -7);
  ctx.lineTo(12, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (crownLevel >= 2) {
    ctx.fillStyle = '#eb2f2f';
    ctx.beginPath();
    ctx.arc(0, -1, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (crownLevel >= 3) {
    ctx.fillStyle = '#26c4ff';
    ctx.beginPath();
    ctx.arc(-7, 0.5, 1.8, 0, Math.PI * 2);
    ctx.arc(7, 0.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    // Crisp crown gleam star
    drawFivePointStar(ctx, 0, -12, 4.2, 1.8, 1, '#fffbe0');
  }
  ctx.restore();
}

export function drawStatuePreviewCanvas(
  canvas: HTMLCanvasElement,
  model: string,
  stoneColor: string,
  highlightColor: string,
  texture: StatueTextureId = 'classic',
  crownLevelArg?: number,
  healthLevelArg?: number
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const resolvedCrown =
    crownLevelArg !== undefined
      ? crownLevelArg
      : canvas.dataset.crown !== undefined
      ? Number(canvas.dataset.crown)
      : canvas.dataset.statueCrown !== undefined
      ? Number(canvas.dataset.statueCrown)
      : 0;
  const resolvedHealth =
    healthLevelArg !== undefined
      ? healthLevelArg
      : canvas.dataset.health !== undefined
      ? Number(canvas.dataset.health)
      : canvas.dataset.statueHealth !== undefined
      ? Number(canvas.dataset.statueHealth)
      : 0;

  const url = getStatueAssetUrl(model as StatueModelId, texture);
  const redraw = () => {
    if (canvas.isConnected) {
      drawStatuePreviewCanvas(canvas, model, stoneColor, highlightColor, texture, resolvedCrown, resolvedHealth);
    }
  };
  const img = getLoadedImage(url, redraw);

  if (img) {
    const pad = 6;
    const crownRoom = resolvedCrown > 0 ? 12 : 0;
    const availW = w - pad * 2;
    const availH = h - pad * 2 - crownRoom;
    const healthBoost = 0.88 + clamp(resolvedHealth, 0, 3) * 0.04;
    const ratio = Math.min(availW / img.naturalWidth, availH / img.naturalHeight) * healthBoost;
    const dw = img.naturalWidth * ratio;
    const dh = img.naturalHeight * ratio;
    const drawX = (w - dw) * 0.5;
    const drawY = h - dh - pad;

    ctx.save();
    // Use real HD Statue variant PNGs directly — ZERO CSS `ctx.filter` except rare non-native fallback (e.g. king:burning)!
    const hasNativeVariant = Boolean(ASSETS.statueVariants[`${model}:${texture}`]);
    if (!hasNativeVariant && texture !== 'classic') {
      if (texture === 'golden') ctx.filter = 'sepia(1) saturate(4.2) brightness(1.18) hue-rotate(-8deg)';
      else if (texture === 'glacial') ctx.filter = 'sepia(1) saturate(3.2) hue-rotate(162deg) brightness(1.18)';
      else if (texture === 'burning') ctx.filter = 'sepia(1) saturate(4.8) hue-rotate(-36deg) brightness(0.92)';
    }
    ctx.drawImage(img, drawX, drawY, dw, dh);
    ctx.restore();

    // Render Armory Statue Crown Tier cleanly on top of Statue preview!
    if (resolvedCrown > 0) {
      const anchor = STATUE_CROWN_ANCHORS[model] || STATUE_CROWN_ANCHORS.classic;
      const cx = w * 0.5 + dw * anchor.dx;
      const cy = drawY + dh * (1 - anchor.dy);
      drawPreviewStatueCrown(ctx, cx, cy, resolvedCrown, clamp(dh / 145, 0.55, 1.15) * anchor.scale);
    }
    return;
  }

  // Immediate sculpted rock silhouette fallback while HD PNG loads
  const texCfg = STATUE_TEXTURES[texture] || STATUE_TEXTURES.classic;
  ctx.save();
  ctx.translate(w * 0.5, h * 0.9);
  const sc = Math.min(w, h) / 185;
  ctx.scale(sc, sc);
  ctx.fillStyle = stoneColor || texCfg.stoneColor;
  ctx.beginPath();
  ctx.moveTo(-45, 0);
  ctx.lineTo(-36, -34);
  ctx.lineTo(0, -40);
  ctx.lineTo(38, -28);
  ctx.lineTo(46, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stoneColor || texCfg.stoneColor;
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-16, -34);
  ctx.lineTo(0, -82);
  ctx.lineTo(16, -34);
  ctx.moveTo(0, -82);
  ctx.lineTo(0, -124);
  ctx.moveTo(0, -118);
  ctx.lineTo(36, -124);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -140, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (resolvedCrown > 0) {
    drawPreviewStatueCrown(ctx, w * 0.5, h * 0.16, resolvedCrown, clamp(h / 180, 0.55, 1.0));
  }
}

export const drawStatuePreview = drawStatuePreviewCanvas;
