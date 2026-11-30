/// <reference lib="webworker" />
import { renderEffect, type SoundEffect } from './library';

/** Renders a sound off the main thread: the fanfare is a few million sines, too much for a frame. */
self.onmessage = (event: MessageEvent<{ id: number; effect: SoundEffect; sampleRate: number }>) => {
  const { id, effect, sampleRate } = event.data;
  const sound = renderEffect(effect, sampleRate);
  (self as DedicatedWorkerGlobalScope).postMessage({ id, ...sound }, [sound.left.buffer, sound.right.buffer]);
};
