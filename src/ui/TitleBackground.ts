// Animated dramatic Stick War: Legacy Title Screen silhouette battle canvas
export function renderTitleBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number
): void {
  // Fiery epic Inamorta twilight sky
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.78);
  sky.addColorStop(0, '#140b0a');
  sky.addColorStop(0.45, '#591b14');
  sky.addColorStop(0.82, '#c95e22');
  sky.addColorStop(1, '#f5bc58');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Blazing setting sun behind mountain ridge
  const sunX = w * 0.5;
  const sunY = h * 0.64;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 20, sunX, sunY, Math.min(w, h) * 0.45);
  sunGlow.addColorStop(0, 'rgba(255, 240, 170, 0.95)');
  sunGlow.addColorStop(0.3, 'rgba(255, 165, 66, 0.45)');
  sunGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, Math.min(w, h) * 0.45, 0, Math.PI * 2);
  ctx.fill();

  // Distant jagged Inamorta mountains
  ctx.fillStyle = '#24120e';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 40; x += 32) {
    const ridge = Math.sin(x * 0.0055) * 58 + Math.cos(x * 0.013) * 28;
    ctx.lineTo(x, h * 0.66 - Math.abs(ridge));
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Foreground dark battlefield ridge
  const groundY = h * 0.77;
  ctx.fillStyle = '#0d0806';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, groundY + 14);
  ctx.quadraticCurveTo(w * 0.28, groundY - 22, w * 0.5, groundY + 4);
  ctx.quadraticCurveTo(w * 0.74, groundY - 24, w, groundY + 10);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Iconic Order Army silhouettes on left (Speartons, Swordwrath, Archidons, Banner)
  const leftUnits = [
    { x: w * 0.14, type: 'banner', scale: 1.35 },
    { x: w * 0.21, type: 'archidon', scale: 1.15 },
    { x: w * 0.28, type: 'spearton', scale: 1.28 },
    { x: w * 0.35, type: 'swordwrath', scale: 1.2 },
  ];
  for (const u of leftUnits) {
    drawSilhouette(ctx, u.x, groundY + 4, u.scale, 1, u.type, t);
  }

  // Opposing Nation + Colossal Giant silhouettes on right!
  const rightUnits = [
    { x: w * 0.65, type: 'swordwrath', scale: 1.2 },
    { x: w * 0.72, type: 'spearton', scale: 1.28 },
    { x: w * 0.83, type: 'giant', scale: 2.25 },
  ];
  for (const u of rightUnits) {
    drawSilhouette(ctx, u.x, groundY + 4, u.scale, -1, u.type, t);
  }

  // Flying arrows across the twilight sky
  ctx.strokeStyle = 'rgba(255, 224, 150, 0.65)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const prog = (t * 0.38 + i * 0.19) % 1;
    const ax = w * (0.2 + prog * 0.6);
    const ay = groundY - 60 - Math.sin(prog * Math.PI) * 140 - (i % 3) * 20;
    const ang = Math.atan2(-Math.cos(prog * Math.PI) * 140, w * 0.6);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();
    ctx.restore();
  }

  // Rising glowing battle embers
  for (let i = 0; i < 42; i++) {
    const ex = ((i * 89 + Math.sin(t * 1.2 + i) * 45) % w + w) % w;
    const ey = h - (((i * 67 + t * (34 + (i % 5) * 10)) % h));
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 195, 72, 0.7)' : 'rgba(255, 102, 36, 0.65)';
    ctx.beginPath();
    ctx.arc(ex, ey, 1.5 + (i % 3) * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  facing: 1 | -1,
  type: string,
  t: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * scale, scale);
  ctx.strokeStyle = '#090605';
  ctx.fillStyle = '#090605';
  ctx.lineCap = 'round';
  const sway = Math.sin(t * 2.2 + x) * 2;

  ctx.lineWidth = type === 'giant' ? 8 : 5;
  // Legs
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(0, -24);
  ctx.lineTo(10, 0);
  // Torso
  ctx.moveTo(0, -24);
  ctx.lineTo(2, -46 + sway * 0.3);
  ctx.stroke();
  // Head
  ctx.beginPath();
  ctx.arc(2, -55 + sway * 0.3, type === 'giant' ? 9 : 7.5, 0, Math.PI * 2);
  ctx.fill();

  if (type === 'spearton') {
    // Plumed helmet + shield + angled spear
    ctx.beginPath();
    ctx.arc(0, -59, 12, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(12, -36, 8, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-18, -28);
    ctx.lineTo(40, -52);
    ctx.stroke();
    // Glowing eye
    ctx.fillStyle = '#ffe58f';
    ctx.beginPath();
    ctx.arc(6, -56, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'swordwrath') {
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(2, -44);
    ctx.lineTo(16, -42);
    ctx.lineTo(30, -68 + sway);
    ctx.stroke();
  } else if (type === 'archidon') {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(14, -44, 15, -1.2, 1.2);
    ctx.stroke();
  } else if (type === 'banner') {
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(10, -88);
    ctx.stroke();
    ctx.fillStyle = '#9e1919';
    ctx.beginPath();
    ctx.moveTo(10, -88);
    ctx.quadraticCurveTo(32, -82 + Math.sin(t * 5) * 6, 48, -86);
    ctx.lineTo(42, -66 + Math.sin(t * 5 + 1) * 5);
    ctx.lineTo(10, -64);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'giant') {
    ctx.beginPath();
    ctx.moveTo(14, -40);
    ctx.lineTo(28, -76);
    ctx.lineTo(40, -70);
    ctx.lineTo(20, -34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff4422';
    ctx.beginPath();
    ctx.arc(6, -56, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
