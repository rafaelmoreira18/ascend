import type { Feature } from '@/app/feature';
import { en } from './i18n/en';

export const habits: Feature = {
  id: 'habits',
  dictionaries: { en },
  tab: { path: '/habits', icon: 'repeat', labelKey: 'common:tabs.habits', order: 3 },
  routes: [
    {
      path: 'habits',
      handle: { titleKey: 'habits:title' },
      lazy: async () => ({ Component: (await import('./HabitsScreen')).HabitsScreen }),
    },
  ],
};
