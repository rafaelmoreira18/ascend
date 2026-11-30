import { useQuery } from '@tanstack/react-query';
import { outbox } from '@/offline/outbox';
import { currentPrefs, usePrefs } from '@/stores/prefs';
import { isApiError, request } from './client';
import { keys, meQuery } from './queries';
import { queryClient } from './queryClient';
import type { Me, MePatch } from './types';

/** The signed-in user, or `undefined` while unknown or signed out. Inside the shell it is always defined. */
export function useMe(): Me | undefined {
  return useQuery(meQuery).data;
}

/** Resolves the session for route loaders: the user, or `null` when nobody is signed in. */
export async function loadMe(): Promise<Me | null> {
  try {
    return await queryClient.ensureQueryData(meQuery);
  } catch (error) {
    if (isApiError(error) && error.status === 401) return null;
    throw error;
  }
}

function deviceTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

function adoptAccountPrefs(me: Me): void {
  usePrefs.getState().set({ theme: me.theme, locale: me.locale, soundEnabled: me.soundEnabled });
}

/**
 * A session that starts here arrives as the answer to a POST, which the service worker does not keep.
 * Asking `GET /me` once, without waiting for it, puts the session in the worker's cache, so the app can
 * start offline from the first visit on; the answer itself is not needed.
 */
function keepSessionForOffline(): void {
  void request<Me>('/me').catch(() => {});
}

/**
 * One tap: creates an isolated guest seeded with 90 days of data. The choices made on this device before
 * there was an account (theme, sound) are written to the new account, so the demo opens the way the
 * landing page looked.
 */
export async function startDemo(): Promise<Me> {
  const prefs = currentPrefs();
  let me = await request<Me>('/auth/demo', {
    method: 'POST',
    body: { timezone: deviceTimezone(), locale: prefs.locale },
  });
  if (me.theme !== prefs.theme || me.soundEnabled !== prefs.soundEnabled) {
    me = await request<Me>('/me', {
      method: 'PATCH',
      body: { theme: prefs.theme, soundEnabled: prefs.soundEnabled },
    }).catch(() => me);
  }
  queryClient.setQueryData(keys.me, me);
  keepSessionForOffline();
  return me;
}

/** Always answers the same way, whether or not the address has an account. A guest who asks is upgraded on consume. */
export function requestMagicLink(email: string): Promise<void> {
  return request<void>('/auth/magic-link', { method: 'POST', body: { email } });
}

const consuming = new Map<string, Promise<Me>>();

/**
 * Exchanges the token of a magic link for a session. A link works once, so the call is shared per token:
 * React's development double-mount, or a double tap, must not burn it twice.
 */
export function consumeMagicLink(token: string): Promise<Me> {
  let pending = consuming.get(token);
  if (!pending) {
    pending = request<Me>('/auth/magic-link/consume', {
      method: 'POST',
      // A first sign-in creates the account: it starts in this device's time zone and language.
      body: { token, timezone: deviceTimezone(), locale: currentPrefs().locale },
    }).then(async (me) => {
      // Another account may have been open in this browser (the guest that was just upgraded, or someone else).
      await forgetLocalData();
      queryClient.setQueryData(keys.me, me);
      adoptAccountPrefs(me);
      keepSessionForOffline();
      return me;
    });
    consuming.set(token, pending);
  }
  return pending;
}

/** Saves a preference: the device changes at once, the account follows. */
export function updateMe(patch: MePatch): void {
  const { displayName: _name, timezone: _zone, ...prefs } = patch;
  usePrefs.getState().set(prefs);
  const previous = queryClient.getQueryData<Me>(keys.me);
  if (!previous) return;
  queryClient.setQueryData<Me>(keys.me, { ...previous, ...patch });
  request<Me>('/me', { method: 'PATCH', body: patch })
    .then((me) => queryClient.setQueryData(keys.me, me))
    .catch(() => {
      // The device keeps the choice (it is stored locally); the account catches up on the next change.
    });
}

/** Everything this browser holds about the account: cached reads, queued writes, the service worker's API cache. */
async function forgetLocalData(): Promise<void> {
  await outbox.clear().catch(() => {});
  queryClient.clear();
  // Unsent text a feature keeps on the device while it is typed (`ascend.draft.<feature>`).
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('ascend.draft.')) localStorage.removeItem(key);
    }
  } catch {
    /* No storage, nothing kept. */
  }
  if (typeof caches !== 'undefined') await caches.delete('ascend-api').catch(() => false);
}

export async function signOut(): Promise<void> {
  await request<void>('/auth/logout', { method: 'POST' }).catch((error: unknown) => {
    // Already signed out is fine; anything else must not leave the user believing the session ended.
    if (!(isApiError(error) && error.status === 401)) throw error;
  });
  await forgetLocalData();
}

export async function deleteAccount(): Promise<void> {
  await request<void>('/me', { method: 'DELETE' });
  await forgetLocalData();
}
