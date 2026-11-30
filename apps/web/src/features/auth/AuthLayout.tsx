import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { usePrefs } from '@/stores/prefs';
import { AscentMark, Aurora } from '@/ui';

/** Frame of the pages outside the app: full aurora, the wordmark, and a language switch for first-time visitors. */
export function AuthLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const locale = usePrefs((state) => state.locale);
  const setPrefs = usePrefs((state) => state.set);
  const other = locale === 'en' ? 'pt-BR' : 'en';

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col px-5 pt-safe">
      <Aurora intensity="full" />
      <header className="flex h-14 shrink-0 items-center justify-between">
        <Link to="/" className="-ml-1 inline-flex min-h-11 items-center gap-2 rounded-control px-1">
          <AscentMark size={26} />
          <span className="font-display text-lg font-medium tracking-tight text-ink">
            {t('common:app.name')}
          </span>
        </Link>
        <button
          type="button"
          lang={other}
          onClick={() => setPrefs({ locale: other })}
          className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-dim hover:text-ink"
        >
          {t(`common:languages.${other}`)}
        </button>
      </header>
      <main id="main" className="flex flex-1 flex-col pb-[calc(var(--safe-bottom)+24px)]">
        {children}
      </main>
    </div>
  );
}
