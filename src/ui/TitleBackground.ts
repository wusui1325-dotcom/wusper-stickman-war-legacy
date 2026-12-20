import { ASSETS, getLoadedImage } from '../assets/AssetLoader';

// 1:1 Authentic Stick War: Legacy Title & Menu Backdrop (exact screen_1.png & ss_2.png blue sky + white clouds + lush green hill + official heroes!)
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

  // Exact Stick War: Legacy Sky Gradient (from official 1920x1200 Screenshot_20201014-170655.png)
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 18);
  if (mode === 'skins') {
    sky.addColorStop(0, '#90b8fb');
    sky.addColorStop(1, '#c7dfff');
  } else {
    sky.addColorStop(0, '#2e76ff');
    sky.addColorStop(0.46, '#3562dc');
    sky.addColorStop(0.84, '#544e92');
    sky.addColorStop(1, '#68557c');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizonY + 30);

  // Drifting Pure-White Flat-Bottom Comic Clouds (exact official positions & shapes)
  const clouds = [
    { x: 0.31, y: 0.088, sc: 1.32, spd: 5.5, color: '#ffffff' },
    { x: 0.96, y: 0.082, sc: 0.68, spd: 4.0, color: '#ffffff' },
    { x: 0.55, y: 0.435, sc: 0.56, spd: 7.5, color: '#f7f9ff' },
    { x: 0.975, y: 0.495, sc: 0.82, spd: 6.2, color: '#9ea2bd' },
  ];
  for (let i = 0; i < clouds.length; i++) {
    const c = clouds[i];
    const cx = (((c.x * w + t * c.spd) % (w + 380)) + (w + 380)) % (w + 380) - 190;
    const cy = c.y * h;
    if (mode === 'skins' && cy > horizonY - 12) continue;
    drawCloud(ctx, cx, cy, c.sc * Math.max(0.6, Math.min(1.25, w / 1280)), c.color);
  }

  // Order Military Tents on Skins backdrop
  if (mode === 'skins') {
    const tents = [
      { x: w * 0.05, s: 0.85 },
      { x: w * 0.61, s: 1.15 },
      { x: w * 0.88, s: 0.72 },
    ];
    for (const tn of tents) {
      const ty = horizonY + 18;
      ctx.fillStyle = '#5c695a';
      ctx.beginPath();
      ctx.moveTo(tn.x - 48 * tn.s, ty);
      ctx.lineTo(tn.x, ty - 78 * tn.s);
      ctx.lineTo(tn.x + 48 * tn.s, ty);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f5ca22';
      ctx.beginPath();
      ctx.moveTo(tn.x - 12 * tn.s, ty);
      ctx.lineTo(tn.x, ty - 38 * tn.s);
      ctx.lineTo(tn.x + 12 * tn.s, ty);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Ground plane: Official Title Screen uses a clean flat gently-crowned emerald grass plane; Skins uses high rounded hill
  const grass = ctx.createLinearGradient(0, horizonY - 16, 0, h);
  if (mode === 'skins') {
    grass.addColorStop(0, '#12a84a');
    grass.addColorStop(1, '#088738');
  } else {
    grass.addColorStop(0, '#27771a');
    grass.addColorStop(0.55, '#1d6114');
    grass.addColorStop(1, '#14490d');
  }
  ctx.fillStyle = grass;
  ctx.beginPath();
  ctx.moveTo(0, h);
  if (mode === 'title') {
    ctx.lineTo(0, horizonY + 8);
    ctx.quadraticCurveTo(w * 0.52, horizonY - 4, w, horizonY + 12);
  } else {
    ctx.lineTo(0, horizonY + (mode === 'skins' ? 28 : 8));
    ctx.quadraticCurveTo(w * 0.5, horizonY - (mode === 'skins' ? 42 : 12), w, horizonY + (mode === 'skins' ? 28 : 10));
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Official Giant Spearton & Archidon Hero Cutout on Title Screen (exact 1:1 proportions & placement)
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

// 1:1 Official Stick War: Legacy Night-Camp Armory Backdrop (exact SWL_Armory_Official.png!)
function renderArmoryCampBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number
): void {
  const horizonY = h * 0.42;

  // Deep midnight-blue twilight sky
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 30);
  sky.addColorStop(0, '#041f36');
  sky.addColorStop(0.55, '#0b3859');
  sky.addColorStop(1, '#12496d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizonY + 40);

  // Distant earthy-brown rolling ridge behind Order camp
  ctx.fillStyle = '#4f3c26';
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 40);
  ctx.quadraticCurveTo(w * 0.28, horizonY - 95, w * 0.56, horizonY - 40);
  ctx.quadraticCurveTo(w * 0.82, horizonY - 12, w, horizonY - 35);
  ctx.lineTo(w, horizonY + 60);
  ctx.closePath();
  ctx.fill();

  // Rising campfire smoke plumes with warm golden-yellow firelit undersides (exact SWL_Armory_Official.png!)
  const fires = [w * 0.30, w * 0.42];
  for (let i = 0; i < fires.length; i++) {
    const fx = fires[i];
    for (let p = 0; p < 5; p++) {
      const phase = ((t * 0.45 + p * 0.2 + i * 0.35) % 1);
      const px = fx + Math.sin(phase * 5 + i) * 18 + phase * 22;
      const py = horizonY - 12 - phase * 145;
      const r = 14 + phase * 24;
      ctx.fillStyle = `rgba(60, 62, 60, ${0.72 * (1 - phase * 0.65)})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      if (p < 3) {
        ctx.fillStyle = `rgba(255, 214, 30, ${0.85 * (1 - phase)})`;
        ctx.beginPath();
        ctx.ellipse(px, py + r * 0.38, r * 0.65, r * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Order Military Tents with glowing warm yellow triangular openings
  const tents = [
    { x: w * 0.24, s: 1.05 },
    { x: w * 0.36, s: 0.92 },
    { x: w * 0.48, s: 1.08 },
    { x: w * 0.94, s: 1.02 },
  ];
  for (const tn of tents) {
    const ty = horizonY + 14;
    ctx.fillStyle = '#5e6d68';
    ctx.beginPath();
    ctx.moveTo(tn.x - 56 * tn.s, ty);
    ctx.lineTo(tn.x, ty - 84 * tn.s);
    ctx.lineTo(tn.x + 56 * tn.s, ty);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe029';
    ctx.beginPath();
    ctx.moveTo(tn.x - 16 * tn.s, ty);
    ctx.lineTo(tn.x, ty - 42 * tn.s);
    ctx.lineTo(tn.x + 16 * tn.s, ty);
    ctx.closePath();
    ctx.fill();
  }

  // Patrolling tiny Order stickman silhouettes walking across the camp ridge (wiki authentic detail!)
  for (let i = 0; i < 3; i++) {
    const px = ((w * (0.2 + i * 0.26) + t * (16 + i * 5)) % (w * 0.72)) + w * 0.14;
    const py = horizonY + 4;
    const stride = Math.sin(t * 7 + i * 2.1) * 5;
    ctx.strokeStyle = '#181410';
    ctx.fillStyle = '#181410';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(px, py - 24, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px, py - 18);
    ctx.lineTo(px, py - 7);
    ctx.moveTo(px, py - 7);
    ctx.lineTo(px - stride, py + 2);
    ctx.moveTo(px, py - 7);
    ctx.lineTo(px + stride, py + 2);
    // Carried spear/sword
    ctx.moveTo(px - 2, py - 14);
    ctx.lineTo(px + 12, py - 28);
    ctx.stroke();
  }

  // Vivid Emerald-Green Foreground Grass Plane (exact SWL_Armory_Official.png!)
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

  // Lighter green contour band curving across mid-ground hill
  ctx.fillStyle = 'rgba(10, 150, 14, 0.35)';
  ctx.beginPath();
  ctx.ellipse(w * 0.16, horizonY + 58, w * 0.24, 24, -0.05, 0, Math.PI * 2);
  ctx.fill();

  // Official SW:L Armory foreground grass tufts framing the bottom of the stone pedestals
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

// 1:1 Official Endless Deads Menu Backdrop (exact Endless_Deads_2020.png: eerie grey mist, pale full moon, jagged dark pine silhouettes & reaching Dead horde!)
function renderEndlessDeadsBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number
): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#5a636e');
  sky.addColorStop(0.45, '#465261');
  sky.addColorStop(0.75, '#2b394d');
  sky.addColorStop(1, '#141a1e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Giant pale full moon peeking over dark pine treeline
  const moonX = w * 0.61;
  const moonY = h * 0.67;
  const moonR = Math.min(w, h) * 0.21;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, moonR * 0.4, moonX, moonY, moonR * 1.9);
  moonGlow.addColorStop(0, 'rgba(235, 244, 255, 0.5)');
  moonGlow.addColorStop(1, 'rgba(235, 244, 255, 0)');
  ctx.fillStyle = moonGlow;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR * 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e7edf5';
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  ctx.fill();

  // Layered jagged pine forest silhouettes
  const drawTrees = (color: string, baseY: number, count: number, maxH: number, seed: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let i = 0; i <= count; i++) {
      const tx = (i / count) * w;
      const th = maxH * (0.45 + 0.55 * Math.abs(Math.sin(i * 1.7 + seed)));
      ctx.lineTo(tx - (w / count) * 0.48, baseY);
      ctx.lineTo(tx, baseY - th);
      ctx.lineTo(tx + (w / count) * 0.48, baseY);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  };
  drawTrees('#2d3e54', h * 0.78, 16, h * 0.42, 0.7);
  drawTrees('#182430', h * 0.85, 20, h * 0.46, 2.3);

  // Rising horde of glowing-eyed Dead silhouettes along bottom edge
  const zombieCount = Math.max(9, Math.floor(w / 85));
  for (let i = 0; i < zombieCount; i++) {
    const zx = (i + 0.5) * (w / zombieCount) + Math.sin(i * 3.1) * 18;
    const sway = Math.sin(t * 2.2 + i * 1.4) * 5;
    const zy = h * 0.78 + (i % 3) * 26;
    const headR = 16 + (i % 3) * 4;
    ctx.fillStyle = i % 2 === 0 ? '#2b2c2a' : '#3a342a';
    ctx.strokeStyle = '#0c0d0c';
    ctx.lineWidth = 3;
    // Reaching arm
    ctx.beginPath();
    ctx.moveTo(zx, zy + 20);
    ctx.quadraticCurveTo(zx + (i % 2 === 0 ? -24 : 26) + sway, zy - 12, zx + (i % 2 === 0 ? -18 : 22) + sway, zy - 34);
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#0d0e0d';
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = i % 2 === 0 ? '#323532' : '#40382e';
    ctx.stroke();
    // Head
    ctx.fillStyle = i % 2 === 0 ? '#333633' : '#42382c';
    ctx.strokeStyle = '#0a0a0a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(zx + sway * 0.4, zy, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Glowing eerie white/yellow eyes
    ctx.fillStyle = i % 3 === 0 ? '#ff3a28' : '#f2f7d4';
    ctx.beginPath();
    ctx.ellipse(zx - 5 + sway * 0.4, zy - 2, 4, 2.5, 0.25, 0, Math.PI * 2);
    ctx.ellipse(zx + 6 + sway * 0.4, zy - 2, 4, 2.5, -0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Drifting mist bands
  const mist = ctx.createLinearGradient(0, h * 0.2, 0, h * 0.65);
  mist.addColorStop(0, 'rgba(180, 195, 210, 0.14)');
  mist.addColorStop(1, 'rgba(180, 195, 210, 0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, w, h * 0.65);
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
