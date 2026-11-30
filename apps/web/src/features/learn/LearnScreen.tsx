import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Button, EmptyState, Skeleton } from '@/ui';
import { MIN_SEARCH, learnError, useContinue, useFollows, useQueue, useSearch, useTopics } from './api';
import { ContinueRail } from './components/ContinueRail';
import { FollowsGrid } from './components/FollowsGrid';
import { ListeningGoal } from './components/ListeningGoal';
import { QueueList } from './components/QueueList';
import { SearchField } from './components/SearchField';
import { ShowRow } from './components/ShowRow';
import { TopicChips } from './components/TopicChips';
import { useDebounced } from './useDebounced';
import { useEpisodeActions } from './useEpisodeActions';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="eyebrow">{title}</h2>
      {children}
    </section>
  );
}

/**
 * The Learn tab. Search and topics stay at the top; below them is either what the user is looking for
 * (results of a search or the chart of a topic) or their own corner: today's listening, what to
 * continue, the queue and the shows they follow.
 */
export function LearnScreen() {
  // The search lives in the address (`/learn?q=stoic&topic=philosophy`): going into a show and back
  // returns to the same results, and a search can be shared or reloaded.
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(() => params.get('q') ?? '');
  const topic = params.get('topic');
  // The directory is asked once the typing pauses, not on every key.
  const q = useDebounced(text.trim(), 350);
  const topics = useTopics();
  const searching = q.length >= MIN_SEARCH || topic !== null;
  const search = useSearch(q, topic);
  const waiting = searching && (search.isFetching || text.trim() !== q);

  const setParam = useCallback(
    (name: string, value: string | null) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (value) next.set(name, value);
          else next.delete(name);
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  useEffect(() => {
    setParam('q', q.length >= MIN_SEARCH ? q : null);
  }, [q, setParam]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <SearchField value={text} onChange={setText} busy={waiting} />
        <TopicChips topics={topics.data} selected={topic} onSelect={(key) => setParam('topic', key)} />
      </div>
      {searching ? (
        <Results q={q.length >= MIN_SEARCH ? q : ''} topic={topic} search={search} />
      ) : (
        <Home onBrowse={() => setParam('topic', 'self-improvement')} />
      )}
    </div>
  );
}

function Results({
  q,
  topic,
  search,
}: {
  q: string;
  topic: string | null;
  search: ReturnType<typeof useSearch>;
}) {
  const { t } = useTranslation();
  const topicName = topic ? t(`learn:topics.${topic}`, { defaultValue: topic }) : '';
  const title = q
    ? topic
      ? t('learn:search.resultsInTopic', { q, topic: topicName })
      : t('learn:search.results', { q })
    : t('learn:search.top', { topic: topicName });

  if (search.isPending) {
    return (
      <Section title={title}>
        <div className="flex flex-col gap-2" aria-busy="true">
          {[0, 1, 2, 3, 4].map((index) => (
            <Skeleton key={index} className="h-[90px] rounded-card" />
          ))}
        </div>
      </Section>
    );
  }
  if (search.isError) {
    return (
      <EmptyState
        icon="offline"
        title={t('learn:search.errorTitle')}
        action={<Button onClick={() => void search.refetch()}>{t('common:actions.retry')}</Button>}
      >
        {learnError(t, search.error)}
      </EmptyState>
    );
  }
  if (search.data.length === 0) {
    return (
      <EmptyState icon="search" title={t('learn:search.emptyTitle')}>
        {q ? t('learn:search.emptyBody', { q }) : t('learn:search.emptyTopic')}
      </EmptyState>
    );
  }
  return (
    <Section title={title}>
      <ul className="flex flex-col gap-2">
        {search.data.map((show) => (
          <ShowRow key={show.id} show={show} />
        ))}
      </ul>
    </Section>
  );
}

function Home({ onBrowse }: { onBrowse: () => void }) {
  const { t } = useTranslation();
  const resume = useContinue();
  const follows = useFollows();
  const queue = useQueue();
  const actions = useEpisodeActions();

  if (follows.isPending || resume.isPending) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-[92px] rounded-card" />
        <Skeleton className="h-[168px] rounded-card" />
        <div className="grid grid-cols-3 gap-3">
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} className="aspect-square rounded-[18px]" />
          ))}
        </div>
      </div>
    );
  }
  if (follows.isError) {
    return (
      <EmptyState
        icon="offline"
        title={t('common:routeError.title')}
        action={<Button onClick={() => void follows.refetch()}>{t('common:actions.retry')}</Button>}
      >
        {learnError(t, follows.error)}
      </EmptyState>
    );
  }

  const continuing = resume.data ?? [];
  const queued = queue.data ?? [];
  const nothingYet = follows.data.length === 0 && continuing.length === 0 && queued.length === 0;

  if (nothingYet) {
    return (
      <EmptyState
        icon="headphones"
        title={t('learn:follows.emptyTitle')}
        action={
          <Button variant="primary" icon="search" onClick={onBrowse}>
            {t('learn:follows.emptyAction')}
          </Button>
        }
      >
        {t('learn:follows.emptyBody')}
      </EmptyState>
    );
  }

  return (
    <>
      <ListeningGoal />
      {continuing.length > 0 ? (
        <Section title={t('learn:continue.title')}>
          <ContinueRail episodes={continuing} actions={actions} />
        </Section>
      ) : null}
      {queued.length > 0 ? (
        <Section title={t('learn:queue.title')}>
          <QueueList queue={queued} />
        </Section>
      ) : null}
      <Section title={t('learn:follows.title')}>
        {follows.data.length > 0 ? (
          <FollowsGrid shows={follows.data} />
        ) : (
          <p className="glass rounded-card p-4 text-sm text-dim">{t('learn:follows.emptyBody')}</p>
        )}
      </Section>
    </>
  );
}
