import type { Me } from '@/api/types';

const SKIP_KEY = 'ascend.onboarding-skipped';

function skipped(): boolean {
  try {
    return sessionStorage.getItem(SKIP_KEY) === '1';
  } catch {
    return false;
  }
}

/** "Later" lasts for the browser session: the wheel is offered again on the next visit. */
export function skipOnboarding(): void {
  try {
    sessionStorage.setItem(SKIP_KEY, '1');
  } catch {
    /* Private mode: the welcome screen simply comes back on reload. */
  }
}

export const WELCOME_PATH = '/welcome';

/**
 * Where someone who has never assessed the wheel is sent when they enter the app: the first step of
 * onboarding. `null` lets them through (already onboarded, or they chose "Later" in this session).
 */
export function onboardingRedirect(me: Pick<Me, 'onboarded'>): string | null {
  return me.onboarded || skipped() ? null : WELCOME_PATH;
}
