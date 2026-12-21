import {
  ArmoryUpgrades,
  ArmyCommand,
  BarricadeEntity,
  BattleConfig,
  BattleResult,
  BattleUnit,
  BiomeId,
  EnemyWaveEvent,
  FinalBossQTE,
  FloatingText,
  GoldMine,
  OrderUnitType,
  Particle,
  Projectile,
  ScrapPickup,
  SkinId,
  SpellId,
  StageObjective,
  StatueEntity,
  Team,
  TrainingQueueItem,
  UnitType,
} from '../types/game';
import {
  computePassiveGoldPerSec,
  computeStatueMaxHp,
  computeUnitEffectiveStats,
  createUpgradesAtTier,
  ORDER_UNIT_LIST,
  UNIT_STATS,
} from '../data/units';
import { generateEndlessDeadsWaves } from '../data/missions';
import { SPELLS } from '../data/spells';
import { soundEngine } from '../audio/SoundEngine';
import {
  addFloatingText,
  applyDamageToStatue,
  applyDamageToUnit,
  castSpell,
  handleUnitDeath,
  performEarthquake,
  spawnParticles,
} from './Combat';
import {
  AIUpdateContext,
  assignMineToMiner,
  executeUnitAttackHit,
  findNearestEnemy,
  FORMATION_LANES,
  findNearestEnemyBarricade,
  fireProjectileFromUnit,
  updateUnitAI,
} from './UnitAI';

export const WORLD_WIDTH = 3200;

export function getBattleViewScale(screenW: number, screenH: number): number {
  if (screenW >= 900 && screenH >= 540) return 1;
  if (screenW >= screenH) {
    return Math.max(0.60, Math.min(1, screenH / 560));
  }
  return Math.max(0.56, Math.min(0.84, screenW / 620));
}

export function getGroundMetrics(viewportH: number): { groundStartY: number; groundBandH: number } {
  const h = Math.max(320, viewportH);
  const groundBandH = Math.min(h * 0.34, 310);
  const groundStartY = h > 920 ? h * 0.52 : h * 0.56;
  return { groundStartY, groundBandH };
}
export const MAX_POPULATION = 50;

// Compact integer enum tables for v2 low-bandwidth multiplayer tuple/delta compression
const NET_UNITS: UnitType[] = [
  'miner','swordwrath','archidon','spearton','magikill','giant',
  'clubman','native_spearman','minion','meric','golden_archidon','golden_spearton',
  'elite_swordwrath','elite_spearton','elite_archidon','dead','riser_dead',
  'toxic_dead','pouncer_dead','spearton_dead','giant_dead','giant_spearton_dead',
  'deadkai','stone_giant','kai_rider','griffon','final_boss',
];
const NET_SKINS: SkinId[] = [
  'classic','leaf','ice','savage','lava','salvage','undead','voltaic','vamp','pyroblaze',
];
const NET_STATES: BattleUnit['state'][] = [
  'idle','move','mine','return_gold','attack','leap','block','stunned',
  'garrisoned','crawling','rising','pouncing','dead',
];
const NET_CMDS: ArmyCommand[] = ['garrison', 'defend', 'attack'];
const NET_PROJS: Projectile['kind'][] = [
  'arrow','fire_arrow','spear','toxic_glob','magic_orb','turret_laser',
];

export interface ManualInputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  attack: boolean;
  block: boolean;
  special: boolean;
  headbutt: boolean;
  aimWorldX: number;
  aimWorldY: number;
  aimMode: 'none' | 'pointer' | 'stick';
  aimStickX: number; // -1..1 right positive
  aimStickY: number; // -1..1 down positive (-1 = up)
  hasPointerAim: boolean;
  isAimingBow: boolean;
}

export interface BattleBanner {
  text: string;
  color: string;
  timer: number;
}

export class GameEngine {
  public config: BattleConfig;
  public biome: BiomeId = 'grass_hills';
  public objective: StageObjective = 'destroy_statue';
  public surviveDuration = 0;
  public elapsedTime = 0;
  public paused = false;
  public finished = false;
  public bloodEnabled = true;

  public units: BattleUnit[] = [];
  public mines: GoldMine[] = [];
  public projectiles: Projectile[] = [];
  public particles: Particle[] = [];
  public floatingTexts: FloatingText[] = [];
  public scraps: ScrapPickup[] = [];
  public barricades: BarricadeEntity[] = [];

  public playerStatue!: StatueEntity;
  public enemyStatue!: StatueEntity;
  public playerGold = 400;
  public enemyGold = 400;
  public playerCommand: ArmyCommand = 'defend';
  public enemyCommand: ArmyCommand = 'defend';
  public playerQueue: TrainingQueueItem[] = [];
  public enemyQueue: TrainingQueueItem[] = [];
  public enemyUpgrades: ArmoryUpgrades;
  public enemySkin: SkinId = 'classic';
  public enemyAllowedUnits: UnitType[] = ['miner', 'swordwrath', 'archidon'];
  public enemyColor = '#b32824';

  // Camera & Cinematic Transitions
  public cameraX = 0;
  public targetCameraX = 0;
  public viewportWidth = 1280;
  public viewportHeight = 720;
  public viewScale = 1;
  public shakeAmount = 0;
  public manualCameraControl = false;
  public introPanTimer = 1.15;
  public hitStopTimer = 0;
  public finaleSlowMoTimer = 0;
  public finaleFocusX: number | null = null;

  // User Control
  public controlledUnitId: number | null = null;
  public manualInput: ManualInputState = {
    left: false,
    right: false,
    up: false,
    down: false,
    attack: false,
    block: false,
    special: false,
    headbutt: false,
    aimWorldX: 600,
    aimWorldY: 360,
    aimMode: 'none',
    aimStickX: 1,
    aimStickY: -0.2,
    hasPointerAim: false,
    isAimingBow: false,
  };
  public bowCharge = 0;
  public arrowCamFollow = false;
  private pendingBowShot = false;
  private ucHealTimer = 5.0;

  // Buffs & Timers
  public minerHustleTimer: Record<Team, number> = { player: 0, enemy: 0 };
  public trainingHasteTimer: Record<Team, number> = { player: 0, enemy: 0 };
  public archidonRainTimer: Record<Team, number> = { player: 0, enemy: 0 };
  public archidonRainTick: Record<Team, number> = { player: 0, enemy: 0 };
  public spellCooldowns: Partial<Record<SpellId, number>> = {};
  public castleFireTimer: Record<Team, number> = { player: 0, enemy: 0 };
  public superDeathmatchTimer = 60;
  public superDeathmatchDropsDone = 0;
  public fullSetSkin: SkinId | null = null;
  public statueRegenTimer = 0;

  // Waves & Boss
  public waves: Array<EnemyWaveEvent & { spawned?: boolean }> = [];
  public hasFinalBoss = false;
  public finalBossSpawned = false;
  public finalBossUnitId: number | null = null;
  public finalBossQTE: FinalBossQTE = {
    active: false,
    phase: 'done',
    timer: 0,
    taps: 0,
    requiredTaps: 14,
    speartonX: 0,
    bossX: 0,
    dialogue: '',
  };

  // Enemy AI Commander state
  private aiDecisionTimer = 1.5;
  private aiSpellTimer = 18;
  private aiAttackWaveThreshold = 5;
  private passiveGoldAcc: Record<Team, number> = { player: 0, enemy: 0 };

  // Stats & Callbacks
  public kills = 0;
  public headshots = 0;
  public unitsLost = 0;
  public goldMined = 0;
  public banners: BattleBanner[] = [];
  public onBattleEnd?: (result: BattleResult) => void;
  public onMultiplayerBattleEndImmediate?: (hostWon: boolean) => void;

  private nextUnitIdVal = 1;
  private nextProjIdVal = 1;
  private nextMineIdVal = 1;
  private nextScrapIdVal = 1;
  // v2 Multiplayer Delta Compression & Guest Dead-Reckoning State
  private netFrameCounter = 0;
  private lastNetUnitSig = new Map<number, string>();
  private lastNetMineGold = new Map<number, number>();
  private lastNetSnapshotHostT = 0;
  private lastNetSnapshotWallMs = 0;
  private guestInterp = new Map<number, { tx: number; ty: number; tz: number; vx: number; age: number }>();

  public getLocalTeam(): Team {
    return this.config.mode === 'multiplayer' && this.config.multiplayerRole === 'guest'
      ? 'enemy'
      : 'player';
  }

  public isPerspectiveFlipped(): boolean {
    return this.config.mode === 'multiplayer' && this.config.multiplayerRole === 'guest';
  }

  constructor(config: BattleConfig, bloodEnabled = true) {
    this.config = config;
    this.bloodEnabled = bloodEnabled;
    this.enemyUpgrades = createUpgradesAtTier(1);
    this.setupBattle();
  }

  private setupBattle(): void {
    const cfg = this.config;
    const diff = cfg.difficulty;
    // Official SW:L Difficulty scaling: Hard +10% HP/DMG, Insane +30% HP/DMG (and stronger Enemy Statue!)
    const diffStatueMult = diff === 'insane' ? 1.3 : diff === 'hard' ? 1.1 : 1.0;

    // Determine full matching skin set bonus
    const firstSkin = cfg.playerEquippedSkins.miner;
    if (
      firstSkin !== 'classic' &&
      ORDER_UNIT_LIST.every((u) => cfg.playerEquippedSkins[u] === firstSkin)
    ) {
      this.fullSetSkin = firstSkin;
    }

    // Mode configuration
    let enemyStatueHp = 1600;
    let enemyStatueModel = cfg.stage?.enemyStatueModel || 'classic';
    let enemyStatueTex: 'classic' | 'glacial' | 'burning' | 'golden' = 'classic';
    let goldRush = false;
    let hasBarricades = false;
    let isTournamentCenterRock = false;
    let isSuperDeathmatch = false;

    if (cfg.mode === 'campaign' && cfg.stage) {
      const st = cfg.stage;
      this.biome = st.biome;
      this.objective = st.objective;
      this.surviveDuration = st.surviveDuration || 0;
      this.playerGold = st.playerStartingGold;
      this.enemyGold = Math.round(st.enemyStartingGold * (diff === 'insane' ? 1.3 : diff === 'hard' ? 1.1 : 1));
      this.enemyColor = st.enemyColor;
      this.enemySkin = st.enemySkin;
      this.enemyUpgrades = createUpgradesAtTier(st.enemyUpgradeTier + (diff === 'insane' ? 1 : 0));
      this.enemyAllowedUnits = [...st.enemyAllowedUnits];
      enemyStatueHp = st.enemyStatueHp > 0 ? Math.round(st.enemyStatueHp * diffStatueMult) : 0;
      enemyStatueModel = st.enemyStatueModel;
      this.hasFinalBoss = !!st.hasFinalBoss;
      goldRush = !!st.goldRushCenter;
      hasBarricades = !!st.hasBarricades;
      if (st.enemyWaves) {
        this.waves = st.enemyWaves.map((w) => ({ ...w, spawned: false }));
      }
    } else if (cfg.mode === 'weekly' && cfg.weeklyMission) {
      const wm = cfg.weeklyMission;
      this.biome = wm.biome;
      this.objective = wm.objective;
      this.surviveDuration = wm.surviveDuration || 0;
      this.playerGold = wm.playerStartingGold;
      this.enemyGold = wm.enemyStartingGold;
      this.enemySkin = wm.enemySkin;
      this.enemyUpgrades = createUpgradesAtTier(wm.enemyUpgradeTier);
      this.enemyAllowedUnits = [...wm.enemyAllowedUnits];
      enemyStatueHp = wm.enemyStatueHp > 0 ? Math.round(wm.enemyStatueHp * diffStatueMult) : 0;
      this.hasFinalBoss = !!wm.hasFinalBoss;
      goldRush = !!wm.goldRushCenter;
      hasBarricades = !!wm.hasBarricades;
      if (wm.enemyWaves) {
        this.waves = wm.enemyWaves.map((w) => ({ ...w, spawned: false }));
      }
    } else if (cfg.mode === 'endless_deads') {
      const night = cfg.endlessNight || 1;
      this.biome = 'dead_forest';
      this.objective = 'endless_night';
      this.playerGold = cfg.initialPlayerGold ?? 750;
      this.enemyGold = 0;
      enemyStatueHp = 0;
      this.enemyColor = '#2e6b29';
      this.enemySkin = 'undead';
      this.enemyUpgrades = createUpgradesAtTier(Math.min(3, Math.floor(night / 3)));
      this.waves = generateEndlessDeadsWaves(night, diff).map((w) => ({ ...w, spawned: false }));
    } else if (cfg.mode === 'tournament' && cfg.tournamentOpponent) {
      const opp = cfg.tournamentOpponent;
      const mType = cfg.tournamentMatchType || 'classic';
      const biomes: BiomeId[] = ['grass_hills', 'desert', 'red_highlands', 'ice_hills', 'dark_barrens'];
      this.biome = biomes[Math.floor(Math.random() * biomes.length)];
      this.objective = 'destroy_statue';
      this.enemyColor = opp.avatarColor;
      this.enemySkin = opp.preferredSkin;
      enemyStatueModel = opp.statueModel;
      enemyStatueTex = opp.statueTexture;
      this.enemyUpgrades = createUpgradesAtTier(diff === 'insane' ? 3 : diff === 'hard' ? 2 : 1);
      this.enemyAllowedUnits = ['miner', ...opp.favoriteUnits];
      enemyStatueHp = Math.round(computeStatueMaxHp(diff === 'insane' ? 2 : 1, enemyStatueTex, 1600) * diffStatueMult);
      this.hasFinalBoss = opp.id === 'hacker_exe';

      goldRush = mType === 'gold_rush';
      isTournamentCenterRock = mType === 'barricades';
      isSuperDeathmatch = mType === 'super_deathmatch';

      // Exact official Stick War: Legacy Crown of Inamorta starting Gold budgets!
      if (mType === 'deathmatch') {
        this.playerGold = 10000;
        this.enemyGold = 10000;
      } else if (mType === 'super_deathmatch') {
        this.playerGold = 4500;
        this.enemyGold = 4500;
        this.superDeathmatchTimer = 60;
        this.superDeathmatchDropsDone = 0;
      } else {
        // Classic, Barricades, Gold Rush: 500 starting Gold!
        this.playerGold = 500;
        this.enemyGold = diff === 'insane' ? 650 : 500;
      }
      this.pushBanner(`${opp.name}: "${opp.quotes.intro}"`, opp.accentColor);
    } else if (cfg.mode === 'multiplayer') {
      const mRules = cfg.multiplayerRuleset || 'classic';
      this.biome = cfg.multiplayerBiome || 'grass_hills';
      this.objective = 'destroy_statue';
      this.enemyColor = '#b32824';
      this.enemySkin = cfg.multiplayerGuestSkin || 'classic';
      this.enemyUpgrades = { ...cfg.playerUpgrades };
      this.enemyAllowedUnits = ['miner', 'swordwrath', 'archidon', 'spearton', 'magikill', 'giant'];
      enemyStatueHp = computeStatueMaxHp(cfg.playerUpgrades.statueHealth, 'classic', 1800);
      isSuperDeathmatch = mRules === 'super_deathmatch';
      if (mRules === 'deathmatch') {
        this.playerGold = 10000;
        this.enemyGold = 10000;
      } else if (mRules === 'super_deathmatch') {
        this.playerGold = 4500;
        this.enemyGold = 4500;
        this.superDeathmatchTimer = 60;
        this.superDeathmatchDropsDone = 0;
      } else {
        this.playerGold = 500;
        this.enemyGold = 500;
      }
    }

    // Statues
    const playerMaxHp = computeStatueMaxHp(cfg.playerUpgrades.statueHealth, cfg.mode === 'multiplayer' ? 'classic' : cfg.playerStatueTexture, cfg.mode === 'multiplayer' ? 1800 : 1600);
    this.playerStatue = {
      team: 'player',
      x: 290,
      hp: cfg.initialPlayerStatueHp ? Math.min(playerMaxHp, cfg.initialPlayerStatueHp) : playerMaxHp,
      maxHp: playerMaxHp,
      model: cfg.playerStatueModel,
      texture: cfg.playerStatueTexture,
      skinOverride: this.fullSetSkin || undefined,
      crownLevel: cfg.playerUpgrades.statueCrown,
      castleArcherLevel: cfg.playerUpgrades.castleArchidon,
      healthLevel: cfg.playerUpgrades.statueHealth,
      reinforcementsTriggered: false,
      damageReductionTimer: 0,
      turretTimer: 0,
      turretFireCooldown: 0,
      auraTimer: 0,
      pyroExploded: false,
      salvageDropped: false,
      crumbleProgress: 0,
      hitShake: 0,
    };

    this.enemyStatue = {
      team: 'enemy',
      x: WORLD_WIDTH - 290,
      hp: enemyStatueHp,
      maxHp: Math.max(1, enemyStatueHp),
      model: enemyStatueModel,
      texture: enemyStatueTex,
      crownLevel: this.enemyUpgrades.statueCrown,
      castleArcherLevel: this.enemyUpgrades.castleArchidon,
      healthLevel: this.enemyUpgrades.statueHealth,
      reinforcementsTriggered: false,
      damageReductionTimer: 0,
      turretTimer: 0,
      turretFireCooldown: 0,
      auraTimer: 0,
      pyroExploded: false,
      salvageDropped: false,
      crumbleProgress: 0,
      hitShake: 0,
    };

    // Gold Mines (4 per side, OR exact official Gold Rush 28 gold piles scattered in center!)
    const mineGold = cfg.mode === 'endless_deads' ? 99999 : 2200;
    const isHacker = cfg.tournamentOpponent?.id === 'hacker_exe';
    if (goldRush && cfg.mode === 'tournament') {
      // Official SW:L Gold Rush: 28 gold piles scattered across the center + 2 fallback base deposits per side!
      for (let i = 0; i < 2; i++) {
        this.mines.push({
          id: this.nextMineIdVal++,
          teamSide: 'player',
          x: 440 + i * 110,
          y: i === 0 ? 0.32 : 0.68,
          gold: 1600,
          maxGold: 1600,
          minerIds: [],
        });
        this.mines.push({
          id: this.nextMineIdVal++,
          teamSide: 'enemy',
          x: WORLD_WIDTH - 440 - i * 110,
          y: i === 0 ? 0.32 : 0.68,
          gold: 1600,
          maxGold: 1600,
          infinite: isHacker,
          minerIds: [],
        });
      }
      for (let i = 0; i < 28; i++) {
        const col = i % 7;
        const row = Math.floor(i / 7);
        const cx = WORLD_WIDTH * 0.5 - 420 + col * 140 + ((row % 2) * 42 - 21);
        const cy = 0.2 + row * 0.2 + ((col % 2) * 0.04);
        this.mines.push({
          id: this.nextMineIdVal++,
          teamSide: 'neutral',
          x: cx,
          y: Math.max(0.16, Math.min(0.84, cy)),
          gold: 900,
          maxGold: 900,
          minerIds: [],
        });
      }
    } else {
      for (let i = 0; i < 4; i++) {
        this.mines.push({
          id: this.nextMineIdVal++,
          teamSide: 'player',
          x: 425 + i * 105,
          y: i % 2 === 0 ? 0.25 : 0.72,
          gold: mineGold,
          maxGold: mineGold,
          infinite: cfg.mode === 'endless_deads',
          minerIds: [],
        });
      }
      if (enemyStatueHp > 0) {
        for (let i = 0; i < 4; i++) {
          this.mines.push({
            id: this.nextMineIdVal++,
            teamSide: 'enemy',
            x: WORLD_WIDTH - 425 - i * 105,
            y: i % 2 === 0 ? 0.25 : 0.72,
            gold: mineGold,
            maxGold: mineGold,
            infinite: isHacker,
            minerIds: [],
          });
        }
      }
      if (goldRush) {
        for (let i = 0; i < 6; i++) {
          this.mines.push({
            id: this.nextMineIdVal++,
            teamSide: 'neutral',
            x: WORLD_WIDTH * 0.5 - 250 + i * 100,
            y: i % 2 === 0 ? 0.3 : 0.7,
            gold: 3000,
            maxGold: 3000,
            minerIds: [],
          });
        }
      }
    }

    // Barricades
    if (isTournamentCenterRock) {
      // Official SW:L Tournament Barricades: single massive neutral Rock Barrier at exact battlefield center!
      this.barricades.push({
        team: 'neutral',
        x: WORLD_WIDTH * 0.5,
        hp: 2600,
        maxHp: 2600,
        level: 3,
      });
    } else if (hasBarricades) {
      this.barricades.push(
        { team: 'player', x: 960, hp: 1400, maxHp: 1400, level: 2 },
        { team: 'enemy', x: WORLD_WIDTH - 960, hp: 1400, maxHp: 1400, level: 2 }
      );
    } else if (cfg.mode === 'endless_deads' && (cfg.barricadeLevel || 0) > 0) {
      const lv = cfg.barricadeLevel || 1;
      const maxHp = [0, 700, 1400, 2400][lv] || 700;
      this.barricades.push({
        team: 'player',
        x: 920,
        hp: cfg.barricadeHp && cfg.barricadeHp > 0 ? cfg.barricadeHp : maxHp,
        maxHp,
        level: lv,
      });
    }

    // Initial Player Army (preserves ALL surviving units overnight in Endless Deads, including special/summoned units & skins!)
    if (cfg.initialPlayerArmy && cfg.initialPlayerArmy.length > 0) {
      cfg.initialPlayerArmy.forEach((entry, idx) => {
        const u = this.spawnUnit(entry.type, 'player', 360 + (idx % 7) * 42, 0.22 + (idx % 4) * 0.17, {
          skin: entry.skin,
          isSummonedSpell: entry.isSummonedSpell,
        });
        u.hp = Math.max(10, Math.round(u.maxHp * Math.min(1, entry.hpRatio)));
      });
    } else if (!isSuperDeathmatch) {
      // Official SW:L: Super Deathmatch starts with 0 Miners; Gold Rush starts with 14 Miners; Classic/Barricades/Deathmatch start with 2 Miners!
      const startMiners = goldRush && cfg.mode === 'tournament' ? 14 : goldRush ? 6 : 2;
      for (let i = 0; i < startMiners; i++) {
        this.spawnUnit('miner', 'player', 350 + (i % 7) * 34, 0.22 + (i % 4) * 0.18);
      }
    }

    // Initial Enemy Units
    const initialEnemies =
      cfg.stage?.enemyInitialUnits ||
      cfg.weeklyMission?.enemyInitialUnits ||
      (cfg.mode === 'tournament' || cfg.mode === 'multiplayer'
        ? isSuperDeathmatch
          ? {}
          : goldRush
          ? { miner: 14 }
          : { miner: 2 }
        : {});
    for (const [uType, count] of Object.entries(initialEnemies)) {
      const n = count || 0;
      for (let i = 0; i < n; i++) {
        this.spawnUnit(uType as UnitType, 'enemy', WORLD_WIDTH - 350 - (i % 7) * 34, 0.22 + (i % 4) * 0.18);
      }
    }

    // Authentic SW:L Battle Intro (Guest in Online PvP starts focused on Right Statue!)
    if (cfg.mode === 'multiplayer' && cfg.multiplayerRole === 'guest') {
      this.cameraX = Math.max(0, WORLD_WIDTH - this.viewportWidth);
      this.targetCameraX = this.cameraX;
      this.introPanTimer = 0;
      this.manualCameraControl = true;
    } else {
      this.cameraX = Math.min(720, Math.max(0, WORLD_WIDTH * 0.28));
      this.targetCameraX = 0;
      this.introPanTimer = 1.15;
    }
    const bannerTitle =
      cfg.mode === 'multiplayer'
        ? cfg.multiplayerRole === 'local'
          ? '本機雙人 1v1 開戰！'
          : `${cfg.multiplayerHostName || 'P1'} VS ${cfg.multiplayerGuestName || 'P2'}`
        : cfg.stage
        ? cfg.stage.name['zh-TW']
        : cfg.tournamentOpponent
        ? `VS ${cfg.tournamentOpponent.name}`
        : cfg.mode === 'endless_deads'
        ? `NIGHT ${cfg.endlessNight || 1}`
        : cfg.weeklyMission
        ? cfg.weeklyMission.name['zh-TW']
        : 'BATTLE START!';
    this.pushBanner(bannerTitle, '#ffe84d');

    // Audio track
    if (this.biome === 'dead_forest') soundEngine.playTrack('deads');
    else if (this.config.mode === 'tournament') soundEngine.playTrack('tournament');
    else if (this.hasFinalBoss) soundEngine.playTrack('boss');
    else soundEngine.playTrack('battle');
  }

  public getPopulation(team: Team): number {
    let pop = 0;
    for (const u of this.units) {
      if (u.team === team && u.state !== 'dead') {
        pop += UNIT_STATS[u.type].population;
      }
    }
    const queue = team === 'player' ? this.playerQueue : this.enemyQueue;
    for (const q of queue) {
      pop += UNIT_STATS[q.type].population;
    }
    return pop;
  }

  public getTrainCost(team: Team, type: OrderUnitType): number {
    const actualType: UnitType =
      team === 'player' && this.config.useClubmen && type === 'swordwrath' ? 'clubman' : type;
    const upgrades = team === 'player' ? this.config.playerUpgrades : this.enemyUpgrades;
    const skin = team === 'player' ? this.config.playerEquippedSkins[type] : this.enemySkin;
    let cost = computeUnitEffectiveStats(actualType, upgrades, skin).cost;
    // Official Tournament Giant Avatar: Giants cost 25% less Gold!
    if (team === 'player' && this.config.tournamentAvatar === 'giant' && type === 'giant') {
      cost = Math.round(cost * 0.75);
    }
    // Official SW:L Difficulty: Hard enemies -5% cost, Insane enemies -25% cost!
    if (team === 'enemy') {
      if (this.config.difficulty === 'hard') cost = Math.round(cost * 0.95);
      else if (this.config.difficulty === 'insane') cost = Math.round(cost * 0.75);
    }
    return cost;
  }

  public queueUnit(team: Team, type: OrderUnitType): boolean {
    if (this.finished) return false;
    const queue = team === 'player' ? this.playerQueue : this.enemyQueue;
    if (queue.length >= 8) return false;

    const actualType: UnitType =
      team === 'player' && this.config.useClubmen && type === 'swordwrath' ? 'clubman' : type;
    const popWeight = UNIT_STATS[actualType].population;
    if (this.getPopulation(team) + popWeight > MAX_POPULATION) return false;

    const upgrades = team === 'player' ? this.config.playerUpgrades : this.enemyUpgrades;
    const skin = team === 'player' ? this.config.playerEquippedSkins[type] : this.enemySkin;
    const eff = computeUnitEffectiveStats(actualType, upgrades, skin);
    const cost = this.getTrainCost(team, type);

    const gold = team === 'player' ? this.playerGold : this.enemyGold;
    if (gold < cost) return false;

    if (team === 'player') {
      this.playerGold -= cost;
      soundEngine.playClick();
    } else {
      this.enemyGold -= cost;
    }

    let time = eff.trainTime;
    // Official Tournament Avatars: Swordwrath trains 20% faster; Giant trains 50% faster!
    if (team === 'player') {
      if (this.config.tournamentAvatar === 'swordwrath' && type === 'swordwrath') time *= 0.8;
      if (this.config.tournamentAvatar === 'giant' && type === 'giant') time *= 0.5;
    } else {
      // Official SW:L Difficulty: Hard -5% train time, Insane -25% train time!
      if (this.config.difficulty === 'hard') time *= 0.95;
      else if (this.config.difficulty === 'insane') time *= 0.75;
    }
    const isSuperDM = this.config.tournamentMatchType === 'super_deathmatch';
    if (isSuperDM) time = Math.max(0.45, time * 0.2);

    queue.push({
      type,
      totalTime: time,
      remaining: time,
      cost,
    });
    return true;
  }

  public cancelQueuedUnit(team: Team, type: OrderUnitType): boolean {
    if (this.finished) return false;
    const queue = team === 'player' ? this.playerQueue : this.enemyQueue;
    // Cancel the most recently queued item of this type (or active one if only one)
    let idx = -1;
    for (let i = queue.length - 1; i >= 0; i--) {
      if (queue[i].type === type) {
        idx = i;
        break;
      }
    }
    if (idx < 0) return false;
    const [removed] = queue.splice(idx, 1);
    if (team === 'player') {
      this.playerGold += removed.cost;
      soundEngine.playClick();
    } else {
      this.enemyGold += removed.cost;
    }
    return true;
  }

  public setCommand(team: Team, cmd: ArmyCommand): void {
    if (team === 'player') {
      if (this.playerCommand !== cmd) {
        this.playerCommand = cmd;
        soundEngine.playWarHorn(cmd);
      }
    } else {
      this.enemyCommand = cmd;
    }
  }

  public spawnUnit(
    type: UnitType,
    team: Team,
    x: number,
    y?: number,
    options: {
      skin?: SkinId;
      isSummonedSpell?: boolean;
      summonerId?: number;
      isChampion?: boolean;
      customColor?: string;
    } = {}
  ): BattleUnit {
    const upgrades = team === 'player' ? this.config.playerUpgrades : this.enemyUpgrades;
    const isOrder = ORDER_UNIT_LIST.includes(type as OrderUnitType);
    let skin: SkinId =
      options.skin ||
      (team === 'player'
        ? isOrder
          ? this.config.playerEquippedSkins[type as OrderUnitType]
          : 'classic'
        : this.enemySkin);

    // Hacker.exe chaotic mixed skins!
    if (team === 'enemy' && this.config.tournamentOpponent?.id === 'hacker_exe' && !options.skin) {
      const hackerSkins: SkinId[] = ['lava', 'ice', 'voltaic', 'vamp', 'undead', 'pyroblaze'];
      skin = hackerSkins[Math.floor(Math.random() * hackerSkins.length)];
    }

    const statueModel = team === 'player' ? this.playerStatue.model : this.enemyStatue.model;
    const eff = computeUnitEffectiveStats(type, upgrades, skin, statueModel === 'giant');

    // Official SW:L Difficulty & Tournament Avatar HP/DMG scaling
    let hpMult = 1;
    let dmgMult = 1;
    // Official Tournament Magikill Avatar: Magikill has 2x HP!
    if (team === 'player' && this.config.tournamentAvatar === 'magikill' && type === 'magikill') {
      hpMult *= 2.0;
    }
    if (team === 'enemy') {
      // Official SW:L Difficulty Scaling: Hard +30% HP/DMG, Insane +60% HP/DMG
      if (this.config.difficulty === 'hard') {
        hpMult *= 1.3;
        dmgMult *= 1.3;
      } else if (this.config.difficulty === 'insane') {
        hpMult *= 1.6;
        dmgMult *= 1.6;
      }
      if (this.config.mode === 'endless_deads') {
        const n = this.config.endlessNight || 1;
        hpMult *= 1 + (n - 1) * 0.12;
        dmgMult *= 1 + (n - 1) * 0.08;
      }
      if (options.isChampion) {
        hpMult *= 2.4;
        dmgMult *= 1.85;
      }
    }

    const finalHp = Math.round(eff.hp * hpMult);
    const unit: BattleUnit = {
      id: this.nextUnitIdVal++,
      type,
      team,
      skin,
      x,
      y: Math.max(
        0.1,
        Math.min(
          0.9,
          y !== undefined
            ? y
            : FORMATION_LANES[
                this.units.filter((u) => u.team === team && u.state !== 'dead' && u.type !== 'miner').length % 4
              ]
        )
      ),
      vx: 0,
      vy: 0,
      facing: team === 'player' ? 1 : -1,
      hp: finalHp,
      maxHp: finalHp,
      damage: eff.damage * dmgMult,
      attackRange: UNIT_STATS[type].attackRange,
      attackCooldown: eff.attackCooldown,
      attackTimer: Math.random() * 0.35,
      moveSpeed: eff.speed,
      sizeScale: options.isChampion ? eff.sizeScale * 1.24 : eff.sizeScale,
      state: 'idle',
      animTime: Math.random() * 10,
      attackAnimProgress: 0,
      attackDealtHit: false,
      attackVariant: 0,
      assignedMineId: null,
      goldCarried: 0,
      goldCapacity: eff.goldCapacity,
      mineProgress: 0,
      isUserControlled: false,
      hasSpear: true,
      leapCooldown: 0,
      headbuttCooldown: 0,
      earthquakeCooldown: 0,
      summonCooldown: 2.0,
      pounceCooldown: 1.5,
      isBlocking: false,
      blockChance: eff.blockChance,
      weaponTier: eff.weaponTier,
      armorTier: eff.armorTier,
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
      aimAngle: 0.08,
      bowDraw: 0,
      ucSelectTimer: 0,
      spawnFade: this.elapsedTime > 0.2 ? 0.05 : 1,
      stuckArrows: [],
      summonerId: options.summonerId,
      isChampion: options.isChampion,
      isSummonedSpell: options.isSummonedSpell,
      customColor: options.customColor || (team === 'enemy' ? this.enemyColor : undefined),
    };

    this.units.push(unit);
    return unit;
  }

  public clearManualInput(): void {
    this.bowCharge = 0;
    this.pendingBowShot = false;
    this.manualInput.left = false;
    this.manualInput.right = false;
    this.manualInput.up = false;
    this.manualInput.down = false;
    this.manualInput.attack = false;
    this.manualInput.block = false;
    this.manualInput.special = false;
    this.manualInput.headbutt = false;
    this.manualInput.isAimingBow = false;
    this.manualInput.aimMode = 'none';
  }

  public selectUnitForControl(unitId: number | null): void {
    if (this.controlledUnitId !== null) {
      const prev = this.units.find((u) => u.id === this.controlledUnitId);
      if (prev) {
        prev.isUserControlled = false;
        prev.isBlocking = false;
        prev.bowDraw = 0;
      }
    }
    this.controlledUnitId = null;
    this.clearManualInput();
    if (unitId === null) return;

    const localTeam = this.getLocalTeam();
    const u = this.units.find((x) => x.id === unitId && x.team === localTeam && x.state !== 'dead');
    if (u && UNIT_STATS[u.type].canUserControl) {
      if (u.state === 'garrisoned') {
        u.state = 'idle';
        u.x = localTeam === 'enemy' ? this.enemyStatue.x - 50 : this.playerStatue.x + 50;
      }
      u.isUserControlled = true;
      u.ucSelectTimer = 0.48; // Authentic SW:L arm-raise salute & gold ring burst!
      u.aimAngle = 0.14;
      u.bowDraw = 0;
      this.controlledUnitId = u.id;
      this.manualCameraControl = false;
      this.introPanTimer = 0;
      soundEngine.playClick();
    }
  }

  /**
   * 100% shared Archidon ballistic aim & launch solver used identically by BOTH
   * Renderer.drawBowAimPreview() AND GameEngine firing so the dotted trajectory arc
   * matches the actual fired arrow pixel-for-pixel on every viewport size!
   */
  public computeArchidonLaunch(u: BattleUnit): {
    startX: number;
    startZ: number;
    facing: 1 | -1;
    elev: number;
    worldAngle: number;
    speed: number;
    vx: number;
    vz: number;
    power: number;
  } {
    const inp = this.manualInput;
    const { groundStartY, groundBandH } = getGroundMetrics(this.viewportHeight);
    const startZ = 36 * u.sizeScale;
    const bowScreenY = groundStartY + u.y * groundBandH - startZ;

    let facing: 1 | -1 = u.facing;
    let elev = u.aimAngle ?? 0.14;
    let power = 0.78 + this.bowCharge * 0.46;

    if (inp.aimMode === 'stick') {
      const sx = inp.aimStickX;
      const sy = -inp.aimStickY; // positive = aiming up
      if (Math.abs(sx) > 0.14) facing = sx >= 0 ? 1 : -1;
      const horiz = Math.max(0.18, Math.abs(sx));
      elev = Math.max(-0.22, Math.min(1.16, Math.atan2(sy, horiz)));
      const mag = Math.max(0.35, Math.min(1, Math.hypot(sx, sy)));
      power = 0.72 + Math.max(this.bowCharge, mag * 0.88) * 0.50;
    } else if (inp.aimMode === 'pointer' && inp.hasPointerAim) {
      const dx = inp.aimWorldX - u.x;
      if (Math.abs(dx) > 12) facing = dx >= 0 ? 1 : -1;
      const absDx = Math.max(24, Math.abs(dx));
      const dz = bowScreenY - inp.aimWorldY;
      // Exact direct angle toward cursor + gentle ballistic gravity compensation for distant targets
      const rawElev = Math.atan2(dz, absDx);
      const speedEst = 760 * power;
      const tFlight = Math.min(0.85, absDx / speedEst);
      const gravLift = Math.atan2(0.5 * 480 * tFlight * tFlight, absDx) * 0.78;
      elev = Math.max(-0.22, Math.min(1.16, rawElev + gravLift));
    } else {
      // Spacebar / quick fire without mouse aim: smart auto-lead nearest enemy in front, else crisp forward arc
      let nearestDist = Infinity;
      let nearestTargetZ = 38;
      for (const e of this.units) {
        if (e.team === u.team || e.state === 'dead' || e.state === 'garrisoned' || e.state === 'rising') continue;
        const d = (e.x - u.x) * facing;
        if (d > 20 && d < 860 && d < nearestDist) {
          nearestDist = d;
          nearestTargetZ = 44 * e.sizeScale; // aim cleanly toward head/upper torso!
        }
      }
      if (nearestDist < Infinity) {
        const speedEst = 760 * power;
        const tFlight = Math.min(0.95, nearestDist / speedEst);
        const targetDz = nearestTargetZ - startZ + 0.5 * 480 * tFlight * tFlight;
        elev = Math.max(-0.18, Math.min(1.12, Math.atan2(targetDz, nearestDist)));
      } else {
        elev = 0.16;
      }
    }

    const startX = u.x + facing * 15;
    const speed = 760 * power;
    const vx = Math.cos(elev) * speed * facing;
    const vz = Math.sin(elev) * speed;
    const worldAngle = Math.atan2(vz, vx);
    return { startX, startZ, facing, elev, worldAngle, speed, vx, vz, power };
  }

  public cycleControlledUnit(): void {
    const candidates = this.units.filter(
      (u) => u.team === this.getLocalTeam() && u.state !== 'dead' && UNIT_STATS[u.type].canUserControl
    );
    if (candidates.length === 0) return;
    if (this.controlledUnitId === null) {
      this.selectUnitForControl(candidates[0].id);
      return;
    }
    const idx = candidates.findIndex((u) => u.id === this.controlledUnitId);
    const next = candidates[(idx + 1) % candidates.length];
    this.selectUnitForControl(next.id);
  }

  public getControlledUnit(): BattleUnit | null {
    if (this.controlledUnitId === null) return null;
    const u = this.units.find((x) => x.id === this.controlledUnitId && x.state !== 'dead');
    if (!u) {
      this.controlledUnitId = null;
      return null;
    }
    return u;
  }

  public triggerSpell(spellId: SpellId): boolean {
    if (this.finished) return false;
    if ((this.spellCooldowns[spellId] || 0) > 0) return false;
    this.spellCooldowns[spellId] = SPELLS[spellId].cooldown;
    castSpell(this.buildCombatContext(), 'player', spellId);
    return true;
  }

  public tapFinalBossQTE(): void {
    if (!this.finalBossQTE.active || this.finalBossQTE.phase !== 'grabbed') return;
    this.finalBossQTE.taps += 1;
    this.shakeAmount = Math.max(this.shakeAmount, 7);
    soundEngine.playSwordSlash();
    if (this.finalBossQTE.taps >= this.finalBossQTE.requiredTaps) {
      this.finalBossQTE.phase = 'finish';
      this.finalBossQTE.timer = 0;
      this.finalBossQTE.dialogue = 'THIS... ENDS... NOW!!';
      soundEngine.playClip('qte_finish', 1.0, 100);
      window.setTimeout(() => soundEngine.playClip('final_boss_death', 0.95, 100), 650);
      soundEngine.playEarthquake();
      this.shakeAmount = 18;
      // Slay the final boss!
      const boss = this.units.find((u) => u.id === this.finalBossUnitId);
      if (boss) {
        spawnParticles(this.buildCombatContext(), boss.x, 0.5, 160, 35, 'blood', '#cc1111', 260, 6, 1.0);
        boss.hp = 0;
        boss.state = 'dead';
        boss.deathTimer = 4.0;
      }
    }
  }

  public pushBanner(text: string, color = '#f2c94c'): void {
    this.banners.push({ text, color, timer: 3.0 });
    if (this.banners.length > 3) this.banners.shift();
  }

  private buildCombatContext(): AIUpdateContext {
    return {
      worldWidth: WORLD_WIDTH,
      units: this.units,
      mines: this.mines,
      barricades: this.barricades,
      projectiles: this.projectiles,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      playerStatue: this.playerStatue,
      enemyStatue: this.enemyStatue,
      playerCommand: this.playerCommand,
      enemyCommand: this.enemyCommand,
      minerHustleTimer: this.minerHustleTimer,
      goldenStatueBonus: {
        player: this.playerStatue.texture === 'golden',
        enemy: this.enemyStatue.texture === 'golden',
      },
      playerUpgradesMinerSpeed: 1 + this.config.playerUpgrades.minerPickaxe * 0.2,
      enemyUpgradesMinerSpeed: 1 + this.enemyUpgrades.minerPickaxe * 0.2,
      maxMinionsPerMagikill: {
        player: 2 + this.config.playerUpgrades.magikillMinions,
        enemy: 2 + this.enemyUpgrades.magikillMinions,
      },
      bloodEnabled: this.bloodEnabled,
      tournamentAvatar: this.config.tournamentAvatar,
      shakeCamera: (amt: number) => {
        this.shakeAmount = Math.max(this.shakeAmount, amt);
      },
      spawnUnit: (t, team, x, y, opts) => this.spawnUnit(t, team, x, y, opts),
      spawnScrap: (x, y, goldValue) => {
        this.scraps.push({ id: this.nextScrapIdVal++, x, y, goldValue, life: 22 });
      },
      addGold: (team, amount) => {
        if (team === 'player') this.playerGold += amount;
        else this.enemyGold += amount;
      },
      onGoldMined: (team, amount) => {
        if (team === 'player') this.goldMined += amount;
      },
      onKill: (killerTeam, victim, headshot) => {
        if (killerTeam === 'player' && victim.team === 'enemy') {
          this.kills += 1;
          if (headshot) this.headshots += 1;
          // Small gold bounty on ambush / endless modes so economy flows!
          if (this.objective !== 'destroy_statue') {
            const bounty = Math.max(12, Math.round(UNIT_STATS[victim.type].population * 22 + 12));
            this.playerGold += bounty;
          }
        } else if (victim.team === 'player') {
          this.unitsLost += 1;
        }
      },
      onBanner: (text, color) => this.pushBanner(text, color),
      spawnRaiseGold: (team) => {
        const baseX = team === 'player' ? 840 : WORLD_WIDTH - 840;
        this.mines.push({
          id: this.nextMineIdVal++,
          teamSide: team,
          x: baseX + (Math.random() - 0.5) * 110,
          y: 0.45 + (Math.random() - 0.5) * 0.3,
          gold: 2000,
          maxGold: 2000,
          minerIds: [],
        });
      },
      setGlobalBuff: (team, buff, dur) => {
        if (buff === 'minerHustle') this.minerHustleTimer[team] = Math.max(this.minerHustleTimer[team], dur);
        else if (buff === 'trainingHaste') this.trainingHasteTimer[team] = Math.max(this.trainingHasteTimer[team], dur);
        else if (buff === 'archidonRain') this.archidonRainTimer[team] = Math.max(this.archidonRainTimer[team], dur);
      },
      getStatueModel: (team) => (team === 'player' ? this.playerStatue.model : this.enemyStatue.model),
      nextProjectileId: () => this.nextProjIdVal++,
    };
  }

  public update(dt: number): void {
    const isOnlineMp =
      this.config.mode === 'multiplayer' &&
      (this.config.multiplayerRole === 'host' || this.config.multiplayerRole === 'guest');
    if (this.paused && !isOnlineMp) return;
    const rawDt = Math.min(0.05, dt);

    // Dramatic Statue Destruction Slow-Motion Finale (1:1 SW:L crumble & camera pan!)
    if (this.finished) {
      if (this.finaleSlowMoTimer > 0) {
        this.finaleSlowMoTimer = Math.max(0, this.finaleSlowMoTimer - rawDt);
        const slowDt = rawDt * 0.42;
        if (this.shakeAmount > 0) this.shakeAmount = Math.max(0, this.shakeAmount - rawDt * 18);
        if (this.finaleFocusX !== null) {
          const desired = Math.max(0, Math.min(WORLD_WIDTH - this.viewportWidth, this.finaleFocusX - this.viewportWidth * 0.5));
          this.cameraX += (desired - this.cameraX) * Math.min(1, rawDt * 4.5);
        }
        const ctx = this.buildCombatContext();
        if (this.playerStatue.hp <= 0 && this.playerStatue.crumbleProgress < 1) {
          this.playerStatue.crumbleProgress = Math.min(1, this.playerStatue.crumbleProgress + slowDt * 1.15);
          if (Math.random() < 0.35) {
            spawnParticles(ctx, this.playerStatue.x + (Math.random() - 0.5) * 70, 0.48, 30 + Math.random() * 90, 3, 'smoke', '#b8b2a6', 130, 6.5, 0.7);
          }
        }
        if (this.enemyStatue.hp <= 0 && this.enemyStatue.crumbleProgress < 1) {
          this.enemyStatue.crumbleProgress = Math.min(1, this.enemyStatue.crumbleProgress + slowDt * 1.15);
          if (Math.random() < 0.35) {
            spawnParticles(ctx, this.enemyStatue.x + (Math.random() - 0.5) * 70, 0.48, 30 + Math.random() * 90, 3, 'smoke', '#b8b2a6', 130, 6.5, 0.7);
          }
        }
        this.updateParticlesAndTexts(slowDt);
      }
      return;
    }

    // Crisp micro hit-stop freeze on heavy Leap Slams & UC Headshots
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
      if (this.shakeAmount > 0) this.shakeAmount = Math.max(0, this.shakeAmount - rawDt * 24);
      return;
    }

    const clampedDt = rawDt;

    // Online Multiplayer Guest: Host is authoritative; Guest runs 60fps dead-reckoning + exponential smoothing!
    if (this.config.mode === 'multiplayer' && this.config.multiplayerRole === 'guest') {
      this.hitStopTimer = 0;
      this.elapsedTime += clampedDt;
      for (let i = this.banners.length - 1; i >= 0; i--) {
        this.banners[i].timer -= clampedDt;
        if (this.banners[i].timer <= 0) this.banners.splice(i, 1);
      }
      if (this.shakeAmount > 0) this.shakeAmount = Math.max(0, this.shakeAmount - clampedDt * 26);

      const blend = 1 - Math.exp(-clampedDt * 15);
      for (let i = this.units.length - 1; i >= 0; i--) {
        const u = this.units[i];
        u.animTime += clampedDt;
        if (u.spawnFade !== undefined && u.spawnFade < 1) {
          u.spawnFade = Math.min(1, u.spawnFade + clampedDt * 3.2);
        }
        if (u.hitFlashTimer > 0) u.hitFlashTimer = Math.max(0, u.hitFlashTimer - clampedDt);
        if (u.ucSelectTimer && u.ucSelectTimer > 0) u.ucSelectTimer = Math.max(0, u.ucSelectTimer - clampedDt);
        if (u.state === 'dead') {
          u.deathTimer = Math.max(0, u.deathTimer - clampedDt);
          continue;
        }
        if (u.state === 'rising' && u.riseProgress < 1) {
          u.riseProgress = Math.min(1, u.riseProgress + clampedDt * 1.1);
        }
        if (u.state === 'attack' || u.state === 'leap') {
          u.attackAnimProgress = Math.min(0.98, u.attackAnimProgress + clampedDt * 1.45);
        }
        if (u.state === 'mine') {
          u.mineProgress = (u.mineProgress + clampedDt * 0.9) % 1;
        }
        const it = this.guestInterp.get(u.id);
        if (it) {
          it.age += clampedDt;
          // Bounded dead-reckoning during jitter (max 0.22s extrapolation prevents overshoot/rubber-banding!)
          const canPredict = it.age <= 0.22 && (u.state === 'move' || u.state === 'return_gold');
          const predX = it.tx + (canPredict ? it.vx * it.age : 0);
          u.x += (predX - u.x) * blend;
          u.y += (it.ty - u.y) * blend;
          u.jumpZ += (it.tz - u.jumpZ) * blend;
        }
      }
      // Smooth local ballistic extrapolation matching Host gravity (540 toxic_glob, 480 arrows/spears)
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        const grav = pr.kind === 'toxic_glob' ? 540 : 480;
        pr.x += pr.vx * clampedDt;
        pr.z += pr.vz * clampedDt;
        pr.vz -= grav * clampedDt;
        if (pr.z < -8 || pr.x < -80 || pr.x > WORLD_WIDTH + 80) this.projectiles.splice(i, 1);
      }
      this.updateParticlesAndTexts(clampedDt);
      const maxCam = Math.max(0, WORLD_WIDTH - this.viewportWidth);
      this.targetCameraX = Math.max(0, Math.min(maxCam, this.targetCameraX));
      this.cameraX += (this.targetCameraX - this.cameraX) * Math.min(1, clampedDt * 8.5);
      return;
    }

    this.elapsedTime += clampedDt;

    // Smooth Battle Intro Pan back to Order base
    if (this.introPanTimer > 0) {
      this.introPanTimer = Math.max(0, this.introPanTimer - clampedDt);
      if (!this.manualCameraControl && this.controlledUnitId === null) {
        this.targetCameraX = 0;
      }
    }

    // Banners
    for (let i = this.banners.length - 1; i >= 0; i--) {
      this.banners[i].timer -= clampedDt;
      if (this.banners[i].timer <= 0) this.banners.splice(i, 1);
    }

    // Camera shake decay
    if (this.shakeAmount > 0) {
      this.shakeAmount = Math.max(0, this.shakeAmount - clampedDt * 26);
    }

    // Final Boss QTE Cutscene takes over update!
    if (this.finalBossQTE.active) {
      this.updateFinalBossQTE(clampedDt);
      this.updateParticlesAndTexts(clampedDt);
      return;
    }

    const ctx = this.buildCombatContext();

    // Cooldowns & Buff timers
    for (const s of Object.keys(this.spellCooldowns) as SpellId[]) {
      if ((this.spellCooldowns[s] || 0) > 0) {
        this.spellCooldowns[s] = Math.max(0, (this.spellCooldowns[s] || 0) - clampedDt);
      }
    }
    for (const team of ['player', 'enemy'] as Team[]) {
      if (this.minerHustleTimer[team] > 0) this.minerHustleTimer[team] = Math.max(0, this.minerHustleTimer[team] - clampedDt);
      if (this.trainingHasteTimer[team] > 0) this.trainingHasteTimer[team] = Math.max(0, this.trainingHasteTimer[team] - clampedDt);
      if (this.archidonRainTimer[team] > 0) {
        this.archidonRainTimer[team] = Math.max(0, this.archidonRainTimer[team] - clampedDt);
        this.archidonRainTick[team] -= clampedDt;
        if (this.archidonRainTick[team] <= 0) {
          this.archidonRainTick[team] = 0.14;
          this.spawnArchidonRainArrows(ctx, team);
        }
      }
    }

    // Official SW:L Super Deathmatch: +3,000 Gold gifted TWICE (at 60s and 120s)!
    if (this.config.tournamentMatchType === 'super_deathmatch' && this.superDeathmatchDropsDone < 2) {
      this.superDeathmatchTimer -= clampedDt;
      if (this.superDeathmatchTimer <= 0) {
        this.superDeathmatchDropsDone += 1;
        this.superDeathmatchTimer = 60;
        this.playerGold += 3000;
        this.enemyGold += 3000;
        soundEngine.playGoldClink();
        this.pushBanner(`SUPER DEATHMATCH (${this.superDeathmatchDropsDone}/2): +3,000 GOLD!`, '#ffd84d');
      }
    }

    // Passive Statue Gold & Full Skin Set Statue Regeneration (+5 HP periodically)
    const pRate = computePassiveGoldPerSec(this.playerStatue.crownLevel, !!this.fullSetSkin);
    this.passiveGoldAcc.player += pRate * clampedDt;
    if (this.passiveGoldAcc.player >= 1) {
      const whole = Math.floor(this.passiveGoldAcc.player);
      this.playerGold += whole;
      this.passiveGoldAcc.player -= whole;
    }
    if (this.enemyStatue.hp > 0) {
      const eRate = computePassiveGoldPerSec(this.enemyStatue.crownLevel, false) * (this.config.difficulty === 'insane' ? 1.3 : 1.0);
      this.passiveGoldAcc.enemy += eRate * clampedDt;
      if (this.passiveGoldAcc.enemy >= 1) {
        const whole = Math.floor(this.passiveGoldAcc.enemy);
        this.enemyGold += whole;
        this.passiveGoldAcc.enemy -= whole;
      }
    }
    if (this.fullSetSkin && this.playerStatue.hp > 0 && this.playerStatue.hp < this.playerStatue.maxHp) {
      this.statueRegenTimer += clampedDt;
      if (this.statueRegenTimer >= 2.5) {
        this.statueRegenTimer = 0;
        this.playerStatue.hp = Math.min(this.playerStatue.maxHp, this.playerStatue.hp + 5);
      }
    }

    // Training Queues
    this.updateTrainingQueue('player', clampedDt);
    this.updateTrainingQueue('enemy', clampedDt);

    // Waves (Ambush, Endless Deads, Weekly)
    for (const w of this.waves) {
      if (!w.spawned && this.elapsedTime >= w.time) {
        w.spawned = true;
        if (w.announce) {
          this.pushBanner(w.announce[this.config.mode ? 'zh-TW' : 'en'], '#ff6142');
          soundEngine.playWarHorn('reinforce');
        }
        let firstUnit = true;
        for (const [uType, count] of Object.entries(w.units)) {
          const n = count || 0;
          for (let i = 0; i < n; i++) {
            const isRiser = uType === 'riser_dead';
            const spawnX = isRiser
              ? Math.max(420, Math.min(WORLD_WIDTH - 400, 650 + Math.random() * 750))
              : WORLD_WIDTH - 120 - (i % 5) * 32;
            const spawned = this.spawnUnit(uType as UnitType, 'enemy', spawnX, 0.18 + Math.random() * 0.64, {
              skin: w.skin,
              isChampion: w.champion && firstUnit,
            });
            if (isRiser) {
              spawned.state = 'rising';
              spawned.riseProgress = 0;
            }
            firstUnit = false;
          }
        }
        this.enemyCommand = 'attack';
      }
    }

    // Statues (Castle Archers, Turret Lasers, Glacial/Burning Auras, Reinforcements)
    this.updateStatue(ctx, this.playerStatue, clampedDt);
    if (this.enemyStatue.hp > 0 || this.enemyStatue.crumbleProgress > 0) {
      this.updateStatue(ctx, this.enemyStatue, clampedDt);
    }

    // Enemy Commander AI (disabled in PvP Multiplayer!)
    if (this.enemyStatue.hp > 0 && this.config.mode !== 'multiplayer') {
      this.updateEnemyCommanderAI(ctx, clampedDt);
    }

    // Update Units (Timers, Status Effects, Manual Control, AI)
    for (const u of this.units) {
      this.updateSingleUnit(ctx, u, clampedDt);
    }
    // Remove expired corpses
    this.units = this.units.filter((u) => !(u.state === 'dead' && u.deathTimer <= 0));

    // Scrap Pickups (Salvage skin)
    const controlled = this.getControlledUnit();
    if (this.controlledUnitId !== null && !controlled) {
      this.controlledUnitId = null;
      this.clearManualInput();
    }
    for (let i = this.scraps.length - 1; i >= 0; i--) {
      const sc = this.scraps[i];
      sc.life -= clampedDt;
      if (controlled && Math.abs(controlled.x - sc.x) < 42) {
        this.playerGold += sc.goldValue;
        soundEngine.playGoldClink();
        addFloatingText(ctx, sc.x, sc.y, 35, `+${sc.goldValue}g SCRAP`, '#ffd84d', 1.0, 0.9);
        this.scraps.splice(i, 1);
      } else if (sc.life <= 0) {
        this.scraps.splice(i, 1);
      }
    }

    // Projectiles
    this.updateProjectiles(ctx, clampedDt);

    // Particles & Floating Texts
    this.updateParticlesAndTexts(clampedDt);

    // Official SW:L Shared User Control Passive Heal (+10 HP every 5s, cooldown tied to player!)
    if (this.ucHealTimer > 0) this.ucHealTimer = Math.max(0, this.ucHealTimer - clampedDt);
    if (controlled && controlled.hp > 0 && controlled.hp < controlled.maxHp && this.ucHealTimer <= 0) {
      this.ucHealTimer = 5.0;
      const heal = Math.min(10, controlled.maxHp - controlled.hp);
      controlled.hp += heal;
      spawnParticles(ctx, controlled.x, controlled.y, 28, 4, 'circle', '#66ff9e', 55, 3.5, 0.45);
      addFloatingText(ctx, controlled.x, controlled.y, 54 * controlled.sizeScale, `+${heal}`, '#66ff9e', 0.9, 0.75);
    }

    // Camera follow controlled unit (or track airborne Archidon arrow while holding Block/Track!)
    const maxCamX = Math.max(0, WORLD_WIDTH - this.viewportWidth);
    if (controlled && !this.manualCameraControl) {
      const isArch =
        controlled.type === 'archidon' ||
        controlled.type === 'golden_archidon' ||
        controlled.type === 'elite_archidon';
      const trackedArrow =
        isArch && (this.manualInput.block || this.arrowCamFollow)
          ? this.projectiles.find((p) => p.active && p.team === 'player' && p.userControlled)
          : null;
      if (trackedArrow) {
        const desired = trackedArrow.x - this.viewportWidth * 0.46;
        this.targetCameraX = Math.max(0, Math.min(maxCamX, desired));
      } else {
        const anchorFrac = isArch ? (controlled.facing >= 0 ? 0.24 : 0.76) : 0.42;
        const desired = controlled.x - this.viewportWidth * anchorFrac;
        this.targetCameraX = Math.max(0, Math.min(maxCamX, desired));
      }
    }
    this.targetCameraX = Math.max(0, Math.min(maxCamX, this.targetCameraX));
    this.cameraX += (this.targetCameraX - this.cameraX) * Math.min(1, clampedDt * 8);
    this.cameraX = Math.max(0, Math.min(maxCamX, this.cameraX));

    // Check Final Boss trigger & Win / Loss Conditions
    this.checkBattleOutcome(ctx);
  }

  private updateTrainingQueue(team: Team, dt: number): void {
    const queue = team === 'player' ? this.playerQueue : this.enemyQueue;
    if (queue.length === 0) return;
    const haste = this.trainingHasteTimer[team] > 0 ? 3.0 : 1.0;
    queue[0].remaining -= dt * haste;
    if (queue[0].remaining <= 0) {
      const done = queue.shift()!;
      const actualType: UnitType =
        team === 'player' && this.config.useClubmen && done.type === 'swordwrath' ? 'clubman' : done.type;
      const spawnX = team === 'player' ? 185 : WORLD_WIDTH - 185;
      this.spawnUnit(actualType, team, spawnX, 0.28 + Math.random() * 0.44);
      if (team === 'player') soundEngine.playTrainReady();
    }
  }

  private updateStatue(ctx: AIUpdateContext, statue: StatueEntity, dt: number): void {
    if (statue.hitShake > 0) statue.hitShake = Math.max(0, statue.hitShake - dt);
    if (statue.damageReductionTimer > 0) statue.damageReductionTimer = Math.max(0, statue.damageReductionTimer - dt);

    if (statue.hp <= 0) {
      if (statue.crumbleProgress < 1) {
        statue.crumbleProgress = Math.min(1, statue.crumbleProgress + dt * 0.9);
      }
      return;
    }

    const enemyTeam: Team = statue.team === 'player' ? 'enemy' : 'player';

    // Reinforcements trigger when Enemy Statue reaches <= 50% HP!
    if (statue.team === 'enemy' && !statue.reinforcementsTriggered && statue.hp <= statue.maxHp * 0.5) {
      statue.reinforcementsTriggered = true;
      statue.damageReductionTimer = 4.0;
      soundEngine.playWarHorn('reinforce');
      this.pushBanner('ENEMY REINFORCEMENTS!', '#ff4d42');

      if (this.config.tournamentOpponent) {
        this.pushBanner(`${this.config.tournamentOpponent.name}: "${this.config.tournamentOpponent.quotes.halfHp}"`, this.config.tournamentOpponent.accentColor);
      }

      const reinf =
        this.config.stage?.enemyReinforcements ||
        this.config.weeklyMission?.enemyReinforcements ||
        (this.config.tournamentOpponent?.id === 'hacker_exe'
          ? { final_boss: 1, spearton: 4, archidon: 4 }
          : { spearton: 3, archidon: 4, swordwrath: 4 });

      for (const [uType, count] of Object.entries(reinf)) {
        const n = count || 0;
        for (let i = 0; i < n; i++) {
          this.spawnUnit(uType as UnitType, 'enemy', statue.x - 45 - i * 24, 0.25 + (i % 4) * 0.16);
        }
      }
    }

    // Castle Archers (when enemies approach statue OR when garrisoned!)
    this.castleFireTimer[statue.team] -= dt;
    if (this.castleFireTimer[statue.team] <= 0) {
      const garrisonedCount = this.units.filter((u) => u.team === statue.team && u.state === 'garrisoned').length;
      const archers = Math.min(8, 1 + statue.castleArcherLevel + Math.floor(garrisonedCount / 2));
      const nearbyEnemies = this.units.filter(
        (u) => u.team === enemyTeam && u.state !== 'dead' && u.state !== 'garrisoned' && Math.abs(u.x - statue.x) < 760
      );
      if (nearbyEnemies.length > 0 && (garrisonedCount > 0 || nearbyEnemies.some((e) => Math.abs(e.x - statue.x) < 520))) {
        this.castleFireTimer[statue.team] = Math.max(0.32, 1.35 / Math.max(1, archers * 0.55));
        const target = nearbyEnemies[Math.floor(Math.random() * nearbyEnemies.length)];
        const isFire = statue.castleArcherLevel >= 3;
        const dx = target.x - (statue.x + (statue.team === 'player' ? -80 : 80));
        const flightTime = Math.max(0.25, Math.abs(dx) / 760);
        const startX = statue.team === 'player' ? 145 : WORLD_WIDTH - 145;
        this.projectiles.push({
          id: this.nextProjIdVal++,
          team: statue.team,
          shooterId: -1,
          shooterType: 'archidon',
          skin: statue.team === 'player' ? this.config.playerEquippedSkins.archidon : this.enemySkin,
          kind: isFire ? 'fire_arrow' : 'arrow',
          x: startX,
          y: 0.45,
          z: 145,
          vx: (target.x - startX) / flightTime,
          vy: (target.y - 0.45) * 0.4,
          vz: 0.5 * 480 * flightTime - 110 / flightTime,
          damage: 9 + statue.castleArcherLevel * 4,
          userControlled: false,
          active: true,
          trail: [],
          isCastleArrow: true,
        });
        soundEngine.playBowShoot();
      } else {
        this.castleFireTimer[statue.team] = 0.4;
      }
    }

    // Statue Turret Laser Spell!
    if (statue.turretTimer > 0) {
      statue.turretTimer = Math.max(0, statue.turretTimer - dt);
      statue.turretFireCooldown -= dt;
      if (statue.turretFireCooldown <= 0) {
        const target = this.units.find(
          (u) => u.team === enemyTeam && u.state !== 'dead' && u.state !== 'garrisoned' && Math.abs(u.x - statue.x) < 920
        );
        if (target) {
          statue.turretFireCooldown = 0.28;
          soundEngine.playLightning();
          ctx.projectiles.push({
            id: this.nextProjIdVal++,
            team: statue.team,
            shooterId: -1,
            shooterType: 'magikill',
            skin: 'classic',
            kind: 'turret_laser',
            x: statue.x,
            y: 0.5,
            z: 155,
            vx: target.x,
            vy: target.y,
            vz: 30,
            damage: 24,
            userControlled: false,
            active: true,
            trail: [],
          });
          applyDamageToUnit(ctx, null, target, 24, { isMagic: true, fromSkinProc: true });
        }
      }
    }

    // Glacial & Burning Statue Texture Auras!
    if (statue.texture === 'glacial' || statue.texture === 'burning') {
      statue.auraTimer += dt;
      if (statue.auraTimer >= 1.5) {
        statue.auraTimer = 0;
        for (const u of this.units) {
          if (u.team === enemyTeam && u.state !== 'dead' && Math.abs(u.x - statue.x) < 280) {
            if (statue.texture === 'glacial') {
              u.slowTimer = Math.max(u.slowTimer, 2.5);
              spawnParticles(ctx, u.x, u.y, 24, 3, 'ice', '#a8ebff', 60, 3, 0.4);
            } else {
              applyDamageToUnit(ctx, null, u, 27, { isMagic: true, fromSkinProc: true });
              spawnParticles(ctx, u.x, u.y, 24, 4, 'spark', '#ff6e1a', 80, 3.5, 0.4);
            }
          }
        }
      }
    }
  }

  private spawnArchidonRainArrows(ctx: AIUpdateContext, team: Team): void {
    const enemyTeam: Team = team === 'player' ? 'enemy' : 'player';
    const enemies = this.units.filter((u) => u.team === enemyTeam && u.state !== 'dead' && u.state !== 'garrisoned');
    const dir = team === 'player' ? 1 : -1;
    const count = this.getStatueModel(team) === 'archidon' ? 6 : 4;
    // Official SW:L: Archidon Rain arrows deal 2.5x the team's Archidon arrow damage!
    const archUpgrades = team === 'player' ? this.config.playerUpgrades : this.enemyUpgrades;
    const archSkin = team === 'player' ? this.config.playerEquippedSkins.archidon : this.enemySkin;
    const rainDmg = Math.round(computeUnitEffectiveStats('archidon', archUpgrades, archSkin).damage * 2.5);

    for (let i = 0; i < count; i++) {
      const target = enemies.length > 0 ? enemies[Math.floor(Math.random() * enemies.length)] : null;
      const dropX = target
        ? target.x + (Math.random() - 0.5) * 140
        : (team === 'player' ? WORLD_WIDTH * 0.65 : WORLD_WIDTH * 0.35) + (Math.random() - 0.5) * 400;
      ctx.projectiles.push({
        id: this.nextProjIdVal++,
        team,
        shooterId: -1,
        shooterType: 'archidon',
        skin: archSkin,
        kind: 'fire_arrow',
        x: dropX - dir * 240,
        y: 0.2 + Math.random() * 0.6,
        z: 420 + Math.random() * 140,
        vx: dir * 320,
        vy: 0,
        vz: -380,
        damage: rainDmg,
        userControlled: false,
        active: true,
        trail: [],
      });
    }
  }

  private getStatueModel(team: Team): string {
    return team === 'player' ? this.playerStatue.model : this.enemyStatue.model;
  }

  private updateEnemyCommanderAI(ctx: AIUpdateContext, dt: number): void {
    this.aiDecisionTimer -= dt;
    if (this.aiDecisionTimer > 0) return;
    const diff = this.config.difficulty;
    this.aiDecisionTimer = diff === 'insane' ? 1.1 : diff === 'hard' ? 1.5 : 2.1;

    const enemyUnits = this.units.filter((u) => u.team === 'enemy' && u.state !== 'dead');
    const enemyMiners = enemyUnits.filter((u) => u.type === 'miner').length + this.enemyQueue.filter((q) => q.type === 'miner').length;
    const enemyCombat = enemyUnits.filter((u) => u.type !== 'miner' && u.type !== 'minion');
    const playerCombat = this.units.filter((u) => u.team === 'player' && u.state !== 'dead' && u.type !== 'miner');

    const desiredMiners = diff === 'insane' ? 6 : diff === 'hard' ? 5 : 4;
    const allowedOrder = this.enemyAllowedUnits.filter((u) => ORDER_UNIT_LIST.includes(u as OrderUnitType)) as OrderUnitType[];
    const allowedSpecial = this.enemyAllowedUnits.filter((u) => !ORDER_UNIT_LIST.includes(u as OrderUnitType));

    // Train miners first
    if (enemyMiners < desiredMiners && allowedOrder.includes('miner')) {
      this.queueUnit('enemy', 'miner');
    } else if (this.enemyQueue.length < 4 && this.getPopulation('enemy') < MAX_POPULATION - 2) {
      const combatChoices = allowedOrder.filter((u) => u !== 'miner');
      if (combatChoices.length > 0 && (allowedSpecial.length === 0 || Math.random() < 0.7)) {
        const pick = combatChoices[Math.floor(Math.random() * combatChoices.length)];
        this.queueUnit('enemy', pick);
      } else if (allowedSpecial.length > 0 && this.enemyGold >= 160) {
        const pick = allowedSpecial[Math.floor(Math.random() * allowedSpecial.length)];
        const cost = pick === 'giant_dead' ? 750 : pick === 'deadkai' ? 600 : pick === 'meric' ? 400 : 140;
        if (this.enemyGold >= cost) {
          this.enemyGold -= cost;
          this.spawnUnit(pick, 'enemy', WORLD_WIDTH - 220, 0.25 + Math.random() * 0.5);
        }
      }
    }

    // Command decisions (Attack / Defend / Garrison)
    const threatNearBase = playerCombat.some((u) => u.x > WORLD_WIDTH - 850);
    const style = this.config.stage?.aiStyle || this.config.tournamentOpponent?.aiStyle || 'balanced';
    this.aiAttackWaveThreshold =
      style === 'rush' ? 3 : style === 'turtle' ? 8 : style === 'passive' ? 6 : 5;
    if (diff === 'insane') this.aiAttackWaveThreshold = Math.max(3, this.aiAttackWaveThreshold - 1);

    if (threatNearBase && enemyCombat.length === 0 && enemyMiners > 0) {
      this.enemyCommand = 'garrison';
    } else if (threatNearBase) {
      this.enemyCommand = 'defend';
    } else if (enemyCombat.length >= this.aiAttackWaveThreshold) {
      this.enemyCommand = 'attack';
    } else if (enemyCombat.length <= 1 && this.enemyCommand === 'attack') {
      this.enemyCommand = 'defend';
    }

    // Tournament AI spells!
    if (this.config.tournamentOpponent && this.config.tournamentOpponent.spells.length > 0) {
      this.aiSpellTimer -= this.aiDecisionTimer;
      if (this.aiSpellTimer <= 0 && enemyCombat.length >= 2) {
        this.aiSpellTimer = diff === 'insane' ? 24 : 38;
        const opp = this.config.tournamentOpponent;
        const sp = opp.spells[Math.floor(Math.random() * opp.spells.length)];
        castSpell(ctx, 'enemy', sp);
        this.pushBanner(`${opp.name}: "${opp.quotes.spell}"`, opp.accentColor);
      }
    }
  }

  private updateSingleUnit(ctx: AIUpdateContext, u: BattleUnit, dt: number): void {
    u.animTime += dt;
    if (u.spawnFade !== undefined && u.spawnFade < 1) {
      u.spawnFade = Math.min(1, u.spawnFade + dt * 3.6);
    }
    if (u.ucSelectTimer && u.ucSelectTimer > 0) {
      u.ucSelectTimer = Math.max(0, u.ucSelectTimer - dt);
    }

    if (u.state === 'dead') {
      u.deathTimer -= dt;
      return;
    }

    // Timers
    if (u.hitFlashTimer > 0) u.hitFlashTimer = Math.max(0, u.hitFlashTimer - dt);
    if (u.attackTimer > 0) u.attackTimer = Math.max(0, u.attackTimer - dt);
    if (u.leapCooldown > 0) u.leapCooldown = Math.max(0, u.leapCooldown - dt);
    if (u.headbuttCooldown > 0) u.headbuttCooldown = Math.max(0, u.headbuttCooldown - dt);
    if (u.earthquakeCooldown > 0) u.earthquakeCooldown = Math.max(0, u.earthquakeCooldown - dt);
    if (u.earthquakeAnimTimer && u.earthquakeAnimTimer > 0) u.earthquakeAnimTimer = Math.max(0, u.earthquakeAnimTimer - dt);
    if (u.summonCooldown > 0) u.summonCooldown = Math.max(0, u.summonCooldown - dt);
    if (u.pounceCooldown > 0) u.pounceCooldown = Math.max(0, u.pounceCooldown - dt);
    if (u.rageTimer > 0) u.rageTimer = Math.max(0, u.rageTimer - dt);
    if (u.madnessTimer > 0) u.madnessTimer = Math.max(0, u.madnessTimer - dt);
    if (u.slowTimer > 0) u.slowTimer = Math.max(0, u.slowTimer - dt);
    if (u.freezeTimer > 0) u.freezeTimer = Math.max(0, u.freezeTimer - dt);
    if (u.stunTimer > 0) {
      u.stunTimer = Math.max(0, u.stunTimer - dt);
      if (u.stunTimer <= 0 && u.state === 'stunned') u.state = 'idle';
    }
    // Official Tournament Spearton Avatar: thrown spear regenerates automatically after 10 seconds!
    if (
      !u.hasSpear &&
      u.team === 'player' &&
      this.config.tournamentAvatar === 'spearton' &&
      (u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton')
    ) {
      if ((u.spearRegenTimer || 0) <= 0) u.spearRegenTimer = 10.0;
      u.spearRegenTimer = Math.max(0, (u.spearRegenTimer || 0) - dt);
      if (u.spearRegenTimer <= 0) {
        u.hasSpear = true;
        spawnParticles(ctx, u.x, u.y, 34, 8, 'spark', '#ffe866', 90, 3.5, 0.45);
        addFloatingText(ctx, u.x, u.y, 58, 'SPEAR READY!', '#ffe866', 0.9, 0.8);
      }
    }

    // Burn DoT (Lava skin)
    if (u.burnTimer > 0) {
      u.burnTimer -= dt;
      u.burnTickTimer -= dt;
      if (u.burnTickTimer <= 0) {
        u.burnTickTimer = 0.65;
        u.hp -= 8;
        spawnParticles(ctx, u.x, u.y, 26, 2, 'spark', '#ff6d1f', 45, 3, 0.3);
        if (u.hp <= 0) {
          handleUnitDeath(ctx, u, null, false);
          return;
        }
      }
    }

    // Poison DoT (Toxic Dead / Pouncer Dead — Vamp skin is immune!)
    if (u.poisonTimer > 0) {
      if (u.skin === 'vamp') {
        u.poisonTimer = 0;
      } else {
        u.poisonTimer -= dt;
        u.poisonTickTimer -= dt;
        if (u.poisonTickTimer <= 0) {
          u.poisonTickTimer = 0.75;
          u.hp -= 6;
          spawnParticles(ctx, u.x, u.y, 24, 2, 'circle', '#74db35', 40, 3, 0.35);
          if (u.hp <= 0) {
            handleUnitDeath(ctx, u, null, false);
            return;
          }
        }
      }
    }

    // Jump / Leap / Pounce physics (crisp synced arc gravity for Swordwrath Leap!)
    const leapGrav = u.state === 'leap' ? 1240 : 980;
    if (u.jumpZ > 0 || u.jumpVz !== 0) {
      u.jumpZ += u.jumpVz * dt;
      u.jumpVz -= leapGrav * dt;
      if (u.jumpZ <= 0) {
        u.jumpZ = 0;
        u.jumpVz = 0;
        if (u.state === 'leap') {
          // Crisp touchdown stop — never slide past target!
          u.vx *= 0.18;
          spawnParticles(ctx, u.x + u.facing * 18, u.y, 3, 7, 'smoke', '#b8a890', 95, 4.5, 0.38);
        } else if (u.state === 'pouncing') {
          u.state = 'idle';
          const target = findNearestEnemy(ctx, u, 85);
          if (target) {
            applyDamageToUnit(ctx, u, target, u.damage * 1.4, { stunDuration: 1.0 });
            if (target.skin !== 'vamp') target.poisonTimer = Math.max(target.poisonTimer, 4.0);
          }
        }
      }
    }

    // Horizontal ballistic motion during airborne leap vs ground knockback decay
    if (Math.abs(u.vx) > 2) {
      u.x += u.vx * dt;
      if (u.state === 'leap' && u.jumpZ > 0) {
        // Maintain calibrated ballistic horizontal velocity while airborne
        u.vx *= Math.pow(0.86, dt);
      } else {
        u.vx *= Math.pow(0.04, dt);
      }
    } else {
      u.vx = 0;
    }

    // Clamp world bounds
    u.x = Math.max(100, Math.min(WORLD_WIDTH - 100, u.x));
    u.y = Math.max(0.1, Math.min(0.9, u.y));

    if (u.isUserControlled) {
      this.updateUserControlledUnit(ctx, u, dt);
    } else {
      updateUnitAI(ctx, u, dt);
    }
  }

  private triggerSwordwrathLeap(u: BattleUnit): void {
    const airTime = (2 * 350) / 1240; // 0.5645s exact hang time!
    // Smart target calibration: land right in front of the nearest enemy ahead so Leap NEVER overshoots & whiffs!
    let bestDist = Infinity;
    for (const e of this.units) {
      if (e.team === u.team || e.state === 'dead' || e.state === 'garrisoned' || e.state === 'rising') continue;
      const d = (e.x - u.x) * u.facing;
      if (d >= -12 && d <= 220 && d < bestDist) {
        bestDist = d;
      }
    }
    const enemyStatue = u.team === 'player' ? this.enemyStatue : this.playerStatue;
    if (bestDist === Infinity && enemyStatue.hp > 0) {
      const sd = (enemyStatue.x - u.x) * u.facing;
      if (sd >= 20 && sd <= 240) bestDist = sd - 30;
    }

    let launchVx: number;
    if (bestDist < Infinity) {
      const desiredTravel = Math.max(6, Math.min(185, bestDist - 26));
      launchVx = (desiredTravel / airTime) * 1.05;
    } else {
      launchVx = 235;
    }

    // Official SW:L Swordwrath Jump Slash cooldown: 5.0 seconds!
    u.leapCooldown = 5.0;
    u.state = 'leap';
    u.isBlocking = false;
    u.attackAnimProgress = 0;
    u.attackDealtHit = false;
    u.leapElapsed = 0;
    u.leapTotalTime = 0.64;
    u.vx = u.facing * launchVx;
    u.jumpVz = 350;
    u.jumpZ = 2;
    soundEngine.playSwordSlash();
  }

  private executeSwordwrathLeapSlam(
    ctx: AIUpdateContext,
    u: BattleUnit,
    enemyStatue: StatueEntity,
    enemyBarricade: BarricadeEntity | null
  ): void {
    // Official SW:L Swordwrath Jump Slash deals 2.5x damage (with Rage +20%)!
    const rageMult = u.rageTimer > 0 ? 1.2 : 1.0;
    const leapDmg = u.damage * 2.5 * rageMult;
    const maxTargets = u.skin === 'vamp' ? 3 : 2;
    let hits = 0;

    // Sweeping overhead slam landing zone (-36px under feet to +96px forward)
    const candidates = this.units
      .filter((e) => {
        if (e.team === u.team || e.state === 'dead' || e.state === 'garrisoned' || e.state === 'rising') return false;
        const relX = (e.x - u.x) * u.facing;
        return relX >= -36 && relX <= 96;
      })
      .sort((a, b) => Math.abs(a.x - u.x) - Math.abs(b.x - u.x));

    for (const t of candidates) {
      if (hits >= maxTargets) break;
      applyDamageToUnit(ctx, u, t, leapDmg, {
        knockback: 140,
        stunDuration: 0.45,
      });
      hits++;
    }

    if (hits === 0) {
      if (enemyBarricade && Math.abs(enemyBarricade.x - u.x) <= 105) {
        enemyBarricade.hp = Math.max(0, enemyBarricade.hp - Math.round(leapDmg * (u.isUserControlled ? 2 : 1)));
      } else if (enemyStatue.hp > 0 && Math.abs(enemyStatue.x - u.x) <= 125) {
        applyDamageToStatue(ctx, enemyStatue, leapDmg * (u.isUserControlled ? 2 : 1), false);
      }
    }

    soundEngine.playSwordSlash();
    const slamX = u.x + u.facing * 26;
    ctx.particles.push({
      x: slamX,
      y: u.y,
      z: 6,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 62,
      color: '#ffe548',
      alpha: 0.9,
      life: 0.28,
      maxLife: 0.28,
      gravity: 0,
      kind: 'ring',
    });
    spawnParticles(ctx, slamX, u.y, 16, 10, 'spark', '#ffe252', 145, 4, 0.36);
    if (u.isUserControlled) {
      this.shakeAmount = Math.max(this.shakeAmount, 4.8);
      if (hits > 0) this.hitStopTimer = 0.032;
    }
  }

  private updateUserControlledUnit(ctx: AIUpdateContext, u: BattleUnit, dt: number): void {
    if (u.freezeTimer > 0 || u.stunTimer > 0) return;

    const inp = this.manualInput;
    const stats = UNIT_STATS[u.type];
    const enemyStatue = this.enemyStatue;
    const enemyBarricade = findNearestEnemyBarricade(ctx, u);

    // Official SW:L Skin UC movement bonuses: Classic Swordwrath, Leaf (non-Giant), Savage!
    const ucSpeedBoost =
      (u.skin === 'classic' && u.type === 'swordwrath' ? 1.2 : 1.0) *
      (u.skin === 'leaf' && u.type !== 'giant' ? 1.2 : 1.0) *
      (u.skin === 'savage' ? 1.25 : 1.0) *
      (u.rageTimer > 0 ? 1.55 : 1.0) *
      (u.slowTimer > 0 ? 0.55 : 1.0);

    // Block stance (Shift / Block button) — Swordwrath retains 100% speed, Spearton slows to 55%!
    const canBlock =
      u.type === 'swordwrath' ||
      u.type === 'elite_swordwrath' ||
      u.type === 'spearton' ||
      u.type === 'golden_spearton' ||
      u.type === 'elite_spearton';
    u.isBlocking = canBlock && inp.block && u.state !== 'attack' && u.state !== 'leap';

    // Movement (Archidon slows gently to 64% while actively drawing bow, just like SW:L!)
    let mx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    let my = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
    const blockSlow =
      u.isBlocking && (u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton')
        ? 0.55
        : stats.isRanged && (inp.attack || inp.isAimingBow)
        ? 0.64
        : 1.0;

    if (u.state === 'leap') {
      // Allow subtle mid-air lane/horizontal micro-steering while leaping
      if (mx !== 0) u.x += mx * 65 * dt;
      if (my !== 0) u.y += my * 0.26 * dt;
    } else if (mx !== 0 || my !== 0) {
      if (mx !== 0 && !(stats.isRanged && (inp.attack || inp.isAimingBow))) {
        u.facing = mx > 0 ? 1 : -1;
      }
      u.x += mx * u.moveSpeed * ucSpeedBoost * blockSlow * 1.15 * dt;
      u.y += my * 0.42 * dt;
      if (u.state !== 'attack') u.state = 'move';
    } else if (u.state === 'move' || u.state === 'mine') {
      u.state = 'idle';
    }

    // Miner auto-deposit when returning to Statue manually (includes Miner Avatar +10% full-bag bonus!)
    if (u.type === 'miner' && u.goldCarried > 0 && Math.abs(u.x - this.playerStatue.x) < 75) {
      const cap = u.goldCapacity * (this.minerHustleTimer.player > 0 ? 2 : 1);
      const avatarBonus = this.config.tournamentAvatar === 'miner' && u.goldCarried >= cap ? 1.1 : 1.0;
      const bonus = (this.playerStatue.texture === 'golden' ? 1.1 : 1.0) * avatarBonus;
      const dep = Math.round(u.goldCarried * bonus);
      this.playerGold += dep;
      this.goldMined += dep;
      soundEngine.playGoldClink();
      addFloatingText(ctx, this.playerStatue.x, 0.5, 92, `+${dep}g`, '#ffd84d', 1.1, 1.0);
      u.goldCarried = 0;
    }

    // Synced Swordwrath LEAP SLASH state (never snaps to idle in mid-air!)
    if (u.state === 'leap') {
      u.leapElapsed = (u.leapElapsed || 0) + dt;
      const total = u.leapTotalTime || 0.64;
      u.attackAnimProgress = Math.min(1, u.leapElapsed / total);
      const descendingImpact = !u.attackDealtHit && ((u.jumpVz < 0 && u.jumpZ <= 18) || u.attackAnimProgress >= 0.78);
      if (descendingImpact) {
        u.attackDealtHit = true;
        this.executeSwordwrathLeapSlam(ctx, u, enemyStatue, enemyBarricade);
      }
      if (u.attackAnimProgress >= 1 && u.jumpZ <= 0) {
        u.state = 'idle';
        u.attackAnimProgress = 0;
      }
      return;
    }

    // Active standard Attack animation progression
    if (u.state === 'attack') {
      const asBoost =
        (u.skin === 'classic' && u.type === 'swordwrath' ? 1.25 : 1.0) *
        (u.skin === 'savage' ? 1.28 : 1.0) *
        (u.rageTimer > 0 ? 1.85 : 1.0);
      const animSpeed = stats.role === 'giant' || stats.role === 'boss' ? 1.2 : 2.85;
      u.attackAnimProgress += dt * animSpeed * asBoost;
      if (!u.attackDealtHit && u.attackAnimProgress >= 0.44) {
        u.attackDealtHit = true;
        const target = findNearestEnemy(ctx, u, u.attackRange + 55);
        executeUnitAttackHit(ctx, u, target, enemyStatue, enemyBarricade);
      }
      if (u.attackAnimProgress >= 1) {
        u.state = 'idle';
        u.attackAnimProgress = 0;
      }
      return;
    }

    // 1:1 OFFICIAL ARCHIDON MANUAL BOW AIM, LIVE ROTATING BOW & EXACT BALLISTIC SHOT!
    if (stats.isRanged) {
      const launch = this.computeArchidonLaunch(u);
      // Smoothly update Archidon's live bow elevation angle & facing while aiming or moving mouse!
      if (inp.attack || inp.isAimingBow || inp.aimMode === 'pointer') {
        u.facing = launch.facing;
        const curA = u.aimAngle ?? launch.elev;
        u.aimAngle = curA + (launch.elev - curA) * Math.min(1, dt * 18);
      } else {
        const curA = u.aimAngle ?? 0.1;
        u.aimAngle = curA + (0.1 - curA) * Math.min(1, dt * 8);
      }

      if (inp.attack || inp.isAimingBow) {
        this.bowCharge = Math.min(1, this.bowCharge + dt * 1.9);
        u.bowDraw = Math.min(1, 0.25 + this.bowCharge * 0.75);
        this.pendingBowShot = false;
      } else if (this.bowCharge > 0.03 || this.pendingBowShot) {
        if (u.attackTimer <= 0) {
          const finalLaunch = this.computeArchidonLaunch(u);
          u.facing = finalLaunch.facing;
          u.aimAngle = finalLaunch.elev;
          const kind = u.weaponTier >= 3 || u.type === 'golden_archidon' ? 'fire_arrow' : 'arrow';
          fireProjectileFromUnit(
            ctx,
            u,
            finalLaunch.startX + finalLaunch.vx,
            u.y,
            kind,
            finalLaunch.worldAngle,
            finalLaunch.power
          );
          const cdMult = u.skin === 'savage' ? 0.82 : 1.0;
          u.attackTimer = u.attackCooldown * 0.68 * cdMult;
          this.bowCharge = 0;
          this.pendingBowShot = false;
          u.bowDraw = 0;
        } else {
          // Buffer release during tail of reload so quick shots NEVER vanish!
          this.pendingBowShot = true;
          u.bowDraw = Math.max(0.2, (u.bowDraw || 0) * 0.9);
        }
      } else {
        this.bowCharge = 0;
        u.bowDraw = Math.max(0, (u.bowDraw || 0) - dt * 6);
      }
      return;
    }

    // Primary Attack / Manual Mining / Running Forward Jump-Slash!
    if (inp.attack && u.attackTimer <= 0) {
      if (u.type === 'miner') {
        const nearMine = this.mines.find((m) => (m.infinite || m.gold > 0) && Math.abs(m.x - u.x) < 75);
        if (nearMine) {
          u.state = 'mine';
          u.facing = nearMine.x >= u.x ? 1 : -1;
          const cap = u.goldCapacity * (this.minerHustleTimer.player > 0 ? 2 : 1);
          const chunk = Math.min(15, cap - u.goldCarried, nearMine.infinite ? 15 : nearMine.gold);
          if (chunk > 0) {
            u.goldCarried += chunk;
            if (!nearMine.infinite) nearMine.gold = Math.max(0, nearMine.gold - chunk);
            soundEngine.playPickaxe();
            spawnParticles(ctx, nearMine.x, nearMine.y, 18, 5, 'gold', '#ffe14d', 95, 3.5, 0.45);
            addFloatingText(ctx, u.x, u.y, 44, `${u.goldCarried}/${cap}`, '#ffd84d', 0.85, 0.55);
          }
          u.attackTimer = 0.45;
          return;
        }
      }

      // Authentic SW:L Swordwrath control: Running forward + Attack into an enemy 62..180px ahead automatically performs Leap Slash!
      if ((u.type === 'swordwrath' || u.type === 'elite_swordwrath') && mx !== 0 && u.leapCooldown <= 0) {
        const fwdEnemy = this.units.find(
          (e) =>
            e.team !== u.team &&
            e.state !== 'dead' &&
            e.state !== 'garrisoned' &&
            e.state !== 'rising' &&
            (e.x - u.x) * u.facing >= 62 &&
            (e.x - u.x) * u.facing <= 185
        );
        if (fwdEnemy) {
          this.triggerSwordwrathLeap(u);
          return;
        }
      }

      u.state = 'attack';
      u.attackAnimProgress = 0;
      u.attackDealtHit = false;
      u.attackVariant = u.type === 'giant' || u.type === 'giant_dead' ? (u.attackVariant + 1) % 2 : (u.attackVariant + 1) % 3;
      const cdMult =
        (u.rageTimer > 0 ? 0.52 : 1.0) *
        (u.skin === 'savage' ? 0.8 : 1.0) *
        (u.skin === 'classic' && u.type === 'swordwrath' ? 0.84 : 1.0);
      u.attackTimer = u.attackCooldown * cdMult * 0.86;
      return;
    }

    // Special Abilities (`F` / Special button)
    if (inp.special) {
      inp.special = false;
      // Swordwrath LEAP SLASH (exact 5.0s official SW:L cooldown, smart target-calibrated jump slam!)
      if ((u.type === 'swordwrath' || u.type === 'elite_swordwrath') && u.leapCooldown <= 0) {
        this.triggerSwordwrathLeap(u);
        return;
      }
      // Spearton SPEAR THROW (with Spearton Avatar 10s auto-regen!)
      if ((u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton') && u.hasSpear) {
        u.hasSpear = false;
        if (this.config.tournamentAvatar === 'spearton') {
          u.spearRegenTimer = 10.0;
        }
        const target = findNearestEnemy(ctx, u, 600);
        const tx = target ? target.x : u.x + u.facing * 380;
        fireProjectileFromUnit(ctx, u, tx, u.y, 'spear');
        return;
      }
      // Magikill MANUAL SUMMON MINION (respects official 2..5 cap; Magikill Avatar summons 2 at once!)
      if (u.type === 'magikill' && u.summonCooldown <= 0) {
        const activeMinions = this.units.filter(
          (m) => m.team === 'player' && m.type === 'minion' && m.summonerId === u.id && m.state !== 'dead'
        ).length;
        const maxCap = ctx.maxMinionsPerMagikill.player;
        if (activeMinions < maxCap) {
          u.summonCooldown = 5.0;
          const summonCount = this.config.tournamentAvatar === 'magikill' ? Math.min(2, maxCap - activeMinions) : 1;
          for (let s = 0; s < summonCount; s++) {
            this.spawnUnit('minion', 'player', u.x + u.facing * (30 + s * 16), u.y, { skin: u.skin, summonerId: u.id });
          }
          spawnParticles(ctx, u.x + u.facing * 32, u.y, 18, 10, 'smoke', '#9f6bff', 90, 5, 0.5);
          soundEngine.playSpellCast();
        } else {
          addFloatingText(ctx, u.x, u.y, 58, `MAX MINIONS (${maxCap})`, '#d8b3ff', 0.9, 0.75);
        }
        return;
      }
      // Giant / Griffon EARTHQUAKE STOMP (unlocked on any non-classic skin for Giants, always for Griffon/Stone Giant!)
      if (
        (u.type === 'griffon' || u.type === 'stone_giant' || (u.type === 'giant' && u.skin !== 'classic')) &&
        u.earthquakeCooldown <= 0
      ) {
        u.earthquakeCooldown = 7.0;
        performEarthquake(ctx, u);
        return;
      }
    }

    // Spearton HEADBUTT (`G` key / Headbutt button — deals damage & knocks enemy down with stun!)
    if (
      inp.headbutt &&
      (u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton') &&
      u.headbuttCooldown <= 0
    ) {
      inp.headbutt = false;
      u.headbuttCooldown = 4.0;
      u.vx = u.facing * 235;
      u.state = 'attack';
      u.attackAnimProgress = 0.2;
      u.attackDealtHit = true;
      soundEngine.playHeadbutt();
      const target = findNearestEnemy(ctx, u, 95);
      if (target) {
        applyDamageToUnit(ctx, u, target, u.damage * 1.15, { knockback: 220, stunDuration: 1.5 });
        spawnParticles(ctx, target.x, target.y, 44, 8, 'spark', '#ffe052', 130, 3.8, 0.45);
        addFloatingText(ctx, target.x, target.y, 56, 'HEADBUTT!', '#ffaa33', 1.1, 0.85);
        this.shakeAmount = Math.max(this.shakeAmount, 4.2);
        this.hitStopTimer = 0.028;
      }
    }
  }

  private updateProjectiles(ctx: AIUpdateContext, dt: number): void {
    for (const p of this.projectiles) {
      if (!p.active) continue;
      if (p.kind === 'turret_laser') {
        p.active = false;
        continue;
      }
      p.trail.push({ x: p.x, z: p.z });
      if (p.trail.length > 7) p.trail.shift();

      const prevX = p.x;
      const prevZ = p.z;
      const gravity = p.kind === 'toxic_glob' ? 540 : 480;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= gravity * dt;

      const enemyTeam: Team = p.team === 'player' ? 'enemy' : 'player';
      const shooter = this.units.find((u) => u.id === p.shooterId) || null;

      // Swept 3-substep hit check so fast UC arrows NEVER tunnel through thin stickman heads!
      for (const u of this.units) {
        if (u.team !== enemyTeam || u.state === 'dead' || u.state === 'garrisoned' || u.state === 'rising') continue;
        // Expanded individual vertical hurtbox (豎向受擊碰撞箱: feet-to-crest coverage for 4-row formations!)
        const hitRadiusX = 26 * u.sizeScale;
        const unitBottomZ = Math.max(-12, u.jumpZ - 12);
        const unitTopZ = 86 * u.sizeScale + u.jumpZ;
        let hitX = p.x;
        let hitZ = p.z;
        let hit = false;
        for (let step = 1; step <= 4; step++) {
          const frac = step / 4;
          const sx = prevX + (p.x - prevX) * frac;
          const sz = prevZ + (p.z - prevZ) * frac;
          if (Math.abs(sx - u.x) <= hitRadiusX && sz >= unitBottomZ && sz <= unitTopZ) {
            hit = true;
            hitX = sx;
            hitZ = sz;
            break;
          }
        }
        if (hit) {
          // Crisp Headshot zone: upper ~34% of expanded vertical hurtbox!
          const headThreshold = u.jumpZ + 57 * u.sizeScale;
          const isHeadshot =
            !!UNIT_STATS[u.type].headshotVulnerable &&
            p.kind !== 'toxic_glob' &&
            hitZ >= headThreshold &&
            (p.userControlled || Math.random() < 0.35);

          applyDamageToUnit(ctx, shooter, u, p.damage, {
            isRanged: true,
            isHeadshot,
            knockback: p.kind === 'spear' ? 120 : isHeadshot ? 48 : 22,
          });
          soundEngine.playArrowHit(isHeadshot);
          if (isHeadshot && p.userControlled) {
            this.shakeAmount = Math.max(this.shakeAmount, 3.2);
            this.hitStopTimer = 0.022;
            spawnParticles(ctx, hitX, u.y, hitZ, 8, 'spark', '#ffe84d', 140, 3.6, 0.38);
          }

          if (p.kind === 'toxic_glob' && u.skin !== 'vamp') {
            u.poisonTimer = Math.max(u.poisonTimer, 4.5);
            spawnParticles(ctx, u.x, u.y, hitZ, 6, 'circle', '#7ae038', 80, 4, 0.45);
          }

          // Stick arrow/spear into unit body (authentic SW:L!)
          if (p.kind !== 'toxic_glob' && u.stuckArrows.length < 6) {
            u.stuckArrows.push({
              offsetX: hitX - u.x,
              offsetY: hitZ - u.jumpZ,
              angle: Math.atan2(-p.vz, p.vx),
              isFire: p.kind === 'fire_arrow',
              isSpear: p.kind === 'spear',
            });
          }

          p.active = false;
          break;
        }
      }
      if (!p.active) continue;

      // Hit Barricade (enemy OR neutral center Tournament Rock Barrier!)
      for (const b of this.barricades) {
        if ((b.team === 'neutral' || b.team === enemyTeam) && b.hp > 0 && Math.abs(p.x - b.x) < 34 && p.z < 105) {
          b.hp = Math.max(0, b.hp - Math.round(p.damage * 0.6));
          p.active = false;
          break;
        }
      }
      if (!p.active) continue;

      // Hit Enemy Statue
      const targetStatue = enemyTeam === 'player' ? this.playerStatue : this.enemyStatue;
      if (targetStatue.hp > 0 && Math.abs(p.x - targetStatue.x) < 55 && p.z < 175) {
        applyDamageToStatue(ctx, targetStatue, p.damage, true);
        p.active = false;
        continue;
      }

      // Ground impact
      if (p.z <= 0 || p.x < 0 || p.x > WORLD_WIDTH) {
        if (p.z <= 0) {
          spawnParticles(ctx, p.x, p.y, 2, 3, 'smoke', '#8a7a68', 45, 3, 0.3);
        }
        p.active = false;
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.active);
  }

  private updateParticlesAndTexts(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z = Math.max(0, p.z + p.vz * dt);
      p.vz -= p.gravity * dt;
      p.alpha = p.life / p.maxLife;
      if (p.rotation !== undefined && p.vRot !== undefined) p.rotation += p.vRot * dt;
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      f.life -= dt;
      f.z += 36 * dt;
      if (f.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private checkBattleOutcome(ctx: AIUpdateContext): void {
    // 1. Player Statue Destroyed -> DEFEAT!
    if (this.playerStatue.hp <= 0) {
      soundEngine.playStatueCrumble();
      this.finishBattle(false);
      return;
    }

    // 2. Final Boss trigger when Enemy Statue falls in Last Stand / Weekly 5 / Hacker.exe
    if (this.objective === 'destroy_statue' && this.enemyStatue.hp <= 0) {
      if (this.hasFinalBoss && !this.finalBossSpawned) {
        this.finalBossSpawned = true;
        soundEngine.playStatueCrumble();
        soundEngine.playClip('griffon_roar', 1.0, 200);
        soundEngine.playEarthquake();
        this.shakeAmount = 18;
        this.pushBanner('THE FINAL BOSS AWAKENS!!', '#ff3824');
        soundEngine.playTrack('boss');

        const boss = this.spawnUnit('final_boss', 'enemy', this.enemyStatue.x - 40, 0.5, { skin: 'classic' });
        this.finalBossUnitId = boss.id;
        this.enemyCommand = 'attack';
        // Pan camera dramatically to boss!
        this.targetCameraX = Math.max(0, Math.min(WORLD_WIDTH - this.viewportWidth, boss.x - this.viewportWidth * 0.65));
        return;
      }

      if (this.finalBossSpawned) {
        const boss = this.units.find((u) => u.id === this.finalBossUnitId);
        // Trigger Iconic Spearton Finisher QTE when Final Boss drops below 14% HP!
        if (boss && boss.state !== 'dead' && boss.hp <= boss.maxHp * 0.14 && !this.finalBossQTE.active) {
          this.startFinalBossQTE(boss);
          return;
        }
        if (!boss || boss.state === 'dead') {
          this.finishBattle(true);
        }
        return;
      }

      // Normal destroy_statue victory!
      soundEngine.playStatueCrumble();
      this.finishBattle(true);
      return;
    }

    // 3. Survive Sunset (Stage 2, Stage 10, Weekly 3)
    if (this.objective === 'survive_sunset' && this.elapsedTime >= this.surviveDuration) {
      this.finishBattle(true);
      return;
    }

    // 4. Survive Wave / Endless Night
    if (this.objective === 'survive_wave' || this.objective === 'endless_night') {
      const allWavesSpawned = this.waves.every((w) => w.spawned);
      if (allWavesSpawned) {
        const anyEnemyAlive = this.units.some((u) => u.team === 'enemy' && u.state !== 'dead');
        if (!anyEnemyAlive) {
          this.finishBattle(true);
        }
      }
    }
  }

  private startFinalBossQTE(boss: BattleUnit): void {
    this.finalBossQTE = {
      active: true,
      phase: 'charge',
      timer: 0,
      taps: 0,
      requiredTaps: 14,
      speartonX: Math.max(300, boss.x - 360),
      bossX: boss.x,
      dialogue: 'I WILL END THIS! FOR THE ORDER EMPIRE!!',
    };
    this.targetCameraX = Math.max(0, Math.min(WORLD_WIDTH - this.viewportWidth, boss.x - this.viewportWidth * 0.55));
    soundEngine.playClip('qte_charge', 1.0, 200);
  }

  private updateFinalBossQTE(dt: number): void {
    const q = this.finalBossQTE;
    q.timer += dt;
    this.cameraX += (this.targetCameraX - this.cameraX) * Math.min(1, dt * 6);

    if (q.phase === 'charge') {
      q.speartonX += 260 * dt;
      if (q.speartonX >= q.bossX - 85 || q.timer > 1.8) {
        q.phase = 'grabbed';
        q.timer = 0;
        q.dialogue = 'TAP / SPACE RAPIDLY!!';
        soundEngine.playClip('final_boss_laugh', 0.98, 200);
        soundEngine.playGiantSmash();
        this.shakeAmount = 10;
      }
    } else if (q.phase === 'grabbed') {
      // Gentle decay if player stops tapping, never fails permanently — dramatic struggle!
      if (q.timer > 0.6 && q.taps > 0) {
        q.taps = Math.max(0, q.taps - dt * 1.4);
      }
    } else if (q.phase === 'finish') {
      if (q.timer >= 2.0) {
        q.active = false;
        q.phase = 'done';
        this.finishBattle(true);
      }
    }
  }

  private finishBattle(victory: boolean): void {
    if (this.finished) return;
    this.finished = true;
    if (this.config.mode === 'multiplayer' && this.config.multiplayerRole === 'host') {
      this.onMultiplayerBattleEndImmediate?.(victory);
    }
    soundEngine.playTrack('none');
    if (victory) soundEngine.playVictory();
    else soundEngine.playDefeat();

    // Dramatic SW:L Statue Destruction Slow-Motion Finale!
    this.finaleSlowMoTimer = 1.45;
    this.shakeAmount = Math.max(this.shakeAmount, 14);
    const fallenStatue = !victory
      ? this.playerStatue
      : this.enemyStatue.maxHp > 1 && this.enemyStatue.hp <= 0
      ? this.enemyStatue
      : null;
    if (fallenStatue) {
      this.finaleFocusX = fallenStatue.x;
      const ctx = this.buildCombatContext();
      spawnParticles(ctx, fallenStatue.x, 0.48, 70, 22, 'smoke', '#c4beb2', 180, 7.5, 0.9);
      spawnParticles(ctx, fallenStatue.x, 0.48, 50, 14, 'spark', '#ffe28a', 170, 4.5, 0.7);
    }

    const cfg = this.config;
    const diffBonus = cfg.difficulty === 'insane' ? 1.5 : cfg.difficulty === 'hard' ? 1.25 : 1.0;

    let gemsEarned = 0;
    let starsEarned = 0;
    let upgradePointsEarned = 0;

    if (victory) {
      if (cfg.mode === 'campaign' && cfg.stage) {
        gemsEarned = Math.round(cfg.stage.rewardGems * diffBonus);
        starsEarned = cfg.difficulty === 'insane' ? 3 : cfg.difficulty === 'hard' ? 2 : 1;
        upgradePointsEarned = cfg.stage.rewardPoints;
      } else if (cfg.mode === 'endless_deads') {
        const night = cfg.endlessNight || 1;
        gemsEarned = Math.round((25 + night * 15) * diffBonus);
        starsEarned = 1;
        upgradePointsEarned = 2;
      } else if (cfg.mode === 'tournament') {
        gemsEarned = Math.round(90 * diffBonus);
        starsEarned = 2;
        upgradePointsEarned = 3;
      } else if (cfg.mode === 'weekly' && cfg.weeklyMission) {
        gemsEarned = Math.round(cfg.weeklyMission.rewardGems * diffBonus);
        starsEarned = cfg.weeklyMission.rewardStars;
      }
    }

    // Preserve ALL living player units overnight (Order units + spell-summoned heroes/giants/deads + paid units in training queue)
    const survivingArmy = this.units
      .filter((u) => u.team === 'player' && u.state !== 'dead' && u.hp > 0 && u.type !== 'minion')
      .map((u) => ({
        type: u.type,
        hpRatio: Math.min(1, Math.max(0.35, u.hp / u.maxHp + 0.15)),
        skin: u.skin,
        isSummonedSpell: u.isSummonedSpell,
      }));
    for (const qItem of this.playerQueue) {
      survivingArmy.push({
        type: qItem.type,
        hpRatio: 1,
        skin: cfg.playerEquippedSkins[qItem.type],
        isSummonedSpell: false,
      });
    }

    const playerBar = this.barricades.find((b) => b.team === 'player');

    const result: BattleResult = {
      victory,
      mode: cfg.mode,
      durationSec: Math.round(this.elapsedTime),
      kills: this.kills,
      headshots: this.headshots,
      unitsLost: this.unitsLost,
      goldMined: this.goldMined,
      starsEarned,
      gemsEarned,
      upgradePointsEarned,
      unlockedUnit: victory ? cfg.stage?.unlocksUnit : undefined,
      survivingArmy,
      remainingGold: Math.round(this.playerGold),
      remainingStatueHp: Math.round(this.playerStatue.hp),
      remainingBarricadeHp: playerBar ? Math.round(playerBar.hp) : 0,
      stageId: cfg.stage?.id,
      weeklyId: cfg.weeklyMission?.id,
      stageTitle: cfg.stage
        ? cfg.stage.name.en
        : cfg.tournamentOpponent
        ? cfg.tournamentOpponent.name
        : cfg.weeklyMission
        ? cfg.weeklyMission.name.en
        : undefined,
      endlessNight: cfg.endlessNight,
    };

    if (this.onBattleEnd) {
      window.setTimeout(() => this.onBattleEnd?.(result), 1450);
    }
  }

  public exportNetworkSnapshot(forceKeyframe = false): unknown {
    this.netFrameCounter++;
    const isKeyframe = forceKeyframe || this.netFrameCounter === 1 || this.netFrameCounter % 12 === 0;
    if (isKeyframe) {
      this.lastNetUnitSig.clear();
      this.lastNetMineGold.clear();
    }

    // Pack units into compact integer tuples
    // [id, typeIdx, skinIdx, xInt, yInt, zInt, hp, maxHp, stateIdx, apInt, flags, goldCarried, eqInt, sFlags, deathTenths, risePct]
    const currentIds = new Set<number>();
    const changedUnits: number[][] = [];
    for (const u of this.units) {
      currentIds.add(u.id);
      const tIdx = Math.max(0, NET_UNITS.indexOf(u.type));
      const skIdx = Math.max(0, NET_SKINS.indexOf(u.skin));
      const stIdx = Math.max(0, NET_STATES.indexOf(u.state));
      const flags =
        (u.team === 'enemy' ? 1 : 0) |
        (u.facing > 0 ? 2 : 0) |
        (u.isBlocking ? 4 : 0) |
        (u.hasSpear ? 8 : 0) |
        (u.hitFlashTimer > 0 ? 16 : 0) |
        ((u.attackVariant & 3) << 5) |
        (u.isUserControlled ? 128 : 0);
      const sFlags =
        (u.stunTimer > 0 ? 1 : 0) |
        (u.freezeTimer > 0 ? 2 : 0) |
        (u.burnTimer > 0 ? 4 : 0) |
        (u.poisonTimer > 0 ? 8 : 0) |
        (u.rageTimer > 0 ? 16 : 0) |
        (u.madnessTimer > 0 ? 32 : 0);
      const tup = [
        u.id,
        tIdx,
        skIdx,
        Math.round(u.x),
        Math.round(u.y * 1000),
        Math.round(u.jumpZ),
        Math.round(u.hp),
        Math.round(u.maxHp),
        stIdx,
        Math.round(u.attackAnimProgress * 100),
        flags,
        Math.round(u.goldCarried),
        Math.round((u.earthquakeAnimTimer || 0) * 100),
        sFlags,
        u.state === 'dead' ? Math.round(u.deathTimer * 10) : 26,
        Math.round((u.riseProgress ?? 1) * 100),
      ];
      const sig = tup.join(',');
      if (isKeyframe || this.lastNetUnitSig.get(u.id) !== sig) {
        this.lastNetUnitSig.set(u.id, sig);
        changedUnits.push(tup);
      }
    }

    const removedIds: number[] = [];
    for (const oldId of Array.from(this.lastNetUnitSig.keys())) {
      if (!currentIds.has(oldId)) {
        this.lastNetUnitSig.delete(oldId);
        removedIds.push(oldId);
      }
    }

    // Only transmit mines whose gold changed (include x/y/maxGold on keyframe for dynamic mines)
    const changedMines: number[][] = [];
    for (const m of this.mines) {
      const g = Math.round(m.gold);
      if (isKeyframe) {
        this.lastNetMineGold.set(m.id, g);
        changedMines.push([m.id, g, Math.round(m.x), Math.round(m.y * 1000), Math.round(m.maxGold)]);
      } else if (this.lastNetMineGold.get(m.id) !== g) {
        this.lastNetMineGold.set(m.id, g);
        changedMines.push([m.id, g]);
      }
    }

    // Compact queues: [typeIdx, remTenths, totalTenths, cost]
    const packQ = (q: TrainingQueueItem[]) =>
      q.map((item) => [
        Math.max(0, NET_UNITS.indexOf(item.type)),
        Math.round(item.remaining * 10),
        Math.round(item.totalTime * 10),
        item.cost,
      ]);

    // Compact projectiles: [id, teamBit, kindIdx, x, yInt, z, vx, vz]
    const projs = this.projectiles.map((pr) => [
      pr.id,
      pr.team === 'enemy' ? 1 : 0,
      Math.max(0, NET_PROJS.indexOf(pr.kind)),
      Math.round(pr.x),
      Math.round(pr.y * 100),
      Math.round(pr.z),
      Math.round(pr.vx),
      Math.round(pr.vz),
    ]);

    return {
      v: 2,
      kf: isKeyframe ? 1 : 0,
      t: Math.round(this.elapsedTime * 10) / 10,
      pg: Math.floor(this.playerGold),
      eg: Math.floor(this.enemyGold),
      pc: Math.max(0, NET_CMDS.indexOf(this.playerCommand)),
      ec: Math.max(0, NET_CMDS.indexOf(this.enemyCommand)),
      pq: packQ(this.playerQueue),
      eq: packQ(this.enemyQueue),
      ps: [Math.round(this.playerStatue.hp), this.playerStatue.maxHp, Math.round(this.playerStatue.crumbleProgress * 100)],
      es: [Math.round(this.enemyStatue.hp), this.enemyStatue.maxHp, Math.round(this.enemyStatue.crumbleProgress * 100)],
      m: changedMines,
      u: changedUnits,
      ru: removedIds,
      pr: projs,
      fin: this.finished ? 1 : 0,
    };
  }

  public applyNetworkSnapshot(raw: any): void {
    if (!raw || typeof raw !== 'object' || raw.v !== 2) return;
    const nowMs = performance.now();
    const hostT = typeof raw.t === 'number' ? raw.t : this.elapsedTime;
    let dtSnap = 0.1;
    if (this.lastNetSnapshotWallMs > 0) {
      const wallDt = (nowMs - this.lastNetSnapshotWallMs) / 1000;
      const hostDt = hostT - this.lastNetSnapshotHostT;
      dtSnap = Math.max(0.04, Math.min(0.45, hostDt > 0.02 ? hostDt : wallDt));
    }
    this.lastNetSnapshotHostT = hostT;
    this.lastNetSnapshotWallMs = nowMs;
    if (Math.abs(hostT - this.elapsedTime) > 0.35) {
      this.elapsedTime = hostT;
    }
    this.playerGold = raw.pg ?? this.playerGold;
    this.enemyGold = raw.eg ?? this.enemyGold;
    this.playerCommand = NET_CMDS[raw.pc] || this.playerCommand;
    this.enemyCommand = NET_CMDS[raw.ec] || this.enemyCommand;

    const unpackQ = (arr: any[]): TrainingQueueItem[] =>
      arr.map((q) => ({
        type: (NET_UNITS[q[0]] || 'miner') as OrderUnitType,
        remaining: (q[1] || 0) / 10,
        totalTime: Math.max(0.1, (q[2] || 10) / 10),
        cost: q[3] || 0,
      }));
    if (Array.isArray(raw.pq)) this.playerQueue = unpackQ(raw.pq);
    if (Array.isArray(raw.eq)) this.enemyQueue = unpackQ(raw.eq);

    if (Array.isArray(raw.ps)) {
      this.playerStatue.hp = raw.ps[0];
      this.playerStatue.maxHp = raw.ps[1];
      this.playerStatue.crumbleProgress = (raw.ps[2] || 0) / 100;
    }
    if (Array.isArray(raw.es)) {
      this.enemyStatue.hp = raw.es[0];
      this.enemyStatue.maxHp = raw.es[1];
      this.enemyStatue.crumbleProgress = (raw.es[2] || 0) / 100;
    }
    if (Array.isArray(raw.m) && raw.m.length > 0) {
      const mineMap = new Map(this.mines.map((m) => [m.id, m]));
      for (const sm of raw.m) {
        const mine = mineMap.get(sm[0]);
        if (mine) {
          mine.gold = sm[1];
        } else if (sm.length >= 5) {
          this.mines.push({
            id: sm[0],
            teamSide: sm[2] < WORLD_WIDTH / 2 ? 'player' : 'enemy',
            x: sm[2],
            y: sm[3] / 1000,
            gold: sm[1],
            maxGold: sm[4] || 2000,
            minerIds: [],
          });
        }
      }
    }

    const byId = new Map(this.units.map((u) => [u.id, u]));
    const isKeyframe = !!raw.kf;
    const kfKeepIds = new Set<number>();

    if (Array.isArray(raw.ru)) {
      for (const rid of raw.ru) {
        byId.delete(rid);
        this.guestInterp.delete(rid);
      }
    }

    if (Array.isArray(raw.u)) {
      for (const tu of raw.u) {
        const id = tu[0];
        kfKeepIds.add(id);
        const uType = NET_UNITS[tu[1]] || 'swordwrath';
        const uSkin = NET_SKINS[tu[2]] || 'classic';
        const tx = tu[3];
        const ty = tu[4] / 1000;
        const tz = tu[5];
        const hp = tu[6];
        const maxHp = tu[7];
        const st = NET_STATES[tu[8]] || 'idle';
        const ap = tu[9] / 100;
        const flags = tu[10] || 0;
        const team: Team = (flags & 1) ? 'enemy' : 'player';
        const facing: 1 | -1 = (flags & 2) ? 1 : -1;
        const isBlocking = Boolean(flags & 4);
        const hasSpear = Boolean(flags & 8);
        const hitFlash = Boolean(flags & 16);
        const attackVariant = (flags >> 5) & 3;
        const isUc = Boolean(flags & 128);
        const goldCarried = tu[11] || 0;
        const eqAnim = (tu[12] || 0) / 100;
        const sFlags = tu[13] || 0;
        const deathSec = typeof tu[14] === 'number' ? tu[14] / 10 : 2.6;
        const risePct = typeof tu[15] === 'number' ? tu[15] / 100 : 1;

        const prev = byId.get(id);
        if (prev) {
          const prevInterp = this.guestInterp.get(id);
          const rawVx = prevInterp ? (tx - prevInterp.tx) / dtSnap : 0;
          const estVx = Math.max(-220, Math.min(220, prevInterp ? prevInterp.vx * 0.4 + rawVx * 0.6 : rawVx));
          this.guestInterp.set(id, { tx, ty, tz, vx: estVx, age: 0 });
          // Snap only if wildly desynced (>260px), otherwise let 60fps exponential blend handle it!
          if (Math.abs(tx - prev.x) > 260) {
            prev.x = tx;
            prev.y = ty;
            prev.jumpZ = tz;
          }
          if (prev.type !== uType) {
            prev.type = uType;
            prev.sizeScale = UNIT_STATS[uType].sizeScale;
          }
          prev.team = team;
          prev.skin = uSkin;
          prev.facing = facing;
          prev.hp = hp;
          prev.maxHp = maxHp;
          prev.state = st;
          prev.attackAnimProgress = ap;
          prev.attackVariant = attackVariant;
          prev.isBlocking = isBlocking;
          prev.hasSpear = hasSpear;
          prev.isUserControlled = isUc;
          prev.goldCarried = goldCarried;
          if (hitFlash) prev.hitFlashTimer = 0.1;
          prev.earthquakeAnimTimer = eqAnim;
          prev.stunTimer = (sFlags & 1) ? 0.25 : 0;
          prev.freezeTimer = (sFlags & 2) ? 0.25 : 0;
          prev.burnTimer = (sFlags & 4) ? 0.25 : 0;
          prev.poisonTimer = (sFlags & 8) ? 0.25 : 0;
          prev.rageTimer = (sFlags & 16) ? 0.25 : 0;
          prev.madnessTimer = (sFlags & 32) ? 0.25 : 0;
          if (st === 'dead' && Math.abs(deathSec - prev.deathTimer) > 0.35) {
            prev.deathTimer = deathSec;
          }
          prev.riseProgress = risePct;
        } else {
          const stats = UNIT_STATS[uType];
          this.guestInterp.set(id, { tx, ty, tz, vx: 0, age: 0 });
          byId.set(id, {
            id,
            type: uType,
            team,
            skin: uSkin,
            x: tx,
            y: ty,
            vx: 0,
            vy: 0,
            facing,
            hp,
            maxHp,
            damage: stats.baseDamage,
            attackRange: stats.attackRange,
            attackCooldown: stats.attackCooldown,
            attackTimer: 0,
            moveSpeed: stats.moveSpeed,
            sizeScale: stats.sizeScale,
            state: st,
            animTime: Math.random() * 2,
            attackAnimProgress: ap,
            attackDealtHit: false,
            attackVariant,
            assignedMineId: null,
            goldCarried,
            goldCapacity: 45,
            mineProgress: 0,
            isUserControlled: isUc,
            hasSpear,
            leapCooldown: 0,
            headbuttCooldown: 0,
            earthquakeCooldown: 0,
            earthquakeAnimTimer: eqAnim,
            summonCooldown: 0,
            pounceCooldown: 0,
            isBlocking,
            blockChance: 0,
            weaponTier: 2,
            armorTier: 2,
            stunTimer: (sFlags & 1) ? 0.25 : 0,
            slowTimer: 0,
            freezeTimer: (sFlags & 2) ? 0.25 : 0,
            burnTimer: (sFlags & 4) ? 0.25 : 0,
            burnTickTimer: 0,
            poisonTimer: (sFlags & 8) ? 0.25 : 0,
            poisonTickTimer: 0,
            rageTimer: (sFlags & 16) ? 0.25 : 0,
            madnessTimer: (sFlags & 32) ? 0.25 : 0,
            voltaicCharge: 0,
            pyroTags: 0,
            hitFlashTimer: hitFlash ? 0.1 : 0,
            deathTimer: st === 'dead' ? deathSec : 2.6,
            riseProgress: risePct,
            jumpZ: tz,
            jumpVz: 0,
            stuckArrows: [],
          });
        }
      }
    }

    if (isKeyframe) {
      for (const id of Array.from(byId.keys())) {
        if (!kfKeepIds.has(id)) {
          byId.delete(id);
          this.guestInterp.delete(id);
        }
      }
    }
    this.units = Array.from(byId.values());

    if (Array.isArray(raw.pr)) {
      this.projectiles = raw.pr.map((sp: any) => ({
        id: sp[0],
        team: sp[1] ? 'enemy' : 'player',
        shooterId: 0,
        shooterType: 'archidon',
        skin: 'classic',
        kind: NET_PROJS[sp[2]] || 'arrow',
        x: sp[3],
        y: (sp[4] || 50) / 100,
        z: sp[5],
        vx: sp[6],
        vy: 0,
        vz: sp[7],
        damage: 0,
        isHeadshotCapable: false,
        life: 1.8,
        fromUserControl: false,
        hasHit: false,
      }));
    }
  }

  public finishMultiplayerAsGuest(hostWon: boolean): void {
    if (this.finished) return;
    this.finished = true;
    const guestWon = !hostWon;
    this.pushBanner(guestWon ? '勝利！摧毀了秩序雕像！' : '戰敗！我方雕像已崩塌！', guestWon ? '#ffe84d' : '#ff5252');
    const result: BattleResult = {
      victory: guestWon,
      mode: 'multiplayer',
      durationSec: Math.round(this.elapsedTime),
      kills: 0,
      headshots: 0,
      unitsLost: 0,
      goldMined: 0,
      starsEarned: guestWon ? 2 : 0,
      gemsEarned: guestWon ? 45 : 15,
      upgradePointsEarned: 0,
      stageTitle: `PvP VS ${this.config.multiplayerHostName || 'Host'}`,
    };
    if (this.onBattleEnd) {
      window.setTimeout(() => this.onBattleEnd?.(result), 1200);
    }
  }
}
