export type Language = 'zh-TW' | 'en';

export type Difficulty = 'normal' | 'hard' | 'insane';

export type Team = 'player' | 'enemy';

export type ArmyCommand = 'garrison' | 'defend' | 'attack';

export type OrderUnitType =
  | 'miner'
  | 'swordwrath'
  | 'archidon'
  | 'spearton'
  | 'magikill'
  | 'giant';

export type SpecialUnitType =
  | 'clubman'
  | 'native_spearman'
  | 'minion'
  | 'meric'
  | 'golden_archidon'
  | 'golden_spearton'
  | 'elite_swordwrath'
  | 'elite_spearton'
  | 'elite_archidon'
  | 'dead'
  | 'riser_dead'
  | 'toxic_dead'
  | 'pouncer_dead'
  | 'spearton_dead'
  | 'giant_dead'
  | 'giant_spearton_dead'
  | 'deadkai'
  | 'stone_giant'
  | 'kai_rider'
  | 'griffon'
  | 'final_boss';

export type UnitType = OrderUnitType | SpecialUnitType;

export type SkinId =
  | 'classic'
  | 'leaf'
  | 'ice'
  | 'savage'
  | 'lava'
  | 'salvage'
  | 'undead'
  | 'voltaic'
  | 'vamp'
  | 'pyroblaze';

export type StatueModelId =
  | 'classic'
  | 'swordwrath'
  | 'archidon'
  | 'spearton'
  | 'swords'
  | 'meric'
  | 'magikill'
  | 'king'
  | 'giant'
  | 'kai';

export type StatueTextureId = 'classic' | 'glacial' | 'burning' | 'golden';

export type SpellId =
  | 'miner_hustle'
  | 'swordwrath_rage'
  | 'archidon_rain'
  | 'spearton_madness'
  | 'golden_archidon'
  | 'heal_all'
  | 'meric'
  | 'golden_spearton'
  | 'summon_elite'
  | 'raise_gold'
  | 'pouncer_dead'
  | 'toxic_dead'
  | 'training_haste'
  | 'statue_turret'
  | 'stone_giant'
  | 'lightning_storm'
  | 'kai_rider'
  | 'griffon';

export type BiomeId =
  | 'grass_hills'
  | 'desert'
  | 'red_highlands'
  | 'dark_barrens'
  | 'ice_hills'
  | 'dead_forest'
  | 'volcanic';

export type GameModeId = 'campaign' | 'endless_deads' | 'tournament' | 'weekly' | 'multiplayer';
export type MultiplayerRole = 'local' | 'host' | 'guest';
export type MultiplayerRuleset = 'classic' | 'deathmatch' | 'super_deathmatch';

export type TournamentMatchType =
  | 'classic'
  | 'barricades'
  | 'gold_rush'
  | 'deathmatch'
  | 'super_deathmatch';

export type TournamentAvatarId =
  | 'miner'
  | 'swordwrath'
  | 'archidon'
  | 'spearton'
  | 'magikill'
  | 'giant';

export type StageObjective =
  | 'destroy_statue'
  | 'survive_sunset'
  | 'survive_wave'
  | 'endless_night';

export interface LocalizedText {
  'zh-TW': string;
  en: string;
}

export interface ArmoryUpgrades {
  minerPickaxe: number;      // 0..3
  minerBag: number;          // 0..3
  swordwrathSword: number;   // 0..3
  swordwrathHelmet: number;  // 0..3
  archidonBow: number;       // 0..3
  archidonHelmet: number;    // 0..3
  speartonSpear: number;     // 0..3
  speartonShield: number;    // 0..3
  speartonHelmet: number;    // 0..3
  magikillStaff: number;     // 0..3
  magikillMinions: number;   // 0..3
  giantClub: number;         // 0..3
  giantGrowth: number;       // 0..3
  statueHealth: number;      // 0..3
  statueCrown: number;       // 0..3
  castleArchidon: number;    // 0..3
}

export interface UnitStatsConfig {
  id: UnitType;
  name: LocalizedText;
  tagline: LocalizedText;
  role: 'economy' | 'melee' | 'ranged' | 'heavy' | 'mage' | 'giant' | 'healer' | 'boss';
  cost: number;
  population: number;
  trainTime: number; // seconds
  baseHp: number;
  baseDamage: number;
  attackRange: number;
  attackCooldown: number; // seconds
  moveSpeed: number; // px/sec
  sizeScale: number;
  isRanged?: boolean;
  isSplash?: boolean;
  maxSplashTargets?: number;
  isArmored?: boolean;
  isDead?: boolean;
  stunImmune?: boolean;
  knockbackResist?: number;
  canUserControl?: boolean;
  isOrderUnit?: boolean;
  headshotVulnerable?: boolean;
}

export interface SkinConfig {
  id: SkinId;
  name: LocalizedText;
  description: LocalizedText;
  cost: number; // gems per unit
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  glowColor: string;
  hpBonusPct: number;
  costMultiplier: number;
  trainTimeMultiplier: number;
  speedBonusPct: number;
}

export interface StatueModelConfig {
  id: StatueModelId;
  name: LocalizedText;
  description: LocalizedText;
  cost: number;
}

export interface StatueTextureConfig {
  id: StatueTextureId;
  name: LocalizedText;
  description: LocalizedText;
  cost: number;
  stoneColor: string;
  highlightColor: string;
  glowColor: string;
}

export interface SpellConfig {
  id: SpellId;
  category: 'order' | 'chaos';
  name: LocalizedText;
  description: LocalizedText;
  cost: number; // gems
  cooldown: number; // seconds
  duration?: number;
  icon: string;
  color: string;
}

export interface EnemyWaveEvent {
  time: number; // seconds into match
  units: Partial<Record<UnitType, number>>;
  skin?: SkinId;
  announce?: LocalizedText;
  champion?: boolean;
}

export interface StageConfig {
  id: string;
  index: number; // 1..12 main, 101..106 bonus
  isBonus?: boolean;
  name: LocalizedText;
  nationName: LocalizedText;
  scrollTitle: LocalizedText;
  scrollBody: LocalizedText;
  objectiveText: LocalizedText;
  objective: StageObjective;
  surviveDuration?: number; // seconds for sunset/ambush
  biome: BiomeId;
  mapX: number; // percentage 0..100 on Inamorta SVG map
  mapY: number;
  enemyStatueModel: StatueModelId;
  enemyStatueHp: number;
  enemyStartingGold: number;
  playerStartingGold: number;
  enemyColor: string;
  enemySkin: SkinId;
  enemyUpgradeTier: number; // 0..3
  enemyAllowedUnits: UnitType[];
  enemyInitialUnits: Partial<Record<UnitType, number>>;
  enemyReinforcements: Partial<Record<UnitType, number>>;
  enemyWaves?: EnemyWaveEvent[];
  aiStyle: 'passive' | 'balanced' | 'rush' | 'turtle' | 'ambush' | 'boss';
  useClubmenInsteadOfSwordwrath?: boolean;
  hasFinalBoss?: boolean;
  goldRushCenter?: boolean;
  hasBarricades?: boolean;
  unlocksUnit?: OrderUnitType;
  rewardGems: number;
  rewardPoints: number;
  requiredStageId?: string;
}

export interface TournamentContestant {
  id: string;
  name: string;
  stars: number; // 1..10 official SW:L rating
  title: LocalizedText;
  bio: LocalizedText;
  avatarColor: string;
  accentColor: string;
  preferredSkin: SkinId;
  statueModel: StatueModelId;
  statueTexture: StatueTextureId;
  aiStyle: 'rush' | 'balanced' | 'turtle' | 'giant_push' | 'archer_spam' | 'mage_army' | 'hacker';
  favoriteUnits: OrderUnitType[];
  spells: SpellId[];
  insaneOnly?: boolean;
  quotes: {
    intro: string;
    spell: string;
    halfHp: string;
    win: string;
    lose: string;
  };
}

export interface WeeklyMissionConfig {
  id: string;
  number: number;
  name: LocalizedText;
  description: LocalizedText;
  biome: BiomeId;
  objective: StageObjective;
  surviveDuration?: number;
  playerStartingGold: number;
  enemyStartingGold: number;
  enemyStatueHp: number;
  enemySkin: SkinId;
  enemyUpgradeTier: number;
  enemyAllowedUnits: UnitType[];
  enemyInitialUnits: Partial<Record<UnitType, number>>;
  enemyReinforcements: Partial<Record<UnitType, number>>;
  enemyWaves?: EnemyWaveEvent[];
  aiStyle: 'balanced' | 'rush' | 'turtle' | 'ambush' | 'boss';
  allowedPlayerUnits: OrderUnitType[];
  rewardGems: number;
  rewardStars: number;
  hasFinalBoss?: boolean;
  hasBarricades?: boolean;
  goldRushCenter?: boolean;
}

export interface AchievementConfig {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
  rewardGems: number;
  icon: string;
}

export interface CampaignSaveSlot {
  slotIndex: number;
  created: boolean;
  difficulty: Difficulty;
  completedStages: string[];
  unlockedUnits: OrderUnitType[];
  upgradePoints: number;
  upgrades: ArmoryUpgrades;
  starsEarned: number;
  lastPlayed: number;
}

export interface SurvivingUnitEntry {
  type: UnitType;
  hpRatio: number;
  skin?: SkinId;
  isSummonedSpell?: boolean;
}

export interface EndlessDeadsSave {
  active: boolean;
  difficulty: Difficulty;
  night: number;
  gold: number;
  statueHp: number;
  barricadeLevel: number; // 0..3
  barricadeHp: number;
  upgradePoints: number;
  upgrades: ArmoryUpgrades;
  survivingArmy: SurvivingUnitEntry[];
}

export interface TournamentBracketMatch {
  p1: string; // 'player' or contestantId
  p2: string;
  winner?: string;
}

export interface TournamentState {
  active: boolean;
  difficulty: Difficulty;
  avatar: TournamentAvatarId;
  round: number; // 0=R16, 1=QF, 2=SF, 3=Final
  matchTypes: TournamentMatchType[];
  contestants: string[]; // 15 AI ids + 'player'
  rounds: TournamentBracketMatch[][];
  upgrades: ArmoryUpgrades;
  upgradePoints: number;
  eliminated?: boolean;
  justWonCrown?: Difficulty | null;
}

export interface GlobalSaveData {
  language: Language;
  gems: number;
  stars: number;
  chestsAvailable: number;
  bloodEnabled: boolean;
  musicVolume: number;
  sfxVolume: number;
  ownedSkins: Record<OrderUnitType, SkinId[]>;
  equippedSkins: Record<OrderUnitType, SkinId>;
  ownedStatueModels: StatueModelId[];
  ownedStatueTextures: StatueTextureId[];
  equippedStatueModel: StatueModelId;
  equippedStatueTexture: StatueTextureId;
  spellInventory: Record<SpellId, number>;
  campaignSlots: CampaignSaveSlot[];
  activeSlotIndex: number;
  endlessSave: EndlessDeadsSave;
  endlessBestNight: Record<Difficulty, number>;
  tournamentState: TournamentState;
  unlockedAvatars: TournamentAvatarId[];
  crownsWon: Record<Difficulty, number>;
  completedWeeklyMissions: string[];
  unlockedAchievements: string[];
  totalKills: number;
  totalHeadshots: number;
  totalGoldMined: number;
  dailyRewardStreak: number;
  lastDailyClaimDate: string;
  storySeen: boolean;
}

// Runtime Battle Entities
export interface StuckArrow {
  offsetX: number;
  offsetY: number;
  angle: number;
  isFire: boolean;
  isSpear?: boolean;
}

export interface BattleUnit {
  id: number;
  type: UnitType;
  team: Team;
  skin: SkinId;
  x: number;
  y: number; // depth lane: 0..1 normalized within ground band
  vx: number;
  vy: number;
  facing: 1 | -1; // 1 = right, -1 = left
  hp: number;
  maxHp: number;
  damage: number;
  attackRange: number;
  attackCooldown: number;
  attackTimer: number;
  moveSpeed: number;
  sizeScale: number;
  state:
    | 'idle'
    | 'move'
    | 'mine'
    | 'return_gold'
    | 'attack'
    | 'leap'
    | 'block'
    | 'stunned'
    | 'garrisoned'
    | 'crawling'
    | 'rising'
    | 'pouncing'
    | 'dead';
  animTime: number;
  attackAnimProgress: number; // 0..1
  attackDealtHit: boolean;
  attackVariant: number; // 0 or 1 (e.g. Giant club vs corpse)
  // Economy
  assignedMineId: number | null;
  goldCarried: number;
  goldCapacity: number;
  mineProgress: number;
  // Abilities & Status
  isUserControlled: boolean;
  hasSpear: boolean; // Spearton spear throw
  spearRegenTimer?: number; // Spearton Tournament Avatar: auto-regenerates thrown spear in 10s
  hitsTakenCount?: number; // Giant Tournament Avatar: blocks every 3rd hit
  leapCooldown: number;
  headbuttCooldown: number;
  earthquakeCooldown: number;
  earthquakeAnimTimer?: number;
  summonCooldown: number;
  pounceCooldown: number;
  isBlocking: boolean;
  blockChance: number;
  weaponTier: number;
  armorTier: number;
  // Status timers
  stunTimer: number;
  slowTimer: number;
  freezeTimer: number;
  burnTimer: number;
  burnTickTimer: number;
  poisonTimer: number;
  poisonTickTimer: number;
  rageTimer: number;
  madnessTimer: number;
  voltaicCharge: number; // 0..100
  pyroTags: number; // 0..5
  hitFlashTimer: number;
  deathTimer: number;
  riseProgress: number; // Riser dead emergence
  // Leap / Pounce physics
  jumpZ: number;
  jumpVz: number;
  leapElapsed?: number;
  leapTotalTime?: number;
  // Live Archidon aiming & SW:L animation juice
  aimAngle?: number; // local elevation rad (-0.22..1.18)
  bowDraw?: number; // 0..1 string pullback
  ucSelectTimer?: number; // 0.45..0 arm-raise & gold ring burst on UC select
  spawnFade?: number; // 0..1 smooth walk-out from behind statue
  // Visual flair
  stuckArrows: StuckArrow[];
  summonerId?: number; // for Minions
  isChampion?: boolean;
  isSummonedSpell?: boolean;
  customColor?: string;
}

export interface GoldMine {
  id: number;
  teamSide: Team | 'neutral';
  x: number;
  y: number;
  gold: number;
  maxGold: number;
  infinite?: boolean;
  minerIds: number[];
}

export interface Projectile {
  id: number;
  team: Team;
  shooterId: number;
  shooterType: UnitType;
  skin: SkinId;
  kind: 'arrow' | 'fire_arrow' | 'spear' | 'toxic_glob' | 'magic_orb' | 'turret_laser';
  x: number;
  y: number; // lane depth
  z: number; // altitude above ground
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  userControlled: boolean;
  active: boolean;
  trail: Array<{ x: number; z: number }>;
  isCastleArrow?: boolean;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'circle' | 'spark' | 'blood' | 'gold' | 'smoke' | 'ring' | 'lightning' | 'fissure' | 'leaf' | 'ice' | 'scrap';
  rotation?: number;
  vRot?: number;
}

export interface FloatingText {
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface ScrapPickup {
  id: number;
  x: number;
  y: number;
  goldValue: number;
  life: number;
}

export interface StatueEntity {
  team: Team;
  x: number;
  hp: number;
  maxHp: number;
  model: StatueModelId;
  texture: StatueTextureId;
  skinOverride?: SkinId; // when full set matches
  crownLevel: number;
  castleArcherLevel: number;
  healthLevel: number;
  reinforcementsTriggered: boolean;
  damageReductionTimer: number;
  turretTimer: number;
  turretFireCooldown: number;
  auraTimer: number;
  pyroExploded: boolean;
  salvageDropped?: boolean;
  crumbleProgress: number; // 0..1 when destroyed
  hitShake: number;
}

export interface BarricadeEntity {
  team: Team | 'neutral';
  x: number;
  hp: number;
  maxHp: number;
  level: number;
}

export interface TrainingQueueItem {
  type: OrderUnitType;
  totalTime: number;
  remaining: number;
  cost: number;
}

export interface FinalBossQTE {
  active: boolean;
  phase: 'charge' | 'grabbed' | 'finish' | 'done';
  timer: number;
  taps: number;
  requiredTaps: number;
  speartonX: number;
  bossX: number;
  dialogue: string;
}

export interface BattleConfig {
  mode: GameModeId;
  difficulty: Difficulty;
  stage?: StageConfig;
  weeklyMission?: WeeklyMissionConfig;
  tournamentOpponent?: TournamentContestant;
  tournamentMatchType?: TournamentMatchType;
  tournamentAvatar?: TournamentAvatarId;
  endlessNight?: number;
  playerUpgrades: ArmoryUpgrades;
  playerUnlockedUnits: OrderUnitType[];
  playerEquippedSkins: Record<OrderUnitType, SkinId>;
  playerStatueModel: StatueModelId;
  playerStatueTexture: StatueTextureId;
  useClubmen?: boolean;
  initialPlayerArmy?: SurvivingUnitEntry[];
  initialPlayerGold?: number;
  initialPlayerStatueHp?: number;
  barricadeLevel?: number;
  barricadeHp?: number;
  multiplayerRole?: MultiplayerRole;
  multiplayerBiome?: BiomeId;
  multiplayerRuleset?: MultiplayerRuleset;
  multiplayerHostName?: string;
  multiplayerGuestName?: string;
  multiplayerGuestSkin?: SkinId;
}

export interface BattleResult {
  victory: boolean;
  mode: GameModeId;
  durationSec: number;
  kills: number;
  headshots: number;
  unitsLost: number;
  goldMined: number;
  starsEarned: number;
  gemsEarned: number;
  upgradePointsEarned: number;
  unlockedUnit?: OrderUnitType;
  survivingArmy?: SurvivingUnitEntry[];
  remainingGold?: number;
  remainingStatueHp?: number;
  remainingBarricadeHp?: number;
  stageId?: string;
  weeklyId?: string;
  stageTitle?: string;
  endlessNight?: number;
}
