import { BiomeId, GoldMine, StatueEntity, StatueModelId } from '../types/game';
import { STATUE_TEXTURES } from '../data/skins';
import { GameEngine, WORLD_WIDTH } from './GameEngine';
import { drawStickmanUnit } from './StickmanRenderer';

interface BiomePalette {
  skyTop: string;
  skyBottom: string;
  sunColor: string;
  farHill: string;
  midHill: string;
  nearHill: string;
  groundTop: string;
  groundBottom: string;
  grassAccent: string;
}

const BIOME_PALETTES: Record<BiomeId, BiomePalette> = {
  grass_hills: {
    skyTop: '#4e7ca8',
    skyBottom: '#f2c57c',
    sunColor: '#fff1b8',
    farHill: '#6c7c85',
    midHill: '#5c6b53',
    nearHill: '#4c5c3d',
    groundTop: '#8a7c4e',
    groundBottom: '#574a2c',
    grassAccent: '#63783b',
  },
  desert: {
    skyTop: '#a34a28',
    skyBottom: '#f7c16c',
    sunColor: '#fff3a1',
    farHill: '#b06d43',
    midHill: '#9c5a33',
    nearHill: '#854a28',
    groundTop: '#d49d57',
    groundBottom: '#9e6c32',
    grassAccent: '#b87d39',
  },
  red_highlands: {
    skyTop: '#4f1e24',
    skyBottom: '#d96b43',
    sunColor: '#ffd485',
    farHill: '#5e2c2e',
    midHill: '#4a2323',
    nearHill: '#3b1d1c',
    groundTop: '#7d4d3a',
    groundBottom: '#4a2a1e',
    grassAccent: '#5e3528',
  },
  dark_barrens: {
    skyTop: '#1c2029',
    skyBottom: '#5c5866',
    sunColor: '#c7cad4',
    farHill: '#2c2f38',
    midHill: '#25262e',
    nearHill: '#1d1e24',
    groundTop: '#524c48',
    groundBottom: '#2e2a28',
    grassAccent: '#3d3834',
  },
  ice_hills: {
    skyTop: '#3e6d99',
    skyBottom: '#cbe9fa',
    sunColor: '#ffffff',
    farHill: '#7fa8c7',
    midHill: '#6590b0',
    nearHill: '#4d7696',
    groundTop: '#d6ebf7',
    groundBottom: '#94b8cf',
    grassAccent: '#b8dff2',
  },
  dead_forest: {
    skyTop: '#0b0e17',
    skyBottom: '#28362e',
    sunColor: '#d9f0c5', // Moon!
    farHill: '#151c1d',
    midHill: '#121a18',
    nearHill: '#0e1713',
    groundTop: '#343b2f',
    groundBottom: '#1c2119',
    grassAccent: '#293322',
  },
  volcanic: {
    skyTop: '#240b0b',
    skyBottom: '#b83c14',
    sunColor: '#ff8a24',
    farHill: '#381512',
    midHill: '#2b100e',
    nearHill: '#1f0b0a',
    groundTop: '#4a261d',
    groundBottom: '#26100b',
    grassAccent: '#ff5114',
  },
};

export class BattleRenderer {
  public render(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    width: number,
    height: number
  ): void {
    engine.viewportWidth = width;
    engine.viewportHeight = height;

    const palette = BIOME_PALETTES[engine.biome] || BIOME_PALETTES.grass_hills;
    const groundStartY = height * 0.65;
    const groundBandH = height * 0.25;
    const time = engine.elapsedTime;

    ctx.save();

    // Camera Shake
    if (engine.shakeAmount > 0.2) {
      const sx = (Math.random() - 0.5) * engine.shakeAmount * 1.4;
      const sy = (Math.random() - 0.5) * engine.shakeAmount * 1.1;
      ctx.translate(sx, sy);
    }

    // 1. SKY + SUN / MOON / SUNSET PROGRESSION
    this.drawSky(ctx, engine, palette, width, groundStartY);

    // 2. PARALLAX MOUNTAINS & LANDMARKS
    this.drawParallaxHills(ctx, engine, palette, width, groundStartY);

    // 3. 2.5D BATTLEFIELD GROUND PLANE
    this.drawGround(ctx, engine, palette, width, height, groundStartY, groundBandH);

    // 4. CASTLES / GARRISON TOWERS & CASTLE ARCHERS
    this.drawCastleTower(ctx, engine, 'player', 120 - engine.cameraX, groundStartY + groundBandH * 0.36);
    if (engine.enemyStatue.hp > 0 || engine.enemyStatue.crumbleProgress > 0) {
      this.drawCastleTower(ctx, engine, 'enemy', WORLD_WIDTH - 120 - engine.cameraX, groundStartY + groundBandH * 0.36);
    }

    // 5. ENDLESS DEADS MAGIKILL GRAVE EASTER EGG (corpse Night 1 -> skeleton Night 2 -> grave Night 3+!)
    if (engine.config.mode === 'endless_deads') {
      this.drawMagikillGrave(ctx, 1180 - engine.cameraX, groundStartY + 14, engine.config.endlessNight || 1);
    }

    // 6. GOLD MINES
    for (const mine of engine.mines) {
      const mx = mine.x - engine.cameraX;
      if (mx < -120 || mx > width + 120) continue;
      const my = groundStartY + mine.y * groundBandH;
      this.drawGoldMine(ctx, mine, mx, my);
    }

    // 7. STATUES (Player & Enemy)
    this.drawStatue(ctx, engine.playerStatue, engine.playerStatue.x - engine.cameraX, groundStartY + groundBandH * 0.48, time);
    if (engine.enemyStatue.maxHp > 1 && (engine.enemyStatue.hp > 0 || engine.enemyStatue.crumbleProgress < 1)) {
      this.drawStatue(ctx, engine.enemyStatue, engine.enemyStatue.x - engine.cameraX, groundStartY + groundBandH * 0.48, time);
    }

    // 8. BARRICADES
    for (const bar of engine.barricades) {
      if (bar.hp <= 0) continue;
      const bx = bar.x - engine.cameraX;
      if (bx < -100 || bx > width + 100) continue;
      this.drawBarricade(ctx, bx, groundStartY + groundBandH * 0.5, bar.hp, bar.maxHp, bar.level);
    }

    // 9. SALVAGE SCRAP PICKUPS
    for (const sc of engine.scraps) {
      const sx = sc.x - engine.cameraX;
      const sy = groundStartY + sc.y * groundBandH;
      ctx.fillStyle = '#e8bd46';
      ctx.strokeStyle = '#5c4110';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.rect(sx - 6, sy - 5, 12, 8);
      ctx.fill();
      ctx.stroke();
    }

    // 10. Y-SORTED UNITS!
    const sortedUnits = [...engine.units].sort((a, b) => a.y - b.y);
    for (const u of sortedUnits) {
      const ux = u.x - engine.cameraX;
      if (ux < -180 || ux > width + 180) continue;
      const uy = groundStartY + u.y * groundBandH;
      drawStickmanUnit(ctx, u, ux, uy, time);
    }

    // 11. ARCHIDON MANUAL AIMING ARC PREVIEW!
    const controlled = engine.getControlledUnit();
    if (controlled && (controlled.type === 'archidon' || controlled.type === 'golden_archidon' || controlled.type === 'elite_archidon') && engine.bowCharge > 0.05) {
      this.drawBowAimPreview(ctx, engine, controlled, groundStartY, groundBandH);
    }

    // 12. PROJECTILES (Arrows, Fire Arrows, Spears, Toxic Globs, Turret Lasers!)
    this.drawProjectiles(ctx, engine, groundStartY, groundBandH);

    // 13. PARTICLES (Blood, Sparks, Gold, Lightning, Fissures, Explosions)
    this.drawParticles(ctx, engine, groundStartY, groundBandH);

    // 14. FLOATING COMBAT TEXTS
    for (const f of engine.floatingTexts) {
      const fx = f.x - engine.cameraX;
      const fy = groundStartY + f.y * groundBandH - f.z;
      ctx.save();
      ctx.globalAlpha = Math.min(1, f.life / (f.maxLife * 0.45));
      ctx.font = `900 ${Math.round(15 * f.scale)}px "Barlow Condensed", "Noto Serif TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 3.5;
      ctx.strokeText(f.text, fx, fy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, fx, fy);
      ctx.restore();
    }

    // 15. FINAL BOSS QTE CINEMATIC OVERLAY!
    if (engine.finalBossQTE.active) {
      this.drawFinalBossQTE(ctx, engine, width, height, groundStartY + groundBandH * 0.5);
    }

    // 16. AMBIENT WEATHER (Snow in Ice Hills, Embers in Volcanic, Mist in Dead Forest)
    this.drawWeather(ctx, engine.biome, width, height, time);

    ctx.restore();
  }

  private drawSky(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    pal: BiomePalette,
    w: number,
    horizonY: number
  ): void {
    const grad = ctx.createLinearGradient(0, 0, 0, horizonY);
    // Sunset progression on survival/ambush stages!
    const sunsetRatio =
      engine.objective === 'survive_sunset' && engine.surviveDuration > 0
        ? Math.min(1, engine.elapsedTime / engine.surviveDuration)
        : 0;
    grad.addColorStop(0, sunsetRatio > 0.6 ? '#26142e' : pal.skyTop);
    grad.addColorStop(1, sunsetRatio > 0.6 ? '#c4461d' : pal.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, horizonY + 10);

    // Sun or Moon
    const sunX = w * 0.72 - (engine.cameraX / WORLD_WIDTH) * 90;
    const sunY = horizonY * (0.28 + sunsetRatio * 0.65);
    const sunR = engine.biome === 'dead_forest' ? 42 : 48;

    const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.3, sunX, sunY, sunR * 3.2);
    halo.addColorStop(0, pal.sunColor);
    halo.addColorStop(0.35, engine.biome === 'dead_forest' ? 'rgba(180,230,170,0.22)' : 'rgba(255,215,120,0.35)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pal.sunColor;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawParallaxHills(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    pal: BiomePalette,
    w: number,
    horizonY: number
  ): void {
    const layers = [
      { speed: 0.14, color: pal.farHill, amp: 72, freq: 0.0022, base: horizonY - 46 },
      { speed: 0.3, color: pal.midHill, amp: 52, freq: 0.0036, base: horizonY - 22 },
      { speed: 0.55, color: pal.nearHill, amp: 28, freq: 0.0055, base: horizonY - 4 },
    ];
    for (const l of layers) {
      ctx.fillStyle = l.color;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 10);
      for (let x = 0; x <= w + 40; x += 28) {
        const wx = x + engine.cameraX * l.speed;
        const h =
          Math.sin(wx * l.freq) * l.amp * 0.65 +
          Math.cos(wx * l.freq * 1.9 + 1.2) * l.amp * 0.35;
        ctx.lineTo(x, l.base - Math.abs(h));
      }
      ctx.lineTo(w, horizonY + 10);
      ctx.closePath();
      ctx.fill();
    }

    // Biome props in mid-distance (dead trees in Dead Forest, mesas/cacti in Desert, pines in Ice)
    if (engine.biome === 'dead_forest' || engine.biome === 'dark_barrens') {
      ctx.strokeStyle = '#151814';
      ctx.lineWidth = 4;
      for (let i = 0; i < 14; i++) {
        const tx = ((i * 290 + 180) - engine.cameraX * 0.65);
        if (tx < -60 || tx > w + 60) continue;
        const baseY = horizonY + 4;
        ctx.beginPath();
        ctx.moveTo(tx, baseY);
        ctx.lineTo(tx - 3, baseY - 58);
        ctx.moveTo(tx - 2, baseY - 38);
        ctx.lineTo(tx - 22, baseY - 55);
        ctx.moveTo(tx - 2, baseY - 42);
        ctx.lineTo(tx + 18, baseY - 62);
        ctx.stroke();
      }
    }
  }

  private drawGround(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    pal: BiomePalette,
    w: number,
    h: number,
    groundStartY: number,
    groundBandH: number
  ): void {
    const grad = ctx.createLinearGradient(0, groundStartY, 0, h);
    grad.addColorStop(0, pal.groundTop);
    grad.addColorStop(1, pal.groundBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, groundStartY, w, h - groundStartY);

    // Subtle horizon grass/ridge strip
    ctx.fillStyle = pal.grassAccent;
    ctx.fillRect(0, groundStartY - 3, w, 7);

    // Ground road / worn battlefield dirt track in center of lane
    ctx.fillStyle = 'rgba(0, 0, 0, 0.11)';
    ctx.fillRect(0, groundStartY + groundBandH * 0.22, w, groundBandH * 0.56);

    // Scrolling terrain pebbles & grass tufts for motion clarity!
    const step = 130;
    const startIdx = Math.floor(engine.cameraX / step);
    const endIdx = startIdx + Math.ceil(w / step) + 2;
    for (let i = startIdx; i <= endIdx; i++) {
      const gx = i * step - engine.cameraX;
      const hash = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
      const gy = groundStartY + 12 + hash * (groundBandH * 0.85);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.beginPath();
      ctx.ellipse(gx, gy, 10 + hash * 12, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawCastleTower(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    team: 'player' | 'enemy',
    x: number,
    groundY: number
  ): void {
    if (x < -160 || x > engine.viewportWidth + 160) return;
    const garrisoned = engine.units.filter((u) => u.team === team && u.state === 'garrisoned').length;
    const statue = team === 'player' ? engine.playerStatue : engine.enemyStatue;
    const archersVisible = Math.min(5, 1 + statue.castleArcherLevel + Math.floor(garrisoned / 2));

    ctx.save();
    // Stone fortress wall & battlements
    ctx.fillStyle = team === 'player' ? '#524f49' : '#3d3030';
    ctx.strokeStyle = '#1f1c19';
    ctx.lineWidth = 2.5;
    ctx.fillRect(x - 52, groundY - 148, 104, 152);
    ctx.strokeRect(x - 52, groundY - 148, 104, 152);

    // Crenellations
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(x - 54 + i * 28, groundY - 166, 20, 20);
      ctx.strokeRect(x - 54 + i * 28, groundY - 166, 20, 20);
    }

    // Arched fortress gate
    ctx.fillStyle = '#14110f';
    ctx.beginPath();
    ctx.arc(x, groundY - 34, 24, Math.PI, 0);
    ctx.lineTo(x + 24, groundY + 4);
    ctx.lineTo(x - 24, groundY + 4);
    ctx.closePath();
    ctx.fill();

    // Banner flag
    ctx.fillStyle = team === 'player' ? '#2563eb' : engine.enemyColor;
    ctx.fillRect(x - 14, groundY - 130, 28, 42);
    ctx.fillStyle = '#ffd84d';
    ctx.beginPath();
    ctx.arc(x, groundY - 110, 6, 0, Math.PI * 2);
    ctx.fill();

    // Castle Archers standing atop parapet!
    const dir = team === 'player' ? 1 : -1;
    for (let i = 0; i < archersVisible; i++) {
      const ax = x - 34 + i * 17;
      const ay = groundY - 150;
      ctx.fillStyle = '#141418';
      ctx.beginPath();
      ctx.arc(ax, ay - 22, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#141418';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(ax, ay - 18);
      ctx.lineTo(ax, ay);
      ctx.stroke();
      // Tiny bow
      ctx.strokeStyle = statue.castleArcherLevel >= 3 ? '#ff8b26' : '#a88450';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ax + dir * 5, ay - 12, 6, -1.1, 1.1);
      ctx.stroke();
    }

    if (garrisoned > 0) {
      ctx.fillStyle = '#ffd84d';
      ctx.font = '700 13px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`🏰 ${garrisoned}`, x, groundY - 174);
    }
    ctx.restore();
  }

  private drawGoldMine(ctx: CanvasRenderingContext2D, mine: GoldMine, x: number, y: number): void {
    const ratio = mine.infinite ? 1 : Math.max(0, mine.gold / mine.maxGold);
    ctx.save();
    // Base rocky mound
    ctx.fillStyle = '#47423b';
    ctx.strokeStyle = '#1f1c18';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 32, y + 6);
    ctx.lineTo(x - 22, y - 18);
    ctx.lineTo(x + 4, y - 24);
    ctx.lineTo(x + 28, y - 10);
    ctx.lineTo(x + 34, y + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gleaming Gold ore chunks scaled by remaining Gold!
    if (ratio > 0) {
      const chunks = Math.max(1, Math.ceil(ratio * 5));
      for (let i = 0; i < chunks; i++) {
        const cx = x - 14 + i * 7;
        const cy = y - 6 - (i % 2) * 8;
        ctx.fillStyle = i % 2 === 0 ? '#ffd842' : '#e6a817';
        ctx.beginPath();
        ctx.moveTo(cx - 5, cy + 5);
        ctx.lineTo(cx, cy - 7 * (0.5 + ratio * 0.5));
        ctx.lineTo(cx + 6, cy + 4);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Subtle remaining gold tag
    ctx.font = '700 11px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = ratio > 0 ? '#ffe169' : '#888';
    ctx.fillText(mine.infinite ? '∞' : `${Math.round(mine.gold)}`, x, y + 19);
    ctx.restore();
  }

  private drawStatue(
    ctx: CanvasRenderingContext2D,
    statue: StatueEntity,
    x: number,
    groundY: number,
    time: number
  ): void {
    const tex = STATUE_TEXTURES[statue.texture] || STATUE_TEXTURES.classic;
    const sizeMult = 1 + statue.healthLevel * 0.1;
    const crumbleY = statue.crumbleProgress * 125;
    const shakeX = statue.hitShake > 0 ? Math.sin(time * 80) * 5 : 0;

    ctx.save();
    ctx.translate(x + shakeX, groundY + crumbleY);
    ctx.scale(sizeMult, sizeMult);

    // Aura glow for Glacial / Burning / Golden / Turret
    if (statue.texture !== 'classic' || statue.turretTimer > 0) {
      const glow = ctx.createRadialGradient(0, -85, 10, 0, -85, 95);
      glow.addColorStop(0, statue.turretTimer > 0 ? 'rgba(255, 68, 82, 0.45)' : tex.glowColor);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -85, 95, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pedestal base
    ctx.fillStyle = tex.stoneColor;
    ctx.strokeStyle = '#24221e';
    ctx.lineWidth = 2.5;
    ctx.fillRect(-48, -24, 96, 28);
    ctx.strokeRect(-48, -24, 96, 28);
    ctx.fillRect(-38, -40, 76, 18);
    ctx.strokeRect(-38, -40, 76, 18);

    // Statue Sculpture Silhouette by Model!
    const dir = statue.team === 'player' ? 1 : -1;
    ctx.save();
    ctx.scale(dir, 1);
    this.drawStatueSculpture(ctx, statue.model, tex.stoneColor, tex.highlightColor);
    ctx.restore();

    // Statue Crown upgrade!
    if (statue.crownLevel > 0) {
      ctx.fillStyle = statue.crownLevel >= 3 ? '#ffe047' : statue.crownLevel === 2 ? '#e0a82e' : '#b88628';
      ctx.strokeStyle = '#4a3104';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-14, -148);
      ctx.lineTo(-16, -162);
      ctx.lineTo(-7, -155);
      ctx.lineTo(0, -166);
      ctx.lineTo(7, -155);
      ctx.lineTo(16, -162);
      ctx.lineTo(14, -148);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Damage cracks on statue as HP drops!
    const hpRatio = Math.max(0, statue.hp / statue.maxHp);
    if (hpRatio < 0.75) {
      ctx.strokeStyle = '#1c1816';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-18, -32);
      ctx.lineTo(-4, -55);
      ctx.lineTo(10, -45);
      if (hpRatio < 0.4) {
        ctx.moveTo(12, -100);
        ctx.lineTo(-6, -80);
        ctx.lineTo(8, -62);
      }
      ctx.stroke();
    }

    // Damage Reduction Shield dome when reinforcements trigger!
    if (statue.damageReductionTimer > 0) {
      ctx.strokeStyle = 'rgba(255, 224, 102, 0.85)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, -78, 72, Math.PI, Math.PI * 2);
      ctx.stroke();
    }

    // Statue Turret glowing crystal orb
    if (statue.turretTimer > 0) {
      ctx.fillStyle = '#ff4252';
      ctx.beginPath();
      ctx.arc(0, -156, 11 + Math.sin(time * 16) * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Solid Iconic Statue Health Bar above monument!
    if (statue.hp > 0) {
      const barW = 114;
      const barH = 11;
      const barY = groundY - 186 * sizeMult;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.fillRect(x - barW / 2 - 2, barY - 2, barW + 4, barH + 4);
      ctx.fillStyle = statue.team === 'player' ? '#36c959' : '#d93226';
      ctx.fillRect(x - barW / 2, barY, barW * hpRatio, barH);
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x - barW / 2 - 2, barY - 2, barW + 4, barH + 4);
      ctx.fillStyle = '#fff';
      ctx.font = '700 11px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(statue.hp)} / ${statue.maxHp}`, x, barY - 5);
    }
  }

  private drawStatueSculpture(
    ctx: CanvasRenderingContext2D,
    model: StatueModelId,
    stone: string,
    hi: string
  ): void {
    ctx.strokeStyle = stone;
    ctx.fillStyle = stone;
    ctx.lineCap = 'round';

    if (model === 'swords') {
      // Pertland Crossed Swords Statue!
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(-26, -40);
      ctx.lineTo(28, -142);
      ctx.moveTo(26, -40);
      ctx.lineTo(-28, -142);
      ctx.stroke();
      ctx.strokeStyle = hi;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-26, -40);
      ctx.lineTo(28, -142);
      ctx.stroke();
      return;
    }

    // Sculpted Stickman Statue base pose (pointing forward for classic, or holding weapon!)
    ctx.lineWidth = model === 'giant' ? 16 : 12;
    // Legs
    ctx.beginPath();
    ctx.moveTo(-14, -40);
    ctx.lineTo(0, -82);
    ctx.lineTo(14, -40);
    ctx.stroke();
    // Torso
    ctx.beginPath();
    ctx.moveTo(0, -82);
    ctx.lineTo(0, -124);
    ctx.stroke();
    // Head
    ctx.beginPath();
    ctx.arc(0, -138, model === 'giant' ? 16 : 13, 0, Math.PI * 2);
    ctx.fill();

    // Arms & emblem per model
    ctx.lineWidth = 9;
    if (model === 'classic' || model === 'king') {
      // Iconic Order pointing arm!
      ctx.beginPath();
      ctx.moveTo(0, -118);
      ctx.lineTo(36, -126);
      ctx.moveTo(0, -118);
      ctx.lineTo(-16, -96);
      ctx.stroke();
    } else if (model === 'archidon') {
      ctx.beginPath();
      ctx.moveTo(0, -118);
      ctx.lineTo(26, -124);
      ctx.stroke();
      ctx.strokeStyle = hi;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(18, -122, 24, -1.2, 1.2);
      ctx.stroke();
    } else if (model === 'swordwrath') {
      ctx.beginPath();
      ctx.moveTo(0, -118);
      ctx.lineTo(24, -138);
      ctx.stroke();
      ctx.strokeStyle = hi;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(24, -138);
      ctx.lineTo(42, -166);
      ctx.stroke();
    } else if (model === 'spearton') {
      ctx.beginPath();
      ctx.moveTo(0, -118);
      ctx.lineTo(24, -124);
      ctx.stroke();
      ctx.fillStyle = hi;
      ctx.beginPath();
      ctx.ellipse(18, -108, 12, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hi;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-18, -90);
      ctx.lineTo(44, -148);
      ctx.stroke();
    } else {
      // Magikill / Meric / Giant / Kai raised staff or club!
      ctx.beginPath();
      ctx.moveTo(0, -118);
      ctx.lineTo(24, -142);
      ctx.stroke();
      ctx.strokeStyle = hi;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(24, -50);
      ctx.lineTo(28, -162);
      ctx.stroke();
    }
  }

  private drawBarricade(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    hp: number,
    maxHp: number,
    level: number
  ): void {
    ctx.save();
    ctx.fillStyle = level >= 3 ? '#69727d' : level === 2 ? '#6e563a' : '#7a522d';
    ctx.strokeStyle = '#1f160e';
    ctx.lineWidth = 2.5;
    for (let i = -2; i <= 2; i++) {
      const px = x + i * 10;
      const py = y - 62 + Math.abs(i) * 4;
      ctx.beginPath();
      ctx.moveTo(px - 5, y + 18);
      ctx.lineTo(px - 4, py);
      ctx.lineTo(px, py - 14);
      ctx.lineTo(px + 4, py);
      ctx.lineTo(px + 5, y + 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Cross beams
    ctx.fillRect(x - 28, y - 34, 56, 9);
    ctx.strokeRect(x - 28, y - 34, 56, 9);
    ctx.fillRect(x - 28, y - 8, 56, 9);
    ctx.strokeRect(x - 28, y - 8, 56, 9);

    // HP Bar
    const ratio = Math.max(0, hp / maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(x - 28, y - 88, 56, 6);
    ctx.fillStyle = '#e0a938';
    ctx.fillRect(x - 28, y - 88, 56 * ratio, 6);
    ctx.restore();
  }

  private drawMagikillGrave(ctx: CanvasRenderingContext2D, x: number, y: number, night: number): void {
    if (x < -100 || x > 2200) return;
    ctx.save();
    if (night === 1) {
      // Intact Magikill corpse from Endless Deads intro!
      ctx.fillStyle = '#1b1a20';
      ctx.fillRect(x - 16, y - 4, 32, 6);
      ctx.beginPath();
      ctx.arc(x + 18, y - 3, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (night === 2) {
      // Decomposing bones
      ctx.strokeStyle = '#d4d0c5';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x - 14, y - 2);
      ctx.lineTo(x + 12, y - 2);
      ctx.stroke();
    } else {
      // Stone grave with Magikill's staff & hat!
      ctx.fillStyle = '#4e524e';
      ctx.beginPath();
      ctx.arc(x, y - 16, 12, Math.PI, 0);
      ctx.lineTo(x + 12, y + 2);
      ctx.lineTo(x - 12, y + 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#5c4028';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + 16, y + 2);
      ctx.lineTo(x + 20, y - 32);
      ctx.stroke();
      ctx.fillStyle = '#1e1929';
      ctx.beginPath();
      ctx.moveTo(x - 10, y - 26);
      ctx.lineTo(x, y - 42);
      ctx.lineTo(x + 10, y - 26);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBowAimPreview(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    u: { x: number; y: number; facing: number; sizeScale: number },
    groundStartY: number,
    groundBandH: number
  ): void {
    const startX = u.x + u.facing * 14;
    const startZ = 34 * u.sizeScale;
    const dx = engine.manualInput.aimWorldX - u.x;
    const dyScreen = 500 - engine.manualInput.aimWorldY;
    const angle = Math.atan2(Math.max(40, dyScreen * 0.75), Math.abs(dx) < 30 ? u.facing * 200 : dx);
    const speed = 720 * (0.75 + engine.bowCharge * 0.45);
    const vx = Math.cos(angle) * speed;
    const vz = Math.sin(angle) * speed;

    ctx.save();
    ctx.fillStyle = 'rgba(255, 224, 102, 0.8)';
    for (let t = 0.05; t <= 0.7; t += 0.055) {
      const px = startX + vx * t - engine.cameraX;
      const pz = startZ + vz * t - 0.5 * 480 * t * t;
      if (pz < 0) break;
      const py = groundStartY + u.y * groundBandH - pz;
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawProjectiles(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    groundStartY: number,
    groundBandH: number
  ): void {
    for (const p of engine.projectiles) {
      if (p.kind === 'turret_laser') {
        const sx = p.x - engine.cameraX;
        const sy = groundStartY + p.y * groundBandH - p.z;
        const tx = p.vx - engine.cameraX;
        const ty = groundStartY + p.vy * groundBandH - p.vz;
        ctx.save();
        ctx.strokeStyle = '#ff384c';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.strokeStyle = '#fff0f2';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      const px = p.x - engine.cameraX;
      if (px < -100 || px > engine.viewportWidth + 100) continue;
      const py = groundStartY + p.y * groundBandH - p.z;
      const angle = Math.atan2(-p.vz, p.vx);

      // Motion trail
      if (p.trail.length > 1) {
        ctx.strokeStyle =
          p.kind === 'fire_arrow'
            ? 'rgba(255, 130, 30, 0.55)'
            : p.kind === 'toxic_glob'
            ? 'rgba(120, 230, 50, 0.5)'
            : 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = p.kind === 'spear' ? 2.5 : 1.5;
        ctx.beginPath();
        p.trail.forEach((pt, idx) => {
          const tx = pt.x - engine.cameraX;
          const ty = groundStartY + p.y * groundBandH - pt.z;
          if (idx === 0) ctx.moveTo(tx, ty);
          else ctx.lineTo(tx, ty);
        });
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle);
      if (p.kind === 'toxic_glob') {
        ctx.fillStyle = '#7be635';
        ctx.beginPath();
        ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'spear') {
        ctx.strokeStyle = '#694426';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-22, 0);
        ctx.lineTo(14, 0);
        ctx.stroke();
        ctx.fillStyle = '#edf2f7';
        ctx.beginPath();
        ctx.moveTo(12, -3.5);
        ctx.lineTo(24, 0);
        ctx.lineTo(12, 3.5);
        ctx.closePath();
        ctx.fill();
      } else {
        // Arrow / Fire Arrow
        ctx.strokeStyle = '#4a3118';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-12, 0);
        ctx.lineTo(9, 0);
        ctx.stroke();
        ctx.fillStyle = p.kind === 'fire_arrow' ? '#ff7b1a' : '#d9dfe6';
        ctx.beginPath();
        ctx.moveTo(7, -2.5);
        ctx.lineTo(13, 0);
        ctx.lineTo(7, 2.5);
        ctx.closePath();
        ctx.fill();
        if (p.kind === 'fire_arrow') {
          ctx.fillStyle = '#ffe14d';
          ctx.beginPath();
          ctx.arc(10, 0, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  private drawParticles(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    groundStartY: number,
    groundBandH: number
  ): void {
    for (const p of engine.particles) {
      const px = p.x - engine.cameraX;
      if (px < -150 || px > engine.viewportWidth + 150) continue;
      const py = groundStartY + p.y * groundBandH - p.z;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));

      if (p.kind === 'ring') {
        const progress = 1 - p.life / p.maxLife;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 5 * (1 - progress);
        ctx.beginPath();
        ctx.arc(px, py, p.size * (0.25 + progress * 0.85), 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'lightning') {
        ctx.strokeStyle = '#9ee8ff';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(px + (Math.random() - 0.5) * 35, 0);
        let curX = px;
        for (let ly = 60; ly < py; ly += 55) {
          curX = px + (Math.random() - 0.5) * 42;
          ctx.lineTo(curX, ly);
        }
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (p.kind === 'fissure') {
        ctx.fillStyle = '#332419';
        ctx.strokeStyle = '#ff8b2b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px - p.size * 0.6, py + 4);
        ctx.lineTo(px, py - p.size * 0.9);
        ctx.lineTo(px + p.size * 0.6, py + 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawFinalBossQTE(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    w: number,
    h: number,
    groundY: number
  ): void {
    const q = engine.finalBossQTE;
    // Dramatic letterbox bars
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillRect(0, 0, w, 58);
    ctx.fillRect(0, h - 88, w, 88);

    // Heroic lone Spearton rushing / lifted by Boss!
    const sx = q.speartonX - engine.cameraX;
    const bx = q.bossX - engine.cameraX;
    const spX = q.phase === 'grabbed' ? bx - 55 : q.phase === 'finish' ? bx - 12 : sx;
    const spY = q.phase === 'grabbed' ? groundY - 128 : q.phase === 'finish' ? groundY - 145 : groundY;

    ctx.save();
    ctx.translate(spX, spY);
    // Heroic Order Spearton with glowing spear!
    ctx.strokeStyle = '#141418';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -40);
    ctx.lineTo(0, -18);
    ctx.moveTo(0, -18);
    ctx.lineTo(-10, 0);
    ctx.moveTo(0, -18);
    ctx.lineTo(10, 0);
    ctx.stroke();
    ctx.fillStyle = '#d4af37';
    ctx.beginPath();
    ctx.arc(0, -48, 8.5, 0, Math.PI * 2);
    ctx.fill();
    // Red Spartan plume
    ctx.fillStyle = '#d92626';
    ctx.beginPath();
    ctx.arc(-2, -52, 13, Math.PI, Math.PI * 2);
    ctx.fill();
    // Spear thrusting right into the Boss's eye!
    const thrust = q.phase === 'finish' ? 42 : 12 + (q.taps / q.requiredTaps) * 20;
    ctx.strokeStyle = '#ffe169';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-12, -32);
    ctx.lineTo(36 + thrust, -46);
    ctx.stroke();
    ctx.restore();

    // Dialogue subtitle & Tap Prompt!
    ctx.fillStyle = '#ffe58f';
    ctx.font = '900 26px "Cinzel", "Noto Serif TC", serif';
    ctx.textAlign = 'center';
    ctx.fillText(q.dialogue, w * 0.5, h - 46);

    if (q.phase === 'grabbed') {
      const pct = Math.min(1, q.taps / q.requiredTaps);
      const bw = 280;
      ctx.fillStyle = 'rgba(20, 10, 8, 0.85)';
      ctx.fillRect(w * 0.5 - bw / 2, h - 130, bw, 22);
      ctx.fillStyle = '#ff4d2e';
      ctx.fillRect(w * 0.5 - bw / 2 + 2, h - 128, (bw - 4) * pct, 18);
      ctx.strokeStyle = '#ffd84d';
      ctx.lineWidth = 2;
      ctx.strokeRect(w * 0.5 - bw / 2, h - 130, bw, 22);

      const pulse = 1 + Math.sin(q.timer * 18) * 0.12;
      ctx.save();
      ctx.translate(w * 0.5, h * 0.42);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#ff3824';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 4;
      ctx.font = '900 44px "Cinzel", sans-serif';
      ctx.strokeText('TAP! / SPACE!', 0, 0);
      ctx.fillText('TAP! / SPACE!', 0, 0);
      ctx.restore();
    }
  }

  private drawWeather(
    ctx: CanvasRenderingContext2D,
    biome: BiomeId,
    w: number,
    h: number,
    time: number
  ): void {
    if (biome === 'ice_hills') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      for (let i = 0; i < 45; i++) {
        const sx = ((i * 97 + time * (32 + (i % 5) * 9)) % (w + 40)) - 20;
        const sy = (i * 61 + time * (45 + (i % 4) * 14)) % h;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.8 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (biome === 'volcanic') {
      ctx.fillStyle = 'rgba(255, 145, 38, 0.7)';
      for (let i = 0; i < 32; i++) {
        const sx = (i * 113 + Math.sin(time * 2 + i) * 35) % w;
        const sy = h - ((i * 73 + time * (48 + (i % 4) * 16)) % h);
        ctx.beginPath();
        ctx.arc(sx, sy, 1.8 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
