import { useState } from 'react';
import type { VisionItem } from '@ascend/contracts';
import { useTranslation } from 'react-i18next';
import { Button, Card, Field, Sheet } from '@/ui';
import { useDeleteVisionItem, useUpdateVisionItem } from '../api';
import { GoalPicker } from './GoalPicker';

interface Props {
  item: VisionItem | null;
  onClose: () => void;
  /** Called after the image is removed, so a viewer showing it can step aside. */
  onDeleted?: () => void;
}

/** Caption, goal, and the way to remove an image; removing asks once, because it deletes the file. */
export function EditImageSheet({ item, onClose, onDeleted }: Props) {
  const { t } = useTranslation();
  const update = useUpdateVisionItem();
  const remove = useDeleteVisionItem();
  const [caption, setCaption] = useState('');
  const [goal, setGoal] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  // Load the fields each time another image is opened.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  if (item && item.id !== loadedId) {
    setLoadedId(item.id);
    setCaption(item.caption);
    setGoal(item.goalId);
    setConfirming(false);
  }
  if (!item && loadedId !== null) setLoadedId(null);

  const save = () => {
    if (!item) return;
    const patch = { caption: caption.trim(), goalId: goal };
    if (patch.caption === item.caption && patch.goalId === item.goalId) {
      onClose();
      return;
    }
    update.mutate({ id: item.id, patch }, { onSuccess: onClose });
  };

  const destroy = () => {
    if (!item) return;
    remove.mutate(item.id);
    onClose();
    onDeleted?.();
  };

  return (
    <Sheet
      open={item !== null}
      onClose={onClose}
      title={t('vision:editSheet.title')}
      closeLabel={t('common:actions.close')}
      footer={
        <Button variant="primary" size="lg" block loading={update.isPending} onClick={save}>
          {t('vision:editSheet.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <Field
          label={t('vision:fields.caption')}
          placeholder={t('vision:fields.captionPlaceholder')}
          hint={t('vision:fields.captionHint')}
          maxLength={200}
          value={caption}
          onChange={(event) => setCaption(event.target.value)}
          enterKeyHint="done"
        />
        <GoalPicker value={goal} onChange={setGoal} />
        {confirming ? (
          <Card
            className="border-danger/40"
            role="alertdialog"
            aria-labelledby="vision-delete-title"
            aria-describedby="vision-delete-body"
          >
            <p id="vision-delete-title" className="font-medium text-ink">
              {t('vision:editSheet.deleteTitle')}
            </p>
            <p id="vision-delete-body" className="mt-1 text-sm text-dim">
              {t('vision:editSheet.deleteBody')}
            </p>
            <div className="mt-4 flex gap-2">
              <Button variant="ghost" className="flex-1" onClick={() => setConfirming(false)}>
                {t('common:actions.cancel')}
              </Button>
              <Button variant="danger" className="flex-1" onClick={destroy}>
                {t('vision:editSheet.deleteConfirm')}
              </Button>
            </div>
          </Card>
        ) : (
          <Button
            variant="ghost"
            icon="trash"
            block
            className="text-danger hover:text-danger"
            onClick={() => setConfirming(true)}
          >
            {t('vision:editSheet.delete')}
          </Button>
        )}
      </div>
    </Sheet>
  );
}
