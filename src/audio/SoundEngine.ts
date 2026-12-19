/**
 * Pure procedural Web Audio API synthesizer for Kai Po Che!
 * Zero external audio files required: generates wind gusts, firki spool clicks,
 * string friction hiss/sparks, snap twangs, coin chimes, firework pops, and festive dhol stingers.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;

  // Continuous ambient/gameplay nodes
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private frictionGain: GainNode | null = null;
  private frictionFilter: BiquadFilterNode | null = null;
  private frictionOsc: OscillatorNode | null = null;
  private frictionOscGain: GainNode | null = null;

  private muted = false;
  private unlocked = false;
  private spoolAccum = 0;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      // Build shared 2-second filtered pink-ish noise buffer
      const length = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.16) * 0.45;
      }

      // Continuous wind bed
      const windSource = this.ctx.createBufferSource();
      windSource.buffer = this.noiseBuffer;
      windSource.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 280;
      this.windFilter.Q.value = 0.9;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.03;
      windSource.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      windSource.start();

      // Continuous string friction / spark sizzle during Pech
      const fricSource = this.ctx.createBufferSource();
      fricSource.buffer = this.noiseBuffer;
      fricSource.loop = true;
      this.frictionFilter = this.ctx.createBiquadFilter();
      this.frictionFilter.type = 'bandpass';
      this.frictionFilter.frequency.value = 2400;
      this.frictionFilter.Q.value = 2.6;
      this.frictionGain = this.ctx.createGain();
      this.frictionGain.gain.value = 0;
      fricSource.connect(this.frictionFilter);
      this.frictionFilter.connect(this.frictionGain);
      this.frictionGain.connect(this.masterGain);
      fricSource.start();

      // Taut string singing harmonic during heavy Pech tension
      this.frictionOsc = this.ctx.createOscillator();
      this.frictionOsc.type = 'sawtooth';
      this.frictionOsc.frequency.value = 620;
      const oscFilter = this.ctx.createBiquadFilter();
      oscFilter.type = 'bandpass';
      oscFilter.frequency.value = 1100;
      oscFilter.Q.value = 3.2;
      this.frictionOscGain = this.ctx.createGain();
      this.frictionOscGain.gain.value = 0;
      this.frictionOsc.connect(oscFilter);
      oscFilter.connect(this.frictionOscGain);
      this.frictionOscGain.connect(this.masterGain);
      this.frictionOsc.start();

      this.unlocked = true;
    } catch {
      // Audio unavailable
    }
  }

  public updateContinuous(
    dt: number,
    windSpeed: number,
    gustIntensity: number,
    spoolSpeed: number,
    inPech: boolean,
    frictionSpeed: number,
    tensionHeat: number,
    paused: boolean
  ): void {
    if (!this.ctx || !this.unlocked || this.muted || paused) {
      if (this.ctx && this.windGain && this.frictionGain && this.frictionOscGain) {
        const now = this.ctx.currentTime;
        this.windGain.gain.setTargetAtTime(0, now, 0.08);
        this.frictionGain.gain.setTargetAtTime(0, now, 0.05);
        this.frictionOscGain.gain.setTargetAtTime(0, now, 0.05);
      }
      return;
    }

    const now = this.ctx.currentTime;

    // Wind gust modulation
    if (this.windGain && this.windFilter) {
      const normWind = Math.min(1, windSpeed / 165);
      this.windFilter.frequency.setTargetAtTime(220 + normWind * 420 + gustIntensity * 260, now, 0.12);
      this.windGain.gain.setTargetAtTime(0.025 + normWind * 0.05 + gustIntensity * 0.075, now, 0.12);
    }

    // String friction hiss & tension whine during active Pech
    if (this.frictionGain && this.frictionFilter && this.frictionOsc && this.frictionOscGain) {
      if (inPech) {
        const normFric = Math.min(1, frictionSpeed / 3.8);
        this.frictionFilter.frequency.setTargetAtTime(1900 + normFric * 2600 + tensionHeat * 1400, now, 0.04);
        this.frictionGain.gain.setTargetAtTime(0.045 + normFric * 0.11, now, 0.04);
        this.frictionOsc.frequency.setTargetAtTime(480 + normFric * 340 + tensionHeat * 460, now, 0.05);
        this.frictionOscGain.gain.setTargetAtTime(0.008 + tensionHeat * 0.042, now, 0.05);
      } else {
        this.frictionGain.gain.setTargetAtTime(0, now, 0.05);
        this.frictionOscGain.gain.setTargetAtTime(0, now, 0.05);
      }
    }

    // Firki ratchet winding ticks while actively pulling/releasing string
    const absSpool = Math.abs(spoolSpeed);
    if (absSpool > 24) {
      const rate = Math.min(18, absSpool / 16);
      this.spoolAccum += dt * rate;
      if (this.spoolAccum >= 1) {
        this.spoolAccum -= 1;
        this.playSpoolClick(spoolSpeed > 0);
      }
    } else {
      this.spoolAccum = 0;
    }
  }

  private playSpoolClick(pullingIn: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = pullingIn ? 780 + Math.random() * 140 : 460 + Math.random() * 90;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, now + 0.025);
    gain.gain.setValueAtTime(0.032, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  public playSnap(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Sharp whipped crack transient
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1200;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.42, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.18);

    // Recoiling twang pitch-drop
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.24);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.24, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  public playDholCelebration(big = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Authentic festive dhol groove (bass dagga + treble tilli hits)
    const pattern: Array<{ t: number; type: 'low' | 'high'; vel: number }> = big
      ? [
          { t: 0, type: 'low', vel: 0.45 },
          { t: 0.14, type: 'high', vel: 0.28 },
          { t: 0.28, type: 'low', vel: 0.42 },
          { t: 0.39, type: 'high', vel: 0.32 },
          { t: 0.52, type: 'low', vel: 0.5 },
          { t: 0.66, type: 'high', vel: 0.3 },
          { t: 0.78, type: 'low', vel: 0.52 },
        ]
      : [
          { t: 0.04, type: 'low', vel: 0.38 },
          { t: 0.18, type: 'high', vel: 0.24 },
          { t: 0.32, type: 'low', vel: 0.42 },
        ];

    for (const hit of pattern) {
      const t = now + hit.t;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      if (hit.type === 'low') {
        osc.frequency.setValueAtTime(145, t);
        osc.frequency.exponentialRampToValueAtTime(62, t + 0.18);
        gain.gain.setValueAtTime(hit.vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.26);
      } else {
        osc.frequency.setValueAtTime(420, t);
        osc.frequency.exponentialRampToValueAtTime(210, t + 0.09);
        gain.gain.setValueAtTime(hit.vel, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.12);
      }
    }

    // Bright cheering/brass chord shimmer
    const notes = big ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + 0.08 + idx * 0.045;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (big ? 0.65 : 0.35));
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + (big ? 0.7 : 0.38));
    });

    // Subtle crowd cheer swell
    if (this.noiseBuffer) {
      const cheer = this.ctx.createBufferSource();
      cheer.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900, now + 0.06);
      filter.frequency.linearRampToValueAtTime(1450, now + 0.45);
      filter.Q.value = 1.1;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(big ? 0.18 : 0.1, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, now + (big ? 1.15 : 0.65));
      cheer.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      cheer.start(now);
      cheer.stop(now + (big ? 1.2 : 0.7));
    }
  }

  public playCoinPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [784, 1046.5, 1318.5];
    freqs.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playDheelCounterPing(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.12);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playFireworkPop(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.36);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    noise.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.45);
  }

  public playClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.05);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.unlocked = false;
    }
  }
}
