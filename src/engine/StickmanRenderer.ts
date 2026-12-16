import { BattleUnit, SkinId, StatueModelId, StatueTextureId } from '../types/game';
import { SKINS, STATUE_TEXTURES } from '../data/skins';
import { UNIT_STATS } from '../data/units';
import { ASSETS, getLoadedImage, getStatueAssetUrl } from '../assets/AssetLoader';

// Helper: draw the iconic Stick War: Legacy 5-point golden star (flat on ground or floating above head!)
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

export function drawStickmanUnit(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  screenX: number,
  groundY: number,
  time: number
): void {
  if (u.state === 'garrisoned') return;

  const stats = UNIT_STATS[u.type];
  const skinCfg = SKINS[u.skin] || SKINS.classic;
  const s = u.sizeScale;
  const isDeadUnit = !!stats.isDead;
  const isGoldUnit = u.type === 'golden_spearton' || u.type === 'golden_archidon';

  ctx.save();

  // Rising dead clips below ground plane
  if (u.state === 'rising') {
    ctx.beginPath();
    ctx.rect(screenX - 110 * s, groundY - 260 * s, 220 * s, 266 * s);
    ctx.clip();
  }

  // Authentic soft ground shadow ellipse
  const shadowScale = Math.max(0.45, 1 - u.jumpZ / 260);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
  ctx.beginPath();
  ctx.ellipse(screenX, groundY + 3, 21 * s * shadowScale, 6.2 * s * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // ICONIC STICK WAR: LEGACY USER-CONTROL GROUND 5-POINT YELLOW STAR (+ expanding selection ring burst!)
  if (u.isUserControlled && u.state !== 'dead') {
    const pulse = 1 + Math.sin(time * 6) * 0.05;
    ctx.save();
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
    if (u.ucSelectTimer && u.ucSelectTimer > 0) {
      const p = 1 - u.ucSelectTimer / 0.48;
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = '#fff066';
      ctx.lineWidth = 4 * (1 - p * 0.6);
      ctx.beginPath();
      ctx.ellipse(screenX, groundY + 2, (24 + p * 44) * s, (9 + p * 16) * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Death collapse & fade + smooth spawn walk-out fade
  let alpha = u.spawnFade !== undefined ? u.spawnFade : 1;
  let fallAngle = 0;
  if (u.state === 'dead') {
    const progress = Math.min(1, (2.6 - u.deathTimer) / 0.34);
    fallAngle = -u.facing * progress * (Math.PI * 0.49);
    if (u.deathTimer < 0.8) alpha = Math.max(0, u.deathTimer / 0.8);
  }
  ctx.globalAlpha = alpha;

  const riseOffset = u.state === 'rising' ? (1 - u.riseProgress) * 62 * s : 0;
  const baseY = groundY - u.jumpZ + riseOffset;

  // OFFICIAL HD BOSS / SPECIAL SPRITE MODELS (Final Boss, Griffon the Great, Kai Rider!)
  if (u.type === 'final_boss' || u.type === 'griffon' || u.type === 'kai_rider') {
    const drawn = drawOfficialBossSprite(ctx, u, screenX, baseY, s, fallAngle, time);
    if (drawn) {
      ctx.restore();
      drawUnitOverlays(ctx, u, screenX, baseY, s, time);
      return;
    }
  }

  ctx.translate(screenX, baseY);
  if (fallAngle !== 0) ctx.rotate(fallAngle);
  ctx.scale(u.facing * s, s);

  // AUTHENTIC STICK WAR: LEGACY TEAM BODY COLORS!
  // Order (Player) = pure jet black (#070707), Enemy factions = dark crimson maroon (#6d2224)!
  let bodyColor = u.team === 'player' ? '#070707' : '#6d2224';
  let gearColor = skinCfg.secondaryColor;
  let accentColor =
    u.team === 'player'
      ? u.skin === 'classic'
        ? '#d12420'
        : skinCfg.accentColor
      : u.customColor || '#b52222';

  if (isDeadUnit) {
    bodyColor =
      u.type === 'toxic_dead'
        ? '#455c32'
        : u.type === 'pouncer_dead'
        ? '#395e34'
        : u.type === 'deadkai'
        ? '#1d2d3b'
        : '#544a3a';
    gearColor = '#737d68';
    accentColor = u.type === 'deadkai' ? '#b366ff' : '#7ae835';
  } else if (isGoldUnit) {
    bodyColor = '#080808';
    gearColor = '#ffcf33';
    accentColor = '#fff39e';
  } else if (u.type === 'meric') {
    bodyColor = '#0c0f14';
    gearColor = '#f4f0e4';
    accentColor = '#ffe44d';
  } else if (u.skin !== 'classic') {
    // Keep crisp dark silhouette contrast while reflecting iconic skin body tint
    if (u.skin === 'undead') bodyColor = '#3f5236';
    else if (u.skin === 'vamp') bodyColor = u.team === 'player' ? '#170a10' : '#5e141c';
    gearColor = skinCfg.secondaryColor;
    accentColor = skinCfg.accentColor;
  }

  if (u.hitFlashTimer > 0) {
    bodyColor = '#ffffff';
    gearColor = '#ffe0e0';
  } else if (u.freezeTimer > 0) {
    bodyColor = '#3ea8e0';
    gearColor = '#d4f6ff';
  }

  // Rage / Madness Fiery Aura
  if (u.rageTimer > 0 || u.madnessTimer > 0) {
    ctx.save();
    const grad = ctx.createRadialGradient(0, -32, 6, 0, -32, 34);
    grad.addColorStop(0, 'rgba(255, 62, 24, 0.55)');
    grad.addColorStop(1, 'rgba(255, 62, 24, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, -32, 34 + Math.sin(time * 16) * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Crawling Dead pose!
  if (u.state === 'crawling') {
    drawCrawlingDead(ctx, u, bodyColor, accentColor, time);
    ctx.restore();
    drawUnitOverlays(ctx, u, screenX, baseY, s, time);
    return;
  }

  // ---- AUTHENTIC STICK WAR: LEGACY PROPORTIONS & KINEMATICS ----
  const isGiant = u.type === 'giant' || u.type === 'giant_dead' || u.type === 'giant_spearton_dead' || u.type === 'stone_giant';
  const walking = u.state === 'move' || u.state === 'return_gold';
  const walkPhase = u.animTime * (u.moveSpeed * 0.088);
  const walkCycle = walking ? Math.sin(walkPhase) : 0;
  const breathe = Math.sin(u.animTime * 3.2 + u.id) * 1.1;

  const isLeaping = u.state === 'leap';
  const leapP = isLeaping ? u.attackAnimProgress : 0;
  const hunch =
    u.type === 'magikill' || u.type === 'deadkai'
      ? 9
      : isGiant
      ? 11
      : u.type === 'pouncer_dead'
      ? 10
      : isLeaping
      ? leapP < 0.58 ? 8 : 13
      : 3;
  const crouch = u.type === 'pouncer_dead' ? 7 : u.isBlocking ? 3 : isLeaping && leapP > 0.78 ? 5 : 0;

  const hipX = -1;
  const hipY = -24 + crouch + (walking ? Math.abs(walkCycle) * 2.2 : 0);
  const shoulderX = hunch;
  const shoulderY = -44 + crouch + breathe;
  const headX = shoulderX + (u.type === 'magikill' ? 4 : isGiant ? 4 : 1);
  const headY = shoulderY - 9.5;

  // Attack & Synced Overhead Leap Slash kinematics
  const atkP = u.state === 'attack' || isLeaping ? u.attackAnimProgress : 0;
  let swingAngle = 0;
  if (isLeaping) {
    // Rising coil high overhead (0..0.54) -> Explosive downward cleave (0.54..0.84) -> Slam hold (0.84..1.0)!
    if (atkP < 0.54) {
      swingAngle = -1.95 * Math.sin((atkP / 0.54) * Math.PI * 0.5);
    } else if (atkP < 0.84) {
      const t = (atkP - 0.54) / 0.30;
      swingAngle = -1.95 + 3.45 * t;
    } else {
      const t = (atkP - 0.84) / 0.16;
      swingAngle = 1.50 * (1 - t * 0.35);
    }
  } else if (u.state === 'attack') {
    swingAngle =
      atkP < 0.34
        ? -1.35 * (atkP / 0.34)
        : -1.35 + 2.75 * Math.min(1, (atkP - 0.34) / 0.34);
  } else if (u.state === 'mine') {
    swingAngle = Math.sin(u.animTime * 11) * 1.1 - 0.35;
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // ---- MINER GROUND-DRAGGING BULGING GOLD SACK (iconic SW:L look behind legs!) ----
  if (u.type === 'miner') {
    drawMinerGroundSack(ctx, u, shoulderX, hipY, walkCycle, bodyColor, gearColor, accentColor);
  }

  // ---- GIANT DRAGGED LIMP CORPSE BEHIND ANKLES (iconic SW:L Giant signature; Enemy Giants drag black corpse!) ----
  if (isGiant && u.type !== 'stone_giant') {
    drawGiantDraggedCorpse(ctx, hipX, hipY, walkCycle, u.type === 'giant' && u.team === 'enemy' ? '#121212' : bodyColor);
  }

  // ---- BACK & FRONT CHUNKY ROUNDED LEGS + ICONIC FLAT CAPSULE BOOTS/FEET! ----
  const legW = isGiant ? 10.5 : 7.0;
  const footLen = isGiant ? 9.5 : 6.8;
  const legSwing = walking ? walkCycle * 11.5 : 5.5;
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = legW;

  if (isLeaping && u.jumpZ > 4) {
    // Athletic airborne SW:L Leap pose: front knee tucked high, rear leg extended trailing behind!
    drawLegWithFoot(ctx, hipX, hipY, hipX - 8, hipY + 9, hipX - 15, hipY + 18, footLen);
    drawLegWithFoot(ctx, hipX, hipY, hipX + 11, hipY + 3, hipX + 6, hipY + 13, footLen);
  } else {
    const backFootX = hipX - (walking ? legSwing : 5.5);
    const frontFootX = hipX + (walking ? legSwing : 6.5);
    const backLift = walking ? Math.max(0, -walkCycle) * 4 : 0;
    const frontLift = walking ? Math.max(0, walkCycle) * 4 : 0;

    // Back leg + flat capsule foot
    drawLegWithFoot(ctx, hipX, hipY, (hipX + backFootX) * 0.5 + 2.5, hipY + 12, backFootX, -3 - backLift, footLen);
    // Front leg + flat capsule foot
    drawLegWithFoot(ctx, hipX, hipY, (hipX + frontFootX) * 0.5 + 4, hipY + 11, frontFootX, -3 - frontLift, footLen);
  }

  // ---- FLOWING CAPE / ROBE (Vamp, Meric, Deadkai, Champion) ----
  if (u.skin === 'vamp' || u.type === 'meric' || u.type === 'deadkai' || u.isChampion) {
    ctx.fillStyle =
      u.type === 'meric'
        ? '#f2eee4'
        : u.type === 'deadkai'
        ? '#241436'
        : '#750c1a';
    ctx.beginPath();
    ctx.moveTo(shoulderX - 3, shoulderY + 1);
    ctx.lineTo(shoulderX - 18 - Math.sin(time * 7 + u.id) * 3.5, hipY + 14);
    ctx.lineTo(hipX - 3, hipY + 12);
    ctx.closePath();
    ctx.fill();
  }

  // ---- CHUNKY SOLID TORSO ----
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = isGiant ? 13.5 : 9.2;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(shoulderX, shoulderY);
  ctx.stroke();

  // Toxic Dead glowing green belly & Undead ribs / Lava cracks
  if (u.type === 'toxic_dead') {
    ctx.fillStyle = '#7ce835';
    ctx.beginPath();
    ctx.ellipse(hipX + 3, (hipY + shoulderY) * 0.52, 6.5, 8, 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (u.skin === 'undead' || u.skin === 'savage') {
    ctx.strokeStyle = u.skin === 'undead' ? '#b0f578' : '#e6cfb0';
    ctx.lineWidth = 2.0;
    for (let r = 0; r < 3; r++) {
      const ry = shoulderY + 5 + r * 4.5;
      ctx.beginPath();
      ctx.moveTo(shoulderX - 4, ry);
      ctx.lineTo(shoulderX + 4, ry);
      ctx.stroke();
    }
  } else if (u.skin === 'lava' || u.skin === 'pyroblaze') {
    ctx.strokeStyle = u.skin === 'pyroblaze' ? '#ffe545' : '#ff6a14';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 1, shoulderY + 3);
    ctx.lineTo(hipX + 1, hipY - 3);
    ctx.stroke();
  }

  // ---- ARCHIDON QUIVER SLUNG BEHIND BACK (exact golden/brown quiver!) ----
  if (u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon') {
    drawArchidonQuiver(ctx, u, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit);
  }

  // ---- ROUND SOLID HEAD ----
  const headR = isGiant ? 11.2 : 8.6;
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.arc(headX, headY, headR, 0, Math.PI * 2);
  ctx.fill();

  // Sharp expressive white/glowing eyes (Deads, Bosses, Skins)
  if (isDeadUnit || u.skin === 'vamp' || u.skin === 'voltaic' || u.skin === 'lava' || u.skin === 'pyroblaze') {
    ctx.fillStyle =
      u.type === 'pouncer_dead'
        ? '#ffe838'
        : isDeadUnit
        ? '#9dff4f'
        : skinCfg.accentColor;
    ctx.beginPath();
    ctx.ellipse(headX + headR * 0.45, headY - 1, 2.5, 1.7, -0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- OFFICIAL HELMETS / HATS / CROWNS ----
  drawHeadgear(ctx, u, headX, headY, headR, gearColor, accentColor, isGoldUnit);

  // ---- CHUNKY ARMS & OFFICIAL WEAPONS / SHIELDS ----
  drawWeaponsAndArms(ctx, u, shoulderX, shoulderY, swingAngle, walkCycle, bodyColor, gearColor, accentColor, isGoldUnit, isGiant, time);

  // ---- STUCK ARROWS / SPEARS (Iconic SW:L combat detail!) ----
  for (const sa of u.stuckArrows) {
    ctx.save();
    ctx.translate((sa.offsetX * u.facing) / s, -sa.offsetY / s);
    ctx.rotate(sa.angle * u.facing);
    ctx.strokeStyle = sa.isSpear ? '#c9c2b2' : '#3a2410';
    ctx.lineWidth = sa.isSpear ? 2.6 : 1.7;
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(2, 0);
    ctx.stroke();
    ctx.strokeStyle = sa.isFire ? '#ff7b1a' : '#1a1a1a';
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(-20, -3);
    ctx.moveTo(-16, 0);
    ctx.lineTo(-20, 3);
    ctx.stroke();
    ctx.restore();
  }

  // Ice encasement block if frozen
  if (u.freezeTimer > 0) {
    ctx.fillStyle = 'rgba(130, 224, 255, 0.44)';
    ctx.strokeStyle = 'rgba(225, 250, 255, 0.9)';
    ctx.lineWidth = 2;
    ctx.fillRect(-16, -58, 32, 60);
    ctx.strokeRect(-16, -58, 32, 60);
  }

  ctx.restore();

  // Crisp HUD overlays (floating 3D Gold Star for UC, official green/red HP bar, Stun stars)
  drawUnitOverlays(ctx, u, screenX, baseY, s, time);
}

function drawOfficialBossSprite(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  screenX: number,
  baseY: number,
  s: number,
  fallAngle: number,
  time: number
): boolean {
  const url =
    u.type === 'final_boss'
      ? ASSETS.battle.finalBoss
      : u.type === 'griffon'
      ? ASSETS.battle.griffon
      : ASSETS.battle.kaiRider;
  const img = getLoadedImage(url);
  if (!img) return false;

  const walking = u.state === 'move';
  const stompBob = walking ? Math.abs(Math.sin(u.animTime * 5.2)) * 8 : Math.sin(time * 2.5) * 2;
  const walkRock = walking ? Math.sin(u.animTime * 5.2) * 0.055 : 0;
  const atkP = u.state === 'attack' ? u.attackAnimProgress : 0;
  const swingTilt =
    u.state === 'attack'
      ? atkP < 0.35
        ? -0.22 * (atkP / 0.35)
        : -0.22 + 0.48 * Math.sin(((atkP - 0.35) / 0.65) * Math.PI)
      : 0;

  // Natural facing in official images: final_boss faces LEFT (-1), griffon faces RIGHT (+1), kai_rider faces RIGHT (+1)
  const spriteNaturalFacing = u.type === 'final_boss' ? -1 : 1;
  const targetH = u.type === 'final_boss' ? 112 * s : u.type === 'griffon' ? 98 * s : 96 * s;
  const aspect = img.naturalWidth / img.naturalHeight;
  const drawW = targetH * aspect;
  const drawH = targetH;

  ctx.save();
  ctx.translate(screenX, baseY - stompBob);
  if (fallAngle !== 0) ctx.rotate(fallAngle);
  ctx.scale(u.facing * spriteNaturalFacing, 1);
  ctx.rotate(walkRock + swingTilt);

  if (u.hitFlashTimer > 0) {
    ctx.filter = 'brightness(2.4) contrast(1.2)';
  } else if (u.freezeTimer > 0) {
    ctx.filter = 'hue-rotate(170deg) saturate(1.8) brightness(1.3)';
  }
  ctx.drawImage(img, -drawW * 0.48, -drawH + 6, drawW, drawH);
  ctx.filter = 'none';

  // Draw stuck arrows right on the giant boss!
  for (const sa of u.stuckArrows) {
    ctx.save();
    ctx.translate(sa.offsetX * u.facing * spriteNaturalFacing, -sa.offsetY);
    ctx.rotate(sa.angle);
    ctx.strokeStyle = '#1f1812';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.lineTo(4, 0);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
  return true;
}

function drawLegWithFoot(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  kx: number,
  ky: number,
  fx: number,
  fy: number,
  footLen: number
): void {
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(kx, ky);
  ctx.lineTo(fx, fy);
  ctx.lineTo(fx + footLen, fy);
  ctx.stroke();
}

function drawLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  mx: number,
  my: number,
  x2: number,
  y2: number
): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(mx, my);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawMinerGroundSack(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  shoulderX: number,
  hipY: number,
  walkCycle: number,
  bodyColor: string,
  gearColor: string,
  accentColor: string
): void {
  const fillRatio = Math.min(1, u.goldCarried / Math.max(1, u.goldCapacity));
  const drag = walkCycle * 3.5;

  // Back arm reaching back directly to grip the sack neck!
  const sackW = 26 + u.armorTier * 3.5 + fillRatio * 7;
  const sackH = 13 + u.armorTier * 1.6 + fillRatio * 3.5;
  const sx = -21 - sackW * 0.28 + drag * 0.35;
  const sy = -sackH * 0.74;

  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 5.6;
  drawLimb(ctx, shoulderX - 1, hipY - 17, shoulderX - 9, hipY - 5, sx + sackW * 0.45, sy - 2);

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-0.18);

  if (u.skin === 'leaf') {
    // Leaf skin woven vine & berry bush sack (from skin_menu / ss_3!)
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
    ctx.fillStyle = '#ff5917';
    ctx.beginPath();
    ctx.arc(-6, -4, 2.3, 0, Math.PI * 2);
    ctx.arc(5, -2, 2.3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const sackColor =
      u.skin === 'classic'
        ? u.armorTier >= 2
          ? '#e8c125'
          : '#b88f46'
        : u.skin === 'ice'
        ? '#59a6e8'
        : u.skin === 'lava' || u.skin === 'pyroblaze'
        ? '#8f2511'
        : u.skin === 'undead'
        ? '#7b8c6b'
        : u.skin === 'voltaic'
        ? '#2e6ec9'
        : u.skin === 'vamp'
        ? '#731424'
        : gearColor;

    ctx.fillStyle = sackColor;
    ctx.strokeStyle = '#33220a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(sackW * 0.55, -2);
    ctx.quadraticCurveTo(sackW * 0.25, -sackH * 0.95, -sackW * 0.45, -sackH * 0.55);
    ctx.quadraticCurveTo(-sackW * 0.72, 0, -sackW * 0.48, sackH * 0.75);
    ctx.quadraticCurveTo(sackW * 0.15, sackH * 0.9, sackW * 0.55, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sack folds & golden ore glint
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-sackW * 0.2, -sackH * 0.2);
    ctx.quadraticCurveTo(sackW * 0.1, 0, sackW * 0.35, -1);
    ctx.stroke();

    if (fillRatio > 0.15) {
      ctx.fillStyle = u.skin === 'ice' ? '#c7f5ff' : accentColor === '#d12420' ? '#ffea54' : accentColor;
      ctx.beginPath();
      ctx.arc(sackW * 0.2, -sackH * 0.35, 3 + fillRatio * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawGiantDraggedCorpse(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  walkCycle: number,
  bodyColor: string
): void {
  const dragBob = Math.abs(walkCycle) * 2;
  ctx.save();
  ctx.strokeStyle = bodyColor;
  ctx.fillStyle = bodyColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Giant's long back arm dragging corpse down to ground behind ankles!
  ctx.lineWidth = 8.5;
  ctx.beginPath();
  ctx.moveTo(hipX - 2, hipY - 12);
  ctx.lineTo(hipX - 24, -4 - dragBob);
  // Dragged stickman body lying behind Giant
  ctx.lineTo(hipX - 42, -3);
  ctx.stroke();
  // Corpse bent knee & trailing arms
  ctx.lineWidth = 6.2;
  ctx.beginPath();
  ctx.moveTo(hipX - 14, -15);
  ctx.lineTo(hipX - 7, -18);
  ctx.lineTo(hipX - 9, -4);
  ctx.moveTo(hipX - 38, -5);
  ctx.lineTo(hipX - 52, -7);
  ctx.moveTo(hipX - 38, -3);
  ctx.lineTo(hipX - 54, -2);
  ctx.stroke();
  // Corpse head resting near ground
  ctx.beginPath();
  ctx.arc(hipX - 36, -6, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawArchidonQuiver(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  shoulderX: number,
  shoulderY: number,
  gearColor: string,
  accentColor: string,
  isGoldUnit: boolean
): void {
  ctx.save();
  ctx.translate(shoulderX - 8, shoulderY + 6);
  ctx.rotate(-0.42);

  // Arrow fletchings sticking cleanly out top
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 2.1;
  for (let a = -4; a <= 4; a += 3.5) {
    ctx.beginPath();
    ctx.moveTo(a, -11);
    ctx.lineTo(a, -20);
    ctx.stroke();
    ctx.fillStyle = isGoldUnit ? '#2b2408' : '#1a1a1a';
    ctx.beginPath();
    ctx.moveTo(a - 2.5, -17);
    ctx.lineTo(a, -21);
    ctx.lineTo(a + 2.5, -17);
    ctx.closePath();
    ctx.fill();
  }

  // Quiver cylinder
  const qCol = isGoldUnit || u.armorTier >= 2 ? '#f5c218' : u.skin === 'classic' ? '#7a4a1e' : gearColor;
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

  // Top rim highlight
  ctx.fillStyle = isGoldUnit || u.armorTier >= 2 ? '#fff4a6' : accentColor;
  ctx.fillRect(-5.5, -12.5, 11, 2.5);
  ctx.restore();
}

function drawCrawlingDead(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  bodyColor: string,
  accentColor: string,
  time: number
): void {
  const crawl = Math.sin(time * 9 + u.id) * 6;
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 6.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-18, -5);
  ctx.lineTo(9, -8);
  ctx.stroke();
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.arc(16, -10, 7.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(19, -11, 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  ctx.moveTo(7, -7);
  ctx.lineTo(18 + crawl, -2);
  ctx.stroke();
}

function drawHeadgear(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  hx: number,
  hy: number,
  hr: number,
  gearColor: string,
  accentColor: string,
  isGoldUnit: boolean
): void {
  // 1. GOLDEN SPEARTON — REAL OFFICIAL HD HELMET SPRITE!
  if (u.type === 'golden_spearton') {
    const img = getLoadedImage(ASSETS.equip.goldSpeartonHelm);
    if (img) {
      ctx.drawImage(img, hx - 20, hy - 25, 34, 38);
      return;
    }
  }

  // 2. SPEARTON CLASSIC LV2-3 — REAL OFFICIAL HD GLADIATOR HELMET SPRITE!
  if (
    (u.type === 'spearton' || u.type === 'elite_spearton') &&
    u.skin === 'classic' &&
    u.armorTier >= 2
  ) {
    const img = getLoadedImage(ASSETS.equip.speartonHelm);
    if (img) {
      ctx.drawImage(img, hx - 20, hy - 26, 35, 38);
      return;
    }
  }

  // 3. OTHER SPEARTONS (Lv0-1, Skins, Spearton Dead, Stone Giant) — High-detail Corinthian Helm + Sweeping Plume!
  if (
    u.type === 'spearton' ||
    u.type === 'golden_spearton' ||
    u.type === 'elite_spearton' ||
    u.type === 'spearton_dead' ||
    u.type === 'giant_spearton_dead' ||
    u.type === 'stone_giant'
  ) {
    const helmColor =
      u.type === 'stone_giant'
        ? '#8c949e'
        : isGoldUnit
        ? '#f5c22e'
        : u.skin === 'classic'
        ? u.armorTier >= 1
          ? '#a3a8b0'
          : '#8a7352'
        : gearColor;
    const plumeCol = isGoldUnit ? '#f7e188' : u.skin === 'classic' ? '#d41b17' : accentColor;

    // Sweeping Spartan mohawk plume!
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

    // Sculpted Corinthian Helmet + nasal & cheek guards!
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

    // Glowing eye slit
    ctx.fillStyle = u.skin === 'ice' ? '#c7f7ff' : '#ffffff';
    ctx.beginPath();
    ctx.ellipse(hx + 4.5, hy - 1, 3.2, 1.8, -0.2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // 4. MAGIKILL — REAL OFFICIAL GOLDEN CONICAL WIZARD HAT (Classic Lv2-3) or Exact MagikillLegacy.png Tall Hat with Top Pom-Pom!
  if (u.type === 'magikill') {
    if (u.skin === 'classic' && u.armorTier >= 2) {
      const img = getLoadedImage(ASSETS.equip.magikillHat);
      if (img) {
        ctx.drawImage(img, hx - 16, hy - 26, 30, 29);
        return;
      }
    }
    ctx.fillStyle = u.skin === 'classic' ? (u.armorTier >= 1 ? '#b8941c' : '#0a0a0a') : gearColor;
    ctx.strokeStyle = '#18141e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(hx, hy - hr + 3, hr + 9.5, 3.8, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hx - hr - 1.5, hy - hr + 2);
    ctx.quadraticCurveTo(hx - 4, hy - hr - 11, hx - 1, hy - hr - 24);
    ctx.lineTo(hx + hr + 1.5, hy - hr + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Exact MagikillLegacy.png pom-pom ball at hat peak
    ctx.beginPath();
    ctx.arc(hx - 1, hy - hr - 26.5, 2.3, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // 5. SWORDWRATH — Iconic Jeweled Golden Helmet (Lv3) / Tiered Helm / Skin Headgear (matching user_control_swl.jpg!)
  if (u.type === 'swordwrath' || u.type === 'elite_swordwrath') {
    if (u.skin === 'classic' && u.armorTier >= 1) {
      const hCol = u.armorTier >= 3 ? '#dbb425' : u.armorTier === 2 ? '#b38b40' : '#8a9199';
      ctx.fillStyle = hCol;
      ctx.strokeStyle = '#332506';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(hx, hy - 1.5, hr + 2.2, Math.PI * 0.92, Math.PI * 2.08);
      ctx.lineTo(hx + hr + 3, hy - 1);
      ctx.quadraticCurveTo(hx, hy + 2, hx - hr - 2, hy - 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Iconic colorful royal jewels on Lv3 Swordwrath helmet!
      if (u.armorTier >= 3) {
        const gems = [
          { dx: -4, dy: -4, c: '#26c4ff' },
          { dx: 1, dy: -5.5, c: '#eb2f2f' },
          { dx: 6, dy: -4, c: '#a238ff' },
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

  // 6. GIANT LAVA / SKIN MASK (matching ref_ss5.png!)
  if (u.type === 'giant' && u.skin !== 'classic') {
    ctx.fillStyle = u.skin === 'lava' ? '#665b54' : gearColor;
    ctx.strokeStyle = '#1b1410';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(hx + 2, hy, hr + 1.5, -Math.PI * 0.65, Math.PI * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.ellipse(hx + 6, hy - 2, 3.5, 2, -0.2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // 7. MINION — Exact Minion2.png Cracked Bone Skull Helmet with Dorsal Crest & Dark Eye Socket!
  if (u.type === 'minion') {
    ctx.save();
    ctx.fillStyle = '#c8bfb0';
    ctx.strokeStyle = '#362d24';
    ctx.lineWidth = 1.5;
    // Skull dome + swept dorsal fin crest + jagged jaw cheek
    ctx.beginPath();
    ctx.moveTo(hx - hr + 1, hy - 2);
    ctx.quadraticCurveTo(hx - 3, hy - hr - 3, hx - 1, hy - hr - 9);
    ctx.quadraticCurveTo(hx + 7, hy - hr - 4, hx + hr + 3, hy - 1);
    ctx.lineTo(hx + hr + 1, hy + 7.5);
    ctx.lineTo(hx + 3, hy + 8.5);
    ctx.lineTo(hx + 1, hy + 3);
    ctx.lineTo(hx - 4, hy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Hollow dark skull eye socket
    ctx.fillStyle = '#120e0b';
    ctx.beginPath();
    ctx.ellipse(hx + 5.5, hy, 3.3, 2.3, 0.18, 0, Math.PI * 2);
    ctx.fill();
    // Fine bone crack line
    ctx.strokeStyle = '#3b3228';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(hx - 2, hy - 3);
    ctx.lineTo(hx + 2, hy - 6);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // 8. MERIC WHITE HEALER HOOD WITH GOLD TRIM
  if (u.type === 'meric') {
    ctx.fillStyle = '#1b202e';
    ctx.strokeStyle = '#ffe548';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx - 1, hy, hr + 2.8, Math.PI * 0.6, Math.PI * 2.15);
    ctx.fill();
    ctx.stroke();
    return;
  }

  // 9. MINER / ARCHIDON / SKIN HELMETS & FLOURISHES
  if (u.armorTier >= 1 || u.skin !== 'classic' || isGoldUnit || u.isChampion) {
    if (u.type === 'miner' && u.skin === 'classic' && u.armorTier >= 2) {
      // Iconic golden miner crown-cap / bandana
      ctx.fillStyle = '#f0c419';
      ctx.strokeStyle = '#473404';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(hx - hr - 3, hy - 3);
      ctx.lineTo(hx + hr + 4, hy - 7);
      ctx.lineTo(hx + hr + 1, hy - 1);
      ctx.lineTo(hx - hr - 2, hy + 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return;
    }

    ctx.fillStyle = isGoldUnit ? '#ffd038' : gearColor;
    ctx.strokeStyle = '#1a1510';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(hx, hy - 1, hr + 1.8, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();
    ctx.stroke();

    if (u.skin === 'savage' || u.isChampion) {
      ctx.strokeStyle = '#efe5cf';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(hx - 4, hy - hr);
      ctx.lineTo(hx - 9, hy - hr - 8);
      ctx.moveTo(hx + 4, hy - hr);
      ctx.lineTo(hx + 9, hy - hr - 8);
      ctx.stroke();
    } else if (u.skin === 'leaf') {
      ctx.fillStyle = '#24b838';
      ctx.beginPath();
      ctx.ellipse(hx - 3, hy - hr - 3, 6.5, 3, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff5719';
      ctx.beginPath();
      ctx.arc(hx + 2, hy - hr - 3, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (u.skin === 'ice') {
      ctx.fillStyle = '#9eeeff';
      ctx.beginPath();
      ctx.moveTo(hx - 4, hy - hr);
      ctx.lineTo(hx + 2, hy - hr - 10);
      ctx.lineTo(hx + 6, hy - hr);
      ctx.closePath();
      ctx.fill();
    } else if (u.skin === 'lava' || u.skin === 'pyroblaze') {
      ctx.fillStyle = '#ff7b14';
      ctx.beginPath();
      ctx.moveTo(hx - 5, hy - hr);
      ctx.lineTo(hx - 1, hy - hr - 10);
      ctx.lineTo(hx + 4, hy - hr - 3);
      ctx.lineTo(hx + 8, hy - hr - 9);
      ctx.lineTo(hx + 6, hy - hr);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawWeaponsAndArms(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  sx: number,
  sy: number,
  swingAngle: number,
  _walkCycle: number,
  bodyColor: string,
  gearColor: string,
  accentColor: string,
  isGoldUnit: boolean,
  isGiant: boolean,
  time: number
): void {
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = isGiant ? 10.0 : 6.0;

  // 1. MINER: Sweeping Iconic Curved Pickaxe!
  if (u.type === 'miner') {
    ctx.save();
    ctx.translate(sx + 2, sy + 2);
    ctx.rotate(swingAngle);
    drawLimb(ctx, 0, 0, 9, 6, 15, 2);

    // Handle
    ctx.strokeStyle = u.skin === 'classic' ? (u.weaponTier >= 3 ? '#e8bc1c' : '#734b24') : gearColor;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(11, 10);
    ctx.lineTo(19, -18);
    ctx.stroke();

    // Sweeping Pickaxe Blade
    ctx.fillStyle =
      u.skin !== 'classic'
        ? accentColor
        : u.weaponTier >= 3
        ? '#ffd926'
        : u.weaponTier >= 1
        ? '#d9e0e8'
        : '#8f969e';
    ctx.strokeStyle = '#291e09';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(5, -15);
    ctx.quadraticCurveTo(19, -24, 33, -10);
    ctx.quadraticCurveTo(19, -16, 8, -11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  // 2. ARCHIDON / GOLDEN ARCHIDON: Exact Archidon_sws.png low diagonal carry pose when walking/idle, LIVE ROTATING bow & string draw when aiming/shooting!
  if (u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon') {
    const isDrawing = u.state === 'attack' || u.isUserControlled;
    const drawBack =
      u.isUserControlled
        ? (u.bowDraw || 0) * 13
        : u.state === 'attack'
        ? Math.sin(u.attackAnimProgress * Math.PI) * 11
        : 0;

    if (!isDrawing) {
      // Exact Archidon_sws.png carry stance: arm down at waist holding bow tilted ~35 deg with horizontal arrow!
      drawLimb(ctx, sx, sy + 2, sx + 4, sy + 11, sx + 8, sy + 16);
      ctx.save();
      ctx.translate(sx + 5, sy + 13);
      ctx.rotate(0.76);
      ctx.strokeStyle = isGoldUnit ? '#141414' : u.skin === 'classic' ? '#0e0e0e' : gearColor;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.arc(-8, 0, 22, -Math.PI * 0.43, Math.PI * 0.43);
      ctx.stroke();
      ctx.strokeStyle = '#181818';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-3, -21);
      ctx.lineTo(-3, 21);
      ctx.stroke();
      ctx.restore();

      // Horizontal arrow gripped at hip
      ctx.strokeStyle = u.weaponTier >= 3 || isGoldUnit ? '#ff7b1a' : '#101010';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(sx - 6, sy + 17);
      ctx.lineTo(sx + 25, sy + 17);
      ctx.stroke();
      ctx.fillStyle = u.weaponTier >= 3 ? '#ff941a' : '#101010';
      ctx.beginPath();
      ctx.moveTo(sx + 23, sy + 14.5);
      ctx.lineTo(sx + 30, sy + 17);
      ctx.lineTo(sx + 23, sy + 19.5);
      ctx.closePath();
      ctx.fill();
      return;
    }

    // Rotate entire bow rig smoothly around shoulder to match live manual aim elevation!
    const aimRot = -(u.isUserControlled ? (u.aimAngle ?? 0.14) : 0.12);
    ctx.save();
    ctx.translate(sx, sy + 2);
    ctx.rotate(aimRot);

    drawLimb(ctx, 0, 0, 9, 2, 17, -1);
    drawLimb(ctx, 0, 0, 3 - drawBack, 3, 9 - drawBack, -1);

    // Large authentic SW:L curved recurve bow
    ctx.strokeStyle = isGoldUnit ? '#141414' : u.skin === 'classic' ? '#0e0e0e' : gearColor;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(6, -1, 21, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();

    if (isGoldUnit || u.weaponTier >= 2) {
      ctx.strokeStyle = isGoldUnit ? '#ffd933' : accentColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(6, -1, 21, -Math.PI * 0.25, Math.PI * 0.25);
      ctx.stroke();
    }

    // Bowstring pulling back smoothly
    ctx.strokeStyle = '#1c1c1c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(11, -21);
    ctx.lineTo(9 - drawBack, -1);
    ctx.lineTo(11, 19);
    ctx.stroke();

    // Nocked arrow (glows fiery orange when Lv3 / Golden / full charge!)
    const isFireArrow = u.weaponTier >= 3 || isGoldUnit;
    ctx.strokeStyle = isFireArrow ? '#ff7b1a' : '#121212';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(6 - drawBack, -1);
    ctx.lineTo(32 - drawBack * 0.35, -1);
    ctx.stroke();
    ctx.fillStyle = isFireArrow ? '#ff941a' : '#121212';
    ctx.beginPath();
    ctx.moveTo(30 - drawBack * 0.35, -4.5);
    ctx.lineTo(38 - drawBack * 0.35, -1);
    ctx.lineTo(30 - drawBack * 0.35, 2.5);
    ctx.closePath();
    ctx.fill();
    if (isFireArrow && drawBack > 3) {
      ctx.fillStyle = '#ffe53b';
      ctx.beginPath();
      ctx.arc(34 - drawBack * 0.35, -1, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // 3. SPEARTON / GOLDEN SPEARTON / SPEARTON DEAD / STONE GIANT: Official Shield + Spear (or Kopis!)
  if (
    u.type === 'spearton' ||
    u.type === 'golden_spearton' ||
    u.type === 'elite_spearton' ||
    u.type === 'spearton_dead' ||
    u.type === 'giant_spearton_dead' ||
    u.type === 'stone_giant'
  ) {
    // Spear / Kopis arm
    ctx.save();
    ctx.translate(sx, sy + 2);
    const jab = u.state === 'attack' ? Math.sin(u.attackAnimProgress * Math.PI) * 16 : 0;
    drawLimb(ctx, 0, 0, 9 + jab * 0.4, 3, 18 + jab, 0);

    if (u.hasSpear) {
      const spearImg =
        u.type === 'golden_spearton'
          ? getLoadedImage(ASSETS.equip.goldSpeartonSpear)
          : u.skin === 'classic' && u.weaponTier >= 2
          ? getLoadedImage(ASSETS.equip.speartonSpear)
          : null;

      if (spearImg) {
        ctx.save();
        ctx.translate(18 + jab, 1);
        ctx.rotate(u.state === 'attack' ? Math.PI * 0.45 : u.isBlocking ? Math.PI * 0.36 : 0.14);
        ctx.drawImage(spearImg, -5.5, -46, 11, 76);
        ctx.restore();
      } else {
        ctx.strokeStyle = u.skin === 'ice' ? '#70c4ff' : '#4a3017';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(-16 + jab, 5);
        ctx.lineTo(38 + jab, -3);
        ctx.stroke();
        ctx.fillStyle = isGoldUnit ? '#ffe24d' : u.skin !== 'classic' ? accentColor : '#e8eef5';
        ctx.strokeStyle = '#1c1814';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(35 + jab, -7);
        ctx.lineTo(50 + jab, -4);
        ctx.lineTo(35 + jab, 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else {
      // Curved Kopis short sword after spear throw!
      ctx.fillStyle = isGoldUnit ? '#ffd54f' : '#d6dde6';
      ctx.strokeStyle = '#1c1a18';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(14 + jab, 2);
      ctx.quadraticCurveTo(25 + jab, -6, 32 + jab, -1);
      ctx.lineTo(25 + jab, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // HUGE ICONIC CIRCULAR HOPLITE SHIELD!
    const shieldX = sx + (u.isBlocking ? 13 : 3);
    const shieldY = sy + (u.isBlocking ? 7 : 10);

    const shieldImg =
      u.type === 'golden_spearton'
        ? getLoadedImage(ASSETS.equip.goldSpeartonShield)
        : u.skin === 'classic' && u.armorTier >= 1 && u.type !== 'stone_giant'
        ? getLoadedImage(ASSETS.equip.speartonShield)
        : null;

    if (shieldImg) {
      const sw = u.isBlocking ? 28 : 30;
      const sh = u.isBlocking ? 34 : 36;
      ctx.drawImage(shieldImg, shieldX - sw * 0.5, shieldY - sh * 0.5, sw, sh);
    } else {
      drawCustomSkinShield(ctx, u, shieldX, shieldY, gearColor, accentColor, isGoldUnit);
    }
    return;
  }

  // 4. MAGIKILL / MERIC / DEADKAI: Exact MagikillLegacy.png Two-Handed Tall Vertical Staff!
  if (u.type === 'magikill' || u.type === 'meric' || u.type === 'deadkai') {
    const raise = u.state === 'attack' ? Math.sin(u.attackAnimProgress * Math.PI) * 14 : 0;
    // Both hands gripping vertical staff (upper & lower grip!)
    drawLimb(ctx, sx, sy + 2, sx + 7, sy + 1 - raise * 0.5, sx + 15, sy - 4 - raise);
    drawLimb(ctx, sx - 1, sy + 4, sx + 6, sy + 10 - raise * 0.3, sx + 15, sy + 7 - raise * 0.6);

    if (u.type === 'magikill' && u.skin === 'classic' && u.weaponTier >= 2) {
      const staffImg = getLoadedImage(ASSETS.equip.magikillStaff);
      if (staffImg) {
        ctx.drawImage(staffImg, sx + 8, sy - 26 - raise, 15, 72);
        return;
      }
    }

    ctx.strokeStyle =
      u.type === 'meric'
        ? '#e8c448'
        : u.type === 'deadkai'
        ? '#5b2287'
        : u.skin === 'classic'
        ? u.weaponTier >= 1
          ? '#c91a1a'
          : '#0e0e0e'
        : gearColor;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(sx + 15, 1 - raise * 0.4);
    ctx.lineTo(sx + 16, sy - 19 - raise);
    ctx.stroke();

    // Base staff chalice crown / magical orb
    if (u.type === 'magikill' && u.skin === 'classic' && u.weaponTier === 0) {
      ctx.fillStyle = '#0e0e0e';
      ctx.fillRect(sx + 12.5, sy - 22 - raise, 7, 4.5);
    } else {
      const orbColor =
        u.type === 'meric'
          ? '#5ef59b'
          : u.type === 'deadkai'
          ? '#c26eff'
          : u.skin !== 'classic'
          ? accentColor
          : '#ff9514';
      ctx.fillStyle = orbColor;
      ctx.beginPath();
      ctx.arc(sx + 16, sy - 21 - raise, 5.2 + Math.sin(time * 9) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  // 5. GIANT / GIANT DEAD: Huge Spiked Skull War-Club over shoulder!
  if (u.type === 'giant' || u.type === 'giant_dead') {
    ctx.save();
    ctx.translate(sx + 4, sy + 2);
    ctx.rotate(swingAngle - 0.12);
    drawLimb(ctx, 0, 0, 10, 7, 17, -1);

    if (u.skin === 'classic' && u.type === 'giant') {
      const clubImg = getLoadedImage(ASSETS.equip.giantClub);
      if (clubImg) {
        ctx.save();
        ctx.translate(13, -4);
        ctx.rotate(-0.2);
        ctx.drawImage(clubImg, -26, -28, 36, 33);
        ctx.restore();
        ctx.restore();
        return;
      }
    }

    // Skinned / Giant Dead colossal club
    ctx.fillStyle = u.skin === 'lava' ? '#7a1c0c' : u.skin === 'ice' ? '#5cbce8' : u.skin !== 'classic' ? gearColor : '#4f4f54';
    ctx.strokeStyle = '#141212';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, 6);
    ctx.lineTo(18, -32);
    ctx.lineTo(35, -28);
    ctx.lineTo(22, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Spikes
    ctx.fillStyle = accentColor;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(31, -24 + k * 8);
      ctx.lineTo(40, -21 + k * 8);
      ctx.lineTo(29, -18 + k * 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // 6. DEAD / RISER / TOXIC / POUNCER: Outstretched zombie claws!
  if (u.type === 'dead' || u.type === 'riser_dead' || u.type === 'toxic_dead' || u.type === 'pouncer_dead') {
    const reach = Math.sin(time * 8 + u.id) * 4 + (u.state === 'attack' ? Math.sin(u.attackAnimProgress * Math.PI) * 11 : 0);
    drawLimb(ctx, sx, sy + 2, sx + 10, sy + 1, sx + 19 + reach, sy - 2);
    drawLimb(ctx, sx, sy + 5, sx + 9, sy + 8, sx + 17 + reach * 0.7, sy + 6);
    return;
  }

  // 7. SWORDWRATH / CLUBMAN / NATIVE SPEARMAN / MINION!
  ctx.save();
  ctx.translate(sx + 1, sy + 2);
  if (u.isBlocking) {
    // Exact Swordwrath_Block.png: two-handed vertical defensive blade raised straight before face!
    drawLimb(ctx, 0, 0, 8, 5, 13, -1);
    drawLimb(ctx, -2, 1, 6, 7, 13, 3);
    const guardCol = u.skin === 'classic' ? '#c99b18' : accentColor;
    const bladeCol =
      u.skin !== 'classic'
        ? accentColor
        : u.weaponTier >= 3
        ? '#e8c426'
        : u.weaponTier >= 2
        ? '#e0e6ed'
        : '#141414';
    ctx.strokeStyle = '#140f08';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(14, 9);
    ctx.lineTo(14, -24);
    ctx.stroke();
    ctx.strokeStyle = bladeCol;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(14, 8);
    ctx.lineTo(14, -23);
    ctx.stroke();
    ctx.fillStyle = guardCol;
    ctx.fillRect(9, 2, 10, 3.6);
    ctx.strokeStyle = 'rgba(255, 248, 200, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(16, -7, 12, -0.9, 0.9);
    ctx.stroke();
  } else {
    // 3-hit combo & overhead leap slash kinematics!
    const comboAngle =
      u.state === 'leap'
        ? swingAngle * 1.28 - 0.35
        : u.state === 'attack' && u.attackVariant === 1
        ? -swingAngle * 0.92 + 0.2
        : u.state === 'attack' && u.attackVariant === 2
        ? swingAngle * 1.18 - 0.25
        : swingAngle;
    ctx.rotate(comboAngle);
    drawLimb(ctx, 0, 0, 8, 6, 15, 4);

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
    } else if (u.type === 'minion') {
      // Exact Minion2.png: brown wrapped handle + jagged barbed lightning-forked silver blade!
      ctx.strokeStyle = '#8a6220';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(9, 9);
      ctx.lineTo(17, 2);
      ctx.stroke();
      ctx.fillStyle = '#c4c7cc';
      ctx.strokeStyle = '#323438';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(16, 2);
      ctx.lineTo(24, -4);
      ctx.lineTo(22, -6);
      ctx.lineTo(31, -9);
      ctx.lineTo(38, -21);
      ctx.lineTo(34, -9);
      ctx.lineTo(39, -8);
      ctx.lineTo(30, -5);
      ctx.lineTo(25, -2);
      ctx.lineTo(18, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (u.type === 'native_spearman') {
      ctx.strokeStyle = '#6b4423';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, 5);
      ctx.lineTo(30, -2);
      ctx.stroke();
      ctx.fillStyle = '#d4d0c7';
      ctx.beginPath();
      ctx.moveTo(28, -6);
      ctx.lineTo(38, -2);
      ctx.lineTo(28, 2);
      ctx.closePath();
      ctx.fill();
    } else {
      const bladeLen = 23 + u.weaponTier * 2.8;
      const isBaseSword = u.skin === 'classic' && u.weaponTier <= 1;
      const bladeCol =
        u.skin === 'lava'
          ? '#ff5a14'
          : u.skin === 'ice'
          ? '#7ce8ff'
          : u.skin === 'voltaic'
          ? '#5ecbff'
          : u.skin === 'vamp'
          ? '#d61c3c'
          : u.skin === 'leaf'
          ? '#30bd42'
          : u.skin === 'pyroblaze'
          ? '#ffaa1d'
          : u.weaponTier >= 3
          ? '#e5be24'
          : u.weaponTier >= 2
          ? '#d9e0e8'
          : '#0e0e0e';

      if (isBaseSword) {
        // Exact Swordwrath_SWS.png: straight tapered black-steel blade + flared trapezoidal golden crossguard + oval pommel!
        ctx.fillStyle = '#a87608';
        ctx.beginPath();
        ctx.ellipse(9, 8.5, 4.4, 2.2, -0.68, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(12, 1);
        ctx.lineTo(16, -3);
        ctx.lineTo(17.5, 2.5);
        ctx.lineTo(22, 6);
        ctx.lineTo(18.5, 9.2);
        ctx.lineTo(14.5, 4.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = bladeCol;
        ctx.beginPath();
        ctx.moveTo(15.5, 2.5);
        ctx.lineTo(16 + bladeLen * 0.92, -bladeLen * 0.85);
        ctx.lineTo(18, 5.2);
        ctx.closePath();
        ctx.fill();
      } else {
        // Lv2 Broadsword / Lv3 Jeweled Curved Scimitar (exact User_Control_in_SWL.png!) / Skinned Blade
        ctx.strokeStyle = u.skin === 'classic' ? '#c99b18' : accentColor;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(12, 1);
        ctx.lineTo(19, 6);
        ctx.stroke();

        ctx.fillStyle = bladeCol;
        ctx.strokeStyle = '#332506';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(15, 2);
        ctx.quadraticCurveTo(18 + bladeLen * 0.55, -bladeLen * 0.35, 16 + bladeLen * 0.88, -bladeLen * 0.9);
        ctx.quadraticCurveTo(14 + bladeLen * 0.72, -bladeLen * 0.18, 17, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Iconic jewels on Lv3 classic Swordwrath scimitar (ruby, sapphire, amethyst!)
        if (u.skin === 'classic' && u.weaponTier >= 3) {
          ctx.fillStyle = '#e82a2a';
          ctx.beginPath();
          ctx.arc(23.5, -5.5, 1.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#26b7ff';
          ctx.beginPath();
          ctx.arc(27, -9.5, 1.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#9932ff';
          ctx.beginPath();
          ctx.arc(31, -14, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (
        (u.state === 'attack' && u.attackAnimProgress > 0.32 && u.attackAnimProgress < 0.76) ||
        (u.state === 'leap' && u.attackAnimProgress > 0.50 && u.attackAnimProgress < 0.94)
      ) {
        ctx.strokeStyle =
          u.state === 'leap'
            ? 'rgba(255, 234, 72, 0.95)'
            : u.rageTimer > 0
            ? 'rgba(255, 58, 32, 0.82)'
            : 'rgba(255, 248, 210, 0.68)';
        ctx.lineWidth = u.state === 'leap' ? 7.2 : 4.2;
        ctx.beginPath();
        ctx.arc(10, 0, bladeLen * (u.state === 'leap' ? 1.18 : 0.98), u.state === 'leap' ? -2.2 : -1.5, 0.65);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function drawCustomSkinShield(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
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

  // Exact Spearton_SwL.png Lv0 Base Wooden Plank Shield with 2 horizontal bolted bars!
  if (u.skin === 'classic' && u.type !== 'stone_giant' && !isGoldUnit && u.armorTier <= 0) {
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
    // Vertical plank seams
    ctx.strokeStyle = 'rgba(40, 18, 2, 0.55)';
    ctx.lineWidth = 1.4;
    for (let px = -9; px <= 9; px += 4.5) {
      ctx.beginPath();
      ctx.moveTo(px, -ry);
      ctx.lineTo(px, ry);
      ctx.stroke();
    }
    // 2 Horizontal wooden cross-braces with dark bolt rivets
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

  // Outer shield ring & dome
  ctx.fillStyle =
    u.type === 'stone_giant'
      ? '#8a9199'
      : u.skin === 'leaf'
      ? '#1d8c2f'
      : u.skin === 'ice'
      ? '#4b6ce0'
      : u.skin === 'lava'
      ? '#4f120b'
      : u.skin === 'savage'
      ? '#b3621c'
      : u.skin === 'salvage'
      ? '#735334'
      : u.skin === 'undead'
      ? '#d4ccb8'
      : isGoldUnit
      ? '#f5c22e'
      : '#858a91';
  ctx.strokeStyle = u.skin === 'classic' ? '#c21b17' : u.skin === 'ice' ? '#9beeff' : accentColor;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Skin-specific emblem (from skin_menu.png!)
  if (u.skin === 'classic' || isGoldUnit) {
    ctx.strokeStyle = '#e0b828';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.75, 5);
    ctx.lineTo(0, -6);
    ctx.lineTo(rx * 0.75, 5);
    ctx.stroke();
  } else if (u.skin === 'ice') {
    ctx.fillStyle = '#c4f5ff';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 4 - 2, ry - 2);
      ctx.lineTo(i * 4, ry + 7);
      ctx.lineTo(i * 4 + 2, ry - 2);
      ctx.closePath();
      ctx.fill();
    }
  } else if (u.skin === 'lava' || u.skin === 'pyroblaze') {
    ctx.strokeStyle = '#ff9814';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-7, -8);
    ctx.lineTo(2, 0);
    ctx.lineTo(-4, 9);
    ctx.moveTo(2, 0);
    ctx.lineTo(8, -5);
    ctx.stroke();
  } else if (u.skin === 'leaf') {
    ctx.fillStyle = '#ff4d14';
    ctx.beginPath();
    ctx.arc(-4, -5, 2.5, 0, Math.PI * 2);
    ctx.arc(5, 3, 2.5, 0, Math.PI * 2);
    ctx.arc(-3, 7, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = gearColor;
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawUnitOverlays(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  screenX: number,
  baseY: number,
  s: number,
  time: number
): void {
  if (u.state === 'dead' || u.id === 0) return;

  const topY = baseY - (u.type === 'final_boss' ? 118 : 70) * s;

  // ICONIC FLOATING 3D GOLDEN STAR ABOVE USER-CONTROLLED UNIT (matching user_control_swl.jpg & ref_ss5.png!)
  if (u.isUserControlled) {
    const bounce = Math.sin(time * 7) * 3.5;
    drawFivePointStar(ctx, screenX, topY - 18 + bounce, 11, 4.8, 1, '#ffe12b', '#b86e00', 1.8);
  }

  // AUTHENTIC CRISP STICK WAR: LEGACY HEALTH BAR (lime green for allies, bright red for enemies!)
  const showBar =
    u.hp < u.maxHp ||
    u.isUserControlled ||
    u.type === 'giant' ||
    u.type === 'griffon' ||
    u.type === 'final_boss' ||
    u.type === 'kai_rider' ||
    u.isChampion;

  if (showBar) {
    const barW = Math.min(82, 30 * s);
    const barH = s > 1.5 ? 7 : 5;
    const ratio = Math.max(0, Math.min(1, u.hp / u.maxHp));
    ctx.fillStyle = '#111111';
    ctx.fillRect(screenX - barW / 2 - 1.5, topY - 6, barW + 3, barH + 3);
    ctx.fillStyle = u.team === 'player' ? '#58e324' : '#f02424';
    ctx.fillRect(screenX - barW / 2, topY - 4.5, barW * ratio, barH);
  }

  // Stun stars spinning
  if (u.stunTimer > 0) {
    ctx.fillStyle = '#ffe552';
    for (let i = 0; i < 3; i++) {
      const a = time * 6 + (i * Math.PI * 2) / 3;
      const sx = screenX + Math.cos(a) * 13 * s;
      const sy = topY + 2 + Math.sin(a) * 3.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Pyroblaze explosive tags
  if (u.pyroTags > 0) {
    for (let i = 0; i < u.pyroTags; i++) {
      ctx.fillStyle = '#ff6a00';
      ctx.beginPath();
      ctx.arc(screenX - (u.pyroTags - 1) * 4 + i * 8, topY - 11, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawSkinPreviewStickman(
  canvas: HTMLCanvasElement,
  unitType: BattleUnit['type'],
  skin: SkinId,
  tier = 3,
  selected = false
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const scaleByUnit: Partial<Record<BattleUnit['type'], number>> = {
    giant: 0.72,
    magikill: 0.84,
    spearton: 0.9,
    swordwrath: 0.94,
    archidon: 0.92,
    miner: 0.88,
  };
  const scale = ((scaleByUnit[unitType] ?? 0.9) * Math.min(w, h)) / 74;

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
    weaponTier: tier,
    armorTier: tier,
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

  drawStickmanUnit(ctx, mock, w * 0.52, h * 0.88, performance.now() * 0.001);
}

export function drawStatuePreviewCanvas(
  canvas: HTMLCanvasElement,
  model: string,
  stoneColor: string,
  highlightColor: string,
  texture: StatueTextureId = 'classic'
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const url = getStatueAssetUrl(model as StatueModelId, texture);
  const img = getLoadedImage(url);
  if (img) {
    const pad = 6;
    const availW = w - pad * 2;
    const availH = h - pad * 2;
    const ratio = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
    const dw = img.naturalWidth * ratio;
    const dh = img.naturalHeight * ratio;
    ctx.save();
    // Apply texture color grading when using base grey statue sprite
    const hasNativeVariant = Boolean(ASSETS.statueVariants[`${model}:${texture}`]);
    if (!hasNativeVariant && texture !== 'classic') {
      if (texture === 'golden') ctx.filter = 'sepia(1) saturate(4.2) brightness(1.18) hue-rotate(-8deg)';
      else if (texture === 'glacial') ctx.filter = 'sepia(1) saturate(3.2) hue-rotate(162deg) brightness(1.18)';
      else if (texture === 'burning') ctx.filter = 'sepia(1) saturate(4.8) hue-rotate(-36deg) brightness(0.92)';
    }
    ctx.drawImage(img, (w - dw) * 0.5, h - dh - pad, dw, dh);
    ctx.restore();
    return;
  }

  // Trigger redraw once image loads!
  const pending = new Image();
  pending.onload = () => drawStatuePreviewCanvas(canvas, model, stoneColor, highlightColor, texture);
  pending.src = url;

  // Immediate sculpted rock silhouette fallback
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
}
