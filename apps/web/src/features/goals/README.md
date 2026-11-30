# goals (web)

The Goals tab: the Life Wheel on top, goals grouped by life area, the goal page with its tasks, and the
first step of onboarding. Types come from `@ascend/contracts`; rules from `@ascend/domain`.

## Routes

| Path           | Screen          | Notes                                                                                   |
| -------------- | --------------- | --------------------------------------------------------------------------------------- |
| `/goals`       | `GoalsScreen`   | `?assess=1` runs the assessment, `?new=<areaId>` opens a new goal, `?task=new` a new task |
| `/goals/:id`   | `GoalScreen`    | Purpose quoted large, result, tasks, linked habits, its vision images, achieve / archive / reopen |
| `/welcome`     | `WelcomeScreen` | Outside the shell. Where the router sends someone with `Me.onboarded` false             |

## Map

| Path                         | What it holds                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------- |
| `api.ts`                     | Query keys, queries and mutations of life areas, assessments, goals and tasks               |
| `wheel/`                     | `WheelHero` (radar, latest over previous), `AssessmentFlow` (one area per step, review, result), `ScoreDial`, and their logic (`assessment.ts`, `dial.ts`) |
| `areas/AreasSheet.tsx`       | Rename, recolour, reorder, archive and restore life areas                                   |
| `components/`                | `GoalCard`, `GoalFormSheet`, `TaskRow`, `TaskCheck`, `TaskComposer`, `TaskSheet`, `QuickTaskSheet`, `LinkedHabits`, `AchieveCelebration` |
| `useToggleTask.ts`           | Check or uncheck a task: optimistic caches, feedback, offline queue                         |
| `optimistic.ts`              | What a check does to the goal page, the goal list and Today (pure)                          |
| `group.ts` · `tasks.ts`      | Grouping by area; due and deadline labels (pure)                                            |
| `onboarding.ts`              | Who is sent to `/welcome`, and "Later"                                                      |

## Behaviour

- **Task checks work offline.** `useToggleTask` changes the caches first (goal page, goal cards, Today,
  XP), plays the same tick as a habit, and puts the write in the offline queue (`kind: task-toggle`,
  coalesced per task: check, uncheck, check is one request). When the queue drains the goal queries
  are refetched; the shell already refetches Today. Today's task list uses the same hook.
- **Everything else is online**: creating and editing goals, tasks and areas, saving an assessment.
  They show the server's error by its `code` (`goals:errors.*`, then the shared messages).
- **The assessment** starts each dial where the person left it last time, shows the change per area,
  then the whole wheel over the previous one, and ends with the two lowest areas, each with "Set a goal
  here", which opens the goal sheet in that area.
- **Onboarding**: the router asks `onboardingRedirect(me)` when someone enters the shell. A member who
  never assessed the wheel lands on `/welcome`; "Later" is remembered for the browser session.

## Decisions

- **Reordering uses arrows, not drag.** The app loads only the `domAnimation` part of `motion` to stay
  inside the bundle budget; drag would pull in the rest. Arrows are also reachable by keyboard.
- **The dial is a `role="slider"`** with arrow keys, Home/End and two buttons; dragging is the fast path,
  not the only one.
- **Goal cards show the goal's picture** when it has one, a strip in the hue of the area otherwise.
  File URLs only travel with the vision board, so `goalCovers` (`group.ts`) looks the picture up in the
  cached board: the file `Goal.imageFileId` names, else the first board image linked to the goal.
- **Vision entry points**: the goal page ends with `GoalVision` (the goal's images, add one already
  linked to it) and the tab ends with `VisionLink` (the whole board), both from `features/vision`.
- **The goal sheet asks three questions** (what, how you will know, why) instead of labelled fields: the
  result and the purpose are what the product is about.
- New areas get a default icon; picking an icon is left out until someone asks for it.
