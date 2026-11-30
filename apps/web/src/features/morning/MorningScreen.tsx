import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as m from 'motion/react-m';
import { useNavigate } from 'react-router';
import { todayQuery } from '@/api/queries';
import { useMe } from '@/api/session';
import { useVisionItems } from '@/features/vision/api';
import { useCurrentDay } from '@/lib/day';
import { haptic } from '@/lib/haptics';
import { timing } from '@/lib/motion';
import { sound } from '@/sound/engine';
import { Backdrop } from './components/Backdrop';
import { BreathStep } from './components/BreathStep';
import { ClosingStep } from './components/ClosingStep';
import { GratitudeStep } from './components/GratitudeStep';
import { IntroStep } from './components/IntroStep';
import { SessionHeader } from './components/SessionHeader';
import { VisionStep } from './components/VisionStep';
import { clearDraft, loadDraft, saveDraft } from './draft';
import type { MorningOutcome } from './optimistic';
import { cleanEntries, emptyEntries, prefillOutcomes, toEntries, type Entries, type Step } from './session';
import { useKeyboardInset } from './useKeyboardInset';
import { useMorningSession } from './useMorningSession';
import { useSlideshow } from './useSlideshow';
import { useWakeLock } from './useWakeLock';

const NO_IMAGES = [] as const;

/**
 * The morning session: a full-screen ritual in four steps, without the app's chrome. Breathe for two
 * minutes, name three gratitudes, look at your own vision board while choosing the three outcomes of
 * the day, and close with the bell and the XP.
 *
 * It is always dark, whatever the theme: it is used at dawn and it puts text over photographs.
 * Nothing here waits for the network. The texts live in this component, the saves go through the
 * offline queue, and the pictures are requested when the screen opens.
 *
 * "What you wrote is kept" is a promise of the intro, so the words are saved as the user goes: on the
 * device at every keystroke (a reload comes back to them), and to the API at every pause (moving between
 * prompts, leaving, the app going to the background), without finishing the session.
 */
export function MorningScreen() {
  const navigate = useNavigate();
  const me = useMe();
  const day = useCurrentDay(me?.timezone ?? 'UTC');
  const today = useQuery({ ...todayQuery(day), enabled: Boolean(me) });
  const board = useVisionItems();
  const { session, saveProgress, complete } = useMorningSession(day);

  const userId = me?.id ?? '';
  const [step, setStep] = useState<Step>('intro');
  // The draft on the device is the freshest copy there is; the server's fills in when there is none.
  const [local] = useState(() => loadDraft(userId, day));
  const [gratitudes, setGratitudes] = useState<Entries>(() => local?.gratitudes ?? emptyEntries());
  const [outcomes, setOutcomes] = useState<Entries | null>(() => local?.outcomes ?? null);
  const [fromTasks, setFromTasks] = useState(false);
  const [result, setResult] = useState<MorningOutcome | null>(null);
  const startedAt = useRef<number | null>(null);
  // True while the screen holds words the API has not been sent yet.
  const unsaved = useRef(false);

  // What was saved earlier today (on another device, or before the draft existed) comes back, once,
  // unless this device already has words of its own.
  const [restored, setRestored] = useState(local !== null);
  if (!restored && session.data && step === 'intro') {
    setRestored(true);
    if (session.data.gratitudes.length > 0) setGratitudes(toEntries(session.data.gratitudes));
  }

  const writeGratitudes = (values: Entries) => {
    setGratitudes(values);
    unsaved.current = true;
    saveDraft(userId, day, { gratitudes: values, outcomes });
  };
  const writeOutcomes = (values: Entries) => {
    setOutcomes(values);
    setFromTasks(false);
    unsaved.current = true;
    saveDraft(userId, day, { gratitudes, outcomes: values });
  };

  const images = board.data ?? NO_IMAGES;
  const image = useSlideshow(images, step === 'vision');
  useWakeLock(step === 'breathe' || step === 'gratitude' || step === 'vision');
  const keyboard = useKeyboardInset();

  const elapsed = () => (startedAt.current ? Math.round((Date.now() - startedAt.current) / 1000) : 0);

  // The latest words, readable from listeners that outlive a render.
  const latest = useRef({ gratitudes, outcomes });
  useEffect(() => {
    latest.current = { gratitudes, outcomes };
  });

  /** Sends what is on screen to the API, unfinished, when something changed since the last time. */
  const persist = useCallback(() => {
    if (!unsaved.current) return;
    unsaved.current = false;
    const { gratitudes: written, outcomes: set } = latest.current;
    saveProgress({
      gratitudes: cleanEntries(written),
      // Outcomes that were only prefilled, never opened, are not the user's yet.
      outcomes: set ? cleanEntries(set) : undefined,
      durationSeconds: startedAt.current ? Math.round((Date.now() - startedAt.current) / 1000) : 0,
    });
  }, [saveProgress]);

  // Switching apps or closing the tab is a way of leaving too. The queue stores the request before it
  // sends it, so it leaves on the next visit when the page is gone first.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') persist();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', persist);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', persist);
    };
  }, [persist]);

  const leave = () => {
    persist();
    void navigate('/today');
  };

  const begin = () => {
    startedAt.current = Date.now();
    sound.play('bell');
    haptic('soft');
    setStep('breathe');
  };

  const toVision = () => {
    persist();
    if (!outcomes) {
      const prefilled = prefillOutcomes(session.data?.outcomes, today.data?.tasks);
      setOutcomes(prefilled.outcomes);
      setFromTasks(prefilled.fromTasks);
    }
    setStep('vision');
  };

  const finish = () => {
    unsaved.current = false;
    clearDraft();
    setResult(
      complete({
        gratitudes: cleanEntries(gratitudes),
        outcomes: cleanEntries(outcomes ?? []),
        durationSeconds: elapsed(),
      }),
    );
    setStep('closing');
  };

  const finished = step === 'intro' && session.data?.completedAt ? session.data : null;

  return (
    <div className="relative isolate min-h-dvh text-ink [color-scheme:dark]">
      <Backdrop image={step === 'vision' ? image : null} />
      <div
        className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col px-5 pt-safe"
        style={keyboard ? { paddingBottom: keyboard } : undefined}
      >
        <SessionHeader step={step} onClose={leave} />
        <m.div
          key={step}
          className="flex flex-1 flex-col"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, ease: timing.ease }}
        >
          {step === 'intro' ? <IntroStep finished={finished} onBegin={begin} onLeave={leave} /> : null}
          {step === 'breathe' ? <BreathStep onDone={() => setStep('gratitude')} /> : null}
          {step === 'gratitude' ? (
            <GratitudeStep
              values={gratitudes}
              onChange={writeGratitudes}
              onPause={persist}
              onDone={toVision}
              onBack={() => setStep('breathe')}
            />
          ) : null}
          {step === 'vision' ? (
            <VisionStep
              image={image}
              outcomes={outcomes ?? emptyEntries()}
              fromTasks={fromTasks}
              onChange={writeOutcomes}
              onPause={persist}
              onDone={finish}
            />
          ) : null}
          {step === 'closing' && result ? (
            <ClosingStep outcome={result} outcomes={cleanEntries(outcomes ?? [])} onLeave={leave} />
          ) : null}
        </m.div>
      </div>
    </div>
  );
}
