import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Icon } from '@/ui';
import { ENTRIES, MAX_ENTRY_LENGTH, type Entries } from '../session';

interface Props {
  values: Entries;
  onChange: (values: Entries) => void;
  /** A natural pause (moving between prompts, leaving the field): the moment to save what is written. */
  onPause: () => void;
  onDone: () => void;
  onBack: () => void;
}

const PROMPTS = ['first', 'second', 'third'] as const;

/**
 * Three gratitudes, one at a time, typed large. Everything sits in the upper half of the screen so the
 * question, the words and the button all stay above the keyboard. What was already written rises and
 * dims above the line being typed.
 */
export function GratitudeStep({ values, onChange, onPause, onDone, onBack }: Props) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const field = useRef<HTMLTextAreaElement>(null);
  const value = values[index] ?? '';

  useEffect(() => {
    field.current?.focus({ preventScroll: true });
  }, [index]);

  const write = (text: string) => {
    const next: Entries = [...values];
    next[index] = text;
    onChange(next);
  };
  const forward = () => {
    if (index < ENTRIES - 1) {
      onPause();
      setIndex(index + 1);
    } else onDone();
  };
  const back = () => {
    onPause();
    if (index > 0) setIndex(index - 1);
    else onBack();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      forward();
    }
  };

  const written = values.slice(0, index).filter((entry) => entry.trim() !== '');
  const last = index === ENTRIES - 1;

  return (
    <main id="main" className="flex flex-1 flex-col pb-6 pt-4">
      <p className="eyebrow text-accent">
        {t('morning:gratitude.eyebrow', { index: index + 1, total: ENTRIES })}
      </p>
      <h1
        key={`prompt-${index}`}
        className="mt-3 animate-rise font-display text-xl font-medium tracking-tight text-ink"
      >
        {t(`morning:gratitude.prompts.${PROMPTS[index] ?? 'first'}`)}
      </h1>

      {written.length > 0 ? (
        <ul className="mt-5 flex flex-col gap-1.5">
          {written.map((entry, position) => (
            <li key={position} className="flex animate-fade items-start gap-2 text-sm text-dim">
              <Icon name="check" size={16} className="mt-0.5 shrink-0 text-accent" />
              <span className="line-clamp-2 min-w-0 break-words">{entry}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <textarea
        key={`field-${index}`}
        ref={field}
        aria-label={t('morning:gratitude.label', { index: index + 1 })}
        placeholder={t('morning:gratitude.placeholder')}
        value={value}
        maxLength={MAX_ENTRY_LENGTH}
        rows={2}
        enterKeyHint={last ? 'done' : 'next'}
        autoCapitalize="sentences"
        onChange={(event) => write(event.target.value)}
        onBlur={onPause}
        onKeyDown={onKeyDown}
        className="mt-6 w-full resize-none border-0 border-b border-line bg-transparent pb-3 font-display text-xl font-medium leading-snug tracking-tight text-ink caret-accent outline-none transition-colors duration-180 placeholder:text-faint focus:border-accent [font-size:1.75rem]"
      />

      <div className="mt-6 flex items-center gap-2">
        <Button variant="ghost" onClick={back}>
          {t('morning:gratitude.back')}
        </Button>
        <Button
          variant={value.trim() ? 'primary' : 'glass'}
          className="flex-1"
          iconRight="arrow-right"
          onClick={forward}
        >
          {value.trim()
            ? last
              ? t('morning:gratitude.finish')
              : t('morning:gratitude.next')
            : t('morning:gratitude.skip')}
        </Button>
      </div>
    </main>
  );
}
