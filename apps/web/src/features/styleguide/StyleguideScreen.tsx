/* The style guide is a developer tool: its labels are plain English on purpose (see ./index.ts). */
import { levelTitleKey } from '@ascend/domain';
import { useState } from 'react';
import type { Theme, Today } from '@/api/types';
import { HabitRow } from '@/features/habits/components/HabitRow';
import { DayStrip, WeekPips } from '@/features/habits/components/DayStrip';
import { applyLog } from '@/features/habits/optimistic';
import { sound } from '@/sound/engine';
import { EFFECTS } from '@/sound/effects';
import { usePrefs } from '@/stores/prefs';
import { useUi } from '@/stores/ui';
import {
  AscentMark,
  Aurora,
  Avatar,
  Button,
  Card,
  Chip,
  CountUp,
  EmptyState,
  Field,
  ICONS,
  Icon,
  IconButton,
  ProgressBar,
  ProgressRing,
  Segmented,
  Sheet,
  Skeleton,
  Stepper,
  Switch,
  Tabs,
  toast,
} from '@/ui';
import { ChartSamples } from './ChartSamples';
import { AREA_HUES, TOKENS, sampleToday } from './samples';
import { Section } from './Section';

export function StyleguideScreen() {
  const theme = usePrefs((state) => state.theme);
  const setPrefs = usePrefs((state) => state.set);
  const [ring, setRing] = useState(0.625);
  const [count, setCount] = useState(3);
  const [tab, setTab] = useState('week');
  const [on, setOn] = useState(true);
  const [sheet, setSheet] = useState(false);
  const [xp, setXp] = useState(1240);
  const [day, setDay] = useState<Today>(sampleToday);

  return (
    <div className="mx-auto flex w-full max-w-[480px] flex-col gap-10 px-4 pb-24 pt-safe">
      <Aurora />
      <header className="flex items-center justify-between pt-6">
        <div className="flex items-center gap-3">
          <AscentMark size={40} animate />
          <div>
            <h1 className="font-display text-xl font-medium tracking-tight text-ink">Ascend UI</h1>
            <p className="text-sm text-dim">Tokens, primitives and charts</p>
          </div>
        </div>
      </header>

      <Section title="Theme" note="Dark is the default. Every token is a light-dark() pair.">
        <Segmented<Theme>
          label="Theme"
          value={theme}
          onChange={(value) => setPrefs({ theme: value })}
          options={[
            { value: 'system', label: 'System', icon: 'monitor' },
            { value: 'dark', label: 'Dark', icon: 'moon' },
            { value: 'light', label: 'Light', icon: 'sun' },
          ]}
        />
      </Section>

      <Section
        title="The ascent mark"
        note="Logo, splash, and the level-progress visual: the lit part of the climb is the progress."
      >
        <Card className="flex items-end justify-between">
          <AscentMark size={96} />
          <AscentMark size={64} progress={0.66} />
          <AscentMark size={48} progress={0.33} />
          <AscentMark size={32} progress={0} />
        </Card>
      </Section>

      <Section title="Color" note="Components never use literal colors; a test enforces it.">
        <div className="grid grid-cols-4 gap-2">
          {TOKENS.map((token) => (
            <div key={token} className="flex flex-col gap-1">
              <span
                className="h-12 rounded-control border border-line"
                style={{ background: `var(--${token})` }}
              />
              <span className="truncate text-xs text-dim">{token}</span>
            </div>
          ))}
        </div>
        <div className="bg-aurora h-12 rounded-control" />
        <div className="flex flex-wrap gap-2">
          {AREA_HUES.map((hue) => (
            <span key={hue} className="inline-flex items-center gap-1.5 text-xs text-dim">
              <span className="size-4 rounded-full" style={{ background: `var(--area-${hue})` }} />
              {hue}
            </span>
          ))}
        </div>
      </Section>

      <Section title="Type" note="Space Grotesk for display and numerals, Inter for text.">
        <Card className="flex flex-col gap-2">
          <p className="num text-2xl font-medium">40 · 1,240 XP</p>
          <p className="font-display text-xl font-medium">28 · Run your life on purpose</p>
          <p className="font-display text-lg font-medium">20 · Section title</p>
          <p className="text-base">16 · Body text in Inter, the size of everything you read.</p>
          <p className="text-sm text-dim">14 · Secondary text and hints.</p>
          <p className="eyebrow">12 · Eyebrow label</p>
        </Card>
      </Section>

      <Section title="Buttons" note="The aurora is reserved for the primary action of a screen.">
        <div className="flex flex-col gap-2">
          <Button variant="primary" size="lg" block iconRight="arrow-right">
            Primary action
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button icon="plus">Glass</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger" icon="trash">
              Danger
            </Button>
            <Button loading>Loading</Button>
          </div>
          <div className="flex gap-2">
            <IconButton icon="plus" label="Add" variant="primary" size="lg" />
            <IconButton icon="pen" label="Edit" />
            <IconButton icon="close" label="Close" variant="ghost" />
          </div>
        </div>
      </Section>

      <Section title="Chips">
        <div className="flex flex-wrap gap-2">
          <Chip>Neutral</Chip>
          <Chip tone="accent" icon="shield">
            Accent
          </Chip>
          <Chip tone="xp" icon="bolt">
            +10 XP
          </Chip>
          <Chip tone="danger">Overdue</Chip>
          <Chip tone="success" icon="check">
            Done
          </Chip>
          <Chip selected onClick={() => {}}>
            Selected
          </Chip>
        </div>
      </Section>

      <Section title="Segmented and tabs" note="Arrow keys move the selection.">
        <Tabs
          label="Period"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'week', label: '7 days' },
            { value: 'month', label: '30 days' },
            { value: 'quarter', label: '90 days' },
          ]}
        />
      </Section>

      <Section title="Fields and inputs">
        <Field label="Name" placeholder="Make the bed" hint="What you will see in Today." />
        <Field label="E-mail" defaultValue="not-an-address" error="Enter a valid e-mail address." />
        <div className="flex items-center justify-between">
          <Stepper
            value={count}
            onChange={setCount}
            min={0}
            max={12}
            label="Glasses"
            decrementLabel="Less"
            incrementLabel="More"
          />
          <Switch checked={on} onChange={setOn} label="Sound" />
        </div>
      </Section>

      <Section title="Habit controls" note="One control per kind. These rows are live: tap them.">
        <ul className="flex flex-col gap-2">
          {day.habits.map((item) => (
            <HabitRow
              key={item.id}
              habit={item}
              onLog={(id, input) => {
                const outcome = applyLog(day, id, input);
                if (outcome) setDay(outcome.today);
                return outcome;
              }}
            />
          ))}
        </ul>
        <Card className="flex flex-col gap-3">
          <DayStrip
            days={(
              [
                'done',
                'done',
                'off',
                'missed',
                'done',
                'done',
                'done',
                'slipped',
                'missed',
                'off',
                'done',
                'done',
                'done',
                'pending',
              ] as const
            ).map((mark, index) => ({ day: `d${index}`, mark }))}
          />
          <WeekPips count={2} target={3} />
        </Card>
      </Section>

      <Section
        title="Progress ring"
        note="The luminous one carries a bezel and a point of light at its head."
      >
        <div className="flex flex-col items-center gap-4">
          <ProgressRing value={ring} ticks={60} size={220} label={`${Math.round(ring * 8)} of 8 done`}>
            <p className="num text-2xl font-medium leading-none">
              {Math.round(ring * 8)}
              <span className="ml-1 text-lg text-faint">/8</span>
            </p>
            <p className="eyebrow mt-3">done today</p>
          </ProgressRing>
          <div className="flex items-center gap-4">
            <ProgressRing value={0.4} size={56} stroke={4} tone="accent" label="40%" />
            <ProgressRing value={0.75} size={56} stroke={4} tone="xp" label="75%" />
            <Button
              size="sm"
              onClick={() => setRing((value) => (value >= 1 ? 0 : Math.min(1, value + 0.125)))}
            >
              Advance
            </Button>
          </div>
        </div>
        <ProgressBar value={0.42} tone="xp" label="740 of 1,500 XP" />
        <ProgressBar value={0.7} tone="accent" label="70%" size="md" />
        <div className="flex items-center justify-between">
          <p className="num text-xl font-medium text-xp">
            <CountUp value={xp} format={(value) => value.toLocaleString('en')} /> XP
          </p>
          <Button size="sm" icon="bolt" onClick={() => setXp((value) => value + 135)}>
            Count up
          </Button>
        </div>
      </Section>

      <ChartSamples />

      <Section title="Feedback">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => toast('Habit saved.', { tone: 'success' })}>
            Toast
          </Button>
          <Button
            size="sm"
            onClick={() =>
              toast('A new version is ready.', { duration: 0, action: { label: 'Update', run: () => {} } })
            }
          >
            Toast with action
          </Button>
          <Button size="sm" onClick={() => setSheet(true)}>
            Sheet
          </Button>
          <Button
            size="sm"
            icon="arrow-up"
            onClick={() => useUi.setState({ celebration: { level: 8, titleKey: levelTitleKey(8) } })}
          >
            Level up
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {EFFECTS.map((effect) => (
            <Button key={effect} size="sm" variant="ghost" icon="volume" onClick={() => sound.play(effect)}>
              {effect}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <Avatar name="Rafael Moreira" />
          <Avatar name="" guest />
          <Skeleton className="h-11 flex-1" />
        </div>
        <Card padded={false}>
          <EmptyState
            icon="mountain"
            eyebrow="Honest empty state"
            title="No goals yet"
            action={<Button variant="primary">Create a goal</Button>}
          >
            Say what goes here and offer the first action.
          </EmptyState>
        </Card>
      </Section>

      <Section
        title="Icons"
        note={`One sprite, ${Object.keys(ICONS).length} symbols, drawn on a 24 px grid.`}
      >
        <div className="grid grid-cols-6 gap-2">
          {Object.keys(ICONS).map((name) => (
            <div
              key={name}
              className="glass flex aspect-square flex-col items-center justify-center gap-1 rounded-control text-dim"
              title={name}
            >
              <Icon name={name} size={22} />
              <span className="w-full truncate px-1 text-center text-[9px] text-faint">{name}</span>
            </div>
          ))}
        </div>
      </Section>

      <Sheet
        open={sheet}
        onClose={() => setSheet(false)}
        title="Bottom sheet"
        description="Drag the header down to close"
        closeLabel="Close"
        footer={
          <Button variant="primary" size="lg" block onClick={() => setSheet(false)}>
            Done
          </Button>
        }
      >
        <p className="py-6 text-dim">
          Sheets slide from the bottom in 320 ms, keep focus inside and return it to the opener.
        </p>
      </Sheet>
    </div>
  );
}
