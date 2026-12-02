export type MusicStationId = 'sf-lofi' | 'bay-synth' | 'coastal-jazz' | 'pacific-ambient';

export interface MusicStation {
  id: MusicStationId;
  name: string;
  subtitle: string;
  bpm: number;
  chords: number[][]; // MIDI note numbers
  bassRoots: number[];
  leadScale: number[];
  hasBeat: boolean;
  style: 'lofi' | 'synth' | 'jazz' | 'ambient';
}

export const MUSIC_STATIONS: MusicStation[] = [
  {
    id: 'sf-lofi',
    name: 'Market St Lo-Fi',
    subtitle: 'Warm Rhodes & soft SF groove',
    bpm: 80,
    // Fmaj9 -> Em7 -> Dm9 -> Cmaj9
    chords: [
      [53, 57, 60, 64, 67],
      [52, 55, 59, 62, 66],
      [50, 53, 57, 60, 64],
      [48, 52, 55, 59, 62],
    ],
    bassRoots: [41, 40, 38, 36],
    leadScale: [69, 72, 74, 76, 79, 81],
    hasBeat: true,
    style: 'lofi',
  },
  {
    id: 'bay-synth',
    name: 'Bay Night Synth',
    subtitle: 'Analog arps & twilight pulse',
    bpm: 100,
    // Am9 -> Fmaj7 -> Cmaj7 -> G6
    chords: [
      [57, 60, 64, 67, 71],
      [53, 57, 60, 64, 69],
      [48, 52, 55, 59, 64],
      [55, 59, 62, 64, 67],
    ],
    bassRoots: [45, 41, 36, 43],
    leadScale: [69, 71, 72, 76, 79, 81],
    hasBeat: true,
    style: 'synth',
  },
  {
    id: 'coastal-jazz',
    name: 'Embarcadero Rhodes',
    subtitle: 'Neo-soul keys & mellow bass',
    bpm: 88,
    // Ebmaj9 -> Cm9 -> Fm9 -> Bb13
    chords: [
      [51, 55, 58, 62, 65],
      [48, 51, 55, 58, 62],
      [53, 56, 60, 63, 67],
      [46, 53, 56, 60, 62],
    ],
    bassRoots: [39, 36, 41, 34],
    leadScale: [70, 72, 74, 75, 79, 82],
    hasBeat: true,
    style: 'jazz',
  },
  {
    id: 'pacific-ambient',
    name: 'Pacific Fog Drift',
    subtitle: 'Beatless binaural highway calm',
    bpm: 64,
    // Dmaj9 -> Bm7 -> Gmaj9 -> Asus2
    chords: [
      [50, 54, 57, 61, 64],
      [47, 50, 54, 57, 61],
      [55, 59, 62, 66, 69],
      [45, 49, 52, 57, 59],
    ],
    bassRoots: [38, 35, 43, 33],
    leadScale: [69, 71, 73, 76, 78, 81],
    hasBeat: false,
    style: 'ambient',
  },
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Polyphonic Web Audio synthesizer & step sequencer for zero-latency,
 * copyright-free ALUMNI OS cabin music across all screens.
 */
export class CabinMusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private toneFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private isPlaying = false;
  private station: MusicStation = MUSIC_STATIONS[0];
  private volume = 0.55;
  private stepIndex = 0;
  private nextNoteTime = 0;
  private schedulerTimer: number | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 3;
      compressor.attack.value = 0.01;
      compressor.release.value = 0.25;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2600;
      filter.Q.value = 0.7;

      // Subtle stereo echo bus for spacious Prelude cabin feel
      const delayL = ctx.createDelay(1.0);
      const delayR = ctx.createDelay(1.0);
      delayL.delayTime.value = 0.26;
      delayR.delayTime.value = 0.37;

      const fbL = ctx.createGain();
      const fbR = ctx.createGain();
      fbL.gain.value = 0.24;
      fbR.gain.value = 0.22;

      const wetGain = ctx.createGain();
      wetGain.gain.value = 0.28;

      filter.connect(compressor);
      filter.connect(delayL);
      filter.connect(delayR);

      delayL.connect(fbL);
      fbL.connect(delayR);
      delayR.connect(fbR);
      fbR.connect(delayL);

      delayL.connect(wetGain);
      delayR.connect(wetGain);
      wetGain.connect(compressor);

      compressor.connect(master);
      master.connect(ctx.destination);

      // Create soft filtered noise buffer for hats/snare texture
      const sampleRate = ctx.sampleRate;
      const buf = ctx.createBuffer(1, sampleRate * 0.5, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.ctx = ctx;
      this.masterGain = master;
      this.toneFilter = filter;
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  public async play(): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    if (this.isPlaying) return;
    this.isPlaying = true;
    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(this.volume * 0.55, now + 0.35);

    this.nextNoteTime = now + 0.05;
    this.schedulerTimer = window.setInterval(() => this.scheduleLoop(), 45);
  }

  public pause(): void {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0, now + 0.2);
    }
  }

  public setStation(id: MusicStationId): void {
    const found = MUSIC_STATIONS.find((s) => s.id === id);
    if (!found) return;
    this.station = found;
    this.stepIndex = 0;
    if (this.toneFilter && this.ctx) {
      const targetFreq =
        found.style === 'synth' ? 3600 : found.style === 'ambient' ? 1900 : 2500;
      this.toneFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.15);
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain && this.isPlaying) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.55, this.ctx.currentTime, 0.08);
    }
  }

  public dispose(): void {
    this.pause();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private scheduleLoop(): void {
    if (!this.ctx || !this.isPlaying) return;
    const lookAheadSec = 0.16;
    const stepDurationSec = 60 / this.station.bpm / 4; // 16th-note grid

    while (this.nextNoteTime < this.ctx.currentTime + lookAheadSec) {
      this.scheduleStep(this.stepIndex, this.nextNoteTime, stepDurationSec);
      this.nextNoteTime += stepDurationSec;
      this.stepIndex = (this.stepIndex + 1) % 64; // 4 bars of 16 steps
    }
  }

  private scheduleStep(step: number, time: number, stepSec: number): void {
    if (!this.ctx || !this.toneFilter) return;

    const bar = Math.floor(step / 16) % this.station.chords.length;
    const stepInBar = step % 16;
    const chord = this.station.chords[bar];
    const bassRoot = this.station.bassRoots[bar];
    const swing = step % 2 === 1 && this.station.style !== 'synth' ? stepSec * 0.14 : 0;
    const t = time + swing;

    // 1. Warm chord pad / Rhodes stab on bar downbeat (and gentle anticipation)
    if (stepInBar === 0 || (this.station.style === 'jazz' && stepInBar === 10)) {
      const chordDur = this.station.style === 'ambient' ? stepSec * 16 : stepSec * 12;
      this.triggerChord(chord, t, chordDur, this.station.style);
    }

    // 2. Warm sub / synth bass
    if (this.station.style === 'synth') {
      if (stepInBar % 2 === 0) {
        const octaveBoost = stepInBar % 4 === 2 ? 12 : 0;
        this.triggerBass(bassRoot + octaveBoost, t, stepSec * 1.6, 'sawtooth', 0.14);
      }
    } else if (stepInBar === 0 || stepInBar === 6 || stepInBar === 10) {
      this.triggerBass(bassRoot, t, stepSec * 4.5, 'triangle', 0.22);
    }

    // 3. Gentle melodic sparkles / synth arp
    if (this.station.style === 'synth') {
      const arpNote = chord[step % chord.length] + 12;
      this.triggerBell(arpNote, t, stepSec * 1.4, 0.055);
    } else if (stepInBar === 4 || stepInBar === 11 || stepInBar === 14) {
      if ((bar + stepInBar) % 3 !== 0) {
        const scale = this.station.leadScale;
        const note = scale[(bar * 3 + stepInBar) % scale.length];
        this.triggerBell(note, t, stepSec * 3.8, 0.05);
      }
    }

    // 4. Crisp subtle groove drums (when enabled)
    if (this.station.hasBeat) {
      if (stepInBar === 0 || stepInBar === 10 || (this.station.style === 'synth' && stepInBar === 8)) {
        this.triggerKick(t, this.station.style === 'synth' ? 0.28 : 0.22);
      }
      if (stepInBar === 4 || stepInBar === 12) {
        this.triggerSnare(t, this.station.style === 'synth' ? 0.11 : 0.075);
      }
      if (stepInBar % 2 === 0) {
        this.triggerHat(t, stepInBar % 4 === 2 ? 0.032 : 0.018);
      }
    }
  }

  private triggerChord(notes: number[], time: number, duration: number, style: MusicStation['style']): void {
    if (!this.ctx || !this.toneFilter) return;
    const wave: OscillatorType = style === 'synth' ? 'sawtooth' : style === 'ambient' ? 'sine' : 'triangle';
    const peak = style === 'ambient' ? 0.048 : style === 'synth' ? 0.036 : 0.052;

    for (const midi of notes) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(midiToFreq(midi), time);
      osc.detune.setValueAtTime((Math.random() - 0.5) * 6, time);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(peak, time + (style === 'ambient' ? 0.45 : 0.04));
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      osc.connect(gain);
      gain.connect(this.toneFilter);
      osc.start(time);
      osc.stop(time + duration + 0.05);
    }
  }

  private triggerBass(
    midi: number,
    time: number,
    duration: number,
    wave: OscillatorType,
    peak: number
  ): void {
    if (!this.ctx || !this.toneFilter) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(midiToFreq(midi), time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(wave === 'sawtooth' ? 520 : 340, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.toneFilter);

    osc.start(time);
    osc.stop(time + duration + 0.04);
  }

  private triggerBell(midi: number, time: number, duration: number, peak: number): void {
    if (!this.ctx || !this.toneFilter) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(midiToFreq(midi), time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(gain);
    gain.connect(this.toneFilter);
    osc.start(time);
    osc.stop(time + duration + 0.04);
  }

  private triggerKick(time: number, peak: number): void {
    if (!this.ctx || !this.toneFilter) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);

    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);

    osc.connect(gain);
    gain.connect(this.toneFilter);
    osc.start(time);
    osc.stop(time + 0.26);
  }

  private triggerSnare(time: number, peak: number): void {
    if (!this.ctx || !this.toneFilter || !this.noiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450, time);
    filter.Q.setValueAtTime(1.1, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.toneFilter);
    noise.start(time);
    noise.stop(time + 0.16);
  }

  private triggerHat(time: number, peak: number): void {
    if (!this.ctx || !this.toneFilter || !this.noiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(5800, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.toneFilter);
    noise.start(time);
    noise.stop(time + 0.07);
  }
}
