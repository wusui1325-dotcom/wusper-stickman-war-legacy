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
  TournamentBracketMatch,
  TournamentMatchType,
  TournamentState,
} from '../types/game';
import { createDefaultUpgrades, ORDER_UNIT_LIST } from '../data/units';
import { SKIN_LIST, SKINS, STATUE_MODELS, STATUE_TEXTURES } from '../data/skins';
import { SPELL_LIST, SPELLS } from '../data/spells';
import { TOURNAMENT_CONTESTANTS, TOURNAMENT_MATCH_TYPES } from '../data/tournament';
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
    round: 0,
    matchTypes: ['classic', 'barricades', 'gold_rush', 'deathmatch'],
    contestants: [],
    rounds: [],
    upgrades: createDefaultUpgrades(),
    upgradePoints: 15,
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
    gems: 500, // Generous starting gems so player can try skins/spells immediately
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
        ownedSkins: { ...def.ownedSkins, ...(parsed.ownedSkins || {}) },
        equippedSkins: { ...def.equippedSkins, ...(parsed.equippedSkins || {}) },
        spellInventory: { ...def.spellInventory, ...(parsed.spellInventory || {}) },
        campaignSlots:
          parsed.campaignSlots && parsed.campaignSlots.length === 3
            ? parsed.campaignSlots.map((s, idx) => ({ ...createEmptyCampaignSlot(idx), ...s }))
            : def.campaignSlots,
        endlessSave: { ...def.endlessSave, ...(parsed.endlessSave || {}) },
        endlessBestNight: { ...def.endlessBestNight, ...(parsed.endlessBestNight || {}) },
        tournamentState: (() => {
          const ts = { ...def.tournamentState, ...(parsed.tournamentState || {}) };
          ts.upgrades = { ...createDefaultUpgrades(), ...(ts.upgrades || {}) };
          if (ts.active) {
            const spent = Object.values(ts.upgrades).reduce((a, b) => a + b, 0);
            const matchType = ts.matchTypes?.[ts.round] || 'classic';
            const matchBudget = TOURNAMENT_MATCH_TYPES[matchType]?.upgradePoints ?? 15;
            const minBudget = Math.max(matchBudget, 15 + Math.max(0, ts.round) * 3);
            if (spent + ts.upgradePoints < minBudget) {
              ts.upgradePoints = minBudget - spent;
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
    const cost = SKINS[skin].cost;
    if (this.data.gems < cost) return false;
    this.data.gems -= cost;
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
    const cost = STATUE_MODELS[model].cost;
    if (this.data.gems < cost) return false;
    this.data.gems -= cost;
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
    const cost = STATUE_TEXTURES[tex].cost;
    if (this.data.gems < cost) return false;
    this.data.gems -= cost;
    this.data.ownedStatueTextures.push(tex);
    this.data.equippedStatueTexture = tex;
    this.checkAchievements();
    this.notify();
    return true;
  }

  public buySpell(spell: SpellId, count = 1): boolean {
    const cost = SPELLS[spell].cost * count;
    if (this.data.gems < cost) return false;
    this.data.gems -= cost;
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
    // Allow buying on-the-fly during battle if player has gems (exact SW:L mechanic!)
    const cost = SPELLS[spell].cost;
    if (this.data.gems >= cost) {
      this.data.gems -= cost;
      this.notify();
      return true;
    }
    return false;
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
    this.data.gems += reward.gems;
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
    this.data.gems += gems;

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

  public startNewTournament(difficulty: Difficulty): void {
    const pool = TOURNAMENT_CONTESTANTS.filter((c) => !c.insaneOnly || difficulty === 'insane');
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    let selected = shuffled.slice(0, 15).map((c) => c.id);
    // Guarantee Cyrus or Hacker.exe in the opposite bracket half on Insane!
    if (difficulty === 'insane' && !selected.includes('hacker_exe')) {
      selected[14] = 'hacker_exe';
    } else if (!selected.includes('cyrus')) {
      selected[14] = 'cyrus';
    }

    const allParticipants = ['player', ...selected];
    const r1: TournamentBracketMatch[] = [];
    for (let i = 0; i < 16; i += 2) {
      r1.push({ p1: allParticipants[i], p2: allParticipants[i + 1] });
    }

    const typesPool: TournamentMatchType[] = [
      'classic',
      'barricades',
      'gold_rush',
      'deathmatch',
      'super_deathmatch',
    ];
    const matchTypes: TournamentMatchType[] = [
      'classic',
      typesPool[1 + Math.floor(Math.random() * 2)],
      typesPool[2 + Math.floor(Math.random() * 2)],
      typesPool[3 + Math.floor(Math.random() * 2)],
    ];

    const startPoints = TOURNAMENT_MATCH_TYPES[matchTypes[0]].upgradePoints;

    this.data.tournamentState = {
      active: true,
      difficulty,
      round: 0,
      matchTypes,
      contestants: allParticipants,
      rounds: [r1],
      upgrades: createDefaultUpgrades(),
      upgradePoints: startPoints,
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
      this.data.gems += result.gemsEarned;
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
        // Replay still gives gems!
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
        // Permadeath: record best night and wipe run!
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
          // Resolve player's match and simulate other bracket matches
          const nextRoundParticipants: string[] = [];
          for (const m of currentMatches) {
            if (m.p1 === 'player' || m.p2 === 'player') {
              m.winner = 'player';
            } else {
              m.winner = Math.random() < 0.5 ? m.p1 : m.p2;
            }
            nextRoundParticipants.push(m.winner);
          }

          if (nextRoundParticipants.length === 1) {
            // WON THE CROWN OF INAMORTA!
            this.data.crownsWon[ts.difficulty] += 1;
            this.data.gems += ts.difficulty === 'insane' ? 500 : ts.difficulty === 'hard' ? 350 : 220;
            this.data.chestsAvailable += 1;
            ts.active = false;
          } else {
            const nextMatches: TournamentBracketMatch[] = [];
            for (let i = 0; i < nextRoundParticipants.length; i += 2) {
              nextMatches.push({ p1: nextRoundParticipants[i], p2: nextRoundParticipants[i + 1] });
            }
            ts.rounds.push(nextMatches);
            ts.round += 1;
            const nextType = ts.matchTypes[ts.round] || 'classic';
            const roundBonus = ts.round >= 3 ? 4 : 3;
            ts.upgradePoints += roundBonus;
            const desiredPoints = TOURNAMENT_MATCH_TYPES[nextType].upgradePoints;
            let spent = 0;
            for (const k of Object.keys(ts.upgrades) as Array<keyof ArmoryUpgrades>) {
              spent += ts.upgrades[k];
            }
            if (spent + ts.upgradePoints < desiredPoints) {
              ts.upgradePoints = desiredPoints - spent;
            }
          }
        } else {
          // Eliminated from tournament
          ts.active = false;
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
