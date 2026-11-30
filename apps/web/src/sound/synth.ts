/**
 * A small additive synthesizer that renders into two sample arrays (stereo). It is a port of the idea of
 * the original macOS app's synth: every sound of the product is a handful of notes described in code, so
 * there are no audio files to download and the result is the same on every device.
 *
 * Pure arithmetic on Float32Arrays: it runs in a worker, and in the unit tests, without Web Audio.
 */
export type Timbre = 'brass' | 'choir' | 'bell' | 'sparkle' | 'sub';

interface Shape {
  attack: number;
  release: number;
}

const shapes: Record<Timbre, Shape> = {
  brass: { attack: 0.07, release: 0.35 },
  choir: { attack: 0.7, release: 0.9 },
  bell: { attack: 0.003, release: 2.6 },
  sparkle: { attack: 0.002, release: 1.2 },
  sub: { attack: 0.01, release: 0.3 },
};

const TAU = Math.PI * 2;

export function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Equal-power pan: -1 is left, 1 is right. */
export function panGains(pan: number): [number, number] {
  const angle = ((pan + 1) * Math.PI) / 4;
  return [Math.cos(angle), Math.sin(angle)];
}

export interface NoteOptions {
  at: number;
  length: number;
  amp: number;
  timbre: Timbre;
  pan?: number;
}

export class Synth {
  readonly sampleRate: number;
  readonly left: Float32Array;
  readonly right: Float32Array;
  // Linear congruential generator: the noise is the same on every render.
  private seed = 22_222;

  constructor(duration: number, sampleRate = 44_100) {
    this.sampleRate = sampleRate;
    const count = Math.floor(duration * sampleRate);
    this.left = new Float32Array(count);
    this.right = new Float32Array(count);
  }

  private random(): number {
    this.seed = (Math.imul(this.seed, 1_664_525) + 1_013_904_223) >>> 0;
    return (this.seed / 0xffffffff) * 2 - 1;
  }

  note(midi: number, { at, length, amp, timbre, pan = 0 }: NoteOptions): void {
    const sr = this.sampleRate;
    const f0 = midiToFrequency(midi);
    const { attack, release } = shapes[timbre];
    const start = Math.floor(at * sr);
    const total = Math.floor((length + release) * sr);
    const edge = Math.floor(0.03 * sr);
    const [gainL, gainR] = panGains(pan);
    const struck = timbre === 'bell' || timbre === 'sparkle';
    const sustained = timbre === 'brass' || timbre === 'choir';
    let phase = 0;
    let chorus = 0;

    for (let i = 0; i < total; i += 1) {
      const index = start + i;
      if (index >= this.left.length) break;
      const t = i / sr;

      // Struck timbres decay on their own; sustained ones hold, then release exponentially.
      let envelope: number;
      if (t < attack) envelope = t / attack;
      else if (struck || t < length) envelope = 1;
      else envelope = Math.exp((-5 * (t - length)) / release);
      if (i > total - edge) envelope *= (total - i) / edge;

      let vibrato = 1;
      if (sustained && t > 0.25) vibrato += 0.004 * Math.sin(TAU * 5.2 * t) * Math.min(1, (t - 0.25) / 0.4);
      phase += (TAU * f0 * vibrato) / sr;
      chorus += (TAU * f0 * 1.004 * vibrato) / sr;

      let sample = 0;
      switch (timbre) {
        case 'brass': {
          // Harmonics open up during the attack, like a horn getting brighter as it gets louder.
          const brightness = 0.35 + 0.6 * Math.min(1, t / 0.15);
          let weight = 1;
          for (let harmonic = 1; harmonic <= 8; harmonic += 1) {
            sample += (Math.sin(harmonic * phase) * weight) / harmonic;
            weight *= brightness;
          }
          sample *= 0.55;
          break;
        }
        case 'choir':
          sample =
            Math.sin(phase) +
            0.45 * Math.sin(2 * phase) +
            0.2 * Math.sin(3 * phase) +
            0.12 * Math.sin(5 * phase);
          sample += Math.sin(chorus) + 0.4 * Math.sin(2 * chorus);
          sample *= 0.3;
          break;
        case 'bell':
          // Inharmonic partials, each with its own decay: what makes a bell a bell.
          sample =
            Math.sin(phase) * Math.exp(-t * 1.1) +
            Math.sin(2 * phase) * 0.55 * Math.exp(-t * 1.7) +
            Math.sin(2.76 * phase) * 0.4 * Math.exp(-t * 2.4) +
            Math.sin(5.4 * phase) * 0.22 * Math.exp(-t * 3.6) +
            Math.sin(8.93 * phase) * 0.12 * Math.exp(-t * 5.2);
          sample *= 0.5;
          break;
        case 'sparkle':
          sample = (Math.sin(phase) + 0.3 * Math.sin(2 * phase) * Math.exp(-t * 8)) * Math.exp(-t * 4.5);
          break;
        case 'sub':
          sample = Math.sin(phase) + 0.25 * Math.sin(2 * phase);
          break;
      }

      const value = sample * envelope * amp;
      this.left[index] = (this.left[index] ?? 0) + value * gainL;
      this.right[index] = (this.right[index] ?? 0) + value * gainR;
    }
  }

  /** The notes are spread across the stereo field, lowest on the left. */
  chord(notes: readonly number[], options: Omit<NoteOptions, 'pan'>): void {
    notes.forEach((midi, index) => {
      const pan = notes.length > 1 ? (index / (notes.length - 1) - 0.5) * 0.9 : 0;
      this.note(midi, { ...options, pan });
    });
  }

  /** A soft drum: a pitched membrane that drops slightly after the hit, plus a puff of filtered noise. */
  timpani(midi: number, at: number, amp: number, pan = 0): void {
    const sr = this.sampleRate;
    const f0 = midiToFrequency(midi);
    const start = Math.floor(at * sr);
    const total = Math.floor(2 * sr);
    const ratios = [1, 1.5, 1.98, 2.44];
    const weights = [1, 0.5, 0.32, 0.18];
    const phases = [0, 0, 0, 0];
    const fadeSamples = Math.floor(0.045 * sr);
    const [gainL, gainR] = panGains(pan);
    let lowpass = 0;
    for (let i = 0; i < total; i += 1) {
      const index = start + i;
      if (index >= this.left.length) break;
      const t = i / sr;
      const pitch = f0 * (1 + 0.09 * Math.exp(-t * 16));
      let sample = 0;
      for (let k = 0; k < 4; k += 1) {
        phases[k] = (phases[k] as number) + (TAU * pitch * (ratios[k] as number)) / sr;
        sample += Math.sin(phases[k] as number) * (weights[k] as number) * Math.exp(-t * (2 + k * 1.6));
      }
      lowpass += 0.18 * (this.random() - lowpass);
      sample += lowpass * Math.exp(-t * 35) * 1.4;
      const fade = i > total - fadeSamples ? (total - i) / fadeSamples : 1;
      const value = sample * amp * fade * 0.7;
      this.left[index] = (this.left[index] ?? 0) + value * gainL;
      this.right[index] = (this.right[index] ?? 0) + value * gainR;
    }
  }

  /** Filtered noise: the "air" of a cymbal swell (high-pass) or a rising wind (low-pass sweep). */
  noise(options: {
    at: number;
    length: number;
    amp: number;
    cutoff: number;
    attack: number;
    decay?: number;
    highpass?: boolean;
  }): void {
    const { at, length, amp, cutoff, attack, decay, highpass = false } = options;
    const sr = this.sampleRate;
    const start = Math.floor(at * sr);
    const total = Math.floor(length * sr);
    const alpha = 1 - Math.exp((-TAU * cutoff) / sr);
    const tail = 0.12;
    let lowL = 0;
    let lowR = 0;
    for (let i = 0; i < total; i += 1) {
      const index = start + i;
      if (index >= this.left.length) break;
      const t = i / sr;
      const rawL = this.random();
      const rawR = this.random();
      lowL += alpha * (rawL - lowL);
      lowR += alpha * (rawR - lowR);
      let envelope = t < attack ? t / Math.max(attack, 0.001) : 1;
      if (decay !== undefined && t >= attack) envelope = Math.exp(-(t - attack) * decay);
      if (t > length - tail) envelope *= Math.max(0, (length - t) / tail);
      this.left[index] = (this.left[index] ?? 0) + (highpass ? rawL - lowL : lowL) * envelope * amp;
      this.right[index] = (this.right[index] ?? 0) + (highpass ? rawR - lowR : lowR) * envelope * amp;
    }
  }

  /** Normalizes to `peak` and fades the last `fadeOut` seconds, so a buffer never ends on a click. */
  finish(peak: number, fadeOut = 0): { left: Float32Array; right: Float32Array; sampleRate: number } {
    const count = this.left.length;
    let maximum = 0;
    for (let i = 0; i < count; i += 1) {
      maximum = Math.max(maximum, Math.abs(this.left[i] as number), Math.abs(this.right[i] as number));
    }
    const gain = maximum > 0 ? peak / maximum : 1;
    const fadeSamples = Math.floor(fadeOut * this.sampleRate);
    for (let i = 0; i < count; i += 1) {
      let factor = gain;
      if (fadeSamples > 0 && i > count - fadeSamples) factor *= (count - i) / fadeSamples;
      this.left[i] = (this.left[i] as number) * factor;
      this.right[i] = (this.right[i] as number) * factor;
    }
    return { left: this.left, right: this.right, sampleRate: this.sampleRate };
  }
}
