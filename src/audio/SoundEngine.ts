type BgmTrack = 'none' | 'menu' | 'battle' | 'boss' | 'deads' | 'tournament';

const AUDIO_BASE = '/audio/';

const CLIP_FILES = {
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
  giant_thump: ['giant_thump.wav'],
  giant_death: ['giant_death.wav'],
  magikill_fulminate: ['magikill_fulminate.mp3'],
  magikill_blast: ['magikill_blast.wav'],
  magikill_summon: ['magikill_summon.wav'],
  magikill_voice: ['magikill_voice_1.mp3', 'magikill_voice_2.mp3'],
  meric_spawn: ['meric_spawn.wav'],
  meric_heal: ['meric_heal.wav'],
  kai_rider: ['kai_rider.wav'],
  dead_spawn: ['dead_spawn.wav'],
  sword: ['sword_1.wav', 'sword_2.wav'],
  block: ['block_1.wav', 'block_2.wav'],
  headbutt: ['headbutt.wav'],
  bow: ['bow.wav'],
  arrow_hit: ['arrow_hit.wav'],
  mine: ['mine_1.wav', 'mine_2.wav'],
  gold_deposit: ['gold_deposit.wav'],
  die: ['die_1.wav', 'die_2.wav', 'die_3.wav'],
} as const;

export type AudioClipKey = keyof typeof CLIP_FILES;

const BGM_FILES: Record<Exclude<BgmTrack, 'none'>, string> = {
  menu: 'bgm_menu.mp3',
  battle: 'bgm_battle.mp3',
  boss: 'bgm_boss.mp3',
  deads: 'bgm_deads.mp3',
  tournament: 'bgm_tournament.mp3',
};

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicVolume = 0.42;
  private sfxVolume = 0.72;
  private currentTrack: BgmTrack = 'none';
  private bgmAudio: HTMLAudioElement | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private bufferCache = new Map<string, AudioBuffer>();
  private loadingBuffers = new Set<string>();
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
      // Preload core combat & hero voices in background
      this.preloadClips([
        'gold_spearton',
        'gold_archidon',
        'spearton_madness',
        'spearton_hold',
        'swordwrath_rage',
        'archidon_rain',
        'miner_hustle',
        'sword',
        'block',
        'bow',
        'arrow_hit',
        'mine',
        'gold_deposit',
        'die',
        'magikill_fulminate',
        'magikill_blast',
        'giant_thump',
        'earthquake',
        'griffon_roar',
        'qte_charge',
        'qte_finish',
      ]);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.bgmAudio && this.bgmAudio.paused && this.currentTrack !== 'none' && this.musicVolume > 0.01) {
      this.bgmAudio.play().catch(() => {});
    }
  }

  private preloadClips(keys: AudioClipKey[]): void {
    for (const k of keys) {
      for (const file of CLIP_FILES[k]) {
        this.loadBuffer(file);
      }
    }
  }

  private async loadBuffer(file: string): Promise<AudioBuffer | null> {
    if (this.bufferCache.has(file)) return this.bufferCache.get(file)!;
    if (this.loadingBuffers.has(file) || !this.ctx) return null;
    this.loadingBuffers.add(file);
    try {
      const resp = await fetch(`${AUDIO_BASE}${file}`);
      if (!resp.ok) return null;
      const arr = await resp.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(arr);
      this.bufferCache.set(file, decoded);
      return decoded;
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

  public playClip(key: AudioClipKey, volume = 0.85, minIntervalMs = 55, pitchJitter = 0): boolean {
    if (this.sfxVolume <= 0.01) return false;
    const nowMs = performance.now();
    const last = this.lastClipTime.get(key) || 0;
    if (nowMs - last < minIntervalMs) return true;
    this.lastClipTime.set(key, nowMs);

    const files = CLIP_FILES[key];
    const file = files[Math.floor(Math.random() * files.length)];

    if (this.ctx && this.sfxGain) {
      const buf = this.bufferCache.get(file);
      if (buf) {
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        if (pitchJitter > 0) {
          src.playbackRate.value = 1 + (Math.random() - 0.5) * pitchJitter;
        }
        const g = this.ctx.createGain();
        g.gain.value = volume;
        src.connect(g);
        g.connect(this.sfxGain);
        src.start();
        return true;
      }
      // Trigger lazy load for next time
      this.loadBuffer(file);
      // For major voice lines, also play via HTMLAudio immediately so first cast is ALWAYS voiced!
      if (volume >= 0.85) {
        const a = new Audio(`${AUDIO_BASE}${file}`);
        a.volume = Math.min(1, this.sfxVolume * volume);
        a.play().catch(() => {});
        return true;
      }
    }
    return false;
  }

  // ---- Synthesized Fallbacks & War Horns ----

  private playTone(freq: number, type: OscillatorType, duration: number, volume: number, startTime: number, filterFreq = 2000): void {
    if (!this.ctx || !this.sfxGain) return;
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
    if (!this.ctx || !this.sfxGain) return;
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
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain) return;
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

  // ---- Combat & Voice Public API ----

  public playClick(): void {
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(540, 'triangle', 0.06, 0.16, now, 1800);
    this.playTone(780, 'sine', 0.05, 0.1, now + 0.02, 2400);
  }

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

  public playBowShoot(): void {
    if (this.playClip('bow', 0.35, 65, 0.14)) return;
    if (!this.ctx) return;
    this.playTone(380, 'triangle', 0.08, 0.1, this.ctx.currentTime, 1400);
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
    this.playClip('magikill_fulminate', 0.75, 1400);
    if (this.playClip('magikill_blast', 0.72, 160)) return;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playDrum(58, 0.45, 0.34, now);
    this.playSnare(0.32, 0.28, now);
  }

  public playMagikillSummon(): void {
    this.playClip('magikill_summon', 0.65, 400);
  }

  public playMericHeal(): void {
    this.playClip('meric_heal', 0.55, 450);
  }

  public playUnitDeath(isGiant = false): void {
    if (isGiant) {
      this.playClip('giant_death', 0.85, 300);
    } else {
      this.playClip('die', 0.45, 130, 0.14);
    }
  }

  public playGiantSmash(): void {
    if (this.playClip('giant_thump', 0.75, 180)) return;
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

  public playLightning(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playSnare(0.45, 0.34, now);
    this.playTone(1180, 'sawtooth', 0.14, 0.16, now, 3500);
    this.playDrum(42, 0.5, 0.32, now + 0.04);
  }

  public playStatueHit(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.playDrum(72, 0.14, 0.2, now);
    this.playSnare(0.08, 0.16, now);
  }

  public playStatueCrumble(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      this.playDrum(48 - i * 3, 0.35, 0.34, now + i * 0.14);
      this.playSnare(0.24, 0.24, now + i * 0.14);
    }
  }

  public playWarHorn(kind: 'garrison' | 'defend' | 'attack' | 'reinforce' = 'attack'): void {
    this.unlock();
    if (kind === 'defend') {
      this.playClip('spearton_hold', 0.78, 1200);
    }
    if (!this.ctx || this.sfxVolume <= 0.01) return;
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
    if (unitType === 'magikill') {
      this.playClip('magikill_voice', 0.78, 1500);
      return;
    }
    if (!this.ctx) return;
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
        this.playClip('dead_spawn', 0.85, 250);
        return;
      case 'heal_all':
        this.playClip('meric_heal', 0.9, 250);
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
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [293.66, 261.63, 233.08, 196.0];
    notes.forEach((f, idx) => {
      this.playTone(f, 'sawtooth', 0.42, 0.18, now + idx * 0.28, 700);
    });
  }
}

export const soundEngine = new SoundEngine();
