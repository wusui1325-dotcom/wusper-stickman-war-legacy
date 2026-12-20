import {
  BattleUnit,
  FloatingText,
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
  playerStatue: StatueEntity;
  enemyStatue: StatueEntity;
  bloodEnabled: boolean;
  tournamentAvatar?: TournamentAvatarId;
  shakeCamera: (amount: number) => void;
  spawnUnit: (
    type: UnitType,
    team: Team,
    x: number,
    y?: number,
    options?: { skin?: SkinId; isSummonedSpell?: boolean; summonerId?: number; isChampion?: boolean; customColor?: string }
  ) => BattleUnit;
  spawnScrap: (x: number, y: number, goldValue: number) => void;
  addGold: (team: Team, amount: number) => void;
  onKill: (killerTeam: Team, victim: BattleUnit, headshot: boolean) => void;
  onBanner: (text: string, color?: string) => void;
  spawnRaiseGold: (team: Team) => void;
  setGlobalBuff: (team: Team, buff: 'minerHustle' | 'trainingHaste' | 'archidonRain', duration: number) => void;
  getStatueModel: (team: Team) => string;
  nextProjectileId: () => number;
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
  for (let i = 0; i < count; i++) {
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
    stunDuration?: number;
    fromSkinProc?: boolean;
  } = {}
): number {
  if (target.state === 'dead' || target.state === 'garrisoned') return 0;

  let dmg = rawDamage;
  const targetStats = UNIT_STATS[target.type];

  // Official Stick War: Legacy User Control: directly controlled units deal 2x damage!
  if (attacker && attacker.isUserControlled && !opts.fromSkinProc) {
    dmg *= 2.0;
    // Official Tournament Archidon Avatar: User-Controlled Archidon deals +180% more damage!
    if (
      attacker.team === 'player' &&
      ctx.tournamentAvatar === 'archidon' &&
      (attacker.type === 'archidon' || attacker.type === 'golden_archidon' || attacker.type === 'elite_archidon')
    ) {
      dmg *= 2.8;
    }
  }

  // Official SW:L Giant deals 2.5x damage vs other Giants!
  if (
    attacker &&
    (attacker.type === 'giant' || attacker.type === 'griffon' || attacker.type === 'stone_giant') &&
    (targetStats.role === 'giant' || targetStats.role === 'boss') &&
    !opts.fromSkinProc
  ) {
    dmg *= 2.5;
  }

  // Official SW:L Savage skin: 1.3x damage vs Deads!
  if (attacker && attacker.skin === 'savage' && targetStats.isDead) {
    dmg *= 1.3;
  }

  // Official SW:L Headshot bonus (~3x base arrow damage: 10 -> 32)!
  if (opts.isHeadshot) {
    dmg *= 3.0;
  }

  // Official Tournament Giant Avatar: Giants unconditionally block every 3rd hit!
  if (
    target.team === 'player' &&
    ctx.tournamentAvatar === 'giant' &&
    (target.type === 'giant' || target.type === 'griffon' || target.type === 'stone_giant') &&
    !opts.fromSkinProc
  ) {
    target.hitsTakenCount = (target.hitsTakenCount || 0) + 1;
    if (target.hitsTakenCount % 3 === 0) {
      soundEngine.playShieldBlock();
      addFloatingText(ctx, target.x, target.y, 70 * target.sizeScale, 'BLOCK!', '#ffe866', 1.0, 0.65);
      spawnParticles(ctx, target.x + target.facing * 20, target.y, 44, 5, 'spark', '#ffe680', 95, 3.5, 0.35);
      return 0;
    }
  }

  // Blocking & Spearton shield mechanics
  if (!opts.isMagic && !opts.fromSkinProc) {
    const facingAttacker = !attacker || Math.sign(attacker.x - target.x) === target.facing;
    if (target.isBlocking && facingAttacker) {
      if (target.type === 'spearton' || target.type === 'golden_spearton' || target.type === 'elite_spearton') {
        dmg *= 0.3; // 70% damage reduction in Shield Wall!
        soundEngine.playShieldBlock();
        spawnParticles(ctx, target.x + target.facing * 12, target.y, 26, 4, 'spark', '#ffe680', 90, 3, 0.3);
      } else if (target.type === 'swordwrath' || target.type === 'clubman' || target.type === 'elite_swordwrath' || target.type === 'minion') {
        dmg *= 0.6; // Official SW:L 40% damage reduction!
        soundEngine.playShieldBlock();
      }
    } else if (target.blockChance > 0 && Math.random() < target.blockChance && facingAttacker) {
      // Upgraded Spearton passive shield block chance (10%/20%/30% complete block!)
      dmg = 0;
      soundEngine.playShieldBlock();
      spawnParticles(ctx, target.x + target.facing * 12, target.y, 26, 4, 'spark', '#e8eef5', 75, 3, 0.25);
      return 0;
    }
  }

  dmg = Math.max(1, Math.round(dmg));
  target.hp -= dmg;
  target.hitFlashTimer = 0.14;

  // Blood / hit visual feedback
  spawnParticles(
    ctx,
    target.x,
    target.y,
    24 * target.sizeScale,
    opts.isHeadshot ? 12 : 5,
    'blood',
    targetStats.isDead ? '#4f8f3b' : '#b81414',
    opts.isHeadshot ? 165 : 105,
    opts.isHeadshot ? 4.5 : 3.2,
    0.55
  );

  if (opts.isHeadshot) {
    addFloatingText(ctx, target.x, target.y, 58 * target.sizeScale, `HEADSHOT! -${dmg}`, '#ff3b3b', 1.25, 1.1);
  } else if (dmg >= 35 || (attacker && attacker.isUserControlled)) {
    addFloatingText(ctx, target.x + (Math.random() - 0.5) * 16, target.y, 44 * target.sizeScale, `-${dmg}`, '#ffe28a', 0.92, 0.72);
  }

  // Knockback & stun
  const kbResist = targetStats.knockbackResist ?? 0;
  const immuneStun =
    targetStats.stunImmune ||
    target.skin === 'savage' ||
    (target.isBlocking && (target.type === 'spearton' || target.type === 'golden_spearton'));

  if (opts.knockback && kbResist < 1 && !immuneStun) {
    const dir = attacker ? Math.sign(target.x - attacker.x) || attacker.facing : -target.facing;
    target.vx += dir * opts.knockback * (1 - kbResist);
  }
  if (opts.stunDuration && !immuneStun) {
    target.stunTimer = Math.max(target.stunTimer, opts.stunDuration);
    if (target.state !== 'crawling') target.state = 'stunned';
  }

  // Skin procs on attacker & defender (authentic 1:1 SW:L skins!)
  if (attacker && !opts.fromSkinProc) {
    // Ice skin: slow; UC short freeze (~1s, does not freeze living Giants)
    if (attacker.skin === 'ice') {
      const livingGiant = target.type === 'giant' || target.type === 'griffon' || target.type === 'final_boss';
      if (!livingGiant) {
        target.slowTimer = Math.max(target.slowTimer, 3.5);
        if (attacker.isUserControlled && !targetStats.stunImmune) {
          target.freezeTimer = Math.max(target.freezeTimer, 1.0);
          spawnParticles(ctx, target.x, target.y, 24, 6, 'ice', '#b8f2ff', 80, 4, 0.45);
        }
      }
    }

    // Lava skin on attacker: UC inflicts Burn DoT (13 seconds!)
    if (attacker.skin === 'lava' && attacker.isUserControlled) {
      target.burnTimer = Math.max(target.burnTimer, 13.0);
    }

    // Official SW:L Lava skin on defender: reflects 25% of ALL damage taken (including ranged arrows, excluding Magic Blast!)
    if (target.skin === 'lava' && !opts.isMagic && attacker.state !== 'dead') {
      const refl = Math.max(1, Math.round(dmg * 0.25));
      attacker.hp -= refl;
      attacker.hitFlashTimer = 0.1;
      spawnParticles(ctx, attacker.x, attacker.y, 22, 4, 'spark', '#ff7b24', 75, 3, 0.35);
      if (attacker.hp <= 0) handleUnitDeath(ctx, attacker, target, false);
    }

    // Official SW:L Vamp skin: 20% Life Drain on damage dealt
    if (attacker.skin === 'vamp' && attacker.hp > 0) {
      const heal = Math.round(dmg * 0.2);
      if (heal > 0) {
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
        spawnParticles(ctx, attacker.x, attacker.y, 24, 3, 'circle', '#e0244a', 45, 3, 0.4);
      }
    }

    // Official SW:L Voltaic skin: UC lightning deals 60 base up to 90 w/ charge (+10% splash); AI auto-releases at 100 charge!
    if (attacker.skin === 'voltaic') {
      if (attacker.isUserControlled) {
        const chargeBonus = Math.round((Math.min(100, attacker.voltaicCharge) / 100) * 30);
        attacker.voltaicCharge = 0;
        triggerVoltaicBolt(ctx, attacker, target, 60 + chargeBonus);
      } else {
        attacker.voltaicCharge += 34;
        if (attacker.voltaicCharge >= 100) {
          attacker.voltaicCharge = 0;
          triggerVoltaicBolt(ctx, attacker, target, 65);
        }
      }
    }

    // Pyroblaze skin: UC applies up to 5 explosive tags!
    if (attacker.skin === 'pyroblaze' && attacker.isUserControlled) {
      target.pyroTags = Math.min(5, target.pyroTags + 1);
      spawnParticles(ctx, target.x, target.y, 28, 3, 'spark', '#ff9e2c', 65, 3, 0.35);
    }
  }

  // Death check
  if (target.hp <= 0) {
    handleUnitDeath(ctx, target, attacker, !!opts.isHeadshot);
  }
  return dmg;
}

export function triggerVoltaicBolt(
  ctx: CombatContext,
  attacker: BattleUnit,
  primaryTarget: BattleUnit,
  damage: number
): void {
  soundEngine.playLightning();
  const x = primaryTarget.x;
  const y = primaryTarget.y;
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
  // Official SW:L Voltaic: full lightning damage to primary target, 10% splash to nearby foes!
  applyDamageToUnit(ctx, attacker, primaryTarget, damage, { isMagic: true, fromSkinProc: true });
  const splashDmg = Math.max(4, Math.round(damage * 0.1));
  for (const u of ctx.units) {
    if (u.id !== primaryTarget.id && u.team !== attacker.team && u.state !== 'dead' && u.state !== 'garrisoned') {
      if (Math.abs(u.x - x) < 95) {
        applyDamageToUnit(ctx, attacker, u, splashDmg, { isMagic: true, fromSkinProc: true });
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
  damage: number
): void {
  soundEngine.playMagicBlast();
  ctx.shakeCamera(7);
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
  for (const u of ctx.units) {
    if (u.team !== sourceTeam && u.state !== 'dead' && u.state !== 'garrisoned') {
      if (Math.abs(u.x - x) <= radius) {
        applyDamageToUnit(ctx, null, u, damage, { isMagic: true, knockback: 140, stunDuration: 0.5, fromSkinProc: true });
      }
    }
  }
}

export function handleUnitDeath(
  ctx: CombatContext,
  victim: BattleUnit,
  killer: BattleUnit | null,
  isHeadshot: boolean
): void {
  if (victim.state === 'dead') return;

  // Authentic Stick War: Legacy Dead crawling mechanic!
  if (
    !isHeadshot &&
    victim.state !== 'crawling' &&
    (victim.type === 'dead' || victim.type === 'riser_dead' || victim.type === 'toxic_dead') &&
    Math.random() < 0.42
  ) {
    victim.state = 'crawling';
    victim.hp = Math.round(victim.maxHp * 0.35);
    victim.moveSpeed *= 0.45;
    victim.damage = Math.max(4, Math.round(victim.damage * 0.7));
    addFloatingText(ctx, victim.x, victim.y, 35, 'CRAWLING!', '#7ec850', 0.85, 0.7);
    return;
  }

  victim.hp = 0;
  victim.state = 'dead';
  victim.deathTimer = 2.6;
  victim.isUserControlled = false;
  soundEngine.playUnitDeath(victim.type === 'giant' || victim.type === 'griffon' || victim.type === 'giant_dead' || victim.type === 'final_boss');

  if (killer) {
    ctx.onKill(killer.team, victim, isHeadshot);
  } else {
    ctx.onKill(victim.team === 'player' ? 'enemy' : 'player', victim, isHeadshot);
  }

  // Pyroblaze skin death explosion OR stacked pyro tags chain explosion!
  if (victim.skin === 'pyroblaze') {
    const dmg = victim.type === 'giant' ? 160 : 65;
    triggerPyroExplosion(ctx, victim.team, victim.x, victim.y, 125, dmg);
  }
  if (victim.pyroTags > 0) {
    const enemyOfVictim: Team = victim.team === 'player' ? 'enemy' : 'player';
    triggerPyroExplosion(ctx, enemyOfVictim, victim.x, victim.y, 115, 36 * victim.pyroTags);
  }

  // Salvage skin: UC kills drop collectible 20g scrap!
  if (killer && killer.skin === 'salvage' && killer.isUserControlled) {
    const drops = victim.type === 'giant' ? 4 : victim.type === 'spearton' ? 2 : 1;
    for (let i = 0; i < drops; i++) {
      ctx.spawnScrap(victim.x + (Math.random() - 0.5) * 40, victim.y, 20);
    }
  }

  // Undead skin: reanimate as Dead! (Non-user effect on victim takes precedence over killer UC per SW:L wiki!)
  const mapToDead = (t: UnitType): UnitType => {
    if (t === 'archidon') return 'toxic_dead';
    if (t === 'spearton' || t === 'elite_spearton' || t === 'golden_spearton') return 'spearton_dead';
    if (t === 'giant' || t === 'griffon') return 'giant_dead';
    return 'dead';
  };
  if (victim.skin === 'undead' && !UNIT_STATS[victim.type].isDead) {
    const deadType = mapToDead(victim.type);
    ctx.spawnUnit(deadType, victim.team, victim.x, victim.y, { skin: 'classic', isSummonedSpell: true });
    addFloatingText(ctx, victim.x, victim.y, 50, 'REANIMATED!', '#8cf56c', 0.95, 0.9);
  } else if (killer && killer.skin === 'undead' && killer.isUserControlled && !UNIT_STATS[victim.type].isDead) {
    const deadType = mapToDead(victim.type);
    ctx.spawnUnit(deadType, killer.team, victim.x, victim.y, { skin: 'classic', isSummonedSpell: true });
    addFloatingText(ctx, victim.x, victim.y, 50, 'CONVERTED!', '#8cf56c', 0.95, 0.9);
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

export function performEarthquake(ctx: CombatContext, caster: BattleUnit): void {
  caster.earthquakeAnimTimer = 0.72;
  soundEngine.playEarthquake();
  ctx.shakeCamera(13);
  const range = 440;
  const dir = caster.facing;

  // Jagged fissure particles along the ground
  for (let d = 40; d <= range; d += 36) {
    ctx.particles.push({
      x: caster.x + dir * d,
      y: caster.y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 26 + (d / range) * 14,
      color: '#524034',
      alpha: 1,
      life: 0.75,
      maxLife: 0.75,
      gravity: 0,
      kind: 'fissure',
    });
    spawnParticles(ctx, caster.x + dir * d, caster.y, 4, 3, 'smoke', '#8f7763', 70, 6, 0.5);
  }

  for (const u of ctx.units) {
    if (u.team === caster.team || u.state === 'dead' || u.state === 'garrisoned') continue;
    const dx = (u.x - caster.x) * dir;
    if (dx > 10 && dx <= range) {
      applyDamageToUnit(ctx, caster, u, caster.damage * 1.15, {
        knockback: 220,
        stunDuration: 1.5,
      });
    }
  }
}

export function castSpell(ctx: CombatContext, team: Team, spellId: SpellId): void {
  soundEngine.playSpellVoice(spellId);
  const statue = team === 'player' ? ctx.playerStatue : ctx.enemyStatue;
  const model = ctx.getStatueModel(team);
  const spawnX = team === 'player' ? statue.x + 70 : statue.x - 70;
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
      // Official SW:L: 10s base duration (20s with Swordwrath Statue!)
      const dur = model === 'swordwrath' ? 20 : 10;
      for (const u of ctx.units) {
        if (u.team === team && (u.type === 'swordwrath' || u.type === 'clubman' || u.type === 'elite_swordwrath') && u.state !== 'dead') {
          u.rageTimer = Math.max(u.rageTimer, dur);
          spawnParticles(ctx, u.x, u.y, 26, 8, 'spark', '#ff3b2f', 110, 4, 0.55);
        }
      }
      if (model === 'swordwrath') {
        ctx.spawnUnit('swordwrath', team, spawnX, 0.5, { isSummonedSpell: true });
      }
      ctx.onBanner('SWORDWRATH RAGE!', '#ff4733');
      break;
    }
    case 'archidon_rain': {
      // Official SW:L: 10s base duration (20s with Archidon Statue!)
      const dur = model === 'archidon' ? 20 : 10;
      ctx.setGlobalBuff(team, 'archidonRain', dur);
      if (model === 'archidon') {
        ctx.spawnUnit('archidon', team, spawnX, 0.5, { isSummonedSpell: true });
      }
      ctx.onBanner('ARCHIDON RAIN!', '#f29f3d');
      break;
    }
    case 'spearton_madness': {
      const dur = model === 'spearton' ? 40 : 20;
      for (const u of ctx.units) {
        if (u.team === team && (u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton') && u.state !== 'dead') {
          u.madnessTimer = Math.max(u.madnessTimer, dur);
          u.hasSpear = true;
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
        ctx.spawnUnit('golden_archidon', team, spawnX + i * 28, 0.4 + i * 0.2, { isSummonedSpell: true });
      }
      ctx.onBanner('GOLDEN ARCHIDON SUMMONED!', '#ffd84d');
      break;
    }
    case 'heal_all': {
      const mult = model === 'magikill' ? 1.0 : 0.65;
      for (const u of ctx.units) {
        if (u.team === team && u.state !== 'dead') {
          u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * mult));
          u.poisonTimer = 0;
          u.burnTimer = 0;
          u.slowTimer = 0;
          spawnParticles(ctx, u.x, u.y, 26, 7, 'circle', '#5ef28f', 75, 4, 0.6);
        }
      }
      ctx.onBanner('HEAL ALL!', '#52e887');
      break;
    }
    case 'meric': {
      const count = model === 'meric' ? 2 : 1;
      for (let i = 0; i < count; i++) {
        ctx.spawnUnit('meric', team, spawnX + i * 28, 0.45 + i * 0.15, { isSummonedSpell: true });
      }
      ctx.onBanner('MERIC SUMMONED!', '#6ed4ff');
      break;
    }
    case 'golden_spearton': {
      const count = model === 'king' ? 2 : 1;
      for (let i = 0; i < count; i++) {
        ctx.spawnUnit('golden_spearton', team, spawnX + i * 32, 0.45 + i * 0.15, { isSummonedSpell: true });
      }
      ctx.onBanner('IS THERE NO ONE ELSE!', '#ffd24c');
      break;
    }
    case 'summon_elite': {
      ctx.spawnUnit('elite_spearton', team, spawnX + 20, 0.35, { isSummonedSpell: true });
      ctx.spawnUnit('elite_spearton', team, spawnX + 20, 0.65, { isSummonedSpell: true });
      ctx.spawnUnit('elite_swordwrath', team, spawnX + 45, 0.28, { isSummonedSpell: true });
      ctx.spawnUnit('elite_swordwrath', team, spawnX + 45, 0.5, { isSummonedSpell: true });
      ctx.spawnUnit('elite_swordwrath', team, spawnX + 45, 0.72, { isSummonedSpell: true });
      ctx.spawnUnit('elite_archidon', team, spawnX - 10, 0.4, { isSummonedSpell: true });
      ctx.spawnUnit('elite_archidon', team, spawnX - 10, 0.6, { isSummonedSpell: true });
      ctx.onBanner('THE ELITE HAVE ARRIVED!', '#ff7d38');
      break;
    }
    case 'raise_gold': {
      ctx.spawnRaiseGold(team);
      ctx.onBanner('GOLD MINE RAISED!', '#f5ce42');
      break;
    }
    case 'pouncer_dead': {
      const count = model === 'kai' ? 2 : 1;
      for (let i = 0; i < count; i++) {
        ctx.spawnUnit('pouncer_dead', team, spawnX + i * 24, 0.4 + i * 0.2, { isSummonedSpell: true });
      }
      break;
    }
    case 'toxic_dead': {
      const count = model === 'kai' ? 2 : 1;
      for (let i = 0; i < count; i++) {
        ctx.spawnUnit('toxic_dead', team, spawnX + i * 24, 0.4 + i * 0.2, { isSummonedSpell: true });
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
      // Official SW:L: Restores 50% of Statue max HP and activates defensive turret laser!
      statue.hp = Math.min(statue.maxHp, statue.hp + Math.round(statue.maxHp * 0.5));
      statue.turretTimer = Math.max(statue.turretTimer, dur);
      ctx.onBanner('STATUE TURRET ONLINE!', '#ff5268');
      break;
    }
    case 'stone_giant': {
      const count = model === 'kai' ? 2 : 1;
      for (let i = 0; i < count; i++) {
        ctx.spawnUnit('stone_giant', team, spawnX + i * 48, 0.5, { isSummonedSpell: true });
      }
      ctx.onBanner('STONE GIANT SUMMONED!', '#b0bcc9');
      break;
    }
    case 'lightning_storm': {
      soundEngine.playLightning();
      ctx.shakeCamera(14);
      for (const u of ctx.units) {
        if (u.team === enemyTeam && u.state !== 'dead' && u.state !== 'garrisoned') {
          const strikeDmg = Math.max(20, Math.round(u.hp * 0.5));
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
          applyDamageToUnit(ctx, null, u, strikeDmg, { isMagic: true, stunDuration: 0.8, fromSkinProc: true });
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
