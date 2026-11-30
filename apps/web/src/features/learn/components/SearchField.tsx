import { useTranslation } from 'react-i18next';
import { Icon, Spinner } from '@/ui';

export interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  busy: boolean;
}

export function SearchField({ value, onChange, busy }: SearchFieldProps) {
  const { t } = useTranslation();
  return (
    <div
      role="search"
      className="glass flex h-13 items-center gap-3 rounded-control pl-4 pr-1.5 transition-[border-color,background-color] duration-180 focus-within:border-accent/70 focus-within:bg-glass-hover"
    >
      {busy ? <Spinner className="text-accent" /> : <Icon name="search" className="text-faint" />}
      <input
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        maxLength={80}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={t('learn:search.label')}
        placeholder={t('learn:search.placeholder')}
        className="h-full min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-faint [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          aria-label={t('learn:search.clear')}
          onClick={() => onChange('')}
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-dim transition-colors duration-180 hover:bg-glass hover:text-ink"
        >
          <Icon name="close" size={18} />
        </button>
      ) : null}
    </div>
  );
}
