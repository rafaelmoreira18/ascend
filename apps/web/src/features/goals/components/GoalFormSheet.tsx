import { useState, type ReactNode } from 'react';
import type { GoalDetail, GoalInput, LifeArea } from '@ascend/contracts';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Button, Field, Icon, Sheet } from '@/ui';
import { useCreateGoal, useUpdateGoal } from '../api';
import { areaColor } from '../group';

interface Draft {
  title: string;
  result: string;
  purpose: string;
  targetDate: string;
  lifeAreaId: string | null;
}

type Errors = Partial<Record<'title' | 'result' | 'purpose', string>>;

const REQUIRED = ['title', 'result', 'purpose'] as const;

function validate(draft: Draft): Errors {
  const errors: Errors = {};
  for (const field of REQUIRED) if (!draft[field].trim()) errors[field] = `goals:form.errors.${field}`;
  return errors;
}

export interface GoalFormSheetProps {
  open: boolean;
  onClose: () => void;
  /** Active areas, in wheel order. */
  areas: LifeArea[];
  /** Present when editing. */
  goal?: GoalDetail | null;
  /** A new goal starts in this area (the "set a goal here" of the wheel). */
  areaId?: string | null;
  onCreated?: (goal: GoalDetail) => void;
}

/**
 * Create or edit a goal. It reads as three questions, not as a form: what you want, how you will know
 * you got there (the result) and why it matters (the purpose). The last two are what make a wish a goal.
 */
export function GoalFormSheet({ open, onClose, areas, goal, areaId, onCreated }: GoalFormSheetProps) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(null));
  const [submitted, setSubmitted] = useState(false);
  const create = useCreateGoal();
  const update = useUpdateGoal();

  // Each opening starts clean: the previous draft belongs to the previous goal.
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setSubmitted(false);
      setDraft(goal ? draftFromGoal(goal) : emptyDraft(areaId ?? null));
    }
  }

  const errors = submitted ? validate(draft) : {};
  const set = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));
  const area = areas.find((item) => item.id === draft.lifeAreaId);

  const save = () => {
    setSubmitted(true);
    if (Object.keys(validate(draft)).length > 0) return;
    const input: GoalInput = {
      title: draft.title.trim(),
      result: draft.result.trim(),
      purpose: draft.purpose.trim(),
      targetDate: draft.targetDate || null,
      lifeAreaId: draft.lifeAreaId,
    };
    if (goal) update.mutate({ id: goal.id, patch: input }, { onSuccess: onClose });
    else {
      create.mutate(input, {
        onSuccess: (created) => {
          onClose();
          onCreated?.(created);
        },
      });
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={goal ? t('goals:form.editTitle') : t('goals:form.createTitle')}
      description={!goal && area ? t('goals:form.inArea', { area: area.name }) : undefined}
      closeLabel={t('common:actions.close')}
      footer={
        <Button
          variant="primary"
          size="lg"
          block
          loading={create.isPending || update.isPending}
          onClick={save}
        >
          {goal ? t('goals:form.save') : t('goals:form.create')}
        </Button>
      }
    >
      <form
        className="flex flex-col gap-7 pt-2"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Prompt
          step={1}
          question={t('goals:form.title.question')}
          hint={t('goals:form.title.hint')}
          error={errors.title ? t(errors.title) : undefined}
        >
          {(props) => (
            <input
              {...props}
              value={draft.title}
              maxLength={120}
              placeholder={t('goals:form.title.placeholder')}
              data-autofocus={goal ? undefined : ''}
              onChange={(event) => set({ title: event.target.value })}
              className={cn(promptControl, 'h-12 font-display text-xl')}
            />
          )}
        </Prompt>

        <Prompt
          step={2}
          question={t('goals:form.result.question')}
          hint={t('goals:form.result.hint')}
          error={errors.result ? t(errors.result) : undefined}
        >
          {(props) => (
            <textarea
              {...props}
              value={draft.result}
              maxLength={500}
              rows={2}
              placeholder={t('goals:form.result.placeholder')}
              onChange={(event) => set({ result: event.target.value })}
              className={cn(promptControl, 'resize-none py-2.5')}
            />
          )}
        </Prompt>

        <Prompt
          step={3}
          question={t('goals:form.purpose.question')}
          hint={t('goals:form.purpose.hint')}
          error={errors.purpose ? t(errors.purpose) : undefined}
          quoted
        >
          {(props) => (
            <textarea
              {...props}
              value={draft.purpose}
              maxLength={1000}
              rows={3}
              placeholder={t('goals:form.purpose.placeholder')}
              onChange={(event) => set({ purpose: event.target.value })}
              className={cn(promptControl, 'resize-none py-2.5 font-display text-lg leading-snug')}
            />
          )}
        </Prompt>

        <div>
          <p className="eyebrow mb-2">{t('goals:form.area')}</p>
          <div role="radiogroup" aria-label={t('goals:form.area')} className="flex flex-wrap gap-2">
            {areas.map((item) => {
              const selected = item.id === draft.lifeAreaId;
              const color = areaColor(item.color);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => set({ lifeAreaId: selected ? null : item.id })}
                  className={cn(
                    'inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors duration-180 active:scale-[0.97]',
                    selected ? 'bg-glass-hover text-ink' : 'border-line bg-glass text-dim',
                  )}
                  style={selected ? { borderColor: color } : undefined}
                >
                  <span style={{ color }} aria-hidden="true">
                    <Icon name={item.icon} size={16} />
                  </span>
                  {item.name}
                </button>
              );
            })}
          </div>
        </div>

        <Field
          label={t('goals:form.targetDate')}
          hint={t('goals:form.targetDateHint')}
          type="date"
          value={draft.targetDate}
          onChange={(event) => set({ targetDate: event.target.value })}
        />
      </form>
    </Sheet>
  );
}

const promptControl =
  'w-full rounded-none border-0 border-b border-line bg-transparent px-0 text-ink outline-none transition-colors ' +
  'duration-180 placeholder:text-faint focus:border-accent aria-[invalid=true]:border-danger/70';

/** A question in display type with its answer written on a line under it. */
function Prompt({
  step,
  question,
  hint,
  error,
  quoted,
  children,
}: {
  step: number;
  question: string;
  hint: string;
  error?: string;
  quoted?: boolean;
  children: (props: {
    id: string;
    'aria-invalid': true | undefined;
    'aria-describedby': string;
  }) => ReactNode;
}) {
  const id = `goal-prompt-${step}`;
  return (
    <div className={cn(quoted && 'border-l-2 border-accent/60 pl-4')}>
      <label htmlFor={id} className="flex items-baseline gap-2.5">
        <span className="num text-xs font-medium text-accent" aria-hidden="true">
          {String(step).padStart(2, '0')}
        </span>
        <span className="font-display text-lg font-medium leading-snug tracking-tight text-ink">
          {question}
        </span>
      </label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': `${id}-hint` })}
      <p
        id={`${id}-hint`}
        role={error ? 'alert' : undefined}
        className={cn('mt-1.5 text-xs', error ? 'text-danger' : 'text-faint')}
      >
        {error ?? hint}
      </p>
    </div>
  );
}

function emptyDraft(lifeAreaId: string | null): Draft {
  return { title: '', result: '', purpose: '', targetDate: '', lifeAreaId };
}

function draftFromGoal(goal: GoalDetail): Draft {
  return {
    title: goal.title,
    result: goal.result,
    purpose: goal.purpose,
    targetDate: goal.targetDate ?? '',
    lifeAreaId: goal.lifeAreaId,
  };
}
