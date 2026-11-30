import { create } from 'zustand';

export interface Celebration {
  level: number;
  /** Key of the level title in the `common` dictionary (`levels.<key>`). */
  titleKey: string;
}

interface UiState {
  quickLogOpen: boolean;
  profileOpen: boolean;
  /** The level-up moment currently on screen, if any. */
  celebration: Celebration | null;
  /** Highest level already celebrated in this tab, so a refetch never replays the moment. */
  celebratedLevel: number;
  /** The demo banner is shown once per browser session. */
  guestBannerDismissed: boolean;
  setQuickLogOpen: (open: boolean) => void;
  setProfileOpen: (open: boolean) => void;
  celebrate: (celebration: Celebration) => void;
  dismissCelebration: () => void;
  dismissGuestBanner: () => void;
}

const BANNER_KEY = 'ascend.guest-banner';

function readSession(key: string): boolean {
  try {
    return sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

export const useUi = create<UiState>((set, get) => ({
  quickLogOpen: false,
  profileOpen: false,
  celebration: null,
  celebratedLevel: 0,
  guestBannerDismissed: readSession(BANNER_KEY),
  setQuickLogOpen: (quickLogOpen) => set({ quickLogOpen }),
  setProfileOpen: (profileOpen) => set({ profileOpen }),
  celebrate: (celebration) => {
    if (celebration.level <= get().celebratedLevel) return;
    set({ celebration, celebratedLevel: celebration.level });
  },
  dismissCelebration: () => set({ celebration: null }),
  dismissGuestBanner: () => {
    try {
      sessionStorage.setItem(BANNER_KEY, '1');
    } catch {
      /* Private mode: the banner simply comes back on reload. */
    }
    set({ guestBannerDismissed: true });
  },
}));
