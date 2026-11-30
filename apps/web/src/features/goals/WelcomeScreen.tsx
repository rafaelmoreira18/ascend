import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useMe } from '@/api/session';
import { useCurrentDay } from '@/lib/day';
import { AscentMark, Aurora, Button, Icon, type IconName } from '@/ui';
import { useLifeAreas } from './api';
import { skipOnboarding } from './onboarding';
import { AssessmentFlow } from './wheel/AssessmentFlow';

const STEPS: Array<{ key: 'assess' | 'goal' | 'act'; icon: IconName }> = [
  { key: 'assess', icon: 'compass' },
  { key: 'goal', icon: 'flag' },
  { key: 'act', icon: 'repeat' },
];

/**
 * The first screen of a new member: before habits or goals, look at where you are. It leads straight
 * into the wheel assessment; "Later" lets the person in, and the wheel waits in the Goals tab.
 */
export function WelcomeScreen() {
  const { t } = useTranslation();
  const me = useMe();
  const navigate = useNavigate();
  const today = useCurrentDay(me?.timezone ?? 'UTC');
  const areas = useLifeAreas();
  const [assessing, setAssessing] = useState(false);
  const active = (areas.data ?? []).filter((area) => !area.archivedAt);

  return (
    <div className="relative flex min-h-dvh flex-col">
      <Aurora intensity="full" />
      <main className="pt-safe relative mx-auto flex w-full max-w-[480px] flex-1 flex-col px-6 pb-[calc(var(--safe-bottom)+20px)]">
        <section className="flex flex-1 flex-col justify-center py-10">
          <AscentMark size={72} animate />
          <p className="eyebrow mt-8 text-accent">{t('goals:welcome.eyebrow')}</p>
          <h1 className="mt-2 max-w-[14ch] font-display text-[40px] font-medium leading-[1.05] tracking-tight text-ink">
            {t('goals:welcome.title')}
          </h1>
          <p className="mt-4 max-w-[34ch] text-base text-dim">{t('goals:welcome.body')}</p>

          <ol className="mt-8 flex flex-col gap-4">
            {STEPS.map((step, index) => (
              <li key={step.key} className="flex items-center gap-3">
                <span
                  className="glass flex size-11 shrink-0 items-center justify-center rounded-control text-accent"
                  aria-hidden="true"
                >
                  <Icon name={step.icon} size={20} />
                </span>
                <p className="min-w-0 text-sm text-dim">
                  <span className="num mr-1.5 text-faint">{index + 1}</span>
                  <span className="font-medium text-ink">
                    {t(`goals:welcome.steps.${step.key}.title`)}
                  </span>{' '}
                  {t(`goals:welcome.steps.${step.key}.body`)}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section className="flex flex-col gap-2">
          <Button
            variant="primary"
            size="lg"
            block
            iconRight="arrow-right"
            loading={areas.isPending}
            disabled={active.length === 0}
            onClick={() => setAssessing(true)}
          >
            {t('goals:welcome.begin')}
          </Button>
          <Button
            variant="ghost"
            block
            onClick={() => {
              skipOnboarding();
              void navigate('/today', { replace: true });
            }}
          >
            {t('goals:welcome.later')}
          </Button>
          <p className="text-center text-xs text-faint">{t('goals:welcome.time')}</p>
        </section>
      </main>

      {assessing ? (
        <AssessmentFlow
          areas={active}
          day={today}
          onClose={() => {
            setAssessing(false);
            // Saved: the person is onboarded and goes in. Closed half way: back to this screen.
            if (me?.onboarded) void navigate('/today', { replace: true });
          }}
          onSetGoal={(areaId) => void navigate(`/goals?new=${areaId}`, { replace: true })}
        />
      ) : null}
    </div>
  );
}
