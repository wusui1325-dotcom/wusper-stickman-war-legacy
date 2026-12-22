import { BattleUnit, SkinId, StatueModelId, StatueTextureId } from '../../types/game';
import { STATUE_TEXTURES } from '../../data/skins';
import { ASSETS, getLoadedImage, getStatueAssetUrl } from '../../assets/AssetLoader';
import { STATUE_CROWN_ANCHORS, clamp, drawFivePointStar } from './kinematics';
import { drawStickmanUnit } from './drawUnit';

// ============================================================================
// ARMORY & SKINS PREVIEWS (Fixed Giant Scaling, Separate Weapon/Armor Tiers, HD Statues + Crowns!)
// ============================================================================

function getPreviewAssetUrls(unitType: BattleUnit['type'], skin: SkinId): string[] {
  const urls: string[] = [ASSETS.ui.controlIcon];
  if (unitType === 'giant') {
    if (skin === 'classic') urls.push(ASSETS.equip.giantClub);
    else {
      if (ASSETS.skinGiantHelms[skin]) urls.push(ASSETS.skinGiantHelms[skin]!);
      if (ASSETS.skinGiantClubs[skin]) urls.push(ASSETS.skinGiantClubs[skin]!);
    }
  } else if (unitType === 'archidon' || unitType === 'golden_archidon' || unitType === 'elite_archidon') {
    if (unitType === 'golden_archidon') {
      urls.push(ASSETS.equip.goldArchidonHelm, ASSETS.equip.goldArchidonQuiver);
    }
    if (skin === 'classic') {
      urls.push(
        ASSETS.skinQuivers.classic,
        ASSETS.equip.classicQuiverT1,
        ASSETS.equip.classicQuiverT2,
        ASSETS.equip.classicQuiverT3
      );
    } else if (ASSETS.skinQuivers[skin]) {
      urls.push(ASSETS.skinQuivers[skin]);
    }
    if (ASSETS.skinSwHelms[skin]) urls.push(ASSETS.skinSwHelms[skin]!);
  } else if (unitType === 'swordwrath' || unitType === 'elite_swordwrath') {
    if (skin === 'classic') {
      urls.push(
        ASSETS.equip.classicSwordT0,
        ASSETS.equip.classicSwordT1,
        ASSETS.equip.classicSwordT2,
        ASSETS.equip.classicSwordT3,
        ASSETS.equip.classicSwHelmT1,
        ASSETS.equip.classicSwHelmT2
      );
    } else {
      const h = skin === 'pyroblaze' ? ASSETS.skinSpHelms.pyroblaze : ASSETS.skinSwHelms[skin];
      const sw = ASSETS.skinSwords[skin];
      if (h) urls.push(h);
      if (sw) urls.push(sw);
    }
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
  } else if (unitType === 'magikill') {
    if (skin === 'classic') {
      urls.push(ASSETS.equip.magikillHat, ASSETS.equip.magikillStaff);
    } else {
      if (ASSETS.skinMkHats[skin]) urls.push(ASSETS.skinMkHats[skin]!);
      if (ASSETS.skinMkStaffs[skin]) urls.push(ASSETS.skinMkStaffs[skin]!);
    }
  } else if (unitType === 'miner') {
    if (ASSETS.skinPicks[skin]) urls.push(ASSETS.skinPicks[skin]);
  } else if (unitType === 'minion') {
    urls.push(ASSETS.equip.minionHelm, ASSETS.equip.minionBlade);
  } else if (unitType === 'toxic_dead') {
    urls.push(ASSETS.equip.toxicDeadRibs);
    const eq = ASSETS.equip as Record<string, string | undefined>;
    if (eq.toxicFleshGlob) urls.push(eq.toxicFleshGlob);
  } else if (unitType === 'dead') {
    urls.push(ASSETS.equip.deadBrain, ASSETS.equip.deadRibs);
  } else if (unitType === 'riser_dead') {
    urls.push(ASSETS.equip.riserBrain, ASSETS.equip.riserRibs, ASSETS.equip.riserMound);
  } else if (unitType === 'pouncer_dead') {
    urls.push(ASSETS.equip.pouncerBrain, ASSETS.equip.pouncerRibs);
  } else if (unitType === 'giant_dead') {
    urls.push(ASSETS.equip.deadBrain, ASSETS.equip.deadRibs);
    const us = ASSETS.unitSprites as Record<string, string | undefined>;
    if (us.giant_dead) urls.push(us.giant_dead);
  } else if (unitType === 'final_boss') {
    urls.push(ASSETS.equip.finalBossMask, ASSETS.equip.finalBossClub);
  } else if (unitType === 'griffon') {
    urls.push(ASSETS.equip.griffonMask, ASSETS.equip.griffonClub);
  } else if (unitType === 'stone_giant') {
    urls.push(ASSETS.equip.stoneGiantHelm, ASSETS.equip.stoneGiantShield, ASSETS.equip.speartonDeadRibs);
  } else if (unitType === 'kai_rider') {
    const eq = ASSETS.equip as Record<string, string | undefined>;
    urls.push(ASSETS.equip.kaiVisor, ASSETS.equip.kaiRiderTop, ASSETS.equip.kaiTree);
    if (eq.kaiSaddle) urls.push(eq.kaiSaddle);
    if (eq.kaiRiderBody) urls.push(eq.kaiRiderBody);
  } else if (unitType === 'spearton_dead' || unitType === 'giant_spearton_dead') {
    urls.push(ASSETS.equip.speartonDeadHelm, ASSETS.equip.speartonDeadShield, ASSETS.equip.speartonDeadRibs);
  } else if (unitType === 'deadkai') {
    urls.push(ASSETS.equip.deadkaiSkull, ASSETS.equip.deadkaiMantle, ASSETS.equip.deadkaiScythe);
  } else if (unitType === 'native_spearman') {
    urls.push(ASSETS.equip.nativeSpear, ASSETS.equip.nativeShield);
    const eq = ASSETS.equip as Record<string, string | undefined>;
    if (eq.nativeHeadband) urls.push(eq.nativeHeadband);
  } else if (unitType === 'meric') {
    urls.push(ASSETS.equip.mericRobe, ASSETS.equip.mericStaff);
  }
  return urls;
}

export function drawSkinPreviewStickman(
  canvas: HTMLCanvasElement,
  unitType: BattleUnit['type'],
  skin: SkinId,
  tier = 3,
  selected = false,
  weaponTierArg?: number,
  armorTierArg?: number,
  shieldTierArg?: number
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Resolve separate weaponTier, armorTier & shieldTier (from explicit args OR canvas dataset!)
  const resolvedWeaponTier =
    weaponTierArg !== undefined
      ? weaponTierArg
      : canvas.dataset.weaponTier !== undefined
      ? Number(canvas.dataset.weaponTier)
      : tier;
  const resolvedArmorTier =
    armorTierArg !== undefined
      ? armorTierArg
      : canvas.dataset.armorTier !== undefined
      ? Number(canvas.dataset.armorTier)
      : tier;
  const resolvedShieldTier =
    shieldTierArg !== undefined
      ? shieldTierArg
      : canvas.dataset.shieldTier !== undefined
      ? Number(canvas.dataset.shieldTier)
      : resolvedArmorTier;

  const redraw = () => {
    if (canvas.isConnected) {
      drawSkinPreviewStickman(
        canvas,
        unitType,
        skin,
        tier,
        selected,
        resolvedWeaponTier,
        resolvedArmorTier,
        resolvedShieldTier
      );
    }
  };
  for (const url of getPreviewAssetUrls(unitType, skin)) {
    getLoadedImage(url, redraw);
  }

  // FIXED PREVIEW SCALING: Giant now towers ~1.65–1.75x over Swordwrath in Armory & Skins parade!
  // Mini-emblems (w <= 82) scale cleanly to fill the badge.
  const isMiniBadge = w <= 82 && h <= 92;
  const isGiant =
    unitType === 'giant' ||
    unitType === 'giant_dead' ||
    unitType === 'giant_spearton_dead' ||
    unitType === 'stone_giant' ||
    unitType === 'griffon' ||
    unitType === 'final_boss' ||
    unitType === 'kai_rider';

  let scale: number;
  if (isMiniBadge) {
    scale = (isGiant ? 0.72 : 0.78) * (h / 76);
  } else if (isGiant) {
    // Giant fills ~84..92% of canvas height (scaling smoothly with Giant Growth Lv0..3!)
    const growthBonus = 1 + clamp(resolvedArmorTier, 0, 3) * 0.04;
    scale = Math.min((h * 0.84 * growthBonus) / 82, (w * 0.94) / 76);
  } else {
    // Normal units stand tall & clear on Armory pedestals (~62..68% of canvas height)
    const unitRatio: Partial<Record<BattleUnit['type'], number>> = {
      miner: 0.60,
      swordwrath: 0.63,
      archidon: 0.63,
      spearton: 0.66,
      magikill: 0.66,
    };
    const r = unitRatio[unitType] ?? 0.62;
    scale = Math.min((h * r) / 72, (w * 0.88) / 64);
  }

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
    weaponTier: resolvedWeaponTier,
    armorTier: resolvedArmorTier,
    shieldTier: resolvedShieldTier,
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

  // Shift Giant slightly right-of-center so dragged corpse + over-shoulder club fit cleanly in canvas!
  const centerX = isGiant ? w * 0.6 : unitType === 'miner' ? w * 0.57 : w * 0.5;
  const footY = isGiant ? h * 0.91 : h * 0.9;
  drawStickmanUnit(ctx, mock, centerX, footY, performance.now() * 0.001);
}

// Alias for ergonomics
export const drawUnitPreview = drawSkinPreviewStickman;

function drawPreviewStatueCrown(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  crownLevel: number,
  scale: number
): void {
  if (crownLevel <= 0) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const fill = crownLevel >= 3 ? '#ffe038' : crownLevel === 2 ? '#ebb824' : '#c98842';
  const stroke = crownLevel >= 2 ? '#5c3c04' : '#4a2b0d';
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-12, 4);
  ctx.lineTo(-14, -7);
  ctx.lineTo(-6, -1);
  ctx.lineTo(0, crownLevel >= 3 ? -12 : -9);
  ctx.lineTo(6, -1);
  ctx.lineTo(14, -7);
  ctx.lineTo(12, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (crownLevel >= 2) {
    ctx.fillStyle = '#eb2f2f';
    ctx.beginPath();
    ctx.arc(0, -1, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (crownLevel >= 3) {
    ctx.fillStyle = '#26c4ff';
    ctx.beginPath();
    ctx.arc(-7, 0.5, 1.8, 0, Math.PI * 2);
    ctx.arc(7, 0.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    // Crisp crown gleam star
    drawFivePointStar(ctx, 0, -12, 4.2, 1.8, 1, '#fffbe0');
  }
  ctx.restore();
}

export function drawStatuePreviewCanvas(
  canvas: HTMLCanvasElement,
  model: string,
  stoneColor: string,
  highlightColor: string,
  texture: StatueTextureId = 'classic',
  crownLevelArg?: number,
  healthLevelArg?: number
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const resolvedCrown =
    crownLevelArg !== undefined
      ? crownLevelArg
      : canvas.dataset.crown !== undefined
      ? Number(canvas.dataset.crown)
      : canvas.dataset.statueCrown !== undefined
      ? Number(canvas.dataset.statueCrown)
      : 0;
  const resolvedHealth =
    healthLevelArg !== undefined
      ? healthLevelArg
      : canvas.dataset.health !== undefined
      ? Number(canvas.dataset.health)
      : canvas.dataset.statueHealth !== undefined
      ? Number(canvas.dataset.statueHealth)
      : 0;

  const url = getStatueAssetUrl(model as StatueModelId, texture);
  const redraw = () => {
    if (canvas.isConnected) {
      drawStatuePreviewCanvas(canvas, model, stoneColor, highlightColor, texture, resolvedCrown, resolvedHealth);
    }
  };
  const img = getLoadedImage(url, redraw);

  if (img) {
    const pad = 6;
    const crownRoom = resolvedCrown > 0 ? 12 : 0;
    const availW = w - pad * 2;
    const availH = h - pad * 2 - crownRoom;
    const healthBoost = 0.88 + clamp(resolvedHealth, 0, 3) * 0.04;
    const ratio = Math.min(availW / img.naturalWidth, availH / img.naturalHeight) * healthBoost;
    const dw = img.naturalWidth * ratio;
    const dh = img.naturalHeight * ratio;
    const drawX = (w - dw) * 0.5;
    const drawY = h - dh - pad;

    ctx.save();
    // Use real HD Statue variant PNGs directly — ZERO CSS `ctx.filter` except rare non-native fallback (e.g. king:burning)!
    const hasNativeVariant = Boolean(ASSETS.statueVariants[`${model}:${texture}`]);
    if (!hasNativeVariant && texture !== 'classic') {
      if (texture === 'golden') ctx.filter = 'sepia(1) saturate(4.2) brightness(1.18) hue-rotate(-8deg)';
      else if (texture === 'glacial') ctx.filter = 'sepia(1) saturate(3.2) hue-rotate(162deg) brightness(1.18)';
      else if (texture === 'burning') ctx.filter = 'sepia(1) saturate(4.8) hue-rotate(-36deg) brightness(0.92)';
    }
    ctx.drawImage(img, drawX, drawY, dw, dh);
    ctx.restore();

    // Render Armory Statue Crown Tier cleanly on top of Statue preview!
    if (resolvedCrown > 0) {
      const anchor = STATUE_CROWN_ANCHORS[model] || STATUE_CROWN_ANCHORS.classic;
      const cx = w * 0.5 + dw * anchor.dx;
      const cy = drawY + dh * (1 - anchor.dy);
      drawPreviewStatueCrown(ctx, cx, cy, resolvedCrown, clamp(dh / 145, 0.55, 1.15) * anchor.scale);
    }
    return;
  }

  // Immediate sculpted rock silhouette fallback while HD PNG loads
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

  if (resolvedCrown > 0) {
    drawPreviewStatueCrown(ctx, w * 0.5, h * 0.16, resolvedCrown, clamp(h / 180, 0.55, 1.0));
  }
}

export const drawStatuePreview = drawStatuePreviewCanvas;
