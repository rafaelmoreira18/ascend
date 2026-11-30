# learn

The Learn tab: podcasts by topic or by search, the shows the user follows, the queue, and the audio
player that stays with the user across the whole app. Listening time feeds the Learn habit.

## Screens

| Route                 | Screen        | What is there                                                                                         |
| --------------------- | ------------- | ----------------------------------------------------------------------------------------------------- |
| `/learn`              | `LearnScreen` | Search (debounced 350 ms) and topic chips; then results, or home: today's listening, continue, queue, followed shows |
| `/learn/shows/:showId`| `ShowScreen`  | Cover, follow, description; episodes 20 at a time (loaded as the list scrolls, or with the button)     |

The search lives in the address (`/learn?q=stoic&topic=philosophy`), so going into a show and back
returns to the same results.

## The player (`player/`)

| File               | Role                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------ |
| `store.ts`         | Zustand store that owns the single `HTMLAudioElement`, outside React, so navigation never stops the sound |
| `reporter.ts`      | Turns playback into progress reports: listen clock, one idempotency key per report, retry of the same report |
| `effects.ts`       | What a saved report changes elsewhere: episode progress in the caches, XP, level-up, the Learn habit toast |
| `media-session.ts` | Lock-screen and media-key metadata and handlers (play, pause, seek back/forward/to, next)              |
| `persist.ts`       | The loaded episode, position and speed in `localStorage`, per user                                     |
| `PlayerDock.tsx`   | Mounted by the shell: the mini player above the tab bar and, lazily, the full `PlayerSheet`            |

Rules:

- **Progress** is saved every 15 s while playing and on pause, end, seek (shortly after), hiding the page
  and `pagehide`. Reports use `fetch` with `keepalive` (a beacon cannot send the CSRF header).
- **Listened seconds** come from the wall clock between time updates of real playback
  (`tickListenClock` in `@ascend/domain`), never from the playhead: seeking adds nothing.
- **Resume**: an episode opens where the user stopped (`resumePosition`); after a reload the mini player
  comes back paused at the same place and loads the audio on the first tap.
- **Queue**: when an episode ends the next queued one starts on the same element; the sleep timer
  (15 to 60 min, or end of episode) pauses instead.
- **Errors are said plainly**: offline (resumes by itself when the connection returns), audio that did
  not load (the publisher's file), a format the browser cannot decode; each with "Try again".

## Decisions

- **No `crossorigin` on the audio element.** Podcast hosts rarely send CORS headers and a plain media
  element does not need them, so episodes just play. The cost: no waveform analysis and no offline copy.
- **The shell has one slot for the player.** `src/app/Shell.tsx` lazy-loads `PlayerDock` and reads
  `--dock-h` (set in `player/dock.css` while something is docked) to lift the quick-log button, the end of
  the screen and the toasts above the mini player. Nothing of the player is in the first load.
- **Follow and queue are optimistic**; the queue always sends the whole ordered list (`queue.ts`).
- **Today's listening** is read from the Today query (the Learn habit's value and target), so this tab
  and Today can never disagree.
- **Transport glyphs** (`player/icons.tsx`) are local: nothing else in the app uses them.
- An `http://` audio URL is blocked as mixed content on the deployed site; it shows as "did not load".

## Tests

`format`, `queue`, `useDebounced`, `player/reporter` and `player/store` (against a fake media element).
`scripts/learn-screens.mjs` walks the tab on a phone against the real API and a real episode, and
refreshes the screenshots in `docs/screenshots/learn*.png`.
