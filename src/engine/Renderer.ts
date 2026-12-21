import { BiomeId, GoldMine, StatueEntity, StatueModelId } from '../types/game';
import { STATUE_TEXTURES } from '../data/skins';
import { ASSETS, getLoadedImage, getStatueAssetUrl } from '../assets/AssetLoader';
import { GameEngine, WORLD_WIDTH, getBattleViewScale, getGroundMetrics } from './GameEngine';
import { drawStickmanUnit } from './StickmanRenderer';

interface BiomePalette {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  sunColor: string;
  sunRim: string;
  farHill: string;
  midHill: string;
  groundTop: string;
  groundBottom: string;
  tuftColor: string;
}

// 1:1 Authentic Stick War: Legacy Biome Palettes (sampled straight from official SW:L screenshots!)
const BIOME_PALETTES: Record<BiomeId, BiomePalette> = {
  grass_hills: {
    skyTop: '#245ce0',
    skyMid: '#4f89f5',
    skyBottom: '#8db9ff',
    sunColor: '#fff6b0',
    sunRim: 'rgba(255, 240, 150, 0.35)',
    farHill: '#1eb547',
    midHill: '#17a33d',
    groundTop: '#16a844',
    groundBottom: '#0c8230',
    tuftColor: '#0e782d',
  },
  desert: {
    // Exact Gold Rush / Desert palette from battle_goldrush.jpg!
    skyTop: '#256085',
    skyMid: '#377ca3',
    skyBottom: '#4e91b5',
    sunColor: '#a2d9e8',
    sunRim: 'rgba(162, 217, 232, 0.25)',
    farHill: '#911612',
    midHill: '#b0560e',
    groundTop: '#c46514',
    groundBottom: '#a6500d',
    tuftColor: '#8c4209',
  },
  red_highlands: {
    skyTop: '#2c3d75',
    skyMid: '#8a4c56',
    skyBottom: '#df8c4e',
    sunColor: '#ffe082',
    sunRim: 'rgba(255, 180, 90, 0.35)',
    farHill: '#7a2c24',
    midHill: '#8a4626',
    groundTop: '#a36434',
    groundBottom: '#784420',
    tuftColor: '#663818',
  },
  dark_barrens: {
    skyTop: '#1a202e',
    skyMid: '#333d4f',
    skyBottom: '#5a616e',
    sunColor: '#d0d8e0',
    sunRim: 'rgba(190, 205, 220, 0.22)',
    farHill: '#2d333d',
    midHill: '#3b4047',
    groundTop: '#635c54',
    groundBottom: '#47403a',
    tuftColor: '#3b352f',
  },
  ice_hills: {
    // Exact Ice Hills palette from ref_ss5.png!
    skyTop: '#022e8c',
    skyMid: '#0d56b8',
    skyBottom: '#2d82d6',
    sunColor: '#ff7b00',
    sunRim: 'rgba(255, 195, 25, 0.45)',
    farHill: '#25aed1',
    midHill: '#4dc1d9',
    groundTop: '#76b5bf',
    groundBottom: '#508996',
    tuftColor: '#417682',
  },
  dead_forest: {
    // Exact Endless Deads palette from hud_3.png & ref_ss7.png!
    skyTop: '#0a101c',
    skyMid: '#152030',
    skyBottom: '#203042',
    sunColor: '#75d3e3', // Glowing pale blue full moon!
    sunRim: 'rgba(117, 211, 227, 0.28)',
    farHill: '#39526b',
    midHill: '#192a3d',
    groundTop: '#6cc7cb',
    groundBottom: '#53aeb3',
    tuftColor: '#459599',
  },
  volcanic: {
    // Exact Last Stand / Final Boss Volcano palette from ref_fb1.jpg!
    skyTop: '#730000',
    skyMid: '#a80900',
    skyBottom: '#cc2000',
    sunColor: '#1a1a1a', // Iconic Black Lunar Eclipse!
    sunRim: 'rgba(255, 128, 12, 0.9)',
    farHill: '#570704',
    midHill: '#6e0d07',
    groundTop: '#5e4542',
    groundBottom: '#45312e',
    tuftColor: '#362321',
  },
};

export class BattleRenderer {
  public render(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    screenWidth: number,
    screenHeight: number
  ): void {
    const viewScale = getBattleViewScale(screenWidth, screenHeight);
    const width = screenWidth / viewScale;
    const height = screenHeight / viewScale;
    engine.viewScale = viewScale;
    engine.viewportWidth = width;
    engine.viewportHeight = height;

    const palette = BIOME_PALETTES[engine.biome] || BIOME_PALETTES.grass_hills;
    // Responsive Z-depth matching official Stick War: Legacy on desktop & mobile!
    const { groundStartY, groundBandH } = getGroundMetrics(height);
    const time = engine.elapsedTime;

    ctx.save();
    if (viewScale !== 1) {
      ctx.scale(viewScale, viewScale);
    }

    if (engine.shakeAmount > 0.2) {
      const sx = (Math.random() - 0.5) * engine.shakeAmount * 1.4;
      const sy = (Math.random() - 0.5) * engine.shakeAmount * 1.1;
      ctx.translate(sx, sy);
    }

    // 1. SKY + CELESTIAL BODIES + CLOUDS / STARS
    this.drawSky(ctx, engine, palette, width, groundStartY, time);

    // 2. PARALLAX BIOME LANDMARKS (Volcanoes, Snow Peaks, Order Tents, Pines, Desert Mesas & Cacti!)
    this.drawParallaxHills(ctx, engine, palette, width, groundStartY, time);

    // 3. 2.5D BATTLEFIELD TERRAIN WITH CRISP JAGGED GRASS HORIZON & TUFTS
    this.drawGround(ctx, engine, palette, width, height, groundStartY, groundBandH);

    const flipColors = engine.isPerspectiveFlipped();

    // 4. OFFICIAL WOODEN-STAKE GARRISON FORTS & PERCHED CASTLE ARCHIDONS!
    this.drawCastleStakes(ctx, engine, 'player', 110 - engine.cameraX, groundStartY + groundBandH * 0.44, flipColors);
    if (engine.enemyStatue.hp > 0 || engine.enemyStatue.crumbleProgress > 0) {
      this.drawCastleStakes(ctx, engine, 'enemy', WORLD_WIDTH - 110 - engine.cameraX, groundStartY + groundBandH * 0.44, flipColors);
    }

    // 5. ENDLESS DEADS MAGIKILL GRAVE EASTER EGG
    if (engine.config.mode === 'endless_deads') {
      this.drawMagikillGrave(ctx, 1180 - engine.cameraX, groundStartY + 18, engine.config.endlessNight || 1);
    }

    // 6. OFFICIAL HD GOLD CRYSTAL MINES (Y-sorted nicely!)
    const sortedMines = [...engine.mines].sort((a, b) => a.y - b.y);
    for (const mine of sortedMines) {
      const mx = mine.x - engine.cameraX;
      if (mx < -150 || mx > width + 150) continue;
      const my = groundStartY + mine.y * groundBandH;
      this.drawGoldMine(ctx, mine, mx, my);
    }

    // 7. OFFICIAL HD SCULPTED STATUES (Player & Enemy)
    this.drawStatue(ctx, engine.playerStatue, engine.playerStatue.x - engine.cameraX, groundStartY + groundBandH * 0.48, time, flipColors);
    if (engine.enemyStatue.maxHp > 1 && (engine.enemyStatue.hp > 0 || engine.enemyStatue.crumbleProgress < 1)) {
      this.drawStatue(ctx, engine.enemyStatue, engine.enemyStatue.x - engine.cameraX, groundStartY + groundBandH * 0.48, time, flipColors);
    }

    // 8. BARRICADES
    for (const bar of engine.barricades) {
      if (bar.hp <= 0) continue;
      const bx = bar.x - engine.cameraX;
      if (bx < -150 || bx > width + 150) continue;
      this.drawBarricade(ctx, bx, groundStartY + groundBandH * 0.5, bar.hp, bar.maxHp, bar.level, bar.team === 'neutral');
    }

    // 9. SALVAGE SCRAP PICKUPS
    for (const sc of engine.scraps) {
      const sx = sc.x - engine.cameraX;
      const sy = groundStartY + sc.y * groundBandH;
      ctx.fillStyle = '#f0c53c';
      ctx.strokeStyle = '#473008';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.rect(sx - 7, sy - 5, 14, 9);
      ctx.fill();
      ctx.stroke();
    }

    // 10. Y-SORTED UNITS
    const sortedUnits = [...engine.units].sort((a, b) => a.y - b.y);
    for (const u of sortedUnits) {
      const ux = u.x - engine.cameraX;
      if (ux < -220 || ux > width + 220) continue;
      const uy = groundStartY + u.y * groundBandH;
      drawStickmanUnit(ctx, u, ux, uy, time, flipColors);
    }

    // 11. ARCHIDON PARABOLIC AIMING ARC PREVIEW (instant feedback when holding aim/shoot!)
    const controlled = engine.getControlledUnit();
    if (
      controlled &&
      (controlled.type === 'archidon' || controlled.type === 'golden_archidon' || controlled.type === 'elite_archidon') &&
      (engine.bowCharge > 0.02 || engine.manualInput.isAimingBow || engine.manualInput.attack)
    ) {
      this.drawBowAimPreview(ctx, engine, controlled, groundStartY, groundBandH);
    }

    // 12. PROJECTILES
    this.drawProjectiles(ctx, engine, groundStartY, groundBandH);

    // 13. PARTICLES
    this.drawParticles(ctx, engine, groundStartY, groundBandH);

    // 14. BOLD OFFICIAL FLOATING DAMAGE & HEADSHOT NUMBERS
    for (const f of engine.floatingTexts) {
      const fx = f.x - engine.cameraX;
      const fy = groundStartY + f.y * groundBandH - f.z;
      ctx.save();
      ctx.globalAlpha = Math.min(1, f.life / (f.maxLife * 0.45));
      ctx.font = `900 ${Math.round(18 * f.scale)}px "Barlow Condensed", "Noto Sans TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 4.2;
      ctx.lineJoin = 'round';
      ctx.strokeText(f.text, fx, fy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, fx, fy);
      ctx.restore();
    }

    // 15. FINAL BOSS QTE CINEMATIC OVERLAY
    if (engine.finalBossQTE.active) {
      this.drawFinalBossQTE(ctx, engine, width, height, groundStartY + groundBandH * 0.5);
    }

    // 16. AMBIENT WEATHER
    this.drawWeather(ctx, engine.biome, width, height, time);

    ctx.restore();
  }

  private drawSky(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    pal: BiomePalette,
    w: number,
    horizonY: number,
    time: number
  ): void {
    const grad = ctx.createLinearGradient(0, 0, 0, horizonY);
    const sunsetRatio =
      engine.objective === 'survive_sunset' && engine.surviveDuration > 0
        ? Math.min(1, engine.elapsedTime / engine.surviveDuration)
        : 0;
    grad.addColorStop(0, sunsetRatio > 0.55 ? '#1c102e' : pal.skyTop);
    grad.addColorStop(0.55, sunsetRatio > 0.55 ? '#8f2c24' : pal.skyMid);
    grad.addColorStop(1, sunsetRatio > 0.55 ? '#e06c28' : pal.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, horizonY + 20);

    // Night stars in Endless Deads
    if (engine.biome === 'dead_forest') {
      ctx.fillStyle = 'rgba(235, 248, 255, 0.8)';
      for (let i = 0; i < 42; i++) {
        const sx = (i * 137) % w;
        const sy = (i * 53) % Math.max(40, horizonY * 0.72);
        const tw = 1.1 + Math.sin(time * 2.5 + i) * 0.6;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.5, tw), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Sun / Full Moon / Volcanic Solar Eclipse!
    const sunX =
      engine.biome === 'volcanic'
        ? w * 0.52 - (engine.cameraX / WORLD_WIDTH) * 40
        : engine.biome === 'dead_forest'
        ? w * 0.36 - (engine.cameraX / WORLD_WIDTH) * 50
        : w * 0.74 - (engine.cameraX / WORLD_WIDTH) * 80;
    const sunY =
      engine.biome === 'volcanic'
        ? horizonY * 0.34
        : engine.biome === 'ice_hills'
        ? horizonY * 0.48
        : horizonY * (0.28 + sunsetRatio * 0.55);
    const sunR =
      engine.biome === 'ice_hills'
        ? Math.min(82, horizonY * 0.24)
        : engine.biome === 'dead_forest'
        ? 56
        : engine.biome === 'volcanic'
        ? 54
        : 44;

    if (engine.biome === 'volcanic') {
      // Iconic Black Eclipse Sun with blazing fiery corona ring (ref_fb1.jpg!)
      const corona = ctx.createRadialGradient(sunX, sunY, sunR * 0.85, sunX, sunY, sunR * 1.45);
      corona.addColorStop(0, '#ffae19');
      corona.addColorStop(0.35, '#ff4800');
      corona.addColorStop(1, 'rgba(255, 40, 0, 0)');
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 1.45, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1b1817';
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();
      // Subtle lunar crater mottling
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.beginPath();
      ctx.arc(sunX - 16, sunY - 10, 14, 0, Math.PI * 2);
      ctx.arc(sunX + 18, sunY + 12, 18, 0, Math.PI * 2);
      ctx.fill();
    } else if (engine.biome === 'ice_hills') {
      // Huge bright orange-gold Ice Hills sun (ref_ss5.png!)
      const sg = ctx.createRadialGradient(sunX, sunY, sunR * 0.15, sunX, sunY, sunR);
      sg.addColorStop(0, '#ff5900');
      sg.addColorStop(0.65, '#ff8c00');
      sg.addColorStop(1, '#ffbd14');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();
    } else if (engine.biome === 'dead_forest' || engine.biome === 'desert') {
      // Crisp pale blue moon with mottled craters (hud_3.png & battle_goldrush.jpg!)
      const mg = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 1.5);
      mg.addColorStop(0, pal.sunRim);
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.sunColor;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(52, 130, 155, 0.24)';
      ctx.beginPath();
      ctx.arc(sunX - 14, sunY - 8, sunR * 0.28, 0, Math.PI * 2);
      ctx.arc(sunX + 16, sunY + 14, sunR * 0.22, 0, Math.PI * 2);
      ctx.arc(sunX + 8, sunY - 18, sunR * 0.16, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Classic bright sun + crisp white Max Games comic clouds!
      const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 2.5);
      halo.addColorStop(0, pal.sunColor);
      halo.addColorStop(0.4, pal.sunRim);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.sunColor;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();

      // Flat-bottom pure white comic clouds (screen_1.png style!)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      for (let i = 0; i < 6; i++) {
        const cx = (((i * 340 + time * 8) - engine.cameraX * 0.08) % (w + 360) + (w + 360)) % (w + 360) - 180;
        const cy = 58 + (i % 3) * 46;
        this.drawComicCloud(ctx, cx, cy, 0.8 + (i % 3) * 0.28);
      }
    }

    // Volcanic pink-tinted clouds (ref_fb1.jpg!)
    if (engine.biome === 'volcanic') {
      ctx.fillStyle = 'rgba(222, 138, 138, 0.58)';
      for (let i = 0; i < 5; i++) {
        const cx = (((i * 360 + time * 10) - engine.cameraX * 0.1) % (w + 320) + (w + 320)) % (w + 320) - 160;
        const cy = horizonY * (0.48 + (i % 2) * 0.14);
        this.drawComicCloud(ctx, cx, cy, 0.72 + (i % 2) * 0.25);
      }
    }
  }

  private drawComicCloud(ctx: CanvasRenderingContext2D, x: number, y: number, sc: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.beginPath();
    ctx.moveTo(-75, 16);
    ctx.quadraticCurveTo(-55, 10, -40, 4);
    ctx.arc(-20, 0, 22, Math.PI, Math.PI * 1.9);
    ctx.arc(10, -6, 26, Math.PI * 1.05, Math.PI * 1.92);
    ctx.arc(42, 4, 18, Math.PI * 1.15, Math.PI * 2);
    ctx.quadraticCurveTo(68, 10, 82, 16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawParallaxHills(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    pal: BiomePalette,
    w: number,
    horizonY: number,
    time: number
  ): void {
    // ---- VOLCANIC: 3 Iconic Erupting Volcanoes with Rising Lava Plumes (ref_fb1.jpg!) ----
    if (engine.biome === 'volcanic') {
      const peaks = [0.18, 0.52, 0.88];
      for (let i = 0; i < peaks.length; i++) {
        const vx = w * peaks[i] - (engine.cameraX / WORLD_WIDTH) * 140;
        const vy = horizonY - 120 - (i === 1 ? -18 : 10);
        // Lava plume chunks billowing upward!
        for (let k = 0; k < 10; k++) {
          const prog = (time * 0.45 + k * 0.1 + i * 0.31) % 1;
          const lx = vx + Math.sin(prog * 8 + i) * (10 + prog * 18);
          const ly = vy + 6 - prog * 175;
          const sz = (1 - prog * 0.45) * 18;
          ctx.fillStyle = prog < 0.35 ? '#fff038' : prog < 0.7 ? '#ff9100' : '#ff4d00';
          ctx.beginPath();
          ctx.roundRect(lx - sz * 0.5, ly - sz * 0.5, sz, sz * 1.15, 4);
          ctx.fill();
        }
        // Volcano cone
        ctx.fillStyle = i === 1 ? '#570704' : '#4a0603';
        ctx.beginPath();
        ctx.moveTo(vx - 240, horizonY + 18);
        ctx.lineTo(vx - 18, vy);
        ctx.lineTo(vx + 18, vy);
        ctx.lineTo(vx + 240, horizonY + 18);
        ctx.closePath();
        ctx.fill();
        // Glowing crater lip
        ctx.fillStyle = '#ffee24';
        ctx.beginPath();
        ctx.ellipse(vx, vy + 2, 18, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    // ---- ICE HILLS: Sharp Cyan Snow-Capped Alpine Mountains & Pine Trees (ref_ss5.png!) ----
    if (engine.biome === 'ice_hills') {
      const peaks = [
        { x: 260, h: 165, w: 340 },
        { x: 760, h: 135, w: 290 },
        { x: 1320, h: 175, w: 360 },
        { x: 1920, h: 145, w: 310 },
      ];
      for (const pk of peaks) {
        const px = pk.x - engine.cameraX * 0.25;
        if (px < -400 || px > w + 400) continue;
        ctx.fillStyle = pal.farHill;
        ctx.beginPath();
        ctx.moveTo(px - pk.w, horizonY + 14);
        ctx.lineTo(px, horizonY - pk.h);
        ctx.lineTo(px + pk.w, horizonY + 14);
        ctx.closePath();
        ctx.fill();
        // Crisp snow cap
        ctx.fillStyle = '#d4f6ff';
        ctx.beginPath();
        ctx.moveTo(px, horizonY - pk.h);
        ctx.lineTo(px - pk.w * 0.34, horizonY - pk.h * 0.48);
        ctx.lineTo(px - pk.w * 0.14, horizonY - pk.h * 0.6);
        ctx.lineTo(px, horizonY - pk.h * 0.42);
        ctx.lineTo(px + pk.w * 0.16, horizonY - pk.h * 0.58);
        ctx.lineTo(px + pk.w * 0.34, horizonY - pk.h * 0.48);
        ctx.closePath();
        ctx.fill();
      }
      // Snow-dusted pine trees along horizon
      for (let i = 0; i < 16; i++) {
        const tx = i * 240 + 90 - engine.cameraX * 0.62;
        if (tx < -60 || tx > w + 60) continue;
        this.drawPineTree(ctx, tx, horizonY + 8 + (i % 3) * 14, 0.8 + (i % 3) * 0.22, true);
      }
      return;
    }

    // ---- DESERT: Crimson Mesas + Smooth Orange Dunes + Cacti & Dead Trees (battle_goldrush.jpg!) ----
    if (engine.biome === 'desert') {
      // Crimson distant mesa peaks
      ctx.fillStyle = pal.farHill;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 12);
      for (let x = 0; x <= w + 80; x += 60) {
        const wx = x + engine.cameraX * 0.18;
        const h = Math.max(0, Math.sin(wx * 0.0045)) * 105;
        ctx.lineTo(x, horizonY - 22 - h);
      }
      ctx.lineTo(w, horizonY + 12);
      ctx.closePath();
      ctx.fill();

      // Smooth warm burnt-orange sloping dune ridge
      ctx.fillStyle = pal.midHill;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 18);
      for (let x = 0; x <= w + 40; x += 36) {
        const wx = x + engine.cameraX * 0.38;
        const h = 28 + Math.sin(wx * 0.0024) * 52 + Math.cos(wx * 0.0012) * 30;
        ctx.lineTo(x, horizonY - h);
      }
      ctx.lineTo(w, horizonY + 18);
      ctx.closePath();
      ctx.fill();

      // Saguaro Cacti & Dead Trees!
      for (let i = 0; i < 18; i++) {
        const px = i * 210 + 140 - engine.cameraX * 0.72;
        if (px < -60 || px > w + 60) continue;
        const py = horizonY + 18 + (i % 3) * 12;
        if (i % 3 === 1) {
          this.drawDeadTree(ctx, px, py, 0.95);
        } else {
          this.drawCactus(ctx, px, py, 0.85 + (i % 2) * 0.2);
        }
      }
      return;
    }

    // ---- ENDLESS DEADS: Blue-Grey Slopes + Dense Dark Pine Forest Silhouettes (hud_3.png!) ----
    if (engine.biome === 'dead_forest') {
      ctx.fillStyle = pal.farHill;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 12);
      for (let x = 0; x <= w + 40; x += 36) {
        const wx = x + engine.cameraX * 0.16;
        const h = 48 + Math.sin(wx * 0.0028) * 58;
        ctx.lineTo(x, horizonY - h);
      }
      ctx.lineTo(w, horizonY + 12);
      ctx.closePath();
      ctx.fill();

      // Tall dark pine forest silhouettes
      for (let i = 0; i < 24; i++) {
        const tx = i * 145 + 30 - engine.cameraX * 0.45;
        if (tx < -80 || tx > w + 80) continue;
        this.drawPineTree(ctx, tx, horizonY + 6, 1.1 + (i % 4) * 0.35, false);
      }
      return;
    }

    // ---- GRASS HILLS / HIGHLANDS / BARRENS: Clean Rolling Hills + Iconic Order Camp Tents! ----
    const layers = [
      { speed: 0.16, color: pal.farHill, amp: 56, freq: 0.0021, base: horizonY - 26 },
      { speed: 0.35, color: pal.midHill, amp: 34, freq: 0.0034, base: horizonY - 4 },
    ];
    for (const l of layers) {
      ctx.fillStyle = l.color;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 16);
      for (let x = 0; x <= w + 40; x += 28) {
        const wx = x + engine.cameraX * l.speed;
        const h = Math.sin(wx * l.freq) * l.amp * 0.65 + Math.cos(wx * l.freq * 1.7 + 1.1) * l.amp * 0.35;
        ctx.lineTo(x, l.base - Math.abs(h));
      }
      ctx.lineTo(w, horizonY + 16);
      ctx.closePath();
      ctx.fill();
    }

    // Order military triangular tents on grass_hills (matching skin_menu.png!)
    if (engine.biome === 'grass_hills') {
      for (let i = 0; i < 6; i++) {
        const tx = 220 + i * 520 - engine.cameraX * 0.42;
        if (tx < -90 || tx > w + 90) continue;
        const ty = horizonY - 4;
        ctx.fillStyle = '#5c6b57';
        ctx.beginPath();
        ctx.moveTo(tx - 34, ty);
        ctx.lineTo(tx, ty - 54);
        ctx.lineTo(tx + 34, ty);
        ctx.closePath();
        ctx.fill();
        // Glowing warm golden tent doorway!
        ctx.fillStyle = '#f5ca2f';
        ctx.beginPath();
        ctx.moveTo(tx - 8, ty);
        ctx.lineTo(tx, ty - 26);
        ctx.lineTo(tx + 8, ty);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  private drawPineTree(ctx: CanvasRenderingContext2D, x: number, y: number, sc: number, snowy: boolean): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.fillStyle = snowy ? '#3b2919' : '#111d2b';
    ctx.fillRect(-3, -16, 6, 18);
    ctx.fillStyle = snowy ? '#216e32' : '#182b3f';
    for (let tier = 0; tier < 3; tier++) {
      const ty = -14 - tier * 18;
      const tw = 24 - tier * 5;
      ctx.beginPath();
      ctx.moveTo(-tw, ty);
      ctx.lineTo(0, ty - 28);
      ctx.lineTo(tw, ty);
      ctx.closePath();
      ctx.fill();
      if (snowy) {
        ctx.fillStyle = '#e0f7ff';
        ctx.beginPath();
        ctx.moveTo(-tw * 0.45, ty - 14);
        ctx.lineTo(0, ty - 28);
        ctx.lineTo(tw * 0.45, ty - 14);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#216e32';
      }
    }
    ctx.restore();
  }

  private drawCactus(ctx: CanvasRenderingContext2D, x: number, y: number, sc: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.strokeStyle = '#3f6920';
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -46);
    ctx.moveTo(0, -24);
    ctx.lineTo(-13, -24);
    ctx.lineTo(-13, -38);
    ctx.moveTo(0, -18);
    ctx.lineTo(12, -18);
    ctx.lineTo(12, -33);
    ctx.stroke();
    ctx.restore();
  }

  private drawDeadTree(ctx: CanvasRenderingContext2D, x: number, y: number, sc: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.strokeStyle = '#3b2010';
    ctx.lineCap = 'round';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-2, -48);
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-1, -30);
    ctx.lineTo(-22, -48);
    ctx.moveTo(-1, -36);
    ctx.lineTo(20, -54);
    ctx.moveTo(-2, -46);
    ctx.lineTo(-10, -64);
    ctx.moveTo(-2, -46);
    ctx.lineTo(11, -66);
    ctx.stroke();
    ctx.restore();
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

    // ICONIC CRISP JAGGED GRASS-BLADE HORIZON EDGE (exact match to hud_3.png & ref_ss7.png!)
    if (engine.biome === 'grass_hills' || engine.biome === 'dead_forest') {
      ctx.fillStyle = pal.groundTop;
      const bladeStep = 22;
      const startI = Math.floor(engine.cameraX / bladeStep) - 1;
      const endI = startI + Math.ceil(w / bladeStep) + 3;
      ctx.beginPath();
      ctx.moveTo(0, groundStartY + 4);
      for (let i = startI; i <= endI; i++) {
        const bx = i * bladeStep - engine.cameraX;
        const bh = 8 + ((Math.abs(i * 17) % 10) * 1.1);
        ctx.lineTo(bx, groundStartY + 1);
        ctx.lineTo(bx + 6, groundStartY - bh);
        ctx.lineTo(bx + 11, groundStartY + 1);
      }
      ctx.lineTo(w, groundStartY + 4);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp cel-shaded scattered grass tufts / desert scrub patches (hud_3.png style!)
    const step = 120;
    const startIdx = Math.floor(engine.cameraX / step);
    const endIdx = startIdx + Math.ceil(w / step) + 2;
    ctx.fillStyle = pal.tuftColor;
    for (let i = startIdx; i <= endIdx; i++) {
      const gx = i * step - engine.cameraX;
      const hash = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
      const gy = groundStartY + 18 + hash * (groundBandH * 0.88);
      ctx.beginPath();
      ctx.moveTo(gx - 14, gy);
      ctx.lineTo(gx - 9, gy - 6);
      ctx.lineTo(gx - 5, gy - 1);
      ctx.lineTo(gx, gy - 8);
      ctx.lineTo(gx + 5, gy - 1);
      ctx.lineTo(gx + 11, gy - 5);
      ctx.lineTo(gx + 15, gy + 1);
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawCastleStakes(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    team: 'player' | 'enemy',
    x: number,
    groundY: number,
    flipColors = false
  ): void {
    if (x < -220 || x > engine.viewportWidth + 220) return;
    const garrisoned = engine.units.filter((u) => u.team === team && u.state === 'garrisoned').length;
    const statue = team === 'player' ? engine.playerStatue : engine.enemyStatue;
    const archersVisible = Math.min(4, 1 + statue.castleArcherLevel + Math.floor(garrisoned / 2));
    const dir = team === 'player' ? 1 : -1;

    ctx.save();
    // Subtle earthen fort embankment & ground shadow behind stakes so archers stand solidly grounded
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.beginPath();
    ctx.ellipse(x - dir * 8, groundY + 4, 58, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Perched Castle Archidons standing right behind the wooden spear stakes (matching ref_ss7.png!)
    for (let i = 0; i < archersVisible; i++) {
      const ax = x - dir * 18 + dir * (i * 5);
      const ay = groundY - 38 + i * 22;
      const isAlly = flipColors ? team === 'enemy' : team === 'player';
      const bodyCol = isAlly ? '#080808' : '#6d2224';
      ctx.save();
      ctx.translate(ax, ay);
      ctx.scale(dir * 0.82, 0.82);
      // Archer foot shadow
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 13, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = bodyCol;
      ctx.fillStyle = bodyCol;
      ctx.lineCap = 'round';
      ctx.lineWidth = 6.5;
      // Legs with flat feet & torso
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(-1, 0);
      ctx.moveTo(-6, 0);
      ctx.lineTo(0, -18);
      ctx.lineTo(6, 0);
      ctx.lineTo(11, 0);
      ctx.moveTo(0, -18);
      ctx.lineTo(2, -36);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(2, -44, 7.8, 0, Math.PI * 2);
      ctx.fill();
      // Castle Archer helmet
      if (statue.castleArcherLevel >= 1) {
        ctx.fillStyle = statue.castleArcherLevel >= 3 ? '#d92626' : '#e0b82e';
        ctx.beginPath();
        ctx.arc(2, -46, 8.6, Math.PI, Math.PI * 2);
        ctx.fill();
      }
      // Curved bow & arrow
      ctx.strokeStyle = '#141414';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(7, -31, 15, -1.1, 1.1);
      ctx.stroke();
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(4, -31);
      ctx.lineTo(25, -31);
      ctx.stroke();
      ctx.restore();
    }

    // OFFICIAL WOODEN SPEAR-STAKE GARRISON BARRICADE (Castle (Stick War).png!)
    const img = getLoadedImage(ASSETS.battle.castleStakes);
    if (img) {
      ctx.save();
      ctx.translate(x + dir * 22, groundY + 14);
      ctx.scale(dir, 1);
      ctx.drawImage(img, -88, -156, 176, 168);
      ctx.restore();
    } else {
      // Fallback angled wooden stakes
      ctx.strokeStyle = '#3b2410';
      ctx.lineWidth = 5;
      for (let i = 0; i < 6; i++) {
        const sy = groundY - 90 + i * 20;
        ctx.beginPath();
        ctx.moveTo(x - dir * 22, sy + 20);
        ctx.lineTo(x + dir * 48, sy - 22);
        ctx.stroke();
      }
    }

    if (garrisoned > 0) {
      ctx.fillStyle = '#ffe138';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3;
      ctx.font = '900 15px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeText(`${garrisoned}`, x, groundY - 122);
      ctx.fillText(`${garrisoned}`, x, groundY - 122);
    }
    ctx.restore();
  }

  private drawGoldMine(ctx: CanvasRenderingContext2D, mine: GoldMine, x: number, y: number): void {
    const ratio = mine.infinite ? 1 : Math.max(0, mine.gold / mine.maxGold);
    ctx.save();

    // Soft ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 46, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    const img = getLoadedImage(ASSETS.battle.goldMine);
    if (img) {
      // Scale height slightly as gold depletes, grey out when empty
      const sc = ratio > 0 ? 0.72 + ratio * 0.28 : 0.62;
      const dw = 104 * sc;
      const dh = 84 * sc;
      if (ratio <= 0) ctx.filter = 'grayscale(1) brightness(0.65)';
      ctx.drawImage(img, x - dw * 0.5, y - dh + 10, dw, dh);
      ctx.filter = 'none';
    } else {
      ctx.fillStyle = '#6c7075';
      ctx.beginPath();
      ctx.ellipse(x, y, 36, 16, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      if (ratio > 0) {
        ctx.fillStyle = '#ffd92e';
        ctx.fillRect(x - 16, y - 34, 32, 26);
      }
    }

    if (!mine.infinite && ratio > 0) {
      ctx.font = '800 12px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 3;
      ctx.strokeText(`${Math.round(mine.gold)}`, x, y + 20);
      ctx.fillStyle = '#ffe552';
      ctx.fillText(`${Math.round(mine.gold)}`, x, y + 20);
    }
    ctx.restore();
  }

  private drawStatue(
    ctx: CanvasRenderingContext2D,
    statue: StatueEntity,
    x: number,
    groundY: number,
    time: number,
    flipColors = false
  ): void {
    const tex = STATUE_TEXTURES[statue.texture] || STATUE_TEXTURES.classic;
    const sizeMult = 1 + statue.healthLevel * 0.08;
    const crumbleY = statue.crumbleProgress * 145;
    const shakeX = statue.hitShake > 0 ? Math.sin(time * 80) * 6 : 0;
    const dir = statue.team === 'player' ? 1 : -1;

    ctx.save();
    ctx.translate(x + shakeX, groundY + crumbleY);
    ctx.scale(sizeMult, sizeMult);

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 56, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Aura glow for special textures or active Statue Turret
    if (statue.texture !== 'classic' || statue.turretTimer > 0) {
      const glow = ctx.createRadialGradient(0, -90, 12, 0, -90, 105);
      glow.addColorStop(0, statue.turretTimer > 0 ? 'rgba(255, 52, 68, 0.5)' : tex.glowColor);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -90, 105, 0, Math.PI * 2);
      ctx.fill();
    }

    // OFFICIAL HD TRANSPARENT STATUE SPRITE!
    const url = getStatueAssetUrl(statue.model, statue.texture);
    const img = getLoadedImage(url);
    if (img) {
      const targetH = 195;
      const ratio = targetH / img.naturalHeight;
      const dw = img.naturalWidth * ratio;
      const dh = targetH;
      const hasNativeVariant = Boolean(ASSETS.statueVariants[`${statue.model}:${statue.texture}`]);

      ctx.save();
      ctx.scale(dir, 1);
      if (!hasNativeVariant && statue.texture !== 'classic') {
        if (statue.texture === 'golden') ctx.filter = 'sepia(1) saturate(4.2) brightness(1.16) hue-rotate(-8deg)';
        else if (statue.texture === 'glacial') ctx.filter = 'sepia(1) saturate(3.2) hue-rotate(162deg) brightness(1.18)';
        else if (statue.texture === 'burning') ctx.filter = 'sepia(1) saturate(4.8) hue-rotate(-36deg) brightness(0.92)';
      } else if ((flipColors ? statue.team === 'player' : statue.team === 'enemy') && statue.texture === 'classic') {
        // Subtle darker stone tint for enemy monuments
        ctx.filter = 'brightness(0.86) contrast(1.08)';
      }
      ctx.drawImage(img, -dw * 0.5, -dh + 10, dw, dh);
      ctx.filter = 'none';
      ctx.restore();
    } else {
      ctx.save();
      ctx.scale(dir, 1);
      this.drawStatueFallback(ctx, statue.model, tex.stoneColor);
      ctx.restore();
    }

    // Statue Crown upgrade perched atop head!
    if (statue.crownLevel > 0) {
      ctx.fillStyle = statue.crownLevel >= 3 ? '#ffe033' : statue.crownLevel === 2 ? '#e8ac25' : '#bf8822';
      ctx.strokeStyle = '#3d2704';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-16, -180);
      ctx.lineTo(-19, -196);
      ctx.lineTo(-8, -188);
      ctx.lineTo(0, -200);
      ctx.lineTo(8, -188);
      ctx.lineTo(19, -196);
      ctx.lineTo(16, -180);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Progressive stone cracks as Statue HP drops!
    const hpRatio = Math.max(0, statue.hp / statue.maxHp);
    if (hpRatio < 0.75) {
      ctx.strokeStyle = '#1c1816';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-20, -34);
      ctx.lineTo(-4, -58);
      ctx.lineTo(12, -46);
      if (hpRatio < 0.42) {
        ctx.moveTo(14, -112);
        ctx.lineTo(-8, -88);
        ctx.lineTo(10, -68);
      }
      ctx.stroke();
    }

    // Damage reduction golden dome on 50% reinforcements
    if (statue.damageReductionTimer > 0) {
      ctx.strokeStyle = 'rgba(255, 224, 66, 0.88)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -88, 86, Math.PI, Math.PI * 2);
      ctx.stroke();
    }

    // Statue Turret glowing laser orb
    if (statue.turretTimer > 0) {
      ctx.fillStyle = '#ff3648';
      ctx.beginPath();
      ctx.arc(0, -188, 12 + Math.sin(time * 16) * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Clean Statue Health Bar above monument!
    if (statue.hp > 0) {
      const barW = 122;
      const barH = 12;
      const barY = groundY - 210 * sizeMult;
      ctx.fillStyle = '#111111';
      ctx.fillRect(x - barW / 2 - 2, barY - 2, barW + 4, barH + 4);
      const isAllyStatue = flipColors ? statue.team === 'enemy' : statue.team === 'player';
      ctx.fillStyle = isAllyStatue ? '#58e324' : '#f02424';
      ctx.fillRect(x - barW / 2, barY, barW * hpRatio, barH);
      ctx.strokeStyle = '#f2c53d';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x - barW / 2 - 2, barY - 2, barW + 4, barH + 4);
      ctx.font = '800 13px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3;
      ctx.strokeText(`${Math.round(statue.hp)} / ${statue.maxHp}`, x, barY - 6);
      ctx.fillStyle = '#fff';
      ctx.fillText(`${Math.round(statue.hp)} / ${statue.maxHp}`, x, barY - 6);
    }
  }

  private drawStatueFallback(ctx: CanvasRenderingContext2D, _model: StatueModelId, stone: string): void {
    ctx.fillStyle = stone;
    ctx.strokeStyle = stone;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-48, 4);
    ctx.lineTo(-34, -38);
    ctx.lineTo(12, -42);
    ctx.lineTo(44, -22);
    ctx.lineTo(50, 4);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(-18, -36);
    ctx.lineTo(0, -88);
    ctx.lineTo(18, -36);
    ctx.moveTo(0, -88);
    ctx.lineTo(0, -138);
    ctx.moveTo(0, -132);
    ctx.lineTo(42, -132);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -156, 15, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawBarricade(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    hp: number,
    maxHp: number,
    level: number,
    isCenterRock = false
  ): void {
    ctx.save();
    const ratio = Math.max(0, hp / maxHp);
    if (isCenterRock) {
      // Official SW:L Tournament Barricades: towering jagged center Rock Barrier!
      const hScale = 0.6 + 0.4 * ratio;
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(x, y + 26, 62, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      const rockGrad = ctx.createLinearGradient(x - 54, y - 120 * hScale, x + 54, y + 24);
      rockGrad.addColorStop(0, '#8a857e');
      rockGrad.addColorStop(0.5, '#66615b');
      rockGrad.addColorStop(1, '#44403c');
      ctx.fillStyle = rockGrad;
      ctx.strokeStyle = '#1d1b19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 56, y + 24);
      ctx.lineTo(x - 48, y - 48 * hScale);
      ctx.lineTo(x - 28, y - 92 * hScale);
      ctx.lineTo(x - 6, y - 122 * hScale);
      ctx.lineTo(x + 22, y - 98 * hScale);
      ctx.lineTo(x + 46, y - 54 * hScale);
      ctx.lineTo(x + 56, y + 24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Facet highlights & damage cracks
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 26, y - 88 * hScale);
      ctx.lineTo(x - 10, y - 40 * hScale);
      ctx.lineTo(x - 22, y + 14);
      ctx.stroke();

      if (ratio < 0.75) {
        ctx.strokeStyle = '#181513';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x - 12, y - 80 * hScale);
        ctx.lineTo(x + 4, y - 48 * hScale);
        ctx.lineTo(x - 8, y - 18 * hScale);
        if (ratio < 0.45) {
          ctx.moveTo(x + 22, y - 62 * hScale);
          ctx.lineTo(x + 6, y - 24 * hScale);
          ctx.lineTo(x + 18, y + 8);
        }
        ctx.stroke();
      }

      ctx.fillStyle = '#111';
      ctx.fillRect(x - 44, y - 134 * hScale - 12, 88, 9);
      ctx.fillStyle = '#f2b830';
      ctx.fillRect(x - 43, y - 134 * hScale - 11, 86 * ratio, 7);
      ctx.restore();
      return;
    }

    ctx.fillStyle = level >= 3 ? '#6d7782' : level === 2 ? '#785a38' : '#8a5b2e';
    ctx.strokeStyle = '#1f140a';
    ctx.lineWidth = 2.5;
    for (let i = -2; i <= 2; i++) {
      const px = x + i * 11;
      const py = y - 68 + Math.abs(i) * 4;
      ctx.beginPath();
      ctx.moveTo(px - 5.5, y + 18);
      ctx.lineTo(px - 4.5, py);
      ctx.lineTo(px, py - 15);
      ctx.lineTo(px + 4.5, py);
      ctx.lineTo(px + 5.5, y + 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillRect(x - 30, y - 36, 60, 10);
    ctx.strokeRect(x - 30, y - 36, 60, 10);
    ctx.fillRect(x - 30, y - 10, 60, 10);
    ctx.strokeRect(x - 30, y - 10, 60, 10);

    ctx.fillStyle = '#111';
    ctx.fillRect(x - 30, y - 92, 60, 7);
    ctx.fillStyle = '#58e324';
    ctx.fillRect(x - 29, y - 91, 58 * ratio, 5);
    ctx.restore();
  }

  private drawMagikillGrave(ctx: CanvasRenderingContext2D, x: number, y: number, night: number): void {
    if (x < -100 || x > 2200) return;
    ctx.save();
    if (night === 1) {
      ctx.fillStyle = '#141418';
      ctx.fillRect(x - 18, y - 4, 36, 7);
      ctx.beginPath();
      ctx.arc(x + 20, y - 3, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (night === 2) {
      ctx.strokeStyle = '#dfd9cc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 16, y - 2);
      ctx.lineTo(x + 14, y - 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#575e63';
      ctx.strokeStyle = '#25292c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y - 18, 14, Math.PI, 0);
      ctx.lineTo(x + 14, y + 3);
      ctx.lineTo(x - 14, y + 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d4aa1e';
      ctx.beginPath();
      ctx.moveTo(x - 11, y - 30);
      ctx.lineTo(x, y - 48);
      ctx.lineTo(x + 11, y - 30);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBowAimPreview(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    u: import('../types/game').BattleUnit,
    groundStartY: number,
    groundBandH: number
  ): void {
    const launch = engine.computeArchidonLaunch(u);
    const { startX, startZ, vx, vz } = launch;
    const baseScreenY = groundStartY + u.y * groundBandH;
    const ux = u.x - engine.cameraX;

    ctx.save();
    // Draw crisp SW:L dotted parabolic trajectory matching the EXACT launched arrow!
    let lastPx = startX - engine.cameraX;
    let lastPy = baseScreenY - startZ;
    for (let i = 1; i <= 14; i++) {
      const t = i * 0.055;
      const px = startX + vx * t - engine.cameraX;
      const pz = startZ + vz * t - 0.5 * 480 * t * t;
      if (pz < 0) break;
      const py = baseScreenY - pz;
      lastPx = px;
      lastPy = py;
      const alpha = Math.max(0.2, 1 - i * 0.052);
      const radius = Math.max(2.3, 4.5 - i * 0.14);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = engine.bowCharge >= 0.85 ? '#ff9d1a' : '#ffe842';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Crisp aiming reticle at arc tip
    ctx.globalAlpha = 0.88;
    ctx.strokeStyle = '#ffe842';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lastPx, lastPy, 7, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle bow draw charge bar beneath Archidon's feet
    const barW = 42;
    const barX = ux - barW * 0.5;
    const barY = baseScreenY + 12;
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(barX - 1, barY - 1, barW + 2, 7);
    ctx.fillStyle = engine.bowCharge >= 0.85 ? '#ff7b1a' : '#ffe429';
    ctx.fillRect(barX, barY, barW * Math.min(1, engine.bowCharge), 5);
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
        ctx.strokeStyle = '#ff3648';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.strokeStyle = '#fff2f4';
        ctx.lineWidth = 2.5;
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

      if (p.trail.length > 1) {
        ctx.strokeStyle =
          p.kind === 'fire_arrow'
            ? 'rgba(255, 130, 20, 0.65)'
            : p.kind === 'toxic_glob'
            ? 'rgba(120, 235, 45, 0.55)'
            : 'rgba(255, 255, 255, 0.32)';
        ctx.lineWidth = p.kind === 'spear' ? 2.8 : 1.7;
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
        ctx.fillStyle = '#7be830';
        ctx.strokeStyle = '#20450a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'spear') {
        ctx.strokeStyle = '#5c3b1e';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(-24, 0);
        ctx.lineTo(16, 0);
        ctx.stroke();
        ctx.fillStyle = '#f0f4f8';
        ctx.beginPath();
        ctx.moveTo(14, -4);
        ctx.lineTo(27, 0);
        ctx.lineTo(14, 4);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.strokeStyle = '#141414';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-14, 0);
        ctx.lineTo(10, 0);
        ctx.stroke();
        ctx.fillStyle = p.kind === 'fire_arrow' ? '#ff7b1a' : '#141414';
        ctx.beginPath();
        ctx.moveTo(7, -3);
        ctx.lineTo(15, 0);
        ctx.lineTo(7, 3);
        ctx.closePath();
        ctx.fill();
        if (p.kind === 'fire_arrow') {
          ctx.fillStyle = '#ffe53b';
          ctx.beginPath();
          ctx.arc(11, 0, 4, 0, Math.PI * 2);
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
        ctx.lineWidth = 5.5 * (1 - progress);
        ctx.beginPath();
        ctx.arc(px, py, p.size * (0.25 + progress * 0.85), 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'lightning') {
        ctx.strokeStyle = '#9ee8ff';
        ctx.lineWidth = 5.5;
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
        ctx.lineWidth = 2.2;
        ctx.stroke();
      } else if (p.kind === 'fissure') {
        ctx.fillStyle = '#332419';
        ctx.strokeStyle = '#ff8b2b';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(px - p.size * 0.65, py + 4);
        ctx.lineTo(px, py - p.size * 0.95);
        ctx.lineTo(px + p.size * 0.65, py + 4);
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
    ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
    ctx.fillRect(0, 0, w, 54);
    ctx.fillRect(0, h - 86, w, 86);

    const sx = q.speartonX - engine.cameraX;
    const bx = q.bossX - engine.cameraX;
    const spX = q.phase === 'grabbed' ? bx - 64 : q.phase === 'finish' ? bx - 16 : sx;
    const spY = q.phase === 'grabbed' ? groundY - 138 : q.phase === 'finish' ? groundY - 154 : groundY;

    ctx.save();
    ctx.translate(spX, spY);
    ctx.strokeStyle = '#070707';
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.lineTo(0, -22);
    ctx.moveTo(0, -22);
    ctx.lineTo(-10, -2);
    ctx.moveTo(0, -22);
    ctx.lineTo(10, -2);
    ctx.stroke();

    const helm = getLoadedImage(ASSETS.equip.speartonHelm);
    if (helm) {
      ctx.drawImage(helm, -19, -76, 36, 38);
    } else {
      ctx.fillStyle = '#d4af37';
      ctx.beginPath();
      ctx.arc(0, -52, 9, 0, Math.PI * 2);
      ctx.fill();
    }

    const thrust = q.phase === 'finish' ? 46 : 14 + (q.taps / q.requiredTaps) * 24;
    ctx.strokeStyle = '#ffe548';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-14, -34);
    ctx.lineTo(38 + thrust, -50);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#ffe552';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4;
    ctx.font = '900 24px "Cinzel", "Noto Serif TC", serif';
    ctx.textAlign = 'center';
    ctx.strokeText(q.dialogue, w * 0.5, h - 42);
    ctx.fillText(q.dialogue, w * 0.5, h - 42);

    if (q.phase === 'grabbed') {
      const pct = Math.min(1, q.taps / q.requiredTaps);
      const bw = Math.min(300, w * 0.72);
      ctx.fillStyle = 'rgba(20, 10, 8, 0.9)';
      ctx.fillRect(w * 0.5 - bw / 2, h - 126, bw, 22);
      ctx.fillStyle = '#ff3824';
      ctx.fillRect(w * 0.5 - bw / 2 + 2, h - 124, (bw - 4) * pct, 18);
      ctx.strokeStyle = '#ffe138';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(w * 0.5 - bw / 2, h - 126, bw, 22);

      const pulse = 1 + Math.sin(q.timer * 18) * 0.12;
      ctx.save();
      ctx.translate(w * 0.5, h * 0.4);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#ff3824';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 4;
      ctx.font = '900 40px "Cinzel", sans-serif';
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
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      for (let i = 0; i < 48; i++) {
        const sx = ((i * 97 + time * (32 + (i % 5) * 9)) % (w + 40)) - 20;
        const sy = (i * 61 + time * (45 + (i % 4) * 14)) % h;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.8 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (biome === 'dead_forest') {
      // Diagonal chilly midnight rain streaks (hud_3.png!)
      ctx.strokeStyle = 'rgba(185, 232, 245, 0.35)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 32; i++) {
        const rx = ((i * 119 - time * 140) % (w + 60) + (w + 60)) % (w + 60) - 30;
        const ry = (i * 83 + time * 320) % h;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 4, ry + 14);
        ctx.stroke();
      }
    } else if (biome === 'volcanic') {
      ctx.fillStyle = 'rgba(255, 165, 38, 0.75)';
      for (let i = 0; i < 34; i++) {
        const sx = (i * 113 + Math.sin(time * 2 + i) * 35) % w;
        const sy = h - ((i * 73 + time * (48 + (i % 4) * 16)) % h);
        ctx.beginPath();
        ctx.arc(sx, sy, 2 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
