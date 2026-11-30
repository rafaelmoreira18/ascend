import type { Feature } from '@/app/feature';

/**
 * The living style guide at `/ui`: every primitive of `src/ui` in one scroll. It is a tool for whoever
 * builds the product, so it is English-only and has no dictionary; it is registered in development and in
 * the mock build only (see `src/app/features.ts`).
 */
export const styleguide: Feature = {
  id: 'styleguide',
  dictionaries: { en: {} },
  standaloneRoutes: [
    {
      path: 'ui',
      lazy: async () => ({ Component: (await import('./StyleguideScreen')).StyleguideScreen }),
    },
  ],
};
