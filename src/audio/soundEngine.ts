// Procedural Web Audio Synthesizer for Apex Pong
// Generates realistic wood/rubber paddle hits, hollow celluloid/ABS table bounces,
// net cord clips, serves, UI clicks, and stadium crowd reactions without external files.

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private volume = 0.72;
  private sfxEnabled = true;
  private crowdEnabled = true;
  private noiseBuffer: AudioBuffer | null = null;

  public configure(volume: number, sfxEnabled: boolean, crowdEnabled: boolean): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.sfxEnabled = sfxEnabled;
    this.crowdEnabled = crowdEnabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Crisp hollow ABS ping-pong ball bounce on wooden tournament table */
  public playTableBounce(intensity = 0.8): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const clamped = Math.max(0.15, Math.min(1.2, intensity));

    // Primary hollow resonant "tock"
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 1180 + Math.random() * 95 + clamped * 140;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.038);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28 * clamped, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.048);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);

    // Subtle high plastic click overtone
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(2750 + Math.random() * 180, now);
    osc2.frequency.exponentialRampToValueAtTime(1650, now + 0.02);

    gain2.gain.setValueAtTime(0.12 * clamped, now);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.024);

    osc2.connect(gain2);
    gain2.connect(this.masterGain);
    osc2.start(now);
    osc2.stop(now + 0.028);
  }

  /** Wood + rubber paddle impact: varies by speed, spin brush, and carbon crack */
  public playPaddleHit(options: {
    power?: number; // 0..1.3
    spin?: number; // 0..1
    isSmash?: boolean;
    isPush?: boolean;
  } = {}): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const power = Math.max(0.2, Math.min(1.3, options.power ?? 0.7));
    const spin = Math.max(0, Math.min(1, options.spin ?? 0.4));

    // Wood/carbon blade body thump
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = options.isSmash ? 'sawtooth' : 'triangle';

    const startFreq = options.isSmash ? 620 : options.isPush ? 390 : 480 + power * 110;
    const endFreq = options.isSmash ? 185 : 160;
    bodyOsc.frequency.setValueAtTime(startFreq + Math.random() * 30, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.055);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = options.isSmash ? 950 : 620;
    filter.Q.value = 1.6;

    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.42 * power, now + 0.0025);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);

    bodyOsc.connect(filter);
    filter.connect(bodyGain);
    bodyGain.connect(this.masterGain);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.075);

    // Rubber brush / friction "sssh-tck" for spin loops & flicks
    if (this.noiseBuffer && (spin > 0.25 || options.isSmash)) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2400 + spin * 1800, now);
      hp.Q.value = 1.8;

      const nGain = ctx.createGain();
      const brushVol = (0.14 + spin * 0.16) * Math.min(1.1, power);
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(brushVol, now + 0.004);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055 + spin * 0.03);

      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(this.masterGain);
      noise.start(now, Math.random() * 0.8, 0.1);
    }

    // Crisp ball-crack transient for hard drives/smashes
    if (options.isSmash || power > 0.9) {
      const crack = ctx.createOscillator();
      const cGain = ctx.createGain();
      crack.type = 'sine';
      crack.frequency.setValueAtTime(1950, now);
      crack.frequency.exponentialRampToValueAtTime(840, now + 0.025);
      cGain.gain.setValueAtTime(0.24 * power, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      crack.connect(cGain);
      cGain.connect(this.masterGain);
      crack.start(now);
      crack.stop(now + 0.035);
    }
  }

  /** Net cord clip / vibration */
  public playNetClip(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, now);
    bp.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 0.5, 0.12);
  }

  /** Point scored chime */
  public playPointChime(playerWonPoint: boolean): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const freqs = playerWonPoint ? [523.25, 659.25, 783.99] : [392.0, 311.13];

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.075;
      osc.frequency.setValueAtTime(f, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  /** Stadium crowd applause & roar on winners/smashes/match win */
  public playCrowdApplause(bigMoment = false): void {
    if (!this.crowdEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const duration = bigMoment ? 1.8 : 1.05;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(bigMoment ? 1150 : 950, now);
    bp.Q.value = 0.85;

    const gain = ctx.createGain();
    const peak = bigMoment ? 0.22 : 0.13;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.16);
    gain.gain.setValueAtTime(peak * 0.85, now + duration * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, 0, duration + 0.05);
  }

  /** Crisp UI button click */
  public playUiClick(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.025);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }
}

export const soundEngine = new SoundEngine();
