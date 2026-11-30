import { useState } from 'react';
import type { Task } from '@ascend/contracts';
import { useTranslation } from 'react-i18next';
import { Button, Field, Sheet } from '@/ui';
import { useDeleteTask, useUpdateTask } from '../api';

/** Edit one task: its words, its date, or remove it. */
export function TaskSheet({ task, onClose }: { task: Task | null; onClose: () => void }) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [dueOn, setDueOn] = useState('');
  const [shown, setShown] = useState<string | null>(null);
  const update = useUpdateTask();
  const remove = useDeleteTask();

  // Each opening starts from the task as it is now.
  if ((task?.id ?? null) !== shown) {
    setShown(task?.id ?? null);
    if (task) {
      setTitle(task.title);
      setDueOn(task.dueOn ?? '');
    }
  }

  const save = () => {
    if (!task || !title.trim()) return;
    update.mutate(
      { id: task.id, patch: { title: title.trim(), dueOn: dueOn || null } },
      { onSuccess: onClose },
    );
  };

  return (
    <Sheet
      open={Boolean(task)}
      onClose={onClose}
      title={t('goals:tasks.editTitle')}
      closeLabel={t('common:actions.close')}
      footer={
        <div className="flex gap-2">
          <Button
            variant="danger"
            size="lg"
            icon="trash"
            loading={remove.isPending}
            onClick={() => task && remove.mutate(task.id, { onSuccess: onClose })}
          >
            {t('goals:tasks.delete')}
          </Button>
          <Button
            variant="primary"
            size="lg"
            block
            loading={update.isPending}
            disabled={!title.trim()}
            onClick={save}
          >
            {t('common:actions.save')}
          </Button>
        </div>
      }
    >
      <form
        className="flex flex-col gap-4 pt-1"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Field
          label={t('goals:tasks.titleLabel')}
          value={title}
          maxLength={200}
          onChange={(event) => setTitle(event.target.value)}
        />
        <Field
          label={t('goals:tasks.dueLabel')}
          type="date"
          value={dueOn}
          hint={t('goals:tasks.dueHint')}
          onChange={(event) => setDueOn(event.target.value)}
        />
      </form>
    </Sheet>
  );
}
