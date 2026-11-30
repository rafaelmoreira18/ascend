import type { RenderedSound, SoundEffect } from './effects';
import { Synth } from './synth';

/**
 * The sounds of the product. Each one is short and soft by design:
 *  - `check`: three rising sparkles over a faint bell, when a habit is completed;
 *  - `slip`: two low notes stepping down, when a quit habit is marked as slipped (no drama, no shame);
 *  - `bell`: one struck bell with a long tail, opening and closing the morning session;
 *  - `levelUp`: the fanfare: a run of sparkles into a brass and choir chord over a soft drum.
 */
export { EFFECTS, type RenderedSound, type SoundEffect } from './effects';

export function renderEffect(effect: SoundEffect, sampleRate = 44_100): RenderedSound {
  switch (effect) {
    case 'check': {
      const synth = new Synth(1.3, sampleRate);
      synth.note(84, { at: 0, length: 0.1, amp: 0.3, timbre: 'sparkle', pan: -0.3 });
      synth.note(91, { at: 0.07, length: 0.1, amp: 0.3, timbre: 'sparkle', pan: 0.1 });
      synth.note(96, { at: 0.14, length: 0.1, amp: 0.22, timbre: 'sparkle', pan: 0.3 });
      synth.note(84, { at: 0, length: 0.2, amp: 0.12, timbre: 'bell' });
      return synth.finish(0.5);
    }
    case 'slip': {
      const synth = new Synth(1.1, sampleRate);
      synth.note(55, { at: 0, length: 0.16, amp: 0.5, timbre: 'sub' });
      synth.note(51, { at: 0.2, length: 0.34, amp: 0.5, timbre: 'sub' });
      return synth.finish(0.4, 0.2);
    }
    case 'bell': {
      const synth = new Synth(2.8, sampleRate);
      synth.note(81, { at: 0, length: 0.2, amp: 0.5, timbre: 'bell' });
      synth.note(88, { at: 0, length: 0.2, amp: 0.12, timbre: 'bell', pan: 0.3 });
      return synth.finish(0.42, 0.3);
    }
    case 'levelUp': {
      const synth = new Synth(3.4, sampleRate);
      [72, 76, 79, 84, 88, 91].forEach((midi, index) => {
        synth.note(midi, {
          at: index * 0.07,
          length: 0.1,
          amp: 0.22,
          timbre: 'sparkle',
          pan: index / 5 - 0.5,
        });
      });
      synth.chord([48, 55, 60, 64, 67], { at: 0.5, length: 1.7, amp: 0.17, timbre: 'brass' });
      synth.chord([72, 76, 79], { at: 0.5, length: 1.9, amp: 0.12, timbre: 'choir' });
      synth.timpani(36, 0.5, 1);
      synth.noise({
        at: 0.5,
        length: 2.2,
        amp: 0.14,
        cutoff: 4000,
        attack: 0.005,
        decay: 1.8,
        highpass: true,
      });
      return synth.finish(0.85, 0.5);
    }
  }
}
