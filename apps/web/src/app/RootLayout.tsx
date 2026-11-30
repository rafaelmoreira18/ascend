import { Suspense, lazy, useEffect } from 'react';
import { Outlet, ScrollRestoration, useNavigate } from 'react-router';
import { SIGNED_OUT_EVENT, queryClient } from '@/api/queryClient';
import { applyTheme, watchSystemTheme } from '@/lib/theme';
import { sound } from '@/sound/engine';
import { usePrefs } from '@/stores/prefs';
import { useUi } from '@/stores/ui';
import { IconSprite, Toaster } from '@/ui';

// Rare and heavy on purpose (particles, the fanfare): loaded the first time someone levels up.
const LevelUpCelebration = lazy(() => import('./LevelUpCelebration'));

/** What every page shares: the icon sprite, toasts, the level-up moment, and the device preferences applied. */
export function RootLayout() {
  const navigate = useNavigate();
  const theme = usePrefs((state) => state.theme);
  const soundEnabled = usePrefs((state) => state.soundEnabled);
  const celebration = useUi((state) => state.celebration);

  useEffect(() => {
    applyTheme(theme);
    return watchSystemTheme(() => usePrefs.getState().theme);
  }, [theme]);

  useEffect(() => {
    sound.setEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    const onSignedOut = () => {
      queryClient.clear();
      void navigate('/', { replace: true });
    };
    window.addEventListener(SIGNED_OUT_EVENT, onSignedOut);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, onSignedOut);
  }, [navigate]);

  return (
    <>
      <IconSprite />
      <Outlet />
      <ScrollRestoration />
      <Toaster className="bottom-[var(--toast-bottom)]" />
      {celebration ? (
        <Suspense fallback={null}>
          <LevelUpCelebration celebration={celebration} />
        </Suspense>
      ) : null}
    </>
  );
}
