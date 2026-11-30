import type { VisionItem } from '@ascend/contracts';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { VISION_PATH } from '@/features/vision';
import { Button, Icon } from '@/ui';
import { MAX_ENTRY_LENGTH, type Entries } from '../session';

interface Props {
  /** The picture showing behind right now; null when the board is empty. */
  image: VisionItem | null;
  outcomes: Entries;
  fromTasks: boolean;
  onChange: (values: Entries) => void;
  /** Leaving a field: the moment to save what is written. */
  onPause: () => void;
  onDone: () => void;
}

const SLOTS = ['first', 'second', 'third'] as const;

/**
 * Visualization: the user's own pictures fill the screen (the backdrop plays them) while the three
 * outcomes of the day are set at the thumb, in glass rows that float over the picture. The caption of the picture on screen is
 * shown large at the top: it is the user's own sentence about the life they are building.
 */
export function VisionStep({ image, outcomes, fromTasks, onChange, onPause, onDone }: Props) {
  const { t } = useTranslation();
  const write = (index: number, text: string) => {
    const next: Entries = [...outcomes];
    next[index] = text;
    onChange(next);
  };

  return (
    <main
      id="main"
      className="flex flex-1 flex-col justify-between gap-6 pb-[calc(var(--safe-bottom)+16px)] pt-2"
    >
      <div className="min-h-16">
        {image?.caption ? (
          <p
            key={image.id}
            className="max-w-[22ch] animate-fade font-display text-lg font-medium leading-snug text-ink [animation-duration:1600ms]"
          >
            {image.caption}
          </p>
        ) : null}
      </div>

      <section aria-labelledby="vision-title">
        <h1 id="vision-title" className="font-display text-xl font-medium tracking-tight text-ink">
          {t('morning:vision.title')}
        </h1>
        <p className="mt-1 text-sm text-dim">{t('morning:vision.body')}</p>

        <ol className="mt-4 flex flex-col gap-2">
          {SLOTS.map((slot, index) => (
            <li
              key={slot}
              className="glass-dense flex min-h-12 items-center gap-3 rounded-control pl-4 pr-2 focus-within:border-accent/70"
            >
              <span className="num w-3 shrink-0 text-accent" aria-hidden="true">
                {index + 1}
              </span>
              <input
                aria-label={t('morning:vision.outcome', { index: index + 1 })}
                placeholder={t(`morning:vision.placeholders.${slot}`)}
                value={outcomes[index] ?? ''}
                maxLength={MAX_ENTRY_LENGTH}
                enterKeyHint={index === SLOTS.length - 1 ? 'done' : 'next'}
                onChange={(event) => write(index, event.target.value)}
                onBlur={onPause}
                className="h-12 min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-dim"
              />
            </li>
          ))}
        </ol>

        {fromTasks ? (
          <p className="mt-2 flex items-center gap-1.5 px-1 text-xs text-dim">
            <Icon name="flag" size={14} />
            {t('morning:vision.fromTasks')}
          </p>
        ) : null}
        {!image ? (
          <p className="mt-2 px-1 text-xs text-dim">
            {t('morning:vision.noImages')}{' '}
            <Link to={VISION_PATH} className="font-medium text-ink underline underline-offset-2">
              {t('morning:vision.openBoard')}
            </Link>
          </p>
        ) : null}

        <Button variant="primary" size="lg" block className="mt-4" onClick={onDone}>
          {t('morning:vision.finish')}
        </Button>
      </section>
    </main>
  );
}
