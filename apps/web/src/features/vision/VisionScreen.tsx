import { useState } from 'react';
import type { VisionItem } from '@ascend/contracts';
import { useTranslation } from 'react-i18next';
import { Button, EmptyState, Skeleton } from '@/ui';
import { useMoveVisionItem, useVisionItems, visionError } from './api';
import { AddImageSheet } from './components/AddImageSheet';
import { EditImageSheet } from './components/EditImageSheet';
import { Viewer } from './components/Viewer';
import { VisionGrid } from './components/VisionGrid';

/**
 * The vision board: the user's pictures in a masonry grid. One primary action (add), a full-screen
 * viewer on tap, and an arrange mode for the order, which is the order the morning session plays them in.
 */
export function VisionScreen() {
  const { t } = useTranslation();
  const board = useVisionItems();
  const moveItem = useMoveVisionItem();
  const [adding, setAdding] = useState(false);
  const [arranging, setArranging] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const [editing, setEditing] = useState<VisionItem | null>(null);

  if (board.isPending) return <BoardSkeleton />;
  if (!board.data) {
    return (
      <EmptyState
        icon="offline"
        title={t('common:routeError.title')}
        action={<Button onClick={() => void board.refetch()}>{t('vision:empty.retry')}</Button>}
      >
        {visionError(t, board.error)}
      </EmptyState>
    );
  }

  const items = board.data;
  const canArrange = items.length > 1;

  return (
    <div className="flex flex-col gap-4">
      <p className="px-1 text-sm text-dim">{t('vision:subtitle')}</p>

      {items.length === 0 ? (
        <EmptyState
          icon="image"
          title={t('vision:empty.title')}
          className="glass rounded-card"
          action={
            <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
              {t('vision:add')}
            </Button>
          }
        >
          {t('vision:empty.body')}
        </EmptyState>
      ) : (
        <>
          <div className="flex min-h-11 items-center justify-between gap-2 px-1">
            <p className="eyebrow whitespace-nowrap">{t('vision:count', { count: items.length })}</p>
            <div className="flex items-center gap-2">
              {canArrange ? (
                <Button
                  variant={arranging ? 'glass' : 'ghost'}
                  size="sm"
                  aria-pressed={arranging}
                  onClick={() => setArranging((value) => !value)}
                >
                  {arranging ? t('vision:arrangeDone') : t('vision:arrange')}
                </Button>
              ) : null}
              {!arranging ? (
                <Button variant="primary" size="sm" icon="plus" onClick={() => setAdding(true)}>
                  {t('vision:add')}
                </Button>
              ) : null}
            </div>
          </div>
          {arranging ? <p className="px-1 text-xs text-faint">{t('vision:arrangeHint')}</p> : null}
          <VisionGrid
            items={items}
            arranging={arranging && canArrange}
            onOpen={setViewing}
            onMove={moveItem}
          />
        </>
      )}

      <AddImageSheet open={adding} onClose={() => setAdding(false)} />
      <Viewer
        items={items}
        index={viewing}
        onIndex={setViewing}
        onClose={() => setViewing(null)}
        onEdit={setEditing}
        locked={editing !== null}
      />
      <EditImageSheet item={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function BoardSkeleton() {
  return (
    <div className="grid grid-cols-2 items-start gap-3" aria-busy="true">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-56 rounded-card" />
        <Skeleton className="h-40 rounded-card" />
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-40 rounded-card" />
        <Skeleton className="h-56 rounded-card" />
      </div>
    </div>
  );
}
