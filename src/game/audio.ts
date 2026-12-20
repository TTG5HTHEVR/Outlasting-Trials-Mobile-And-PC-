/**
 * Procedural Web Audio Horror Engine (zero external audio dependencies)
 * Synthesizes dark sub-bass drones, fluorescent ballast buzz, wet/dry footsteps,
 * spatialized entity dragging steps, dynamic heartbeat, breaker clunks,
 * locker creaks, distant metallic groans, water drips, and jumpscare shriek.
 */
export class HorrorAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private tensionGain: GainNode | null = null;
  private buzzGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.78;
  private muted = false;
  private heartbeatTimer = 0;
  private dripTimer = 2.4;
  private groanTimer = 8.0;
  private initialized = false;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;
    this.masterGain.connect(this.ctx.destination);

    // Pre-generate 2s white/pinkish noise buffer for foley, drips, breaths, static
    const sr = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
    const data = this.noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99 * b0 + white * 0.08;
      b1 = 0.92 * b1 + white * 0.14;
      data[i] = Math.max(-1, Math.min(1, white * 0.55 + b0 + b1));
    }

    // Continuous dark sub-bass basement drone
    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.22;
    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 140;
    droneFilter.Q.value = 1.6;
    this.droneGain.connect(droneFilter);
    droneFilter.connect(this.masterGain);

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 41.2; // Low E1
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 41.85; // Eerie slow beating detune
    const osc3 = this.ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.value = 61.7; // Dissonant minor/tritone hint
    osc1.connect(this.droneGain);
    osc2.connect(this.droneGain);
    osc3.connect(this.droneGain);
    osc1.start();
    osc2.start();
    osc3.start();

    // Dynamic proximity tension string/pad
    this.tensionGain = this.ctx.createGain();
    this.tensionGain.gain.value = 0.0;
    const tensionFilter = this.ctx.createBiquadFilter();
    tensionFilter.type = 'bandpass';
    tensionFilter.frequency.value = 310;
    tensionFilter.Q.value = 2.8;
    this.tensionGain.connect(tensionFilter);
    tensionFilter.connect(this.masterGain);

    const tOsc1 = this.ctx.createOscillator();
    tOsc1.type = 'sawtooth';
    tOsc1.frequency.value = 110;
    const tOsc2 = this.ctx.createOscillator();
    tOsc2.type = 'sawtooth';
    tOsc2.frequency.value = 116.5; // Semitone dread
    tOsc1.connect(this.tensionGain);
    tOsc2.connect(this.tensionGain);
    tOsc1.start();
    tOsc2.start();

    // Subtle fluorescent electrical ballast hum
    this.buzzGain = this.ctx.createGain();
    this.buzzGain.gain.value = 0.018;
    const buzzFilter = this.ctx.createBiquadFilter();
    buzzFilter.type = 'bandpass';
    buzzFilter.frequency.value = 180;
    buzzFilter.Q.value = 3.5;
    this.buzzGain.connect(buzzFilter);
    buzzFilter.connect(this.masterGain);

    const buzzOsc = this.ctx.createOscillator();
    buzzOsc.type = 'sawtooth';
    buzzOsc.frequency.value = 60;
    buzzOsc.connect(this.buzzGain);
    buzzOsc.start();

    this.initialized = true;
  }

  public setVolume(vol: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.06);
    }
  }

  public updateAmbience(
    dt: number,
    threat: number,
    flickerEnergy: number,
    inGame: boolean,
  ): void {
    if (!this.ctx || !this.tensionGain || !this.buzzGain || !this.droneGain) return;
    const now = this.ctx.currentTime;

    this.droneGain.gain.setTargetAtTime(inGame ? 0.24 : 0.14, now, 0.25);
    this.tensionGain.gain.setTargetAtTime(inGame ? threat * threat * 0.24 : 0, now, 0.18);
    this.buzzGain.gain.setTargetAtTime(0.012 + flickerEnergy * 0.028, now, 0.05);

    if (!inGame) return;

    // Dynamic heartbeat accelerating with threat
    const bpm = 52 + threat * 92;
    this.heartbeatTimer -= dt;
    if (this.heartbeatTimer <= 0) {
      this.heartbeatTimer = 60 / bpm;
      if (threat > 0.14) {
        this.playHeartbeat(0.18 + threat * 0.52);
      }
    }

    // Randomized water drips echoing in dark corridors
    this.dripTimer -= dt;
    if (this.dripTimer <= 0) {
      this.dripTimer = 1.6 + Math.random() * 4.2;
      this.playWaterDrip();
    }

    // Distant unsettling metallic pipe groan / bang
    this.groanTimer -= dt;
    if (this.groanTimer <= 0) {
      this.groanTimer = 9.0 + Math.random() * 14.0;
      this.playDistantCreak();
    }
  }

  private playHeartbeat(strength: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const thump = (offset: number, freq: number, gain: number) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.16);
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.exponentialRampToValueAtTime(gain, now + offset + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.22);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + offset);
      osc.stop(now + offset + 0.24);
    };
    thump(0, 62, strength * 0.52);
    thump(0.21, 52, strength * 0.34);
  }

  public playFootstep(wet: boolean, sprint: boolean, crouch: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const gainLevel = crouch ? 0.07 : sprint ? 0.28 : 0.16;

    // Heel thud
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = wet ? 'bandpass' : 'lowpass';
    filter.frequency.value = wet ? 900 + Math.random() * 550 : 280 + Math.random() * 120;
    filter.Q.value = wet ? 1.4 : 0.8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainLevel, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (wet ? 0.18 : 0.11));

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 1.4, 0.22);
  }

  public playEntityStep(distance: number, pan: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || distance > 28) return;
    const now = this.ctx.currentTime;
    const atten = Math.pow(Math.max(0, 1 - distance / 28), 1.7);

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(this.masterGain);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180 + atten * 360;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(atten * 0.44, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    src.connect(filter);
    filter.connect(g);
    g.connect(panner);
    src.start(now, Math.random() * 1.2, 0.26);
  }

  public playFlashlightClick(on: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = on ? 1600 : 1200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now, 0.2, 0.06);
  }

  public playBreakerSwitch(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Heavy mechanical clunk
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.35, now);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(g1);
    g1.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);

    // Electrical arc burst + low hum swell
    const spark = this.ctx.createBufferSource();
    spark.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400;
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.24, now + 0.05);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    spark.connect(bp);
    bp.connect(g2);
    g2.connect(this.masterGain);
    spark.start(now + 0.05, 0.1, 0.42);
  }

  public playLockerDoor(opening: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(opening ? 190 : 260, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 340 : 120, now + 0.24);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 820;
    bp.Q.value = 6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.11, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playPickup(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playSpotStinger(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const freqs = [146.8, 155.6, 293.7, 311.1];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.88, now + 1.1);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1600, now);
      lp.frequency.exponentialRampToValueAtTime(260, now + 1.1);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.09, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.25);
    }
  }

  public playJumpscare(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Harsh dissonant brass/shriek cluster
    const freqs = [110, 116.5, 220, 311, 587, 830];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * 0.72, now + 1.3);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.4);
    }

    // Blown-out noise burst
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.5, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
    noise.connect(g);
    g.connect(this.masterGain);
    noise.start(now, 0, 1.25);
  }

  public playExitUnlock(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.setValueAtTime(180, now + 0.25);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.7);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.8);
  }

  private playWaterDrip(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    pan.connect(this.masterGain);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const base = 1100 + Math.random() * 750;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 2.1, now + 0.06);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.045, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(g);
    g.connect(pan);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  private playDistantCreak(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.8 - 0.9;
    pan.connect(this.masterGain);

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(72 + Math.random() * 45, now);
    osc.frequency.linearRampToValueAtTime(55 + Math.random() * 25, now + 1.4);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.08, now + 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
    osc.connect(lp);
    lp.connect(g);
    g.connect(pan);
    osc.start(now);
    osc.stop(now + 1.55);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}
