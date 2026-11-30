import { Suspense, lazy, useEffect, useState } from 'react';
import * as m from 'motion/react-m';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation, useNavigation } from 'react-router';
import { useMe } from '@/api/session';
import { timing } from '@/lib/motion';
import { useUi } from '@/stores/ui';
import { Aurora, Icon, Skeleton } from '@/ui';
import { GuestBanner } from './GuestBanner';
import { TabBar } from './TabBar';
import { TopBar } from './TopBar';

// Sheets open on demand, so their code is fetched on demand too.
const QuickLogSheet = lazy(() => import('./QuickLogSheet'));
const ProfileSheet = lazy(() => import('./ProfileSheet'));
// The audio player belongs to the Learn feature; the shell gives it its place above the tab bar. While
// something is docked there, `--dock-h` lifts the end of the screen above it.
const PlayerDock = lazy(() => import('@/features/learn/player/PlayerDock'));

/** True once `flag` has been on for `delay` ms: avoids flashing a skeleton for a chunk that is already cached. */
function useDelayed(flag: boolean, delay: number): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setOn(flag), flag ? delay : 0);
    return () => window.clearTimeout(timer);
  }, [flag, delay]);
  return flag && on;
}

function RouteSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <Skeleton className="h-40 rounded-card" />
      <Skeleton className="h-[72px] rounded-card" />
      <Skeleton className="h-[72px] rounded-card" />
      <Skeleton className="h-[72px] rounded-card" />
    </div>
  );
}

/**
 * The frame of the signed-in app: top bar, the screen, the tab bar (a rail on wide screens) with the
 * quick-log button at its end, and the two sheets it owns. The column is 480 px wide at most, as on a phone.
 */
export function Shell() {
  const { t } = useTranslation();
  const me = useMe();
  const location = useLocation();
  const navigation = useNavigation();
  const quickLogOpen = useUi((state) => state.quickLogOpen);
  const setQuickLogOpen = useUi((state) => state.setQuickLogOpen);
  const profileOpen = useUi((state) => state.profileOpen);
  const setProfileOpen = useUi((state) => state.setProfileOpen);
  // Each sheet's code stays mounted after its first opening so it can animate out.
  const [loaded, setLoaded] = useState({ quickLog: false, profile: false });

  if ((quickLogOpen && !loaded.quickLog) || (profileOpen && !loaded.profile)) {
    setLoaded({ quickLog: loaded.quickLog || quickLogOpen, profile: loaded.profile || profileOpen });
  }

  // Toasts and other floating pieces position themselves above the tab bar while the shell is on screen.
  useEffect(() => {
    document.documentElement.dataset.shell = '';
    return () => {
      delete document.documentElement.dataset.shell;
    };
  }, []);

  const changingScreen = navigation.state === 'loading' && navigation.location.pathname !== location.pathname;
  const showSkeleton = useDelayed(changingScreen, 160);

  // Signing out clears the session a moment before the route changes.
  if (!me) return null;

  return (
    <div className="min-h-dvh rail:pl-[var(--rail-w)]">
      <Aurora />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] focus:rounded-control focus:bg-raised focus:px-4 focus:py-2 focus:text-ink"
      >
        {t('common:app.skipToContent')}
      </a>
      <TopBar me={me} />
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto w-full max-w-[480px] px-4 pb-[calc(var(--tabbar-h)+var(--safe-bottom)+var(--dock-h,0px)+40px)] pt-2 outline-none rail:pb-[calc(56px+var(--dock-h,0px))]"
      >
        {me.kind === 'guest' ? <GuestBanner /> : null}
        {showSkeleton ? (
          <RouteSkeleton />
        ) : (
          <m.div
            key={location.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.26, ease: timing.ease }}
          >
            <Outlet />
          </m.div>
        )}
      </main>

      <Suspense fallback={null}>
        <PlayerDock />
      </Suspense>

      <TabBar
        action={
          <button
            type="button"
            aria-label={t('common:quickLog.open')}
            aria-haspopup="dialog"
            onClick={() => setQuickLogOpen(true)}
            className="flex size-12 items-center justify-center rounded-full border border-line bg-glass text-accent transition-[transform,background-color] duration-180 ease-out hover:bg-glass-hover active:scale-[0.92]"
          >
            <Icon name="plus" size={24} strokeWidth={2} />
          </button>
        }
      />

      <Suspense fallback={null}>
        {loaded.quickLog ? (
          <QuickLogSheet open={quickLogOpen} onClose={() => setQuickLogOpen(false)} me={me} />
        ) : null}
        {loaded.profile ? (
          <ProfileSheet open={profileOpen} onClose={() => setProfileOpen(false)} me={me} />
        ) : null}
      </Suspense>
    </div>
  );
}
