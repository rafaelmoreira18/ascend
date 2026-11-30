import type { PodcastTopic } from '@ascend/contracts';
import { useTranslation } from 'react-i18next';
import { Chip, Skeleton } from '@/ui';

export interface TopicChipsProps {
  topics: PodcastTopic[] | undefined;
  selected: string | null;
  onSelect: (key: string | null) => void;
}

/** One row of topics that scrolls sideways, bleeding to the edges of the screen. Tapping the selected one clears it. */
export function TopicChips({ topics, selected, onSelect }: TopicChipsProps) {
  const { t } = useTranslation();
  return (
    <div
      role="group"
      aria-label={t('learn:topics.label')}
      className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5"
    >
      {topics
        ? topics.map((topic) => (
            <Chip
              key={topic.key}
              selected={selected === topic.key}
              onClick={() => onSelect(selected === topic.key ? null : topic.key)}
              className="shrink-0 px-3.5 text-sm"
            >
              {t(`learn:topics.${topic.key}`, { defaultValue: topic.name })}
            </Chip>
          ))
        : ['w-24', 'w-32', 'w-20', 'w-28', 'w-24'].map((width, index) => (
            <Skeleton key={index} className={`h-9 shrink-0 rounded-full ${width}`} />
          ))}
    </div>
  );
}
