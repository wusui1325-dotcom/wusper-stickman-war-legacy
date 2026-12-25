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
  | 'swordwrath_squad'
  | 'raise_gold'
  | 'gold_windfall'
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

export type AIStyle =
  | 'passive'
  | 'balanced'
  | 'rush'
  | 'turtle'
  | 'ambush'
  | 'giant_push'
  | 'archer_spam'
  | 'mage_army'
  | 'hacker'
  | 'boss';

export type DeathKind =
  | 'collapse'
  | 'kneel'
  | 'headshot_front'
  | 'headshot_back'
  | 'ragdoll'
  | 'smoke'
  | 'decapitate'
  | 'impale_fling'
  | 'cleave'
  | 'crushed'
  | 'skewer_pin'
  | 'burn_shock';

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
  /** @deprecated Always 0 in canonical 14-track SW:L Armory */
  archidonHelmet: number;    // 0..3
  speartonSpear: number;     // 0..3
  speartonShield: number;    // 0..3
  speartonHelmet: number;    // 0..3
  magikillStaff: number;     // 0..3
  magikillMinions: number;   // 0..3
  /** @deprecated Always 0 in canonical 14-track SW:L Armory */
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
  blockChance?: number;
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

export interface FirstClearReward {
  type: 'skin' | 'spell' | 'chest';
  id: string;
  unitType?: UnitType;
  labelZh: string;
  labelEn: string;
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
  enemyCosmeticSkin?: SkinId; // e.g. Stage 5 Leaf-Sword visual look with zero skin perks
  enemyUpgradeTier: number; // 0..3
  enemyAllowedUnits: UnitType[];
  enemyInitialUnits: Partial<Record<UnitType, number>>;
  enemyInitialAllies?: Partial<Record<UnitType, number>>; // e.g. Bonus 6 initial Deadkai
  enemyReinforcements: Partial<Record<UnitType, number>>;
  enemyWaves?: EnemyWaveEvent[];
  aiStyle: AIStyle;
  useClubmenInsteadOfSwordwrath?: boolean;
  banPlayerUnits?: UnitType[]; // e.g. Bonus 1 Magikill refuse to fight brethren
  enemyHasStatueTurret?: boolean; // e.g. Bonus 1 enemy statue activates Statue Turret on reinforcements
  firstClearReward?: FirstClearReward;
  isGoldRush?: boolean; // e.g. Bonus 4 full Gold Rush mode
  ambushMode?: 'clubmen_giants' | 'sunset_wave' | 'standard';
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
  unitSkins?: Partial<Record<UnitType, SkinId>>; // per-unit mixed skins (Cyrus, Ruthless, CrazyJay, Hacker.exe)
  statueModel: StatueModelId;
  statueTexture: StatueTextureId;
  aiStyle: AIStyle;
  favoriteUnits: OrderUnitType[];
  spells: SpellId[];
  reinforcements?: Partial<Record<UnitType, number>>; // signature 50% HP reinforcements
  usesUserControl?: boolean;
  hasFinalBossAt50?: boolean; // Hacker.exe spawns Final Boss only at 50% HP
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
  aiStyle: AIStyle;
  allowedPlayerUnits: OrderUnitType[];
  rewardGems: number;
  rewardStars: number;
  upgradeBudget?: number;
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
  barricadeActiveTonight?: boolean; // single-night consumable barricade in official SW:L
  nightsSurvived?: number;
  endlessKills?: number;
  upgradePoints: number;
  upgrades: ArmoryUpgrades;
  survivingArmy: SurvivingUnitEntry[];
  blessings?: string[];
  pendingBlessingChoices?: string[];
  heroicStandUsed?: boolean;
  veteranRank?: number;
  silverCoatingTonight?: boolean;
  griffonTonight?: boolean;
  fieldSpellBoughtTonight?: boolean;
}

export type EndlessRunState = EndlessDeadsSave;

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
  sandboxInfiniteGems?: boolean; // default true for sandbox; toggleable to authentic Gem economy
  hapticsEnabled?: boolean;
  invertArchidonAim?: boolean;
  campaignIntroSeen?: boolean;
  endlessIntroSeen?: boolean;
  claimedDailyRewards?: number[];
  firstClearClaimed?: string[]; // tracks claimed Bonus Stage first-clear rewards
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
  endlessKills?: number;
  totalHeadshots: number;
  totalGoldMined: number;
  dailyRewardStreak: number;
  lastDailyClaimDate: string;
  storySeen: boolean;
}

export type SaveData = GlobalSaveData;

// Runtime Battle Entities
export interface StuckArrow {
  offsetX: number;
  offsetY: number;
  angle: number;
  isFire: boolean;
  isSpear?: boolean;
  onShield?: boolean; // arrows stuck on Spearton shield move with shield
}

export interface BattleUnit {
  id: number;
  type: UnitType;
  team: Team;
  skin: SkinId;
  cosmeticSkin?: SkinId; // visual-only skin override (e.g. Stage 5 Leaf-Sword with zero skin perks)
  multiSkins?: SkinId[]; // Hacker.exe multi-skin perk stacking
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
  lastAttackCooldownMax?: number;
  moveSpeed: number;
  sizeScale: number;
  unitScaleOverride?: number; // Hacker.exe size hacks & Giant Statue +20% scale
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
  isCrawling?: boolean; // persistent Crawling Dead flag (prevents stand-up bug)
  hasSpear: boolean; // Spearton spear throw
  spearRegenTimer?: number; // Golden Spearton (all modes) & Spearton Avatar 10s spear regen
  hitsTakenCount?: number; // Giant Tournament Avatar: blocks every 3rd hit
  leapCooldown: number;
  headbuttCooldown: number;
  headbuttAnimTimer?: number; // decouples Headbutt from spear-stab attack state
  headbuttHitApplied?: boolean;
  earthquakeCooldown: number;
  earthquakeAnimTimer?: number;
  stompHitApplied?: boolean; // syncs Giant Earthquake shockwave to visual stomp touchdown
  summonCooldown: number;
  pounceCooldown: number;
  isBlocking: boolean;
  isOverheadBlock?: boolean;
  overheadBlockBlend?: number;
  blockChance: number;
  weaponTier: number;
  armorTier: number;
  shieldTier?: number;
  // Status timers
  stunTimer: number;
  slowTimer: number;
  freezeTimer: number;
  burnTimer: number;
  burnTickTimer: number;
  lavaBurnDmg?: number; // SW:L exact 62.5% atk dmg every 4s for 13s
  lavaBurnTickTimer?: number;
  poisonTimer: number;
  poisonTickTimer: number;
  rageTimer: number;
  madnessTimer: number;
  voltaicCharge: number; // 0..100
  pyroTags: number; // 0..5
  hitFlashTimer: number;
  deathTimer: number;
  deathDuration?: number; // initial deathTimer duration when unit dies (for accurate elapsed calculation)
  deathKind?: DeathKind;
  deathDir?: 1 | -1; // direction struck from for headshot front/back death
  deathVariant?: number; // deterministic sub-variation (0..2) for varied realistic deaths
  deathKillerId?: number; // killer unit ID for synchronized impale-and-fling deaths
  deathWeaponType?: UnitType; // killer unit type for impale/skewer weapon matching
  deathFlingDone?: boolean; // tracks moment impaled victim is violently flung off the weapon
  flingAnimTimer?: number; // killer's brief impale-lift & whip-fling follow-through animation timer
  lastHitDir?: 1 | -1; // world push direction of last hit taken (for directional recoil flinch)
  lastHitStrength?: number; // normalized impact strength (0.35..1.6) of last hit taken
  attackHitImpactTimer?: number; // brief tactile contact-weight shudder on melee hit connection
  riseProgress: number; // Riser dead emergence
  // Leap / Pounce physics
  jumpZ: number;
  jumpVz: number;
  leapElapsed?: number;
  leapTotalTime?: number;
  // Live Archidon aiming & SW:L animation juice
  aimAngle?: number; // local elevation rad (-0.22..1.18)
  bowDraw?: number; // 0..1 string pullback
  nockAnimTimer?: number; // Archidon quiver-reach & nock animation after shot
  shieldRecoilTimer?: number; // Spearton / Native Spearman shield kickback when deflecting hit
  recoilTimer?: number; // optional generic hit/shield recoil timer (mirrors shieldRecoilTimer)
  mineAnimTimer?: number; // keeps UC Miner mining swing animating smoothly
  mineSwingDur?: number; // actual computed mine swing/cycle duration (0.18..0.45s UC, 1.6/speed AI)
  depositAnimTimer?: number; // Miner gold-bag heave/deposit animation
  spearThrowAnim?: number; // 0..1 windup/hurl animation timer for Spearton Spear Throw (counts UP)
  summonAnim?: number; // 0..1 ritual timer for Magikill / Deadkai / Kai Rider summoning (counts UP)
  mericBarrierActive?: boolean; // true ONLY while unit actually has an active Meric barrier
  landingTimer?: number; // brief crouch/impact recovery timer (0.22->0 pounce / 0.16->0 leap)
  crawlDropTimer?: number; // brief collapse-to-crawl transition timer (0.32->0)
  effectiveMoveSpeed?: number; // actual effective ground move speed this tick (0 when stopped/stunned/frozen)
  roarTimer?: number; // optional intro roar timer for griffon / final_boss
  haltClangTimer?: number; // Spearton spear-against-shield halt clang
  idleTime?: number;
  idleFlourish?: 'none' | 'pushup' | 'inspect' | 'shield_roll' | 'wrist_spin' | 'arm_shake';
  ucSelectTimer?: number; // 0.45..0 arm-raise & gold ring burst on UC select
  spawnFade?: number; // 0..1 smooth walk-out from behind statue
  // Visual flair
  stuckArrows: StuckArrow[];
  summonerId?: number; // for Minions
  isChampion?: boolean;
  isSummonedSpell?: boolean;
  endlessAffix?: 'volatile' | 'swift' | 'armored' | 'treasure' | 'banner_bearer';
  isGhostAlly?: boolean;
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
  isArrowRain?: boolean;
  life?: number;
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
  kind?: 'scrap' | 'gold_chest' | 'heal_orb' | 'rage_scroll' | 'relic_gem' | 'magikill_spark';
  bonusGems?: number;
}

export interface GroundDecal {
  id: number;
  kind: 'blood' | 'undead_blood' | 'arrow' | 'spear' | 'fire_arrow' | 'scorch' | 'crater';
  x: number;
  y: number;
  angle: number;
  scale: number;
  life: number;
  maxLife: number;
  skin?: SkinId;
  isGolden?: boolean;
  color?: string;
  unitType?: UnitType;
}

export interface EarthquakeWave {
  id: number;
  team: Team;
  casterId: number;
  startX: number;
  dir: 1 | -1;
  progress: number;
  maxDist: number;
  speed: number;
  damage: number;
  skin: SkinId;
  isUserControlled: boolean;
  hitUnitIds: number[];
  life: number;
  maxLife: number;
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
  language?: Language;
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
  barricadeActiveTonight?: boolean;
  endlessBlessings?: string[];
  endlessMutator?: string;
  endlessHeroicStandUsed?: boolean;
  endlessVeteranRank?: number;
  endlessSilverCoating?: boolean;
  endlessGriffonTonight?: boolean;
  enemyUnitSkins?: Partial<Record<UnitType, SkinId>>;
  enemyCosmeticSkin?: SkinId;
  enemyHasStatueTurret?: boolean;
  banPlayerUnits?: UnitType[];
  enemyReinforcementsOverride?: Partial<Record<UnitType, number>>;
  enemyUsesUserControl?: boolean;
  hasFinalBossAt50?: boolean;
  isGoldRush?: boolean;
  ambushMode?: 'clubmen_giants' | 'sunset_wave' | 'standard';
  enemyInitialAllies?: Partial<Record<UnitType, number>>;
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
  unlockedRewardLabel?: string;
  survivingArmy?: SurvivingUnitEntry[];
  remainingGold?: number;
  remainingStatueHp?: number;
  remainingBarricadeHp?: number;
  stageId?: string;
  weeklyId?: string;
  stageTitle?: string;
  endlessNight?: number;
  endlessTotalKills?: number;
  endlessMutator?: string;
  endlessBonusTags?: string[];
  endlessHeroicStandUsed?: boolean;
  bonusChestsEarned?: number;
  comboBest?: number;
  magikillAwakened?: boolean;
  endlessSupportUses?: number;
  dawnShrineActivated?: boolean;
  statuePrayerUsed?: boolean;
}
