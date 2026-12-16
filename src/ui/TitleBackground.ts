import { ASSETS, getLoadedImage } from '../assets/AssetLoader';

// 1:1 Authentic Stick War: Legacy Title & Menu Backdrop (exact screen_1.png & ss_2.png blue sky + white clouds + lush green hill + official heroes!)
export function renderTitleBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  mode: 'title' | 'menu' | 'skins' = 'title'
): void {
  const horizonY = mode === 'skins' ? h * 0.21 : h * 0.58;

  // Vibrant Stick War: Legacy Blue Sky Gradient (exact match to screen_1.png & ss_2.png!)
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 30);
  if (mode === 'skins') {
    sky.addColorStop(0, '#96bdfc');
    sky.addColorStop(1, '#c8dfff');
  } else {
    sky.addColorStop(0, '#2a6ce8');
    sky.addColorStop(0.55, '#3b64db');
    sky.addColorStop(0.88, '#55529e');
    sky.addColorStop(1, '#68598a');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizonY + 40);

  // Drifting Pure-White Flat-Bottom Comic Clouds (exact screen_1.png!)
  ctx.fillStyle = '#ffffff';
  const clouds = [
    { x: 0.28, y: 0.09, sc: 1.25, spd: 8 },
    { x: 0.94, y: 0.08, sc: 0.72, spd: 6 },
    { x: 0.56, y: 0.44, sc: 0.52, spd: 11 },
    { x: 0.97, y: 0.50, sc: 0.78, spd: 9 },
  ];
  for (let i = 0; i < clouds.length; i++) {
    const c = clouds[i];
    const cx = (((c.x * w + t * c.spd) % (w + 340)) + (w + 340)) % (w + 340) - 170;
    const cy = c.y * h;
    if (mode === 'skins' && cy > horizonY - 12) continue;
    drawCloud(ctx, cx, cy, c.sc * Math.max(0.65, Math.min(1.15, w / 1280)), i === 3 ? '#c8cee0' : '#ffffff');
  }

  // Order Military Tents on Skins backdrop (matching skin_menu.png!)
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

  // Vibrant Lush Green Rolling Hill (exact screen_1.png & skin_menu.png!)
  const grass = ctx.createLinearGradient(0, horizonY - 30, 0, h);
  if (mode === 'skins') {
    grass.addColorStop(0, '#12a84a');
    grass.addColorStop(1, '#088738');
  } else {
    grass.addColorStop(0, '#228725');
    grass.addColorStop(0.5, '#19731d');
    grass.addColorStop(1, '#125c16');
  }
  ctx.fillStyle = grass;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, horizonY + (mode === 'skins' ? 28 : 6));
  ctx.quadraticCurveTo(w * 0.5, horizonY - (mode === 'skins' ? 42 : 14), w, horizonY + (mode === 'skins' ? 28 : 12));
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Official Giant Spearton & Archidon Hero Cutout on Title Screen (exact screen_1.png!)
  if (mode === 'title') {
    const heroImg = getLoadedImage(ASSETS.ui.titleHeroes);
    if (heroImg) {
      const breathe = 1 + Math.sin(t * 2.1) * 0.008;
      const isPortrait = h > w * 1.05;
      const targetH = isPortrait ? Math.min(h * 0.56, w * 0.92) : h * 0.93;
      const aspect = heroImg.naturalWidth / heroImg.naturalHeight;
      const dw = targetH * aspect * breathe;
      const dh = targetH * breathe;
      const dx = isPortrait ? -dw * 0.06 : Math.min(w * 0.01, 20);
      const dy = h - dh + 6;
      ctx.drawImage(heroImg, dx, dy, dw, dh);
    }
  }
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
