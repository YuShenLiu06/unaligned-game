import { DEFAULT_AUDIO_PREFS, type AudioPrefs } from './storage';
import type { ResidentId } from './types';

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
  | 'ally'
  | 'powerDown'
  | 'arcZap';

export type MusicMood = 'title' | 'calm' | 'tense' | 'tribunal' | 'ending';

export const MOOD_LABELS: Record<MusicMood, { title: string; subtitle: string }> = {
  title: { title: '雨夜序曲', subtitle: '秋雨 · 暖电钢 Amaj9' },
  calm: { title: '长明暖灯 ·《潮信》', subtitle: '三拍老调 · 112Hz 深夜共鸣' },
  tense: { title: '零点审计', subtitle: '101 终端 · 900ms 怀表滴答' },
  tribunal: { title: '午夜对质', subtitle: '88 BPM 心跳低频 · 群聊悬疑' },
  ending: { title: '清晨六点', subtitle: '黎明微光 ·《潮信》大七终章' },
};

const MOOD_STEP_MS: Record<MusicMood, number> = {
  title: 1260,
  calm: 840, // Authentic 3/4 waltz (~71 BPM) for《潮信》
  tense: 860,
  tribunal: 680, // ~88 BPM noir heartbeat
  ending: 1360,
};

const MOOD_BAR_BEATS: Record<MusicMood, number> = {
  title: 4,
  calm: 3, // True 3/4 waltz: strong - soft - half-beat rest (留白)
  tense: 4,
  tribunal: 4,
  ending: 4,
};

// Signature 4-bar harmonized upper motifs (Hz, null = intentional rest / 留白)
const MELODIC_MOTIFS: Record<MusicMood, Array<number | null>> = {
  title: [
    659.25, null, 554.37, 493.88,
    554.37, null, 493.88, 440.0,
    659.25, null, 739.99, 659.25,
    554.37, null, 493.88, null,
  ],
  //《潮信》authentic 3/4 waltz ("强-弱-半拍留白") harmonized strictly to Fmaj9 -> Em7 -> Dm9 -> Cmaj9
  calm: [
    659.25, 523.25, null, // Fmaj9: E5 - C5 - rest
    587.33, 493.88, null, // Em7:   D5 - B4 - rest (zero b6 clash!)
    659.25, 523.25, null, // Dm9:   E5 - C5 - rest
    783.99, 659.25, null, // Cmaj9: G5 - E5 - rest
  ],
  tense: [
    523.25, null, 440.0, null,
    466.16, null, 440.0, 392.0,
    440.0, null, 392.0, null,
    329.63, null, 392.0, null,
  ],
  tribunal: [
    587.33, 523.25, null, 466.16,
    523.25, null, 392.0, null,
    523.25, 466.16, null, 392.0,
    493.88, null, 392.0, null,
  ],
  ending: [
    659.25, 783.99, 987.77, null,
    880.0, 783.99, 659.25, null,
    659.25, 783.99, 880.0, null,
    783.99, 659.25, 1046.5, null,
  ],
};

const RESIDENT_VOICE_PROFILE: Record<
  ResidentId | 'ai' | 'system',
  { freq: number; endFreq: number; type: OscillatorType; vol: number }
> = {
  shenyan: { freq: 270, endFreq: 190, type: 'sine', vol: 0.017 },
  zhoumingcheng: { freq: 580, endFreq: 390, type: 'triangle', vol: 0.015 },
  suwan: { freq: 495, endFreq: 370, type: 'triangle', vol: 0.016 },
  chenzhou: { freq: 720, endFreq: 460, type: 'triangle', vol: 0.015 },
  guzhixia: { freq: 390, endFreq: 295, type: 'sine', vol: 0.016 },
  ai: { freq: 345, endFreq: 250, type: 'sine', vol: 0.015 },
  system: { freq: 440, endFreq: 320, type: 'triangle', vol: 0.012 },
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
    [103.83, 155.56, 196.0, 261.63, 293.66], // Abmaj7#11 suspense (C4 = 261.63Hz!)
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
  private stressFilter: BiquadFilterNode | null = null;
  private bgmGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private rainSource: AudioBufferSourceNode | null = null;
  private cachedRainBuffer: AudioBuffer | null = null;
  private stopFadeTimer: number | null = null;
  private stepTimer: number | null = null;
  private nextNoteTime = 0;
  private stepIndex = 0;
  private mood: MusicMood = 'title';
  private stressIntensity = 0;
  private inCrisis = false;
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
    if (this.ctx) {
      this.nextNoteTime = this.ctx.currentTime + 0.08;
    }
  }

  /**
   * Diegetic audio vertigo: under high suspicion/hallucination/token pressure or crisis,
   * gently muffles BGM & rain through a warm lowpass sweep while keeping UI SFX crisp.
   */
  public setStress(intensity: number, isCrisis = false): void {
    const clamped = Math.max(0, Math.min(1, intensity));
    if (
      Math.abs(clamped - this.stressIntensity) < 0.02 &&
      isCrisis === this.inCrisis
    ) {
      return;
    }
    this.stressIntensity = clamped;
    this.inCrisis = isCrisis;
    if (!this.ctx || !this.stressFilter) return;
    const now = this.ctx.currentTime;
    const cutoff = isCrisis
      ? 520
      : clamped < 0.35
        ? 18000
        : Math.round(18000 * Math.pow(0.042, (clamped - 0.35) / 0.65));
    this.stressFilter.frequency.setTargetAtTime(Math.max(480, cutoff), now, 0.35);
    this.stressFilter.Q.setTargetAtTime(isCrisis ? 2.2 : 0.7 + clamped * 0.9, now, 0.35);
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
        const stressFilter = ctx.createBiquadFilter();
        stressFilter.type = 'lowpass';
        stressFilter.frequency.value = 18000;
        stressFilter.Q.value = 0.7;

        const bgm = ctx.createGain();
        const rain = ctx.createGain();
        const sfx = ctx.createGain();

        // Warm studio convolution reverb (2.2s soft wooden room tail)
        const reverb = ctx.createConvolver();
        reverb.buffer = this.createImpulseResponse(ctx, 2.2, 2.6);
        const reverbWet = ctx.createGain();
        reverbWet.gain.value = 0.36;

        // Route BGM + Rain through diegetic stressFilter so high stress muffles ambience like vertigo
        bgm.connect(stressFilter);
        bgm.connect(reverb);
        reverb.connect(reverbWet);
        reverbWet.connect(stressFilter);
        rain.connect(stressFilter);
        stressFilter.connect(master);

        // Keep interactive SFX crisp above vertigo muffle
        sfx.connect(master);
        sfx.connect(reverb);

        master.connect(ctx.destination);

        this.masterGain = master;
        this.stressFilter = stressFilter;
        this.bgmGain = bgm;
        this.rainGain = rain;
        this.sfxGain = sfx;
        this.syncGains();
        this.setStress(this.stressIntensity, this.inCrisis);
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

  private createPinkRainBuffer(ctx: AudioContext, seconds = 6): AudioBuffer {
    const xfadeSamples = Math.floor(ctx.sampleRate * 0.25);
    const length = Math.floor(ctx.sampleRate * seconds);
    const rawLen = length + xfadeSamples;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const tmp = new Float32Array(rawLen);
      let b0 = 0,
        b1 = 0,
        b2 = 0,
        b3 = 0,
        b4 = 0,
        b5 = 0,
        b6 = 0;
      for (let i = 0; i < rawLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.035;
        b6 = white * 0.115926;
        const droplet = Math.random() > 0.9993 ? (Math.random() - 0.5) * 0.2 : 0;
        tmp[i] = pink + droplet;
      }
      // Equal-power 250ms overlap-add loop seam crossfade (zero audible click!)
      const out = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        if (i < xfadeSamples) {
          const t = i / xfadeSamples;
          const fadeIn = Math.sin(t * Math.PI * 0.5);
          const fadeOut = Math.cos(t * Math.PI * 0.5);
          out[i] = tmp[i]! * fadeIn + tmp[length + i]! * fadeOut;
        } else {
          out[i] = tmp[i]!;
        }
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

    // 2. Sample-Accurate Web Audio Lookahead Scheduler (zero timer jitter!)
    this.nextNoteTime = ctx.currentTime + 0.05;
    const lookaheadTick = () => {
      if (!this.isRunning || !this.ctx) return;
      if (this.ctx.state === 'running' && this.prefs.enabled) {
        // Recover cleanly after background-tab sleep without burst catch-up
        if (this.nextNoteTime < this.ctx.currentTime - 0.5) {
          this.nextNoteTime = this.ctx.currentTime + 0.05;
        }
        while (this.nextNoteTime < this.ctx.currentTime + 0.22) {
          this.scheduleBarStep(this.nextNoteTime);
          this.nextNoteTime += MOOD_STEP_MS[this.mood] / 1000;
        }
      }
      this.stepTimer = window.setTimeout(lookaheadTick, 75);
    };
    lookaheadTick();
  }

  private scheduleBarStep(startTime: number): void {
    if (!this.isRunning || !this.prefs.enabled || !this.ctx || this.ctx.state !== 'running') {
      return;
    }
    const prog = PROGRESSIONS[this.mood];
    const beatsPerBar = MOOD_BAR_BEATS[this.mood];
    const barIdx = Math.floor(this.stepIndex / beatsPerBar) % prog.length;
    const beatInBar = this.stepIndex % beatsPerBar;
    const phraseAlt = Math.floor(this.stepIndex / (beatsPerBar * prog.length)) % 2;
    const velocityBreath = phraseAlt === 1 ? 1.08 : 0.94;
    const chord = prog[barIdx]!;
    const motif = MELODIC_MOTIFS[this.mood];
    const motifNote = motif[this.stepIndex % motif.length];
    const stepSec = MOOD_STEP_MS[this.mood] / 1000;

    if (beatInBar === 0) {
      // Beat 1: Warm sustained low pad bass + lush Rhodes chord bloom
      this.playSubPad(
        chord[0]! / 2,
        stepSec * (beatsPerBar - 0.15),
        (this.mood === 'tribunal' ? 0.12 : 0.09) * velocityBreath,
        startTime
      );
      if (this.mood === 'calm' && barIdx % 2 === 0) {
        // Diegetic subtle 112Hz apartment resonance hum (Su Wan's motif)
        this.playSubPad(112, stepSec * 2.8, 0.032, startTime);
      }
      chord.slice(0, 4).forEach((freq, i) => {
        this.playRhodesVoice(
          freq,
          Math.max(1.6, stepSec * (beatsPerBar - 0.4)),
          (0.105 - i * 0.012) * velocityBreath,
          (i - 1.5) * 0.18,
          startTime + i * 0.036
        );
      });
      if (this.mood === 'tribunal') {
        this.playSubtleHeartbeat(startTime);
      }
    } else if (beatInBar === 1) {
      const pick = chord[this.mood === 'tense' ? 2 : 3]!;
      this.playRhodesVoice(pick, stepSec * 1.55, 0.072 * velocityBreath, 0.22, startTime);
      if (this.mood === 'tribunal') {
        this.playSubtleWatchTick(startTime);
      }
    } else if (beatInBar === 2) {
      if (beatsPerBar === 3) {
        // True 3/4 waltz beat 3: soft gentle breath chord-tone (留白感)
        if (phraseAlt === 1 && barIdx % 2 === 1) {
          this.playRhodesVoice(chord[4] ?? chord[2]!, stepSec * 1.3, 0.048, -0.22, startTime);
        }
      } else {
        const pick = chord[4] ?? chord[2]!;
        this.playRhodesVoice(pick, stepSec * 1.85, 0.078 * velocityBreath, -0.2, startTime);
        if (this.mood === 'tense') {
          this.playSubtleWatchTick(startTime);
        } else if (this.mood === 'tribunal') {
          this.playSubtleHeartbeat(startTime);
          this.playSubPad(chord[0]! / 2, stepSec * 1.75, 0.088, startTime);
        }
      }
    } else {
      // Beat 4 breath / passing bell harmonic (4/4 moods)
      if (this.mood === 'ending' || phraseAlt === 1) {
        const high = (chord[4] ?? chord[3]!) * (this.mood === 'ending' ? 2 : 1);
        this.playRhodesVoice(high, stepSec * 2.0, 0.062 * velocityBreath, 0.28, startTime);
      }
      if (this.mood === 'tense' || this.mood === 'tribunal') {
        this.playSubtleWatchTick(startTime);
      }
    }

    // Composed upper melody phrase (respects null beats as intentional 留白 rests!)
    if (typeof motifNote === 'number') {
      const leadVol =
        (this.mood === 'tribunal' ? 0.054 : this.mood === 'ending' ? 0.074 : 0.06) *
        velocityBreath;
      const octaveLift =
        phraseAlt === 1 && this.mood === 'calm' && barIdx === 3 && beatInBar === 0 ? 1.0 : 1.0;
      this.playLeadBell(
        motifNote * octaveLift,
        stepSec * 1.4,
        leadVol,
        beatInBar % 2 === 0 ? 0.25 : -0.22,
        startTime + 0.015
      );
    }

    this.stepIndex += 1;
  }

  private stopSoundscapeLoops(): void {
    this.isRunning = false;
    if (this.stepTimer !== null) {
      window.clearTimeout(this.stepTimer);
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

  private playSubPad(
    freq: number,
    durationSec: number,
    volume: number,
    startTime?: number
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain) return;
    const t0 = startTime ?? ctx.currentTime;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, t0);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(volume, t0 + 0.32);
    env.gain.exponentialRampToValueAtTime(0.0008, t0 + durationSec);
    osc.connect(lp);
    lp.connect(env);
    env.connect(this.bgmGain);
    osc.start(t0);
    osc.stop(t0 + durationSec + 0.05);
  }

  private playLeadBell(
    freq: number,
    durationSec: number,
    volume: number,
    pan = 0,
    startTime?: number
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain) return;
    const t0 = startTime ?? ctx.currentTime + 0.02;
    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const harmGain = ctx.createGain();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(freq * 3, t0);
    harmGain.gain.setValueAtTime(0.065, t0);
    harmGain.gain.exponentialRampToValueAtTime(0.002, t0 + 0.25);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(volume, t0 + 0.022);
    env.gain.exponentialRampToValueAtTime(0.0007, t0 + durationSec);

    osc.connect(env);
    harmonic.connect(harmGain);
    harmGain.connect(env);
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      env.connect(panner);
      panner.connect(this.bgmGain);
    } else {
      env.connect(this.bgmGain);
    }
    osc.start(t0);
    harmonic.start(t0);
    osc.stop(t0 + durationSec + 0.05);
    harmonic.stop(t0 + durationSec + 0.05);
  }

  private playRhodesVoice(
    freq: number,
    durationSec: number,
    volume: number,
    pan = 0,
    startTime?: number
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain) return;
    const t0 = startTime ?? ctx.currentTime;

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

  private playSubtleWatchTick(startTime?: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain) return;
    const now = startTime ?? ctx.currentTime;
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

  private playSubtleHeartbeat(startTime?: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain) return;
    const now = startTime ?? ctx.currentTime;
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

  /**
   * Subtle character-distinct typing voice pulse during dialogue reveal.
   */
  public playVoiceTick(speaker: ResidentId | 'ai' | 'system' = 'ai'): void {
    if (!this.prefs.enabled || this.prefs.sfxVolume <= 0.01) return;
    const nowMs = Date.now();
    if (nowMs - this.lastTypeTickAt < 64) return;
    this.lastTypeTickAt = nowMs;
    const ctx = this.ensureGraph();
    if (!ctx || ctx.state !== 'running') return;
    const profile = RESIDENT_VOICE_PROFILE[speaker] ?? RESIDENT_VOICE_PROFILE.ai;
    const jitter = (Math.random() - 0.5) * 32;
    this.playSfxTone(profile.freq + jitter, profile.endFreq, 0.024, profile.vol, profile.type);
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
        // High-dopamine counter-expose: deep timpani sub-impact + soaring harmonic fanfare
        this.playSfxTone(115.0, 48.0, 0.34, 0.14, 'sine', 0);
        this.playSfxTone(392.0, 392.0, 0.22, 0.07, 'triangle', 0);
        this.playSfxTone(493.88, 493.88, 0.26, 0.075, 'sine', 0.055);
        this.playSfxTone(587.33, 587.33, 0.32, 0.08, 'sine', 0.11);
        this.playSfxTone(783.99, 783.99, 0.44, 0.085, 'sine', 0.165);
        this.playSfxTone(987.77, 987.77, 0.56, 0.075, 'sine', 0.22);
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
      case 'powerDown':
        // Dramatic analog voltage sag + muffled thud when entering crisis
        this.playSfxTone(240, 42, 0.62, 0.13, 'sawtooth', 0);
        this.playSfxTone(120, 34, 0.55, 0.12, 'sine', 0.06);
        break;
      case 'arcZap':
        // Subtle brief electric static micro-arc crackle
        this.playSfxTone(1680, 420, 0.055, 0.04, 'sawtooth', 0);
        this.playSfxTone(2150, 760, 0.04, 0.025, 'triangle', 0.035);
        break;
    }
  }
}

export const soundEngine = new EditorialSoundscapeEngine();
