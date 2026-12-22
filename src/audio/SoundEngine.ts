export type BgmTrack =
  | 'none'
  | 'menu'
  | 'battle'
  | 'boss'
  | 'deads'
  | 'tournament'
  | 'shop'
  | 'stronghold'
  | 'oblivion'
  | 'ambush';

const AUDIO_BASE = '/audio/';

const CLIP_FILES = {
  // Hero & Spell Voices
  gold_spearton: ['gold_spearton_1.mp3', 'gold_spearton_2.mp3', 'gold_spearton_3.mp3', 'gold_spearton_4.mp3'],
  gold_archidon: ['gold_archidon_1.wav', 'gold_archidon_2.wav'],
  spearton_madness: ['spearton_madness.wav'],
  spearton_hold: ['spearton_hold.mp3'],
  swordwrath_rage: ['swordwrath_rage.wav'],
  archidon_rain: ['archidon_rain.mp3'],
  miner_hustle: ['miner_hustle.wav'],
  griffon_roar: ['griffon_roar.mp3'],
  earthquake: ['earthquake.mp3'],
  final_boss_laugh: ['final_boss_laugh.wav'],
  qte_charge: ['qte_i_will_end_this.wav'],
  qte_finish: ['qte_this_ends_now.wav'],
  final_boss_death: ['final_boss_death.mp3'],

  // War Horns
  horn_garrison: ['horn_garrison.mp3'],
  horn_defend: ['horn_defend.mp3'],
  horn_attack: ['horn_attack.mp3'],

  // Statue & Outcomes
  statue_hit: ['statue_hit_1.wav', 'statue_hit_2.wav', 'statue_hit_3.wav'],
  statue_destroy: ['statue_destroy.mp3'],
  statue_destroy_final: ['statue_destroy_final.mp3'],
  victory: ['victory.mp3'],
  defeat: ['defeat.mp3'],

  // Giants, Magic, Meric & Kai
  giant_thump: ['giant_thump.wav'],
  giant_attack: ['giant_attack_1.mp3', 'giant_attack_2.mp3'],
  giant_stomp: ['giant_stomp.mp3'],
  giant_death: ['giant_death.wav'],
  magikill_fulminate: ['magikill_fulminate.mp3'],
  magikill_blast: ['magikill_blast.wav'],
  magikill_fling: ['magikill_fling_1.wav', 'magikill_fling_2.wav'],
  magikill_summon: ['magikill_summon.wav'],
  magikill_voice: ['magikill_voice_1.mp3', 'magikill_voice_2.mp3'],
  meric_spawn: ['meric_spawn.wav'],
  meric_heal: ['meric_heal.wav'],
  meric_death: ['meric_death_1.wav', 'meric_death_2.wav'],
  kai_rider: ['kai_rider.wav'],
  kai_attack: ['kai_attack.wav'],
  dead_spawn: ['dead_spawn.wav'],

  // Combat & Economy SFX
  user_control: ['user_control.wav'],
  sword: ['sword_1.wav', 'sword_2.wav', 'sword_3.wav'],
  block: ['block_1.wav', 'block_2.wav', 'block_3.mp3', 'block_4.mp3'],
  headbutt: ['headbutt.wav'],
  bow: ['bow.wav'],
  bow_charge: ['bow_charge.wav'],
  arrow_hit: ['arrow_hit.wav'],
  arrow_land: ['arrow_land_1.wav', 'arrow_land_2.wav', 'arrow_land_3.wav'],
  mine: ['mine_1.wav', 'mine_2.wav'],
  gold_deposit: ['gold_deposit.wav'],
  die: ['die_1.wav', 'die_2.wav', 'die_3.wav'],

  // Spells
  spell_spawn_elite: ['spell_spawn_elite.mp3'],
  spell_lightning: ['spell_lightning.mp3'],
  spell_heal_all: ['spell_heal_all.wav'],
  spell_raise_gold: ['spell_raise_gold.mp3'],
  spell_pyro_boom: ['spell_pyro_boom.mp3'],

  // UI & Endless Deads
  ui_click: ['ui_click.wav'],
  ui_train: ['ui_train.wav'],
  ui_drawer_open: ['ui_drawer_open.wav'],
  ui_drawer_close: ['ui_drawer_close.wav'],
  ui_buy_spell: ['ui_buy_spell.mp3'],
  ui_equip_skin: ['ui_equip_skin.mp3'],
  ui_map: ['ui_map.wav'],
  endless_intro: ['endless_intro.mp3'],
  endless_intro_narration: ['endless_intro_narration.mp3'],
} as const;

export type AudioClipKey = keyof typeof CLIP_FILES;

const BGM_FILES: Record<Exclude<BgmTrack, 'none'>, string> = {
  menu: 'bgm_field_of_memories.mp3',
  battle: 'bgm_battle.mp3',
  boss: 'bgm_final_boss_swl.mp3',
  deads: 'bgm_endless_deads_full.mp3',
  tournament: 'bgm_tournament.mp3',
  shop: 'bgm_shop.mp3',
  stronghold: 'bgm_stronghold.mp3',
  oblivion: 'bgm_oblivion.mp3',
  ambush: 'bgm_ambush.mp3',
};

const PRELOAD_PRIORITY_KEYS: AudioClipKey[] = [
  'ui_click',
  'ui_train',
  'ui_drawer_open',
  'ui_drawer_close',
  'ui_buy_spell',
  'ui_equip_skin',
  'ui_map',
  'horn_garrison',
  'horn_defend',
  'horn_attack',
  'user_control',
  'sword',
  'block',
  'bow',
  'bow_charge',
  'arrow_hit',
  'arrow_land',
  'mine',
  'gold_deposit',
  'die',
  'statue_hit',
  'headbutt',
  'giant_attack',
  'giant_stomp',
  'giant_thump',
  'giant_death',
  'magikill_fulminate',
  'magikill_blast',
  'magikill_fling',
  'magikill_summon',
  'magikill_voice',
  'meric_spawn',
  'meric_heal',
  'meric_death',
  'kai_rider',
  'kai_attack',
  'dead_spawn',
  'spell_pyro_boom',
  'spell_lightning',
  'spell_heal_all',
  'spell_raise_gold',
  'spell_spawn_elite',
  'gold_spearton',
  'gold_archidon',
  'spearton_madness',
  'spearton_hold',
  'swordwrath_rage',
  'archidon_rain',
  'miner_hustle',
  'earthquake',
  'griffon_roar',
  'final_boss_laugh',
  'final_boss_death',
  'qte_charge',
  'qte_finish',
  'statue_destroy',
  'statue_destroy_final',
  'victory',
  'defeat',
  'endless_intro',
];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicVolume = 0.42;
  private sfxVolume = 0.72;
  private currentTrack: BgmTrack = 'none';
  private bgmAudio: HTMLAudioElement | null = null;
  private narrationAudio: HTMLAudioElement | null = null;
  private endlessIntroAudio: HTMLAudioElement | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private bufferCache = new Map<string, AudioBuffer>();
  private loadingBuffers = new Set<string>();
  private failedDecodeBuffers = new Set<string>();
  private preloadQueue: string[] = [];
  private activePreloads = 0;
  private readonly maxConcurrentPreloads = 4;
  private lastClipTime = new Map<string, number>();

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.createNoiseBuffer();
      // Preload ALL clips in background using a concurrency-limited priority queue
      this.preloadAllClips();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.bgmAudio && this.bgmAudio.paused && this.currentTrack !== 'none' && this.musicVolume > 0.01) {
      this.bgmAudio.play().catch(() => {});
    }
  }

  private preloadAllClips(): void {
    const allKeys: AudioClipKey[] = [
      ...PRELOAD_PRIORITY_KEYS,
      ...(Object.keys(CLIP_FILES) as AudioClipKey[]),
    ];
    this.preloadClips(allKeys);
  }

  private preloadClips(keys: AudioClipKey[]): void {
    const queued = new Set(this.preloadQueue);
    for (const k of keys) {
      for (const file of CLIP_FILES[k]) {
        if (
          !queued.has(file) &&
          !this.bufferCache.has(file) &&
          !this.loadingBuffers.has(file) &&
          !this.failedDecodeBuffers.has(file)
        ) {
          queued.add(file);
          this.preloadQueue.push(file);
        }
      }
    }
    this.drainPreloadQueue();
  }

  private drainPreloadQueue(): void {
    while (this.activePreloads < this.maxConcurrentPreloads && this.preloadQueue.length > 0) {
      const file = this.preloadQueue.shift()!;
      if (
        this.bufferCache.has(file) ||
        this.loadingBuffers.has(file) ||
        this.failedDecodeBuffers.has(file)
      ) {
        continue;
      }
      this.activePreloads++;
      this.loadBuffer(file).finally(() => {
        this.activePreloads--;
        this.drainPreloadQueue();
      });
    }
  }

  private async loadBuffer(file: string): Promise<AudioBuffer | null> {
    if (this.bufferCache.has(file)) return this.bufferCache.get(file)!;
    if (this.loadingBuffers.has(file) || this.failedDecodeBuffers.has(file) || !this.ctx) return null;
    this.loadingBuffers.add(file);
    try {
      const resp = await fetch(`${AUDIO_BASE}${file}`);
      if (!resp.ok) return null;
      const arr = await resp.arrayBuffer();
      try {
        const decoded = await this.ctx.decodeAudioData(arr);
        this.bufferCache.set(file, decoded);
        return decoded;
      } catch {
        // Browser WebAudio decoder couldn't decode this sample rate/codec; rely on HTMLAudio fallback
        this.failedDecodeBuffers.add(file);
        return null;
      }
    } catch {
      return null;
    } finally {
      this.loadingBuffers.delete(file);
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
  }

  public setVolumes(music: number, sfx: number): void {
    this.musicVolume = Math.max(0, Math.min(1, music));
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    if (this.sfxGain) this.sfxGain.gain.value = this.sfxVolume;
    if (this.bgmAudio) {
      this.bgmAudio.volume = this.musicVolume;
      if (this.musicVolume <= 0.01) this.bgmAudio.pause();
      else if (this.bgmAudio.paused && this.currentTrack !== 'none') this.bgmAudio.play().catch(() => {});
    }
    if (this.narrationAudio) {
      this.narrationAudio.volume = Math.max(0, Math.min(1, this.sfxVolume * 0.95));
    }
    if (this.endlessIntroAudio) {
      this.endlessIntroAudio.volume = Math.max(0, Math.min(1, this.sfxVolume * 0.9));
    }
  }

  public getCurrentTrack(): BgmTrack {
    return this.currentTrack;
  }

  public playTrack(track: BgmTrack): void {
    if (this.currentTrack === track) return;
    this.currentTrack = track;
    if (this.bgmAudio) {
      this.bgmAudio.pause();
      this.bgmAudio.currentTime = 0;
      this.bgmAudio = null;
    }
    if (track === 'none') return;
    const file = BGM_FILES[track];
    const audio = new Audio(`${AUDIO_BASE}${file}`);
    audio.loop = true;
    audio.volume = this.musicVolume;
    audio.preload = 'auto';
    this.bgmAudio = audio;
    if (this.musicVolume > 0.01) {
      audio.play().catch(() => {});
    }
  }

  public playClip(
    key: AudioClipKey,
    volume = 0.85,
    minIntervalMs = 55,
    pitchJitter = 0,
    baseRate = 1
  ): boolean {
    if (this.sfxVolume <= 0.01) return false;
    const nowMs = performance.now();
    const last = this.lastClipTime.get(key) || 0;
    if (nowMs - last < minIntervalMs) return true;
    this.lastClipTime.set(key, nowMs);

    const files = CLIP_FILES[key];
    const file = files[Math.floor(Math.random() * files.length)];
    const rate =
      pitchJitter > 0 ? Math.max(0.25, baseRate + (Math.random() - 0.5) * pitchJitter) : baseRate;

    if (this.ctx && this.sfxGain) {
      const buf = this.bufferCache.get(file);
      if (buf) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        if (rate !== 1) {
          src.playbackRate.value = rate;
        }
        const g = this.ctx.createGain();
        g.gain.value = volume;
        src.connect(g);
        g.connect(this.sfxGain);
        src.start();
        return true;
      }
      // Trigger immediate decode for zero-latency WebAudio playback on subsequent plays
      void this.loadBuffer(file);
    }

    // Immediate HTMLAudio fallback at ALL volumes so first play is NEVER silent!
    if (typeof Audio !== 'undefined') {
      const a = new Audio(`${AUDIO_BASE}${file}`);
      a.volume = Math.max(0, Math.min(1, this.sfxVolume * volume));
      if (rate !== 1) {
        a.playbackRate = rate;
      }
      a.play().catch(() => {});
      return true;
    }
    return false;
  }

  // ---- Synthesized Fallbacks ----

  private playTone(
    freq: number,
    type: OscillatorType,
    duration: number,
    volume: number,
    startTime: number,
    filterFreq = 2000
  ): void {
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  private playDrum(freq: number, duration: number, volume: number, startTime: number): void {
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.9, startTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.5, startTime + duration);
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playSnare(duration: number, volume: number, startTime: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, startTime);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }

  // ---- UI & Navigation Public API ----

  public playClick(): void {
    this.playUiClick();
  }

  public playUiClick(): void {
    this.unlock();
    if (this.playClip('ui_click', 0.65, 45)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(540, 'triangle', 0.06, 0.16, now, 1800);
    this.playTone(780, 'sine', 0.05, 0.1, now + 0.02, 2400);
  }

  public playDrawerToggle(open: boolean): void {
    this.unlock();
    const key: AudioClipKey = open ? 'ui_drawer_open' : 'ui_drawer_close';
    if (this.playClip(key, 0.72, 80)) return;
    this.playUiClick();
  }

  public playBuySpell(): void {
    this.unlock();
    if (this.playClip('ui_buy_spell', 0.82, 120)) return;
    this.playGoldClink();
  }

  public playEquipSkin(): void {
    this.unlock();
    if (this.playClip('ui_equip_skin', 0.82, 100)) return;
    this.playUiClick();
  }

  public playMapClick(): void {
    this.unlock();
    if (this.playClip('ui_map', 0.78, 120)) return;
    this.playUiClick();
  }

  public playUserControl(): void {
    this.unlock();
    if (this.playClip('user_control', 0.78, 150)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(523.25, 'triangle', 0.12, 0.14, now, 2200);
    this.playTone(783.99, 'triangle', 0.18, 0.16, now + 0.07, 2600);
  }

  public playEndlessIntro(): void {
    this.unlock();
    if (this.sfxVolume <= 0.01 || typeof Audio === 'undefined') return;
    if (this.endlessIntroAudio) {
      this.endlessIntroAudio.pause();
      this.endlessIntroAudio.currentTime = 0;
      this.endlessIntroAudio = null;
    }
    const audio = new Audio(`${AUDIO_BASE}${CLIP_FILES.endless_intro[0]}`);
    audio.volume = Math.max(0, Math.min(1, this.sfxVolume * 0.9));
    audio.onended = () => {
      if (this.endlessIntroAudio === audio) this.endlessIntroAudio = null;
    };
    this.endlessIntroAudio = audio;
    audio.play().catch(() => {});
  }

  public playEndlessIntroNarration(): void {
    this.unlock();
    if (this.narrationAudio) {
      this.narrationAudio.pause();
      this.narrationAudio.currentTime = 0;
      this.narrationAudio = null;
    }
    if (this.sfxVolume <= 0.01 || typeof Audio === 'undefined') return;
    const audio = new Audio(`${AUDIO_BASE}${CLIP_FILES.endless_intro_narration[0]}`);
    audio.volume = Math.max(0, Math.min(1, this.sfxVolume * 0.95));
    audio.onended = () => {
      if (this.narrationAudio === audio) this.narrationAudio = null;
    };
    this.narrationAudio = audio;
    audio.play().catch(() => {});
  }

  public stopEndlessIntroNarration(): void {
    if (this.narrationAudio) {
      this.narrationAudio.pause();
      this.narrationAudio.currentTime = 0;
      this.narrationAudio = null;
    }
    if (this.endlessIntroAudio) {
      this.endlessIntroAudio.pause();
      this.endlessIntroAudio.currentTime = 0;
      this.endlessIntroAudio = null;
    }
  }

  // ---- Combat & Voice Public API ----

  public playGoldClink(): void {
    if (this.playClip('gold_deposit', 0.55, 110)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(1380, 'sine', 0.09, 0.1, now, 4000);
  }

  public playPickaxe(): void {
    if (this.playClip('mine', 0.38, 120, 0.12)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(940, 'triangle', 0.06, 0.08, now, 2800);
  }

  public playSwordSlash(): void {
    if (this.playClip('sword', 0.45, 70, 0.15)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playSnare(0.1, 0.16, now);
  }

  public playShieldBlock(): void {
    if (this.playClip('block', 0.52, 80, 0.12)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(640, 'square', 0.1, 0.12, now, 2200);
  }

  public playHeadbutt(): void {
    if (this.playClip('headbutt', 0.85, 120)) return;
    this.playGiantSmash();
  }

  public playBowCharge(): void {
    if (this.playClip('bow_charge', 0.55, 160, 0.08)) return;
    if (!this.ctx) return;
    this.playTone(260, 'triangle', 0.16, 0.08, this.ctx.currentTime, 1200);
  }

  public playBowShoot(): void {
    if (this.playClip('bow', 0.35, 65, 0.14)) return;
    if (!this.ctx) return;
    this.playTone(380, 'triangle', 0.08, 0.1, this.ctx.currentTime, 1400);
  }

  public playArrowLand(): void {
    if (this.playClip('arrow_land', 0.42, 65, 0.14)) return;
    if (!this.ctx) return;
    this.playDrum(120, 0.06, 0.1, this.ctx.currentTime);
  }

  public playArrowHit(headshot = false): void {
    if (!headshot && this.playClip('arrow_hit', 0.42, 65, 0.12)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (headshot) {
      this.playClip('arrow_hit', 0.72, 40);
      this.playTone(880, 'sawtooth', 0.11, 0.2, now, 3200);
      this.playTone(1320, 'triangle', 0.16, 0.18, now + 0.03, 4000);
    } else {
      this.playDrum(140, 0.07, 0.12, now);
    }
  }

  public playSpearThrow(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playSnare(0.18, 0.22, now);
    this.playTone(260, 'sawtooth', 0.16, 0.14, now, 1100);
  }

  public playMagicBlast(): void {
    // Strictly reserved for Magikill Blast: Fulminate voice + blast + fling!
    this.playClip('magikill_fulminate', 0.78, 1400);
    const blastPlayed = this.playClip('magikill_blast', 0.75, 160);
    this.playClip('magikill_fling', 0.65, 160, 0.08);
    if (blastPlayed || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playDrum(58, 0.45, 0.34, now);
    this.playSnare(0.32, 0.28, now);
  }

  public playPyroExplosion(): void {
    if (this.playClip('spell_pyro_boom', 0.86, 100, 0.08)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playDrum(54, 0.42, 0.36, now);
    this.playSnare(0.3, 0.28, now);
  }

  public playDeadkaiReaper(): void {
    // Dark necromantic whoosh + lowered-pitch Kai attack (never Magikill "Fulminate!")
    const played = this.playClip('kai_attack', 0.8, 160, 0.1, 0.82);
    if (this.ctx && this.sfxVolume > 0.01) {
      const now = this.ctx.currentTime;
      this.playSnare(0.22, played ? 0.12 : 0.24, now);
      this.playTone(155, 'sawtooth', 0.24, played ? 0.08 : 0.16, now, 420);
    }
  }

  public playMagikillSummon(): void {
    if (this.playClip('magikill_summon', 0.72, 350)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(330, 'sine', 0.18, 0.14, now, 1800);
    this.playTone(495, 'triangle', 0.22, 0.14, now + 0.08, 2200);
  }

  public playMericHeal(): void {
    this.playClip('meric_heal', 0.65, 400);
  }

  public playMericDeath(): void {
    if (this.playClip('meric_death', 0.8, 250, 0.08)) return;
    this.playUnitDeath(false);
  }

  public playKaiAttack(): void {
    if (this.playClip('kai_attack', 0.82, 160, 0.08)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playSnare(0.18, 0.2, now);
    this.playTone(190, 'sawtooth', 0.18, 0.14, now, 650);
  }

  public playUnitDeath(isGiant = false): void {
    if (isGiant) {
      this.playClip('giant_death', 0.85, 300);
    } else {
      this.playClip('die', 0.45, 130, 0.14);
    }
  }

  public playGiantAttack(): void {
    if (this.playClip('giant_attack', 0.82, 160, 0.1)) return;
    this.playGiantSmash();
  }

  public playGiantStomp(): void {
    if (this.playClip('giant_stomp', 0.86, 220, 0.06)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playDrum(38, 0.5, 0.45, now);
    this.playSnare(0.28, 0.22, now);
  }

  public playGiantSmash(): void {
    if (this.playClip('giant_thump', 0.78, 180)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playDrum(44, 0.45, 0.42, now);
  }

  public playEarthquake(): void {
    if (this.playClip('earthquake', 0.92, 400)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playDrum(36, 0.75, 0.48, now);
    this.playSnare(0.55, 0.32, now);
  }

  public playFinalBossAwaken(): void {
    // Authentic Final Boss awakening: maniacal laugh + earthquake + heavy stomp (NOT Griffon roar!)
    this.unlock();
    this.playClip('final_boss_laugh', 0.98, 400);
    this.playClip('earthquake', 0.92, 400);
    this.playClip('giant_stomp', 0.85, 300);
  }

  public playLightning(): void {
    if (this.playClip('spell_lightning', 0.78, 110, 0.14)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playSnare(0.45, 0.34, now);
    this.playTone(1180, 'sawtooth', 0.14, 0.16, now, 3500);
    this.playDrum(42, 0.5, 0.32, now + 0.04);
  }

  public playLightningStorm(): void {
    if (this.playClip('spell_lightning', 0.95, 220, 0.06)) return;
    this.playLightning();
  }

  public playSpawnElite(): void {
    if (this.playClip('spell_spawn_elite', 0.95, 300)) return;
    this.playSpellCast();
  }

  public playRaiseGold(): void {
    if (this.playClip('spell_raise_gold', 0.9, 250)) return;
    this.playSpellCast();
  }

  public playHealAll(): void {
    if (this.playClip('spell_heal_all', 0.92, 250)) return;
    this.playClip('meric_heal', 0.9, 250);
  }

  public playStatueHit(): void {
    if (this.playClip('statue_hit', 0.74, 95, 0.1)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playDrum(72, 0.14, 0.2, now);
    this.playSnare(0.08, 0.16, now);
  }

  public playStatueDestroy(isFinal = false): void {
    const key: AudioClipKey = isFinal ? 'statue_destroy_final' : 'statue_destroy';
    if (this.playClip(key, 0.95, 300)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      this.playDrum(48 - i * 3, 0.35, 0.34, now + i * 0.14);
      this.playSnare(0.24, 0.24, now + i * 0.14);
    }
  }

  public playStatueCrumble(): void {
    this.playStatueDestroy(false);
  }

  public playWarHorn(
    kind: 'garrison' | 'defend' | 'attack' | 'reinforce' = 'attack',
    hasSpeartons = false
  ): void {
    this.unlock();
    if (this.sfxVolume <= 0.01) return;

    let played = false;
    if (kind === 'garrison') {
      played = this.playClip('horn_garrison', 0.86, 160);
    } else if (kind === 'defend') {
      played = this.playClip('horn_defend', 0.86, 160);
      if (hasSpeartons) {
        this.playClip('spearton_hold', 0.8, 1200);
      }
    } else if (kind === 'reinforce') {
      played = this.playClip('horn_attack', 0.82, 220, 0.04, 0.92);
    } else {
      played = this.playClip('horn_attack', 0.88, 160);
    }

    if (played || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (kind === 'garrison') {
      this.playTone(293.66, 'sawtooth', 0.25, 0.18, now, 750);
      this.playTone(220, 'sawtooth', 0.38, 0.2, now + 0.18, 700);
    } else if (kind === 'defend') {
      this.playTone(261.63, 'sawtooth', 0.22, 0.16, now, 800);
      this.playTone(293.66, 'sawtooth', 0.32, 0.18, now + 0.15, 850);
    } else if (kind === 'reinforce') {
      this.playTone(196, 'sawtooth', 0.35, 0.24, now, 650);
      this.playTone(233.08, 'sawtooth', 0.55, 0.26, now + 0.22, 700);
    } else {
      this.playTone(293.66, 'sawtooth', 0.18, 0.2, now, 900);
      this.playTone(349.23, 'sawtooth', 0.18, 0.22, now + 0.14, 980);
      this.playTone(440, 'sawtooth', 0.45, 0.24, now + 0.28, 1100);
    }
  }

  public playTrainReady(unitType?: string): void {
    const played = this.playClip('ui_train', 0.72, 120);
    if (unitType === 'magikill') {
      this.playClip('magikill_voice', 0.82, 1500);
    }
    if (played || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(587.33, 'triangle', 0.14, 0.14, now, 2200);
    this.playTone(880, 'triangle', 0.2, 0.14, now + 0.08, 2600);
  }

  public playSpellVoice(spellId: string): void {
    switch (spellId) {
      case 'golden_spearton':
        this.playClip('gold_spearton', 0.98, 200);
        return;
      case 'golden_archidon':
        this.playClip('gold_archidon', 0.95, 200);
        return;
      case 'spearton_madness':
        this.playClip('spearton_madness', 0.98, 300);
        return;
      case 'swordwrath_rage':
        this.playClip('swordwrath_rage', 0.95, 300);
        return;
      case 'archidon_rain':
        this.playClip('archidon_rain', 0.98, 300);
        return;
      case 'miner_hustle':
        this.playClip('miner_hustle', 0.92, 300);
        return;
      case 'meric':
        this.playClip('meric_spawn', 0.92, 300);
        return;
      case 'griffon':
        this.playClip('griffon_roar', 0.98, 400);
        return;
      case 'kai_rider':
        this.playClip('kai_rider', 0.95, 400);
        return;
      case 'pouncer_dead':
      case 'toxic_dead':
      case 'stone_giant':
        this.playClip('dead_spawn', 0.88, 250);
        return;
      case 'heal_all':
        this.playHealAll();
        return;
      case 'summon_elite':
        this.playSpawnElite();
        return;
      case 'swordwrath_squad':
        this.playClip('swordwrath_rage', 0.96, 250);
        return;
      case 'raise_gold':
      case 'gold_windfall':
        this.playRaiseGold();
        return;
      case 'lightning_storm':
        this.playLightningStorm();
        return;
      default:
        this.playSpellCast();
    }
  }

  public playSpellCast(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(440, 'sine', 0.25, 0.18, now, 2400);
    this.playTone(659.25, 'triangle', 0.3, 0.2, now + 0.08, 3000);
    this.playTone(880, 'sine', 0.38, 0.18, now + 0.16, 3600);
  }

  public playVictory(): void {
    this.unlock();
    if (this.playClip('victory', 0.94, 300)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [293.66, 369.99, 440, 587.33, 523.25, 587.33];
    const times = [0, 0.16, 0.32, 0.48, 0.72, 0.88];
    const durs = [0.18, 0.18, 0.18, 0.26, 0.16, 0.75];
    notes.forEach((f, idx) => {
      this.playTone(f, 'sawtooth', durs[idx], 0.2, now + times[idx], 1600);
      this.playTone(f * 0.5, 'triangle', durs[idx], 0.14, now + times[idx], 900);
    });
  }

  public playDefeat(): void {
    this.unlock();
    if (this.playClip('defeat', 0.94, 300)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [293.66, 261.63, 233.08, 196.0];
    notes.forEach((f, idx) => {
      this.playTone(f, 'sawtooth', 0.42, 0.18, now + idx * 0.28, 700);
    });
  }
}

export const soundEngine = new SoundEngine();
