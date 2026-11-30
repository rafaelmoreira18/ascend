import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { Locale } from '@/api/types';
import type { Dictionary } from '@/app/feature';
import { features } from '@/app/features';
import { usePrefs } from '@/stores/prefs';
import { en as commonEn } from './common.en';

export const LOCALES: readonly Locale[] = ['en', 'pt-BR'];

type Namespaces = Record<string, Dictionary>;

function english(): Namespaces {
  const result: Namespaces = { common: commonEn };
  for (const feature of features) result[feature.id] = feature.dictionaries.en;
  return result;
}

/** The languages that are not in the bundle: each is one lazy chunk (see ./locales). */
const fetchers: Record<Exclude<Locale, 'en'>, () => Promise<Namespaces>> = {
  'pt-BR': () => import('./locales/pt-BR').then((module) => module.namespaces),
};

const loaded = new Map<Locale, Promise<Namespaces>>([['en', Promise.resolve(english())]]);

/**
 * Every namespace of a language. English is in the bundle; another language is fetched once, the first
 * time it is asked for, and registered with i18next before the promise resolves.
 */
export function loadLocale(locale: Locale): Promise<Namespaces> {
  let pending = loaded.get(locale);
  if (!pending) {
    pending = fetchers[locale as Exclude<Locale, 'en'>]().then((found) => {
      // Every registered feature has its namespace, even one that has nothing to say in this language.
      const result: Namespaces = { common: found.common ?? {} };
      for (const feature of features) result[feature.id] = found[feature.id] ?? {};
      for (const [namespace, dictionary] of Object.entries(result)) {
        i18n.addResourceBundle(locale, namespace, dictionary, true, true);
      }
      return result;
    });
    // A failed fetch (offline before the worker cached it) may be tried again on the next switch.
    pending.catch(() => loaded.delete(locale));
    loaded.set(locale, pending);
  }
  return pending;
}

const initial = usePrefs.getState().locale;

void i18n.use(initReactI18next).init({
  resources: { en: english() },
  lng: initial,
  fallbackLng: 'en',
  defaultNS: 'common',
  interpolation: { escapeValue: false },
  returnNull: false,
  react: { useSuspense: false },
});

/**
 * Resolves when the language the app starts in is ready. The boot waits for it before the first render,
 * so a Portuguese device never paints English first; without the network it resolves anyway and the
 * fallback language shows.
 */
export const i18nReady: Promise<unknown> = loadLocale(initial).catch(() => undefined);

function reflect(locale: string): void {
  if (typeof document !== 'undefined') document.documentElement.lang = locale;
}

reflect(i18n.language);
i18n.on('languageChanged', reflect);

// The preference store is the source of truth; i18next follows it once the language has arrived.
usePrefs.subscribe((state, previous) => {
  if (state.locale === previous.locale) return;
  const { locale } = state;
  void loadLocale(locale)
    .catch(() => undefined)
    .then(() => {
      if (usePrefs.getState().locale === locale) void i18n.changeLanguage(locale);
    });
});

export default i18n;
