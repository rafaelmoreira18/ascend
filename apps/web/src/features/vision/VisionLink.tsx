import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from '@/ui';
import { VISION_PATH } from './index';

/** The way into the vision board from another screen: one quiet row. */
export function VisionLink({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <Link
      to={VISION_PATH}
      className={`glass flex min-h-16 items-center gap-3 rounded-card px-3 py-2.5 transition-[transform,background-color] duration-180 ease-out hover:bg-glass-hover active:scale-[0.985] ${className ?? ''}`}
    >
      <span
        className="flex size-11 shrink-0 items-center justify-center rounded-control bg-glass-hover text-dim"
        aria-hidden="true"
      >
        <Icon name="image" size={22} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-ink">{t('vision:link.title')}</span>
        <span className="block truncate text-sm text-dim">{t('vision:link.hint')}</span>
      </span>
      <Icon name="chevron-right" size={18} className="text-faint" />
    </Link>
  );
}
