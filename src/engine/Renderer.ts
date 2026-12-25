import {
  BattleUnit,
  BiomeId,
  EarthquakeWave,
  GoldMine,
  GroundDecal,
  SkinId,
  StatueEntity,
  StatueModelId,
  StatueTextureId,
  Team,
} from '../types/game';
import { SKINS, STATUE_TEXTURES } from '../data/skins';
import { UI_TEXT, t } from '../data/i18n';
import { ASSETS, getLoadedImage, getStatueAssetUrl } from '../assets/AssetLoader';
import { saveManager } from '../state/SaveManager';
import { GameEngine, WORLD_WIDTH, getBattleViewScale, getGroundMetrics } from './GameEngine';
import { getUnitBloodColor } from './Combat';
import { drawStickmanUnit } from './StickmanRenderer';
import { drawEllipticalGlow, drawRadialGlow } from './renderers/perfCache';
import { ENDLESS_MUTATORS } from '../data/endlessExtras';

type EngineWithEnvFX = GameEngine & {
  groundDecals?: GroundDecal[];
  earthquakeWaves?: EarthquakeWave[];
};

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
  bermDirt: string;
  bermRim: string;
  rockLight: string;
  rockMid: string;
  rockDark: string;
}

// 1:1 Authentic Stick War: Legacy Biome Palettes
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
    bermDirt: '#5e4326',
    bermRim: '#1ea343',
    rockLight: '#918d86',
    rockMid: '#6b6660',
    rockDark: '#47433f',
  },
  desert: {
    skyTop: '#256085',
    skyMid: '#4682a4',
    skyBottom: '#7ea8ba',
    sunColor: '#fff4bd',
    sunRim: 'rgba(255, 224, 130, 0.42)',
    farHill: '#911d16',
    midHill: '#b55b14',
    groundTop: '#c96a18',
    groundBottom: '#a6500d',
    tuftColor: '#8c4209',
    bermDirt: '#854614',
    bermRim: '#c96a18',
    rockLight: '#c48349',
    rockMid: '#965928',
    rockDark: '#693a17',
  },
  red_highlands: {
    skyTop: '#2c3d75',
    skyMid: '#8a4c56',
    skyBottom: '#df8c4e',
    sunColor: '#ffe082',
    sunRim: 'rgba(255, 180, 90, 0.38)',
    farHill: '#7a2c24',
    midHill: '#8f4424',
    groundTop: '#a36434',
    groundBottom: '#784420',
    tuftColor: '#663818',
    bermDirt: '#6e3b1d',
    bermRim: '#a36434',
    rockLight: '#b36647',
    rockMid: '#82412b',
    rockDark: '#57281a',
  },
  dark_barrens: {
    skyTop: '#161b26',
    skyMid: '#2d3647',
    skyBottom: '#4f5663',
    sunColor: '#ced6de',
    sunRim: 'rgba(185, 200, 215, 0.22)',
    farHill: '#242933',
    midHill: '#333842',
    groundTop: '#5c554e',
    groundBottom: '#403a34',
    tuftColor: '#332e29',
    bermDirt: '#3d3732',
    bermRim: '#544e47',
    rockLight: '#6b6d73',
    rockMid: '#4c4e54',
    rockDark: '#2f3136',
  },
  ice_hills: {
    skyTop: '#022e8c',
    skyMid: '#0d56b8',
    skyBottom: '#2d82d6',
    sunColor: '#ff7b00',
    sunRim: 'rgba(255, 195, 25, 0.45)',
    farHill: '#25aed1',
    midHill: '#4dc1d9',
    groundTop: '#72b3bf',
    groundBottom: '#4a8594',
    tuftColor: '#3b707d',
    bermDirt: '#4b6e7d',
    bermRim: '#d9f6ff',
    rockLight: '#9bc4d4',
    rockMid: '#6893a8',
    rockDark: '#416578',
  },
  dead_forest: {
    // Darkened moonlit slate-moss floor (authentic SW:L Endless Deads!)
    skyTop: '#070d18',
    skyMid: '#111d2e',
    skyBottom: '#1c2e42',
    sunColor: '#cfe8f2',
    sunRim: 'rgba(145, 212, 232, 0.28)',
    farHill: '#283d52',
    midHill: '#132232',
    groundTop: '#3a6c72',
    groundBottom: '#244a50',
    tuftColor: '#1b3a40',
    bermDirt: '#26383b',
    bermRim: '#3a6c72',
    rockLight: '#63757a',
    rockMid: '#445459',
    rockDark: '#2a3538',
  },
  volcanic: {
    skyTop: '#6b0000',
    skyMid: '#9e0a00',
    skyBottom: '#c92202',
    sunColor: '#1a1a1a',
    sunRim: 'rgba(255, 128, 12, 0.92)',
    farHill: '#380503',
    midHill: '#570804',
    groundTop: '#563e3b',
    groundBottom: '#3c2926',
    tuftColor: '#2e1d1b',
    bermDirt: '#382522',
    bermRim: '#5c3c36',
    rockLight: '#6e504a',
    rockMid: '#4c3531',
    rockDark: '#2e1e1c',
  },
};

interface CachedStatue {
  canvas: HTMLCanvasElement;
  drawW: number;
  drawH: number;
}

interface StatueAnchor {
  nx: number; // -0.5..+0.5 of cropped statue width (when facing right)
  ny: number; // 0..1 from bottom edge up
  tilt: number; // radians
  scale: number;
}

// Per-model Statue Crown anchor map calibrated directly to tight-cropped official HD PNGs
const STATUE_CROWN_ANCHORS: Record<StatueModelId, StatueAnchor> = {
  classic: { nx: -0.06, ny: 0.99, tilt: -0.08, scale: 1.0 },
  swordwrath: { nx: 0.09, ny: 0.96, tilt: 0.06, scale: 0.96 },
  archidon: { nx: -0.09, ny: 0.81, tilt: -0.08, scale: 0.92 },
  spearton: { nx: 0.06, ny: 0.98, tilt: 0.04, scale: 0.96 },
  swords: { nx: 0.0, ny: 0.85, tilt: 0.0, scale: 1.05 },
  meric: { nx: -0.04, ny: 0.88, tilt: -0.05, scale: 0.96 },
  magikill: { nx: -0.17, ny: 0.96, tilt: -0.22, scale: 0.88 },
  king: { nx: -0.05, ny: 0.97, tilt: -0.18, scale: 1.06 },
  giant: { nx: -0.01, ny: 0.74, tilt: 0.0, scale: 0.98 },
  kai: { nx: 0.02, ny: 0.99, tilt: 0.04, scale: 0.96 },
};

// Per-model Statue Turret twin eye anchor positions (in tight-cropped statue space)
const STATUE_EYE_ANCHORS: Record<StatueModelId, { nx: number; ny: number }> = {
  classic: { nx: 0.04, ny: 0.89 },
  swordwrath: { nx: 0.16, ny: 0.88 },
  archidon: { nx: -0.02, ny: 0.74 },
  spearton: { nx: 0.13, ny: 0.80 },
  swords: { nx: 0.0, ny: 0.56 },
  meric: { nx: 0.02, ny: 0.80 },
  magikill: { nx: -0.03, ny: 0.71 },
  king: { nx: 0.04, ny: 0.80 },
  giant: { nx: 0.08, ny: 0.68 },
  kai: { nx: 0.06, ny: 0.91 },
};

interface RenderableItem {
  depthY: number;
  order: number;
  draw: () => void;
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
      : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(hexA: string, hexB: string, ratio: number): string {
  const c = Math.max(0, Math.min(1, ratio));
  const [r1, g1, b1] = parseHex(hexA);
  const [r2, g2, b2] = parseHex(hexB);
  const r = Math.round(r1 + (r2 - r1) * c);
  const g = Math.round(g1 + (g2 - g1) * c);
  const b = Math.round(b1 + (b2 - b1) * c);
  return `rgb(${r}, ${g}, ${b})`;
}

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function shiftHexColor(hex: string, factor: number, lift = 0): string {
  const [r, g, b] = parseHex(hex);
  const nr = Math.max(0, Math.min(255, Math.round(r * factor + lift)));
  const ng = Math.max(0, Math.min(255, Math.round(g * factor + lift)));
  const nb = Math.max(0, Math.min(255, Math.round(b * factor + lift)));
  return `rgb(${nr}, ${ng}, ${nb})`;
}

function getGroundContourY(worldX: number, groundStartY: number): number {
  return groundStartY + Math.sin(worldX * 0.0042) * 5.2 + Math.cos(worldX * 0.0091 + 0.8) * 2.4;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export class BattleRenderer {
  private statueCache = new Map<string, CachedStatue>();
  private skyGradCache: { key: string; grad: CanvasGradient } | null = null;
  private groundGradCache: { key: string; grad: CanvasGradient } | null = null;
  private fontCache = new Map<number, string>();
  private qteSpeartonUnit: BattleUnit | null = null;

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
    const { groundStartY, groundBandH } = getGroundMetrics(height);
    const time = engine.elapsedTime;
    const sunsetRatio =
      engine.objective === 'survive_sunset' && engine.surviveDuration > 0
        ? clamp(engine.elapsedTime / engine.surviveDuration, 0, 1)
        : 0;
    const lightningFlash = this.computeDeadForestLightning(engine.biome, time);

    ctx.save();
    if (viewScale !== 1) {
      ctx.scale(viewScale, viewScale);
    }

    if (engine.shakeAmount > 0.2) {
      const sx = (Math.random() - 0.5) * engine.shakeAmount * 1.4;
      const sy = (Math.random() - 0.5) * engine.shakeAmount * 1.1;
      ctx.translate(sx, sy);
    }

    const flipColors = engine.isPerspectiveFlipped();

    // 1. SKY + CELESTIAL BODIES + CONTINUOUS SUNSET + CLOUDS / STARS / LIGHTNING
    this.drawSky(ctx, engine, palette, width, groundStartY, time, sunsetRatio, lightningFlash);

    // 2. PARALLAX BIOME LANDMARKS + ANCHORED ORDER & ENEMY CAMP TENTS & BANNERS
    this.drawParallaxHills(ctx, engine, palette, width, groundStartY, time, sunsetRatio, lightningFlash, flipColors);

    // 3. CONTOURED 2.5D GROUND PLANE + SUNSET GLAZE + BIOME DETAILS
    this.drawGround(ctx, engine, palette, width, height, groundStartY, groundBandH, time, sunsetRatio);

    // 4. PERSISTENT GROUND DECALS (Blood, Stuck Ground Arrows/Spears, Scorches, Craters)
    this.drawGroundDecals(ctx, engine as EngineWithEnvFX, groundStartY, groundBandH, width);

    // 5. PROPAGATING EARTHQUAKE WAVES (Jagged Erupting Fissures + Flying Rock Chunks)
    this.drawEarthquakeWaves(ctx, engine as EngineWithEnvFX, groundStartY, groundBandH, width, time);

    // 6. UNIFIED 2.5D DEPTH-SORTED DRAW QUEUE (y = 0.0..1.0)
    const queue: RenderableItem[] = [];
    let order = 0;

    // 6a. Castle Back Ramparts & Animated Authentic Castle Archidons (y = 0.05)
    const playerCastleX = 110 - engine.cameraX;
    queue.push({
      depthY: 0.05,
      order: order++,
      draw: () =>
        this.drawCastleBackRampart(
          ctx,
          engine,
          'player',
          playerCastleX,
          groundStartY + groundBandH * 0.44,
          time,
          flipColors
        ),
    });
    const hasEnemyFort = engine.enemyStatue.maxHp > 1;
    const enemyCastleX = WORLD_WIDTH - 110 - engine.cameraX;
    if (hasEnemyFort) {
      queue.push({
        depthY: 0.05,
        order: order++,
        draw: () =>
          this.drawCastleBackRampart(
            ctx,
            engine,
            'enemy',
            enemyCastleX,
            groundStartY + groundBandH * 0.44,
            time,
            flipColors
          ),
      });
    }

    // 6b. Endless Deads Magikill Grave Easter Egg beside Player Statue (y = 0.14; clickable 3x!)
    if (engine.config.mode === 'endless_deads') {
      const graveX = engine.playerStatue.x + 122 - engine.cameraX;
      const graveY = groundStartY + groundBandH * 0.14;
      if (graveX > -120 && graveX < width + 120) {
        queue.push({
          depthY: 0.14,
          order: order++,
          draw: () => {
            if (!engine.magikillAwakened) {
              const pulse = 0.55 + 0.45 * Math.sin(time * 3.8);
              const boost = 1 + engine.magikillGraveClicks * 0.35;
              drawEllipticalGlow(
                ctx,
                graveX,
                graveY - 4,
                42 * boost,
                16 * boost,
                `rgba(198, 128, 255, ${(0.36 * pulse).toFixed(3)})`,
                `rgba(145, 82, 235, ${(0.16 * pulse).toFixed(3)})`,
                'rgba(100, 50, 180, 0)'
              );
            }
            this.drawMagikillGrave(ctx, graveX, graveY, engine.config.endlessNight || 1);
          },
        });
      }
    }

    // 6c. 4-Stage Crystal Gold Mines (y = mine.y)
    for (const mine of engine.mines) {
      const mx = mine.x - engine.cameraX;
      if (mx < -150 || mx > width + 150) continue;
      const my = groundStartY + mine.y * groundBandH;
      queue.push({
        depthY: mine.y,
        order: order++,
        draw: () => this.drawGoldMine(ctx, engine, palette, mine, mx, my, time),
      });
    }

    // 6d. Offscreen-Cached Normalized-BBox Statues & Persistent Rubble (y = 0.48)
    const pStatX = engine.playerStatue.x - engine.cameraX;
    const statY = groundStartY + groundBandH * 0.48;
    queue.push({
      depthY: 0.48,
      order: order++,
      draw: () => this.drawStatue(ctx, engine.playerStatue, pStatX, statY, time, flipColors),
    });
    if (hasEnemyFort) {
      const eStatX = engine.enemyStatue.x - engine.cameraX;
      queue.push({
        depthY: 0.48,
        order: order++,
        draw: () => this.drawStatue(ctx, engine.enemyStatue, eStatX, statY, time, flipColors),
      });
    }

    // 6e. Castle Foreground Stakes & Grounding Berm (y = 0.52)
    queue.push({
      depthY: 0.52,
      order: order++,
      draw: () =>
        this.drawCastleForegroundStakes(
          ctx,
          engine,
          palette,
          'player',
          playerCastleX,
          groundStartY + groundBandH * 0.44
        ),
    });
    if (hasEnemyFort) {
      queue.push({
        depthY: 0.52,
        order: order++,
        draw: () =>
          this.drawCastleForegroundStakes(
            ctx,
            engine,
            palette,
            'enemy',
            enemyCastleX,
            groundStartY + groundBandH * 0.44
          ),
      });
    }

    // 6f. Full-Lane Depth-Sliced Barricades (y = 0.08..0.92!)
    for (const bar of engine.barricades) {
      if (bar.hp <= 0) continue;
      const bx = bar.x - engine.cameraX;
      if (bx < -160 || bx > width + 160) continue;
      const isCenterRock = bar.team === 'neutral';
      const segCount = isCenterRock ? 7 : 8;
      for (let s = 0; s < segCount; s++) {
        const segY = 0.08 + (s / (segCount - 1)) * 0.84;
        const sy = groundStartY + segY * groundBandH;
        queue.push({
          depthY: segY,
          order: order++,
          draw: () =>
            this.drawBarricadeSegment(
              ctx,
              palette,
              engine.biome,
              bx,
              sy,
              s,
              segCount,
              bar.hp,
              bar.maxHp,
              bar.level,
              isCenterRock
            ),
        });
      }
      // Crisp HP bar anchored cleanly above full-lane barricade
      queue.push({
        depthY: 0.96,
        order: order++,
        draw: () =>
          this.drawBarricadeHpBar(
            ctx,
            bx,
            groundStartY + groundBandH * 0.08 - (isCenterRock ? 68 : 62),
            bar.hp,
            bar.maxHp,
            isCenterRock
          ),
      });
    }

    // 6g. Salvage Scrap & Endless Loot Pickups (y = sc.y)
    for (const sc of engine.scraps) {
      const sx = sc.x - engine.cameraX;
      if (sx < -60 || sx > width + 60) continue;
      const sy = groundStartY + sc.y * groundBandH;
      queue.push({
        depthY: sc.y,
        order: order++,
        draw: () => this.drawScrapPickup(ctx, sx, sy, time, sc.id, sc.kind || 'scrap'),
      });
    }

    // 6h. All Battle Units (y = u.y; skip Final Boss during QTE since QTE renders its animated Boss)
    for (const u of engine.units) {
      if (engine.finalBossQTE.active && u.id === engine.finalBossUnitId) continue;
      const ux = u.x - engine.cameraX;
      if (ux < -240 || ux > width + 240) continue;
      const uy = groundStartY + u.y * groundBandH;
      queue.push({
        depthY: u.y,
        order: order++,
        draw: () => drawStickmanUnit(ctx, u, ux, uy, time, flipColors, engine.bloodEnabled),
      });
    }

    queue.sort((a, b) => (a.depthY !== b.depthY ? a.depthY - b.depthY : a.order - b.order));
    for (let i = 0; i < queue.length; i++) {
      queue[i].draw();
    }

    // 6i. Endless Deads telegraphed lightning strike warning rings
    if (engine.pendingLightningStrikes.length > 0) {
      for (let i = 0; i < engine.pendingLightningStrikes.length; i++) {
        const bolt = engine.pendingLightningStrikes[i];
        const bx = bolt.x - engine.cameraX;
        if (bx < -160 || bx > width + 160) continue;
        const by = groundStartY + bolt.y * groundBandH;
        const prog = clamp(1 - bolt.timer / Math.max(0.05, bolt.maxTimer), 0, 1);
        const strokeCol = bolt.friendlySafe ? 'rgba(255, 224, 96, 0.92)' : 'rgba(116, 232, 255, 0.92)';
        const fillCol = bolt.friendlySafe ? 'rgba(255, 224, 96, 0.16)' : 'rgba(116, 232, 255, 0.18)';
        ctx.fillStyle = fillCol;
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(bx, by, bolt.radius, bolt.radius * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Expanding inner charge ellipse showing exact strike moment
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(bx, by, bolt.radius * prog, bolt.radius * 0.28 * prog, 0, 0, Math.PI * 2);
        ctx.stroke();
        // Faint vertical sky beam warning
        ctx.fillStyle = bolt.friendlySafe ? 'rgba(255, 238, 130, 0.12)' : 'rgba(160, 238, 255, 0.14)';
        ctx.fillRect(bx - 6 - prog * 10, 0, 12 + prog * 20, by);
      }
    }

    // 6j. Endless v3 Dawn Shrine Obelisk (interactive charge monument!)
    if (engine.dawnShrine && engine.dawnShrine.active) {
      const sh = engine.dawnShrine;
      const sx = sh.x - engine.cameraX;
      if (sx > -120 && sx < width + 120) {
        const sy = groundStartY + sh.y * groundBandH;
        const pct = sh.progress / 100;
        // Ground aura ellipse
        ctx.save();
        ctx.strokeStyle = sh.completed ? 'rgba(255, 238, 130, 0.55)' : `rgba(255, 214, 72, ${(0.38 + Math.sin(time * 3) * 0.14).toFixed(2)})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 68, 20, 0, 0, Math.PI * 2);
        ctx.stroke();
        // Obelisk body
        ctx.fillStyle = sh.completed ? '#ffe985' : '#4e485c';
        ctx.strokeStyle = '#1b1620';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx - 14, sy);
        ctx.lineTo(sx - 9, sy - 58);
        ctx.lineTo(sx, sy - 74);
        ctx.lineTo(sx + 9, sy - 58);
        ctx.lineTo(sx + 14, sy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Inner golden rune glow
        ctx.fillStyle = sh.completed ? '#ffffff' : `rgba(255, 224, 96, ${(0.45 + pct * 0.55).toFixed(2)})`;
        ctx.fillRect(sx - 2.5, sy - 52, 5, 36);
        if (!sh.completed) {
          // Circular charge progress ring above obelisk
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(sx, sy - 90, 14, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#ffe259';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(sx, sy - 90, 14, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#fff8d4';
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${Math.round(sh.progress)}%`, sx, sy - 86.5);
        }
        ctx.restore();
      }
    }

    // 6k. Endless v3 Parachute Sky Supply Drops & Royal Airdrops
    if (engine.skyDrops.length > 0) {
      for (let i = 0; i < engine.skyDrops.length; i++) {
        const d = engine.skyDrops[i];
        const dx = d.x - engine.cameraX;
        if (dx < -120 || dx > width + 120) continue;
        const groundY = groundStartY + d.y * groundBandH;
        const sway = d.landed ? 0 : Math.sin(d.swayPhase) * 14;
        const cy = groundY - d.altitude - 14;
        ctx.save();
        // Target beam & shadow ring
        const targetCol = d.isAirdrop ? 'rgba(124, 212, 255, 0.25)' : 'rgba(255, 224, 102, 0.22)';
        ctx.fillStyle = targetCol;
        ctx.beginPath();
        ctx.ellipse(dx, groundY, 26, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        if (!d.landed) {
          ctx.fillStyle = d.isAirdrop ? 'rgba(124, 212, 255, 0.08)' : 'rgba(255, 228, 110, 0.08)';
          ctx.fillRect(dx - 18, 0, 36, groundY);
          // Canopy cords
          ctx.strokeStyle = 'rgba(245, 236, 210, 0.85)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(dx + sway - 24, cy - 36);
          ctx.lineTo(dx + sway * 0.35 - 10, cy - 10);
          ctx.moveTo(dx + sway + 24, cy - 36);
          ctx.lineTo(dx + sway * 0.35 + 10, cy - 10);
          ctx.stroke();
          // Canopy dome
          ctx.fillStyle = d.isAirdrop ? '#45b6ff' : '#f5d76e';
          ctx.strokeStyle = '#2a1d10';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(dx + sway, cy - 36, 25, Math.PI, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        // Crate body
        const cx = dx + sway * 0.35;
        ctx.fillStyle = d.isAirdrop ? '#1f4f78' : '#784e18';
        ctx.strokeStyle = d.isAirdrop ? '#9ae4ff' : '#ffe866';
        ctx.lineWidth = 2.2;
        ctx.fillRect(cx - 15, cy - 14, 30, 26);
        ctx.strokeRect(cx - 15, cy - 14, 30, 26);
        ctx.fillStyle = d.isAirdrop ? '#9ae4ff' : '#ffe866';
        ctx.fillRect(cx - 15, cy - 3, 30, 4);
        ctx.fillRect(cx - 2, cy - 14, 4, 26);
        ctx.restore();
      }
    }

    // 6l. Endless v3 Orbital Solar Beams (piercing golden anti-sponge laser!)
    if (engine.solarBeams.length > 0) {
      for (let i = 0; i < engine.solarBeams.length; i++) {
        const b = engine.solarBeams[i];
        const bx = b.x - engine.cameraX;
        if (bx < -b.width || bx > width + b.width) continue;
        const by = groundStartY + b.y * groundBandH;
        const fade = clamp(b.timer / 0.45, 0, 1);
        const pulse = 0.92 + Math.sin(time * 28) * 0.1;
        const halfW = b.width * 0.5 * pulse;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const grad = ctx.createLinearGradient(bx - halfW, 0, bx + halfW, 0);
        grad.addColorStop(0, 'rgba(255, 190, 40, 0)');
        grad.addColorStop(0.28, `rgba(255, 210, 75, ${(0.38 * fade).toFixed(2)})`);
        grad.addColorStop(0.5, `rgba(255, 252, 215, ${(0.88 * fade).toFixed(2)})`);
        grad.addColorStop(0.72, `rgba(255, 210, 75, ${(0.38 * fade).toFixed(2)})`);
        grad.addColorStop(1, 'rgba(255, 190, 40, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(bx - halfW, 0, halfW * 2, by + 16);
        ctx.fillStyle = `rgba(255, 240, 150, ${(0.55 * fade).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(bx, by, halfW * 0.92, 24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 7. ARCHIDON PARABOLIC AIMING ARC PREVIEW
    const controlled = engine.getControlledUnit();
    if (
      controlled &&
      (controlled.type === 'archidon' ||
        controlled.type === 'golden_archidon' ||
        controlled.type === 'elite_archidon') &&
      (engine.bowCharge > 0.02 || engine.manualInput.isAimingBow || engine.manualInput.attack)
    ) {
      this.drawBowAimPreview(ctx, engine, controlled, groundStartY, groundBandH);
    }

    // 8. PROJECTILES (including twin Statue Turret eye lasers)
    this.drawProjectiles(ctx, engine, groundStartY, groundBandH, time);

    // 9. PARTICLES
    this.drawParticles(ctx, engine, groundStartY, groundBandH);

    // 10. BOLD OFFICIAL FLOATING DAMAGE & HEADSHOT NUMBERS (culled + zero save/restore + cached fonts)
    if (engine.floatingTexts.length > 0) {
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 4.2;
      ctx.lineJoin = 'round';
      for (let i = 0; i < engine.floatingTexts.length; i++) {
        const f = engine.floatingTexts[i];
        const fx = f.x - engine.cameraX;
        if (fx < -160 || fx > width + 160) continue;
        const fy = groundStartY + f.y * groundBandH - f.z;
        const fontSize = Math.round(18 * f.scale);
        let fontStr = this.fontCache.get(fontSize);
        if (!fontStr) {
          fontStr = `900 ${fontSize}px "Barlow Condensed", "Noto Sans TC", sans-serif`;
          this.fontCache.set(fontSize, fontStr);
        }
        ctx.globalAlpha = Math.min(1, f.life / (f.maxLife * 0.45));
        ctx.font = fontStr;
        ctx.strokeText(f.text, fx, fy);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, fx, fy);
      }
      ctx.globalAlpha = 1;
    }

    // 11. AMBIENT BIOME WEATHER + ENDLESS MUTATOR ATMOSPHERE GLAZE
    this.drawWeather(ctx, engine.biome, width, height, groundStartY, groundBandH, time, lightningFlash);
    if (engine.config.mode === 'endless_deads' && engine.endlessMutator !== 'calm') {
      const mut = ENDLESS_MUTATORS[engine.endlessMutator];
      if (mut) {
        ctx.fillStyle = mut.skyTint;
        ctx.fillRect(0, 0, width, height);
      }
    }

    // 12. OVERHAULED FINAL BOSS QTE CINEMATIC OVERLAY
    if (engine.finalBossQTE.active) {
      this.drawFinalBossQTE(ctx, engine, width, height, groundStartY + groundBandH * 0.5, time, flipColors);
    }

    ctx.restore();
  }

  private computeDeadForestLightning(biome: BiomeId, time: number): number {
    if (biome !== 'dead_forest') return 0;
    const cycle = time % 11.6;
    if (cycle < 0.14) return Math.sin((cycle / 0.14) * Math.PI) * 0.72;
    if (cycle > 0.22 && cycle < 0.36) return Math.sin(((cycle - 0.22) / 0.14) * Math.PI) * 0.45;
    return 0;
  }

  private drawSky(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    pal: BiomePalette,
    w: number,
    horizonY: number,
    time: number,
    sunsetRatio: number,
    lightningFlash: number
  ): void {
    // Smooth Continuous Sunset color stops (quantized to 1% steps so skyGradCache hits smoothly)
    let topCol = pal.skyTop;
    let midCol = pal.skyMid;
    let botCol = pal.skyBottom;
    if (sunsetRatio > 0) {
      const qSunset = Math.round(sunsetRatio * 100) / 100;
      const goldenT = clamp(qSunset / 0.55, 0, 1);
      const duskT = clamp((qSunset - 0.45) / 0.55, 0, 1);
      const gTop = lerpColor(pal.skyTop, '#2d2d6b', goldenT);
      const gMid = lerpColor(pal.skyMid, '#b85038', goldenT);
      const gBot = lerpColor(pal.skyBottom, '#f29b44', goldenT);
      topCol = lerpColor(gTop, '#160b2b', duskT);
      midCol = lerpColor(gMid, '#7a222b', duskT);
      botCol = lerpColor(gBot, '#d95b24', duskT);
    }

    const skyKey = `${topCol}|${midCol}|${botCol}|${Math.round(horizonY)}`;
    let grad: CanvasGradient;
    if (this.skyGradCache && this.skyGradCache.key === skyKey) {
      grad = this.skyGradCache.grad;
    } else {
      grad = ctx.createLinearGradient(0, 0, 0, horizonY + 18);
      grad.addColorStop(0, topCol);
      grad.addColorStop(0.55, midCol);
      grad.addColorStop(1, botCol);
      this.skyGradCache = { key: skyKey, grad };
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, horizonY + 28);

    // Periodic distant lightning sky flash in Endless Deads
    if (lightningFlash > 0.02) {
      const boltX = w * (0.28 + ((Math.floor(time / 11.6) * 31) % 44) / 100);
      drawEllipticalGlow(
        ctx,
        boltX,
        horizonY * 0.32,
        w * 0.72,
        horizonY * 1.15,
        `rgba(215, 238, 255, ${(lightningFlash * 0.52).toFixed(3)})`,
        `rgba(140, 190, 235, ${(lightningFlash * 0.22).toFixed(3)})`,
        'rgba(90, 130, 180, 0)'
      );

      if (lightningFlash > 0.22) {
        ctx.save();
        ctx.strokeStyle = `rgba(220, 245, 255, ${(lightningFlash * 0.85).toFixed(3)})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        let lx = boltX;
        ctx.moveTo(lx, 0);
        for (let s = 1; s <= 6; s++) {
          lx += Math.sin(Math.floor(time / 11.6) * 7 + s * 5.2) * 18;
          ctx.lineTo(lx, (horizonY * 0.92 * s) / 6);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // Night twinkling stars in Endless Deads (batched into 3 alpha buckets instead of 52 draw calls)
    const starAlpha = engine.biome === 'dead_forest' ? 1 : clamp((sunsetRatio - 0.6) / 0.4, 0, 0.7);
    if (starAlpha > 0.02) {
      const maxSY = Math.max(40, Math.floor(horizonY * 0.72));
      const b0: number[] = [];
      const b1: number[] = [];
      const b2: number[] = [];
      for (let i = 0; i < 52; i++) {
        const sx = (((i * 157 + 29) - engine.cameraX * 0.03) % w + w) % w;
        const sy = (i * 61 + 17) % maxSY;
        const tw = 0.45 + 0.55 * Math.sin(time * (1.8 + (i % 4) * 0.6) + i * 1.9);
        const r = i % 6 === 0 ? 1.7 : 1.0;
        const arr = tw < 0.62 ? b0 : tw < 0.84 ? b1 : b2;
        arr.push(sx, sy, r);
      }
      const bucketDefs: [number[], number][] = [
        [b0, 0.36],
        [b1, 0.62],
        [b2, 0.88],
      ];
      for (let k = 0; k < 3; k++) {
        const arr = bucketDefs[k][0];
        if (arr.length === 0) continue;
        ctx.fillStyle = `rgba(235, 248, 255, ${(bucketDefs[k][1] * starAlpha).toFixed(3)})`;
        ctx.beginPath();
        for (let j = 0; j < arr.length; j += 3) {
          const sx = arr[j];
          const sy = arr[j + 1];
          const r = arr[j + 2];
          ctx.moveTo(sx + r, sy);
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
        }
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
        ? horizonY * 0.46
        : horizonY * (0.24 + sunsetRatio * 0.66);
    const sunR =
      engine.biome === 'ice_hills'
        ? Math.min(82, horizonY * 0.24)
        : engine.biome === 'dead_forest'
        ? 56
        : engine.biome === 'volcanic'
        ? 54
        : engine.biome === 'desert'
        ? 48
        : 44;

    if (engine.biome === 'volcanic') {
      // Iconic Black Solar Eclipse with flickering fiery corona!
      const flicker = 1 + Math.sin(time * 9.5) * 0.055 + Math.cos(time * 16.2) * 0.035;
      const coronaR = sunR * 1.6 * flicker;
      const corona = ctx.createRadialGradient(sunX, sunY, sunR * 0.82, sunX, sunY, coronaR);
      corona.addColorStop(0, '#ffe142');
      corona.addColorStop(0.28, '#ff7300');
      corona.addColorStop(0.62, 'rgba(255, 42, 0, 0.55)');
      corona.addColorStop(1, 'rgba(255, 25, 0, 0)');
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(sunX, sunY, coronaR, 0, Math.PI * 2);
      ctx.fill();

      // Flickering corona flame wisps around eclipse rim
      ctx.save();
      ctx.translate(sunX, sunY);
      ctx.fillStyle = 'rgba(255, 165, 24, 0.48)';
      for (let r = 0; r < 14; r++) {
        const ang = (r / 14) * Math.PI * 2 + Math.sin(time * 1.4 + r) * 0.08;
        const flare = sunR * (1.14 + Math.sin(time * 7.2 + r * 2.1) * 0.12);
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang - 0.14) * sunR * 0.96, Math.sin(ang - 0.14) * sunR * 0.96);
        ctx.lineTo(Math.cos(ang) * flare, Math.sin(ang) * flare);
        ctx.lineTo(Math.cos(ang + 0.14) * sunR * 0.96, Math.sin(ang + 0.14) * sunR * 0.96);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Black eclipse disc with subtle crater mottling
      ctx.fillStyle = '#181414';
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.beginPath();
      ctx.arc(sunX - 16, sunY - 10, 14, 0, Math.PI * 2);
      ctx.arc(sunX + 18, sunY + 12, 18, 0, Math.PI * 2);
      ctx.fill();

      // Volcanic pink-tinted clouds
      ctx.fillStyle = 'rgba(218, 132, 132, 0.52)';
      for (let i = 0; i < 5; i++) {
        const cx =
          (((i * 360 + time * 10 - engine.cameraX * 0.1) % (w + 320)) + (w + 320)) % (w + 320) - 160;
        const cy = horizonY * (0.46 + (i % 2) * 0.14);
        this.drawComicCloud(ctx, cx, cy, 0.72 + (i % 2) * 0.25);
      }
    } else if (engine.biome === 'ice_hills') {
      // Blazing low orange-gold polar sun with icy glow halo
      const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 2.1);
      halo.addColorStop(0, 'rgba(255, 195, 45, 0.45)');
      halo.addColorStop(0.55, 'rgba(255, 130, 30, 0.14)');
      halo.addColorStop(1, 'rgba(255, 130, 30, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 2.1, 0, Math.PI * 2);
      ctx.fill();

      const sg = ctx.createRadialGradient(sunX, sunY, sunR * 0.15, sunX, sunY, sunR);
      sg.addColorStop(0, '#ff5900');
      sg.addColorStop(0.65, '#ff8c00');
      sg.addColorStop(1, '#ffbd14');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();

      // Crisp pale arctic clouds
      ctx.fillStyle = 'rgba(224, 245, 255, 0.58)';
      for (let i = 0; i < 4; i++) {
        const cx =
          (((i * 420 + time * 7 - engine.cameraX * 0.08) % (w + 360)) + (w + 360)) % (w + 360) - 180;
        const cy = 54 + (i % 2) * 44;
        this.drawComicCloud(ctx, cx, cy, 0.72 + (i % 2) * 0.25);
      }
    } else if (engine.biome === 'dead_forest') {
      // Official full moon (ASSETS.battle.moonFull) + drifting dark storm clouds!
      const mg = ctx.createRadialGradient(sunX, sunY, sunR * 0.35, sunX, sunY, sunR * 2.2);
      mg.addColorStop(0, 'rgba(180, 232, 245, 0.36)');
      mg.addColorStop(0.55, 'rgba(110, 175, 200, 0.14)');
      mg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 2.2, 0, Math.PI * 2);
      ctx.fill();

      const moonImg = getLoadedImage(ASSETS.battle.moonFull);
      if (moonImg) {
        ctx.save();
        ctx.globalAlpha = 0.92;
        ctx.drawImage(moonImg, sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);
        ctx.restore();
      } else {
        ctx.fillStyle = pal.sunColor;
        ctx.beginPath();
        ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Drifting storm clouds crossing the moonlit sky
      for (let i = 0; i < 6; i++) {
        const cx =
          (((i * 310 + time * (11 + (i % 3) * 3) - engine.cameraX * 0.1) % (w + 380)) + (w + 380)) %
            (w + 380) -
          190;
        const cy = 44 + (i % 3) * 42;
        ctx.fillStyle = `rgba(22, 34, 48, ${(0.58 + lightningFlash * 0.16).toFixed(3)})`;
        this.drawComicCloud(ctx, cx, cy, 0.85 + (i % 3) * 0.28);
      }
    } else if (engine.biome === 'desert') {
      // Blazing pale-gold Desert Sun + radiant heat halo (NOT cratered blue moon!)
      const desertSunCore = sunsetRatio > 0 ? lerpColor('#fff6c4', '#ff7b2e', sunsetRatio) : '#fff6c4';
      const heatHalo = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 3.4);
      heatHalo.addColorStop(0, desertSunCore);
      heatHalo.addColorStop(0.32, 'rgba(255, 224, 130, 0.52)');
      heatHalo.addColorStop(0.68, 'rgba(255, 190, 95, 0.18)');
      heatHalo.addColorStop(1, 'rgba(255, 170, 70, 0)');
      ctx.fillStyle = heatHalo;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 3.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = desertSunCore;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();

      // Wispy sun-bleached dust clouds
      const dustCloudCol = sunsetRatio > 0 ? lerpColor('#f2dfc2', '#f7a668', sunsetRatio) : '#f2dfc2';
      ctx.save();
      ctx.fillStyle = dustCloudCol;
      ctx.globalAlpha = 0.45;
      for (let i = 0; i < 6; i++) {
        const cx =
          (((i * 350 + time * 12 - engine.cameraX * 0.08) % (w + 380)) + (w + 380)) % (w + 380) - 190;
        const cy = 54 + (i % 3) * 44;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 84 + (i % 3) * 28, 13 + (i % 2) * 5, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 38, cy - 5, 56, 10, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (engine.biome === 'dark_barrens') {
      // Veiled pale overcast sun + heavy dark storm clouds
      const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 2.6);
      halo.addColorStop(0, 'rgba(210, 220, 230, 0.55)');
      halo.addColorStop(0.5, 'rgba(150, 162, 178, 0.18)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 2.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(218, 226, 234, 0.72)';
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 0.85, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 7; i++) {
        const cx =
          (((i * 300 + time * 13 - engine.cameraX * 0.09) % (w + 380)) + (w + 380)) % (w + 380) - 190;
        const cy = 48 + (i % 3) * 38;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(34, 40, 50, 0.76)' : 'rgba(54, 60, 72, 0.65)';
        this.drawComicCloud(ctx, cx, cy, 0.9 + (i % 3) * 0.3);
      }
    } else {
      // Grass Hills & Red Highlands: bright sun + smooth amber-tinted comic clouds across Sunset!
      const sunCol = sunsetRatio > 0 ? lerpColor(pal.sunColor, '#ff5b24', sunsetRatio) : pal.sunColor;
      const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 2.7);
      halo.addColorStop(0, sunCol);
      halo.addColorStop(0.42, sunsetRatio > 0 ? `rgba(255, 138, 56, ${(0.38 + sunsetRatio * 0.25).toFixed(2)})` : pal.sunRim);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 2.7, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = sunCol;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();

      const cloudBase = engine.biome === 'red_highlands' ? '#f5d2b3' : '#ffffff';
      const cloudTint = sunsetRatio > 0 ? lerpColor(cloudBase, '#ff9c52', sunsetRatio * 0.85) : cloudBase;
      ctx.save();
      ctx.fillStyle = cloudTint;
      ctx.globalAlpha = 0.92;
      for (let i = 0; i < 6; i++) {
        const cx =
          (((i * 340 + time * 8 - engine.cameraX * 0.08) % (w + 360)) + (w + 360)) % (w + 360) - 180;
        const cy = 58 + (i % 3) * 46;
        this.drawComicCloud(ctx, cx, cy, 0.8 + (i % 3) * 0.28);
      }
      ctx.restore();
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
    time: number,
    sunsetRatio: number,
    lightningFlash: number,
    flipColors: boolean
  ): void {
    if (engine.biome === 'volcanic') {
      // Jagged dark obsidian ridge behind the 3 volcanic cones
      ctx.fillStyle = '#2d0402';
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 18);
      for (let x = 0; x <= w + 60; x += 48) {
        const wx = x + engine.cameraX * 0.12;
        const jag = 34 + Math.abs(Math.sin(wx * 0.0085)) * 68 + Math.abs(Math.cos(wx * 0.019)) * 28;
        ctx.lineTo(x, horizonY - jag);
      }
      ctx.lineTo(w, horizonY + 18);
      ctx.closePath();
      ctx.fill();

      // Gate active lava-bomb eruptions on (!hasFinalBoss || finalBossSpawned) so Last Stand smokes ominously until Boss awakens!
      const isErupting = !engine.hasFinalBoss || engine.finalBossSpawned;
      const cones = [
        { pos: 0.16, h: 132, halfW: 250, col: '#4a0603', parallax: 120 },
        { pos: 0.52, h: 112, halfW: 230, col: '#5c0905', parallax: 150 },
        { pos: 0.87, h: 142, halfW: 260, col: '#440502', parallax: 130 },
      ];
      for (let i = 0; i < cones.length; i++) {
        const c = cones[i];
        const vx = w * c.pos - (engine.cameraX / WORLD_WIDTH) * c.parallax;
        const vy = horizonY - c.h;

        // Rising ominous dark ash-smoke plumes (always active!)
        for (let k = 0; k < 7; k++) {
          const prog = (time * 0.24 + k / 7 + i * 0.29) % 1;
          const sx = vx + Math.sin(prog * 5.2 + i) * (14 + prog * 28) + prog * 18;
          const sy = vy - 4 - prog * 175;
          const sr = 14 + prog * 34;
          ctx.fillStyle = `rgba(38, 18, 16, ${(0.62 * (1 - prog * 0.72)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
        }

        // Violent glowing lava-bomb eruptions when active!
        if (isErupting) {
          for (let k = 0; k < 10; k++) {
            const prog = (time * 0.55 + k * 0.1 + i * 0.31) % 1;
            const spread = ((k % 5) - 2) * 32;
            const lx = vx + spread * prog + Math.sin(prog * 7 + k) * 8;
            const ly = vy + 4 - Math.sin(prog * Math.PI) * 165 - prog * 30;
            const sz = (1 - prog * 0.45) * 15;
            ctx.fillStyle = prog < 0.32 ? '#fff452' : prog < 0.68 ? '#ff9100' : '#ff3d00';
            ctx.beginPath();
            ctx.roundRect(lx - sz * 0.5, ly - sz * 0.5, sz, sz * 1.15, 3);
            ctx.fill();
          }
        }

        // Layered volcano cone
        ctx.fillStyle = c.col;
        ctx.beginPath();
        ctx.moveTo(vx - c.halfW, horizonY + 18);
        ctx.lineTo(vx - 22, vy);
        ctx.lineTo(vx + 22, vy);
        ctx.lineTo(vx + c.halfW, horizonY + 18);
        ctx.closePath();
        ctx.fill();

        // Subtle shaded right flank
        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.beginPath();
        ctx.moveTo(vx + 4, vy);
        ctx.lineTo(vx + 22, vy);
        ctx.lineTo(vx + c.halfW, horizonY + 18);
        ctx.lineTo(vx + 36, horizonY + 18);
        ctx.closePath();
        ctx.fill();

        // Glowing branching lava veins down the volcano cone
        const veinPulse = (isErupting ? 0.92 : 0.58) + Math.sin(time * 3.8 + i * 1.7) * 0.14;
        ctx.strokeStyle = `rgba(255, 118, 18, ${veinPulse.toFixed(3)})`;
        ctx.lineWidth = isErupting ? 3.2 : 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(vx - 8, vy + 4);
        ctx.lineTo(vx - 32, vy + c.h * 0.36);
        ctx.lineTo(vx - 24, vy + c.h * 0.64);
        ctx.lineTo(vx - 62, vy + c.h * 0.96);
        ctx.moveTo(vx + 6, vy + 4);
        ctx.lineTo(vx + 26, vy + c.h * 0.42);
        ctx.lineTo(vx + 48, vy + c.h * 0.85);
        ctx.stroke();

        // Glowing crater lip
        ctx.fillStyle = isErupting ? '#fff038' : '#ff6a14';
        ctx.beginPath();
        ctx.ellipse(vx, vy + 2, 22, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (engine.biome === 'ice_hills') {
      // 2-tone faceted alpine peaks (lit cyan left / shaded blue right + snowcaps!)
      const peaks = [
        { x: 240, h: 174, w: 320 },
        { x: 740, h: 142, w: 280 },
        { x: 1300, h: 184, w: 350 },
        { x: 1900, h: 152, w: 300 },
        { x: 2420, h: 168, w: 330 },
      ];
      for (const pk of peaks) {
        const px = pk.x - engine.cameraX * 0.25;
        if (px < -400 || px > w + 400) continue;

        // Lit cyan left facet
        ctx.fillStyle = '#31bce0';
        ctx.beginPath();
        ctx.moveTo(px - pk.w, horizonY + 14);
        ctx.lineTo(px, horizonY - pk.h);
        ctx.lineTo(px + pk.w * 0.08, horizonY + 14);
        ctx.closePath();
        ctx.fill();

        // Shaded cobalt-blue right facet
        ctx.fillStyle = '#1576a8';
        ctx.beginPath();
        ctx.moveTo(px, horizonY - pk.h);
        ctx.lineTo(px + pk.w, horizonY + 14);
        ctx.lineTo(px + pk.w * 0.08, horizonY + 14);
        ctx.closePath();
        ctx.fill();

        // 2-tone snowcap (gleaming white-cyan left / cool pale blue right)
        ctx.fillStyle = '#ebfcff';
        ctx.beginPath();
        ctx.moveTo(px, horizonY - pk.h);
        ctx.lineTo(px - pk.w * 0.34, horizonY - pk.h * 0.48);
        ctx.lineTo(px - pk.w * 0.14, horizonY - pk.h * 0.58);
        ctx.lineTo(px, horizonY - pk.h * 0.42);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#b4e3f5';
        ctx.beginPath();
        ctx.moveTo(px, horizonY - pk.h);
        ctx.lineTo(px, horizonY - pk.h * 0.42);
        ctx.lineTo(px + pk.w * 0.16, horizonY - pk.h * 0.56);
        ctx.lineTo(px + pk.w * 0.34, horizonY - pk.h * 0.48);
        ctx.closePath();
        ctx.fill();
      }

      // Rolling midHill snow ridge
      ctx.fillStyle = pal.midHill;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 18);
      for (let x = 0; x <= w + 40; x += 28) {
        const wx = x + engine.cameraX * 0.4;
        const h = 22 + Math.sin(wx * 0.0028) * 28 + Math.cos(wx * 0.0056) * 12;
        ctx.lineTo(x, horizonY - h);
      }
      ctx.lineTo(w, horizonY + 18);
      ctx.closePath();
      ctx.fill();

      // Icy mist band hugging the horizon
      const mist = ctx.createLinearGradient(0, horizonY - 46, 0, horizonY + 16);
      mist.addColorStop(0, 'rgba(205, 244, 255, 0)');
      mist.addColorStop(0.55, 'rgba(205, 244, 255, 0.24)');
      mist.addColorStop(1, 'rgba(205, 244, 255, 0.06)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, horizonY - 46, w, 62);

      // Snow-dusted pine trees along horizon
      for (let i = 0; i < 16; i++) {
        const tx = i * 240 + 90 - engine.cameraX * 0.62;
        if (tx < -60 || tx > w + 60) continue;
        this.drawPineTree(ctx, tx, horizonY + 8 + (i % 3) * 10, 0.8 + (i % 3) * 0.22, true);
      }
    } else if (engine.biome === 'desert') {
      // Stepped crimson distant mesas
      ctx.fillStyle = pal.farHill;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 14);
      for (let x = 0; x <= w + 80; x += 52) {
        const wx = x + engine.cameraX * 0.18;
        const wave = Math.sin(wx * 0.0042);
        const h = wave > 0.2 ? 92 : wave > -0.25 ? 48 : 16;
        ctx.lineTo(x, horizonY - 18 - h);
      }
      ctx.lineTo(w, horizonY + 14);
      ctx.closePath();
      ctx.fill();

      // Subtle animated horizon heat-shimmer bands
      ctx.save();
      for (let s = 0; s < 3; s++) {
        const sy = horizonY - 12 - s * 10;
        const shimAlpha = 0.08 + Math.sin(time * 3.2 + s * 1.9) * 0.03;
        ctx.strokeStyle = `rgba(255, 238, 175, ${shimAlpha.toFixed(3)})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 36) {
          const wy = sy + Math.sin(x * 0.035 + time * 4.5 + s * 2) * 2.5;
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }
      ctx.restore();

      // Smooth warm burnt-orange sloping dune ridge
      ctx.fillStyle = pal.midHill;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 18);
      for (let x = 0; x <= w + 40; x += 32) {
        const wx = x + engine.cameraX * 0.38;
        const h = 26 + Math.sin(wx * 0.0024) * 48 + Math.cos(wx * 0.0012) * 26;
        ctx.lineTo(x, horizonY - h);
      }
      ctx.lineTo(w, horizonY + 18);
      ctx.closePath();
      ctx.fill();

      // Saguaro Cacti & Sun-Bleached Dead Trees
      for (let i = 0; i < 18; i++) {
        const px = i * 210 + 140 - engine.cameraX * 0.72;
        if (px < -60 || px > w + 60) continue;
        const py = horizonY + 14 + (i % 3) * 10;
        if (i % 3 === 1) {
          this.drawDeadTree(ctx, px, py, 0.95);
        } else {
          this.drawCactus(ctx, px, py, 0.85 + (i % 2) * 0.2);
        }
      }
    } else if (engine.biome === 'dead_forest') {
      // Far misty ridge
      ctx.fillStyle = lightningFlash > 0.2 ? '#344c63' : pal.farHill;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 14);
      for (let x = 0; x <= w + 40; x += 36) {
        const wx = x + engine.cameraX * 0.14;
        const h = 52 + Math.sin(wx * 0.0026) * 52;
        ctx.lineTo(x, horizonY - h);
      }
      ctx.lineTo(w, horizonY + 14);
      ctx.closePath();
      ctx.fill();

      // Layer 1: Far misty pine ridge
      for (let i = 0; i < 24; i++) {
        const tx = i * 165 + 45 - engine.cameraX * 0.28;
        if (tx < -80 || tx > w + 80) continue;
        this.drawPineTree(ctx, tx, horizonY - 12, 0.85 + (i % 3) * 0.25, false, '#1f3347');
      }

      // Layer 2: Near dark pine silhouette ridge
      for (let i = 0; i < 28; i++) {
        const tx = i * 130 + 18 - engine.cameraX * 0.48;
        if (tx < -80 || tx > w + 80) continue;
        this.drawPineTree(ctx, tx, horizonY + 6, 1.08 + (i % 4) * 0.3, false, '#101d2b');
      }

      // Background crooked tombstones & wooden crosses dotting the eerie hillside
      for (let i = 0; i < 14; i++) {
        const gx = i * 245 + 110 - engine.cameraX * 0.68;
        if (gx < -40 || gx > w + 40) continue;
        const gy = horizonY + 4;
        this.drawBackgroundTombstone(ctx, gx, gy, i);
      }

      // Low drifting translucent ground fog rolling across the horizon
      for (let f = 0; f < 5; f++) {
        const fx =
          (((f * 460 + time * (18 + f * 4) - engine.cameraX * 0.55) % (w + 520)) + (w + 520)) %
            (w + 520) -
          260;
        const fy = horizonY + 2 + (f % 2) * 14;
        const fg = ctx.createRadialGradient(fx, fy, 12, fx, fy, 240);
        fg.addColorStop(0, `rgba(170, 210, 224, ${(0.18 + lightningFlash * 0.1).toFixed(3)})`);
        fg.addColorStop(1, 'rgba(150, 195, 210, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.ellipse(fx, fy, 250, 38, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (engine.biome === 'red_highlands') {
      // Stepped red canyon mesas & red-rock spires!
      // Far stepped canyon wall
      ctx.fillStyle = '#6e241e';
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 14);
      for (let x = 0; x <= w + 100; x += 64) {
        const wx = x + engine.cameraX * 0.16;
        const idx = Math.floor(wx / 180);
        const plateau = ((Math.abs(idx * 29) % 5) + 1) * 24;
        ctx.lineTo(x, horizonY - 24 - plateau);
        ctx.lineTo(x + 48, horizonY - 24 - plateau);
      }
      ctx.lineTo(w, horizonY + 14);
      ctx.closePath();
      ctx.fill();

      // Mid red-rock mesas + towering spires with sunlit ochre caps
      for (let i = 0; i < 12; i++) {
        const mx = i * 310 + 120 - engine.cameraX * 0.36;
        if (mx < -180 || mx > w + 180) continue;
        const isSpire = i % 3 === 1;
        const mh = isSpire ? 118 + (i % 2) * 28 : 68 + (i % 3) * 18;
        const mw = isSpire ? 32 : 115 + (i % 2) * 35;

        ctx.fillStyle = '#8f3f22';
        ctx.beginPath();
        ctx.moveTo(mx - mw * 0.65, horizonY + 14);
        ctx.lineTo(mx - mw * 0.42, horizonY - mh * 0.55);
        ctx.lineTo(mx - mw * 0.34, horizonY - mh);
        ctx.lineTo(mx + mw * 0.34, horizonY - mh);
        ctx.lineTo(mx + mw * 0.45, horizonY - mh * 0.5);
        ctx.lineTo(mx + mw * 0.68, horizonY + 14);
        ctx.closePath();
        ctx.fill();

        // Sunlit ochre top strata band
        ctx.fillStyle = '#c46c35';
        ctx.fillRect(mx - mw * 0.34, horizonY - mh, mw * 0.68, 9);
        // Shaded right cliff wall
        ctx.fillStyle = 'rgba(35, 10, 6, 0.28)';
        ctx.beginPath();
        ctx.moveTo(mx + mw * 0.08, horizonY - mh);
        ctx.lineTo(mx + mw * 0.34, horizonY - mh);
        ctx.lineTo(mx + mw * 0.68, horizonY + 14);
        ctx.lineTo(mx + mw * 0.14, horizonY + 14);
        ctx.closePath();
        ctx.fill();
      }
    } else if (engine.biome === 'dark_barrens') {
      // Craggy obsidian mountain teeth (2 sharp faceted layers!)
      const toothLayers = [
        { speed: 0.16, colL: '#292f3a', colR: '#1a1e26', step: 170, maxH: 138 },
        { speed: 0.32, colL: '#3b404a', colR: '#23272e', step: 130, maxH: 88 },
      ];
      for (let li = 0; li < toothLayers.length; li++) {
        const l = toothLayers[li];
        const startI = Math.floor((engine.cameraX * l.speed) / l.step) - 2;
        const endI = startI + Math.ceil(w / l.step) + 4;
        for (let i = startI; i <= endI; i++) {
          const px = i * l.step - engine.cameraX * l.speed;
          const th = 38 + (Math.abs(Math.sin(i * 2.7 + li * 4.1)) * l.maxH);
          const halfW = l.step * 0.72;
          const lean = Math.sin(i * 1.9) * 18;
          ctx.fillStyle = l.colL;
          ctx.beginPath();
          ctx.moveTo(px - halfW, horizonY + 14);
          ctx.lineTo(px + lean, horizonY - th);
          ctx.lineTo(px + lean * 0.2, horizonY + 14);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = l.colR;
          ctx.beginPath();
          ctx.moveTo(px + lean, horizonY - th);
          ctx.lineTo(px + halfW, horizonY + 14);
          ctx.lineTo(px + lean * 0.2, horizonY + 14);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Gnarled dead twisted trees along barren ridge
      for (let i = 0; i < 14; i++) {
        const tx = i * 255 + 95 - engine.cameraX * 0.65;
        if (tx < -60 || tx > w + 60) continue;
        this.drawDeadTree(ctx, tx, horizonY + 8 + (i % 2) * 8, 0.92 + (i % 3) * 0.16, '#1f1c1a');
      }
    } else {
      // Grass Hills: clean rolling hills with smooth sunset tinting
      const farCol = sunsetRatio > 0 ? lerpColor(pal.farHill, '#2e4a38', sunsetRatio * 0.75) : pal.farHill;
      const midCol = sunsetRatio > 0 ? lerpColor(pal.midHill, '#243d2c', sunsetRatio * 0.7) : pal.midHill;
      const layers = [
        { speed: 0.16, color: farCol, amp: 56, freq: 0.0021, base: horizonY - 26 },
        { speed: 0.35, color: midCol, amp: 34, freq: 0.0034, base: horizonY - 4 },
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
    }

    // ANCHORED ORDER VS ENEMY CAMP TENTS, CAMPFIRES & WAVING BANNERS!
    this.drawFactionCamps(ctx, engine, w, horizonY, time, flipColors);
  }

  private drawFactionCamps(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    w: number,
    horizonY: number,
    time: number,
    flipColors: boolean
  ): void {
    // Left Home Side (x: 80..680): Order Camp (shaded olive-canvas tents, warm glowing doorways, campfire smoke, waving black-gold banners)
    const leftTents = [
      { wx: 185, s: 0.78, banner: true, fire: false },
      { wx: 365, s: 0.92, banner: false, fire: true },
      { wx: 540, s: 0.72, banner: true, fire: false },
      { wx: 650, s: 0.64, banner: false, fire: false },
    ];
    const leftIsAlly = !flipColors;
    const leftTentLit = leftIsAlly ? '#6a7a64' : '#7a3c38';
    const leftTentShade = leftIsAlly ? '#485745' : '#522220';
    const leftBannerPrimary = leftIsAlly ? '#17171a' : '#8f1b1b';
    const leftBannerAccent = leftIsAlly ? '#f5c930' : '#ffcf48';

    for (let i = 0; i < leftTents.length; i++) {
      const lt = leftTents[i];
      const sx = lt.wx - engine.cameraX;
      if (sx < -120 || sx > w + 120) continue;
      const sy = getGroundContourY(lt.wx, horizonY) + 5;
      if (lt.fire) {
        this.drawCampSmokeAndFire(ctx, sx + 48 * lt.s, sy - 2, time + i, 0.75);
      }
      this.drawWorldCampTent(ctx, sx, sy, lt.s, leftTentLit, leftTentShade, '#ffd838');
      if (lt.banner) {
        this.drawWorldBanner(ctx, sx - 40 * lt.s, sy + 2, 58 * lt.s, time + i * 1.1, leftBannerPrimary, leftBannerAccent, 1);
      }
    }

    // Right Home Side (WORLD_WIDTH - 680 .. WORLD_WIDTH - 80, when enemy statue exists): Enemy War Tents & Crimson/Faction Pennants
    if (engine.enemyStatue.maxHp > 1) {
      const rightTents = [
        { wx: WORLD_WIDTH - 645, s: 0.66, banner: false, fire: false },
        { wx: WORLD_WIDTH - 525, s: 0.76, banner: true, fire: false },
        { wx: WORLD_WIDTH - 360, s: 0.92, banner: false, fire: true },
        { wx: WORLD_WIDTH - 190, s: 0.78, banner: true, fire: false },
      ];
      const rightIsAlly = flipColors;
      const enemyBaseHex = engine.enemyColor && engine.enemyColor.startsWith('#') ? engine.enemyColor : '#9e2420';
      const rightTentLit = rightIsAlly ? '#6a7a64' : lerpColor(enemyBaseHex, '#4d4642', 0.45);
      const rightTentShade = rightIsAlly ? '#485745' : lerpColor(enemyBaseHex, '#1e1616', 0.62);
      const rightBannerPrimary = rightIsAlly ? '#17171a' : enemyBaseHex;
      const rightBannerAccent = rightIsAlly ? '#f5c930' : '#ffcf48';

      for (let i = 0; i < rightTents.length; i++) {
        const rt = rightTents[i];
        const sx = rt.wx - engine.cameraX;
        if (sx < -120 || sx > w + 120) continue;
        const sy = getGroundContourY(rt.wx, horizonY) + 5;
        if (rt.fire) {
          this.drawCampSmokeAndFire(ctx, sx - 48 * rt.s, sy - 2, time + i + 2.3, 0.75);
        }
        this.drawWorldCampTent(ctx, sx, sy, rt.s, rightTentLit, rightTentShade, rightIsAlly ? '#ffd838' : '#ff7b2e');
        if (rt.banner) {
          this.drawWorldBanner(
            ctx,
            sx + 40 * rt.s,
            sy + 2,
            58 * rt.s,
            time + i * 1.4,
            rightBannerPrimary,
            rightBannerAccent,
            -1
          );
        }
      }
    }
  }

  private drawWorldCampTent(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    s: number,
    litColor: string,
    shadeColor: string,
    doorColor: string
  ): void {
    const hw = 42 * s;
    const hh = 64 * s;
    ctx.save();
    // Left lit slope
    ctx.fillStyle = litColor;
    ctx.beginPath();
    ctx.moveTo(x - hw, y);
    ctx.lineTo(x, y - hh);
    ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
    // Right shaded slope
    ctx.fillStyle = shadeColor;
    ctx.beginPath();
    ctx.moveTo(x, y - hh);
    ctx.lineTo(x + hw, y);
    ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
    // Outline + finial
    ctx.strokeStyle = 'rgba(20, 22, 18, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - hw, y);
    ctx.lineTo(x, y - hh);
    ctx.lineTo(x + hw, y);
    ctx.stroke();
    // Glowing doorway
    ctx.fillStyle = doorColor;
    ctx.beginPath();
    ctx.moveTo(x - 11 * s, y);
    ctx.lineTo(x, y - 30 * s);
    ctx.lineTo(x + 11 * s, y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawWorldBanner(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    poleH: number,
    time: number,
    primary: string,
    accent: string,
    dir: 1 | -1
  ): void {
    ctx.save();
    ctx.strokeStyle = '#382412';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - poleH);
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(x, y - poleH - 2, 2.8, 0, Math.PI * 2);
    ctx.fill();

    const fw = poleH * 0.52 * dir;
    const fh = poleH * 0.26;
    const ty = y - poleH + 3;
    const w1 = Math.sin(time * 4.2) * 3;
    const w2 = Math.sin(time * 4.2 - 1.3) * 4.5;

    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(x, ty);
    ctx.quadraticCurveTo(x + fw * 0.5, ty + w1, x + fw, ty + w2);
    ctx.lineTo(x + fw * 0.78, ty + fh * 0.5 + w2 * 0.8);
    ctx.lineTo(x + fw, ty + fh + w2);
    ctx.quadraticCurveTo(x + fw * 0.5, ty + fh + w1, x, ty + fh);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 2 * dir, ty + fh * 0.5);
    ctx.quadraticCurveTo(x + fw * 0.45, ty + fh * 0.5 + w1, x + fw * 0.72, ty + fh * 0.5 + w2 * 0.75);
    ctx.stroke();
    ctx.restore();
  }

  private drawCampSmokeAndFire(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    time: number,
    scale: number
  ): void {
    ctx.save();
    // Rising wispy smoke
    for (let p = 0; p < 4; p++) {
      const ph = (time * 0.38 + p * 0.25) % 1;
      const px = x + Math.sin(ph * 5 + p) * 9 * scale + ph * 14 * scale;
      const py = y - 10 - ph * 82 * scale;
      const r = (7 + ph * 14) * scale;
      ctx.fillStyle = `rgba(195, 200, 198, ${(0.34 * (1 - ph * 0.75)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Small flickering campfire flame
    const fh = (13 + Math.sin(time * 16) * 3) * scale;
    ctx.fillStyle = '#ff6f14';
    ctx.beginPath();
    ctx.moveTo(x - 7 * scale, y);
    ctx.quadraticCurveTo(x - 5 * scale, y - fh * 0.6, x + Math.sin(time * 12) * 2, y - fh);
    ctx.quadraticCurveTo(x + 5 * scale, y - fh * 0.6, x + 7 * scale, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff07a';
    ctx.beginPath();
    ctx.moveTo(x - 3.5 * scale, y);
    ctx.lineTo(x, y - fh * 0.58);
    ctx.lineTo(x + 3.5 * scale, y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawBackgroundTombstone(ctx: CanvasRenderingContext2D, x: number, y: number, seed: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(((seed % 5) - 2) * 0.08);
    if (seed % 3 === 0) {
      // Crooked wooden cross
      ctx.fillStyle = '#1b2630';
      ctx.fillRect(-2.5, -26, 5, 28);
      ctx.fillRect(-10, -20, 20, 4.5);
    } else {
      // Arched weathered gravestone
      ctx.fillStyle = '#253642';
      ctx.strokeStyle = '#0e171f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -16, 9, Math.PI, 0);
      ctx.lineTo(9, 4);
      ctx.lineTo(-9, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPineTree(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    sc: number,
    snowy: boolean,
    customFoliage?: string
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.fillStyle = snowy ? '#3b2919' : '#111d2b';
    ctx.fillRect(-3, -16, 6, 18);
    const foliage = customFoliage || (snowy ? '#216e32' : '#182b3f');
    ctx.fillStyle = foliage;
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
        ctx.fillStyle = foliage;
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

  private drawDeadTree(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    sc: number,
    color = '#3b2010'
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.strokeStyle = color;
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
    groundBandH: number,
    time: number,
    sunsetRatio: number
  ): void {
    // Contoured rolling ground plane (±6-8px gentle wave!)
    const gndKey = `${pal.groundTop}|${pal.groundBottom}|${Math.round(groundStartY)}|${Math.round(h)}`;
    let grad: CanvasGradient;
    if (this.groundGradCache && this.groundGradCache.key === gndKey) {
      grad = this.groundGradCache.grad;
    } else {
      grad = ctx.createLinearGradient(0, groundStartY - 8, 0, h);
      grad.addColorStop(0, pal.groundTop);
      grad.addColorStop(1, pal.groundBottom);
      this.groundGradCache = { key: gndKey, grad };
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let sx = 0; sx <= w + 24; sx += 24) {
      const cy = getGroundContourY(sx + engine.cameraX, groundStartY);
      ctx.lineTo(sx, cy);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Sunlit top horizon rim highlight
    ctx.save();
    ctx.strokeStyle =
      engine.biome === 'ice_hills'
        ? 'rgba(225, 252, 255, 0.55)'
        : engine.biome === 'volcanic'
        ? 'rgba(255, 118, 52, 0.26)'
        : engine.biome === 'dead_forest'
        ? 'rgba(135, 208, 218, 0.24)'
        : 'rgba(255, 245, 180, 0.24)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let sx = 0; sx <= w + 24; sx += 24) {
      const cy = getGroundContourY(sx + engine.cameraX, groundStartY) + 1;
      if (sx === 0) ctx.moveTo(sx, cy);
      else ctx.lineTo(sx, cy);
    }
    ctx.stroke();
    ctx.restore();

    // Biome-specific horizon edges
    if (engine.biome === 'grass_hills' || engine.biome === 'dead_forest') {
      ctx.fillStyle = pal.groundTop;
      const bladeStep = 22;
      const startI = Math.floor(engine.cameraX / bladeStep) - 1;
      const endI = startI + Math.ceil(w / bladeStep) + 3;
      ctx.beginPath();
      ctx.moveTo(0, getGroundContourY(engine.cameraX, groundStartY) + 6);
      for (let i = startI; i <= endI; i++) {
        const wx = i * bladeStep;
        const bx = wx - engine.cameraX;
        const cy = getGroundContourY(wx, groundStartY);
        const bh = 7 + (Math.abs(i * 17) % 9) * 1.1;
        ctx.lineTo(bx, cy + 2);
        ctx.lineTo(bx + 6, cy - bh);
        ctx.lineTo(bx + 11, cy + 2);
      }
      ctx.lineTo(w, getGroundContourY(engine.cameraX + w, groundStartY) + 6);
      ctx.closePath();
      ctx.fill();
    } else if (engine.biome === 'ice_hills') {
      // Soft snow-lip ridge along top edge
      ctx.fillStyle = 'rgba(225, 250, 255, 0.55)';
      ctx.beginPath();
      ctx.moveTo(0, groundStartY + 14);
      for (let sx = 0; sx <= w + 24; sx += 24) {
        const cy = getGroundContourY(sx + engine.cameraX, groundStartY);
        ctx.lineTo(sx, cy - 2);
      }
      for (let sx = w + 24; sx >= 0; sx -= 24) {
        const cy = getGroundContourY(sx + engine.cameraX, groundStartY);
        ctx.lineTo(sx, cy + 9 + Math.sin((sx + engine.cameraX) * 0.025) * 4);
      }
      ctx.closePath();
      ctx.fill();
    }

    // Biome-specific ground lane details
    const step = 120;
    const startIdx = Math.floor(engine.cameraX / step);
    const endIdx = startIdx + Math.ceil(w / step) + 2;

    if (engine.biome === 'grass_hills' || engine.biome === 'red_highlands') {
      // Worn central dirt warpath spanning the main combat corridor
      const pathY = groundStartY + groundBandH * 0.48;
      const pathGrad = ctx.createLinearGradient(0, pathY - 34, 0, pathY + 34);
      const pathRGB = engine.biome === 'grass_hills' ? '122, 92, 50' : '125, 68, 34';
      pathGrad.addColorStop(0, `rgba(${pathRGB}, 0)`);
      pathGrad.addColorStop(0.5, `rgba(${pathRGB}, 0.24)`);
      pathGrad.addColorStop(1, `rgba(${pathRGB}, 0)`);
      ctx.fillStyle = pathGrad;
      ctx.fillRect(0, pathY - 34, w, 68);
    }

    for (let i = startIdx; i <= endIdx; i++) {
      const wx = i * step;
      const gx = wx - engine.cameraX;
      const hash = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
      const gy = groundStartY + 18 + hash * (groundBandH * 0.86);

      if (engine.biome === 'desert') {
        // Curved windblown sand ripples
        ctx.strokeStyle = 'rgba(130, 58, 10, 0.35)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(gx - 28, gy);
        ctx.quadraticCurveTo(gx, gy - 5, gx + 28, gy + 1);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(245, 175, 92, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(gx - 24, gy + 2);
        ctx.quadraticCurveTo(gx, gy - 2.5, gx + 24, gy + 3);
        ctx.stroke();
      } else if (engine.biome === 'ice_hills') {
        // Drifted snowbanks & pale ice sheen patches
        ctx.fillStyle = i % 2 === 0 ? 'rgba(220, 248, 255, 0.26)' : 'rgba(145, 222, 240, 0.22)';
        ctx.beginPath();
        ctx.ellipse(gx, gy, 32 + (i % 3) * 8, 7 + (i % 2) * 3, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (engine.biome === 'volcanic') {
        // Glowing basalt cracks pulsing faintly across the volcanic floor
        const glow = 0.38 + Math.sin(time * 2.4 + i * 1.5) * 0.18;
        ctx.strokeStyle = '#1f1210';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(gx - 22, gy);
        ctx.lineTo(gx - 6, gy - 5);
        ctx.lineTo(gx + 8, gy + 4);
        ctx.lineTo(gx + 24, gy - 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 102, 18, ${glow.toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else if (engine.biome === 'dead_forest' || engine.biome === 'dark_barrens') {
        // Dark mud puddles with faint sky reflection + tufts
        if (i % 2 === 0) {
          ctx.fillStyle = engine.biome === 'dead_forest' ? 'rgba(14, 34, 42, 0.52)' : 'rgba(32, 29, 26, 0.52)';
          ctx.beginPath();
          ctx.ellipse(gx, gy + 2, 26 + (i % 3) * 7, 7, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = engine.biome === 'dead_forest' ? 'rgba(155, 215, 232, 0.16)' : 'rgba(170, 180, 195, 0.12)';
          ctx.beginPath();
          ctx.ellipse(gx - 5, gy, 12, 2.5, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          this.drawGroundTuft(ctx, gx, gy, pal.tuftColor);
        }
      } else {
        // Grass Hills & Red Highlands cel-shaded grass/scrub clusters
        this.drawGroundTuft(ctx, gx, gy, pal.tuftColor);
      }
    }

    // Continuous Sunset warm amber-dusk glaze over the ground plane
    if (sunsetRatio > 0.01) {
      ctx.fillStyle = `rgba(224, 92, 28, ${(sunsetRatio * 0.22).toFixed(3)})`;
      ctx.fillRect(0, groundStartY - 8, w, h - groundStartY + 12);
      if (sunsetRatio > 0.45) {
        ctx.fillStyle = `rgba(18, 8, 34, ${((sunsetRatio - 0.45) * 0.34).toFixed(3)})`;
        ctx.fillRect(0, groundStartY - 8, w, h - groundStartY + 12);
      }
    }
  }

  private drawGroundTuft(ctx: CanvasRenderingContext2D, gx: number, gy: number, color: string): void {
    ctx.fillStyle = color;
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

  private drawGroundDecals(
    ctx: CanvasRenderingContext2D,
    engine: EngineWithEnvFX,
    groundStartY: number,
    groundBandH: number,
    w: number
  ): void {
    const decals = engine.groundDecals;
    if (!decals || decals.length === 0) return;

    for (let i = 0; i < decals.length; i++) {
      const d = decals[i];
      if ((d.kind === 'blood' || d.kind === 'undead_blood') && !engine.bloodEnabled) continue;
      const sx = d.x - engine.cameraX;
      if (sx < -90 || sx > w + 90) continue;
      const sy = groundStartY + d.y * groundBandH;
      const fade = clamp(d.life / Math.max(0.1, Math.min(3.5, d.maxLife * 0.28)), 0, 1);

      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(sx, sy);

      if (d.kind === 'blood' || d.kind === 'undead_blood') {
        const sc = d.scale || 1;
        ctx.scale(sc, sc);
        const decalHex =
          d.color ||
          (d.unitType
            ? getUnitBloodColor(d.unitType)
            : d.kind === 'undead_blood'
            ? '#1d5a24'
            : '#b81d1d');
        const baseColor = hexToRgba(decalHex, 0.78);
        const highlightHex = decalHex.toLowerCase() === '#111116' ? '#2c2c38' : decalHex;
        ctx.fillStyle = baseColor;
        ctx.beginPath();
        ctx.ellipse(0, 0, 12, 4.2, 0, 0, Math.PI * 2);
        ctx.ellipse(8, 2, 5.5, 2.2, 0.2, 0, Math.PI * 2);
        ctx.ellipse(-9, -1.5, 4.8, 2, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle =
          decalHex.toLowerCase() === '#111116'
            ? 'rgba(46, 46, 60, 0.65)'
            : shiftHexColor(highlightHex, 1.28, 14);
        ctx.globalAlpha = fade * 0.68;
        ctx.beginPath();
        ctx.ellipse(-3, 1, 5, 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = fade;
      } else if (d.kind === 'scorch') {
        const r = 28 * (d.scale || 1);
        drawEllipticalGlow(
          ctx,
          0,
          0,
          r,
          r * 0.36,
          'rgba(18, 14, 12, 0.78)',
          'rgba(38, 28, 22, 0.38)',
          'rgba(20, 16, 14, 0)'
        );
      } else if (d.kind === 'crater') {
        const r = 34 * (d.scale || 1);
        ctx.fillStyle = 'rgba(22, 16, 12, 0.62)';
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(48, 36, 26, 0.72)';
        ctx.lineWidth = 2;
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + (d.id % 5) * 0.3;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.16);
          ctx.lineTo(Math.cos(a) * r * 1.12, Math.sin(a) * r * 0.39);
          ctx.stroke();
        }
      } else if (d.kind === 'arrow' || d.kind === 'fire_arrow' || d.kind === 'spear') {
        const isSpear = d.kind === 'spear';
        const len = isSpear ? 32 : 18;
        // Ground contact shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.beginPath();
        ctx.ellipse(0, 1, isSpear ? 8 : 5, 2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Embedded projectile sticking out of turf at exact impact angle!
        ctx.rotate(d.angle);
        ctx.strokeStyle = d.isGolden ? '#f0c42e' : isSpear ? '#5c3b1e' : '#181614';
        ctx.lineWidth = isSpear ? 3 : 1.9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.lineTo(3, 0);
        ctx.stroke();

        // Fletching or spear butt
        if (!isSpear) {
          ctx.strokeStyle = d.kind === 'fire_arrow' ? '#ff841a' : d.isGolden ? '#fff08a' : '#d6d2c8';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-len + 3, 0);
          ctx.lineTo(-len - 2, -3);
          ctx.moveTo(-len + 3, 0);
          ctx.lineTo(-len - 2, 3);
          ctx.stroke();
        } else {
          ctx.fillStyle = d.isGolden ? '#ffe55c' : '#c9d4de';
          ctx.beginPath();
          ctx.moveTo(1, -2.5);
          ctx.lineTo(7, 0);
          ctx.lineTo(1, 2.5);
          ctx.closePath();
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  private drawEarthquakeWaves(
    ctx: CanvasRenderingContext2D,
    engine: EngineWithEnvFX,
    groundStartY: number,
    groundBandH: number,
    w: number,
    time: number
  ): void {
    const waves = engine.earthquakeWaves;
    if (!waves || waves.length === 0) return;

    const baseY = groundStartY + groundBandH * 0.52;
    for (let wi = 0; wi < waves.length; wi++) {
      const wave = waves[wi];
      const curDist = clamp(wave.progress, 0, wave.maxDist);
      const fade = clamp(wave.life / Math.max(0.15, wave.maxLife * 0.35), 0, 1);
      if (curDist < 4 || fade <= 0.01) continue;

      const glowCol =
        wave.skin === 'ice'
          ? '#6ce6ff'
          : wave.skin === 'voltaic'
          ? '#52e8ff'
          : wave.skin === 'undead'
          ? '#7bf054'
          : '#ff8a24';

      ctx.save();
      ctx.globalAlpha = fade;

      // Jagged cracked earth fissure trailing from startX to advancing wavefront
      const steps = Math.max(3, Math.floor(curDist / 26));
      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const dist = (s / steps) * curDist;
        const wx = wave.startX + wave.dir * dist;
        const sx = wx - engine.cameraX;
        const jagY = baseY + Math.sin(s * 2.7 + wave.id) * 14;
        if (s === 0) ctx.moveTo(sx, jagY);
        else ctx.lineTo(sx, jagY);
      }
      ctx.strokeStyle = '#241811';
      ctx.lineWidth = 10;
      ctx.lineJoin = 'miter';
      ctx.stroke();

      ctx.strokeStyle = glowCol;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      // Erupting rock spikes along the fissure + violent wavefront boulders & flying dirt chunks
      const spikeCount = Math.min(18, Math.floor(curDist / 32) + 1);
      for (let k = 0; k < spikeCount; k++) {
        const dist = Math.min(curDist, (k + 0.6) * 32);
        const wx = wave.startX + wave.dir * dist;
        const sx = wx - engine.cameraX;
        if (sx < -80 || sx > w + 80) continue;
        const distFromFront = Math.max(0, curDist - dist);
        const frontBoost = clamp(1 - distFromFront / 135, 0.25, 1.35);
        const sy = baseY + Math.sin(k * 3.1 + wave.id) * 20;
        const sh = (16 + (k % 3) * 8) * frontBoost;
        const sw = 10 + (k % 2) * 5;

        ctx.fillStyle = '#473629';
        ctx.strokeStyle = '#1b130e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx - sw, sy + 5);
        ctx.lineTo(sx - sw * 0.2, sy - sh);
        ctx.lineTo(sx + sw, sy + 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Highlight facet
        ctx.fillStyle = glowCol;
        ctx.globalAlpha = fade * 0.55 * frontBoost;
        ctx.beginPath();
        ctx.moveTo(sx - sw * 0.2, sy - sh);
        ctx.lineTo(sx + sw * 0.28, sy - sh * 0.35);
        ctx.lineTo(sx - sw * 0.1, sy + 3);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = fade;
      }

      // Flying rock chunks launching upward right at the advancing wavefront!
      const headX = wave.startX + wave.dir * curDist - engine.cameraX;
      if (headX > -120 && headX < w + 120 && curDist < wave.maxDist * 0.98) {
        for (let r = 0; r < 6; r++) {
          const ph = (time * 3.6 + r * 0.19 + wave.id * 0.3) % 1;
          const rx = headX - wave.dir * ph * 45 + Math.sin(r * 4.3) * 22;
          const ry = baseY - Math.sin(ph * Math.PI) * (54 + (r % 3) * 20) + (r % 2) * 14 - 8;
          const rs = 4.5 + (r % 3) * 2.2;
          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(ph * 6 + r);
          ctx.fillStyle = r % 2 === 0 ? '#5c4838' : '#3a2c22';
          ctx.fillRect(-rs * 0.5, -rs * 0.5, rs, rs * 0.85);
          ctx.restore();
        }
      }

      ctx.restore();
    }
  }

  // FORTIFIED GARRISON BACK RAMPART + ELEVATED PARAPET + ANIMATED AUTHENTIC CASTLE ARCHIDONS (depth y = 0.05)
  private drawCastleBackRampart(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    team: Team,
    x: number,
    groundY: number,
    time: number,
    flipColors: boolean
  ): void {
    if (x < -260 || x > engine.viewportWidth + 260) return;

    const garrisoned = engine.units.filter((u) => u.team === team && u.state === 'garrisoned').length;
    const statue = team === 'player' ? engine.playerStatue : engine.enemyStatue;
    const dir = team === 'player' ? 1 : -1;
    const isAlly = flipColors ? team === 'enemy' : team === 'player';

    // Sync visible Castle Archers to Math.floor(garrisonedCount / 3) (0 when ungarrisoned!)
    const archersVisible = Math.min(6, Math.floor(garrisoned / 3));

    ctx.save();
    ctx.translate(x, groundY);

    // 1. Rear Palisade Wall & Sally-Port Arch (where newly trained units emerge at x=95!)
    ctx.save();
    ctx.scale(dir, 1);

    // Rear tall sharpened timber palisade posts
    for (let i = 0; i < 9; i++) {
      const px = -92 + i * 11;
      const postH = 114 + (i % 3) * 6;
      ctx.fillStyle = i % 2 === 0 ? '#4d351e' : '#3d2916';
      ctx.strokeStyle = '#1f140a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px - 5, -18);
      ctx.lineTo(px - 4.5, -postH + 10);
      ctx.lineTo(px, -postH);
      ctx.lineTo(px + 4.5, -postH + 10);
      ctx.lineTo(px + 5, -18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Sloped Dirt & Stone Garrison Embankment
    const embGrad = ctx.createLinearGradient(-95, -90, 26, 6);
    embGrad.addColorStop(0, '#5a432c');
    embGrad.addColorStop(0.6, '#473422');
    embGrad.addColorStop(1, '#362618');
    ctx.fillStyle = embGrad;
    ctx.strokeStyle = '#21160d';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-102, 8);
    ctx.lineTo(-96, -86);
    ctx.lineTo(-4, -84);
    ctx.lineTo(28, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Recessed Stone-and-Timber Sally-Port Archway
    ctx.fillStyle = '#16100c';
    ctx.beginPath();
    ctx.arc(-18, -32, 19, Math.PI, 0);
    ctx.lineTo(1, 4);
    ctx.lineTo(-37, 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#634a31';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(-18, -32, 20, Math.PI, 0);
    ctx.stroke();
    ctx.strokeStyle = '#24180f';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Shadowed Wooden Parapet Walkway Deck (z ~ 64..92)
    ctx.fillStyle = '#5e4024';
    ctx.strokeStyle = '#1f140a';
    ctx.lineWidth = 2;
    ctx.fillRect(-94, -84, 96, 12);
    ctx.strokeRect(-94, -84, 96, 12);
    // Support timber struts beneath walkway
    ctx.strokeStyle = '#382412';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-78, -72);
    ctx.lineTo(-78, -14);
    ctx.moveTo(-46, -72);
    ctx.lineTo(-46, -14);
    ctx.moveTo(-8, -72);
    ctx.lineTo(4, -14);
    ctx.stroke();

    // Lower deck shadow strip
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fillRect(-94, -72, 96, 7);

    // Waving Faction Banner perched on Rear Rampart
    const bannerCol = isAlly ? '#17171a' : engine.enemyColor || '#9e2020';
    this.drawWorldBanner(ctx, -78, -84, 62, time + (team === 'player' ? 0 : 1.7), bannerCol, '#f5cb2f', 1);

    ctx.restore();

    // 2. Animated Authentic Castle Archidons standing on the Elevated Wooden Parapet (z ~ 68..90)
    if (archersVisible > 0) {
      // Find nearest enemy target in castle archer range for dynamic bow aiming
      const castleWorldX = team === 'player' ? 110 : WORLD_WIDTH - 110;
      let nearestEnemyDist = 520;
      let hasTarget = false;
      for (let i = 0; i < engine.units.length; i++) {
        const eu = engine.units[i];
        if (eu.team === team || eu.state === 'dead' || eu.state === 'garrisoned' || eu.state === 'rising') continue;
        const d = Math.abs(eu.x - castleWorldX);
        if (d < 920 && (!hasTarget || d < nearestEnemyDist)) {
          nearestEnemyDist = d;
          hasTarget = true;
        }
      }

      // Compute authentic ballistic aim elevation angle (higher arc for farther enemies!)
      const aimAngle = hasTarget ? clamp(0.08 + (nearestEnemyDist / 900) * 0.42, 0.08, 0.56) : 0.14;
      const fireTimer = engine.castleFireTimer[team] || 0;
      const activeArchers = Math.min(8, Math.floor(garrisoned / 3));
      const castleFireCd = hasTarget ? Math.max(0.24, 1.9 / Math.max(1, activeArchers)) : 0.35;
      const archSkin: SkinId =
        team === 'player'
          ? engine.config.playerEquippedSkins?.archidon || 'classic'
          : engine.config.enemyUnitSkins?.archidon || engine.enemySkin || 'classic';

      for (let i = 0; i < archersVisible; i++) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const ax = -dir * (18 + col * 24 + row * 10);
        const ay = -82 + row * 12;

        // Smooth draw/hold/release-recoil bow cycle synchronized to actual castleFireTimer cooldown
        const rawPhase = (castleFireCd - fireTimer) / castleFireCd + i * 0.17;
        const cyclePhase = ((rawPhase % 1) + 1) % 1;
        const drawAmt = hasTarget
          ? cyclePhase < 0.72
            ? clamp(cyclePhase / 0.65, 0.15, 1)
            : 0.08
          : 0.22 + Math.sin(time * 2.1 + i) * 0.06;
        const recoil = hasTarget && cyclePhase >= 0.72 && cyclePhase < 0.88 ? (1 - (cyclePhase - 0.72) / 0.16) * 0.18 : 0;

        this.drawCastleArcherFigure(
          ctx,
          ax,
          ay,
          dir,
          isAlly,
          statue.castleArcherLevel,
          archSkin,
          aimAngle,
          drawAmt,
          recoil,
          time + i * 0.9
        );
      }
    }

    // 3. Garrison Count Indicator Pill
    if (garrisoned > 0) {
      ctx.fillStyle = 'rgba(18, 14, 10, 0.82)';
      ctx.strokeStyle = '#f2c53d';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-22, -162, 44, 21, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffe138';
      ctx.font = '900 14px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`🛡 ${garrisoned}`, 0, -147);
    }

    ctx.restore();
  }

  private drawCastleArcherFigure(
    ctx: CanvasRenderingContext2D,
    ax: number,
    ay: number,
    dir: 1 | -1,
    isAlly: boolean,
    castleArcherLevel: number,
    archSkin: SkinId,
    aimAngle: number,
    drawAmt: number,
    recoil: number,
    time: number
  ): void {
    const skinCfg = SKINS[archSkin] || SKINS.classic;
    const isClassicSkin = archSkin === 'classic';
    const bodyCol = isAlly ? '#0b0b0e' : '#701c1e';
    const trimCol = isClassicSkin
      ? castleArcherLevel >= 3
        ? '#ff601f'
        : castleArcherLevel >= 2
        ? '#f2c53d'
        : '#aeb7c2'
      : skinCfg.accentColor;

    ctx.save();
    ctx.translate(ax, ay);
    ctx.scale(dir * 0.84, 0.84);

    // Grounded contact shadow on wooden parapet plank
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0.5, 1.5, 13.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Quiver matching equipped Archidon skin (or classic castle upgrade tiers on Classic!)
    const quiverUrl =
      !isClassicSkin && ASSETS.skinQuivers[archSkin]
        ? ASSETS.skinQuivers[archSkin]
        : isAlly
        ? castleArcherLevel >= 3
          ? ASSETS.equip.classicQuiverT3
          : castleArcherLevel === 2
          ? ASSETS.equip.classicQuiverT2
          : castleArcherLevel === 1
          ? ASSETS.equip.classicQuiverT1
          : ASSETS.skinQuivers.classic
        : ASSETS.skinQuivers.classic;
    const quiverImg = getLoadedImage(quiverUrl);
    if (quiverImg) {
      const qH = 30;
      const qW = clamp(qH * (quiverImg.naturalWidth / Math.max(1, quiverImg.naturalHeight)), 14, 24);
      ctx.save();
      ctx.translate(-9.5, -31);
      ctx.rotate(-0.28);
      ctx.drawImage(quiverImg, -qW * 0.5, -qH * 0.55, qW, qH);
      ctx.restore();
    } else {
      ctx.fillStyle = isClassicSkin ? (isAlly ? '#aeb5be' : '#7d5022') : skinCfg.secondaryColor;
      ctx.strokeStyle = '#141414';
      ctx.lineWidth = 1.6;
      ctx.save();
      ctx.translate(-8.5, -29);
      ctx.rotate(-0.28);
      ctx.fillRect(-4.2, -12, 8.4, 22);
      ctx.strokeRect(-4.2, -12, 8.4, 22);
      ctx.restore();
    }

    // Subtle skin tunic/shoulder cloak accent behind/around torso for equipped non-classic skins
    if (!isClassicSkin) {
      ctx.fillStyle = hexToRgba(skinCfg.secondaryColor, 0.88);
      ctx.strokeStyle = hexToRgba(skinCfg.primaryColor, 0.95);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-6, -34);
      ctx.quadraticCurveTo(-11, -24, -8, -14);
      ctx.lineTo(4, -15);
      ctx.lineTo(3, -34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Bent-knee braced archer stance with grounded feet/boots kissing y = 0
    ctx.strokeStyle = bodyCol;
    ctx.fillStyle = bodyCol;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5.4;
    // Back leg
    ctx.beginPath();
    ctx.moveTo(-2, -17.5);
    ctx.lineTo(-7.2, -9.2);
    ctx.lineTo(-9.5, 0);
    ctx.stroke();
    // Front braced leg
    ctx.beginPath();
    ctx.moveTo(-1.5, -17.5);
    ctx.lineTo(4.8, -9.5);
    ctx.lineTo(7.4, 0);
    ctx.stroke();
    // Grounded boot toes
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-10.5, 0);
    ctx.lineTo(-6.2, 0);
    ctx.moveTo(6.2, 0);
    ctx.lineTo(11.0, 0);
    ctx.stroke();

    // Athletic curved spine/torso
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    ctx.moveTo(-1.8, -17.5);
    ctx.quadraticCurveTo(-0.5, -26, 0.6, -34.5);
    ctx.stroke();

    // Skin belt / baldric accent across chest
    if (!isClassicSkin || isAlly) {
      ctx.strokeStyle = isClassicSkin ? '#5d4a34' : trimCol;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-4.8, -31);
      ctx.lineTo(3.2, -19.5);
      ctx.stroke();
    }

    // Upper body aim tilt
    ctx.save();
    ctx.translate(0.6, -34.5);
    ctx.rotate(-aimAngle * 0.42 - recoil * 0.85);

    // Head
    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.arc(0.8, -9.8, 7.2, 0, Math.PI * 2);
    ctx.fill();

    // AUTHENTIC SW:L: Player Castle Archers wear horned knightly helmet (silver on Classic, skin-themed on equipped skins);
    // Enemy Castle Archers stay helmetless (with subtle skin headband accent when skinned!).
    if (isAlly) {
      const helmGrad = ctx.createLinearGradient(-8, -20, 10, -2);
      if (isClassicSkin) {
        helmGrad.addColorStop(0, '#eef3f8');
        helmGrad.addColorStop(0.55, '#b7c0ca');
        helmGrad.addColorStop(1, '#6f7882');
      } else {
        helmGrad.addColorStop(0, shiftHexColor(skinCfg.secondaryColor, 1.18, 22));
        helmGrad.addColorStop(0.55, skinCfg.secondaryColor);
        helmGrad.addColorStop(1, skinCfg.primaryColor);
      }
      ctx.fillStyle = helmGrad;
      ctx.strokeStyle = isClassicSkin ? '#1b1f24' : shiftHexColor(skinCfg.primaryColor, 0.6);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      // Iconic horned knight helmet silhouette matching castle_archidon_lv1_hd.png
      ctx.moveTo(-7.8, -5.8);
      ctx.quadraticCurveTo(-8.8, -17.5, -1.2, -19.8);
      ctx.lineTo(1.8, -23.5);
      ctx.lineTo(5.0, -17.8);
      ctx.quadraticCurveTo(9.8, -14.8, 8.8, -9.0);
      ctx.lineTo(4.8, -11.8);
      ctx.quadraticCurveTo(3.0, -7.2, 7.8, -4.4);
      ctx.lineTo(2.0, -2.4);
      ctx.quadraticCurveTo(-4.8, -3.2, -7.8, -5.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crest horn / skin rim highlight
      if (castleArcherLevel >= 2 || !isClassicSkin) {
        ctx.strokeStyle = trimCol;
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(-4.8, -16.8);
        ctx.quadraticCurveTo(1.2, -22.2, 6.0, -15.8);
        ctx.stroke();
      }
      // Subtle visor slit shadow
      ctx.fillStyle = isClassicSkin ? '#161b20' : skinCfg.accentColor;
      ctx.globalAlpha = isClassicSkin ? 0.72 : 0.85;
      ctx.fillRect(2.6, -11.2, 4.6, 1.9);
      ctx.globalAlpha = 1;
    } else if (!isClassicSkin) {
      // Enemy Archidon stays helmetless, subtle skin headband + knot tails
      ctx.strokeStyle = skinCfg.secondaryColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-6.2, -11.2);
      ctx.quadraticCurveTo(1.0, -13.0, 7.8, -10.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6.2, -11.2);
      ctx.lineTo(-11.5, -8.8 + Math.sin(time * 5.2) * 1.4);
      ctx.stroke();
    }

    // Aimed Deep Recurved Bow & Articulated Arms rotating to full aimAngle
    ctx.rotate(-aimAngle * 0.58 - recoil * 0.15);

    const bowX = 16;
    const bowY = -0.5;
    const stringPull = 4 + drawAmt * 12.5;
    const bowCol = isClassicSkin ? '#2b2016' : skinCfg.primaryColor;
    const bowAccent = isClassicSkin ? (castleArcherLevel >= 2 ? trimCol : '#4a3520') : skinCfg.accentColor;

    // Back drawing arm with proper elbow bend behind shoulder
    ctx.strokeStyle = bodyCol;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-1.0, 0.2);
    ctx.lineTo(-6.8 - drawAmt * 4.2, -3.2);
    ctx.lineTo(bowX - stringPull, bowY);
    ctx.stroke();

    // Front bow-holding arm with slight locked-shoulder natural bend
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(1.2, 0.2);
    ctx.lineTo(8.8, 0.8);
    ctx.lineTo(bowX + 0.5, bowY);
    ctx.stroke();

    // Deep recurved longbow matching archidon_full.png proportions
    ctx.strokeStyle = bowCol;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(bowX - 7.5, bowY - 22.5);
    ctx.quadraticCurveTo(bowX + 1.5, bowY - 19, bowX + 6.5, bowY - 8.5);
    ctx.quadraticCurveTo(bowX + 9.2, bowY, bowX + 6.5, bowY + 8.5);
    ctx.quadraticCurveTo(bowX + 1.5, bowY + 19, bowX - 7.5, bowY + 22.5);
    ctx.stroke();
    // Bow grip / skin inlay trim
    ctx.strokeStyle = bowAccent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bowX + 5.8, bowY - 5);
    ctx.lineTo(bowX + 7.2, bowY);
    ctx.lineTo(bowX + 5.8, bowY + 5);
    ctx.stroke();

    // Taut bowstring pulling cleanly from tips to drawing fingers
    ctx.strokeStyle = isClassicSkin ? '#dfd9cc' : hexToRgba(skinCfg.accentColor, 0.85);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bowX - 7.5, bowY - 22.5);
    ctx.lineTo(bowX - stringPull, bowY);
    ctx.lineTo(bowX - 7.5, bowY + 22.5);
    ctx.stroke();

    // Nocked Arrow (hidden briefly right after release)
    if (drawAmt > 0.12) {
      const tipX = bowX + 20 - drawAmt * 5;
      ctx.strokeStyle = '#141414';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bowX - stringPull, bowY);
      ctx.lineTo(tipX, bowY);
      ctx.stroke();

      // Fletching feathers tinted with skin/tier accent
      ctx.strokeStyle = castleArcherLevel >= 3 ? '#ff841a' : trimCol;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bowX - stringPull + 3, bowY);
      ctx.lineTo(bowX - stringPull - 1.5, bowY - 2.6);
      ctx.moveTo(bowX - stringPull + 3, bowY);
      ctx.lineTo(bowX - stringPull - 1.5, bowY + 2.6);
      ctx.stroke();

      // Arrowhead
      ctx.fillStyle = castleArcherLevel >= 3 ? '#ff7b1a' : isClassicSkin ? '#242424' : skinCfg.accentColor;
      ctx.beginPath();
      ctx.moveTo(tipX - 4, bowY - 2.6);
      ctx.lineTo(tipX + 4.5, bowY);
      ctx.lineTo(tipX - 4, bowY + 2.6);
      ctx.closePath();
      ctx.fill();

      // Lv3+ Flaming Fire-Arrow Tip!
      if (castleArcherLevel >= 3) {
        const fl = 4.6 + Math.sin(time * 22) * 1.4;
        ctx.fillStyle = 'rgba(255, 110, 18, 0.85)';
        ctx.beginPath();
        ctx.ellipse(tipX + 1, bowY - 1.5, fl * 1.25, fl * 0.72, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff16b';
        ctx.beginPath();
        ctx.arc(tipX + 1, bowY - 1, fl * 0.48, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
    ctx.restore();
  }

  // FOREGROUND CASTLE STAKES + SCULPTED GROUNDING DIRT/TURF BERM (depth y = 0.52)
  private drawCastleForegroundStakes(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    pal: BiomePalette,
    team: Team,
    x: number,
    groundY: number
  ): void {
    if (x < -240 || x > engine.viewportWidth + 240) return;
    const dir = team === 'player' ? 1 : -1;

    ctx.save();
    ctx.translate(x + dir * 22, groundY + 14);
    ctx.scale(dir, 1);

    // Sculpted earth & biome-turf berm grounding the stakes solidly into the battlefield
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(-6, 4, 72, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pal.bermDirt;
    ctx.beginPath();
    ctx.moveTo(-78, 8);
    ctx.quadraticCurveTo(-48, -16, -8, -12);
    ctx.quadraticCurveTo(32, -8, 62, 10);
    ctx.lineTo(-78, 12);
    ctx.closePath();
    ctx.fill();

    // Official Wooden Spear-Stake Garrison Barricade (castle_stakes.png)
    const img = getLoadedImage(ASSETS.battle.castleStakes);
    if (img) {
      ctx.drawImage(img, -88, -156, 176, 168);
    } else {
      ctx.strokeStyle = '#3b2410';
      ctx.lineWidth = 5;
      for (let i = 0; i < 6; i++) {
        const sy = -104 + i * 20;
        ctx.beginPath();
        ctx.moveTo(-44, sy + 20);
        ctx.lineTo(26, sy - 22);
        ctx.stroke();
      }
    }

    // Foreground turf/snow/sand lip blending across the base of the stakes so they never float!
    ctx.fillStyle = pal.bermRim;
    for (let i = -3; i <= 2; i++) {
      const tx = i * 22 - 4;
      ctx.beginPath();
      ctx.moveTo(tx - 13, 12);
      ctx.lineTo(tx - 6, 1);
      ctx.lineTo(tx, 7);
      ctx.lineTo(tx + 7, -1);
      ctx.lineTo(tx + 14, 12);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  // 4-STAGE CRYSTAL GOLD MINES (Anchored 100% Rock Base + Official gold_mine_empty.png + Zero ctx.filter!)
  private drawGoldMine(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    pal: BiomePalette,
    mine: GoldMine,
    x: number,
    y: number,
    time: number
  ): void {
    const ratio = mine.infinite ? 1 : clamp(mine.gold / Math.max(1, mine.maxGold), 0, 1);
    const stage = ratio <= 0 ? 0 : ratio <= 0.15 ? 1 : ratio <= 0.45 ? 2 : ratio <= 0.75 ? 3 : 4;

    // Pickaxe impact micro-shake when any Miner is actively mining this vein
    let isBeingMined = false;
    for (let i = 0; i < mine.minerIds.length; i++) {
      const mid = mine.minerIds[i];
      const u = engine.getUnitById(mid);
      if (u && u.state === 'mine') {
        isBeingMined = true;
        break;
      }
    }
    const strikePulse = isBeingMined ? Math.pow(Math.max(0, Math.sin(time * 13 + mine.id)), 6) : 0;
    const shakeX = strikePulse * Math.sin(time * 95 + mine.id) * 2.4;
    const shakeY = strikePulse * 1.1;

    ctx.save();
    ctx.translate(x + shakeX, y + shakeY);

    // Compact Gold Mine model (~0.72x scale for cleaner battlefield proportions)
    ctx.save();
    ctx.scale(0.72, 0.72);
    // Soft ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 48, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    const fullImg = getLoadedImage(ASSETS.battle.goldMine);
    const emptyImg = getLoadedImage(ASSETS.battle.goldMineEmpty);
    const baseW = 104;
    const baseH = 84;
    const emptyH = 69; // exact 156x103 aspect matched to 104px base rock footprint

    if (stage === 0) {
      // Completely depleted: 100% anchored empty rock base (NO ctx.filter!)
      if (emptyImg) {
        ctx.drawImage(emptyImg, -baseW * 0.5, -emptyH + 10, baseW, emptyH);
      } else {
        this.drawMineRockFallback(ctx);
      }
    } else if (fullImg) {
      if (stage === 4) {
        ctx.drawImage(fullImg, -baseW * 0.5, -baseH + 10, baseW, baseH);
      } else {
        // Progressive crystal depletion behind fixed 100%-scale anchored rock base!
        const crystalScale = stage === 3 ? 0.86 : stage === 2 ? 0.69 : 0.50;
        const cw = baseW * crystalScale;
        const ch = baseH * crystalScale;
        const sinkY = stage === 3 ? 6 : stage === 2 ? 9 : 11;
        ctx.drawImage(fullImg, -cw * 0.5, -ch + sinkY, cw, ch);
        if (emptyImg) {
          ctx.drawImage(emptyImg, -baseW * 0.5, -emptyH + 10, baseW, emptyH);
        }
      }
    } else {
      this.drawMineRockFallback(ctx);
      if (stage > 0) {
        const ch = 10 + stage * 6;
        ctx.fillStyle = '#ffd92e';
        ctx.fillRect(-16, -ch - 6, 32, ch);
      }
    }

    // Blend biome turf / snow / sand tufts cleanly across the rock base lip
    ctx.fillStyle = pal.bermRim;
    for (let tIdx = -2; tIdx <= 2; tIdx++) {
      const tx = tIdx * 18 + ((mine.id * 7 + tIdx * 5) % 5) - 2;
      ctx.beginPath();
      ctx.moveTo(tx - 8, 11);
      ctx.lineTo(tx - 3, 4);
      ctx.lineTo(tx + 1, 8);
      ctx.lineTo(tx + 5, 3);
      ctx.lineTo(tx + 9, 11);
      ctx.closePath();
      ctx.fill();
    }

    // Animated 4-point white-gold crystal sparkles scaled by remaining crystal stage
    if (stage > 0) {
      const sparkCount = stage >= 3 ? 3 : stage;
      for (let s = 0; s < sparkCount; s++) {
        const phase = (time * 1.45 + mine.id * 0.41 + s * 0.37) % 1;
        const twinkle = Math.sin(phase * Math.PI);
        if (twinkle < 0.2) continue;
        const sx = (s - 1) * 20 + Math.sin(mine.id * 3 + s * 5) * 8;
        const sy = -26 - stage * 10 + (s % 2) * 10;
        const sr = (3.5 + twinkle * 4.5) * (0.7 + stage * 0.08);
        this.drawFourPointSparkle(ctx, sx, sy, sr, twinkle);
      }
    }

    ctx.restore();

    // Gold count label
    if (!mine.infinite && ratio > 0) {
      ctx.font = '800 12px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.lineWidth = 3;
      ctx.strokeText(`${Math.round(mine.gold)}`, 0, 21);
      ctx.fillStyle = '#ffe552';
      ctx.fillText(`${Math.round(mine.gold)}`, 0, 21);
    }

    ctx.restore();
  }

  private drawMineRockFallback(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#6c7075';
    ctx.beginPath();
    ctx.ellipse(0, 2, 42, 18, 0, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
  }

  private drawFourPointSparkle(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    alpha: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.fillStyle = '#fff9d1';
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
    ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
    ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
    ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // OFFSCREEN-CACHED NORMALIZED-BBOX STATUE BUILDER (Zero per-frame ctx.filter, flush pedestal, kai/meric stone fix!)
  private getNormalizedStatue(
    model: StatueModelId,
    texture: StatueTextureId,
    isEnemyClassicTint: boolean
  ): CachedStatue | null {
    const url = getStatueAssetUrl(model, texture);
    const img = getLoadedImage(url);
    if (!img) return null;

    const cacheKey = `${model}:${texture}:${isEnemyClassicTint ? 'enemy' : 'ally'}:${url}`;
    const existing = this.statueCache.get(cacheKey);
    if (existing) return existing;

    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;
    if (srcW <= 0 || srcH <= 0) return null;

    // 1. Inspect non-transparent alpha bounding box ONCE
    const scanCanvas = document.createElement('canvas');
    scanCanvas.width = srcW;
    scanCanvas.height = srcH;
    const scanCtx = scanCanvas.getContext('2d', { willReadFrequently: true });
    if (!scanCtx) return null;
    scanCtx.drawImage(img, 0, 0);

    let minX = srcW;
    let minY = srcH;
    let maxX = -1;
    let maxY = -1;
    try {
      const data = scanCtx.getImageData(0, 0, srcW, srcH).data;
      const step = srcW > 600 ? 2 : 1;
      for (let py = 0; py < srcH; py += step) {
        const rowOff = py * srcW * 4;
        for (let px = 0; px < srcW; px += step) {
          if (data[rowOff + px * 4 + 3] > 18) {
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
          }
        }
      }
    } catch {
      minX = 0;
      minY = 0;
      maxX = srcW - 1;
      maxY = srcH - 1;
    }

    if (maxX <= minX || maxY <= minY) {
      minX = 0;
      minY = 0;
      maxX = srcW - 1;
      maxY = srcH - 1;
    }

    const cropW = Math.min(srcW - minX, maxX - minX + 2);
    const cropH = Math.min(srcH - minY, maxY - minY + 2);
    const drawH = 196;
    const drawW = drawH * (cropW / cropH);

    // 2. Render tight-cropped statue at 2x retina offscreen resolution with bottom flush at outH!
    const outH = Math.round(drawH * 2);
    const outW = Math.max(4, Math.round(drawW * 2));
    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
    if (!outCtx) return null;
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(img, minX, minY, cropW, cropH, 0, 0, outW, outH);

    // 3. Bake one-time pixel treatment if needed (ZERO per-frame ctx.filter!)
    const hasNativeVariant = Boolean(ASSETS.statueVariants[`${model}:${texture}`]);
    const needsClassicDesat = texture === 'classic' && (model === 'kai' || model === 'meric');
    const needsFallbackTint = !hasNativeVariant && texture !== 'classic';
    const needsEnemyStone = isEnemyClassicTint && texture === 'classic';

    if (needsClassicDesat || needsFallbackTint || needsEnemyStone) {
      try {
        const imgData = outCtx.getImageData(0, 0, outW, outH);
        const px = imgData.data;
        for (let i = 0; i < px.length; i += 4) {
          if (px[i + 3] < 8) continue;
          let r = px[i];
          let g = px[i + 1];
          let b = px[i + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;

          if (needsClassicDesat) {
            // Convert golden kai.png / red meric.png cleanly to classic chiseled monument stone!
            const stone = clamp(lum * 0.78 + 20, 26, 215);
            r = stone;
            g = stone * 0.99;
            b = stone * 0.96;
          }

          if (needsFallbackTint) {
            const norm = clamp(lum / 255, 0, 1);
            if (texture === 'golden') {
              r = clamp(norm * 255 * 1.18 + 26, 0, 255);
              g = clamp(norm * 204 * 1.12 + 12, 0, 255);
              b = clamp(norm * 66, 0, 255);
            } else if (texture === 'glacial') {
              r = clamp(norm * 140 + 28, 0, 255);
              g = clamp(norm * 228 + 34, 0, 255);
              b = clamp(norm * 255 + 42, 0, 255);
            } else if (texture === 'burning') {
              r = clamp(norm * 255 * 1.15 + 32, 0, 255);
              g = clamp(norm * 124 * (0.65 + norm * 0.6), 0, 255);
              b = clamp(norm * 42, 0, 255);
            }
          }

          if (needsEnemyStone) {
            r = clamp((r - 128) * 1.08 + 112, 0, 255);
            g = clamp((g - 128) * 1.08 + 110, 0, 255);
            b = clamp((b - 128) * 1.08 + 114, 0, 255);
          }

          px[i] = r;
          px[i + 1] = g;
          px[i + 2] = b;
        }
        outCtx.putImageData(imgData, 0, 0);
      } catch {
        // Ignore security errors if any
      }
    }

    const entry: CachedStatue = { canvas: outCanvas, drawW, drawH };
    this.statueCache.set(cacheKey, entry);
    return entry;
  }

  private drawStatue(
    ctx: CanvasRenderingContext2D,
    statue: StatueEntity,
    x: number,
    groundY: number,
    time: number,
    flipColors: boolean
  ): void {
    const tex = STATUE_TEXTURES[statue.texture] || STATUE_TEXTURES.classic;
    const sizeMult = 1 + statue.healthLevel * 0.08;
    const hpRatio = clamp(statue.hp / Math.max(1, statue.maxHp), 0, 1);
    const dir = statue.team === 'player' ? 1 : -1;
    const isAllyStatue = flipColors ? statue.team === 'enemy' : statue.team === 'player';
    const microTremor =
      statue.hp > 0 && hpRatio < 0.15 ? Math.sin(time * 42 + statue.x) * 1.5 : 0;
    const shakeX = (statue.hitShake > 0 ? Math.sin(time * 80) * 6 : 0) + microTremor;
    const crumble = clamp(statue.crumbleProgress, 0, 1);

    // 1. Ground Shadow & Synced Glacial / Burning / Golden Ground Aura Pulses!
    ctx.save();
    ctx.translate(x, groundY);
    ctx.scale(sizeMult, sizeMult);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
    ctx.beginPath();
    ctx.ellipse(0, 7, 58, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    if (statue.hp > 0 && statue.texture !== 'classic') {
      const pulsePhase = ((statue.auraTimer > 0 ? statue.auraTimer : time * 0.55) % 1 + 1) % 1;
      const ringR = 44 + pulsePhase * 52;
      const ringAlpha = (1 - pulsePhase) * 0.65;
      const auraCol =
        statue.texture === 'glacial'
          ? `rgba(110, 224, 255, ${ringAlpha.toFixed(3)})`
          : statue.texture === 'burning'
          ? `rgba(255, 96, 26, ${ringAlpha.toFixed(3)})`
          : `rgba(255, 224, 72, ${ringAlpha.toFixed(3)})`;
      ctx.strokeStyle = auraCol;
      ctx.lineWidth = 3.5 * (1 - pulsePhase * 0.5);
      ctx.beginPath();
      ctx.ellipse(0, 5, ringR, ringR * 0.25, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Rising ambient texture motes
      for (let m = 0; m < 5; m++) {
        const mp = (time * 0.6 + m * 0.2) % 1;
        const mx = Math.sin(mp * 6 + m * 2.1) * 46;
        const my = -mp * 145;
        ctx.fillStyle = auraCol;
        ctx.beginPath();
        ctx.arc(mx, my, 2.4 * (1 - mp * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // 2. Main Statue Body — Ground-Clipped at groundY + 12 during Collapse!
    if (crumble < 1) {
      ctx.save();
      if (crumble > 0) {
        ctx.beginPath();
        ctx.rect(x - 190 * sizeMult, groundY - 320 * sizeMult, 380 * sizeMult, 332 * sizeMult);
        ctx.clip();
      }

      const crumbleSinkY = crumble * 205 * sizeMult;
      const crumbleShake = crumble > 0 ? Math.sin(time * 68) * 5 * (1 - crumble * 0.5) : 0;
      ctx.translate(x + shakeX + crumbleShake, groundY + crumbleSinkY);
      ctx.scale(sizeMult, sizeMult);

      // Ambient Aura Halo behind Statue
      if (statue.texture !== 'classic' || statue.turretTimer > 0) {
        const glow = ctx.createRadialGradient(0, -96, 12, 0, -96, 108);
        glow.addColorStop(0, statue.turretTimer > 0 ? 'rgba(255, 52, 68, 0.52)' : tex.glowColor);
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, -96, 108, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Offscreen-Cached Normalized-BBox HD Statue Sprite (flush bottom pedestal!)
      const cached = this.getNormalizedStatue(statue.model, statue.texture, !isAllyStatue);
      const dw = cached ? cached.drawW : 112;
      const dh = cached ? cached.drawH : 196;

      ctx.save();
      ctx.scale(dir, 1);
      if (cached) {
        ctx.drawImage(cached.canvas, -dw * 0.5, -dh + 6, dw, dh);
      } else {
        this.drawStatueFallback(ctx, statue.model, tex.stoneColor);
      }

      // Full-Set Skin Cosmetics (Thematic Sash/Drape + Voltaic Coils & Crackling Rings!)
      if (statue.skinOverride && statue.skinOverride !== 'classic') {
        this.drawStatueFullSetCosmetic(ctx, statue.skinOverride, dw, dh, time);
      }

      // 4-Stage Chiseled Stone Cracks (<80%, <55%, <30%, <15%)
      if (hpRatio < 0.8) {
        this.drawStatueChiseledCracks(ctx, hpRatio, dw, dh);
      }

      // Per-Model Anchored Statue Crown (3 Visual Tiers: Lv1 Bronze, Lv2 Gold, Lv3 Jeweled Imperial + Sparkles!)
      if (statue.crownLevel > 0) {
        const anchor = STATUE_CROWN_ANCHORS[statue.model] || STATUE_CROWN_ANCHORS.classic;
        const cx = anchor.nx * dw;
        const cy = -anchor.ny * dh + 7;
        this.drawStatueCrownTier(ctx, cx, cy, anchor.tilt, anchor.scale, statue.crownLevel, time);
      }

      // Twin Statue Turret Glowing Eye Lasers!
      if (statue.turretTimer > 0 && statue.hp > 0) {
        const eyeAnchor = STATUE_EYE_ANCHORS[statue.model] || STATUE_EYE_ANCHORS.classic;
        const ex = eyeAnchor.nx * dw;
        const ey = -eyeAnchor.ny * dh + 6;
        const eyePulse = 1 + Math.sin(time * 22) * 0.22;
        for (const offset of [-4.5, 4.5]) {
          const eg = ctx.createRadialGradient(ex + offset, ey, 1, ex + offset, ey, 14 * eyePulse);
          eg.addColorStop(0, '#ffffff');
          eg.addColorStop(0.35, '#ff3044');
          eg.addColorStop(1, 'rgba(255, 24, 42, 0)');
          ctx.fillStyle = eg;
          ctx.beginPath();
          ctx.arc(ex + offset, ey, 14 * eyePulse, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();

      // Falling Pebble Trickle when HP < 35%
      if (statue.hp > 0 && hpRatio < 0.35) {
        for (let p = 0; p < 5; p++) {
          const ph = (time * 1.15 + p * 0.21) % 1;
          const px = Math.sin(p * 4.7 + statue.x) * 28 + ph * (p % 2 === 0 ? 10 : -10);
          const py = -125 + (p % 3) * 26 + ph * ph * 128;
          const ps = 2.6 + (p % 3) * 1.1;
          ctx.fillStyle = p % 2 === 0 ? '#6e6a63' : '#4a4640';
          ctx.fillRect(px, py, ps, ps);
        }
      }

      // Damage reduction golden shield dome on 50% reinforcements
      if (statue.damageReductionTimer > 0 && statue.hp > 0) {
        ctx.strokeStyle = 'rgba(255, 224, 66, 0.88)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, -90, 88, Math.PI, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }

    // 3. Collapse Dust/Stone Burst & Persistent Official statue_broken.png Rubble Pedestal!
    if (crumble > 0) {
      ctx.save();
      ctx.translate(x, groundY + 4);
      ctx.scale(sizeMult, sizeMult);

      // Persistent broken statue rubble fades in cleanly as monument collapses and stays forever!
      const rubbleAlpha = clamp((crumble - 0.18) / 0.5, 0, 1);
      if (rubbleAlpha > 0.01) {
        const brokenImg = getLoadedImage(ASSETS.battle.statueBroken);
        ctx.save();
        ctx.globalAlpha = rubbleAlpha;
        ctx.scale(dir, 1);
        if (brokenImg) {
          const rw = 122;
          const rh = rw * (brokenImg.naturalHeight / Math.max(1, brokenImg.naturalWidth));
          ctx.drawImage(brokenImg, -rw * 0.5, -rh + 10, rw, rh);
        } else {
          ctx.fillStyle = '#6c6e6b';
          ctx.beginPath();
          ctx.moveTo(-54, 6);
          ctx.lineTo(-34, -26);
          ctx.lineTo(6, -34);
          ctx.lineTo(44, -18);
          ctx.lineTo(54, 6);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Billowing collapse dust clouds & erupting stone chunks while sinking
      if (crumble < 0.98) {
        const dustStrength = Math.sin(crumble * Math.PI);
        for (let d = 0; d < 7; d++) {
          const dx = (d - 3) * 20 + Math.sin(time * 9 + d) * 8;
          const dy = -4 - ((time * 42 + d * 17) % 34);
          const dr = 14 + (d % 3) * 8;
          ctx.fillStyle = `rgba(176, 168, 156, ${(0.52 * dustStrength).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(dx, dy, dr, 0, Math.PI * 2);
          ctx.fill();
        }
        for (let c = 0; c < 6; c++) {
          const cp = (crumble * 2.5 + c * 0.18) % 1;
          const cx = (c - 2.5) * 24 + Math.cos(c * 3) * cp * 32;
          const cy = -Math.sin(cp * Math.PI) * (46 + (c % 3) * 16);
          ctx.fillStyle = '#5c5852';
          ctx.fillRect(cx - 4, cy - 4, 8, 7);
        }
      }
      ctx.restore();
    }

    // 4. Official Statue Health Bar (clamped cleanly below top HUD so it NEVER collides with training plank!)
    if (statue.hp > 0) {
      const barW = 126;
      const barH = 14;
      const barY = Math.max(106, groundY - 216 * sizeMult);
      const bx = x - barW * 0.5;

      const hpEmptyImg = getLoadedImage(ASSETS.ui.statueHpEmpty);
      const hpFullImg = getLoadedImage(ASSETS.ui.statueHpFull);

      // Outer crisp dark frame & subtle gold trim
      ctx.fillStyle = '#0d0d0f';
      ctx.fillRect(bx - 2, barY - 2, barW + 4, barH + 4);

      if (hpEmptyImg) {
        ctx.drawImage(hpEmptyImg, bx, barY, barW, barH);
      } else {
        ctx.fillStyle = '#1b1b1d';
        ctx.fillRect(bx, barY, barW, barH);
      }

      const fillW = Math.max(0, barW * hpRatio);
      if (fillW > 0.5) {
        if (!isAllyStatue && hpFullImg) {
          ctx.drawImage(hpFullImg, bx, barY, fillW, barH);
        } else {
          // Crisp matching 2-band glossy ally green bar inside the official frame
          ctx.fillStyle = isAllyStatue ? '#58e324' : '#f02424';
          ctx.fillRect(bx, barY + 2, fillW, (barH - 4) * 0.52);
          ctx.fillStyle = isAllyStatue ? '#3cb814' : '#c41414';
          ctx.fillRect(bx, barY + 2 + (barH - 4) * 0.52, fillW, (barH - 4) * 0.48);
        }
      }

      ctx.strokeStyle = '#e8bd3a';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(bx - 2, barY - 2, barW + 4, barH + 4);

      ctx.font = '800 13px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3.2;
      ctx.strokeText(`${Math.round(statue.hp)} / ${statue.maxHp}`, x, barY - 6);
      ctx.fillStyle = '#fff';
      ctx.fillText(`${Math.round(statue.hp)} / ${statue.maxHp}`, x, barY - 6);
    }
  }

  private drawStatueFullSetCosmetic(
    ctx: CanvasRenderingContext2D,
    skinId: SkinId,
    dw: number,
    dh: number,
    time: number
  ): void {
    const cfg = SKINS[skinId];
    if (!cfg) return;

    ctx.save();
    // Thematic draped sash/banner across statue torso & pedestal
    const sashTopY = -dh * 0.62;
    const sashBotY = -dh * 0.16;
    ctx.fillStyle = cfg.secondaryColor;
    ctx.strokeStyle = cfg.accentColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-dw * 0.20, sashTopY);
    ctx.quadraticCurveTo(0, sashTopY + 12, dw * 0.18, sashTopY + 22);
    ctx.lineTo(dw * 0.12, sashBotY);
    ctx.quadraticCurveTo(-4, sashBotY - 8, -dw * 0.24, sashBotY - 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hanging sash tassel beside pedestal
    ctx.fillStyle = cfg.primaryColor;
    ctx.beginPath();
    ctx.moveTo(dw * 0.06, sashBotY - 6);
    ctx.lineTo(dw * 0.18, sashBotY + 18);
    ctx.lineTo(dw * 0.10, sashBotY + 14);
    ctx.lineTo(dw * 0.02, sashBotY + 20);
    ctx.closePath();
    ctx.fill();

    // Special Voltaic Full-Set Statue: Bronze Coil Braces + Crackling Cyan Orbiting Rings!
    if (skinId === 'voltaic') {
      // Bronze metallic coil bands around pedestal and upper monument
      const coilYs = [-dh * 0.18, -dh * 0.44];
      for (let i = 0; i < coilYs.length; i++) {
        const cy = coilYs[i];
        const cw = i === 0 ? dw * 0.36 : dw * 0.22;
        ctx.strokeStyle = '#c49852';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(0, cy, cw, 7, 0, 0, Math.PI);
        ctx.stroke();
        ctx.strokeStyle = '#5c4119';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // Crackling cyan orbiting electric rings
      for (let r = 0; r < 2; r++) {
        const ry = -dh * (0.34 + r * 0.30);
        const rx = dw * (0.44 - r * 0.06);
        const tilt = (r === 0 ? 0.18 : -0.22) + Math.sin(time * 3 + r) * 0.06;
        ctx.save();
        ctx.translate(0, ry);
        ctx.rotate(tilt);
        ctx.strokeStyle = 'rgba(77, 232, 255, 0.78)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, 11, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Orbiting crackling electric orb & jagged spark arc
        const orbAng = time * (3.6 + r * 1.4) * (r === 0 ? 1 : -1);
        const ox = Math.cos(orbAng) * rx;
        const oy = Math.sin(orbAng) * 11;
        drawRadialGlow(ctx, ox, oy, 11.5, 'rgba(77, 232, 255, 0.72)', 'rgba(77, 232, 255, 0.24)', 'rgba(77, 232, 255, 0)');
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ox, oy, 3.6, 0, Math.PI * 2);
        ctx.fill();

        // Mini lightning arc jumping to statue body
        ctx.strokeStyle = '#b5f6ff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox * 0.5 + Math.sin(time * 40 + r) * 6, oy * 0.5 - 5);
        ctx.lineTo(0, 0);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  private drawStatueCrownTier(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    tilt: number,
    scale: number,
    crownLevel: number,
    time: number
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    ctx.scale(scale, scale);

    if (crownLevel === 1) {
      // Lv1: Burnished Bronze 3-point Crown
      const g = ctx.createLinearGradient(-16, -16, 16, 2);
      g.addColorStop(0, '#e3a562');
      g.addColorStop(0.5, '#b87333');
      g.addColorStop(1, '#7a491d');
      ctx.fillStyle = g;
      ctx.strokeStyle = '#3b2109';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-14, 2);
      ctx.lineTo(-16, -12);
      ctx.lineTo(-6, -5);
      ctx.lineTo(0, -16);
      ctx.lineTo(6, -5);
      ctx.lineTo(16, -12);
      ctx.lineTo(14, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (crownLevel === 2) {
      // Lv2: Gleaming Gold 5-point Royal Crown with velvet cushion
      ctx.fillStyle = '#8c1616';
      ctx.beginPath();
      ctx.ellipse(0, -5, 13, 8, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      const g = ctx.createLinearGradient(-18, -20, 18, 2);
      g.addColorStop(0, '#fff08a');
      g.addColorStop(0.45, '#f0be26');
      g.addColorStop(1, '#a8750c');
      ctx.fillStyle = g;
      ctx.strokeStyle = '#472c04';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-16, 3);
      ctx.lineTo(-19, -15);
      ctx.lineTo(-10, -7);
      ctx.lineTo(-6, -18);
      ctx.lineTo(0, -9);
      ctx.lineTo(6, -18);
      ctx.lineTo(10, -7);
      ctx.lineTo(19, -15);
      ctx.lineTo(16, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Lv3: Jeweled Imperial Crown with arched bands, ruby/sapphire/emerald & animated sparkles!
      ctx.fillStyle = '#9e1420';
      ctx.beginPath();
      ctx.ellipse(0, -7, 15, 11, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      // Imperial golden arches & orb-cross finial
      ctx.strokeStyle = '#ffe552';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-14, -4);
      ctx.quadraticCurveTo(-12, -23, 0, -23);
      ctx.quadraticCurveTo(12, -23, 14, -4);
      ctx.stroke();
      ctx.fillStyle = '#ffe552';
      ctx.beginPath();
      ctx.arc(0, -25, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffe552';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.lineTo(0, -34);
      ctx.moveTo(-3, -31);
      ctx.lineTo(3, -31);
      ctx.stroke();

      const g = ctx.createLinearGradient(-20, -22, 20, 4);
      g.addColorStop(0, '#fff9bd');
      g.addColorStop(0.45, '#ffe033');
      g.addColorStop(1, '#b8820d');
      ctx.fillStyle = g;
      ctx.strokeStyle = '#472c04';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-18, 3);
      ctx.lineTo(-21, -16);
      ctx.lineTo(-11, -8);
      ctx.lineTo(-6, -20);
      ctx.lineTo(0, -10);
      ctx.lineTo(6, -20);
      ctx.lineTo(11, -8);
      ctx.lineTo(21, -16);
      ctx.lineTo(18, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crown jewels: center Ruby, side Sapphire & Emerald
      ctx.fillStyle = '#ff2640';
      ctx.beginPath();
      ctx.arc(0, -2.5, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#29b6ff';
      ctx.beginPath();
      ctx.arc(-9.5, -2.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#33e86f';
      ctx.beginPath();
      ctx.arc(9.5, -2.5, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Animated imperial crown sparkles
      const sp1 = Math.max(0, Math.sin(time * 4.4));
      const sp2 = Math.max(0, Math.sin(time * 4.4 + 2.1));
      if (sp1 > 0.25) this.drawFourPointSparkle(ctx, -14, -18, 4.5 + sp1 * 3.5, sp1);
      if (sp2 > 0.25) this.drawFourPointSparkle(ctx, 13, -24, 4 + sp2 * 3.2, sp2);
    }

    ctx.restore();
  }

  private drawStatueChiseledCracks(
    ctx: CanvasRenderingContext2D,
    hpRatio: number,
    dw: number,
    dh: number
  ): void {
    const drawCrackPath = (pts: Array<[number, number]>, width: number) => {
      // Subtle chiseled light bevel slightly offset
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = width + 0.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px + 1.2, py + 1.2) : ctx.lineTo(px + 1.2, py + 1.2)));
      ctx.stroke();

      // Deep dark stone fracture groove
      ctx.strokeStyle = '#181412';
      ctx.lineWidth = width;
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
    };

    // Stage 1 (< 80%): Lower pedestal & base crack
    drawCrackPath(
      [
        [-dw * 0.22, -dh * 0.12],
        [-dw * 0.08, -dh * 0.24],
        [dw * 0.08, -dh * 0.19],
      ],
      2.2
    );

    // Stage 2 (< 55%): Mid-torso branching fracture
    if (hpRatio < 0.55) {
      drawCrackPath(
        [
          [dw * 0.16, -dh * 0.56],
          [-dw * 0.04, -dh * 0.44],
          [dw * 0.10, -dh * 0.34],
        ],
        2.5
      );
      drawCrackPath(
        [
          [-dw * 0.04, -dh * 0.44],
          [-dw * 0.18, -dh * 0.40],
        ],
        1.8
      );
    }

    // Stage 3 (< 30%): Upper chest/head fracture & deep pedestal split
    if (hpRatio < 0.3) {
      drawCrackPath(
        [
          [-dw * 0.14, -dh * 0.78],
          [dw * 0.02, -dh * 0.68],
          [-dw * 0.06, -dh * 0.54],
        ],
        2.8
      );
      drawCrackPath(
        [
          [dw * 0.02, -dh * 0.05],
          [dw * 0.12, -dh * 0.22],
          [dw * 0.22, -dh * 0.14],
        ],
        2.4
      );
    }

    // Stage 4 (< 15%): Severe critical spiderweb shattering across monument
    if (hpRatio < 0.15) {
      drawCrackPath(
        [
          [-dw * 0.24, -dh * 0.30],
          [0, -dh * 0.36],
          [dw * 0.20, -dh * 0.48],
        ],
        3.1
      );
      drawCrackPath(
        [
          [-dw * 0.06, -dh * 0.88],
          [dw * 0.06, -dh * 0.76],
          [dw * 0.14, -dh * 0.64],
        ],
        2.6
      );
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

  // FULL-LANE DEPTH-SLICED BARRICADES (y = 0.08..0.92!)
  private drawBarricadeSegment(
    ctx: CanvasRenderingContext2D,
    pal: BiomePalette,
    biome: BiomeId,
    x: number,
    y: number,
    segIdx: number,
    segCount: number,
    hp: number,
    maxHp: number,
    level: number,
    isCenterRock: boolean
  ): void {
    const ratio = clamp(hp / Math.max(1, maxHp), 0, 1);
    ctx.save();

    if (isCenterRock) {
      // Tournament Center Barricades: Biome-colored craggy stone wall with DISCRETE boulder shear stages!
      // Shear stage: 3 (>75% full towering peak), 2 (50..75% top boulder sheared), 1 (25..50% mid fractured), 0 (<25% low rubble wall)
      const shearStage = ratio > 0.75 ? 3 : ratio > 0.5 ? 2 : ratio > 0.25 ? 1 : 0;
      const centerWeight = 1 - Math.abs(segIdx / Math.max(1, segCount - 1) - 0.5) * 0.55;
      const baseH = (32 + shearStage * 18) * centerWeight;
      const halfW = 36 + ((segIdx * 13) % 10);
      const jitterX = Math.sin(segIdx * 2.7) * 6;

      ctx.translate(x + jitterX, y);

      // Ground contact shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
      ctx.beginPath();
      ctx.ellipse(0, 8, halfW * 1.08, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Main craggy boulder body
      const rockGrad = ctx.createLinearGradient(-halfW, -baseH, halfW, 8);
      rockGrad.addColorStop(0, pal.rockLight);
      rockGrad.addColorStop(0.52, pal.rockMid);
      rockGrad.addColorStop(1, pal.rockDark);
      ctx.fillStyle = rockGrad;
      ctx.strokeStyle = '#1a1715';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-halfW, 8);
      ctx.lineTo(-halfW * 0.84, -baseH * 0.55);
      if (shearStage >= 2) {
        ctx.lineTo(-halfW * 0.38, -baseH * 0.96);
        ctx.lineTo(halfW * 0.18, -baseH);
        ctx.lineTo(halfW * 0.76, -baseH * 0.62);
      } else {
        // Jagged flat sheared break plane!
        ctx.lineTo(-halfW * 0.45, -baseH * 0.85);
        ctx.lineTo(0, -baseH * 0.72);
        ctx.lineTo(halfW * 0.48, -baseH * 0.88);
        ctx.lineTo(halfW * 0.82, -baseH * 0.52);
      }
      ctx.lineTo(halfW, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Lit facet highlight
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-halfW * 0.36, -baseH * 0.85);
      ctx.lineTo(-halfW * 0.14, -baseH * 0.34);
      ctx.lineTo(-halfW * 0.32, 4);
      ctx.stroke();

      // Volcanic magma vein or Ice frost cap accents
      if (biome === 'volcanic') {
        ctx.strokeStyle = 'rgba(255, 112, 24, 0.65)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-10, -baseH * 0.6);
        ctx.lineTo(4, -baseH * 0.25);
        ctx.lineTo(-6, 3);
        ctx.stroke();
      } else if (biome === 'ice_hills') {
        ctx.fillStyle = 'rgba(224, 250, 255, 0.55)';
        ctx.beginPath();
        ctx.ellipse(-4, -baseH * 0.84, halfW * 0.42, 5, -0.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Fracture cracks & sheared rubble stones at base when damaged
      if (shearStage < 3) {
        ctx.strokeStyle = '#151210';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-8, -baseH * 0.72);
        ctx.lineTo(5, -baseH * 0.35);
        ctx.lineTo(-4, 2);
        ctx.stroke();

        // Fallen rubble chunks around base
        ctx.fillStyle = pal.rockDark;
        ctx.fillRect(-halfW - 7, 3, 9, 6);
        ctx.fillRect(halfW - 2, 4, 8, 5);
      }

      ctx.restore();
      return;
    }

    // Endless Deads / Stage Miner-Wall Barricade: 3 Upgrade Tiers × 3 Damage States!
    // Lv1 Timber Palisade | Lv2 Heavy Oak + Forward Iron-Tipped Stakes | Lv3 Iron-Plated Battlement
    // Damage state: 0 (>66% intact), 1 (33..66% splintered), 2 (<33% heavily breached/leaning)
    const dmgState = ratio > 0.66 ? 0 : ratio > 0.33 ? 1 : 2;
    const lean = dmgState === 2 ? ((segIdx % 3) - 1) * 0.16 : dmgState === 1 ? ((segIdx % 2) * 2 - 1) * 0.05 : 0;
    const isBrokenPost = dmgState === 2 && segIdx % 3 === 1;
    const postH = isBrokenPost ? 28 : level >= 3 ? 58 : level === 2 ? 52 : 46;

    ctx.translate(x, y);

    // Base shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
    ctx.beginPath();
    ctx.ellipse(2, 6, 22, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(lean);

    // Forward angled defensive stakes (Lv2 oak+stakes & Lv3 iron spikes!)
    if (level >= 2 && !(dmgState === 2 && segIdx % 2 === 0)) {
      ctx.strokeStyle = level >= 3 ? '#4c545e' : '#573a1e';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(4, -6);
      ctx.lineTo(28, -24);
      ctx.stroke();
      // Iron spear tip on stakes
      ctx.fillStyle = level >= 3 ? '#dce4ec' : '#9ca5b0';
      ctx.beginPath();
      ctx.moveTo(25, -26);
      ctx.lineTo(35, -29);
      ctx.lineTo(29, -20);
      ctx.closePath();
      ctx.fill();
    }

    // Main vertical timber / oak / iron-plated wall posts (2 posts per depth segment)
    const bodyCol = level >= 3 ? '#5f6975' : level === 2 ? '#6e4d2b' : '#8a5b2e';
    const shadeCol = level >= 3 ? '#3f4752' : level === 2 ? '#4d331a' : '#633e1c';
    ctx.strokeStyle = '#1b130b';
    ctx.lineWidth = 2.2;

    for (let p = -1; p <= 0; p++) {
      const px = p * 11 + 5;
      ctx.fillStyle = p === -1 ? shadeCol : bodyCol;
      ctx.beginPath();
      ctx.moveTo(px - 6, 7);
      ctx.lineTo(px - 5.5, -postH + 10);
      if (isBrokenPost) {
        ctx.lineTo(px - 1, -postH + 4);
        ctx.lineTo(px + 2, -postH + 11);
        ctx.lineTo(px + 5.5, -postH + 6);
      } else if (level >= 3) {
        // Crenellated iron battlement top
        ctx.lineTo(px - 5.5, -postH);
        ctx.lineTo(px + 5.5, -postH);
      } else {
        ctx.lineTo(px, -postH);
      }
      ctx.lineTo(px + 5.5, -postH + 10);
      ctx.lineTo(px + 6, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Horizontal reinforcement cross-plank / riveted steel brace
    ctx.fillStyle = level >= 3 ? '#7c8794' : '#57391c';
    ctx.fillRect(-10, -postH * 0.56, 22, 8);
    ctx.strokeRect(-10, -postH * 0.56, 22, 8);
    if (level >= 3) {
      ctx.fillStyle = '#d4dde6';
      ctx.beginPath();
      ctx.arc(-6, -postH * 0.56 + 4, 1.5, 0, Math.PI * 2);
      ctx.arc(8, -postH * 0.56 + 4, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Splinter cracks in damaged states
    if (dmgState >= 1) {
      ctx.strokeStyle = '#170f08';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-4, -postH * 0.72);
      ctx.lineTo(4, -postH * 0.44);
      ctx.lineTo(-2, -10);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawBarricadeHpBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    barY: number,
    hp: number,
    maxHp: number,
    isCenterRock: boolean
  ): void {
    const ratio = clamp(hp / Math.max(1, maxHp), 0, 1);
    const bw = isCenterRock ? 88 : 68;
    const bh = 8;
    ctx.save();
    ctx.fillStyle = '#101012';
    ctx.fillRect(x - bw * 0.5 - 1.5, barY - 1.5, bw + 3, bh + 3);
    ctx.fillStyle = isCenterRock ? '#f2b830' : '#58e324';
    ctx.fillRect(x - bw * 0.5, barY, bw * ratio, bh);
    ctx.strokeStyle = '#d9b23a';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x - bw * 0.5 - 1.5, barY - 1.5, bw + 3, bh + 3);
    ctx.restore();
  }

  private drawScrapPickup(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    time: number,
    id: number,
    kind: string = 'scrap'
  ): void {
    const bob = kind === 'scrap' ? 0 : Math.sin(time * 5 + id * 1.4) * 3.5;
    const glint = 0.65 + Math.sin(time * 6 + id * 1.7) * 0.35;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 4, kind === 'scrap' ? 9 : 12, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, bob);
    if (kind === 'gold_chest') {
      drawRadialGlow(ctx, 0, -4, 22, 'rgba(255, 220, 72, 0.55)', 'rgba(255, 175, 20, 0.2)', 'rgba(255, 175, 20, 0)');
      ctx.fillStyle = '#754614';
      ctx.strokeStyle = '#2d1804';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-10, -11, 20, 13);
      ctx.strokeRect(-10, -11, 20, 13);
      ctx.fillStyle = '#f2c138';
      ctx.fillRect(-10, -6, 20, 2.6);
      ctx.fillRect(-2.5, -8, 5, 5);
    } else if (kind === 'heal_orb') {
      drawRadialGlow(ctx, 0, -6, 22, 'rgba(98, 255, 152, 0.6)', 'rgba(54, 220, 118, 0.22)', 'rgba(54, 220, 118, 0)');
      ctx.fillStyle = '#4ef088';
      ctx.strokeStyle = '#144d26';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, -6, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-1.5, -10.5, 3, 9);
      ctx.fillRect(-4.5, -7.5, 9, 3);
    } else if (kind === 'rage_scroll') {
      drawRadialGlow(ctx, 0, -6, 22, 'rgba(255, 98, 52, 0.58)', 'rgba(255, 62, 24, 0.2)', 'rgba(255, 62, 24, 0)');
      ctx.fillStyle = '#f0dbb0';
      ctx.strokeStyle = '#5c280c';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-8, -11, 16, 11);
      ctx.strokeRect(-8, -11, 16, 11);
      ctx.fillStyle = '#e02d1d';
      ctx.fillRect(-2, -9, 4, 7);
      ctx.fillRect(-9, -12.5, 18, 2.5);
      ctx.fillRect(-9, -1, 18, 2.5);
    } else if (kind === 'relic_gem') {
      drawRadialGlow(ctx, 0, -8, 26, 'rgba(195, 128, 255, 0.72)', 'rgba(140, 76, 245, 0.25)', 'rgba(140, 76, 245, 0)');
      ctx.fillStyle = '#c47dff';
      ctx.strokeStyle = '#331052';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -17);
      ctx.lineTo(8.5, -8);
      ctx.lineTo(0, 1);
      ctx.lineTo(-8.5, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(3.5, -8);
      ctx.lineTo(0, -6);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'magikill_spark') {
      drawRadialGlow(ctx, 0, -7, 25, 'rgba(140, 215, 255, 0.7)', 'rgba(175, 105, 255, 0.25)', 'rgba(140, 70, 255, 0)');
      ctx.fillStyle = '#e8c4ff';
      ctx.strokeStyle = '#3d1566';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, -7, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-2, -9, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#d9a432';
      ctx.strokeStyle = '#422a06';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-7, 2);
      ctx.lineTo(-5, -5);
      ctx.lineTo(4, -6);
      ctx.lineTo(8, 1);
      ctx.lineTo(2, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = `rgba(255, 248, 175, ${glint.toFixed(3)})`;
      ctx.fillRect(-3, -3, 5, 2.2);
    }
    ctx.restore();
  }

  // UPGRADED ENDLESS DEADS MAGIKILL GRAVE EASTER EGG BESIDE PLAYER STATUE!
  private drawMagikillGrave(ctx: CanvasRenderingContext2D, x: number, y: number, night: number): void {
    const staffImg = getLoadedImage(ASSETS.equip.magikillStaff);
    const hatImg = getLoadedImage(ASSETS.equip.magikillHat);
    const extraEquip = ASSETS.equip as Record<string, string | undefined>;
    const bonesImg = extraEquip.deadBones ? getLoadedImage(extraEquip.deadBones) : null;
    const moundImg = getLoadedImage(ASSETS.equip.riserMound);

    const drawAspectImg = (
      img: HTMLImageElement,
      cx: number,
      cy: number,
      targetH: number,
      rot: number
    ) => {
      const dw = targetH * (img.naturalWidth / Math.max(1, img.naturalHeight));
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.drawImage(img, -dw * 0.5, -targetH * 0.5, dw, targetH);
      ctx.restore();
    };

    ctx.save();
    ctx.translate(x, y);

    // Ground contact shadow + subtle cold-moss ambient patch
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 4.5, 36, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (night <= 1) {
      // Night 1: Fallen robed Magikill corpse + draped hood/sleeves + aspect-correct staff & hat
      const robeGrad = ctx.createLinearGradient(-24, -10, 14, 6);
      robeGrad.addColorStop(0, '#111118');
      robeGrad.addColorStop(0.55, '#1d1f29');
      robeGrad.addColorStop(1, '#121218');
      ctx.fillStyle = robeGrad;
      ctx.strokeStyle = '#09090d';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-28, 3);
      ctx.quadraticCurveTo(-22, -5.5, -10, -7.2);
      ctx.quadraticCurveTo(2, -9.8, 12, -5.4);
      ctx.quadraticCurveTo(16, -3.5, 17.5, 2.5);
      ctx.quadraticCurveTo(4, 6.2, -10, 5.2);
      ctx.quadraticCurveTo(-22, 5.5, -28, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Layered drapery fold lines + weathered gold hem trim
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-19, -2.5);
      ctx.quadraticCurveTo(-4, -5.2, 10, -1.8);
      ctx.moveTo(-15, 1.8);
      ctx.quadraticCurveTo(0, -0.5, 12, 2.2);
      ctx.stroke();

      ctx.strokeStyle = '#b9932c';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-24, 3.2);
      ctx.quadraticCurveTo(-6, 4.8, 14, 2.6);
      ctx.stroke();

      // Outstretched dark forearm resting toward the fallen staff
      ctx.strokeStyle = '#121216';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(9, -3.5);
      ctx.quadraticCurveTo(12, 1.8, 6, 5.2);
      ctx.stroke();

      // Fallen head & dark collar fold
      ctx.fillStyle = '#0e0e13';
      ctx.beginPath();
      ctx.arc(20.5, -2.5, 6.4, 0, Math.PI * 2);
      ctx.fill();

      // Official Magikill Staff lying beside the fallen hand (natural aspect ratio!)
      if (staffImg) {
        drawAspectImg(staffImg, -1, 5.8, 52, 1.46);
      } else {
        ctx.strokeStyle = '#5c3c1e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-24, 7);
        ctx.lineTo(22, 4);
        ctx.stroke();
      }

      // Tilted official Magikill Hat resting beside head (natural aspect ratio!)
      if (hatImg) {
        drawAspectImg(hatImg, 31, -4.5, 25, 0.72);
      }
    } else if (night === 2) {
      // Night 2: Decayed Magikill skeleton + tattered robe scraps + official Magikill Staff
      ctx.fillStyle = '#1c1f26';
      ctx.strokeStyle = '#0c0d11';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-25, 3.5);
      ctx.quadraticCurveTo(-14, -4.5, -1, -2.5);
      ctx.quadraticCurveTo(10, -4.2, 16, 2.8);
      ctx.quadraticCurveTo(4, 6.2, -11, 5.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(185, 147, 44, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-20, 3.4);
      ctx.quadraticCurveTo(-5, 4.8, 12, 2.9);
      ctx.stroke();

      if (bonesImg) {
        drawAspectImg(bonesImg, 0, -1, 22, 0.05);
      } else {
        // Articulated weathered bone silhouette (femurs, pelvis, spine, ribs, skull + jaw)
        ctx.strokeStyle = '#d6cfb9';
        ctx.fillStyle = '#dfd9c4';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        // Scattered lower leg bones
        ctx.moveTo(-24, 2.4);
        ctx.lineTo(-14, 0.8);
        ctx.moveTo(-21, 4.2);
        ctx.lineTo(-11, 2.4);
        // Pelvis + spine
        ctx.moveTo(-12, 1.4);
        ctx.lineTo(13, -1.2);
        ctx.stroke();
        // Pelvis crest
        ctx.beginPath();
        ctx.ellipse(-11.5, 1.4, 3.8, 2.2, 0.25, 0, Math.PI * 2);
        ctx.fill();
        // Curved ribcage arcs
        ctx.lineWidth = 1.8;
        for (let r = 0; r < 4; r++) {
          const rx = -5 + r * 3.6;
          ctx.beginPath();
          ctx.moveTo(rx, -0.4);
          ctx.quadraticCurveTo(rx - 0.8, -5.6, rx + 1.8, -4.4);
          ctx.moveTo(rx, -0.4);
          ctx.quadraticCurveTo(rx - 0.5, 3.6, rx + 1.8, 2.6);
          ctx.stroke();
        }
        // Arm bone reaching beside staff
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(7, -1.5);
        ctx.lineTo(4, 3.8);
        ctx.lineTo(-2, 5.2);
        ctx.stroke();
        // Cranium + mandible jaw
        ctx.beginPath();
        ctx.arc(19.5, -2.5, 5.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(16.2, 0.8, 5.4, 3.2);
        ctx.fillStyle = '#181a1f';
        ctx.beginPath();
        ctx.arc(18.0, -3.2, 1.45, 0, Math.PI * 2);
        ctx.arc(21.8, -2.4, 1.45, 0, Math.PI * 2);
        ctx.fill();
      }

      // Official Magikill Staff resting across decayed skeleton
      if (staffImg) {
        drawAspectImg(staffImg, -2, 4.8, 52, 1.49);
      }
      // Tilted hat resting near skull base
      if (hatImg) {
        drawAspectImg(hatImg, 29.5, -4, 23, 0.85);
      }
    } else {
      // Night 3+: Layered soil mound (with subtle riser mound texture) + weathered arched stone headstone + planted staff + hat!
      // Rear headstone base
      const stoneGrad = ctx.createLinearGradient(-16, -40, 16, 4);
      stoneGrad.addColorStop(0, '#7c858c');
      stoneGrad.addColorStop(0.55, '#596166');
      stoneGrad.addColorStop(1, '#394045');
      ctx.fillStyle = stoneGrad;
      ctx.strokeStyle = '#191e21';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, -22, 15.5, Math.PI, 0);
      ctx.lineTo(16.5, 4);
      ctx.lineTo(-16.5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner bevel highlight rim
      ctx.strokeStyle = 'rgba(220, 232, 238, 0.24)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, -22, 13.0, Math.PI * 1.05, Math.PI * 1.88);
      ctx.stroke();

      // Subtle weathered crack & engraved arcane rune
      ctx.strokeStyle = 'rgba(22, 27, 30, 0.72)';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(0, -27);
      ctx.lineTo(0, -10);
      ctx.moveTo(-6.2, -21);
      ctx.lineTo(6.2, -21);
      ctx.stroke();
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-11, -30);
      ctx.lineTo(-7.5, -24.5);
      ctx.lineTo(-9.2, -20.5);
      ctx.stroke();

      // Moss accents clinging to bottom edge of headstone
      ctx.fillStyle = 'rgba(54, 88, 56, 0.68)';
      ctx.beginPath();
      ctx.ellipse(-9.5, -1.2, 5.5, 3.0, -0.1, 0, Math.PI * 2);
      ctx.ellipse(8.2, -0.8, 4.8, 2.5, 0.15, 0, Math.PI * 2);
      ctx.fill();

      // Planted official Magikill Staff anchored solidly into the soil beside headstone
      if (staffImg) {
        drawAspectImg(staffImg, 23.5, -19.5, 56, 0.12);
      } else {
        ctx.strokeStyle = '#5c3c1e';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(21, 5);
        ctx.lineTo(26, -45);
        ctx.stroke();
      }

      // Layered freshly heaped grave soil mound in front of headstone base
      if (moundImg) {
        ctx.save();
        ctx.globalAlpha = 0.88;
        const mw = 60;
        const mh = mw * (moundImg.naturalHeight / Math.max(1, moundImg.naturalWidth));
        ctx.drawImage(moundImg, -mw * 0.5 + 1, 7 - mh, mw, mh);
        ctx.restore();
      } else {
        const dirtGrad = ctx.createLinearGradient(0, -7, 0, 7);
        dirtGrad.addColorStop(0, '#4f3a2a');
        dirtGrad.addColorStop(1, '#291e16');
        ctx.fillStyle = dirtGrad;
        ctx.strokeStyle = '#1b140e';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-28, 6);
        ctx.quadraticCurveTo(-18, -5.5, -2, -4.5);
        ctx.quadraticCurveTo(16, -7.5, 29, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Small earth clods/pebbles around mound rim
      ctx.fillStyle = '#33261c';
      for (const [px, py, pr] of [[-21, 5, 2.4], [-8, 3.5, 1.9], [7, 4.2, 2.2], [19, 5.2, 2.6]]) {
        ctx.beginPath();
        ctx.ellipse(px, py, pr * 1.25, pr * 0.8, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Official Magikill Hat perched cleanly atop the arched tombstone (natural aspect ratio!)
      if (hatImg) {
        drawAspectImg(hatImg, -1, -43.5, 30, -0.07);
      } else {
        ctx.fillStyle = '#d4aa1e';
        ctx.beginPath();
        ctx.moveTo(-12, -33);
        ctx.lineTo(0, -52);
        ctx.lineTo(12, -33);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawBowAimPreview(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    u: BattleUnit,
    groundStartY: number,
    groundBandH: number
  ): void {
    const launch = engine.computeArchidonLaunch(u);
    const { startX, startZ, vx, vz } = launch;
    const baseScreenY = groundStartY + u.y * groundBandH;
    const ux = u.x - engine.cameraX;

    ctx.save();
    let lastPx = startX - engine.cameraX;
    let lastPy = baseScreenY - startZ;
    for (let i = 1; i <= 14; i++) {
      const tStep = i * 0.055;
      const px = startX + vx * tStep - engine.cameraX;
      const pz = startZ + vz * tStep - 0.5 * 480 * tStep * tStep;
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

    ctx.globalAlpha = 0.88;
    ctx.strokeStyle = '#ffe842';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lastPx, lastPy, 7, 0, Math.PI * 2);
    ctx.stroke();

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
    groundBandH: number,
    time: number
  ): void {
    const extraEquip = ASSETS.equip as Record<string, string | undefined>;
    const toxicGlobUrl = extraEquip.toxicFleshGlob || '/assets/units/eq_toxic_flesh_glob.png';
    const toxicGlobImg = getLoadedImage(toxicGlobUrl);

    for (const p of engine.projectiles) {
      if (p.kind === 'turret_laser') {
        // Twin Statue Turret Eye Lasers converging onto target!
        const statue = p.team === 'player' ? engine.playerStatue : engine.enemyStatue;
        const sizeMult = 1 + statue.healthLevel * 0.08;
        const eyeAnchor = STATUE_EYE_ANCHORS[statue.model] || STATUE_EYE_ANCHORS.classic;
        const cached = this.getNormalizedStatue(statue.model, statue.texture, statue.team === 'enemy');
        const dw = (cached ? cached.drawW : 112) * sizeMult;
        const dh = (cached ? cached.drawH : 196) * sizeMult;
        const dir = statue.team === 'player' ? 1 : -1;
        const statScreenX = statue.x - engine.cameraX;
        const statGroundY = groundStartY + groundBandH * 0.48;
        const sx = statScreenX + dir * eyeAnchor.nx * dw;
        const sy = statGroundY - eyeAnchor.ny * dh + 6 * sizeMult;
        const tx = p.vx - engine.cameraX;
        const ty = groundStartY + p.vy * groundBandH - p.vz;

        ctx.save();
        const beamAlpha = clamp((p.life ?? 0.22) / 0.22, 0.25, 1);
        ctx.globalAlpha = beamAlpha;
        // Twin red laser beams from statue eyes converging onto target!
        for (const eyeOff of [-4.5 * sizeMult, 4.5 * sizeMult]) {
          ctx.strokeStyle = 'rgba(255, 24, 42, 0.45)';
          ctx.lineWidth = 9.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sx + eyeOff, sy);
          ctx.lineTo(tx, ty);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255, 32, 48, 0.96)';
          ctx.lineWidth = 4.6;
          ctx.beginPath();
          ctx.moveTo(sx + eyeOff, sy);
          ctx.lineTo(tx, ty);
          ctx.stroke();

          ctx.strokeStyle = '#ffe5e8';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sx + eyeOff, sy);
          ctx.lineTo(tx, ty);
          ctx.stroke();
        }
        // Fiery laser impact bloom
        const impact = ctx.createRadialGradient(tx, ty, 2, tx, ty, 18);
        impact.addColorStop(0, '#ffffff');
        impact.addColorStop(0.4, '#ff3044');
        impact.addColorStop(1, 'rgba(255, 30, 50, 0)');
        ctx.fillStyle = impact;
        ctx.beginPath();
        ctx.arc(tx, ty, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      const px = p.x - engine.cameraX;
      if (px < -100 || px > engine.viewportWidth + 100) continue;
      const py = groundStartY + p.y * groundBandH - p.z;
      const angle = Math.atan2(-p.vz, p.vx);

      const isGoldenGlowArrow =
        (p.kind === 'arrow' || p.kind === 'fire_arrow') &&
        Boolean(p.isCastleArrow || p.isArrowRain || p.shooterId === -2);

      if (p.trail && p.trail.length > 1) {
        if (p.kind === 'toxic_glob') {
          // Dripping green poison trail droplets falling beneath the hurled flesh chunk
          ctx.fillStyle = 'rgba(104, 212, 42, 0.72)';
          for (let idx = 0; idx < p.trail.length; idx += 1) {
            const pt = p.trail[idx];
            const ratio = idx / p.trail.length;
            const tx = pt.x - engine.cameraX;
            const dripFall = (1 - ratio) * 9 + Math.sin(time * 16 + idx * 1.9 + p.id) * 2.2;
            const ty = groundStartY + p.y * groundBandH - pt.z + dripFall;
            const dr = Math.max(1.2, 3.2 * ratio);
            ctx.globalAlpha = 0.25 + ratio * 0.58;
            ctx.beginPath();
            ctx.ellipse(tx, ty, dr * 0.85, dr * 1.35, 0.15, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        } else if (isGoldenGlowArrow) {
          // Golden luminous glow trail (zero shadowBlur, zero p.trail.map allocations!)
          const trail = p.trail;
          const tLen = trail.length;
          if (tLen > 0) {
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            const buildTrailPath = () => {
              ctx.beginPath();
              for (let i = 0; i < tLen; i++) {
                const tx = trail[i].x - engine.cameraX;
                const ty = groundStartY + p.y * groundBandH - trail[i].z;
                if (i === 0) ctx.moveTo(tx, ty);
                else ctx.lineTo(tx, ty);
              }
              ctx.lineTo(px, py);
            };

            // Outer warm golden bloom
            ctx.strokeStyle = 'rgba(255, 192, 24, 0.22)';
            ctx.lineWidth = 7.4;
            buildTrailPath();
            ctx.stroke();

            // Mid radiant gold ribbon
            ctx.strokeStyle = 'rgba(255, 224, 72, 0.56)';
            ctx.lineWidth = 3.4;
            buildTrailPath();
            ctx.stroke();

            // Inner bright white-gold core streak (last 6 points)
            const startCore = Math.max(0, tLen - 5);
            ctx.strokeStyle = 'rgba(255, 252, 214, 0.92)';
            ctx.lineWidth = 1.35;
            ctx.beginPath();
            for (let i = startCore; i < tLen; i++) {
              const tx = trail[i].x - engine.cameraX;
              const ty = groundStartY + p.y * groundBandH - trail[i].z;
              if (i === startCore) ctx.moveTo(tx, ty);
              else ctx.lineTo(tx, ty);
            }
            ctx.lineTo(px, py);
            ctx.stroke();

            // Shimmering gold motes batched into one fill path
            ctx.fillStyle = 'rgba(255, 242, 150, 0.72)';
            ctx.beginPath();
            for (let i = 1; i < tLen; i += 2) {
              const tx = trail[i].x - engine.cameraX;
              const ty = groundStartY + p.y * groundBandH - trail[i].z + Math.sin(time * 20 + i * 2.7 + p.id) * 2.4;
              const r = 1.0 + (i / tLen) * 1.25;
              ctx.moveTo(tx + r, ty);
              ctx.arc(tx, ty, r, 0, Math.PI * 2);
            }
            ctx.fill();
          }
        } else {
          ctx.lineCap = 'round';
          ctx.strokeStyle =
            p.kind === 'fire_arrow'
              ? 'rgba(255, 130, 20, 0.62)'
              : p.skin === 'ice'
              ? 'rgba(155, 232, 255, 0.52)'
              : p.skin === 'voltaic'
              ? 'rgba(92, 226, 255, 0.55)'
              : 'rgba(255, 255, 255, 0.30)';
          ctx.lineWidth = p.kind === 'spear' ? 2.8 : p.kind === 'fire_arrow' ? 2.2 : 1.5;
          ctx.beginPath();
          for (let idx = 0; idx < p.trail.length; idx++) {
            const pt = p.trail[idx];
            const tx = pt.x - engine.cameraX;
            const ty = groundStartY + p.y * groundBandH - pt.z;
            if (idx === 0) ctx.moveTo(tx, ty);
            else ctx.lineTo(tx, ty);
          }
          ctx.lineTo(px, py);
          ctx.stroke();
        }
      }

      ctx.save();
      ctx.translate(px, py);
      if (p.kind === 'toxic_glob') {
        // Rotating rotting toxic flesh chunk sprite + live dripping green poison droplets
        const spin = time * 6.8 * Math.sign(p.vx || 1) + p.id * 1.7;
        ctx.save();
        ctx.rotate(spin);
        if (toxicGlobImg) {
          const baseSize = 20;
          const aspect = toxicGlobImg.naturalWidth / Math.max(1, toxicGlobImg.naturalHeight);
          const gw = aspect >= 1 ? baseSize : baseSize * aspect;
          const gh = aspect >= 1 ? baseSize / Math.max(0.1, aspect) : baseSize;
          ctx.drawImage(toxicGlobImg, -gw * 0.5, -gh * 0.5, gw, gh);
        } else {
          // Irregular rotting flesh chunk fallback (NO plain smooth neon circle!)
          ctx.fillStyle = '#4e3c2a';
          ctx.strokeStyle = '#232814';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-7.5, -2.5);
          ctx.lineTo(-3.2, -7.2);
          ctx.lineTo(3.8, -6.0);
          ctx.lineTo(8.0, -0.8);
          ctx.lineTo(5.6, 5.8);
          ctx.lineTo(-1.8, 7.0);
          ctx.lineTo(-6.8, 3.8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Toxic green slime veins & rotting patches
          ctx.fillStyle = '#5eb32d';
          ctx.beginPath();
          ctx.ellipse(-2.0, -1.5, 3.2, 2.2, -0.4, 0, Math.PI * 2);
          ctx.ellipse(3.0, 2.2, 2.6, 1.8, 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Hanging poison droplets dripping downward in world space
        for (let d = 0; d < 2; d++) {
          const dp = (time * 5.2 + d * 0.5 + p.id * 0.37) % 1;
          ctx.fillStyle = `rgba(116, 224, 48, ${(0.88 * (1 - dp * 0.7)).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(
            (d === 0 ? -3.2 : 2.8) - Math.sign(p.vx || 1) * dp * 3,
            5 + dp * 9,
            1.6,
            2.5,
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      } else if (p.kind === 'spear') {
        ctx.rotate(angle);
        const spearUrl =
          p.shooterType === 'golden_spearton'
            ? ASSETS.equip.goldSpeartonSpear
            : ASSETS.skinSpSpears[p.skin] || ASSETS.equip.speartonSpear;
        const projSpearImg = getLoadedImage(spearUrl);
        if (projSpearImg) {
          this.drawAspectSpear(ctx, projSpearImg, 56, 28);
        } else {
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
        }
      } else {
        ctx.rotate(angle);
        const isGoldenArrow = isGoldenGlowArrow || p.shooterType === 'golden_archidon';
        const isFire = p.kind === 'fire_arrow';
        const isIce = p.skin === 'ice';
        const isVoltaic = p.skin === 'voltaic';

        if (isGoldenGlowArrow) {
          drawRadialGlow(ctx, 2, 0, 14, 'rgba(255, 224, 96, 0.52)', 'rgba(255, 196, 28, 0.22)', 'rgba(255, 196, 28, 0)');
        } else if (isFire) {
          drawRadialGlow(ctx, 10, 0, 11, 'rgba(255, 180, 60, 0.5)', 'rgba(255, 96, 20, 0.2)', 'rgba(255, 80, 10, 0)');
        }

        // 1. Dual swept-back feather fletching at tail (-19 to -11)
        const featherFill = isGoldenArrow
          ? '#fff0a6'
          : isIce
          ? '#cef6ff'
          : isVoltaic
          ? '#9ef2ff'
          : isFire
          ? '#ffd180'
          : '#ece5d6';
        const featherEdge = isGoldenArrow ? '#b8860b' : '#2a2118';
        ctx.fillStyle = featherFill;
        ctx.strokeStyle = featherEdge;
        ctx.lineWidth = 0.85;
        // Upper vane
        ctx.beginPath();
        ctx.moveTo(-10.5, -0.7);
        ctx.lineTo(-15.5, -4.4);
        ctx.lineTo(-19.2, -3.6);
        ctx.lineTo(-16.8, -0.7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Lower vane
        ctx.beginPath();
        ctx.moveTo(-10.5, 0.7);
        ctx.lineTo(-15.5, 4.4);
        ctx.lineTo(-19.2, 3.6);
        ctx.lineTo(-16.8, 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 2. Slender wooden / gilded arrow shaft (-17.5 to +9)
        const shaftBase = isGoldenArrow ? '#d4a017' : isIce ? '#5aa3c2' : '#4a321c';
        const shaftHighlight = isGoldenArrow ? '#fff2a8' : isIce ? '#d4f6ff' : '#8d6741';
        ctx.lineCap = 'butt';
        ctx.strokeStyle = '#1b140d';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-17.5, 0);
        ctx.lineTo(9.2, 0);
        ctx.stroke();

        ctx.strokeStyle = shaftBase;
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(-17.2, 0);
        ctx.lineTo(9.0, 0);
        ctx.stroke();

        // Top specular edge along shaft
        ctx.strokeStyle = shaftHighlight;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(-16.5, -0.45);
        ctx.lineTo(8.5, -0.45);
        ctx.stroke();

        // Sinew/gold nock & fletching binding wraps
        ctx.strokeStyle = isGoldenArrow ? '#ffe566' : '#231810';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-17.2, -1.1);
        ctx.lineTo(-17.2, 1.1);
        ctx.moveTo(-10.5, -1.1);
        ctx.lineTo(-10.5, 1.1);
        ctx.moveTo(7.4, -1.2);
        ctx.lineTo(7.4, 1.2);
        ctx.stroke();

        // 3. Two-tone forged steel / gilded barbed broadhead arrowhead (+7.5 to +17.5)
        const headLight = isGoldenArrow ? '#fff099' : isIce ? '#e4fbff' : isVoltaic ? '#c4fbff' : '#eef3f8';
        const headDark = isGoldenArrow ? '#c99312' : isIce ? '#66c4e6' : isVoltaic ? '#33b8e6' : '#7b8794';
        // Upper lit facet
        ctx.fillStyle = headLight;
        ctx.beginPath();
        ctx.moveTo(17.5, 0);
        ctx.lineTo(7.0, -3.7);
        ctx.lineTo(9.2, 0);
        ctx.closePath();
        ctx.fill();
        // Lower shaded facet
        ctx.fillStyle = headDark;
        ctx.beginPath();
        ctx.moveTo(17.5, 0);
        ctx.lineTo(9.2, 0);
        ctx.lineTo(7.0, 3.7);
        ctx.closePath();
        ctx.fill();
        // Crisp forged outline
        ctx.strokeStyle = '#181a1f';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(17.5, 0);
        ctx.lineTo(7.0, -3.7);
        ctx.lineTo(9.2, 0);
        ctx.lineTo(7.0, 3.7);
        ctx.closePath();
        ctx.stroke();

        // 4. Layered flickering flame wrap for fire_arrow
        if (isFire) {
          const flick = Math.sin(time * 28 + p.id * 1.9) * 1.3;
          ctx.fillStyle = 'rgba(255, 78, 12, 0.88)';
          ctx.beginPath();
          ctx.moveTo(16.8, 0);
          ctx.quadraticCurveTo(11, -5.8 - flick * 0.4, 3.2 - flick, -2.2);
          ctx.quadraticCurveTo(5.8, 0, 3.2 + flick, 2.2);
          ctx.quadraticCurveTo(11, 5.8 + flick * 0.4, 16.8, 0);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = 'rgba(255, 226, 78, 0.94)';
          ctx.beginPath();
          ctx.moveTo(15.2, 0);
          ctx.quadraticCurveTo(10.8, -2.8, 6.2, 0);
          ctx.quadraticCurveTo(10.8, 2.8, 15.2, 0);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  private drawAspectSpear(
    ctx: CanvasRenderingContext2D,
    spearImg: HTMLImageElement,
    spearLen: number,
    tipOffset: number
  ): void {
    // eq_spearton_spear.png (39x420) is oriented vertically with tip at top (y=0).
    // Rotating +PI/2 maps top -> +X (aim direction) while preserving exact natural aspect ratio.
    const natW = Math.max(1, spearImg.naturalWidth);
    const natH = Math.max(1, spearImg.naturalHeight);
    const drawW = spearLen * (natW / natH);
    ctx.save();
    ctx.rotate(Math.PI * 0.5);
    ctx.drawImage(spearImg, -drawW * 0.5, -tipOffset, drawW, spearLen);
    ctx.restore();
  }

  private drawParticles(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    groundStartY: number,
    groundBandH: number
  ): void {
    if (engine.particles.length === 0) return;
    ctx.save();
    for (let i = 0; i < engine.particles.length; i++) {
      const p = engine.particles[i];
      if (p.kind === 'blood' && !engine.bloodEnabled) continue;
      const px = p.x - engine.cameraX;
      if (px < -120 || px > engine.viewportWidth + 120) continue;
      const py = groundStartY + p.y * groundBandH - p.z;
      ctx.globalAlpha = clamp(p.alpha, 0, 1);

      if (p.kind === 'ring') {
        const progress = 1 - p.life / Math.max(0.01, p.maxLife);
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
      } else if (p.kind === 'blood') {
        const screenVy = -p.vz + p.vy * groundBandH;
        const speed = Math.hypot(p.vx, screenVy);
        if (speed > 26 && p.z > 1) {
          const ang = Math.atan2(screenVy, p.vx);
          const stretch = clamp(1 + speed / 115, 1.15, 2.85);
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(ang);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * stretch, p.size * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(px, py, p.size * 1.15, p.size * 0.78, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (p.kind === 'spark') {
        const screenVy = -p.vz + p.vy * groundBandH;
        const speed = Math.hypot(p.vx, screenVy);
        const ang = speed > 10 ? Math.atan2(screenVy, p.vx) : 0;
        const streakLen = clamp(p.size * 2.2 + speed * 0.045, p.size * 1.8, 18);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.4, p.size * 0.72);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-streakLen, 0);
        ctx.lineTo(streakLen * 0.35, 0);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(0.8, p.size * 0.32);
        ctx.beginPath();
        ctx.moveTo(-streakLen * 0.45, 0);
        ctx.lineTo(streakLen * 0.32, 0);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // OVERHAULED FINAL BOSS QTE CINEMATIC (Full Articulated drawStickmanUnit Spearton + Choreographed Boss + Localized UI_TEXT!)
  private getOrCreateQteSpearton(engine: GameEngine): BattleUnit {
    if (!this.qteSpeartonUnit) {
      this.qteSpeartonUnit = {
        id: -999,
        type: 'spearton',
        team: 'player',
        skin: engine.config.playerEquippedSkins?.spearton || 'classic',
        x: 0,
        y: 0.5,
        vx: 0,
        vy: 0,
        facing: 1,
        hp: 800,
        maxHp: 800,
        damage: 40,
        attackRange: 60,
        attackCooldown: 1,
        attackTimer: 0,
        moveSpeed: 220,
        sizeScale: 1.08,
        state: 'move',
        animTime: 0,
        attackAnimProgress: 0,
        attackDealtHit: false,
        attackVariant: 0,
        assignedMineId: null,
        goldCarried: 0,
        goldCapacity: 0,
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
        weaponTier: Math.max(2, engine.config.playerUpgrades?.speartonSpear ?? 3),
        armorTier: Math.max(2, engine.config.playerUpgrades?.speartonHelmet ?? 3),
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
    }
    this.qteSpeartonUnit.skin = engine.config.playerEquippedSkins?.spearton || 'classic';
    this.qteSpeartonUnit.weaponTier = Math.max(2, engine.config.playerUpgrades?.speartonSpear ?? 3);
    this.qteSpeartonUnit.armorTier = Math.max(2, engine.config.playerUpgrades?.speartonHelmet ?? 3);
    return this.qteSpeartonUnit;
  }

  private drawFinalBossQTE(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    w: number,
    h: number,
    groundY: number,
    time: number,
    flipColors: boolean
  ): void {
    const q = engine.finalBossQTE;
    const lang = saveManager.data.language;
    const pct = clamp(q.taps / Math.max(1, q.requiredTaps), 0, 1);
    const bx = q.bossX - engine.cameraX;
    const sx = q.speartonX - engine.cameraX;

    // Dramatic dark cinematic vignette
    const vig = ctx.createRadialGradient(bx - 60, groundY - 100, 90, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(0, 0, 0, 0.58)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // 1. CHOREOGRAPHED FINAL BOSS — final_boss.png (775x657) ALREADY faces LEFT! Do NOT scale(-1, 1)!
    const bossImg = getLoadedImage(ASSETS.battle.finalBoss);
    const bossH = 265;
    const bossW = bossImg ? bossH * (bossImg.naturalWidth / Math.max(1, bossImg.naturalHeight)) : 312;
    const footPivotX = bossW * 0.428;
    const footPivotY = bossH * 0.947;
    // Measured directly from final_boss.png pixel coordinates relative to feet pivot
    const eyeLocalX = bossW * 0.105 - footPivotX;
    const eyeLocalY = bossH * 0.312 - footPivotY;
    const shLocalX = bossW * 0.235 - footPivotX;
    const shLocalY = bossH * 0.320 - footPivotY;

    const toScreen = (
      lx: number,
      ly: number,
      ox: number,
      oy: number,
      rot: number,
      scX = 1,
      scY = 1
    ): [number, number] => {
      const sxv = lx * scX;
      const syv = ly * scY;
      const c = Math.cos(rot);
      const s = Math.sin(rot);
      return [ox + sxv * c - syv * s, oy + sxv * s + syv * c];
    };

    const drawBossSprite = (clipCorpse: boolean) => {
      ctx.save();
      if (clipCorpse) {
        // Clip cleanly behind Boss's back leg/foot (x <= 0.60w) so dropped corpse stays on turf behind him
        ctx.beginPath();
        ctx.moveTo(-footPivotX - 8, -footPivotY - 8);
        ctx.lineTo(bossW * 0.585 - footPivotX, -footPivotY - 8);
        ctx.lineTo(bossW * 0.585 - footPivotX, bossH * 0.64 - footPivotY);
        ctx.lineTo(bossW * 0.605 - footPivotX, bossH * 0.73 - footPivotY);
        ctx.lineTo(bossW * 0.60 - footPivotX, bossH - footPivotY + 8);
        ctx.lineTo(-footPivotX - 8, bossH - footPivotY + 8);
        ctx.closePath();
        ctx.clip();
      }
      if (bossImg) {
        ctx.drawImage(bossImg, -footPivotX, -footPivotY, bossW, bossH);
      } else {
        this.drawQteBossFallback(ctx, bossH);
      }
      ctx.restore();
    };

    const drawDroppedCorpse = (cx: number, cy: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#0f0d0c';
      ctx.strokeStyle = '#050404';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Limp black stickman corpse dropped flat behind the Boss's heels
      ctx.beginPath();
      ctx.arc(48, -8, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(-24, -4);
      ctx.quadraticCurveTo(8, -10, 38, -7);
      // Limp splayed leg & trailing arm
      ctx.moveTo(-24, -4);
      ctx.lineTo(-56, -2);
      ctx.moveTo(-18, -5);
      ctx.lineTo(-42, -13);
      ctx.moveTo(26, -7);
      ctx.lineTo(14, 0);
      ctx.stroke();
      ctx.restore();
    };

    const hero = this.getOrCreateQteSpearton(engine);
    hero.animTime = time;
    hero.facing = 1;
    const spearImg = getLoadedImage(ASSETS.equip.speartonSpear);

    // Boss ground shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
    ctx.beginPath();
    ctx.ellipse(bx - 16, groundY + 10, 126, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (q.phase === 'charge') {
      // Kneeling & panting heavily, naturally facing LEFT toward charging Hero Spearton!
      const pant = Math.sin(time * 8.5);
      const bossOx = bx;
      const bossOy = groundY + 6;
      const bossRot = -0.06 + pant * 0.025;
      const bossScX = 1.02 - pant * 0.018;
      const bossScY = 0.88 + pant * 0.025;
      const [eyeScreenX, eyeScreenY] = toScreen(eyeLocalX, eyeLocalY, bossOx, bossOy, bossRot, bossScX, bossScY);

      ctx.save();
      ctx.translate(bossOx, bossOy);
      ctx.rotate(bossRot);
      ctx.scale(bossScX, bossScY);
      drawBossSprite(false);
      ctx.restore();

      // Panting wounded breath puffs drifting left from skull jaw
      ctx.save();
      for (let s = 0; s < 3; s++) {
        const sp = (time * 1.45 + s * 0.33) % 1;
        ctx.fillStyle = `rgba(218, 196, 178, ${(0.36 * (1 - sp)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(eyeScreenX - 18 - sp * 36, eyeScreenY + 26 - sp * 18, 7 + sp * 12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Charging Hero Spearton
      hero.hasSpear = true;
      hero.state = 'move';
      hero.attackAnimProgress = 0;
      hero.jumpZ = 0;
      hero.isBlocking = false;
      drawStickmanUnit(ctx, hero, sx, groundY, time, flipColors, engine.bloodEnabled);
    } else if (q.phase === 'grabbed') {
      const isLaughing = q.timer < 1.1;
      const laughBob = isLaughing ? Math.sin(time * 26) * 4.5 : 0;
      const laughRot = isLaughing ? 0.03 + Math.sin(time * 18) * 0.035 : 0.02 * Math.sin(time * 9);
      const strainShake = Math.sin(time * 50) * (1.6 + pct * 4.4);
      const bossOx = bx + strainShake * 0.45;
      const bossOy = groundY + 4 + laughBob * 0.55;
      const [eyeScreenX, eyeScreenY] = toScreen(eyeLocalX, eyeLocalY, bossOx, bossOy, laughRot);
      const [shScreenX, shScreenY] = toScreen(shLocalX, shLocalY, bossOx, bossOy, laughRot);

      // Dropped corpse slumped flat on ground behind Boss's feet
      drawDroppedCorpse(bx + 106, groundY + 6);

      // Boss standing tall, roaring/laughing & holding Hero (corpse clipped off sprite)
      ctx.save();
      ctx.translate(bossOx, bossOy);
      ctx.rotate(laughRot);
      drawBossSprite(true);
      ctx.restore();

      // Relaxed empty back arm dropped behind hip after releasing corpse
      ctx.save();
      ctx.strokeStyle = '#090707';
      ctx.lineWidth = 17;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bossOx + 16, bossOy - 118);
      ctx.quadraticCurveTo(bossOx + 34, bossOy - 74, bossOx + 42, bossOy - 34);
      ctx.stroke();
      ctx.restore();

      // Glowing furious Boss eye socket target
      ctx.save();
      const eyeGlow = ctx.createRadialGradient(
        eyeScreenX,
        eyeScreenY,
        2,
        eyeScreenX,
        eyeScreenY,
        22 + pct * 11 + (isLaughing ? 4 : 0)
      );
      eyeGlow.addColorStop(0, '#fff48f');
      eyeGlow.addColorStop(0.45, '#ff3a18');
      eyeGlow.addColorStop(1, 'rgba(255, 36, 10, 0)');
      ctx.fillStyle = eyeGlow;
      ctx.beginPath();
      ctx.arc(eyeScreenX, eyeScreenY, 22 + pct * 11 + (isLaughing ? 4 : 0), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Boss's fist hoisted to the LEFT of the skull, facing Hero toward eye socket
      const fistX = bx - 178 + pct * 28 + strainShake * 0.55;
      const fistY = groundY - 142 - Math.sin(time * 7) * 5 + laughBob * 0.65;

      // Back segment: muscular articulated grabbing arm from shoulder to clenched wrist
      this.drawQteBossArm(ctx, shScreenX, shScreenY, fistX, fistY, pct);

      // Articulated Hero Spearton hoisted in Boss's fist (faces RIGHT toward eye!)
      hero.hasSpear = false; // Official aspect-correct spear drawn separately aimed directly at eye!
      hero.state = 'attack';
      hero.attackAnimProgress = 0.25 + pct * 0.34;
      hero.jumpZ = 0;
      ctx.save();
      ctx.translate(fistX - 4, fistY + 34);
      ctx.rotate(-0.14 + pct * 0.22 + Math.sin(time * 32) * 0.04);
      drawStickmanUnit(ctx, hero, 0, 0, time, flipColors, engine.bloodEnabled);
      ctx.restore();

      // Front pass: Boss palm thumb & 4 curved clenched fingers wrapping OVER Hero's waist
      this.drawQteBossClenchedHand(ctx, fistX, fistY, Math.atan2(fistY - shScreenY, fistX - shScreenX));

      // Official aspect-ratio-preserved eq_spearton_spear.png straining toward Boss's eye!
      const spStartX = fistX + 10;
      const spStartY = fistY - 10;
      const thrustX = spStartX + (eyeScreenX - spStartX) * (0.38 + pct * 0.60);
      const thrustY = spStartY + (eyeScreenY - spStartY) * (0.38 + pct * 0.60);
      const spAngle = Math.atan2(eyeScreenY - spStartY, eyeScreenX - spStartX);

      ctx.save();
      ctx.translate(thrustX, thrustY);
      ctx.rotate(spAngle);
      if (spearImg) {
        this.drawAspectSpear(ctx, spearImg, 112, 16);
      } else {
        ctx.strokeStyle = '#6e4722';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-92, 0);
        ctx.lineTo(6, 0);
        ctx.stroke();
        ctx.fillStyle = '#ffe552';
        ctx.beginPath();
        ctx.moveTo(4, -5);
        ctx.lineTo(18, 0);
        ctx.lineTo(4, 5);
        ctx.closePath();
        ctx.fill();
      }
      if (pct > 0.15) {
        ctx.fillStyle = '#fff06b';
        ctx.beginPath();
        ctx.arc(14, Math.sin(time * 55) * 3.5, 3 + pct * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else {
      // 'finish' (2.0s in GameEngine.ts:3568):
      // 0.00..0.42s: Spear plunges into eye + blinding blast + Boss recoils
      // 0.42..0.85s: Hero leaps back empty-handed; Boss grabs lodged spear & PULLS IT OUT of eye!
      // 0.85..1.60s: Spear tumbles to turf beside Hero; Boss TOPPLES FORWARD face-first (LEFT / CCW)!
      // 1.18..2.00s: Hero reclaims fallen spear & raises gleaming vertical spear in triumph!
      const jamT = clamp(q.timer / 0.42, 0, 1);
      const reachT = clamp((q.timer - 0.42) / 0.16, 0, 1);
      const pullT = clamp((q.timer - 0.58) / 0.27, 0, 1);
      const dropT = clamp((q.timer - 0.85) / 0.33, 0, 1);
      const fallT = clamp((q.timer - 0.85) / 0.72, 0, 1);
      const fallEase = fallT * fallT;

      const recoilShake =
        q.timer < 0.85 ? Math.sin(time * 42) * (q.timer < 0.42 ? 4.5 : 3.2) : 0;
      const recoilPush = q.timer < 0.42 ? Math.sin(jamT * Math.PI) * 14 : 0;
      // LEFT-facing Boss topples FORWARD (face-first LEFT) -> NEGATIVE (counter-clockwise) angle!
      const bossRot =
        q.timer < 0.85
          ? (q.timer < 0.42 ? Math.sin(jamT * Math.PI) * 0.08 : 0.03 * Math.sin(time * 24))
          : -fallEase * (Math.PI * 0.46);
      const bossOx = bx + recoilPush + recoilShake * 0.5 - fallEase * 24;
      const bossOy = groundY + 6 + fallEase * 10;

      const [eyeScreenX, eyeScreenY] = toScreen(eyeLocalX, eyeLocalY, bossOx, bossOy, bossRot);
      const [shScreenX, shScreenY] = toScreen(shLocalX, shLocalY, bossOx, bossOy, bossRot);

      // Dropped corpse lies on ground behind Boss throughout finish
      drawDroppedCorpse(bx + 106, groundY + 6);

      // Draw Boss (unflipped, naturally LEFT-facing)
      ctx.save();
      ctx.translate(bossOx, bossOy);
      ctx.rotate(bossRot);
      drawBossSprite(true);
      ctx.restore();

      // Relaxed back arm behind hip
      if (fallT < 0.9) {
        ctx.save();
        ctx.strokeStyle = '#090707';
        ctx.lineWidth = 17;
        ctx.lineCap = 'round';
        const [hipX, hipY] = toScreen(18, -116, bossOx, bossOy, bossRot);
        const [hangX, hangY] = toScreen(42, -36, bossOx, bossOy, bossRot);
        ctx.beginPath();
        ctx.moveTo(hipX, hipY);
        ctx.lineTo(hangX, hangY);
        ctx.stroke();
        ctx.restore();
      }

      // Compute Boss grabbing arm hand position across finish phases:
      // 0..0.42: releases Hero; 0.42..0.58: reaches UP to eye spear; 0.58..0.85: yanks spear out; 0.85..1.6: drops limp forward
      const spearBaseAngle = -0.34;
      const eyePullDist = pullT * 68;
      const spearEyeGripX = eyeScreenX - Math.cos(spearBaseAngle) * (36 + eyePullDist);
      const spearEyeGripY = eyeScreenY - Math.sin(spearBaseAngle) * (36 + eyePullDist);
      let armHandX = bx - 170;
      let armHandY = groundY - 120;
      if (q.timer < 0.42) {
        armHandX = bx - 165 - jamT * 10;
        armHandY = groundY - 140 + jamT * 18;
      } else if (q.timer < 0.58) {
        armHandX = bx - 175 + (spearEyeGripX - (bx - 175)) * reachT;
        armHandY = groundY - 122 + (spearEyeGripY - (groundY - 122)) * reachT;
      } else if (q.timer < 0.85) {
        armHandX = spearEyeGripX;
        armHandY = spearEyeGripY;
      } else {
        const [fallHandX, fallHandY] = toScreen(eyeLocalX - 42, eyeLocalY + 56, bossOx, bossOy, bossRot);
        armHandX = spearEyeGripX + (fallHandX - spearEyeGripX) * clamp(dropT * 1.5, 0, 1);
        armHandY = spearEyeGripY + (fallHandY - spearEyeGripY) * clamp(dropT * 1.5, 0, 1);
      }

      // Draw Boss's articulated arm reaching to pull out the spear (behind Hero when Hero leaps)
      this.drawQteBossArm(ctx, shScreenX, shScreenY, armHandX, armHandY, 1 - fallT * 0.6);

      // Blinding eye-impact flash & shockwave during initial stab (0..0.60s)
      if (q.timer < 0.62) {
        const flashA = clamp(1 - q.timer / 0.62, 0, 1);
        const blast = ctx.createRadialGradient(eyeScreenX, eyeScreenY, 6, eyeScreenX, eyeScreenY, 132 * (1 - flashA * 0.25));
        blast.addColorStop(0, `rgba(255, 255, 235, ${flashA.toFixed(3)})`);
        blast.addColorStop(0.35, `rgba(255, 112, 28, ${(flashA * 0.85).toFixed(3)})`);
        blast.addColorStop(1, 'rgba(255, 30, 10, 0)');
        ctx.fillStyle = blast;
        ctx.beginPath();
        ctx.arc(eyeScreenX, eyeScreenY, 136, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(255, 236, 145, ${flashA.toFixed(3)})`;
        ctx.lineWidth = 5 * flashA;
        ctx.beginPath();
        ctx.arc(eyeScreenX, eyeScreenY, 22 + jamT * 115, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Eye wound blood/spark spray while Boss pulls spear out (0.58..1.05s)
      if (engine.bloodEnabled && q.timer >= 0.56 && q.timer <= 1.15) {
        const spA = clamp(1 - (q.timer - 0.56) / 0.59, 0, 1);
        ctx.fillStyle = `rgba(195, 24, 24, ${(spA * 0.85).toFixed(3)})`;
        for (let b = 0; b < 6; b++) {
          const bt = (q.timer - 0.56) * (3.2 + (b % 3) * 0.8);
          const bxP = eyeScreenX - Math.cos(spearBaseAngle + (b - 2.5) * 0.16) * (14 + bt * 58);
          const byP = eyeScreenY - Math.sin(spearBaseAngle + (b - 2.5) * 0.16) * (14 + bt * 42) + bt * bt * 24;
          ctx.beginPath();
          ctx.arc(bxP, byP, 2.8 + (b % 2) * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Billowing dust impact cloud when Boss slams face-first onto the battlefield (LEFT of feet!)
      if (fallT > 0.72) {
        const dustT = clamp((fallT - 0.72) / 0.28, 0, 1);
        for (let d = 0; d < 9; d++) {
          const dx = bx - 55 - d * 24 + Math.sin(d * 3) * 16;
          const dy = groundY + 4 - dustT * (18 + (d % 3) * 14);
          ctx.fillStyle = `rgba(172, 154, 136, ${(0.54 * (1 - dustT * 0.35)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(dx, dy, 16 + dustT * 24, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Spear lifecycle: lodged in eye (0..0.58) -> pulled out (0.58..0.85) -> tumbles to ground (0.85..1.18) -> rests (1.18..1.32) -> reclaimed by Hero (1.32..2.00)!
      const fallenSpearX = bx - 220;
      const fallenSpearY = groundY - 4;
      if (spearImg && q.timer < 1.32) {
        ctx.save();
        if (q.timer < 0.85) {
          const tipX = eyeScreenX - Math.cos(spearBaseAngle) * eyePullDist;
          const tipY = eyeScreenY - Math.sin(spearBaseAngle) * eyePullDist;
          ctx.translate(tipX, tipY);
          ctx.rotate(spearBaseAngle);
          this.drawAspectSpear(ctx, spearImg, 112, 16);
        } else if (q.timer < 1.18) {
          const releaseX = eyeScreenX - Math.cos(spearBaseAngle) * 68;
          const releaseY = eyeScreenY - Math.sin(spearBaseAngle) * 68;
          const arcBounce = Math.sin(dropT * Math.PI) * 32;
          const curX = releaseX + (fallenSpearX - releaseX) * dropT;
          const curY = releaseY + (fallenSpearY - releaseY) * dropT - arcBounce;
          ctx.translate(curX, curY);
          ctx.rotate(spearBaseAngle + dropT * (Math.PI * 1.12));
          this.drawAspectSpear(ctx, spearImg, 110, 56);
        } else {
          // Fallen gleaming spear resting on turf waiting for Hero to reclaim
          ctx.translate(fallenSpearX, fallenSpearY);
          ctx.rotate(-0.08);
          this.drawAspectSpear(ctx, spearImg, 110, 56);
        }
        ctx.restore();
      }

      // Re-draw Boss clenched hand OVER spear shaft while pulling it out of eye
      if (q.timer >= 0.54 && q.timer < 0.86) {
        this.drawQteBossClenchedHand(ctx, armHandX, armHandY, Math.atan2(armHandY - shScreenY, armHandX - shScreenX));
      }

      // Hero Spearton choreography across 0..2.0s finish
      if (q.timer < 0.42) {
        const spX = bx - 168 + jamT * 26;
        const spY = groundY - 144 - jamT * 14;
        hero.hasSpear = false; // Spear already plunging into eye!
        hero.state = 'attack';
        hero.attackAnimProgress = 0.65;
        hero.jumpZ = 0;
        drawStickmanUnit(ctx, hero, spX, spY + 34, time, flipColors, engine.bloodEnabled);
      } else if (q.timer < 0.88) {
        // Backflip leap off Boss, landing empty-handed on battlefield left of fallen Boss
        const landT = clamp((q.timer - 0.42) / 0.46, 0, 1);
        const landX = bx - 142 - landT * 108;
        const arcZ = Math.sin(landT * Math.PI) * 112;
        hero.hasSpear = false;
        hero.state = 'leap';
        hero.jumpZ = arcZ;
        hero.attackAnimProgress = 0;
        drawStickmanUnit(ctx, hero, landX, groundY, time, flipColors, engine.bloodEnabled);
      } else if (q.timer < 1.32) {
        // Steps over & reaches down to reclaim fallen spear
        const grabT = clamp((q.timer - 1.02) / 0.30, 0, 1);
        const heroX = bx - 250 + grabT * 28;
        hero.hasSpear = false;
        hero.state = grabT > 0.05 ? 'move' : 'idle';
        hero.jumpZ = 0;
        hero.attackAnimProgress = 0;
        ctx.save();
        ctx.translate(heroX, groundY);
        ctx.rotate(Math.sin(grabT * Math.PI) * 0.16);
        drawStickmanUnit(ctx, hero, 0, 0, time, flipColors, engine.bloodEnabled);
        ctx.restore();
      } else {
        // Triumph! Hero raises the reclaimed vertical eq_spearton_spear.png skyward!
        const heroX = bx - 222;
        hero.hasSpear = false; // Draw dedicated raised gleaming official spear overhead!
        hero.state = 'idle';
        hero.jumpZ = 0;
        hero.attackAnimProgress = 0;
        drawStickmanUnit(ctx, hero, heroX, groundY, time, flipColors, engine.bloodEnabled);

        ctx.save();
        ctx.translate(heroX + 12, groundY - 56);
        ctx.rotate(-Math.PI * 0.46);
        if (spearImg) {
          this.drawAspectSpear(ctx, spearImg, 112, 88);
        }
        // Victory golden star gleam at spear tip!
        this.drawFourPointSparkle(ctx, 88, 0, 11 + Math.sin(time * 12) * 3.2, 0.96);
        ctx.restore();
      }
    }

    // 3. WIDESCREEN CINEMA LETTERBOX BARS & LOCALIZED UI_TEXT SUBTITLES
    ctx.fillStyle = 'rgba(0, 0, 0, 0.84)';
    ctx.fillRect(0, 0, w, 54);
    ctx.fillRect(0, h - 88, w, 88);

    // Subtle gold hairline cinema border
    ctx.fillStyle = 'rgba(242, 197, 61, 0.45)';
    ctx.fillRect(0, 53, w, 1.5);
    ctx.fillRect(0, h - 88, w, 1.5);

    // Localized dialogue subtitle driven by UI_TEXT!
    const subtitle =
      q.phase === 'charge'
        ? t(UI_TEXT.qteIWillEndThis, lang)
        : q.phase === 'grabbed'
        ? q.timer < 1.1
          ? t(UI_TEXT.qtePuny, lang)
          : t(UI_TEXT.qteTapPrompt, lang)
        : t(UI_TEXT.qteThisEndsNow, lang);

    ctx.fillStyle = q.phase === 'grabbed' && q.timer < 1.1 ? '#ff4a36' : '#ffe552';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4.2;
    ctx.lineJoin = 'round';
    ctx.font = '900 25px "Cinzel", "Noto Sans TC", serif';
    ctx.textAlign = 'center';
    ctx.strokeText(subtitle, w * 0.5, h - 38);
    ctx.fillText(subtitle, w * 0.5, h - 38);

    // Interactive QTE struggle bar & pulsing localized Tap Prompt!
    if (q.phase === 'grabbed') {
      const bw = Math.min(320, w * 0.72);
      const bxBar = w * 0.5 - bw * 0.5;
      const byBar = h - 128;
      ctx.fillStyle = 'rgba(20, 10, 8, 0.92)';
      ctx.fillRect(bxBar, byBar, bw, 22);
      const fillGrad = ctx.createLinearGradient(bxBar, byBar, bxBar + bw, byBar);
      fillGrad.addColorStop(0, '#ff3824');
      fillGrad.addColorStop(1, '#ffbb24');
      ctx.fillStyle = fillGrad;
      ctx.fillRect(bxBar + 2, byBar + 2, (bw - 4) * pct, 18);
      ctx.strokeStyle = '#ffe138';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(bxBar, byBar, bw, 22);

      const pulse = 1 + Math.sin(q.timer * 18) * 0.11;
      const promptText = t(UI_TEXT.qteTapPrompt, lang);
      ctx.save();
      ctx.translate(w * 0.5, h * 0.30);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#ff3824';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.5;
      ctx.lineJoin = 'round';
      ctx.font = '900 32px "Cinzel", "Noto Sans TC", sans-serif';
      ctx.strokeText(promptText, 0, 0);
      ctx.fillText(promptText, 0, 0);
      ctx.restore();
    }
  }

  private drawQteBossArm(
    ctx: CanvasRenderingContext2D,
    shX: number,
    shY: number,
    handX: number,
    handY: number,
    tension: number
  ): void {
    const dx = handX - shX;
    const dy = handY - shY;
    const upper = 68;
    const fore = 68;
    const dist = clamp(Math.hypot(dx, dy), 16, upper + fore - 2);
    const baseAngle = Math.atan2(dy, dx);
    const cosA = clamp((upper * upper + dist * dist - fore * fore) / (2 * upper * dist), -1, 1);
    const bend = Math.acos(cosA);
    // Drop elbow downward for heavy menacing grip
    const elbowAngle = baseAngle - bend * (dx >= 0 ? 1 : -1);
    const elbowX = shX + Math.cos(elbowAngle) * upper;
    const elbowY = shY + Math.sin(elbowAngle) * upper;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Shoulder deltoid silhouette
    ctx.fillStyle = '#120e0d';
    ctx.beginPath();
    ctx.arc(shX, shY, 17, 0, Math.PI * 2);
    ctx.fill();
    // Outer dark silhouette
    ctx.strokeStyle = '#090707';
    ctx.lineWidth = 28;
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo(elbowX, elbowY);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    // Inner charcoal muscle volume
    ctx.strokeStyle = '#1e1816';
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo(elbowX, elbowY);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    // Subtle rim highlight along upper forearm
    ctx.strokeStyle = `rgba(110, 92, 82, ${(0.30 + tension * 0.16).toFixed(3)})`;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(shX - 2, shY - 5);
    ctx.lineTo(elbowX, elbowY - 5);
    ctx.lineTo(handX, handY - 5);
    ctx.stroke();
    // Wrist/palm base behind target
    ctx.fillStyle = '#1a1413';
    ctx.strokeStyle = '#090707';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(handX + 2, handY + 1, 15, 13, baseAngle, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawQteBossClenchedHand(
    ctx: CanvasRenderingContext2D,
    handX: number,
    handY: number,
    armAngle: number
  ): void {
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(armAngle * 0.15);
    ctx.fillStyle = '#201917';
    ctx.strokeStyle = '#0a0707';
    ctx.lineWidth = 2.2;
    // 4 curved clenched knuckles gripping cleanly over waist / spear shaft
    for (let f = 0; f < 4; f++) {
      const fy = -11 + f * 7.2;
      const fw = 22 - Math.abs(f - 1.5) * 2.2;
      ctx.beginPath();
      ctx.moveTo(-10, fy - 3.2);
      ctx.quadraticCurveTo(fw * 0.35, fy - 4.4, fw - 8, fy - 1.2);
      ctx.quadraticCurveTo(fw - 6, fy + 3.4, -10, fy + 3.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Opposing curved thumb locking grip
    ctx.fillStyle = '#281f1d';
    ctx.beginPath();
    ctx.moveTo(-12, -12);
    ctx.quadraticCurveTo(-3, -18, 6, -12);
    ctx.quadraticCurveTo(2, -7, -10, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawQteBossFallback(ctx: CanvasRenderingContext2D, bossH: number): void {
    ctx.fillStyle = '#221818';
    ctx.fillRect(-52, -bossH * 0.8, 104, bossH * 0.8);
    ctx.beginPath();
    ctx.arc(0, -bossH * 0.88, 36, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawWeather(
    ctx: CanvasRenderingContext2D,
    biome: BiomeId,
    w: number,
    h: number,
    groundStartY: number,
    groundBandH: number,
    time: number,
    lightningFlash: number
  ): void {
    if (biome === 'ice_hills') {
      // 2-layer sinusoidal windblown snow (2 batched fills instead of 66!)
      for (let layer = 0; layer < 2; layer++) {
        const count = layer === 0 ? 36 : 30;
        const speedX = layer === 0 ? 28 : 56;
        const speedY = layer === 0 ? 38 : 68;
        ctx.fillStyle = layer === 0 ? 'rgba(235, 248, 255, 0.52)' : 'rgba(255, 255, 255, 0.86)';
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const sx =
            (((i * 97 + layer * 43 + time * speedX + Math.sin(time * (1.8 + layer * 0.7) + i) * 26) %
              (w + 50)) +
              (w + 50)) %
              (w + 50) -
            25;
          const sy = (i * 61 + layer * 37 + time * (speedY + (i % 4) * 11)) % h;
          const r = layer === 0 ? 1.4 + (i % 2) * 0.7 : 2.3 + (i % 3) * 0.9;
          ctx.moveTo(sx + r, sy);
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    } else if (biome === 'dead_forest') {
      // 2-layer angled rain streaks + batched rain splash rings on battlefield floor
      for (let layer = 0; layer < 2; layer++) {
        const count = layer === 0 ? 28 : 34;
        const vx = layer === 0 ? 120 : 175;
        const vy = layer === 0 ? 300 : 440;
        const len = layer === 0 ? 12 : 18;
        ctx.strokeStyle =
          layer === 0
            ? `rgba(175, 220, 238, ${(0.24 + lightningFlash * 0.16).toFixed(3)})`
            : `rgba(200, 238, 252, ${(0.38 + lightningFlash * 0.22).toFixed(3)})`;
        ctx.lineWidth = layer === 0 ? 1.1 : 1.7;
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const rx = (((i * 119 + layer * 41 - time * vx) % (w + 80)) + (w + 80)) % (w + 80) - 40;
          const ry = (i * 83 + layer * 37 + time * vy) % h;
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - len * 0.32, ry + len);
        }
        ctx.stroke();
      }
      // Subtle raindrop ripple rings batched into one stroke
      ctx.strokeStyle = 'rgba(180, 228, 240, 0.24)';
      ctx.lineWidth = 1.1;
      const maxRW = Math.max(100, Math.floor(w));
      const maxRH = Math.max(40, Math.floor(groundBandH * 0.85));
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rp = (time * 2.4 + i * 0.27) % 1;
        const rx = (i * 193 + Math.floor(time * 2.4 + i * 0.27) * 79) % maxRW;
        const ry = groundStartY + 18 + ((i * 53) % maxRH);
        const radX = 2 + rp * 8;
        ctx.moveTo(rx + radX, ry);
        ctx.ellipse(rx, ry, radX, 1 + rp * 2.8, 0, 0, Math.PI * 2);
      }
      ctx.stroke();
    } else if (biome === 'desert') {
      // Drifting golden sand motes batched into one fill
      ctx.fillStyle = 'rgba(248, 212, 138, 0.44)';
      const sandSpanH = Math.max(80, h - groundStartY * 0.4);
      ctx.beginPath();
      for (let i = 0; i < 38; i++) {
        const sx = (((i * 107 + time * (88 + (i % 4) * 24)) % (w + 40)) + (w + 40)) % (w + 40) - 20;
        const sy = groundStartY * 0.4 + ((i * 71 + Math.sin(time * 2.2 + i) * 22) % sandSpanH);
        const radX = 3.2 + (i % 3);
        ctx.moveTo(sx + radX, sy);
        ctx.ellipse(sx, sy, radX, 1.1, 0, 0, Math.PI * 2);
      }
      ctx.fill();
    } else if (biome === 'red_highlands') {
      // Drifting warm ochre canyon dust batched into one fill
      ctx.fillStyle = 'rgba(222, 146, 86, 0.36)';
      ctx.beginPath();
      for (let i = 0; i < 32; i++) {
        const sx = (((i * 123 + time * (52 + (i % 4) * 16)) % (w + 40)) + (w + 40)) % (w + 40) - 20;
        const sy = ((i * 79 + Math.sin(time * 1.6 + i) * 24) % h + h) % h;
        const r = 1.5 + (i % 2) * 1.1;
        ctx.moveTo(sx + r, sy);
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
      }
      ctx.fill();
    } else if (biome === 'dark_barrens') {
      // Drifting dark grey ash flakes batched into one fill
      ctx.fillStyle = 'rgba(182, 186, 194, 0.44)';
      ctx.beginPath();
      for (let i = 0; i < 34; i++) {
        const sx =
          (((i * 113 + time * 26 + Math.sin(time * 1.9 + i) * 28) % (w + 40)) + (w + 40)) % (w + 40) - 20;
        const sy = (i * 67 + time * (24 + (i % 4) * 8)) % h;
        const r = 1.4 + (i % 3) * 0.7;
        ctx.moveTo(sx + r, sy);
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
      }
      ctx.fill();
    } else if (biome === 'volcanic') {
      // Rising glowing lava embers + floating dark ash (2 batched fills instead of 38!)
      ctx.fillStyle = 'rgba(42, 28, 26, 0.62)';
      ctx.beginPath();
      for (let i = 0; i < 38; i += 3) {
        const sx = (((i * 113 + Math.sin(time * 2.1 + i) * 35) % w) + w) % w;
        const sy = h - ((i * 73 + time * 32) % h);
        ctx.moveTo(sx + 2.2, sy);
        ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
      }
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 165, 38, 0.8)';
      ctx.beginPath();
      for (let i = 0; i < 38; i++) {
        if (i % 3 === 0) continue;
        const sx = (((i * 113 + Math.sin(time * 2.1 + i) * 35) % w) + w) % w;
        const sy = h - ((i * 73 + time * (52 + (i % 4) * 16)) % h);
        const r = 1.8 + (i % 2);
        ctx.moveTo(sx + r, sy);
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }
}
