/**
 * Dual-mode romantic audio controller:
 * 1) Plays real audio if /music/yaad-lagla.mp3 exists OR user selects an MP3 file.
 * 2) Otherwise plays a C-minor romantic instrumental arrangement inspired by "Yad Lagla"
 *    (Cm -> Bb -> Eb -> G7 chords + melody) with optional gentle rain ambience.
 */
const NOTES = {
  G3: 196.0,
  Ab3: 207.65,
  Bb3: 233.08,
  C4: 261.63,
  D4: 293.66,
  Eb4: 311.13,
  F4: 349.23,
  G4: 392.0,
  Ab4: 415.3,
  Bb4: 466.16,
  C5: 523.25,
  D5: 587.33,
  Eb5: 622.25,
  F5: 698.46,
  G5: 783.99,
  Ab5: 830.61,
};

// C-minor accompaniment chords: Cm -> Bb -> Eb -> G7
const CHORDS = [
  [NOTES.C4, NOTES.Eb4, NOTES.G4, NOTES.C5],
  [NOTES.Bb3, NOTES.D4, NOTES.F4, NOTES.Bb4],
  [NOTES.Eb4, NOTES.G4, NOTES.Bb4, NOTES.Eb5],
  [NOTES.G3, NOTES.D4, NOTES.F4, NOTES.G4],
];

// Romantic slow melody phrase inspired by "Yad Lagla" (16th/8th step grid)
const MELODY_SEQ = [
  // "Yad lagla ga..."
  NOTES.C5, null, NOTES.D5, NOTES.Eb5, NOTES.F5, null, NOTES.Eb5, NOTES.D5,
  NOTES.C5, null, null, NOTES.Bb4, NOTES.C5, null, null, null,
  // "Rangal tujhyat yad lagla..."
  NOTES.Eb5, null, NOTES.F5, NOTES.G5, NOTES.Ab5, null, NOTES.G5, NOTES.F5,
  NOTES.Eb5, null, NOTES.D5, null, NOTES.C5, null, null, null,
  // "Vaas hyo usaat yei kasturicha..."
  NOTES.C5, NOTES.C5, NOTES.C5, NOTES.Bb4, NOTES.C5, null, NOTES.Eb5, NOTES.F5,
  NOTES.G5, null, NOTES.F5, NOTES.Eb5, NOTES.D5, null, NOTES.C5, null,
  // Gentle turnaround
  NOTES.Bb4, null, NOTES.C5, NOTES.D5, NOTES.Eb5, null, NOTES.D5, NOTES.C5,
  NOTES.G4, null, NOTES.Bb4, null, NOTES.C5, null, null, null,
];

export class RomanticSynth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.delay = null;
    this.filterNode = null;
    this.isPlaying = false;
    this.rainEnabled = true;
    this.rainGain = null;
    this.rainSource = null;

    this.stepIndex = 0;
    this.timerId = null;

    this.audioEl = new Audio();
    this.audioEl.loop = true;
    this.audioEl.volume = 0.78;
    this.hasCustomTrack = false;
    this.externalSongActive = false;
    this.trackLabel = 'Yad Lagla (Instrumental)';
    this._customUrl = null;

    this._probeBundledTrack();
  }

  async _probeBundledTrack() {
    try {
      const res = await fetch('/music/yaad-lagla.mp3', { method: 'HEAD' });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && (ct.startsWith('audio/') || ct.includes('octet-stream'))) {
        this.audioEl.src = '/music/yaad-lagla.mp3';
        this.hasCustomTrack = true;
        this.trackLabel = 'Yaad Lagla';
        if (this.isPlaying) {
          this._switchToRealAudio();
        }
      }
    } catch {
      // No bundled MP3 yet — gracefully use built-in Yaad Lagla instrumental
    }
  }

  loadCustomFile(file) {
    if (!file) return;
    if (this._customUrl) {
      URL.revokeObjectURL(this._customUrl);
    }
    this._customUrl = URL.createObjectURL(file);
    this.audioEl.src = this._customUrl;
    this.hasCustomTrack = true;
    this.trackLabel = file.name.replace(/\.[^/.]+$/, '');
    if (this.isPlaying) {
      this._switchToRealAudio();
    } else {
      this.start();
    }
  }

  _switchToRealAudio() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.audioEl.play().catch(() => {});
    this.setRainEnabled(this.rainEnabled);
  }

  _ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0001;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2600;

    this.delay = this.ctx.createDelay(1.0);
    this.delay.delayTime.value = 0.34;
    const feedback = this.ctx.createGain();
    feedback.gain.value = 0.28;

    this.delay.connect(feedback);
    feedback.connect(this.delay);

    filter.connect(this.master);
    filter.connect(this.delay);
    this.delay.connect(this.master);
    this.master.connect(this.ctx.destination);
    this.filterNode = filter;

    // Gentle filtered rainfall ambience buffer
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 2;
    const rainBuf = this.ctx.createBuffer(1, len, sampleRate);
    const ch = rainBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      ch[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = ch[i];
      ch[i] *= 2.4;
    }
    this.rainSource = this.ctx.createBufferSource();
    this.rainSource.buffer = rainBuf;
    this.rainSource.loop = true;

    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1150;
    rainFilter.Q.value = 0.65;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.0001;

    this.rainSource.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.master);
    this.rainSource.start();
  }

  setExternalSongActive(active) {
    this.externalSongActive = active;
    if (active && this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    } else if (
      !active &&
      this.isPlaying &&
      !this.hasCustomTrack &&
      !this.timerId
    ) {
      this._tick();
      this.timerId = window.setInterval(() => this._tick(), 310);
    }
    this.setRainEnabled(this.rainEnabled);
  }

  setRainEnabled(enabled) {
    this.rainEnabled = enabled;
    if (this.ctx && this.rainGain) {
      const now = this.ctx.currentTime;
      this.rainGain.gain.cancelScheduledValues(now);
      const targetVol = this.isPlaying && enabled
        ? this.hasCustomTrack || this.externalSongActive
          ? 0.09
          : 0.2
        : 0.0001;
      this.rainGain.gain.setTargetAtTime(targetVol, now, 0.35);
    }
  }

  start() {
    this._ensureContext();
    if (!this.ctx) return false;

    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    this.isPlaying = true;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.22, now, 0.45);
    this.setRainEnabled(this.rainEnabled);

    if (this.hasCustomTrack) {
      this.audioEl.play().catch(() => {});
    } else if (!this.externalSongActive && !this.timerId) {
      this._tick();
      this.timerId = window.setInterval(() => this._tick(), 310);
    }
    return true;
  }

  stop() {
    this.isPlaying = false;
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.hasCustomTrack) {
      this.audioEl.pause();
    }
    if (this.ctx && this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0.0001, now, 0.25);
    }
  }

  toggle() {
    if (this.isPlaying) {
      this.stop();
      return false;
    }
    return this.start();
  }

  playSparkleChime(freq = 783.99) {
    if (!this.isPlaying || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    osc.connect(gain);
    gain.connect(this.filterNode);
    osc.start(now);
    osc.stop(now + 0.95);
  }

  _playVoice(freq, duration, volume, type = 'triangle') {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + duration);
    osc.connect(gain);
    gain.connect(this.filterNode);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  _tick() {
    if (
      !this.isPlaying ||
      this.hasCustomTrack ||
      this.externalSongActive ||
      !this.ctx ||
      this.ctx.state !== 'running'
    ) {
      return;
    }

    // Lead melody voice
    const leadFreq = MELODY_SEQ[this.stepIndex % MELODY_SEQ.length];
    if (leadFreq) {
      this._playVoice(leadFreq, 0.85, 0.16, 'sine');
      this._playVoice(leadFreq * 0.5, 0.7, 0.06, 'triangle');
    }

    // Soft accompaniment chord arpeggio every 2 steps
    if (this.stepIndex % 2 === 0) {
      const chordIdx = Math.floor(this.stepIndex / 16) % CHORDS.length;
      const noteIdx = (this.stepIndex / 2) % CHORDS[chordIdx].length;
      const chordFreq = CHORDS[chordIdx][noteIdx];
      this._playVoice(chordFreq, 1.1, 0.09, 'triangle');
    }

    this.stepIndex += 1;
  }
}
