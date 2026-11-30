import type { MorningSession } from '@ascend/contracts';
import { useTranslation } from 'react-i18next';
import { Button, Icon, type IconName } from '@/ui';

interface Props {
  /** The session of today when it was already finished; the intro then shows it instead of inviting. */
  finished: MorningSession | null;
  onBegin: () => void;
  onLeave: () => void;
}

const OUTLINE: ReadonlyArray<{ icon: IconName; key: 'breathe' | 'gratitude' | 'vision' }> = [
  { icon: 'wind', key: 'breathe' },
  { icon: 'heart', key: 'gratitude' },
  { icon: 'mountain', key: 'vision' },
];

/** The threshold: says what is about to happen and waits for one tap, which also unlocks sound. */
export function IntroStep({ finished, onBegin, onLeave }: Props) {
  const { t } = useTranslation();

  if (finished) {
    return (
      <>
        <main id="main" className="flex flex-1 flex-col justify-center gap-6 py-6">
          <div>
            <p className="eyebrow mb-3 text-accent">{t('morning:steps.closing')}</p>
            <h1 className="font-display text-xl font-medium tracking-tight text-ink">
              {t('morning:intro.doneTitle')}
            </h1>
            <p className="mt-3 text-dim">{t('morning:intro.doneBody')}</p>
          </div>
          <Summary title={t('morning:closing.outcomes')} lines={finished.outcomes} numbered />
          <Summary title={t('morning:closing.gratitudes')} lines={finished.gratitudes} />
        </main>
        <footer className="flex flex-col gap-2 pb-[calc(var(--safe-bottom)+24px)]">
          <Button variant="primary" size="lg" block onClick={onLeave}>
            {t('morning:intro.back')}
          </Button>
          <Button variant="ghost" block onClick={onBegin}>
            {t('morning:intro.again')}
          </Button>
        </footer>
      </>
    );
  }

  return (
    <>
      <main id="main" className="flex flex-1 flex-col justify-center py-6">
        <div
          className="relative mb-10 flex size-28 items-center justify-center self-center"
          aria-hidden="true"
        >
          <span className="absolute inset-0 animate-breathe rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--accent-3)_50%,transparent),color-mix(in_oklab,var(--accent-2)_18%,transparent)_70%,transparent)]" />
          <span className="glow relative flex size-14 items-center justify-center rounded-full bg-aurora text-on-accent">
            <Icon name="sunrise" size={26} />
          </span>
        </div>
        <p className="eyebrow mb-3 text-accent">{t('morning:intro.eyebrow')}</p>
        <h1 className="font-display text-2xl font-medium tracking-tight text-ink">
          {t('morning:intro.title')}
        </h1>
        <p className="mt-4 text-dim">{t('morning:intro.body')}</p>
        <ol className="mt-8 flex flex-col gap-3">
          {OUTLINE.map((item, index) => (
            <li
              key={item.key}
              className="flex animate-rise items-center gap-3 text-ink"
              style={{ animationDelay: `${120 + index * 70}ms` }}
            >
              <span className="glass flex size-10 shrink-0 items-center justify-center rounded-full text-dim">
                <Icon name={item.icon} size={18} />
              </span>
              {t(`morning:intro.${item.key}`)}
            </li>
          ))}
        </ol>
      </main>
      <footer className="pb-[calc(var(--safe-bottom)+24px)]">
        <Button variant="primary" size="lg" block onClick={onBegin}>
          {t('morning:intro.begin')}
        </Button>
      </footer>
    </>
  );
}

export function Summary({
  title,
  lines,
  numbered = false,
}: {
  title: string;
  lines: readonly string[];
  numbered?: boolean;
}) {
  if (lines.length === 0) return null;
  return (
    <section className="glass rounded-card px-4 py-3.5">
      <h2 className="eyebrow mb-2">{title}</h2>
      <ol className="flex flex-col gap-2">
        {lines.map((line, index) => (
          <li key={index} className="flex gap-3 text-ink">
            {numbered ? <span className="num w-4 shrink-0 text-accent">{index + 1}</span> : null}
            <span className="min-w-0 break-words">{line}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
