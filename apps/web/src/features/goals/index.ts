import { redirect } from 'react-router';
import { loadMe } from '@/api/session';
import type { Feature } from '@/app/feature';
import { en } from './i18n/en';
import { WELCOME_PATH } from './onboarding';

/** The welcome screen is for someone signed in who has never assessed the wheel. */
async function requireNewcomer() {
  const me = await loadMe();
  if (!me) throw redirect('/');
  if (me.onboarded) throw redirect('/today');
  return null;
}

export { onboardingRedirect } from './onboarding';

export const goals: Feature = {
  id: 'goals',
  dictionaries: { en },
  tab: { path: '/goals', icon: 'mountain', labelKey: 'common:tabs.goals', order: 2 },
  routes: [
    {
      path: 'goals',
      handle: { titleKey: 'goals:title' },
      lazy: async () => ({ Component: (await import('./GoalsScreen')).GoalsScreen }),
    },
    {
      path: 'goals/:id',
      handle: { titleKey: 'goals:detail.title' },
      lazy: async () => ({ Component: (await import('./GoalScreen')).GoalScreen }),
    },
  ],
  standaloneRoutes: [
    {
      path: WELCOME_PATH.slice(1),
      loader: requireNewcomer,
      lazy: async () => ({ Component: (await import('./WelcomeScreen')).WelcomeScreen }),
    },
  ],
};
