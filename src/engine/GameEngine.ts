import {
  ArmoryUpgrades,
  ArmyCommand,
  BarricadeEntity,
  BattleConfig,
  BattleResult,
  BattleUnit,
  BiomeId,
  DeathKind,
  EarthquakeWave,
  EnemyWaveEvent,
  FinalBossQTE,
  FloatingText,
  GoldMine,
  GroundDecal,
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
import {
  generateEndlessDeadsWaves,
  getEndlessDifficultyMultipliers,
  getEndlessKillBounty,
  getEndlessSpeartonDeadBaseHp,
} from '../data/missions';
import {
  countBlessingStacks,
  ENDLESS_MUTATORS,
  ENDLESS_SUPPORTS,
  EndlessAffix,
  EndlessMutatorId,
  EndlessSupportId,
  getEndlessAlliedScalingMult,
  getEndlessNightMutator,
  ScrapKind,
} from '../data/endlessExtras';
import { EndlessSkipEvaluation, evaluateEndlessSkipFromBattle } from './endlessSkip';
import { SPELLS } from '../data/spells';
import { soundEngine } from '../audio/SoundEngine';
import {
  addFloatingText,
  applyDamageToStatue,
  applyDamageToUnit,
  castSpell,
  getUnitBloodColor,
  handleUnitDeath,
  performEarthquake,
  spawnParticles,
  triggerVoltaicBolt,
  unitHasSkin,
} from './Combat';
import {
  AIUpdateContext,
  buildFormationSlots,
  executeSwordwrathLeapSlam,
  executeUnitAttackHit,
  findNearestEnemy,
  FORMATION_LANES,
  findNearestEnemyBarricade,
  fireProjectileFromUnit,
  getUnitAttackAnimSpeed,
  getUnitAttackHitFrame,
  updateUnitAI,
} from './UnitAI';

export const WORLD_WIDTH = 3200;

export function getBattleViewScale(screenW: number, screenH: number): number {
  if (screenW >= 900 && screenH >= 540) return 1;
  if (screenW >= screenH) {
    return Math.max(0.60, Math.min(1, screenH / 560));
  }
  // Portrait phone layout: wider horizontal battlefield visibility so both armies fit clearly
  return Math.max(0.46, Math.min(0.76, screenW / 680));
}

export function getGroundMetrics(viewportH: number): { groundStartY: number; groundBandH: number } {
  const h = Math.max(320, viewportH);
  // Tall portrait phones: center battlefield in middle band clear of top HUD and bottom thumb controls
  if (h > 1050) {
    const groundBandH = Math.min(h * 0.28, 310);
    const groundStartY = h * 0.44;
    return { groundStartY, groundBandH };
  }
  const groundBandH = Math.min(h * 0.34, 310);
  const groundStartY = h > 920 ? h * 0.50 : h * 0.56;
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
const NET_DEATH_KINDS: DeathKind[] = [
  'collapse','kneel','headshot_front','headshot_back','ragdoll','smoke',
  'decapitate','impale_fling','cleave','crushed','skewer_pin','burn_shock',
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
  public groundDecals: GroundDecal[] = [];
  public earthquakeWaves: EarthquakeWave[] = [];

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
  private wasDrawingBow = false;
  private ucHealTimer = 5.0;

  // Online Multiplayer Guest Remote User Control (simulated authoritatively on Host!)
  public remoteControlledUnitId: number | null = null;
  public remoteManualInput: ManualInputState = {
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
    aimStickX: -1,
    aimStickY: -0.2,
    hasPointerAim: false,
    isAimingBow: false,
  };
  private remoteBowCharge = 0;
  private remotePendingBowShot = false;
  private remoteWasDrawingBow = false;
  public guestInterpWindowSec = 0.22;
  public onLocalControlChange?: (unitId: number | null) => void;

  // Buffs & Timers
  public minerHustleTimer: Record<Team, number> = { player: 0, enemy: 0 };
  public trainingHasteTimer: Record<Team, number> = { player: 0, enemy: 0 };
  public archidonRainTimer: Record<Team, number> = { player: 0, enemy: 0 };
  public archidonRainTick: Record<Team, number> = { player: 0, enemy: 0 };
  public healAllTimer: Record<Team, number> = { player: 0, enemy: 0 };
  public healAllTick: Record<Team, number> = { player: 0, enemy: 0 };
  public spellCooldowns: Partial<Record<SpellId, number>> = {};
  public enemySpellCooldowns: Partial<Record<SpellId, number>> = {};
  public castleFireTimer: Record<Team, number> = { player: 0, enemy: 0 };
  public superDeathmatchTimer = 60;
  public superDeathmatchDropsDone = 0;
  public fullSetSkin: SkinId | null = null;
  public enemyFullSkinSet = false;
  public statueRegenTimer = 0;
  private enemyStatueRegenTimer = 0;
  private voltaicShieldCd: Record<Team, number> = { player: 0, enemy: 0 };
  private castleVoltaicCharge: Record<Team, number> = { player: 0, enemy: 0 };

  // Action windups & ability cooldowns
  private pendingSpearThrows = new Map<number, { tx: number; ty: number; launched: boolean }>();
  private pendingSummons = new Map<number, { spawned: boolean }>();
  private pendingNocks = new Map<number, number>();
  private pendingMineHits = new Map<number, { mineId: number; awarded: boolean }>();
  private magikillMeleeCds = new Map<number, number>();
  private mericBarriers = new Map<number, { active: number; cd: number }>();

  // Enemy AI User Control micro
  private enemyControlledUnitId: number | null = null;
  private enemyUcSwitchTimer = 4.0;
  private enemyUcHealTimer = 5.0;

  // Waves & Boss
  public waves: Array<EnemyWaveEvent & { spawned?: boolean }> = [];
  private endlessSpawnQueue: Array<{ type: UnitType; skin?: SkinId; isChampion?: boolean; isRiser: boolean }> = [];
  private endlessSpawnTimer = 0;
  private endlessRapidFlush = false;
  // Endless Deads v2: Mutators, Blessings, Combo Streaks, Telegraphed Lightning & Easter Eggs
  public endlessMutator: EndlessMutatorId = 'calm';
  public endlessBlessings: Record<string, number> = {};
  public endlessCombo = 0;
  public endlessComboTimer = 0;
  public endlessComboBest = 0;
  private endlessHolyNovaKillAcc = 0;
  public magikillGraveClicks = 0;
  public magikillAwakened = false;
  public pendingLightningStrikes: Array<{
    x: number;
    y: number;
    timer: number;
    maxTimer: number;
    radius: number;
    damage: number;
    friendlySafe: boolean;
  }> = [];
  private endlessThunderTimer = 11.5;
  private endlessThunderOathTimer = 9.0;
  private endlessTreasureSpawned = false;
  private endlessHeroicStandTriggered = false;
  private bonusGemsFromBattle = 0;
  // Endless v3: Tactical Support Energy, Solar Beams, Sky Drops, Dawn Shrine & Easter Eggs
  public endlessEnergy = 0;
  public endlessSupportCds: Record<EndlessSupportId, number> = {
    solar_beam: 0,
    dawn_rally: 0,
    royal_airdrop: 0,
  };
  public endlessSupportUses = 0;
  public endlessDawnRallyBuffTimer = 0;
  public endlessShrineBuffTimer = 0;
  public solarBeams: Array<{
    x: number;
    y: number;
    width: number;
    timer: number;
    maxTimer: number;
    tickAcc: number;
  }> = [];
  public skyDrops: Array<{
    id: number;
    x: number;
    y: number;
    altitude: number;
    landed: boolean;
    life: number;
    isAirdrop: boolean;
    swayPhase: number;
  }> = [];
  public dawnShrine: {
    active: boolean;
    x: number;
    y: number;
    progress: number; // 0..100
    completed: boolean;
  } | null = null;
  public dawnShrineActivated = false;
  public statuePrayerClicks = 0;
  public statuePrayerUsed = false;
  private endlessSkyDropTimer = 26;
  private endlessSkyDropSpawned = false;
  private endlessLegendDropped = false;
  private nextSkyDropId = 1;
  // Per-tick reusable simulation caches
  private unitById = new Map<number, BattleUnit>();
  private formationSlots = new Map<number, { x: number; y: number; row: number; col: number }>();
  private sepPlayers: BattleUnit[] = [];
  private sepEnemies: BattleUnit[] = [];
  private combatCtx: AIUpdateContext | null = null;
  public hasFinalBoss = false;
  public finalBossSpawned = false;
  public finalBossUnitId: number | null = null;
  private bossIntroActive = false;
  private bossIntroTimer = 0;
  private bossIntroImpactDone = false;
  private fakeStoneGiantId: number | null = null;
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
  private nextDecalIdVal = 1;
  private nextEqWaveIdVal = 1;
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

  private getBannedPlayerUnits(): UnitType[] {
    return this.config.banPlayerUnits || this.config.stage?.banPlayerUnits || [];
  }

  private getEnemyCosmeticSkin(): SkinId | undefined {
    return this.config.enemyCosmeticSkin || this.config.stage?.enemyCosmeticSkin;
  }

  private getEnemyHasStatueTurret(): boolean {
    return Boolean(this.config.enemyHasStatueTurret || this.config.stage?.enemyHasStatueTurret);
  }

  private getEnemyUnitSkins(): Partial<Record<UnitType, SkinId>> | undefined {
    return this.config.enemyUnitSkins || this.config.tournamentOpponent?.unitSkins;
  }

  private getEnemyUsesUserControl(): boolean {
    return Boolean(this.config.enemyUsesUserControl || this.config.tournamentOpponent?.usesUserControl);
  }

  private getHasFinalBossAt50(): boolean {
    return Boolean(
      this.config.hasFinalBossAt50 ||
        this.config.tournamentOpponent?.hasFinalBossAt50 ||
        this.config.tournamentOpponent?.id === 'hacker_exe'
    );
  }

  private isFullGoldRush(): boolean {
    return Boolean(
      this.config.isGoldRush ||
        this.config.stage?.isGoldRush ||
        this.config.stage?.id === 'bonus_4' ||
        (this.config.mode === 'tournament' && this.config.tournamentMatchType === 'gold_rush')
    );
  }

  private isSuperDeathmatch(): boolean {
    return (
      this.config.tournamentMatchType === 'super_deathmatch' ||
      (this.config.mode === 'multiplayer' && this.config.multiplayerRuleset === 'super_deathmatch')
    );
  }

  constructor(config: BattleConfig, bloodEnabled = true) {
    this.config = config;
    this.bloodEnabled = bloodEnabled;
    this.enemyUpgrades = createUpgradesAtTier(1);
    this.setupBattle();
  }

  public addGroundDecal(decal: Omit<GroundDecal, 'id'>): void {
    this.groundDecals.push({
      id: this.nextDecalIdVal++,
      ...decal,
    });
    // FIFO cap at 90 persistent ground decals!
    while (this.groundDecals.length > 90) {
      this.groundDecals.shift();
    }
  }

  public spawnEarthquakeWave(caster: BattleUnit): void {
    const maxDist =
      caster.type === 'final_boss'
        ? 720
        : caster.type === 'griffon' || caster.type === 'stone_giant'
        ? 540
        : 440;
    const speed = 680;
    const travelTime = maxDist / speed;
    const maxLife = travelTime + 0.45;
    this.earthquakeWaves.push({
      id: this.nextEqWaveIdVal++,
      team: caster.team,
      casterId: caster.id,
      startX: caster.x + caster.facing * 24,
      dir: caster.facing,
      progress: 0,
      maxDist,
      speed,
      damage: caster.damage,
      skin: caster.skin,
      isUserControlled: caster.isUserControlled,
      hitUnitIds: [],
      life: maxLife,
      maxLife,
    });
    this.addGroundDecal({
      kind: 'crater',
      x: caster.x + caster.facing * 28,
      y: caster.y,
      angle: 0,
      scale: caster.type === 'final_boss' || caster.type === 'griffon' ? 1.55 : 1.25,
      life: 16,
      maxLife: 16,
    });
  }

  private setupBattle(): void {
    const cfg = this.config;
    const diff = cfg.difficulty;
    // Official SW:L Difficulty scaling: Hard +10% Statue HP, Insane +30% Statue HP
    const diffStatueMult = diff === 'insane' ? 1.3 : diff === 'hard' ? 1.1 : 1.0;

    // Determine player full matching skin set bonus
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
    let goldRushCenter = false;
    let hasBarricades = false;
    let isTournamentCenterRock = false;
    const fullGoldRush = this.isFullGoldRush();
    const isSuperDeathmatch = this.isSuperDeathmatch();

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
      this.hasFinalBoss = Boolean(st.hasFinalBoss);
      goldRushCenter = Boolean(st.goldRushCenter);
      hasBarricades = Boolean(st.hasBarricades);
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
      this.hasFinalBoss = Boolean(wm.hasFinalBoss);
      goldRushCenter = Boolean(wm.goldRushCenter);
      hasBarricades = Boolean(wm.hasBarricades);
      if (wm.enemyWaves) {
        this.waves = wm.enemyWaves.map((w) => ({ ...w, spawned: false }));
      }
    } else if (cfg.mode === 'endless_deads') {
      const night = cfg.endlessNight || 1;
      this.biome = 'dead_forest';
      this.objective = 'endless_night';
      this.endlessMutator = (cfg.endlessMutator as EndlessMutatorId) || getEndlessNightMutator(night);
      this.endlessBlessings = countBlessingStacks(cfg.endlessBlessings);
      this.endlessCombo = 0;
      this.endlessComboTimer = 0;
      this.endlessComboBest = 0;
      this.endlessHolyNovaKillAcc = 0;
      this.magikillGraveClicks = 0;
      this.magikillAwakened = false;
      this.endlessTreasureSpawned = false;
      this.endlessHeroicStandTriggered = false;
      this.bonusGemsFromBattle = 0;
      this.pendingLightningStrikes = [];
      const batteryStacks = this.endlessBlessings.solar_battery || 0;
      this.endlessEnergy = Math.min(100, 20 + batteryStacks * 25 + (night >= 8 ? 15 : 0));
      this.endlessSupportCds = { solar_beam: 0, dawn_rally: 0, royal_airdrop: 0 };
      this.endlessSupportUses = 0;
      this.endlessDawnRallyBuffTimer = 0;
      this.endlessShrineBuffTimer = 0;
      this.solarBeams = [];
      this.skyDrops = [];
      this.dawnShrineActivated = false;
      this.statuePrayerClicks = 0;
      this.statuePrayerUsed = false;
      this.endlessSkyDropTimer = 22;
      this.endlessSkyDropSpawned = false;
      this.endlessLegendDropped = false;
      const shrineNight =
        night >= 4 &&
        (night % 5 === 0 ||
          this.endlessMutator === 'thunder_storm' ||
          this.endlessMutator === 'eclipse_frenzy' ||
          this.endlessMutator === 'necrotic_frost');
      this.dawnShrine = shrineNight
        ? {
            active: true,
            x: 1120 + Math.round(Math.random() * 240),
            y: 0.44,
            progress: 0,
            completed: false,
          }
        : null;
      this.playerGold = (cfg.initialPlayerGold ?? 750) + (this.endlessBlessings.rally_cry || 0) * 200;
      this.enemyGold = 0;
      enemyStatueHp = 0;
      this.enemyColor = '#2e6b29';
      this.enemySkin = 'classic';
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
      // Fix Hacker.exe Double Final Boss bug: if hasFinalBossAt50 is true, spawn Final Boss ONLY at 50% HP (NOT at 0% HP QTE)!
      this.hasFinalBoss = false;

      isTournamentCenterRock = mType === 'barricades';

      if (mType === 'deathmatch') {
        this.playerGold = 10000;
        this.enemyGold = 10000;
      } else if (mType === 'super_deathmatch') {
        this.playerGold = 4500;
        this.enemyGold = 4500;
        this.superDeathmatchTimer = 60;
        this.superDeathmatchDropsDone = 0;
      } else {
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

    // Determine Enemy Full-Set Statue bonus when all enemy units share a single non-classic skin!
    const enemyUnitSkins = this.getEnemyUnitSkins();
    const isHacker = cfg.tournamentOpponent?.id === 'hacker_exe';
    const hasMixedSkins =
      Boolean(enemyUnitSkins) &&
      Object.values(enemyUnitSkins!).some((sk) => sk && sk !== this.enemySkin);
    if (
      enemyStatueHp > 0 &&
      this.enemySkin !== 'classic' &&
      !this.getEnemyCosmeticSkin() &&
      !isHacker &&
      !hasMixedSkins
    ) {
      this.enemyFullSkinSet = true;
    }

    // Statues
    const bastionBonus =
      cfg.mode === 'endless_deads'
        ? (this.endlessBlessings.iron_bastion || 0) * 250 + (this.endlessBlessings.eternal_dawn || 0) * 150
        : 0;
    const playerMaxHp =
      computeStatueMaxHp(
        cfg.playerUpgrades.statueHealth,
        cfg.mode === 'multiplayer' ? 'classic' : cfg.playerStatueTexture,
        cfg.mode === 'multiplayer' ? 1800 : 1600
      ) + bastionBonus;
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
      skinOverride: this.enemyFullSkinSet ? this.enemySkin : undefined,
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

    // Gold Mines:
    // - Full Gold Rush (Tournament Gold Rush & Bonus 4): 28 center mines ONLY (no extra base mines!)
    // - Endless Deads: 2 infinite gold mines (optimal 4 miners!)
    // - Standard: 4 mines per side (+ 6 center mines on weekly goldRushCenter)
    const mineGold = cfg.mode === 'endless_deads' ? 99999 : 8800; // +300% mine durability (2200 -> 8800)
    if (fullGoldRush) {
      for (let i = 0; i < 28; i++) {
        const col = i % 7;
        const row = Math.floor(i / 7);
        const cx = WORLD_WIDTH * 0.5 - 420 + col * 140 + ((row % 2) * 42 - 21);
        const cy = 0.2 + row * 0.2 + (col % 2) * 0.04;
        this.mines.push({
          id: this.nextMineIdVal++,
          teamSide: 'neutral',
          x: cx,
          y: Math.max(0.16, Math.min(0.84, cy)),
          gold: 3600,
          maxGold: 3600,
          minerIds: [],
        });
      }
    } else if (cfg.mode === 'endless_deads') {
      for (let i = 0; i < 2; i++) {
        this.mines.push({
          id: this.nextMineIdVal++,
          teamSide: 'player',
          x: 455 + i * 135,
          y: i === 0 ? 0.3 : 0.7,
          gold: mineGold,
          maxGold: mineGold,
          infinite: true,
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
      if (goldRushCenter) {
        for (let i = 0; i < 6; i++) {
          this.mines.push({
            id: this.nextMineIdVal++,
            teamSide: 'neutral',
            x: WORLD_WIDTH * 0.5 - 250 + i * 100,
            y: i % 2 === 0 ? 0.3 : 0.7,
            gold: 12000,
            maxGold: 12000,
            minerIds: [],
          });
        }
      }
    }

    // Barricades (including Endless Deads single-night barricadeActiveTonight: barricade + 500g + full army heal!)
    let endlessFullArmyHeal = false;
    if (isTournamentCenterRock) {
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
    } else if (cfg.mode === 'endless_deads') {
      const barMult = 1 + (this.endlessBlessings.iron_bastion || 0) * 0.25;
      if (cfg.barricadeActiveTonight === true) {
        const lv = Math.max(2, cfg.barricadeLevel || 2);
        const maxHp = Math.round(([0, 1000, 2000, 3000][lv] || 2000) * barMult);
        const startHp =
          cfg.barricadeHp && cfg.barricadeHp > 0
            ? Math.min(maxHp, Math.round(cfg.barricadeHp * barMult))
            : maxHp;
        this.barricades.push({
          team: 'player',
          x: WORLD_WIDTH * 0.45,
          hp: startHp,
          maxHp,
          level: lv,
        });
        // Note: +500g is already granted once in SaveManager.buyBarricadeTonight()!
        endlessFullArmyHeal = true;
      } else if (cfg.barricadeActiveTonight === undefined && (cfg.barricadeLevel || 0) > 0) {
        const lv = cfg.barricadeLevel || 1;
        const maxHp = Math.round(([0, 700, 1400, 2400][lv] || 700) * barMult);
        this.barricades.push({
          team: 'player',
          x: 920,
          hp: cfg.barricadeHp && cfg.barricadeHp > 0 ? Math.min(maxHp, Math.round(cfg.barricadeHp * barMult)) : maxHp,
          maxHp,
          level: lv,
        });
      }
    }

    // Initial Player Army (preserves ALL surviving units overnight in Endless Deads!)
    if (cfg.initialPlayerArmy && cfg.initialPlayerArmy.length > 0) {
      cfg.initialPlayerArmy.forEach((entry, idx) => {
        const u = this.spawnUnit(entry.type, 'player', 360 + (idx % 7) * 42, 0.22 + (idx % 4) * 0.17, {
          skin: entry.skin,
          isSummonedSpell: entry.isSummonedSpell,
        });
        u.hp = endlessFullArmyHeal
          ? u.maxHp
          : Math.max(10, Math.round(u.maxHp * Math.min(1, entry.hpRatio)));
      });
    } else if (!isSuperDeathmatch) {
      // Official SW:L: Super Deathmatch starts with 0 Miners; Full Gold Rush starts with 14 Miners; standard starts with 2!
      const startMiners = fullGoldRush ? 14 : goldRushCenter ? 6 : 2;
      for (let i = 0; i < startMiners; i++) {
        this.spawnUnit('miner', 'player', 350 + (i % 7) * 34, 0.22 + (i % 4) * 0.18);
      }
    }

    // Endless Golden Guard blessing: spawn free Golden Spearton / Archidon defenders each night!
    if (cfg.mode === 'endless_deads') {
      const guardStacks = this.endlessBlessings.spectral_ally || 0;
      if (guardStacks >= 1) {
        const g1 = this.spawnUnit('golden_spearton', 'player', 540, 0.44, { skin: 'classic' });
        g1.isGhostAlly = true;
      }
      if (guardStacks >= 2) {
        const g2 = this.spawnUnit('golden_archidon', 'player', 470, 0.30, { skin: 'classic' });
        g2.isGhostAlly = true;
      }
      if (guardStacks >= 3) {
        const g3 = this.spawnUnit('golden_spearton', 'player', 560, 0.62, { skin: 'classic' });
        g3.isGhostAlly = true;
      }
      if (cfg.endlessGriffonTonight) {
        const grif = this.spawnUnit('griffon', 'player', 500, 0.48, { skin: 'classic', isChampion: true });
        grif.isGhostAlly = true;
      }
    }

    if (endlessFullArmyHeal) {
      this.pushBanner(
        cfg.language === 'en'
          ? 'BARRICADE DEPLOYED! FULL ARMY HEAL!'
          : '路障已部署！全軍生命恢復！',
        '#66ff9e'
      );
    }

    // Initial Enemy Units (+ Bonus 4 14 starting miners + Bonus 6 enemyInitialAllies!)
    const initialEnemies: Partial<Record<UnitType, number>> = {
      ...(cfg.stage?.enemyInitialUnits ||
        cfg.weeklyMission?.enemyInitialUnits ||
        (cfg.mode === 'tournament' || cfg.mode === 'multiplayer'
          ? isSuperDeathmatch
            ? {}
            : fullGoldRush
            ? { miner: 14 }
            : { miner: 2 }
          : {})),
    };
    if (fullGoldRush && (initialEnemies.miner || 0) < 14 && enemyStatueHp > 0) {
      initialEnemies.miner = 14;
    }
    for (const [uType, count] of Object.entries(initialEnemies)) {
      const n = count || 0;
      for (let i = 0; i < n; i++) {
        this.spawnUnit(uType as UnitType, 'enemy', WORLD_WIDTH - 350 - (i % 7) * 34, 0.22 + (i % 4) * 0.18);
      }
    }

    // Initial Enemy Allies (e.g., Bonus 6 initial Deadkai)
    const initialAllies = cfg.enemyInitialAllies || cfg.stage?.enemyInitialAllies;
    if (initialAllies) {
      let allyIdx = 0;
      for (const [uType, count] of Object.entries(initialAllies)) {
        const n = count || 0;
        for (let i = 0; i < n; i++) {
          this.spawnUnit(
            uType as UnitType,
            'enemy',
            WORLD_WIDTH - 460 - allyIdx * 36,
            0.3 + (allyIdx % 3) * 0.2
          );
          allyIdx++;
        }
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
    const lang = cfg.language === 'en' ? 'en' : 'zh-TW';
    const bannerTitle =
      cfg.mode === 'multiplayer'
        ? cfg.multiplayerRole === 'local'
          ? lang === 'en'
            ? 'Local 1v1 PvP!'
            : '本機雙人 1v1 開戰！'
          : `${cfg.multiplayerHostName || 'P1'} VS ${cfg.multiplayerGuestName || 'P2'}`
        : cfg.stage
        ? cfg.stage.name[lang]
        : cfg.tournamentOpponent
        ? `VS ${cfg.tournamentOpponent.name}`
        : cfg.mode === 'endless_deads'
        ? lang === 'en'
          ? `NIGHT ${cfg.endlessNight || 1}`
          : `第 ${cfg.endlessNight || 1} 夜`
        : cfg.weeklyMission
        ? cfg.weeklyMission.name[lang]
        : 'BATTLE START!';
    this.pushBanner(bannerTitle, '#ffe84d');
    if (cfg.mode === 'endless_deads' && this.endlessMutator !== 'calm') {
      const mut = ENDLESS_MUTATORS[this.endlessMutator];
      this.pushBanner(`${mut.icon} ${mut.name[lang]} · ${mut.rewardText[lang]}`, mut.accent);
    }

    // Audio track (do NOT spoil 'boss' BGM at match start in Last Stand; switch to 'boss' when Final Boss awakens!)
    if (this.biome === 'dead_forest') soundEngine.playTrack('deads');
    else if (this.config.mode === 'tournament') soundEngine.playTrack('tournament');
    else if (this.objective === 'survive_sunset' || this.objective === 'survive_wave') soundEngine.playTrack('ambush');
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
    const skin =
      team === 'player'
        ? this.config.playerEquippedSkins[type]
        : this.getEnemyUnitSkins()?.[actualType] || this.getEnemyUnitSkins()?.[type] || this.enemySkin;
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
    // Enforce stage unit bans (e.g. Bonus 1 blocks player training Magikill!)
    if (team === 'player' && this.getBannedPlayerUnits().includes(type)) return false;

    const queue = team === 'player' ? this.playerQueue : this.enemyQueue;
    if (queue.length >= 8) return false;

    const actualType: UnitType =
      team === 'player' && this.config.useClubmen && type === 'swordwrath' ? 'clubman' : type;
    const popWeight = UNIT_STATS[actualType].population;
    if (this.getPopulation(team) + popWeight > MAX_POPULATION) return false;

    const upgrades = team === 'player' ? this.config.playerUpgrades : this.enemyUpgrades;
    const skin =
      team === 'player'
        ? this.config.playerEquippedSkins[type]
        : this.getEnemyUnitSkins()?.[actualType] || this.getEnemyUnitSkins()?.[type] || this.enemySkin;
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
    // Authentic Super Deathmatch (Tournament & Multiplayer): 18x near-instant training speed!
    if (this.isSuperDeathmatch()) {
      time = Math.max(0.18, time / 18);
    }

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
        const hasSpeartons = this.units.some(
          (u) =>
            u.team === 'player' &&
            u.state !== 'dead' &&
            (u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton')
        );
        soundEngine.playWarHorn(cmd, hasSpeartons);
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
    const enemyUnitSkins = this.getEnemyUnitSkins();
    let skin: SkinId =
      options.skin ||
      (team === 'player'
        ? isOrder
          ? this.config.playerEquippedSkins[type as OrderUnitType]
          : 'classic'
        : enemyUnitSkins?.[type] || this.enemySkin);

    // Hacker.exe chaotic multiSkins + unitScaleOverride hacks!
    let multiSkins: SkinId[] | undefined;
    let unitScaleOverride: number | undefined;
    if (team === 'enemy' && this.config.tournamentOpponent?.id === 'hacker_exe' && !options.skin && type !== 'minion') {
      const hackerPool: SkinId[] = ['lava', 'ice', 'voltaic', 'vamp', 'undead', 'pyroblaze', 'savage'];
      const shuffled = [...hackerPool].sort(() => Math.random() - 0.5);
      skin = shuffled[0];
      multiSkins = shuffled.slice(0, 2 + Math.floor(Math.random() * 2));
      if (type !== 'final_boss') {
        unitScaleOverride = +(0.8 + Math.random() * 0.55).toFixed(2);
      }
    }

    // Cosmetic skin override (e.g. Stage 5 Leaf-Sword visual look with zero Leaf stat perks!)
    const enemyCosmetic = team === 'enemy' && !options.skin ? this.getEnemyCosmeticSkin() : undefined;

    const statueModel = team === 'player' ? this.playerStatue.model : this.enemyStatue.model;
    const eff = computeUnitEffectiveStats(type, upgrades, skin, statueModel === 'giant');

    // Official SW:L Difficulty, Endless Deads & Tournament Avatar HP/DMG scaling
    let baseHp = eff.hp;
    // Endless Deads Spearton Dead ramps smoothly from 750 (N4) to 2000 (N8+)
    if (this.config.mode === 'endless_deads' && team === 'enemy' && type === 'spearton_dead') {
      baseHp = getEndlessSpeartonDeadBaseHp(this.config.endlessNight || 1);
    }

    let hpMult = 1;
    let dmgMult = 1;
    // Official Tournament Magikill Avatar: Magikill has 2x HP!
    if (team === 'player' && this.config.tournamentAvatar === 'magikill' && type === 'magikill') {
      hpMult *= 2.0;
    }
    // Endless Deads late-game allied scaling (Dawn Temper N8+, Veteran Rank, War Veterancy, Eternal Dawn!)
    if (team === 'player' && this.config.mode === 'endless_deads') {
      const aScale = getEndlessAlliedScalingMult(
        this.config.endlessNight || 1,
        this.config.endlessVeteranRank || 0,
        this.endlessBlessings
      );
      hpMult *= aScale.hpMult;
      dmgMult *= aScale.dmgMult;
    }
    if (team === 'enemy') {
      if (this.config.mode === 'endless_deads') {
        const em = getEndlessDifficultyMultipliers(this.config.difficulty);
        const n = this.config.endlessNight || 1;
        hpMult *= em.hpMult * (1 + (n - 1) * 0.12);
        dmgMult *= em.dmgMult * (1 + (n - 1) * 0.08);
      } else if (this.config.difficulty === 'hard') {
        hpMult *= 1.3;
        dmgMult *= 1.3;
      } else if (this.config.difficulty === 'insane') {
        hpMult *= 1.6;
        dmgMult *= 1.6;
      }
      if (options.isChampion) {
        hpMult *= 2.4;
        dmgMult *= 1.85;
      }
    }

    let finalSpeed = eff.speed;
    if (this.config.mode === 'endless_deads') {
      if (team === 'enemy' && this.endlessMutator === 'blood_rain') {
        finalSpeed = Math.round(finalSpeed * 1.12);
      } else if (team === 'player' && this.endlessMutator === 'necrotic_frost') {
        finalSpeed = Math.round(finalSpeed * 0.94);
      }
    }

    const finalHp = Math.round(baseHp * hpMult);
    const id = this.nextUnitIdVal++;
    const unit: BattleUnit = {
      id,
      type,
      team,
      skin,
      cosmeticSkin: enemyCosmetic,
      multiSkins,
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
      attackTimer: 0.08 + ((id * 37) % 100) / 100 * 0.45, // Organic attack phase stagger!
      moveSpeed: finalSpeed,
      sizeScale: options.isChampion ? eff.sizeScale * 1.24 : eff.sizeScale,
      unitScaleOverride,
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
      isCrawling: false,
      hasSpear: true,
      leapCooldown: 0,
      headbuttCooldown: 0,
      headbuttAnimTimer: 0,
      headbuttHitApplied: false,
      earthquakeCooldown: 0,
      earthquakeAnimTimer: 0,
      stompHitApplied: false,
      summonCooldown: 2.0,
      pounceCooldown: 1.5,
      isBlocking: false,
      blockChance: eff.blockChance,
      weaponTier: eff.weaponTier,
      armorTier: eff.armorTier,
      shieldTier: eff.shieldTier,
      stunTimer: 0,
      slowTimer: 0,
      freezeTimer: 0,
      burnTimer: 0,
      burnTickTimer: 0,
      lavaBurnDmg: 0,
      lavaBurnTickTimer: 0,
      poisonTimer: 0,
      poisonTickTimer: 0,
      rageTimer: 0,
      madnessTimer: 0,
      voltaicCharge: 0,
      pyroTags: 0,
      hitFlashTimer: 0,
      deathTimer: 0,
      deathDuration: 0,
      riseProgress: 1,
      jumpZ: 0,
      jumpVz: 0,
      aimAngle: 0.08,
      bowDraw: 0,
      nockAnimTimer: 0,
      shieldRecoilTimer: 0,
      recoilTimer: 0,
      mineAnimTimer: 0,
      mineSwingDur: 0.45,
      depositAnimTimer: 0,
      spearThrowAnim: 0,
      summonAnim: 0,
      mericBarrierActive: false,
      landingTimer: 0,
      crawlDropTimer: 0,
      effectiveMoveSpeed: 0,
      roarTimer: type === 'griffon' ? 0.85 : 0,
      haltClangTimer: 0,
      idleTime: 0,
      idleFlourish: 'none',
      ucSelectTimer: 0,
      spawnFade: this.elapsedTime > 0.2 ? 0.05 : 1,
      stuckArrows: [],
      summonerId: options.summonerId,
      isChampion: options.isChampion,
      isSummonedSpell: options.isSummonedSpell,
      customColor: options.customColor || (team === 'enemy' ? this.enemyColor : undefined),
    };

    this.units.push(unit);
    this.unitById.set(unit.id, unit);
    return unit;
  }

  public clearManualInput(): void {
    this.bowCharge = 0;
    this.pendingBowShot = false;
    this.wasDrawingBow = false;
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
    const prevId = this.controlledUnitId;
    this.controlledUnitId = null;
    this.clearManualInput();
    if (unitId === null) {
      if (prevId !== null) this.onLocalControlChange?.(null);
      return;
    }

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
      u.idleTime = 0;
      u.idleFlourish = 'none';
      this.controlledUnitId = u.id;
      this.manualCameraControl = false;
      this.introPanTimer = 0;
      soundEngine.playUserControl();
      if (prevId !== u.id) this.onLocalControlChange?.(u.id);
    } else if (prevId !== null) {
      this.onLocalControlChange?.(null);
    }
  }

  public setRemoteControlledUnit(unitId: number | null): void {
    if (this.remoteControlledUnitId !== null) {
      const prev = this.units.find((u) => u.id === this.remoteControlledUnitId);
      if (prev) {
        prev.isUserControlled = false;
        prev.isBlocking = false;
        prev.bowDraw = 0;
      }
    }
    this.remoteControlledUnitId = null;
    this.remoteBowCharge = 0;
    this.remotePendingBowShot = false;
    this.remoteWasDrawingBow = false;
    this.remoteManualInput.left = false;
    this.remoteManualInput.right = false;
    this.remoteManualInput.up = false;
    this.remoteManualInput.down = false;
    this.remoteManualInput.attack = false;
    this.remoteManualInput.block = false;
    this.remoteManualInput.special = false;
    this.remoteManualInput.headbutt = false;
    this.remoteManualInput.isAimingBow = false;
    this.remoteManualInput.aimMode = 'none';
    if (unitId === null) return;
    const u = this.units.find((x) => x.id === unitId && x.team === 'enemy' && x.state !== 'dead');
    if (u && UNIT_STATS[u.type].canUserControl) {
      if (u.state === 'garrisoned') {
        u.state = 'idle';
        u.x = this.enemyStatue.x - 50;
      }
      u.isUserControlled = true;
      u.ucSelectTimer = 0.48;
      u.aimAngle = 0.14;
      u.bowDraw = 0;
      this.remoteControlledUnitId = u.id;
    }
  }

  public applyRemoteUcInput(d: number[]): void {
    if (!Array.isArray(d) || d.length < 6) return;
    const bits = d[0] || 0;
    const inp = this.remoteManualInput;
    inp.left = Boolean(bits & 1);
    inp.right = Boolean(bits & 2);
    inp.up = Boolean(bits & 4);
    inp.down = Boolean(bits & 8);
    inp.attack = Boolean(bits & 16);
    inp.block = Boolean(bits & 32);
    if (bits & 64) inp.special = true;
    if (bits & 128) inp.headbutt = true;
    inp.isAimingBow = Boolean(bits & 256);
    const modeIdx = d[3] || 0;
    inp.aimMode = modeIdx === 2 ? 'stick' : modeIdx === 1 ? 'pointer' : 'none';
    inp.aimStickX = (d[4] || 0) / 100;
    inp.aimStickY = (d[5] || 0) / 100;
    if (inp.aimMode === 'pointer') {
      inp.aimWorldX = d[1] || 0;
      inp.aimWorldY = d[2] || 0;
      inp.hasPointerAim = true;
    } else {
      inp.hasPointerAim = false;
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
    const scale = u.sizeScale * (u.unitScaleOverride ?? 1);
    const startZ = 50 * scale;
    const bowScreenY = groundStartY + u.y * groundBandH - startZ;

    let facing: 1 | -1 = u.facing;
    let elev = u.aimAngle ?? 0.14;
    let power = 0.78 + this.bowCharge * 0.46;

    if (inp.aimMode === 'stick') {
      const sx = inp.aimStickX;
      const sy = -inp.aimStickY;
      if (Math.abs(sx) > 0.14) facing = sx >= 0 ? 1 : -1;
      const horiz = Math.max(0.18, Math.abs(sx));
      elev = Math.max(-0.22, Math.min(1.16, Math.atan2(sy, horiz)));
      const mag = Math.max(0.35, Math.min(1, Math.hypot(sx, sy)));
      power = 0.72 + Math.max(this.bowCharge, mag * 0.88) * 0.5;
    } else if (inp.aimMode === 'pointer' && inp.hasPointerAim) {
      const dx = inp.aimWorldX - u.x;
      if (Math.abs(dx) > 12) facing = dx >= 0 ? 1 : -1;
      const absDx = Math.max(24, Math.abs(dx));
      const dz = bowScreenY - inp.aimWorldY;
      const rawElev = Math.atan2(dz, absDx);
      const speedEst = 760 * power;
      const tFlight = Math.min(0.85, absDx / speedEst);
      const gravLift = Math.atan2(0.5 * 480 * tFlight * tFlight, absDx) * 0.78;
      elev = Math.max(-0.22, Math.min(1.16, rawElev + gravLift));
    } else {
      // Spacebar / quick fire without mouse aim: smart auto-lead nearest enemy in front
      let nearestDist = Infinity;
      let nearestTargetZ = 42;
      for (const e of this.units) {
        if (e.team === u.team || e.state === 'dead' || e.state === 'garrisoned' || e.state === 'rising') continue;
        const d = (e.x - u.x) * facing;
        if (d > 20 && d < 860 && d < nearestDist) {
          nearestDist = d;
          nearestTargetZ = 48 * e.sizeScale * (e.unitScaleOverride ?? 1);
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
    const u = this.getUnitById(this.controlledUnitId);
    if (!u || u.state === 'dead') {
      this.controlledUnitId = null;
      return null;
    }
    return u;
  }

  public triggerSpell(spellId: SpellId, team: Team = 'player'): boolean {
    if (this.finished) return false;
    const cds = team === 'enemy' ? this.enemySpellCooldowns : this.spellCooldowns;
    if ((cds[spellId] || 0) > 0) return false;
    cds[spellId] = SPELLS[spellId].cooldown;
    castSpell(this.buildCombatContext(), team, spellId);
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
      const boss = this.units.find((u) => u.id === this.finalBossUnitId);
      if (boss) {
        spawnParticles(this.buildCombatContext(), boss.x, 0.5, 160, 35, 'blood', getUnitBloodColor(boss.type), 260, 6, 1.0);
        boss.hp = 0;
        boss.state = 'dead';
        boss.deathKind = 'kneel';
        boss.deathDuration = 4.0;
        boss.deathTimer = 4.0;
      }
    }
  }

  public pushBanner(text: string, color = '#f2c94c'): void {
    this.banners.push({ text, color, timer: 3.0 });
    if (this.banners.length > 3) this.banners.shift();
  }

  private startSpearThrow(unit: BattleUnit, tx: number, ty: number): void {
    if (!unit.hasSpear || (unit.spearThrowAnim && unit.spearThrowAnim > 0)) return;
    unit.spearThrowAnim = 0.001;
    unit.isBlocking = false;
    if (unit.state === 'attack') {
      unit.state = 'idle';
      unit.attackAnimProgress = 0;
    }
    this.pendingSpearThrows.set(unit.id, { tx, ty, launched: false });
  }

  private startSummonRitual(unit: BattleUnit): void {
    if (unit.summonAnim && unit.summonAnim > 0) return;
    unit.summonAnim = 0.001;
    unit.isBlocking = false;
    if (unit.state === 'attack') {
      unit.state = 'idle';
      unit.attackAnimProgress = 0;
    }
    if (unit.type === 'magikill') {
      soundEngine.playMagikillSummon();
    } else if (unit.type === 'kai_rider') {
      soundEngine.playKaiAttack();
    } else if (unit.type === 'deadkai') {
      soundEngine.playDeadkaiReaper();
    }
    this.pendingSummons.set(unit.id, { spawned: false });
  }

  private completeSummonRitual(ctx: AIUpdateContext, unit: BattleUnit): void {
    const forwardDir: 1 | -1 = unit.team === 'player' ? 1 : -1;
    if (unit.type === 'magikill') {
      const activeMinions = this.units.filter(
        (u) => u.team === unit.team && u.type === 'minion' && u.summonerId === unit.id && u.state !== 'dead'
      ).length;
      const cap = ctx.maxMinionsPerMagikill[unit.team];
      if (activeMinions >= cap) return;
      // Official Tournament Magikill Avatar: summons 2 Minions at once!
      const summonCount =
        unit.team === 'player' && this.config.tournamentAvatar === 'magikill'
          ? Math.min(2, cap - activeMinions)
          : 1;
      for (let s = 0; s < summonCount; s++) {
        const sx = Math.max(85, Math.min(WORLD_WIDTH - 85, unit.x + unit.facing * (28 + s * 18)));
        const sy = Math.max(0.15, Math.min(0.85, unit.y + (Math.random() - 0.5) * 0.2));
        // NEVER leak Magikill's skin onto summoned Minions (always 'classic') & spawn in 'rising' state!
        const minion = this.spawnUnit('minion', unit.team, sx, sy, {
          skin: 'classic',
          summonerId: unit.id,
        });
        minion.state = 'rising';
        minion.riseProgress = 0;
        spawnParticles(ctx, sx, sy, 12, 10, 'smoke', '#9d6bff', 85, 5, 0.55);
      }
      return;
    }

    if (unit.type === 'deadkai') {
      const targetEnemy = findNearestEnemy(ctx, unit, 900);
      const spawnX = targetEnemy
        ? Math.max(260, Math.min(WORLD_WIDTH - 260, targetEnemy.x - forwardDir * 110))
        : Math.max(200, Math.min(WORLD_WIDTH - 200, unit.x + forwardDir * 120));
      const riser = this.spawnUnit('riser_dead', unit.team, spawnX, 0.25 + Math.random() * 0.5, {
        skin: 'classic',
        isSummonedSpell: true,
      });
      riser.state = 'rising';
      riser.riseProgress = 0;
      spawnParticles(ctx, spawnX, riser.y, 6, 10, 'smoke', '#4b3b2f', 90, 5, 0.55);
      return;
    }

    if (unit.type === 'kai_rider') {
      // Kai Rider kneels and summons 4-6 Riser Deads directly beneath itself ignoring pop cap!
      // Friendly Kai Rider Risers scale with Endless night!
      const count = 4 + Math.floor(Math.random() * 3); // 4..6
      const night = this.config.mode === 'endless_deads' ? this.config.endlessNight || 1 : 1;
      for (let i = 0; i < count; i++) {
        const rx = Math.max(180, Math.min(WORLD_WIDTH - 180, unit.x + (Math.random() - 0.5) * 150));
        const ry = Math.max(0.16, Math.min(0.84, 0.2 + Math.random() * 0.6));
        const riser = this.spawnUnit('riser_dead', unit.team, rx, ry, {
          skin: 'classic',
          isSummonedSpell: true,
        });
        if (unit.team === 'player' && this.config.mode === 'endless_deads' && night > 1) {
          const hpScale = 1 + (night - 1) * 0.12;
          const dmgScale = 1 + (night - 1) * 0.08;
          riser.maxHp = Math.round(riser.maxHp * hpScale);
          riser.hp = riser.maxHp;
          riser.damage = riser.damage * dmgScale;
        }
        riser.state = 'rising';
        riser.riseProgress = 0;
        spawnParticles(ctx, rx, ry, 6, 8, 'smoke', '#4b3b2f', 85, 5, 0.55);
      }
      ctx.shakeCamera(5.5);
    }
  }

  private tryActivateMericBarrier(ctx: AIUpdateContext, unit: BattleUnit): boolean {
    let st = this.mericBarriers.get(unit.id);
    if (!st) {
      st = { active: 0, cd: 0 };
      this.mericBarriers.set(unit.id, st);
    }
    if (st.cd > 0 || st.active > 0) return false;
    st.active = 3.5;
    st.cd = 12.0;
    unit.mericBarrierActive = true;
    soundEngine.playSpellCast();
    ctx.particles.push({
      x: unit.x,
      y: unit.y,
      z: 28,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 95,
      color: '#72e6ff',
      alpha: 0.85,
      life: 0.45,
      maxLife: 0.45,
      gravity: 0,
      kind: 'ring',
    });
    spawnParticles(ctx, unit.x, unit.y, 30, 8, 'spark', '#9ef0ff', 100, 3.5, 0.5);
    addFloatingText(ctx, unit.x, unit.y, 58, 'BARRIER!', '#72e6ff', 0.9, 0.75);
    return true;
  }

  public getUnitById(id: number): BattleUnit | null {
    const cached = this.unitById.get(id);
    if (cached) return cached;
    for (let i = 0; i < this.units.length; i++) {
      if (this.units[i].id === id) {
        this.unitById.set(id, this.units[i]);
        return this.units[i];
      }
    }
    return null;
  }

  private syncUnitAndFormationCaches(): void {
    this.unitById.clear();
    for (let i = 0; i < this.units.length; i++) {
      this.unitById.set(this.units[i].id, this.units[i]);
    }
    this.formationSlots.clear();
    buildFormationSlots(this.units, WORLD_WIDTH, 'player', this.playerStatue, 1, this.formationSlots);
    buildFormationSlots(this.units, WORLD_WIDTH, 'enemy', this.enemyStatue, -1, this.formationSlots);
  }

  private buildCombatContext(): AIUpdateContext {
    if (!this.combatCtx) {
      this.combatCtx = {
        worldWidth: WORLD_WIDTH,
        units: this.units,
        mines: this.mines,
        barricades: this.barricades,
        projectiles: this.projectiles,
        particles: this.particles,
        floatingTexts: this.floatingTexts,
        earthquakeWaves: this.earthquakeWaves,
        playerStatue: this.playerStatue,
        enemyStatue: this.enemyStatue,
        playerCommand: this.playerCommand,
        enemyCommand: this.enemyCommand,
        minerHustleTimer: this.minerHustleTimer,
        goldenStatueBonus: {
          player: this.playerStatue.texture === 'golden',
          enemy: this.enemyStatue.texture === 'golden',
        },
        playerUpgradesMinerSpeed:
          (1 + this.config.playerUpgrades.minerPickaxe * 0.2) *
          (1 + (this.endlessBlessings.golden_tithe || 0) * 0.15),
        enemyUpgradesMinerSpeed: 1 + this.enemyUpgrades.minerPickaxe * 0.2,
        maxMinionsPerMagikill: {
          player: 2 + this.config.playerUpgrades.magikillMinions,
          enemy: 2 + this.enemyUpgrades.magikillMinions,
        },
        humanControlledUnitId: this.controlledUnitId,
        bloodEnabled: this.bloodEnabled,
        tournamentAvatar: this.config.tournamentAvatar,
        formationSlots: this.formationSlots,
        endlessMutator: this.config.mode === 'endless_deads' ? this.endlessMutator : undefined,
        endlessBlessings: this.config.mode === 'endless_deads' ? this.endlessBlessings : undefined,
        endlessSilverCoating: this.config.mode === 'endless_deads' ? Boolean(this.config.endlessSilverCoating) : false,
        onGainEndlessEnergy: (amt) => this.gainEndlessEnergy(amt),
        shakeCamera: (amt: number) => {
          this.shakeAmount = Math.max(this.shakeAmount, amt);
        },
        onHitStop: (dur: number) => {
          this.hitStopTimer = Math.max(this.hitStopTimer, dur);
        },
        addGroundDecal: (decal) => this.addGroundDecal(decal),
        spawnEarthquakeWave: (caster) => this.spawnEarthquakeWave(caster),
        spawnUnit: (t, team, x, y, opts) => this.spawnUnit(t, team, x, y, opts),
        spawnScrap: (x, y, goldValue) => {
          this.scraps.push({ id: this.nextScrapIdVal++, x, y, goldValue, life: 22, kind: 'scrap' });
        },
        spawnLootPickup: (x, y, kind, goldValue, bonusGems) => {
          this.spawnLootPickup(x, y, kind, goldValue ?? 0, bonusGems ?? 0);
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
            if (this.objective !== 'destroy_statue') {
              let bounty =
                this.config.mode === 'endless_deads'
                  ? getEndlessKillBounty(victim.type, Boolean(victim.isChampion))
                  : Math.max(12, Math.round(UNIT_STATS[victim.type].population * 22 + 12));
              if (this.config.mode === 'endless_deads') {
                const titheMult = 1 + (this.endlessBlessings.golden_tithe || 0) * 0.25;
                const tideMult = this.endlessMutator === 'flesh_tide' ? 1.2 : 1.0;
                bounty = Math.round(bounty * titheMult * tideMult);
              }
              this.playerGold += bounty;
            }
            if (this.config.mode === 'endless_deads') {
              // Tactical Support War Energy gain on kills
              const isBig =
                victim.isChampion ||
                victim.type === 'giant_dead' ||
                victim.type === 'giant_spearton_dead' ||
                victim.type === 'deadkai';
              this.gainEndlessEnergy(isBig ? 11 : 2.6);

              // Combo Streak & Milestones!
              this.endlessCombo += 1;
              this.endlessComboTimer = 5.5;
              if (this.endlessCombo > this.endlessComboBest) {
                this.endlessComboBest = this.endlessCombo;
              }
              const isEn = this.config.language === 'en';
              if (this.endlessCombo === 10) {
                this.playerGold += 60;
                this.spawnLootPickup(victim.x, victim.y, 'heal_orb', 0, 0);
                this.pushBanner(isEn ? '🔥 10 COMBO! +60g & HEAL ORB!' : '🔥 10 連殺！+60g 與治癒球！', '#ffe44d');
              } else if (this.endlessCombo === 20) {
                this.playerGold += 120;
                this.spawnLootPickup(victim.x, victim.y, 'rage_scroll', 0, 0);
                this.pushBanner(isEn ? '🔥 20 COMBO! +120g & RAGE SCROLL!' : '🔥 20 連殺！+120g 與狂戰卷軸！', '#ff8b3d');
              } else if (this.endlessCombo === 35) {
                this.triggerHolyNova(this.playerStatue.x + 120, 150, 480);
                this.spawnLootPickup(victim.x, victim.y, 'gold_chest', 200, 0);
                this.pushBanner(isEn ? '⚡ 35 COMBO! HOLY NOVA & CHEST!' : '⚡ 35 連殺！聖光爆裂與寶箱！', '#fff08a');
              } else if (this.endlessCombo === 50) {
                this.spawnLootPickup(victim.x, victim.y, 'relic_gem', 250, 5);
                this.spawnUnit('golden_archidon', 'player', 210, 0.44, { skin: 'classic' });
                this.pushBanner(isEn ? '👑 50 COMBO! RELIC GEM & GOLDEN ARCHIDON!' : '👑 50 連殺！寶石遺物與黃金弓手援軍！', '#d9a6ff');
              } else if (this.endlessCombo === 75) {
                this.spawnLootPickup(victim.x, victim.y, 'relic_gem', 350, 10);
                const grif = this.spawnUnit('griffon', 'player', 260, 0.48, { skin: 'classic', isChampion: true });
                grif.isGhostAlly = true;
                this.gainEndlessEnergy(35);
                this.pushBanner(
                  isEn ? '🦁 75 COMBO! GRIFFON DESCENDS & +10💎!' : '🦁 75 連殺！巨獸獅鷲降臨與 +10💎！',
                  '#ffe066'
                );
              }

              // Holy Nova Blessing (every 15 kills!)
              const novaStacks = this.endlessBlessings.holy_nova || 0;
              if (novaStacks > 0) {
                this.endlessHolyNovaKillAcc += 1;
                if (this.endlessHolyNovaKillAcc >= 15) {
                  this.endlessHolyNovaKillAcc = 0;
                  this.triggerHolyNova(this.playerStatue.x + 90, 125 + (novaStacks - 1) * 55, 380 + (novaStacks - 1) * 90);
                }
              }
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
            gold: 20000,
            maxGold: 20000,
            minerIds: [],
          });
        },
        setGlobalBuff: (team, buff, dur) => {
          if (buff === 'minerHustle') this.minerHustleTimer[team] = Math.max(this.minerHustleTimer[team], dur);
          else if (buff === 'trainingHaste') this.trainingHasteTimer[team] = Math.max(this.trainingHasteTimer[team], dur);
          else if (buff === 'archidonRain') this.archidonRainTimer[team] = Math.max(this.archidonRainTimer[team], dur);
          else if (buff === 'healAll') {
            this.healAllTimer[team] = Math.max(this.healAllTimer[team], dur);
            this.healAllTick[team] = 1.0;
          }
        },
        getStatueModel: (team) => (team === 'player' ? this.playerStatue.model : this.enemyStatue.model),
        nextProjectileId: () => this.nextProjIdVal++,
        startSpearThrow: (unit, tx, ty) => this.startSpearThrow(unit, tx, ty),
        startSummonRitual: (unit) => this.startSummonRitual(unit),
        getMagikillMeleeCd: (unitId) => this.magikillMeleeCds.get(unitId) || 0,
        setMagikillMeleeCd: (unitId, cd) => this.magikillMeleeCds.set(unitId, cd),
        tryActivateMericBarrier: (unit) => this.tryActivateMericBarrier(this.combatCtx!, unit),
        onRiserEmergenceHit: (riser) => {
          const c = this.combatCtx!;
          spawnParticles(c, riser.x, riser.y, 8, 9, 'smoke', '#594230', 95, 5, 0.5);
          for (let i = 0; i < this.units.length; i++) {
            const e = this.units[i];
            if (e.team !== riser.team && e.state !== 'dead' && e.state !== 'garrisoned' && e.state !== 'rising') {
              if (Math.abs(e.x - riser.x) <= 46) {
                applyDamageToUnit(c, riser, e, 12, { knockback: 65, stunDuration: 0.75, deathCause: 'melee' });
              }
            }
          }
        },
        scheduleNockAnim: (unit, delaySec) => {
          this.pendingNocks.set(unit.id, delaySec);
        },
      };
      return this.combatCtx;
    }

    const c = this.combatCtx;
    c.units = this.units;
    c.mines = this.mines;
    c.barricades = this.barricades;
    c.projectiles = this.projectiles;
    c.particles = this.particles;
    c.floatingTexts = this.floatingTexts;
    c.earthquakeWaves = this.earthquakeWaves;
    c.playerStatue = this.playerStatue;
    c.enemyStatue = this.enemyStatue;
    c.playerCommand = this.playerCommand;
    c.enemyCommand = this.enemyCommand;
    c.goldenStatueBonus.player = this.playerStatue.texture === 'golden';
    c.goldenStatueBonus.enemy = this.enemyStatue.texture === 'golden';
    c.playerUpgradesMinerSpeed =
      (1 + this.config.playerUpgrades.minerPickaxe * 0.2) *
      (1 + (this.endlessBlessings.golden_tithe || 0) * 0.15);
    c.enemyUpgradesMinerSpeed = 1 + this.enemyUpgrades.minerPickaxe * 0.2;
    c.maxMinionsPerMagikill.player = 2 + this.config.playerUpgrades.magikillMinions;
    c.maxMinionsPerMagikill.enemy = 2 + this.enemyUpgrades.magikillMinions;
    c.humanControlledUnitId = this.controlledUnitId;
    c.bloodEnabled = this.bloodEnabled;
    c.tournamentAvatar = this.config.tournamentAvatar;
    c.formationSlots = this.formationSlots;
    c.endlessMutator = this.config.mode === 'endless_deads' ? this.endlessMutator : undefined;
    c.endlessBlessings = this.config.mode === 'endless_deads' ? this.endlessBlessings : undefined;
    c.endlessSilverCoating = this.config.mode === 'endless_deads' ? Boolean(this.config.endlessSilverCoating) : false;
    return c;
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
          const desired = Math.max(
            0,
            Math.min(WORLD_WIDTH - this.viewportWidth, this.finaleFocusX - this.viewportWidth * 0.5)
          );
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

    // Online Multiplayer Guest: Host is authoritative; Guest runs 60fps dead-reckoning + instant local UC prediction!
    if (this.config.mode === 'multiplayer' && this.config.multiplayerRole === 'guest') {
      this.hitStopTimer = 0;
      this.elapsedTime += clampedDt;
      for (const s of Object.keys(this.spellCooldowns) as SpellId[]) {
        if ((this.spellCooldowns[s] || 0) > 0) {
          this.spellCooldowns[s] = Math.max(0, (this.spellCooldowns[s] || 0) - clampedDt);
        }
      }
      for (let i = this.banners.length - 1; i >= 0; i--) {
        this.banners[i].timer -= clampedDt;
        if (this.banners[i].timer <= 0) this.banners.splice(i, 1);
      }
      if (this.shakeAmount > 0) this.shakeAmount = Math.max(0, this.shakeAmount - clampedDt * 26);

      const blend = 1 - Math.exp(-clampedDt * 16);
      const ucBlend = 1 - Math.exp(-clampedDt * 10);
      const inp = this.manualInput;
      const mx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      const my = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
      const predictWin = this.guestInterpWindowSec || 0.22;

      let activeGuestUc: BattleUnit | null = null;
      for (let i = this.units.length - 1; i >= 0; i--) {
        const u = this.units[i];
        if (u.freezeTimer <= 0 && u.stunTimer <= 0) {
          u.animTime += clampedDt;
        }
        if (u.spawnFade !== undefined && u.spawnFade < 1) {
          u.spawnFade = Math.min(1, u.spawnFade + clampedDt * 3.2);
        }
        if (u.hitFlashTimer > 0) u.hitFlashTimer = Math.max(0, u.hitFlashTimer - clampedDt);
        if (u.ucSelectTimer && u.ucSelectTimer > 0) u.ucSelectTimer = Math.max(0, u.ucSelectTimer - clampedDt);
        if (u.state === 'dead') {
          u.deathTimer = Math.max(0, u.deathTimer - clampedDt);
          if (u.jumpZ > 0 || u.jumpVz !== 0) {
            u.jumpZ = Math.max(0, u.jumpZ + u.jumpVz * clampedDt);
            u.jumpVz -= 980 * clampedDt;
            if (u.jumpZ <= 0) u.jumpVz = 0;
          }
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

        // Instant client-side prediction for Guest's own User Controlled unit (0ms responsiveness!)
        if (u.id === this.controlledUnitId) {
          activeGuestUc = u;
          if (mx !== 0 || my !== 0) {
            const predSpd = u.moveSpeed * 1.15;
            u.x = Math.max(70, Math.min(WORLD_WIDTH - 70, u.x + mx * predSpd * clampedDt));
            u.y = Math.max(0.1, Math.min(0.9, u.y + my * 0.42 * clampedDt));
            if (mx !== 0) u.facing = mx > 0 ? 1 : -1;
            if (u.state === 'idle') u.state = 'move';
          }
          const it = this.guestInterp.get(u.id);
          if (it) {
            it.age += clampedDt;
            u.x += (it.tx - u.x) * ucBlend;
            u.y += (it.ty - u.y) * ucBlend;
            u.jumpZ += (it.tz - u.jumpZ) * blend;
          }
          continue;
        }

        const it = this.guestInterp.get(u.id);
        if (it) {
          it.age += clampedDt;
          const canPredict = it.age <= predictWin && (u.state === 'move' || u.state === 'return_gold');
          const predX = it.tx + (canPredict ? it.vx * it.age : 0);
          u.x += (predX - u.x) * blend;
          u.y += (it.ty - u.y) * blend;
          u.jumpZ += (it.tz - u.jumpZ) * blend;
        }
      }

      // Smooth local ballistic extrapolation matching Host gravity (preserve turret_laser beams!)
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        if (pr.kind === 'turret_laser') {
          pr.life = (pr.life ?? 0.22) - clampedDt;
          if (pr.life <= 0) this.projectiles.splice(i, 1);
          continue;
        }
        if (!pr.trail) pr.trail = [];
        pr.trail.push({ x: pr.x, z: pr.z });
        const maxLen = pr.isCastleArrow || pr.isArrowRain ? 12 : 6;
        if (pr.trail.length > maxLen) pr.trail.shift();
        const grav = pr.kind === 'toxic_glob' ? 540 : 480;
        pr.x += pr.vx * clampedDt;
        pr.z += pr.vz * clampedDt;
        pr.vz -= grav * clampedDt;
        if (pr.z < -8 || pr.x < -80 || pr.x > WORLD_WIDTH + 80) this.projectiles.splice(i, 1);
      }
      this.updateParticlesAndTexts(clampedDt);
      if (activeGuestUc && !this.manualCameraControl) {
        this.targetCameraX = activeGuestUc.x - this.viewportWidth * 0.52;
      }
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

    this.syncUnitAndFormationCaches();
    const ctx = this.buildCombatContext();

    // Last Stand Dramatic 1.8s Fake Stone Giant -> Final Boss Smash Reveal!
    if (this.bossIntroActive) {
      this.updateFinalBossIntro(ctx, clampedDt);
    }

    // Decay per-unit auxiliary ability cooldown maps (skip empty maps)
    if (this.magikillMeleeCds.size > 0) {
      for (const [id, cd] of this.magikillMeleeCds.entries()) {
        const next = cd - clampedDt;
        if (next <= 0) this.magikillMeleeCds.delete(id);
        else this.magikillMeleeCds.set(id, next);
      }
    }
    if (this.mericBarriers.size > 0) {
      for (let i = 0; i < this.units.length; i++) {
        if (this.units[i].mericBarrierActive) this.units[i].mericBarrierActive = false;
      }
      for (const [id, st] of this.mericBarriers.entries()) {
        if (st.active > 0) {
          st.active = Math.max(0, st.active - clampedDt);
          const m = this.unitById.get(id);
          if (m && m.state !== 'dead' && st.active > 0) {
            m.mericBarrierActive = true;
            if (Math.random() < 0.28) {
              spawnParticles(ctx, m.x + (Math.random() - 0.5) * 90, m.y, 18 + Math.random() * 44, 1, 'spark', '#8eeeff', 30, 2.5, 0.3);
            }
          }
        }
        if (st.cd > 0) st.cd = Math.max(0, st.cd - clampedDt);
        if (st.active <= 0 && st.cd <= 0) this.mericBarriers.delete(id);
      }
    }

    // Cooldowns & Buff timers
    for (const s of Object.keys(this.spellCooldowns) as SpellId[]) {
      if ((this.spellCooldowns[s] || 0) > 0) {
        this.spellCooldowns[s] = Math.max(0, (this.spellCooldowns[s] || 0) - clampedDt);
      }
    }
    for (const s of Object.keys(this.enemySpellCooldowns) as SpellId[]) {
      if ((this.enemySpellCooldowns[s] || 0) > 0) {
        this.enemySpellCooldowns[s] = Math.max(0, (this.enemySpellCooldowns[s] || 0) - clampedDt);
      }
    }
    for (const team of ['player', 'enemy'] as Team[]) {
      if (this.minerHustleTimer[team] > 0) this.minerHustleTimer[team] = Math.max(0, this.minerHustleTimer[team] - clampedDt);
      if (this.trainingHasteTimer[team] > 0) this.trainingHasteTimer[team] = Math.max(0, this.trainingHasteTimer[team] - clampedDt);
      if (this.archidonRainTimer[team] > 0) {
        this.archidonRainTimer[team] = Math.max(0, this.archidonRainTimer[team] - clampedDt);
        this.archidonRainTick[team] -= clampedDt;
        if (this.archidonRainTick[team] <= 0) {
          this.archidonRainTick[team] = 0.18;
          this.spawnArchidonRainArrows(ctx, team);
        }
      }
      // Heal All HoT raining beams (100 HP per tick up to 100% HP & cures Poison!)
      if (this.healAllTimer[team] > 0) {
        this.healAllTimer[team] = Math.max(0, this.healAllTimer[team] - clampedDt);
        this.healAllTick[team] -= clampedDt;
        if (this.healAllTick[team] <= 0) {
          this.healAllTick[team] = 1.0;
          for (const u of this.units) {
            if (u.team === team && u.state !== 'dead') {
              const before = u.hp;
              u.hp = Math.min(u.maxHp, u.hp + 100);
              u.poisonTimer = 0; // Cures Poison, NOT Burn!
              spawnParticles(ctx, u.x, u.y, 44, 5, 'circle', '#5ef28f', 55, 3.8, 0.55);
              if (u.hp > before) {
                addFloatingText(ctx, u.x, u.y, 50, `+${Math.round(u.hp - before)}`, '#5ef28f', 0.85, 0.65);
              }
            }
          }
        }
      }
    }

    // Official SW:L Super Deathmatch (Tournament & Multiplayer): +3,000 Gold gifted TWICE (at 60s and 120s)!
    if (this.isSuperDeathmatch() && this.superDeathmatchDropsDone < 2) {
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

    // Passive Statue Gold & Full Skin Set Statue Regeneration (+5 HP periodically for BOTH player & enemy!)
    const pRate = computePassiveGoldPerSec(this.playerStatue.crownLevel, Boolean(this.fullSetSkin));
    this.passiveGoldAcc.player += pRate * clampedDt;
    if (this.passiveGoldAcc.player >= 1) {
      const whole = Math.floor(this.passiveGoldAcc.player);
      this.playerGold += whole;
      this.passiveGoldAcc.player -= whole;
    }
    if (this.enemyStatue.hp > 0) {
      const eRate =
        computePassiveGoldPerSec(this.enemyStatue.crownLevel, this.enemyFullSkinSet) *
        (this.config.difficulty === 'insane' ? 1.3 : 1.0);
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
    if (this.enemyFullSkinSet && this.enemyStatue.hp > 0 && this.enemyStatue.hp < this.enemyStatue.maxHp) {
      this.enemyStatueRegenTimer += clampedDt;
      if (this.enemyStatueRegenTimer >= 2.5) {
        this.enemyStatueRegenTimer = 0;
        this.enemyStatue.hp = Math.min(this.enemyStatue.maxHp, this.enemyStatue.hp + 5);
      }
    }

    // Training Queues
    this.updateTrainingQueue('player', clampedDt);
    this.updateTrainingQueue('enemy', clampedDt);

    // Waves (Ambush, Endless Deads staggered streaming, Weekly)
    const bannerLang = this.config.language === 'en' ? 'en' : 'zh-TW';
    for (let wi = 0; wi < this.waves.length; wi++) {
      const w = this.waves[wi];
      if (!w.spawned && this.elapsedTime >= w.time) {
        w.spawned = true;
        if (w.announce) {
          this.pushBanner(w.announce[bannerLang], w.champion ? '#ff3c3c' : '#ff6142');
          soundEngine.playWarHorn('reinforce');
        }
        if (this.config.mode === 'endless_deads') {
          this.enqueueEndlessWave(w);
          this.endlessSpawnTimer = Math.min(this.endlessSpawnTimer, 0.05);
        } else {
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
        }
        this.enemyCommand = 'attack';
      }
    }
    this.updateEndlessSpawnQueue(clampedDt);
    this.updateEndlessEvents(ctx, clampedDt);

    // Statues (Castle Archers, Turret Lasers, Glacial/Burning Auras, Full-Set Voltaic Shield, Reinforcements)
    this.updateStatue(ctx, this.playerStatue, clampedDt);
    if (this.enemyStatue.hp > 0 || this.enemyStatue.crumbleProgress > 0) {
      this.updateStatue(ctx, this.enemyStatue, clampedDt);
    }

    // Enemy Commander AI & Enemy User Control micro (disabled in PvP Multiplayer!)
    if (this.enemyStatue.hp > 0 && this.config.mode !== 'multiplayer') {
      this.updateEnemyCommanderAI(ctx, clampedDt);
    }
    if (this.getEnemyUsesUserControl() && this.config.mode !== 'multiplayer') {
      this.updateEnemyUserControl(ctx, clampedDt);
    }

    // Propagating Earthquake Waves
    this.updateEarthquakeWaves(ctx, clampedDt);

    // Update Units (Timers, Status Effects, Manual Control, AI, Dead Gravity!)
    for (let i = 0; i < this.units.length; i++) {
      this.updateSingleUnit(ctx, this.units[i], clampedDt);
    }
    // Soft unit separation so soldiers keep readable formation spacing & frontal melee stances!
    this.resolveUnitSeparation(clampedDt);

    // Remove expired corpses in-place & clean stale maps only when needed
    let writeIdx = 0;
    let removedAny = false;
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (u.state === 'dead' && u.deathTimer <= 0) {
        this.unitById.delete(u.id);
        removedAny = true;
      } else {
        this.units[writeIdx++] = u;
      }
    }
    if (removedAny) {
      this.units.length = writeIdx;
      if (this.pendingSpearThrows.size > 0) {
        for (const id of this.pendingSpearThrows.keys()) {
          if (!this.unitById.has(id)) this.pendingSpearThrows.delete(id);
        }
      }
      if (this.pendingSummons.size > 0) {
        for (const id of this.pendingSummons.keys()) {
          if (!this.unitById.has(id)) this.pendingSummons.delete(id);
        }
      }
      if (this.pendingNocks.size > 0) {
        for (const id of this.pendingNocks.keys()) {
          if (!this.unitById.has(id)) this.pendingNocks.delete(id);
        }
      }
      if (this.pendingMineHits.size > 0) {
        for (const id of this.pendingMineHits.keys()) {
          if (!this.unitById.has(id)) this.pendingMineHits.delete(id);
        }
      }
    }

    // Scrap & Endless Loot Pickups (UC magnet pull + allied units collect Endless relics!)
    const controlled = this.getControlledUnit();
    if (this.controlledUnitId !== null && !controlled) {
      this.controlledUnitId = null;
      this.clearManualInput();
    }
    for (let i = this.scraps.length - 1; i >= 0; i--) {
      const sc = this.scraps[i];
      sc.life -= clampedDt;
      const kind = sc.kind || 'scrap';
      let picked = false;
      if (controlled && Math.abs(controlled.x - sc.x) < (kind === 'scrap' ? 42 : 76)) {
        picked = true;
      } else if (kind !== 'scrap') {
        for (let ui = 0; ui < this.units.length; ui++) {
          const u = this.units[ui];
          if (u.team === 'player' && u.state !== 'dead' && u.state !== 'garrisoned' && Math.abs(u.x - sc.x) < 52) {
            picked = true;
            break;
          }
        }
      }

      if (picked) {
        if (kind === 'scrap') {
          this.playerGold += sc.goldValue;
          soundEngine.playGoldClink();
          addFloatingText(ctx, sc.x, sc.y, 35, `+${sc.goldValue}g SCRAP`, '#ffd84d', 1.0, 0.9);
        } else if (kind === 'gold_chest') {
          const val = sc.goldValue || 140;
          this.playerGold += val;
          this.goldMined += val;
          soundEngine.playGoldClink();
          spawnParticles(ctx, sc.x, sc.y, 26, 12, 'gold', '#ffe84d', 145, 4.2, 0.55);
          addFloatingText(ctx, sc.x, sc.y, 44, `+${val}g!`, '#ffe84d', 1.25, 1.05);
        } else if (kind === 'heal_orb') {
          soundEngine.playClick();
          spawnParticles(ctx, sc.x, sc.y, 28, 14, 'circle', '#66ff9e', 165, 4.4, 0.55);
          addFloatingText(ctx, sc.x, sc.y, 44, 'HEAL!', '#66ff9e', 1.2, 1.0);
          for (let ui = 0; ui < this.units.length; ui++) {
            const u = this.units[ui];
            if (u.team === 'player' && u.state !== 'dead' && Math.abs(u.x - sc.x) <= 240) {
              u.poisonTimer = 0;
              u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.35));
            }
          }
        } else if (kind === 'rage_scroll') {
          soundEngine.playWarHorn('attack');
          spawnParticles(ctx, sc.x, sc.y, 28, 12, 'spark', '#ff6e3a', 155, 4.2, 0.5);
          addFloatingText(ctx, sc.x, sc.y, 46, 'RAGE 7s!', '#ff7d4d', 1.25, 1.05);
          for (let ui = 0; ui < this.units.length; ui++) {
            const u = this.units[ui];
            if (u.team === 'player' && u.state !== 'dead' && Math.abs(u.x - sc.x) <= 280) {
              u.rageTimer = Math.max(u.rageTimer, 7.0);
            }
          }
        } else if (kind === 'relic_gem') {
          const gems = sc.bonusGems || 5;
          this.bonusGemsFromBattle += gems;
          if (sc.goldValue > 0) this.playerGold += sc.goldValue;
          soundEngine.playVictory();
          spawnParticles(ctx, sc.x, sc.y, 30, 16, 'spark', '#a67dff', 160, 4.5, 0.6);
          addFloatingText(ctx, sc.x, sc.y, 48, `+${gems} 💎`, '#d9a6ff', 1.35, 1.2);
        } else if (kind === 'magikill_spark') {
          this.triggerHolyNova(sc.x, 125, 280);
          const m1 = this.spawnUnit('minion', 'player', sc.x - 18, sc.y, { skin: 'voltaic', isSummonedSpell: true });
          const m2 = this.spawnUnit('minion', 'player', sc.x + 18, sc.y, { skin: 'voltaic', isSummonedSpell: true });
          m1.state = 'rising';
          m1.riseProgress = 0;
          m2.state = 'rising';
          m2.riseProgress = 0;
          addFloatingText(ctx, sc.x, sc.y, 48, 'SPIRIT!', '#d99bff', 1.25, 1.1);
        }
        this.scraps.splice(i, 1);
      } else if (sc.life <= 0) {
        this.scraps.splice(i, 1);
      }
    }

    // Projectiles
    this.updateProjectiles(ctx, clampedDt);

    // Particles, Decals & Floating Texts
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
    if (controlled && !this.manualCameraControl && !this.bossIntroActive) {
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

  private updateFinalBossIntro(ctx: AIUpdateContext, dt: number): void {
    this.bossIntroTimer += dt;
    const t = this.bossIntroTimer;
    const fake = this.fakeStoneGiantId !== null ? this.units.find((u) => u.id === this.fakeStoneGiantId) : null;
    if (fake && fake.state !== 'dead') {
      fake.facing = -1;
      if (t < 0.2) {
        fake.x -= 30 * dt;
        fake.state = 'move';
        fake.effectiveMoveSpeed = 30;
      } else {
        // Fake Stone Giant takes a menacing windup + overhead swing at player units
        fake.state = 'attack';
        fake.attackVariant = 0;
        fake.attackDealtHit = true;
        fake.attackAnimProgress = Math.min(1, (t - 0.2) / 0.7);
        fake.effectiveMoveSpeed = 0;
      }
    }

    // At 0.85s: Real Final Boss emerges behind fake Stone Giant and begins full overhead windup (0 -> 0.62)
    if (t >= 0.85 && !this.finalBossSpawned) {
      this.finalBossSpawned = true;
      this.bossIntroImpactDone = false;
      const boss = this.spawnUnit('final_boss', 'enemy', this.enemyStatue.x + 28, 0.5, { skin: 'classic' });
      boss.facing = -1;
      boss.state = 'attack';
      boss.attackVariant = 0;
      boss.attackAnimProgress = 0;
      boss.attackDealtHit = true;
      boss.roarTimer = 0.9;
      boss.effectiveMoveSpeed = 0;
      this.finalBossUnitId = boss.id;

      soundEngine.playTrack('boss');
      soundEngine.playFinalBossAwaken();
      this.targetCameraX = Math.max(0, Math.min(WORLD_WIDTH - this.viewportWidth, boss.x - this.viewportWidth * 0.62));
    }

    const boss = this.finalBossUnitId !== null ? this.units.find((u) => u.id === this.finalBossUnitId) : null;
    if (boss && boss.state !== 'dead') {
      boss.facing = -1;
      boss.effectiveMoveSpeed = 0;
      if (t < 1.15) {
        boss.state = 'attack';
        boss.attackAnimProgress = Math.min(0.62, Math.max(0, (t - 0.85) / 0.3) * 0.62);
      } else {
        boss.state = 'attack';
        boss.attackAnimProgress = Math.min(1, 0.62 + ((t - 1.15) / 0.65) * 0.38);
      }
    }

    // At 1.15s: Overhead smash impacts and obliterates the fake Stone Giant!
    if (t >= 1.15 && !this.bossIntroImpactDone) {
      this.bossIntroImpactDone = true;
      soundEngine.playGiantSmash();
      this.shakeAmount = 22;
      this.pushBanner('THE FINAL BOSS AWAKENS!!', '#ff3824');

      if (fake && fake.state !== 'dead') {
        fake.hp = 0;
        fake.state = 'dead';
        fake.deathKind = 'ragdoll';
        fake.deathDir = -1;
        fake.vx = -380;
        fake.jumpVz = 280;
        fake.jumpZ = 10;
        fake.deathDuration = 2.2;
        fake.deathTimer = 2.2;
        fake.effectiveMoveSpeed = 0;
        spawnParticles(ctx, fake.x, fake.y, 65, 22, 'smoke', '#a89f94', 180, 7, 0.8);
        spawnParticles(ctx, fake.x, fake.y, 55, 16, 'blood', getUnitBloodColor(fake.type), 190, 5, 0.65);
        this.addGroundDecal({ kind: 'crater', x: fake.x, y: fake.y, angle: 0, scale: 1.5, life: 18, maxLife: 18 });
      }
    }

    if (t >= 1.8) {
      if (boss && boss.state !== 'dead') {
        boss.state = 'idle';
        boss.attackAnimProgress = 0;
      }
      this.bossIntroActive = false;
      this.fakeStoneGiantId = null;
      this.enemyCommand = 'attack';
    }
  }

  private updateEarthquakeWaves(ctx: AIUpdateContext, dt: number): void {
    for (let i = this.earthquakeWaves.length - 1; i >= 0; i--) {
      const w = this.earthquakeWaves[i];
      const prevProg = w.progress;
      w.progress = Math.min(w.maxDist, w.progress + w.speed * dt);
      w.life -= dt;

      // Erupt dirt/rock particles progressively along advancing wave front
      if (w.progress < w.maxDist && Math.floor(w.progress / 38) > Math.floor(prevProg / 38)) {
        const fx = w.startX + w.dir * w.progress;
        ctx.particles.push({
          x: fx,
          y: 0.5,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          size: 24 + (w.progress / w.maxDist) * 14,
          color: '#524034',
          alpha: 1,
          life: 0.65,
          maxLife: 0.65,
          gravity: 0,
          kind: 'fissure',
        });
        spawnParticles(ctx, fx, 0.5, 4, 3, 'smoke', '#8f7763', 75, 5.5, 0.45);
      }

      const caster = this.unitById.get(w.casterId) || null;
      const enemyTeam: Team = w.team === 'player' ? 'enemy' : 'player';

      // Hit enemies progressively as the wave reaches them!
      for (const u of this.units) {
        if (u.team !== enemyTeam || u.state === 'dead' || u.state === 'garrisoned' || u.state === 'rising') continue;
        if (w.hitUnitIds.includes(u.id)) continue;
        const dx = (u.x - w.startX) * w.dir;
        if (dx >= -20 && dx <= w.progress) {
          w.hitUnitIds.push(u.id);
          if ((UNIT_STATS[u.type].knockbackResist ?? 0) < 1) {
            u.jumpVz = Math.max(u.jumpVz, 165 + Math.random() * 55);
            u.jumpZ = Math.max(u.jumpZ, 3);
          }
          // Passing caster applies 1.0x Giant damage + knockback + skin on-hit effects (Lava burn / Pyro tag / Ice slow / Voltaic)!
          applyDamageToUnit(ctx, caster, u, w.damage, {
            knockback: 215,
            knockbackDir: w.dir,
            stunDuration: 1.45,
            deathCause: 'earthquake',
          });
          // Fallback skin procs if caster died mid-wave
          if (!caster && w.skin !== 'classic') {
            if (w.skin === 'ice' && u.type !== 'giant' && u.type !== 'griffon' && u.type !== 'final_boss') {
              u.slowTimer = Math.max(u.slowTimer, 3.5);
              if (w.isUserControlled) u.freezeTimer = Math.max(u.freezeTimer, 1.0);
            } else if (w.skin === 'lava' && w.isUserControlled) {
              const burnDmg = Math.max(1, Math.round(w.damage * 0.625));
              u.lavaBurnDmg = Math.max(u.lavaBurnDmg || 0, burnDmg);
              u.burnTimer = 13.0;
              u.lavaBurnTickTimer = 4.0;
            } else if (w.skin === 'pyroblaze' && w.isUserControlled) {
              u.pyroTags = Math.min(5, u.pyroTags + 1);
            }
          }
        }
      }

      // Damage enemy barricade once if wave passes it
      for (let bIdx = 0; bIdx < this.barricades.length; bIdx++) {
        const b = this.barricades[bIdx];
        const sentinel = -1000 - bIdx;
        if ((b.team === 'neutral' || b.team === enemyTeam) && b.hp > 0 && !w.hitUnitIds.includes(sentinel)) {
          const dx = (b.x - w.startX) * w.dir;
          if (dx >= 0 && dx <= w.progress) {
            w.hitUnitIds.push(sentinel);
            b.hp = Math.max(0, b.hp - Math.round(w.damage * 1.4));
          }
        }
      }

      // Damage enemy statue once if wave reaches it
      const enemyStatue = enemyTeam === 'player' ? this.playerStatue : this.enemyStatue;
      if (enemyStatue.hp > 0 && !w.hitUnitIds.includes(-2000)) {
        const dx = (enemyStatue.x - w.startX) * w.dir;
        if (dx >= 0 && dx <= w.progress) {
          w.hitUnitIds.push(-2000);
          applyDamageToStatue(ctx, enemyStatue, w.damage * 1.5, false);
        }
      }

      if (w.life <= 0) {
        this.earthquakeWaves.splice(i, 1);
      }
    }
  }

  private updateEnemyUserControl(ctx: AIUpdateContext, dt: number): void {
    this.enemyUcSwitchTimer -= dt;
    const current =
      this.enemyControlledUnitId !== null
        ? this.units.find((u) => u.id === this.enemyControlledUnitId && u.team === 'enemy' && u.state !== 'dead')
        : null;

    if (!current || this.enemyUcSwitchTimer <= 0) {
      if (current) current.isUserControlled = false;
      this.enemyControlledUnitId = null;
      this.enemyUcSwitchTimer = 6.5 + Math.random() * 3.0;

      // Pick highest-value combat unit actively fighting (prefer Archidon/Giant/Spearton/Swordwrath)
      const candidates = this.units.filter(
        (u) =>
          u.team === 'enemy' &&
          u.state !== 'dead' &&
          u.state !== 'garrisoned' &&
          u.type !== 'miner' &&
          u.type !== 'minion' &&
          UNIT_STATS[u.type].canUserControl
      );
      if (candidates.length > 0) {
        candidates.sort((a, b) => {
          const score = (u: BattleUnit) =>
            (u.type === 'giant' || u.type === 'griffon' ? 40 : u.type === 'archidon' ? 35 : u.type === 'spearton' ? 30 : 25) -
            Math.abs(u.x - this.playerStatue.x) * 0.01;
          return score(b) - score(a);
        });
        const pick = candidates[0];
        pick.isUserControlled = true;
        pick.ucSelectTimer = 0.45;
        this.enemyControlledUnitId = pick.id;
      }
    }

    // Shared +10 HP / 5s passive UC heal for Enemy UC unit
    if (this.enemyUcHealTimer > 0) this.enemyUcHealTimer = Math.max(0, this.enemyUcHealTimer - dt);
    const activeEnemyUc =
      this.enemyControlledUnitId !== null
        ? this.units.find((u) => u.id === this.enemyControlledUnitId && u.state !== 'dead')
        : null;
    if (activeEnemyUc && activeEnemyUc.hp > 0 && activeEnemyUc.hp < activeEnemyUc.maxHp && this.enemyUcHealTimer <= 0) {
      this.enemyUcHealTimer = 5.0;
      const heal = Math.min(10, activeEnemyUc.maxHp - activeEnemyUc.hp);
      activeEnemyUc.hp += heal;
      spawnParticles(ctx, activeEnemyUc.x, activeEnemyUc.y, 28, 3, 'circle', '#66ff9e', 50, 3, 0.4);
    }
  }

  private updateTrainingQueue(team: Team, dt: number): void {
    const queue = team === 'player' ? this.playerQueue : this.enemyQueue;
    if (queue.length === 0) return;
    // Official SW:L Training Haste boosts training speed to 16x; Rally Cry blessing adds +25%/stack!
    const rallyMult = team === 'player' ? 1 + (this.endlessBlessings.rally_cry || 0) * 0.25 : 1.0;
    const haste = (this.trainingHasteTimer[team] > 0 ? 16.0 : 1.0) * rallyMult;
    queue[0].remaining -= dt * haste;
    if (queue[0].remaining <= 0) {
      const done = queue.shift()!;
      const actualType: UnitType =
        team === 'player' && this.config.useClubmen && done.type === 'swordwrath' ? 'clubman' : done.type;
      // Spawn emerging from behind the garrison rampart (x = 95 player / WORLD_WIDTH - 95 enemy)!
      const spawnX = team === 'player' ? 95 : WORLD_WIDTH - 95;
      this.spawnUnit(actualType, team, spawnX, 0.28 + Math.random() * 0.44);
      if (team === 'player') soundEngine.playTrainReady(actualType);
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
        this.pushBanner(
          `${this.config.tournamentOpponent.name}: "${this.config.tournamentOpponent.quotes.halfHp}"`,
          this.config.tournamentOpponent.accentColor
        );
      }

      // Bonus 1 enemy Statue Turret at 50% HP!
      if (this.getEnemyHasStatueTurret()) {
        statue.turretTimer = Math.max(statue.turretTimer, 20);
        this.pushBanner('ENEMY STATUE TURRET ONLINE!', '#ff5268');
      }

      const hasFinalBossAt50 = this.getHasFinalBossAt50();
      const reinf =
        this.config.enemyReinforcementsOverride ||
        this.config.tournamentOpponent?.reinforcements ||
        this.config.stage?.enemyReinforcements ||
        this.config.weeklyMission?.enemyReinforcements ||
        (hasFinalBossAt50
          ? { final_boss: 1, spearton: 4, archidon: 4 }
          : { spearton: 3, archidon: 4, swordwrath: 4 });

      let spawnedFinalBoss = false;
      for (const [uType, count] of Object.entries(reinf)) {
        const n = count || 0;
        for (let i = 0; i < n; i++) {
          const spawned = this.spawnUnit(uType as UnitType, 'enemy', statue.x - 45 - i * 24, 0.25 + (i % 4) * 0.16);
          if (uType === 'final_boss') {
            spawnedFinalBoss = true;
            this.finalBossUnitId = spawned.id;
          }
        }
      }
      // Guarantee Hacker.exe spawns Final Boss at 50% HP even if custom reinforcements didn't list final_boss!
      if (hasFinalBossAt50 && !spawnedFinalBoss) {
        const boss = this.spawnUnit('final_boss', 'enemy', statue.x - 50, 0.5, { skin: 'classic' });
        this.finalBossUnitId = boss.id;
        spawnedFinalBoss = true;
      }
      if (spawnedFinalBoss) {
        soundEngine.playTrack('boss');
        soundEngine.playFinalBossAwaken();
        this.shakeAmount = Math.max(this.shakeAmount, 16);
      }
    }

    // Castle Archidons:
    // Count strictly synced to Math.floor(garrisonedCount / 3) (0 when ungarrisoned!);
    // Armory upgrade boosts damage +25%/lv from base 13 (NOT archer count!);
    // Arrow spawn height z = 95 matching parapet; applies Archidon skin effects!
    this.castleFireTimer[statue.team] -= dt;
    if (this.castleFireTimer[statue.team] <= 0) {
      const garrisonedCount = this.units.filter((u) => u.team === statue.team && u.state === 'garrisoned').length;
      const archers = Math.min(8, Math.floor(garrisonedCount / 3));
      const nearbyEnemies = this.units.filter(
        (u) => u.team === enemyTeam && u.state !== 'dead' && u.state !== 'garrisoned' && Math.abs(u.x - statue.x) < 760
      );
      if (archers > 0 && nearbyEnemies.length > 0) {
        // ~2.0s cadence per archer (Dawn Archers blessing boosts fire rate +25%/stack & damage +35%/stack)
        const dawnStacks = statue.team === 'player' ? (this.endlessBlessings.dawn_archer || 0) : 0;
        const speedBonus = 1 + dawnStacks * 0.25;
        this.castleFireTimer[statue.team] = Math.max(0.18, 1.9 / (archers * speedBonus));
        // Target nearest approaching enemy
        nearbyEnemies.sort((a, b) => Math.abs(a.x - statue.x) - Math.abs(b.x - statue.x));
        const target = nearbyEnemies[0];
        const isFire = statue.castleArcherLevel >= 3;
        const startX = statue.team === 'player' ? 145 : WORLD_WIDTH - 145;
        const dx = target.x - startX;
        const flightTime = Math.max(0.25, Math.abs(dx) / 760);
        const archSkin =
          statue.team === 'player'
            ? this.config.playerEquippedSkins.archidon
            : this.getEnemyUnitSkins()?.archidon || this.enemySkin;
        const castleDmg = Math.round(
          13 * (1 + statue.castleArcherLevel * 0.25) * (1 + dawnStacks * 0.35)
        );

        this.projectiles.push({
          id: this.nextProjIdVal++,
          team: statue.team,
          shooterId: -1,
          shooterType: 'archidon',
          skin: archSkin,
          kind: isFire ? 'fire_arrow' : 'arrow',
          x: startX,
          y: 0.45,
          z: 95,
          vx: dx / flightTime,
          vy: (target.y - 0.45) * 0.4,
          vz: 0.5 * 480 * flightTime - (95 - 32) / flightTime,
          damage: castleDmg,
          userControlled: false,
          active: true,
          trail: [],
          isCastleArrow: true,
        });
        soundEngine.playBowShoot();
      } else {
        this.castleFireTimer[statue.team] = 0.35;
      }
    }

    // Statue Turret Spell: fires 2 eye lasers at close-range enemies (range = 420px, outranged by Archidons!)
    if (statue.turretTimer > 0) {
      statue.turretTimer = Math.max(0, statue.turretTimer - dt);
      statue.turretFireCooldown -= dt;
      if (statue.turretFireCooldown <= 0) {
        const closeTargets = this.units
          .filter(
            (u) =>
              u.team === enemyTeam &&
              u.state !== 'dead' &&
              u.state !== 'garrisoned' &&
              Math.abs(u.x - statue.x) <= 420
          )
          .sort((a, b) => Math.abs(a.x - statue.x) - Math.abs(b.x - statue.x));
        if (closeTargets.length > 0) {
          statue.turretFireCooldown = 0.32;
          soundEngine.playLightning();
          const laserTargets = closeTargets.slice(0, 3);
          const laserDmg = 21; // +50% damage (14 -> 21), up to 3 simultaneous targets
          for (let i = 0; i < laserTargets.length; i++) {
            const target = laserTargets[i];
            const ox = (i - (laserTargets.length - 1) * 0.5) * 8;
            ctx.projectiles.push({
              id: this.nextProjIdVal++,
              team: statue.team,
              shooterId: -1,
              shooterType: 'magikill',
              skin: 'classic',
              kind: 'turret_laser',
              x: statue.x + ox,
              y: 0.5,
              z: 160,
              vx: target.x,
              vy: target.y,
              vz: 32,
              damage: laserDmg,
              userControlled: false,
              active: true,
              trail: [],
              life: 0.22,
            });
            applyDamageToUnit(ctx, null, target, laserDmg, { isMagic: true, fromSkinProc: true });
          }
        }
      }
    }

    // Glacial & Burning Statue Texture Auras!
    if (statue.texture === 'glacial' || statue.texture === 'burning') {
      statue.auraTimer += dt;
      if (statue.auraTimer >= 1.5) {
        statue.auraTimer = 0;
        for (const u of this.units) {
          if (u.team === enemyTeam && u.state !== 'dead' && u.state !== 'garrisoned' && Math.abs(u.x - statue.x) < 280) {
            if (statue.texture === 'glacial') {
              // Periodically brief-freeze (0.6s) + slow nearby non-living-Giant enemies!
              const livingGiant = u.type === 'giant' || u.type === 'griffon' || u.type === 'final_boss';
              if (!livingGiant) {
                u.slowTimer = Math.max(u.slowTimer, 2.5);
                u.freezeTimer = Math.max(u.freezeTimer, 0.6);
                spawnParticles(ctx, u.x, u.y, 24, 4, 'ice', '#a8ebff', 65, 3.2, 0.45);
              }
            } else {
              applyDamageToUnit(ctx, null, u, 27, { isMagic: true, fromSkinProc: true });
              spawnParticles(ctx, u.x, u.y, 24, 4, 'spark', '#ff6e1a', 80, 3.5, 0.4);
            }
          }
        }
      }
    }

    // Full-Set Statue Voltaic Defence Shield: strikes nearby attackers with lightning!
    if (statue.skinOverride === 'voltaic') {
      this.voltaicShieldCd[statue.team] = Math.max(0, this.voltaicShieldCd[statue.team] - dt);
      if (this.voltaicShieldCd[statue.team] <= 0) {
        const attackers = this.units
          .filter(
            (u) =>
              u.team === enemyTeam &&
              u.state !== 'dead' &&
              u.state !== 'garrisoned' &&
              Math.abs(u.x - statue.x) <= 265
          )
          .sort((a, b) => Math.abs(a.x - statue.x) - Math.abs(b.x - statue.x));
        if (attackers.length > 0) {
          this.voltaicShieldCd[statue.team] = 2.2;
          const maxHits = Math.min(2, attackers.length);
          for (let i = 0; i < maxHits; i++) {
            const target = attackers[i];
            soundEngine.playLightning();
            ctx.particles.push({
              x: target.x,
              y: target.y,
              z: 0,
              vx: 0,
              vy: 0,
              vz: 0,
              size: 16,
              color: '#78ecff',
              alpha: 1,
              life: 0.3,
              maxLife: 0.3,
              gravity: 0,
              kind: 'lightning',
            });
            spawnParticles(ctx, target.x, target.y, 24, 8, 'spark', '#8ee6ff', 135, 3.5, 0.4);
            applyDamageToUnit(ctx, null, target, 38, { isMagic: true, stunDuration: 0.45, fromSkinProc: true });
          }
        }
      }
    }
  }

  private spawnArchidonRainArrows(ctx: AIUpdateContext, team: Team): void {
    const dir = team === 'player' ? 1 : -1;
    // Battlefield-wide rain (+200% arrow count: 9 / 18 w/ Archidon Statue; +40% further damage: 5.95x)
    const count = this.getStatueModel(team) === 'archidon' ? 18 : 9;
    const archUpgrades = team === 'player' ? this.config.playerUpgrades : this.enemyUpgrades;
    const archSkin =
      team === 'player'
        ? this.config.playerEquippedSkins.archidon
        : this.getEnemyUnitSkins()?.archidon || this.enemySkin;
    const rainDmg = Math.round(computeUnitEffectiveStats('archidon', archUpgrades, archSkin).damage * 2.5 * 1.7 * 1.4);

    const spanStart = 180;
    const spanWidth = Math.max(400, WORLD_WIDTH - 360);
    for (let i = 0; i < count; i++) {
      const dropX = spanStart + Math.random() * spanWidth;
      // Mark Archidon Rain arrows with shooterId: -2 so they NEVER damage enemy Statue!
      ctx.projectiles.push({
        id: this.nextProjIdVal++,
        team,
        shooterId: -2,
        shooterType: 'archidon',
        skin: archSkin,
        kind: 'fire_arrow',
        x: dropX - dir * 240,
        y: 0.1 + Math.random() * 0.8,
        z: 420 + Math.random() * 160,
        vx: dir * 320,
        vy: 0,
        vz: -380,
        damage: rainDmg,
        userControlled: false,
        active: true,
        trail: [],
        isArrowRain: true,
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
    const style =
      this.config.stage?.aiStyle ||
      this.config.weeklyMission?.aiStyle ||
      this.config.tournamentOpponent?.aiStyle ||
      'balanced';

    this.aiDecisionTimer =
      style === 'hacker'
        ? 0.85
        : style === 'boss'
        ? 1.05
        : diff === 'insane'
        ? 1.1
        : diff === 'hard'
        ? 1.5
        : 2.1;

    // Hacker.exe cheating gold trickle
    if (style === 'hacker') {
      this.enemyGold += 65;
    }

    const enemyUnits = this.units.filter((u) => u.team === 'enemy' && u.state !== 'dead');
    const enemyMiners =
      enemyUnits.filter((u) => u.type === 'miner').length + this.enemyQueue.filter((q) => q.type === 'miner').length;
    const enemyCombat = enemyUnits.filter((u) => u.type !== 'miner' && u.type !== 'minion');
    const playerCombat = this.units.filter((u) => u.team === 'player' && u.state !== 'dead' && u.type !== 'miner');

    const desiredMiners =
      style === 'passive'
        ? 3
        : this.isSuperDeathmatch()
        ? 0
        : diff === 'insane'
        ? 6
        : diff === 'hard'
        ? 5
        : 4;
    const allowedOrder = this.enemyAllowedUnits.filter((u) =>
      ORDER_UNIT_LIST.includes(u as OrderUnitType)
    ) as OrderUnitType[];
    const allowedSpecial = this.enemyAllowedUnits.filter((u) => !ORDER_UNIT_LIST.includes(u as OrderUnitType));

    // Train miners first, then style-weighted combat units!
    if (enemyMiners < desiredMiners && allowedOrder.includes('miner')) {
      this.queueUnit('enemy', 'miner');
    } else if (this.enemyQueue.length < 4 && this.getPopulation('enemy') < MAX_POPULATION - 2) {
      const combatChoices = allowedOrder.filter((u) => u !== 'miner');
      if (combatChoices.length > 0 && (allowedSpecial.length === 0 || Math.random() < 0.72)) {
        let pick: OrderUnitType | null = null;

        if (style === 'giant_push' && combatChoices.includes('giant')) {
          // Save for Giants when close to affordable, screen with Speartons!
          const giantCost = this.getTrainCost('enemy', 'giant');
          if (this.enemyGold >= giantCost) pick = 'giant';
          else if (this.enemyGold >= giantCost * 0.68 && enemyCombat.length >= 2) pick = null; // save gold for Giant
          else if (combatChoices.includes('spearton') && Math.random() < 0.65) pick = 'spearton';
        } else if (style === 'archer_spam' && combatChoices.includes('archidon')) {
          pick = Math.random() < 0.68 ? 'archidon' : combatChoices[Math.floor(Math.random() * combatChoices.length)];
        } else if (style === 'mage_army' && combatChoices.includes('magikill')) {
          const mkCost = this.getTrainCost('enemy', 'magikill');
          if (this.enemyGold >= mkCost && Math.random() < 0.6) pick = 'magikill';
          else if (this.enemyGold >= mkCost * 0.7 && enemyCombat.length >= 2) pick = null;
          else if (combatChoices.includes('spearton') && Math.random() < 0.55) pick = 'spearton';
        } else if (style === 'rush' && combatChoices.includes('swordwrath')) {
          pick = Math.random() < 0.6 ? 'swordwrath' : combatChoices[Math.floor(Math.random() * combatChoices.length)];
        } else if (style === 'turtle' && combatChoices.includes('spearton')) {
          pick = Math.random() < 0.55 ? 'spearton' : combatChoices.includes('archidon') ? 'archidon' : combatChoices[0];
        } else if ((style === 'boss' || style === 'hacker') && combatChoices.length > 1) {
          const heavyPool = combatChoices.filter((u) => u === 'giant' || u === 'magikill' || u === 'spearton' || u === 'archidon');
          const pool = heavyPool.length > 0 ? heavyPool : combatChoices;
          pick = pool[Math.floor(Math.random() * pool.length)];
        } else {
          pick = combatChoices[Math.floor(Math.random() * combatChoices.length)];
        }

        if (pick) {
          this.queueUnit('enemy', pick);
        }
      } else if (allowedSpecial.length > 0 && this.enemyGold >= 160) {
        const pick = allowedSpecial[Math.floor(Math.random() * allowedSpecial.length)];
        const cost = pick === 'giant_dead' ? 750 : pick === 'deadkai' ? 600 : pick === 'meric' ? 400 : 140;
        if (this.enemyGold >= cost) {
          this.enemyGold -= cost;
          this.spawnUnit(pick, 'enemy', WORLD_WIDTH - 220, 0.25 + Math.random() * 0.5);
        }
      }
    }

    // Command decisions (Attack / Defend / Garrison) per AIStyle!
    const threatNearBase = playerCombat.some((u) => u.x > WORLD_WIDTH - 850);
    if (style === 'passive') {
      this.enemyCommand = threatNearBase && enemyCombat.length === 0 ? 'garrison' : 'defend';
      return;
    }

    this.aiAttackWaveThreshold =
      style === 'rush'
        ? 3
        : style === 'turtle'
        ? 8
        : style === 'archer_spam'
        ? 6
        : style === 'giant_push' || style === 'mage_army' || style === 'hacker'
        ? 4
        : 5;
    if (diff === 'insane') this.aiAttackWaveThreshold = Math.max(3, this.aiAttackWaveThreshold - 1);

    const hasHeavyPush =
      (style === 'giant_push' && enemyCombat.filter((u) => u.type === 'giant').length >= 2) ||
      (style === 'mage_army' && enemyCombat.filter((u) => u.type === 'magikill').length >= 2);

    if (threatNearBase && enemyCombat.length === 0 && enemyMiners > 0) {
      this.enemyCommand = 'garrison';
    } else if (threatNearBase) {
      this.enemyCommand = 'defend';
    } else if (enemyCombat.length >= this.aiAttackWaveThreshold || hasHeavyPush) {
      this.enemyCommand = 'attack';
    } else if (enemyCombat.length <= 1 && this.enemyCommand === 'attack') {
      this.enemyCommand = 'defend';
    }

    // Tournament AI spells!
    if (this.config.tournamentOpponent && this.config.tournamentOpponent.spells.length > 0) {
      this.aiSpellTimer -= this.aiDecisionTimer;
      if (this.aiSpellTimer <= 0 && enemyCombat.length >= 2) {
        this.aiSpellTimer = style === 'hacker' ? 18 : diff === 'insane' ? 24 : 38;
        const opp = this.config.tournamentOpponent;
        const sp = opp.spells[Math.floor(Math.random() * opp.spells.length)];
        castSpell(ctx, 'enemy', sp);
        this.pushBanner(`${opp.name}: "${opp.quotes.spell}"`, opp.accentColor);
      }
    }
  }

  private updateSingleUnit(ctx: AIUpdateContext, u: BattleUnit, dt: number): void {
    if (u.freezeTimer <= 0 && u.stunTimer <= 0) {
      u.animTime += dt;
    }
    if (u.state !== 'garrisoned' && u.spawnFade !== undefined && u.spawnFade < 1) {
      u.spawnFade = Math.min(1, u.spawnFade + dt * 3.6);
    }
    if (u.ucSelectTimer && u.ucSelectTimer > 0) {
      u.ucSelectTimer = Math.max(0, u.ucSelectTimer - dt);
    }

    // Dead units STILL update gravity, impale-fling launch, horizontal skid drag, ground bounce & tumble!
    if (u.state === 'dead') {
      u.effectiveMoveSpeed = 0;
      u.deathTimer -= dt;
      if (u.hitFlashTimer > 0) u.hitFlashTimer = Math.max(0, u.hitFlashTimer - dt);
      if (u.flingAnimTimer && u.flingAnimTimer > 0) u.flingAnimTimer = Math.max(0, u.flingAnimTimer - dt);
      if (u.attackHitImpactTimer && u.attackHitImpactTimer > 0) u.attackHitImpactTimer = Math.max(0, u.attackHitImpactTimer - dt);

      // IMPALE & VIOLENT FLING PHYSICS:
      // Phase 1 (0..0.27s): victim hangs skewered and lifted slightly on the killer's weapon tip.
      // Phase 2 (at 0.27s): killer whips weapon outward, flinging the body spinning across the battlefield!
      if (u.deathKind === 'impale_fling' && !u.deathFlingDone) {
        const totalDur = u.deathDuration ?? 3.35;
        const elapsed = Math.max(0, totalDur - u.deathTimer);
        const killer = u.deathKillerId !== undefined ? this.units.find((k) => k.id === u.deathKillerId) : null;
        if (elapsed < 0.27) {
          const liftP = elapsed / 0.27;
          if (killer && killer.state !== 'dead' && Math.abs(killer.x - u.x) < 165) {
            const kScale = killer.sizeScale * (killer.unitScaleOverride ?? 1);
            const targetX = killer.x + killer.facing * (44 * kScale);
            u.x += (targetX - u.x) * Math.min(1, dt * 22);
            u.deathDir = killer.facing;
          }
          u.jumpZ = 9 + liftP * 17;
          u.jumpVz = 0;
          u.vx = 0;
          return;
        }
        // Trigger violent whip-fling off the spear tip!
        u.deathFlingDone = true;
        const flingDir: 1 | -1 = u.deathDir ?? (killer ? killer.facing : u.facing === 1 ? -1 : 1);
        const scale = u.sizeScale || 1;
        u.vx = flingDir * (275 + (u.id % 5) * 20);
        u.jumpVz = 240 + (u.id % 4) * 22;
        u.jumpZ = Math.max(u.jumpZ, 22);
        const bloodCol = UNIT_STATS[u.type].isDead ? getUnitBloodColor(u.type) : '#8a1419';
        spawnParticles(ctx, u.x + flingDir * 6, u.y, 34 * scale, 14, 'blood', bloodCol, 175, 3.6, 0.58);
        soundEngine.playSwordSlash();
        if (u.deathKillerId === this.controlledUnitId) {
          this.shakeAmount = Math.max(this.shakeAmount, 3.4);
        }
      }

      if (u.jumpZ > 0 || u.jumpVz !== 0) {
        u.jumpZ += u.jumpVz * dt;
        u.jumpVz -= 980 * dt;
        if (u.jumpZ <= 0) {
          u.jumpZ = 0;
          if (Math.abs(u.jumpVz) > 135) {
            u.jumpVz = -u.jumpVz * 0.28;
            u.vx *= 0.62;
            spawnParticles(ctx, u.x, u.y, 3, 6, 'smoke', '#8a7a68', 75, 4.2, 0.42);
            if (this.bloodEnabled) {
              const bCol = UNIT_STATS[u.type].isDead ? getUnitBloodColor(u.type) : '#7c1419';
              this.addGroundDecal({
                kind: UNIT_STATS[u.type].isDead ? 'undead_blood' : 'blood',
                x: u.x,
                y: u.y,
                angle: (Math.random() - 0.5) * 0.5,
                scale: 0.9,
                life: 18,
                maxLife: 18,
                color: bCol,
                unitType: u.type,
              });
            }
          } else {
            u.jumpVz = 0;
            u.vx *= 0.48;
          }
        }
      }
      if (Math.abs(u.vx) > 2) {
        u.x += u.vx * dt;
        const drag = u.jumpZ > 0 ? 0.72 : 0.035;
        u.vx *= Math.pow(drag, dt);
        u.x = Math.max(70, Math.min(WORLD_WIDTH - 70, u.x));
      } else {
        u.vx = 0;
      }
      return;
    }

    // Timers
    if (u.hitFlashTimer > 0) u.hitFlashTimer = Math.max(0, u.hitFlashTimer - dt);
    if (u.flingAnimTimer && u.flingAnimTimer > 0) u.flingAnimTimer = Math.max(0, u.flingAnimTimer - dt);
    if (u.attackHitImpactTimer && u.attackHitImpactTimer > 0) u.attackHitImpactTimer = Math.max(0, u.attackHitImpactTimer - dt);
    if (u.attackTimer > 0) u.attackTimer = Math.max(0, u.attackTimer - dt);
    if (u.leapCooldown > 0) u.leapCooldown = Math.max(0, u.leapCooldown - dt);
    if (u.headbuttCooldown > 0) u.headbuttCooldown = Math.max(0, u.headbuttCooldown - dt);
    if (u.earthquakeCooldown > 0) u.earthquakeCooldown = Math.max(0, u.earthquakeCooldown - dt);
    if (u.summonCooldown > 0) u.summonCooldown = Math.max(0, u.summonCooldown - dt);
    if (u.pounceCooldown > 0) u.pounceCooldown = Math.max(0, u.pounceCooldown - dt);
    if (u.rageTimer > 0) u.rageTimer = Math.max(0, u.rageTimer - dt);
    if (u.madnessTimer > 0) u.madnessTimer = Math.max(0, u.madnessTimer - dt);
    if (u.slowTimer > 0) u.slowTimer = Math.max(0, u.slowTimer - dt);
    if (u.freezeTimer > 0) u.freezeTimer = Math.max(0, u.freezeTimer - dt);
    if (u.nockAnimTimer && u.nockAnimTimer > 0) u.nockAnimTimer = Math.max(0, u.nockAnimTimer - dt);
    if (u.shieldRecoilTimer && u.shieldRecoilTimer > 0) u.shieldRecoilTimer = Math.max(0, u.shieldRecoilTimer - dt);
    if (u.recoilTimer && u.recoilTimer > 0) u.recoilTimer = Math.max(0, u.recoilTimer - dt);
    if (u.landingTimer && u.landingTimer > 0) u.landingTimer = Math.max(0, u.landingTimer - dt);
    if (u.crawlDropTimer && u.crawlDropTimer > 0) u.crawlDropTimer = Math.max(0, u.crawlDropTimer - dt);
    if (u.roarTimer && u.roarTimer > 0) u.roarTimer = Math.max(0, u.roarTimer - dt);
    if (u.mineAnimTimer && u.mineAnimTimer > 0) {
      u.mineAnimTimer = Math.max(0, u.mineAnimTimer - dt);
      const pendingMine = this.pendingMineHits.get(u.id);
      if (pendingMine) {
        const dur = u.mineSwingDur || 0.45;
        const p = Math.max(0, Math.min(1, 1 - u.mineAnimTimer / dur));
        u.mineProgress = p;
        if (!pendingMine.awarded && p >= 0.52) {
          pendingMine.awarded = true;
          const mine = this.mines.find((m) => m.id === pendingMine.mineId);
          if (mine && (mine.infinite || mine.gold > 0)) {
            const cap = u.goldCapacity * (this.minerHustleTimer[u.team] > 0 ? 2 : 1);
            const chunk = Math.min(15, cap - u.goldCarried, mine.infinite ? 15 : mine.gold);
            if (chunk > 0) {
              u.goldCarried += chunk;
              if (!mine.infinite) mine.gold = Math.max(0, mine.gold - chunk);
              soundEngine.playPickaxe();
              spawnParticles(ctx, mine.x, mine.y, 18, 5, 'gold', '#ffe14d', 95, 3.5, 0.45);
              addFloatingText(ctx, u.x, u.y, 44, `${u.goldCarried}/${cap}`, '#ffd84d', 0.85, 0.55);
            }
          }
        }
        if (u.mineAnimTimer <= 0) {
          this.pendingMineHits.delete(u.id);
        }
      }
    }
    if (u.depositAnimTimer && u.depositAnimTimer > 0) u.depositAnimTimer = Math.max(0, u.depositAnimTimer - dt);
    if (u.haltClangTimer && u.haltClangTimer > 0) u.haltClangTimer = Math.max(0, u.haltClangTimer - dt);

    // Delayed Archidon quiver-reach & nock trigger (fires 0.14s after release so bowstring twang is preserved!)
    const nockDelay = this.pendingNocks.get(u.id);
    if (nockDelay !== undefined) {
      const nextDelay = nockDelay - dt;
      if (nextDelay <= 0) {
        this.pendingNocks.delete(u.id);
        u.nockAnimTimer = 0.28;
      } else {
        this.pendingNocks.set(u.id, nextDelay);
      }
    }

    if (u.stunTimer > 0) {
      u.stunTimer = Math.max(0, u.stunTimer - dt);
      if (u.stunTimer <= 0 && u.state === 'stunned') {
        u.state = u.isCrawling ? 'crawling' : 'idle';
      }
    }

    // Giant / Boss Earthquake Stomp timing sync: spawn EarthquakeWave at visual stomp touchdown (giantStompP >= 0.56)!
    if (u.earthquakeAnimTimer && u.earthquakeAnimTimer > 0) {
      u.earthquakeAnimTimer = Math.max(0, u.earthquakeAnimTimer - dt);
      const stompP = 1 - u.earthquakeAnimTimer / 0.72;
      if (!u.stompHitApplied && stompP >= 0.56) {
        u.stompHitApplied = true;
        soundEngine.playGiantStomp();
        soundEngine.playEarthquake();
        this.shakeAmount = Math.max(this.shakeAmount, u.type === 'final_boss' || u.type === 'griffon' ? 15 : 11);
        this.spawnEarthquakeWave(u);
      }
      if (u.earthquakeAnimTimer <= 0) {
        u.stompHitApplied = false;
      }
    }

    // Spearton Headbutt timing sync: impact at progress >= 0.42 (decoupled from state = 'attack'!)
    if (u.headbuttAnimTimer && u.headbuttAnimTimer > 0) {
      u.headbuttAnimTimer = Math.max(0, u.headbuttAnimTimer - dt);
      const hbProgress = 1 - u.headbuttAnimTimer / 0.45;
      if (!u.headbuttHitApplied && hbProgress >= 0.42) {
        u.headbuttHitApplied = true;
        soundEngine.playHeadbutt();
        // Prefer nearest enemy ahead within 95px
        let target: BattleUnit | null = null;
        let bestD = 95;
        for (const e of this.units) {
          if (e.team === u.team || e.state === 'dead' || e.state === 'garrisoned' || e.state === 'rising') continue;
          const relX = (e.x - u.x) * u.facing;
          if (relX >= -20 && relX <= bestD) {
            bestD = relX;
            target = e;
          }
        }
        if (target) {
          applyDamageToUnit(ctx, u, target, u.damage * 1.15, {
            knockback: 220,
            knockbackDir: u.facing,
            stunDuration: 1.5,
            deathCause: 'melee',
          });
          spawnParticles(ctx, target.x, target.y, 44, 8, 'spark', '#ffe052', 130, 3.8, 0.45);
          addFloatingText(ctx, target.x, target.y, 56, 'HEADBUTT!', '#ffaa33', 1.1, 0.85);
          if (u.id === this.controlledUnitId) {
            this.shakeAmount = Math.max(this.shakeAmount, 4.2);
            this.hitStopTimer = 0.028;
          }
        }
      }
      if (u.headbuttAnimTimer <= 0) {
        u.headbuttHitApplied = false;
      }
    }

    // Spearton Spear Throw 0.42s windup -> launches spinning javelin at 0.52 progress!
    if (u.spearThrowAnim && u.spearThrowAnim > 0) {
      u.spearThrowAnim += dt / 0.42;
      const pending = this.pendingSpearThrows.get(u.id);
      if (u.spearThrowAnim >= 0.52 && pending && !pending.launched) {
        pending.launched = true;
        u.hasSpear = false;
        if (
          u.type === 'golden_spearton' ||
          (u.team === 'player' && this.config.tournamentAvatar === 'spearton')
        ) {
          u.spearRegenTimer = 10.0;
        }
        fireProjectileFromUnit(ctx, u, pending.tx, pending.ty, 'spear');
      }
      if (u.spearThrowAnim >= 1) {
        u.spearThrowAnim = 0;
        this.pendingSpearThrows.delete(u.id);
      }
    }

    // Magikill / Deadkai / Kai Rider 0.75s Summon Ritual -> spawns Minions/Risers at 0.55 progress!
    if (u.summonAnim && u.summonAnim > 0) {
      const dur = u.type === 'kai_rider' ? 0.9 : 0.75;
      u.summonAnim += dt / dur;
      const pending = this.pendingSummons.get(u.id);
      if (u.summonAnim >= 0.55 && pending && !pending.spawned) {
        pending.spawned = true;
        this.completeSummonRitual(ctx, u);
      }
      if (u.summonAnim >= 1) {
        u.summonAnim = 0;
        this.pendingSummons.delete(u.id);
      }
    }

    // Golden Spearton ALWAYS regenerates spear in 10s in ALL modes (+ Tournament Spearton Avatar for player Speartons)!
    const canRegenSpear =
      u.type === 'golden_spearton' ||
      (u.team === 'player' &&
        this.config.tournamentAvatar === 'spearton' &&
        (u.type === 'spearton' || u.type === 'elite_spearton'));
    if (!u.hasSpear && canRegenSpear && !(u.spearThrowAnim && u.spearThrowAnim > 0)) {
      if ((u.spearRegenTimer || 0) <= 0) u.spearRegenTimer = 10.0;
      u.spearRegenTimer = Math.max(0, (u.spearRegenTimer || 0) - dt);
      if (u.spearRegenTimer <= 0) {
        u.hasSpear = true;
        spawnParticles(ctx, u.x, u.y, 34, 8, 'spark', '#ffe866', 90, 3.5, 0.45);
        addFloatingText(ctx, u.x, u.y, 58, 'SPEAR READY!', '#ffe866', 0.9, 0.8);
      }
    }

    // Burn DoT (Lava skin exact 62.5% attacker dmg every 4.0s for 13s; generic Lightning Storm burn fallback!)
    if (u.burnTimer > 0) {
      u.burnTimer = Math.max(0, u.burnTimer - dt);
      if (u.lavaBurnDmg && u.lavaBurnDmg > 0) {
        u.lavaBurnTickTimer = (u.lavaBurnTickTimer ?? 4.0) - dt;
        if (u.lavaBurnTickTimer <= 0 && u.burnTimer > 0) {
          u.lavaBurnTickTimer = 4.0;
          u.hp -= u.lavaBurnDmg;
          spawnParticles(ctx, u.x, u.y, 26, 4, 'spark', '#ff6d1f', 55, 3.2, 0.35);
          addFloatingText(ctx, u.x, u.y, 40 * u.sizeScale, `-${u.lavaBurnDmg}`, '#ff7b24', 0.85, 0.65);
          if (u.hp <= 0) {
            handleUnitDeath(ctx, u, null, false, { deathCause: 'dot' });
            return;
          }
        }
        if (u.burnTimer <= 0) u.lavaBurnDmg = 0;
      } else {
        u.burnTickTimer -= dt;
        if (u.burnTickTimer <= 0) {
          u.burnTickTimer = 1.0;
          u.hp -= 8;
          spawnParticles(ctx, u.x, u.y, 26, 2, 'spark', '#ff6d1f', 45, 3, 0.3);
          if (u.hp <= 0) {
            handleUnitDeath(ctx, u, null, false, { deathCause: 'dot' });
            return;
          }
        }
      }
    }

    // Poison DoT (Toxic Dead / Pouncer Dead — Vamp skin is immune!)
    if (u.poisonTimer > 0) {
      if (unitHasSkin(u, 'vamp')) {
        u.poisonTimer = 0;
      } else {
        u.poisonTimer -= dt;
        u.poisonTickTimer -= dt;
        if (u.poisonTickTimer <= 0) {
          u.poisonTickTimer = 0.75;
          u.hp -= 6;
          spawnParticles(ctx, u.x, u.y, 24, 2, 'circle', '#74db35', 40, 3, 0.35);
          if (u.hp <= 0) {
            handleUnitDeath(ctx, u, null, false, { deathCause: 'dot' });
            return;
          }
        }
      }
    }

    // Jump / Leap / Pounce physics
    const leapGrav = u.state === 'leap' ? 1240 : 980;
    if (u.jumpZ > 0 || u.jumpVz !== 0) {
      u.jumpZ += u.jumpVz * dt;
      u.jumpVz -= leapGrav * dt;
      if (u.jumpZ <= 0) {
        u.jumpZ = 0;
        u.jumpVz = 0;
        if (u.state === 'leap') {
          u.vx *= 0.18;
          u.landingTimer = 0.16;
          spawnParticles(ctx, u.x + u.facing * 18, u.y, 3, 7, 'smoke', '#b8a890', 95, 4.5, 0.38);
        } else if (u.state === 'pouncing') {
          u.state = u.isCrawling ? 'crawling' : 'idle';
          u.vx *= 0.22;
          u.landingTimer = 0.22;
          if (u.type === 'riser_dead') {
            // Riser Dead rush/pounce: 1 nearest target, shorter stun, NO poison
            const riserTarget = this.units
              .filter(
                (e) =>
                  e.team !== u.team &&
                  e.state !== 'dead' &&
                  e.state !== 'garrisoned' &&
                  e.state !== 'rising' &&
                  Math.abs(e.x - u.x) <= 75
              )
              .sort((a, b) => Math.abs(a.x - u.x) - Math.abs(b.x - u.x))[0];
            spawnParticles(ctx, u.x, u.y, 6, 7, 'smoke', '#6b5742', 85, 4, 0.4);
            spawnParticles(ctx, u.x, u.y, 8, 4, 'circle', '#6bd93a', 80, 3.2, 0.35);
            if (riserTarget) {
              applyDamageToUnit(ctx, u, riserTarget, u.damage * 1.15, { stunDuration: 0.65, deathCause: 'melee' });
            }
          } else {
            // Pouncer Dead stuns up to 2 targets on landing with toxic shockwave!
            const pounceTargets = this.units
              .filter(
                (e) =>
                  e.team !== u.team &&
                  e.state !== 'dead' &&
                  e.state !== 'garrisoned' &&
                  e.state !== 'rising' &&
                  Math.abs(e.x - u.x) <= 90
              )
              .sort((a, b) => Math.abs(a.x - u.x) - Math.abs(b.x - u.x))
              .slice(0, 2);
            spawnParticles(ctx, u.x, u.y, 8, 9, 'circle', '#7ae038', 110, 4, 0.45);
            for (const pt of pounceTargets) {
              applyDamageToUnit(ctx, u, pt, u.damage * 1.4, { stunDuration: 1.0, deathCause: 'melee' });
              if (!unitHasSkin(pt, 'vamp')) pt.poisonTimer = Math.max(pt.poisonTimer, 4.0);
            }
          }
        }
      }
    }

    // Horizontal ballistic motion during airborne leap/pounce vs ground knockback decay
    if (Math.abs(u.vx) > 2) {
      u.x += u.vx * dt;
      if ((u.state === 'leap' || u.state === 'pouncing') && u.jumpZ > 0) {
        u.vx *= Math.pow(0.86, dt);
      } else {
        u.vx *= Math.pow(0.04, dt);
      }
    } else {
      u.vx = 0;
    }

    // Clamp world bounds (allow newly trained units to walk cleanly out from x = 95 / WORLD_WIDTH - 95!)
    u.x = Math.max(70, Math.min(WORLD_WIDTH - 70, u.x));
    u.y = Math.max(0.1, Math.min(0.9, u.y));

    const prevState = u.state;
    const isBossIntroActor =
      this.bossIntroActive && (u.id === this.fakeStoneGiantId || u.id === this.finalBossUnitId);
    if (u.id === this.controlledUnitId) {
      this.updateUserControlledUnit(ctx, u, dt);
    } else if (u.id === this.remoteControlledUnitId) {
      const savedInp = this.manualInput;
      const savedCharge = this.bowCharge;
      const savedPending = this.pendingBowShot;
      const savedDraw = this.wasDrawingBow;
      this.manualInput = this.remoteManualInput;
      this.bowCharge = this.remoteBowCharge;
      this.pendingBowShot = this.remotePendingBowShot;
      this.wasDrawingBow = this.remoteWasDrawingBow;
      try {
        this.updateUserControlledUnit(ctx, u, dt);
      } finally {
        this.remoteBowCharge = this.bowCharge;
        this.remotePendingBowShot = this.pendingBowShot;
        this.remoteWasDrawingBow = this.wasDrawingBow;
        this.manualInput = savedInp;
        this.bowCharge = savedCharge;
        this.pendingBowShot = savedPending;
        this.wasDrawingBow = savedDraw;
      }
    } else if (!isBossIntroActor) {
      updateUnitAI(ctx, u, dt);
    }

    // Spearton Overhead Shield Raise (高舉盾): react to plunging arrows OR back-row phalanx testudo!
    if (u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton') {
      const plungingThreat =
        u.isBlocking &&
        this.projectiles.some(
          (p) =>
            p.active &&
            p.team !== u.team &&
            p.kind !== 'turret_laser' &&
            Math.abs(p.x - u.x) < 270 &&
            p.z > 52 &&
            p.vz < -10
        );
      const phalanxRoof =
        u.isBlocking && !u.isUserControlled && u.state !== 'move' && u.state !== 'attack' && u.id % 3 === 1;
      u.isOverheadBlock = Boolean(plungingThreat || phalanxRoof);
      const targetBlend = u.isOverheadBlock ? 1 : 0;
      const curBlend = u.overheadBlockBlend ?? 0;
      u.overheadBlockBlend = curBlend + (targetBlend - curBlend) * Math.min(1, dt * 14);
    }

    // Spearton Halt Clang: set haltClangTimer = 0.25 on move -> idle transition!
    if (
      (u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton') &&
      prevState === 'move' &&
      u.state === 'idle'
    ) {
      u.haltClangTimer = 0.25;
      if (u.team === 'player') soundEngine.playShieldBlock();
    }

    // Idle Flourishes: when Swordwrath/Spearton idle >5s out of combat, occasionally trigger flourish!
    const canFlourish =
      u.state === 'idle' &&
      !u.isUserControlled &&
      !u.isBlocking &&
      !(u.headbuttAnimTimer && u.headbuttAnimTimer > 0) &&
      !(u.spearThrowAnim && u.spearThrowAnim > 0) &&
      u.stunTimer <= 0 &&
      u.freezeTimer <= 0 &&
      (u.type === 'swordwrath' ||
        u.type === 'elite_swordwrath' ||
        u.type === 'spearton' ||
        u.type === 'golden_spearton' ||
        u.type === 'elite_spearton');
    if (canFlourish) {
      const nearbyFoe = findNearestEnemy(ctx, u, 320);
      if (!nearbyFoe) {
        u.idleTime = (u.idleTime || 0) + dt;
        if (u.idleTime >= 5.0 && (!u.idleFlourish || u.idleFlourish === 'none')) {
          if (Math.random() < dt * 0.45) {
            if (u.type === 'swordwrath' || u.type === 'elite_swordwrath') {
              const r = Math.random();
              u.idleFlourish = r < 0.34 ? 'pushup' : r < 0.58 ? 'inspect' : r < 0.80 ? 'wrist_spin' : 'arm_shake';
            } else {
              u.idleFlourish = Math.random() < 0.5 ? 'pushup' : 'shield_roll';
            }
          }
        } else if (u.idleTime >= 8.6 && u.idleFlourish && u.idleFlourish !== 'none') {
          u.idleFlourish = 'none';
          u.idleTime = Math.random() * 2.0;
        }
      } else {
        u.idleTime = 0;
        u.idleFlourish = 'none';
      }
    } else {
      u.idleTime = 0;
      u.idleFlourish = 'none';
    }
  }

  private triggerSwordwrathLeap(ctx: AIUpdateContext, u: BattleUnit): void {
    const airTime = (2 * 350) / 1240;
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
    spawnParticles(ctx, u.x - u.facing * 10, u.y, 2, 6, 'smoke', '#b8a890', 85, 4, 0.35);
    soundEngine.playSwordSlash();
  }

  private updateUserControlledUnit(ctx: AIUpdateContext, u: BattleUnit, dt: number): void {
    u.effectiveMoveSpeed = 0;
    if (u.freezeTimer > 0 || u.stunTimer > 0) return;

    const inp = this.manualInput;
    const stats = UNIT_STATS[u.type];
    const ownStatue = u.team === 'player' ? this.playerStatue : this.enemyStatue;
    const enemyStatue = u.team === 'player' ? this.enemyStatue : this.playerStatue;
    const enemyBarricade = findNearestEnemyBarricade(ctx, u);

    // Pause primary actions while windup ritual/throw/headbutt/stomp runs
    const inSpecialAnim =
      Boolean(u.spearThrowAnim && u.spearThrowAnim > 0) ||
      Boolean(u.summonAnim && u.summonAnim > 0) ||
      Boolean(u.headbuttAnimTimer && u.headbuttAnimTimer > 0) ||
      Boolean(u.earthquakeAnimTimer && u.earthquakeAnimTimer > 0);

    // Official SW:L Skin UC movement bonuses
    const ucSpeedBoost =
      (unitHasSkin(u, 'classic') && u.type === 'swordwrath' ? 1.2 : 1.0) *
      (unitHasSkin(u, 'leaf') && u.type !== 'giant' ? 1.2 : 1.0) *
      (unitHasSkin(u, 'savage') ? 1.25 : 1.0) *
      (u.rageTimer > 0 ? 1.18 : 1.0) *
      (u.slowTimer > 0 ? 0.55 : 1.0);

    // Block stance (Shift / Block button) — Swordwrath retains 100% speed, Spearton slows to 55% & CAN attack while blocking!
    const isUcSpearton =
      u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton';
    const canBlock = u.type === 'swordwrath' || u.type === 'elite_swordwrath' || isUcSpearton;
    u.isBlocking =
      canBlock &&
      inp.block &&
      (isUcSpearton || u.state !== 'attack') &&
      u.state !== 'leap' &&
      !inSpecialAnim;

    // Movement
    let mx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    let my = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
    const blockSlow =
      u.isBlocking && (u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton')
        ? 0.55
        : stats.isRanged && (inp.attack || inp.isAimingBow)
        ? 0.64
        : 1.0;

    if (u.state === 'leap') {
      if (mx !== 0) u.x += mx * 65 * dt;
      if (my !== 0) u.y += my * 0.26 * dt;
    } else if (!inSpecialAnim && (mx !== 0 || my !== 0)) {
      if (mx !== 0 && !(stats.isRanged && (inp.attack || inp.isAimingBow))) {
        u.facing = mx > 0 ? 1 : -1;
      }
      const moveSpd = u.moveSpeed * ucSpeedBoost * blockSlow * 1.15;
      u.x += mx * moveSpd * dt;
      u.y += my * 0.42 * dt;
      u.effectiveMoveSpeed = mx !== 0 ? moveSpd : u.moveSpeed * ucSpeedBoost * blockSlow * 0.45;
      u.mineAnimTimer = 0;
      u.mineProgress = 0;
      this.pendingMineHits.delete(u.id);
      if (u.state !== 'attack') u.state = 'move';
    } else if (u.state === 'mine') {
      // Keep u.state = 'mine' until mineAnimTimer <= 0 (mineProgress is driven 1:1 from mineAnimTimer/mineSwingDur!)
      if (!u.mineAnimTimer || u.mineAnimTimer <= 0) {
        u.state = 'idle';
        u.mineProgress = 0;
      }
    } else if (u.state === 'move') {
      u.state = 'idle';
    }

    // UC Spearton rearm near own castle (x < 185 player / WORLD_WIDTH - 185 enemy)!
    if (
      (u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton') &&
      !u.hasSpear &&
      !(u.spearThrowAnim && u.spearThrowAnim > 0)
    ) {
      const nearOwnCastle = u.team === 'player' ? u.x < 185 : u.x > WORLD_WIDTH - 185;
      if (nearOwnCastle) {
        u.hasSpear = true;
        u.spearRegenTimer = 0;
        soundEngine.playShieldBlock();
        spawnParticles(ctx, u.x, u.y, 34, 8, 'spark', '#ffe866', 90, 3.5, 0.45);
        addFloatingText(ctx, u.x, u.y, 58, 'SPEAR REARMED!', '#ffe866', 0.9, 0.8);
      }
    }

    // Miner auto-deposit when returning to Statue manually (+ depositAnimTimer = 0.35 + gold sparkle burst!)
    if (u.type === 'miner' && u.goldCarried > 0 && Math.abs(u.x - ownStatue.x) < 75) {
      const cap = u.goldCapacity * (this.minerHustleTimer[u.team] > 0 ? 2 : 1);
      const avatarBonus = u.team === 'player' && this.config.tournamentAvatar === 'miner' && u.goldCarried >= cap ? 1.1 : 1.0;
      const bonus = (ownStatue.texture === 'golden' ? 1.1 : 1.0) * avatarBonus;
      const dep = Math.round(u.goldCarried * bonus);
      ctx.addGold(u.team, dep);
      ctx.onGoldMined(u.team, dep);
      u.depositAnimTimer = 0.35;
      soundEngine.playGoldClink();
      spawnParticles(ctx, ownStatue.x + (u.team === 'player' ? 18 : -18), u.y, 34, 10, 'gold', '#ffe14d', 110, 4, 0.55);
      addFloatingText(ctx, ownStatue.x, 0.5, 92, `+${dep}g`, '#ffd84d', 1.1, 1.0);
      u.goldCarried = 0;
    }

    if (inSpecialAnim) return;

    // Synced Swordwrath LEAP SLASH state (uses unified executeSwordwrathLeapSlam!)
    if (u.state === 'leap') {
      u.leapElapsed = (u.leapElapsed || 0) + dt;
      const total = u.leapTotalTime || 0.64;
      u.attackAnimProgress = Math.min(1, u.leapElapsed / total);
      const descendingImpact = !u.attackDealtHit && ((u.jumpVz < 0 && u.jumpZ <= 18) || u.attackAnimProgress >= 0.78);
      if (descendingImpact) {
        u.attackDealtHit = true;
        executeSwordwrathLeapSlam(ctx, u, enemyStatue, enemyBarricade);
      }
      if (u.attackAnimProgress >= 1 && u.jumpZ <= 0) {
        u.state = 'idle';
        u.attackAnimProgress = 0;
      }
      return;
    }

    // Active standard Attack animation progression (synced with UnitAI via shared helpers!)
    if (u.state === 'attack') {
      const asBoost =
        (unitHasSkin(u, 'classic') && u.type === 'swordwrath' ? 1.25 : 1.0) *
        (unitHasSkin(u, 'savage') ? 1.28 : 1.0) *
        (u.rageTimer > 0 ? 2.0 : 1.0) *
        (u.slowTimer > 0 ? 0.65 : 1.0);
      const animSpeed = getUnitAttackAnimSpeed(u, true);
      u.attackAnimProgress += dt * animSpeed * asBoost;
      const hitFrame = getUnitAttackHitFrame(u);
      if (!u.attackDealtHit && u.attackAnimProgress >= hitFrame) {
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
      if (inp.attack || inp.isAimingBow || inp.aimMode === 'pointer') {
        u.facing = launch.facing;
        const curA = u.aimAngle ?? launch.elev;
        u.aimAngle = curA + (launch.elev - curA) * Math.min(1, dt * 18);
      } else {
        const curA = u.aimAngle ?? 0.1;
        u.aimAngle = curA + (0.1 - curA) * Math.min(1, dt * 8);
      }

      if (inp.attack || inp.isAimingBow) {
        if (!this.wasDrawingBow) {
          soundEngine.playBowCharge();
          this.wasDrawingBow = true;
        }
        this.bowCharge = Math.min(1, this.bowCharge + dt * 1.9);
        u.bowDraw = Math.min(1, 0.25 + this.bowCharge * 0.75);
        this.pendingBowShot = false;
      } else if (this.bowCharge > 0.03 || this.pendingBowShot) {
        this.wasDrawingBow = false;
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
          const cdMult = unitHasSkin(u, 'savage') ? 0.82 : 1.0;
          u.attackTimer = u.attackCooldown * 0.68 * cdMult;
          this.bowCharge = 0;
          this.pendingBowShot = false;
          u.bowDraw = 0;
        } else {
          this.pendingBowShot = true;
          u.bowDraw = Math.max(0.2, (u.bowDraw || 0) * 0.9);
        }
      } else {
        this.wasDrawingBow = false;
        this.bowCharge = 0;
        u.bowDraw = Math.max(0, (u.bowDraw || 0) - dt * 6);
      }
      return;
    }

    // Primary Attack / Manual Mining / Running Forward Jump-Slash!
    if (inp.attack) {
      // UC Magikill close-range 5 dmg melee attack when Blast is on cooldown!
      if (u.type === 'magikill' && u.attackTimer > 0 && ctx.getMagikillMeleeCd(u.id) <= 0) {
        const closeFoe = findNearestEnemy(ctx, u, 68);
        if (closeFoe) {
          u.facing = closeFoe.x >= u.x ? 1 : -1;
          u.state = 'attack';
          u.attackAnimProgress = 0;
          u.attackDealtHit = false;
          u.attackVariant = 2;
          ctx.setMagikillMeleeCd(u.id, 1.0);
          return;
        }
      }

      if (u.attackTimer <= 0) {
        if (u.type === 'miner') {
          const nearMine = this.mines.find((m) => (m.infinite || m.gold > 0) && Math.abs(m.x - u.x) < 75);
          if (nearMine) {
            const pickMult =
              1 + (u.team === 'player' ? this.config.playerUpgrades.minerPickaxe : this.enemyUpgrades.minerPickaxe) * 0.2;
            const hustleMult = this.minerHustleTimer[u.team] > 0 ? 2.0 : 1.0;
            const iceSlowMult = u.slowTimer > 0 ? 0.55 : 1.0;
            const swingDur = Math.max(0.18, 0.45 / (pickMult * hustleMult * iceSlowMult));

            u.state = 'mine';
            u.facing = nearMine.x >= u.x ? 1 : -1;
            u.mineSwingDur = swingDur;
            u.mineAnimTimer = swingDur;
            u.mineProgress = 0;
            u.attackTimer = swingDur;
            // Award gold chunk at pickaxe strike impact (0.52 progress) inside updateSingleUnit!
            this.pendingMineHits.set(u.id, { mineId: nearMine.id, awarded: false });
            return;
          }
        }

        // Authentic SW:L Swordwrath control: Running forward + Attack into enemy ahead automatically performs Leap Slash!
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
            this.triggerSwordwrathLeap(ctx, u);
            return;
          }
        }

        u.state = 'attack';
        u.attackAnimProgress = 0;
        u.attackDealtHit = false;
        if (u.type === 'magikill') {
          u.attackVariant = 0;
        } else if (
          u.type === 'giant' ||
          u.type === 'giant_dead' ||
          u.type === 'stone_giant' ||
          u.type === 'griffon' ||
          u.type === 'final_boss'
        ) {
          u.attackVariant = (u.attackVariant + 1) % 2;
        } else {
          u.attackVariant = (u.attackVariant + 1) % 3;
        }
        const blockAtkMult = isUcSpearton && u.isBlocking ? 1.22 : 1.0;
        const cdMult =
          (u.rageTimer > 0 ? 0.5 : 1.0) *
          (unitHasSkin(u, 'savage') ? 0.8 : 1.0) *
          (unitHasSkin(u, 'classic') && u.type === 'swordwrath' ? 0.84 : 1.0) *
          (u.slowTimer > 0 ? 1.45 : 1.0) *
          blockAtkMult;
        u.attackTimer = u.attackCooldown * cdMult * 0.86;
        u.lastAttackCooldownMax = u.attackTimer;
        return;
      }
    }

    // Special Abilities (`F` / Special button)
    if (inp.special) {
      inp.special = false;
      // Swordwrath LEAP SLASH
      if ((u.type === 'swordwrath' || u.type === 'elite_swordwrath') && u.leapCooldown <= 0) {
        this.triggerSwordwrathLeap(ctx, u);
        return;
      }
      // Spearton SPEAR THROW (0.42s windup; aim strictly along u.facing or pointer — NEVER backwards!)
      if ((u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton') && u.hasSpear) {
        let tx = u.x + u.facing * 420;
        let ty = u.y;
        if (inp.aimMode === 'pointer' && inp.hasPointerAim) {
          const pdx = inp.aimWorldX - u.x;
          if (Math.abs(pdx) > 16) u.facing = pdx >= 0 ? 1 : -1;
          tx = Math.abs(pdx) >= 80 ? inp.aimWorldX : u.x + u.facing * 360;
        } else {
          // Prioritize nearest enemy strictly IN FRONT of Spearton
          let bestD = 620;
          for (const e of this.units) {
            if (e.team === u.team || e.state === 'dead' || e.state === 'garrisoned' || e.state === 'rising') continue;
            const d = (e.x - u.x) * u.facing;
            if (d > 20 && d < bestD) {
              bestD = d;
              tx = e.x;
              ty = e.y;
            }
          }
        }
        this.startSpearThrow(u, tx, ty);
        return;
      }
      // Magikill MANUAL SUMMON MINION (0.75s summonAnim ritual + rising classic Minions!)
      if (u.type === 'magikill' && u.summonCooldown <= 0) {
        const activeMinions = this.units.filter(
          (m) => m.team === u.team && m.type === 'minion' && m.summonerId === u.id && m.state !== 'dead'
        ).length;
        const maxCap = ctx.maxMinionsPerMagikill[u.team];
        if (activeMinions < maxCap) {
          u.summonCooldown = 5.0;
          this.startSummonRitual(u);
        } else {
          addFloatingText(ctx, u.x, u.y, 58, `MAX MINIONS (${maxCap})`, '#d8b3ff', 0.9, 0.75);
        }
        return;
      }
      // Meric PROJECTILE BARRIER
      if (u.type === 'meric') {
        this.tryActivateMericBarrier(ctx, u);
        return;
      }
      // Giant / Griffon / Stone Giant EARTHQUAKE STOMP (UC non-Classic Giants, Griffon, Stone Giant!)
      if (
        (u.type === 'griffon' || u.type === 'stone_giant' || (u.type === 'giant' && u.skin !== 'classic')) &&
        u.earthquakeCooldown <= 0
      ) {
        u.earthquakeCooldown = 7.0;
        performEarthquake(ctx, u);
        return;
      }
    }

    // Spearton HEADBUTT (`G` key / Headbutt button — decoupled via headbuttAnimTimer = 0.45, hit at progress >= 0.42!)
    if (
      inp.headbutt &&
      (u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton') &&
      u.headbuttCooldown <= 0
    ) {
      inp.headbutt = false;
      u.headbuttCooldown = 4.0;
      u.headbuttAnimTimer = 0.45;
      u.headbuttHitApplied = false;
      u.isBlocking = false;
      u.vx = u.facing * 235;
    }
  }

  private resolveUnitSeparation(dt: number): void {
    const players = this.sepPlayers;
    const enemies = this.sepEnemies;
    players.length = 0;
    enemies.length = 0;
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (
        u.state === 'dead' ||
        u.state === 'garrisoned' ||
        u.state === 'rising' ||
        u.state === 'leap' ||
        u.state === 'pouncing' ||
        u.jumpZ > 4
      ) {
        continue;
      }
      if (u.team === 'player') players.push(u);
      else enemies.push(u);
    }
    const pLen = players.length;
    const eLen = enemies.length;
    if (pLen === 0 || eLen === 0) return;

    players.sort((a, b) => a.x - b.x);
    enemies.sort((a, b) => a.x - b.x);

    const maxPush = 95 * dt;
    let jStart = 0;
    for (let i = 0; i < pLen; i++) {
      const a = players[i];
      const aRole = UNIT_STATS[a.type].role;
      const aRad = aRole === 'giant' || aRole === 'boss' ? 28 : 13;
      const maxCheckGap = (aRad + 28) * 0.58;
      while (jStart < eLen && enemies[jStart].x < a.x - maxCheckGap) {
        jStart++;
      }
      for (let j = jStart; j < eLen; j++) {
        const b = enemies[j];
        const dx = b.x - a.x;
        if (dx >= maxCheckGap) break;
        const dy = b.y - a.y;
        if (Math.abs(dy) > 0.14) continue;
        const bRole = UNIT_STATS[b.type].role;
        const bRad = bRole === 'giant' || bRole === 'boss' ? 28 : 13;
        const minGap = (aRad + bRad) * 0.58;
        const absDx = Math.abs(dx);
        if (absDx >= minGap) continue;

        // Don't impede player-controlled unit weaving through crowds
        const aFixed = a.isUserControlled || a.state === 'mine';
        const bFixed = b.isUserControlled || b.state === 'mine';
        if (aFixed && bFixed) continue;

        const dir = absDx > 0.5 ? Math.sign(dx) : a.id < b.id ? 1 : -1;
        const overlap = minGap - absDx;
        const push = Math.min(maxPush, overlap * 0.45);
        if (!aFixed && !bFixed) {
          a.x = Math.max(55, Math.min(WORLD_WIDTH - 55, a.x - dir * push * 0.5));
          b.x = Math.max(55, Math.min(WORLD_WIDTH - 55, b.x + dir * push * 0.5));
        } else if (!aFixed) {
          a.x = Math.max(55, Math.min(WORLD_WIDTH - 55, a.x - dir * push));
        } else if (!bFixed) {
          b.x = Math.max(55, Math.min(WORLD_WIDTH - 55, b.x + dir * push));
        }
      }
    }
  }

  private updateProjectiles(ctx: AIUpdateContext, dt: number): void {
    const { groundBandH } = getGroundMetrics(this.viewportHeight);
    if (this.projectiles.length === 0) return;
    const unitById = this.unitById;
    const hasBarriers = this.mericBarriers.size > 0;
    const hasBarricades = this.barricades.length > 0;
    for (let pi = 0; pi < this.projectiles.length; pi++) {
      const p = this.projectiles[pi];
      if (!p.active) continue;
      if (p.kind === 'turret_laser') {
        p.life = (p.life ?? 0) - dt;
        if (p.life <= 0) {
          p.active = false;
        }
        continue;
      }
      p.trail.push({ x: p.x, z: p.z });
      const maxTrailLen = p.isCastleArrow || p.isArrowRain || p.shooterId === -2 ? 13 : 7;
      if (p.trail.length > maxTrailLen) p.trail.shift();

      const prevX = p.x;
      const prevY = p.y;
      const prevZ = p.z;
      const gravity = p.kind === 'toxic_glob' ? 540 : 480;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= gravity * dt;

      const enemyTeam: Team = p.team === 'player' ? 'enemy' : 'player';
      const shooter = p.shooterId > 0 ? unitById.get(p.shooterId) || null : null;

      // Meric Projectile Barrier interception!
      if (hasBarriers) {
        let blockedByBarrier = false;
        for (const [mericId, st] of this.mericBarriers.entries()) {
          if (st.active <= 0) continue;
          const meric = unitById.get(mericId);
          if (meric && meric.team === enemyTeam && meric.state !== 'dead' && Math.abs(p.x - meric.x) <= 95 && p.z < 110 && p.z > 0) {
            blockedByBarrier = true;
            spawnParticles(ctx, p.x, p.y, p.z, 6, 'spark', '#78ecff', 105, 3.5, 0.35);
            soundEngine.playShieldBlock();
            p.active = false;
            break;
          }
        }
        if (blockedByBarrier) continue;
      }

      const segMinX = prevX < p.x ? prevX : p.x;
      const segMaxX = prevX > p.x ? prevX : p.x;

      // Archidon arrows (excluding Castle Archers & Arrow Rain spell) CANNOT shoot over/past barricades!
      const isGroundArrow =
        (p.kind === 'arrow' || p.kind === 'fire_arrow') &&
        !p.isCastleArrow &&
        !p.isArrowRain &&
        p.shooterId !== -2;
      if (isGroundArrow && hasBarricades) {
        const minBarX = segMinX - 34;
        const maxBarX = segMaxX + 34;
        let hitBarricade = false;
        for (let bIdx = 0; bIdx < this.barricades.length; bIdx++) {
          const b = this.barricades[bIdx];
          if ((b.team === 'neutral' || b.team === enemyTeam) && b.hp > 0 && b.x >= minBarX && b.x <= maxBarX) {
            b.hp = Math.max(0, b.hp - Math.round(p.damage * 0.6));
            spawnParticles(ctx, b.x, p.y, Math.min(82, Math.max(18, p.z)), 4, 'spark', '#c49862', 70, 3, 0.28);
            soundEngine.playArrowLand();
            p.active = false;
            hitBarricade = true;
            break;
          }
        }
        if (hitBarricade) continue;
      }

      // Swept 4-substep hit check with fast X-range pre-filter!
      for (let ui = 0; ui < this.units.length; ui++) {
        const u = this.units[ui];
        if (u.team !== enemyTeam || u.state === 'dead' || u.state === 'garrisoned' || u.state === 'rising') continue;
        const s = u.sizeScale * (u.unitScaleOverride ?? 1);
        const uStats = UNIT_STATS[u.type];
        const isGiant = uStats.role === 'giant' || uStats.role === 'boss';
        const hitRadiusX = (isGiant ? 32 : 24) * s;
        if (u.x + hitRadiusX < segMinX || u.x - hitRadiusX > segMaxX) continue;
        const unitBottomZ = Math.max(-8, u.jumpZ - 8);
        const unitTopZ = (u.isCrawling ? 26 : 68) * s + u.jumpZ;
        let hitX = p.x;
        let hitZ = p.z;
        let hit = false;
        for (let step = 1; step <= 4; step++) {
          const frac = step / 4;
          const sx = prevX + (p.x - prevX) * frac;
          const sy = prevY + (p.y - prevY) * frac;
          const sz = prevZ + (p.z - prevZ) * frac;
          // Convert projectile's screen-Y height into the unit's ground-plane Z so hits match visuals 1:1!
          const relZ = sz + (u.y - sy) * groundBandH;
          if (Math.abs(sx - u.x) <= hitRadiusX && relZ >= unitBottomZ && relZ <= unitTopZ) {
            hit = true;
            hitX = sx;
            hitZ = relZ;
            break;
          }
        }
        if (hit) {
          // Exact head/crown zone: 50*s..68*s (crawling zombies cannot be headshot at standing height!)
          // ONLY UC arrows/fire_arrows can headshot (NEVER thrown spears or toxic globs!)
          const headThreshold = u.jumpZ + 50 * s;
          const isArrowKind = p.kind === 'arrow' || p.kind === 'fire_arrow';
          const isHeadshot =
            !u.isCrawling &&
            Boolean(uStats.headshotVulnerable) &&
            u.type !== 'meric' &&
            isArrowKind &&
            hitZ >= headThreshold &&
            p.userControlled;

          let blockedOnShield = false;
          let completeShieldBlock = false;
          const dealt = applyDamageToUnit(ctx, shooter, u, p.damage, {
            isRanged: true,
            isHeadshot,
            knockback: p.kind === 'spear' ? 120 : isHeadshot ? 48 : 22,
            deathCause: p.kind === 'spear' ? 'spear' : 'arrow',
            projectileVx: p.vx,
            onBlockedByShield: (complete) => {
              blockedOnShield = true;
              completeShieldBlock = complete;
            },
          });

          // Apply Castle Archidon skin effects (Ice slow & Voltaic charge) when arrow hits!
          if (p.isCastleArrow && dealt > 0 && (u.state as string) !== 'dead') {
            if (p.skin === 'ice') {
              const livingGiant = u.type === 'giant' || u.type === 'griffon' || u.type === 'final_boss';
              if (!livingGiant) {
                u.slowTimer = Math.max(u.slowTimer, 3.5);
                spawnParticles(ctx, u.x, u.y, 24 * s, 4, 'ice', '#b8f2ff', 70, 3.5, 0.4);
              }
            } else if (p.skin === 'voltaic') {
              this.castleVoltaicCharge[p.team] = Math.min(100, this.castleVoltaicCharge[p.team] + 34);
              if (this.castleVoltaicCharge[p.team] >= 100) {
                this.castleVoltaicCharge[p.team] = 0;
                triggerVoltaicBolt(ctx, null, u, 60, true);
              }
            }
          }

          if (!completeShieldBlock) {
            soundEngine.playArrowHit(isHeadshot);
            if (isHeadshot && p.userControlled) {
              this.shakeAmount = Math.max(this.shakeAmount, 3.2);
              this.hitStopTimer = Math.max(this.hitStopTimer, 0.022);
              spawnParticles(ctx, hitX, u.y, Math.min(58 * s, hitZ), 8, 'spark', '#ffe84d', 140, 3.6, 0.38);
            }
          }

          if (p.kind === 'toxic_glob' && !completeShieldBlock && !unitHasSkin(u, 'vamp')) {
            u.poisonTimer = Math.max(u.poisonTimer, 4.5);
            spawnParticles(ctx, u.x, u.y, hitZ, 6, 'circle', '#7ae038', 80, 4, 0.45);
          }

          // Arrows never permanently stay stuck on hit; only thrown spears may briefly lodge if needed
          if (p.kind === 'spear' && u.stuckArrows.length < 2) {
            const clampedY = Math.max(6, Math.min(58 * s, hitZ - u.jumpZ));
            if (blockedOnShield) {
              u.stuckArrows.push({
                offsetX: u.facing * (12 + Math.random() * 5),
                offsetY: Math.max(16, Math.min(42 * s, clampedY)),
                angle: Math.atan2(-p.vz, p.vx),
                isFire: false,
                isSpear: true,
                onShield: true,
              });
            } else if (dealt > 0) {
              u.stuckArrows.push({
                offsetX: hitX - u.x,
                offsetY: clampedY,
                angle: Math.atan2(-p.vz, p.vx),
                isFire: false,
                isSpear: true,
                onShield: false,
              });
            }
          }

          p.active = false;
          break;
        }
      }
      if (!p.active) continue;

      // Hit Barricade (enemy OR neutral center Tournament Rock Barrier!)
      for (let bIdx = 0; bIdx < this.barricades.length; bIdx++) {
        const b = this.barricades[bIdx];
        if ((b.team === 'neutral' || b.team === enemyTeam) && b.hp > 0 && Math.abs(p.x - b.x) < 34 && p.z < 105) {
          b.hp = Math.max(0, b.hp - Math.round(p.damage * 0.6));
          p.active = false;
          break;
        }
      }
      if (!p.active) continue;

      // Hit Enemy Statue (Archidon Rain arrows shooterId === -2 MUST NOT damage enemy Statue!)
      const targetStatue = enemyTeam === 'player' ? this.playerStatue : this.enemyStatue;
      if (p.shooterId !== -2 && targetStatue.hp > 0 && Math.abs(p.x - targetStatue.x) < 55 && p.z < 175) {
        const isArrow = p.kind === 'arrow' || p.kind === 'fire_arrow';
        applyDamageToStatue(ctx, targetStatue, isArrow ? p.damage * 4.0 : p.damage, true);
        p.active = false;
        continue;
      }

      // Ground impact -> push persistent ground decal + arrow land audio!
      if (p.z <= 0 || p.x < 0 || p.x > WORLD_WIDTH) {
        if (p.z <= 0) {
          if (p.kind === 'toxic_glob') {
            spawnParticles(ctx, p.x, p.y, 3, 7, 'circle', '#7ae038', 75, 4, 0.45);
            this.addGroundDecal({
              kind: 'undead_blood',
              x: p.x,
              y: p.y,
              angle: 0,
              scale: 0.75,
              life: 8,
              maxLife: 8,
              color: '#63b82b',
            });
          } else if (p.kind === 'arrow' || p.kind === 'fire_arrow' || p.kind === 'spear') {
            spawnParticles(ctx, p.x, p.y, 2, 3, 'smoke', '#8a7a68', 45, 3, 0.3);
            if (p.kind === 'spear') {
              this.addGroundDecal({
                kind: p.kind,
                x: p.x,
                y: p.y,
                angle: Math.atan2(-p.vz, p.vx),
                scale: 1.15,
                life: 5,
                maxLife: 5,
                skin: p.skin,
                isGolden: p.shooterType === 'golden_spearton',
              });
            }
            soundEngine.playArrowLand();
          }
        }
        p.active = false;
      }
    }
    // In-place compaction avoiding per-frame array allocation
    let write = 0;
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (p.active) this.projectiles[write++] = p;
    }
    if (write < this.projectiles.length) this.projectiles.length = write;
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

    for (let i = this.groundDecals.length - 1; i >= 0; i--) {
      const d = this.groundDecals[i];
      d.life -= dt;
      if (d.life <= 0) this.groundDecals.splice(i, 1);
    }
  }

  private checkBattleOutcome(_ctx: AIUpdateContext): void {
    // 1. Player Statue Destroyed -> DEFEAT!
    if (this.playerStatue.hp <= 0) {
      soundEngine.playStatueDestroy(true);
      this.finishBattle(false);
      return;
    }

    // 2. Final Boss trigger when Enemy Statue falls in Last Stand / Weekly 5
    if (this.objective === 'destroy_statue' && this.enemyStatue.hp <= 0) {
      if (this.hasFinalBoss && !this.finalBossSpawned && !this.bossIntroActive) {
        // Last Stand iconic reveal: kill all remaining enemy units, spawn fake Stone Giant, then smash it w/ Final Boss!
        for (const u of this.units) {
          if (u.team === 'enemy' && u.state !== 'dead') {
            u.hp = 0;
            u.state = 'dead';
            u.deathKind = 'collapse';
            u.deathDuration = 2.0;
            u.deathTimer = 2.0;
            u.effectiveMoveSpeed = 0;
            u.mericBarrierActive = false;
          }
        }
        soundEngine.playStatueDestroy(true);
        this.shakeAmount = 18;
        this.pushBanner('A STONE GIANT EMERGES...?', '#d0d8e0');
        const fake = this.spawnUnit('stone_giant', 'enemy', this.enemyStatue.x - 45, 0.5, { skin: 'classic' });
        this.fakeStoneGiantId = fake.id;
        this.bossIntroActive = true;
        this.bossIntroTimer = 0;
        this.bossIntroImpactDone = false;
        this.targetCameraX = Math.max(0, Math.min(WORLD_WIDTH - this.viewportWidth, fake.x - this.viewportWidth * 0.65));
        return;
      }

      if (this.bossIntroActive) {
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
      soundEngine.playStatueDestroy(false);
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
      const allWavesSpawned = this.waves.every((w) => w.spawned) && this.endlessSpawnQueue.length === 0;
      if (allWavesSpawned) {
        let anyEnemyAlive = false;
        for (let i = 0; i < this.units.length; i++) {
          const u = this.units[i];
          if (u.team === 'enemy' && u.state !== 'dead') {
            anyEnemyAlive = true;
            break;
          }
        }
        if (!anyEnemyAlive) {
          this.finishBattle(true);
        }
      }
    }
  }

  private pickWaveChampionType(units: Partial<Record<UnitType, number>>): UnitType | null {
    const priority: UnitType[] = [
      'giant_spearton_dead',
      'giant_dead',
      'deadkai',
      'spearton_dead',
      'pouncer_dead',
      'toxic_dead',
      'riser_dead',
      'dead',
    ];
    for (let i = 0; i < priority.length; i++) {
      if ((units[priority[i]] || 0) > 0) return priority[i];
    }
    return null;
  }

  private enqueueEndlessWave(w: EnemyWaveEvent & { spawned?: boolean }): number {
    let added = 0;
    const champType = w.champion ? this.pickWaveChampionType(w.units) : null;
    let champAssigned = false;
    // Queue heavies & specials interspersed cleanly with shamblers for readable combat pacing
    const entries = Object.entries(w.units) as Array<[UnitType, number | undefined]>;
    const risers: Array<{ type: UnitType; skin?: SkinId; isChampion?: boolean; isRiser: boolean }> = [];
    const normals: Array<{ type: UnitType; skin?: SkinId; isChampion?: boolean; isRiser: boolean }> = [];
    let champItem: { type: UnitType; skin?: SkinId; isChampion?: boolean; isRiser: boolean } | null = null;
    for (const [uType, count] of entries) {
      const n = count || 0;
      for (let i = 0; i < n; i++) {
        const isChamp = Boolean(champType && !champAssigned && uType === champType);
        if (isChamp) champAssigned = true;
        const item = {
          type: uType,
          skin: w.skin,
          isChampion: isChamp || undefined,
          isRiser: uType === 'riser_dead',
        };
        if (isChamp) champItem = item;
        else if (item.isRiser) risers.push(item);
        else normals.push(item);
        added++;
      }
    }
    if (champItem) this.endlessSpawnQueue.push(champItem);
    // Slight deterministic interleave so wave fronts show varied silhouettes immediately
    let ri = 0;
    let ni = 0;
    while (ni < normals.length || ri < risers.length) {
      if (ni < normals.length) this.endlessSpawnQueue.push(normals[ni++]);
      if (ni < normals.length) this.endlessSpawnQueue.push(normals[ni++]);
      if (ri < risers.length) this.endlessSpawnQueue.push(risers[ri++]);
    }
    return added;
  }

  private spawnQueuedEndlessUnit(item: {
    type: UnitType;
    skin?: SkinId;
    isChampion?: boolean;
    isRiser: boolean;
  }): BattleUnit {
    let spawnX: number;
    if (item.isRiser) {
      // Fair telegraphed ambush: spawn ahead of the player's base/barricade with clear rise rumble
      const playerBar = this.barricades.find((b) => b.team === 'player' && b.hp > 0);
      const minX = Math.max(780, playerBar ? playerBar.x + 35 : 860);
      const maxX = Math.min(WORLD_WIDTH - 480, minX + 760);
      spawnX = minX + Math.random() * Math.max(120, maxX - minX);
    } else {
      spawnX = WORLD_WIDTH - 140 - Math.random() * 280;
    }
    const laneY = 0.16 + Math.random() * 0.68;
    const spawned = this.spawnUnit(item.type, 'enemy', spawnX, laneY, {
      skin: item.skin,
      isChampion: item.isChampion,
    });
    if (item.isRiser) {
      spawned.state = 'rising';
      spawned.riseProgress = 0;
    }

    // Endless v2 Affixes: Treasure Zombie (1 per night N2+) & Volatile/Swift/Armored elites (N3+)!
    const night = this.config.endlessNight || 1;
    const isBossType =
      item.isChampion || item.type === 'giant_dead' || item.type === 'giant_spearton_dead' || item.type === 'deadkai';
    if (!isBossType) {
      const ws = this.waves.filter((w) => w.spawned).length;
      if (night >= 2 && !this.endlessTreasureSpawned && ws >= 2 && (item.type === 'dead' || item.type === 'pouncer_dead')) {
        if (Math.random() < 0.25) {
          this.endlessTreasureSpawned = true;
          spawned.endlessAffix = 'treasure';
          spawned.hp = Math.round(spawned.hp * 2.1);
          spawned.maxHp = spawned.hp;
          spawned.moveSpeed = Math.round(spawned.moveSpeed * 1.15);
          spawned.customColor = '#d49d1a';
          const isEn = this.config.language === 'en';
          this.pushBanner(
            isEn ? '💰 GOLDEN TREASURE ZOMBIE SPOTTED!' : '💰 黃金財寶殭屍現身！擊殺必掉寶物！',
            '#ffe84d'
          );
          soundEngine.playGoldClink();
        }
      } else if (night >= 3 && !spawned.endlessAffix) {
        const affixChance = Math.min(0.24, 0.08 + (night - 3) * 0.015);
        if (Math.random() < affixChance) {
          const r = Math.random();
          let affix: EndlessAffix;
          if (night >= 6 && r < 0.16 && (item.type === 'dead' || item.type === 'spearton_dead' || item.type === 'riser_dead')) {
            affix = 'banner_bearer';
          } else {
            affix = r < 0.42 ? 'volatile' : r < 0.72 ? 'swift' : 'armored';
          }
          spawned.endlessAffix = affix;
          if (affix === 'swift') {
            spawned.moveSpeed = Math.round(spawned.moveSpeed * 1.32);
          } else if (affix === 'armored') {
            spawned.hp = Math.round(spawned.hp * 1.25);
            spawned.maxHp = spawned.hp;
          } else if (affix === 'banner_bearer') {
            spawned.hp = Math.round(spawned.hp * 1.45);
            spawned.maxHp = spawned.hp;
          }
        }
      }
    }

    return spawned;
  }

  public spawnLootPickup(
    x: number,
    y: number,
    kind: ScrapKind,
    goldValue = 0,
    bonusGems = 0
  ): void {
    const clampedX = Math.max(180, Math.min(WORLD_WIDTH - 140, x));
    const clampedY = Math.max(0.18, Math.min(0.84, y));
    this.scraps.push({
      id: this.nextScrapIdVal++,
      x: clampedX,
      y: clampedY,
      goldValue,
      bonusGems,
      life: kind === 'scrap' ? 22 : 28,
      kind,
    });
  }

  public triggerHolyNova(originX: number, damage = 135, radius = 380): void {
    const c = this.combatCtx ?? this.buildCombatContext();
    c.particles.push({
      x: originX,
      y: 0.48,
      z: 24,
      vx: 0,
      vy: 0,
      vz: 0,
      size: radius * 0.85,
      color: '#ffe86b',
      alpha: 0.92,
      life: 0.55,
      maxLife: 0.55,
      gravity: 0,
      kind: 'ring',
    });
    spawnParticles(c, originX, 0.48, 36, 18, 'gold', '#fff08a', 210, 5.2, 0.65);
    this.shakeAmount = Math.max(this.shakeAmount, 7.5);
    soundEngine.playLightning();
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (u.team === 'enemy' && u.state !== 'dead' && u.state !== 'garrisoned' && Math.abs(u.x - originX) <= radius) {
        applyDamageToUnit(c, null, u, damage, {
          isMagic: true,
          fromSkinProc: true,
          knockback: 185,
          knockbackDir: u.x >= originX ? 1 : -1,
          stunDuration: 0.85,
          deathCause: 'shock',
        });
      }
    }
  }

  /** Interactive Fallen Magikill Grave Easter Egg beside player statue (tap 3x to awaken spirit!). */
  public tryClickMagikillGrave(worldX: number, worldYScreen: number): boolean {
    if (this.config.mode !== 'endless_deads' || this.magikillAwakened || this.finished) return false;
    const { groundStartY, groundBandH } = getGroundMetrics(this.viewportHeight);
    const graveX = this.playerStatue.x + 122;
    const graveY = groundStartY + groundBandH * 0.14;
    if (Math.abs(worldX - graveX) <= 58 && Math.abs(worldYScreen - graveY) <= 56) {
      this.magikillGraveClicks += 1;
      const c = this.combatCtx ?? this.buildCombatContext();
      const isEn = this.config.language === 'en';
      spawnParticles(c, graveX, 0.14, 18, 8, 'spark', '#c27dff', 95, 3.8, 0.5);
      soundEngine.playClick();
      if (this.magikillGraveClicks === 1) {
        addFloatingText(c, graveX, 0.14, 46, isEn ? '...' : '……', '#d9a6ff', 1.05, 0.9);
      } else if (this.magikillGraveClicks === 2) {
        addFloatingText(c, graveX, 0.14, 48, isEn ? 'The spirit stirs...' : '英靈正在甦醒…', '#d9a6ff', 1.1, 1.0);
      } else if (this.magikillGraveClicks >= 3) {
        this.awakenFallenMagikill(graveX);
      }
      return true;
    }
    return false;
  }

  public awakenFallenMagikill(graveX = this.playerStatue.x + 122): void {
    if (this.magikillAwakened) return;
    this.magikillAwakened = true;
    const c = this.combatCtx ?? this.buildCombatContext();
    const isEn = this.config.language === 'en';
    const ghost = this.spawnUnit('magikill', 'player', graveX + 18, 0.34, {
      skin: 'voltaic',
      isSummonedSpell: true,
    });
    ghost.isGhostAlly = true;
    ghost.hp = Math.round(ghost.maxHp * 1.8);
    ghost.maxHp = ghost.hp;
    ghost.damage = Math.round(ghost.damage * 1.35);
    ghost.customColor = '#5d348f';
    spawnParticles(c, graveX + 18, 0.34, 34, 20, 'spark', '#d99bff', 165, 4.8, 0.72);
    this.shakeAmount = Math.max(this.shakeAmount, 8);
    soundEngine.playWarHorn('reinforce');
    this.pushBanner(
      isEn ? '👻 FALLEN MAGIKILL: "FOR ORDER, ONE LAST TIME!"' : '👻 英靈大法師：「為了秩序，最後一戰！」',
      '#d9a6ff'
    );
    // Gift 2 bonus orbs near the awakened grave!
    this.spawnLootPickup(graveX + 68, 0.42, 'heal_orb', 0, 0);
    this.spawnLootPickup(graveX + 105, 0.56, 'gold_chest', 140, 0);
  }

  public gainEndlessEnergy(amount: number): void {
    if (this.config.mode !== 'endless_deads' || amount <= 0) return;
    const batteryMult = 1 + (this.endlessBlessings.solar_battery || 0) * 0.3;
    this.endlessEnergy = Math.min(100, this.endlessEnergy + amount * batteryMult);
  }

  public triggerEndlessSupport(id: EndlessSupportId): boolean {
    if (this.config.mode !== 'endless_deads' || this.finished || this.paused) return false;
    const cfg = ENDLESS_SUPPORTS[id];
    if (!cfg) return false;
    if (this.endlessEnergy < cfg.cost || this.endlessSupportCds[id] > 0) return false;

    this.endlessEnergy = Math.max(0, this.endlessEnergy - cfg.cost);
    this.endlessSupportCds[id] = cfg.cooldown;
    this.endlessSupportUses += 1;
    const isEn = this.config.language === 'en';
    const c = this.combatCtx ?? this.buildCombatContext();
    const night = this.config.endlessNight || 1;

    if (id === 'solar_beam') {
      // Pick densest zombie cluster (prioritizing Champions & Giants!)
      const enemies = this.units.filter((u) => u.team === 'enemy' && u.state !== 'dead' && u.state !== 'rising');
      let targetX = Math.min(WORLD_WIDTH - 280, Math.max(620, this.playerStatue.x + 560));
      if (enemies.length > 0) {
        let bestScore = -1;
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          let score = e.isChampion ? 10 : e.type === 'giant_spearton_dead' || e.type === 'giant_dead' ? 6 : 1;
          for (let j = 0; j < enemies.length; j++) {
            if (Math.abs(enemies[j].x - e.x) <= 185) score += 1;
          }
          if (score > bestScore) {
            bestScore = score;
            targetX = e.x;
          }
        }
      }
      this.solarBeams.push({
        x: Math.max(460, Math.min(WORLD_WIDTH - 160, targetX)),
        y: 0.48,
        width: 210,
        timer: 2.6,
        maxTimer: 2.6,
        tickAcc: 0,
      });
      soundEngine.playLightning();
      this.shakeAmount = Math.max(this.shakeAmount, 9.5);
      this.pushBanner(
        isEn ? '☀️ SOLAR BEAM INBOUND — MELTING HORDE!' : '☀️ 聖光轟炸啟動 — 毀滅級最大生命真傷！',
        '#ffe066'
      );
      return true;
    }

    if (id === 'dawn_rally') {
      this.endlessDawnRallyBuffTimer = 9.0;
      const healStat = Math.round(this.playerStatue.maxHp * 0.08);
      this.playerStatue.hp = Math.min(this.playerStatue.maxHp, this.playerStatue.hp + healStat);
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (u.team === 'player' && u.state !== 'dead') {
          u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.35));
          u.poisonTimer = 0;
          u.slowTimer = 0;
          u.freezeTimer = 0;
          u.rageTimer = Math.max(u.rageTimer, 9.0);
          spawnParticles(c, u.x, u.y, 26, 4, 'circle', '#7dffaa', 55, 3.2, 0.45);
        } else if (u.team === 'enemy' && u.state !== 'dead' && Math.abs(u.x - this.playerStatue.x) <= 780) {
          u.vx = Math.max(u.vx, 210);
          u.stunTimer = Math.max(u.stunTimer, 0.8);
        }
      }
      soundEngine.playWarHorn('attack');
      this.shakeAmount = Math.max(this.shakeAmount, 6.5);
      this.triggerHolyNova(this.playerStatue.x + 120, 80, 480);
      this.pushBanner(
        isEn ? '📯 DAWN RALLY! +35% HEAL & +8% STATUE!' : '📯 破曉號角！全軍回血 35%、雕像修復 8% 與狂戰！',
        '#6eff9d'
      );
      return true;
    }

    if (id === 'royal_airdrop') {
      const dropX = Math.max(520, Math.min(WORLD_WIDTH - 480, this.playerStatue.x + 360 + Math.random() * 140));
      this.spawnSkySupplyDrop(dropX, true);
      soundEngine.playWarHorn('reinforce');
      this.pushBanner(
        isEn
          ? night >= 15
            ? '🪂 ROYAL AIRDROP: GRIFFON & CHAMPIONS!'
            : '🪂 ROYAL AIRDROP INCOMING!'
          : night >= 15
          ? '🪂 皇家空投：巨獸獅鷲與黃金親衛隊降臨！'
          : '🪂 皇家空投正在空降前線！',
        '#7cd4ff'
      );
      return true;
    }
    return false;
  }

  public spawnSkySupplyDrop(customX?: number, isAirdrop = false): void {
    const x =
      customX ??
      Math.max(560, Math.min(WORLD_WIDTH - 680, this.playerStatue.x + 420 + Math.random() * 520));
    this.skyDrops.push({
      id: this.nextSkyDropId++,
      x,
      y: 0.44 + (Math.random() - 0.5) * 0.14,
      altitude: isAirdrop ? 320 : 380,
      landed: false,
      life: isAirdrop ? 4 : 30,
      isAirdrop,
      swayPhase: Math.random() * Math.PI * 2,
    });
  }

  private openSkyDrop(drop: {
    id: number;
    x: number;
    y: number;
    isAirdrop: boolean;
  }): void {
    const c = this.combatCtx ?? this.buildCombatContext();
    const isEn = this.config.language === 'en';
    const night = this.config.endlessNight || 1;
    soundEngine.playGoldClink();
    this.shakeAmount = Math.max(this.shakeAmount, drop.isAirdrop ? 7.5 : 4.5);
    spawnParticles(c, drop.x, drop.y, 26, 18, 'gold', '#ffe866', 180, 4.6, 0.72);
    this.spawnLootPickup(drop.x - 24, drop.y, 'heal_orb', 0, 0);
    this.spawnLootPickup(drop.x + 28, drop.y, 'rage_scroll', 0, 0);

    if (drop.isAirdrop) {
      soundEngine.playWarHorn('reinforce');
      if (night >= 15) {
        const grif = this.spawnUnit('griffon', 'player', drop.x, drop.y, { skin: 'classic', isChampion: true });
        grif.isGhostAlly = true;
        const cap = this.spawnUnit('golden_spearton', 'player', drop.x + 54, drop.y - 0.08, {
          skin: 'classic',
          isChampion: true,
        });
        cap.isGhostAlly = true;
        const arc = this.spawnUnit('golden_archidon', 'player', drop.x - 42, drop.y + 0.08, { skin: 'classic' });
        arc.isGhostAlly = true;
      } else if (night >= 8) {
        const cap = this.spawnUnit('golden_spearton', 'player', drop.x + 26, drop.y, {
          skin: 'classic',
          isChampion: true,
        });
        cap.isGhostAlly = true;
        const mage = this.spawnUnit('magikill', 'player', drop.x - 36, drop.y - 0.06, { skin: 'voltaic' });
        mage.isGhostAlly = true;
        const arc = this.spawnUnit('golden_archidon', 'player', drop.x - 16, drop.y + 0.1, { skin: 'classic' });
        arc.isGhostAlly = true;
      } else {
        const gs = this.spawnUnit('golden_spearton', 'player', drop.x + 18, drop.y, { skin: 'classic' });
        gs.isGhostAlly = true;
        const ga = this.spawnUnit('golden_archidon', 'player', drop.x - 26, drop.y + 0.08, { skin: 'classic' });
        ga.isGhostAlly = true;
      }
      addFloatingText(c, drop.x, drop.y, 70, isEn ? 'SQUAD DEPLOYED!' : '空投支援抵達！', '#7cd4ff', 1.2, 1.1);
    } else {
      const goldGain = 180 + Math.min(260, night * 18);
      this.playerGold += goldGain;
      this.gainEndlessEnergy(25);
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (u.team === 'player' && u.state !== 'dead') {
          u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.18));
        }
      }
      if (night >= 8 && Math.random() < 0.55) {
        const ga = this.spawnUnit('golden_archidon', 'player', drop.x, drop.y, { skin: 'classic' });
        ga.isGhostAlly = true;
      } else {
        this.spawnLootPickup(drop.x, drop.y + 0.05, 'relic_gem', 80, 3);
      }
      addFloatingText(c, drop.x, drop.y, 64, `+${goldGain}g  +25%⚡`, '#ffe866', 1.15, 1.15);
      this.pushBanner(
        isEn ? `📦 SUPPLY DROP OPENED! +${goldGain}g & +25% ENERGY!` : `📦 天降補給開啟！+${goldGain}g 與 +25% 戰意！`,
        '#ffe866'
      );
    }
  }

  public spawnLegendHeroDrop(kind?: 'kytchu' | 'atreyos' | 'griffon'): void {
    const isEn = this.config.language === 'en';
    const night = this.config.endlessNight || 1;
    const pick = kind || (night >= 20 ? 'griffon' : night % 10 === 0 ? 'kytchu' : 'atreyos');
    soundEngine.playWarHorn('attack');
    this.shakeAmount = Math.max(this.shakeAmount, 9);
    const c = this.combatCtx ?? this.buildCombatContext();
    if (pick === 'kytchu') {
      const hero = this.spawnUnit('golden_archidon', 'player', 260, 0.44, {
        skin: 'voltaic',
        isChampion: true,
      });
      hero.isGhostAlly = true;
      hero.attackCooldown = Math.max(0.45, hero.attackCooldown * 0.58);
      hero.damage = Math.round(hero.damage * 1.65);
      hero.hp = Math.round(hero.hp * 2.1);
      hero.maxHp = hero.hp;
      hero.rageTimer = 14;
      this.pushBanner(
        isEn ? '🏹 LEGEND KYTCHU ARRIVES TO DEFEND ORDER!' : '🏹 傳奇弓神「凱丘」降臨助陣！',
        '#ffe066'
      );
    } else if (pick === 'griffon') {
      const hero = this.spawnUnit('griffon', 'player', 280, 0.48, {
        skin: 'classic',
        isChampion: true,
      });
      hero.isGhostAlly = true;
      hero.hp = Math.round(hero.hp * 1.6);
      hero.maxHp = hero.hp;
      hero.damage = Math.round(hero.damage * 1.35);
      hero.rageTimer = 12;
      this.pushBanner(
        isEn ? '🦁 TITAN GRIFFON ROARS INTO BATTLE!' : '🦁 傳奇巨獸「獅鷲」震吼降臨！',
        '#ff9d52'
      );
    } else {
      const hero = this.spawnUnit('golden_spearton', 'player', 260, 0.48, {
        skin: 'classic',
        isChampion: true,
      });
      hero.isGhostAlly = true;
      hero.hp = Math.round(hero.hp * 2.1);
      hero.maxHp = hero.hp;
      hero.damage = Math.round(hero.damage * 1.5);
      hero.rageTimer = 14;
      this.pushBanner(
        isEn ? '👑 GENERAL ATREYOS: "FOR INAMORTA!"' : '👑 傳奇將軍「亞崔歐斯」率隊馳援！',
        '#ffe84d'
      );
    }
    spawnParticles(c, 280, 0.46, 36, 22, 'gold', '#ffe866', 180, 4.8, 0.8);
  }

  private activateDawnShrine(): void {
    if (!this.dawnShrine || this.dawnShrine.completed) return;
    this.dawnShrine.completed = true;
    this.dawnShrine.progress = 100;
    this.dawnShrineActivated = true;
    this.endlessShrineBuffTimer = 14.0;
    const isEn = this.config.language === 'en';
    const c = this.combatCtx ?? this.buildCombatContext();
    const s = this.dawnShrine;
    const healStat = Math.round(this.playerStatue.maxHp * 0.1);
    this.playerStatue.hp = Math.min(this.playerStatue.maxHp, this.playerStatue.hp + healStat);
    this.gainEndlessEnergy(35);
    soundEngine.playWarHorn('reinforce');
    soundEngine.playLightning();
    this.shakeAmount = Math.max(this.shakeAmount, 9);
    c.particles.push({
      x: s.x,
      y: s.y,
      z: 24,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 380,
      color: '#ffe866',
      alpha: 0.95,
      life: 0.65,
      maxLife: 0.65,
      gravity: 0,
      kind: 'ring',
    });
    spawnParticles(c, s.x, s.y, 48, 24, 'gold', '#fff08a', 210, 5, 0.8);
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (u.team === 'enemy' && u.state !== 'dead' && Math.abs(u.x - s.x) <= 400) {
        const dmg = Math.min(1800, Math.round(u.maxHp * 0.22 + 95));
        applyDamageToUnit(c, null, u, dmg, {
          isMagic: true,
          fromSkinProc: true,
          stunDuration: 1.5,
          deathCause: 'shock',
        });
      } else if (u.team === 'player' && u.state !== 'dead') {
        u.rageTimer = Math.max(u.rageTimer, 14.0);
      }
    }
    this.pushBanner(
      isEn ? '🌅 DAWN SHRINE AWAKENED! +35% ENERGY & 22% HP BLAST!' : '🌅 曙光聖碑啟用！全軍狂熱、+35% 戰意與 22% 真傷爆裂！',
      '#fff08a'
    );
  }

  /** Unified tap handler for Endless interactive objects: Sky Drop, Dawn Shrine, Statue Prayer, and Magikill Grave. */
  public tryClickEndlessInteractive(worldX: number, worldYScreen: number): boolean {
    if (this.config.mode !== 'endless_deads' || this.finished) return false;
    const { groundStartY, groundBandH } = getGroundMetrics(this.viewportHeight);
    const c = this.combatCtx ?? this.buildCombatContext();
    const isEn = this.config.language === 'en';

    // 1. Tap landed Sky Supply Drop crate to open immediately!
    for (let i = this.skyDrops.length - 1; i >= 0; i--) {
      const d = this.skyDrops[i];
      if (d.landed && !d.isAirdrop) {
        const dy = groundStartY + groundBandH * d.y;
        if (Math.abs(worldX - d.x) <= 68 && Math.abs(worldYScreen - dy) <= 68) {
          this.skyDrops.splice(i, 1);
          this.openSkyDrop(d);
          return true;
        }
      }
    }

    // 2. Tap Dawn Shrine to inject charge (+20% per tap!)
    if (this.dawnShrine && this.dawnShrine.active && !this.dawnShrine.completed) {
      const sy = groundStartY + groundBandH * this.dawnShrine.y;
      if (Math.abs(worldX - this.dawnShrine.x) <= 64 && Math.abs(worldYScreen - (sy - 28)) <= 76) {
        this.dawnShrine.progress = Math.min(100, this.dawnShrine.progress + 20);
        soundEngine.playClick();
        spawnParticles(c, this.dawnShrine.x, this.dawnShrine.y, 44, 6, 'gold', '#ffe866', 90, 3.4, 0.4);
        if (this.dawnShrine.progress >= 100) {
          this.activateDawnShrine();
        } else {
          addFloatingText(c, this.dawnShrine.x, this.dawnShrine.y, 78, `${Math.round(this.dawnShrine.progress)}%`, '#ffe866', 0.95, 0.6);
        }
        return true;
      }
    }

    // 3. Easter Egg #2: Tap Order Statue 5x once per night for Sun Prayer!
    if (!this.statuePrayerUsed) {
      const stY = groundStartY + groundBandH * 0.42;
      if (Math.abs(worldX - this.playerStatue.x) <= 68 && Math.abs(worldYScreen - (stY - 50)) <= 105) {
        this.statuePrayerClicks += 1;
        soundEngine.playClick();
        spawnParticles(c, this.playerStatue.x, 0.44, 90, 6, 'spark', '#ffe866', 90, 3.2, 0.4);
        if (this.statuePrayerClicks >= 5) {
          this.statuePrayerUsed = true;
          this.playerStatue.hp = Math.min(this.playerStatue.maxHp, this.playerStatue.hp + 120);
          this.gainEndlessEnergy(15);
          soundEngine.playWarHorn('reinforce');
          spawnParticles(c, this.playerStatue.x, 0.44, 110, 18, 'gold', '#fff299', 165, 4.6, 0.72);
          this.pushBanner(
            isEn ? '🙏 ORDER BLESSES YOU! +120 HP & +15% ENERGY!' : '🙏 秩序神像庇佑！+120 雕像生命與 +15% 戰意！',
            '#fff08a'
          );
        }
        return true;
      }
    }

    // 4. Existing Magikill Grave Easter Egg (3 taps)
    return this.tryClickMagikillGrave(worldX, worldYScreen);
  }

  private updateEndlessEvents(ctx: AIUpdateContext, dt: number): void {
    if (this.config.mode !== 'endless_deads') return;
    const isEn = this.config.language === 'en';
    const night = this.config.endlessNight || 1;

    // Passive War Energy trickle + Tactical Support cooldowns + buff timers
    this.gainEndlessEnergy(dt * 1.8);
    if (this.endlessSupportCds.solar_beam > 0) this.endlessSupportCds.solar_beam = Math.max(0, this.endlessSupportCds.solar_beam - dt);
    if (this.endlessSupportCds.dawn_rally > 0) this.endlessSupportCds.dawn_rally = Math.max(0, this.endlessSupportCds.dawn_rally - dt);
    if (this.endlessSupportCds.royal_airdrop > 0) this.endlessSupportCds.royal_airdrop = Math.max(0, this.endlessSupportCds.royal_airdrop - dt);
    if (this.endlessDawnRallyBuffTimer > 0) this.endlessDawnRallyBuffTimer = Math.max(0, this.endlessDawnRallyBuffTimer - dt);
    if (this.endlessShrineBuffTimer > 0) this.endlessShrineBuffTimer = Math.max(0, this.endlessShrineBuffTimer - dt);

    // Mid-wave Sky Supply Drop (once per night N2+)
    if (night >= 2 && !this.endlessSkyDropSpawned) {
      this.endlessSkyDropTimer -= dt;
      if (this.endlessSkyDropTimer <= 0) {
        this.endlessSkyDropSpawned = true;
        this.spawnSkySupplyDrop();
        this.pushBanner(
          isEn ? '📦 SKY SUPPLY DROP SPOTTED — GRAB OR CLICK IT!' : '📦 天降黃金補給箱！派兵接近或直接點擊開啟！',
          '#ffe066'
        );
      }
    }

    // Legend Hero Milestone Drop on Night 10, 15, 20, 25...
    if (!this.endlessLegendDropped && night >= 10 && night % 5 === 0 && this.elapsedTime >= 16) {
      this.endlessLegendDropped = true;
      this.spawnLegendHeroDrop();
    }

    // Tick Orbital Solar Beams (true % Max HP anti-sponge damage!)
    for (let i = this.solarBeams.length - 1; i >= 0; i--) {
      const b = this.solarBeams[i];
      b.timer -= dt;
      b.tickAcc += dt;
      // Gently track densest nearby enemy
      const alive = this.units.find((u) => u.team === 'enemy' && u.state !== 'dead' && Math.abs(u.x - b.x) <= 280);
      if (alive) {
        b.x += (alive.x - b.x) * Math.min(1, dt * 1.4);
      }
      if (b.tickAcc >= 0.35) {
        b.tickAcc = 0;
        spawnParticles(ctx, b.x, b.y, 18, 7, 'gold', '#fff08a', 140, 4.0, 0.36);
        for (let ui = 0; ui < this.units.length; ui++) {
          const u = this.units[ui];
          if (u.team === 'enemy' && u.state !== 'dead' && Math.abs(u.x - b.x) <= b.width * 0.55) {
            const pctDmg = Math.min(720, Math.round(u.maxHp * 0.045));
            applyDamageToUnit(ctx, null, u, 30 + pctDmg, {
              isMagic: true,
              fromSkinProc: true,
              stunDuration: 0.45,
              deathCause: 'pyro',
            });
          } else if (u.team === 'player' && u.state !== 'dead' && Math.abs(u.x - b.x) <= b.width) {
            u.poisonTimer = 0;
          }
        }
      }
      if (b.timer <= 0) {
        this.solarBeams.splice(i, 1);
      }
    }

    // Tick Parachute Sky Drops & Royal Airdrops
    const uc = this.getControlledUnit();
    for (let i = this.skyDrops.length - 1; i >= 0; i--) {
      const d = this.skyDrops[i];
      d.swayPhase += dt * 2.4;
      if (!d.landed) {
        d.altitude -= (d.isAirdrop ? 145 : 95) * dt;
        if (d.altitude <= 0) {
          d.altitude = 0;
          d.landed = true;
          spawnParticles(ctx, d.x, d.y, 10, 12, 'smoke', '#e6d5a8', 95, 6, 0.5);
          if (d.isAirdrop) {
            this.skyDrops.splice(i, 1);
            this.openSkyDrop(d);
            continue;
          }
        }
      } else {
        d.life -= dt;
        let collected = Boolean(uc && Math.abs(uc.x - d.x) <= 84);
        if (!collected) {
          for (let ui = 0; ui < this.units.length; ui++) {
            const u = this.units[ui];
            if (u.team === 'player' && u.state !== 'dead' && Math.abs(u.x - d.x) <= 58) {
              collected = true;
              break;
            }
          }
        }
        if (collected) {
          this.skyDrops.splice(i, 1);
          this.openSkyDrop(d);
          continue;
        }
        if (d.life <= 0) {
          this.skyDrops.splice(i, 1);
        }
      }
    }

    // Tick Dawn Shrine passive charge when allied troops hold mid-field
    if (this.dawnShrine && this.dawnShrine.active && !this.dawnShrine.completed) {
      let nearAllies = 0;
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (u.team === 'player' && u.state !== 'dead' && Math.abs(u.x - this.dawnShrine.x) <= 210) {
          nearAllies++;
        }
      }
      if (nearAllies > 0) {
        this.dawnShrine.progress = Math.min(100, this.dawnShrine.progress + dt * (5.5 + Math.min(10, nearAllies * 2)));
        if (this.dawnShrine.progress >= 100) {
          this.activateDawnShrine();
        }
      }
    }

    // Banner Bearer zombie aura: boosts nearby enemies slightly until sniped!
    for (let i = 0; i < this.units.length; i++) {
      const b = this.units[i];
      if (b.team === 'enemy' && b.state !== 'dead' && b.endlessAffix === 'banner_bearer') {
        for (let j = 0; j < this.units.length; j++) {
          const e = this.units[j];
          if (e.team === 'enemy' && e.state !== 'dead' && Math.abs(e.x - b.x) <= 185 && e.rageTimer < 0.25) {
            e.rageTimer = 0.45;
          }
        }
      }
    }

    // Combo decay
    if (this.endlessComboTimer > 0) {
      this.endlessComboTimer -= dt;
      if (this.endlessComboTimer <= 0) {
        this.endlessCombo = 0;
        this.endlessComboTimer = 0;
      }
    }

    // Eclipse Frenzy: zombies below 35% HP enter rage!
    if (this.endlessMutator === 'eclipse_frenzy') {
      for (let i = 0; i < this.units.length; i++) {
        const u = this.units[i];
        if (u.team === 'enemy' && u.state !== 'dead' && u.hp < u.maxHp * 0.35 && u.rageTimer < 0.25) {
          u.rageTimer = 0.5;
        }
      }
    }

    // Thunderstorm Mutator: random warning lightning bolt every 12s (hits all units inside ring!)
    if (this.endlessMutator === 'thunder_storm') {
      this.endlessThunderTimer -= dt;
      if (this.endlessThunderTimer <= 0) {
        this.endlessThunderTimer = 11.5;
        const enemies = this.units.filter((u) => u.team === 'enemy' && u.state !== 'dead');
        const targetX =
          enemies.length > 0
            ? enemies[Math.floor(Math.random() * enemies.length)].x + (Math.random() - 0.5) * 140
            : 900 + Math.random() * 1400;
        this.pendingLightningStrikes.push({
          x: Math.max(480, Math.min(WORLD_WIDTH - 240, targetX)),
          y: 0.48,
          timer: 1.35,
          maxTimer: 1.35,
          radius: 95,
          damage: 115,
          friendlySafe: false,
        });
      }
    }

    // Thunder Oath Blessing: friendly sky bolt smites strongest zombie every 10s!
    const thunderStacks = this.endlessBlessings.thunder_oath || 0;
    if (thunderStacks > 0) {
      this.endlessThunderOathTimer -= dt;
      if (this.endlessThunderOathTimer <= 0) {
        this.endlessThunderOathTimer = Math.max(5.5, 10 - (thunderStacks - 1) * 2.5);
        let strongest: BattleUnit | null = null;
        for (let i = 0; i < this.units.length; i++) {
          const u = this.units[i];
          if (u.team === 'enemy' && u.state !== 'dead' && u.state !== 'rising') {
            if (!strongest || u.hp > strongest.hp) strongest = u;
          }
        }
        if (strongest) {
          this.pendingLightningStrikes.push({
            x: strongest.x,
            y: strongest.y,
            timer: 0.65,
            maxTimer: 0.65,
            radius: 82,
            damage: 140 + (thunderStacks - 1) * 65 + Math.round(strongest.maxHp * 0.06),
            friendlySafe: true,
          });
        }
      }
    }

    // Resolve telegraphed lightning strikes
    for (let i = this.pendingLightningStrikes.length - 1; i >= 0; i--) {
      const bolt = this.pendingLightningStrikes[i];
      bolt.timer -= dt;
      if (bolt.timer <= 0) {
        this.pendingLightningStrikes.splice(i, 1);
        soundEngine.playLightning();
        this.shakeAmount = Math.max(this.shakeAmount, bolt.friendlySafe ? 5.5 : 8.5);
        ctx.particles.push({
          x: bolt.x,
          y: bolt.y,
          z: 8,
          vx: 0,
          vy: 0,
          vz: 0,
          size: bolt.radius,
          color: bolt.friendlySafe ? '#ffe86b' : '#7ae8ff',
          alpha: 0.92,
          life: 0.42,
          maxLife: 0.42,
          gravity: 0,
          kind: 'ring',
        });
        spawnParticles(ctx, bolt.x, bolt.y, 40, 14, 'spark', bolt.friendlySafe ? '#fff08a' : '#b8f6ff', 175, 4.4, 0.48);
        for (let ui = 0; ui < this.units.length; ui++) {
          const u = this.units[ui];
          if (u.state === 'dead' || u.state === 'garrisoned') continue;
          if (bolt.friendlySafe && u.team === 'player') continue;
          if (Math.abs(u.x - bolt.x) <= bolt.radius) {
            const hitDmg = u.team === 'enemy' ? bolt.damage : Math.round(bolt.damage * 0.25);
            applyDamageToUnit(ctx, null, u, hitDmg, {
              isMagic: true,
              fromSkinProc: true,
              stunDuration: u.team === 'enemy' ? 0.65 : 0.25,
              deathCause: 'shock',
            });
          }
        }
      }
    }

    // Heroic Last Stand Easter Egg (once per run, Night 3+, when Statue drops below 40% HP!)
    if (
      !this.endlessHeroicStandTriggered &&
      !this.config.endlessHeroicStandUsed &&
      night >= 3 &&
      this.playerStatue.hp > 0 &&
      this.playerStatue.hp <= this.playerStatue.maxHp * 0.4
    ) {
      this.endlessHeroicStandTriggered = true;
      soundEngine.playWarHorn('attack');
      this.shakeAmount = Math.max(this.shakeAmount, 9);
      this.pushBanner(
        isEn
          ? '👑 ATREYOS REINFORCEMENTS: "HOLD THE LINE!"'
          : '👑 亞崔歐斯親衛隊援軍：「誓死守住防線！」',
        '#ffe84d'
      );
      const atreyos = this.spawnUnit('golden_spearton', 'player', 210, 0.46, {
        skin: 'classic',
        isChampion: true,
      });
      atreyos.rageTimer = 10;
      const g1 = this.spawnUnit('golden_archidon', 'player', 175, 0.30, { skin: 'classic' });
      const g2 = this.spawnUnit('golden_archidon', 'player', 175, 0.64, { skin: 'classic' });
      g1.rageTimer = 10;
      g2.rageTimer = 10;
      this.triggerHolyNova(290, 120, 420);
    }
  }

  private updateEndlessSpawnQueue(dt: number): void {
    if (this.config.mode !== 'endless_deads') return;

    let aliveEnemies = 0;
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (u.team === 'enemy' && u.state !== 'dead') aliveEnemies++;
    }

    // Stream queued enemies across staggered frames to prevent stacking & frame spikes
    if (this.endlessSpawnQueue.length > 0) {
      this.endlessSpawnTimer -= dt;
      const cap = this.endlessRapidFlush ? 64 : 42;
      if (this.endlessSpawnTimer <= 0 && aliveEnemies < cap) {
        const batch = this.endlessRapidFlush
          ? Math.min(4, this.endlessSpawnQueue.length, cap - aliveEnemies)
          : Math.min(aliveEnemies < 14 ? 3 : 2, this.endlessSpawnQueue.length, cap - aliveEnemies);
        for (let b = 0; b < batch; b++) {
          const item = this.endlessSpawnQueue.shift()!;
          this.spawnQueuedEndlessUnit(item);
          aliveEnemies++;
        }
        this.enemyCommand = 'attack';
        this.endlessSpawnTimer = this.endlessRapidFlush ? 0.06 : 0.24;
      }
      return;
    }

    this.endlessRapidFlush = false;

    // Dynamic early-wave pull: zero dead air when players clear a wave early!
    if (aliveEnemies === 0) {
      let anySpawned = false;
      let nextWave: (EnemyWaveEvent & { spawned?: boolean }) | null = null;
      for (let i = 0; i < this.waves.length; i++) {
        const w = this.waves[i];
        if (w.spawned) anySpawned = true;
        else if (!nextWave || w.time < nextWave.time) nextWave = w;
      }
      if (anySpawned && nextWave && nextWave.time - this.elapsedTime > 3.0) {
        const shift = nextWave.time - (this.elapsedTime + 2.2);
        for (let i = 0; i < this.waves.length; i++) {
          if (!this.waves[i].spawned) {
            this.waves[i].time = Math.max(this.elapsedTime + 0.1, this.waves[i].time - shift);
          }
        }
      }
    }
  }

  public getEndlessWaveStatus(): {
    waveCur: number;
    waveTotal: number;
    remainingTotal: number;
    aliveEnemies: number;
    queuedCount: number;
    allSpawned: boolean;
  } {
    let waveCur = 0;
    let unspawnedUnits = 0;
    for (let i = 0; i < this.waves.length; i++) {
      const w = this.waves[i];
      if (w.spawned) {
        waveCur++;
      } else {
        for (const cnt of Object.values(w.units)) {
          unspawnedUnits += cnt || 0;
        }
      }
    }
    let aliveEnemies = 0;
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (u.team === 'enemy' && u.state !== 'dead') aliveEnemies++;
    }
    const queuedCount = this.endlessSpawnQueue.length;
    return {
      waveCur: Math.max(waveCur > 0 ? waveCur : 1, waveCur),
      waveTotal: Math.max(1, this.waves.length),
      remainingTotal: aliveEnemies + queuedCount + unspawnedUnits,
      aliveEnemies,
      queuedCount,
      allSpawned: this.waves.every((w) => w.spawned),
    };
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

  public evaluateEndlessSkip(): EndlessSkipEvaluation | null {
    if (this.config.mode !== 'endless_deads' || this.finished) return null;
    const playerBar = this.barricades.find((b) => b.team === 'player');
    return evaluateEndlessSkipFromBattle({
      night: this.config.endlessNight || 1,
      difficulty: this.config.difficulty,
      units: this.units,
      playerQueue: this.playerQueue,
      waves: this.waves,
      playerUpgrades: this.config.playerUpgrades,
      playerEquippedSkins: this.config.playerEquippedSkins,
      playerStatueModel: this.playerStatue.model,
      playerStatueHp: this.playerStatue.hp,
      playerBarricadeHp: playerBar ? playerBar.hp : 0,
      queuedEnemies: this.endlessSpawnQueue,
    });
  }

  public releaseAllEndlessEnemies(): number {
    if (this.config.mode !== 'endless_deads' || this.finished) return 0;
    const isEn = this.config.language === 'en';
    let queuedCount = 0;
    for (const w of this.waves) {
      if (w.spawned) continue;
      w.spawned = true;
      queuedCount += this.enqueueEndlessWave(w);
    }
    // Spawn up to 24 immediately and stream the rest rapidly (0.06s cadence) to avoid lag freeze!
    const immediateCount = Math.min(24, this.endlessSpawnQueue.length);
    for (let i = 0; i < immediateCount; i++) {
      const item = this.endlessSpawnQueue.shift()!;
      this.spawnQueuedEndlessUnit(item);
    }
    if (this.endlessSpawnQueue.length > 0) {
      this.endlessRapidFlush = true;
      this.endlessSpawnTimer = 0.06;
    }
    this.enemyCommand = 'attack';
    this.paused = false;
    const night = this.config.endlessNight || 1;
    if (queuedCount > 0) {
      soundEngine.playWarHorn('reinforce');
      this.pushBanner(
        isEn
          ? `Night ${night} — All Zombies Released! (+${queuedCount})`
          : `第 ${night} 夜 — 今晚所有殭屍已全數釋放！（+${queuedCount}）`,
        '#ff4d4d'
      );
    } else {
      this.pushBanner(
        isEn
          ? `Night ${night} — All enemies are already on the field!`
          : `第 ${night} 夜 — 今晚所有敵人皆已在戰場上！`,
        '#ffb84d'
      );
    }
    return queuedCount;
  }

  public skipEndlessNight(): boolean {
    const evalRes = this.evaluateEndlessSkip();
    if (!evalRes || !evalRes.canSkip) return false;

    const remainingWaves = this.waves.filter((w) => !w.spawned).length;
    const minerCount = this.units.filter(
      (u) => u.team === 'player' && u.state !== 'dead' && u.hp > 0 && u.type === 'miner'
    ).length;
    const bonusGold = Math.round(
      minerCount * 100 * (remainingWaves / Math.max(1, this.waves.length))
    );
    if (bonusGold > 0) {
      this.playerGold += bonusGold;
      this.goldMined += bonusGold;
    }

    this.kills += evalRes.remainingEnemies;
    for (const w of this.waves) {
      w.spawned = true;
    }
    this.endlessSpawnQueue.length = 0;
    this.endlessRapidFlush = false;
    this.units = this.units.filter((u) => u.team !== 'enemy' || u.state === 'dead');
    this.paused = false;
    this.finishBattle(true);
    return true;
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
    let bonusChestsEarned = 0;
    let bonusCarryGold = 0;
    const endlessBonusTags: string[] = [];

    if (victory) {
      if (cfg.mode === 'campaign' && cfg.stage) {
        gemsEarned = Math.round(cfg.stage.rewardGems * diffBonus);
        starsEarned = cfg.difficulty === 'insane' ? 3 : cfg.difficulty === 'hard' ? 2 : 1;
        upgradePointsEarned = cfg.stage.rewardPoints;
      } else if (cfg.mode === 'endless_deads') {
        const night = cfg.endlessNight || 1;
        const isEn = cfg.language === 'en';
        // Official base: 10 Gems & +2 Upgrade Points per night survived
        gemsEarned = 10 + this.bonusGemsFromBattle;
        starsEarned = 1;
        upgradePointsEarned = 2;

        // Blood Moon Apex Milestone bonus (every 5th night!)
        if (night % 5 === 0) {
          gemsEarned += 50;
          upgradePointsEarned += 1;
          bonusChestsEarned += 1;
          endlessBonusTags.push(isEn ? '🌕 Blood Moon (+50💎 +1 Chest +1 Pt)' : '🌕 血月破曉 (+50💎 +1寶箱 +1點)');
        }
        // Flawless Night (Statue >= 99% HP)
        if (this.playerStatue.hp >= this.playerStatue.maxHp * 0.99) {
          gemsEarned += 25;
          bonusCarryGold += 150;
          endlessBonusTags.push(isEn ? '🛡️ Flawless Statue (+25💎 +150g)' : '🛡️ 無傷守護 (+25💎 +150g)');
        }
        // Sharpshooter bonus (>= 5 UC headshots)
        if (this.headshots >= 5) {
          gemsEarned += 15;
          endlessBonusTags.push(isEn ? `🎯 Sharpshooter (${this.headshots} HS +15💎)` : `🎯 神射手 (${this.headshots}爆頭 +15💎)`);
        }
        if (this.magikillAwakened) {
          endlessBonusTags.push(isEn ? '👻 Fallen Magikill Awakened' : '👻 英靈大法師甦醒');
        }
        if (this.endlessComboBest >= 10) {
          endlessBonusTags.push(isEn ? `🔥 Best Combo ×${this.endlessComboBest}` : `🔥 最高連殺 ×${this.endlessComboBest}`);
        }
        if (this.bonusGemsFromBattle > 0) {
          endlessBonusTags.push(isEn ? `💎 Relic Loot +${this.bonusGemsFromBattle}` : `💎 戰利品寶石 +${this.bonusGemsFromBattle}`);
        }
        if (this.dawnShrineActivated) {
          gemsEarned += 10;
          endlessBonusTags.push(isEn ? '🌅 Dawn Shrine (+10💎)' : '🌅 曙光聖碑 (+10💎)');
        }
        if (this.statuePrayerUsed) {
          endlessBonusTags.push(isEn ? '🙏 Order Prayer' : '🙏 秩序神像庇佑');
        }
        if (this.endlessSupportUses > 0) {
          endlessBonusTags.push(
            isEn ? `☀️ Tactical Supports ×${this.endlessSupportUses}` : `☀️ 戰術支援 ×${this.endlessSupportUses}`
          );
        }
      } else if (cfg.mode === 'tournament') {
        gemsEarned = Math.round(90 * diffBonus);
        starsEarned = 2;
        upgradePointsEarned = 3;
      } else if (cfg.mode === 'weekly' && cfg.weeklyMission) {
        gemsEarned = Math.round(cfg.weeklyMission.rewardGems * diffBonus);
        starsEarned = cfg.weeklyMission.rewardStars;
      }
    }

    // Preserve ALL living player units overnight
    const survivingArmy = this.units
      .filter((u) => u.team === 'player' && u.state !== 'dead' && u.hp > 0 && u.type !== 'minion' && !u.isGhostAlly)
      .map((u) => ({
        type: u.type,
        hpRatio: Math.min(1, Math.max(0.05, u.hp / u.maxHp)),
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
      remainingGold: Math.round(this.playerGold + bonusCarryGold),
      remainingStatueHp: Math.round(this.playerStatue.hp),
      remainingBarricadeHp: playerBar ? Math.round(playerBar.hp) : 0,
      endlessMutator: cfg.mode === 'endless_deads' ? this.endlessMutator : undefined,
      endlessBonusTags: endlessBonusTags.length > 0 ? endlessBonusTags : undefined,
      endlessHeroicStandUsed: this.endlessHeroicStandTriggered || Boolean(cfg.endlessHeroicStandUsed),
      bonusChestsEarned: bonusChestsEarned > 0 ? bonusChestsEarned : undefined,
      comboBest: cfg.mode === 'endless_deads' ? this.endlessComboBest : undefined,
      magikillAwakened: cfg.mode === 'endless_deads' ? this.magikillAwakened : undefined,
      endlessSupportUses: cfg.mode === 'endless_deads' ? this.endlessSupportUses : undefined,
      dawnShrineActivated: cfg.mode === 'endless_deads' ? this.dawnShrineActivated : undefined,
      statuePrayerUsed: cfg.mode === 'endless_deads' ? this.statuePrayerUsed : undefined,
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

    // Pack units into compact tuples (syncing aimAngle, bowDraw, voltaicCharge, pyroTags, weaponTier, armorTier, isCrawling, deathKind, stuckArrows w/ onShield!)
    const currentIds = new Set<number>();
    const changedUnits: unknown[][] = [];
    for (const u of this.units) {
      currentIds.add(u.id);
      const tIdx = Math.max(0, NET_UNITS.indexOf(u.type));
      const skIdx = Math.max(0, NET_SKINS.indexOf(u.skin));
      const stIdx = Math.max(0, NET_STATES.indexOf(u.state));
      const dkIdx = Math.max(0, NET_DEATH_KINDS.indexOf(u.deathKind || 'collapse'));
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
      const metaBits =
        (u.weaponTier & 7) |
        ((u.armorTier & 7) << 3) |
        (u.isCrawling ? 64 : 0) |
        ((dkIdx & 15) << 7);
      const stuckPack =
        u.stuckArrows.length > 0
          ? u.stuckArrows.map((sa) => [
              Math.round(sa.offsetX),
              Math.round(sa.offsetY),
              Math.round(sa.angle * 100),
              (sa.isFire ? 1 : 0) | (sa.isSpear ? 2 : 0) | (sa.onShield ? 4 : 0),
            ])
          : 0;

      const tup: unknown[] = [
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
        Math.round((u.aimAngle ?? 0.08) * 100),
        Math.round((u.bowDraw ?? 0) * 100),
        Math.round(u.voltaicCharge),
        u.pyroTags,
        metaBits,
        stuckPack,
      ];
      const sig = `${tIdx},${skIdx},${tup[3]},${tup[4]},${tup[5]},${tup[6]},${stIdx},${tup[9]},${flags},${tup[11]},${tup[12]},${sFlags},${tup[14]},${tup[15]},${tup[16]},${tup[17]},${tup[18]},${tup[19]},${metaBits},${u.stuckArrows.length}`;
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

    const packQ = (q: TrainingQueueItem[]) =>
      q.map((item) => [
        Math.max(0, NET_UNITS.indexOf(item.type)),
        Math.round(item.remaining * 10),
        Math.round(item.totalTime * 10),
        item.cost,
      ]);

    // Compact projectiles: [id, teamBit, kindIdx, x, yInt, z, vx, vz, skinIdx, ucBit]
    const projs = this.projectiles.map((pr) => [
      pr.id,
      pr.team === 'enemy' ? 1 : 0,
      Math.max(0, NET_PROJS.indexOf(pr.kind)),
      Math.round(pr.x),
      Math.round(pr.y * 100),
      Math.round(pr.z),
      Math.round(pr.vx),
      Math.round(pr.vz),
      Math.max(0, NET_SKINS.indexOf(pr.skin)),
      pr.userControlled ? 1 : 0,
      (pr.isCastleArrow ? 1 : 0) | (pr.isArrowRain || pr.shooterId === -2 ? 2 : 0),
      pr.kind === 'turret_laser' ? Math.round((pr.life ?? 0.22) * 100) : 0,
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
      ps: [Math.round(this.playerStatue.hp), this.playerStatue.maxHp, Math.round(this.playerStatue.crumbleProgress * 100), this.playerStatue.turretTimer > 0 ? 1 : 0],
      es: [Math.round(this.enemyStatue.hp), this.enemyStatue.maxHp, Math.round(this.enemyStatue.crumbleProgress * 100), this.enemyStatue.turretTimer > 0 ? 1 : 0],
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
      this.playerStatue.turretTimer = raw.ps[3] ? 1 : 0;
    }
    if (Array.isArray(raw.es)) {
      this.enemyStatue.hp = raw.es[0];
      this.enemyStatue.maxHp = raw.es[1];
      this.enemyStatue.crumbleProgress = (raw.es[2] || 0) / 100;
      this.enemyStatue.turretTimer = raw.es[3] ? 1 : 0;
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
    const isKeyframe = Boolean(raw.kf);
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
        const team: Team = flags & 1 ? 'enemy' : 'player';
        const facing: 1 | -1 = flags & 2 ? 1 : -1;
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
        const aimAngle = typeof tu[16] === 'number' ? tu[16] / 100 : 0.08;
        const bowDraw = typeof tu[17] === 'number' ? tu[17] / 100 : 0;
        const voltaicCharge = typeof tu[18] === 'number' ? tu[18] : 0;
        const pyroTags = typeof tu[19] === 'number' ? tu[19] : 0;
        const metaBits = typeof tu[20] === 'number' ? tu[20] : 0;
        const weaponTier = metaBits & 7;
        const armorTier = (metaBits >> 3) & 7;
        const isCrawling = Boolean(metaBits & 64);
        const deathKind = NET_DEATH_KINDS[(metaBits >> 7) & 15] || 'collapse';
        const stuckArrows = Array.isArray(tu[21])
          ? tu[21].map((sa: any) => ({
              offsetX: sa[0] || 0,
              offsetY: sa[1] || 24,
              angle: (sa[2] || 0) / 100,
              isFire: Boolean((sa[3] || 0) & 1),
              isSpear: Boolean((sa[3] || 0) & 2),
              onShield: Boolean((sa[3] || 0) & 4),
            }))
          : [];

        const prev = byId.get(id);
        if (prev) {
          const prevInterp = this.guestInterp.get(id);
          const rawVx = prevInterp ? (tx - prevInterp.tx) / dtSnap : 0;
          const estVx = Math.max(-220, Math.min(220, prevInterp ? prevInterp.vx * 0.4 + rawVx * 0.6 : rawVx));
          this.guestInterp.set(id, { tx, ty, tz, vx: estVx, age: 0 });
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
          prev.stunTimer = sFlags & 1 ? 0.25 : 0;
          prev.freezeTimer = sFlags & 2 ? 0.25 : 0;
          prev.burnTimer = sFlags & 4 ? 0.25 : 0;
          prev.poisonTimer = sFlags & 8 ? 0.25 : 0;
          prev.rageTimer = sFlags & 16 ? 0.25 : 0;
          prev.madnessTimer = sFlags & 32 ? 0.25 : 0;
          if (st === 'dead' && Math.abs(deathSec - prev.deathTimer) > 0.35) {
            const stats = UNIT_STATS[uType];
            const estDur = uType === 'meric' ? 0.65 : stats.role === 'giant' || stats.role === 'boss' ? 3.2 : 2.6;
            prev.deathDuration = Math.max(estDur, deathSec);
            prev.deathTimer = deathSec;
          }
          prev.riseProgress = risePct;
          prev.aimAngle = aimAngle;
          prev.bowDraw = bowDraw;
          prev.voltaicCharge = voltaicCharge;
          prev.pyroTags = pyroTags;
          prev.weaponTier = weaponTier;
          prev.armorTier = armorTier;
          prev.isCrawling = isCrawling;
          prev.deathKind = deathKind;
          prev.stuckArrows = stuckArrows;
        } else {
          const stats = UNIT_STATS[uType];
          const estDur = uType === 'meric' ? 0.65 : stats.role === 'giant' || stats.role === 'boss' ? 3.2 : 2.6;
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
            goldCapacity: 100,
            mineProgress: 0,
            isUserControlled: isUc,
            isCrawling,
            hasSpear,
            leapCooldown: 0,
            headbuttCooldown: 0,
            earthquakeCooldown: 0,
            earthquakeAnimTimer: eqAnim,
            summonCooldown: 0,
            pounceCooldown: 0,
            isBlocking,
            blockChance: 0,
            weaponTier,
            armorTier,
            stunTimer: sFlags & 1 ? 0.25 : 0,
            slowTimer: 0,
            freezeTimer: sFlags & 2 ? 0.25 : 0,
            burnTimer: sFlags & 4 ? 0.25 : 0,
            burnTickTimer: 0,
            poisonTimer: sFlags & 8 ? 0.25 : 0,
            poisonTickTimer: 0,
            rageTimer: sFlags & 16 ? 0.25 : 0,
            madnessTimer: sFlags & 32 ? 0.25 : 0,
            voltaicCharge,
            pyroTags,
            hitFlashTimer: hitFlash ? 0.1 : 0,
            deathTimer: st === 'dead' ? deathSec : 2.6,
            deathDuration: st === 'dead' ? Math.max(estDur, deathSec) : estDur,
            deathKind,
            riseProgress: risePct,
            jumpZ: tz,
            jumpVz: 0,
            aimAngle,
            bowDraw,
            stuckArrows,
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

    // Fix Guest projectile unpack crash: ALWAYS initialize trail: [] and active: true!
    if (Array.isArray(raw.pr)) {
      this.projectiles = raw.pr.map((sp: any) => ({
        id: sp[0],
        team: sp[1] ? 'enemy' : 'player',
        shooterId: 0,
        shooterType: 'archidon',
        skin: NET_SKINS[sp[8]] || 'classic',
        kind: NET_PROJS[sp[2]] || 'arrow',
        x: sp[3],
        y: (sp[4] || 50) / 100,
        z: sp[5],
        vx: sp[6],
        vy: 0,
        vz: sp[7],
        damage: 0,
        userControlled: Boolean(sp[9]),
        active: true,
        trail: [],
        isCastleArrow: Boolean((sp[10] || 0) & 1),
        isArrowRain: Boolean((sp[10] || 0) & 2),
      }));
    }
  }

  public finishMultiplayerAsGuest(hostWon: boolean): void {
    if (this.finished) return;
    this.finished = true;
    const guestWon = !hostWon;
    soundEngine.playTrack('none');
    if (guestWon) soundEngine.playVictory();
    else soundEngine.playDefeat();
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
