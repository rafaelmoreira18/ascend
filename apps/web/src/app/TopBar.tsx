import { useTranslation } from 'react-i18next';
import { useMatches } from 'react-router';
import type { Me } from '@/api/types';
import { dayPart, useCurrentDay } from '@/lib/day';
import { formatDay } from '@/lib/format';
import { useUi } from '@/stores/ui';
import { Avatar } from '@/ui';
import type { RouteHandle } from './feature';
import { OfflineIndicator } from './OfflineIndicator';

/** Date and greeting on Today, the screen title elsewhere; the avatar opens the profile sheet. */
export function TopBar({ me }: { me: Me }) {
  const { t, i18n } = useTranslation();
  const matches = useMatches();
  const handle = [...matches].reverse().find((match) => match.handle)?.handle as RouteHandle | undefined;
  const day = useCurrentDay(me.timezone);
  const openProfile = useUi((state) => state.setProfileOpen);

  const greeting = t(`common:greeting.${dayPart()}`);
  // A demo account has a placeholder name; greeting it by that name would read as a form letter.
  const greetingLine =
    me.kind === 'member' && me.displayName
      ? t('common:greeting.named', { greeting, name: me.displayName.split(' ')[0] })
      : greeting;

  return (
    <header className="sticky top-0 z-30 pt-safe">
      <div
        className="absolute inset-0 -bottom-4 bg-bg/85 backdrop-blur-lg [mask-image:linear-gradient(to_bottom,black_70%,transparent)]"
        aria-hidden="true"
      />
      <div className="relative mx-auto flex h-16 w-full max-w-[480px] items-center justify-between gap-3 px-4">
        <div className="min-w-0">
          {handle?.greeting ? (
            <>
              <p className="eyebrow truncate">{formatDay(day, i18n.language)}</p>
              <h1 className="truncate font-display text-lg font-medium leading-tight tracking-tight text-ink">
                {greetingLine}
              </h1>
            </>
          ) : (
            <h1 className="truncate font-display text-xl font-medium tracking-tight text-ink">
              {handle?.titleKey ? t(handle.titleKey) : t('common:app.name')}
            </h1>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <OfflineIndicator />
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => openProfile(true)}
            className="rounded-full transition-transform duration-180 active:scale-[0.92]"
          >
            {/* Named by its content, so the initials on screen are part of the name. */}
            <Avatar name={me.displayName} guest={me.kind === 'guest'} decorative={false} />
            <span className="sr-only">{t('common:profile.open')}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
