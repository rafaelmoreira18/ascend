import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { IconButton } from '@/ui';
import { STEPS, type Step } from '../session';

/** The only chrome of the session: where you are among the four steps, and the way out. */
export function SessionHeader({ step, onClose }: { step: Step; onClose: () => void }) {
  const { t } = useTranslation();
  const position = step === 'intro' ? -1 : STEPS.indexOf(step);
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4">
      <p className="eyebrow">{t('morning:title')}</p>
      {position >= 0 ? (
        <ol
          className="flex flex-1 items-center justify-center gap-1.5"
          aria-label={t('morning:steps.progress', {
            step: position + 1,
            total: STEPS.length,
            name: t(`morning:steps.${STEPS[position]}`),
          })}
        >
          {STEPS.map((name, index) => (
            <li
              key={name}
              aria-hidden="true"
              className={cn(
                'h-1 rounded-full transition-[width,background-color] duration-[320ms] ease-out',
                index === position ? 'w-6 bg-ink' : index < position ? 'w-2 bg-accent' : 'w-2 bg-glass-hover',
              )}
            />
          ))}
        </ol>
      ) : (
        <span className="flex-1" />
      )}
      <IconButton
        icon="close"
        variant="ghost"
        label={t('morning:close')}
        onClick={onClose}
        className="-mr-2"
      />
    </header>
  );
}
