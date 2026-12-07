import { createBrowserRouter, redirect, type RouteObject } from 'react-router';
import { loadMe } from '@/api/session';
import { onboardingRedirect } from '@/features/goals';
import { routerBasename } from './basename';
import { features } from './features';
import { RootLayout } from './RootLayout';
import { NotFound, RouteError } from './RouteError';
import { Splash } from './Splash';

/** The shell is for someone signed in; everyone else goes to the landing page. */
async function requireSession() {
  const me = await loadMe();
  if (!me) throw redirect('/');
  // Someone who has never assessed the Life Wheel starts there (they can say "Later").
  const onboarding = onboardingRedirect(me);
  if (onboarding) throw redirect(onboarding);
  return null;
}

const shellRoutes: RouteObject[] = features.flatMap((feature) => feature.routes ?? []);
const standaloneRoutes: RouteObject[] = features.flatMap((feature) => feature.standaloneRoutes ?? []);

/**
 * Built on demand, not at import time: creating a router starts the first navigation (and its loaders),
 * which must not happen before the app has finished setting itself up.
 */
export const createRouter = () =>
  createBrowserRouter(
    [
      {
        Component: RootLayout,
        ErrorBoundary: RouteError,
        HydrateFallback: Splash,
        children: [
          ...standaloneRoutes,
          {
            id: 'shell',
            loader: requireSession,
            lazy: async () => ({ Component: (await import('./Shell')).Shell }),
            // Errors of a screen are caught inside the shell, so the tabs stay and the way out is one tap.
            children: [{ ErrorBoundary: RouteError, children: shellRoutes }],
          },
          { path: '*', Component: NotFound },
        ],
      },
    ],
    { basename: routerBasename(import.meta.env.BASE_URL) },
  );
