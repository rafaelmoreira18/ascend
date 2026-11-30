import { useTranslation } from 'react-i18next';
import type { HabitKind } from '@/api/types';
import { Icon } from '@/ui';
import { KINDS, KIND_ICONS } from '../kinds';

export interface KindPickerProps {
  onPick: (kind: HabitKind) => void;
  onTemplates: () => void;
}

/** First step of a new habit: the kind decides everything the form asks next. */
export function KindPicker({ onPick, onTemplates }: KindPickerProps) {
  const { t } = useTranslation();
  const option =
    'glass flex min-h-[68px] w-full items-center gap-3 rounded-card px-3 py-2.5 text-left ' +
    'transition-[transform,background-color] duration-180 ease-out hover:bg-glass-hover active:scale-[0.985]';
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2">
        {KINDS.map((kind) => (
          <li key={kind}>
            <button type="button" className={option} onClick={() => onPick(kind)}>
              <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-glass-hover text-accent">
                <Icon name={KIND_ICONS[kind]} size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-ink">{t(`habits:kinds.${kind}.name`)}</span>
                <span className="block text-sm text-dim">{t(`habits:kinds.${kind}.description`)}</span>
              </span>
              <Icon name="chevron-right" size={18} className="text-faint" />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className={`${option} mt-2 border-dashed`} onClick={onTemplates}>
        <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-glass-hover text-xp">
          <Icon name="grid" size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-ink">{t('habits:form.fromTemplate')}</span>
          <span className="block text-sm text-dim">{t('habits:form.fromTemplateHint')}</span>
        </span>
        <Icon name="chevron-right" size={18} className="text-faint" />
      </button>
    </div>
  );
}
