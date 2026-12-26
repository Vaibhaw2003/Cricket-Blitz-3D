/**
 * Mobile-optimized procedural Web Audio API sound engine for Cricket Blitz 3D.
 * Synthesizes:
 *   - Gentle continuous stadium crowd ambience under floodlights
 *   - Dual-layer leather-on-willow bat impact scaled by shot quality
 *   - Surface-aware pitch/grass ball bounce thuds
 *   - Bat whoosh, stumps shatter clatter, wicket crowd gasp
 *   - Multi-layer crowd cheering + Four/Six celebration chimes
 *   - Slow-motion replay transition sweep
 *   - Instant mute/unmute master gain bus (zero external audio files / zero 404s)
 */
export class AudioEngine {
  constructor(initialMuted = false) {
    this.ctx = null;
    this.muted = Boolean(initialMuted);
    this._noiseBuffer = null;
    this._masterGain = null;
    this._ambienceSrc = null;
    this._ambienceGain = null;
    this._ambienceActive = false;
    this._isPaused = false;
  }

  unlock() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this._masterGain = this.ctx.createGain();
        this._masterGain.gain.value = this.muted ? 0 : 1;
        this._masterGain.connect(this.ctx.destination);
        this._buildNoiseBuffer();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.muted && !this._isPaused) {
        this._startAmbience();
      }
    } catch {
      // Audio unavailable
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this._masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this._masterGain.gain.cancelScheduledValues(now);
      this._masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.04);
    }
    if (!this.muted && !this._isPaused) {
      this.unlock();
    }
  }

  setPaused(paused) {
    this._isPaused = Boolean(paused);
    if (this._ambienceGain && this.ctx) {
      const now = this.ctx.currentTime;
      this._ambienceGain.gain.cancelScheduledValues(now);
      this._ambienceGain.gain.setTargetAtTime(this._isPaused ? 0 : 0.042, now, 0.12);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _ready() {
    if (this.muted) return false;
    if (!this.ctx || this.ctx.state !== 'running') {
      this.unlock();
    }
    return Boolean(this.ctx && this._masterGain && this.ctx.state === 'running');
  }

  _buildNoiseBuffer() {
    if (!this.ctx) return;
    // Compact 1.5s mono buffer shared across all effects to save mobile RAM
    const len = Math.floor(this.ctx.sampleRate * 1.5);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this._noiseBuffer = buffer;
  }

  _startAmbience() {
    if (this._ambienceActive || !this.ctx || !this._noiseBuffer || !this._masterGain) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer;
      src.loop = true;

      // Warm stadium murmur bandpass (softened so SFX cut through cleanly)
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 390;
      filter.Q.value = 0.55;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.001;
      gain.gain.setTargetAtTime(0.042, this.ctx.currentTime, 0.6);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this._masterGain);
      src.start();

      this._ambienceSrc = src;
      this._ambienceGain = gain;
      this._ambienceActive = true;
    } catch {
      // Ignore if blocked before gesture
    }
  }

  playClick() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.042);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
    osc.connect(gain);
    gain.connect(this._masterGain);
    osc.start(now);
    osc.stop(now + 0.052);
  }

  playWhoosh() {
    if (!this._ready() || !this._noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(1180, now + 0.12);
    filter.Q.value = 1.4;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this._masterGain);
    src.start(now);
    src.stop(now + 0.18);
  }

  playBounce(impactVy = 5, surface = 'pitch') {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const isPitch = surface === 'pitch';
    const vol = Math.min(0.19, 0.045 + impactVy * 0.015) * (isPitch ? 1.0 : 0.72);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isPitch ? 162 : 118, now);
    osc.frequency.exponentialRampToValueAtTime(isPitch ? 54 : 42, now + 0.075);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(gain);
    gain.connect(this._masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playBatHit(quality = 'good') {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const power = quality === 'perfect' ? 1.0 : quality === 'good' ? 0.8 : 0.5;

    // Resonant English willow knock
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(quality === 'perfect' ? 560 : quality === 'good' ? 430 : 320, now);
    osc.frequency.exponentialRampToValueAtTime(122, now + 0.095);
    gain.gain.setValueAtTime(0.36 * power, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this._masterGain);
    osc.start(now);
    osc.stop(now + 0.13);

    // Sharp leather transient snap
    if (this._noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = quality === 'perfect' ? 2050 : 1250;
      bp.Q.value = 1.6;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.3 * power, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(this._masterGain);
      src.start(now);
      src.stop(now + 0.075);
    }
  }

  playStumpShatter() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [0, 0.042, 0.09, 0.145].forEach((offset, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(510 - i * 58 + Math.random() * 70, now + offset);
      osc.frequency.exponentialRampToValueAtTime(150, now + offset + 0.065);
      gain.gain.setValueAtTime(0.11, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.08);
      osc.connect(gain);
      gain.connect(this._masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.085);
    });
  }

  playCrowdCheer(intensity = 0.85) {
    if (!this._ready() || !this._noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.linearRampToValueAtTime(1120, now + 0.35);
    filter.frequency.linearRampToValueAtTime(720, now + 1.55);
    filter.Q.value = 0.68;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22 * intensity, now + 0.24);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.65);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this._masterGain);
    src.start(now);
    src.stop(now + 1.7);
  }

  playCelebration(type = 'four') {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    // Uplifting stadium broadcast chord chime (subtle, clean, mobile-friendly)
    const notes = type === 'six' ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + i * (type === 'six' ? 0.065 : 0.055);
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(type === 'six' ? 0.11 : 0.08, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + (type === 'six' ? 0.55 : 0.38));
      osc.connect(gain);
      gain.connect(this._masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.6);
    });
    this.playCrowdCheer(type === 'six' ? 1.15 : 0.8);
  }

  playReplayTransition(entering = true) {
    if (!this._ready() || !this._noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(entering ? 1400 : 320, now);
    lp.frequency.exponentialRampToValueAtTime(entering ? 320 : 1200, now + 0.28);
    lp.Q.value = 1.2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    src.connect(lp);
    lp.connect(gain);
    gain.connect(this._masterGain);
    src.start(now);
    src.stop(now + 0.34);
  }

  playWicketGroan() {
    if (!this._ready() || !this._noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(210, now + 0.68);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this._masterGain);
    src.start(now);
    src.stop(now + 0.76);
  }

  dispose() {
    if (this._ambienceSrc) {
      try {
        this._ambienceSrc.stop();
        this._ambienceSrc.disconnect();
      } catch {
        // Already stopped
      }
      this._ambienceSrc = null;
      this._ambienceActive = false;
    }
    if (this._ambienceGain) {
      try { this._ambienceGain.disconnect(); } catch {}
      this._ambienceGain = null;
    }
    if (this._masterGain) {
      try { this._masterGain.disconnect(); } catch {}
      this._masterGain = null;
    }
    this._noiseBuffer = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
