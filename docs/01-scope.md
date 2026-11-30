# Scope

Ascend is a mobile-first PWA for running your life on purpose: assess where you are (Life Wheel), decide
what you want (goals with a result and a purpose), act every day (habits and goal tasks), start the day
focused (morning session) and keep learning (podcasts). It is a portfolio product: small, but built the way
a production system is built.

The origin is a personal macOS app (SwiftUI, `~/projects/ascensao`, read-only reference). We keep its good
ideas (habit kinds, XP and levels, streaks, dream board, the procedural sound synth) and drop everything
personal (default habits, speaker list, data) and the YouTube scraping.

## The loop

`assess (Life Wheel) -> goal (result + purpose) -> tasks and habits -> morning session -> insights -> reassess`

## Tabs

| Tab | What the user does there |
|---|---|
| **Today** | One list: today's habits and the goal tasks due today. Start the guided morning session. See level, XP and streak at a glance. |
| **Goals** | Life Wheel at the top (rate each life area 0-10, about monthly). Goals grouped by life area; each goal has a measurable result, a purpose, a deadline, an image and its tasks. |
| **Habits** | Create and manage habits. Kinds: build, quit, count, timed, weekly. A habit may belong to a life area and to a goal. Template library. |
| **Insights** | Streaks, completion rate, yearly heatmap, goal progress, XP and levels, Life Wheel radar over time next to effort per area. |
| **Learn** | Podcast search by topic, follow shows, queue, resume position. Listening time counts toward a learning habit. |

Outside the tabs: landing page with **Try the demo**, sign-in by e-mail link, profile/settings (language,
theme, sound, export, delete account).

## Rules of the domain

- **Life areas** are per user and editable. Defaults: Health, Emotional, Intellectual, Career, Financial,
  Family, Relationship, Social, Spiritual, Contribution, Leisure.
- **Life Wheel assessment**: one score 0-10 per active area, with an optional note; at most one per day.
  It is the first onboarding step. The two lowest areas get a "set a goal here" suggestion.
- **Goal**: `title`, `result` (measurable, required), `purpose` (required), `targetDate`, life area, optional
  image. Status `active -> achieved | archived`. Progress = done tasks / total tasks (0 when there are no
  tasks), shown next to the completion rate of its linked habits over the last 30 days.
- **Task**: belongs to a goal; `title`, optional `dueOn`, `doneAt`. Tasks due today or overdue appear in Today.
- **Habit kinds**

  | Kind | Daily input | Done when | Streak unit |
  |---|---|---|---|
  | `build` | check | checked | scheduled days |
  | `quit` | "held" or "slipped" | not slipped | days since the last slip |
  | `count` | number | value >= target | scheduled days |
  | `timed` | minutes | value >= target | scheduled days |
  | `weekly` | check | checks this ISO week >= target | weeks |

  A habit has a schedule (weekdays). A day that is not scheduled neither breaks nor extends a streak, and
  today does not break one while it is still open. For `quit`, a day nobody logged counts as held once it
  is over, and a slip on any day resets the run. The kind of a habit is fixed once it is created.
  `weekly` habits are judged by the ISO week: they stay out of the day ring and of the perfect day, and
  earn their XP once per week, with the check that reaches the target.
- **XP** is a ledger (`xp_events`), never a mutable counter. Habit done: the habit's `xp` (defaults: build 10,
  quit 20, count 10, timed 15, weekly 15). Task done: 15. Morning session: 20. Wheel assessment: 30. Goal
  achieved: 200. Perfect day (every scheduled habit done): +25. Undoing an action removes its event.
  The two system habits are ordinary habits: `learn` is worth its own XP; `morning` is worth 0 as a habit,
  because the session that marks it already awards the morning-session XP.
- **Level**: threshold for level `n` is `250 * n * (n - 1)` XP (same curve as the original app). Titles:
  Recruit, Apprentice, Determined, Disciplined, Warrior (5-6), Unshakable (7-9), Winner (10-12), Master of
  Self (13-15), Legendary (16-19), Unstoppable (20+).
- **Morning session**: guided flow of about 10 minutes: paced breathing (4-4-4-4), three gratitudes (saved),
  visualization of today's top three outcomes over the user's vision board. One per day; it counts as a habit
  and gives XP.
- **Vision board**: images attached to goals or loose, uploaded by the user. Used by the morning session.
- **Learn**: shows come from the iTunes Search API (search and genre), episodes from each show's RSS feed.
  We never host audio. Progress is saved per episode; seconds listened per day feed the Learn habit.
- **Day**: an ISO date in the user's time zone. The client sends the day it is writing to; the server accepts
  from 7 days back to tomorrow.

## Accounts

- **Demo**: one click creates an isolated guest account seeded with 90 days of realistic data (habits, logs,
  goals, tasks, three wheel assessments, morning sessions, followed shows). It is purged 24 hours later.
- **Member**: passwordless e-mail link. A guest can keep the data by adding an e-mail (the guest becomes a
  member; nothing is copied).

## Left out on purpose (the model must allow them later)

Daily journal, SOS urge mode, stakes ledger, push notifications, AI summaries, social features.

## Inspired by

Wheel-of-life assessments, outcome-and-purpose planning, and morning priming rituals from the coaching
tradition. The implementations and names here are our own; no coaching brand is used in the product.
