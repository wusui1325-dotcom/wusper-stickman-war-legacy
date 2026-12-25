import { ASSETS } from '../../assets/AssetLoader';
import { IKJoint, SwordSpriteMeta } from './types';

// ============================================================================
// MATH, ANALYTICAL 2-BONE IK & CORE SHAPE PRIMITIVES
// ============================================================================

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

export function smootherstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

export function easeInQuad(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c;
}

export function easeInCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * c;
}

export function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  const inv = 1 - c;
  return 1 - inv * inv * inv;
}

export function easeOutQuart(t: number): number {
  const c = clamp(t, 0, 1);
  const inv = 1 - c;
  return 1 - inv * inv * inv * inv;
}

export function easeOutBack(t: number, overshoot = 1.70158): number {
  const c = clamp(t, 0, 1) - 1;
  return 1 + (overshoot + 1) * c * c * c + overshoot * c * c;
}

/** Frame-rate independent exponential smoothing toward target. */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  if (dt <= 0) return current;
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

/** Frame-rate independent shortest-arc angle smoothing (radians). */
export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  if (dt <= 0) return current;
  let diff = (target - current + Math.PI) % (Math.PI * 2);
  if (diff < 0) diff += Math.PI * 2;
  diff -= Math.PI;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

/** Lightweight semi-implicit Euler damped harmonic spring step. */
export function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const cDt = Math.min(dt, 0.033);
  const force = (target - value) * stiffness - velocity * damping;
  const nextVel = velocity + force * cDt;
  const nextVal = value + nextVel * cDt;
  return [nextVal, nextVel];
}


/**
 * Analytical 2-bone Inverse Kinematics solver.
 * Guarantees fixed segment lengths so stickman legs & arms NEVER stretch or shrink.
 * In Canvas coords (+x forward, +y down):
 * - bendDir = -1 bends knees FORWARD (+x)
 * - bendDir = +1 bends elbows DOWNWARD (+y)
 */
export function solve2BoneIK(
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
  const minDist = Math.abs(len1 - len2) + 0.4;
  // Slightly soft max reach (0.996) avoids harsh single-frame knee pop/hyperextension lock
  const maxDist = (len1 + len2) * 0.994;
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

/**
 * Forward-kinematics fixed-length bone endpoint from vertical (0 = straight up, + = lean forward +x, - = lean back -x).
 */
export function solveSpineEndpoint(
  baseX: number,
  baseY: number,
  length: number,
  leanRad: number
): { x: number; y: number } {
  return {
    x: baseX + Math.sin(leanRad) * length,
    y: baseY - Math.cos(leanRad) * length,
  };
}

export function drawIKLeg(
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

export function drawIKArm(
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

export function drawCurvedSpine(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  shoulderX: number,
  shoulderY: number,
  arch: number
): void {
  // Subtle perpendicular spine curve so arch never bows horizontally during deep forward leans
  const dx = shoulderX - hipX;
  const dy = shoulderY - hipY;
  const len = Math.hypot(dx, dy) || 1;
  // Normal pointing backward-up relative to spine heading (hip -> shoulder)
  const nx = dy / len;
  const ny = -dx / len;
  const midX = (hipX + shoulderX) * 0.5 + nx * arch;
  const midY = (hipY + shoulderY) * 0.5 + ny * arch;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.quadraticCurveTo(midX, midY, shoulderX, shoulderY);
  ctx.stroke();
}

export function drawPlusCross(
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

export const SWORD_SPRITE_META: Record<string, SwordSpriteMeta> = {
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
export const STATUE_CROWN_ANCHORS: Record<string, { dx: number; dy: number; scale: number }> = {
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
