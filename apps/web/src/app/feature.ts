import type { RouteObject } from 'react-router';
import type { IconName } from '@/ui';

/** A nested object of strings: one dictionary of one feature in one language. */
export interface Dictionary {
  [key: string]: string | Dictionary;
}

/** What a route may declare for the shell to render around it. */
export interface RouteHandle {
  /** Dictionary key of the title shown in the top bar (`habits:title`). */
  titleKey?: string;
  /** The top bar shows the date and a greeting instead of a title (Today). */
  greeting?: boolean;
}

/**
 * The dictionaries a feature registers. English is the source language and the fallback, so it ships
 * with the app. Every other language is the file next to it, `i18n/<locale>.ts` (typed `typeof en`),
 * found by its place and fetched as one chunk per language when that language is first used
 * (`src/i18n/locales`): the first load carries one language, not all of them.
 */
export interface FeatureDictionaries {
  en: Dictionary;
}

export interface FeatureTab {
  /** Absolute path the tab opens. */
  path: string;
  icon: IconName;
  /** Dictionary key of the tab label. */
  labelKey: string;
  /** Position in the bar, left to right. */
  order: number;
}

/**
 * Everything the app needs to know about a feature. Adding a feature is: create `src/features/<name>`,
 * export one of these from its `index.ts`, and add it to the list in `src/app/features.ts`.
 * Screens are loaded lazily (`route.lazy`), so the manifest itself stays tiny.
 */
export interface Feature {
  /** Folder name; also the i18n namespace of the feature's dictionaries. */
  id: string;
  dictionaries: FeatureDictionaries;
  /** Present when the feature owns one of the five tabs. */
  tab?: FeatureTab;
  /** Routes inside the shell: signed-in, with top bar and tab bar. */
  routes?: RouteObject[];
  /** Routes outside the shell: public pages and full-screen flows. They guard themselves. */
  standaloneRoutes?: RouteObject[];
}
