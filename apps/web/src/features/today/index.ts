import type { Feature } from '@/app/feature';
import { en } from './i18n/en';

export const today: Feature = {
  id: 'today',
  dictionaries: { en },
  tab: { path: '/today', icon: 'today', labelKey: 'common:tabs.today', order: 1 },
  routes: [
    {
      path: 'today',
      handle: { greeting: true },
      lazy: async () => ({ Component: (await import('./TodayScreen')).TodayScreen }),
    },
  ],
};
