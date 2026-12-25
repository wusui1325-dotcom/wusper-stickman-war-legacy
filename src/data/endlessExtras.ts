import { LocalizedText } from '../types/game';

export type EndlessMutatorId =
  | 'calm'
  | 'blood_rain'
  | 'toxic_fog'
  | 'thunder_storm'
  | 'eclipse_frenzy'
  | 'flesh_tide'
  | 'necrotic_frost'
  | 'blood_moon_apex';

export interface EndlessMutatorConfig {
  id: EndlessMutatorId;
  icon: string;
  accent: string;
  skyTint: string;
  name: LocalizedText;
  riskText: LocalizedText;
  rewardText: LocalizedText;
}

export const ENDLESS_MUTATORS: Record<EndlessMutatorId, EndlessMutatorConfig> = {
  calm: {
    id: 'calm',
    icon: '🌙',
    accent: '#9cc8ff',
    skyTint: 'rgba(20, 40, 70, 0)',
    name: { 'zh-TW': '靜謐初夜', en: 'Silent First Night' },
    riskText: { 'zh-TW': '無額外暗夜異象', en: 'No active night hazard' },
    rewardText: { 'zh-TW': '擊殺有機會掉落補給', en: 'Combo drops enabled' },
  },
  blood_rain: {
    id: 'blood_rain',
    icon: '🩸',
    accent: '#ff5266',
    skyTint: 'rgba(130, 14, 30, 0.22)',
    name: { 'zh-TW': '血雨侵襲', en: 'Blood Rain' },
    riskText: { 'zh-TW': '殭屍移速 +12%', en: 'Zombies +12% speed' },
    rewardText: { 'zh-TW': '我方近戰命中吸血 +15%', en: 'Allies +15% melee lifesteal' },
  },
  toxic_fog: {
    id: 'toxic_fog',
    icon: '☣️',
    accent: '#82f046',
    skyTint: 'rgba(28, 92, 30, 0.20)',
    name: { 'zh-TW': '瘴氣迷霧', en: 'Toxic Fog' },
    riskText: { 'zh-TW': '毒屍增援與毒霧加劇', en: 'More Toxic Deads' },
    rewardText: { 'zh-TW': '擊殺毒屍有機會掉治療球', en: 'Toxic kills drop Heal Orbs' },
  },
  thunder_storm: {
    id: 'thunder_storm',
    icon: '⚡',
    accent: '#7ce8ff',
    skyTint: 'rgba(22, 58, 96, 0.16)',
    name: { 'zh-TW': '雷暴之夜', en: 'Thunderstorm' },
    riskText: { 'zh-TW': '每 12 秒隨機落雷預警（敵我皆傷）', en: 'Random warning lightning hits all' },
    rewardText: { 'zh-TW': '引誘屍群吃雷暴可大面積清場！', en: 'Lure hordes into bolts!' },
  },
  eclipse_frenzy: {
    id: 'eclipse_frenzy',
    icon: '🌑',
    accent: '#c578ff',
    skyTint: 'rgba(66, 20, 92, 0.24)',
    name: { 'zh-TW': '蝕月狂亂', en: 'Lunar Eclipse' },
    riskText: { 'zh-TW': '殘血殭屍 (<35% HP) 攻速狂暴', en: 'Low-HP zombies frenzy' },
    rewardText: { 'zh-TW': '己方弓箭／城弓傷害 +20%', en: 'Allied arrows +20% dmg' },
  },
  flesh_tide: {
    id: 'flesh_tide',
    icon: '🦴',
    accent: '#ffb35c',
    skyTint: 'rgba(72, 42, 18, 0.18)',
    name: { 'zh-TW': '骨湧狂潮', en: 'Bone Tide' },
    riskText: { 'zh-TW': '屍潮與破土者數量 +15%', en: '+15% Dead & Riser spawns' },
    rewardText: { 'zh-TW': '全夜擊殺賞金 +20%', en: '+20% kill gold bounty' },
  },
  necrotic_frost: {
    id: 'necrotic_frost',
    icon: '❄️',
    accent: '#9ef2ff',
    skyTint: 'rgba(30, 76, 118, 0.22)',
    name: { 'zh-TW': '幽冥寒夜', en: 'Necrotic Frost' },
    riskText: { 'zh-TW': '殭屍附帶微寒，移動略重', en: 'Chilly aura slows skirmishes' },
    rewardText: { 'zh-TW': '緩速／冰凍殭屍死亡碎冰爆傷！', en: 'Chilled deaths shatter AoE!' },
  },
  blood_moon_apex: {
    id: 'blood_moon_apex',
    icon: '🌕',
    accent: '#ff3c3c',
    skyTint: 'rgba(155, 16, 26, 0.28)',
    name: { 'zh-TW': '血月天劫', en: 'Blood Moon Apex' },
    riskText: { 'zh-TW': '菁英首領帶領狂暴屍潮！', en: 'Champion leads apex horde!' },
    rewardText: { 'zh-TW': '破關 +50 鑽、+1 寶箱、+3 點與神恩！', en: '+50 Gems, +1 Chest, +3 Pts & Blessing!' },
  },
};

const ROTATING_MUTATORS: EndlessMutatorId[] = [
  'blood_rain',
  'toxic_fog',
  'thunder_storm',
  'eclipse_frenzy',
  'flesh_tide',
  'necrotic_frost',
];

export function getEndlessNightMutator(night: number): EndlessMutatorId {
  const n = Math.max(1, Math.floor(night));
  if (n === 1) return 'calm';
  if (n % 5 === 0) return 'blood_moon_apex';
  // Deterministic round-robin excluding Night 1 and Blood Moon (5th) nights so all 6 appear evenly
  const nonApexCount = n - 1 - Math.floor((n - 1) / 5);
  return ROTATING_MUTATORS[(nonApexCount - 1) % ROTATING_MUTATORS.length];
}

export type EndlessBlessingId =
  | 'order_valor'
  | 'iron_bastion'
  | 'golden_tithe'
  | 'dawn_archer'
  | 'vampiric_edge'
  | 'frost_runes'
  | 'rally_cry'
  | 'holy_nova'
  | 'spectral_ally'
  | 'thunder_oath'
  | 'sun_piercer'
  | 'executioner'
  | 'war_veterancy'
  | 'solar_battery'
  | 'eternal_dawn';

export interface EndlessBlessingConfig {
  id: EndlessBlessingId;
  icon: string;
  color: string;
  maxStacks: number;
  name: LocalizedText;
  desc: LocalizedText;
}

export const ENDLESS_BLESSINGS: Record<EndlessBlessingId, EndlessBlessingConfig> = {
  order_valor: {
    id: 'order_valor',
    icon: '⚔️',
    color: '#ffcf4d',
    maxStacks: 4,
    name: { 'zh-TW': '秩序戰意', en: 'Order Valor' },
    desc: { 'zh-TW': '所有我方單位攻擊傷害 +12%', en: 'All player units deal +12% DMG' },
  },
  iron_bastion: {
    id: 'iron_bastion',
    icon: '🛡️',
    color: '#7cd4ff',
    maxStacks: 3,
    name: { 'zh-TW': '鋼鐵壁壘', en: 'Iron Bastion' },
    desc: { 'zh-TW': '雕像最大生命 +250 並回復 250，路障耐久 +25%', en: 'Statue Max HP +250 & heal, barricade +25% HP' },
  },
  golden_tithe: {
    id: 'golden_tithe',
    icon: '💰',
    color: '#ffe052',
    maxStacks: 3,
    name: { 'zh-TW': '點金聖稅', en: 'Golden Tithe' },
    desc: { 'zh-TW': '無盡擊殺賞金 +25%，礦工採金速度 +15%', en: '+25% kill bounty & +15% Miner speed' },
  },
  dawn_archer: {
    id: 'dawn_archer',
    icon: '🏹',
    color: '#ffae4a',
    maxStacks: 3,
    name: { 'zh-TW': '破曉神射', en: 'Dawn Archers' },
    desc: { 'zh-TW': '城牆弓箭手攻速 +25%、箭傷 +35%', en: 'Castle Archidons +25% speed & +35% DMG' },
  },
  vampiric_edge: {
    id: 'vampiric_edge',
    icon: '🩸',
    color: '#ff5274',
    maxStacks: 3,
    name: { 'zh-TW': '血刃汲取', en: 'Vampiric Edge' },
    desc: { 'zh-TW': '我方近戰命中額外回復 12% 傷害生命', en: 'Allied melee heals 12% of DMG dealt' },
  },
  frost_runes: {
    id: 'frost_runes',
    icon: '❄️',
    color: '#88f0ff',
    maxStacks: 2,
    name: { 'zh-TW': '寒霜符文', en: 'Frost Runes' },
    desc: { 'zh-TW': '箭矢與法師衝擊有 28% 機率緩速殭屍', en: 'Arrows & blasts have 28% slow chance' },
  },
  rally_cry: {
    id: 'rally_cry',
    icon: '📯',
    color: '#6eff9d',
    maxStacks: 3,
    name: { 'zh-TW': '破陣鼓聲', en: 'Rally Cry' },
    desc: { 'zh-TW': '每夜額外 +200 開場黃金、訓練速度 +25%', en: '+200 starting gold & +25% train speed' },
  },
  holy_nova: {
    id: 'holy_nova',
    icon: '✨',
    color: '#fff08a',
    maxStacks: 2,
    name: { 'zh-TW': '聖光爆裂', en: 'Holy Nova' },
    desc: { 'zh-TW': '每累積 15 殺，雕像釋放金色聖光震退敵群', en: 'Every 15 kills, statue unleashes Holy Nova' },
  },
  spectral_ally: {
    id: 'spectral_ally',
    icon: '👑',
    color: '#ffd95a',
    maxStacks: 3,
    name: { 'zh-TW': '英靈守護', en: 'Golden Guard' },
    desc: { 'zh-TW': '每夜免費派出 1 名黃金長矛手（疊加改派黃金弓手）', en: 'Spawns free Golden Spearton/Archidon guard' },
  },
  thunder_oath: {
    id: 'thunder_oath',
    icon: '⚡',
    color: '#76e4ff',
    maxStacks: 2,
    name: { 'zh-TW': '雷霆誓約', en: 'Thunder Oath' },
    desc: { 'zh-TW': '每 10 秒自動天雷轟擊場上最強殭屍（140 傷）', en: 'Every 10s, lightning smites strongest foe' },
  },
  sun_piercer: {
    id: 'sun_piercer',
    icon: '🌟',
    color: '#ffd366',
    maxStacks: 3,
    name: { 'zh-TW': '破甲曜矢', en: 'Sun Piercer' },
    desc: { 'zh-TW': '攻擊附加目標最大生命 2.5% 真實傷害，專剋後期重甲巨屍', en: '+2.5% target Max HP true bonus DMG vs late giants' },
  },
  executioner: {
    id: 'executioner',
    icon: '💀',
    color: '#ff6b6b',
    maxStacks: 2,
    name: { 'zh-TW': '處決令', en: "Executioner's Verdict" },
    desc: { 'zh-TW': '生命低於 18%（2 層 30%）的非首領殭屍直接斬殺不爬行', en: 'Instantly execute non-boss zombies under 18% / 30% HP' },
  },
  war_veterancy: {
    id: 'war_veterancy',
    icon: '🎖️',
    color: '#ffa94d',
    maxStacks: 4,
    name: { 'zh-TW': '百戰精銳', en: 'War Veterancy' },
    desc: { 'zh-TW': '每存活 5 夜，我方全體生命與傷害額外 +6%', en: '+6% allied HP & DMG per 5 nights survived' },
  },
  solar_battery: {
    id: 'solar_battery',
    icon: '🔋',
    color: '#ffe873',
    maxStacks: 3,
    name: { 'zh-TW': '日耀蓄能', en: 'Solar Battery' },
    desc: { 'zh-TW': '戰術支援戰意充能 +30%，每夜開場直接獲得 +25% 戰意', en: '+30% Support Energy gain & +25% starting energy' },
  },
  eternal_dawn: {
    id: 'eternal_dawn',
    icon: '☀️',
    color: '#fff2a6',
    maxStacks: 99,
    name: { 'zh-TW': '永恆黎明', en: 'Eternal Dawn' },
    desc: { 'zh-TW': '無限昇華：我方生命/傷害 +10%，雕像最大生命 +150 並回復 300', en: 'Infinite: +10% allied HP/DMG, Statue +150 Max & +300 heal' },
  },
};

export const ENDLESS_BLESSING_LIST = Object.keys(ENDLESS_BLESSINGS) as EndlessBlessingId[];

export function countBlessingStacks(owned: string[] | undefined): Record<string, number> {
  const counts: Record<string, number> = {};
  if (!owned) return counts;
  for (let i = 0; i < owned.length; i++) {
    const id = owned[i];
    counts[id] = (counts[id] || 0) + 1;
  }
  return counts;
}

export function getBlessingStack(owned: string[] | undefined, id: EndlessBlessingId): number {
  if (!owned) return 0;
  let count = 0;
  for (let i = 0; i < owned.length; i++) {
    if (owned[i] === id) count++;
  }
  return count;
}

export function rollBlessingChoices(owned: string[] | undefined, count = 3): EndlessBlessingId[] {
  const stacks = countBlessingStacks(owned);
  // Keep eternal_dawn reserved as the late-game overflow blessing until standard pool shrinks (or small chance N10+)
  const standardPool = ENDLESS_BLESSING_LIST.filter(
    (id) => id !== 'eternal_dawn' && (stacks[id] || 0) < ENDLESS_BLESSINGS[id].maxStacks
  );
  const pool = [...standardPool];
  if (pool.length < count || (owned && owned.length >= 6)) {
    pool.push('eternal_dawn');
  }
  const source = pool.length >= count ? pool : [...ENDLESS_BLESSING_LIST];
  for (let i = source.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = source[i];
    source[i] = source[j];
    source[j] = tmp;
  }
  const chosen = source.slice(0, Math.min(count, source.length));
  if (chosen.length < count && !chosen.includes('eternal_dawn')) {
    chosen.push('eternal_dawn');
  }
  return chosen;
}

export type EndlessAffix = 'volatile' | 'swift' | 'armored' | 'treasure' | 'banner_bearer';
export type ScrapKind =
  | 'scrap'
  | 'gold_chest'
  | 'heal_orb'
  | 'rage_scroll'
  | 'relic_gem'
  | 'magikill_spark';

export type EndlessSupportId = 'solar_beam' | 'dawn_rally' | 'royal_airdrop';

export interface EndlessSupportConfig {
  id: EndlessSupportId;
  hotkey: 'Z' | 'X' | 'C';
  icon: string;
  cost: number; // War Energy 0..100
  cooldown: number; // seconds
  accent: string;
  name: LocalizedText;
  shortDesc: LocalizedText;
}

export const ENDLESS_SUPPORTS: Record<EndlessSupportId, EndlessSupportConfig> = {
  solar_beam: {
    id: 'solar_beam',
    hotkey: 'Z',
    icon: '☀️',
    cost: 35,
    cooldown: 16,
    accent: '#ffe066',
    name: { 'zh-TW': '聖光轟炸', en: 'Solar Beam' },
    shortDesc: { 'zh-TW': '18%最大生命真傷＋暈眩屍群', en: '18% Max HP beam + stun' },
  },
  dawn_rally: {
    id: 'dawn_rally',
    hotkey: 'X',
    icon: '📯',
    cost: 45,
    cooldown: 22,
    accent: '#6eff9d',
    name: { 'zh-TW': '破曉號角', en: 'Dawn Rally' },
    shortDesc: { 'zh-TW': '全軍+35%回血／雕像+8%／狂戰9秒', en: 'Heal +35%, Statue +8%, buff 9s' },
  },
  royal_airdrop: {
    id: 'royal_airdrop',
    hotkey: 'C',
    icon: '🪂',
    cost: 65,
    cooldown: 32,
    accent: '#7cd4ff',
    name: { 'zh-TW': '皇家空投', en: 'Royal Airdrop' },
    shortDesc: { 'zh-TW': '空投隨夜數進化的黃金英雄／獅鷲小隊', en: 'Drops Golden squad / Griffon!' },
  },
};

export const ENDLESS_SUPPORT_LIST: EndlessSupportId[] = ['solar_beam', 'dawn_rally', 'royal_airdrop'];

export type EndlessCampContractId =
  | 'repair_statue'
  | 'silver_coating'
  | 'veteran_drill'
  | 'hire_golden'
  | 'summon_griffon'
  | 'field_spell';

export interface EndlessCampContractConfig {
  id: EndlessCampContractId;
  icon: string;
  currency: 'gold' | 'points';
  cost: number;
  minNight?: number;
  accent: string;
  name: LocalizedText;
  desc: LocalizedText;
}

export const ENDLESS_CAMP_CONTRACTS: Record<EndlessCampContractId, EndlessCampContractConfig> = {
  repair_statue: {
    id: 'repair_statue',
    icon: '🛠️',
    currency: 'gold',
    cost: 250,
    accent: '#76e88c',
    name: { 'zh-TW': '雕像緊急修繕', en: 'Emergency Repair' },
    desc: { 'zh-TW': '立即修復雕像 30% 最大生命（可重複購買）', en: 'Restore +30% Statue Max HP now' },
  },
  silver_coating: {
    id: 'silver_coating',
    icon: '🥈',
    currency: 'gold',
    cost: 450,
    accent: '#c2e7ff',
    name: { 'zh-TW': '白銀聖光淬煉', en: 'Silver Coating' },
    desc: { 'zh-TW': '今夜我方對殭屍傷害 +25%（限今夜）', en: '+25% DMG vs Deads tonight' },
  },
  veteran_drill: {
    id: 'veteran_drill',
    icon: '🎖️',
    currency: 'points',
    cost: 2,
    accent: '#ffb35c',
    name: { 'zh-TW': '老兵無限特訓', en: 'Veteran Drill' },
    desc: { 'zh-TW': '本局永久老兵階級 +1（全軍生命 +8%、傷害 +7%）', en: '+1 Veteran Rank (+8% HP, +7% DMG permanently)' },
  },
  hire_golden: {
    id: 'hire_golden',
    icon: '🛡️',
    currency: 'gold',
    cost: 550,
    accent: '#ffe052',
    name: { 'zh-TW': '招募黃金長矛手', en: 'Hire Golden Guard' },
    desc: { 'zh-TW': '直接派 1 名黃金長矛手加入存活軍團過夜出戰', en: 'Adds a Golden Spearton to your army' },
  },
  summon_griffon: {
    id: 'summon_griffon',
    icon: '🦁',
    currency: 'gold',
    cost: 900,
    minNight: 6,
    accent: '#ff8552',
    name: { 'zh-TW': '召喚巨獸獅鷲', en: 'Summon Griffon Ally' },
    desc: { 'zh-TW': '第 6 夜起解鎖！今夜部署巨獸獅鷲助戰', en: 'Night 6+: deploys a Griffon giant tonight' },
  },
  field_spell: {
    id: 'field_spell',
    icon: '⚡',
    currency: 'gold',
    cost: 350,
    accent: '#d99bff',
    name: { 'zh-TW': '戰地法術補給', en: 'Field Spell Supply' },
    desc: { 'zh-TW': '每夜限 1 次：獲得雷電風暴 / 全軍治癒 / 狂戰藥水隨機 1 張', en: '1/night: +1 Lightning / Heal / Rage spell' },
  },
};

export const ENDLESS_CAMP_LIST: EndlessCampContractId[] = [
  'repair_statue',
  'silver_coating',
  'veteran_drill',
  'hire_golden',
  'summon_griffon',
  'field_spell',
];

/**
 * Shared late-game allied scaling multiplier so player armies can keep pace
 * cleanly against Night 10-30+ stat-scaled hordes without making early nights trivial.
 */
export function getEndlessAlliedScalingMult(
  night: number,
  veteranRank = 0,
  blessings: Record<string, number> | undefined
): { hpMult: number; dmgMult: number; dawnTier: number } {
  const n = Math.max(1, Math.floor(night));
  const dawnTier = Math.max(0, n - 7); // gentle automatic Dawn Temper from Night 8+
  const vetStacks = blessings?.war_veterancy || 0;
  const eternalStacks = blessings?.eternal_dawn || 0;
  const milestoneBlocks = Math.floor(n / 5);
  const hpMult =
    1 +
    dawnTier * 0.035 +
    veteranRank * 0.08 +
    milestoneBlocks * vetStacks * 0.06 +
    eternalStacks * 0.1;
  const dmgMult =
    1 +
    dawnTier * 0.03 +
    veteranRank * 0.07 +
    milestoneBlocks * vetStacks * 0.06 +
    eternalStacks * 0.1;
  return { hpMult, dmgMult, dawnTier };
}

