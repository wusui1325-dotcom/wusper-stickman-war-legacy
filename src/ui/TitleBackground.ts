import { ASSETS, getLoadedImage } from '../assets/AssetLoader';

// Click-triggered lightning state for Endless Deads backdrop
let endlessClickBoltWallMs = -99999;
let endlessClickBoltNormX = 0.55;
let lastEndlessRenderWallMs = 0;
let endlessClickListenerBound = false;

function ensureEndlessLightningListener(): void {
  if (endlessClickListenerBound || typeof window === 'undefined') return;
  endlessClickListenerBound = true;
  window.addEventListener(
    'pointerdown',
    (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastEndlessRenderWallMs < 300) {
        endlessClickBoltWallMs = now;
        const vw = Math.max(1, window.innerWidth);
        endlessClickBoltNormX = Math.max(0.12, Math.min(0.88, ev.clientX / vw));
      }
    },
    { passive: true }
  );
}

type BackdropZombieSpec = { url: string | undefined; scale: number; isRiser?: boolean; depth: number };
let cachedZombieSpecs: BackdropZombieSpec[] | null = null;
const cachedHordeIndicesByCount = new Map<number, number[]>();

function getEndlessBackdropZombieSpecs(): BackdropZombieSpec[] {
  if (cachedZombieSpecs) return cachedZombieSpecs;
  const extraSprites = ASSETS.unitSprites as Record<string, string | undefined>;
  cachedZombieSpecs = [
    { url: ASSETS.unitSprites.dead, scale: 1.0, depth: 0.94 },
    { url: ASSETS.unitSprites.riser_dead, scale: 0.80, isRiser: true, depth: 0.90 },
    { url: ASSETS.unitSprites.toxic_dead, scale: 1.05, depth: 0.95 },
    { url: ASSETS.unitSprites.pouncer_dead, scale: 1.00, depth: 0.92 },
    { url: ASSETS.unitSprites.spearton_dead, scale: 1.14, depth: 0.97 },
    { url: extraSprites.giant_dead, scale: 1.48, depth: 0.86 },
    { url: ASSETS.unitSprites.deadkai, scale: 1.18, depth: 0.98 },
    { url: ASSETS.unitSprites.giant_spearton_dead, scale: 1.54, depth: 0.88 },
  ].filter((spec) => Boolean(spec.url));
  return cachedZombieSpecs;
}

function getEndlessBackdropHordeIndices(zombieCount: number, specs: BackdropZombieSpec[]): number[] {
  let cached = cachedHordeIndicesByCount.get(zombieCount);
  if (cached) return cached;
  cached = Array.from({ length: zombieCount }, (_, idx) => idx).sort(
    (a, b) => specs[a % specs.length].depth - specs[b % specs.length].depth
  );
  cachedHordeIndicesByCount.set(zombieCount, cached);
  return cached;
}

// Exact quadratic Bezier evaluator for anchoring tents/props flush to curved hills
function evalQuadBezierY(u: number, y0: number, y1: number, y2: number): number {
  const clamped = Math.max(0, Math.min(1, u));
  const inv = 1 - clamped;
  return inv * inv * y0 + 2 * inv * clamped * y1 + clamped * clamped * y2;
}

// 1:1 Authentic Stick War: Legacy Title & Menu Backdrop
export function renderTitleBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  mode: 'title' | 'menu' | 'skins' | 'armory' | 'endless' = 'title'
): void {
  if (mode === 'armory') {
    renderArmoryCampBackdrop(ctx, w, h, t);
    return;
  }
  if (mode === 'endless') {
    renderEndlessDeadsBackdrop(ctx, w, h, t);
    return;
  }

  const horizonY = mode === 'skins' ? h * 0.21 : mode === 'title' ? h * 0.568 : h * 0.58;

  // Exact Stick War: Legacy Sky Gradient
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 24);
  if (mode === 'skins') {
    sky.addColorStop(0, '#7eb0fc');
    sky.addColorStop(0.58, '#a8ccff');
    sky.addColorStop(1, '#d5e8ff');
  } else {
    sky.addColorStop(0, '#276df5');
    sky.addColorStop(0.45, '#3562dc');
    sky.addColorStop(0.82, '#544e92');
    sky.addColorStop(1, '#6f5a7e');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizonY + 40);

  // Warm golden sun haze & subtle light rays
  const sunX = mode === 'skins' ? w * 0.78 : w * 0.74;
  const sunY = mode === 'skins' ? h * 0.08 : horizonY * 0.34;
  const hazeR = Math.max(w * 0.34, 240);
  const sunHaze = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, hazeR);
  if (mode === 'skins') {
    sunHaze.addColorStop(0, 'rgba(255, 250, 210, 0.55)');
    sunHaze.addColorStop(0.45, 'rgba(255, 236, 175, 0.2)');
    sunHaze.addColorStop(1, 'rgba(255, 236, 175, 0)');
  } else {
    sunHaze.addColorStop(0, 'rgba(255, 240, 175, 0.42)');
    sunHaze.addColorStop(0.35, 'rgba(255, 212, 130, 0.16)');
    sunHaze.addColorStop(1, 'rgba(255, 195, 110, 0)');
  }
  ctx.fillStyle = sunHaze;
  ctx.fillRect(0, 0, w, horizonY + 40);

  if (mode !== 'skins') {
    // Soft diagonal warm sunbeams over distant hills
    ctx.save();
    const rayGrad = ctx.createLinearGradient(sunX, sunY, sunX - w * 0.3, horizonY + 20);
    rayGrad.addColorStop(0, 'rgba(255, 235, 170, 0.11)');
    rayGrad.addColorStop(1, 'rgba(255, 220, 150, 0)');
    ctx.fillStyle = rayGrad;
    for (let r = 0; r < 3; r++) {
      const ang = 0.45 + r * 0.22 + Math.sin(t * 0.25 + r) * 0.03;
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.lineTo(sunX - Math.cos(ang) * w * 0.65, horizonY + 30);
      ctx.lineTo(sunX - Math.cos(ang + 0.12) * w * 0.65, horizonY + 30);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Drifting Pure-White Flat-Bottom Comic Clouds
  const clouds = [
    { x: 0.31, y: 0.088, sc: 1.32, spd: 5.5, color: '#ffffff' },
    { x: 0.96, y: 0.082, sc: 0.68, spd: 4.0, color: '#ffffff' },
    { x: 0.55, y: 0.435, sc: 0.56, spd: 7.5, color: '#f7f9ff' },
    { x: 0.975, y: 0.495, sc: 0.82, spd: 6.2, color: '#a8acc8' },
  ];
  for (let i = 0; i < clouds.length; i++) {
    const c = clouds[i];
    const cx = (((c.x * w + t * c.spd) % (w + 380)) + (w + 380)) % (w + 380) - 190;
    const cy = c.y * h;
    if (mode === 'skins' && cy > horizonY - 10) continue;
    drawCloud(ctx, cx, cy, c.sc * Math.max(0.6, Math.min(1.25, w / 1280)), c.color);
  }

  // Distant Parallax Green-Blue Atmospheric Hills (Title, Menu & Skins)
  const driftFar = Math.sin(t * 0.12) * 14;
  const driftMid = Math.sin(t * 0.16 + 1.1) * 20;
  if (mode === 'skins') {
    // Subtle distant green-blue hill range peeking behind the camp crest
    ctx.fillStyle = '#4e968c';
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 42);
    ctx.quadraticCurveTo(w * 0.24 + driftFar, horizonY - 46, w * 0.54 + driftFar * 0.5, horizonY - 12);
    ctx.quadraticCurveTo(w * 0.82 + driftFar, horizonY - 38, w, horizonY - 6);
    ctx.lineTo(w, horizonY + 50);
    ctx.closePath();
    ctx.fill();
  } else {
    // Far blue-green mountain ridge
    const farHillGrad = ctx.createLinearGradient(0, horizonY - 90, 0, horizonY + 25);
    farHillGrad.addColorStop(0, '#367c8a');
    farHillGrad.addColorStop(1, '#265c6b');
    ctx.fillStyle = farHillGrad;
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 30);
    ctx.quadraticCurveTo(w * 0.22 + driftFar, horizonY - 76, w * 0.48 + driftFar * 0.5, horizonY - 26);
    ctx.quadraticCurveTo(w * 0.76 + driftFar, horizonY - 88, w, horizonY - 20);
    ctx.lineTo(w, horizonY + 40);
    ctx.closePath();
    ctx.fill();

    // Mid green-teal rolling hill
    const midHillGrad = ctx.createLinearGradient(0, horizonY - 56, 0, horizonY + 24);
    midHillGrad.addColorStop(0, '#2a8f54');
    midHillGrad.addColorStop(1, '#1d693c');
    ctx.fillStyle = midHillGrad;
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 24);
    ctx.quadraticCurveTo(w * 0.30 + driftMid, horizonY - 44, w * 0.62 + driftMid * 0.4, horizonY - 12);
    ctx.quadraticCurveTo(w * 0.86 + driftMid, horizonY - 40, w, horizonY - 4);
    ctx.lineTo(w, horizonY + 40);
    ctx.closePath();
    ctx.fill();

    // Order camp silhouettes & waving banners on the menu hillside
    if (mode === 'menu') {
      const menuTents = [
        { u: 0.12, s: 0.54, flag: true },
        { u: 0.19, s: 0.66, flag: false },
        { u: 0.80, s: 0.62, flag: false },
        { u: 0.88, s: 0.52, flag: true },
      ];
      for (let i = 0; i < menuTents.length; i++) {
        const mt = menuTents[i];
        const tx = mt.u * w;
        const ty = evalQuadBezierY(mt.u, horizonY + 8, horizonY - 12, horizonY + 10) + 4;
        drawCampSmoke(ctx, tx + 26 * mt.s, ty - 6, t + i * 1.4, 0.48 * mt.s, false);
        drawShadedTent(ctx, tx, ty, mt.s, 0);
        if (mt.flag) {
          drawWavingBanner(ctx, tx + 38 * mt.s, ty + 2, 46 * mt.s, t + i * 0.9, '#19191b', '#f2c430');
        }
      }
    }
  }

  // Ground Hill Curve Parameters
  const y0 = mode === 'title' ? horizonY + 8 : horizonY + (mode === 'skins' ? 28 : 8);
  const y1 = mode === 'title' ? horizonY - 4 : horizonY - (mode === 'skins' ? 42 : 12);
  const y2 = mode === 'title' ? horizonY + 12 : horizonY + (mode === 'skins' ? 28 : 10);

  // Order Military Tents on Skins backdrop — anchored to EXACT hill curve Y so zero tents float or clip!
  if (mode === 'skins') {
    const tents = [
      { u: 0.08, s: 0.82, flag: true, smoke: false },
      { u: 0.61, s: 1.08, flag: true, smoke: true },
      { u: 0.86, s: 0.76, flag: false, smoke: true },
    ];
    for (let i = 0; i < tents.length; i++) {
      const tn = tents[i];
      const tx = tn.u * w;
      const curveY = evalQuadBezierY(tn.u, y0, y1, y2);
      // Anchor slightly below the hill ridge so the foreground hill cleanly overlaps the bottom hem
      const ty = curveY + 9;
      if (tn.smoke) {
        drawCampSmoke(ctx, tx + 40 * tn.s, ty - 6, t + i * 1.7, 0.7 * tn.s, false);
      }
      drawShadedTent(ctx, tx, ty, tn.s, 0);
      if (tn.flag) {
        drawWavingBanner(ctx, tx - 46 * tn.s, ty + 2, 62 * tn.s, t + i * 1.1, '#1a1b1f', '#f4c72f');
      }
    }
  }

  // Foreground Emerald Grass Plane
  const grass = ctx.createLinearGradient(0, horizonY - 22, 0, h);
  if (mode === 'skins') {
    grass.addColorStop(0, '#18b552');
    grass.addColorStop(0.5, '#109c44');
    grass.addColorStop(1, '#087d33');
  } else {
    grass.addColorStop(0, '#2a801c');
    grass.addColorStop(0.55, '#1d6114');
    grass.addColorStop(1, '#13440c');
  }
  ctx.fillStyle = grass;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, y0);
  ctx.quadraticCurveTo(w * (mode === 'title' ? 0.52 : 0.5), y1, w, y2);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Sunlit rim highlight + Crisp Grass-Blade Horizon Crest tracing exact hill curve!
  const bladeColor = mode === 'skins' ? '#18b552' : '#2a801c';
  const rimColor = mode === 'skins' ? 'rgba(130, 245, 145, 0.34)' : 'rgba(135, 224, 96, 0.28)';
  ctx.save();
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, y0);
  ctx.quadraticCurveTo(w * (mode === 'title' ? 0.52 : 0.5), y1, w, y2);
  ctx.stroke();

  ctx.fillStyle = bladeColor;
  const bladeStep = 20;
  ctx.beginPath();
  ctx.moveTo(0, y0 + 5);
  for (let gx = 0; gx <= w + bladeStep; gx += bladeStep) {
    const u = gx / Math.max(1, w);
    const cy = evalQuadBezierY(u, y0, y1, y2);
    const bh = 6 + ((Math.abs(Math.round(gx * 0.7)) * 13) % 8);
    const sway = Math.sin(t * 1.6 + gx * 0.03) * 1.6;
    ctx.lineTo(gx, cy + 2);
    ctx.lineTo(gx + 5 + sway, cy - bh);
    ctx.lineTo(gx + 10, cy + 2);
  }
  ctx.lineTo(w, y2 + 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Official Giant Spearton & Archidon Hero Cutout on Title Screen
  if (mode === 'title') {
    const heroImg = getLoadedImage(ASSETS.ui.titleHeroes);
    if (heroImg) {
      const breathe = 1 + Math.sin(t * 1.8) * 0.006;
      const isPortrait = h > w * 1.05;
      const targetH = isPortrait ? Math.min(h * 0.54, w * 0.94) : h * 0.945;
      const aspect = heroImg.naturalWidth / heroImg.naturalHeight;
      const dw = targetH * aspect * breathe;
      const dh = targetH * breathe;
      const dx = isPortrait ? -dw * 0.08 : Math.min(w * 0.015, 24);
      const dy = h - dh + 4;
      ctx.drawImage(heroImg, dx, dy, dw, dh);
    }
  }
}

// 1:1 Official Stick War: Legacy Night-Camp Armory Backdrop
function renderArmoryCampBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number
): void {
  const horizonY = h * 0.42;

  // Deep midnight-blue twilight sky
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 34);
  sky.addColorStop(0, '#03172b');
  sky.addColorStop(0.52, '#0a3352');
  sky.addColorStop(1, '#134b70');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizonY + 42);

  // Twinkling night starfield (batched into 3 alpha buckets to minimize draw calls)
  const starBuckets: Array<{ alpha: string; pts: Array<[number, number, number]> }> = [
    { alpha: 'rgba(232, 244, 255, 0.36)', pts: [] },
    { alpha: 'rgba(232, 244, 255, 0.62)', pts: [] },
    { alpha: 'rgba(232, 244, 255, 0.88)', pts: [] },
  ];
  const starMaxY = Math.max(40, horizonY * 0.78);
  for (let i = 0; i < 58; i++) {
    const sx = (((i * 197 + 41) % 1000) / 1000) * w;
    const sy = (((i * 89 + 17) % 1000) / 1000) * starMaxY;
    const twinkle = 0.45 + 0.55 * Math.sin(t * (1.8 + (i % 5) * 0.45) + i * 2.1);
    const r = i % 7 === 0 ? 1.8 : 1.1;
    const bucketIdx = twinkle < 0.62 ? 0 : twinkle < 0.84 ? 1 : 2;
    starBuckets[bucketIdx].pts.push([sx, sy, r]);
  }
  for (let b = 0; b < 3; b++) {
    const pts = starBuckets[b].pts;
    if (pts.length === 0) continue;
    ctx.fillStyle = starBuckets[b].alpha;
    ctx.beginPath();
    for (let j = 0; j < pts.length; j++) {
      const [sx, sy, r] = pts[j];
      ctx.moveTo(sx + r, sy);
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  // Luminous moonlight casting cool glow on the night camp
  const moonX = w * 0.80;
  const moonY = h * 0.14;
  const moonR = Math.min(w, h) * 0.055;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, moonR * 0.25, moonX, moonY, moonR * 3.8);
  moonGlow.addColorStop(0, 'rgba(218, 240, 255, 0.42)');
  moonGlow.addColorStop(0.45, 'rgba(155, 205, 245, 0.14)');
  moonGlow.addColorStop(1, 'rgba(120, 180, 230, 0)');
  ctx.fillStyle = moonGlow;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR * 3.8, 0, Math.PI * 2);
  ctx.fill();

  const moonImg = getLoadedImage(ASSETS.battle.moonFull);
  if (moonImg) {
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.drawImage(moonImg, moonX - moonR, moonY - moonR, moonR * 2, moonR * 2);
    ctx.restore();
  } else {
    ctx.fillStyle = '#e8f3ff';
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant earthy-brown rolling ridge behind Order camp
  const ridgeGrad = ctx.createLinearGradient(0, horizonY - 90, 0, horizonY + 40);
  ridgeGrad.addColorStop(0, '#5a452d');
  ridgeGrad.addColorStop(1, '#3d2d1b');
  ctx.fillStyle = ridgeGrad;
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 40);
  ctx.quadraticCurveTo(w * 0.28, horizonY - 95, w * 0.56, horizonY - 40);
  ctx.quadraticCurveTo(w * 0.82, horizonY - 12, w, horizonY - 35);
  ctx.lineTo(w, horizonY + 60);
  ctx.closePath();
  ctx.fill();

  // Subtle moonlight rim along ridge crest
  ctx.strokeStyle = 'rgba(175, 220, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 40);
  ctx.quadraticCurveTo(w * 0.28, horizonY - 95, w * 0.56, horizonY - 40);
  ctx.quadraticCurveTo(w * 0.82, horizonY - 12, w, horizonY - 35);
  ctx.stroke();

  // Campfire flickering glow & rising firelit smoke plumes
  const fires = [w * 0.30, w * 0.42];
  const fireFlicker = 0.84 + 0.16 * Math.sin(t * 14.5) * Math.cos(t * 9.3);

  for (let i = 0; i < fires.length; i++) {
    const fx = fires[i];
    const fy = horizonY + 6;
    const fPulse = 0.85 + 0.15 * Math.sin(t * 13 + i * 2.4);

    // Warm radial campfire light cast over surrounding camp & tents
    const lightR = 135 * fPulse;
    const warmLight = ctx.createRadialGradient(fx, fy - 12, 8, fx, fy - 12, lightR);
    warmLight.addColorStop(0, 'rgba(255, 178, 42, 0.42)');
    warmLight.addColorStop(0.5, 'rgba(255, 118, 20, 0.16)');
    warmLight.addColorStop(1, 'rgba(255, 90, 10, 0)');
    ctx.fillStyle = warmLight;
    ctx.beginPath();
    ctx.arc(fx, fy - 12, lightR, 0, Math.PI * 2);
    ctx.fill();

    // Rising firelit smoke plumes
    drawCampSmoke(ctx, fx, fy - 18, t + i * 0.9, 1.0, true);
  }

  // Order Military Tents with 2-tone shading, firelight cast & glowing doorways
  const tents = [
    { x: w * 0.24, s: 1.05, fireSide: 1 },
    { x: w * 0.36, s: 0.92, fireSide: -1 },
    { x: w * 0.48, s: 1.08, fireSide: -1 },
    { x: w * 0.94, s: 1.02, fireSide: 0 },
  ];
  for (let i = 0; i < tents.length; i++) {
    const tn = tents[i];
    const ty = horizonY + 14;
    drawShadedTent(ctx, tn.x, ty, tn.s, tn.fireSide * fireFlicker);
    if (i === 0 || i === 2) {
      drawWavingBanner(ctx, tn.x - 52 * tn.s, ty + 2, 64 * tn.s, t + i, '#18181c', '#f5cb2f');
    }
  }

  // Flickering Multi-Layer Campfire Flames + Logs + Rising Embers
  for (let i = 0; i < fires.length; i++) {
    drawCampfireFlames(ctx, fires[i], horizonY + 11, t + i * 1.9, 1.0);
  }

  // Bidirectional Articulated Stickman Camp Patrols walking both directions along the camp ridge!
  const patrols = [
    { base: 0.18, speed: 24, dir: 1 as const, weapon: 'spear' as const, phase: 0.2, scale: 0.92 },
    { base: 0.62, speed: 20, dir: -1 as const, weapon: 'sword' as const, phase: 1.8, scale: 0.88 },
    { base: 0.42, speed: 28, dir: 1 as const, weapon: 'spear' as const, phase: 3.1, scale: 0.96 },
    { base: 0.78, speed: 18, dir: -1 as const, weapon: 'shield' as const, phase: 4.5, scale: 0.86 },
  ];
  const patrolSpan = Math.max(260, w * 0.76);
  for (let i = 0; i < patrols.length; i++) {
    const pt = patrols[i];
    const raw = (pt.base * patrolSpan + pt.dir * t * pt.speed) % patrolSpan;
    const px = ((raw + patrolSpan) % patrolSpan) + w * 0.12;
    const u = px / Math.max(1, w);
    const py = evalQuadBezierY(u, horizonY + 16, horizonY - 14, horizonY + 24) - 2;
    drawArticulatedCampPatrol(ctx, px, py, pt.dir, pt.scale, t * 7.2 + pt.phase, pt.weapon);
  }

  // Vivid Emerald-Green Foreground Grass Plane
  const grass = ctx.createLinearGradient(0, horizonY - 12, 0, h);
  grass.addColorStop(0, '#18d41c');
  grass.addColorStop(0.45, '#12c416');
  grass.addColorStop(1, '#0aa80e');
  ctx.fillStyle = grass;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, horizonY + 18);
  ctx.quadraticCurveTo(w * 0.45, horizonY - 14, w, horizonY + 26);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Warm firelight wash spilling softly onto grass below campfires
  for (let i = 0; i < fires.length; i++) {
    const fx = fires[i];
    const groundGlow = ctx.createRadialGradient(fx, horizonY + 22, 4, fx, horizonY + 24, 90);
    groundGlow.addColorStop(0, `rgba(255, 175, 40, ${(0.22 * fireFlicker).toFixed(3)})`);
    groundGlow.addColorStop(1, 'rgba(255, 140, 20, 0)');
    ctx.fillStyle = groundGlow;
    ctx.beginPath();
    ctx.ellipse(fx, horizonY + 24, 90, 22, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lighter green contour band curving across mid-ground hill
  ctx.fillStyle = 'rgba(10, 150, 14, 0.35)';
  ctx.beginPath();
  ctx.ellipse(w * 0.16, horizonY + 58, w * 0.24, 24, -0.05, 0, Math.PI * 2);
  ctx.fill();

  // Official SW:L Armory foreground grass tufts framing the bottom edge
  ctx.fillStyle = '#096e0c';
  for (let gx = 0; gx < w + 30; gx += 26) {
    const bh = 16 + ((gx * 13) % 14);
    ctx.beginPath();
    ctx.moveTo(gx - 9, h);
    ctx.lineTo(gx + Math.sin(t * 1.4 + gx * 0.04) * 3, h - bh);
    ctx.lineTo(gx + 9, h);
    ctx.closePath();
    ctx.fill();
  }
}

// 1:1 Official Endless Deads Menu Backdrop (Moonlit ragged spruce + detailed multi-variant Dead horde + fog + diagonal rain + periodic & click-triggered lightning!)
function renderEndlessDeadsBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number
): void {
  ensureEndlessLightningListener();
  const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
  lastEndlessRenderWallMs = nowMs;

  // Periodic distant lightning + interactive click-triggered lightning!
  const cycle = t % 9.4;
  let flash = 0;
  let boltNormX = 0.28 + ((Math.floor(t / 9.4) * 37) % 50) / 100;
  let boltSeed = Math.floor(t / 9.4) * 13.7;
  if (cycle < 0.16) {
    flash = Math.sin((cycle / 0.16) * Math.PI) * 0.85;
  } else if (cycle > 0.24 && cycle < 0.42) {
    flash = Math.sin(((cycle - 0.24) / 0.18) * Math.PI) * 0.52;
  }

  const clickAgeSec = (nowMs - endlessClickBoltWallMs) / 1000;
  if (clickAgeSec >= 0 && clickAgeSec < 0.55) {
    const clickFlash =
      clickAgeSec < 0.14
        ? Math.sin((clickAgeSec / 0.14) * Math.PI) * 0.96
        : clickAgeSec > 0.2 && clickAgeSec < 0.42
        ? Math.sin(((clickAgeSec - 0.2) / 0.22) * Math.PI) * 0.62
        : 0;
    if (clickFlash > flash) {
      flash = clickFlash;
      boltNormX = endlessClickBoltNormX;
      boltSeed = Math.floor(endlessClickBoltWallMs * 0.01);
    }
  }

  // Stormy slate-navy sky
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#4a5564');
  sky.addColorStop(0.42, '#3a4859');
  sky.addColorStop(0.75, '#213042');
  sky.addColorStop(1, '#10161c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Sky flash glow from lightning
  if (flash > 0.02) {
    const flGrad = ctx.createRadialGradient(w * boltNormX, h * 0.18, 20, w * boltNormX, h * 0.25, w * 0.85);
    flGrad.addColorStop(0, `rgba(218, 240, 255, ${(flash * 0.62).toFixed(3)})`);
    flGrad.addColorStop(0.55, `rgba(148, 196, 238, ${(flash * 0.28).toFixed(3)})`);
    flGrad.addColorStop(1, 'rgba(95, 140, 195, 0)');
    ctx.fillStyle = flGrad;
    ctx.fillRect(0, 0, w, h);
  }

  // Giant pale full moon (official moon_full.png!) peeking over dark pine treeline
  const moonX = w * 0.61;
  const moonY = h * 0.63;
  const moonR = Math.min(w, h) * 0.22;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, moonR * 0.35, moonX, moonY, moonR * 2.1);
  moonGlow.addColorStop(0, 'rgba(225, 242, 255, 0.46)');
  moonGlow.addColorStop(0.55, 'rgba(170, 210, 235, 0.14)');
  moonGlow.addColorStop(1, 'rgba(140, 185, 220, 0)');
  ctx.fillStyle = moonGlow;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR * 2.1, 0, Math.PI * 2);
  ctx.fill();

  const moonImg = getLoadedImage(ASSETS.battle.moonFull);
  if (moonImg) {
    ctx.save();
    ctx.globalAlpha = 0.93;
    ctx.drawImage(moonImg, moonX - moonR, moonY - moonR, moonR * 2, moonR * 2);
    ctx.restore();
  } else {
    ctx.fillStyle = '#e4ecf5';
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Drifting brooding storm clouds passing across the moon
  for (let i = 0; i < 5; i++) {
    const cx = (((i * 0.24 * w + t * (9 + i * 2.2)) % (w + 420)) + (w + 420)) % (w + 420) - 210;
    const cy = h * (0.14 + (i % 3) * 0.16);
    const sc = (0.9 + (i % 3) * 0.36) * Math.max(0.65, w / 1280);
    const cloudAlpha = 0.34 + flash * 0.22;
    drawCloud(ctx, cx, cy, sc, `rgba(28, 38, 52, ${cloudAlpha.toFixed(3)})`);
  }

  // Forked lightning bolt flashing down behind the far spruce forest
  if (flash > 0.14) {
    drawForkedLightning(ctx, w * boltNormX, 0, h * 0.72, boltSeed, flash);
  }

  // Layered ragged spruce / conifer forest silhouettes (authentic jagged boughs!)
  drawRaggedSpruceRidge(ctx, w, h, h * 0.78, 17, h * 0.42, 0.7, flash > 0.2 ? '#364b64' : '#28394e');
  drawRaggedSpruceRidge(ctx, w, h, h * 0.85, 22, h * 0.46, 2.3, flash > 0.2 ? '#1c2b3a' : '#131f2b');

  // Rolling ground fog behind the Dead horde
  for (let f = 0; f < 3; f++) {
    const fx = (((f * w * 0.45 + t * (16 + f * 6)) % (w + 480)) + (w + 480)) % (w + 480) - 240;
    const fy = h * (0.64 + f * 0.08);
    const fogGrad = ctx.createRadialGradient(fx, fy, 10, fx, fy, 260);
    fogGrad.addColorStop(0, `rgba(190, 215, 232, ${(0.14 + flash * 0.08).toFixed(3)})`);
    fogGrad.addColorStop(1, 'rgba(170, 200, 220, 0)');
    ctx.fillStyle = fogGrad;
    ctx.beginPath();
    ctx.ellipse(fx, fy, 270, 62, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Official Stick War: Legacy Endless Deads Zombie Horde along bottom edge (cached across frames!)
  const zombieSprites = getEndlessBackdropZombieSpecs();
  const zombieCount = Math.max(8, Math.floor(w / 140));
  const hordeIndices = getEndlessBackdropHordeIndices(zombieCount, zombieSprites);
  for (let idx = 0; idx < hordeIndices.length; idx++) {
    const i = hordeIndices[idx];
    const spec = zombieSprites[i % zombieSprites.length];
    if (!spec.url) continue;
    const zImg = getLoadedImage(spec.url);
    if (!zImg) continue;
    const phase = i * 1.73 + (i % 3) * 0.65;
    const isGiant = spec.scale >= 1.4;
    const zx = (i + 0.5) * (w / zombieCount) + Math.sin(i * 2.9) * 18;
    const driftFreq = isGiant ? 0.42 : spec.isRiser ? 0.35 : 0.68 + (i % 4) * 0.08;
    const driftX = spec.isRiser ? 0 : Math.sin(t * driftFreq + phase) * (isGiant ? 1.6 : 2.6);
    const breatheFreq = isGiant ? 1.15 : spec.isRiser ? 1.5 : 1.75 + (i % 3) * 0.22;
    const breathe = Math.sin(t * breatheFreq + phase * 1.3);
    const scaleY = 1 + breathe * (isGiant ? 0.022 : 0.028);
    const scaleX = 1 - breathe * (isGiant ? 0.008 : 0.012);
    const tilt = spec.isRiser
      ? breathe * 0.015
      : Math.sin(t * (driftFreq * 0.85) + phase + 0.9) * (isGiant ? 0.014 : 0.024);

    const baseH = Math.min(h * 0.34, 210) * spec.scale;
    const drawW = baseH * (zImg.naturalWidth / Math.max(1, zImg.naturalHeight));
    const drawH = baseH;
    const facing = i % 3 === 0 ? -1 : 1;
    const groundOffset = spec.isRiser ? 6 : isGiant ? 20 : 15;

    ctx.save();
    ctx.globalAlpha = (isGiant ? 0.80 : 0.87) + flash * 0.13;
    ctx.translate(zx + driftX, h + groundOffset);
    ctx.rotate(tilt);
    ctx.scale(facing * scaleX, scaleY);
    ctx.drawImage(zImg, -drawW * 0.5, -drawH, drawW, drawH);
    ctx.restore();
  }

  // Drifting high atmospheric mist veil
  const mist = ctx.createLinearGradient(0, h * 0.18, 0, h * 0.68);
  mist.addColorStop(0, 'rgba(180, 198, 215, 0.14)');
  mist.addColorStop(1, 'rgba(180, 198, 215, 0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, w, h * 0.68);

  // Diagonal midnight rain streaks (2 depth layers)
  ctx.save();
  for (let layer = 0; layer < 2; layer++) {
    const count = layer === 0 ? 28 : 40;
    const speedY = layer === 0 ? 310 : 470;
    const speedX = layer === 0 ? 115 : 175;
    const len = layer === 0 ? 14 : 21;
    ctx.strokeStyle =
      layer === 0
        ? `rgba(180, 214, 232, ${(0.22 + flash * 0.14).toFixed(3)})`
        : `rgba(205, 235, 248, ${(0.34 + flash * 0.2).toFixed(3)})`;
    ctx.lineWidth = layer === 0 ? 1.1 : 1.7;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const rx = (((i * 137 + layer * 53 - t * speedX) % (w + 90)) + (w + 90)) % (w + 90) - 45;
      const ry = (i * 91 + layer * 41 + t * speedY) % (h + 40) - 20;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - len * 0.34, ry + len);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawRaggedSpruceRidge(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseY: number,
  count: number,
  maxH: number,
  seed: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, baseY);
  const step = w / count;
  for (let i = 0; i <= count; i++) {
    const tx = i * step;
    const th = maxH * (0.48 + 0.52 * Math.abs(Math.sin(i * 1.73 + seed)));
    const halfW = step * 0.58;
    // Stepped ragged pine boughs climbing up the left, peak, then down the right
    ctx.lineTo(tx - halfW, baseY);
    ctx.lineTo(tx - halfW * 0.62, baseY - th * 0.34);
    ctx.lineTo(tx - halfW * 0.78, baseY - th * 0.30);
    ctx.lineTo(tx - halfW * 0.36, baseY - th * 0.68);
    ctx.lineTo(tx - halfW * 0.50, baseY - th * 0.64);
    ctx.lineTo(tx, baseY - th);
    ctx.lineTo(tx + halfW * 0.50, baseY - th * 0.64);
    ctx.lineTo(tx + halfW * 0.36, baseY - th * 0.68);
    ctx.lineTo(tx + halfW * 0.78, baseY - th * 0.30);
    ctx.lineTo(tx + halfW * 0.62, baseY - th * 0.34);
    ctx.lineTo(tx + halfW, baseY);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

function drawForkedLightning(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  endY: number,
  seed: number,
  intensity: number
): void {
  ctx.save();
  const segments = 9;
  const pts: Array<{ x: number; y: number }> = [{ x: startX, y: startY }];
  let cx = startX;
  for (let i = 1; i <= segments; i++) {
    const jitter = Math.sin(seed * 3.1 + i * 7.4) * 34 + Math.cos(seed + i * 11.3) * 18;
    cx += jitter * 0.55;
    pts.push({ x: cx, y: startY + ((endY - startY) * i) / segments });
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer blue-cyan glow
  ctx.strokeStyle = `rgba(145, 215, 255, ${(intensity * 0.75).toFixed(3)})`;
  ctx.lineWidth = 7;
  ctx.beginPath();
  pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();

  // Inner brilliant white core
  ctx.strokeStyle = `rgba(255, 255, 255, ${Math.min(1, intensity * 1.1).toFixed(3)})`;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Secondary forked branches
  ctx.lineWidth = 1.8;
  for (let b = 2; b <= 6; b += 2) {
    const origin = pts[b];
    const dir = b % 4 === 0 ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    ctx.lineTo(origin.x + dir * 28, origin.y + 34);
    ctx.lineTo(origin.x + dir * 48, origin.y + 74);
    ctx.stroke();
  }
  ctx.restore();
}

function drawShadedTent(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  fireLightSide: number // -1 left lit, 0 none, +1 right lit (scaled by flicker)
): void {
  const halfW = 54 * s;
  const peakH = 82 * s;

  ctx.save();
  // Soft base grounding shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
  ctx.beginPath();
  ctx.ellipse(x, y + 1, halfW * 1.06, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Guy ropes
  ctx.strokeStyle = 'rgba(40, 34, 24, 0.65)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(x - halfW * 0.7, y - peakH * 0.3);
  ctx.lineTo(x - halfW * 1.18, y + 2);
  ctx.moveTo(x + halfW * 0.7, y - peakH * 0.3);
  ctx.lineTo(x + halfW * 1.18, y + 2);
  ctx.stroke();

  // Left lit olive-canvas face
  ctx.fillStyle = '#687964';
  ctx.beginPath();
  ctx.moveTo(x - halfW, y);
  ctx.lineTo(x, y - peakH);
  ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();

  // Right shaded olive-canvas face
  ctx.fillStyle = '#4a5a48';
  ctx.beginPath();
  ctx.moveTo(x, y - peakH);
  ctx.lineTo(x + halfW, y);
  ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();

  // Dynamic campfire warm orange wash on the side facing the fire!
  if (Math.abs(fireLightSide) > 0.05) {
    const strength = Math.min(1, Math.abs(fireLightSide));
    const glowDir = fireLightSide > 0 ? 1 : -1;
    ctx.fillStyle = `rgba(255, 148, 30, ${(0.34 * strength).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(x, y - peakH);
    ctx.lineTo(x + glowDir * halfW, y);
    ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
  }

  // Tent outline & peak finial pole
  ctx.strokeStyle = '#252d24';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - halfW, y);
  ctx.lineTo(x, y - peakH);
  ctx.lineTo(x + halfW, y);
  ctx.stroke();
  ctx.strokeStyle = '#3b2814';
  ctx.lineWidth = 2.4 * s;
  ctx.beginPath();
  ctx.moveTo(x, y - peakH);
  ctx.lineTo(x, y - peakH - 9 * s);
  ctx.stroke();

  // Warm glowing golden triangular doorway with inner lantern core
  ctx.fillStyle = '#f5ca22';
  ctx.beginPath();
  ctx.moveTo(x - 15 * s, y);
  ctx.lineTo(x, y - 40 * s);
  ctx.lineTo(x + 15 * s, y);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fff082';
  ctx.beginPath();
  ctx.moveTo(x - 7 * s, y);
  ctx.lineTo(x, y - 24 * s);
  ctx.lineTo(x + 7 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWavingBanner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  poleH: number,
  t: number,
  primary: string,
  accent: string
): void {
  ctx.save();
  // Wooden banner standard
  ctx.strokeStyle = '#3b2714';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - poleH);
  ctx.stroke();
  // Golden spear finial
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(x, y - poleH - 2, 3, 0, Math.PI * 2);
  ctx.fill();

  // Animated sinusoidal forked cloth pennant
  const topY = y - poleH + 3;
  const flagW = poleH * 0.56;
  const flagH = poleH * 0.27;
  const w1 = Math.sin(t * 4.4) * 3.5;
  const w2 = Math.sin(t * 4.4 - 1.4) * 5.2;

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(x, topY);
  ctx.quadraticCurveTo(x + flagW * 0.5, topY + w1, x + flagW, topY + w2);
  ctx.lineTo(x + flagW * 0.78, topY + flagH * 0.5 + w2 * 0.8);
  ctx.lineTo(x + flagW, topY + flagH + w2);
  ctx.quadraticCurveTo(x + flagW * 0.5, topY + flagH + w1, x, topY + flagH);
  ctx.closePath();
  ctx.fill();

  // Golden stripe emblem
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x + 2, topY + flagH * 0.5);
  ctx.quadraticCurveTo(x + flagW * 0.45, topY + flagH * 0.5 + w1, x + flagW * 0.72, topY + flagH * 0.5 + w2 * 0.75);
  ctx.stroke();
  ctx.restore();
}

function drawCampSmoke(
  ctx: CanvasRenderingContext2D,
  fx: number,
  fy: number,
  t: number,
  scale: number,
  firelit: boolean
): void {
  for (let p = 0; p < 5; p++) {
    const phase = (t * 0.42 + p * 0.2) % 1;
    const px = fx + Math.sin(phase * 5.2 + p) * 14 * scale + phase * 20 * scale;
    const py = fy - phase * 135 * scale;
    const r = (11 + phase * 22) * scale;
    ctx.fillStyle = firelit
      ? `rgba(60, 62, 60, ${(0.68 * (1 - phase * 0.68)).toFixed(3)})`
      : `rgba(220, 228, 232, ${(0.34 * (1 - phase * 0.78)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
    if (firelit && p < 3) {
      ctx.fillStyle = `rgba(255, 206, 36, ${(0.78 * (1 - phase)).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(px, py + r * 0.36, r * 0.62, r * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawCampfireFlames(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  scale: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Crossed charred campfire logs
  ctx.strokeStyle = '#2d1a0d';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-14, 3);
  ctx.lineTo(13, -3);
  ctx.moveTo(14, 3);
  ctx.lineTo(-13, -3);
  ctx.stroke();

  // Outer crimson-orange flame tongues
  const sway1 = Math.sin(t * 11.5) * 4;
  const h1 = 26 + Math.sin(t * 15.2) * 5;
  ctx.fillStyle = '#e83e0c';
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.quadraticCurveTo(-11, -h1 * 0.55, sway1, -h1);
  ctx.quadraticCurveTo(11, -h1 * 0.55, 12, 0);
  ctx.closePath();
  ctx.fill();

  // Mid bright orange flame
  const sway2 = Math.cos(t * 14.3) * 3;
  const h2 = 20 + Math.cos(t * 17.8) * 4;
  ctx.fillStyle = '#ff9914';
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.quadraticCurveTo(-7, -h2 * 0.55, sway2, -h2);
  ctx.quadraticCurveTo(7, -h2 * 0.55, 8, 0);
  ctx.closePath();
  ctx.fill();

  // Inner incandescent white-yellow core
  const h3 = 11 + Math.sin(t * 21.1) * 2.5;
  ctx.fillStyle = '#fff5a6';
  ctx.beginPath();
  ctx.moveTo(-4.5, 0);
  ctx.quadraticCurveTo(-3.5, -h3 * 0.6, sway2 * 0.4, -h3);
  ctx.quadraticCurveTo(3.5, -h3 * 0.6, 4.5, 0);
  ctx.closePath();
  ctx.fill();

  // Rising glowing fire sparks
  for (let s = 0; s < 4; s++) {
    const sp = (t * 0.9 + s * 0.25) % 1;
    const sx = Math.sin(sp * 7 + s * 2.3) * 11;
    const sy = -10 - sp * 46;
    ctx.fillStyle = `rgba(255, 224, 92, ${(1 - sp).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 1.6 * (1 - sp * 0.4), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function solveCampLegKnee(
  hipX: number,
  hipY: number,
  footX: number,
  footY: number,
  upperLen: number,
  lowerLen: number
): [number, number] {
  const dx = footX - hipX;
  const dy = footY - hipY;
  const dist = Math.max(0.5, Math.min(upperLen + lowerLen - 0.1, Math.hypot(dx, dy)));
  const baseAngle = Math.atan2(dy, dx);
  const cosA = (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist);
  const kneeOffset = Math.acos(Math.max(-1, Math.min(1, cosA)));
  // Bend forward (+X facing right)
  const kneeAngle = baseAngle - kneeOffset;
  return [hipX + Math.cos(kneeAngle) * upperLen, hipY + Math.sin(kneeAngle) * upperLen];
}

function drawArticulatedCampPatrol(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: 1 | -1,
  scale: number,
  walkPhase: number,
  weapon: 'spear' | 'sword' | 'shield'
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * scale, scale);

  const stride = Math.sin(walkPhase);
  const liftA = Math.max(0, Math.cos(walkPhase));
  const liftB = Math.max(0, -Math.cos(walkPhase));

  // Ground contact bob tied cleanly to double-frequency walk stride
  const bob = (1 - Math.abs(stride)) * 1.4;
  const hipX = 0;
  const hipY = -14.2 + bob;
  const leanX = weapon === 'sword' ? 3.2 : 1.9;
  const shoulderX = hipX + leanX;
  const shoulderY = hipY - 12.2;

  // Grounded stance foot kisses y = 0; swinging foot lifts smoothly off turf
  const footAX = stride * 7.8;
  const footAY = -liftA * 2.6;
  const footBX = -stride * 7.8;
  const footBY = -liftB * 2.6;
  const [kneeAX, kneeAY] = solveCampLegKnee(hipX, hipY, footAX, footAY, 8.2, 8.0);
  const [kneeBX, kneeBY] = solveCampLegKnee(hipX, hipY, footBX, footBY, 8.2, 8.0);

  // Soft ground contact shadow anchored directly beneath feet
  ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
  ctx.beginPath();
  ctx.ellipse(0.8, 1.2, 10.5, 2.9, 0, 0, Math.PI * 2);
  ctx.fill();

  const bodyCol = '#141210';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Far arm (counterbalance or shield brace) behind torso
  ctx.strokeStyle = bodyCol;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY + 1);
  if (weapon === 'sword') {
    const baElbowX = shoulderX - 3.6 - stride * 2.2;
    const baElbowY = shoulderY + 5.2;
    ctx.lineTo(baElbowX, baElbowY);
    ctx.lineTo(baElbowX - 2.6 - stride * 1.8, baElbowY + 4.4);
  } else {
    ctx.lineTo(shoulderX - 3.2 - stride * 2.4, shoulderY + 5.8);
    ctx.lineTo(shoulderX - 1.4 - stride * 3.8, shoulderY + 10.2);
  }
  ctx.stroke();

  // Back leg (2-bone bent knee + grounded boot)
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(kneeBX, kneeBY);
  ctx.lineTo(footBX, footBY);
  ctx.stroke();
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(footBX - 0.8, footBY);
  ctx.lineTo(footBX + 2.8, footBY + (liftB > 0.15 ? 0.8 : 0));
  ctx.stroke();

  // Torso (slightly curved athletic march posture)
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.quadraticCurveTo(hipX + leanX * 0.35, hipY - 6.5, shoulderX, shoulderY);
  ctx.stroke();

  // Front leg (2-bone bent knee + grounded boot)
  ctx.lineWidth = 3.3;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(kneeAX, kneeAY);
  ctx.lineTo(footAX, footAY);
  ctx.stroke();
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(footAX - 0.8, footAY);
  ctx.lineTo(footAX + 2.9, footAY + (liftA > 0.15 ? 0.8 : 0));
  ctx.stroke();

  // Head + neck
  const headX = shoulderX + 1.1;
  const headY = shoulderY - 5.2;
  ctx.fillStyle = bodyCol;
  ctx.beginPath();
  ctx.arc(headX, headY, 4.9, 0, Math.PI * 2);
  ctx.fill();

  // Archetype helmets & flowing plumes (authentic classic Order silhouettes)
  if (weapon === 'spear' || weapon === 'shield') {
    // Crimson Corinthian plume crest
    ctx.fillStyle = weapon === 'spear' ? '#9e231c' : '#852019';
    ctx.beginPath();
    ctx.moveTo(headX - 5.8, headY - 3.6);
    ctx.quadraticCurveTo(headX - 0.5, headY - 12.2, headX + 4.8, headY - 6.2);
    ctx.quadraticCurveTo(headX + 0.4, headY - 6.6, headX - 3.8, headY - 2.6);
    ctx.closePath();
    ctx.fill();
    // Bronze/gold Corinthian helmet shell
    ctx.fillStyle = '#c4a44a';
    ctx.strokeStyle = '#1f180b';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(headX, headY - 0.5, 5.4, Math.PI * 0.92, Math.PI * 2.08);
    ctx.lineTo(headX + 5.2, headY + 3.2);
    ctx.lineTo(headX + 1.8, headY + 2.2);
    ctx.lineTo(headX + 1.2, headY + 0.4);
    ctx.lineTo(headX - 4.8, headY + 2.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Swordwrath angled steel helm + trailing crest band
    ctx.fillStyle = '#9aa4b0';
    ctx.strokeStyle = '#17191d';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(headX - 5.8, headY + 0.5);
    ctx.quadraticCurveTo(headX - 4.2, headY - 6.8, headX + 2.2, headY - 6.0);
    ctx.lineTo(headX + 5.8, headY - 2.2);
    ctx.lineTo(headX + 2.8, headY - 0.8);
    ctx.lineTo(headX - 5.4, headY + 1.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2d1c16';
    ctx.beginPath();
    ctx.moveTo(headX - 5.2, headY - 1.2);
    ctx.lineTo(headX - 9.2, headY + 1.6);
    ctx.lineTo(headX - 4.4, headY + 0.8);
    ctx.closePath();
    ctx.fill();
  }

  // Front weapon-bearing arm & authentic weapon/shield carry angles
  const handX = shoulderX + 5.2 + stride * 1.4;
  const handY = shoulderY + 4.8 + bob * 0.25;
  ctx.strokeStyle = bodyCol;
  ctx.lineWidth = 2.7;
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY + 1);
  ctx.lineTo(shoulderX + 2.4, shoulderY + 5.8);
  ctx.lineTo(handX, handY);
  ctx.stroke();

  if (weapon === 'spear') {
    // Tall angled Order spear carried upright-forward with leaf blade & bronze butt cap
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(0.22);
    ctx.strokeStyle = '#4a3219';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.lineTo(0, -28);
    ctx.stroke();
    // Leaf spearhead
    ctx.fillStyle = '#d4dde6';
    ctx.beginPath();
    ctx.moveTo(0, -36);
    ctx.lineTo(2.8, -26);
    ctx.lineTo(0, -27.6);
    ctx.lineTo(-2.8, -26);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // Compact curved hoplite shield slung at guard side
    ctx.save();
    ctx.translate(shoulderX + 2.2, shoulderY + 7.2);
    ctx.rotate(0.08);
    ctx.fillStyle = '#5c4b2d';
    ctx.strokeStyle = '#d8b23d';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.8, 9.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (weapon === 'sword') {
    // Ready-forward diagonal broadsword with crossguard & pommel
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(0.68 + Math.sin(walkPhase * 2) * 0.05);
    ctx.fillStyle = '#ced6de';
    ctx.strokeStyle = '#20262c';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(-1.3, 0);
    ctx.lineTo(-1.0, -17);
    ctx.lineTo(0, -21);
    ctx.lineTo(1.1, -17);
    ctx.lineTo(1.3, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Crossguard + handle
    ctx.strokeStyle = '#b99335';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-3.4, -0.5);
    ctx.lineTo(3.4, -0.5);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 4.2);
    ctx.stroke();
    ctx.restore();
  } else {
    // Short angled spear resting behind large curved gold-rimmed hoplite shield
    ctx.save();
    ctx.translate(shoulderX + 1.0, shoulderY + 3.0);
    ctx.rotate(-0.18);
    ctx.strokeStyle = '#473018';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.lineTo(0, -24);
    ctx.stroke();
    ctx.fillStyle = '#ccd5de';
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(2.4, -22);
    ctx.lineTo(-2.4, -22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(handX - 0.5, shoulderY + 7.2);
    ctx.rotate(0.05);
    ctx.fillStyle = '#5e492c';
    ctx.strokeStyle = '#e0b83e';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.2, 10.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d9b23a';
    ctx.beginPath();
    ctx.arc(0.8, 0, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sc: number,
  color: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-125, 22);
  ctx.quadraticCurveTo(-92, 14, -72, 2);
  ctx.quadraticCurveTo(-60, -28, -22, -26);
  ctx.quadraticCurveTo(6, -34, 24, -10);
  ctx.quadraticCurveTo(56, -12, 74, 4);
  ctx.quadraticCurveTo(106, 6, 128, 22);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
