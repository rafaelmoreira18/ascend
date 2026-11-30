import { redirect } from 'react-router';
import { loadMe } from '@/api/session';
import type { Feature } from '@/app/feature';
import { en } from './i18n/en';

/** Someone already signed in has no business on the landing page; offline or unknown, it is shown. */
async function redirectIfSignedIn() {
  const me = await loadMe().catch(() => null);
  if (me) throw redirect('/today');
  return null;
}

export const auth: Feature = {
  id: 'auth',
  dictionaries: { en },
  standaloneRoutes: [
    {
      index: true,
      loader: redirectIfSignedIn,
      lazy: async () => ({ Component: (await import('./LandingScreen')).LandingScreen }),
    },
    {
      path: 'sign-in',
      loader: redirectIfSignedIn,
      lazy: async () => ({ Component: (await import('./SignInScreen')).SignInScreen }),
    },
    {
      // The path the API puts in the e-mail (`MAGIC_LINK_PATH`), with the token in the fragment.
      path: 'auth/link',
      lazy: async () => ({ Component: (await import('./MagicLinkScreen')).MagicLinkScreen }),
    },
  ],
};
