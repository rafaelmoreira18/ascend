import { useState } from 'react';
import { DEFAULT_HABIT_XP } from '@ascend/domain';
import { useTranslation } from 'react-i18next';
import type { Habit, HabitKind } from '@/api/types';
import { Button, Chip, IconButton, Sheet } from '@/ui';
import { useArchiveHabit, useCreateHabit, useUpdateHabit } from './api';
import { HabitFields } from './components/HabitFields';
import { KindPicker } from './components/KindPicker';
import { TemplateList } from './components/TemplateList';
import {
  draftFromHabit,
  draftFromTemplate,
  emptyDraft,
  toInput,
  validateDraft,
  type HabitDraft,
} from './form';
import { KIND_ICONS } from './kinds';

type Step = 'kind' | 'templates' | 'fields';

export interface HabitFormSheetProps {
  open: boolean;
  onClose: () => void;
  /** Present when editing; absent for a new habit. */
  habit?: Habit | null;
  /** Open a new habit straight on the template library. */
  startOnTemplates?: boolean;
}

/**
 * Create or edit a habit. A new habit starts by its kind (or a template), because the kind decides which
 * fields exist; an existing habit keeps its kind, since its history was recorded under it.
 */
export function HabitFormSheet({ open, onClose, habit, startOnTemplates }: HabitFormSheetProps) {
  const { t } = useTranslation();
  const editing = Boolean(habit);
  const [step, setStep] = useState<Step>('kind');
  const [draft, setDraft] = useState<HabitDraft>(() => emptyDraft('build'));
  const [submitted, setSubmitted] = useState(false);
  const create = useCreateHabit();
  const update = useUpdateHabit();
  const archive = useArchiveHabit();

  // Each opening starts clean: the previous draft belongs to the previous habit.
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setSubmitted(false);
      setDraft(habit ? draftFromHabit(habit) : emptyDraft('build'));
      setStep(habit ? 'fields' : startOnTemplates ? 'templates' : 'kind');
    }
  }

  const errors = submitted ? validateDraft(draft) : {};
  const saving = create.isPending || update.isPending;

  const pickKind = (kind: HabitKind) => {
    setDraft(emptyDraft(kind));
    setStep('fields');
  };

  const save = () => {
    setSubmitted(true);
    if (Object.keys(validateDraft(draft)).length > 0) return;
    const input = toInput(draft);
    if (habit) {
      // The kind is fixed and the XP is not edited here: neither is sent.
      const { kind: _kind, xp: _xp, ...changes } = input;
      update.mutate({ id: habit.id, input: changes }, { onSuccess: onClose });
    } else {
      create.mutate(input, { onSuccess: onClose });
    }
  };

  const title = editing
    ? t('habits:form.editTitle')
    : step === 'kind'
      ? t('habits:form.createTitle')
      : step === 'templates'
        ? t('habits:form.templatesTitle')
        : t(`habits:kinds.${draft.kind}.name`);

  const description =
    step === 'kind'
      ? t('habits:form.chooseKind')
      : step === 'fields'
        ? t(`habits:kinds.${draft.kind}.description`)
        : t('habits:form.templatesHint');

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      closeLabel={t('common:actions.close')}
      leading={
        !editing && step !== 'kind' ? (
          <IconButton
            icon="chevron-left"
            variant="ghost"
            label={t('common:actions.back')}
            onClick={() => setStep('kind')}
          />
        ) : null
      }
      footer={
        step === 'fields' ? (
          <Button variant="primary" size="lg" block loading={saving} onClick={save}>
            {editing ? t('habits:form.saveChanges') : t('habits:form.create')}
          </Button>
        ) : undefined
      }
    >
      {step === 'kind' ? <KindPicker onPick={pickKind} onTemplates={() => setStep('templates')} /> : null}
      {step === 'templates' ? (
        <TemplateList
          onPick={(template, text) => {
            setDraft(draftFromTemplate(template, text));
            setStep('fields');
          }}
        />
      ) : null}
      {step === 'fields' ? (
        <form
          className="flex flex-col gap-5 pt-1"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
          noValidate
        >
          <div className="flex flex-wrap gap-2">
            <Chip icon={KIND_ICONS[draft.kind]} tone="accent">
              {t(`habits:kinds.${draft.kind}.name`)}
            </Chip>
            <Chip icon="bolt" tone="xp">
              {t(`habits:form.xp.${draft.kind === 'weekly' ? 'weekly' : 'daily'}`, {
                value: habit?.xp ?? DEFAULT_HABIT_XP[draft.kind],
              })}
            </Chip>
          </div>
          <HabitFields
            draft={draft}
            errors={errors}
            onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
            autoFocus={!editing}
          />
          {habit && !habit.archivedAt ? (
            <div className="border-t border-hairline pt-4">
              <Button
                variant="ghost"
                icon="archive"
                loading={archive.isPending}
                onClick={() => archive.mutate(habit.id, { onSuccess: onClose })}
              >
                {t('habits:form.archive')}
              </Button>
              <p className="mt-1 px-1 text-xs text-faint">{t('habits:form.archiveHint')}</p>
            </div>
          ) : null}
          {/* Lets the keyboard's "done" key submit. */}
          <button type="submit" hidden />
        </form>
      ) : null}
    </Sheet>
  );
}
