/**
 * The names of the product's sounds, apart from how they are made: the engine needs the names from the
 * first moment, the synthesizer only when a sound is rendered (in the worker, see ./library).
 */
export const EFFECTS = ['check', 'slip', 'bell', 'levelUp'] as const;
export type SoundEffect = (typeof EFFECTS)[number];

export interface RenderedSound {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
}
