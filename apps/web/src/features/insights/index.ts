import type { Feature } from '@/app/feature';
import { en } from './i18n/en';

export const insights: Feature = {
  id: 'insights',
  dictionaries: { en },
  tab: { path: '/insights', icon: 'bars', labelKey: 'common:tabs.insights', order: 4 },
  routes: [
    {
      path: 'insights',
      handle: { titleKey: 'insights:title' },
      lazy: async () => ({ Component: (await import('./InsightsScreen')).InsightsScreen }),
    },
  ],
};
