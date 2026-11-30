import { QueryClientProvider } from '@tanstack/react-query';
import { LazyMotion, MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import './ui/theme.css';
import { i18nReady } from './i18n';
import { queryClient } from './api/queryClient';
import { createRouter } from './app/router';
import { startSync } from './app/sync';
import { listenForFirstGesture } from './sound/engine';

const loadMotionFeatures = () => import('./app/motionFeatures').then((module) => module.default);

async function boot(): Promise<void> {
  // `vite --mode mock`: an in-memory API answers instead of the network. The import is dropped from
  // every other build, so none of it reaches production.
  if (import.meta.env.VITE_API_MOCK === 'true') {
    const { installMockApi } = await import('./api/mock');
    installMockApi();
  }

  // Nothing is painted in the fallback language while the user's own is on its way.
  await i18nReady;
  startSync();
  listenForFirstGesture();
  const router = createRouter();

  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        {/* The animation engine arrives in its own chunk, after the first paint; `user` honours reduced motion. */}
        <LazyMotion features={loadMotionFeatures} strict>
          <MotionConfig reducedMotion="user">
            <RouterProvider router={router} />
          </MotionConfig>
        </LazyMotion>
      </QueryClientProvider>
    </StrictMode>,
  );

  if (import.meta.env.PROD) {
    const { registerServiceWorker } = await import('./app/pwa');
    registerServiceWorker();
  }
}

void boot();
