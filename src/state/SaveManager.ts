import {
  ArmoryUpgrades,
  BattleResult,
  CampaignSaveSlot,
  Difficulty,
  EndlessDeadsSave,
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
} from '../types/game';
import { createDefaultUpgrades, ORDER_UNIT_LIST } from '../data/units';
import { SKIN_LIST, SKINS, STATUE_MODELS, STATUE_TEXTURES } from '../data/skins';
import { SPELL_LIST, SPELLS } from '../data/spells';
import {
  getContestantById,
  TOURNAMENT_AVATARS,
  TOURNAMENT_CONTESTANTS,
  TOURNAMENT_MATCH_TYPES,
} from '../data/tournament';
import { ACHIEVEMENTS, DAILY_REWARDS } from '../data/missions';
import { CAMPAIGN_STAGES } from '../data/stages';

const STORAGE_KEY = 'wusper_stick_war_legacy_save_v1';

function createEmptyCampaignSlot(slotIndex: number): CampaignSaveSlot {
  return {
    slotIndex,
    created: false,
    difficulty: 'normal',
    completedStages: [],
    unlockedUnits: ['miner'],
    upgradePoints: 2,
    upgrades: createDefaultUpgrades(),
    starsEarned: 0,
    lastPlayed: 0,
  };
}

function createEmptyEndlessSave(): EndlessDeadsSave {
  return {
    active: false,
    difficulty: 'normal',
    night: 1,
    gold: 600,
    statueHp: 1600,
    barricadeLevel: 0,
    barricadeHp: 0,
    upgradePoints: 4,
    upgrades: createDefaultUpgrades(),
    survivingArmy: [],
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

export const INFINITE_GEMS = 999_999_999;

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
    endlessSave: createEmptyEndlessSave(),
    endlessBestNight: { normal: 0, hard: 0, insane: 0 },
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

  private load(): GlobalSaveData {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as Partial<GlobalSaveData>;
      const def = createDefaultSave();
      return {
        ...def,
        ...parsed,
        gems: INFINITE_GEMS,
        ownedSkins: { ...def.ownedSkins, ...(parsed.ownedSkins || {}) },
        equippedSkins: { ...def.equippedSkins, ...(parsed.equippedSkins || {}) },
        spellInventory: { ...def.spellInventory, ...(parsed.spellInventory || {}) },
        campaignSlots:
          parsed.campaignSlots && parsed.campaignSlots.length === 3
            ? parsed.campaignSlots.map((s, idx) => ({ ...createEmptyCampaignSlot(idx), ...s }))
            : def.campaignSlots,
        endlessSave: { ...def.endlessSave, ...(parsed.endlessSave || {}) },
        endlessBestNight: { ...def.endlessBestNight, ...(parsed.endlessBestNight || {}) },
        unlockedAvatars:
          Array.isArray(parsed.unlockedAvatars) && parsed.unlockedAvatars.length >= 2
            ? parsed.unlockedAvatars
            : def.unlockedAvatars,
        tournamentState: (() => {
          const ts = { ...def.tournamentState, ...(parsed.tournamentState || {}) };
          ts.upgrades = { ...createDefaultUpgrades(), ...(ts.upgrades || {}) };
          if (!ts.avatar) ts.avatar = 'miner';
          if (ts.active) {
            const spent = Object.values(ts.upgrades).reduce((a, b) => a + b, 0);
            const matchType = ts.matchTypes?.[ts.round] || 'classic';
            const matchBudget = TOURNAMENT_MATCH_TYPES[matchType]?.upgradePoints ?? 15;
            if (spent + ts.upgradePoints < matchBudget) {
              ts.upgradePoints = matchBudget - spent;
            }
          }
          return ts;
        })(),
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

  public markStorySeen(): void {
    this.data.storySeen = true;
    this.notify();
  }

  public selectOrCreateCampaignSlot(slotIndex: number, difficulty?: Difficulty): void {
    this.data.activeSlotIndex = slotIndex;
    const slot = this.data.campaignSlots[slotIndex];
    if (!slot.created) {
      slot.created = true;
      slot.difficulty = difficulty || 'normal';
      slot.completedStages = [];
      slot.unlockedUnits = ['miner'];
      slot.upgradePoints = 2;
      slot.upgrades = createDefaultUpgrades();
      slot.starsEarned = 0;
    }
    slot.lastPlayed = Date.now();
    this.notify();
  }

  public resetCampaignSlot(slotIndex: number): void {
    this.data.campaignSlots[slotIndex] = createEmptyCampaignSlot(slotIndex);
    this.notify();
  }

  public spendUpgradePoint(target: 'campaign' | 'endless' | 'tournament', key: keyof ArmoryUpgrades): boolean {
    const holder =
      target === 'campaign'
        ? this.activeSlot
        : target === 'endless'
        ? this.data.endlessSave
        : this.data.tournamentState;
    if (holder.upgradePoints <= 0) return false;
    if (holder.upgrades[key] >= 3) return false;
    holder.upgrades[key] += 1;
    holder.upgradePoints -= 1;
    this.notify();
    return true;
  }

  public refundSingleUpgradePoint(target: 'campaign' | 'endless' | 'tournament', key: keyof ArmoryUpgrades): boolean {
    const holder =
      target === 'campaign'
        ? this.activeSlot
        : target === 'endless'
        ? this.data.endlessSave
        : this.data.tournamentState;
    if (holder.upgrades[key] <= 0) return false;
    holder.upgrades[key] -= 1;
    holder.upgradePoints += 1;
    this.notify();
    return true;
  }

  public maxUpgradeTrack(target: 'campaign' | 'endless' | 'tournament', key: keyof ArmoryUpgrades): boolean {
    const holder =
      target === 'campaign'
        ? this.activeSlot
        : target === 'endless'
        ? this.data.endlessSave
        : this.data.tournamentState;
    const need = 3 - holder.upgrades[key];
    if (need <= 0 || holder.upgradePoints <= 0) return false;
    const spend = Math.min(need, holder.upgradePoints);
    holder.upgrades[key] += spend;
    holder.upgradePoints -= spend;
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
    this.notify();
  }

  public buyOrEquipSkin(unit: OrderUnitType, skin: SkinId): boolean {
    const owned = this.data.ownedSkins[unit];
    if (owned.includes(skin)) {
      this.data.equippedSkins[unit] = skin;
      this.notify();
      return true;
    }
    // Infinite Gems mode: always unlock & keep gems infinite!
    this.data.gems = INFINITE_GEMS;
    owned.push(skin);
    this.data.equippedSkins[unit] = skin;
    this.checkAchievements();
    this.notify();
    return true;
  }

  public equipSkinToAllOwned(skin: SkinId): void {
    for (const u of ORDER_UNIT_LIST) {
      if (this.data.ownedSkins[u].includes(skin)) {
        this.data.equippedSkins[u] = skin;
      }
    }
    this.notify();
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
    if (this.data.ownedStatueModels.includes(model)) {
      this.data.equippedStatueModel = model;
      this.notify();
      return true;
    }
    this.data.gems = INFINITE_GEMS;
    this.data.ownedStatueModels.push(model);
    this.data.equippedStatueModel = model;
    this.checkAchievements();
    this.notify();
    return true;
  }

  public buyOrEquipStatueTexture(tex: StatueTextureId): boolean {
    if (this.data.ownedStatueTextures.includes(tex)) {
      this.data.equippedStatueTexture = tex;
      this.notify();
      return true;
    }
    this.data.gems = INFINITE_GEMS;
    this.data.ownedStatueTextures.push(tex);
    this.data.equippedStatueTexture = tex;
    this.checkAchievements();
    this.notify();
    return true;
  }

  public buySpell(spell: SpellId, count = 1): boolean {
    this.data.gems = INFINITE_GEMS;
    this.data.spellInventory[spell] = (this.data.spellInventory[spell] || 0) + count;
    this.notify();
    return true;
  }

  public consumeSpell(spell: SpellId): boolean {
    if ((this.data.spellInventory[spell] || 0) > 0) {
      this.data.spellInventory[spell] -= 1;
      this.notify();
      return true;
    }
    // Infinite Gems: always cast on-the-fly during battle!
    this.data.gems = INFINITE_GEMS;
    this.notify();
    return true;
  }

  public canClaimDailyReward(): boolean {
    const today = new Date().toISOString().slice(0, 10);
    return this.data.lastDailyClaimDate !== today;
  }

  public claimDailyReward(): { day: number; gems: number; spell: SpellId; count: number } | null {
    if (!this.canClaimDailyReward()) return null;
    const today = new Date().toISOString().slice(0, 10);
    const idx = this.data.dailyRewardStreak % DAILY_REWARDS.length;
    const reward = DAILY_REWARDS[idx];
    this.data.gems = INFINITE_GEMS;
    this.data.spellInventory[reward.spell] = (this.data.spellInventory[reward.spell] || 0) + reward.count;
    this.data.dailyRewardStreak += 1;
    this.data.lastDailyClaimDate = today;
    this.notify();
    return reward;
  }

  public openChest(): { gems: number; spell: SpellId; spellCount: number; unlockedSkin?: { unit: OrderUnitType; skin: SkinId } } | null {
    if (this.data.chestsAvailable <= 0) return null;
    this.data.chestsAvailable -= 1;
    const gems = 120 + Math.floor(Math.random() * 180);
    this.data.gems = INFINITE_GEMS;

    const spell = SPELL_LIST[Math.floor(Math.random() * SPELL_LIST.length)];
    const spellCount = SPELLS[spell].cost >= 400 ? 1 : 2;
    this.data.spellInventory[spell] = (this.data.spellInventory[spell] || 0) + spellCount;

    let unlockedSkin: { unit: OrderUnitType; skin: SkinId } | undefined;
    // 35% chance to unlock a random unowned skin!
    if (Math.random() < 0.35) {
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
      }
    }

    this.checkAchievements();
    this.notify();
    return { gems, spell, spellCount, unlockedSkin };
  }

  public startNewEndlessRun(difficulty: Difficulty): void {
    this.data.endlessSave = {
      active: true,
      difficulty,
      night: 1,
      gold: 750,
      statueHp: 2000,
      barricadeLevel: 1,
      barricadeHp: 700,
      upgradePoints: 4,
      upgrades: createDefaultUpgrades(),
      survivingArmy: [
        { type: 'miner', hpRatio: 1 },
        { type: 'miner', hpRatio: 1 },
        { type: 'swordwrath', hpRatio: 1 },
        { type: 'archidon', hpRatio: 1 },
      ],
    };
    this.notify();
  }

  public upgradeEndlessBarricade(): boolean {
    const es = this.data.endlessSave;
    if (es.upgradePoints <= 0) return false;
    if (es.barricadeLevel < 3) {
      es.barricadeLevel += 1;
      es.upgradePoints -= 1;
      es.barricadeHp = [0, 700, 1400, 2400][es.barricadeLevel];
      this.notify();
      return true;
    }
    const maxHp = 2400;
    if (es.barricadeHp < maxHp) {
      es.upgradePoints -= 1;
      es.barricadeHp = maxHp;
      this.notify();
      return true;
    }
    return false;
  }

  public isAvatarUnlocked(avatar: TournamentAvatarId): boolean {
    const totalCrowns = this.data.crownsWon.normal + this.data.crownsWon.hard + this.data.crownsWon.insane;
    const cfg = TOURNAMENT_AVATARS.find((a) => a.id === avatar);
    if (!cfg) return true;
    return this.data.unlockedAvatars.includes(avatar) || totalCrowns >= cfg.unlockCrowns;
  }

  public unlockTournamentAvatar(avatar: TournamentAvatarId): void {
    if (!this.data.unlockedAvatars.includes(avatar)) {
      this.data.unlockedAvatars.push(avatar);
    }
    this.data.gems = INFINITE_GEMS;
    this.notify();
  }

  public clearTournamentOutcomeModal(): void {
    this.data.tournamentState.justWonCrown = null;
    this.data.tournamentState.eliminated = false;
    this.notify();
  }

  public startNewTournament(difficulty: Difficulty, avatar: TournamentAvatarId = 'miner'): void {
    const pool = TOURNAMENT_CONTESTANTS.filter((c) => !c.insaneOnly || difficulty === 'insane');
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

    // Guarantee Hacker.exe (Insane) or Cyrus / Ruthless (Normal/Hard) as the opposite-half top seed!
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
    this.data.totalKills += result.kills;
    this.data.totalHeadshots += result.headshots;
    this.data.totalGoldMined += result.goldMined;

    if (result.victory) {
      this.data.gems = INFINITE_GEMS;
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
      slot.lastPlayed = Date.now();
    }

    if (result.mode === 'endless_deads') {
      const es = this.data.endlessSave;
      if (result.victory) {
        if (es.night > this.data.endlessBestNight[es.difficulty]) {
          this.data.endlessBestNight[es.difficulty] = es.night;
        }
        es.night += 1;
        es.upgradePoints += 2;
        es.gold = Math.max(300, result.remainingGold ?? es.gold);
        es.statueHp = Math.min(2600, (result.remainingStatueHp ?? es.statueHp) + 220);
        es.barricadeHp = Math.max(0, result.remainingBarricadeHp ?? es.barricadeHp);
        if (result.survivingArmy) {
          es.survivingArmy = result.survivingArmy;
        }
      } else {
        if (es.night - 1 > this.data.endlessBestNight[es.difficulty]) {
          this.data.endlessBestNight[es.difficulty] = Math.max(1, es.night - 1);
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
            this.data.gems = INFINITE_GEMS;
            this.data.chestsAvailable += 1;
            // Unlock next Avatar automatically based on total crowns won!
            const totalCrowns =
              this.data.crownsWon.normal + this.data.crownsWon.hard + this.data.crownsWon.insane;
            for (const av of TOURNAMENT_AVATARS) {
              if (totalCrowns >= av.unlockCrowns && !this.data.unlockedAvatars.includes(av.id)) {
                this.data.unlockedAvatars.push(av.id);
              }
            }
            ts.active = false;
            ts.eliminated = false;
            ts.justWonCrown = ts.difficulty;
          } else {
            const nextMatches: TournamentBracketMatch[] = [];
            for (let i = 0; i < nextRoundParticipants.length; i += 2) {
              nextMatches.push({ p1: nextRoundParticipants[i], p2: nextRoundParticipants[i + 1] });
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
        if (cfg) this.data.gems += cfg.rewardGems;
        newly.push(id);
      }
    };

    const anyCompletedStage = this.data.campaignSlots.some((s) => s.completedStages.length > 0);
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
      this.data.crownsWon.normal + this.data.crownsWon.hard + this.data.crownsWon.insane;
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
