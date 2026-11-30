import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Field, Icon, Sheet, type IconName } from '@/ui';
import { useAddVisionItem } from '../api';
import { GoalPicker } from './GoalPicker';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Preselects a goal: the sheet was opened from that goal's page. */
  goalId?: string | null;
}

/**
 * Adding an image in two moments: pick it (camera or library), then say what it is and which goal it
 * stands for. The file is only resized and sent when the user confirms.
 */
export function AddImageSheet({ open, onClose, goalId = null }: Props) {
  const { t } = useTranslation();
  const add = useAddVisionItem();
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null);
  const [caption, setCaption] = useState('');
  const [goal, setGoal] = useState<string | null>(goalId);
  const file = picked?.file ?? null;
  const preview = picked?.url ?? null;

  /** The preview is an object URL: it is released as soon as another file, or none, takes its place. */
  const choose = (next: File | null) => {
    if (picked) URL.revokeObjectURL(picked.url);
    setPicked(next ? { file: next, url: URL.createObjectURL(next) } : null);
  };

  // A new opening starts clean, with the goal of the page it was opened from.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setCaption('');
      setGoal(goalId);
    }
  }

  const close = () => {
    choose(null);
    onClose();
  };

  const latest = useRef(picked);
  useEffect(() => {
    latest.current = picked;
  }, [picked]);
  useEffect(() => () => void (latest.current && URL.revokeObjectURL(latest.current.url)), []);

  const onPick = (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0];
    // The same file can be picked twice in a row only if the input is emptied.
    event.target.value = '';
    if (next) choose(next);
  };

  const save = () => {
    if (!file) return;
    add.mutate({ file, caption: caption.trim(), goalId: goal }, { onSuccess: close });
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      title={t('vision:addSheet.title')}
      closeLabel={t('common:actions.close')}
      footer={
        file ? (
          <Button variant="primary" size="lg" block loading={add.isPending} onClick={save}>
            {add.isPending ? t('vision:addSheet.saving') : t('vision:addSheet.save')}
          </Button>
        ) : undefined
      }
    >
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={onPick} />
      <input ref={library} type="file" accept="image/*" hidden onChange={onPick} />

      {file && preview ? (
        <div className="flex flex-col gap-4">
          <div className="relative overflow-hidden rounded-card bg-glass">
            <img src={preview} alt="" className="max-h-[38dvh] w-full object-contain" />
            <button
              type="button"
              disabled={add.isPending}
              onClick={() => library.current?.click()}
              className="glass-dense absolute bottom-2 right-2 inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-ink [color-scheme:dark]"
            >
              <Icon name="image" size={14} />
              {t('vision:addSheet.change')}
            </button>
          </div>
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
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="px-1 text-sm text-dim">{t('vision:addSheet.pick')}</p>
          <Source
            icon="camera"
            title={t('vision:addSheet.camera')}
            hint={t('vision:addSheet.cameraHint')}
            onClick={() => camera.current?.click()}
          />
          <Source
            icon="image"
            title={t('vision:addSheet.library')}
            hint={t('vision:addSheet.libraryHint')}
            onClick={() => library.current?.click()}
          />
          <p className="px-1 text-xs text-faint">{t('vision:addSheet.privacy')}</p>
        </div>
      )}
    </Sheet>
  );
}

function Source({
  icon,
  title,
  hint,
  onClick,
}: {
  icon: IconName;
  title: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="glass flex min-h-16 w-full items-center gap-3 rounded-card px-3 py-2.5 text-left transition-[transform,background-color] duration-180 ease-out hover:bg-glass-hover active:scale-[0.985]"
    >
      <span
        className="flex size-11 shrink-0 items-center justify-center rounded-control bg-glass-hover text-accent"
        aria-hidden="true"
      >
        <Icon name={icon} size={22} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-ink">{title}</span>
        <span className="block truncate text-sm text-dim">{hint}</span>
      </span>
      <Icon name="chevron-right" size={18} className="text-faint" />
    </button>
  );
}
