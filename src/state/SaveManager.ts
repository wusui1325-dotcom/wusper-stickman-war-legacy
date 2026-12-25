import {
  ArmoryUpgrades,
  BattleResult,
  CampaignSaveSlot,
  Difficulty,
  EndlessDeadsSave,
  FirstClearReward,
  GlobalSaveData,
  Language,
  OrderUnitType,
  SkinId,
  SpellId,
  StatueModelId,
  StatueTextureId,
  TournamentAvatarId,
  TournamentBracketMatch,
  TournamentMatchType,
  TournamentState,
  UnitType,
} from '../types/game';
import {
  computeStatueMaxHp,
  createDefaultUpgrades,
  ORDER_UNIT_LIST,
} from '../data/units';
import {
  ENDLESS_BLESSINGS,
  ENDLESS_CAMP_CONTRACTS,
  EndlessBlessingId,
  EndlessCampContractId,
  getBlessingStack,
  rollBlessingChoices,
} from '../data/endlessExtras';
import {
  getStatueSkinPrice,
  isStatueComboAllowed,
  SKIN_LIST,
  SKINS,
  STATUE_MODELS,
  STATUE_TEXTURES,
} from '../data/skins';
import { SPELL_LIST, SPELLS } from '../data/spells';
import {
  getContestantById,
  TOURNAMENT_AVATARS,
  TOURNAMENT_CONTESTANTS,
  TOURNAMENT_MATCH_TYPES,
} from '../data/tournament';
import { ACHIEVEMENTS, DAILY_REWARDS } from '../data/missions';
import { CAMPAIGN_STAGES, getStageById } from '../data/stages';

const STORAGE_KEY = 'wusper_stick_war_legacy_save_v1';

export const INFINITE_GEMS = 999_999_999;

export type ChestTier = 'star' | 'classic' | 'gold' | 'crystal';

export const CHEST_COSTS: Record<ChestTier, number> = {
  star: 0, // Uses chestsAvailable (earned every 5 stars)
  classic: 250,
  gold: 500,
  crystal: 1000,
};

export interface ChestOpenResult {
  tier: ChestTier;
  gems: number;
  spell: SpellId;
  spellCount: number;
  unlockedSkin?: { unit: OrderUnitType; skin: SkinId };
}

export interface EquipAllResult {
  equippedCount: number;
  total: number;
  unownedUnits: UnitType[];
}

function sanitizeLegacyUpgrades(holder: {
  upgrades: ArmoryUpgrades;
  upgradePoints: number;
}): void {
  holder.upgrades = { ...createDefaultUpgrades(), ...(holder.upgrades || {}) };
  const legacyRefund =
    Math.max(0, holder.upgrades.archidonHelmet || 0) +
    Math.max(0, holder.upgrades.giantClub || 0);
  if (legacyRefund > 0) {
    holder.upgradePoints = (holder.upgradePoints || 0) + legacyRefund;
    holder.upgrades.archidonHelmet = 0;
    holder.upgrades.giantClub = 0;
  }
}

function createEmptyCampaignSlot(slotIndex: number): CampaignSaveSlot {
  return {
    slotIndex,
    created: false,
    difficulty: 'normal',
    completedStages: [],
    unlockedUnits: ['miner'],
    upgradePoints: 0,
    upgrades: createDefaultUpgrades(),
    starsEarned: 0,
    lastPlayed: 0,
  };
}

function createEmptyEndlessSave(
  statueTexture: StatueTextureId = 'classic'
): EndlessDeadsSave {
  return {
    active: false,
    difficulty: 'normal',
    night: 1,
    gold: 500,
    statueHp: computeStatueMaxHp(0, statueTexture, 1600),
    barricadeLevel: 0,
    barricadeHp: 0,
    barricadeActiveTonight: false,
    nightsSurvived: 0,
    endlessKills: 0,
    upgradePoints: 0,
    upgrades: createDefaultUpgrades(),
    survivingArmy: [],
    blessings: [],
    pendingBlessingChoices: [],
    heroicStandUsed: false,
    veteranRank: 0,
    silverCoatingTonight: false,
    griffonTonight: false,
    fieldSpellBoughtTonight: false,
  };
}

function createEmptyTournament(): TournamentState {
  return {
    active: false,
    difficulty: 'normal',
    avatar: 'miner',
    round: 0,
    matchTypes: ['classic', 'barricades', 'gold_rush', 'deathmatch'],
    contestants: [],
    rounds: [],
    upgrades: createDefaultUpgrades(),
    upgradePoints: 15,
    eliminated: false,
    justWonCrown: null,
  };
}

function createDefaultSave(): GlobalSaveData {
  const ownedSkins = {} as Record<OrderUnitType, SkinId[]>;
  const equippedSkins = {} as Record<OrderUnitType, SkinId>;
  for (const u of ORDER_UNIT_LIST) {
    ownedSkins[u] = ['classic'];
    equippedSkins[u] = 'classic';
  }
  const spellInventory = {} as Record<SpellId, number>;
  for (const s of SPELL_LIST) {
    spellInventory[s] = 0;
  }
  // Starter pack just like Stick War: Legacy!
  spellInventory.miner_hustle = 2;
  spellInventory.swordwrath_rage = 1;
  spellInventory.archidon_rain = 1;
  spellInventory.spearton_madness = 1;

  return {
    language: 'zh-TW',
    gems: INFINITE_GEMS,
    stars: 0,
    chestsAvailable: 1,
    bloodEnabled: true,
    musicVolume: 0.42,
    sfxVolume: 0.72,
    sandboxInfiniteGems: true,
    hapticsEnabled: true,
    invertArchidonAim: false,
    campaignIntroSeen: false,
    endlessIntroSeen: false,
    claimedDailyRewards: [],
    firstClearClaimed: [],
    ownedSkins,
    equippedSkins,
    ownedStatueModels: ['classic'],
    ownedStatueTextures: ['classic'],
    equippedStatueModel: 'classic',
    equippedStatueTexture: 'classic',
    spellInventory,
    campaignSlots: [
      createEmptyCampaignSlot(0),
      createEmptyCampaignSlot(1),
      createEmptyCampaignSlot(2),
    ],
    activeSlotIndex: 0,
    endlessSave: createEmptyEndlessSave('classic'),
    endlessBestNight: { normal: 0, hard: 0, insane: 0 },
    endlessKills: 0,
    tournamentState: createEmptyTournament(),
    unlockedAvatars: ['miner', 'swordwrath'],
    crownsWon: { normal: 0, hard: 0, insane: 0 },
    completedWeeklyMissions: [],
    unlockedAchievements: [],
    totalKills: 0,
    totalHeadshots: 0,
    totalGoldMined: 0,
    dailyRewardStreak: 0,
    lastDailyClaimDate: '',
    storySeen: false,
  };
}

export class SaveManager {
  public data: GlobalSaveData;
  public lastFirstClearReward: FirstClearReward | null = null;
  public lastFirstClearRewardText: string | null = null;
  private listeners: Array<() => void> = [];

  constructor() {
    this.data = this.load();
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  private notify(): void {
    this.save();
    for (const fn of this.listeners) fn();
  }

  private isSandboxGems(): boolean {
    return this.data.sandboxInfiniteGems !== false;
  }

  private spendGems(cost: number): boolean {
    if (this.isSandboxGems()) {
      this.data.gems = INFINITE_GEMS;
      return true;
    }
    if (this.data.gems < cost) return false;
    this.data.gems = Math.max(0, this.data.gems - cost);
    return true;
  }

  private addGems(amount: number): void {
    if (this.isSandboxGems()) {
      this.data.gems = INFINITE_GEMS;
      return;
    }
    this.data.gems += Math.max(0, Math.round(amount));
  }

  private load(): GlobalSaveData {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as Partial<GlobalSaveData>;
      const def = createDefaultSave();

      const sandboxInfiniteGems =
        parsed.sandboxInfiniteGems !== undefined
          ? Boolean(parsed.sandboxInfiniteGems)
          : true;

      const equippedStatueModel: StatueModelId =
        parsed.equippedStatueModel && STATUE_MODELS[parsed.equippedStatueModel]
          ? parsed.equippedStatueModel
          : 'classic';
      const rawTex: StatueTextureId =
        parsed.equippedStatueTexture && STATUE_TEXTURES[parsed.equippedStatueTexture]
          ? parsed.equippedStatueTexture
          : 'classic';
      const equippedStatueTexture: StatueTextureId = isStatueComboAllowed(
        equippedStatueModel,
        rawTex
      )
        ? rawTex
        : 'classic';

      const campaignSlots =
        parsed.campaignSlots && parsed.campaignSlots.length === 3
          ? parsed.campaignSlots.map((s, idx) => {
              const merged: CampaignSaveSlot = {
                ...createEmptyCampaignSlot(idx),
                ...s,
              };
              sanitizeLegacyUpgrades(merged);
              return merged;
            })
          : def.campaignSlots;

      const endlessSave: EndlessDeadsSave = {
        ...createEmptyEndlessSave(equippedStatueTexture),
        ...(parsed.endlessSave || {}),
      };
      sanitizeLegacyUpgrades(endlessSave);
      if (endlessSave.endlessKills === undefined) {
        endlessSave.endlessKills = 0;
      }

      const tournamentState: TournamentState = {
        ...def.tournamentState,
        ...(parsed.tournamentState || {}),
      };
      sanitizeLegacyUpgrades(tournamentState);
      if (!tournamentState.avatar) tournamentState.avatar = 'miner';
      if (tournamentState.active) {
        const spent = Object.values(tournamentState.upgrades).reduce((a, b) => a + b, 0);
        const matchType = tournamentState.matchTypes?.[tournamentState.round] || 'classic';
        const matchBudget = TOURNAMENT_MATCH_TYPES[matchType]?.upgradePoints ?? 15;
        if (spent + tournamentState.upgradePoints < matchBudget) {
          tournamentState.upgradePoints = matchBudget - spent;
        }
      }

      return {
        ...def,
        ...parsed,
        sandboxInfiniteGems,
        gems: sandboxInfiniteGems
          ? INFINITE_GEMS
          : typeof parsed.gems === 'number' && Number.isFinite(parsed.gems)
          ? Math.max(0, parsed.gems)
          : 500,
        hapticsEnabled:
          parsed.hapticsEnabled !== undefined ? Boolean(parsed.hapticsEnabled) : true,
        invertArchidonAim:
          parsed.invertArchidonAim !== undefined
            ? Boolean(parsed.invertArchidonAim)
            : false,
        campaignIntroSeen: Boolean(parsed.campaignIntroSeen ?? parsed.storySeen),
        endlessIntroSeen: Boolean(parsed.endlessIntroSeen),
        claimedDailyRewards: Array.isArray(parsed.claimedDailyRewards)
          ? parsed.claimedDailyRewards
          : [],
        firstClearClaimed: Array.isArray(parsed.firstClearClaimed)
          ? parsed.firstClearClaimed
          : [],
        ownedSkins: { ...def.ownedSkins, ...(parsed.ownedSkins || {}) },
        equippedSkins: { ...def.equippedSkins, ...(parsed.equippedSkins || {}) },
        ownedStatueModels:
          Array.isArray(parsed.ownedStatueModels) && parsed.ownedStatueModels.length > 0
            ? parsed.ownedStatueModels
            : ['classic'],
        ownedStatueTextures:
          Array.isArray(parsed.ownedStatueTextures) && parsed.ownedStatueTextures.length > 0
            ? parsed.ownedStatueTextures
            : ['classic'],
        equippedStatueModel,
        equippedStatueTexture,
        spellInventory: { ...def.spellInventory, ...(parsed.spellInventory || {}) },
        campaignSlots,
        endlessSave,
        endlessBestNight: { ...def.endlessBestNight, ...(parsed.endlessBestNight || {}) },
        endlessKills:
          typeof parsed.endlessKills === 'number' && Number.isFinite(parsed.endlessKills)
            ? Math.max(0, parsed.endlessKills)
            : endlessSave.endlessKills || 0,
        unlockedAvatars:
          Array.isArray(parsed.unlockedAvatars) && parsed.unlockedAvatars.length >= 2
            ? parsed.unlockedAvatars
            : def.unlockedAvatars,
        tournamentState,
        crownsWon: { ...def.crownsWon, ...(parsed.crownsWon || {}) },
      };
    } catch {
      return createDefaultSave();
    }
  }

  public save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // ignore quota errors
    }
  }

  public resetAllSaveData(): void {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    this.data = createDefaultSave();
    this.lastFirstClearReward = null;
    this.lastFirstClearRewardText = null;
    this.notify();
  }

  public get activeSlot(): CampaignSaveSlot {
    return this.data.campaignSlots[this.data.activeSlotIndex] || this.data.campaignSlots[0];
  }

  public setLanguage(lang: Language): void {
    this.data.language = lang;
    this.notify();
  }

  public setAudio(music: number, sfx: number): void {
    this.data.musicVolume = music;
    this.data.sfxVolume = sfx;
    this.notify();
  }

  public setBloodEnabled(enabled: boolean): void {
    this.data.bloodEnabled = enabled;
    this.notify();
  }

  public setSandboxInfiniteGems(enabled: boolean): void {
    this.data.sandboxInfiniteGems = enabled;
    if (enabled) {
      this.data.gems = INFINITE_GEMS;
    } else if (this.data.gems >= INFINITE_GEMS / 2) {
      this.data.gems = 500;
    }
    this.notify();
  }

  public setHapticsEnabled(enabled: boolean): void {
    this.data.hapticsEnabled = enabled;
    this.notify();
  }

  public setInvertArchidonAim(enabled: boolean): void {
    this.data.invertArchidonAim = enabled;
    this.notify();
  }

  public markStorySeen(): void {
    this.data.storySeen = true;
    this.data.campaignIntroSeen = true;
    this.notify();
  }

  public markCampaignIntroSeen(): void {
    this.data.storySeen = true;
    this.data.campaignIntroSeen = true;
    this.notify();
  }

  public markEndlessIntroSeen(): void {
    this.data.endlessIntroSeen = true;
    this.notify();
  }

  public selectOrCreateCampaignSlot(
    slotIndex: number,
    difficulty?: Difficulty,
    forceNew = false
  ): void {
    const idx = Math.max(0, Math.min(2, slotIndex));
    this.data.activeSlotIndex = idx;
    const slot = this.data.campaignSlots[idx];
    if (!slot.created || forceNew) {
      slot.created = true;
      slot.difficulty = difficulty || 'normal';
      slot.completedStages = [];
      slot.unlockedUnits = ['miner'];
      slot.upgradePoints = 0;
      slot.upgrades = createDefaultUpgrades();
      slot.starsEarned = 0;
    }
    slot.lastPlayed = Date.now();
    this.notify();
  }

  public resetCampaignSlot(slotIndex: number): void {
    const idx = Math.max(0, Math.min(2, slotIndex));
    this.data.campaignSlots[idx] = createEmptyCampaignSlot(idx);
    this.notify();
  }

  public getEndlessStatueMaxHp(): number {
    const bastionStacks = getBlessingStack(this.data.endlessSave.blessings, 'iron_bastion');
    const eternalStacks = getBlessingStack(this.data.endlessSave.blessings, 'eternal_dawn');
    return (
      computeStatueMaxHp(
        this.data.endlessSave.upgrades.statueHealth,
        this.data.equippedStatueTexture,
        1600
      ) +
      bastionStacks * 250 +
      eternalStacks * 150
    );
  }

  public spendUpgradePoint(
    target: 'campaign' | 'endless' | 'tournament',
    key: keyof ArmoryUpgrades
  ): boolean {
    if (key === 'archidonHelmet' || key === 'giantClub') return false;
    const holder =
      target === 'campaign'
        ? this.activeSlot
        : target === 'endless'
        ? this.data.endlessSave
        : this.data.tournamentState;
    if (holder.upgradePoints <= 0) return false;
    if (holder.upgrades[key] >= 3) return false;

    const oldEndlessMaxHp =
      target === 'endless' && key === 'statueHealth' ? this.getEndlessStatueMaxHp() : 0;

    holder.upgrades[key] += 1;
    holder.upgradePoints -= 1;

    if (target === 'endless' && key === 'statueHealth') {
      const newMax = this.getEndlessStatueMaxHp();
      this.data.endlessSave.statueHp = Math.min(
        newMax,
        this.data.endlessSave.statueHp + Math.max(0, newMax - oldEndlessMaxHp)
      );
    }

    this.notify();
    return true;
  }

  public refundSingleUpgradePoint(
    target: 'campaign' | 'endless' | 'tournament',
    key: keyof ArmoryUpgrades
  ): boolean {
    const holder =
      target === 'campaign'
        ? this.activeSlot
        : target === 'endless'
        ? this.data.endlessSave
        : this.data.tournamentState;
    if (holder.upgrades[key] <= 0) return false;
    holder.upgrades[key] -= 1;
    holder.upgradePoints += 1;

    if (target === 'endless' && key === 'statueHealth') {
      const newMax = this.getEndlessStatueMaxHp();
      this.data.endlessSave.statueHp = Math.min(newMax, this.data.endlessSave.statueHp);
    }

    this.notify();
    return true;
  }

  public maxUpgradeTrack(
    target: 'campaign' | 'endless' | 'tournament',
    key: keyof ArmoryUpgrades
  ): boolean {
    if (key === 'archidonHelmet' || key === 'giantClub') return false;
    const holder =
      target === 'campaign'
        ? this.activeSlot
        : target === 'endless'
        ? this.data.endlessSave
        : this.data.tournamentState;
    const need = 3 - holder.upgrades[key];
    if (need <= 0 || holder.upgradePoints <= 0) return false;

    const oldEndlessMaxHp =
      target === 'endless' && key === 'statueHealth' ? this.getEndlessStatueMaxHp() : 0;

    const spend = Math.min(need, holder.upgradePoints);
    holder.upgrades[key] += spend;
    holder.upgradePoints -= spend;

    if (target === 'endless' && key === 'statueHealth') {
      const newMax = this.getEndlessStatueMaxHp();
      this.data.endlessSave.statueHp = Math.min(
        newMax,
        this.data.endlessSave.statueHp + Math.max(0, newMax - oldEndlessMaxHp)
      );
    }

    this.notify();
    return true;
  }

  public refundUpgrades(target: 'campaign' | 'endless' | 'tournament'): void {
    const holder =
      target === 'campaign'
        ? this.activeSlot
        : target === 'endless'
        ? this.data.endlessSave
        : this.data.tournamentState;
    let total = 0;
    for (const k of Object.keys(holder.upgrades) as Array<keyof ArmoryUpgrades>) {
      total += holder.upgrades[k];
      holder.upgrades[k] = 0;
    }
    holder.upgradePoints += total;

    if (target === 'endless') {
      const newMax = this.getEndlessStatueMaxHp();
      this.data.endlessSave.statueHp = Math.min(newMax, this.data.endlessSave.statueHp);
    }

    this.notify();
  }

  public buyOrEquipSkin(unit: OrderUnitType, skin: SkinId): boolean {
    const owned = this.data.ownedSkins[unit];
    if (owned.includes(skin)) {
      this.data.equippedSkins[unit] = skin;
      this.notify();
      return true;
    }
    const cost = SKINS[skin]?.cost ?? 0;
    if (!this.spendGems(cost)) return false;
    owned.push(skin);
    this.data.equippedSkins[unit] = skin;
    this.checkAchievements();
    this.notify();
    return true;
  }

  public equipSkinForAllUnits(skin: SkinId): EquipAllResult {
    let equippedCount = 0;
    const unownedUnits: UnitType[] = [];
    for (const u of ORDER_UNIT_LIST) {
      if (this.data.ownedSkins[u].includes(skin)) {
        this.data.equippedSkins[u] = skin;
        equippedCount += 1;
      } else {
        unownedUnits.push(u);
      }
    }
    if (equippedCount > 0) this.notify();
    return {
      equippedCount,
      total: ORDER_UNIT_LIST.length,
      unownedUnits,
    };
  }

  /** @deprecated Alias for `equipSkinForAllUnits(skin)` kept for backward compatibility. */
  public equipSkinToAllOwned(skin: SkinId): EquipAllResult {
    return this.equipSkinForAllUnits(skin);
  }

  public getMatchingFullSetSkin(): SkinId | null {
    const first = this.data.equippedSkins.miner;
    if (first === 'classic') return null;
    for (const u of ORDER_UNIT_LIST) {
      if (this.data.equippedSkins[u] !== first) return null;
    }
    return first;
  }

  public buyOrEquipStatueModel(model: StatueModelId): boolean {
    const targetTex: StatueTextureId = isStatueComboAllowed(
      model,
      this.data.equippedStatueTexture
    )
      ? this.data.equippedStatueTexture
      : 'classic';

    if (this.data.ownedStatueModels.includes(model)) {
      this.data.equippedStatueModel = model;
      this.data.equippedStatueTexture = targetTex;
      this.notify();
      return true;
    }

    const cost = getStatueSkinPrice(model, targetTex);
    if (!this.spendGems(cost)) return false;
    this.data.ownedStatueModels.push(model);
    this.data.equippedStatueModel = model;
    this.data.equippedStatueTexture = targetTex;
    this.checkAchievements();
    this.notify();
    return true;
  }

  public buyOrEquipStatueTexture(tex: StatueTextureId): boolean {
    // Official SW:L rule: Classic Order statue can only equip Classic stone texture
    if (!isStatueComboAllowed(this.data.equippedStatueModel, tex)) {
      return false;
    }

    if (this.data.ownedStatueTextures.includes(tex)) {
      this.data.equippedStatueTexture = tex;
      this.notify();
      return true;
    }

    const cost =
      this.data.equippedStatueModel === 'king' && tex === 'golden'
        ? getStatueSkinPrice('king', 'golden')
        : STATUE_TEXTURES[tex]?.cost ?? 0;
    if (!this.spendGems(cost)) return false;
    this.data.ownedStatueTextures.push(tex);
    this.data.equippedStatueTexture = tex;
    this.checkAchievements();
    this.notify();
    return true;
  }

  public buySpell(spell: SpellId, count = 1): boolean {
    const qty = Math.max(1, Math.floor(count));
    const totalCost = (SPELLS[spell]?.cost ?? 0) * qty;
    if (!this.spendGems(totalCost)) return false;
    this.data.spellInventory[spell] = (this.data.spellInventory[spell] || 0) + qty;
    this.notify();
    return true;
  }

  public consumeSpell(spell: SpellId): boolean {
    if ((this.data.spellInventory[spell] || 0) > 0) {
      this.data.spellInventory[spell] -= 1;
      this.notify();
      return true;
    }
    const cost = SPELLS[spell]?.cost ?? 0;
    if (!this.spendGems(cost)) return false;
    this.notify();
    return true;
  }

  public canClaimDailyReward(): boolean {
    const today = new Date().toISOString().slice(0, 10);
    return this.data.lastDailyClaimDate !== today;
  }

  public claimDailyReward(
    day?: number
  ): { day: number; gems: number; spell: SpellId; count: number } | null {
    if (!this.canClaimDailyReward()) return null;
    const today = new Date().toISOString().slice(0, 10);
    if (!Array.isArray(this.data.claimedDailyRewards)) {
      this.data.claimedDailyRewards = [];
    }

    let reward: (typeof DAILY_REWARDS)[number] | undefined;
    if (day !== undefined) {
      if (this.data.claimedDailyRewards.includes(day)) return null;
      reward = DAILY_REWARDS.find((r) => r.day === day);
      if (!reward) return null;
    } else {
      const idx = this.data.dailyRewardStreak % DAILY_REWARDS.length;
      reward = DAILY_REWARDS[idx];
      if (idx === 0) {
        this.data.claimedDailyRewards = [];
      }
    }

    this.addGems(reward.gems);
    this.data.spellInventory[reward.spell] =
      (this.data.spellInventory[reward.spell] || 0) + reward.count;
    if (!this.data.claimedDailyRewards.includes(reward.day)) {
      this.data.claimedDailyRewards.push(reward.day);
    }
    if (this.data.claimedDailyRewards.length >= DAILY_REWARDS.length) {
      this.data.claimedDailyRewards = [];
    }
    this.data.dailyRewardStreak += 1;
    this.data.lastDailyClaimDate = today;
    this.notify();
    return reward;
  }

  public openChest(tier: ChestTier = 'star'): ChestOpenResult | null {
    if (tier === 'star') {
      if (this.data.chestsAvailable <= 0) return null;
      this.data.chestsAvailable -= 1;
    } else {
      const cost = CHEST_COSTS[tier];
      if (!this.spendGems(cost)) return null;
    }

    let gems = 120 + Math.floor(Math.random() * 180);
    let spellPool: SpellId[] = SPELL_LIST;
    let spellCount = 1;
    let skinChance = 0.35;

    if (tier === 'classic') {
      gems = 150 + Math.floor(Math.random() * 170);
      spellPool = SPELL_LIST.filter((s) => SPELLS[s].cost <= 300);
      spellCount = 2;
      skinChance = 0.4;
    } else if (tier === 'gold') {
      gems = 300 + Math.floor(Math.random() * 300);
      spellPool = SPELL_LIST.filter((s) => SPELLS[s].cost >= 100);
      spellCount = 2;
      skinChance = 0.65;
    } else if (tier === 'crystal') {
      gems = 600 + Math.floor(Math.random() * 600);
      spellPool = SPELL_LIST.filter((s) => SPELLS[s].cost >= 250);
      spellCount = 3;
      skinChance = 1.0;
    } else {
      const picked = SPELL_LIST[Math.floor(Math.random() * SPELL_LIST.length)];
      spellCount = SPELLS[picked].cost >= 400 ? 1 : 2;
      spellPool = [picked];
    }

    const spell = spellPool[Math.floor(Math.random() * spellPool.length)] || 'miner_hustle';
    this.data.spellInventory[spell] = (this.data.spellInventory[spell] || 0) + spellCount;

    let unlockedSkin: { unit: OrderUnitType; skin: SkinId } | undefined;
    if (Math.random() < skinChance) {
      const candidates: Array<{ unit: OrderUnitType; skin: SkinId }> = [];
      for (const u of ORDER_UNIT_LIST) {
        for (const s of SKIN_LIST) {
          if (!this.data.ownedSkins[u].includes(s)) {
            candidates.push({ unit: u, skin: s });
          }
        }
      }
      if (candidates.length > 0) {
        unlockedSkin = candidates[Math.floor(Math.random() * candidates.length)];
        this.data.ownedSkins[unlockedSkin.unit].push(unlockedSkin.skin);
      } else if (tier === 'crystal') {
        gems += 500;
      }
    }

    this.addGems(gems);
    this.checkAchievements();
    this.notify();
    return { tier, gems, spell, spellCount, unlockedSkin };
  }

  public startNewEndlessRun(difficulty: Difficulty): void {
    const trueMaxStatueHp = computeStatueMaxHp(
      0,
      this.data.equippedStatueTexture,
      1600
    );
    this.data.endlessSave = {
      active: true,
      difficulty,
      night: 1,
      gold: 500,
      statueHp: trueMaxStatueHp,
      barricadeLevel: 0,
      barricadeHp: 0,
      barricadeActiveTonight: false,
      nightsSurvived: 0,
      endlessKills: 0,
      upgradePoints: 0,
      upgrades: createDefaultUpgrades(),
      // Official SW:L Endless Deads starter squad: 1 Miner, 1 Swordwrath, 1 Archidon, 1 Spearton (Atreyos)
      survivingArmy: [
        { type: 'miner', hpRatio: 1 },
        { type: 'swordwrath', hpRatio: 1 },
        { type: 'archidon', hpRatio: 1 },
        { type: 'spearton', hpRatio: 1 },
      ],
      blessings: [],
      pendingBlessingChoices: [],
      heroicStandUsed: false,
      veteranRank: 0,
      silverCoatingTonight: false,
      griffonTonight: false,
      fieldSpellBoughtTonight: false,
    };
    this.notify();
  }

  public pickEndlessBlessing(blessingId: EndlessBlessingId): boolean {
    const es = this.data.endlessSave;
    if (!es.active || !es.pendingBlessingChoices?.includes(blessingId)) {
      return false;
    }
    if (!ENDLESS_BLESSINGS[blessingId]) return false;
    if (!es.blessings) es.blessings = [];
    es.blessings.push(blessingId);
    es.pendingBlessingChoices = [];
    if (blessingId === 'iron_bastion') {
      const newMax = this.getEndlessStatueMaxHp();
      es.statueHp = Math.min(newMax, es.statueHp + 250);
    } else if (blessingId === 'eternal_dawn') {
      const newMax = this.getEndlessStatueMaxHp();
      es.statueHp = Math.min(newMax, es.statueHp + 300);
    } else if (blessingId === 'rally_cry') {
      es.gold += 150;
    }
    this.notify();
    return true;
  }

  /**
   * Endless Deads War Camp between-nights contracts: spend surplus Gold or Upgrade Points
   * on emergency repair, Silver Coating, infinite Veteran Rank, Golden Guards, Griffon ally, or spells.
   */
  public buyEndlessCampContract(contractId: EndlessCampContractId): { ok: boolean; rewardSpell?: SpellId } {
    const es = this.data.endlessSave;
    const cfg = ENDLESS_CAMP_CONTRACTS[contractId];
    if (!es.active || !cfg) return { ok: false };
    if (cfg.minNight && es.night < cfg.minNight) return { ok: false };

    const maxHp = this.getEndlessStatueMaxHp();
    if (contractId === 'repair_statue' && es.statueHp >= maxHp) return { ok: false };
    if (contractId === 'silver_coating' && es.silverCoatingTonight) return { ok: false };
    if (contractId === 'summon_griffon' && es.griffonTonight) return { ok: false };
    if (contractId === 'field_spell' && es.fieldSpellBoughtTonight) return { ok: false };

    if (cfg.currency === 'gold') {
      if (es.gold < cfg.cost) return { ok: false };
      es.gold -= cfg.cost;
    } else {
      if (es.upgradePoints < cfg.cost) return { ok: false };
      es.upgradePoints -= cfg.cost;
    }

    let rewardSpell: SpellId | undefined;
    switch (contractId) {
      case 'repair_statue':
        es.statueHp = Math.min(maxHp, Math.round(es.statueHp + maxHp * 0.3));
        break;
      case 'silver_coating':
        es.silverCoatingTonight = true;
        break;
      case 'veteran_drill':
        es.veteranRank = (es.veteranRank || 0) + 1;
        break;
      case 'hire_golden':
        es.survivingArmy.push({ type: 'golden_spearton', hpRatio: 1, skin: 'classic', isSummonedSpell: false });
        break;
      case 'summon_griffon':
        es.griffonTonight = true;
        break;
      case 'field_spell': {
        es.fieldSpellBoughtTonight = true;
        const pool: SpellId[] = ['lightning_storm', 'heal_all', 'swordwrath_rage'];
        rewardSpell = pool[Math.floor(Math.random() * pool.length)];
        this.data.spellInventory[rewardSpell] = (this.data.spellInventory[rewardSpell] || 0) + 1;
        break;
      }
    }
    this.notify();
    return { ok: true, rewardSpell };
  }

  /**
   * Official SW:L Endless Deads single-night Barricade purchase:
   * Costs 1 Upgrade Point -> activates single-night Barricade + grants +500 Gold + full heals Statue & surviving army!
   */
  public buyBarricadeTonight(): boolean {
    const es = this.data.endlessSave;
    if (!es.active || es.upgradePoints <= 0 || es.barricadeActiveTonight) {
      return false;
    }
    es.upgradePoints -= 1;
    es.barricadeActiveTonight = true;
    es.barricadeLevel = 2;
    es.barricadeHp = 2000;
    es.gold += 500;
    es.statueHp = this.getEndlessStatueMaxHp();
    es.survivingArmy = es.survivingArmy.map((entry) => ({
      ...entry,
      hpRatio: 1,
    }));
    this.notify();
    return true;
  }

  /** @deprecated Alias for `buyBarricadeTonight()` kept for backward compatibility. */
  public upgradeEndlessBarricade(): boolean {
    return this.buyBarricadeTonight();
  }

  public claimBonusFirstClearReward(stageId: string): string | null {
    const stage = getStageById(stageId);
    const reward = stage?.firstClearReward;
    if (!reward) return null;

    if (!Array.isArray(this.data.firstClearClaimed)) {
      this.data.firstClearClaimed = [];
    }
    if (this.data.firstClearClaimed.includes(stageId)) {
      return null;
    }

    this.data.firstClearClaimed.push(stageId);

    if (reward.type === 'skin' && reward.unitType) {
      const unit = reward.unitType as OrderUnitType;
      const skinId = reward.id as SkinId;
      if (this.data.ownedSkins[unit] && !this.data.ownedSkins[unit].includes(skinId)) {
        this.data.ownedSkins[unit].push(skinId);
      }
    } else if (reward.type === 'spell') {
      const spellId = reward.id as SpellId;
      this.data.spellInventory[spellId] = (this.data.spellInventory[spellId] || 0) + 1;
    } else if (reward.type === 'chest') {
      this.data.chestsAvailable += 1;
    }

    const label = this.data.language === 'zh-TW' ? reward.labelZh : reward.labelEn;
    this.lastFirstClearReward = reward;
    this.lastFirstClearRewardText = label;
    return label;
  }

  public isAvatarUnlocked(avatar: TournamentAvatarId): boolean {
    const totalCrowns =
      this.data.crownsWon.normal +
      this.data.crownsWon.hard +
      this.data.crownsWon.insane;
    const cfg = TOURNAMENT_AVATARS.find((a) => a.id === avatar);
    if (!cfg) return true;
    return this.data.unlockedAvatars.includes(avatar) || totalCrowns >= cfg.unlockCrowns;
  }

  public unlockTournamentAvatar(avatar: TournamentAvatarId): boolean {
    if (this.data.unlockedAvatars.includes(avatar)) return true;
    const cfg = TOURNAMENT_AVATARS.find((a) => a.id === avatar);
    const cost = cfg?.unlockGemCost ?? 0;
    if (!this.spendGems(cost)) return false;
    this.data.unlockedAvatars.push(avatar);
    this.notify();
    return true;
  }

  public clearTournamentOutcomeModal(): void {
    this.data.tournamentState.justWonCrown = null;
    this.data.tournamentState.eliminated = false;
    this.notify();
  }

  public startNewTournament(
    difficulty: Difficulty,
    avatar: TournamentAvatarId = 'miner'
  ): void {
    const pool = TOURNAMENT_CONTESTANTS.filter(
      (c) => !c.insaneOnly || difficulty === 'insane'
    );
    const shuffle = <T>(arr: T[]): T[] => [...arr].sort(() => Math.random() - 0.5);

    const earlyPool = shuffle(pool.filter((c) => c.stars <= 4));
    const midPool = shuffle(pool.filter((c) => c.stars >= 5 && c.stars <= 7));
    const topPool = shuffle(pool.filter((c) => c.stars >= 8));

    // Seed 15 AI participants in official escalating bracket order (Player faces 1-4★ in R16, escalates to 10★ Finalist!)
    const picked: string[] = [];
    const takeFrom = (src: typeof pool, count: number) => {
      for (const c of src) {
        if (picked.length >= 15 || count <= 0) break;
        if (!picked.includes(c.id)) {
          picked.push(c.id);
          count--;
        }
      }
    };
    takeFrom(earlyPool, 5);
    takeFrom(midPool, 5);
    takeFrom(topPool, 5);
    takeFrom(shuffle(pool), 15 - picked.length);

    // Guarantee Hacker.exe (Insane) or Cyrus / Ruthless / CrazyJay (Normal/Hard) as the opposite-half top seed!
    const topBossId =
      difficulty === 'insane'
        ? 'hacker_exe'
        : Math.random() < 0.5
        ? 'cyrus'
        : 'ruthless';
    if (!picked.includes(topBossId)) {
      picked[14] = topBossId;
    } else {
      const idx = picked.indexOf(topBossId);
      const tmp = picked[14];
      picked[14] = topBossId;
      picked[idx] = tmp;
    }

    const allParticipants = ['player', ...picked.slice(0, 15)];
    const r1: TournamentBracketMatch[] = [];
    for (let i = 0; i < 16; i += 2) {
      r1.push({ p1: allParticipants[i], p2: allParticipants[i + 1] });
    }

    // Official SW:L rule: 4 DISTINCT match modes picked from the 5 official modes without repeats!
    const allFiveModes: TournamentMatchType[] = [
      'classic',
      'barricades',
      'gold_rush',
      'deathmatch',
      'super_deathmatch',
    ];
    const matchTypes = shuffle(allFiveModes).slice(0, 4);
    const startPoints = TOURNAMENT_MATCH_TYPES[matchTypes[0]].upgradePoints;

    this.data.tournamentState = {
      active: true,
      difficulty,
      avatar,
      round: 0,
      matchTypes,
      contestants: allParticipants,
      rounds: [r1],
      upgrades: createDefaultUpgrades(),
      upgradePoints: startPoints,
      eliminated: false,
      justWonCrown: null,
    };
    this.notify();
  }

  public getCurrentTournamentOpponent(): string | null {
    const ts = this.data.tournamentState;
    if (!ts.active) return null;
    const currentRound = ts.rounds[ts.round];
    if (!currentRound) return null;
    const match = currentRound.find((m) => m.p1 === 'player' || m.p2 === 'player');
    if (!match) return null;
    return match.p1 === 'player' ? match.p2 : match.p1;
  }

  public recordBattleResult(result: BattleResult): string[] {
    this.lastFirstClearReward = null;
    this.lastFirstClearRewardText = null;

    this.data.totalKills += result.kills;
    this.data.totalHeadshots += result.headshots;
    this.data.totalGoldMined += result.goldMined;

    if (result.victory) {
      this.addGems(result.gemsEarned);
      this.data.stars += result.starsEarned;
      while (this.data.stars >= 5) {
        this.data.stars -= 5;
        this.data.chestsAvailable += 1;
      }
    }

    if (result.mode === 'campaign' && result.victory && result.stageId) {
      const slot = this.activeSlot;
      const firstTime = !slot.completedStages.includes(result.stageId);
      if (firstTime) {
        slot.completedStages.push(result.stageId);
        slot.upgradePoints += result.upgradePointsEarned;
        slot.starsEarned += result.starsEarned;
      } else {
        slot.starsEarned += 1;
      }
      if (result.unlockedUnit && !slot.unlockedUnits.includes(result.unlockedUnit)) {
        slot.unlockedUnits.push(result.unlockedUnit);
      }
      const rewardText = this.claimBonusFirstClearReward(result.stageId);
      if (rewardText) {
        result.unlockedRewardLabel = rewardText;
      }
      slot.lastPlayed = Date.now();
    }

    if (result.mode === 'endless_deads') {
      const es = this.data.endlessSave;
      const trueMaxStatueHp = this.getEndlessStatueMaxHp();

      // Track Endless Deads kills separately from global totalKills
      es.endlessKills = (es.endlessKills || 0) + result.kills;
      this.data.endlessKills = (this.data.endlessKills || 0) + result.kills;

      // Single-night barricade & War Camp buffs are consumed after the night concludes
      es.barricadeActiveTonight = false;
      es.barricadeLevel = 0;
      es.barricadeHp = 0;
      es.silverCoatingTonight = false;
      es.griffonTonight = false;
      es.fieldSpellBoughtTonight = false;

      if (result.victory) {
        const survivedNight = es.night;
        es.nightsSurvived = Math.max(es.nightsSurvived || 0, survivedNight);
        if (survivedNight > this.data.endlessBestNight[es.difficulty]) {
          this.data.endlessBestNight[es.difficulty] = survivedNight;
        }
        if (result.endlessHeroicStandUsed) {
          es.heroicStandUsed = true;
        }
        if (result.bonusChestsEarned && result.bonusChestsEarned > 0) {
          this.data.chestsAvailable = (this.data.chestsAvailable || 0) + result.bonusChestsEarned;
        }
        // Offer 3-choice Dawn Blessing after every even night and every Blood Moon (5th) night!
        if (survivedNight % 2 === 0 || survivedNight % 5 === 0) {
          es.pendingBlessingChoices = rollBlessingChoices(es.blessings, 3);
        }
        es.night += 1;
        es.upgradePoints += result.upgradePointsEarned ?? 2;
        es.gold = Math.max(0, result.remainingGold ?? es.gold);
        // Official SW:L: exact remaining Statue HP preserved (no free +220 auto-heal or 2600 clamp!)
        es.statueHp = Math.max(
          1,
          Math.min(trueMaxStatueHp, result.remainingStatueHp ?? es.statueHp)
        );
        if (result.survivingArmy) {
          es.survivingArmy = result.survivingArmy;
        }
      } else {
        const survived = Math.max(0, es.night - 1);
        es.nightsSurvived = survived;
        if (survived > this.data.endlessBestNight[es.difficulty]) {
          this.data.endlessBestNight[es.difficulty] = survived;
        }
        es.active = false;
      }
    }

    if (result.mode === 'tournament') {
      const ts = this.data.tournamentState;
      if (ts.active) {
        const currentMatches = ts.rounds[ts.round];
        if (result.victory && currentMatches) {
          // Resolve player's match and simulate other AI bracket matches weighted by official star ratings!
          const nextRoundParticipants: string[] = [];
          for (const m of currentMatches) {
            if (m.p1 === 'player' || m.p2 === 'player') {
              m.winner = 'player';
            } else {
              const s1 = getContestantById(m.p1).stars;
              const s2 = getContestantById(m.p2).stars;
              const p1Chance = (s1 + 2) / (s1 + s2 + 4);
              m.winner = Math.random() < p1Chance ? m.p1 : m.p2;
            }
            nextRoundParticipants.push(m.winner);
          }

          if (nextRoundParticipants.length === 1) {
            // WON THE CROWN OF INAMORTA!
            this.data.crownsWon[ts.difficulty] += 1;
            this.addGems(500);
            this.data.chestsAvailable += 1;
            // Unlock next Avatar automatically based on total crowns won!
            const totalCrowns =
              this.data.crownsWon.normal +
              this.data.crownsWon.hard +
              this.data.crownsWon.insane;
            for (const av of TOURNAMENT_AVATARS) {
              if (
                totalCrowns >= av.unlockCrowns &&
                !this.data.unlockedAvatars.includes(av.id)
              ) {
                this.data.unlockedAvatars.push(av.id);
              }
            }
            ts.active = false;
            ts.eliminated = false;
            ts.justWonCrown = ts.difficulty;
          } else {
            const nextMatches: TournamentBracketMatch[] = [];
            for (let i = 0; i < nextRoundParticipants.length; i += 2) {
              nextMatches.push({
                p1: nextRoundParticipants[i],
                p2: nextRoundParticipants[i + 1],
              });
            }
            ts.rounds.push(nextMatches);
            ts.round += 1;
            // EXACT OFFICIAL SW:L RULE: Upgrades RESET to 0 before every Tournament match
            // and receive the next match rule set's exact budget (15 or 25 points)!
            const nextType = ts.matchTypes[ts.round] || 'classic';
            ts.upgrades = createDefaultUpgrades();
            ts.upgradePoints = TOURNAMENT_MATCH_TYPES[nextType].upgradePoints;
          }
        } else {
          // Eliminated from tournament!
          ts.active = false;
          ts.eliminated = true;
          ts.justWonCrown = null;
        }
      }
    }

    if (result.mode === 'weekly' && result.victory && result.weeklyId) {
      if (!this.data.completedWeeklyMissions.includes(result.weeklyId)) {
        this.data.completedWeeklyMissions.push(result.weeklyId);
      }
    }

    const newlyUnlocked = this.checkAchievements();
    this.notify();
    return newlyUnlocked;
  }

  public checkAchievements(): string[] {
    const newly: string[] = [];
    const unlock = (id: string) => {
      if (!this.data.unlockedAchievements.includes(id)) {
        this.data.unlockedAchievements.push(id);
        const cfg = ACHIEVEMENTS.find((a) => a.id === id);
        if (cfg) this.addGems(cfg.rewardGems);
        newly.push(id);
      }
    };

    const anyCompletedStage = this.data.campaignSlots.some(
      (s) => s.completedStages.length > 0
    );
    if (anyCompletedStage) unlock('first_victory');

    if (this.data.totalHeadshots >= 25) unlock('headshot_master');
    if (this.data.totalGoldMined >= 20000) unlock('gold_tycoon');

    const all12Done = this.data.campaignSlots.some((s) =>
      CAMPAIGN_STAGES.every((st) => s.completedStages.includes(st.id))
    );
    if (all12Done) unlock('conqueror');

    const bestNight = Math.max(
      this.data.endlessBestNight.normal,
      this.data.endlessBestNight.hard,
      this.data.endlessBestNight.insane
    );
    if (bestNight >= 5) unlock('dead_survivor_5');
    if (bestNight >= 10) unlock('dead_survivor_10');

    const totalCrowns =
      this.data.crownsWon.normal +
      this.data.crownsWon.hard +
      this.data.crownsWon.insane;
    if (totalCrowns >= 1) unlock('crown_champion');

    let skinsCount = 0;
    for (const u of ORDER_UNIT_LIST) {
      skinsCount += Math.max(0, this.data.ownedSkins[u].length - 1);
    }
    skinsCount += Math.max(0, this.data.ownedStatueModels.length - 1);
    skinsCount += Math.max(0, this.data.ownedStatueTextures.length - 1);
    if (skinsCount >= 6) unlock('skin_collector');

    if (this.data.totalKills >= 300) unlock('slayer_500');

    return newly;
  }
}

export const saveManager = new SaveManager();
