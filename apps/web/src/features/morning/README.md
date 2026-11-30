# morning

The guided morning session: a full-screen flow outside the shell (`/morning`), entered from the Today
card and the quick-log sheet.

| Step       | What happens                                                                                   |
| ---------- | ---------------------------------------------------------------------------------------------- |
| Intro      | One tap to begin (it is also the gesture that unlocks sound). A finished day shows its summary |
| Breathe    | 4-4-4-4 for eight cycles (128 s): the orb swells and shrinks, a count and a word say the same, a ring shows progress. Skippable |
| Gratitude  | Three prompts, one at a time, typed large, in the upper half so the keyboard covers nothing    |
| Visualize  | The vision board cross-fades full-bleed with a slow zoom while the three outcomes are set, prefilled from the open tasks due today |
| Closing    | Session bell, XP count-up, level line, the outcomes read back, return to Today                 |

## Files

- `session.ts`: the pure rules (`breathAt(elapsedMs)`, entries, `prefillOutcomes`), unit-tested.
- `optimistic.ts`: `applyMorningCompleted`, what finishing does to the cached day, using the same
  `applyLog` as a tap on a habit (so a perfect day completes here too).
- `useMorningSession.ts`: the two writes, both through the offline queue (`morning-session:<day>`,
  coalesced: one waiting request per day).
- `draft.ts`: the words on screen, kept in `localStorage` per account and day while they are typed.
- `useWakeLock.ts`, `useKeyboardInset.ts`, `useSlideshow.ts`, `components/`.

## Decisions

- **Always dark.** The root sets `color-scheme: dark`, so every token resolves to its dark value: the
  session is used at dawn and puts text over photographs.
- **What is written is kept.** Every keystroke goes to the device's draft, so a reload returns to the
  same words; every pause (moving between prompts, leaving a field, leaving the session, the app going
  to the background) sends the unfinished session to `PUT /morning-sessions/{day}` through the queue.
  On re-entry the device's draft wins, then the server's copy. Finishing clears the draft.
- **Offline once loaded.** Nothing in the flow waits for the network: saves are queued, Today and the
  level move optimistically, and every board image is requested when the screen opens.
- **The phase comes from the clock**, not from counting timer ticks, so text and orb cannot drift.
- **Reduced motion**: the orb stays still (CSS animations are neutralised globally) and the count
  carries the rhythm; pictures fade without zoom. **No images**: the aurora stays, with a link to the board.
- The screen is kept awake with the Wake Lock API where it exists, re-acquired on return to the page.
