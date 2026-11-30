import { EFFECTS, type RenderedSound, type SoundEffect } from './effects';

/**
 * Playback. Three rules from the UI guide are enforced here and nowhere else:
 *  - nothing sounds before a user gesture (the AudioContext is not even created until then);
 *  - nothing sounds when the user turned sound off;
 *  - sounds are soft: one master gain well below full scale.
 *
 * Buffers are rendered once per session, in a worker, right after the first gesture; `check` goes first
 * because it is the sound most likely to be needed next.
 */
type AudioContextCtor = typeof AudioContext;

const MASTER_GAIN = 0.55;
/** A sound that is not ready this fast is skipped: late feedback is worse than none. */
const LATE_MS = 180;

class SoundEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private buffers = new Map<SoundEffect, AudioBuffer>();
  private rendering = new Map<SoundEffect, Promise<AudioBuffer | null>>();
  private worker: Worker | null = null;
  private workerFailed = false;
  private requests = new Map<number, (sound: RenderedSound) => void>();
  private nextRequest = 1;
  private enabled = false;
  private unlocked = false;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled && this.unlocked) this.warm();
    if (!enabled) void this.context?.suspend().catch(() => {});
  }

  /** Call from a real user gesture (pointerdown, keydown). Idempotent. */
  unlock(): void {
    this.unlocked = true;
    if (this.enabled) this.warm();
  }

  get ready(): boolean {
    return this.unlocked && this.enabled;
  }

  play(effect: SoundEffect): void {
    if (!this.ready) return;
    const context = this.ensureContext();
    if (!context) return;
    const buffer = this.buffers.get(effect);
    if (buffer) {
      this.start(context, buffer);
      return;
    }
    const asked = performance.now();
    void this.buffer(effect).then((rendered) => {
      if (rendered && this.ready && performance.now() - asked < LATE_MS) this.start(context, rendered);
    });
  }

  private start(context: AudioContext, buffer: AudioBuffer): void {
    if (context.state === 'suspended') void context.resume().catch(() => {});
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.master ?? context.destination);
    source.start();
  }

  private ensureContext(): AudioContext | null {
    if (this.context) return this.context;
    const Ctor: AudioContextCtor | undefined =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.context = new Ctor({ latencyHint: 'interactive' });
      this.master = this.context.createGain();
      this.master.gain.value = MASTER_GAIN;
      this.master.connect(this.context.destination);
    } catch {
      this.context = null;
    }
    return this.context;
  }

  private warm(): void {
    const context = this.ensureContext();
    if (!context) return;
    if (context.state === 'suspended') void context.resume().catch(() => {});
    // One after the other, so the tick is ready first.
    void EFFECTS.reduce<Promise<unknown>>(
      (chain, effect) => chain.then(() => this.buffer(effect)),
      Promise.resolve(),
    );
  }

  private buffer(effect: SoundEffect): Promise<AudioBuffer | null> {
    const known = this.buffers.get(effect);
    if (known) return Promise.resolve(known);
    let pending = this.rendering.get(effect);
    if (!pending) {
      const context = this.ensureContext();
      if (!context) return Promise.resolve(null);
      pending = this.render(effect, context.sampleRate)
        .then((sound) => {
          const buffer = context.createBuffer(2, sound.left.length, sound.sampleRate);
          buffer.getChannelData(0).set(sound.left);
          buffer.getChannelData(1).set(sound.right);
          this.buffers.set(effect, buffer);
          return buffer;
        })
        .catch(() => null)
        .finally(() => this.rendering.delete(effect));
      this.rendering.set(effect, pending);
    }
    return pending;
  }

  private render(effect: SoundEffect, sampleRate: number): Promise<RenderedSound> {
    const worker = this.ensureWorker();
    // The synthesizer runs in the worker; the main thread only fetches it when there is no worker.
    if (!worker) return import('./library').then((library) => library.renderEffect(effect, sampleRate));
    return new Promise((resolve) => {
      const id = this.nextRequest++;
      this.requests.set(id, resolve);
      worker.postMessage({ id, effect, sampleRate });
    });
  }

  private ensureWorker(): Worker | null {
    if (this.worker || this.workerFailed || typeof Worker === 'undefined') return this.worker;
    try {
      const worker = new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (event: MessageEvent<RenderedSound & { id: number }>) => {
        const { id, ...sound } = event.data;
        this.requests.get(id)?.(sound);
        this.requests.delete(id);
      };
      worker.onerror = () => {
        // Fall back to rendering on the main thread for whatever was waiting, and from now on.
        this.workerFailed = true;
        this.worker = null;
        this.requests.clear();
        this.rendering.clear();
      };
      this.worker = worker;
    } catch {
      this.workerFailed = true;
    }
    return this.worker;
  }
}

export const sound = new SoundEngine();

/** Marks the first user gesture; until it happens the engine stays silent and allocates nothing. */
export function listenForFirstGesture(): void {
  const unlock = () => {
    sound.unlock();
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}
