import { useEffect, useRef, useState } from 'react';
import type { LifeArea, WheelAssessment, WheelAssessmentResult } from '@ascend/contracts';
import { XP } from '@ascend/domain';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { timing, useReducedMotion } from '@/lib/motion';
import { sound } from '@/sound/engine';
import { Aurora, Button, Icon, IconButton } from '@/ui';
import { useSaveAssessment } from '../api';
import { areaColor } from '../group';
import { deltaOf, scoreBand, scoresOf, startingScores, toInput, type Scores } from './assessment';
import { AssessmentResult, AssessmentReview } from './AssessmentSummary';
import { ScoreDial } from './ScoreDial';

export interface AssessmentFlowProps {
  /** Active areas, in wheel order. */
  areas: LifeArea[];
  /** The assessment to compare with: the latest one that is not of `day`. */
  previous?: WheelAssessment | null;
  /** The assessment already saved for `day`, when the wheel is being adjusted. */
  current?: WheelAssessment | null;
  day: string;
  onClose: () => void;
  /** "Set a goal here" on one of the two lowest areas. */
  onSetGoal: (areaId: string) => void;
}

type Step = { kind: 'area'; index: number } | { kind: 'review' } | { kind: 'result' };

/**
 * The assessment, full screen and one area at a time: rate it on the dial, see how it compares with
 * last time, then look at the whole wheel, save it, and leave with the two areas that most need a goal.
 */
export function AssessmentFlow({ areas, previous, current, day, onClose, onSetGoal }: AssessmentFlowProps) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<Step>({ kind: 'area', index: 0 });
  const [direction, setDirection] = useState(1);
  const [scores, setScores] = useState<Scores>(() => startingScores(areas, current ?? previous));
  const [note, setNote] = useState(current?.note ?? '');
  const [result, setResult] = useState<WheelAssessmentResult | null>(null);
  const save = useSaveAssessment();
  const before = scoresOf(previous);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    document.documentElement.style.overflow = 'hidden';
    panel.current?.focus({ preventScroll: true });
    return () => {
      document.documentElement.style.overflow = '';
      opener?.focus?.({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const go = (next: Step, towards: number) => {
    setDirection(towards);
    setStep(next);
  };
  const back = () => {
    if (step.kind === 'review') go({ kind: 'area', index: areas.length - 1 }, -1);
    else if (step.kind === 'area' && step.index > 0) go({ kind: 'area', index: step.index - 1 }, -1);
  };
  const forward = () => {
    if (step.kind !== 'area') return;
    if (step.index < areas.length - 1) go({ kind: 'area', index: step.index + 1 }, 1);
    else go({ kind: 'review' }, 1);
  };
  const submit = () => {
    save.mutate(
      { day, input: toInput(areas, scores, note) },
      {
        onSuccess: (saved) => {
          setResult(saved);
          sound.play('bell');
          go({ kind: 'result' }, 1);
        },
      },
    );
  };

  const position = step.kind === 'area' ? step.index + 1 : areas.length;
  const area = step.kind === 'area' ? areas[step.index] : undefined;
  const stepKey = step.kind === 'area' ? `area-${step.index}` : step.kind;

  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label={t('goals:assess.title')}
      tabIndex={-1}
      className="fixed inset-0 z-[60] flex flex-col bg-bg outline-none"
    >
      <Aurora />
      <header className="pt-safe relative shrink-0">
        <div className="mx-auto flex h-16 w-full max-w-[480px] items-center gap-3 px-4">
          <IconButton icon="close" variant="ghost" label={t('common:actions.close')} onClick={onClose} />
          {step.kind === 'result' ? (
            <span className="flex-1" />
          ) : (
            <>
              <div
                role="progressbar"
                aria-label={t('goals:assess.progress', { current: position, total: areas.length })}
                aria-valuemin={0}
                aria-valuemax={areas.length}
                aria-valuenow={position}
                className="flex flex-1 gap-1"
              >
                {areas.map((item, index) => (
                  <span
                    key={item.id}
                    className="h-1 flex-1 rounded-full bg-glass-hover transition-colors duration-300"
                    style={
                      step.kind === 'review' || index <= position - 1
                        ? { backgroundColor: areaColor(item.color) }
                        : undefined
                    }
                  />
                ))}
              </div>
              <span className="num w-11 text-right text-sm text-dim">
                {t('goals:assess.count', { current: position, total: areas.length })}
              </span>
            </>
          )}
        </div>
      </header>

      <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <m.div
            key={stepKey}
            custom={direction}
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: 36 * direction }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, x: -36 * direction }}
            transition={{ duration: 0.22, ease: timing.ease }}
            className="mx-auto flex min-h-full w-full max-w-[480px] flex-col px-4 pb-4"
          >
            {area ? (
              <AreaStep
                area={area}
                value={scores[area.id] ?? 0}
                delta={deltaOf(area.id, scores, before)}
                previous={before[area.id] ?? null}
                onChange={(value) => setScores((all) => ({ ...all, [area.id]: value }))}
              />
            ) : step.kind === 'review' ? (
              <AssessmentReview
                areas={areas}
                scores={scores}
                previous={previous ? before : null}
                note={note}
                onNote={setNote}
              />
            ) : result ? (
              <AssessmentResult areas={areas} result={result} onSetGoal={onSetGoal} />
            ) : null}
          </m.div>
        </AnimatePresence>
      </div>

      <footer className="relative shrink-0 border-t border-hairline">
        <div className="mx-auto flex w-full max-w-[480px] items-center gap-3 px-4 pb-[calc(var(--safe-bottom)+12px)] pt-3">
          {step.kind === 'result' ? (
            <Button variant="glass" size="lg" block onClick={onClose}>
              {t('common:actions.done')}
            </Button>
          ) : (
            <>
              <IconButton
                icon="chevron-left"
                size="lg"
                label={t('common:actions.back')}
                disabled={step.kind === 'area' && step.index === 0}
                onClick={back}
              />
              {step.kind === 'review' ? (
                <Button variant="primary" size="lg" block loading={save.isPending} onClick={submit}>
                  {t('goals:assess.save', { value: XP.wheel })}
                </Button>
              ) : (
                <Button variant="primary" size="lg" block iconRight="arrow-right" onClick={forward}>
                  {step.index === areas.length - 1 ? t('goals:assess.seeWheel') : t('goals:assess.next')}
                </Button>
              )}
            </>
          )}
        </div>
      </footer>
    </div>,
    document.body,
  );
}

function AreaStep({
  area,
  value,
  delta,
  previous,
  onChange,
}: {
  area: LifeArea;
  value: number;
  delta: number | null;
  previous: number | null;
  onChange: (value: number) => void;
}) {
  const { t } = useTranslation();
  const color = areaColor(area.color);
  const band = t(`goals:assess.bands.${scoreBand(value)}`);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 py-4 text-center">
      <div>
        <span
          className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full border"
          style={{
            color,
            borderColor: `color-mix(in oklab, ${color} 35%, transparent)`,
            backgroundColor: `color-mix(in oklab, ${color} 12%, transparent)`,
          }}
          aria-hidden="true"
        >
          <Icon name={area.icon} size={26} />
        </span>
        <h2 className="font-display text-[28px] font-medium leading-tight tracking-tight text-ink">
          {area.name}
        </h2>
        <p className="mx-auto mt-2 max-w-[30ch] text-sm text-dim">{t('goals:assess.question')}</p>
      </div>

      <ScoreDial
        value={value}
        onChange={onChange}
        color={color}
        previous={previous}
        label={t('goals:assess.dialLabel', { area: area.name })}
        valueText={t('goals:assess.dialValue', { value, band })}
        decreaseLabel={t('goals:assess.decrease')}
        increaseLabel={t('goals:assess.increase')}
      >
        <span className="num text-[76px] font-medium leading-none text-ink">{value}</span>
        <span className="mt-1 text-sm font-medium text-ink">{band}</span>
      </ScoreDial>

      <p className="flex min-h-6 items-center gap-2 text-sm text-dim" aria-live="polite">
        {previous === null ? (
          t('goals:assess.firstTime')
        ) : (
          <>
            <span>{t('goals:assess.lastTime', { value: previous })}</span>
            {delta ? (
              <span className={delta > 0 ? 'num font-medium text-success' : 'num font-medium text-danger'}>
                {t(delta > 0 ? 'goals:assess.up' : 'goals:assess.down', { value: Math.abs(delta) })}
              </span>
            ) : (
              <span className="text-faint">{t('goals:assess.same')}</span>
            )}
          </>
        )}
      </p>
    </div>
  );
}
