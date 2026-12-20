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

  // OFFICIAL HD TRANSPARENT FULL-BODY SPRITE MODELS:
  // 1) All 12 Official Special / Dead / Boss Units (Final Boss, Griffon, Kai Rider, Stone Giant, Meric, Deadkai, Spearton Dead, Toxic Dead, Dead, Riser Dead, Native Spearman, Minion, Clubman)
  // 2) All 5 Official Transparent Skinned Giants (Leaf, Ice, Savage, Undead, Voltaic)!
  const officialFullUrl =
    u.state !== 'crawling'
      ? ASSETS.unitSprites[u.type] || null
      : null;

  if (officialFullUrl) {
    const drawn = drawOfficialUnitSprite(ctx, u, officialFullUrl, screenX, baseY, s, fallAngle, time);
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
        ? '#141714'
        : u.type === 'pouncer_dead'
        ? '#395e34'
        : u.type === 'deadkai'
        ? '#172b36'
        : '#0f0f0f';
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
    // Official SW:L keeps pure crisp dark stickman silhouette so vibrant skin armor pops 1:1!
    if (u.skin === 'vamp') bodyColor = u.team === 'player' ? '#0a070c' : '#5e1424';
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
  const walkPhase = u.animTime * (u.moveSpeed * (isGiant ? 0.072 : 0.088));
  const walkCycle = walking ? Math.sin(walkPhase) : 0;
  const breathe = Math.sin(u.animTime * 3.2 + u.id) * 1.1;

  const isLeaping = u.state === 'leap';
  const leapP = isLeaping ? u.attackAnimProgress : 0;
  const isGiantStomp = isGiant && (u.earthquakeAnimTimer || 0) > 0;
  const giantStompP = isGiantStomp ? 1 - (u.earthquakeAnimTimer || 0) / 0.72 : 0;
  const giantAtkLean =
    isGiant && u.state === 'attack'
      ? u.attackAnimProgress < 0.38
        ? -7 * (u.attackAnimProgress / 0.38)
        : u.attackAnimProgress < 0.68
        ? -7 + 16 * ((u.attackAnimProgress - 0.38) / 0.30)
        : 9 * (1 - (u.attackAnimProgress - 0.68) / 0.32)
      : isGiantStomp
      ? giantStompP < 0.42
        ? -6 * (giantStompP / 0.42)
        : giantStompP < 0.64
        ? -6 + 11 * ((giantStompP - 0.42) / 0.22)
        : 5 * (1 - (giantStompP - 0.64) / 0.36)
      : 0;

  const hunch =
    u.type === 'magikill' || u.type === 'deadkai'
      ? 9
      : isGiant
      ? 13 + giantAtkLean
      : u.type === 'pouncer_dead'
      ? 10
      : isLeaping
      ? leapP < 0.58 ? 8 : 13
      : 3;
  const crouch =
    u.type === 'pouncer_dead'
      ? 7
      : u.isBlocking
      ? 3
      : isLeaping && leapP > 0.78
      ? 5
      : isGiant && u.state === 'attack' && u.attackAnimProgress >= 0.45 && u.attackAnimProgress <= 0.75
      ? 4.5
      : isGiantStomp && giantStompP >= 0.48 && giantStompP <= 0.72
      ? 5.5
      : 0;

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

  // ---- GIANT DRAGGED CORPSE & OVER-THE-SHOULDER CORPSE SLAM (iconic SW:L Giant signature!) ----
  if (isGiant && u.type !== 'stone_giant') {
    drawGiantDraggedCorpse(
      ctx,
      u,
      hipX,
      hipY,
      shoulderX,
      shoulderY,
      walkCycle,
      u.type === 'giant' && u.team === 'enemy' ? '#121212' : bodyColor
    );
  }

  // ---- BACK & FRONT CHUNKY ROUNDED LEGS + ICONIC FLAT CAPSULE BOOTS/FEET! ----
  const legW = isGiant ? 10.5 : 7.0;
  const footLen = isGiant ? 9.5 : 6.8;
  const legSwing = walking ? walkCycle * 11.5 : 5.5;
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = legW;

  if (isLeaping && u.jumpZ > 4) {
    drawLegWithFoot(ctx, hipX, hipY, hipX - 8, hipY + 9, hipX - 15, hipY + 18, footLen);
    drawLegWithFoot(ctx, hipX, hipY, hipX + 11, hipY + 3, hipX + 6, hipY + 13, footLen);
  } else if (isGiantStomp) {
    // Authentic SW:L Giant Earthquake Stomp: lift massive front leg high, then STOMP straight down!
    const stompLift =
      giantStompP < 0.42
        ? Math.sin((giantStompP / 0.42) * Math.PI * 0.5) * 20
        : giantStompP < 0.58
        ? 20 * (1 - (giantStompP - 0.42) / 0.16)
        : 0;
    const stompFwd = giantStompP < 0.42 ? 12 : 14;
    drawLegWithFoot(ctx, hipX, hipY, hipX - 6, hipY + 12, hipX - 9, -3, footLen);
    drawLegWithFoot(
      ctx,
      hipX,
      hipY,
      hipX + stompFwd * 0.85,
      hipY + 8 - stompLift * 0.65,
      hipX + stompFwd,
      -3 - stompLift,
      footLen
    );
    if (giantStompP >= 0.52 && giantStompP <= 0.85) {
      const ringT = (giantStompP - 0.52) / 0.33;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 195, 70, ${Math.max(0, 0.85 - ringT * 0.85)})`;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(hipX + stompFwd + 4, -2, 12 + ringT * 36, 4 + ringT * 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    const backFootX = hipX - (walking ? legSwing : 5.5);
    const frontFootX = hipX + (walking ? legSwing : 6.5);
    const liftAmp = isGiant ? 6.2 : 4;
    const backLift = walking ? Math.max(0, -walkCycle) * liftAmp : 0;
    const frontLift = walking ? Math.max(0, walkCycle) * liftAmp : 0;

    drawLegWithFoot(ctx, hipX, hipY, (hipX + backFootX) * 0.5 + 2.5, hipY + 12, backFootX, -3 - backLift, footLen);
    drawLegWithFoot(ctx, hipX, hipY, (hipX + frontFootX) * 0.5 + 4, hipY + 11, frontFootX, -3 - frontLift, footLen);
  }

  // ---- FLOWING CAPE / ROBE (Official Vamp deep purple + electric cyan trim, Champion crimson) ----
  if (u.skin === 'vamp' || u.isChampion) {
    ctx.save();
    ctx.fillStyle = u.skin === 'vamp' ? '#4a0933' : '#851018';
    ctx.strokeStyle = u.skin === 'vamp' ? '#35f3ff' : '#d4a12a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 3, shoulderY + 1);
    ctx.lineTo(shoulderX - 17 - Math.sin(time * 7 + u.id) * 3.5, hipY + 15);
    ctx.lineTo(hipX - 2, hipY + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // ---- CHUNKY SOLID TORSO ----
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = isGiant ? 13.5 : 9.2;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(shoulderX, shoulderY);
  ctx.stroke();

  // Skin-specific torso details (Undead skeletal ribs w/ cyan soul glow, Lava magma veins, Pyroblaze embers, Voltaic sparks!)
  if (u.skin === 'undead') {
    ctx.strokeStyle = '#e5dec6';
    ctx.lineWidth = 1.9;
    for (let r = 0; r < 3; r++) {
      const ry = shoulderY + 5 + r * 4.5;
      ctx.beginPath();
      ctx.moveTo(shoulderX - 4, ry);
      ctx.lineTo(shoulderX + 4, ry);
      ctx.stroke();
    }
    ctx.fillStyle = '#6ef2ff';
    ctx.beginPath();
    ctx.arc(shoulderX, shoulderY + 9, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (u.skin === 'savage') {
    ctx.strokeStyle = '#c95d12';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 4, shoulderY + 4);
    ctx.lineTo(hipX + 4, hipY - 3);
    ctx.stroke();
  } else if (u.skin === 'lava') {
    ctx.strokeStyle = '#ff9d1a';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 1, shoulderY + 3);
    ctx.lineTo(hipX + 2, (shoulderY + hipY) * 0.5);
    ctx.lineTo(hipX - 1, hipY - 3);
    ctx.stroke();
  } else if (u.skin === 'pyroblaze') {
    // Official SW:L Wiki: Pyroblaze units constantly emit glowing embers from their bodies!
    for (let e = 0; e < 3; e++) {
      const p = (time * 1.9 + e * 0.34 + u.id * 0.17) % 1;
      const ex = (Math.sin(time * 5 + e * 2.1 + u.id) * 9);
      const ey = -16 - p * 44;
      ctx.fillStyle = p < 0.5 ? '#fff054' : '#ff7314';
      ctx.globalAlpha = alpha * (1 - p);
      ctx.beginPath();
      ctx.arc(ex, ey, 2.3 * (1 - p * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = alpha;
  } else if (u.skin === 'voltaic') {
    // Subtle crackling electric cyan spark around torso!
    const sp = Math.sin(time * 18 + u.id);
    if (sp > 0.35) {
      ctx.strokeStyle = '#5eeeff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(shoulderX - 6, shoulderY + 4);
      ctx.lineTo(shoulderX - 1, shoulderY + 9);
      ctx.lineTo(shoulderX - 5, shoulderY + 14);
      ctx.stroke();
    }
  } else if (u.skin === 'vamp') {
    // Subtle glowing electric cyan chaos rune on chest
    ctx.strokeStyle = '#35f3ff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 2, shoulderY + 6);
    ctx.lineTo(shoulderX + 2, shoulderY + 12);
    ctx.stroke();
  }

  // ---- ARCHIDON QUIVER SLUNG BEHIND BACK (100% OFFICIAL EXTRACTED QUIVER PNGs FOR ALL 10 SKINS!) ----
  if (u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon') {
    drawArchidonQuiver(ctx, u, shoulderX, shoulderY, gearColor, accentColor, isGoldUnit);
  }

  // ---- ROUND SOLID HEAD ----
  const headR = isGiant ? 11.2 : 8.6;
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.arc(headX, headY, headR, 0, Math.PI * 2);
  ctx.fill();

  // Expressive glowing eyes for skins & Pouncer Dead
  if (u.type === 'pouncer_dead' || u.skin === 'vamp' || u.skin === 'voltaic' || u.skin === 'lava' || u.skin === 'pyroblaze' || u.skin === 'undead') {
    ctx.fillStyle =
      u.type === 'pouncer_dead'
        ? '#ffe838'
        : u.skin === 'vamp'
        ? '#35f3ff'
        : u.skin === 'voltaic'
        ? '#5eeeff'
        : u.skin === 'undead'
        ? '#6ef2ff'
        : '#ffaa1d';
    ctx.beginPath();
    ctx.ellipse(headX + headR * 0.44, headY - 1, 2.4, 1.6, -0.25, 0, Math.PI * 2);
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

function drawOfficialUnitSprite(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  url: string,
  screenX: number,
  baseY: number,
  s: number,
  fallAngle: number,
  time: number
): boolean {
  const img = getLoadedImage(url);
  if (!img) return false;

  const isBig =
    u.type === 'final_boss' ||
    u.type === 'griffon' ||
    u.type === 'kai_rider' ||
    u.type === 'stone_giant' ||
    u.type === 'giant' ||
    u.type === 'giant_spearton_dead';

  const walking = u.state === 'move' || u.state === 'return_gold';
  const freq = isBig ? 5.2 : 9.4;
  const stompBob = walking ? Math.abs(Math.sin(u.animTime * freq)) * (isBig ? 7.5 : 4.2) : Math.sin(time * 2.8 + u.id) * 1.4;
  const walkRock = walking ? Math.sin(u.animTime * freq) * (isBig ? 0.055 : 0.075) : 0;
  const atkP = u.state === 'attack' ? u.attackAnimProgress : 0;
  const swingTilt =
    u.state === 'attack'
      ? atkP < 0.34
        ? -0.22 * (atkP / 0.34)
        : -0.22 + 0.48 * Math.sin(((atkP - 0.34) / 0.66) * Math.PI)
      : 0;
  const lungeX = u.state === 'attack' ? Math.sin(atkP * Math.PI) * (isBig ? 12 : 9) * u.facing : 0;

  // Verified natural facing of each official transparent PNG:
  // final_boss & deadkai face LEFT (-1); all other official unit PNGs face RIGHT (+1)!
  const spriteNaturalFacing = u.type === 'final_boss' || u.type === 'deadkai' ? -1 : 1;
  const heightMap: Partial<Record<BattleUnit['type'], number>> = {
    final_boss: 114,
    griffon: 100,
    kai_rider: 98,
    giant: 94,
    stone_giant: 94,
    giant_spearton_dead: 86,
    meric: 72,
    deadkai: 78,
    spearton_dead: 74,
    toxic_dead: 68,
    dead: 64,
    riser_dead: 64,
    native_spearman: 74,
    minion: 62,
    clubman: 62,
  };
  const targetH = (heightMap[u.type] ?? 72) * s;
  const aspect = img.naturalWidth / img.naturalHeight;
  const drawW = targetH * aspect;
  const drawH = targetH;

  ctx.save();
  ctx.translate(screenX + lungeX, baseY - stompBob);
  if (fallAngle !== 0) ctx.rotate(fallAngle);
  ctx.scale(u.facing * spriteNaturalFacing, 1);
  ctx.rotate(walkRock + swingTilt);

  if (u.hitFlashTimer > 0) {
    ctx.filter = 'brightness(2.4) contrast(1.2)';
  } else if (u.freezeTimer > 0) {
    ctx.filter = 'hue-rotate(170deg) saturate(1.8) brightness(1.3)';
  } else if (u.rageTimer > 0 || u.madnessTimer > 0) {
    ctx.filter = 'drop-shadow(0 0 8px rgba(255,60,20,0.85))';
  }
  ctx.drawImage(img, -drawW * 0.5, -drawH + 5, drawW, drawH);
  ctx.filter = 'none';

  // Stuck arrows directly on official sprite!
  for (const sa of u.stuckArrows) {
    ctx.save();
    ctx.translate(sa.offsetX * u.facing * spriteNaturalFacing, -sa.offsetY);
    ctx.rotate(sa.angle);
    ctx.strokeStyle = '#1f1812';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-16, 0);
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
    // Leaf skin woven vine & orange blossom sack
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
  } else if (u.skin === 'salvage') {
    // Salvage bolted wooden plank crate-bag with riveted scrap iron straps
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
  } else if (u.skin === 'undead') {
    // Undead bleached rib-bone cage holding a glowing cyan soul gem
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
      u.skin === 'classic'
        ? u.armorTier >= 2
          ? '#e8c125'
          : '#b88f46'
        : u.skin === 'ice'
        ? '#4c58d4'
        : u.skin === 'savage'
        ? '#c95d12'
        : u.skin === 'lava'
        ? '#591008'
        : u.skin === 'pyroblaze'
        ? '#1a1715'
        : u.skin === 'voltaic'
        ? '#bda06d'
        : u.skin === 'vamp'
        ? '#6e114c'
        : gearColor;

    ctx.fillStyle = sackColor;
    ctx.strokeStyle =
      u.skin === 'vamp'
        ? '#35f3ff'
        : u.skin === 'ice'
        ? '#9ceeff'
        : u.skin === 'pyroblaze'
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

    // Skin-authentic surface details on sack
    if (u.skin === 'vamp') {
      // Electric cyan lightning veins across deep purple chaos sack
      ctx.strokeStyle = '#35f3ff';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(-sackW * 0.35, -2);
      ctx.lineTo(-2, -4);
      ctx.lineTo(5, 3);
      ctx.lineTo(sackW * 0.3, -1);
      ctx.stroke();
    } else if (u.skin === 'voltaic') {
      // Riveted brass straps + glowing sky-blue Tesla core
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
    } else if (u.skin === 'lava' || u.skin === 'pyroblaze') {
      // Glowing molten magma veins / roaring embers
      ctx.strokeStyle = u.skin === 'pyroblaze' ? '#fff04d' : '#ffaa1d';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-sackW * 0.3, -4);
      ctx.lineTo(2, 1);
      ctx.lineTo(sackW * 0.25, -3);
      ctx.moveTo(2, 1);
      ctx.lineTo(-4, 5);
      ctx.stroke();
    } else if (u.skin === 'savage') {
      // Ivory bone fangs & emerald gem clasp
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
    } else if (u.skin === 'ice') {
      // Bright white 4-point glacial frost sparkle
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
  ctx.restore();
}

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
    // Authentic SW:L Giant Attack #2: Whip dragged corpse HIGH over shoulder and SLAM down onto enemies!
    const p = u.attackAnimProgress;
    // Angle of back arm from shoulder: starts at +2.35 rad (down-back), whips to -1.95 rad (high overhead), slams to +0.62 rad (front ground), returns to +2.35 rad!
    let armAngle: number;
    if (p < 0.40) {
      const t = p / 0.40;
      const ease = t * t * (3 - 2 * t);
      armAngle = 2.35 - 4.30 * ease;
    } else if (p < 0.68) {
      const t = (p - 0.40) / 0.28;
      const ease = t * t;
      armAngle = -1.95 + 2.57 * ease;
    } else {
      const t = (p - 0.68) / 0.32;
      armAngle = 0.62 + 1.73 * t;
    }

    ctx.save();
    ctx.translate(shoulderX - 3, shoulderY + 3);
    ctx.rotate(armAngle);
    // Giant's massive swinging arm
    ctx.lineWidth = 9.0;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(25, 0);
    ctx.stroke();
    // Corpse held by ankle at (25, 0), flailing outward along the arc
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(25, 0);
    ctx.lineTo(48, 3);
    // Corpse bent leg
    ctx.moveTo(31, 1);
    ctx.lineTo(36, -11);
    ctx.lineTo(43, -4);
    // Corpse flailing arms
    ctx.moveTo(46, 3);
    ctx.lineTo(59, -4);
    ctx.moveTo(46, 3);
    ctx.lineTo(58, 9);
    ctx.stroke();
    // Corpse head
    ctx.beginPath();
    ctx.arc(51, 3, 6.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Motion swoosh during the downward slam
    if (p >= 0.42 && p <= 0.72) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 240, 200, 0.45)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(shoulderX + 6, shoulderY + 6, 48, -1.6, 0.55);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // Idle / Walk / Club-Smash: exact Giant_SWS-SWL.png pose — long back arm dragging limp corpse behind heels!
  const dragBob = Math.abs(walkCycle) * 2.2;
  ctx.lineWidth = 8.8;
  ctx.beginPath();
  ctx.moveTo(shoulderX - 4, shoulderY + 6);
  ctx.lineTo(hipX - 18, -12 - dragBob);
  ctx.lineTo(hipX - 27, -4 - dragBob * 0.5);
  ctx.stroke();

  // Dragged stickman corpse lying behind Giant's ankles with iconic bent knee sticking up
  ctx.lineWidth = 6.6;
  ctx.beginPath();
  ctx.moveTo(hipX - 24, -4 - dragBob * 0.5);
  ctx.lineTo(hipX - 46, -3);
  // Iconic bent knee sticking up
  ctx.moveTo(hipX - 20, -14);
  ctx.lineTo(hipX - 12, -20);
  ctx.lineTo(hipX - 14, -5);
  // Limp trailing arms
  ctx.moveTo(hipX - 42, -4);
  ctx.lineTo(hipX - 58, -7);
  ctx.moveTo(hipX - 42, -3);
  ctx.lineTo(hipX - 60, -1);
  ctx.stroke();
  // Corpse head resting near ground
  ctx.beginPath();
  ctx.arc(hipX - 40, -6.5, 6.4, 0, Math.PI * 2);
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

  // Official Stick War: Legacy Quiver sprites: Classic Tier 1/2/3 & Golden + all 9 Skins!
  const quiverUrl = isGoldUnit
    ? ASSETS.equip.classicQuiverT3
    : u.skin === 'classic'
    ? u.weaponTier >= 3
      ? ASSETS.equip.classicQuiverT3
      : u.weaponTier === 2
      ? ASSETS.equip.classicQuiverT2
      : u.weaponTier === 1
      ? ASSETS.equip.classicQuiverT1
      : ASSETS.skinQuivers.classic
    : ASSETS.skinQuivers[u.skin];
  const qImg = quiverUrl ? getLoadedImage(quiverUrl) : null;

  // Arrow fletchings sticking out behind the quiver top (salvage & official classic tier quivers already show crisp fletchings!)
  const hasBakedArrows =
    u.skin === 'salvage' ||
    isGoldUnit ||
    (u.skin === 'classic' && u.weaponTier >= 1);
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

  if (qImg && (u.skin !== 'classic' || isGoldUnit || u.weaponTier >= 1)) {
    const aspect = qImg.naturalWidth / qImg.naturalHeight;
    const qH = u.skin === 'salvage' ? 33 : isGoldUnit || (u.skin === 'classic' && u.weaponTier >= 1) ? 35 : 29;
    const qW = Math.min(22, Math.max(11, qH * aspect));
    const offsetY = hasBakedArrows ? -qH * 0.58 : -qH * 0.46;
    ctx.drawImage(qImg, -qW * 0.5, offsetY, qW, qH);
    ctx.restore();
    return;
  }

  // Fallback / Classic Lv0 leather quiver cylinder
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

  // 2. SKINNED SPEARTONS WITH OFFICIAL EXTRACTED HELMET PNGs (leaf, ice, savage, vamp, pyroblaze)!
  if (
    (u.type === 'spearton' || u.type === 'elite_spearton') &&
    u.skin !== 'classic'
  ) {
    const spHelmUrl = ASSETS.skinSpHelms[u.skin];
    if (spHelmUrl) {
      const img = getLoadedImage(spHelmUrl);
      if (img) {
        const aspect = img.naturalWidth / img.naturalHeight;
        const drawH =
          u.skin === 'savage'
            ? 29
            : u.skin === 'pyroblaze'
            ? 28
            : u.skin === 'ice'
            ? 27
            : u.skin === 'vamp'
            ? 24
            : 26;
        const drawW = drawH * aspect;
        const ox = u.skin === 'savage' ? -drawW * 0.46 : -drawW * 0.55;
        const oy = u.skin === 'vamp' ? -drawH * 0.72 : -drawH * 0.64;
        ctx.drawImage(img, hx + ox, hy + oy, drawW, drawH);
        return;
      }
    }
  }

  // 3. SPEARTON CLASSIC LV2-3 — REAL OFFICIAL HD GLADIATOR HELMET SPRITE!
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

  // 4. OTHER SPEARTONS (Classic Lv0-1, Lava, Voltaic, Salvage, Undead, Spearton Dead, Stone Giant)
  if (
    u.type === 'spearton' ||
    u.type === 'golden_spearton' ||
    u.type === 'elite_spearton' ||
    u.type === 'spearton_dead' ||
    u.type === 'giant_spearton_dead' ||
    u.type === 'stone_giant'
  ) {
    if (u.skin === 'voltaic') {
      // Riveted antique brass steampunk Corinthian visor with glowing cyan Tesla fin & eye slit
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

    if (u.skin === 'salvage') {
      // Bolted scrap-iron bucket helm with wooden plank crest & rivets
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
      ctx.arc(hx - 6, hy - 5, 1.3, 0, Math.PI * 2);
      ctx.arc(hx - 6, hy + 4, 1.3, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (u.skin === 'undead') {
      // Bleached rib-crested bone skull helmet with dorsal spine ribs & glowing cyan soul gem!
      ctx.fillStyle = '#dcd4bc';
      ctx.strokeStyle = '#332d22';
      ctx.lineWidth = 1.5;
      // Fanning dorsal bone spines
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
      // Glowing pale cyan soul gem on forehead + dark eye socket
      ctx.fillStyle = '#120e0b';
      ctx.beginPath();
      ctx.ellipse(hx + 5, hy - 0.5, 3, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6ef2ff';
      ctx.beginPath();
      ctx.arc(hx + 2, hy - 6, 2.6, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    const helmColor =
      u.type === 'stone_giant'
        ? '#8c949e'
        : isGoldUnit
        ? '#f5c22e'
        : u.skin === 'lava'
        ? '#591008'
        : u.skin === 'classic'
        ? u.armorTier >= 1
          ? '#a3a8b0'
          : '#8a7352'
        : gearColor;
    const plumeCol = isGoldUnit ? '#f7e188' : u.skin === 'lava' ? '#ffaa1d' : u.skin === 'classic' ? '#d41b17' : accentColor;

    // Sweeping Spartan mohawk / flame plume!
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

    if (u.skin === 'lava') {
      // Glowing magma crack veins across volcanic helm
      ctx.strokeStyle = '#ffaa1d';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(hx - 6, hy - 4);
      ctx.lineTo(hx, hy - 7);
      ctx.lineTo(hx + 4, hy - 3);
      ctx.stroke();
    }

    // Glowing eye slit
    ctx.fillStyle = u.skin === 'lava' ? '#ffea42' : u.skin === 'ice' ? '#c7f7ff' : '#ffffff';
    ctx.beginPath();
    ctx.ellipse(hx + 4.5, hy - 1, 3.2, 1.8, -0.2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // 5. MAGIKILL — Official Classic Hat + 1:1 Skin Hats Matching All 10 Official Skin Cards!
  if (u.type === 'magikill') {
    if (u.skin === 'classic' && u.armorTier >= 2) {
      const img = getLoadedImage(ASSETS.equip.magikillHat);
      if (img) {
        ctx.drawImage(img, hx - 16, hy - 26, 30, 29);
        return;
      }
    }

    if (u.skin === 'voltaic') {
      // Official voltaic.png card: curved riveted brass wizard hat w/ cyan glowing band gems & lightning tip!
      ctx.fillStyle = '#78623e';
      ctx.strokeStyle = '#291f10';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(hx, hy - hr + 3, hr + 10, 3.8, -0.04, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#9e8253';
      ctx.beginPath();
      ctx.moveTo(hx - hr - 2, hy - hr + 2);
      ctx.quadraticCurveTo(hx - 8, hy - hr - 14, hx - 12, hy - hr - 20);
      ctx.quadraticCurveTo(hx + 4, hy - hr - 19, hx + hr + 2, hy - hr + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Brass band & cyan glowing Tesla gems
      ctx.fillStyle = '#4de6ff';
      for (const gx of [-6, 0, 6]) {
        ctx.fillRect(hx + gx - 1.5, hy - hr - 2, 3, 4);
      }
      // Spark at curved tip
      ctx.beginPath();
      ctx.arc(hx - 12, hy - hr - 20, 2.8, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (u.skin === 'vamp') {
      // Official vamp.png card: sweeping deep chaos-purple hooded cowl with electric cyan lightning veins!
      ctx.fillStyle = '#6e114c';
      ctx.strokeStyle = '#26041a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(hx - hr - 8, hy + 4);
      ctx.quadraticCurveTo(hx - hr - 10, hy - hr - 12, hx + 2, hy - hr - 14);
      ctx.quadraticCurveTo(hx + hr + 8, hy - hr - 8, hx + hr + 5, hy + 1);
      ctx.quadraticCurveTo(hx + 2, hy - 3, hx - hr - 3, hy + 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Electric cyan veins & glowing horn crest
      ctx.strokeStyle = '#35f3ff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(hx - hr - 4, hy - 2);
      ctx.lineTo(hx - 2, hy - hr - 7);
      ctx.lineTo(hx + 7, hy - hr - 10);
      ctx.moveTo(hx - 3, hy - hr - 1);
      ctx.lineTo(hx + 6, hy - hr + 1);
      ctx.stroke();
      return;
    }

    if (u.skin === 'pyroblaze') {
      // Official pyroblaze.png card: charred black brim roaring straight up into blazing yellow-orange flames!
      ctx.fillStyle = '#ff6b0a';
      ctx.beginPath();
      ctx.moveTo(hx - hr - 3, hy - hr + 2);
      ctx.lineTo(hx - 8, hy - hr - 16);
      ctx.lineTo(hx - 3, hy - hr - 9);
      ctx.lineTo(hx + 1, hy - hr - 23);
      ctx.lineTo(hx + 5, hy - hr - 11);
      ctx.lineTo(hx + 10, hy - hr - 15);
      ctx.lineTo(hx + hr + 2, hy - hr + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff04d';
      ctx.beginPath();
      ctx.moveTo(hx - 6, hy - hr + 1);
      ctx.lineTo(hx - 1, hy - hr - 15);
      ctx.lineTo(hx + 4, hy - hr - 6);
      ctx.lineTo(hx + 7, hy - hr + 1);
      ctx.closePath();
      ctx.fill();
      // Charred black wide brim with magma cracks
      ctx.fillStyle = '#1a1715';
      ctx.strokeStyle = '#ff7b14';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(hx, hy - hr + 3, hr + 10, 3.8, -0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return;
    }

    if (u.skin === 'salvage') {
      // Official salvage.png card: bolted dark-iron brim + patched wood & ivory bone pyramid cone!
      ctx.fillStyle = '#7d4e21';
      ctx.strokeStyle = '#261708';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(hx - hr - 1, hy - hr + 2);
      ctx.lineTo(hx - 2, hy - hr - 22);
      ctx.lineTo(hx + hr + 2, hy - hr + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Ivory bone center patch & dark iron cap
      ctx.fillStyle = '#e8dec5';
      ctx.beginPath();
      ctx.moveTo(hx - 3, hy - hr + 1);
      ctx.lineTo(hx - 1, hy - hr - 12);
      ctx.lineTo(hx + 4, hy - hr + 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#545a64';
      ctx.strokeStyle = '#1b1d22';
      ctx.beginPath();
      ctx.roundRect(hx - hr - 9, hy - hr, (hr + 9) * 2, 5.5, 2);
      ctx.fill();
      ctx.stroke();
      return;
    }

    if (u.skin === 'undead') {
      // Official undead.png card: arched skeletal ribcage hood with spinal spikes & cyan forehead gem!
      ctx.fillStyle = '#dcd4bc';
      ctx.strokeStyle = '#332b20';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(hx - 1, hy - 3, hr + 5, Math.PI * 0.78, Math.PI * 2.15);
      ctx.lineTo(hx + hr + 5, hy + 2);
      ctx.lineTo(hx - hr - 5, hy + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#6b604e';
      ctx.lineWidth = 1.3;
      for (let r = -6; r <= 6; r += 3) {
        ctx.beginPath();
        ctx.moveTo(hx + r, hy - hr - 5);
        ctx.lineTo(hx + r * 0.8, hy + 1);
        ctx.stroke();
      }
      ctx.fillStyle = '#6ef2ff';
      ctx.beginPath();
      ctx.arc(hx + 3, hy - hr - 1, 3.2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (u.skin === 'savage') {
      // Official savage.png card: horned ivory wolf-skull mask with orange fur mane & glowing emerald eye!
      ctx.fillStyle = '#c95d12';
      ctx.beginPath();
      ctx.arc(hx - 2, hy - 2, hr + 4.5, Math.PI * 0.7, Math.PI * 2.1);
      ctx.fill();
      // Antlers / bone horns
      ctx.strokeStyle = '#2e241b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(hx - 4, hy - hr - 2);
      ctx.quadraticCurveTo(hx - 12, hy - hr - 14, hx - 3, hy - hr - 18);
      ctx.moveTo(hx + 2, hy - hr - 2);
      ctx.quadraticCurveTo(hx - 2, hy - hr - 14, hx + 6, hy - hr - 16);
      ctx.stroke();
      // Wolf skull snout
      ctx.fillStyle = '#e8dfc8';
      ctx.strokeStyle = '#362a1d';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(hx - 5, hy - hr - 2);
      ctx.lineTo(hx + hr + 8, hy - 1);
      ctx.lineTo(hx + 2, hy + 3);
      ctx.lineTo(hx - 7, hy - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#36f254';
      ctx.beginPath();
      ctx.arc(hx + 4, hy - 4, 2.5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    // Classic Lv0-1, Leaf, Ice, Lava tall conical wizard hats with authentic skin details!
    ctx.fillStyle =
      u.skin === 'classic'
        ? u.armorTier >= 1
          ? '#b8941c'
          : '#0a0a0a'
        : u.skin === 'lava'
        ? '#591008'
        : u.skin === 'ice'
        ? '#4c58d4'
        : u.skin === 'leaf'
        ? '#1f8a2c'
        : gearColor;
    ctx.strokeStyle = u.skin === 'ice' ? '#c9f6ff' : u.skin === 'lava' ? '#ffaa1d' : '#18141e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(hx, hy - hr + 3, hr + 9.5, 3.8, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hx - hr - 1.5, hy - hr + 2);
    ctx.quadraticCurveTo(hx - 6, hy - hr - 12, hx - (u.skin === 'lava' || u.skin === 'ice' ? 7 : 1), hy - hr - 24);
    ctx.lineTo(hx + hr + 1.5, hy - hr + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (u.skin === 'leaf') {
      ctx.fillStyle = '#ff571a';
      ctx.beginPath();
      ctx.arc(hx - 3, hy - hr - 6, 2.5, 0, Math.PI * 2);
      ctx.arc(hx + 4, hy - hr - 2, 2.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (u.skin === 'ice') {
      ctx.fillStyle = '#e8fcff';
      ctx.beginPath();
      ctx.arc(hx - 1, hy - hr - 8, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (u.skin === 'lava') {
      ctx.strokeStyle = '#ffaa1d';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(hx - 5, hy - hr - 1);
      ctx.lineTo(hx - 1, hy - hr - 10);
      ctx.lineTo(hx + 3, hy - hr - 3);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(hx - 1, hy - hr - 26.5, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  // 6. SWORDWRATH — Official Extracted Skin Helmets (6 skins + Pyroblaze) + Classic Jeweled Royal Helm!
  if (u.type === 'swordwrath' || u.type === 'elite_swordwrath') {
    const swHelmUrl =
      u.skin === 'pyroblaze' ? ASSETS.skinSpHelms.pyroblaze : ASSETS.skinSwHelms[u.skin];
    if (swHelmUrl) {
      const img = getLoadedImage(swHelmUrl);
      if (img) {
        const aspect = img.naturalWidth / img.naturalHeight;
        const drawH = u.skin === 'undead' ? 18 : u.skin === 'pyroblaze' ? 23 : 22;
        const drawW = drawH * aspect;
        const ox = u.skin === 'vamp' ? -drawW * 0.44 : -drawW * 0.5;
        const oy = u.skin === 'undead' ? -drawH * 0.88 : -drawH * 0.66;
        ctx.drawImage(img, hx + ox, hy + oy, drawW, drawH);
        return;
      }
    }

    if (u.skin === 'voltaic') {
      // Riveted brass Tesla helmet with sky-blue visor & crackling twin fins
      ctx.fillStyle = '#bda06d';
      ctx.strokeStyle = '#3b2d18';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(hx, hy - 1.5, hr + 2.4, Math.PI * 0.9, Math.PI * 2.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4de6ff';
      ctx.fillRect(hx - 4, hy - 5, 11, 2.8);
      ctx.beginPath();
      ctx.moveTo(hx - 3, hy - hr - 2);
      ctx.lineTo(hx + 2, hy - hr - 10);
      ctx.lineTo(hx + 5, hy - hr - 2);
      ctx.closePath();
      ctx.fill();
      return;
    }

    if (u.skin === 'salvage') {
      // Bolted scrap-iron & wooden-plank Swordwrath helm
      ctx.fillStyle = '#545a64';
      ctx.strokeStyle = '#1b1d22';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(hx, hy - 1.5, hr + 2.4, Math.PI * 0.9, Math.PI * 2.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7d4e21';
      ctx.fillRect(hx - hr - 1, hy - 4, (hr + 1) * 2, 3.2);
      ctx.fillStyle = '#b4bdc9';
      ctx.beginPath();
      ctx.arc(hx - 5, hy - 2.4, 1.2, 0, Math.PI * 2);
      ctx.arc(hx + 5, hy - 2.4, 1.2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (u.skin === 'classic' && u.armorTier >= 1) {
      if (u.armorTier === 1 || u.armorTier === 2) {
        const helmUrl = u.armorTier === 2 ? ASSETS.equip.classicSwHelmT2 : ASSETS.equip.classicSwHelmT1;
        const hImg = getLoadedImage(helmUrl);
        if (hImg) {
          const aspect = hImg.naturalWidth / hImg.naturalHeight;
          const drawH = u.armorTier === 2 ? 17.5 : 16;
          const drawW = drawH * aspect;
          ctx.drawImage(hImg, hx - drawW * 0.54, hy - drawH * 0.78, drawW, drawH);
          return;
        }
      }
      // Lv3 Royal Gilded Jeweled Swordwrath Helmet (or fallback)
      const hCol = u.armorTier >= 3 ? '#e6be2e' : u.armorTier === 2 ? '#b8341c' : '#8a9199';
      ctx.fillStyle = hCol;
      ctx.strokeStyle = '#332506';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(hx, hy - 1.8, hr + 2.5, Math.PI * 0.90, Math.PI * 2.10);
      ctx.lineTo(hx + hr + 3.2, hy - 1);
      ctx.quadraticCurveTo(hx, hy + 2.2, hx - hr - 2.4, hy - 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (u.armorTier >= 3) {
        const gems = [
          { dx: -4.2, dy: -4.2, c: '#26c4ff' },
          { dx: 1, dy: -5.8, c: '#eb2f2f' },
          { dx: 6.2, dy: -4.2, c: '#a238ff' },
        ];
        for (const g of gems) {
          ctx.fillStyle = g.c;
          ctx.beginPath();
          ctx.arc(hx + g.dx, hy + g.dy, 2.0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      return;
    }
  }

  // 7. GIANT SKIN MASKS (for lava, salvage, vamp, pyroblaze — leaf/ice/savage/undead/voltaic use full official Giant PNGs!)
  if (u.type === 'giant' && u.skin !== 'classic') {
    if (u.skin === 'vamp') {
      ctx.fillStyle = '#6e114c';
      ctx.strokeStyle = '#35f3ff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(hx + 1, hy - 1, hr + 2.5, Math.PI * 0.75, Math.PI * 2.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Swept purple-cyan horns
      ctx.fillStyle = '#35f3ff';
      ctx.beginPath();
      ctx.moveTo(hx - 4, hy - hr);
      ctx.lineTo(hx - 12, hy - hr - 11);
      ctx.lineTo(hx + 2, hy - hr - 3);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(hx + 6, hy - 2, 3.6, 2.1, -0.2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (u.skin === 'pyroblaze') {
      // Roaring flame crown + charred soot mask
      ctx.fillStyle = '#ff7b14';
      ctx.beginPath();
      ctx.moveTo(hx - 8, hy - hr + 1);
      ctx.lineTo(hx - 4, hy - hr - 13);
      ctx.lineTo(hx + 2, hy - hr - 6);
      ctx.lineTo(hx + 7, hy - hr - 14);
      ctx.lineTo(hx + 10, hy - hr + 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1a1715';
      ctx.strokeStyle = '#ff941a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(hx + 2, hy, hr + 2, -Math.PI * 0.7, Math.PI * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff04d';
      ctx.beginPath();
      ctx.ellipse(hx + 6, hy - 2, 3.5, 2, -0.2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (u.skin === 'salvage') {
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
    ctx.fillStyle = u.skin === 'lava' ? '#591008' : gearColor;
    ctx.strokeStyle = u.skin === 'lava' ? '#ffaa1d' : '#1b1410';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(hx + 2, hy, hr + 1.8, -Math.PI * 0.65, Math.PI * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = u.skin === 'lava' ? '#ffea42' : accentColor;
    ctx.beginPath();
    ctx.ellipse(hx + 6, hy - 2, 3.5, 2, -0.2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // 8. MINION — Exact Minion2.png Cracked Bone Skull Helmet with Dorsal Crest & Dark Eye Socket!
  if (u.type === 'minion') {
    ctx.save();
    ctx.fillStyle = '#c8bfb0';
    ctx.strokeStyle = '#362d24';
    ctx.lineWidth = 1.5;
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
    ctx.fillStyle = '#120e0b';
    ctx.beginPath();
    ctx.ellipse(hx + 5.5, hy, 3.3, 2.3, 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3b3228';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(hx - 2, hy - 3);
    ctx.lineTo(hx + 2, hy - 6);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // 9. MERIC WHITE HEALER HOOD WITH GOLD TRIM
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

  // 10. MINER / ARCHIDON / ALL-SKIN HELMETS & FLOURISHES
  if (u.armorTier >= 1 || u.skin !== 'classic' || isGoldUnit || u.isChampion) {
    if (u.type === 'miner' && u.skin === 'classic' && u.armorTier >= 2) {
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

    // Use official extracted helmet PNGs on Archidon & Miner too where they look ultra crisp!
    if (
      (u.type === 'archidon' || u.type === 'elite_archidon') &&
      (u.skin === 'leaf' || u.skin === 'ice' || u.skin === 'savage' || u.skin === 'lava' || u.skin === 'undead' || u.skin === 'vamp')
    ) {
      const hUrl = ASSETS.skinSwHelms[u.skin];
      const hImg = hUrl ? getLoadedImage(hUrl) : null;
      if (hImg) {
        const aspect = hImg.naturalWidth / hImg.naturalHeight;
        const drawH = u.skin === 'undead' ? 16 : 20;
        const drawW = drawH * aspect;
        ctx.drawImage(hImg, hx - drawW * 0.5, hy - drawH * (u.skin === 'undead' ? 0.88 : 0.68), drawW, drawH);
        return;
      }
    }

    ctx.fillStyle =
      isGoldUnit
        ? '#ffd038'
        : u.skin === 'vamp'
        ? '#6e114c'
        : u.skin === 'voltaic'
        ? '#bda06d'
        : u.skin === 'salvage'
        ? '#545a64'
        : u.skin === 'pyroblaze'
        ? '#1a1715'
        : u.skin === 'undead'
        ? '#dcd4bc'
        : gearColor;
    ctx.strokeStyle = u.skin === 'vamp' ? '#35f3ff' : u.skin === 'voltaic' ? '#4de6ff' : '#1a1510';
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
      if (u.skin === 'savage') {
        ctx.fillStyle = '#36f254';
        ctx.beginPath();
        ctx.arc(hx + 3, hy - hr + 2, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (u.skin === 'leaf') {
      ctx.fillStyle = '#24b838';
      ctx.beginPath();
      ctx.ellipse(hx - 3, hy - hr - 3, 6.5, 3, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff571a';
      ctx.beginPath();
      ctx.arc(hx + 2, hy - hr - 3, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (u.skin === 'ice') {
      ctx.fillStyle = '#c9f6ff';
      ctx.beginPath();
      ctx.moveTo(hx - 4, hy - hr);
      ctx.lineTo(hx + 2, hy - hr - 10);
      ctx.lineTo(hx + 6, hy - hr);
      ctx.closePath();
      ctx.fill();
    } else if (u.skin === 'lava' || u.skin === 'pyroblaze') {
      ctx.fillStyle = u.skin === 'pyroblaze' ? '#fff04d' : '#ff7b14';
      ctx.beginPath();
      ctx.moveTo(hx - 5, hy - hr);
      ctx.lineTo(hx - 1, hy - hr - 10);
      ctx.lineTo(hx + 4, hy - hr - 3);
      ctx.lineTo(hx + 8, hy - hr - 9);
      ctx.lineTo(hx + 6, hy - hr);
      ctx.closePath();
      ctx.fill();
    } else if (u.skin === 'vamp') {
      ctx.fillStyle = '#35f3ff';
      ctx.beginPath();
      ctx.moveTo(hx - 3, hy - hr);
      ctx.lineTo(hx - 8, hy - hr - 8);
      ctx.lineTo(hx + 2, hy - hr - 2);
      ctx.closePath();
      ctx.fill();
    } else if (u.skin === 'voltaic') {
      ctx.fillStyle = '#4de6ff';
      ctx.beginPath();
      ctx.moveTo(hx - 2, hy - hr);
      ctx.lineTo(hx + 2, hy - hr - 9);
      ctx.lineTo(hx + 5, hy - hr);
      ctx.closePath();
      ctx.fill();
    } else if (u.skin === 'undead') {
      ctx.fillStyle = '#6ef2ff';
      ctx.beginPath();
      ctx.arc(hx + 2, hy - hr + 1, 2.2, 0, Math.PI * 2);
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

  // 1. MINER: Official Salvage Pickaxe PNG + 1:1 Skin-Accurate Pickaxes!
  if (u.type === 'miner') {
    ctx.save();
    ctx.translate(sx + 2, sy + 2);
    ctx.rotate(swingAngle);
    drawLimb(ctx, 0, 0, 9, 6, 15, 2);

    if (u.skin === 'salvage') {
      const pickImg = getLoadedImage(ASSETS.equip.salvagePick);
      if (pickImg) {
        ctx.save();
        ctx.translate(15, 2);
        ctx.rotate(0.28);
        const ph = 34;
        const pw = ph * (pickImg.naturalWidth / pickImg.naturalHeight);
        ctx.drawImage(pickImg, -pw * 0.5, -ph * 0.72, pw, ph);
        ctx.restore();
        ctx.restore();
        return;
      }
    }

    // Handle
    ctx.strokeStyle =
      u.skin === 'classic'
        ? u.weaponTier >= 3
          ? '#e8bc1c'
          : '#734b24'
        : u.skin === 'voltaic'
        ? '#9e8253'
        : u.skin === 'vamp'
        ? '#6e114c'
        : u.skin === 'pyroblaze'
        ? '#1a1715'
        : u.skin === 'lava'
        ? '#591008'
        : u.skin === 'undead'
        ? '#dcd4bc'
        : u.skin === 'savage'
        ? '#7a4b20'
        : u.skin === 'ice'
        ? '#3f4cc4'
        : u.skin === 'leaf'
        ? '#5c3c18'
        : gearColor;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(11, 10);
    ctx.lineTo(19, -18);
    ctx.stroke();

    if (u.skin === 'voltaic') {
      // Official voltaic.png: Brass collar + glowing jagged sky-blue LIGHTNING pickaxe head!
      ctx.fillStyle = '#bda06d';
      ctx.beginPath();
      ctx.arc(19, -17, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4de6ff';
      ctx.strokeStyle = '#135c7d';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(8, -16);
      ctx.lineTo(18, -23);
      ctx.lineTo(27, -19);
      ctx.lineTo(35, -10);
      ctx.lineTo(25, -14);
      ctx.lineTo(17, -16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (u.skin === 'vamp') {
      // Deep chaos purple veined pickaxe with blazing electric cyan edges!
      ctx.fillStyle = '#6e114c';
      ctx.strokeStyle = '#35f3ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(6, -15);
      ctx.quadraticCurveTo(19, -25, 34, -10);
      ctx.quadraticCurveTo(19, -15, 8, -11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (u.skin === 'pyroblaze') {
      // Charred black collar erupting into roaring yellow-orange fire pickaxe!
      ctx.fillStyle = '#ff6b0a';
      ctx.beginPath();
      ctx.moveTo(6, -15);
      ctx.quadraticCurveTo(19, -27, 34, -10);
      ctx.quadraticCurveTo(20, -14, 8, -11);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff04d';
      ctx.beginPath();
      ctx.moveTo(12, -16);
      ctx.quadraticCurveTo(20, -23, 29, -13);
      ctx.quadraticCurveTo(20, -16, 12, -14);
      ctx.closePath();
      ctx.fill();
    } else {
      // Sweeping Pickaxe Blade (Classic / Leaf / Ice / Savage / Lava / Undead)
      ctx.fillStyle =
        u.skin === 'ice'
          ? '#657cff'
          : u.skin === 'lava'
          ? '#ffaa1d'
          : u.skin === 'undead'
          ? '#e8e0cc'
          : u.skin === 'savage'
          ? '#ebe2cc'
          : u.skin === 'leaf'
          ? '#24a836'
          : u.skin !== 'classic'
          ? accentColor
          : u.weaponTier >= 3
          ? '#ffd926'
          : u.weaponTier >= 1
          ? '#d9e0e8'
          : '#8f969e';
      ctx.strokeStyle = u.skin === 'ice' ? '#c9f6ff' : u.skin === 'lava' ? '#591008' : '#291e09';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(5, -15);
      ctx.quadraticCurveTo(19, -24, 33, -10);
      ctx.quadraticCurveTo(19, -16, 8, -11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (u.skin === 'savage') {
        ctx.fillStyle = '#36f254';
        ctx.beginPath();
        ctx.arc(19, -17, 2.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (u.skin === 'undead') {
        ctx.fillStyle = '#6ef2ff';
        ctx.beginPath();
        ctx.arc(19, -17, 2.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (u.skin === 'leaf') {
        ctx.fillStyle = '#ff571a';
        ctx.beginPath();
        ctx.arc(19, -17, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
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
    const bowStroke =
      isGoldUnit
        ? '#141414'
        : u.skin === 'classic'
        ? '#0e0e0e'
        : u.skin === 'vamp'
        ? '#6e114c'
        : u.skin === 'voltaic'
        ? '#bda06d'
        : u.skin === 'ice'
        ? '#4c58d4'
        : u.skin === 'pyroblaze'
        ? '#1a1715'
        : u.skin === 'undead'
        ? '#dcd4bc'
        : gearColor;
    const arrowCol =
      u.skin === 'vamp'
        ? '#35f3ff'
        : u.skin === 'voltaic'
        ? '#4de6ff'
        : u.skin === 'ice'
        ? '#9ceeff'
        : u.skin === 'undead'
        ? '#6ef2ff'
        : u.skin === 'savage'
        ? '#36f254'
        : u.skin === 'lava' || u.skin === 'pyroblaze' || u.weaponTier >= 3 || isGoldUnit
        ? '#ff7b1a'
        : '#101010';

    if (!isDrawing) {
      // Exact Archidon_sws.png / Archidontier2.png low diagonal crescent bow carry + horizontal arrow!
      drawLimb(ctx, sx, sy + 2, sx + 4, sy + 11, sx + 7, sy + 17);
      ctx.save();
      ctx.translate(sx + 6, sy + 14);
      ctx.rotate(0.92);
      // Tapered crescent bow limb
      ctx.strokeStyle = bowStroke;
      ctx.lineWidth = 4.0;
      ctx.beginPath();
      ctx.moveTo(-1, -23);
      ctx.quadraticCurveTo(13, 0, -1, 23);
      ctx.stroke();
      if (isGoldUnit || u.skin !== 'classic' || u.weaponTier >= 2) {
        ctx.strokeStyle = isGoldUnit ? '#ffd933' : u.skin === 'classic' ? '#d4a62a' : accentColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(4, -14);
        ctx.quadraticCurveTo(12, 0, 4, 14);
        ctx.stroke();
      }
      // Crisp taut bowstring
      ctx.strokeStyle = '#141414';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-1, -23);
      ctx.lineTo(-1, 23);
      ctx.stroke();
      ctx.restore();

      // Horizontal ready arrow with V-fletching and bold triangular head (exact Archidontier2.png!)
      ctx.strokeStyle = arrowCol;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(sx - 9, sy + 17);
      ctx.lineTo(sx + 26, sy + 17);
      ctx.stroke();
      // Arrowhead
      ctx.fillStyle = arrowCol;
      ctx.beginPath();
      ctx.moveTo(sx + 23, sy + 14);
      ctx.lineTo(sx + 32, sy + 17);
      ctx.lineTo(sx + 23, sy + 20);
      ctx.closePath();
      ctx.fill();
      // V-fletching
      ctx.beginPath();
      ctx.moveTo(sx - 12, sy + 14);
      ctx.lineTo(sx - 6, sy + 17);
      ctx.lineTo(sx - 12, sy + 20);
      ctx.lineTo(sx - 10, sy + 17);
      ctx.closePath();
      ctx.fill();
      return;
    }

    // Active Aiming & Shooting with flexing recurve bow limbs & crisp release!
    const aimRot = -(u.isUserControlled ? (u.aimAngle ?? 0.14) : 0.12);
    const flex = drawBack * 0.28; // Bow tips flex backward realistically as string draws!
    ctx.save();
    ctx.translate(sx, sy + 2);
    ctx.rotate(aimRot);

    // Front bow arm extended straight + back drawing arm pulling string to cheek
    drawLimb(ctx, 0, 0, 9, 1.5, 18, -1);
    drawLimb(ctx, 0, 0, 2 - drawBack * 0.55, 4, 8 - drawBack, -1);

    // Flexing crescent bow limbs
    const tipX = 11 - flex;
    const tipY = 21 - flex * 0.35;
    ctx.strokeStyle = bowStroke;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(tipX, -tipY);
    ctx.quadraticCurveTo(25 - flex * 0.35, -1, tipX, tipY);
    ctx.stroke();

    if (isGoldUnit || u.weaponTier >= 2 || u.skin !== 'classic') {
      ctx.strokeStyle = isGoldUnit ? '#ffd933' : u.skin === 'classic' ? '#e5b92e' : accentColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(tipX + 4, -tipY * 0.62);
      ctx.quadraticCurveTo(23 - flex * 0.35, -1, tipX + 4, tipY * 0.62);
      ctx.stroke();
    }

    // Bowstring pulled into crisp V
    ctx.strokeStyle = '#1c1c1c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tipX, -tipY);
    ctx.lineTo(8 - drawBack, -1);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Drawn arrow (hides briefly right after release when AI attackAnimProgress > 0.62)
    const arrowLoaded = u.isUserControlled || u.attackAnimProgress < 0.62;
    if (arrowLoaded) {
      const isFireArrow = u.weaponTier >= 3 || isGoldUnit || u.skin === 'lava' || u.skin === 'pyroblaze';
      const ax0 = 7 - drawBack;
      const ax1 = 34 - drawBack * 0.55;
      ctx.strokeStyle = arrowCol;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(ax0, -1);
      ctx.lineTo(ax1, -1);
      ctx.stroke();
      // Bold arrowhead
      ctx.fillStyle = arrowCol;
      ctx.beginPath();
      ctx.moveTo(ax1 - 2, -4.5);
      ctx.lineTo(ax1 + 7, -1);
      ctx.lineTo(ax1 - 2, 2.5);
      ctx.closePath();
      ctx.fill();
      // V-fletching
      ctx.beginPath();
      ctx.moveTo(ax0 - 3, -3.6);
      ctx.lineTo(ax0 + 2, -1);
      ctx.lineTo(ax0 - 3, 1.6);
      ctx.lineTo(ax0 - 1, -1);
      ctx.closePath();
      ctx.fill();
      if (isFireArrow && drawBack > 2.5) {
        ctx.fillStyle = '#ff6b14';
        ctx.beginPath();
        ctx.arc(ax1 + 2, -1, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff04d';
        ctx.beginPath();
        ctx.arc(ax1 + 2, -1, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  // 3. SPEARTON / GOLDEN SPEARTON / SPEARTON DEAD / STONE GIANT: Official Extracted Shields & Spears!
  if (
    u.type === 'spearton' ||
    u.type === 'golden_spearton' ||
    u.type === 'elite_spearton' ||
    u.type === 'spearton_dead' ||
    u.type === 'giant_spearton_dead' ||
    u.type === 'stone_giant'
  ) {
    ctx.save();
    ctx.translate(sx, sy + 2);
    const jab = u.state === 'attack' ? Math.sin(u.attackAnimProgress * Math.PI) * 16 : 0;
    drawLimb(ctx, 0, 0, 9 + jab * 0.4, 3, 18 + jab, 0);

    if (u.hasSpear) {
      const skinSpearUrl = u.skin !== 'classic' ? ASSETS.skinSpSpears[u.skin] : undefined;
      const spearImg =
        u.type === 'golden_spearton'
          ? getLoadedImage(ASSETS.equip.goldSpeartonSpear)
          : skinSpearUrl
          ? getLoadedImage(skinSpearUrl)
          : u.skin === 'classic' && u.weaponTier >= 2
          ? getLoadedImage(ASSETS.equip.speartonSpear)
          : null;

      if (spearImg) {
        const aspect = spearImg.naturalWidth / spearImg.naturalHeight;
        const spearH = 74;
        const spearW = Math.max(10.5, spearH * aspect);
        ctx.save();
        ctx.translate(18 + jab, 1);
        ctx.rotate(u.state === 'attack' ? Math.PI * 0.45 : u.isBlocking ? Math.PI * 0.36 : 0.14);
        ctx.drawImage(spearImg, -spearW * 0.5, -spearH * 0.62, spearW, spearH);
        ctx.restore();
      } else {
        // 1:1 custom spears for Pyroblaze, Voltaic, Lava, Salvage, Undead, Classic Lv0-1!
        ctx.strokeStyle =
          u.skin === 'pyroblaze'
            ? '#1a1715'
            : u.skin === 'voltaic'
            ? '#9e8253'
            : u.skin === 'lava'
            ? '#591008'
            : u.skin === 'undead'
            ? '#dcd4bc'
            : u.skin === 'ice'
            ? '#4c58d4'
            : '#4a3017';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(-16 + jab, 5);
        ctx.lineTo(38 + jab, -3);
        ctx.stroke();

        if (u.skin === 'pyroblaze') {
          // Charred black shaft erupting into a roaring yellow-orange flame spearhead!
          ctx.fillStyle = '#ff6b0a';
          ctx.beginPath();
          ctx.moveTo(33 + jab, -9);
          ctx.lineTo(54 + jab, -4);
          ctx.lineTo(33 + jab, 3);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#fff04d';
          ctx.beginPath();
          ctx.moveTo(36 + jab, -6);
          ctx.lineTo(48 + jab, -4);
          ctx.lineTo(36 + jab, 0);
          ctx.closePath();
          ctx.fill();
        } else if (u.skin === 'voltaic') {
          // Brass Tesla prongs + glowing sky-blue lightning spearhead!
          ctx.fillStyle = '#bda06d';
          ctx.fillRect(32 + jab, -7, 4, 9);
          ctx.fillStyle = '#4de6ff';
          ctx.strokeStyle = '#11587a';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(35 + jab, -8);
          ctx.lineTo(53 + jab, -4);
          ctx.lineTo(35 + jab, 2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle =
            isGoldUnit
              ? '#ffe24d'
              : u.skin === 'lava'
              ? '#ffaa1d'
              : u.skin === 'salvage'
              ? '#8e98a6'
              : u.skin === 'undead'
              ? '#ece4d0'
              : u.skin !== 'classic'
              ? accentColor
              : '#e8eef5';
          ctx.strokeStyle = u.skin === 'lava' ? '#591008' : '#1c1814';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(35 + jab, -7);
          ctx.lineTo(50 + jab, -4);
          ctx.lineTo(35 + jab, 1);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          if (u.skin === 'undead') {
            ctx.fillStyle = '#6ef2ff';
            ctx.beginPath();
            ctx.arc(38 + jab, -3.5, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    } else {
      // Curved Kopis short sword after spear throw!
      ctx.fillStyle = isGoldUnit ? '#ffd54f' : u.skin === 'vamp' ? '#35f3ff' : u.skin === 'voltaic' ? '#4de6ff' : '#d6dde6';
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

    // HUGE ICONIC HOPLITE SHIELD (Official Extracted PNGs for Classic, Gold, Leaf, Ice, Savage, Vamp, Pyroblaze!)
    const shieldX = sx + (u.isBlocking ? 13 : 3);
    const shieldY = sy + (u.isBlocking ? 7 : 10);

    const skinShieldUrl = u.skin !== 'classic' && u.type !== 'stone_giant' ? ASSETS.skinSpShields[u.skin] : undefined;
    const shieldImg =
      u.type === 'golden_spearton'
        ? getLoadedImage(ASSETS.equip.goldSpeartonShield)
        : skinShieldUrl
        ? getLoadedImage(skinShieldUrl)
        : u.skin === 'classic' && u.armorTier >= 1 && u.type !== 'stone_giant'
        ? getLoadedImage(ASSETS.equip.speartonShield)
        : null;

    if (shieldImg) {
      if (skinShieldUrl) {
        const aspect = shieldImg.naturalWidth / shieldImg.naturalHeight;
        const sh =
          u.skin === 'leaf' || u.skin === 'vamp'
            ? u.isBlocking
              ? 36
              : 38
            : u.isBlocking
            ? 34
            : 36;
        const sw = Math.min(34, sh * aspect);
        ctx.drawImage(shieldImg, shieldX - sw * 0.5, shieldY - sh * 0.5, sw, sh);
      } else {
        const sw = u.isBlocking ? 28 : 30;
        const sh = u.isBlocking ? 34 : 36;
        ctx.drawImage(shieldImg, shieldX - sw * 0.5, shieldY - sh * 0.5, sw, sh);
      }
    } else {
      drawCustomSkinShield(ctx, u, shieldX, shieldY, gearColor, accentColor, isGoldUnit);
    }
    return;
  }

  // 4. MAGIKILL / MERIC / DEADKAI: Official Staff + 1:1 Skin Staffs Matching All 10 Official Skin Cards!
  if (u.type === 'magikill' || u.type === 'meric' || u.type === 'deadkai') {
    const raise = u.state === 'attack' ? Math.sin(u.attackAnimProgress * Math.PI) * 14 : 0;
    drawLimb(ctx, sx, sy + 2, sx + 7, sy + 1 - raise * 0.5, sx + 15, sy - 4 - raise);
    drawLimb(ctx, sx - 1, sy + 4, sx + 6, sy + 10 - raise * 0.3, sx + 15, sy + 7 - raise * 0.6);

    if (u.type === 'magikill' && u.skin === 'classic' && u.weaponTier >= 2) {
      const staffImg = getLoadedImage(ASSETS.equip.magikillStaff);
      if (staffImg) {
        ctx.drawImage(staffImg, sx + 8, sy - 26 - raise, 15, 72);
        return;
      }
    }

    const staffTopX = sx + 16;
    const staffTopY = sy - 19 - raise;

    ctx.strokeStyle =
      u.type === 'meric'
        ? '#e8c448'
        : u.type === 'deadkai'
        ? '#5b2287'
        : u.skin === 'classic'
        ? u.weaponTier >= 1
          ? '#c91a1a'
          : '#0e0e0e'
        : u.skin === 'voltaic'
        ? '#bda06d'
        : u.skin === 'vamp'
        ? '#6e114c'
        : u.skin === 'pyroblaze'
        ? '#1a1715'
        : u.skin === 'lava'
        ? '#591008'
        : u.skin === 'undead'
        ? '#dcd4bc'
        : u.skin === 'salvage'
        ? '#7d4e21'
        : u.skin === 'ice'
        ? '#4c58d4'
        : u.skin === 'leaf'
        ? '#5c3c18'
        : gearColor;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(sx + 15, 1 - raise * 0.4);
    ctx.lineTo(staffTopX, staffTopY);
    ctx.stroke();

    if (u.type === 'magikill' && u.skin === 'voltaic') {
      // Official voltaic.png card: 4 stacked glowing sky-blue horizontal Tesla coil rings!
      ctx.fillStyle = '#4de6ff';
      ctx.strokeStyle = '#155c82';
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 4; i++) {
        const ry = staffTopY - 12 + i * 4.2;
        const rw = 11 - Math.abs(i - 1.5) * 1.4;
        ctx.beginPath();
        ctx.roundRect(staffTopX - rw * 0.5, ry, rw, 3.2, 1.5);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#d9fcff';
      ctx.beginPath();
      ctx.arc(staffTopX, staffTopY - 14.5, 2.4 + Math.sin(time * 12) * 0.7, 0, Math.PI * 2);
      ctx.fill();
    } else if (u.type === 'magikill' && u.skin === 'vamp') {
      // Official vamp.png card: spiked deep chaos-purple star mace with blazing electric cyan core!
      ctx.fillStyle = '#6e114c';
      ctx.strokeStyle = '#35f3ff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + Math.sin(time * 2) * 0.08;
        const r = i % 2 === 0 ? 10 : 5.5;
        const px = staffTopX + Math.cos(a) * r;
        const py = staffTopY - 5 + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#35f3ff';
      ctx.beginPath();
      ctx.arc(staffTopX, staffTopY - 5, 3.8 + Math.sin(time * 9) * 0.7, 0, Math.PI * 2);
      ctx.fill();
    } else if (u.type === 'magikill' && u.skin === 'ice') {
      // Official ice.png card: sparkling faceted icy-white snowflake crystal cluster!
      ctx.fillStyle = '#d4f7ff';
      ctx.strokeStyle = '#4c58d4';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? 9 : 5;
        const px = staffTopX + Math.cos(a) * r;
        const py = staffTopY - 5 + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (u.type === 'magikill' && (u.skin === 'pyroblaze' || u.skin === 'lava')) {
      // Official pyroblaze.png / lava.png card: spiky roaring yellow-orange fireball crown!
      ctx.fillStyle = '#ff6b0a';
      ctx.beginPath();
      ctx.moveTo(staffTopX - 7, staffTopY - 1);
      ctx.lineTo(staffTopX - 9, staffTopY - 11);
      ctx.lineTo(staffTopX - 3, staffTopY - 7);
      ctx.lineTo(staffTopX, staffTopY - 16);
      ctx.lineTo(staffTopX + 4, staffTopY - 8);
      ctx.lineTo(staffTopX + 9, staffTopY - 11);
      ctx.lineTo(staffTopX + 6, staffTopY - 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff04d';
      ctx.beginPath();
      ctx.arc(staffTopX, staffTopY - 6, 4.2 + Math.sin(time * 11) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (u.type === 'magikill' && u.skin === 'salvage') {
      // Official salvage.png card: riveted scrap-iron spiked club-staff head!
      ctx.fillStyle = '#545a64';
      ctx.strokeStyle = '#1b1d22';
      ctx.lineWidth = 1.4;
      ctx.fillRect(staffTopX - 4.5, staffTopY - 12, 9, 13);
      ctx.strokeRect(staffTopX - 4.5, staffTopY - 12, 9, 13);
      ctx.fillStyle = '#9aa4b2';
      for (const dy of [-10, -5, 0]) {
        ctx.beginPath();
        ctx.moveTo(staffTopX - 4.5, staffTopY + dy);
        ctx.lineTo(staffTopX - 10, staffTopY + dy - 1.5);
        ctx.lineTo(staffTopX - 4.5, staffTopY + dy - 3);
        ctx.moveTo(staffTopX + 4.5, staffTopY + dy);
        ctx.lineTo(staffTopX + 10, staffTopY + dy - 1.5);
        ctx.lineTo(staffTopX + 4.5, staffTopY + dy - 3);
        ctx.fill();
      }
    } else if (u.type === 'magikill' && u.skin === 'savage') {
      // Horned ivory skull + emerald gem
      ctx.fillStyle = '#e8dfc8';
      ctx.strokeStyle = '#362a1d';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(staffTopX, staffTopY - 4, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#36f254';
      ctx.beginPath();
      ctx.arc(staffTopX + 1.5, staffTopY - 4, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (u.type === 'magikill' && u.skin === 'undead') {
      // Bleached bone cage + glowing cyan soul gem
      ctx.fillStyle = '#dcd4bc';
      ctx.strokeStyle = '#332b20';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(staffTopX, staffTopY - 4, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#6ef2ff';
      ctx.beginPath();
      ctx.arc(staffTopX, staffTopY - 4, 3.6 + Math.sin(time * 9) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (u.type === 'magikill' && u.skin === 'leaf') {
      // Leafy green bloom + vibrant orange blossom
      ctx.fillStyle = '#1f8a2c';
      ctx.beginPath();
      ctx.arc(staffTopX, staffTopY - 4, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff571a';
      ctx.beginPath();
      ctx.arc(staffTopX, staffTopY - 4, 3.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (u.type === 'magikill' && u.skin === 'classic' && u.weaponTier === 0) {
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
      ctx.arc(staffTopX, staffTopY - 2, 5.2 + Math.sin(time * 9) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  // 5. GIANT / GIANT DEAD: Authentic SW:L Over-the-Shoulder Club Rest + Massive 180° Overhead Club Smash!
  if (u.type === 'giant' || u.type === 'giant_dead') {
    const isClubSmash = u.state === 'attack' && u.attackVariant === 0;
    const isCorpseSlam = u.state === 'attack' && u.attackVariant === 1;
    const isStomping = (u.earthquakeAnimTimer || 0) > 0;
    const walkBob = u.state === 'move' ? Math.sin(u.animTime * u.moveSpeed * 0.072) * 0.10 : Math.sin(u.animTime * 2.4 + u.id) * 0.03;

    // Club arm rotation:
    // Idle/Walk: -0.78 rad (bent forward-up so heavy club rests BACK over shoulder like Giant_SWS-SWL.png!)
    // Club Smash: winds WAY back (-2.05 rad) then violent 180° overhead smash (+1.38 rad) into the ground!
    // Corpse Slam: tucked up (-0.95 rad) out of the way while back arm slams corpse!
    // Earthquake Stomp: raised slightly for balance!
    let clubArmRot = -0.78 + walkBob;
    if (isClubSmash) {
      const p = u.attackAnimProgress;
      if (p < 0.38) {
        const t = p / 0.38;
        clubArmRot = -0.78 - 1.28 * (t * t * (3 - 2 * t));
      } else if (p < 0.66) {
        const t = (p - 0.38) / 0.28;
        clubArmRot = -2.06 + 3.44 * (t * t);
      } else {
        const t = (p - 0.66) / 0.34;
        clubArmRot = 1.38 - 2.16 * t;
      }
    } else if (isCorpseSlam) {
      clubArmRot = -0.95;
    } else if (isStomping) {
      const sp = 1 - (u.earthquakeAnimTimer || 0) / 0.72;
      clubArmRot = -0.78 - (sp < 0.45 ? 0.55 * (sp / 0.45) : 0.55 * (1 - (sp - 0.45) / 0.55));
    }

    ctx.save();
    ctx.translate(sx + 3, sy + 2);
    ctx.rotate(clubArmRot);
    drawLimb(ctx, 0, 0, 10, 8, 17, 1);

    // Motion blur arc during violent overhead Club Smash
    if (isClubSmash && u.attackAnimProgress >= 0.40 && u.attackAnimProgress <= 0.68) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 232, 175, 0.52)';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(8, 0, 38, -2.1, -0.35);
      ctx.stroke();
      ctx.restore();
    }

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

    if (u.skin === 'vamp') {
      // Deep chaos purple spiked war-mace with electric cyan spikes & veins!
      ctx.fillStyle = '#6e114c';
      ctx.strokeStyle = '#35f3ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(14, 6);
      ctx.lineTo(17, -33);
      ctx.lineTo(36, -29);
      ctx.lineTo(22, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#35f3ff';
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(31, -25 + k * 8);
        ctx.lineTo(42, -22 + k * 8);
        ctx.lineTo(29, -19 + k * 8);
        ctx.closePath();
        ctx.fill();
      }
    } else if (u.skin === 'pyroblaze') {
      // Charred black club crowned with roaring yellow-orange fireball mace!
      ctx.fillStyle = '#1a1715';
      ctx.strokeStyle = '#ff7b14';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(14, 6);
      ctx.lineTo(18, -28);
      ctx.lineTo(31, -25);
      ctx.lineTo(21, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff6b0a';
      ctx.beginPath();
      ctx.arc(25, -28, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff04d';
      ctx.beginPath();
      ctx.arc(25, -28, 6.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (u.skin === 'salvage') {
      // Bolted wooden-plank club wrapped in riveted scrap iron bands & spikes!
      ctx.fillStyle = '#7d4e21';
      ctx.strokeStyle = '#261708';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(14, 6);
      ctx.lineTo(18, -32);
      ctx.lineTo(34, -28);
      ctx.lineTo(22, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#545a64';
      ctx.fillRect(16, -24, 17, 5);
      ctx.fillRect(16, -12, 14, 5);
      ctx.fillStyle = '#b4bdc9';
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(31, -24 + k * 8);
        ctx.lineTo(40, -21 + k * 8);
        ctx.lineTo(29, -18 + k * 8);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // Lava / Giant Dead colossal club
      ctx.fillStyle = u.skin === 'lava' ? '#591008' : u.skin !== 'classic' ? gearColor : '#4f4f54';
      ctx.strokeStyle = u.skin === 'lava' ? '#ffaa1d' : '#141212';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(14, 6);
      ctx.lineTo(18, -32);
      ctx.lineTo(35, -28);
      ctx.lineTo(22, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = u.skin === 'lava' ? '#ffaa1d' : accentColor;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(31, -24 + k * 8);
        ctx.lineTo(40, -21 + k * 8);
        ctx.lineTo(29, -18 + k * 8);
        ctx.closePath();
        ctx.fill();
      }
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
  const isSwordwrath = u.type === 'swordwrath' || u.type === 'elite_swordwrath';
  const classicSwordUrl =
    isSwordwrath && u.skin === 'classic'
      ? u.weaponTier >= 2
        ? ASSETS.equip.classicSwordT2
        : u.weaponTier === 1
        ? ASSETS.equip.classicSwordT1
        : ASSETS.equip.classicSwordT0
      : undefined;
  const skinSwordUrl = isSwordwrath ? ASSETS.skinSwords[u.skin] || classicSwordUrl : undefined;
  const skinSwordImg = skinSwordUrl ? getLoadedImage(skinSwordUrl) : null;
  const isClassicT0Vertical = skinSwordUrl === ASSETS.equip.classicSwordT0;

  ctx.save();
  ctx.translate(sx + 1, sy + 2);
  if (u.isBlocking) {
    // Exact Swordwrath_Block.png: two-handed vertical defensive blade raised straight before face!
    drawLimb(ctx, 0, 0, 8, 5, 13, -1);
    drawLimb(ctx, -2, 1, 6, 7, 13, 3);
    if (skinSwordImg) {
      ctx.save();
      ctx.translate(14, 3);
      ctx.rotate(isClassicT0Vertical ? 0 : -Math.PI * 0.25);
      const sh = 35 + u.weaponTier * 2;
      const sw = sh * (skinSwordImg.naturalWidth / skinSwordImg.naturalHeight);
      if (isClassicT0Vertical) {
        ctx.drawImage(skinSwordImg, -sw * 0.5, -sh * 0.80, sw, sh);
      } else {
        ctx.drawImage(skinSwordImg, -sw * 0.22, -sh * 0.78, sw, sh);
      }
      ctx.restore();
    } else {
      const guardCol =
        u.skin === 'classic'
          ? '#c99b18'
          : u.skin === 'voltaic'
          ? '#bda06d'
          : u.skin === 'salvage'
          ? '#545a64'
          : u.skin === 'pyroblaze'
          ? '#1a1715'
          : accentColor;
      const bladeCol =
        u.skin === 'voltaic'
          ? '#4de6ff'
          : u.skin === 'pyroblaze'
          ? '#ff941a'
          : u.skin === 'salvage'
          ? '#8e98a6'
          : u.skin !== 'classic'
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
    }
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

      if (skinSwordImg) {
        // OFFICIAL EXTRACTED SWORD PNGs (Classic Lv0/1/2/3 + leaf, ice, savage, lava, undead, vamp!)
        const sh = 34 + u.weaponTier * 2.4;
        const sw = sh * (skinSwordImg.naturalWidth / skinSwordImg.naturalHeight);
        if (isClassicT0Vertical) {
          ctx.save();
          ctx.translate(15, 4);
          ctx.rotate(Math.PI * 0.24);
          ctx.drawImage(skinSwordImg, -sw * 0.5, -sh * 0.80, sw, sh);
          ctx.restore();
        } else {
          ctx.drawImage(skinSwordImg, 15 - sw * 0.22, 4 - sh * 0.78, sw, sh);
        }
        // Subtle slash arc trail during active strikes & leap slash!
        if ((u.state === 'attack' && u.attackAnimProgress >= 0.34 && u.attackAnimProgress <= 0.70) || (u.state === 'leap' && u.attackAnimProgress >= 0.54 && u.attackAnimProgress <= 0.86)) {
          ctx.save();
          ctx.strokeStyle = u.weaponTier >= 3 ? 'rgba(255, 224, 96, 0.72)' : 'rgba(255, 255, 255, 0.55)';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(14, 2, 26, -1.25, 0.15);
          ctx.stroke();
          ctx.restore();
        }
      } else if (u.skin === 'voltaic') {
        // Official voltaic.png card: riveted brass hilt + jagged crackling SKY-BLUE LIGHTNING BLADE!
        ctx.strokeStyle = '#bda06d';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(10, 8);
        ctx.lineTo(17, 1);
        ctx.moveTo(12, 0);
        ctx.lineTo(19, 7);
        ctx.stroke();
        ctx.fillStyle = '#4de6ff';
        ctx.strokeStyle = '#156082';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(15, 2);
        ctx.lineTo(24, -6);
        ctx.lineTo(22, -9);
        ctx.lineTo(33, -15);
        ctx.lineTo(31, -18);
        ctx.lineTo(42, -26);
        ctx.lineTo(35, -13);
        ctx.lineTo(37, -11);
        ctx.lineTo(26, -3);
        ctx.lineTo(18, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (u.skin === 'pyroblaze') {
        // Official pyroblaze.png card: charred black hilt + fiery crossguard erupting into ROARING FLAME BLADE!
        ctx.strokeStyle = '#1a1715';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(10, 8);
        ctx.lineTo(17, 1);
        ctx.stroke();
        ctx.strokeStyle = '#ff941a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(20, 7);
        ctx.stroke();
        ctx.fillStyle = '#ff6b0a';
        ctx.beginPath();
        ctx.moveTo(15, 2);
        ctx.quadraticCurveTo(24, -14, 41, -25);
        ctx.quadraticCurveTo(34, -8, 19, 5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff04d';
        ctx.beginPath();
        ctx.moveTo(17, 1);
        ctx.quadraticCurveTo(25, -9, 36, -20);
        ctx.quadraticCurveTo(28, -5, 19, 3);
        ctx.closePath();
        ctx.fill();
      } else if (u.skin === 'salvage') {
        // Official salvage.png card: bolted scrap-iron winged hilt & chipped iron broadsword!
        ctx.strokeStyle = '#545a64';
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(10, 8);
        ctx.lineTo(17, 1);
        ctx.moveTo(11, -1);
        ctx.lineTo(20, 7);
        ctx.stroke();
        ctx.fillStyle = '#7c8592';
        ctx.strokeStyle = '#1e2024';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(15, 2);
        ctx.lineTo(37, -21);
        ctx.lineTo(41, -22);
        ctx.lineTo(38, -16);
        ctx.lineTo(29, -8);
        ctx.lineTo(30, -5);
        ctx.lineTo(19, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Bolted wooden patch on blade
        ctx.fillStyle = '#7d4e21';
        ctx.fillRect(20, -6, 6, 4);
      } else {
        const isBaseSword = u.skin === 'classic' && u.weaponTier <= 1;
        const bladeCol =
          u.weaponTier >= 3
            ? '#e5be24'
            : u.weaponTier >= 2
            ? '#d9e0e8'
            : '#0e0e0e';

        if (isBaseSword) {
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
      }

      if (
        (u.state === 'attack' && u.attackAnimProgress > 0.32 && u.attackAnimProgress < 0.76) ||
        (u.state === 'leap' && u.attackAnimProgress > 0.50 && u.attackAnimProgress < 0.94)
      ) {
        ctx.strokeStyle =
          u.state === 'leap'
            ? 'rgba(255, 234, 72, 0.95)'
            : u.skin === 'vamp'
            ? 'rgba(53, 243, 255, 0.85)'
            : u.skin === 'voltaic'
            ? 'rgba(77, 230, 255, 0.88)'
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

  // 1. Exact Spearton_SwL.png Lv0 Base Wooden Plank Shield with 2 horizontal bolted bars!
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

  // 2. VOLTAIC — Exact voltaic.png card: notched antique brass plate revealing spoked bronze gear wheel + cyan Tesla core & sparks!
  if (u.skin === 'voltaic') {
    // Open gear wheel quadrant on right side
    ctx.strokeStyle = '#9c6e2c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(2, 0, rx + 1, ry - 1, 0, -Math.PI * 0.55, Math.PI * 0.55);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(2, 0, rx * 0.72, ry * 0.72, 0, -Math.PI * 0.55, Math.PI * 0.55);
    ctx.stroke();
    for (let a = -0.9; a <= 0.9; a += 0.45) {
      ctx.beginPath();
      ctx.moveTo(2, 0);
      ctx.lineTo(2 + Math.cos(a) * (rx + 1), Math.sin(a) * (ry - 1));
      ctx.stroke();
    }
    // Main solid brass 3/4 plate on left/bottom
    ctx.fillStyle = '#bda06d';
    ctx.strokeStyle = '#6b532c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, Math.PI * 0.35, Math.PI * 1.65);
    ctx.lineTo(4, -ry * 0.4);
    ctx.lineTo(4, ry * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cyan circuit trace & bolts
    ctx.strokeStyle = '#4de6ff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(-1, 0, rx * 0.65, Math.PI * 0.55, Math.PI * 1.45);
    ctx.stroke();
    // Central amber-gold hub + glowing sky-blue Tesla core
    ctx.fillStyle = '#b8761c';
    ctx.beginPath();
    ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4de6ff';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    // Glowing cyan lightning shards sticking out of gear notch
    ctx.fillStyle = '#73f0ff';
    for (const [lx, ly] of [
      [11, -11],
      [14, 0],
      [10, 11],
    ]) {
      ctx.beginPath();
      ctx.arc(lx, ly, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // 3. SALVAGE — Exact salvage.png card: SQUARE bolted wooden planks framed by bone braces & 4 riveted scrap-iron corners + center bar!
  if (u.skin === 'salvage') {
    const sw = rx * 1.95;
    const sh = ry * 1.9;
    // Wooden plank square body
    ctx.fillStyle = '#7d4e21';
    ctx.strokeStyle = '#2e1a08';
    ctx.lineWidth = 2;
    ctx.fillRect(-sw * 0.5, -sh * 0.5, sw, sh);
    ctx.strokeRect(-sw * 0.5, -sh * 0.5, sw, sh);
    // Plank seams
    ctx.strokeStyle = 'rgba(35, 16, 4, 0.55)';
    ctx.lineWidth = 1.3;
    for (let px = -sw * 0.25; px <= sw * 0.25; px += sw * 0.25) {
      ctx.beginPath();
      ctx.moveTo(px, -sh * 0.5);
      ctx.lineTo(px, sh * 0.5);
      ctx.stroke();
    }
    // Pale bone frame cross-braces
    ctx.strokeStyle = '#e8dec5';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(-sw * 0.36, -sh * 0.36, sw * 0.72, sh * 0.72);
    // 4 heavy riveted dark scrap-iron corner plates
    ctx.fillStyle = '#545a64';
    ctx.strokeStyle = '#1b1d22';
    ctx.lineWidth = 1.3;
    for (const [cx, cy] of [
      [-sw * 0.52, -sh * 0.52],
      [sw * 0.14, -sh * 0.52],
      [-sw * 0.52, sh * 0.16],
      [sw * 0.14, sh * 0.16],
    ]) {
      ctx.fillRect(cx, cy, sw * 0.38, sh * 0.36);
      ctx.strokeRect(cx, cy, sw * 0.38, sh * 0.36);
    }
    // Thick horizontal bolted iron bar across center
    ctx.fillRect(-sw * 0.44, -4, sw * 0.88, 8);
    ctx.strokeRect(-sw * 0.44, -4, sw * 0.88, 8);
    ctx.fillStyle = '#b4bdc9';
    ctx.beginPath();
    ctx.arc(-sw * 0.3, 0, 1.4, 0, Math.PI * 2);
    ctx.arc(sw * 0.3, 0, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // 4. LAVA — Exact lava.png card: jagged obsidian-crimson volcanic shield crowned with blazing flame spikes & glowing magma web!
  if (u.skin === 'lava') {
    // Blazing flame crest spikes along top rim
    ctx.fillStyle = '#ff9d14';
    ctx.beginPath();
    ctx.moveTo(-rx - 2, -2);
    ctx.lineTo(-rx - 1, -ry - 4);
    ctx.lineTo(-5, -ry + 1);
    ctx.lineTo(0, -ry - 6);
    ctx.lineTo(6, -ry);
    ctx.lineTo(rx + 2, -ry - 3);
    ctx.lineTo(rx + 1, 2);
    ctx.closePath();
    ctx.fill();

    // Obsidian-crimson shield body
    ctx.fillStyle = '#591008';
    ctx.strokeStyle = '#ffaa1d';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 1, rx, ry - 1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Dense glowing magma crack veins
    ctx.strokeStyle = '#ffbb29';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-9, -10);
    ctx.lineTo(-1, -2);
    ctx.lineTo(8, -8);
    ctx.moveTo(-1, -2);
    ctx.lineTo(3, 7);
    ctx.lineTo(-8, 11);
    ctx.moveTo(3, 7);
    ctx.lineTo(10, 4);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // 5. UNDEAD — Exact undead.png card: circular curved spine-vertebrae ring + fanning rib-bones + jawless skull & glowing cyan soul gems!
  if (u.skin === 'undead') {
    // Fanning top rib bones
    ctx.fillStyle = '#dcd4bc';
    ctx.strokeStyle = '#362e22';
    ctx.lineWidth = 1.3;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 3.5, -ry + 4);
      ctx.lineTo(i * 4.8, -ry - 6 + Math.abs(i) * 1.4);
      ctx.lineTo(i * 3.5 + 2.4, -ry + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Curved spinal ring
    ctx.fillStyle = '#332c24';
    ctx.strokeStyle = '#dcd4bc';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.ellipse(0, 1, rx - 1, ry - 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Central skull plate
    ctx.fillStyle = '#e8e0cc';
    ctx.strokeStyle = '#362e22';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.65, ry * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Dark skull eye sockets
    ctx.fillStyle = '#14100c';
    ctx.beginPath();
    ctx.ellipse(-4, 1, 2.8, 3.2, 0, 0, Math.PI * 2);
    ctx.ellipse(4, 1, 2.8, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    // Glowing pale cyan soul gem on skull forehead
    ctx.fillStyle = '#6ef2ff';
    ctx.beginPath();
    ctx.arc(0, -4.5, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // 6. FALLBACK (Classic / Stone Giant / Loading Fallback)
  ctx.fillStyle =
    u.type === 'stone_giant'
      ? '#8a9199'
      : u.skin === 'leaf'
      ? '#1f8a2c'
      : u.skin === 'ice'
      ? '#4c58d4'
      : u.skin === 'savage'
      ? '#c95d12'
      : u.skin === 'vamp'
      ? '#6e114c'
      : u.skin === 'pyroblaze'
      ? '#1a1715'
      : isGoldUnit
      ? '#f5c22e'
      : '#858a91';
  ctx.strokeStyle = u.skin === 'classic' ? '#c21b17' : u.skin === 'ice' ? '#c9f6ff' : accentColor;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (u.skin === 'classic' || isGoldUnit) {
    ctx.strokeStyle = '#e0b828';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.75, 5);
    ctx.lineTo(0, -6);
    ctx.lineTo(rx * 0.75, 5);
    ctx.stroke();
  } else {
    ctx.fillStyle = accentColor;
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

function getPreviewAssetUrls(unitType: BattleUnit['type'], skin: SkinId): string[] {
  const urls: string[] = [];
  if (unitType === 'giant') {
    const sg = ASSETS.skinnedGiants[skin];
    if (sg) urls.push(sg);
    else if (skin === 'classic') urls.push(ASSETS.equip.giantClub);
  } else if (unitType === 'archidon' || unitType === 'golden_archidon' || unitType === 'elite_archidon') {
    if (skin === 'classic' || unitType === 'golden_archidon') {
      urls.push(ASSETS.equip.classicQuiverT1, ASSETS.equip.classicQuiverT2, ASSETS.equip.classicQuiverT3);
    }
    if (ASSETS.skinQuivers[skin]) urls.push(ASSETS.skinQuivers[skin]);
    const h = ASSETS.skinSwHelms[skin];
    if (h) urls.push(h);
  } else if (unitType === 'swordwrath' || unitType === 'elite_swordwrath') {
    if (skin === 'classic') {
      urls.push(
        ASSETS.equip.classicSwordT0,
        ASSETS.equip.classicSwordT1,
        ASSETS.equip.classicSwordT2,
        ASSETS.equip.classicSwHelmT1,
        ASSETS.equip.classicSwHelmT2
      );
    }
    const h = skin === 'pyroblaze' ? ASSETS.skinSpHelms.pyroblaze : ASSETS.skinSwHelms[skin];
    const s = ASSETS.skinSwords[skin];
    if (h) urls.push(h);
    if (s) urls.push(s);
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
  } else if (unitType === 'magikill' && skin === 'classic') {
    urls.push(ASSETS.equip.magikillHat, ASSETS.equip.magikillStaff);
  } else if (unitType === 'miner' && skin === 'salvage') {
    urls.push(ASSETS.equip.salvagePick);
  } else if (ASSETS.unitSprites[unitType]) {
    urls.push(ASSETS.unitSprites[unitType]);
  }
  return urls;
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

  // Ensure preview automatically redraws crisply the instant any official equipment/Giant PNG loads!
  const redraw = () => {
    if (canvas.isConnected) {
      drawSkinPreviewStickman(canvas, unitType, skin, tier, selected);
    }
  };
  for (const url of getPreviewAssetUrls(unitType, skin)) {
    getLoadedImage(url, redraw);
  }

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
