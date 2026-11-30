import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation, useNavigation } from 'react-router';
import { cn } from '@/lib/cn';
import { AscentMark, Icon } from '@/ui';
import { tabs } from './features';

/**
 * The five tabs. On a phone it is a glass bar at the bottom, clear of the home indicator; from 900 px it
 * becomes a rail on the left. The aurora marker slides to the active tab, and it moves the moment a tab
 * is tapped, before the next screen has finished loading.
 *
 * `action` is the shell's one global action (quick log). It lives in the bar, at the thumb's end of it
 * (the foot of the rail on a wide screen), rather than floating over the screen: whatever floats over a
 * scrolling list ends up on top of some row's control.
 */
export function TabBar({ action }: { action?: ReactNode }) {
  const { t } = useTranslation();
  const location = useLocation();
  const navigation = useNavigation();
  const pathname = navigation.location?.pathname ?? location.pathname;
  const active = tabs.findIndex((tab) => pathname === tab.path || pathname.startsWith(`${tab.path}/`));

  return (
    <div
      className={cn(
        'glass-dense fixed inset-x-0 bottom-0 z-40 border-x-0 border-b-0 pb-safe',
        'rail:inset-y-0 rail:left-0 rail:right-auto rail:flex rail:w-[var(--rail-w)] rail:flex-col rail:border-y-0 rail:border-l-0 rail:border-r rail:pb-0',
      )}
    >
      <div className="hidden h-20 shrink-0 items-center justify-center rail:flex">
        <AscentMark size={34} title={t('common:app.name')} />
      </div>
      <div className="mx-auto flex max-w-[520px] items-center rail:mx-0 rail:min-h-0 rail:flex-1 rail:flex-col rail:items-stretch">
      <nav aria-label={t('common:tabs.label')} className="min-w-0 flex-1 rail:flex-none">
      <ul
        className="relative flex h-[var(--tabbar-h)] rail:h-auto rail:flex-col"
        style={{ '--i': Math.max(0, active), '--n': tabs.length } as CSSProperties}
      >
        <li
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute left-0 top-0 flex w-[calc(100%/var(--n))] justify-center transition-[transform,opacity] duration-[320ms] ease-out',
            'translate-x-[calc(var(--i)*100%)] rail:h-[72px] rail:w-auto rail:translate-x-0 rail:translate-y-[calc(var(--i)*100%)] rail:items-center',
            active < 0 && 'opacity-0',
          )}
        >
          <span className="bg-aurora h-[3px] w-9 rounded-full shadow-[0_0_14px_1px_var(--accent)] rail:h-9 rail:w-[3px]" />
        </li>
        {tabs.map((tab, index) => (
          <li key={tab.path} className="flex-1 rail:h-[72px] rail:flex-none">
            <NavLink
              to={tab.path}
              className={cn(
                'flex h-full flex-col items-center justify-center gap-1 text-xs font-medium transition-colors duration-180',
                index === active ? 'text-ink' : 'text-faint hover:text-dim',
              )}
            >
              <Icon
                name={tab.icon}
                size={22}
                strokeWidth={index === active ? 2 : 1.75}
                className={index === active ? 'text-accent' : undefined}
              />
              {t(tab.labelKey)}
            </NavLink>
          </li>
        ))}
      </ul>
      </nav>
      {action ? (
        <div className="flex shrink-0 items-center justify-center pl-1 pr-3 rail:mt-auto rail:px-0 rail:pb-6 rail:pt-4">
          {action}
        </div>
      ) : null}
      </div>
    </div>
  );
}
