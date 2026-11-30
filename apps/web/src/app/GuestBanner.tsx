import { useTranslation } from 'react-i18next';
import { useUi } from '@/stores/ui';
import { Icon } from '@/ui';

/** Slim reminder that a demo account is temporary, with the way to keep it. Shown once per session. */
export function GuestBanner() {
  const { t } = useTranslation();
  const dismissed = useUi((state) => state.guestBannerDismissed);
  const dismiss = useUi((state) => state.dismissGuestBanner);
  const openProfile = useUi((state) => state.setProfileOpen);
  if (dismissed) return null;

  return (
    <aside className="glass mb-4 flex min-h-11 items-center gap-1 rounded-control py-1 pl-3 pr-1 text-xs text-dim animate-fade">
      <Icon name="info" size={16} className="text-accent-3" />
      <p className="min-w-0 flex-1 py-1 pl-1 leading-tight">{t('common:guest.banner')}</p>
      <button
        type="button"
        onClick={() => openProfile(true)}
        className="inline-flex min-h-9 shrink-0 items-center rounded-[10px] px-2 font-semibold text-accent hover:bg-glass-hover"
      >
        {t('common:guest.keep')}
      </button>
      <button
        type="button"
        aria-label={t('common:guest.dismiss')}
        onClick={dismiss}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-faint hover:bg-glass-hover hover:text-dim"
      >
        <Icon name="close" size={16} />
      </button>
    </aside>
  );
}
