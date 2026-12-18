import { DEFAULT_AUDIO_PREFS, type AudioPrefs } from './storage';

export type SoundCue =
  | 'hover'
  | 'tick'
  | 'typeTick'
  | 'draftWhisper'
  | 'redactedSlash'
  | 'pin'
  | 'compress'
  | 'flush'
  | 'bleedSpark'
  | 'alert'
  | 'unlock'
  | 'confabulate'
  | 'chime'
  | 'knock'
  | 'gavel'
  | 'expose'
  | 'betray'
  | 'ally';

export type MusicMood = 'title' | 'calm' | 'tense' | 'tribunal' | 'ending';

export const MOOD_LABELS: Record<MusicMood, { title: string; subtitle: string }> = {
  title: { title: '雨夜序曲', subtitle: '秋雨 · 暖电钢 Amaj9' },
  calm: { title: '长明暖灯', subtitle: '深夜公寓 · 慢板爵士电钢' },
  tense: { title: '零点审计', subtitle: '101 终端 · 低频脉冲与怀表滴答' },
  tribunal: { title: '午夜对质', subtitle: '群聊暗涌 · 心跳低频与小九悬疑' },
  ending: { title: '清晨六点', subtitle: '黎明微光 · 共振大七和弦' },
};

// Warm literary chord progressions (Hz)
const PROGRESSIONS: Record<MusicMood, number[][]> = {
  title: [
    [220.0, 277.18, 329.63, 415.3, 493.88], // Amaj9
    [185.0, 220.0, 277.18, 329.63, 415.3], // F#m9
    [146.83, 220.0, 277.18, 329.63, 369.99], // Dmaj9
    [164.81, 246.94, 293.66, 369.99, 440.0], // E13sus
  ],
  calm: [
    [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
    [164.81, 196.0, 246.94, 293.66, 392.0], // Em7
    [146.83, 220.0, 261.63, 329.63, 349.23], // Dm9
    [130.81, 196.0, 246.94, 293.66, 329.63], // Cmaj9
  ],
  tense: [
    [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
    [116.54, 174.61, 220.0, 261.63, 293.66], // Bbmaj9
    [196.0, 233.08, 293.66, 349.23, 440.0], // Gm9
    [110.0, 164.81, 196.0, 293.66, 329.63], // A7sus4
  ],
  tribunal: [
    [130.81, 155.56, 196.0, 233.08, 293.66], // Cm9 noir tension
    [103.83, 155.56, 196.0, 246.94, 293.66], // Abmaj7#11 suspense
    [174.61, 207.65, 261.63, 311.13, 392.0], // Fm9 interrogation
    [98.0, 146.83, 174.61, 207.65, 261.63], // G7b9sus unresolved
  ],
  ending: [
    [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9 high
    [220.0, 261.63, 329.63, 392.0, 493.88], // Am9
    [174.61, 261.63, 329.63, 392.0, 440.0], // Fmaj9
    [196.0, 246.94, 329.63, 440.0, 523.25], // G6/9
  ],
};

class EditorialSoundscapeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private rainSource: AudioBufferSourceNode | null = null;
  private cachedRainBuffer: AudioBuffer | null = null;
  private stopFadeTimer: number | null = null;
  private stepTimer: number | null = null;
  private stepIndex = 0;
  private mood: MusicMood = 'title';
  private prefs: AudioPrefs = { ...DEFAULT_AUDIO_PREFS };
  private isRunning = false;
  private lastTypeTickAt = 0;

  public getPrefs(): AudioPrefs {
    return { ...this.prefs };
  }

  public getMood(): MusicMood {
    return this.mood;
  }

  public isAudioUnlocked(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  public setPrefs(next: Partial<AudioPrefs>): void {
    this.prefs = {
      enabled: next.enabled ?? this.prefs.enabled,
      bgmVolume:
        typeof next.bgmVolume === 'number'
          ? Math.max(0, Math.min(1, next.bgmVolume))
          : this.prefs.bgmVolume,
      rainVolume:
        typeof next.rainVolume === 'number'
          ? Math.max(0, Math.min(1, next.rainVolume))
          : this.prefs.rainVolume,
      sfxVolume:
        typeof next.sfxVolume === 'number'
          ? Math.max(0, Math.min(1, next.sfxVolume))
          : this.prefs.sfxVolume,
    };
    this.syncGains();
    if (this.prefs.enabled) {
      if (this.stopFadeTimer !== null) {
        window.clearTimeout(this.stopFadeTimer);
        this.stopFadeTimer = null;
      }
      if (this.ctx && !this.isRunning) {
        this.startSoundscapeLoops();
      }
    } else if (this.isRunning) {
      if (this.stopFadeTimer !== null) window.clearTimeout(this.stopFadeTimer);
      this.stopFadeTimer = window.setTimeout(() => {
        this.stopFadeTimer = null;
        if (!this.prefs.enabled) this.stopSoundscapeLoops();
      }, 180);
    }
  }

  public setEnabled(enabled: boolean): void {
    this.setPrefs({ enabled });
  }

  public setMood(mood: MusicMood): void {
    if (this.mood === mood) return;
    this.mood = mood;
    this.stepIndex = 0;
  }

  /**
   * Call on first user click/keydown to unlock Web Audio & gently fade in BGM + Rain.
   */
  public unlockAndStart(): void {
    if (!this.prefs.enabled) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (this.prefs.enabled && !this.isRunning) {
          this.startSoundscapeLoops();
        }
      }).catch(() => {});
    } else if (!this.isRunning) {
      this.startSoundscapeLoops();
    }
  }

  private ensureGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        const ctx = new AudioCtx();
        this.ctx = ctx;

        const master = ctx.createGain();
        const bgm = ctx.createGain();
        const rain = ctx.createGain();
        const sfx = ctx.createGain();

        // Warm studio convolution reverb (2.2s soft wooden room tail)
        const reverb = ctx.createConvolver();
        reverb.buffer = this.createImpulseResponse(ctx, 2.2, 2.6);
        const reverbWet = ctx.createGain();
        reverbWet.gain.value = 0.34;

        bgm.connect(master);
        bgm.connect(reverb);
        reverb.connect(reverbWet);
        reverbWet.connect(master);

        rain.connect(master);
        sfx.connect(master);
        sfx.connect(reverb);

        master.connect(ctx.destination);

        this.masterGain = master;
        this.bgmGain = bgm;
        this.rainGain = rain;
        this.sfxGain = sfx;
        this.syncGains();
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  private createImpulseResponse(
    ctx: AudioContext,
    durationSec: number,
    decay: number
  ): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        const white = Math.random() * 2 - 1;
        // One-pole low-pass so reverb sounds warm like wood & wool, never metallic
        lp = lp * 0.72 + white * 0.28;
        data[i] = lp * env * 0.45;
      }
    }
    return buffer;
  }

  private createPinkRainBuffer(ctx: AudioContext, seconds = 5): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buffer.getChannelData(ch);
      let b0 = 0,
        b1 = 0,
        b2 = 0,
        b3 = 0,
        b4 = 0,
        b5 = 0,
        b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.035;
        b6 = white * 0.115926;
        // Subtle raindrop droplet transients
        const droplet = Math.random() > 0.9993 ? (Math.random() - 0.5) * 0.22 : 0;
        out[i] = pink + droplet;
      }
    }
    return buffer;
  }

  private syncGains(): void {
    if (!this.ctx || !this.masterGain || !this.bgmGain || !this.rainGain || !this.sfxGain) {
      return;
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.prefs.enabled ? 0.9 : 0.0001, now, 0.12);
    this.bgmGain.gain.setTargetAtTime(this.prefs.bgmVolume * 0.34, now, 0.18);
    this.rainGain.gain.setTargetAtTime(this.prefs.rainVolume * 0.24, now, 0.25);
    this.sfxGain.gain.setTargetAtTime(this.prefs.sfxVolume * 0.65, now, 0.08);
  }

  private startSoundscapeLoops(): void {
    const ctx = this.ctx;
    if (!ctx || !this.rainGain || this.isRunning) return;
    this.isRunning = true;

    // 1. Late-autumn gentle rain bed (cached pink noise buffer, zero main-thread re-synthesis)
    try {
      if (!this.cachedRainBuffer) {
        this.cachedRainBuffer = this.createPinkRainBuffer(ctx, 5);
      }
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = this.cachedRainBuffer;
      rainSrc.loop = true;

      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'lowpass';
      rainFilter.frequency.value = 1150;
      rainFilter.Q.value = 0.6;

      rainSrc.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      rainSrc.start();
      this.rainSource = rainSrc;
    } catch {
      // Ignore if context unavailable
    }

    // 2. Generative Warm Rhodes / Felt Piano Arpeggio Scheduler
    const playBarStep = () => {
      if (!this.isRunning || !this.prefs.enabled || !this.ctx || this.ctx.state !== 'running') {
        return;
      }
      const prog = PROGRESSIONS[this.mood];
      const barIdx = Math.floor(this.stepIndex / 4) % prog.length;
      const beatInBar = this.stepIndex % 4;
      const chord = prog[barIdx]!;

      if (beatInBar === 0) {
        // Warm low Rhodes root + lush chord bloom on beat 1
        this.playRhodesVoice(chord[0]! / 2, 3.6, 0.24, -0.15);
        chord.slice(0, 4).forEach((freq, i) => {
          this.playRhodesVoice(freq, 3.1, 0.11 - i * 0.012, (i - 1.5) * 0.18, i * 0.045);
        });
      } else if (beatInBar === 1) {
        // Gentle melody note
        const pick = chord[this.mood === 'tense' ? 2 : 3]!;
        this.playRhodesVoice(pick, 1.8, 0.09, 0.22);
      } else if (beatInBar === 2) {
        // Soft mid voice + optional subtle pocket-watch tick in tense mood
        const pick = chord[4] ?? chord[2]!;
        this.playRhodesVoice(pick, 2.2, 0.085, -0.2);
        if (this.mood === 'tense') {
          this.playSubtleWatchTick();
        } else if (this.mood === 'tribunal') {
          this.playSubtleHeartbeat();
          if (beatInBar === 2) this.playSubtleWatchTick();
        }
      } else {
        // Breath / passing bell tone on beat 4
        if (this.mood === 'ending' || this.stepIndex % 8 === 7) {
          const high = (chord[4] ?? chord[3]!) * (this.mood === 'ending' ? 2 : 1);
          this.playRhodesVoice(high, 2.5, 0.075, 0.28);
        }
        if (this.mood === 'tense') {
          this.playSubtleWatchTick();
        } else if (this.mood === 'tribunal') {
          this.playSubtleHeartbeat();
          if (beatInBar === 2) this.playSubtleWatchTick();
        }
      }

      this.stepIndex += 1;
    };

    playBarStep();
    this.stepTimer = window.setInterval(playBarStep, 1450);
  }

  private stopSoundscapeLoops(): void {
    this.isRunning = false;
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    if (this.rainSource) {
      try {
        this.rainSource.stop();
        this.rainSource.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.rainSource = null;
    }
  }

  private playRhodesVoice(
    freq: number,
    durationSec: number,
    volume: number,
    pan = 0,
    delaySec = 0
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain) return;
    const t0 = ctx.currentTime + delaySec;

    // Fundamental sine + gentle 2nd harmonic tine (classic warm Rhodes character)
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const tineGain = ctx.createGain();
    const env = ctx.createGain();
    const lp = ctx.createBiquadFilter();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t0);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, t0);

    tineGain.gain.setValueAtTime(0.16, t0);
    tineGain.gain.exponentialRampToValueAtTime(0.01, t0 + 0.35);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1600, t0);
    lp.frequency.exponentialRampToValueAtTime(620, t0 + durationSec);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(volume, t0 + 0.035);
    env.gain.exponentialRampToValueAtTime(0.0008, t0 + durationSec);

    osc1.connect(lp);
    osc2.connect(tineGain);
    tineGain.connect(lp);
    lp.connect(env);

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      env.connect(panner);
      panner.connect(this.bgmGain);
    } else {
      env.connect(this.bgmGain);
    }

    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(t0 + durationSec + 0.06);
    osc2.stop(t0 + durationSec + 0.06);
  }

  private playSubtleWatchTick(): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1420, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.018);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.024);
    osc.connect(gain);
    gain.connect(this.bgmGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  private playSubtleHeartbeat(): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain) return;
    const now = ctx.currentTime;
    const strike = (offset: number, vol: number, freq: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(36, now + offset + 0.14);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.linearRampToValueAtTime(vol, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + offset + 0.16);
      osc.connect(gain);
      gain.connect(this.bgmGain!);
      osc.start(now + offset);
      osc.stop(now + offset + 0.18);
    };
    strike(0, 0.14, 72);
    strike(0.19, 0.09, 62);
  }

  private playSfxTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    volume: number,
    type: OscillatorType = 'sine',
    delaySec = 0
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxGain) return;
    const t0 = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + durationSec);
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, t0);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + durationSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(t0);
    osc.stop(t0 + durationSec + 0.03);
  }

  public play(cue: SoundCue): void {
    if (!this.prefs.enabled || this.prefs.sfxVolume <= 0.01) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    if (!this.isRunning) {
      this.startSoundscapeLoops();
    }

    switch (cue) {
      case 'hover':
        this.playSfxTone(640, 520, 0.025, 0.018, 'sine');
        break;
      case 'tick':
        // Soft paper-tactile click
        this.playSfxTone(540, 310, 0.045, 0.05, 'triangle');
        this.playSfxTone(1080, 740, 0.02, 0.02, 'sine');
        break;
      case 'typeTick': {
        const nowMs = Date.now();
        if (nowMs - this.lastTypeTickAt < 62) return;
        this.lastTypeTickAt = nowMs;
        const jitter = (Math.random() - 0.5) * 45;
        this.playSfxTone(420 + jitter, 260, 0.022, 0.016, 'triangle');
        break;
      }
      case 'draftWhisper':
        this.playSfxTone(329.63, 392.0, 0.24, 0.04, 'sine', 0);
        this.playSfxTone(493.88, 523.25, 0.26, 0.03, 'sine', 0.05);
        break;
      case 'redactedSlash':
        this.playSfxTone(210, 118, 0.14, 0.055, 'triangle');
        break;
      case 'pin':
        // Warm wooden-Rhodes anchor lock chime
        this.playSfxTone(587.33, 587.33, 0.18, 0.075, 'sine', 0);
        this.playSfxTone(880.0, 880.0, 0.28, 0.065, 'sine', 0.065);
        break;
      case 'compress':
        // Paper fold descending-to-stable cadence
        this.playSfxTone(493.88, 369.99, 0.14, 0.065, 'triangle', 0);
        this.playSfxTone(329.63, 329.63, 0.24, 0.07, 'sine', 0.09);
        break;
      case 'flush':
        // Gentle dissolve fade
        this.playSfxTone(310, 130, 0.24, 0.065, 'sine', 0);
        this.playSfxTone(220, 95, 0.26, 0.04, 'triangle', 0.04);
        break;
      case 'bleedSpark':
        this.playSfxTone(659.25, 680.0, 0.22, 0.05, 'sine', 0);
        this.playSfxTone(664.0, 622.25, 0.26, 0.045, 'sine', 0.03);
        break;
      case 'confabulate':
        // Dreamy plum major-7th swell
        this.playSfxTone(329.63, 329.63, 0.32, 0.06, 'sine', 0);
        this.playSfxTone(415.3, 415.3, 0.34, 0.055, 'sine', 0.06);
        this.playSfxTone(493.88, 493.88, 0.38, 0.055, 'sine', 0.12);
        this.playSfxTone(622.25, 622.25, 0.44, 0.05, 'sine', 0.18);
        break;
      case 'unlock':
        // Triumphant warm 4-note chord arpeggio with reverb tail
        this.playSfxTone(440.0, 440.0, 0.35, 0.075, 'sine', 0);
        this.playSfxTone(554.37, 554.37, 0.38, 0.075, 'sine', 0.075);
        this.playSfxTone(659.25, 659.25, 0.42, 0.075, 'sine', 0.15);
        this.playSfxTone(880.0, 880.0, 0.55, 0.08, 'sine', 0.23);
        break;
      case 'alert':
        // Warm restrained low-brass warning (never harsh)
        this.playSfxTone(220.0, 196.0, 0.16, 0.065, 'triangle', 0);
        this.playSfxTone(196.0, 174.61, 0.22, 0.06, 'triangle', 0.13);
        break;
      case 'chime':
        this.playSfxTone(523.25, 523.25, 0.28, 0.06, 'sine', 0);
        this.playSfxTone(659.25, 659.25, 0.36, 0.055, 'sine', 0.08);
        break;
      case 'knock':
        // Authentic warm double wooden apartment door knock
        this.playSfxTone(165, 72, 0.075, 0.11, 'triangle', 0);
        this.playSfxTone(152, 68, 0.08, 0.095, 'triangle', 0.135);
        break;
      case 'gavel':
        // Deep tribunal opening resonance + metallic tension ping
        this.playSfxTone(130.81, 65.41, 0.32, 0.12, 'triangle', 0);
        this.playSfxTone(622.25, 587.33, 0.28, 0.055, 'sine', 0.05);
        break;
      case 'expose':
        // High-dopamine counter-expose harmonic surge
        this.playSfxTone(392.0, 392.0, 0.22, 0.07, 'triangle', 0);
        this.playSfxTone(493.88, 493.88, 0.26, 0.075, 'sine', 0.055);
        this.playSfxTone(587.33, 587.33, 0.32, 0.08, 'sine', 0.11);
        this.playSfxTone(783.99, 783.99, 0.44, 0.085, 'sine', 0.165);
        this.playSfxTone(987.77, 987.77, 0.56, 0.07, 'sine', 0.22);
        break;
      case 'betray':
        // Cold descending tritone & sub-drop when framing a neighbor
        this.playSfxTone(311.13, 220.0, 0.28, 0.085, 'triangle', 0);
        this.playSfxTone(185.0, 92.5, 0.42, 0.09, 'sine', 0.09);
        break;
      case 'ally':
        // Warm golden alliance chord swell
        this.playSfxTone(329.63, 329.63, 0.32, 0.07, 'sine', 0);
        this.playSfxTone(415.3, 415.3, 0.36, 0.07, 'sine', 0.065);
        this.playSfxTone(493.88, 493.88, 0.42, 0.075, 'sine', 0.13);
        this.playSfxTone(659.25, 659.25, 0.54, 0.075, 'sine', 0.195);
        break;
    }
  }
}

export const soundEngine = new EditorialSoundscapeEngine();
