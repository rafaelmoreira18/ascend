import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from '@/ui';

/** Entry point of the guided morning session; Today shows it until the session of the day is completed. */
export function MorningCard() {
  const { t } = useTranslation();
  return (
    <Link
      to="/morning"
      className="glass group relative flex min-h-[76px] items-center gap-3 overflow-hidden rounded-card py-3 pl-3 pr-4 transition-[transform,background-color] duration-180 ease-out hover:bg-glass-hover active:scale-[0.985]"
    >
      <span className="relative flex size-12 shrink-0 items-center justify-center" aria-hidden="true">
        <span className="absolute inset-0 animate-breathe rounded-full bg-accent-2/20" />
        <span className="absolute inset-2 rounded-full bg-accent-3/15" />
        <Icon name="sunrise" size={22} className="relative text-ink" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-ink">{t('today:morning.title')}</span>
        <span className="block text-sm leading-snug text-dim">{t('today:morning.body')}</span>
      </span>
      <span className="inline-flex items-center gap-1 text-sm font-medium text-accent">
        {t('today:morning.begin')}
        <Icon
          name="chevron-right"
          size={16}
          className="transition-transform duration-180 group-hover:translate-x-0.5"
        />
      </span>
    </Link>
  );
}
