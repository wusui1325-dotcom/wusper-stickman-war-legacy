import {
  BattleUnit,
  DeathKind,
  EarthquakeWave,
  FloatingText,
  GroundDecal,
  Particle,
  Projectile,
  SkinId,
  SpellId,
  StatueEntity,
  Team,
  TournamentAvatarId,
  UnitType,
} from '../types/game';
import { UNIT_STATS } from '../data/units';
import { soundEngine } from '../audio/SoundEngine';

export interface CombatContext {
  units: BattleUnit[];
  projectiles: Projectile[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  earthquakeWaves: EarthquakeWave[];
  playerStatue: StatueEntity;
  enemyStatue: StatueEntity;
  bloodEnabled: boolean;
  tournamentAvatar?: TournamentAvatarId;
  shakeCamera: (amount: number) => void;
  onHitStop?: (duration: number) => void;
  addGroundDecal: (decal: Omit<GroundDecal, 'id'>) => void;
  spawnEarthquakeWave: (caster: BattleUnit) => void;
  spawnUnit: (
    type: UnitType,
    team: Team,
    x: number,
    y?: number,
    options?: { skin?: SkinId; isSummonedSpell?: boolean; summonerId?: number; isChampion?: boolean; customColor?: string }
  ) => BattleUnit;
  spawnScrap: (x: number, y: number, goldValue: number) => void;
  spawnLootPickup?: (
    x: number,
    y: number,
    kind: 'gold_chest' | 'heal_orb' | 'rage_scroll' | 'relic_gem' | 'magikill_spark',
    goldValue?: number,
    bonusGems?: number
  ) => void;
  addGold: (team: Team, amount: number) => void;
  onKill: (killerTeam: Team, victim: BattleUnit, headshot: boolean) => void;
  onBanner: (text: string, color?: string) => void;
  spawnRaiseGold: (team: Team) => void;
  setGlobalBuff: (team: Team, buff: 'minerHustle' | 'trainingHaste' | 'archidonRain' | 'healAll', duration: number) => void;
  getStatueModel: (team: Team) => string;
  nextProjectileId: () => number;
  endlessMutator?: string;
  endlessBlessings?: Record<string, number>;
  endlessSilverCoating?: boolean;
  onGainEndlessEnergy?: (amount: number) => void;
}

export type DamageCause =
  | 'melee'
  | 'arrow'
  | 'spear'
  | 'magic_blast'
  | 'pyro'
  | 'giant_smash'
  | 'earthquake'
  | 'shock'
  | 'dot';

export function unitHasSkin(u: BattleUnit, skinId: SkinId): boolean {
  if (u.skin === skinId) return true;
  return Boolean(u.multiSkins && u.multiSkins.includes(skinId));
}

export function isGiantAudioType(type: UnitType): boolean {
  return (
    type === 'giant' ||
    type === 'griffon' ||
    type === 'giant_dead' ||
    type === 'giant_spearton_dead' ||
    type === 'stone_giant' ||
    type === 'kai_rider' ||
    type === 'final_boss'
  );
}

/** Canonical Stick War: Legacy per-unit blood color (undead & living). */
export function getUnitBloodColor(type: UnitType): string {
  switch (type) {
    case 'dead':
    case 'giant_dead':
      return '#1d5a24'; // dark green
    case 'toxic_dead':
      return '#7a298a'; // purple
    case 'riser_dead':
      return '#6bd93a'; // light green
    case 'pouncer_dead':
      return '#1c428f'; // dark blue
    case 'spearton_dead':
    case 'giant_spearton_dead':
      return '#d9b820'; // yellow
    case 'deadkai':
    case 'kai_rider':
      return '#111116'; // black
    case 'stone_giant':
      return '#5c5b52'; // dusty dark stone/ichor
    default:
      return '#b81d1d'; // crimson red (all living units)
  }
}

export function spawnParticles(
  ctx: CombatContext,
  x: number,
  y: number,
  z: number,
  count: number,
  kind: Particle['kind'],
  color: string,
  spread = 110,
  size = 4,
  life = 0.55
): void {
  if (kind === 'blood' && !ctx.bloodEnabled) {
    kind = 'spark';
    color = '#f0c45d';
  }
  const MAX_PARTICLES = 220;
  const actualCount = Math.min(count, 24);
  if (ctx.particles.length + actualCount > MAX_PARTICLES) {
    const excess = ctx.particles.length + actualCount - MAX_PARTICLES;
    ctx.particles.splice(0, Math.min(excess, ctx.particles.length));
  }
  for (let i = 0; i < actualCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (0.3 + Math.random() * 0.85) * spread;
    ctx.particles.push({
      x,
      y,
      z,
      vx: Math.cos(angle) * speed,
      vy: (Math.random() - 0.5) * 0.15,
      vz: 45 + Math.random() * 145,
      size: size * (0.65 + Math.random() * 0.7),
      color,
      alpha: 1,
      life,
      maxLife: life,
      gravity: kind === 'smoke' || kind === 'ring' ? -25 : 440,
      kind,
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 10,
    });
  }
}

export function addFloatingText(
  ctx: CombatContext,
  x: number,
  y: number,
  z: number,
  text: string,
  color: string,
  scale = 1,
  life = 0.95
): void {
  if (ctx.floatingTexts.length >= 42) {
    ctx.floatingTexts.shift();
  }
  ctx.floatingTexts.push({ x, y, z, text, color, scale, life, maxLife: life });
}

export function applyDamageToUnit(
  ctx: CombatContext,
  attacker: BattleUnit | null,
  target: BattleUnit,
  rawDamage: number,
  opts: {
    isRanged?: boolean;
    isMagic?: boolean;
    isHeadshot?: boolean;
    knockback?: number;
    knockbackDir?: number;
    stunDuration?: number;
    pierceSavageStun?: boolean;
    canStunGiants?: boolean;
    fromSkinProc?: boolean;
    deathCause?: DamageCause;
    projectileVx?: number;
    onBlockedByShield?: (completeBlock: boolean) => void;
  } = {}
): number {
  if (target.state === 'dead' || target.state === 'garrisoned') return 0;

  let dmg = rawDamage;
  const targetStats = UNIT_STATS[target.type];
  const scale = target.sizeScale * (target.unitScaleOverride ?? 1);

  // Official Stick War: Legacy User Control: directly controlled units deal 2x damage!
  // Tournament Archidon Avatar deals 2.8x total under User Control (NOT 2.0 x 2.8 = 5.6x!).
  if (attacker && attacker.isUserControlled && !opts.fromSkinProc && rawDamage > 0) {
    const isArchidonAvatar =
      attacker.team === 'player' &&
      ctx.tournamentAvatar === 'archidon' &&
      (attacker.type === 'archidon' || attacker.type === 'golden_archidon' || attacker.type === 'elite_archidon');
    dmg *= isArchidonAvatar ? 2.8 : 2.0;
  }

  // Official SW:L Giant deals 2.5x damage vs other Giants!
  if (
    attacker &&
    (attacker.type === 'giant' || attacker.type === 'griffon' || attacker.type === 'stone_giant') &&
    (targetStats.role === 'giant' || targetStats.role === 'boss') &&
    !opts.fromSkinProc &&
    rawDamage > 0
  ) {
    dmg *= 2.5;
  }

  // Official SW:L Savage skin: 1.3x damage vs Deads!
  if (attacker && unitHasSkin(attacker, 'savage') && targetStats.isDead && rawDamage > 0) {
    dmg *= 1.3;
  }

  // Authentic SW:L Backstab Multiplier (1.5x-1.8x when a melee attacker strikes clearly from behind!)
  let isBackstab = false;
  if (attacker && !opts.isRanged && !opts.isMagic && !opts.fromSkinProc && rawDamage > 0) {
    const behindDist = (target.x - attacker.x) * target.facing;
    const behindTarget = behindDist > 12 && attacker.facing === target.facing;
    if (behindTarget && targetStats.role !== 'boss') {
      isBackstab = true;
      const backstabMult =
        attacker.type === 'swordwrath' || attacker.type === 'elite_swordwrath' || attacker.type === 'clubman'
          ? 1.8
          : 1.5;
      dmg *= backstabMult;
    }
  }

  // Endless Deads player blessings & mutator offensive/defensive scaling
  if (ctx.endlessBlessings && attacker?.team === 'player' && !opts.fromSkinProc && rawDamage > 0) {
    const valorStacks = ctx.endlessBlessings.order_valor || 0;
    if (valorStacks > 0) {
      dmg *= 1 + valorStacks * 0.12;
    }
  }
  if (ctx.endlessSilverCoating && attacker?.team === 'player' && targetStats.isDead && !opts.fromSkinProc && rawDamage > 0) {
    dmg *= 1.25;
  }
  if (
    ctx.endlessBlessings &&
    attacker?.team === 'player' &&
    target.team === 'enemy' &&
    targetStats.isDead &&
    !opts.fromSkinProc &&
    rawDamage > 0
  ) {
    const pierceStacks = ctx.endlessBlessings.sun_piercer || 0;
    if (pierceStacks > 0) {
      const bonusTrue = Math.min(450 * pierceStacks, Math.round(target.maxHp * 0.025 * pierceStacks));
      dmg += bonusTrue;
    }
  }
  if (ctx.endlessMutator === 'eclipse_frenzy' && attacker?.team === 'player' && opts.isRanged && !opts.fromSkinProc) {
    dmg *= 1.2;
  }
  if (target.endlessAffix === 'armored' && opts.isRanged && !opts.isMagic && rawDamage > 0) {
    dmg *= 0.72;
  }

  // Official SW:L Headshot bonus (~3.0x normal Archidon; ~1.65x Golden Archidon so it hits ~57-75!)
  if (opts.isHeadshot && rawDamage > 0) {
    const hsMult = attacker && attacker.type === 'golden_archidon' ? 1.65 : 3.0;
    dmg *= hsMult;
  }

  // Official Tournament Giant Avatar: Giants unconditionally block every 3rd hit!
  if (
    target.team === 'player' &&
    ctx.tournamentAvatar === 'giant' &&
    (target.type === 'giant' || target.type === 'griffon' || target.type === 'stone_giant') &&
    !opts.fromSkinProc &&
    rawDamage > 0
  ) {
    target.hitsTakenCount = (target.hitsTakenCount || 0) + 1;
    if (target.hitsTakenCount % 3 === 0) {
      soundEngine.playShieldBlock();
      addFloatingText(ctx, target.x, target.y, 70 * scale, 'BLOCK!', '#ffe866', 1.0, 0.65);
      spawnParticles(ctx, target.x + target.facing * 20, target.y, 44, 5, 'spark', '#ffe680', 95, 3.5, 0.35);
      opts.onBlockedByShield?.(true);
      return 0;
    }
  }

  // Blocking & Spearton Shield mechanics (Active Block ALSO retains/enhances passive complete-block!)
  const isSpeartonType =
    target.type === 'spearton' || target.type === 'golden_spearton' || target.type === 'elite_spearton';
  if (!opts.isMagic && !opts.fromSkinProc && rawDamage > 0) {
    const incomingFromFront =
      opts.projectileVx !== undefined
        ? Math.sign(opts.projectileVx) === -target.facing
        : !attacker || (attacker.x - target.x) * target.facing >= -10;

    if (incomingFromFront) {
      if (target.isBlocking && isSpeartonType) {
        // Holding Block enhances passive complete-block chance instead of overriding it!
        const activeCompleteBlockChance = target.blockChance > 0 ? Math.min(0.65, target.blockChance + 0.15) : 0;
        target.shieldRecoilTimer = 0.16;
        target.recoilTimer = 0.16;
        soundEngine.playShieldBlock();
        if (activeCompleteBlockChance > 0 && Math.random() < activeCompleteBlockChance) {
          spawnParticles(ctx, target.x + target.facing * 12, target.y, 28, 5, 'spark', '#fff2b0', 90, 3.2, 0.28);
          opts.onBlockedByShield?.(true);
          return 0;
        }
        dmg *= 0.51; // 49% damage reduction in Shield Wall (30% nerf from 70% DR)
        spawnParticles(ctx, target.x + target.facing * 12, target.y, 26, 4, 'spark', '#ffe680', 90, 3, 0.3);
        opts.onBlockedByShield?.(false);
      } else if (
        target.isBlocking &&
        (target.type === 'swordwrath' || target.type === 'clubman' || target.type === 'elite_swordwrath')
      ) {
        dmg *= 0.6; // Official SW:L 40% damage reduction! (Minions removed from blocking!)
        target.shieldRecoilTimer = 0.16;
        target.recoilTimer = 0.16;
        soundEngine.playShieldBlock();
        spawnParticles(ctx, target.x + target.facing * 12, target.y, 30, 5, 'spark', '#fff2b0', 105, 3.0, 0.28);
      } else if (target.blockChance > 0 && Math.random() < target.blockChance) {
        // Upgraded Spearton / Native Spearman passive shield complete-block chance!
        target.shieldRecoilTimer = 0.16;
        target.recoilTimer = 0.16;
        soundEngine.playShieldBlock();
        spawnParticles(ctx, target.x + target.facing * 12, target.y, 26, 4, 'spark', '#e8eef5', 75, 3, 0.25);
        opts.onBlockedByShield?.(true);
        return 0;
      }
    }
  }

  // Allow exact 0-damage abilities (e.g. Deadkai Reaper pull) without clamping 0 -> 1!
  if (rawDamage <= 0) {
    dmg = 0;
  } else {
    dmg = Math.max(1, Math.round(dmg));
  }

  target.hp -= dmg;
  target.hitFlashTimer = 0.16;

  // Directional flinch metadata + tactile melee contact shudder for crisp hit-feel
  const hitPushDir: 1 | -1 =
    opts.projectileVx !== undefined
      ? opts.projectileVx >= 0
        ? 1
        : -1
      : attacker
      ? target.x >= attacker.x
        ? 1
        : -1
      : target.facing === 1
      ? -1
      : 1;
  target.lastHitDir = hitPushDir;
  const hpRatioHit = dmg / Math.max(25, target.maxHp);
  target.lastHitStrength = Math.max(
    0.42,
    Math.min(
      1.6,
      (opts.isHeadshot ? 1.45 : opts.deathCause === 'giant_smash' || opts.deathCause === 'earthquake' ? 1.55 : isBackstab ? 1.25 : 0.6) +
        hpRatioHit * 1.15
    )
  );
  if (attacker && !opts.isRanged && !opts.fromSkinProc && dmg > 0) {
    attacker.attackHitImpactTimer = 0.095;
  }

  // Blood / hit visual feedback (headshot blood spawns at true head height 54 * s!)
  if (dmg > 0) {
    const bloodZ = opts.isHeadshot ? 54 * scale : 26 * scale;
    const bloodColor = getUnitBloodColor(target.type);
    const isHeavyBlow =
      Boolean(opts.isHeadshot) ||
      isBackstab ||
      opts.deathCause === 'giant_smash' ||
      opts.deathCause === 'spear' ||
      dmg >= 28;
    spawnParticles(
      ctx,
      target.x + hitPushDir * 4,
      target.y,
      bloodZ,
      opts.isHeadshot ? 14 : isHeavyBlow ? 9 : 5,
      'blood',
      bloodColor,
      opts.isHeadshot ? 185 : isHeavyBlow ? 145 : 100,
      opts.isHeadshot ? 4.6 : isHeavyBlow ? 3.8 : 3.0,
      0.56
    );
    // Crisp kinetic impact sparks on heavy melee / backstab / piercing strikes
    if (isHeavyBlow && !opts.fromSkinProc) {
      spawnParticles(
        ctx,
        target.x - hitPushDir * 5,
        target.y,
        bloodZ + 2,
        opts.isHeadshot ? 8 : 5,
        'spark',
        opts.isHeadshot ? '#fff078' : isBackstab ? '#ffbe55' : '#fff4d2',
        160,
        3.3,
        0.28
      );
    }
    // Calibrated hitstop & camera micro-punch for crisp User-Controlled impact feel (打擊感)!
    if (attacker && attacker.isUserControlled && !opts.fromSkinProc) {
      if (opts.isHeadshot) {
        ctx.onHitStop?.(0.036);
        ctx.shakeCamera(4.2);
      } else if (opts.deathCause === 'giant_smash' || opts.deathCause === 'earthquake') {
        ctx.onHitStop?.(0.038);
        ctx.shakeCamera(6.2);
      } else if (opts.deathCause === 'spear') {
        ctx.onHitStop?.(0.028);
        ctx.shakeCamera(3.4);
      } else if (isBackstab || (attacker.attackVariant === 2 && !opts.isRanged)) {
        ctx.onHitStop?.(0.022);
        ctx.shakeCamera(2.6);
      } else if (isHeavyBlow) {
        ctx.shakeCamera(1.6);
      }
    } else if (opts.deathCause === 'giant_smash' && dmg >= 80) {
      ctx.shakeCamera(3.0);
    }
    if (ctx.bloodEnabled && (opts.isHeadshot || dmg >= 20 || target.hp <= 0)) {
      ctx.addGroundDecal({
        kind: targetStats.isDead ? 'undead_blood' : 'blood',
        x: target.x + (Math.random() - 0.5) * 18,
        y: target.y,
        angle: (Math.random() - 0.5) * 0.5,
        scale: opts.isHeadshot ? 1.15 : Math.min(1.3, 0.65 + dmg / 65),
        life: 18,
        maxLife: 18,
        color: bloodColor,
        unitType: target.type,
      });
    }

    if (opts.isHeadshot) {
      addFloatingText(ctx, target.x, target.y, 58 * scale, `HEADSHOT! -${dmg}`, '#ff3b3b', 1.25, 1.1);
    } else if (isBackstab && (dmg >= 24 || (attacker && attacker.isUserControlled))) {
      addFloatingText(ctx, target.x, target.y, 50 * scale, `BACKSTAB! -${dmg}`, '#ffae42', 1.02, 0.82);
    } else if (dmg >= 35 || (attacker && attacker.isUserControlled)) {
      addFloatingText(ctx, target.x + (Math.random() - 0.5) * 16, target.y, 44 * scale, `-${dmg}`, '#ffe28a', 0.92, 0.72);
    }
  }

  // Knockback & stun (Savage uses Stun Reduction 0.35x; Stone Giant pierces Savage; Magikill Blast can stun Giants!)
  const kbResist = targetStats.knockbackResist ?? 0;
  const speartonBlockStunImmune = target.isBlocking && isSpeartonType;
  const giantStunImmune =
    Boolean(targetStats.stunImmune) && !(opts.canStunGiants && target.type !== 'final_boss');
  const immuneStun = speartonBlockStunImmune || giantStunImmune;

  if (opts.knockback && kbResist < 1 && !speartonBlockStunImmune) {
    const dir =
      opts.knockbackDir !== undefined
        ? opts.knockbackDir
        : attacker
        ? Math.sign(target.x - attacker.x) || attacker.facing
        : -target.facing;
    target.vx += dir * opts.knockback * (1 - kbResist);
  }
  if (opts.stunDuration && !immuneStun) {
    let appliedStun = opts.stunDuration;
    if (targetStats.stunImmune && opts.canStunGiants) {
      appliedStun *= 0.65;
    }
    if (unitHasSkin(target, 'savage') && !opts.pierceSavageStun && attacker?.type !== 'stone_giant') {
      appliedStun *= 0.35;
    }
    if (appliedStun > 0.05) {
      target.stunTimer = Math.max(target.stunTimer, appliedStun);
      if (!target.isCrawling && target.state !== 'crawling') {
        target.state = 'stunned';
      }
    }
  }

  // Skin procs on attacker & defender (authentic 1:1 SW:L skins + Hacker.exe multiSkins!)
  if (attacker && !opts.fromSkinProc) {
    // Ice skin: slow; UC short freeze (~1s). ONLY living Giants (giant, griffon, final_boss) are frost-immune!
    // Giant Deads, Giant Spearton Deads & Stone Giants CAN be chilled & frozen!
    if (unitHasSkin(attacker, 'ice')) {
      const livingGiant = target.type === 'giant' || target.type === 'griffon' || target.type === 'final_boss';
      if (!livingGiant) {
        target.slowTimer = Math.max(target.slowTimer, 3.5);
        if (attacker.isUserControlled) {
          target.freezeTimer = Math.max(target.freezeTimer, 1.0);
          spawnParticles(ctx, target.x, target.y, 24 * scale, 6, 'ice', '#b8f2ff', 80, 4, 0.45);
        }
      }
    }

    // Lava skin on attacker: UC Burn = 62.5% of attacker's attack damage every 4.0s for 13s, first tick immediate!
    if (unitHasSkin(attacker, 'lava') && attacker.isUserControlled && rawDamage > 0) {
      const burnTickDmg = Math.max(1, Math.round(attacker.damage * 0.625));
      target.lavaBurnDmg = Math.max(target.lavaBurnDmg || 0, burnTickDmg);
      target.burnTimer = 13.0;
      target.lavaBurnTickTimer = 4.0;
      if (target.hp > 0) {
        target.hp -= burnTickDmg;
        spawnParticles(ctx, target.x, target.y, 26 * scale, 4, 'spark', '#ff6d1f', 65, 3.2, 0.35);
        addFloatingText(ctx, target.x, target.y, 40 * scale, `-${burnTickDmg}`, '#ff7b24', 0.85, 0.65);
      }
    }

    // Official SW:L Lava skin on defender: reflects 25% of ALL damage taken (including ranged arrows, excluding Magic Blast!)
    if (unitHasSkin(target, 'lava') && !opts.isMagic && dmg > 0 && attacker.state !== 'dead') {
      const refl = Math.max(1, Math.round(dmg * 0.25));
      attacker.hp -= refl;
      attacker.hitFlashTimer = 0.1;
      spawnParticles(ctx, attacker.x, attacker.y, 22, 4, 'spark', '#ff7b24', 75, 3, 0.35);
      if (attacker.hp <= 0) handleUnitDeath(ctx, attacker, target, false, { deathCause: 'dot' });
    }

    // Official SW:L Vamp skin: 20% Life Drain on damage dealt
    if (unitHasSkin(attacker, 'vamp') && dmg > 0 && attacker.hp > 0) {
      const heal = Math.round(dmg * 0.2);
      if (heal > 0) {
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
        spawnParticles(ctx, attacker.x, attacker.y, 24, 3, 'circle', '#e0244a', 45, 3, 0.4);
      }
    }

    // Endless Deads Vampiric Edge blessing & Blood Rain mutator: melee lifesteal for allied troops!
    if (attacker.team === 'player' && !opts.isRanged && !opts.isMagic && dmg > 0 && attacker.hp > 0) {
      const lsPct =
        (ctx.endlessBlessings?.vampiric_edge || 0) * 0.12 +
        (ctx.endlessMutator === 'blood_rain' ? 0.15 : 0);
      if (lsPct > 0) {
        const lsHeal = Math.max(1, Math.round(dmg * lsPct));
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + lsHeal);
        if (Math.random() < 0.35) {
          spawnParticles(ctx, attacker.x, attacker.y, 24, 2, 'circle', '#ff5274', 35, 2.6, 0.3);
        }
      }
    }

    // Endless Deads Frost Runes blessing: arrows & magic blasts chill zombies
    if (
      attacker.team === 'player' &&
      (opts.isRanged || opts.isMagic) &&
      (ctx.endlessBlessings?.frost_runes || 0) > 0 &&
      target.team === 'enemy' &&
      target.hp > 0
    ) {
      const chance = Math.min(0.55, (ctx.endlessBlessings?.frost_runes || 0) * 0.28);
      if (Math.random() < chance) {
        target.slowTimer = Math.max(target.slowTimer, 2.6);
        spawnParticles(ctx, target.x, target.y, 22 * scale, 2, 'ice', '#a8f0ff', 45, 2.8, 0.3);
      }
    }

    // Official SW:L Voltaic skin:
    // - Player non-UC units build charge & HOLD at 100 until User Controlled (only enemy AI auto-releases at 100!)
    // - Splash 10% ONLY when consuming built-up Voltaic Charge (charge > 0)!
    if (unitHasSkin(attacker, 'voltaic') && rawDamage > 0) {
      if (attacker.isUserControlled) {
        const hadCharge = attacker.voltaicCharge > 0;
        const chargeBonus = Math.round((Math.min(100, attacker.voltaicCharge) / 100) * 30);
        attacker.voltaicCharge = 0;
        triggerVoltaicBolt(ctx, attacker, target, 60 + chargeBonus, hadCharge);
      } else {
        attacker.voltaicCharge = Math.min(100, attacker.voltaicCharge + 34);
        if (attacker.team === 'enemy' && attacker.voltaicCharge >= 100) {
          attacker.voltaicCharge = 0;
          triggerVoltaicBolt(ctx, attacker, target, 65, true);
        }
      }
    }

    // Pyroblaze skin: UC applies up to 5 explosive tags!
    if (unitHasSkin(attacker, 'pyroblaze') && attacker.isUserControlled && rawDamage > 0) {
      target.pyroTags = Math.min(5, target.pyroTags + 1);
      spawnParticles(ctx, target.x, target.y, 28 * scale, 3, 'spark', '#ff9e2c', 65, 3, 0.35);
    }
  }

  // Bonus Tactical Support Energy on player headshots
  if (opts.isHeadshot && attacker?.team === 'player' && target.team === 'enemy' && dmg > 0) {
    ctx.onGainEndlessEnergy?.(4);
  }

  // Endless Deads Executioner's Verdict: execute low-HP non-boss zombies cleanly without crawling!
  let executedByBlessing = false;
  if (
    target.hp > 0 &&
    target.team === 'enemy' &&
    targetStats.isDead &&
    !target.isChampion &&
    targetStats.role !== 'boss' &&
    attacker?.team === 'player' &&
    (ctx.endlessBlessings?.executioner || 0) > 0
  ) {
    const execStacks = ctx.endlessBlessings?.executioner || 0;
    const threshold = execStacks >= 2 ? 0.3 : 0.18;
    if (target.hp <= target.maxHp * threshold) {
      target.hp = 0;
      executedByBlessing = true;
      addFloatingText(ctx, target.x, target.y, 56 * scale, 'EXECUTE!', '#ff7676', 1.15, 0.9);
      spawnParticles(ctx, target.x, target.y, 28 * scale, 10, 'spark', '#ffe078', 150, 3.8, 0.4);
    }
  }

  // Death check
  if (target.hp <= 0) {
    const strikeFromFront =
      opts.projectileVx !== undefined
        ? Math.sign(opts.projectileVx) === -target.facing
        : attacker
        ? Math.sign(attacker.x - target.x) === target.facing
        : true;
    handleUnitDeath(ctx, target, attacker, Boolean(opts.isHeadshot) || executedByBlessing, {
      deathCause: opts.deathCause,
      strikeFromFront,
      hitDir: hitPushDir,
      isBackstab,
    });
  }
  return dmg;
}

export function triggerVoltaicBolt(
  ctx: CombatContext,
  attacker: BattleUnit | null,
  primaryTarget: BattleUnit,
  damage: number,
  doSplash = true
): void {
  soundEngine.playLightning();
  const x = primaryTarget.x;
  const y = primaryTarget.y;
  const sourceTeam: Team = attacker ? attacker.team : primaryTarget.team === 'player' ? 'enemy' : 'player';
  ctx.particles.push({
    x,
    y,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    size: 16,
    color: '#8ce6ff',
    alpha: 1,
    life: 0.28,
    maxLife: 0.28,
    gravity: 0,
    kind: 'lightning',
  });
  spawnParticles(ctx, x, y, 22, 10, 'spark', '#8ee6ff', 150, 3.5, 0.4);
  applyDamageToUnit(ctx, attacker, primaryTarget, damage, { isMagic: true, fromSkinProc: true, deathCause: 'shock' });
  // 10% splash ONLY when consuming built-up Voltaic Charge!
  if (doSplash) {
    const splashDmg = Math.max(4, Math.round(damage * 0.1));
    for (const u of ctx.units) {
      if (u.id !== primaryTarget.id && u.team !== sourceTeam && u.state !== 'dead' && u.state !== 'garrisoned') {
        if (Math.abs(u.x - x) < 95) {
          applyDamageToUnit(ctx, attacker, u, splashDmg, { isMagic: true, fromSkinProc: true, deathCause: 'shock' });
        }
      }
    }
  }
}

export function triggerPyroExplosion(
  ctx: CombatContext,
  sourceTeam: Team,
  x: number,
  y: number,
  radius: number,
  damage: number,
  visitedIds: Set<number> = new Set<number>()
): void {
  soundEngine.playPyroExplosion();
  ctx.shakeCamera(7);
  ctx.addGroundDecal({
    kind: 'scorch',
    x,
    y,
    angle: Math.random() * Math.PI * 2,
    scale: Math.max(0.9, Math.min(1.8, radius / 100)),
    life: 16,
    maxLife: 16,
  });
  ctx.particles.push({
    x,
    y,
    z: 20,
    vx: 0,
    vy: 0,
    vz: 0,
    size: radius,
    color: '#ff6e1a',
    alpha: 0.9,
    life: 0.38,
    maxLife: 0.38,
    gravity: 0,
    kind: 'ring',
  });
  spawnParticles(ctx, x, y, 22, 18, 'spark', '#ffaa22', 200, 5, 0.55);
  spawnParticles(ctx, x, y, 24, 10, 'smoke', '#3a2a24', 90, 9, 0.7);

  const chainTargets: Array<{ x: number; y: number; tags: number }> = [];
  for (const u of ctx.units) {
    if (u.team !== sourceTeam && u.state !== 'dead' && u.state !== 'garrisoned') {
      if (Math.abs(u.x - x) <= radius) {
        const radialDir = u.x === x ? (sourceTeam === 'player' ? 1 : -1) : Math.sign(u.x - x);
        if ((UNIT_STATS[u.type].knockbackResist ?? 0) < 1) {
          u.jumpVz = Math.max(u.jumpVz, 220 + Math.random() * 80);
          u.jumpZ = Math.max(u.jumpZ, 4);
        }
        applyDamageToUnit(ctx, null, u, damage, {
          isMagic: true,
          knockback: 165,
          knockbackDir: radialDir,
          stunDuration: 0.5,
          fromSkinProc: true,
          deathCause: 'pyro',
        });
        // Pyroblaze Chain Detonation: surviving enemies with pyroTags immediately detonate!
        if ((u.state as string) !== 'dead' && u.pyroTags > 0 && !visitedIds.has(u.id)) {
          visitedIds.add(u.id);
          const tags = u.pyroTags;
          u.pyroTags = 0;
          chainTargets.push({ x: u.x, y: u.y, tags });
        }
      }
    }
  }

  for (const ct of chainTargets) {
    triggerPyroExplosion(ctx, sourceTeam, ct.x, ct.y, 115, 36 * ct.tags, visitedIds);
  }
}

function getSalvageScrapDrops(t: UnitType): number {
  if (t === 'giant' || t === 'griffon' || t === 'stone_giant' || t === 'giant_dead' || t === 'giant_spearton_dead') {
    return 8;
  }
  if (t === 'magikill' || t === 'deadkai') return 5;
  if (t === 'spearton' || t === 'elite_spearton' || t === 'golden_spearton' || t === 'spearton_dead') return 3;
  if (t === 'archidon' || t === 'elite_archidon' || t === 'golden_archidon') return 2;
  return 1;
}

function mapUndeadSpawn(t: UnitType): { deadType: UnitType; dmg: number } {
  if (t === 'archidon' || t === 'golden_archidon' || t === 'elite_archidon') {
    return { deadType: 'toxic_dead', dmg: 3 };
  }
  if (t === 'spearton') {
    return { deadType: 'spearton_dead', dmg: 6 };
  }
  if (t === 'elite_spearton' || t === 'golden_spearton') {
    return { deadType: 'spearton_dead', dmg: 4 };
  }
  if (t === 'giant') {
    return { deadType: 'giant_dead', dmg: 60 };
  }
  if (t === 'griffon') {
    return { deadType: 'giant_dead', dmg: 30 };
  }
  if (t === 'swordwrath' || t === 'elite_swordwrath') {
    return { deadType: 'dead', dmg: 15 };
  }
  return { deadType: 'dead', dmg: 7 };
}

export function handleUnitDeath(
  ctx: CombatContext,
  victim: BattleUnit,
  killer: BattleUnit | null,
  isHeadshot: boolean,
  meta: {
    deathCause?: DamageCause;
    strikeFromFront?: boolean;
    hitDir?: 1 | -1;
    isBackstab?: boolean;
  } = {}
): void {
  if (victim.state === 'dead') return;

  // Authentic Stick War: Legacy Crawling Dead mechanic (100% deterministic on non-headshot first death!)
  if (
    !isHeadshot &&
    !victim.isCrawling &&
    (victim.type === 'dead' || victim.type === 'riser_dead' || victim.type === 'toxic_dead')
  ) {
    victim.isCrawling = true;
    victim.crawlDropTimer = 0.34;
    victim.state = 'crawling';
    victim.hp = Math.max(1, Math.round(victim.maxHp * 0.35));
    victim.attackAnimProgress = 0;
    victim.attackDealtHit = false;
    victim.stunTimer = 0;
    // Crawling Toxic Dead switches to melee attack that does NOT inflict Poison
    if (victim.type === 'toxic_dead') {
      victim.attackRange = 44;
    }
    const crawlBlood = getUnitBloodColor(victim.type);
    spawnParticles(ctx, victim.x, victim.y, 16, 10, 'blood', crawlBlood, 115, 3.8, 0.48);
    addFloatingText(ctx, victim.x, victim.y, 35, 'CRAWLING!', '#7ec850', 0.85, 0.7);
    if (ctx.bloodEnabled) {
      ctx.addGroundDecal({
        kind: 'undead_blood',
        x: victim.x,
        y: victim.y,
        angle: (Math.random() - 0.5) * 0.4,
        scale: 0.9,
        life: 16,
        maxLife: 16,
        color: crawlBlood,
        unitType: victim.type,
      });
    }
    return;
  }

  const stats = UNIT_STATS[victim.type];
  const isGiantOrBoss = stats.role === 'giant' || stats.role === 'boss';
  victim.hp = 0;
  victim.state = 'dead';
  victim.isUserControlled = false;
  victim.isBlocking = false;
  victim.mericBarrierActive = false;
  victim.effectiveMoveSpeed = 0;
  victim.spearThrowAnim = 0;
  victim.summonAnim = 0;
  victim.headbuttAnimTimer = 0;
  victim.deathDir = meta.hitDir ?? (killer ? (victim.x >= killer.x ? 1 : -1) : victim.facing === 1 ? -1 : 1);
  victim.deathVariant = (victim.id + Math.floor(Math.random() * 3)) % 3;
  victim.deathKillerId = killer ? killer.id : undefined;
  victim.deathWeaponType = killer ? killer.type : undefined;
  victim.deathFlingDone = false;

  // Helper checks for weapon-aware visceral realistic deaths
  const killerIsSpearPiercer = Boolean(
    killer &&
      !meta.deathCause?.includes('arrow') &&
      meta.deathCause !== 'spear' &&
      meta.deathCause !== 'magic_blast' &&
      meta.deathCause !== 'pyro' &&
      meta.deathCause !== 'shock' &&
      meta.deathCause !== 'dot' &&
      ((killer.type === 'spearton' ||
        killer.type === 'golden_spearton' ||
        killer.type === 'elite_spearton' ||
        killer.type === 'native_spearman') &&
        killer.hasSpear)
  );
  const killerIsBladedSlasher = Boolean(
    killer &&
      meta.deathCause !== 'arrow' &&
      meta.deathCause !== 'spear' &&
      meta.deathCause !== 'magic_blast' &&
      meta.deathCause !== 'pyro' &&
      meta.deathCause !== 'shock' &&
      meta.deathCause !== 'dot' &&
      (killer.type === 'swordwrath' ||
        killer.type === 'elite_swordwrath' ||
        killer.type === 'minion' ||
        killer.type === 'deadkai' ||
        ((killer.type === 'spearton' || killer.type === 'golden_spearton' || killer.type === 'elite_spearton') &&
          !killer.hasSpear))
  );

  // Determine exact context-aware realistic Death Animation Kind
  let deathKind: DeathKind = 'collapse';
  if (victim.type === 'meric') {
    deathKind = 'smoke';
  } else if (isGiantOrBoss) {
    deathKind = 'kneel';
  } else if (isHeadshot) {
    deathKind = meta.strikeFromFront === false ? 'headshot_back' : 'headshot_front';
  } else if (meta.deathCause === 'spear' && !victim.isCrawling) {
    // Thrown javelin skewers & pins victim straight onto the turf (or ragdoll if airborne)
    deathKind = victim.jumpZ > 18 ? 'ragdoll' : Math.random() < 0.78 ? 'skewer_pin' : 'ragdoll';
  } else if (meta.deathCause === 'shock') {
    deathKind = 'burn_shock';
    victim.deathVariant = 0; // electrocution convulsion
  } else if (meta.deathCause === 'dot') {
    deathKind = 'burn_shock';
    victim.deathVariant = victim.burnTimer > 0 ? 1 : 2; // 1=burn collapse, 2=poison clutch
  } else if (meta.deathCause === 'giant_smash' || meta.deathCause === 'earthquake') {
    deathKind = Math.random() < 0.45 && victim.jumpZ <= 14 ? 'crushed' : 'ragdoll';
  } else if (meta.deathCause === 'pyro') {
    deathKind = Math.random() < 0.34 ? 'burn_shock' : 'ragdoll';
    if (deathKind === 'burn_shock') victim.deathVariant = 1;
  } else if (meta.deathCause === 'magic_blast') {
    deathKind = 'ragdoll';
  } else if (killerIsSpearPiercer && !victim.isCrawling && killer && Math.abs(victim.x - killer.x) <= 125) {
    // Impaled through the chest on the spear, lifted briefly off feet, then violently whipped & flung off!
    const roll = Math.random();
    if (roll < 0.68) {
      deathKind = 'impale_fling';
    } else if (roll < 0.84) {
      deathKind = 'skewer_pin';
    } else {
      deathKind = 'collapse';
    }
  } else if (killerIsBladedSlasher && !victim.isCrawling) {
    const heavySwing = Boolean(
      killer && (killer.state === 'leap' || killer.attackVariant === 2 || meta.isBackstab)
    );
    const roll = Math.random();
    if (roll < (heavySwing ? 0.56 : 0.44)) {
      deathKind = 'decapitate';
    } else if (roll < (heavySwing ? 0.86 : 0.66)) {
      deathKind = 'cleave';
    } else {
      deathKind = 'collapse';
    }
  } else if (victim.jumpZ > 15 || Math.abs(victim.vx) > 160) {
    deathKind = 'ragdoll';
  } else if (
    (victim.type === 'swordwrath' ||
      victim.type === 'elite_swordwrath' ||
      victim.type === 'archidon' ||
      victim.type === 'golden_archidon' ||
      victim.type === 'elite_archidon' ||
      victim.type === 'spearton' ||
      victim.type === 'elite_spearton' ||
      victim.type === 'golden_spearton') &&
    Math.random() < 0.26
  ) {
    deathKind = 'kneel';
  } else {
    deathKind = 'collapse';
  }

  victim.deathKind = deathKind;
  const deathDur =
    deathKind === 'smoke'
      ? 1.05
      : isGiantOrBoss
      ? 4.0
      : deathKind === 'impale_fling' || deathKind === 'decapitate' || deathKind === 'cleave'
      ? 3.35
      : deathKind === 'crushed' || deathKind === 'skewer_pin' || deathKind === 'burn_shock'
      ? 3.1
      : 2.95;
  victim.deathDuration = deathDur;
  victim.deathTimer = deathDur;

  // Specialized launch / hold physics per death kind
  if (deathKind === 'impale_fling') {
    // Hold skewered on the killer's spear tip for 0.27s before GameEngine whips & flings the body!
    victim.vx = 0;
    victim.jumpVz = 0;
    victim.jumpZ = Math.max(victim.jumpZ, 9);
    if (killer && killer.state !== 'dead') {
      killer.flingAnimTimer = 0.46;
      victim.deathDir = killer.facing;
    }
  } else if (deathKind === 'ragdoll') {
    if (victim.jumpVz < 140) {
      victim.jumpVz = 225 + Math.random() * 90;
      victim.jumpZ = Math.max(victim.jumpZ, 5);
    }
    if (Math.abs(victim.vx) < 95) {
      victim.vx = (victim.deathDir ?? -victim.facing) * (150 + Math.random() * 75);
    }
  } else if (deathKind === 'crushed') {
    victim.jumpZ = 0;
    victim.jumpVz = 0;
    victim.vx = (victim.deathDir ?? -victim.facing) * 28;
  } else if (deathKind === 'skewer_pin') {
    victim.jumpVz = Math.max(victim.jumpVz, 75);
    victim.jumpZ = Math.max(victim.jumpZ, 2);
    victim.vx = (victim.deathDir ?? -victim.facing) * 145;
  } else if (deathKind === 'decapitate') {
    victim.vx = (victim.deathDir ?? -victim.facing) * 34;
  } else if (deathKind === 'cleave') {
    victim.vx = (victim.deathDir ?? -victim.facing) * 68;
  } else if (deathKind !== 'smoke' && Math.abs(victim.vx) < 42) {
    const pushMag = isGiantOrBoss ? 22 : isHeadshot ? 96 : 56;
    victim.vx = (victim.deathDir ?? -victim.facing) * pushMag;
  }

  // Authentic death audio, tailored blood/spark choreography, and subtle micro-hitstop on UC executions
  if (victim.type === 'meric') {
    soundEngine.playMericDeath();
    spawnParticles(ctx, victim.x, victim.y, 26, 16, 'smoke', '#e6ecf2', 115, 9, 0.78);
    spawnParticles(ctx, victim.x, victim.y, 20, 10, 'smoke', '#424754', 90, 8, 0.72);
    if (ctx.bloodEnabled) {
      spawnParticles(ctx, victim.x, victim.y, 24, 3, 'blood', '#7c181d', 58, 2.2, 0.42);
    }
  } else {
    soundEngine.playUnitDeath(isGiantAudioType(victim.type));
    const scale = victim.sizeScale || 1;
    const rawBlood = getUnitBloodColor(victim.type);
    const bloodCol = stats.isDead ? rawBlood : '#8a1419';
    const isVisceralExec =
      deathKind === 'decapitate' ||
      deathKind === 'impale_fling' ||
      deathKind === 'cleave' ||
      deathKind === 'skewer_pin';

    if (deathKind === 'decapitate') {
      // Arterial neck fountain burst + bright blade-cut spark
      spawnParticles(ctx, victim.x, victim.y, 50 * scale, 15, 'blood', bloodCol, 155, 3.6, 0.62);
      spawnParticles(ctx, victim.x, victim.y, 50 * scale, 5, 'spark', '#fff2cc', 135, 3.0, 0.25);
    } else if (deathKind === 'impale_fling') {
      // Entry/exit chest pierce burst right on skewer contact (second whip burst fires at fling moment!)
      spawnParticles(ctx, victim.x + (victim.deathDir ?? 1) * 8, victim.y, 34 * scale, 12, 'blood', bloodCol, 140, 3.4, 0.56);
      spawnParticles(ctx, victim.x, victim.y, 34 * scale, 4, 'spark', '#ffe8a8', 110, 2.8, 0.24);
    } else if (deathKind === 'cleave') {
      // Wide diagonal torso slash spray
      spawnParticles(ctx, victim.x, victim.y, 32 * scale, 16, 'blood', bloodCol, 165, 3.8, 0.6);
      spawnParticles(ctx, victim.x, victim.y, 34 * scale, 6, 'spark', '#fff0b8', 145, 3.2, 0.28);
    } else if (deathKind === 'crushed') {
      // Heavy turf dust & rubble eruption + impact shock ring
      spawnParticles(ctx, victim.x, victim.y, 6, 12, 'smoke', '#8e7e68', 135, 6.2, 0.58);
      spawnParticles(ctx, victim.x, victim.y, 12 * scale, 10, 'blood', bloodCol, 125, 3.5, 0.52);
    } else if (deathKind === 'burn_shock') {
      if (victim.deathVariant === 0) {
        spawnParticles(ctx, victim.x, victim.y, 32 * scale, 12, 'spark', '#7ef2ff', 140, 3.4, 0.45);
      } else {
        spawnParticles(ctx, victim.x, victim.y, 26 * scale, 10, 'smoke', '#2d2420', 85, 6.0, 0.65);
        spawnParticles(ctx, victim.x, victim.y, 28 * scale, 8, 'spark', '#ff8c24', 110, 3.2, 0.45);
      }
    } else {
      spawnParticles(
        ctx,
        victim.x,
        victim.y,
        (isHeadshot ? 52 : 28) * scale,
        isGiantOrBoss ? 12 : isHeadshot ? 12 : 7,
        'blood',
        bloodCol,
        isHeadshot ? 145 : 88,
        isGiantOrBoss ? 3.5 : 2.6,
        0.52
      );
    }

    // Crisp micro-hitstop + camera punch on User Controlled visceral executions!
    if (killer && killer.isUserControlled && isVisceralExec) {
      ctx.onHitStop?.(0.026);
      ctx.shakeCamera(3.4);
    }

    // Turf dust kickup on fatal impact
    spawnParticles(
      ctx,
      victim.x,
      victim.y,
      4,
      isGiantOrBoss ? 9 : 4,
      'smoke',
      '#8b7c68',
      isGiantOrBoss ? 105 : 58,
      isGiantOrBoss ? 6.8 : 3.8,
      0.5
    );
    if (ctx.bloodEnabled) {
      ctx.addGroundDecal({
        kind: stats.isDead ? 'undead_blood' : 'blood',
        x: victim.x + (victim.deathDir ?? 0) * (isGiantOrBoss ? 16 : 8),
        y: victim.y,
        angle: (Math.random() - 0.5) * 0.4,
        scale: isGiantOrBoss ? 1.25 : isVisceralExec ? 1.05 : 0.82,
        life: 22,
        maxLife: 22,
        color: bloodCol,
        unitType: victim.type,
      });
    }
  }

  // SW:L Pouncer Dead halves remaining pounce cooldown on kill (min 1.6s prevents infinite backline stun-locks!)
  if (killer && killer.type === 'pouncer_dead' && killer.state !== 'dead') {
    killer.pounceCooldown = Math.max(1.6, killer.pounceCooldown * 0.45);
  }

  if (killer) {
    ctx.onKill(killer.team, victim, isHeadshot);
  } else {
    ctx.onKill(victim.team === 'player' ? 'enemy' : 'player', victim, isHeadshot);
  }

  // Pyroblaze skin death explosion OR stacked pyro tags chain explosion (lazy Set allocation!)
  if (unitHasSkin(victim, 'pyroblaze') || victim.pyroTags > 0) {
    const visited = new Set<number>([victim.id]);
    if (unitHasSkin(victim, 'pyroblaze')) {
      const dmg = stats.role === 'giant' || stats.role === 'boss' ? 160 : 65;
      triggerPyroExplosion(ctx, victim.team, victim.x, victim.y, 125, dmg, visited);
    }
    if (victim.pyroTags > 0) {
      const tags = victim.pyroTags;
      victim.pyroTags = 0;
      const enemyOfVictim: Team = victim.team === 'player' ? 'enemy' : 'player';
      triggerPyroExplosion(ctx, enemyOfVictim, victim.x, victim.y, 115, 36 * tags, visited);
    }
  }

  // Salvage skin: BOTH dying Salvage units AND UC Salvage kills drop scaled 20g scrap!
  if (unitHasSkin(victim, 'salvage')) {
    const drops = getSalvageScrapDrops(victim.type);
    for (let i = 0; i < drops; i++) {
      ctx.spawnScrap(victim.x + (Math.random() - 0.5) * 60, victim.y, 20);
    }
  }
  if (killer && unitHasSkin(killer, 'salvage') && killer.isUserControlled) {
    const drops = getSalvageScrapDrops(victim.type);
    for (let i = 0; i < drops; i++) {
      ctx.spawnScrap(victim.x + (Math.random() - 0.5) * 50, victim.y, 20);
    }
  }

  // Endless Deads: Treasure Zombie loot explosion, Volatile acid blast, Toxic antidote & Necrotic Frost shatter!
  if (victim.team === 'enemy' && ctx.spawnLootPickup) {
    if (victim.endlessAffix === 'treasure') {
      ctx.spawnLootPickup(victim.x - 24, victim.y, 'gold_chest', 180, 0);
      ctx.spawnLootPickup(victim.x + 12, victim.y, 'heal_orb', 0, 0);
      ctx.spawnLootPickup(victim.x + 38, victim.y, Math.random() < 0.5 ? 'rage_scroll' : 'magikill_spark', 0, 0);
      ctx.spawnLootPickup(victim.x - 4, victim.y, 'relic_gem', 120, 5);
      spawnParticles(ctx, victim.x, victim.y, 28, 16, 'gold', '#ffe84d', 185, 4.8, 0.72);
      addFloatingText(ctx, victim.x, victim.y, 64, 'JACKPOT!', '#ffe44d', 1.35, 1.15);
      soundEngine.playVictory();
    } else if (victim.isChampion) {
      ctx.spawnLootPickup(victim.x - 16, victim.y, 'gold_chest', 220, 0);
      ctx.spawnLootPickup(victim.x + 20, victim.y, 'relic_gem', 120, 5);
    } else if (ctx.endlessMutator === 'toxic_fog' && victim.type === 'toxic_dead' && Math.random() < 0.32) {
      ctx.spawnLootPickup(victim.x, victim.y, 'heal_orb', 0, 0);
    } else if (Math.random() < 0.045) {
      const roll = Math.random();
      ctx.spawnLootPickup(
        victim.x,
        victim.y,
        roll < 0.42 ? 'gold_chest' : roll < 0.74 ? 'heal_orb' : roll < 0.9 ? 'rage_scroll' : 'magikill_spark',
        roll < 0.42 ? 95 : 0,
        0
      );
    }
  }
  if (victim.team === 'enemy' && victim.endlessAffix === 'banner_bearer') {
    victim.endlessAffix = undefined;
    soundEngine.playWarHorn('reinforce');
    ctx.shakeCamera(6.5);
    ctx.onGainEndlessEnergy?.(18);
    ctx.spawnLootPickup?.(victim.x, victim.y, 'gold_chest', 120, 0);
    addFloatingText(ctx, victim.x, victim.y, 62, 'BANNER DOWN!', '#d99bff', 1.2, 1.05);
    ctx.particles.push({
      x: victim.x,
      y: victim.y,
      z: 20,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 260,
      color: '#d99bff',
      alpha: 0.9,
      life: 0.5,
      maxLife: 0.5,
      gravity: 0,
      kind: 'ring',
    });
    spawnParticles(ctx, victim.x, victim.y, 32, 14, 'spark', '#ffe888', 175, 4.2, 0.55);
    for (let i = 0; i < ctx.units.length; i++) {
      const u = ctx.units[i];
      if (u.state === 'dead' || u.state === 'garrisoned') continue;
      if (Math.abs(u.x - victim.x) <= 260) {
        if (u.team === 'enemy') {
          u.stunTimer = Math.max(u.stunTimer, 2.2);
          u.slowTimer = Math.max(u.slowTimer, 3.2);
        } else {
          u.hp = Math.min(u.maxHp, u.hp + 60);
        }
      }
    }
  }
  if (victim.team === 'enemy' && victim.endlessAffix === 'volatile') {
    victim.endlessAffix = undefined; // prevent re-triggering
    ctx.particles.push({
      x: victim.x,
      y: victim.y,
      z: 18,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 112,
      color: '#a3ff38',
      alpha: 0.9,
      life: 0.4,
      maxLife: 0.4,
      gravity: 0,
      kind: 'ring',
    });
    spawnParticles(ctx, victim.x, victim.y, 24, 14, 'spark', '#b6ff38', 165, 4.4, 0.55);
    addFloatingText(ctx, victim.x, victim.y, 58, 'BOOM!', '#b6ff38', 1.25, 0.85);
    ctx.shakeCamera(4.5);
    for (let i = 0; i < ctx.units.length; i++) {
      const other = ctx.units[i];
      if (other.id === victim.id || other.state === 'dead' || other.state === 'garrisoned') continue;
      if (Math.abs(other.x - victim.x) <= 108) {
        const hitDmg = other.team === 'enemy' ? 95 : 22;
        applyDamageToUnit(ctx, null, other, hitDmg, {
          isMagic: true,
          fromSkinProc: true,
          knockback: other.team === 'enemy' ? 120 : 55,
          knockbackDir: other.x >= victim.x ? 1 : -1,
          deathCause: 'pyro',
        });
      }
    }
  }
  if (
    victim.team === 'enemy' &&
    ctx.endlessMutator === 'necrotic_frost' &&
    (victim.slowTimer > 0 || victim.freezeTimer > 0)
  ) {
    victim.slowTimer = 0;
    victim.freezeTimer = 0;
    spawnParticles(ctx, victim.x, victim.y, 24, 10, 'ice', '#b0f4ff', 145, 4.2, 0.5);
    for (let i = 0; i < ctx.units.length; i++) {
      const other = ctx.units[i];
      if (other.team !== 'enemy' || other.id === victim.id || other.state === 'dead' || other.state === 'garrisoned') continue;
      if (Math.abs(other.x - victim.x) <= 88) {
        other.slowTimer = Math.max(other.slowTimer, 2.0);
        applyDamageToUnit(ctx, null, other, 38, {
          isMagic: true,
          fromSkinProc: true,
          deathCause: 'shock',
        });
      }
    }
  }

  // Undead skin: reanimate as Dead or convert slain enemy (including enemy Deads & Minions, EXEMPTING final_boss!)
  if (victim.type !== 'final_boss') {
    if (unitHasSkin(victim, 'undead') && !stats.isDead) {
      const { deadType, dmg } = mapUndeadSpawn(victim.type);
      const spawned = ctx.spawnUnit(deadType, victim.team, victim.x, victim.y, {
        skin: 'classic',
        isSummonedSpell: true,
      });
      spawned.damage = dmg;
      addFloatingText(ctx, victim.x, victim.y, 50, 'REANIMATED!', '#8cf56c', 0.95, 0.9);
    } else if (killer && unitHasSkin(killer, 'undead') && killer.isUserControlled && killer.team !== victim.team) {
      const { deadType, dmg } = mapUndeadSpawn(victim.type);
      const spawned = ctx.spawnUnit(deadType, killer.team, victim.x, victim.y, {
        skin: 'classic',
        isSummonedSpell: true,
      });
      spawned.damage = dmg;
      addFloatingText(ctx, victim.x, victim.y, 50, 'CONVERTED!', '#8cf56c', 0.95, 0.9);
    }
  }
}

export function applyDamageToStatue(
  ctx: CombatContext,
  statue: StatueEntity,
  rawDamage: number,
  isRanged: boolean
): number {
  if (statue.hp <= 0) return 0;
  let dmg = rawDamage;
  // Authentic SW:L: Statues take 70% less damage from ranged attacks!
  if (isRanged) dmg *= 0.3;
  // Brief 90% DR right after reinforcements spawn
  if (statue.damageReductionTimer > 0) dmg *= 0.1;

  dmg = Math.max(1, Math.round(dmg));
  statue.hp = Math.max(0, statue.hp - dmg);
  statue.hitShake = 0.2;
  soundEngine.playStatueHit();
  spawnParticles(ctx, statue.x + (Math.random() - 0.5) * 40, 0.5, 40 + Math.random() * 60, 4, 'smoke', '#b8b2a6', 90, 5, 0.5);

  // Full-set Pyroblaze Statue explosion at 50% HP!
  if (statue.skinOverride === 'pyroblaze' && !statue.pyroExploded && statue.hp <= statue.maxHp * 0.5) {
    statue.pyroExploded = true;
    triggerPyroExplosion(ctx, statue.team, statue.x, 0.5, 280, 220);
  }
  // Full-set Salvage Statue drops 20 collectible scrap gold pickups at 50% HP!
  if (statue.skinOverride === 'salvage' && !statue.salvageDropped && statue.hp <= statue.maxHp * 0.5) {
    statue.salvageDropped = true;
    for (let i = 0; i < 20; i++) {
      ctx.spawnScrap(statue.x + (statue.team === 'player' ? 1 : -1) * (40 + Math.random() * 140), 0.25 + Math.random() * 0.5, 20);
    }
    ctx.onBanner('SALVAGE STATUE SCRAP DROP!', '#d99e45');
  }

  return dmg;
}

/**
 * Begins the Giant/Boss Earthquake stomp windup; the actual propagating EarthquakeWave
 * launches cleanly at visual stomp touchdown (giantStompP >= 0.56) in GameEngine.updateSingleUnit!
 */
export function performEarthquake(_ctx: CombatContext, caster: BattleUnit): void {
  caster.earthquakeAnimTimer = 0.72;
  caster.stompHitApplied = false;
  caster.isBlocking = false;
  if (caster.state === 'attack') {
    caster.state = 'idle';
    caster.attackAnimProgress = 0;
  }
}

export function castSpell(ctx: CombatContext, team: Team, spellId: SpellId): void {
  soundEngine.playSpellVoice(spellId);
  const statue = team === 'player' ? ctx.playerStatue : ctx.enemyStatue;
  const model = ctx.getStatueModel(team);
  const dir = team === 'player' ? 1 : -1;
  const spawnX = statue.x + dir * 70;
  const enemyTeam: Team = team === 'player' ? 'enemy' : 'player';

  switch (spellId) {
    case 'miner_hustle': {
      const dur = model === 'swords' ? 60 : 30;
      ctx.setGlobalBuff(team, 'minerHustle', dur);
      for (const u of ctx.units) {
        if (u.team === team && u.type === 'miner' && u.state !== 'dead') {
          spawnParticles(ctx, u.x, u.y, 30, 8, 'gold', '#ffe14d', 90, 4, 0.65);
        }
      }
      ctx.onBanner(team === 'player' ? 'MINER HUSTLE!' : 'ENEMY MINER HUSTLE!', '#f5c842');
      break;
    }
    case 'swordwrath_rage': {
      // Official SW:L: 10s base duration (20s with Swordwrath Statue + free Swordwrath at frontmost friendly unit!)
      const dur = model === 'swordwrath' ? 20 : 10;
      let frontX: number | null = null;
      for (const u of ctx.units) {
        if (u.team === team && u.state !== 'dead' && u.state !== 'garrisoned') {
          if (u.type !== 'miner') {
            if (frontX === null || (team === 'player' ? u.x > frontX : u.x < frontX)) {
              frontX = u.x;
            }
          }
          if (u.type === 'swordwrath' || u.type === 'clubman' || u.type === 'elite_swordwrath') {
            u.rageTimer = Math.max(u.rageTimer, dur);
            spawnParticles(ctx, u.x, u.y, 26, 8, 'spark', '#ff3b2f', 110, 4, 0.55);
          }
        }
      }
      if (model === 'swordwrath') {
        const freeX = frontX !== null ? frontX : spawnX;
        const freeSw = ctx.spawnUnit('swordwrath', team, freeX, 0.5, { isSummonedSpell: true });
        freeSw.rageTimer = dur;
        spawnParticles(ctx, freeX, 0.5, 26, 10, 'spark', '#ff3b2f', 115, 4, 0.55);
      }
      ctx.onBanner('SWORDWRATH RAGE!', '#ff4733');
      break;
    }
    case 'archidon_rain': {
      // Official SW:L: 10s base duration (20s + 2x arrow volleys with Archidon Statue!)
      const dur = model === 'archidon' ? 20 : 10;
      ctx.setGlobalBuff(team, 'archidonRain', dur);
      if (model === 'archidon') {
        ctx.spawnUnit('archidon', team, spawnX, 0.5, { isSummonedSpell: true });
      }
      ctx.onBanner('ARCHIDON RAIN!', '#f29f3d');
      break;
    }
    case 'spearton_madness': {
      // Official SW:L: 20s base (40s w/ Spearton Statue); does NOT force-refill lost spears!
      const dur = model === 'spearton' ? 40 : 20;
      for (const u of ctx.units) {
        if (u.team === team && (u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton') && u.state !== 'dead') {
          u.madnessTimer = Math.max(u.madnessTimer, dur);
          spawnParticles(ctx, u.x, u.y, 30, 8, 'spark', '#ff5733', 110, 4, 0.55);
        }
      }
      if (model === 'spearton') {
        ctx.spawnUnit('spearton', team, spawnX, 0.5, { isSummonedSpell: true });
      }
      ctx.onBanner('SPEARTON MADNESS!', '#e6392e');
      break;
    }
    case 'golden_archidon': {
      const count = model === 'king' ? 2 : 1;
      for (let i = 0; i < count; i++) {
        ctx.spawnUnit('golden_archidon', team, spawnX + dir * i * 28, 0.4 + i * 0.2, { isSummonedSpell: true });
      }
      ctx.onBanner('GOLDEN ARCHIDON SUMMONED!', '#ffd84d');
      break;
    }
    case 'heal_all': {
      // Official SW:L: HoT raining beams healing 100 HP per tick up to 100% HP & curing Poison!
      // Magikill Statue doubles duration (12s vs 6s)!
      const dur = model === 'magikill' ? 12 : 6;
      ctx.setGlobalBuff(team, 'healAll', dur);
      // Immediate first tick
      for (const u of ctx.units) {
        if (u.team === team && u.state !== 'dead') {
          const before = u.hp;
          u.hp = Math.min(u.maxHp, u.hp + 100);
          u.poisonTimer = 0;
          spawnParticles(ctx, u.x, u.y, 32, 6, 'circle', '#5ef28f', 65, 4, 0.6);
          if (u.hp > before) {
            addFloatingText(ctx, u.x, u.y, 50, `+${Math.round(u.hp - before)}`, '#5ef28f', 0.9, 0.7);
          }
        }
      }
      ctx.onBanner('HEAL ALL!', '#52e887');
      break;
    }
    case 'meric': {
      const count = model === 'meric' ? 2 : 1;
      for (let i = 0; i < count; i++) {
        ctx.spawnUnit('meric', team, spawnX + dir * i * 28, 0.45 + i * 0.15, { isSummonedSpell: true });
      }
      ctx.onBanner('MERIC SUMMONED!', '#6ed4ff');
      break;
    }
    case 'golden_spearton': {
      const count = model === 'king' ? 2 : 1;
      for (let i = 0; i < count; i++) {
        ctx.spawnUnit('golden_spearton', team, spawnX + dir * i * 32, 0.45 + i * 0.15, { isSummonedSpell: true });
      }
      ctx.onBanner('IS THERE NO ONE ELSE!', '#ffd24c');
      break;
    }
    case 'summon_elite': {
      // Official SW:L Summon The Elite: 4 fully-upgraded Speartons + 4 fully-upgraded Archidons (8 units, ZERO Swordwrath!)
      const lanes = [0.2, 0.4, 0.6, 0.8];
      for (let i = 0; i < 4; i++) {
        ctx.spawnUnit('elite_spearton', team, spawnX + dir * (28 + (i % 2) * 18), lanes[i], { isSummonedSpell: true });
      }
      for (let i = 0; i < 4; i++) {
        ctx.spawnUnit('elite_archidon', team, spawnX - dir * (12 + (i % 2) * 16), lanes[i], { isSummonedSpell: true });
      }
      ctx.onBanner('THE ELITE HAVE ARRIVED!', '#ff7d38');
      break;
    }
    case 'swordwrath_squad': {
      const lanes = [0.2, 0.4, 0.6, 0.8];
      for (let i = 0; i < 12; i++) {
        const col = Math.floor(i / 4);
        const row = i % 4;
        const sx = spawnX + dir * (16 + col * 24);
        const sy = lanes[row];
        ctx.spawnUnit('swordwrath', team, sx, sy, { isSummonedSpell: true });
      }
      spawnParticles(ctx, spawnX + dir * 36, 0.5, 34, 18, 'spark', '#ff4d38', 150, 4.5, 0.65);
      ctx.onBanner('劍士團出擊！×12', '#ff5733');
      break;
    }
    case 'raise_gold': {
      ctx.spawnRaiseGold(team);
      ctx.onBanner('GOLD MINE RAISED!', '#f5ce42');
      break;
    }
    case 'gold_windfall': {
      ctx.addGold(team, 2000);
      soundEngine.playGoldClink();
      spawnParticles(ctx, statue.x + dir * 30, 0.5, 110, 26, 'spark', '#ffe24d', 160, 4.8, 0.9);
      addFloatingText(ctx, statue.x + dir * 20, 0.5, 115, '+2000 GOLD!', '#ffe24d', 1.35, 1.25);
      ctx.onBanner('天降之財！+2,000 金幣！', '#ffd84d');
      break;
    }
    case 'pouncer_dead': {
      const count = model === 'kai' ? 2 : 1;
      for (let i = 0; i < count; i++) {
        ctx.spawnUnit('pouncer_dead', team, spawnX + dir * i * 24, 0.4 + i * 0.2, { isSummonedSpell: true });
      }
      break;
    }
    case 'toxic_dead': {
      const count = model === 'kai' ? 2 : 1;
      for (let i = 0; i < count; i++) {
        ctx.spawnUnit('toxic_dead', team, spawnX + dir * i * 24, 0.4 + i * 0.2, { isSummonedSpell: true });
      }
      break;
    }
    case 'training_haste': {
      const dur = model === 'swords' ? 40 : 20;
      ctx.setGlobalBuff(team, 'trainingHaste', dur);
      ctx.onBanner('TRAINING HASTE!', '#5eb8ff');
      break;
    }
    case 'statue_turret': {
      const dur = model === 'magikill' ? 40 : 20;
      // Official SW:L: Restores 50% of Statue max HP and activates defensive twin-eye turret lasers!
      statue.hp = Math.min(statue.maxHp, statue.hp + Math.round(statue.maxHp * 0.5));
      statue.turretTimer = Math.max(statue.turretTimer, dur);
      ctx.onBanner('STATUE TURRET ONLINE!', '#ff5268');
      break;
    }
    case 'stone_giant': {
      const count = model === 'kai' ? 2 : 1;
      for (let i = 0; i < count; i++) {
        ctx.spawnUnit('stone_giant', team, spawnX + dir * i * 48, 0.5, { isSummonedSpell: true });
      }
      ctx.onBanner('STONE GIANT SUMMONED!', '#b0bcc9');
      break;
    }
    case 'lightning_storm': {
      // Official SW:L: Reduces enemy HP down to 50% of maxHp (never halving below 50% maxHp) + inflicts Burn!
      ctx.shakeCamera(14);
      for (const u of ctx.units) {
        if (u.team === enemyTeam && u.state !== 'dead' && u.state !== 'garrisoned') {
          const halfMax = Math.round(u.maxHp * 0.5);
          const strikeDmg = u.hp > halfMax ? u.hp - halfMax : 0;
          ctx.particles.push({
            x: u.x,
            y: u.y,
            z: 0,
            vx: 0,
            vy: 0,
            vz: 0,
            size: 18,
            color: '#9ee8ff',
            alpha: 1,
            life: 0.35,
            maxLife: 0.35,
            gravity: 0,
            kind: 'lightning',
          });
          ctx.addGroundDecal({
            kind: 'scorch',
            x: u.x,
            y: u.y,
            angle: Math.random() * Math.PI * 2,
            scale: 0.85,
            life: 12,
            maxLife: 12,
          });
          applyDamageToUnit(ctx, null, u, strikeDmg, { isMagic: true, stunDuration: 0.8, fromSkinProc: true, deathCause: 'shock' });
          u.burnTimer = Math.max(u.burnTimer, 5.0);
          u.burnTickTimer = 0.8;
        }
      }
      ctx.onBanner('LIGHTNING STORM!', '#7dd3ff');
      break;
    }
    case 'kai_rider': {
      ctx.spawnUnit('kai_rider', team, spawnX, 0.5, { isSummonedSpell: true });
      ctx.onBanner('KAI RIDER RISES!', '#a66cff');
      break;
    }
    case 'griffon': {
      ctx.spawnUnit('griffon', team, spawnX, 0.5, { isSummonedSpell: true });
      ctx.shakeCamera(10);
      ctx.onBanner('GRIFFON THE GREAT!', '#ff4238');
      break;
    }
  }
}
