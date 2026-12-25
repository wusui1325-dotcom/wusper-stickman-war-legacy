// ============================================================================
// SHARED OFFSCREEN GLOW SPRITE & COLOR SHADE CACHE
// Eliminates per-frame `shadowBlur` and `createRadialGradient` allocations
// across units, VFX, projectiles, and world props.
// ============================================================================

const glowSpriteCache = new Map<string, HTMLCanvasElement>();
const backLimbColorCache = new Map<string, string>();

/**
 * Retrieve (or bake once) a 128x128 normalized radial glow sprite.
 * Stops use smooth transparent falloff so scaling/alpha stamping replaces `shadowBlur` & gradients.
 */
export function getRadialGlowSprite(
  innerColor: string,
  midColor: string,
  outerColor = 'rgba(0,0,0,0)',
  midStop = 0.45
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `${innerColor}|${midColor}|${outerColor}|${midStop}`;
  const cached = glowSpriteCache.get(key);
  if (cached) return cached;

  const size = 128;
  const half = size * 0.5;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const gctx = canvas.getContext('2d');
  if (!gctx) return null;

  const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(midStop, midColor);
  grad.addColorStop(1, outerColor);
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);

  glowSpriteCache.set(key, canvas);
  return canvas;
}

/** Stamp a cached circular radial glow sprite centered at (cx, cy) with radius `r`. */
export function drawRadialGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  innerColor: string,
  midColor: string,
  outerColor = 'rgba(0,0,0,0)',
  midStop = 0.45,
  alpha = 1
): void {
  const sprite = getRadialGlowSprite(innerColor, midColor, outerColor, midStop);
  if (!sprite || r <= 0.5 || alpha <= 0.008) return;
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = prevAlpha * alpha;
  ctx.drawImage(sprite, cx - r, cy - r, r * 2, r * 2);
  ctx.globalAlpha = prevAlpha;
}

/** Stamp a cached elliptical radial glow sprite centered at (cx, cy). */
export function drawEllipticalGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  innerColor: string,
  midColor: string,
  outerColor = 'rgba(0,0,0,0)',
  midStop = 0.45,
  alpha = 1
): void {
  const sprite = getRadialGlowSprite(innerColor, midColor, outerColor, midStop);
  if (!sprite || rx <= 0.5 || ry <= 0.5 || alpha <= 0.008) return;
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = prevAlpha * alpha;
  ctx.drawImage(sprite, cx - rx, cy - ry, rx * 2, ry * 2);
  ctx.globalAlpha = prevAlpha;
}

/**
 * Compute a subtle depth-separated color for rear stickman limbs (cached).
 * Near-black silhouettes lift slightly to charcoal so front vs back legs/arms read clearly;
 * colored/enemy/zombie limbs darken by ~26% for classic flash-animation depth separation.
 */
export function getBackLimbColor(hex: string): string {
  const cached = backLimbColorCache.get(hex);
  if (cached) return cached;
  let result = hex;
  if (hex.startsWith('#') && (hex.length === 7 || hex.length === 4)) {
    let r: number;
    let g: number;
    let b: number;
    if (hex.length === 4) {
      r = parseInt(hex[1] + hex[1], 16);
      g = parseInt(hex[2] + hex[2], 16);
      b = parseInt(hex[3] + hex[3], 16);
    } else {
      r = parseInt(hex.slice(1, 3), 16);
      g = parseInt(hex.slice(3, 5), 16);
      b = parseInt(hex.slice(5, 7), 16);
    }
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    if (luma < 24) {
      // Slightly cooler charcoal lifts silhouette behind pure black foreground limbs
      r = Math.min(255, r + 26);
      g = Math.min(255, g + 26);
      b = Math.min(255, b + 31);
    } else {
      r = Math.max(0, Math.round(r * 0.72));
      g = Math.max(0, Math.round(g * 0.72));
      b = Math.max(0, Math.round(b * 0.72));
    }
    result = `rgb(${r},${g},${b})`;
  }
  backLimbColorCache.set(hex, result);
  return result;
}
