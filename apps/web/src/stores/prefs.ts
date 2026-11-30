import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Locale, Theme } from '@/api/types';

/**
 * Preferences of this device. They apply before anyone signs in (the landing page is already themed and
 * translated) and mirror the account once there is one: the account wins on sign-in, the device wins when
 * the account is created here (the demo).
 *
 * `index.html` reads the same storage key before the first paint to avoid a flash of the wrong theme.
 */
export const PREFS_STORAGE_KEY = 'ascend.prefs';

export interface Prefs {
  theme: Theme;
  locale: Locale;
  soundEnabled: boolean;
}

interface PrefsState extends Prefs {
  set: (patch: Partial<Prefs>) => void;
}

function deviceLocale(): Locale {
  const language = typeof navigator === 'undefined' ? 'en' : navigator.language;
  return language.toLowerCase().startsWith('pt') ? 'pt-BR' : 'en';
}

export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({
      theme: 'dark',
      locale: deviceLocale(),
      soundEnabled: true,
      set: (patch) => set(patch),
    }),
    {
      name: PREFS_STORAGE_KEY,
      version: 1,
      partialize: ({ theme, locale, soundEnabled }) => ({ theme, locale, soundEnabled }),
    },
  ),
);

export function currentPrefs(): Prefs {
  const { theme, locale, soundEnabled } = usePrefs.getState();
  return { theme, locale, soundEnabled };
}
