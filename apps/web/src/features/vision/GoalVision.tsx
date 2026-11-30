import { useState } from 'react';
import type { VisionItem } from '@ascend/contracts';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from '@/ui';
import { useVisionItems } from './api';
import { AddImageSheet } from './components/AddImageSheet';
import { EditImageSheet } from './components/EditImageSheet';
import { Viewer } from './components/Viewer';
import { VISION_PATH } from './index';

/**
 * The images of one goal, for the goal's page: a strip that opens the viewer, and a tile that adds an
 * image already linked to the goal. It reads the same cached board as the vision screen, so nothing is
 * fetched twice and an image added here is on the board at once.
 *
 *   <GoalVision goalId={goal.id} />
 */
export function GoalVision({ goalId, className }: { goalId: string; className?: string }) {
  const { t } = useTranslation();
  const board = useVisionItems();
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const [editing, setEditing] = useState<VisionItem | null>(null);
  const items = (board.data ?? []).filter((item) => item.goalId === goalId);

  return (
    <section aria-labelledby={`goal-vision-${goalId}`} className={className}>
      <div className="mb-2 flex items-baseline justify-between px-1">
        <h2 id={`goal-vision-${goalId}`} className="eyebrow">
          {t('vision:goal.title')}
        </h2>
        <Link
          to={VISION_PATH}
          className="-my-2 inline-flex min-h-9 items-center text-xs font-medium text-dim hover:text-ink"
        >
          {t('vision:goal.seeAll')}
        </Link>
      </div>

      <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4">
        {items.map((item, index) => (
          <li key={item.id} className="shrink-0 snap-start">
            <button
              type="button"
              aria-label={item.caption || t('vision:open', { position: index + 1 })}
              onClick={() => setViewing(index)}
              className="block h-36 overflow-hidden rounded-card bg-glass transition-transform duration-180 ease-out active:scale-[0.985]"
            >
              <img
                src={item.image.url}
                alt={item.caption || t('vision:imageAlt')}
                width={item.image.width}
                height={item.image.height}
                loading="lazy"
                decoding="async"
                draggable={false}
                className="h-full w-auto max-w-64 object-cover"
              />
            </button>
          </li>
        ))}
        <li className={items.length === 0 ? 'w-full' : 'shrink-0 snap-start'}>
          <button
            type="button"
            // With pictures the tile is only a plus and needs a name; alone, its own sentence names it.
            aria-label={items.length === 0 ? undefined : t('vision:goal.add')}
            onClick={() => setAdding(true)}
            className={
              items.length === 0
                ? 'glass flex min-h-20 w-full items-center gap-3 rounded-card border-dashed px-4 text-left text-sm text-dim hover:bg-glass-hover'
                : 'glass flex h-36 w-24 items-center justify-center rounded-card border-dashed text-dim hover:bg-glass-hover'
            }
          >
            <Icon name="plus" size={22} className="shrink-0 text-accent" />
            {items.length === 0 ? t('vision:goal.empty') : null}
          </button>
        </li>
      </ul>

      <AddImageSheet open={adding} onClose={() => setAdding(false)} goalId={goalId} />
      <Viewer
        items={items}
        index={viewing}
        onIndex={setViewing}
        onClose={() => setViewing(null)}
        onEdit={setEditing}
        locked={editing !== null}
      />
      <EditImageSheet item={editing} onClose={() => setEditing(null)} />
    </section>
  );
}
