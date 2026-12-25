import { BattleUnit, SkinId } from '../../types/game';
import { ASSETS, getLoadedImage } from '../../assets/AssetLoader';
import { clamp, drawFivePointStar } from './kinematics';
import { drawEllipticalGlow, drawRadialGlow } from './perfCache';
import { getUnitRig } from './poseRig';

// ============================================================================
// WORLD-SPACE VFX (UC MARKER, PORTALS, DIRT MOUND, AURAS & STATUS EFFECTS)
// ============================================================================

export function drawUCGroundMarker(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  screenX: number,
  groundY: number,
  s: number,
  time: number
): void {
  const pulse = 1 + Math.sin(time * 6) * 0.05;
  ctx.save();
  // Zero shadowBlur — stamp cached golden elliptical ground glow!
  drawEllipticalGlow(
    ctx,
    screenX,
    groundY + 2,
    46 * s * pulse,
    18 * s * pulse,
    'rgba(255, 224, 48, 0.55)',
    'rgba(255, 200, 20, 0.22)',
    'rgba(255, 180, 0, 0)',
    0.48,
    0.85
  );
  const ctrlImg = getLoadedImage(ASSETS.ui.controlIcon);
  if (ctrlImg) {
    ctx.translate(screenX, groundY + 2);
    ctx.scale(1, 0.34);
    ctx.globalAlpha = 0.85;
    const sz = 62 * s * pulse;
    ctx.drawImage(ctrlImg, -sz * 0.5, -sz * 0.5, sz, sz);
  } else {
    drawFivePointStar(
      ctx,
      screenX,
      groundY + 2,
      36 * s * pulse,
      15 * s * pulse,
      0.34,
      'rgba(255, 232, 48, 0.20)',
      '#ffe51c',
      3.5
    );
  }
  ctx.restore();

  if (u.ucSelectTimer && u.ucSelectTimer > 0) {
    const p = 1 - u.ucSelectTimer / 0.48;
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * Math.max(0, 1 - p);
    ctx.strokeStyle = '#fff066';
    ctx.lineWidth = 4 * (1 - p * 0.6);
    ctx.beginPath();
    ctx.ellipse(screenX, groundY + 2, (24 + p * 46) * s, (9 + p * 16) * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = prevAlpha;
  }
}

export function drawArcaneGroundPortal(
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
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = prevAlpha * alpha * 0.9;
  drawEllipticalGlow(ctx, cx, cy, rx, ry * 1.15, 'rgba(255, 245, 255, 0.82)', color, 'rgba(20, 8, 40, 0)', 0.46, 0.95);

  // Rotating arcane rune ring segments
  ctx.strokeStyle = '#f8e6ff';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 6; i++) {
    const a = time * 3.8 + (i * Math.PI) / 3;
    const px = cx + Math.cos(a) * rx * 0.78;
    const py = cy + Math.sin(a) * ry * 0.78;
    ctx.beginPath();
    ctx.arc(px, py, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = prevAlpha;
}

export function drawRiserDirtMound(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  s: number,
  riseProgress: number,
  time: number
): void {
  const moundImg = getLoadedImage(ASSETS.equip.riserMound);
  const p = clamp(riseProgress, 0, 1);
  // Subtle rumble while emerging, gentle fade if p approaches/exceeds 1
  const fade = p > 0.88 ? clamp((1 - p) / 0.12, 0.25, 1) : 1;
  const rumbleX = p < 0.7 ? Math.sin(time * 36) * (1 - p) * 2.2 * s : 0;
  const moundScaleY = 0.74 + Math.sin(Math.min(1, p * 1.4) * Math.PI * 0.5) * 0.28;

  ctx.save();
  ctx.globalAlpha = fade;
  if (moundImg) {
    const dw = 78 * s;
    const dh = dw * (moundImg.naturalHeight / moundImg.naturalWidth) * moundScaleY;
    ctx.drawImage(moundImg, cx - dw * 0.5 + rumbleX, groundY - dh * 0.72, dw, dh);
  }

  // Bursting dirt clods erupting radially as Riser Dead breaks the surface
  if (p > 0.04 && p < 0.92) {
    const clodUrl = (ASSETS.equip as Record<string, string | undefined>).riserClod;
    const clodImg = clodUrl ? getLoadedImage(clodUrl) : null;
    const clodCount = 6;
    for (let i = 0; i < clodCount; i++) {
      const phase = clamp((p - i * 0.04) / 0.62, 0, 1);
      if (phase <= 0 || phase >= 1) continue;
      const side = i % 2 === 0 ? 1 : -1;
      const spread = 14 + (i * 9) % 24;
      const vx = side * spread * (0.45 + phase * 1.05);
      const peakH = 22 + (i % 3) * 11;
      const vy = -4 * peakH * phase * (1 - phase);
      const px = cx + vx * s;
      const py = groundY - 4 * s + vy * s;
      const rot = phase * side * (3.2 + (i % 3));
      const sz = (5.5 + (i % 3) * 2.2) * s * (1 - phase * 0.35);

      ctx.save();
      ctx.globalAlpha = fade * (1 - phase * phase);
      ctx.translate(px, py);
      ctx.rotate(rot);
      if (clodImg) {
        ctx.drawImage(clodImg, -sz, -sz, sz * 2, sz * 2);
      } else {
        ctx.fillStyle = i % 2 === 0 ? '#4d3826' : '#352619';
        ctx.beginPath();
        ctx.moveTo(-sz * 0.8, -sz * 0.2);
        ctx.lineTo(-sz * 0.1, -sz * 0.75);
        ctx.lineTo(sz * 0.85, -sz * 0.15);
        ctx.lineTo(sz * 0.5, sz * 0.65);
        ctx.lineTo(-sz * 0.6, sz * 0.55);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

export function drawWorldSpacePreBodyFX(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  screenX: number,
  baseY: number,
  s: number,
  time: number,
  visualSkin: SkinId,
  isGiantClass: boolean
): void {
  // Swordwrath Rage translucent red speed afterimages matching LIVE unit pose + fierce crimson aura!
  if (u.rageTimer > 0) {
    const movingFast = u.state === 'move' || u.state === 'leap' || u.state === 'attack';
    if (movingFast) {
      const rig = getUnitRig(u);
      const p = rig?.pose;
      const hx = p ? p.hipX : -1;
      const hy = p ? p.hipY : -29;
      const shx = p ? p.shoulderX : 4;
      const shy = p ? p.shoulderY : -50;
      const hdx = p ? p.headX : 6;
      const hdy = p ? p.headY : -60;
      const bfx = p ? p.backFootX : -12;
      const bfy = p ? p.backFootY : -2.8;
      const ffx = p ? p.frontFootX : 12;
      const ffy = p ? p.frontFootY : -2.8;
      const prevAlpha = ctx.globalAlpha;
      ctx.fillStyle = '#ff2816';
      ctx.strokeStyle = '#ff2816';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let g = 1; g <= 3; g++) {
        const gx = screenX - u.facing * g * 12 * s;
        const gy = baseY + g * 0.4;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.scale(u.facing * s, s);
        ctx.globalAlpha = prevAlpha * Math.max(0.05, 0.28 - g * 0.07);
        ctx.lineWidth = 6.2;
        ctx.beginPath();
        ctx.moveTo(bfx, bfy);
        ctx.lineTo((bfx + hx) * 0.5 + 3, (bfy + hy) * 0.5);
        ctx.lineTo(hx, hy);
        ctx.lineTo((ffx + hx) * 0.5 + 3, (ffy + hy) * 0.5);
        ctx.lineTo(ffx, ffy);
        ctx.stroke();
        ctx.lineWidth = 8.2;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(shx, shy);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(hdx, hdy, 7.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = prevAlpha;
    }
    const rPulse = 1 + Math.sin(time * 18) * 0.09;
    drawRadialGlow(
      ctx,
      screenX,
      baseY - 36 * s,
      40 * s * rPulse,
      'rgba(255, 42, 18, 0.62)',
      'rgba(255, 22, 12, 0.28)',
      'rgba(255, 20, 10, 0)',
      0.55
    );
    const prevAlpha = ctx.globalAlpha;
    for (let i = 0; i < 4; i++) {
      const p = (time * 2.4 + i * 0.25 + u.id * 0.13) % 1;
      const sx = screenX + Math.sin(time * 8 + i * 2.1) * 14 * s;
      const sy = baseY - (8 + p * 62) * s;
      ctx.fillStyle = p < 0.45 ? '#ffe852' : '#ff3218';
      ctx.globalAlpha = prevAlpha * (1 - p);
      ctx.beginPath();
      ctx.arc(sx, sy, 2.4 * s * (1 - p * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = prevAlpha;
  }

  // Fierce Spearton Madness crimson battle-aura!
  if (u.madnessTimer > 0) {
    const mPulse = 1 + Math.sin(time * 15) * 0.08;
    drawRadialGlow(
      ctx,
      screenX,
      baseY - 38 * s,
      46 * s * mPulse,
      'rgba(255, 28, 16, 0.68)',
      'rgba(210, 14, 14, 0.34)',
      'rgba(180, 0, 0, 0)',
      0.55
    );
    const cryP = (time * 1.4 + u.id * 0.2) % 1;
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * (1 - cryP) * 0.55;
    ctx.strokeStyle = '#ff3420';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(screenX, baseY - 2, (16 + cryP * 28) * s, (5 + cryP * 8) * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = prevAlpha;
  }

  // Subtle Lava warm magma underglow
  if (visualSkin === 'lava' && !u.isCrawling) {
    drawRadialGlow(
      ctx,
      screenX,
      baseY - 34 * s,
      (isGiantClass ? 38 : 30) * s,
      'rgba(255, 118, 22, 0.30)',
      'rgba(255, 80, 10, 0.12)',
      'rgba(255, 80, 10, 0)',
      0.5
    );
  }
}

export function drawWorldSpacePostBodyFX(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  screenX: number,
  baseY: number,
  s: number,
  time: number,
  visualSkin: SkinId,
  isGiantClass: boolean
): void {
  // 1. VOLTAIC CHARGE RING (zero shadowBlur — layered glowing strokes + electric arcs at 100%!)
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

    const endA = -Math.PI / 2 + Math.PI * 2 * pct;
    ctx.lineCap = 'round';
    // Wide translucent outer halo stroke replaces expensive shadowBlur!
    ctx.strokeStyle = full ? 'rgba(98, 240, 255, 0.38)' : 'rgba(53, 220, 255, 0.28)';
    ctx.lineWidth = (full ? 9.5 + Math.sin(time * 22) * 2.2 : 7.0) * Math.min(1.4, s);
    ctx.beginPath();
    ctx.arc(screenX, cy, r, -Math.PI / 2, endA);
    ctx.stroke();

    ctx.strokeStyle = full ? (Math.sin(time * 24) > 0 ? '#d6feff' : '#3de6ff') : '#46e2ff';
    ctx.lineWidth = (full ? 4.2 : 3.2) * Math.min(1.4, s);
    ctx.beginPath();
    ctx.arc(screenX, cy, r, -Math.PI / 2, endA);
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
  // 6. POISON GREEN BUBBLES (`u.poisonTimer > 0`)
  if (u.poisonTimer > 0) {
    drawRadialGlow(
      ctx,
      screenX,
      baseY - 34 * s,
      28 * s,
      'rgba(98, 232, 46, 0.24)',
      'rgba(72, 200, 30, 0.08)',
      'rgba(72, 200, 30, 0)',
      0.5
    );
    ctx.save();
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

  // 7. MERIC PROJECTILE BARRIER SHIMMER (strictly gated on active barrier!)
  if (u.type === 'meric' && u.mericBarrierActive) {
    const shimmer = 0.24 + Math.sin(time * 6 + u.id) * 0.05;
    ctx.save();
    const r = 48 * s;
    const grad = ctx.createRadialGradient(screenX, baseY - 36 * s, r * 0.5, screenX, baseY - 36 * s, r);
    grad.addColorStop(0, 'rgba(120, 230, 255, 0)');
    grad.addColorStop(0.72, `rgba(116, 224, 255, ${shimmer})`);
    grad.addColorStop(1, `rgba(255, 226, 118, ${shimmer * 1.4})`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(screenX, baseY - 36 * s, r, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
    ctx.strokeStyle = `rgba(182, 244, 255, ${Math.min(0.9, shimmer * 2.4)})`;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(screenX, baseY - 36 * s, r, Math.PI * 0.95, Math.PI * 2.05);
    ctx.stroke();
    ctx.restore();
  }

  // 8. DEADKAI HOODED REAPER APPARITION (official sprite if available + soft spectral pull tether!)
  if (u.type === 'deadkai' && u.state === 'attack' && u.attackAnimProgress >= 0.3 && u.attackAnimProgress <= 0.94) {
    const rt = (u.attackAnimProgress - 0.3) / 0.64;
    const rx = screenX + u.facing * (34 + Math.sin(rt * Math.PI) * 105) * s;
    const ry = baseY - (34 + Math.sin(rt * Math.PI * 2) * 8) * s;
    const rAlpha = Math.sin(rt * Math.PI) * 0.88;
    const reaperUrl = (ASSETS.equip as Record<string, string | undefined>).deadkaiReaper;
    const reaperImg = reaperUrl ? getLoadedImage(reaperUrl) : null;

    ctx.save();
    ctx.globalAlpha = rAlpha;
    // Spectral violet pull tether back to Deadkai
    const tetherGrad = ctx.createLinearGradient(screenX + u.facing * 18 * s, baseY - 46 * s, rx, ry);
    tetherGrad.addColorStop(0, 'rgba(130, 56, 210, 0.25)');
    tetherGrad.addColorStop(1, 'rgba(205, 132, 255, 0.82)');
    ctx.strokeStyle = tetherGrad;
    ctx.lineWidth = 3.0 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(screenX + u.facing * 18 * s, baseY - 46 * s);
    ctx.quadraticCurveTo((screenX + rx) * 0.5, ry - 14 * s, rx, ry);
    ctx.stroke();

    // Cached ghostly bloom halo behind apparition
    drawRadialGlow(ctx, rx, ry, 28 * s, 'rgba(182, 92, 255, 0.52)', 'rgba(120, 40, 190, 0.20)', 'rgba(72, 18, 120, 0)', 0.5);

    ctx.translate(rx, ry);
    ctx.scale(u.facing * s, s);
    if (reaperImg) {
      const rh = 52;
      const rw = rh * (reaperImg.naturalWidth / Math.max(1, reaperImg.naturalHeight));
      ctx.drawImage(reaperImg, -rw * 0.5, -rh * 0.58, rw, rh);
    } else {
      drawRadialGlow(ctx, 0, -2, 22, 'rgba(220, 170, 255, 0.85)', 'rgba(110, 42, 180, 0.65)', 'rgba(30, 8, 52, 0)', 0.5);
      const scytheImg = getLoadedImage(ASSETS.equip.deadkaiScythe);
      if (scytheImg) {
        const sh = 42;
        const sw = sh * (scytheImg.naturalWidth / Math.max(1, scytheImg.naturalHeight));
        ctx.save();
        ctx.rotate(0.25 + rt * 0.5);
        ctx.drawImage(scytheImg, -sw * 0.35, -sh * 0.62, sw, sh);
        ctx.restore();
      }
    }
    ctx.restore();
  }
}

// ============================================================================
// STUCK ARROWS / SPEARS (FIXED Mirror Angle, Head-Height Clamp & Shield Parenting!)
// ============================================================================

export function drawSingleStuckArrow(
  ctx: CanvasRenderingContext2D,
  isFire: boolean,
  isSpear: boolean,
  spearSkin?: SkinId,
  isGoldSpear = false
): void {
  if (isSpear) {
    const skinSpearUrl = spearSkin && spearSkin !== 'classic' ? ASSETS.skinSpSpears[spearSkin] : undefined;
    const spImg = isGoldSpear
      ? getLoadedImage(ASSETS.equip.goldSpeartonSpear)
      : skinSpearUrl
      ? getLoadedImage(skinSpearUrl)
      : getLoadedImage(ASSETS.equip.speartonSpear);
    if (spImg) {
      // Official spear PNGs are vertical (tip at top -y) -> rotate +90° so tip points +x right!
      const spLen = 34;
      const spThick = clamp(spLen * (spImg.naturalWidth / Math.max(1, spImg.naturalHeight)), 4.5, 9);
      ctx.save();
      ctx.rotate(Math.PI * 0.5);
      ctx.drawImage(spImg, -spThick * 0.5, -spLen * 0.16, spThick, spLen);
      ctx.restore();
      return;
    }
    ctx.strokeStyle = isGoldSpear ? '#f0c42a' : '#c9c2b2';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.lineTo(2, 0);
    ctx.stroke();
    ctx.fillStyle = isGoldSpear ? '#ffe866' : '#e8dec4';
    ctx.beginPath();
    ctx.moveTo(0, -2.5);
    ctx.lineTo(5, 0);
    ctx.lineTo(0, 2.5);
    ctx.closePath();
    ctx.fill();
    return;
  }

  ctx.strokeStyle = '#3a2410';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-15, 0);
  ctx.lineTo(2, 0);
  ctx.stroke();
  ctx.strokeStyle = isFire ? '#ff7b1a' : '#1a1a1a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-15, 0);
  ctx.lineTo(-19, -3);
  ctx.moveTo(-15, 0);
  ctx.lineTo(-19, 3);
  ctx.stroke();
}

export function drawStuckBodyArrows(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  s: number,
  headX: number,
  headY: number,
  isSpeartonClass: boolean
): void {
  const isDead = u.state === 'dead';
  const deathKind = u.deathKind;
  const isAirborneDead =
    isDead &&
    (deathKind === 'ragdoll' || deathKind === 'impale_fling') &&
    u.jumpZ > 3;
  const isFlatCorpse =
    isDead &&
    !isAirborneDead &&
    (deathKind === 'collapse' ||
      deathKind === 'crushed' ||
      deathKind === 'skewer_pin' ||
      deathKind === 'impale_fling' ||
      deathKind === 'decapitate' ||
      deathKind === 'cleave' ||
      deathKind === 'headshot_front' ||
      deathKind === 'headshot_back' ||
      deathKind === 'burn_shock' ||
      deathKind === 'ragdoll');
  const isKneelCorpse = isDead && deathKind === 'kneel';

  for (const sa of u.stuckArrows) {
    // Shield-stuck arrows on Speartons are rendered directly on the shield surface!
    if (sa.onShield && isSpeartonClass && !isDead) continue;

    let localY: number;
    let localX: number;
    if (isFlatCorpse) {
      // Map standing offsetY [6..64] onto the slumped/flattened corpse spine or severed head!
      const norm = clamp((sa.offsetY / Math.max(0.01, s) - 6) / 58, 0, 1);
      if (norm > 0.78 && (deathKind === 'headshot_front' || deathKind === 'headshot_back' || deathKind === 'decapitate')) {
        // Head-embedded arrows stay snugly pinned to the head (even when head rolls away!)
        localX = headX + clamp(((sa.offsetX * u.facing) / s) * 0.35, -4, 4);
        localY = headY + clamp((1 - norm) * 8 - 1, -4, 4);
      } else {
        const spineDir = headX >= 0 ? 1 : -1;
        localY = Math.min(-2.5, headY + 4.5 * (1 - norm));
        localX = clamp(
          spineDir * (-6 + norm * (Math.abs(headX) + 6)),
          Math.min(-18, headX - 6),
          Math.max(18, headX + 6)
        );
      }
    } else if (isKneelCorpse) {
      // Map onto slumped kneeling torso height so arrows never float 30-50px above head!
      const norm = clamp((sa.offsetY / Math.max(0.01, s) - 6) / 58, 0, 1);
      localY = clamp(-5 + (headY + 5) * norm, headY - 4, -5);
      localX = clamp(headX * (0.4 + 0.6 * norm) + ((sa.offsetX * u.facing) / s) * 0.25, -14, headX + 10);
    } else {
      // Clamp `offsetY` cleanly inside true body/head height `[6*s, 64*s]` (no floating above heads!)
      const clampedWorldY = clamp(sa.offsetY, 6 * s, 64 * s);
      localY = -clampedWorldY / s;
      localX = clamp((sa.offsetX * u.facing) / s, -12, 12);
      // Snap headshot arrows snugly into the head silhouette!
      if (localY < headY + 7) {
        localX = clamp(headX + localX * 0.45, headX - 6, headX + 6);
      }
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

export function drawUnitOverlays(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  screenX: number,
  baseY: number,
  s: number,
  time: number
): void {
  if (u.state === 'dead' || u.id === 0) return;

  const isTallGiant =
    u.type === 'giant' ||
    u.type === 'stone_giant' ||
    u.type === 'griffon' ||
    u.type === 'final_boss' ||
    u.type === 'kai_rider' ||
    u.type === 'giant_dead' ||
    u.type === 'giant_spearton_dead';

  // Position HP bar cleanly ABOVE heads, masks, crests & mounted Deadkai riders!
  const barOffset =
    u.type === 'kai_rider'
      ? 112
      : u.type === 'final_boss'
      ? 106
      : isTallGiant
      ? 98
      : u.type === 'magikill'
      ? 86
      : 82;
  const topY = baseY - barOffset * s;

  // ICONIC FLOATING USER-CONTROL STAR — Official Max Games `ASSETS.ui.controlIcon` (zero shadowBlur!)
  if (u.isUserControlled) {
    const bounce = Math.sin(time * 7) * 3.5;
    drawRadialGlow(
      ctx,
      screenX,
      topY - 18.5 + bounce,
      19,
      'rgba(255, 224, 52, 0.56)',
      'rgba(255, 198, 22, 0.18)',
      'rgba(255, 180, 0, 0)',
      0.5
    );
    const ctrlImg = getLoadedImage(ASSETS.ui.controlIcon);
    if (ctrlImg) {
      const sz = 23;
      ctx.drawImage(ctrlImg, screenX - sz * 0.5, topY - 30 + bounce, sz, sz);
    } else {
      drawFivePointStar(ctx, screenX, topY - 18 + bounce, 11, 4.8, 1, '#ffe12b', '#b86e00', 1.8);
    }
  }

  // Endless Deads affix & spectral ally cues (drawn cleanly beside/above HP bar)
  if (u.endlessAffix === 'treasure') {
    const bob = Math.sin(time * 7 + u.id) * 2.5;
    drawRadialGlow(ctx, screenX, topY - 12 + bob, 16, 'rgba(255, 224, 72, 0.72)', 'rgba(255, 190, 20, 0.25)', 'rgba(255, 190, 20, 0)');
    ctx.fillStyle = '#ffe84d';
    ctx.strokeStyle = '#6b4200';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(screenX, topY - 12 + bob, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#6b4200';
    ctx.font = '900 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('$', screenX, topY - 9 + bob);
  } else if (u.endlessAffix === 'volatile') {
    const pulse = 0.65 + 0.35 * Math.sin(time * 13 + u.id);
    drawRadialGlow(ctx, screenX, screenY - 22 * s, 22 * s, `rgba(170, 255, 56, ${(0.38 * pulse).toFixed(2)})`, 'rgba(130, 220, 32, 0.14)', 'rgba(100, 180, 20, 0)');
  } else if (u.endlessAffix === 'swift') {
    ctx.strokeStyle = 'rgba(255, 78, 78, 0.78)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(screenX - u.facing * 12, screenY - 24 * s);
    ctx.lineTo(screenX - u.facing * 26, screenY - 24 * s);
    ctx.moveTo(screenX - u.facing * 8, screenY - 16 * s);
    ctx.lineTo(screenX - u.facing * 22, screenY - 16 * s);
    ctx.stroke();
  } else if (u.endlessAffix === 'armored') {
    ctx.fillStyle = '#9aa6b8';
    ctx.strokeStyle = '#1e2430';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(screenX, topY - 17);
    ctx.lineTo(screenX + 5.5, topY - 14.5);
    ctx.lineTo(screenX + 4.5, topY - 8.5);
    ctx.lineTo(screenX, topY - 5.5);
    ctx.lineTo(screenX - 4.5, topY - 8.5);
    ctx.lineTo(screenX - 5.5, topY - 14.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (u.endlessAffix === 'banner_bearer') {
    const wave = Math.sin(time * 6 + u.id) * 4;
    // Aura ring around feet
    ctx.strokeStyle = 'rgba(198, 118, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(screenX, screenY, 34 * s, 10 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Banner pole + fluttering skull pennant
    const px = screenX - u.facing * 6;
    const pyTop = topY - 34;
    ctx.strokeStyle = '#3b2c44';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(px, screenY - 14 * s);
    ctx.lineTo(px, pyTop);
    ctx.stroke();
    ctx.fillStyle = '#7e2bbd';
    ctx.strokeStyle = '#f2ccff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px, pyTop + 2);
    ctx.lineTo(px - u.facing * (20 + wave * 0.4), pyTop + 7 + wave * 0.5);
    ctx.lineTo(px - u.facing * 16, pyTop + 18 + wave * 0.3);
    ctx.lineTo(px, pyTop + 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  if (u.isGhostAlly) {
    drawRadialGlow(ctx, screenX, screenY - 28 * s, 30 * s, 'rgba(205, 130, 255, 0.34)', 'rgba(130, 82, 235, 0.12)', 'rgba(100, 60, 200, 0)');
  }

  // AUTHENTIC CRISP STICK WAR: LEGACY HEALTH BAR (lime green allies, bright red enemies!)
  const showBar =
    u.hp < u.maxHp ||
    u.isUserControlled ||
    u.endlessAffix === 'treasure' ||
    u.endlessAffix === 'armored' ||
    u.endlessAffix === 'banner_bearer' ||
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
    ctx.fillStyle = u.endlessAffix === 'treasure' ? '#ffe03b' : u.isGhostAlly ? '#c47dff' : u.team === 'player' ? '#58e324' : '#f02424';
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
