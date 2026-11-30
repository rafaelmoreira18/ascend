import { ICON_NAMES } from '@ascend/domain';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { weekdayLabels } from '@/lib/format';
import { Field, Icon, Stepper } from '@/ui';
import { DETAIL_MAX, NAME_MAX, UNIT_MAX, targetBounds, type DraftError, type HabitDraft } from '../form';

export interface HabitFieldsProps {
  draft: HabitDraft;
  errors: Partial<Record<'name' | 'target' | 'weekdays', DraftError>>;
  onChange: (patch: Partial<HabitDraft>) => void;
  /** Focus the name when the step opens (new habits; not on edit, where it would raise the keyboard). */
  autoFocus?: boolean;
}

/** The fields of a habit. Which ones appear depends on the kind chosen in the first step. */
export function HabitFields({ draft, errors, onChange, autoFocus }: HabitFieldsProps) {
  const { t, i18n } = useTranslation();
  const { kind } = draft;
  const bounds = targetBounds(kind);
  const days = weekdayLabels(i18n.language, 'narrow');
  const dayNames = weekdayLabels(i18n.language, 'short');
  const hasTarget = kind === 'count' || kind === 'timed' || kind === 'weekly';

  const toggleDay = (day: number) => {
    const next = draft.weekdays.includes(day)
      ? draft.weekdays.filter((item) => item !== day)
      : [...draft.weekdays, day];
    onChange({ weekdays: next });
  };

  return (
    <div className="flex flex-col gap-5">
      <Field
        label={t('habits:form.name')}
        placeholder={t(`habits:kinds.${kind}.placeholder`)}
        value={draft.name}
        maxLength={NAME_MAX}
        onChange={(event) => onChange({ name: event.target.value })}
        error={errors.name ? t(`habits:form.errors.${errors.name}`) : undefined}
        autoComplete="off"
        enterKeyHint="done"
        data-autofocus={autoFocus ? '' : undefined}
      />

      {hasTarget ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-dim" id="habit-target-label">
            {t(`habits:form.target.${kind}`)}
          </span>
          <div className="flex items-center gap-3">
            <Stepper
              value={draft.target}
              min={bounds.min}
              max={bounds.max}
              step={bounds.step}
              onChange={(target) => onChange({ target })}
              label={t(`habits:form.target.${kind}`)}
              decrementLabel={t('habits:form.less')}
              incrementLabel={t('habits:form.more')}
            />
            {kind === 'count' ? (
              <Field
                className="min-w-0 flex-1 [&>label]:sr-only"
                label={t('habits:form.unit')}
                placeholder={t('habits:form.unitPlaceholder')}
                value={draft.unit}
                maxLength={UNIT_MAX}
                onChange={(event) => onChange({ unit: event.target.value })}
                autoComplete="off"
                autoCapitalize="none"
              />
            ) : (
              <span className="text-sm text-dim">{t(`habits:form.targetUnit.${kind}`)}</span>
            )}
          </div>
          {errors.target ? (
            <p role="alert" className="text-xs text-danger">
              {t(`habits:form.errors.${errors.target}`)}
            </p>
          ) : null}
        </div>
      ) : null}

      {kind !== 'weekly' ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-dim" id="habit-days-label">
            {t('habits:form.weekdays')}
          </span>
          <div role="group" aria-labelledby="habit-days-label" className="flex justify-between gap-1">
            {days.map((label, day) => {
              const selected = draft.weekdays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={selected}
                  aria-label={dayNames[day]}
                  onClick={() => toggleDay(day)}
                  className={cn(
                    'flex size-11 items-center justify-center rounded-full border text-sm font-medium uppercase',
                    'transition-[background-color,border-color,color,transform] duration-180 active:scale-90',
                    selected ? 'border-accent/60 bg-accent/15 text-ink' : 'border-line bg-glass text-faint',
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
          {errors.weekdays ? (
            <p role="alert" className="text-xs text-danger">
              {t(`habits:form.errors.${errors.weekdays}`)}
            </p>
          ) : (
            <p className="text-xs text-faint">{t('habits:form.weekdaysHint')}</p>
          )}
        </div>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-dim" id="habit-icon-label">
          {t('habits:form.icon')}
        </span>
        <div
          role="radiogroup"
          aria-labelledby="habit-icon-label"
          className="no-scrollbar -mx-4 grid grid-flow-col grid-rows-2 gap-1.5 overflow-x-auto px-4 pb-1"
        >
          {ICON_NAMES.map((name) => {
            const selected = draft.icon === name;
            return (
              <button
                key={name}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={name}
                onClick={() => onChange({ icon: name })}
                className={cn(
                  'flex size-11 items-center justify-center rounded-control border transition-colors duration-180',
                  selected
                    ? 'border-accent/60 bg-accent/15 text-accent'
                    : 'border-transparent bg-glass text-dim hover:text-ink',
                )}
              >
                <Icon name={name} size={20} />
              </button>
            );
          })}
        </div>
      </div>

      <Field
        multiline
        rows={2}
        label={t('habits:form.detail')}
        placeholder={t('habits:form.detailPlaceholder')}
        value={draft.detail}
        maxLength={DETAIL_MAX}
        onChange={(event) => onChange({ detail: event.target.value })}
      />
    </div>
  );
}
