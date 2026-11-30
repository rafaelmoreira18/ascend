import type { Feature } from '@/app/feature';
import { en } from './i18n/en';

export const learn: Feature = {
  id: 'learn',
  dictionaries: { en },
  tab: { path: '/learn', icon: 'headphones', labelKey: 'common:tabs.learn', order: 5 },
  routes: [
    {
      path: 'learn',
      handle: { titleKey: 'learn:title' },
      lazy: async () => ({ Component: (await import('./LearnScreen')).LearnScreen }),
    },
    {
      path: 'learn/shows/:showId',
      handle: { titleKey: 'learn:title' },
      lazy: async () => ({ Component: (await import('./ShowScreen')).ShowScreen }),
    },
  ],
};
