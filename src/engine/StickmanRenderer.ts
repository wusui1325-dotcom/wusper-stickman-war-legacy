import { BattleUnit, SkinId } from '../types/game';
import { SKINS } from '../data/skins';
import { UNIT_STATS } from '../data/units';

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

  // Rising dead clips below ground
  if (u.state === 'rising') {
    ctx.beginPath();
    ctx.rect(screenX - 80 * s, groundY - 220 * s, 160 * s, 224 * s);
    ctx.clip();
  }

  // Ground shadow + subtle team distinction foot ring in combat
  const shadowScale = Math.max(0.45, 1 - u.jumpZ / 260);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.ellipse(screenX, groundY + 3, 18 * s * shadowScale, 5.5 * s * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  if (u.state !== 'dead' && u.id > 0) {
    ctx.strokeStyle =
      u.isUserControlled
        ? 'rgba(255, 224, 71, 0.92)'
        : u.team === 'player'
        ? 'rgba(72, 160, 255, 0.55)'
        : 'rgba(235, 64, 52, 0.55)';
    ctx.lineWidth = u.isUserControlled ? 2.6 : 1.5;
    ctx.beginPath();
    ctx.ellipse(screenX, groundY + 3, 16 * s * shadowScale, 4.8 * s * shadowScale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Death fade & collapse
  let alpha = 1;
  let fallAngle = 0;
  if (u.state === 'dead') {
    const progress = Math.min(1, (2.6 - u.deathTimer) / 0.35);
    fallAngle = -u.facing * progress * (Math.PI * 0.48);
    if (u.deathTimer < 0.8) alpha = Math.max(0, u.deathTimer / 0.8);
  }
  ctx.globalAlpha = alpha;

  const riseOffset = u.state === 'rising' ? (1 - u.riseProgress) * 58 * s : 0;
  const baseY = groundY - u.jumpZ + riseOffset;

  ctx.translate(screenX, baseY);
  if (fallAngle !== 0) ctx.rotate(fallAngle);
  ctx.scale(u.facing * s, s);

  // Body palette
  let bodyColor = '#141418';
  let gearColor = skinCfg.secondaryColor;
  let accentColor = u.team === 'player' ? (u.skin === 'classic' ? '#c92a2a' : skinCfg.accentColor) : (u.customColor || '#9e1c1c');

  if (isDeadUnit) {
    bodyColor = u.type === 'toxic_dead' ? '#365e2d' : u.type === 'pouncer_dead' ? '#2c6b32' : '#3a4a36';
    gearColor = '#66755e';
    accentColor = u.type === 'deadkai' || u.type === 'kai_rider' ? '#9c4dff' : '#7ae038';
  } else if (isGoldUnit) {
    bodyColor = '#211907';
    gearColor = '#ffd54f';
    accentColor = '#fff3a1';
  } else if (u.type === 'final_boss') {
    bodyColor = '#110d0f';
    gearColor = '#4a1b1b';
    accentColor = '#ff3d1f';
  } else if (u.type === 'griffon') {
    bodyColor = '#1a1414';
    gearColor = '#695c55';
    accentColor = '#ff5926';
  } else if (u.type === 'meric') {
    bodyColor = '#1b2029';
    gearColor = '#f0ede4';
    accentColor = '#59d2ff';
  } else if (u.skin !== 'classic') {
    bodyColor = skinCfg.primaryColor;
    gearColor = skinCfg.secondaryColor;
    accentColor = skinCfg.accentColor;
  }

  if (u.hitFlashTimer > 0) {
    bodyColor = '#ffffff';
    gearColor = '#ffcccc';
  } else if (u.freezeTimer > 0) {
    bodyColor = '#54b7e8';
    gearColor = '#d6f7ff';
  }

  // Aura glows (Rage, Madness, Skins, Golden, User Control)
  if (u.rageTimer > 0 || u.madnessTimer > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 58, 36, 0.72)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -28, 22 + Math.sin(time * 18) * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Crawling Dead pose!
  if (u.state === 'crawling') {
    drawCrawlingDead(ctx, u, bodyColor, accentColor, time);
    ctx.restore();
    drawUnitOverlays(ctx, u, screenX, baseY, s, time);
    return;
  }

  // Compute skeletal pose angles
  const walking = u.state === 'move' || u.state === 'return_gold';
  const walkCycle = walking ? Math.sin(u.animTime * (u.moveSpeed * 0.095)) : 0;
  const breathe = Math.sin(u.animTime * 3.2) * 1.4;
  const hunch = u.type === 'magikill' || u.type === 'deadkai' ? 6 : u.type === 'pouncer_dead' ? 9 : 0;
  const crouch = u.type === 'pouncer_dead' ? 8 : u.isBlocking ? 4 : 0;

  const hipX = 0;
  const hipY = -20 + crouch + (walking ? Math.abs(walkCycle) * 2.2 : 0);
  const shoulderX = hunch + (u.state === 'leap' ? 6 : 0);
  const shoulderY = -39 + crouch + breathe;
  const headX = shoulderX + (u.type === 'magikill' ? 3 : 0);
  const headY = shoulderY - 9;

  // Attack swing phase
  const atkP = u.state === 'attack' || u.state === 'leap' ? u.attackAnimProgress : 0;
  const swingAngle =
    u.state === 'attack' || u.state === 'leap'
      ? atkP < 0.35
        ? -1.4 * (atkP / 0.35) // windup
        : -1.4 + 2.85 * Math.min(1, (atkP - 0.35) / 0.35) // strike!
      : u.state === 'mine'
      ? Math.sin(u.animTime * 11) * 1.15 - 0.3
      : 0;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // ---- BACK LEG & FRONT LEG ----
  const legSwing = walkCycle * 11;
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = u.type === 'giant' || u.type === 'final_boss' || u.type === 'griffon' ? 6.5 : 4.2;

  // Back leg
  drawLimb(ctx, hipX, hipY, hipX - legSwing * 0.6, hipY + 10, hipX - legSwing, 0);
  // Front leg
  drawLimb(ctx, hipX, hipY, hipX + legSwing * 0.65 + 2, hipY + 10, hipX + legSwing, 0);

  // ---- CAPE / ROBE (Vamp, Meric, Deadkai, Golden Spearton, Champion) ----
  if (u.skin === 'vamp' || u.type === 'meric' || u.type === 'deadkai' || isGoldUnit || u.isChampion) {
    ctx.fillStyle =
      u.type === 'meric'
        ? '#ece8dd'
        : u.type === 'deadkai'
        ? '#261736'
        : isGoldUnit
        ? '#9e1919'
        : '#6b0f1a';
    ctx.beginPath();
    ctx.moveTo(shoulderX - 2, shoulderY + 2);
    ctx.lineTo(shoulderX - 15 - Math.sin(time * 7 + u.id) * 3, hipY + 12);
    ctx.lineTo(hipX - 2, hipY + 10);
    ctx.closePath();
    ctx.fill();
  }

  // ---- TORSO ----
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = u.type === 'giant' || u.type === 'final_boss' || u.type === 'griffon' ? 8.2 : 5.0;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(shoulderX, shoulderY);
  ctx.stroke();

  // Toxic Dead glowing green belly
  if (u.type === 'toxic_dead') {
    ctx.fillStyle = '#7be635';
    ctx.beginPath();
    ctx.ellipse(hipX + 2, (hipY + shoulderY) * 0.52, 6, 7, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Skin chest detail (bone ribs for Undead/Savage, lava cracks, voltaic coils)
  if (u.skin === 'undead' || u.skin === 'savage') {
    ctx.strokeStyle = u.skin === 'undead' ? '#9df06c' : '#d9c09c';
    ctx.lineWidth = 1.6;
    for (let r = 0; r < 3; r++) {
      const ry = shoulderY + 5 + r * 4;
      ctx.beginPath();
      ctx.moveTo(shoulderX - 3, ry);
      ctx.lineTo(shoulderX + 4, ry);
      ctx.stroke();
    }
  } else if (u.skin === 'lava' || u.skin === 'pyroblaze') {
    ctx.strokeStyle = u.skin === 'pyroblaze' ? '#ffe047' : '#ff741f';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 1, shoulderY + 3);
    ctx.lineTo(hipX + 1, hipY - 3);
    ctx.stroke();
  }

  // Miner Gold Sack on back!
  if (u.type === 'miner') {
    const fillRatio = Math.min(1, u.goldCarried / Math.max(1, u.goldCapacity));
    const bagSize = 7 + u.armorTier * 1.4 + fillRatio * 5;
    ctx.fillStyle = u.skin === 'classic' ? '#7a5a3a' : gearColor;
    ctx.strokeStyle = '#1f160d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(shoulderX - 9, shoulderY + 9, bagSize * 0.85, bagSize, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (fillRatio > 0.15) {
      ctx.fillStyle = '#ffd942';
      ctx.beginPath();
      ctx.arc(shoulderX - 10, shoulderY + 4, 3 + fillRatio * 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Archidon Quiver on back!
  if (u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon') {
    ctx.save();
    ctx.translate(shoulderX - 6, shoulderY + 6);
    ctx.rotate(-0.42);
    ctx.fillStyle = isGoldUnit ? '#d49d1c' : u.skin === 'classic' ? '#634227' : gearColor;
    ctx.beginPath();
    ctx.moveTo(-4, -9);
    ctx.lineTo(4, -9);
    ctx.lineTo(2.5, 9);
    ctx.lineTo(-2.5, 9);
    ctx.closePath();
    ctx.fill();
    // Arrow fletchings sticking out
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.4;
    for (let a = -2; a <= 2; a += 2) {
      ctx.beginPath();
      ctx.moveTo(a, -9);
      ctx.lineTo(a, -14);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- HEAD ----
  const headR = u.type === 'giant' || u.type === 'final_boss' || u.type === 'griffon' ? 9.5 : 7.5;
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.arc(headX, headY, headR, 0, Math.PI * 2);
  ctx.fill();

  // Iconic Eyes (Speartons, Bosses, Skins, Deads)
  if (
    u.type === 'spearton' ||
    u.type === 'golden_spearton' ||
    u.type === 'elite_spearton' ||
    u.type === 'final_boss' ||
    u.type === 'griffon' ||
    isDeadUnit ||
    u.skin !== 'classic'
  ) {
    ctx.fillStyle =
      u.type === 'final_boss'
        ? '#ff2a1a'
        : u.type === 'pouncer_dead'
        ? '#ffe838'
        : isDeadUnit
        ? '#9dff57'
        : isGoldUnit
        ? '#fff8c4'
        : u.skin === 'classic'
        ? '#ffffff'
        : skinCfg.accentColor;
    ctx.beginPath();
    ctx.arc(headX + headR * 0.42, headY - 1, u.type === 'final_boss' ? 3.2 : 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- HELMETS / HATS / CROWNS ----
  drawHeadgear(ctx, u, headX, headY, headR, gearColor, accentColor, isGoldUnit);

  // ---- ARMS & WEAPONS ----
  drawWeaponsAndArms(ctx, u, shoulderX, shoulderY, swingAngle, walkCycle, bodyColor, gearColor, accentColor, isGoldUnit, time);

  // ---- KAI RIDER: Deadkai perched on Giant's shoulders! ----
  if (u.type === 'kai_rider') {
    ctx.save();
    ctx.translate(shoulderX - 3, shoulderY - 14);
    ctx.scale(0.55, 0.55);
    ctx.fillStyle = '#241436';
    ctx.beginPath();
    ctx.moveTo(-10, 12);
    ctx.lineTo(0, -14);
    ctx.lineTo(10, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#40543a';
    ctx.beginPath();
    ctx.arc(0, -18, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c578ff';
    ctx.beginPath();
    ctx.arc(3, -19, 2.2, 0, Math.PI * 2);
    ctx.fill();
    // Necromancer staff
    ctx.strokeStyle = '#7533b8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(8, 10);
    ctx.lineTo(14, -28);
    ctx.stroke();
    ctx.fillStyle = '#c978ff';
    ctx.beginPath();
    ctx.arc(14, -30, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---- STUCK ARROWS / SPEARS (Iconic SW:L detail!) ----
  for (const sa of u.stuckArrows) {
    ctx.save();
    ctx.translate(sa.offsetX * u.facing / s, -sa.offsetY / s);
    ctx.rotate(sa.angle * u.facing);
    ctx.strokeStyle = sa.isSpear ? '#c9c2b2' : '#5e4023';
    ctx.lineWidth = sa.isSpear ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(2, 0);
    ctx.stroke();
    ctx.strokeStyle = sa.isFire ? '#ff7b1a' : '#f0ece1';
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(-18, -2.5);
    ctx.moveTo(-14, 0);
    ctx.lineTo(-18, 2.5);
    ctx.stroke();
    ctx.restore();
  }

  // Ice encasement block if frozen
  if (u.freezeTimer > 0) {
    ctx.fillStyle = 'rgba(130, 224, 255, 0.42)';
    ctx.strokeStyle = 'rgba(225, 250, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.fillRect(-15, -52, 30, 54);
    ctx.strokeRect(-15, -52, 30, 54);
  }

  ctx.restore();

  // Non-flipped overlays (HP bar, Stun stars, Pyro tags, User-Control marker)
  drawUnitOverlays(ctx, u, screenX, baseY, s, time);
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

function drawCrawlingDead(
  ctx: CanvasRenderingContext2D,
  u: BattleUnit,
  bodyColor: string,
  accentColor: string,
  time: number
): void {
  const crawl = Math.sin(time * 9 + u.id) * 5;
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  // Horizontal torso on ground
  ctx.beginPath();
  ctx.moveTo(-16, -4);
  ctx.lineTo(8, -7);
  ctx.stroke();
  // Head
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.arc(14, -9, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(17, -10, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // Clawing arms
  ctx.beginPath();
  ctx.moveTo(6, -6);
  ctx.lineTo(16 + crawl, -1);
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
  // Spearton Spartan Helmet with Mohawk Plume!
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
        ? '#9197a1'
        : isGoldUnit
        ? '#f5c22e'
        : u.armorTier >= 2
        ? '#d1a84b'
        : gearColor;
    // Mohawk plume
    ctx.fillStyle = isGoldUnit ? '#d42020' : accentColor;
    ctx.beginPath();
    ctx.arc(hx - 1, hy - hr * 0.45, hr + 5.5, Math.PI * 0.92, Math.PI * 2.02);
    ctx.lineTo(hx + hr * 0.6, hy - hr * 0.6);
    ctx.closePath();
    ctx.fill();

    // Helmet dome + cheek guard
    ctx.fillStyle = helmColor;
    ctx.beginPath();
    ctx.arc(hx, hy, hr + 1.5, Math.PI * 0.85, Math.PI * 2.18);
    ctx.lineTo(hx + hr + 1.5, hy + 4);
    ctx.lineTo(hx + 2, hy + 2);
    ctx.lineTo(hx - hr - 1, hy + 4);
    ctx.closePath();
    ctx.fill();
    return;
  }

  // Magikill Conical Wizard Hat!
  if (u.type === 'magikill') {
    ctx.fillStyle = u.skin === 'classic' ? '#1c1826' : gearColor;
    ctx.beginPath();
    ctx.ellipse(hx, hy - hr + 2, hr + 8, 3.2, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx - hr - 2, hy - hr + 2);
    ctx.lineTo(hx - 3, hy - hr - 19);
    ctx.lineTo(hx + hr + 1, hy - hr + 2);
    ctx.closePath();
    ctx.fill();
    // Hat ribbon
    ctx.strokeStyle = u.skin === 'classic' ? '#8b3fd9' : accentColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(hx - hr + 1, hy - hr + 1);
    ctx.lineTo(hx + hr - 1, hy - hr + 1);
    ctx.stroke();
    return;
  }

  // Final Boss Crowned Horned War Mask!
  if (u.type === 'final_boss') {
    ctx.fillStyle = '#2b1010';
    ctx.strokeStyle = '#ff4d26';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(hx - hr - 2, hy - 2);
    ctx.lineTo(hx - hr - 6, hy - hr - 11);
    ctx.lineTo(hx - 2, hy - hr - 3);
    ctx.lineTo(hx + 2, hy - hr - 13);
    ctx.lineTo(hx + 6, hy - hr - 3);
    ctx.lineTo(hx + hr + 5, hy - hr - 9);
    ctx.lineTo(hx + hr + 1, hy - 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    return;
  }

  // Griffon Iron Mask
  if (u.type === 'griffon') {
    ctx.fillStyle = '#756a62';
    ctx.beginPath();
    ctx.moveTo(hx - hr, hy - hr);
    ctx.lineTo(hx - hr - 4, hy - hr - 8);
    ctx.lineTo(hx + hr + 3, hy - hr - 6);
    ctx.lineTo(hx + hr + 2, hy + 3);
    ctx.lineTo(hx - hr, hy + 3);
    ctx.closePath();
    ctx.fill();
    return;
  }

  // Minion Hooded Pointed Headpiece (matching Final Boss motif per SW:L trivia!)
  if (u.type === 'minion') {
    ctx.fillStyle = '#2a2233';
    ctx.beginPath();
    ctx.moveTo(hx - hr, hy);
    ctx.lineTo(hx - 2, hy - hr - 9);
    ctx.lineTo(hx + hr, hy);
    ctx.closePath();
    ctx.fill();
    return;
  }

  // Meric White Healer Hood
  if (u.type === 'meric') {
    ctx.fillStyle = '#f2eee4';
    ctx.beginPath();
    ctx.arc(hx - 1, hy, hr + 2.2, Math.PI * 0.65, Math.PI * 2.1);
    ctx.fill();
    return;
  }

  // Swordwrath / Archidon / Miner / Giant Helmets by Upgrade Tier or Skin!
  if (u.armorTier >= 1 || u.skin !== 'classic' || isGoldUnit || u.isChampion) {
    ctx.fillStyle = isGoldUnit ? '#ffd038' : gearColor;
    ctx.beginPath();
    ctx.arc(hx, hy - 1, hr + 1.3, Math.PI, Math.PI * 2);
    ctx.fill();

    // Skin flourishes (Savage horns, Leaf crest, Ice spikes, Voltaic fins)
    if (u.skin === 'savage' || u.armorTier >= 3 || u.isChampion) {
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(hx - 3, hy - hr);
      ctx.lineTo(hx - 7, hy - hr - 6);
      ctx.moveTo(hx + 3, hy - hr);
      ctx.lineTo(hx + 7, hy - hr - 6);
      ctx.stroke();
    } else if (u.skin === 'leaf') {
      ctx.fillStyle = '#8ce052';
      ctx.beginPath();
      ctx.ellipse(hx - 3, hy - hr - 3, 5, 2.5, -0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (u.skin === 'ice') {
      ctx.fillStyle = '#c4f4ff';
      ctx.beginPath();
      ctx.moveTo(hx - 2, hy - hr);
      ctx.lineTo(hx + 1, hy - hr - 8);
      ctx.lineTo(hx + 4, hy - hr);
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
  walkCycle: number,
  bodyColor: string,
  gearColor: string,
  accentColor: string,
  isGoldUnit: boolean,
  time: number
): void {
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = u.type === 'giant' || u.type === 'final_boss' || u.type === 'griffon' ? 5.8 : 3.8;

  // MINER: Pickaxe!
  if (u.type === 'miner') {
    ctx.save();
    ctx.translate(sx + 2, sy + 2);
    ctx.rotate(swingAngle);
    drawLimb(ctx, 0, 0, 8, 5, 14, 1);
    // Pickaxe handle
    ctx.strokeStyle = '#6b4728';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(10, 8);
    ctx.lineTo(18, -14);
    ctx.stroke();
    // Pickaxe head (upgrades silver -> gold -> skinned!)
    ctx.strokeStyle = u.weaponTier >= 3 ? '#ffd84d' : u.weaponTier >= 1 ? '#cfd6de' : gearColor;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(18, -12, 9, -Math.PI * 0.78, -Math.PI * 0.15);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // ARCHIDON / GOLDEN ARCHIDON / ELITE ARCHIDON: Longbow + Drawing Bowstring!
  if (u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon') {
    const drawBack = u.state === 'attack' ? Math.sin(u.attackAnimProgress * Math.PI) * 7 : 0;
    // Front arm holding bow
    drawLimb(ctx, sx, sy + 2, sx + 8, sy + 3, sx + 15, sy - 1);
    // Back arm pulling bowstring
    drawLimb(ctx, sx, sy + 2, sx + 3 - drawBack, sy + 4, sx + 8 - drawBack, sy - 1);

    // Bow stave
    ctx.strokeStyle = isGoldUnit ? '#ffd54f' : u.weaponTier >= 2 ? '#c4913f' : u.skin === 'classic' ? '#7a5230' : gearColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx + 10, sy - 1, 14, -Math.PI * 0.44, Math.PI * 0.44);
    ctx.stroke();

    // Bowstring
    ctx.strokeStyle = '#e8e2d5';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(sx + 12, sy - 14);
    ctx.lineTo(sx + 10 - drawBack, sy - 1);
    ctx.lineTo(sx + 12, sy + 12);
    ctx.stroke();

    // Nocked arrow
    if (drawBack > 1) {
      ctx.strokeStyle = u.weaponTier >= 3 || isGoldUnit ? '#ff7b1a' : '#d6cfc0';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(sx + 10 - drawBack, sy - 1);
      ctx.lineTo(sx + 28 - drawBack * 0.5, sy - 1);
      ctx.stroke();
    }
    return;
  }

  // SPEARTON / GOLDEN SPEARTON / ELITE SPEARTON / SPEARTON DEAD: Spear (or Kopis!) + Spartan Shield!
  if (
    u.type === 'spearton' ||
    u.type === 'golden_spearton' ||
    u.type === 'elite_spearton' ||
    u.type === 'spearton_dead' ||
    u.type === 'giant_spearton_dead' ||
    u.type === 'stone_giant'
  ) {
    // Spear arm (behind shield)
    ctx.save();
    ctx.translate(sx, sy + 2);
    const jab = u.state === 'attack' ? Math.sin(u.attackAnimProgress * Math.PI) * 14 : 0;
    drawLimb(ctx, 0, 0, 7 + jab * 0.4, 4, 14 + jab, 0);

    if (u.hasSpear) {
      // Long Spartan Dory Spear
      ctx.strokeStyle = '#5c3c22';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-14 + jab, 4);
      ctx.lineTo(34 + jab, -3);
      ctx.stroke();
      // Spear tip
      ctx.fillStyle = isGoldUnit ? '#ffe266' : u.weaponTier >= 2 ? '#e8eef5' : gearColor;
      ctx.beginPath();
      ctx.moveTo(32 + jab, -6);
      ctx.lineTo(44 + jab, -4);
      ctx.lineTo(32 + jab, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      // Short curved Kopis blade after spear throw (100% authentic SW:L!)
      ctx.strokeStyle = isGoldUnit ? '#ffd54f' : '#cfd6de';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(12 + jab, 1);
      ctx.quadraticCurveTo(22 + jab, -4, 27 + jab, -1);
      ctx.stroke();
    }
    ctx.restore();

    // Round Spartan Shield!
    const shieldX = sx + (u.isBlocking ? 13 : 8);
    const shieldY = sy + (u.isBlocking ? 4 : 8);
    const shieldR = u.isBlocking ? 13.5 : 11.5;
    ctx.fillStyle =
      u.type === 'stone_giant'
        ? '#8c949e'
        : isGoldUnit
        ? '#e8b525'
        : u.armorTier >= 2
        ? '#b88c32'
        : gearColor;
    ctx.strokeStyle = '#1b1815';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(shieldX, shieldY, shieldR * 0.65, shieldR, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Spartan Lambda Λ emblem on upgraded shields!
    if (u.armorTier >= 2 || isGoldUnit) {
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(shieldX - 3, shieldY + 4);
      ctx.lineTo(shieldX, shieldY - 5);
      ctx.lineTo(shieldX + 3, shieldY + 4);
      ctx.stroke();
    }
    return;
  }

  // MAGIKILL / MERIC / DEADKAI: Staff!
  if (u.type === 'magikill' || u.type === 'meric' || u.type === 'deadkai') {
    const raise = u.state === 'attack' ? Math.sin(u.attackAnimProgress * Math.PI) * 10 : 0;
    drawLimb(ctx, sx, sy + 2, sx + 8, sy + 5 - raise * 0.4, sx + 14, sy + 2 - raise);
    ctx.strokeStyle = u.type === 'meric' ? '#d4b468' : u.type === 'deadkai' ? '#4a206b' : '#573b22';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(sx + 13, 0 - raise * 0.5);
    ctx.lineTo(sx + 16, sy - 16 - raise);
    ctx.stroke();

    // Glowing arcane orb!
    const orbColor =
      u.type === 'meric'
        ? '#6df0a8'
        : u.type === 'deadkai'
        ? '#b55cff'
        : u.skin !== 'classic'
        ? accentColor
        : '#ff9c33';
    ctx.fillStyle = orbColor;
    ctx.beginPath();
    ctx.arc(sx + 16, sy - 18 - raise, 4.5 + u.weaponTier * 0.7 + Math.sin(time * 9) * 0.8, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // GIANT / GRIFFON / FINAL BOSS / KAI RIDER / GIANT DEAD: Massive Club + Corpse!
  if (
    u.type === 'giant' ||
    u.type === 'griffon' ||
    u.type === 'final_boss' ||
    u.type === 'kai_rider' ||
    u.type === 'giant_dead'
  ) {
    // Off-hand corpse (Classic Giant detail!)
    if (u.type === 'giant') {
      ctx.save();
      ctx.translate(sx - 6, sy + 6);
      ctx.rotate(walkCycle * 0.25);
      ctx.strokeStyle = u.team === 'enemy' ? '#0e0e10' : '#7a2222';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-4, 16);
      ctx.stroke();
      ctx.fillStyle = u.team === 'enemy' ? '#0e0e10' : '#7a2222';
      ctx.beginPath();
      ctx.arc(-4, 19, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Primary arm & colossal club (or uprooted tree for Kai Rider!)
    ctx.save();
    ctx.translate(sx + 3, sy + 3);
    ctx.rotate(swingAngle - 0.3);
    drawLimb(ctx, 0, 0, 10, 6, 17, 2);

    if (u.type === 'kai_rider') {
      // Uprooted dead tree!
      ctx.strokeStyle = '#4a3525';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(15, 6);
      ctx.lineTo(26, -28);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(23, -18);
      ctx.lineTo(34, -24);
      ctx.moveTo(25, -24);
      ctx.lineTo(17, -33);
      ctx.stroke();
    } else {
      ctx.fillStyle =
        u.type === 'final_boss'
          ? '#2e1111'
          : u.type === 'griffon'
          ? '#4a3f3a'
          : u.skin !== 'classic'
          ? gearColor
          : u.team === 'enemy'
          ? '#1f1d1d'
          : '#6b472b';
      ctx.beginPath();
      ctx.moveTo(14, 5);
      ctx.lineTo(20, -26);
      ctx.lineTo(31, -24);
      ctx.lineTo(20, 6);
      ctx.closePath();
      ctx.fill();
      // Club spikes / glowing lava veins
      if (u.weaponTier >= 2 || u.type === 'griffon' || u.type === 'final_boss') {
        ctx.fillStyle = u.type === 'final_boss' ? '#ff4422' : accentColor;
        ctx.beginPath();
        ctx.arc(25, -20, 2.5, 0, Math.PI * 2);
        ctx.arc(28, -14, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  // DEAD / RISER / TOXIC / POUNCER: Outstretched zombie arms!
  if (u.type === 'dead' || u.type === 'riser_dead' || u.type === 'toxic_dead' || u.type === 'pouncer_dead') {
    const reach = Math.sin(time * 8 + u.id) * 4 + (u.state === 'attack' ? Math.sin(u.attackAnimProgress * Math.PI) * 10 : 0);
    drawLimb(ctx, sx, sy + 2, sx + 9, sy + 1, sx + 18 + reach, sy - 2);
    drawLimb(ctx, sx, sy + 4, sx + 8, sy + 7, sx + 16 + reach * 0.7, sy + 5);
    return;
  }

  // SWORDWRATH / CLUBMAN / NATIVE SPEARMAN / MINION / ELITE SWORDWRATH!
  ctx.save();
  ctx.translate(sx + 1, sy + 2);
  if (u.isBlocking) {
    // Sword held vertically in front to block!
    drawLimb(ctx, 0, 0, 7, 3, 12, -2);
    ctx.strokeStyle = gearColor;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(12, 6);
    ctx.lineTo(13, -18);
    ctx.stroke();
  } else {
    ctx.rotate(swingAngle);
    drawLimb(ctx, 0, 0, 7, 5, 13, 1);

    if (u.type === 'clubman') {
      // Wooden club
      ctx.fillStyle = '#704926';
      ctx.beginPath();
      ctx.moveTo(12, 2);
      ctx.lineTo(18, -16);
      ctx.lineTo(23, -14);
      ctx.lineTo(15, 3);
      ctx.closePath();
      ctx.fill();
    } else if (u.type === 'native_spearman') {
      ctx.strokeStyle = '#6e4928';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-8, 4);
      ctx.lineTo(28, -2);
      ctx.stroke();
      ctx.fillStyle = '#cfcac0';
      ctx.beginPath();
      ctx.moveTo(27, -5);
      ctx.lineTo(35, -2);
      ctx.lineTo(27, 1);
      ctx.closePath();
      ctx.fill();
    } else {
      // Iconic Swordwrath Blade with golden crossguard!
      const bladeLen = 20 + u.weaponTier * 2.5;
      ctx.strokeStyle = u.skin === 'classic' ? '#d9a441' : accentColor;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(17, 2);
      ctx.stroke();

      ctx.fillStyle =
        u.skin === 'lava'
          ? '#ff6a1a'
          : u.skin === 'ice'
          ? '#9eeeff'
          : u.skin === 'voltaic'
          ? '#75d1ff'
          : u.skin === 'vamp'
          ? '#d61c3c'
          : u.skin === 'pyroblaze'
          ? '#ffaa1d'
          : u.weaponTier >= 3
          ? '#f0f4fa'
          : gearColor;
      ctx.beginPath();
      ctx.moveTo(12, -1);
      ctx.lineTo(14 + bladeLen * 0.2, -bladeLen);
      ctx.lineTo(18 + bladeLen * 0.25, -bladeLen - 4);
      ctx.lineTo(17, -1);
      ctx.closePath();
      ctx.fill();

      // Sword slash motion smear!
      if ((u.state === 'attack' || u.state === 'leap') && u.attackAnimProgress > 0.35 && u.attackAnimProgress < 0.72) {
        ctx.strokeStyle = u.rageTimer > 0 ? 'rgba(255, 68, 42, 0.7)' : 'rgba(255, 244, 214, 0.55)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(10, -4, bladeLen * 0.95, -1.6, 0.4);
        ctx.stroke();
      }
    }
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
  if (u.state === 'dead') return;

  const topY = baseY - 62 * s;

  // Golden bouncing chevron above User-Controlled unit!
  if (u.isUserControlled) {
    const bounce = Math.sin(time * 8) * 4;
    ctx.save();
    ctx.fillStyle = '#ffd84d';
    ctx.strokeStyle = '#3b2400';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(screenX, topY - 12 + bounce);
    ctx.lineTo(screenX - 8, topY - 24 + bounce);
    ctx.lineTo(screenX + 8, topY - 24 + bounce);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Health Bar (always visible for damaged units, user-controlled, giants, bosses)
  const showBar =
    u.hp < u.maxHp ||
    u.isUserControlled ||
    u.type === 'giant' ||
    u.type === 'griffon' ||
    u.type === 'final_boss' ||
    u.type === 'kai_rider' ||
    u.isChampion;

  if (showBar) {
    const barW = Math.min(76, 26 * s);
    const barH = s > 1.5 ? 6 : 4;
    const ratio = Math.max(0, Math.min(1, u.hp / u.maxHp));
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(screenX - barW / 2 - 1, topY - 5, barW + 2, barH + 2);
    ctx.fillStyle =
      u.team === 'player'
        ? ratio > 0.45
          ? '#4be06b'
          : ratio > 0.2
          ? '#f0b832'
          : '#eb3b3b'
        : '#e03131';
    ctx.fillRect(screenX - barW / 2, topY - 4, barW * ratio, barH);
  }

  // Stun stars spinning!
  if (u.stunTimer > 0) {
    ctx.fillStyle = '#ffe552';
    for (let i = 0; i < 3; i++) {
      const a = time * 6 + (i * Math.PI * 2) / 3;
      const sx = screenX + Math.cos(a) * 12 * s;
      const sy = topY + 2 + Math.sin(a) * 3.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Pyroblaze explosive tags indicator
  if (u.pyroTags > 0) {
    for (let i = 0; i < u.pyroTags; i++) {
      ctx.fillStyle = '#ff6a00';
      ctx.beginPath();
      ctx.arc(screenX - (u.pyroTags - 1) * 4 + i * 8, topY - 10, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawSkinPreviewStickman(
  canvas: HTMLCanvasElement,
  unitType: BattleUnit['type'],
  skin: SkinId,
  tier = 2
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const scaleByUnit: Partial<Record<BattleUnit['type'], number>> = {
    giant: 0.68,
    magikill: 0.78,
    spearton: 0.88,
    swordwrath: 0.92,
    archidon: 0.94,
    miner: 0.94,
  };
  const scale = (scaleByUnit[unitType] ?? 0.9) * Math.min(w, h) / 68;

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
    animTime: 0.5,
    attackAnimProgress: 0,
    attackDealtHit: false,
    attackVariant: 0,
    assignedMineId: null,
    goldCarried: 25,
    goldCapacity: 40,
    mineProgress: 0,
    isUserControlled: false,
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

  drawStickmanUnit(ctx, mock, w * 0.48, h * 0.89, performance.now() * 0.001);
}

export function drawStatuePreviewCanvas(
  canvas: HTMLCanvasElement,
  model: string,
  stoneColor: string,
  highlightColor: string
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w * 0.5, h * 0.9);
  const sc = Math.min(w, h) / 185;
  ctx.scale(sc, sc);

  // Pedestal
  ctx.fillStyle = stoneColor;
  ctx.strokeStyle = '#1f1b18';
  ctx.lineWidth = 3;
  ctx.fillRect(-44, -22, 88, 22);
  ctx.strokeRect(-44, -22, 88, 22);
  ctx.fillRect(-34, -36, 68, 16);
  ctx.strokeRect(-34, -36, 68, 16);

  ctx.strokeStyle = stoneColor;
  ctx.fillStyle = stoneColor;
  ctx.lineCap = 'round';

  if (model === 'swords') {
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(-26, -36);
    ctx.lineTo(28, -138);
    ctx.moveTo(26, -36);
    ctx.lineTo(-28, -138);
    ctx.stroke();
    ctx.strokeStyle = highlightColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-26, -36);
    ctx.lineTo(28, -138);
    ctx.stroke();
  } else {
    ctx.lineWidth = model === 'giant' ? 16 : 12;
    ctx.beginPath();
    ctx.moveTo(-14, -36);
    ctx.lineTo(0, -78);
    ctx.lineTo(14, -36);
    ctx.moveTo(0, -78);
    ctx.lineTo(0, -120);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -134, model === 'giant' ? 15 : 12.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 9;
    if (model === 'classic' || model === 'king') {
      ctx.beginPath();
      ctx.moveTo(0, -114);
      ctx.lineTo(36, -122);
      ctx.moveTo(0, -114);
      ctx.lineTo(-16, -94);
      ctx.stroke();
      if (model === 'king') {
        ctx.fillStyle = '#ffd84d';
        ctx.beginPath();
        ctx.moveTo(-12, -145);
        ctx.lineTo(-14, -160);
        ctx.lineTo(0, -152);
        ctx.lineTo(14, -160);
        ctx.lineTo(12, -145);
        ctx.closePath();
        ctx.fill();
      }
    } else if (model === 'archidon') {
      ctx.beginPath();
      ctx.moveTo(0, -114);
      ctx.lineTo(24, -118);
      ctx.stroke();
      ctx.strokeStyle = highlightColor;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(16, -118, 22, -1.2, 1.2);
      ctx.stroke();
    } else if (model === 'swordwrath') {
      ctx.beginPath();
      ctx.moveTo(0, -114);
      ctx.lineTo(22, -132);
      ctx.stroke();
      ctx.strokeStyle = highlightColor;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(22, -132);
      ctx.lineTo(40, -162);
      ctx.stroke();
    } else if (model === 'spearton') {
      ctx.beginPath();
      ctx.moveTo(0, -114);
      ctx.lineTo(22, -120);
      ctx.stroke();
      ctx.fillStyle = highlightColor;
      ctx.beginPath();
      ctx.ellipse(18, -104, 12, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = highlightColor;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-16, -86);
      ctx.lineTo(42, -144);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(0, -114);
      ctx.lineTo(22, -136);
      ctx.stroke();
      ctx.strokeStyle = highlightColor;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(22, -46);
      ctx.lineTo(26, -158);
      ctx.stroke();
    }
  }
  ctx.restore();
}
