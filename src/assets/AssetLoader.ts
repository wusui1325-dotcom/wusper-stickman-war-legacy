import {
  SkinId,
  SpellId,
  StatueModelId,
  StatueTextureId,
  TournamentAvatarId,
} from '../types/game';

export const ASSETS = {
  ui: {
    swlLogo: '/assets/ui/swl_logo.png',
    titleHeroes: '/assets/ui/title_heroes.png',
    inamortaMapSvg: '/assets/ui/inamorta_map.svg',
    inamortaMapWebp: '/assets/ui/inamorta_map.webp',
    scrollBg: '/assets/ui/scroll_bg.png',
    armoryBg: '/assets/ui/armory_bg.png',
    armoryPanel: '/assets/ui/armory_panel.png',
    chestTent: '/assets/ui/chest_tent.jpg',
    orderSpellsShop: '/assets/ui/order_spells_shop.jpg',
    chaosSpellsShop: '/assets/ui/chaos_spells_shop.jpg',
    gemIcon: '/assets/ui/gem_icon.png',
    chestIcon: '/assets/ui/chest_icon.png',
    goldIcon: '/assets/ui/gold_icon.png',
    popIcon: '/assets/ui/pop_icon.png',
    controlIcon: '/assets/ui/control_icon.png',
    crownNormal: '/assets/ui/crown_normal.png',
    crownHard: '/assets/ui/crown_hard.png',
    crownInsane: '/assets/ui/crown_insane.png',
    diffNormal: '/assets/ui/diff_normal.png',
    diffHard: '/assets/ui/diff_hard.png',
    diffInsane: '/assets/ui/diff_insane.png',
    coiBanner: '/assets/ui/coi_banner.png',
    coiBracket: '/assets/ui/coi_bracket.png',
    coiCross: '/assets/ui/coi_cross.png',
    upgradePoint: '/assets/ui/upgrade_point.png',
    endlessLoss: '/assets/ui/endless_loss.jpg',
  },
  modes: {
    campaign: '/assets/modes/campaign.png',
    tournament: '/assets/modes/tournament.png',
    endless: '/assets/modes/endless.png',
    weekly: '/assets/modes/weekly.png',
  },
  avatars: {
    miner: '/assets/avatars/miner.jpg',
    swordwrath: '/assets/avatars/swordwrath.jpg',
    archidon: '/assets/avatars/archidon.jpg',
    spearton: '/assets/avatars/spearton.jpg',
    magikill: '/assets/avatars/magikill.jpg',
    giant: '/assets/avatars/giant.jpg',
  } as Record<TournamentAvatarId, string>,
  battle: {
    goldMine: '/assets/battle/gold_mine.png',
    castleStakes: '/assets/battle/castle_stakes.png',
    finalBoss: '/assets/battle/final_boss.png',
    griffon: '/assets/units/griffon.png',
    kaiRider: '/assets/units/kai_rider.png',
  },
  // Verified 100% transparent official Max Games unit renders!
  unitSprites: {
    final_boss: '/assets/battle/final_boss.png',
    griffon: '/assets/units/griffon.png',
    kai_rider: '/assets/units/kai_rider.png',
    stone_giant: '/assets/units/stone_giant.png',
    meric: '/assets/units/meric.png',
    deadkai: '/assets/units/deadkai.png',
    spearton_dead: '/assets/units/spearton_dead.png',
    giant_spearton_dead: '/assets/units/spearton_dead.png',
    toxic_dead: '/assets/units/toxic_dead.png',
    dead: '/assets/units/dead.png',
    riser_dead: '/assets/units/riser_dead.png',
    pouncer_dead: '/assets/units/pouncer_dead.png',
    native_spearman: '/assets/units/native_spearman.png',
    minion: '/assets/units/minion.png',
    clubman: '/assets/units/clubman.png',
  } as Record<string, string>,
  skinnedGiants: {
    leaf: '/assets/units/giant_leaf.png',
    ice: '/assets/units/giant_ice.png',
    savage: '/assets/units/giant_savage.png',
    undead: '/assets/units/giant_undead.png',
    voltaic: '/assets/units/giant_voltaic.png',
  } as Partial<Record<SkinId, string>>,
  equip: {
    speartonHelm: '/assets/units/eq_spearton_helm.png',
    speartonShield: '/assets/units/eq_spearton_shield.png',
    speartonSpear: '/assets/units/eq_spearton_spear.png',
    goldSpeartonHelm: '/assets/units/eq_gold_spearton_helm.png',
    goldSpeartonShield: '/assets/units/eq_gold_spearton_shield.png',
    goldSpeartonSpear: '/assets/units/eq_gold_spearton_spear.png',
    magikillHat: '/assets/units/eq_magikill_hat.png',
    magikillStaff: '/assets/units/eq_magikill_staff.png',
    giantClub: '/assets/units/eq_giant_club.png',
    salvagePick: '/assets/equip/salvage_pick.png',
    classicSwordT0: '/assets/equip/classic_sword_t0.png',
    classicSwordT1: '/assets/equip/classic_sword_t1.png',
    classicSwordT2: '/assets/equip/classic_sword_t2.png',
    classicSwHelmT1: '/assets/equip/classic_sw_helm_t1.png',
    classicSwHelmT2: '/assets/equip/classic_sw_helm_t2.png',
    classicQuiverT1: '/assets/equip/classic_quiver_t1.png',
    classicQuiverT2: '/assets/equip/classic_quiver_t2.png',
    classicQuiverT3: '/assets/equip/classic_quiver_t3.png',
  },
  // Official extracted transparent equipment pieces per skin!
  skinQuivers: {
    classic: '/assets/equip/classic_quiver.png',
    leaf: '/assets/equip/leaf_quiver.png',
    ice: '/assets/equip/ice_quiver.png',
    savage: '/assets/equip/savage_quiver.png',
    lava: '/assets/equip/lava_quiver.png',
    salvage: '/assets/equip/salvage_quiver.png',
    undead: '/assets/equip/undead_quiver.png',
    voltaic: '/assets/equip/voltaic_quiver.png',
    vamp: '/assets/equip/vamp_quiver.png',
    pyroblaze: '/assets/equip/pyroblaze_quiver.png',
  } as Record<SkinId, string>,
  skinSwHelms: {
    leaf: '/assets/equip/leaf_sw_helm.png',
    ice: '/assets/equip/ice_sw_helm.png',
    savage: '/assets/equip/savage_sw_helm.png',
    lava: '/assets/equip/lava_sw_helm.png',
    undead: '/assets/equip/undead_sw_helm.png',
    vamp: '/assets/equip/vamp_sw_helm.png',
  } as Partial<Record<SkinId, string>>,
  skinSwords: {
    leaf: '/assets/equip/leaf_sword.png',
    ice: '/assets/equip/ice_sword.png',
    savage: '/assets/equip/savage_sword.png',
    lava: '/assets/equip/lava_sword.png',
    undead: '/assets/equip/undead_sword.png',
    vamp: '/assets/equip/vamp_sword.png',
  } as Partial<Record<SkinId, string>>,
  skinSpHelms: {
    leaf: '/assets/equip/leaf_sp_helm.png',
    ice: '/assets/equip/ice_sp_helm.png',
    savage: '/assets/equip/savage_sp_helm.png',
    vamp: '/assets/equip/vamp_sp_helm.png',
    pyroblaze: '/assets/equip/pyroblaze_sp_helm.png',
  } as Partial<Record<SkinId, string>>,
  skinSpShields: {
    leaf: '/assets/equip/leaf_sp_shield.png',
    ice: '/assets/equip/ice_sp_shield.png',
    savage: '/assets/equip/savage_sp_shield.png',
    vamp: '/assets/equip/vamp_sp_shield.png',
    pyroblaze: '/assets/equip/pyroblaze_sp_shield.png',
  } as Partial<Record<SkinId, string>>,
  skinSpSpears: {
    leaf: '/assets/equip/leaf_sp_spear.png',
    ice: '/assets/equip/ice_sp_spear.png',
    savage: '/assets/equip/savage_sp_spear.png',
    vamp: '/assets/equip/vamp_sp_spear.png',
  } as Partial<Record<SkinId, string>>,
  statues: {
    classic: '/assets/statues/classic.png',
    swordwrath: '/assets/statues/swordwrath.png',
    archidon: '/assets/statues/archidon.png',
    spearton: '/assets/statues/spearton.png',
    swords: '/assets/statues/swords.png',
    meric: '/assets/statues/meric.png',
    magikill: '/assets/statues/magikill.png',
    king: '/assets/statues/classic.png',
    giant: '/assets/statues/giant.png',
    kai: '/assets/statues/kai.png',
  } as Record<StatueModelId, string>,
  statueVariants: {
    'swordwrath:burning': '/assets/statues/blazing_swordwrath.png',
    'archidon:burning': '/assets/statues/blazing_archidon.png',
    'spearton:burning': '/assets/statues/blazing_spearton.png',
    'swords:burning': '/assets/statues/blazing_swords.png',
    'giant:glacial': '/assets/statues/glacial_giant.png',
  } as Record<string, string>,
  skins: {
    classic: '/assets/skins/classic.png',
    leaf: '/assets/skins/leaf.png',
    ice: '/assets/skins/ice.png',
    savage: '/assets/skins/savage.png',
    lava: '/assets/skins/lava.png',
    salvage: '/assets/skins/salvage.png',
    undead: '/assets/skins/undead.png',
    voltaic: '/assets/skins/voltaic.png',
    vamp: '/assets/skins/vamp.png',
    pyroblaze: '/assets/skins/pyroblaze.png',
  } as Record<SkinId, string>,
  spells: {
    miner_hustle: '/assets/spells/miner_hustle.png',
    swordwrath_rage: '/assets/spells/swordwrath_rage.png',
    archidon_rain: '/assets/spells/archidon_rain.png',
    spearton_madness: '/assets/spells/spearton_madness.png',
    golden_archidon: '/assets/spells/golden_archidon.png',
    golden_spearton: '/assets/spells/golden_spearton.png',
    meric: '/assets/spells/meric.png',
    heal_all: '/assets/spells/heal_all.webp',
    statue_turret: '/assets/spells/statue_turret.png',
    training_haste: '/assets/spells/training_haste.webp',
    summon_elite: '/assets/spells/summon_elite.webp',
    raise_gold: '/assets/spells/raise_gold.webp',
    pouncer_dead: '/assets/spells/pouncer_dead.png',
    toxic_dead: '/assets/spells/toxic_dead.webp',
    stone_giant: '/assets/spells/stone_giant.png',
    lightning_storm: '/assets/spells/lightning_storm.webp',
    kai_rider: '/assets/spells/kai_rider.png',
    griffon: '/assets/spells/griffon.webp',
  } as Record<SpellId, string>,
  portraits: {
    cyrus: '/assets/portraits/cyrus.jpg',
    crazyjay: '/assets/portraits/crazyjay.jpg',
    hacker: '/assets/portraits/hacker.png',
    maverick: '/assets/portraits/maverick.jpg',
    zane: '/assets/portraits/zane.jpg',
    blake: '/assets/portraits/blake.jpg',
    cydnee: '/assets/portraits/cydnee.jpg',
    grug: '/assets/portraits/grug.png',
    richard: '/assets/portraits/richard.jpg',
    shaun: '/assets/portraits/shaun.jpg',
    ruth: '/assets/portraits/ruth.jpg',
    ruthless: '/assets/portraits/ruthless.png',
    iggy: '/assets/portraits/iggy.png',
    deathfang: '/assets/portraits/deathfang.png',
    guy: '/assets/portraits/guy.png',
    willow: '/assets/portraits/willow.jpg',
    wesley: '/assets/portraits/wesley.jpg',
    vin: '/assets/portraits/vin.jpg',
    emily: '/assets/portraits/emily.jpg',
    cruise: '/assets/portraits/cruise.jpg',
    jeb: '/assets/portraits/jeb.png',
    vlad: '/assets/portraits/vlad.png',
    serenity: '/assets/portraits/serenity.png',
    z4ck: '/assets/portraits/z4ck.jpg',
  } as Record<string, string>,
};

export function getStatueAssetUrl(model: StatueModelId, texture: StatueTextureId): string {
  const variant = ASSETS.statueVariants[`${model}:${texture}`];
  if (variant) return variant;
  return ASSETS.statues[model] || ASSETS.statues.classic;
}

export function getPortraitUrl(contestantId: string): string | null {
  const key = contestantId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (ASSETS.portraits[key]) return ASSETS.portraits[key];
  for (const [k, v] of Object.entries(ASSETS.portraits)) {
    if (key.includes(k) || k.includes(key)) return v;
  }
  return null;
}

const imageCache = new Map<string, HTMLImageElement>();
const loadCallbacks = new Map<string, Set<() => void>>();

export function getLoadedImage(url: string, onLoad?: () => void): HTMLImageElement | null {
  let img = imageCache.get(url);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const cbs = loadCallbacks.get(url);
      if (cbs) {
        cbs.forEach((fn) => fn());
        loadCallbacks.delete(url);
      }
    };
    img.src = url;
    imageCache.set(url, img);
  }
  if (img.complete && img.naturalWidth > 0) return img;
  if (onLoad) {
    let set = loadCallbacks.get(url);
    if (!set) {
      set = new Set();
      loadCallbacks.set(url, set);
    }
    set.add(onLoad);
  }
  return null;
}

export function preloadCoreAssets(): void {
  const essential: string[] = [
    ASSETS.ui.swlLogo,
    ASSETS.ui.titleHeroes,
    ASSETS.ui.gemIcon,
    ASSETS.ui.chestIcon,
    ASSETS.battle.goldMine,
    ASSETS.battle.castleStakes,
    ASSETS.statues.classic,
    ...Object.values(ASSETS.equip),
    ...Object.values(ASSETS.unitSprites),
    ...(Object.values(ASSETS.skinnedGiants).filter(Boolean) as string[]),
    ...Object.values(ASSETS.skinQuivers),
    ...(Object.values(ASSETS.skinSwHelms).filter(Boolean) as string[]),
    ...(Object.values(ASSETS.skinSwords).filter(Boolean) as string[]),
    ...(Object.values(ASSETS.skinSpHelms).filter(Boolean) as string[]),
    ...(Object.values(ASSETS.skinSpShields).filter(Boolean) as string[]),
    ...(Object.values(ASSETS.skinSpSpears).filter(Boolean) as string[]),
    ASSETS.modes.campaign,
    ASSETS.modes.tournament,
    ASSETS.modes.endless,
    ASSETS.modes.weekly,
    ASSETS.ui.inamortaMapSvg,
    ASSETS.ui.crownHard,
    ASSETS.ui.scrollBg,
    ASSETS.ui.chestTent,
    ASSETS.ui.controlIcon,
  ];
  essential.forEach((u, idx) => {
    window.setTimeout(() => getLoadedImage(u), idx * 18);
  });
}
