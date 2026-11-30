import type { PodcastEpisode } from '@ascend/contracts';
import { describe, expect, it } from 'vitest';
import { MAX_QUEUE, dequeue, enqueue, enqueueNext, inQueue, moveInQueue, nextUp, queueIds } from './queue';

const episode = (id: string): PodcastEpisode => ({
  id,
  showId: 'show',
  showTitle: 'Show',
  showArtworkUrl: null,
  title: `Episode ${id}`,
  description: '',
  publishedAt: null,
  durationSeconds: 600,
  audioUrl: `https://cdn.example.com/${id}.mp3`,
  artworkUrl: null,
  progress: null,
  queued: false,
});

const queue = [episode('a'), episode('b'), episode('c')];

describe('queue', () => {
  it('adds at the end, once, and marks the episode queued', () => {
    const added = enqueue(queue, episode('d'));
    expect(queueIds(added)).toEqual(['a', 'b', 'c', 'd']);
    expect(added[3]?.queued).toBe(true);
    expect(queueIds(enqueue(queue, episode('b')))).toEqual(['a', 'b', 'c']);
    expect(queue).toHaveLength(3);
  });

  it('stops growing at the limit the API accepts', () => {
    const full = Array.from({ length: MAX_QUEUE }, (_, index) => episode(`e${index}`));
    expect(enqueue(full, episode('one-more'))).toHaveLength(MAX_QUEUE);
    expect(enqueueNext(full, episode('first'))).toHaveLength(MAX_QUEUE);
  });

  it('plays next by putting an episode first, moving it when it was already queued', () => {
    expect(queueIds(enqueueNext(queue, episode('d')))).toEqual(['d', 'a', 'b', 'c']);
    expect(queueIds(enqueueNext(queue, episode('c')))).toEqual(['c', 'a', 'b']);
  });

  it('removes', () => {
    expect(queueIds(dequeue(queue, 'b'))).toEqual(['a', 'c']);
    expect(queueIds(dequeue(queue, 'zzz'))).toEqual(['a', 'b', 'c']);
    expect(inQueue(queue, 'b')).toBe(true);
    expect(inQueue(queue, 'zzz')).toBe(false);
  });

  it('moves inside the list and stops at its ends', () => {
    expect(queueIds(moveInQueue(queue, 'c', -1))).toEqual(['a', 'c', 'b']);
    expect(queueIds(moveInQueue(queue, 'a', 1))).toEqual(['b', 'a', 'c']);
    expect(queueIds(moveInQueue(queue, 'a', -1))).toEqual(['a', 'b', 'c']);
    expect(queueIds(moveInQueue(queue, 'c', 5))).toEqual(['a', 'b', 'c']);
    expect(queueIds(moveInQueue(queue, 'a', 5))).toEqual(['b', 'c', 'a']);
    expect(queueIds(moveInQueue(queue, 'zzz', 1))).toEqual(['a', 'b', 'c']);
  });

  it('knows what plays after the current episode', () => {
    expect(nextUp(queue, null)?.id).toBe('a');
    expect(nextUp(queue, 'a')?.id).toBe('b');
    expect(nextUp([episode('a')], 'a')).toBeNull();
    expect(nextUp([], 'a')).toBeNull();
  });
});
