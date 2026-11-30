import { describe, expect, it } from 'vitest';
import { EFFECTS, renderEffect } from './library';
import { Synth, midiToFrequency, panGains } from './synth';

const peak = (samples: Float32Array) => samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);

describe('synth', () => {
  it('tunes A4 to 440 Hz and an octave to double', () => {
    expect(midiToFrequency(69)).toBeCloseTo(440);
    expect(midiToFrequency(81)).toBeCloseTo(880);
  });

  it('pans with equal power', () => {
    const [left, right] = panGains(0);
    expect(left).toBeCloseTo(right);
    expect(left ** 2 + right ** 2).toBeCloseTo(1);
    expect(panGains(-1)[1]).toBeCloseTo(0);
  });

  it('normalizes to the requested peak and ends in silence', () => {
    const synth = new Synth(0.5, 8000);
    synth.note(72, { at: 0, length: 0.1, amp: 0.9, timbre: 'sparkle' });
    const { left, right } = synth.finish(0.5, 0.1);
    expect(Math.max(peak(left), peak(right))).toBeCloseTo(0.5, 2);
    expect(Math.abs(left[left.length - 1] ?? 1)).toBeLessThan(0.01);
  });

  it('renders the same samples every time', () => {
    const a = renderEffect('levelUp', 8000);
    const b = renderEffect('levelUp', 8000);
    expect(Array.from(a.left.slice(4000, 4040))).toEqual(Array.from(b.left.slice(4000, 4040)));
  });

  it.each(EFFECTS)('%s is short, soft and never clips', (effect) => {
    const { left, right, sampleRate } = renderEffect(effect, 8000);
    expect(left.length / sampleRate).toBeLessThanOrEqual(3.5);
    expect(peak(left)).toBeGreaterThan(0.05);
    expect(Math.max(peak(left), peak(right))).toBeLessThanOrEqual(0.86);
    expect(left.every(Number.isFinite)).toBe(true);
  });
});
