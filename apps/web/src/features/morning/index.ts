import { redirect } from 'react-router';
import { loadMe } from '@/api/session';
import type { Feature } from '@/app/feature';
import { en } from './i18n/en';

export const morning: Feature = {
  id: 'morning',
  dictionaries: { en },
  standaloneRoutes: [
    {
      // Full screen, outside the shell, but still only for someone signed in.
      path: 'morning',
      loader: async () => {
        if (!(await loadMe())) throw redirect('/');
        return null;
      },
      lazy: async () => ({ Component: (await import('./MorningScreen')).MorningScreen }),
    },
  ],
};
